import { ProviderTestResult } from '@shared/types'
import { RateLimitTracker } from '../rateLimitTracker'
import { normalizeOpenAIBaseUrl, parseSSEStream } from './streamUtils'
import { AssistantProvider, ProviderMessage } from './types'

export class OpenAICompatibleProvider implements AssistantProvider {
  public readonly id = 'custom' as const
  private readonly normalizedBaseUrl: string

  constructor(
    baseUrl: string,
    private readonly apiKey: string,
    private readonly model: string,
    private readonly rateLimitTracker?: RateLimitTracker,
    private readonly isLocalRuntime = false
  ) {
    this.normalizedBaseUrl = normalizeOpenAIBaseUrl(baseUrl)
  }

  public async sendMessage(
    messages: ProviderMessage[],
    onChunk: (delta: string) => void,
    signal: AbortSignal
  ): Promise<{ fullText: string; latencyMs: number }> {
    const modelName = this.model.trim()
    if (!modelName) {
      throw new Error('Custom provider model name is missing. Configure it in Settings.')
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    }
    if (this.apiKey.trim()) {
      headers.Authorization = `Bearer ${this.apiKey.trim()}`
    }

    const startedAt = Date.now()
    const response = await fetch(`${this.normalizedBaseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: modelName,
        messages: messages.map((m) => ({ role: m.role, content: m.content })),
        stream: true
      }),
      signal
    })

    if (!response.ok) {
      const errText = await response.text().catch(() => '')
      this.rateLimitTracker?.recordEvent({
        lane: 'chat',
        provider: 'custom',
        apiKey: this.apiKey,
        model: modelName,
        status: response.status,
        headers: response.headers,
        isLocal: this.isLocalRuntime
      })
      throw new Error(
        `Custom endpoint error (${response.status}): ${errText || response.statusText}`
      )
    }

    if (!response.body) {
      throw new Error('Custom endpoint returned an empty response stream.')
    }

    let fullText = ''
    let totalTokens = 0
    const reader = response.body.getReader()
    await parseSSEStream(
      reader,
      (payload) => {
        try {
          const parsed = JSON.parse(payload) as {
            choices?: Array<{ delta?: { content?: string }; message?: { content?: string } }>
            usage?: { total_tokens?: number }
            error?: { message?: string }
          }
          if (parsed.error?.message) {
            throw new Error(parsed.error.message)
          }
          if (typeof parsed.usage?.total_tokens === 'number') {
            totalTokens = Math.max(totalTokens, parsed.usage.total_tokens)
          }
          const delta =
            parsed.choices?.[0]?.delta?.content ?? parsed.choices?.[0]?.message?.content
          if (typeof delta === 'string' && delta.length > 0) {
            fullText += delta
            onChunk(delta)
          }
        } catch (err) {
          if (err instanceof SyntaxError) return
          throw err
        }
      },
      signal
    )

    this.rateLimitTracker?.recordEvent({
      lane: 'chat',
      provider: 'custom',
      apiKey: this.apiKey,
      model: modelName,
      status: response.status,
      headers: response.headers,
      tokens: totalTokens,
      isLocal: this.isLocalRuntime
    })

    return {
      fullText,
      latencyMs: Date.now() - startedAt
    }
  }

  public async listModels(): Promise<string[]> {
    const headers: Record<string, string> = {}
    if (this.apiKey.trim()) {
      headers.Authorization = `Bearer ${this.apiKey.trim()}`
    }

    const response = await fetch(`${this.normalizedBaseUrl}/models`, {
      method: 'GET',
      headers
    })

    if (!response.ok) {
      throw new Error(`Endpoint /models returned HTTP ${response.status}`)
    }

    const data = (await response.json()) as {
      data?: Array<{ id?: string }>
    }
    return (data.data ?? []).map((m) => m.id ?? '').filter(Boolean)
  }

  public async testConnection(): Promise<ProviderTestResult> {
    const headers: Record<string, string> = {}
    if (this.apiKey.trim()) {
      headers.Authorization = `Bearer ${this.apiKey.trim()}`
    }

    const startedAt = Date.now()
    try {
      const modelsResp = await fetch(`${this.normalizedBaseUrl}/models`, {
        method: 'GET',
        headers
      })
      const latencyMs = Date.now() - startedAt
      if (modelsResp.ok) {
        const data = (await modelsResp.json()) as { data?: Array<{ id?: string }> }
        const count = data.data?.length ?? 0
        return {
          ok: true,
          latencyMs,
          message: `Connected to ${this.normalizedBaseUrl} (${count} model${count === 1 ? '' : 's'})`,
          model: this.model || data.data?.[0]?.id
        }
      }

      if (modelsResp.status === 404 && this.model.trim()) {
        // Fallback probe for servers that disable GET /models
        const probeResp = await fetch(`${this.normalizedBaseUrl}/chat/completions`, {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: this.model.trim(),
            messages: [{ role: 'user', content: 'ping' }],
            max_tokens: 4,
            stream: false
          })
        })
        const probeLatency = Date.now() - startedAt
        if (probeResp.ok) {
          return {
            ok: true,
            latencyMs: probeLatency,
            message: `Connected to ${this.normalizedBaseUrl} (${this.model.trim()})`,
            model: this.model.trim()
          }
        }
        return {
          ok: false,
          latencyMs: probeLatency,
          message: `Endpoint returned HTTP ${probeResp.status}`,
          model: this.model.trim()
        }
      }

      return {
        ok: false,
        latencyMs,
        message: `Endpoint returned HTTP ${modelsResp.status}`,
        model: this.model
      }
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - startedAt,
        message: err instanceof Error ? err.message : 'Failed to connect to custom endpoint',
        model: this.model
      }
    }
  }
}
