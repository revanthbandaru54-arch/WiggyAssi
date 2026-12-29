import fs from 'fs'
import os from 'os'
import path from 'path'
import { app, safeStorage } from 'electron'
import {
  AppConfig,
  ConfigUpdatePatch,
  DEFAULT_SYSTEM_PROMPT,
  GEMINI_PRESET_MODELS,
  ProviderType,
  PublicConfig
} from '@shared/types'

const ENC_PREFIX = 'enc:'
export const CURRENT_CONFIG_VERSION = 2

export function createDefaultConfig(): AppConfig {
  const defaultThreads = Math.max(4, Math.min(16, Math.floor((os.cpus()?.length || 8) / 2)))
  return {
    configVersion: CURRENT_CONFIG_VERSION,
    setupCompleted: false,
    activeProvider: 'gemini',
    aiRoutingMode: 'hybrid',
    rateLimitTier: 'gemini-free',
    localLlm: {
      runtime: 'builtin',
      activeModelId: 'gemma-3-4b',
      whisperModelId: 'large-v3-turbo-q5_0',
      port: 11435,
      threads: defaultThreads
    },
    systemPrompt: DEFAULT_SYSTEM_PROMPT,
    gemini: {
      apiKey: '',
      model: 'gemini-4-hydrogen',
      customModel: '',
      availableModels: GEMINI_PRESET_MODELS.map((m) => m.id)
    },
    ollama: {
      baseUrl: 'http://localhost:11434',
      model: 'llama3.2',
      availableModels: []
    },
    custom: {
      baseUrl: 'http://localhost:1234/v1',
      apiKey: '',
      model: '',
      availableModels: []
    },
    hotkeys: {
      summonWidget: 'Alt+Space'
    },
    appearance: {
      themeMode: 'dark',
      autoHideSeconds: 20,
      animationIntensity: 'full',
      widgetOpacity: 0.94,
      launchAtLogin: false,
      widgetLocked: true,
      widgetPosition: null,
      autoListenOnSummon: true,
      speakReplies: true,
      voiceSpeed: 1.12,
      focusSafeOverlay: true,
      languageMode: 'auto',
      englishVoiceId: 'auto',
      teluguVoiceId: 'venkatesh',
      hindiVoiceId: 'pratham',
      continuousConversation: true,
      bargeInEnabled: true,
      preferLocalStt: false,
      activeCharacter: 'spidey',
      useCharacterPersona: true,
      customCharacters: [],
      characterVoiceOverrides: {}
    }
  }
}

export function maskApiKey(key: string): string {
  const trimmed = key.trim()
  if (!trimmed) return ''
  if (trimmed.length <= 8) return '••••••••'
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`
}

export function getEffectiveModel(config: AppConfig, provider?: ProviderType): string {
  const target = provider ?? config.activeProvider
  if (target === 'gemini') {
    return config.gemini.customModel.trim() || config.gemini.model.trim() || 'gemini-4-hydrogen'
  }
  if (target === 'ollama') {
    return config.ollama.model.trim()
  }
  return config.custom.model.trim()
}

function encryptSecret(plain: string): string {
  const trimmed = plain.trim()
  if (!trimmed) return ''
  try {
    if (safeStorage.isEncryptionAvailable()) {
      const buf = safeStorage.encryptString(trimmed)
      return `${ENC_PREFIX}${buf.toString('base64')}`
    }
  } catch {
    // Fallback to plain persistence when OS key encryption fails
  }
  return trimmed
}

function decryptSecret(stored: unknown): string {
  if (typeof stored !== 'string' || !stored) return ''
  if (stored.startsWith(ENC_PREFIX)) {
    try {
      if (safeStorage.isEncryptionAvailable()) {
        const buf = Buffer.from(stored.slice(ENC_PREFIX.length), 'base64')
        return safeStorage.decryptString(buf)
      }
    } catch {
      return ''
    }
  }
  return stored
}

export class ConfigStore {
  private readonly filePath: string
  private config: AppConfig
  private migratedOnLoad = false

  constructor() {
    this.filePath = path.join(app.getPath('userData'), 'config.json')
    this.config = this.load()
    if (this.migratedOnLoad) {
      this.save()
    }
  }

  public isEncryptionAvailable(): boolean {
    try {
      return safeStorage.isEncryptionAvailable()
    } catch {
      return false
    }
  }

  public getConfig(): AppConfig {
    return structuredClone(this.config)
  }

  public getPublicConfig(): PublicConfig {
    const c = this.config
    return {
      setupCompleted: c.setupCompleted,
      activeProvider: c.activeProvider,
      aiRoutingMode: c.aiRoutingMode,
      rateLimitTier: c.rateLimitTier ?? 'gemini-free',
      localLlm: { ...c.localLlm },
      systemPrompt: c.systemPrompt,
      encryptionAvailable: this.isEncryptionAvailable(),
      gemini: {
        hasApiKey: c.gemini.apiKey.trim().length > 0,
        apiKeyPreview: maskApiKey(c.gemini.apiKey),
        model: c.gemini.model,
        customModel: c.gemini.customModel,
        availableModels: [...c.gemini.availableModels]
      },
      ollama: {
        baseUrl: c.ollama.baseUrl,
        model: c.ollama.model,
        availableModels: [...c.ollama.availableModels]
      },
      custom: {
        baseUrl: c.custom.baseUrl,
        hasApiKey: c.custom.apiKey.trim().length > 0,
        apiKeyPreview: maskApiKey(c.custom.apiKey),
        model: c.custom.model,
        availableModels: [...c.custom.availableModels]
      },
      hotkeys: { ...c.hotkeys },
      appearance: {
        ...c.appearance,
        widgetPosition: c.appearance.widgetPosition ? { ...c.appearance.widgetPosition } : null,
        customCharacters: structuredClone(c.appearance.customCharacters),
        characterVoiceOverrides: structuredClone(c.appearance.characterVoiceOverrides)
      }
    }
  }

  public applyPatch(target: AppConfig, patch: ConfigUpdatePatch): AppConfig {
    const next = structuredClone(target)

    if (patch.activeProvider) {
      next.activeProvider = patch.activeProvider
    }
    if (typeof patch.setupCompleted === 'boolean') {
      next.setupCompleted = patch.setupCompleted
    }
    if (
      patch.aiRoutingMode === 'hybrid' ||
      patch.aiRoutingMode === 'local' ||
      patch.aiRoutingMode === 'cloud'
    ) {
      next.aiRoutingMode = patch.aiRoutingMode
    }
    if (
      patch.rateLimitTier === 'gemini-free' ||
      patch.rateLimitTier === 'gemini-tier1' ||
      patch.rateLimitTier === 'custom'
    ) {
      next.rateLimitTier = patch.rateLimitTier
    }
    if (patch.localLlm) {
      if (patch.localLlm.runtime === 'builtin' || patch.localLlm.runtime === 'ollama') {
        next.localLlm.runtime = patch.localLlm.runtime
      }
      if (typeof patch.localLlm.activeModelId === 'string' && patch.localLlm.activeModelId.trim()) {
        next.localLlm.activeModelId = patch.localLlm.activeModelId.trim()
      }
      if (
        patch.localLlm.whisperModelId === 'base' ||
        patch.localLlm.whisperModelId === 'small' ||
        patch.localLlm.whisperModelId === 'large-v3-turbo-q5_0' ||
        patch.localLlm.whisperModelId === 'large-v3-q5_0'
      ) {
        next.localLlm.whisperModelId = patch.localLlm.whisperModelId
      }
      if (typeof patch.localLlm.port === 'number' && Number.isFinite(patch.localLlm.port)) {
        next.localLlm.port = Math.max(1024, Math.min(65535, Math.round(patch.localLlm.port)))
      }
      if (typeof patch.localLlm.threads === 'number' && Number.isFinite(patch.localLlm.threads)) {
        next.localLlm.threads = Math.max(1, Math.min(64, Math.round(patch.localLlm.threads)))
      }
    }
    if (typeof patch.systemPrompt === 'string') {
      next.systemPrompt = patch.systemPrompt
    }
    if (patch.gemini) {
      if (typeof patch.gemini.apiKey === 'string') {
        next.gemini.apiKey = patch.gemini.apiKey.trim()
      }
      if (typeof patch.gemini.model === 'string') {
        next.gemini.model = patch.gemini.model.trim()
      }
      if (typeof patch.gemini.customModel === 'string') {
        next.gemini.customModel = patch.gemini.customModel.trim()
      }
      if (Array.isArray(patch.gemini.availableModels)) {
        next.gemini.availableModels = [...patch.gemini.availableModels]
      }
    }
    if (patch.ollama) {
      if (typeof patch.ollama.baseUrl === 'string') {
        next.ollama.baseUrl = patch.ollama.baseUrl.trim() || 'http://localhost:11434'
      }
      if (typeof patch.ollama.model === 'string') {
        next.ollama.model = patch.ollama.model.trim()
      }
      if (Array.isArray(patch.ollama.availableModels)) {
        next.ollama.availableModels = [...patch.ollama.availableModels]
      }
    }
    if (patch.custom) {
      if (typeof patch.custom.baseUrl === 'string') {
        next.custom.baseUrl = patch.custom.baseUrl.trim()
      }
      if (typeof patch.custom.apiKey === 'string') {
        next.custom.apiKey = patch.custom.apiKey.trim()
      }
      if (typeof patch.custom.model === 'string') {
        next.custom.model = patch.custom.model.trim()
      }
      if (Array.isArray(patch.custom.availableModels)) {
        next.custom.availableModels = [...patch.custom.availableModels]
      }
    }
    if (patch.hotkeys) {
      if (typeof patch.hotkeys.summonWidget === 'string' && patch.hotkeys.summonWidget.trim()) {
        next.hotkeys.summonWidget = patch.hotkeys.summonWidget.trim()
      }
    }
    if (patch.appearance) {
      if (patch.appearance.themeMode === 'light' || patch.appearance.themeMode === 'dark') {
        next.appearance.themeMode = patch.appearance.themeMode
      }
      if (typeof patch.appearance.autoHideSeconds === 'number') {
        next.appearance.autoHideSeconds = Math.max(0, Math.min(300, patch.appearance.autoHideSeconds))
      }
      if (patch.appearance.animationIntensity) {
        next.appearance.animationIntensity = patch.appearance.animationIntensity
      }
      if (typeof patch.appearance.widgetOpacity === 'number') {
        next.appearance.widgetOpacity = Math.max(0.55, Math.min(1, patch.appearance.widgetOpacity))
      }
      if (typeof patch.appearance.launchAtLogin === 'boolean') {
        next.appearance.launchAtLogin = patch.appearance.launchAtLogin
      }
      if (typeof patch.appearance.widgetLocked === 'boolean') {
        next.appearance.widgetLocked = patch.appearance.widgetLocked
      }
      if (typeof patch.appearance.autoListenOnSummon === 'boolean') {
        next.appearance.autoListenOnSummon = patch.appearance.autoListenOnSummon
      }
      if (typeof patch.appearance.speakReplies === 'boolean') {
        next.appearance.speakReplies = patch.appearance.speakReplies
      }
      if (typeof patch.appearance.voiceSpeed === 'number' && Number.isFinite(patch.appearance.voiceSpeed)) {
        next.appearance.voiceSpeed = Math.max(0.8, Math.min(1.5, Number(patch.appearance.voiceSpeed.toFixed(2))))
      }
      if (typeof patch.appearance.focusSafeOverlay === 'boolean') {
        next.appearance.focusSafeOverlay = patch.appearance.focusSafeOverlay
      }
      if (
        patch.appearance.languageMode === 'auto' ||
        patch.appearance.languageMode === 'en' ||
        patch.appearance.languageMode === 'te' ||
        patch.appearance.languageMode === 'hi'
      ) {
        next.appearance.languageMode = patch.appearance.languageMode
      }
      if (typeof patch.appearance.englishVoiceId === 'string' && patch.appearance.englishVoiceId.trim()) {
        next.appearance.englishVoiceId = patch.appearance.englishVoiceId.trim()
      }
      if (typeof patch.appearance.teluguVoiceId === 'string' && patch.appearance.teluguVoiceId.trim()) {
        next.appearance.teluguVoiceId = patch.appearance.teluguVoiceId.trim()
      }
      if (typeof patch.appearance.hindiVoiceId === 'string' && patch.appearance.hindiVoiceId.trim()) {
        next.appearance.hindiVoiceId = patch.appearance.hindiVoiceId.trim()
      }
      if (typeof patch.appearance.continuousConversation === 'boolean') {
        next.appearance.continuousConversation = patch.appearance.continuousConversation
      }
      if (typeof patch.appearance.bargeInEnabled === 'boolean') {
        next.appearance.bargeInEnabled = patch.appearance.bargeInEnabled
      }
      if (typeof patch.appearance.preferLocalStt === 'boolean') {
        next.appearance.preferLocalStt = patch.appearance.preferLocalStt
      }
      if (typeof patch.appearance.activeCharacter === 'string' && patch.appearance.activeCharacter.trim()) {
        next.appearance.activeCharacter = patch.appearance.activeCharacter.trim()
      }
      if (typeof patch.appearance.useCharacterPersona === 'boolean') {
        next.appearance.useCharacterPersona = patch.appearance.useCharacterPersona
      }
      if (Array.isArray(patch.appearance.customCharacters)) {
        next.appearance.customCharacters = structuredClone(patch.appearance.customCharacters)
      }
      if (patch.appearance.characterVoiceOverrides && typeof patch.appearance.characterVoiceOverrides === 'object') {
        next.appearance.characterVoiceOverrides = {
          ...next.appearance.characterVoiceOverrides,
          ...structuredClone(patch.appearance.characterVoiceOverrides)
        }
      }
      if (patch.appearance.widgetPosition !== undefined) {
        next.appearance.widgetPosition = patch.appearance.widgetPosition
          ? {
              x: Math.round(patch.appearance.widgetPosition.x),
              y: Math.round(patch.appearance.widgetPosition.y)
            }
          : null
      }
    }

    return next
  }

  public update(patch: ConfigUpdatePatch): PublicConfig {
    const prevLogin = this.config.appearance.launchAtLogin
    this.config = this.applyPatch(this.config, patch)
    this.save()

    if (prevLogin !== this.config.appearance.launchAtLogin) {
      this.syncLoginSetting(this.config.appearance.launchAtLogin)
    }

    return this.getPublicConfig()
  }

  public syncLoginSetting(openAtLogin: boolean): void {
    try {
      app.setLoginItemSettings({ openAtLogin, args: ['--hidden'] })
    } catch {
      // Ignore in unsupported dev contexts
    }
  }

  private load(): AppConfig {
    const defaults = createDefaultConfig()
    try {
      if (!fs.existsSync(this.filePath)) {
        return defaults
      }
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as Record<string, unknown>
      const savedVersion = typeof raw.configVersion === 'number' ? raw.configVersion : 1
      const geminiRaw = (raw.gemini as Record<string, unknown> | undefined) ?? {}
      const ollamaRaw = (raw.ollama as Record<string, unknown> | undefined) ?? {}
      const customRaw = (raw.custom as Record<string, unknown> | undefined) ?? {}
      const hotkeysRaw = (raw.hotkeys as Record<string, unknown> | undefined) ?? {}
      const appearanceRaw = (raw.appearance as Record<string, unknown> | undefined) ?? {}
      const localLlmRaw = (raw.localLlm as Record<string, unknown> | undefined) ?? {}

      const merged = this.applyPatch(defaults, {
        setupCompleted:
          typeof raw.setupCompleted === 'boolean' ? raw.setupCompleted : defaults.setupCompleted,
        activeProvider:
          raw.activeProvider === 'gemini' ||
          raw.activeProvider === 'ollama' ||
          raw.activeProvider === 'custom'
            ? raw.activeProvider
            : defaults.activeProvider,
        aiRoutingMode:
          raw.aiRoutingMode === 'hybrid' ||
          raw.aiRoutingMode === 'local' ||
          raw.aiRoutingMode === 'cloud'
            ? raw.aiRoutingMode
            : defaults.aiRoutingMode,
        localLlm: {
          runtime:
            localLlmRaw.runtime === 'builtin' || localLlmRaw.runtime === 'ollama'
              ? localLlmRaw.runtime
              : defaults.localLlm.runtime,
          activeModelId:
            typeof localLlmRaw.activeModelId === 'string' && localLlmRaw.activeModelId.trim()
              ? localLlmRaw.activeModelId.trim()
              : defaults.localLlm.activeModelId,
          whisperModelId:
            localLlmRaw.whisperModelId === 'base' ||
            localLlmRaw.whisperModelId === 'small' ||
            localLlmRaw.whisperModelId === 'large-v3-turbo-q5_0' ||
            localLlmRaw.whisperModelId === 'large-v3-q5_0'
              ? localLlmRaw.whisperModelId
              : defaults.localLlm.whisperModelId,
          port:
            typeof localLlmRaw.port === 'number'
              ? localLlmRaw.port
              : defaults.localLlm.port,
          threads:
            typeof localLlmRaw.threads === 'number'
              ? localLlmRaw.threads
              : defaults.localLlm.threads
        },
        systemPrompt:
          typeof raw.systemPrompt === 'string' ? raw.systemPrompt : defaults.systemPrompt,
        gemini: {
          apiKey: decryptSecret(geminiRaw.apiKey),
          model: typeof geminiRaw.model === 'string' ? geminiRaw.model : defaults.gemini.model,
          customModel:
            typeof geminiRaw.customModel === 'string'
              ? geminiRaw.customModel
              : defaults.gemini.customModel,
          availableModels: Array.isArray(geminiRaw.availableModels)
            ? (geminiRaw.availableModels.filter((x) => typeof x === 'string') as string[])
            : defaults.gemini.availableModels
        },
        ollama: {
          baseUrl:
            typeof ollamaRaw.baseUrl === 'string' ? ollamaRaw.baseUrl : defaults.ollama.baseUrl,
          model: typeof ollamaRaw.model === 'string' ? ollamaRaw.model : defaults.ollama.model,
          availableModels: Array.isArray(ollamaRaw.availableModels)
            ? (ollamaRaw.availableModels.filter((x) => typeof x === 'string') as string[])
            : defaults.ollama.availableModels
        },
        custom: {
          baseUrl:
            typeof customRaw.baseUrl === 'string' ? customRaw.baseUrl : defaults.custom.baseUrl,
          apiKey: decryptSecret(customRaw.apiKey),
          model: typeof customRaw.model === 'string' ? customRaw.model : defaults.custom.model,
          availableModels: Array.isArray(customRaw.availableModels)
            ? (customRaw.availableModels.filter((x) => typeof x === 'string') as string[])
            : defaults.custom.availableModels
        },
        hotkeys: {
          summonWidget:
            typeof hotkeysRaw.summonWidget === 'string'
              ? hotkeysRaw.summonWidget
              : defaults.hotkeys.summonWidget
        },
        appearance: {
          themeMode:
            appearanceRaw.themeMode === 'light' || appearanceRaw.themeMode === 'dark'
              ? appearanceRaw.themeMode
              : defaults.appearance.themeMode,
          autoHideSeconds:
            typeof appearanceRaw.autoHideSeconds === 'number'
              ? appearanceRaw.autoHideSeconds
              : defaults.appearance.autoHideSeconds,
          animationIntensity:
            appearanceRaw.animationIntensity === 'full' ||
            appearanceRaw.animationIntensity === 'subtle' ||
            appearanceRaw.animationIntensity === 'reduced'
              ? appearanceRaw.animationIntensity
              : defaults.appearance.animationIntensity,
          widgetOpacity:
            typeof appearanceRaw.widgetOpacity === 'number'
              ? appearanceRaw.widgetOpacity
              : defaults.appearance.widgetOpacity,
          launchAtLogin:
            typeof appearanceRaw.launchAtLogin === 'boolean'
              ? appearanceRaw.launchAtLogin
              : defaults.appearance.launchAtLogin,
          widgetLocked:
            typeof appearanceRaw.widgetLocked === 'boolean'
              ? appearanceRaw.widgetLocked
              : defaults.appearance.widgetLocked,
          widgetPosition:
            appearanceRaw.widgetPosition &&
            typeof (appearanceRaw.widgetPosition as Record<string, unknown>).x === 'number' &&
            typeof (appearanceRaw.widgetPosition as Record<string, unknown>).y === 'number'
              ? {
                  x: (appearanceRaw.widgetPosition as { x: number }).x,
                  y: (appearanceRaw.widgetPosition as { y: number }).y
                }
              : null,
          autoListenOnSummon:
            typeof appearanceRaw.autoListenOnSummon === 'boolean'
              ? appearanceRaw.autoListenOnSummon
              : defaults.appearance.autoListenOnSummon,
          speakReplies:
            typeof appearanceRaw.speakReplies === 'boolean'
              ? appearanceRaw.speakReplies
              : defaults.appearance.speakReplies,
          voiceSpeed:
            typeof appearanceRaw.voiceSpeed === 'number'
              ? appearanceRaw.voiceSpeed
              : defaults.appearance.voiceSpeed,
          focusSafeOverlay:
            typeof appearanceRaw.focusSafeOverlay === 'boolean'
              ? appearanceRaw.focusSafeOverlay
              : defaults.appearance.focusSafeOverlay,
          languageMode:
            appearanceRaw.languageMode === 'auto' ||
            appearanceRaw.languageMode === 'en' ||
            appearanceRaw.languageMode === 'te' ||
            appearanceRaw.languageMode === 'hi'
              ? appearanceRaw.languageMode
              : defaults.appearance.languageMode,
          englishVoiceId:
            typeof appearanceRaw.englishVoiceId === 'string' && appearanceRaw.englishVoiceId.trim()
              ? appearanceRaw.englishVoiceId.trim()
              : defaults.appearance.englishVoiceId,
          teluguVoiceId:
            typeof appearanceRaw.teluguVoiceId === 'string' && appearanceRaw.teluguVoiceId.trim()
              ? appearanceRaw.teluguVoiceId.trim()
              : defaults.appearance.teluguVoiceId,
          hindiVoiceId:
            typeof appearanceRaw.hindiVoiceId === 'string' && appearanceRaw.hindiVoiceId.trim()
              ? appearanceRaw.hindiVoiceId.trim()
              : defaults.appearance.hindiVoiceId,
          continuousConversation:
            typeof appearanceRaw.continuousConversation === 'boolean'
              ? appearanceRaw.continuousConversation
              : defaults.appearance.continuousConversation,
          bargeInEnabled:
            typeof appearanceRaw.bargeInEnabled === 'boolean'
              ? appearanceRaw.bargeInEnabled
              : defaults.appearance.bargeInEnabled,
          preferLocalStt:
            typeof appearanceRaw.preferLocalStt === 'boolean'
              ? appearanceRaw.preferLocalStt
              : defaults.appearance.preferLocalStt,
          activeCharacter:
            typeof appearanceRaw.activeCharacter === 'string' &&
            appearanceRaw.activeCharacter.trim()
              ? appearanceRaw.activeCharacter.trim()
              : defaults.appearance.activeCharacter,
          useCharacterPersona:
            typeof appearanceRaw.useCharacterPersona === 'boolean'
              ? appearanceRaw.useCharacterPersona
              : defaults.appearance.useCharacterPersona,
          customCharacters: Array.isArray(appearanceRaw.customCharacters)
            ? (appearanceRaw.customCharacters as AppConfig['appearance']['customCharacters'])
            : defaults.appearance.customCharacters,
          characterVoiceOverrides:
            appearanceRaw.characterVoiceOverrides &&
            typeof appearanceRaw.characterVoiceOverrides === 'object'
              ? (appearanceRaw.characterVoiceOverrides as AppConfig['appearance']['characterVoiceOverrides'])
              : defaults.appearance.characterVoiceOverrides
        }
      })

      if (savedVersion < CURRENT_CONFIG_VERSION) {
        // One-time migration from v2.0.0's local-Whisper-first default to Smart Hybrid STT
        merged.appearance.preferLocalStt = false
        merged.configVersion = CURRENT_CONFIG_VERSION
        this.migratedOnLoad = true
      } else {
        merged.configVersion = savedVersion
      }

      return merged
    } catch {
      return defaults
    }
  }

  private save(): void {
    const dir = path.dirname(this.filePath)
    fs.mkdirSync(dir, { recursive: true })
    const serialized: AppConfig = {
      ...this.config,
      gemini: {
        ...this.config.gemini,
        apiKey: encryptSecret(this.config.gemini.apiKey)
      },
      custom: {
        ...this.config.custom,
        apiKey: encryptSecret(this.config.custom.apiKey)
      }
    }
    const tmpPath = `${this.filePath}.tmp`
    fs.writeFileSync(tmpPath, JSON.stringify(serialized, null, 2), 'utf-8')
    fs.renameSync(tmpPath, this.filePath)
  }
}
