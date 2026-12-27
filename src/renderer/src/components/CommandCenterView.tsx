import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  Clipboard,
  Code2,
  Copy,
  CornerDownLeft,
  Cpu,
  FileText,
  Languages,
  Mic,
  MicOff,
  Pin,
  Plus,
  Sparkles,
  Square,
  Trash2,
  Wand2
} from 'lucide-react'
import {
  ChatSession,
  PublicConfig,
  SessionsState,
  TelemetrySnapshot
} from '@shared/types'
import { VoiceRecorder } from '../utils/audioRecorder'
import { MarkdownRenderer } from './MarkdownRenderer'
import { StatusOrb } from './StatusOrb'

interface CommandCenterViewProps {
  config: PublicConfig
  session: ChatSession | null
  sessionsState: SessionsState
  telemetry: TelemetrySnapshot | null
  streaming: boolean
  onSelectSession: (sessionId: string) => void
  onOpenSettings: () => void
  onOpenModels: () => void
}

interface QuickStarter {
  id: string
  title: string
  subtitle: string
  icon: React.ReactNode
  instruction: string
  useClipboard: boolean
}

const QUICK_STARTERS: QuickStarter[] = [
  {
    id: 'explain-clip',
    title: 'Explain Clipboard',
    subtitle: 'Analyze copied text or code',
    icon: <Sparkles className="h-4 w-4" />,
    instruction: 'Explain clearly what this clipboard content does and highlight key takeaways:',
    useClipboard: true
  },
  {
    id: 'refactor-clip',
    title: 'Refactor Code',
    subtitle: 'Clean up readability & edge cases',
    icon: <Code2 className="h-4 w-4" />,
    instruction: 'Review and refactor this code from my clipboard for clarity, correctness, and safety:',
    useClipboard: true
  },
  {
    id: 'telugu-greet',
    title: 'తెలుగులో మాట్లాడు',
    subtitle: 'Test native Telugu voice & reply',
    icon: <Languages className="h-4 w-4" />,
    instruction: 'నమస్కారం! ఈరోజు మీరు నాకు ఏ విధంగా సహాయం చేయగలరో చిన్నగా తెలుగులో చెప్పండి.',
    useClipboard: false
  },
  {
    id: 'hindi-greet',
    title: 'हिन्दी में बात करें',
    subtitle: 'Test native Hindi voice & reply',
    icon: <Wand2 className="h-4 w-4" />,
    instruction: 'नमस्ते! कृपया संक्षेप में हिन्दी में बताइए कि आप आज मेरी कैसे मदद कर सकते हैं।',
    useClipboard: false
  },
  {
    id: 'summarize-clip',
    title: 'Summarize Clipboard',
    subtitle: 'Extract concise bullet points',
    icon: <FileText className="h-4 w-4" />,
    instruction: 'Summarize the following clipboard content into crisp bullet points:',
    useClipboard: true
  }
]

export const CommandCenterView: React.FC<CommandCenterViewProps> = ({
  config,
  session,
  sessionsState,
  telemetry,
  streaming,
  onSelectSession,
  onOpenSettings,
  onOpenModels
}) => {
  const [prompt, setPrompt] = useState('')
  const [includeClipboard, setIncludeClipboard] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [recording, setRecording] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [audioLevel, setAudioLevel] = useState(0)
  const [errorBanner, setErrorBanner] = useState<string | null>(null)

  const feedRef = useRef<HTMLDivElement | null>(null)
  const recorderRef = useRef<VoiceRecorder | null>(null)

  const messages = useMemo(() => session?.messages ?? [], [session])

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight
    }
  }, [messages.length, messages[messages.length - 1]?.content])

  const sendPromptText = async (
    text: string,
    meta?: { inputMode?: 'voice' | 'typed'; sttEngine?: string }
  ): Promise<void> => {
    const clean = text.trim()
    if (!clean || streaming) return
    setErrorBanner(null)
    try {
      await window.jarvisAPI.chat.sendPrompt(clean, 'dashboard', meta)
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to send prompt')
    }
  }

  const handleSubmit = async (e?: React.FormEvent): Promise<void> => {
    e?.preventDefault()
    if (!prompt.trim() || streaming) return

    let finalPrompt = prompt.trim()
    if (includeClipboard) {
      try {
        const clip = (await window.jarvisAPI.clipboard.readText()).trim()
        if (clip) {
          finalPrompt = `${finalPrompt}\n\n[Clipboard Context]\n\`\`\`\n${clip.slice(0, 8000)}\n\`\`\``
        }
      } catch {
        // Ignore clipboard errors
      }
    }

    setPrompt('')
    setIncludeClipboard(false)
    await sendPromptText(finalPrompt)
  }

  const handleQuickStarter = async (starter: QuickStarter): Promise<void> => {
    if (streaming) return
    setErrorBanner(null)
    if (starter.useClipboard) {
      const clip = (await window.jarvisAPI.clipboard.readText()).trim()
      if (!clip) {
        setErrorBanner('Copy some text or code to your clipboard first.')
        return
      }
      await sendPromptText(`${starter.instruction}\n\n\`\`\`\n${clip.slice(0, 8000)}\n\`\`\``)
      return
    }
    await sendPromptText(starter.instruction)
  }

  const handleToggleVoice = async (): Promise<void> => {
    setErrorBanner(null)
    if (recording && recorderRef.current) {
      setRecording(false)
      setAudioLevel(0)
      setTranscribing(true)
      try {
        const audio = await recorderRef.current.stop()
        const res = await window.jarvisAPI.voice.transcribe({
          ...audio,
          language: config.appearance.languageMode
        })
        if (res.ok && res.text) {
          setPrompt((prev) => (prev ? `${prev} ${res.text}` : res.text ?? ''))
        } else {
          setErrorBanner(res.error || 'Voice transcription returned no text.')
        }
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : 'Voice transcription failed')
      } finally {
        setTranscribing(false)
      }
      return
    }

    try {
      if (!recorderRef.current) recorderRef.current = new VoiceRecorder()
      await recorderRef.current.start({
        onLevel: (lvl) => setAudioLevel(lvl)
      })
      setRecording(true)
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Microphone access denied')
    }
  }

  // Ctrl+M voice dictation shortcut inside Command Center
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'm') {
        e.preventDefault()
        void handleToggleVoice()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const handleCopyMessage = async (id: string, text: string): Promise<void> => {
    await window.jarvisAPI.clipboard.writeText(text)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 1600)
  }

  const missingKeyWarning =
    config.aiRoutingMode === 'cloud' &&
    config.activeProvider === 'gemini' &&
    !config.gemini.hasApiKey

  return (
    <div className="flex h-full overflow-hidden">
      {/* Compact Session Rail */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-[var(--app-border)] bg-[var(--app-sidebar)]/50">
        <div className="flex items-center justify-between border-b border-[var(--app-border)] px-3.5 py-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
            Sessions ({sessionsState.sessions.length})
          </span>
          <button
            type="button"
            onClick={() => void window.jarvisAPI.sessions.create('dashboard')}
            disabled={streaming}
            title="New Session (Ctrl+N)"
            className="inline-flex items-center gap-1 rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] px-2 py-1 text-[11px] font-medium text-[var(--app-text)] transition hover:bg-[var(--app-surface-hover)] disabled:opacity-40"
          >
            <Plus className="h-3 w-3" />
            <span>New</span>
          </button>
        </div>

        <div className="flex-1 space-y-0.5 overflow-y-auto p-2">
          {sessionsState.sessions.length === 0 ? (
            <div className="px-3 py-8 text-center text-[11px] leading-relaxed text-[var(--app-text-muted)]">
              Every widget summon or new chat creates an organized session here.
            </div>
          ) : (
            sessionsState.sessions.map((s) => {
              const isSelected = s.id === session?.id
              const qCount = s.messages.filter((m) => m.role === 'user').length
              return (
                <div
                  key={s.id}
                  className={`group flex items-center justify-between gap-1 rounded-lg px-2.5 py-2 transition ${
                    isSelected
                      ? 'bg-[var(--app-surface)] text-[var(--app-text)] border border-[var(--app-border)]'
                      : 'border border-transparent text-[var(--app-text-secondary)] hover:bg-[var(--app-surface-hover)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectSession(s.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-1.5">
                      {s.pinned && <Pin className="h-2.5 w-2.5 shrink-0 text-amber-400" />}
                      <span className="truncate text-xs font-medium">{s.title}</span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-[var(--app-text-muted)]">
                      <span>{qCount} {qCount === 1 ? 'query' : 'queries'}</span>
                      {s.origin && <span className="uppercase">· {s.origin}</span>}
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() =>
                        void window.jarvisAPI.sessions.updateMeta(s.id, { pinned: !s.pinned })
                      }
                      className="rounded p-1 text-[var(--app-text-muted)] hover:text-amber-400"
                    >
                      <Pin className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void window.jarvisAPI.sessions.delete(s.id)}
                      className="rounded p-1 text-[var(--app-text-muted)] hover:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </aside>

      {/* Main Centered Studio Chat Canvas */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Minimal Session Sub-Header */}
        <div className="flex h-11 shrink-0 items-center justify-between border-b border-[var(--app-border)] px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <StatusOrb status={telemetry?.status ?? 'ready'} size="sm" />
            <span className="truncate text-xs font-semibold text-[var(--app-text)]">
              {session?.title || 'New Conversation'}
            </span>
            <span className="hidden sm:inline rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[var(--app-text-secondary)]">
              {config.aiRoutingMode}
            </span>
          </div>

          <div className="flex items-center gap-3 font-mono text-[10px] text-[var(--app-text-muted)]">
            {telemetry?.lastLatencyMs !== null && telemetry?.lastLatencyMs !== undefined && (
              <span>{telemetry.lastLatencyMs}ms</span>
            )}
            <span className="hidden md:inline">
              CPU {telemetry?.cpuPercent ?? 0}% · RAM {telemetry?.memPercent ?? 0}%
            </span>
            <button
              type="button"
              onClick={onOpenModels}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] px-2 py-1 font-sans text-[11px] font-medium text-[var(--app-text-secondary)] transition hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]"
            >
              <Cpu className="h-3 w-3" />
              <span>Models</span>
            </button>
          </div>
        </div>

        {missingKeyWarning && (
          <div className="mx-5 mt-3 flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-300 shrink-0">
            <span>Cloud-First mode needs a Gemini API key — or switch to Hybrid/Local mode.</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenModels}
                className="rounded-md border border-amber-400/30 px-2.5 py-1 text-[11px] font-medium hover:bg-amber-400/15"
              >
                Use Local AI
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="rounded-md bg-amber-400/20 px-2.5 py-1 text-[11px] font-medium hover:bg-amber-400/30"
              >
                Add API Key
              </button>
            </div>
          </div>
        )}

        {/* Messages / Empty Studio Landing */}
        <div ref={feedRef} className="flex-1 overflow-y-auto px-5 py-6">
          <div className="mx-auto max-w-3xl space-y-5">
            {messages.length === 0 ? (
              <div className="pt-8 space-y-7">
                <div className="text-center space-y-2">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)]">
                    <Sparkles className="h-5 w-5 text-[var(--app-accent)]" />
                  </div>
                  <h2 className="text-xl font-semibold tracking-tight text-[var(--app-text)]">
                    How can I help today?
                  </h2>
                  <p className="mx-auto max-w-md text-xs text-[var(--app-text-secondary)]">
                    Speak or type in <strong>English</strong>, <strong>తెలుగు</strong>, or{' '}
                    <strong>हिन्दी</strong>. On-device Whisper listens privately, Hybrid AI routes
                    smartly between local &amp; cloud, and press <kbd className="studio-kbd">Ctrl+K</kbd> anytime.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {QUICK_STARTERS.map((starter) => (
                    <button
                      key={starter.id}
                      type="button"
                      disabled={streaming}
                      onClick={() => void handleQuickStarter(starter)}
                      className="studio-card flex items-start gap-3 p-3.5 text-left disabled:opacity-50"
                    >
                      <div className="mt-0.5 rounded-lg bg-[var(--app-accent-soft)] p-1.5 text-[var(--app-accent)]">
                        {starter.icon}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--app-text)]">
                          {starter.title}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[var(--app-text-muted)]">
                          {starter.subtitle}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                      msg.role === 'user'
                        ? 'border border-[var(--app-border-strong)] bg-[var(--app-surface)] text-[var(--app-text)]'
                        : 'border border-[var(--app-border)] bg-[var(--app-surface-subtle)] text-[var(--app-text)]'
                    }`}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-4 font-mono text-[10px] uppercase tracking-wider text-[var(--app-text-muted)]">
                      <span className="flex flex-wrap items-center gap-1.5">
                        {msg.role === 'user' ? (
                          <>
                            <span>You</span>
                            {msg.inputMode === 'voice' && (
                              <span className="rounded bg-[var(--app-accent-soft)] px-1.5 py-0.5 text-[9px] text-[var(--app-accent)]">
                                {msg.sttEngine || 'voice'}
                              </span>
                            )}
                          </>
                        ) : (
                          <>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[9px] font-semibold ${
                                msg.routeUsed === 'local'
                                  ? 'bg-emerald-500/15 text-emerald-400'
                                  : 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                              }`}
                            >
                              {msg.routeUsed === 'local' ? 'ON-DEVICE' : 'CLOUD'}
                            </span>
                            <span>{msg.model}</span>
                            {msg.detectedLanguage && msg.detectedLanguage !== 'en' && (
                              <span className="rounded border border-[var(--app-border)] px-1 py-0.2 text-[9px]">
                                {msg.detectedLanguage === 'te' ? 'తెలుగు' : 'हिन्दी'}
                              </span>
                            )}
                          </>
                        )}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        {msg.latencyMs && <span>{msg.latencyMs}ms</span>}
                        {msg.content && (
                          <button
                            type="button"
                            onClick={() => void handleCopyMessage(msg.id, msg.content)}
                            className="text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
                          >
                            {copiedId === msg.id ? (
                              <Check className="h-3 w-3 text-emerald-400" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {msg.error && (
                      <div className="mb-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-300">
                        {msg.error}
                      </div>
                    )}

                    {msg.role === 'user' ? (
                      <div className="whitespace-pre-wrap text-[13.5px] leading-relaxed">
                        {msg.content}
                      </div>
                    ) : msg.content ? (
                      <MarkdownRenderer content={msg.content} />
                    ) : (
                      <div className="font-mono text-xs text-[var(--app-text-muted)] animate-pulse">
                        Thinking…
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Wispr Flow-Inspired Composer Bar */}
        <div className="shrink-0 border-t border-[var(--app-border)] bg-[var(--app-bg)] px-5 py-3">
          <form onSubmit={handleSubmit} className="mx-auto max-w-3xl space-y-1.5">
            {errorBanner && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-300">
                {errorBanner}
              </div>
            )}

            <div className="flex items-center gap-2 rounded-2xl border border-[var(--app-border-strong)] bg-[var(--app-surface)] px-3.5 py-2.5 shadow-sm focus-within:border-[var(--app-accent)]">
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={
                  recording
                    ? 'Listening (Telugu / Hindi / English)… click mic to finish'
                    : transcribing
                      ? 'Transcribing on-device with Whisper…'
                      : 'Ask in English, తెలుగు, or हिन्दी… (Ctrl+M to dictate)'
                }
                className="w-full bg-transparent text-sm text-[var(--app-text)] placeholder-[var(--app-text-muted)] outline-none"
              />

              {recording && (
                <div className="flex items-end gap-0.5 h-4 shrink-0 px-1">
                  {[0.5, 0.9, 1.0, 0.7].map((w, i) => (
                    <span
                      key={i}
                      style={{ height: `${Math.max(25, Math.min(100, (0.2 + audioLevel * w) * 100))}%` }}
                      className="w-1 rounded-full bg-rose-400 transition-all duration-75"
                    />
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => setIncludeClipboard((v) => !v)}
                title="Attach clipboard text"
                className={`rounded-lg p-1.5 transition ${
                  includeClipboard
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                    : 'text-[var(--app-text-muted)] hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]'
                }`}
              >
                <Clipboard className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleToggleVoice}
                disabled={transcribing}
                title="Voice Dictation (Ctrl+M)"
                className={`rounded-lg p-1.5 transition ${
                  recording
                    ? 'bg-rose-500/20 text-rose-400'
                    : transcribing
                      ? 'animate-pulse text-[var(--app-accent)]'
                      : 'text-[var(--app-text-muted)] hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]'
                }`}
              >
                {recording ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>

              {streaming ? (
                <button
                  type="button"
                  onClick={() => void window.jarvisAPI.chat.stopStream()}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/30"
                >
                  <Square className="h-3 w-3 fill-current" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!prompt.trim()}
                  className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium transition disabled:opacity-40"
                  style={{
                    backgroundColor: 'var(--app-primary-bg)',
                    color: 'var(--app-primary-fg)'
                  }}
                >
                  <span>Send</span>
                  <CornerDownLeft className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between px-1 text-[10px] text-[var(--app-text-muted)]">
              <span>
                {includeClipboard
                  ? 'Clipboard text will be attached when sent.'
                  : `Language: ${config.appearance.languageMode === 'te' ? 'తెలుగు' : config.appearance.languageMode === 'hi' ? 'हिन्दी' : config.appearance.languageMode === 'en' ? 'English' : 'Auto-Detect'} · Ctrl+Shift+L to cycle`}
              </span>
              <span>Ctrl+K Commands · Ctrl+N New Chat · Ctrl+M Dictate</span>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
