import { ProviderTestResult } from '@shared/types'
import { parseNDJSONStream } from './streamUtils'
import { AssistantProvider, ProviderMessage } from './types'

export class OllamaProvider implements AssistantProvider {
  public readonly id = 'ollama' as const
  private readonly baseUrl: string

  constructor(
    baseUrl: string,
    private readonly model: string
  ) {
    this.baseUrl = (baseUrl.trim() || 'http://localhost:11434').replace(/\/+$/, '')
  }

  public async sendMessage(
    messages: ProviderMessage[],
    onChunk: (delta: string) => void,
    signal: AbortSignal
  ): Promise<{ fullText: string; latencyMs: number }> {
    const modelName = this.model.trim()
    if (!modelName) {
      throw new Error('No Ollama model selected. Click "Refresh Local Models" in Settings.')
    }

    const startedAt = Date.now()
    const response = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: modelName,
        messages: messages.map((m) => ({ role: m.role, content: m.content })),
        stream: true
      }),
      signal
    })

    if (!response.ok) {
      const errText = await response.text().catch(() => '')
      throw new Error(
        `Ollama error (${response.status}): ${errText || 'Ensure Ollama is running and the model is pulled.'}`
      )
    }

    if (!response.body) {
      throw new Error('Ollama returned an empty response stream.')
    }

    let fullText = ''
    const reader = response.body.getReader()
    await parseNDJSONStream(
      reader,
      (obj) => {
        const chunk = obj as { message?: { content?: string }; error?: string }
        if (chunk.error) {
          throw new Error(`Ollama: ${chunk.error}`)
        }
        const delta = chunk.message?.content
        if (typeof delta === 'string' && delta.length > 0) {
          fullText += delta
          onChunk(delta)
        }
      },
      signal
    )

    return {
      fullText,
      latencyMs: Date.now() - startedAt
    }
  }

  public async listModels(): Promise<string[]> {
    const response = await fetch(`${this.baseUrl}/api/tags`, {
      method: 'GET'
    })
    if (!response.ok) {
      throw new Error(`Ollama /api/tags returned HTTP ${response.status}`)
    }
    const data = (await response.json()) as {
      models?: Array<{ name?: string }>
    }
    return (data.models ?? []).map((m) => m.name ?? '').filter(Boolean)
  }

  public async testConnection(): Promise<ProviderTestResult> {
    const startedAt = Date.now()
    try {
      const models = await this.listModels()
      const latencyMs = Date.now() - startedAt
      const target = this.model.trim()
      if (target && models.length > 0 && !models.includes(target)) {
        return {
          ok: true,
          latencyMs,
          message: `Ollama reachable (${models.length} models), but "${target}" is not pulled locally.`,
          model: target
        }
      }
      return {
        ok: true,
        latencyMs,
        message: `Connected to Ollama (${models.length} local model${models.length === 1 ? '' : 's'})`,
        model: target || models[0]
      }
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - startedAt,
        message:
          err instanceof Error
            ? `Cannot reach Ollama at ${this.baseUrl}: ${err.message}`
            : `Cannot reach Ollama at ${this.baseUrl}`,
        model: this.model
      }
    }
  }
}
