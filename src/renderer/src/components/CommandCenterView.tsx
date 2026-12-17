import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  Check,
  Clipboard,
  Code2,
  Copy,
  CornerDownLeft,
  Cpu,
  FileText,
  MessageSquare,
  Mic,
  MicOff,
  Pin,
  Plus,
  Sparkles,
  Square,
  Timer,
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
}

interface QuickTile {
  id: string
  title: string
  subtitle: string
  icon: React.ReactNode
  instruction: string
  useClipboard: boolean
}

const QUICK_TILES: QuickTile[] = [
  {
    id: 'explain-clip',
    title: 'Explain Clipboard',
    subtitle: 'Break down copied text or code',
    icon: <Sparkles className="h-4 w-4 text-sky-400" />,
    instruction: 'Explain clearly what this clipboard content does and highlight key takeaways:',
    useClipboard: true
  },
  {
    id: 'summarize-clip',
    title: 'Summarize Clipboard',
    subtitle: 'Extract concise bullet points',
    icon: <FileText className="h-4 w-4 text-sky-400" />,
    instruction: 'Summarize the following clipboard content into crisp bullet points:',
    useClipboard: true
  },
  {
    id: 'refactor-clip',
    title: 'Refactor Code',
    subtitle: 'Improve readability & safety',
    icon: <Code2 className="h-4 w-4 text-sky-400" />,
    instruction:
      'Review and refactor this code from my clipboard for clarity, correctness, and edge cases:',
    useClipboard: true
  },
  {
    id: 'draft-reply',
    title: 'Draft Reply',
    subtitle: 'Compose a polished response',
    icon: <Wand2 className="h-4 w-4 text-sky-400" />,
    instruction: 'Draft a clear, professional reply to the message in my clipboard:',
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
  onOpenSettings
}) => {
  const [prompt, setPrompt] = useState('')
  const [includeClipboard, setIncludeClipboard] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [recording, setRecording] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [errorBanner, setErrorBanner] = useState<string | null>(null)

  const feedRef = useRef<HTMLDivElement | null>(null)
  const recorderRef = useRef<VoiceRecorder | null>(null)

  const messages = useMemo(() => session?.messages ?? [], [session])

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight
    }
  }, [messages.length, messages[messages.length - 1]?.content])

  const sendPromptText = async (text: string): Promise<void> => {
    const clean = text.trim()
    if (!clean || streaming) return
    setErrorBanner(null)
    try {
      await window.jarvisAPI.chat.sendPrompt(clean, 'dashboard')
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

  const handleQuickTile = async (tile: QuickTile): Promise<void> => {
    if (streaming) return
    setErrorBanner(null)
    if (tile.useClipboard) {
      const clip = (await window.jarvisAPI.clipboard.readText()).trim()
      if (!clip) {
        setErrorBanner('Your clipboard is empty. Copy some text or code first.')
        return
      }
      await sendPromptText(`${tile.instruction}\n\n\`\`\`\n${clip.slice(0, 8000)}\n\`\`\``)
      return
    }
    await sendPromptText(tile.instruction)
  }

  const handleToggleVoice = async (): Promise<void> => {
    setErrorBanner(null)
    if (recording && recorderRef.current) {
      setRecording(false)
      setTranscribing(true)
      try {
        const audio = await recorderRef.current.stop()
        const res = await window.jarvisAPI.voice.transcribe(audio)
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
      await recorderRef.current.start()
      setRecording(true)
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Microphone access denied')
    }
  }

  const handleCopyMessage = async (id: string, text: string): Promise<void> => {
    await window.jarvisAPI.clipboard.writeText(text)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 1600)
  }

  const missingKeyWarning =
    config.activeProvider === 'gemini' && !config.gemini.hasApiKey

  return (
    <div className="flex h-full flex-col gap-4 overflow-hidden p-5">
      {/* Telemetry Strip */}
      <div className="grid grid-cols-4 gap-3 shrink-0">
        <div className="hud-panel-solid rounded-xl px-4 py-3">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>ACTIVE MODEL</span>
            <StatusOrb status={telemetry?.status ?? 'ready'} size="sm" />
          </div>
          <div className="mt-1.5 truncate font-mono text-sm font-medium text-sky-100">
            {telemetry?.activeModel || 'Not configured'}
          </div>
          <div className="mt-0.5 text-[11px] uppercase tracking-wider text-sky-400/80">
            {config.activeProvider}
          </div>
        </div>

        <div className="hud-panel-solid rounded-xl px-4 py-3">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>RESPONSE TIME</span>
            <Timer className="h-3.5 w-3.5 text-sky-400/75" />
          </div>
          <div className="mt-1.5 font-mono text-sm font-medium text-slate-100">
            {telemetry?.lastLatencyMs !== null && telemetry?.lastLatencyMs !== undefined
              ? `${telemetry.lastLatencyMs} ms`
              : '—'}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            Avg:{' '}
            {telemetry?.avgLatencyMs !== null && telemetry?.avgLatencyMs !== undefined
              ? `${telemetry.avgLatencyMs} ms`
              : '—'}
          </div>
        </div>

        <div className="hud-panel-solid rounded-xl px-4 py-3">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>MESSAGES</span>
            <MessageSquare className="h-3.5 w-3.5 text-sky-400/75" />
          </div>
          <div className="mt-1.5 font-mono text-sm font-medium text-slate-100">
            {telemetry?.totalMessages ?? 0}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            Current thread: {messages.length}
          </div>
        </div>

        <div className="hud-panel-solid rounded-xl px-4 py-3">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>HOST TELEMETRY</span>
            <Cpu className="h-3.5 w-3.5 text-sky-400/75" />
          </div>
          <div className="mt-1.5 font-mono text-sm font-medium text-slate-100">
            CPU {telemetry?.cpuPercent ?? 0}% · RAM {telemetry?.memPercent ?? 0}%
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            {telemetry ? `${telemetry.memUsedGb} / ${telemetry.memTotalGb} GB` : 'Sampling…'}
          </div>
        </div>
      </div>

      {/* Missing API Key Banner */}
      {missingKeyWarning && (
        <div className="flex items-center justify-between rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200 shrink-0">
          <span>
            Google Gemini is active, but no API key is saved yet. Add your key or switch to local
            Ollama.
          </span>
          <button
            type="button"
            onClick={onOpenSettings}
            className="rounded-lg bg-amber-400/20 px-3 py-1 font-medium text-amber-100 transition hover:bg-amber-400/30"
          >
            Configure Provider
          </button>
        </div>
      )}

      {/* Quick-Action Tiles */}
      <div className="grid grid-cols-4 gap-2.5 shrink-0">
        {QUICK_TILES.map((tile) => (
          <button
            key={tile.id}
            type="button"
            disabled={streaming}
            onClick={() => void handleQuickTile(tile)}
            className="group flex items-start gap-2.5 rounded-xl border border-sky-400/15 bg-[#0F141F]/80 px-3.5 py-2.5 text-left transition hover:border-sky-400/40 hover:bg-[#131B2A] disabled:opacity-50"
          >
            <div className="mt-0.5 rounded-lg bg-sky-400/10 p-1.5 group-hover:bg-sky-400/20">
              {tile.icon}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-100">{tile.title}</div>
              <div className="truncate text-[11px] text-slate-400">{tile.subtitle}</div>
            </div>
          </button>
        ))}
      </div>

      {/* Gemini-Style Sessions Rail + Active Multi-Query Conversation */}
      <div className="flex flex-1 gap-3 overflow-hidden">
        {/* Left Sessions Organizer Rail */}
        <div className="hud-panel-solid hidden lg:flex w-56 flex-col overflow-hidden rounded-2xl shrink-0">
          <div className="flex items-center justify-between border-b border-sky-400/15 px-3 py-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
              Sessions ({sessionsState.sessions.length})
            </span>
            <button
              type="button"
              onClick={() => void window.jarvisAPI.sessions.create('dashboard')}
              disabled={streaming}
              title="Start new session"
              className="inline-flex items-center gap-1 rounded-lg bg-sky-400/15 px-2 py-1 text-[11px] text-sky-200 hover:bg-sky-400/25 disabled:opacity-40"
            >
              <Plus className="h-3 w-3" />
              <span>New</span>
            </button>
          </div>

          <div className="flex-1 space-y-1 overflow-y-auto p-2">
            {sessionsState.sessions.length === 0 ? (
              <div className="px-2 py-6 text-center text-[11px] text-slate-500">
                Each widget run or new chat creates an organized session here.
              </div>
            ) : (
              sessionsState.sessions.map((s) => {
                const isSelected = s.id === session?.id
                const qCount = s.messages.filter((m) => m.role === 'user').length
                return (
                  <div
                    key={s.id}
                    className={`group flex items-center justify-between gap-1 rounded-xl px-2.5 py-2 transition ${
                      isSelected
                        ? 'border border-sky-400/35 bg-sky-400/15 text-sky-100'
                        : 'border border-transparent text-slate-300 hover:bg-sky-400/5'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectSession(s.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1">
                        {s.pinned && (
                          <Pin className="h-2.5 w-2.5 text-amber-300 shrink-0" />
                        )}
                        <span className="truncate text-xs font-medium">{s.title}</span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-slate-500">
                        <span>{qCount} {qCount === 1 ? 'query' : 'queries'}</span>
                        {s.origin && (
                          <span className="uppercase text-sky-400/75">· {s.origin}</span>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void window.jarvisAPI.sessions.updateMeta(s.id, {
                            pinned: !s.pinned
                          })
                        }
                        title={s.pinned ? 'Unpin session' : 'Pin session'}
                        className="rounded p-1 text-slate-400 hover:text-amber-300"
                      >
                        <Pin className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void window.jarvisAPI.sessions.delete(s.id)}
                        title="Delete session"
                        className="rounded p-1 text-slate-400 hover:text-rose-300"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>

        {/* Live Synced Activity / Chat Feed */}
        <div className="hud-panel-solid flex flex-1 flex-col overflow-hidden rounded-2xl">
          <div className="flex items-center justify-between border-b border-sky-400/15 px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <Activity className="h-3.5 w-3.5 text-sky-400" />
              <span className="font-medium truncate max-w-[380px]">
                {session?.title || 'Live Command Feed'}
              </span>
              <span className="text-[11px] text-slate-500">
                · {messages.filter((m) => m.role === 'user').length} queries in session
              </span>
            </div>
            <button
              type="button"
              onClick={() => void window.jarvisAPI.sessions.create('dashboard')}
              disabled={streaming}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/20 bg-sky-400/10 px-2.5 py-1 text-xs text-sky-200 transition hover:bg-sky-400/20 disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Session</span>
            </button>
          </div>

        <div ref={feedRef} className="flex-1 space-y-4 overflow-y-auto p-4">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-sky-400/25 bg-sky-400/10">
                <StatusOrb status={telemetry?.status ?? 'ready'} size="lg" />
              </div>
              <h3 className="text-sm font-medium text-slate-200">
                JARVIS Command Center Ready
              </h3>
              <p className="mt-1 max-w-md text-xs text-slate-400">
                Type a command below, use a clipboard quick-action tile, or press{' '}
                <kbd className="rounded border border-sky-400/25 bg-[#080B12] px-1.5 py-0.5 font-mono text-[11px] text-sky-300">
                  {config.hotkeys.summonWidget}
                </kbd>{' '}
                anywhere in Windows to summon the Spider-Man drop widget.
              </p>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[84%] rounded-2xl px-4 py-3 ${
                    msg.role === 'user'
                      ? 'border border-sky-400/25 bg-sky-400/10 text-slate-100'
                      : 'border border-sky-400/15 bg-[#0B1019] text-slate-200'
                  }`}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-4 text-[10px] font-mono uppercase tracking-wider text-slate-400">
                    <span>
                      {msg.role === 'user'
                        ? `You · ${msg.source}${
                            msg.inputMode === 'voice'
                              ? ` · HEARD${msg.sttEngine ? ` (${msg.sttEngine})` : ''}`
                              : ''
                          }`
                        : `${msg.provider} · ${msg.model}`}
                    </span>
                    <div className="flex items-center gap-2">
                      {msg.latencyMs && (
                        <span className="text-sky-300">{msg.latencyMs}ms</span>
                      )}
                      {msg.content && (
                        <button
                          type="button"
                          onClick={() => void handleCopyMessage(msg.id, msg.content)}
                          className="inline-flex items-center gap-1 text-slate-400 hover:text-sky-300"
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
                    <div className="mb-2 rounded-lg border border-amber-400/30 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-200">
                      {msg.error}
                    </div>
                  )}

                  {msg.role === 'user' ? (
                    <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-100">
                      {msg.content}
                    </div>
                  ) : msg.content ? (
                    <MarkdownRenderer content={msg.content} />
                  ) : (
                    <div className="font-mono text-xs text-sky-300/80">Streaming…</div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Command Input Console */}
        <form
          onSubmit={handleSubmit}
          className="border-t border-sky-400/15 bg-[#0B1019] p-3"
        >
          {errorBanner && (
            <div className="mb-2 rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200">
              {errorBanner}
            </div>
          )}
          <div className="flex items-center gap-2 rounded-xl border border-sky-400/20 bg-[#080B12] px-3 py-2 focus-within:border-sky-400/50">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                recording
                  ? 'Listening… click mic again to transcribe'
                  : transcribing
                    ? 'Transcribing voice…'
                    : 'Issue a command to JARVIS…'
              }
              className="w-full bg-transparent text-sm text-slate-100 placeholder-slate-500 outline-none"
            />
            <button
              type="button"
              onClick={() => setIncludeClipboard((v) => !v)}
              title="Attach clipboard text"
              className={`rounded-lg p-2 transition ${
                includeClipboard
                  ? 'bg-sky-400/20 text-sky-300'
                  : 'text-slate-400 hover:bg-sky-400/10 hover:text-sky-300'
              }`}
            >
              <Clipboard className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleToggleVoice}
              disabled={transcribing}
              title={recording ? 'Stop & Transcribe' : 'Push-to-Talk Voice Input'}
              className={`rounded-lg p-2 transition ${
                recording
                  ? 'bg-rose-500/25 text-rose-300'
                  : transcribing
                    ? 'animate-pulse text-sky-300'
                    : 'text-slate-400 hover:bg-sky-400/10 hover:text-sky-300'
              }`}
            >
              {recording ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            {streaming ? (
              <button
                type="button"
                onClick={() => void window.jarvisAPI.chat.stopStream()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500/20 px-3 py-1.5 text-xs font-medium text-rose-200 transition hover:bg-rose-500/30"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!prompt.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-400/20 px-3 py-1.5 text-xs font-medium text-sky-200 transition hover:bg-sky-400/30 disabled:opacity-40"
              >
                <span>Send</span>
                <CornerDownLeft className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {includeClipboard && (
            <div className="mt-1.5 px-1 text-[11px] text-sky-300">
              Clipboard contents will be appended when you press Send.
            </div>
          )}
        </form>
        </div>
      </div>
    </div>
  )
}
