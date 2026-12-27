import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  ArrowUpRight,
  Check,
  Clipboard,
  Code2,
  Copy,
  CornerDownLeft,
  Cpu,
  FileText,
  Gauge,
  Languages,
  Mic,
  MicOff,
  PanelRight,
  Pin,
  Plus,
  Radio,
  Search,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  Wand2,
  X
} from 'lucide-react'
import { resolveCharacter } from '@shared/characters'
import {
  ChatSession,
  LocalAiStatus,
  PublicConfig,
  SessionsState,
  TelemetrySnapshot
} from '@shared/types'
import { VoiceRecorder } from '../utils/audioRecorder'
import { SpeechSpeaker } from '../utils/speechSpeaker'
import { MarkdownRenderer } from './MarkdownRenderer'
import { StatusOrb } from './StatusOrb'

interface CommandCenterViewProps {
  config: PublicConfig
  session: ChatSession | null
  sessionsState: SessionsState
  telemetry: TelemetrySnapshot | null
  localStatus: LocalAiStatus | null
  streaming: boolean
  onSelectSession: (sessionId: string) => void
  onConfigUpdated: (config: PublicConfig) => void
  onOpenSettings: () => void
  onOpenModels: () => void
  onOpenAppearance: () => void
}

interface CommandDeckCard {
  id: string
  title: string
  subtitle: string
  tag: string
  icon: React.ReactNode
  action: 'clipboard' | 'prompt' | 'voice'
  instruction?: string
}

const COMMAND_DECK: CommandDeckCard[] = [
  {
    id: 'explain-clip',
    title: 'Explain Clipboard',
    subtitle: 'Analyze copied code, logs, or prose',
    tag: 'Clipboard',
    icon: <Sparkles className="h-4 w-4" />,
    action: 'clipboard',
    instruction: 'Explain clearly what this clipboard content does and highlight key takeaways:'
  },
  {
    id: 'refactor-clip',
    title: 'Refactor Code',
    subtitle: 'Tighten readability, types & edge cases',
    tag: 'Code',
    icon: <Code2 className="h-4 w-4" />,
    action: 'clipboard',
    instruction:
      'Review and refactor this code from my clipboard for clarity, correctness, and safety:'
  },
  {
    id: 'summarize-clip',
    title: 'Summarize Clipboard',
    subtitle: 'Extract concise executive bullet points',
    tag: 'Summary',
    icon: <FileText className="h-4 w-4" />,
    action: 'clipboard',
    instruction: 'Summarize the following clipboard content into crisp bullet points:'
  },
  {
    id: 'telugu-greet',
    title: 'తెలుగులో మాట్లాడు',
    subtitle: 'Test native Telugu script & neural voice',
    tag: 'తెలుగు',
    icon: <Languages className="h-4 w-4" />,
    action: 'prompt',
    instruction:
      'నమస్కారం! ఈరోజు మీరు నాకు ఏ విధంగా సహాయం చేయగలరో చిన్నగా తెలుగులో చెప్పండి.'
  },
  {
    id: 'hindi-greet',
    title: 'हिन्दी में बात करें',
    subtitle: 'Test native Devanagari & neural voice',
    tag: 'हिन्दी',
    icon: <Wand2 className="h-4 w-4" />,
    action: 'prompt',
    instruction:
      'नमस्ते! कृपया संक्षेप में हिन्दी में बताइए कि आप आज मेरी कैसे मदद कर सकते हैं।'
  },
  {
    id: 'voice-command',
    title: 'Live Voice Command',
    subtitle: 'Dictate in EN, తెలుగు, or हिन्दी (Ctrl+M)',
    tag: 'Voice',
    icon: <Mic className="h-4 w-4" />,
    action: 'voice'
  }
]

const SPEED_PRESETS = [1.0, 1.12, 1.25, 1.4]

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000))
  if (diffSec < 60) return 'Now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h`
  return `${Math.floor(diffHr / 24)}d`
}

export const CommandCenterView: React.FC<CommandCenterViewProps> = ({
  config,
  session,
  sessionsState,
  telemetry,
  localStatus,
  streaming,
  onSelectSession,
  onConfigUpdated,
  onOpenSettings,
  onOpenModels,
  onOpenAppearance
}) => {
  const [prompt, setPrompt] = useState('')
  const [sessionFilter, setSessionFilter] = useState('')
  const [inspectorOpen, setInspectorOpen] = useState(
    () => (typeof window !== 'undefined' ? window.innerWidth >= 1420 : false)
  )
  const [includeClipboard, setIncludeClipboard] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null)
  const [recording, setRecording] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [audioLevel, setAudioLevel] = useState(0)
  const [errorBanner, setErrorBanner] = useState<string | null>(null)

  const feedRef = useRef<HTMLDivElement | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const recorderRef = useRef<VoiceRecorder | null>(null)
  const speakerRef = useRef<SpeechSpeaker | null>(null)

  const messages = useMemo(() => session?.messages ?? [], [session])

  const activeChar = useMemo(
    () =>
      resolveCharacter(
        config.appearance.activeCharacter,
        config.appearance.customCharacters,
        config.appearance.characterVoiceOverrides
      ),
    [
      config.appearance.activeCharacter,
      config.appearance.customCharacters,
      config.appearance.characterVoiceOverrides
    ]
  )

  const activeEnglishVoiceLabel =
    config.appearance.englishVoiceId && config.appearance.englishVoiceId !== 'auto'
      ? config.appearance.englishVoiceId
      : activeChar.voiceId

  const filteredSessions = useMemo(() => {
    const q = sessionFilter.trim().toLowerCase()
    const sorted = [...sessionsState.sessions].sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1
      return b.updatedAt - a.updatedAt
    })
    if (!q) return sorted
    return sorted.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.messages.some((m) => m.content.toLowerCase().includes(q))
    )
  }, [sessionsState.sessions, sessionFilter])

  useEffect(() => {
    speakerRef.current = new SpeechSpeaker((isNowSpeaking) => {
      if (!isNowSpeaking) setSpeakingMsgId(null)
    })
    return () => {
      speakerRef.current?.stop()
    }
  }, [])

  useEffect(() => {
    speakerRef.current?.configureVoice(
      activeChar.voiceId,
      activeChar.dspPreset,
      activeChar.rateOverride,
      {
        characterId: activeChar.id,
        englishVoiceId: config.appearance.englishVoiceId,
        teluguVoiceId: config.appearance.teluguVoiceId,
        hindiVoiceId: config.appearance.hindiVoiceId,
        voiceSpeed: config.appearance.voiceSpeed ?? 1.12
      }
    )
  }, [
    activeChar.id,
    activeChar.voiceId,
    activeChar.dspPreset,
    activeChar.rateOverride,
    config.appearance.englishVoiceId,
    config.appearance.teluguVoiceId,
    config.appearance.hindiVoiceId,
    config.appearance.voiceSpeed
  ])

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight
    }
  }, [messages.length, messages[messages.length - 1]?.content])

  // Auto-resize multiline composer textarea
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`
  }, [prompt])

  const updateAppearance = async (patch: Partial<PublicConfig['appearance']>): Promise<void> => {
    const res = await window.jarvisAPI.config.update({ appearance: patch })
    onConfigUpdated(res.config)
  }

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

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void handleSubmit()
    }
  }

  const handleDeckCard = async (card: CommandDeckCard): Promise<void> => {
    if (card.action === 'voice') {
      await handleToggleVoice()
      return
    }
    if (streaming) return
    setErrorBanner(null)
    if (card.action === 'clipboard') {
      const clip = (await window.jarvisAPI.clipboard.readText()).trim()
      if (!clip) {
        setErrorBanner('Copy some text or code to your clipboard first.')
        return
      }
      await sendPromptText(`${card.instruction ?? ''}\n\n\`\`\`\n${clip.slice(0, 8000)}\n\`\`\``)
      return
    }
    if (card.instruction) {
      await sendPromptText(card.instruction)
    }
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

  const handleSpeakMessage = (id: string, text: string): void => {
    if (!speakerRef.current) return
    if (speakingMsgId === id) {
      speakerRef.current.stop()
      setSpeakingMsgId(null)
      return
    }
    speakerRef.current.stop()
    setSpeakingMsgId(id)
    speakerRef.current.speakAll(text)
  }

  const missingKeyWarning =
    config.aiRoutingMode === 'cloud' &&
    config.activeProvider === 'gemini' &&
    !config.gemini.hasApiKey

  const cpuPct = Math.max(0, Math.min(100, telemetry?.cpuPercent ?? 0))
  const memPct = Math.max(0, Math.min(100, telemetry?.memPercent ?? 0))
  const voiceSpeed = config.appearance.voiceSpeed ?? 1.12
  const langLabel =
    config.appearance.languageMode === 'te'
      ? 'తెలుగు'
      : config.appearance.languageMode === 'hi'
        ? 'हिन्दी'
        : config.appearance.languageMode === 'en'
          ? 'English'
          : 'Auto'

  return (
    <div className="flex h-full overflow-hidden bg-[var(--app-bg)] text-[var(--app-text)]">
      {/* Zone 1: Searchable Session Rail */}
      <aside className="hidden lg:flex w-52 shrink-0 flex-col border-r border-[var(--app-border)] bg-[var(--app-sidebar)]/55">
        <div className="flex h-12 items-center justify-between border-b border-[var(--app-border)] px-3.5">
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

        {/* Inline Session Filter */}
        <div className="border-b border-[var(--app-border)] p-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1.5">
            <Search className="h-3 w-3 shrink-0 text-[var(--app-text-muted)]" />
            <input
              type="text"
              value={sessionFilter}
              onChange={(e) => setSessionFilter(e.target.value)}
              placeholder="Filter sessions…"
              className="w-full bg-transparent text-[11px] text-[var(--app-text)] placeholder-[var(--app-text-muted)] outline-none"
            />
            {sessionFilter && (
              <button
                type="button"
                onClick={() => setSessionFilter('')}
                className="text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 space-y-0.5 overflow-y-auto p-2">
          {filteredSessions.length === 0 ? (
            <div className="px-3 py-8 text-center text-[11px] leading-relaxed text-[var(--app-text-muted)]">
              {sessionFilter
                ? 'No sessions match that filter.'
                : 'Every widget summon or new chat creates an organized session here.'}
            </div>
          ) : (
            filteredSessions.map((s) => {
              const isSelected = s.id === session?.id
              const qCount = s.messages.filter((m) => m.role === 'user').length
              return (
                <div
                  key={s.id}
                  className={`group flex items-center justify-between gap-1 rounded-lg border px-2.5 py-2 transition ${
                    isSelected
                      ? 'border-[var(--app-border-strong)] bg-[var(--app-surface)] text-[var(--app-text)]'
                      : 'border-transparent text-[var(--app-text-secondary)] hover:bg-[var(--app-surface-hover)]'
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
                    <div className="mt-0.5 flex items-center justify-between gap-1 font-mono text-[10px] text-[var(--app-text-muted)]">
                      <span className="truncate">
                        {qCount}q · {s.origin === 'widget' ? 'WIDGET' : 'DASH'}
                      </span>
                      <span className="shrink-0">{formatRelativeTime(s.updatedAt)}</span>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() =>
                        void window.jarvisAPI.sessions.updateMeta(s.id, { pinned: !s.pinned })
                      }
                      title={s.pinned ? 'Unpin session' : 'Pin session'}
                      className="rounded p-1 text-[var(--app-text-muted)] hover:text-amber-400"
                    >
                      <Pin className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void window.jarvisAPI.sessions.delete(s.id)}
                      title="Delete session"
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

      {/* Zone 2: Tactical Command Canvas & Composer */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Command Header */}
        <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[var(--app-border)] px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <StatusOrb status={telemetry?.status ?? 'ready'} size="sm" />
            <span className="truncate text-xs font-semibold text-[var(--app-text)]">
              {session?.title || 'Command Center'}
            </span>
            <span className="hidden sm:inline rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[var(--app-accent)]">
              {config.aiRoutingMode}
            </span>
            {telemetry?.activeModel && (
              <span className="hidden md:inline truncate max-w-[180px] rounded-md border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--app-text-secondary)]">
                {telemetry.activeModel}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => window.jarvisAPI.widget.testDrop()}
              className="hidden sm:inline-flex items-center gap-1 rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] px-2 py-1 text-[11px] font-medium text-[var(--app-text-secondary)] transition hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]"
            >
              <Sparkles className="h-3 w-3" />
              <span>Summon Overlay</span>
            </button>
            <button
              type="button"
              onClick={() => void window.jarvisAPI.sessions.create('dashboard')}
              disabled={streaming}
              title="New Session (Ctrl+N)"
              className="inline-flex items-center gap-1 rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] px-2 py-1 text-[11px] font-medium text-[var(--app-text-secondary)] transition hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)] disabled:opacity-40"
            >
              <Plus className="h-3 w-3" />
              <span className="hidden sm:inline">New</span>
            </button>
            <button
              type="button"
              onClick={() => setInspectorOpen((v) => !v)}
              title={inspectorOpen ? 'Hide Telemetry Inspector' : 'Show Telemetry Inspector'}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                inspectorOpen
                  ? 'border-[var(--app-border-strong)] bg-[var(--app-surface-hover)] text-[var(--app-text)]'
                  : 'border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-text-secondary)] hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]'
              }`}
            >
              <PanelRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {missingKeyWarning && (
          <div className="mx-5 mt-3 flex shrink-0 items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-300">
            <span>Cloud-First mode needs a Gemini API key — or switch to Hybrid/Local mode.</span>
            <div className="flex shrink-0 items-center gap-2">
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

        {/* Messages / Command Center Launchpad */}
        <div ref={feedRef} className="flex-1 overflow-y-auto px-5 py-5">
          <div className="mx-auto max-w-4xl space-y-5">
            {messages.length === 0 ? (
              <div className="space-y-4 pt-1">
                {/* Command Hero Row */}
                <div className="studio-card flex flex-wrap items-center justify-between gap-4 p-4">
                  <div className="flex min-w-0 flex-1 items-center gap-3.5">
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface-subtle)]"
                      style={{ color: activeChar.accentHex }}
                    >
                      <Radio className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold tracking-tight text-[var(--app-text)]">
                          Command Center · {activeChar.name}
                        </h2>
                        <span className="rounded-full border border-[var(--app-border)] bg-[var(--app-emerald-soft)] px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-400">
                          {telemetry?.status === 'thinking' ? 'BUSY' : 'ONLINE'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--app-text-secondary)]">
                        English · తెలుగు · हिन्दी ·{' '}
                        {config.appearance.bargeInEnabled
                          ? 'Voice Barge-In Armed'
                          : 'Manual Interruption'}{' '}
                        · <kbd className="studio-kbd">Ctrl+K</kbd> quick actions
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleToggleVoice()}
                      disabled={transcribing}
                      className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition disabled:opacity-50"
                      style={{
                        backgroundColor: recording
                          ? 'rgba(244, 63, 94, 0.2)'
                          : 'var(--app-primary-bg)',
                        color: recording ? '#fb7185' : 'var(--app-primary-fg)'
                      }}
                    >
                      {recording ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                      <span>{recording ? 'Stop Dictation' : 'Dictate (Ctrl+M)'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => window.jarvisAPI.widget.testDrop()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--app-text)] transition hover:bg-[var(--app-surface-hover)]"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Summon Overlay</span>
                    </button>
                  </div>
                </div>

                {/* 4-Tile Live System Telemetry Strip */}
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <div className="studio-card p-3.5 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-[var(--app-text-muted)]">
                      <span>AI Route</span>
                      <Cpu className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                    </div>
                    <div className="text-sm font-semibold capitalize text-[var(--app-text)]">
                      {config.aiRoutingMode} Mode
                    </div>
                    <div className="truncate font-mono text-[10px] text-[var(--app-text-secondary)]">
                      {telemetry?.activeModel || config.activeProvider}
                    </div>
                  </div>

                  <div className="studio-card p-3.5 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-[var(--app-text-muted)]">
                      <span>Voice Engine</span>
                      <Volume2 className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                    </div>
                    <div className="text-sm font-semibold text-[var(--app-text)]">
                      {voiceSpeed.toFixed(2)}× · {langLabel}
                    </div>
                    <div className="truncate font-mono text-[10px] text-[var(--app-text-secondary)]">
                      EN: {activeEnglishVoiceLabel} · TE: {config.appearance.teluguVoiceId}
                    </div>
                  </div>

                  <div className="studio-card p-3.5 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-[var(--app-text-muted)]">
                      <span>Latency</span>
                      <Gauge className="h-3.5 w-3.5 text-emerald-400" />
                    </div>
                    <div className="text-sm font-semibold font-mono text-[var(--app-text)]">
                      {telemetry?.lastLatencyMs != null ? `${telemetry.lastLatencyMs} ms` : '—'}
                    </div>
                    <div className="font-mono text-[10px] text-[var(--app-text-secondary)]">
                      Avg: {telemetry?.avgLatencyMs != null ? `${telemetry.avgLatencyMs} ms` : '—'}
                    </div>
                  </div>

                  <div className="studio-card p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-[var(--app-text-muted)]">
                      <span>Host Load</span>
                      <Activity className="h-3.5 w-3.5 text-emerald-400" />
                    </div>
                    <div className="flex items-center justify-between font-mono text-[10px] text-[var(--app-text)]">
                      <span>CPU {cpuPct}%</span>
                      <span>
                        {telemetry?.memUsedGb?.toFixed(1) ?? '0'}/
                        {telemetry?.memTotalGb?.toFixed(0) ?? '0'} GB
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="h-[3px] w-full overflow-hidden rounded-full bg-[var(--app-surface-hover)]">
                        <div
                          className="h-full rounded-full bg-[var(--app-accent)] transition-all duration-300"
                          style={{ width: `${cpuPct}%` }}
                        />
                      </div>
                      <div className="h-[3px] w-full overflow-hidden rounded-full bg-[var(--app-surface-hover)]">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                          style={{ width: `${memPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 6-Card Command Deck */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                      Command Deck
                    </span>
                    <span className="font-mono text-[10px] text-[var(--app-text-muted)]">
                      1-click actions &amp; multilingual tests
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {COMMAND_DECK.map((card) => (
                      <button
                        key={card.id}
                        type="button"
                        disabled={streaming && card.action !== 'voice'}
                        onClick={() => void handleDeckCard(card)}
                        className="studio-card group flex flex-col justify-between gap-2.5 p-3.5 text-left disabled:opacity-50"
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <div className="rounded-xl bg-[var(--app-accent-soft)] p-2 text-[var(--app-accent)] transition group-hover:scale-105">
                            {card.icon}
                          </div>
                          <span className="shrink-0 rounded-md border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--app-text-muted)]">
                            {card.tag}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-semibold leading-snug text-[var(--app-text)]">
                            {card.title}
                          </div>
                          <div className="mt-0.5 text-[11px] leading-snug text-[var(--app-text-secondary)]">
                            {card.subtitle}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="mx-auto max-w-3xl space-y-5">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl border px-4 py-3 ${
                        msg.role === 'user'
                          ? 'border-[var(--app-border-strong)] bg-[var(--app-surface)] text-[var(--app-text)]'
                          : 'border-[var(--app-border)] bg-[var(--app-surface-subtle)] text-[var(--app-text)]'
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
                                <span className="rounded border border-[var(--app-border)] px-1 text-[9px]">
                                  {msg.detectedLanguage === 'te' ? 'తెలుగు' : 'हिन्दी'}
                                </span>
                              )}
                            </>
                          )}
                        </span>

                        <div className="flex shrink-0 items-center gap-2">
                          {msg.latencyMs != null && <span>{msg.latencyMs}ms</span>}
                          {msg.role === 'assistant' && msg.content && (
                            <button
                              type="button"
                              onClick={() => handleSpeakMessage(msg.id, msg.content)}
                              title={speakingMsgId === msg.id ? 'Stop voice' : 'Read aloud'}
                              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-sans text-[10px] normal-case tracking-normal transition ${
                                speakingMsgId === msg.id
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : 'text-[var(--app-text-muted)] hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]'
                              }`}
                            >
                              {speakingMsgId === msg.id ? (
                                <>
                                  <Square className="h-2.5 w-2.5 fill-current" />
                                  <span>Stop</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="h-3 w-3" />
                                  <span>Speak</span>
                                </>
                              )}
                            </button>
                          )}
                          {msg.content && (
                            <button
                              type="button"
                              onClick={() => void handleCopyMessage(msg.id, msg.content)}
                              title="Copy"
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
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Elevated Multi-Line Command Dock */}
        <div className="shrink-0 border-t border-[var(--app-border)] bg-[var(--app-bg)] px-5 py-3">
          <form onSubmit={handleSubmit} className="mx-auto max-w-3xl space-y-1.5">
            {errorBanner && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-300">
                {errorBanner}
              </div>
            )}

            <div className="rounded-2xl border border-[var(--app-border-strong)] bg-[var(--app-surface)] px-3.5 py-2.5 shadow-sm focus-within:border-[var(--app-accent)]">
              <div className="flex items-end gap-2">
                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  placeholder={
                    recording
                      ? 'Listening (Telugu / Hindi / English)… click mic to finish'
                      : transcribing
                        ? 'Transcribing speech…'
                        : 'Command WiggyAssi in English, తెలుగు, or हिन्दी…'
                  }
                  className="max-h-36 w-full resize-none bg-transparent py-1 text-sm leading-relaxed text-[var(--app-text)] placeholder-[var(--app-text-muted)] outline-none"
                />

                {recording && (
                  <div className="mb-1 flex h-5 shrink-0 items-end gap-0.5 px-1">
                    {[0.5, 0.9, 1.0, 0.7].map((w, i) => (
                      <span
                        key={i}
                        style={{
                          height: `${Math.max(25, Math.min(100, (0.2 + audioLevel * w) * 100))}%`
                        }}
                        className="w-1 rounded-full bg-rose-400 transition-all duration-75"
                      />
                    ))}
                  </div>
                )}

                <div className="mb-0.5 flex shrink-0 items-center gap-1.5">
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
                    onClick={() => void handleToggleVoice()}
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
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] text-[var(--app-text-muted)]">
              <span>
                {includeClipboard
                  ? 'Clipboard text will be attached when sent.'
                  : `Language: ${langLabel} · Speed: ${voiceSpeed.toFixed(2)}× · Ctrl+Shift+L`}
              </span>
              <span>Enter Send · Shift+Enter Newline · Ctrl+M Dictate · Ctrl+K Palette</span>
            </div>
          </form>
        </div>
      </div>

      {/* Zone 3: Collapsible Live Telemetry & Mission Controls Inspector */}
      {inspectorOpen && (
        <aside className="flex w-64 shrink-0 flex-col border-l border-[var(--app-border)] bg-[var(--app-sidebar)]/55 overflow-y-auto p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
              Mission Controls
            </span>
            <button
              type="button"
              onClick={() => setInspectorOpen(false)}
              title="Close Inspector"
              className="rounded p-1 text-[var(--app-text-muted)] hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Live Host & Runtime Card */}
          <div className="studio-card p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--app-text)]">
                <Activity className="h-3.5 w-3.5 text-emerald-400" />
                Host &amp; Runtime
              </span>
              <span className="font-mono text-[10px] text-[var(--app-text-muted)]">
                {telemetry?.totalMessages ?? 0} msgs
              </span>
            </div>

            <div className="space-y-2">
              <div className="space-y-1">
                <div className="flex justify-between font-mono text-[10px]">
                  <span className="text-[var(--app-text-secondary)]">CPU</span>
                  <span className="text-[var(--app-text)]">{cpuPct}%</span>
                </div>
                <div className="h-[3px] w-full overflow-hidden rounded-full bg-[var(--app-surface-hover)]">
                  <div
                    className="h-full rounded-full bg-[var(--app-accent)] transition-all duration-300"
                    style={{ width: `${cpuPct}%` }}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between font-mono text-[10px]">
                  <span className="text-[var(--app-text-secondary)]">RAM</span>
                  <span className="text-[var(--app-text)]">
                    {telemetry?.memUsedGb?.toFixed(1) ?? '0'}/
                    {telemetry?.memTotalGb?.toFixed(0) ?? '0'} GB · {memPct}%
                  </span>
                </div>
                <div className="h-[3px] w-full overflow-hidden rounded-full bg-[var(--app-surface-hover)]">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${memPct}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5 border-t border-[var(--app-border)] pt-2.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-[var(--app-text-secondary)]">Whisper STT</span>
                <span
                  className={`font-mono text-[10px] ${
                    localStatus?.whisper.modelReady
                      ? 'text-emerald-400'
                      : 'text-[var(--app-text-muted)]'
                  }`}
                >
                  {localStatus?.whisper.modelReady ? 'On-Device' : 'Cloud'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--app-text-secondary)]">Local LLM</span>
                <span
                  className={`font-mono text-[10px] ${
                    localStatus?.serverRunning || localStatus?.ollamaReachable
                      ? 'text-emerald-400'
                      : 'text-[var(--app-text-muted)]'
                  }`}
                >
                  {localStatus?.serverRunning
                    ? 'Running'
                    : localStatus?.ollamaReachable
                      ? 'Ollama'
                      : 'Standby'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[var(--app-text-secondary)]">
                  <ShieldCheck className="h-3 w-3 text-emerald-400" />
                  Key Vault
                </span>
                <span className="font-mono text-[10px] text-[var(--app-text)]">
                  {telemetry?.encryptionAvailable ? 'DPAPI' : 'Standard'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenModels}
              className="flex w-full items-center justify-between rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--app-text-secondary)] transition hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]"
            >
              <span>Open Models Hub</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Live Voice & Overlay Controls Card */}
          <div className="studio-card p-3.5 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--app-text)]">
              <Volume2 className="h-3.5 w-3.5 text-[var(--app-accent)]" />
              <span>Voice &amp; Overlay</span>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-[11px]">
                <span className="text-[var(--app-text-secondary)]">Voice Speed</span>
                <span className="font-mono text-[10px] text-[var(--app-accent)]">
                  {voiceSpeed.toFixed(2)}×
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-subtle)] p-0.5">
                {SPEED_PRESETS.map((preset) => {
                  const active = Math.abs(voiceSpeed - preset) < 0.04
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => void updateAppearance({ voiceSpeed: preset })}
                      className={`rounded-md py-1 font-mono text-[10px] font-medium transition ${
                        active
                          ? 'bg-[var(--app-primary-bg)] text-[var(--app-primary-fg)]'
                          : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                      }`}
                    >
                      {preset === 1.12
                        ? '1.12×'
                        : preset === 1.25
                          ? '1.25×'
                          : `${preset.toFixed(1)}×`}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="space-y-2.5 border-t border-[var(--app-border)] pt-2.5">
              {(
                [
                  {
                    label: 'Voice Barge-In',
                    desc: 'Interrupt anytime',
                    value: config.appearance.bargeInEnabled,
                    onToggle: () =>
                      void updateAppearance({
                        bargeInEnabled: !config.appearance.bargeInEnabled
                      })
                  },
                  {
                    label: 'Hands-Free Loop',
                    desc: 'Auto-listen after reply',
                    value: config.appearance.continuousConversation,
                    onToggle: () =>
                      void updateAppearance({
                        continuousConversation: !config.appearance.continuousConversation
                      })
                  },
                  {
                    label: 'Focus-Safe Mode',
                    desc: 'Tab-change proof',
                    value: config.appearance.focusSafeOverlay,
                    onToggle: () =>
                      void updateAppearance({
                        focusSafeOverlay: !config.appearance.focusSafeOverlay
                      })
                  }
                ] as const
              ).map((item) => (
                <div key={item.label} className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-[var(--app-text)]">
                      {item.label}
                    </div>
                    <div className="text-[10px] text-[var(--app-text-muted)]">{item.desc}</div>
                  </div>
                  <button
                    type="button"
                    onClick={item.onToggle}
                    className={`relative h-5 w-9 shrink-0 rounded-full transition ${
                      item.value ? 'bg-[var(--app-accent)]' : 'bg-[var(--app-border-strong)]'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                        item.value ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>

            <div className="space-y-1.5 border-t border-[var(--app-border)] pt-2.5">
              <button
                type="button"
                onClick={() => window.jarvisAPI.widget.testDrop()}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition"
                style={{
                  backgroundColor: 'var(--app-primary-bg)',
                  color: 'var(--app-primary-fg)'
                }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Summon Overlay</span>
              </button>
              <button
                type="button"
                onClick={onOpenAppearance}
                className="flex w-full items-center justify-between rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--app-text-secondary)] transition hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]"
              >
                <span>Voice &amp; Hotkey Settings</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </aside>
      )}
    </div>
  )
}
