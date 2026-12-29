import {
  AiRoutingMode,
  AppConfig,
  AssistantStatus,
  ConfigUpdatePatch,
  ModelListResult,
  ProviderTestResult,
  ProviderType
} from '@shared/types'
import { ConfigStore, getEffectiveModel } from '../configStore'
import { LocalLlmManager } from '../localLlmManager'
import { RateLimitTracker } from '../rateLimitTracker'
import { GeminiProvider } from './geminiProvider'
import { OllamaProvider } from './ollamaProvider'
import { OpenAICompatibleProvider } from './openaiCompatibleProvider'
import { AssistantProvider, ProviderMessage } from './types'

const CLOUD_CUES_RE =
  /\b(latest|today|yesterday|news|current|currently|live|weather|forecast|stock|price|score|release|search (the )?(web|online|internet)|search for|lookup|google|internet|web|2025|2026|who is|what happened|explain in detail|deep dive|research|compare)\b/i

const INDIC_CLOUD_CUES_RE =
  /(తాజా|వార్తలు|ధర|వాతావరణం|ఈరోజు|ఇప్పుడు|తాజా సమాచారం|ताज़ा|ताजा|खबर|खबरें|मौसम|कीमत|आज|अभी)/

export function classifyHybridRoute(
  prompt: string,
  opts: { routingMode: AiRoutingMode; hasCloud: boolean; hasLocal: boolean }
): { route: 'local' | 'cloud'; reason: string } {
  if (opts.routingMode === 'local') {
    return { route: 'local', reason: 'Local-Only mode selected' }
  }
  if (opts.routingMode === 'cloud') {
    if (opts.hasCloud) return { route: 'cloud', reason: 'Cloud-First mode selected' }
    if (opts.hasLocal) return { route: 'local', reason: 'Cloud unconfigured, routed locally' }
    return { route: 'cloud', reason: 'Cloud-First mode selected' }
  }

  // Hybrid Auto Mode
  if (!opts.hasCloud && opts.hasLocal) {
    return { route: 'local', reason: 'Hybrid (no cloud key, using on-device AI)' }
  }
  if (opts.hasCloud && !opts.hasLocal) {
    return { route: 'cloud', reason: 'Hybrid (no local model downloaded yet, using cloud)' }
  }
  if (!opts.hasCloud && !opts.hasLocal) {
    return { route: 'cloud', reason: 'No provider ready' }
  }

  const trimmed = prompt.trim()
  if (CLOUD_CUES_RE.test(trimmed) || INDIC_CLOUD_CUES_RE.test(trimmed) || trimmed.length > 360) {
    return { route: 'cloud', reason: 'Live/complex query routed to Cloud API' }
  }
  return { route: 'local', reason: 'Fast conversational query handled on-device' }
}

export class ProviderManager {
  private activeAbort: AbortController | null = null
  private status: AssistantStatus = 'ready'
  private lastLatencyMs: number | null = null
  private latencySamples: number[] = []
  private localLlmManager?: LocalLlmManager
  private rateLimitTracker?: RateLimitTracker

  constructor(private readonly configStore: ConfigStore) {
    this.syncInitialStatus()
  }

  public setLocalLlmManager(manager: LocalLlmManager): void {
    this.localLlmManager = manager
  }

  public setRateLimitTracker(tracker: RateLimitTracker): void {
    this.rateLimitTracker = tracker
  }

  public syncInitialStatus(): void {
    const cfg = this.configStore.getConfig()
    const hasLocal = Boolean(this.localLlmManager?.hasAnyReadyLocalModelSync())
    const hasCloud = this.hasCloudConfigured(cfg)
    if (cfg.aiRoutingMode === 'local') {
      this.status = hasLocal ? 'ready' : 'offline'
    } else if (cfg.aiRoutingMode === 'cloud') {
      this.status = hasCloud ? 'ready' : 'offline'
    } else {
      this.status = hasCloud || hasLocal ? 'ready' : 'offline'
    }
  }

  public hasCloudConfigured(cfg: AppConfig): boolean {
    if (cfg.activeProvider === 'gemini' && cfg.gemini.apiKey.trim()) return true
    if (cfg.activeProvider === 'custom' && cfg.custom.baseUrl.trim()) return true
    if (cfg.gemini.apiKey.trim()) return true
    return false
  }

  public getStatus(): AssistantStatus {
    return this.status
  }

  public isStreaming(): boolean {
    return this.activeAbort !== null
  }

  public getLastLatencyMs(): number | null {
    return this.lastLatencyMs
  }

  public getAverageLatencyMs(): number | null {
    if (this.latencySamples.length === 0) return null
    const sum = this.latencySamples.reduce((a, b) => a + b, 0)
    return Math.round(sum / this.latencySamples.length)
  }

  public createProvider(config: AppConfig, provider?: ProviderType): AssistantProvider {
    const target = provider ?? config.activeProvider
    if (target === 'gemini') {
      return new GeminiProvider(
        config.gemini.apiKey,
        getEffectiveModel(config, 'gemini'),
        this.rateLimitTracker
      )
    }
    if (target === 'ollama') {
      return new OllamaProvider(config.ollama.baseUrl, config.ollama.model)
    }
    return new OpenAICompatibleProvider(
      config.custom.baseUrl,
      config.custom.apiKey,
      config.custom.model,
      this.rateLimitTracker,
      false
    )
  }

  private async resolveRouteProvider(
    cfg: AppConfig,
    latestUserPrompt: string
  ): Promise<{
    provider: AssistantProvider
    routeUsed: 'local' | 'cloud'
    modelLabel: string
    providerType: ProviderType
  }> {
    const hasCloud = this.hasCloudConfigured(cfg)
    const hasLocal = Boolean(this.localLlmManager?.hasAnyReadyLocalModelSync())
    const decision = classifyHybridRoute(latestUserPrompt, {
      routingMode: cfg.aiRoutingMode,
      hasCloud,
      hasLocal
    })

    if (decision.route === 'local' && this.localLlmManager) {
      if (cfg.localLlm.runtime === 'ollama' && cfg.ollama.model.trim()) {
        return {
          provider: new OllamaProvider(cfg.ollama.baseUrl, cfg.ollama.model),
          routeUsed: 'local',
          modelLabel: cfg.ollama.model,
          providerType: 'ollama'
        }
      }
      const ensure = await this.localLlmManager.ensureActiveServerRunning()
      if (ensure.ok) {
        return {
          provider: new OpenAICompatibleProvider(
            this.localLlmManager.getActiveOpenAIBaseUrl(),
            '',
            cfg.localLlm.activeModelId,
            this.rateLimitTracker,
            true
          ),
          routeUsed: 'local',
          modelLabel: cfg.localLlm.activeModelId,
          providerType: 'custom'
        }
      }
      if (cfg.aiRoutingMode === 'local') {
        throw new Error(
          ensure.error ||
            'No local AI model ready. Open Local AI & Models to download Gemma 3 4B or select an Ollama model.'
        )
      }
    }

    // Cloud route (prefer active cloud provider, else Gemini if key exists)
    if (cfg.activeProvider === 'custom' && cfg.custom.baseUrl.trim()) {
      return {
        provider: new OpenAICompatibleProvider(
          cfg.custom.baseUrl,
          cfg.custom.apiKey,
          cfg.custom.model,
          this.rateLimitTracker,
          false
        ),
        routeUsed: 'cloud',
        modelLabel: cfg.custom.model || 'custom',
        providerType: 'custom'
      }
    }
    if (cfg.gemini.apiKey.trim()) {
      const m = getEffectiveModel(cfg, 'gemini')
      return {
        provider: new GeminiProvider(cfg.gemini.apiKey, m, this.rateLimitTracker),
        routeUsed: 'cloud',
        modelLabel: m,
        providerType: 'gemini'
      }
    }
    return {
      provider: this.createProvider(cfg),
      routeUsed: cfg.activeProvider === 'ollama' ? 'local' : 'cloud',
      modelLabel: getEffectiveModel(cfg),
      providerType: cfg.activeProvider
    }
  }

  public async streamChat(
    messages: ProviderMessage[],
    onChunk: (delta: string) => void
  ): Promise<{
    fullText: string
    latencyMs: number
    aborted: boolean
    routeUsed: 'local' | 'cloud'
    modelLabel: string
    providerType: ProviderType
  }> {
    this.stopActiveStream()
    const controller = new AbortController()
    this.activeAbort = controller
    this.status = 'thinking'

    const cfg = this.configStore.getConfig()
    const latestUser = [...messages].reverse().find((m) => m.role === 'user')?.content ?? ''
    const resolved = await this.resolveRouteProvider(cfg, latestUser)

    try {
      const result = await resolved.provider.sendMessage(messages, onChunk, controller.signal)
      this.lastLatencyMs = result.latencyMs
      this.latencySamples.push(result.latencyMs)
      if (this.latencySamples.length > 25) {
        this.latencySamples.shift()
      }
      this.status = 'ready'
      return {
        ...result,
        aborted: false,
        routeUsed: resolved.routeUsed,
        modelLabel: resolved.modelLabel,
        providerType: resolved.providerType
      }
    } catch (err) {
      if (controller.signal.aborted) {
        this.status = 'ready'
        return {
          fullText: '',
          latencyMs: 0,
          aborted: true,
          routeUsed: resolved.routeUsed,
          modelLabel: resolved.modelLabel,
          providerType: resolved.providerType
        }
      }
      this.status = 'error'
      throw err
    } finally {
      if (this.activeAbort === controller) {
        this.activeAbort = null
      }
    }
  }

  public stopActiveStream(): void {
    if (this.activeAbort) {
      this.activeAbort.abort()
      this.activeAbort = null
      this.status = 'ready'
    }
  }

  public async testConnection(overridePatch?: ConfigUpdatePatch): Promise<ProviderTestResult> {
    const base = this.configStore.getConfig()
    const effective = overridePatch ? this.configStore.applyPatch(base, overridePatch) : base
    const provider = this.createProvider(effective)
    const result = await provider.testConnection()
    if (result.ok) {
      this.lastLatencyMs = result.latencyMs
      this.status = 'ready'
    } else {
      this.status = 'error'
    }
    return result
  }

  public async listModels(
    providerType: ProviderType,
    overridePatch?: ConfigUpdatePatch
  ): Promise<ModelListResult> {
    const base = this.configStore.getConfig()
    const effective = overridePatch ? this.configStore.applyPatch(base, overridePatch) : base
    const provider = this.createProvider(effective, providerType)
    if (!provider.listModels) {
      return { ok: false, models: [], error: 'Model listing is not supported by this provider.' }
    }
    try {
      const models = await provider.listModels()
      return { ok: true, models }
    } catch (err) {
      return {
        ok: false,
        models: [],
        error: err instanceof Error ? err.message : 'Failed to fetch models'
      }
    }
  }
}
