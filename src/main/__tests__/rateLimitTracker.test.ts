import { describe, expect, it } from 'vitest'
import { createDefaultConfig } from '../configStore'
import {
  fingerprintApiKey,
  parseGeminiRetryDelayMs,
  parseRateLimitHeaders,
  RateLimitTracker
} from '../rateLimitTracker'

describe('RateLimitTracker', () => {
  it('fingerprints API keys irreversibly and isolates usage per key', () => {
    const tracker = new RateLimitTracker(null)
    const now = 1_700_000_000_000

    const cfgA = createDefaultConfig()
    cfgA.activeProvider = 'gemini'
    cfgA.aiRoutingMode = 'cloud'
    cfgA.gemini.apiKey = 'AIzaSyTestKeyAAA1111'

    const cfgB = createDefaultConfig()
    cfgB.activeProvider = 'gemini'
    cfgB.aiRoutingMode = 'cloud'
    cfgB.gemini.apiKey = 'AIzaSyTestKeyBBB2222'

    expect(fingerprintApiKey('gemini', cfgA.gemini.apiKey)).not.toBe(
      fingerprintApiKey('gemini', cfgB.gemini.apiKey)
    )
    expect(fingerprintApiKey('gemini', cfgA.gemini.apiKey)).not.toContain('AAA1111')

    tracker.recordEvent(
      { lane: 'chat', provider: 'gemini', apiKey: cfgA.gemini.apiKey, model: 'gemini-4-hydrogen', status: 200, tokens: 320 },
      now
    )
    tracker.recordEvent(
      { lane: 'voice', provider: 'gemini', apiKey: cfgA.gemini.apiKey, model: 'gemini-4-hydrogen', status: 200, tokens: 180 },
      now + 1000
    )

    const snapA = tracker.getSnapshot(cfgA, 'gemini-4-hydrogen', false, now + 2000)
    expect(snapA.sharedQuotaPool).toBe(true)
    expect(snapA.chat.rpmUsed).toBe(1)
    expect(snapA.chat.tpmUsed).toBe(320)
    expect(snapA.voice.rpmUsed).toBe(1)
    expect(snapA.voice.tpmUsed).toBe(180)
    expect(snapA.combinedRpmUsed).toBe(2)
    expect(snapA.combinedRpdUsed).toBe(2)

    const snapB = tracker.getSnapshot(cfgB, 'gemini-4-hydrogen', false, now + 2000)
    expect(snapB.chat.rpmUsed).toBe(0)
    expect(snapB.voice.rpmUsed).toBe(0)
    expect(snapB.combinedRpmUsed).toBe(0)
  })

  it('prunes rolling 60s RPM window while keeping daily RPD counters', () => {
    const tracker = new RateLimitTracker(null)
    const now = 1_700_000_000_000
    const cfg = createDefaultConfig()
    cfg.activeProvider = 'gemini'
    cfg.aiRoutingMode = 'cloud'
    cfg.gemini.apiKey = 'AIzaSyWindowTest9999'

    tracker.recordEvent(
      { lane: 'chat', provider: 'gemini', apiKey: cfg.gemini.apiKey, model: 'gemini-4-hydrogen', status: 200, tokens: 100 },
      now
    )
    const later = tracker.getSnapshot(cfg, 'gemini-4-hydrogen', false, now + 65_000)
    expect(later.chat.rpmUsed).toBe(0)
    expect(later.chat.rpdUsed).toBe(1)
    expect(later.chat.tokensToday).toBe(100)
  })

  it('reads exact OpenAI-compatible x-ratelimit-* headers and retry-after', () => {
    const headers = new Headers({
      'x-ratelimit-limit-requests': '100',
      'x-ratelimit-remaining-requests': '92',
      'x-ratelimit-limit-tokens': '60000',
      'x-ratelimit-remaining-tokens': '58400',
      'retry-after': '12'
    })
    const parsed = parseRateLimitHeaders(headers)
    expect(parsed).toEqual({
      limitRequests: 100,
      remainingRequests: 92,
      limitTokens: 60000,
      remainingTokens: 58400,
      retryAfterMs: 12000
    })

    const tracker = new RateLimitTracker(null)
    const now = 1_700_000_000_000
    const cfg = createDefaultConfig()
    cfg.activeProvider = 'custom'
    cfg.aiRoutingMode = 'cloud'
    cfg.custom.baseUrl = 'https://api.example.com/v1'
    cfg.custom.apiKey = 'sk-test-12345678'
    cfg.custom.model = 'gpt-4o-mini'

    tracker.recordEvent(
      { lane: 'chat', provider: 'custom', apiKey: cfg.custom.apiKey, model: 'gpt-4o-mini', status: 429, headers },
      now
    )
    const snap = tracker.getSnapshot(cfg, 'gpt-4o-mini', false, now + 1000)
    expect(snap.chat.limitSource).toBe('headers')
    expect(snap.chat.rpmLimit).toBe(100)
    expect(snap.chat.tpmLimit).toBe(60000)
    expect(snap.chat.cooldownUntilMs).toBe(now + 12000)
  })

  it('parses Gemini 429 retryDelay strings accurately and reports local unlimited modes', () => {
    expect(parseGeminiRetryDelayMs('{"error":{"details":[{"retryDelay":"42s"}]}}')).toBe(42000)
    expect(parseGeminiRetryDelayMs('Quota exceeded. Please retry in 18.5s.')).toBe(18500)
    expect(parseGeminiRetryDelayMs('no delay here')).toBeNull()

    const tracker = new RateLimitTracker(null)
    const cfg = createDefaultConfig()
    cfg.aiRoutingMode = 'local'
    const snap = tracker.getSnapshot(cfg, 'gemma-3-4b', true)
    expect(snap.chat.mode).toBe('local')
    expect(snap.voice.mode).toBe('local')
  })
})
