import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { app } from 'electron'
import {
  AppConfig,
  ProviderType,
  RateLimitLaneSnapshot,
  RateLimitSnapshot,
  RateLimitTierId
} from '@shared/types'
import { maskApiKey } from './configStore'

export type RateLimitLane = 'chat' | 'voice'

export interface ParsedRateLimitHeaders {
  limitRequests: number | null
  remainingRequests: number | null
  limitTokens: number | null
  remainingTokens: number | null
  retryAfterMs: number | null
}

interface RollingSample {
  ts: number
  tokens: number
}

interface LanePersistedState {
  rpdUsed: number
  tokensToday: number
  lastStatus: number | null
  cooldownUntilMs: number | null
  serverLimitRequests: number | null
  serverRemainingRequests: number | null
  serverLimitTokens: number | null
  serverRemainingTokens: number | null
}

interface KeyPersistedState {
  dateKey: string
  chat: LanePersistedState
  voice: LanePersistedState
}

export interface RecordRateLimitEventInput {
  lane: RateLimitLane
  provider: ProviderType
  apiKey: string
  model: string
  status: number
  headers?: Headers
  tokens?: number
  retryAfterMs?: number | null
  isLocal?: boolean
}

function emptyLaneState(): LanePersistedState {
  return {
    rpdUsed: 0,
    tokensToday: 0,
    lastStatus: null,
    cooldownUntilMs: null,
    serverLimitRequests: null,
    serverRemainingRequests: null,
    serverLimitTokens: null,
    serverRemainingTokens: null
  }
}

function currentDateKey(now = Date.now()): string {
  const d = new Date(now)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * Returns a non-reversible 8-char SHA-256 fingerprint scoped per provider + API key.
 * Never exposes or stores raw API keys.
 */
export function fingerprintApiKey(provider: ProviderType, rawKey: string): string {
  const clean = rawKey.trim()
  if (provider === 'ollama' || !clean) {
    return `${provider}:local`
  }
  const hash = crypto.createHash('sha256').update(`${provider}:${clean}`).digest('hex').slice(0, 8)
  return `${provider}:${hash}`
}

function toFiniteInt(value: string | null): number | null {
  if (!value) return null
  const n = Number(value.trim())
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null
}

/**
 * Parses standard OpenAI-compatible rate-limit headers when present on API responses.
 */
export function parseRateLimitHeaders(headers?: Headers): ParsedRateLimitHeaders {
  if (!headers) {
    return {
      limitRequests: null,
      remainingRequests: null,
      limitTokens: null,
      remainingTokens: null,
      retryAfterMs: null
    }
  }

  let retryAfterMs: number | null = null
  const retryRaw = headers.get('retry-after')
  if (retryRaw) {
    const asSec = Number(retryRaw.trim())
    if (Number.isFinite(asSec) && asSec >= 0) {
      retryAfterMs = Math.round(asSec * 1000)
    } else {
      const asDate = Date.parse(retryRaw)
      if (Number.isFinite(asDate) && asDate > Date.now()) {
        retryAfterMs = asDate - Date.now()
      }
    }
  }

  return {
    limitRequests: toFiniteInt(headers.get('x-ratelimit-limit-requests')),
    remainingRequests: toFiniteInt(headers.get('x-ratelimit-remaining-requests')),
    limitTokens: toFiniteInt(headers.get('x-ratelimit-limit-tokens')),
    remainingTokens: toFiniteInt(headers.get('x-ratelimit-remaining-tokens')),
    retryAfterMs
  }
}

/**
 * Extracts retry delay (ms) from Google Gemini HTTP 429 JSON or message text.
 */
export function parseGeminiRetryDelayMs(errBody: string): number | null {
  if (!errBody) return null
  const jsonMatch = errBody.match(/"retryDelay"\s*:\s*"([0-9]+(?:\.[0-9]+)?)s"/i)
  if (jsonMatch) {
    const sec = Number(jsonMatch[1])
    if (Number.isFinite(sec) && sec > 0) return Math.round(sec * 1000)
  }
  const textMatch = errBody.match(/retry\s+in\s+([0-9]+(?:\.[0-9]+)?)s/i)
  if (textMatch) {
    const sec = Number(textMatch[1])
    if (Number.isFinite(sec) && sec > 0) return Math.round(sec * 1000)
  }
  return null
}

/**
 * Reference tier ceilings for providers that do not emit x-ratelimit-* headers (e.g., Gemini REST).
 */
export function getTierPresetLimits(
  provider: ProviderType,
  model: string,
  tier: RateLimitTierId
): { rpm: number; rpd: number; tpm: number } {
  if (provider === 'gemini') {
    const m = model.toLowerCase()
    const isLite = m.includes('lite')
    const isCarbonOrPro = m.includes('carbon') || m.includes('pro')
    if (tier === 'gemini-tier1') {
      if (isLite) return { rpm: 4000, rpd: 10000, tpm: 4_000_000 }
      if (isCarbonOrPro) return { rpm: 150, rpd: 1000, tpm: 2_000_000 }
      return { rpm: 1000, rpd: 10000, tpm: 1_000_000 }
    }
    // Free tier reference defaults
    if (isLite) return { rpm: 15, rpd: 1000, tpm: 250_000 }
    if (isCarbonOrPro) return { rpm: 5, rpd: 25, tpm: 250_000 }
    return { rpm: 10, rpd: 250, tpm: 250_000 }
  }
  return { rpm: 60, rpd: 1000, tpm: 100_000 }
}

export class RateLimitTracker {
  private readonly persistPath: string | null
  private persisted: Record<string, KeyPersistedState> = {}
  private rolling: Map<string, { chat: RollingSample[]; voice: RollingSample[] }> = new Map()

  constructor(customPersistPath?: string | null) {
    if (customPersistPath !== undefined) {
      this.persistPath = customPersistPath
    } else {
      try {
        this.persistPath = path.join(app.getPath('userData'), 'rate-limits.json')
      } catch {
        this.persistPath = null
      }
    }
    this.load()
  }

  private load(): void {
    if (!this.persistPath) return
    try {
      if (!fs.existsSync(this.persistPath)) return
      const parsed = JSON.parse(fs.readFileSync(this.persistPath, 'utf-8')) as Record<
        string,
        KeyPersistedState
      >
      if (parsed && typeof parsed === 'object') {
        this.persisted = parsed
      }
    } catch {
      this.persisted = {}
    }
  }

  private save(): void {
    if (!this.persistPath) return
    try {
      fs.mkdirSync(path.dirname(this.persistPath), { recursive: true })
      fs.writeFileSync(this.persistPath, JSON.stringify(this.persisted, null, 2), 'utf-8')
    } catch {
      // Ignore write failures cleanly
    }
  }

  private ensureKeyState(keyFp: string, now: number): KeyPersistedState {
    const today = currentDateKey(now)
    const existing = this.persisted[keyFp]
    if (!existing || existing.dateKey !== today) {
      const fresh: KeyPersistedState = {
        dateKey: today,
        chat: emptyLaneState(),
        voice: emptyLaneState()
      }
      this.persisted[keyFp] = fresh
      return fresh
    }
    return existing
  }

  private pruneRolling(keyFp: string, now: number): {
    chat: RollingSample[]
    voice: RollingSample[]
  } {
    let entry = this.rolling.get(keyFp)
    if (!entry) {
      entry = { chat: [], voice: [] }
      this.rolling.set(keyFp, entry)
    }
    const cutoff = now - 60_000
    entry.chat = entry.chat.filter((s) => s.ts >= cutoff)
    entry.voice = entry.voice.filter((s) => s.ts >= cutoff)
    return entry
  }

  public recordEvent(input: RecordRateLimitEventInput, now = Date.now()): void {
    if (input.isLocal || input.provider === 'ollama') return
    const keyFp = fingerprintApiKey(input.provider, input.apiKey)
    const state = this.ensureKeyState(keyFp, now)
    const laneState = state[input.lane]
    const roll = this.pruneRolling(keyFp, now)
    const tokens = Math.max(0, Math.round(input.tokens ?? 0))

    roll[input.lane].push({ ts: now, tokens })
    laneState.rpdUsed += 1
    laneState.tokensToday += tokens
    laneState.lastStatus = input.status

    const parsedHeaders = parseRateLimitHeaders(input.headers)
    if (parsedHeaders.limitRequests !== null) {
      laneState.serverLimitRequests = parsedHeaders.limitRequests
    }
    if (parsedHeaders.remainingRequests !== null) {
      laneState.serverRemainingRequests = parsedHeaders.remainingRequests
    }
    if (parsedHeaders.limitTokens !== null) {
      laneState.serverLimitTokens = parsedHeaders.limitTokens
    }
    if (parsedHeaders.remainingTokens !== null) {
      laneState.serverRemainingTokens = parsedHeaders.remainingTokens
    }

    const retryMs = input.retryAfterMs ?? parsedHeaders.retryAfterMs
    if (input.status === 429) {
      laneState.cooldownUntilMs = now + Math.max(5_000, retryMs ?? 60_000)
    } else if (retryMs && retryMs > 0) {
      laneState.cooldownUntilMs = now + retryMs
    } else if (laneState.cooldownUntilMs && laneState.cooldownUntilMs <= now) {
      laneState.cooldownUntilMs = null
    }

    this.save()
  }

  private buildLaneSnapshot(
    lane: RateLimitLane,
    opts: {
      mode: 'api' | 'local' | 'unconfigured'
      keyFp: string
      provider: ProviderType
      model: string
      tier: RateLimitTierId
      now: number
    }
  ): RateLimitLaneSnapshot {
    if (opts.mode !== 'api') {
      return {
        mode: opts.mode,
        rpmUsed: 0,
        rpmLimit: null,
        rpdUsed: 0,
        rpdLimit: null,
        tpmUsed: 0,
        tpmLimit: null,
        tokensToday: 0,
        serverRemainingRequests: null,
        serverRemainingTokens: null,
        cooldownUntilMs: null,
        lastStatus: null,
        limitSource: 'local'
      }
    }

    const state = this.ensureKeyState(opts.keyFp, opts.now)[lane]
    const roll = this.pruneRolling(opts.keyFp, opts.now)[lane]
    const rpmUsed = roll.length
    const tpmUsed = roll.reduce((acc, s) => acc + s.tokens, 0)
    const preset = getTierPresetLimits(opts.provider, opts.model, opts.tier)
    const hasHeaders = state.serverLimitRequests !== null || state.serverLimitTokens !== null
    const cooldown =
      state.cooldownUntilMs && state.cooldownUntilMs > opts.now ? state.cooldownUntilMs : null

    return {
      mode: 'api',
      rpmUsed,
      rpmLimit: state.serverLimitRequests ?? preset.rpm,
      rpdUsed: state.rpdUsed,
      rpdLimit: preset.rpd,
      tpmUsed,
      tpmLimit: state.serverLimitTokens ?? preset.tpm,
      tokensToday: state.tokensToday,
      serverRemainingRequests: state.serverRemainingRequests,
      serverRemainingTokens: state.serverRemainingTokens,
      cooldownUntilMs: cooldown,
      lastStatus: state.lastStatus,
      limitSource: hasHeaders ? 'headers' : 'preset'
    }
  }

  public getSnapshot(
    cfg: AppConfig,
    activeModel: string,
    localWhisperReady: boolean,
    now = Date.now()
  ): RateLimitSnapshot {
    const tier: RateLimitTierId = cfg.rateLimitTier ?? 'gemini-free'
    const isLocalChat = cfg.aiRoutingMode === 'local' || cfg.activeProvider === 'ollama'
    const chatProvider = cfg.activeProvider
    const chatRawKey =
      chatProvider === 'gemini'
        ? cfg.gemini.apiKey
        : chatProvider === 'custom'
          ? cfg.custom.apiKey
          : ''
    const chatKeyFp = isLocalChat ? 'local' : fingerprintApiKey(chatProvider, chatRawKey)
    const chatMode: 'api' | 'local' | 'unconfigured' = isLocalChat
      ? 'local'
      : chatProvider === 'custom' && cfg.custom.baseUrl.trim()
        ? 'api'
        : chatRawKey.trim()
          ? 'api'
          : 'unconfigured'

    const hasGeminiKey = Boolean(cfg.gemini.apiKey.trim())
    const voiceUsesLocal =
      cfg.aiRoutingMode === 'local' ||
      (cfg.appearance.preferLocalStt && localWhisperReady) ||
      (!hasGeminiKey && localWhisperReady)
    const voiceUsesCustom =
      !voiceUsesLocal && !hasGeminiKey && cfg.activeProvider === 'custom' && cfg.custom.baseUrl.trim()
    const voiceProvider: ProviderType = voiceUsesCustom ? 'custom' : 'gemini'
    const voiceRawKey = voiceUsesCustom ? cfg.custom.apiKey : cfg.gemini.apiKey
    const voiceKeyFp = voiceUsesLocal ? 'local' : fingerprintApiKey(voiceProvider, voiceRawKey)
    const voiceMode: 'api' | 'local' | 'unconfigured' = voiceUsesLocal
      ? 'local'
      : hasGeminiKey || voiceUsesCustom
        ? 'api'
        : 'unconfigured'

    const chat = this.buildLaneSnapshot('chat', {
      mode: chatMode,
      keyFp: chatKeyFp,
      provider: chatProvider,
      model: activeModel,
      tier,
      now
    })
    const voice = this.buildLaneSnapshot('voice', {
      mode: voiceMode,
      keyFp: voiceKeyFp,
      provider: voiceProvider,
      model: cfg.gemini.customModel.trim() || cfg.gemini.model.trim() || activeModel,
      tier,
      now
    })

    const sharedQuotaPool =
      chat.mode === 'api' && voice.mode === 'api' && chatKeyFp === voiceKeyFp

    const keyPreview = isLocalChat
      ? 'Local Runtime'
      : chatRawKey.trim()
        ? maskApiKey(chatRawKey)
        : chatMode === 'api'
          ? 'No Key (Custom URL)'
          : 'No API Key'

    const usesHeaders = chat.limitSource === 'headers' || voice.limitSource === 'headers'
    const sourceNote =
      chat.mode === 'local' && voice.mode === 'local'
        ? 'Running fully on-device — no API rate limits apply.'
        : usesHeaders
          ? 'Live limits synced from provider x-ratelimit-* headers for this key.'
          : 'Per-key rolling usage + 429 cooldowns tracked live (Gemini REST omits quota ceilings).'

    return {
      provider: chatProvider,
      model: activeModel,
      keyPreview,
      keyFingerprint: chatKeyFp,
      tier,
      sharedQuotaPool,
      chat,
      voice,
      combinedRpmUsed: chat.rpmUsed + (sharedQuotaPool ? voice.rpmUsed : 0),
      combinedRpdUsed: chat.rpdUsed + (sharedQuotaPool ? voice.rpdUsed : 0),
      sourceNote
    }
  }
}
