import { PersonaSpec } from '../data/wiggyData'

export type WebProviderMode = 'demo' | 'gemini' | 'ollama'

export interface WebProviderConfig {
  mode: WebProviderMode
  geminiApiKey: string
  geminiModel: string
  ollamaUrl: string
  ollamaModel: string
}

export interface WebMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  inputMode: 'typed' | 'voice'
  latencyMs?: number
  createdAt: number
}

export interface WebSession {
  id: string
  title: string
  personaId: PersonaSpec['id']
  pinned: boolean
  updatedAt: number
  messages: WebMessage[]
}

const CONFIG_KEY = 'wiggyassi.web.v1.config'
const SESSIONS_KEY = 'wiggyassi.web.v1.sessions'

export const DEFAULT_WEB_CONFIG: WebProviderConfig = {
  mode: 'demo',
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  ollamaUrl: 'http://localhost:11434',
  ollamaModel: 'llama3.2'
}

export function loadProviderConfig(): WebProviderConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY)
    if (!raw) return DEFAULT_WEB_CONFIG
    return { ...DEFAULT_WEB_CONFIG, ...JSON.parse(raw) }
  } catch {
    return DEFAULT_WEB_CONFIG
  }
}

export function saveProviderConfig(cfg: WebProviderConfig): void {
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg))
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSessions(): WebSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveSessions(sessions: WebSession[]): void {
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions.slice(0, 30)))
  } catch {
    // Ignore storage quota errors
  }
}

function buildContextualDemoReply(prompt: string, persona: PersonaSpec): string {
  const lower = prompt.toLowerCase()
  if (lower.includes('transcri') || lower.includes('lag') || lower.includes('voice')) {
    return [
      `In **${persona.name}** mode, live transcription runs in two tight passes:`,
      '',
      '1. **Rolling 950ms snapshots** capture partial Opus frames once Voice Activity Detection crosses threshold, letting the overlay render settled prefix words in white and live incoming tokens in Electric Indigo.',
      '2. **AbortController cancellation** aborts any superseded HTTP partial call immediately when newer audio arrives, then runs a final verbatim pass after 1.3s of trailing silence.',
      '',
      'If offline, WiggyAssi routes the resampled 16 kHz PCM WAV buffer into Windows `System.Speech` with zero cloud calls.'
    ].join('\n')
  }

  if (lower.includes('piper') || lower.includes('length_scale') || lower.includes('resamp')) {
    return [
      `Adjusting playback speed via Web Audio resampling shifts vocal formants and introduces unnatural pitch artifacts.`,
      '',
      `Instead, WiggyAssi passes native \`--length_scale ${persona.lengthScale.toFixed(2)}\` alongside \`--noise_scale 0.62\` directly to **Piper TTS (MIT)**, then runs the decoded WAV buffer through a 3-band studio EQ and a \`-4 dB\` **DynamicsCompressorNode** limiter while prefetching the next sentence concurrently.`
    ].join('\n')
  }

  if (lower.includes('security') || lower.includes('ipc') || lower.includes('electron')) {
    return [
      `WiggyAssi enforces strict Chromium process isolation:`,
      '',
      '- **Renderer windows** run with `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true`.',
      '- **Preload bridge** exposes only explicit methods under `window.jarvisAPI`.',
      '- **Secret storage** encrypts API keys in the Main Process via Windows DPAPI (`safeStorage`), returning only masked prefixes to UI components.'
    ].join('\n')
  }

  return `${persona.sampleReply} Switch providers anytime in Settings to route prompts directly to your own Google Gemini key or a local Ollama instance.`
}

export async function streamAssistantResponse(params: {
  prompt: string
  persona: PersonaSpec
  history: WebMessage[]
  config: WebProviderConfig
  signal: AbortSignal
  onDelta: (fullText: string) => void
}): Promise<{ fullText: string; latencyMs: number }> {
  const { prompt, persona, history, config, signal, onDelta } = params
  const startedAt = performance.now()

  if (config.mode === 'gemini' && config.geminiApiKey.trim()) {
    const model = config.geminiModel.trim() || 'gemini-2.5-flash'
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:streamGenerateContent?alt=sse`

    const contents = [
      ...history.slice(-8).map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      })),
      { role: 'user', parts: [{ text: prompt }] }
    ]

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': config.geminiApiKey.trim()
      },
      signal,
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: `${persona.systemPrompt} Keep responses concise and well-structured.` }]
        },
        contents
      })
    })

    if (!res.ok || !res.body) {
      const errText = await res.text().catch(() => '')
      throw new Error(`Gemini error (${res.status}): ${errText || res.statusText}`)
    }

    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let fullText = ''

    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''

      for (const rawLine of lines) {
        const line = rawLine.trim()
        if (!line.startsWith('data:')) continue
        const jsonStr = line.slice(5).trim()
        if (!jsonStr || jsonStr === '[DONE]') continue
        try {
          const parsed = JSON.parse(jsonStr) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
          }
          const delta = (parsed.candidates?.[0]?.content?.parts ?? [])
            .map((p) => p.text ?? '')
            .join('')
          if (delta) {
            fullText += delta
            onDelta(fullText)
          }
        } catch {
          // Ignore incomplete SSE chunks
        }
      }
    }

    return { fullText: fullText.trim(), latencyMs: Math.round(performance.now() - startedAt) }
  }

  if (config.mode === 'ollama') {
    const base = (config.ollamaUrl.trim() || 'http://localhost:11434').replace(/\/+$/, '')
    const res = await fetch(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        model: config.ollamaModel.trim() || 'llama3.2',
        stream: true,
        messages: [
          { role: 'system', content: persona.systemPrompt },
          ...history.slice(-8).map((m) => ({ role: m.role, content: m.content })),
          { role: 'user', content: prompt }
        ]
      })
    })

    if (!res.ok || !res.body) {
      throw new Error(`Ollama returned HTTP ${res.status}. Ensure CORS or local server is reachable.`)
    }

    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let fullText = ''

    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''

      for (const rawLine of lines) {
        const line = rawLine.trim()
        if (!line) continue
        try {
          const parsed = JSON.parse(line) as { message?: { content?: string } }
          if (parsed.message?.content) {
            fullText += parsed.message.content
            onDelta(fullText)
          }
        } catch {
          // Ignore malformed chunk
        }
      }
    }

    return { fullText: fullText.trim(), latencyMs: Math.round(performance.now() - startedAt) }
  }

  // Interactive zero-config demo stream
  const demoText = buildContextualDemoReply(prompt, persona)
  const words = demoText.split(/(\s+)/)
  let acc = ''
  for (let i = 0; i < words.length; i++) {
    if (signal.aborted) {
      throw new DOMException('Aborted', 'AbortError')
    }
    acc += words[i]
    if (i % 2 === 0 || i === words.length - 1) {
      onDelta(acc)
      await new Promise((r) => setTimeout(r, 24))
    }
  }
  return { fullText: demoText, latencyMs: Math.round(performance.now() - startedAt) }
}
