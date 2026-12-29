import { GEMINI_PRESET_MODELS, ProviderTestResult } from '@shared/types'
import { parseGeminiRetryDelayMs, RateLimitTracker } from '../rateLimitTracker'
import { parseSSEStream } from './streamUtils'
import { AssistantProvider, ProviderMessage } from './types'

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta'

export class GeminiProvider implements AssistantProvider {
  public readonly id = 'gemini' as const

  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    private readonly rateLimitTracker?: RateLimitTracker
  ) {}

  public async sendMessage(
    messages: ProviderMessage[],
    onChunk: (delta: string) => void,
    signal: AbortSignal
  ): Promise<{ fullText: string; latencyMs: number }> {
    const key = this.apiKey.trim()
    if (!key) {
      throw new Error('Google Gemini API key is missing. Add it in Providers & API Keys.')
    }

    const modelId = this.model.trim() || 'gemini-4-hydrogen'
    const systemText = messages
      .filter((m) => m.role === 'system' && m.content.trim())
      .map((m) => m.content)
      .join('\n\n')

    const contents = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      }))

    const body: Record<string, unknown> = {
      contents,
      generationConfig: {
        temperature: 0.7
      }
    }

    if (systemText) {
      body.systemInstruction = { parts: [{ text: systemText }] }
    }

    const startedAt = Date.now()
    const url = `${GEMINI_API_BASE}/models/${encodeURIComponent(modelId)}:streamGenerateContent?alt=sse`
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key
      },
      body: JSON.stringify(body),
      signal
    })

    if (!response.ok) {
      const errBody = await response.text().catch(() => '')
      this.rateLimitTracker?.recordEvent({
        lane: 'chat',
        provider: 'gemini',
        apiKey: key,
        model: modelId,
        status: response.status,
        headers: response.headers,
        retryAfterMs: parseGeminiRetryDelayMs(errBody)
      })
      throw new Error(formatGeminiHttpError(response.status, errBody, modelId))
    }

    if (!response.body) {
      throw new Error('Gemini returned an empty response stream.')
    }

    let fullText = ''
    let totalTokens = 0
    const reader = response.body.getReader()
    await parseSSEStream(
      reader,
      (payload) => {
        try {
          const parsed = JSON.parse(payload) as {
            candidates?: Array<{
              content?: { parts?: Array<{ text?: string }> }
            }>
            usageMetadata?: { totalTokenCount?: number }
            error?: { message?: string }
          }
          if (parsed.error?.message) {
            throw new Error(parsed.error.message)
          }
          if (typeof parsed.usageMetadata?.totalTokenCount === 'number') {
            totalTokens = Math.max(totalTokens, parsed.usageMetadata.totalTokenCount)
          }
          const parts = parsed.candidates?.[0]?.content?.parts ?? []
          for (const part of parts) {
            if (typeof part.text === 'string' && part.text.length > 0) {
              fullText += part.text
              onChunk(part.text)
            }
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
      provider: 'gemini',
      apiKey: key,
      model: modelId,
      status: response.status,
      headers: response.headers,
      tokens: totalTokens
    })

    return {
      fullText,
      latencyMs: Date.now() - startedAt
    }
  }

  public async listModels(): Promise<string[]> {
    const key = this.apiKey.trim()
    if (!key) {
      throw new Error('Enter a Gemini API key first to fetch available models.')
    }

    const response = await fetch(`${GEMINI_API_BASE}/models?pageSize=100`, {
      method: 'GET',
      headers: {
        'x-goog-api-key': key
      }
    })

    if (!response.ok) {
      const errBody = await response.text().catch(() => '')
      throw new Error(formatGeminiHttpError(response.status, errBody, this.model))
    }

    const data = (await response.json()) as {
      models?: Array<{
        name?: string
        supportedGenerationMethods?: string[]
      }>
    }

    const fetched = (data.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
      .map((m) => (m.name ?? '').replace(/^models\//, ''))
      .filter(Boolean)

    const merged = new Set<string>([
      ...GEMINI_PRESET_MODELS.map((p) => p.id),
      ...fetched
    ])
    return Array.from(merged)
  }

  public async testConnection(): Promise<ProviderTestResult> {
    const key = this.apiKey.trim()
    const modelId = this.model.trim() || 'gemini-4-hydrogen'
    if (!key) {
      return {
        ok: false,
        latencyMs: 0,
        message: 'Gemini API key is missing.',
        model: modelId
      }
    }

    const startedAt = Date.now()
    try {
      const response = await fetch(
        `${GEMINI_API_BASE}/models/${encodeURIComponent(modelId)}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': key
          },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: 'Reply with OK.' }] }],
            generationConfig: { maxOutputTokens: 8, temperature: 0 }
          })
        }
      )
      const latencyMs = Date.now() - startedAt
      if (!response.ok) {
        const errBody = await response.text().catch(() => '')
        return {
          ok: false,
          latencyMs,
          message: formatGeminiHttpError(response.status, errBody, modelId),
          model: modelId
        }
      }
      return {
        ok: true,
        latencyMs,
        message: `Connected to Gemini (${modelId})`,
        model: modelId
      }
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - startedAt,
        message: err instanceof Error ? err.message : 'Network error reaching Gemini API',
        model: modelId
      }
    }
  }
}

function formatGeminiHttpError(status: number, body: string, modelId: string): string {
  try {
    const parsed = JSON.parse(body) as { error?: { message?: string } }
    if (parsed.error?.message) {
      return `Gemini (${status}): ${parsed.error.message}`
    }
  } catch {
    // Ignore JSON parse errors
  }
  if (status === 401 || status === 403) {
    return `Gemini authentication failed (${status}). Verify your API key.`
  }
  if (status === 404) {
    return `Gemini model "${modelId}" was not found (404). Try selecting another preset or custom model ID.`
  }
  return `Gemini request failed with HTTP ${status}.`
}
