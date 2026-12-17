import {
  AppConfig,
  AssistantStatus,
  ConfigUpdatePatch,
  ModelListResult,
  ProviderTestResult,
  ProviderType
} from '@shared/types'
import { ConfigStore, getEffectiveModel } from '../configStore'
import { GeminiProvider } from './geminiProvider'
import { OllamaProvider } from './ollamaProvider'
import { OpenAICompatibleProvider } from './openaiCompatibleProvider'
import { AssistantProvider, ProviderMessage } from './types'

export class ProviderManager {
  private activeAbort: AbortController | null = null
  private status: AssistantStatus = 'ready'
  private lastLatencyMs: number | null = null
  private latencySamples: number[] = []

  constructor(private readonly configStore: ConfigStore) {
    this.syncInitialStatus()
  }

  public syncInitialStatus(): void {
    const cfg = this.configStore.getConfig()
    if (cfg.activeProvider === 'gemini' && !cfg.gemini.apiKey.trim()) {
      this.status = 'offline'
    } else if (cfg.activeProvider === 'custom' && !cfg.custom.baseUrl.trim()) {
      this.status = 'offline'
    } else {
      this.status = 'ready'
    }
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
      return new GeminiProvider(config.gemini.apiKey, getEffectiveModel(config, 'gemini'))
    }
    if (target === 'ollama') {
      return new OllamaProvider(config.ollama.baseUrl, config.ollama.model)
    }
    return new OpenAICompatibleProvider(
      config.custom.baseUrl,
      config.custom.apiKey,
      config.custom.model
    )
  }

  public async streamChat(
    messages: ProviderMessage[],
    onChunk: (delta: string) => void
  ): Promise<{ fullText: string; latencyMs: number; aborted: boolean }> {
    this.stopActiveStream()
    const controller = new AbortController()
    this.activeAbort = controller
    this.status = 'thinking'

    const provider = this.createProvider(this.configStore.getConfig())
    try {
      const result = await provider.sendMessage(messages, onChunk, controller.signal)
      this.lastLatencyMs = result.latencyMs
      this.latencySamples.push(result.latencyMs)
      if (this.latencySamples.length > 25) {
        this.latencySamples.shift()
      }
      this.status = 'ready'
      return { ...result, aborted: false }
    } catch (err) {
      if (controller.signal.aborted) {
        this.status = 'ready'
        return { fullText: '', latencyMs: 0, aborted: true }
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
