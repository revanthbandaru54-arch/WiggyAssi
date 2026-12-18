import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  Copy,
  CornerDownLeft,
  Mic,
  MicOff,
  Pin,
  Plus,
  Search,
  SlidersHorizontal,
  Square,
  Trash2,
  Volume2,
  VolumeX
} from 'lucide-react'
import { PERSONAS, PersonaId, QUICK_STUDIO_PROMPTS } from '../data/wiggyData'
import {
  loadSessions,
  saveSessions,
  streamAssistantResponse,
  WebMessage,
  WebProviderConfig,
  WebSession
} from '../utils/aiClient'

interface WebStudioProps {
  providerConfig: WebProviderConfig
  selectedPersonaId: PersonaId
  onSelectPersona: (id: PersonaId) => void
  onOpenProviderModal: () => void
}

interface SpeechRecognitionResultLike {
  0: { transcript: string }
  isFinal: boolean
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>
}

interface BrowserSpeechRecognition {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((e: SpeechRecognitionEventLike) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

function renderFormattedMessage(content: string): React.ReactNode {
  return content.split('\n').map((line, lineIdx) => {
    const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
    return (
      <p key={lineIdx} className={lineIdx > 0 ? 'mt-2' : undefined}>
        {tokens.map((tok, tIdx) => {
          if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
            return (
              <strong key={tIdx} className="font-semibold text-zinc-50">
                {tok.slice(2, -2)}
              </strong>
            )
          }
          if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
            return (
              <code
                key={tIdx}
                className="rounded border border-white/10 bg-black/40 px-1.5 py-0.5 font-mono text-[12px] text-indigo-200"
              >
                {tok.slice(1, -1)}
              </code>
            )
          }
          return <React.Fragment key={tIdx}>{tok}</React.Fragment>
        })}
      </p>
    )
  })
}

export const WebStudio: React.FC<WebStudioProps> = ({
  providerConfig,
  selectedPersonaId,
  onSelectPersona,
  onOpenProviderModal
}) => {
  const [sessions, setSessions] = useState<WebSession[]>(() => loadSessions())
  const [activeSessionId, setActiveSessionId] = useState<string | null>(() => {
    const initial = loadSessions()
    return initial[0]?.id ?? null
  })
  const [searchQuery, setSearchQuery] = useState('')
  const [composerText, setComposerText] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [listening, setListening] = useState(false)
  const [liveTranscript, setLiveTranscript] = useState('')
  const [speakReplies, setSpeakReplies] = useState(true)
  const [spokenCaption, setSpokenCaption] = useState<{ words: string[]; index: number } | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [cadenceOverride, setCadenceOverride] = useState<number | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const abortRef = useRef<AbortController | null>(null)
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null)
  const simVoiceTimerRef = useRef<number | null>(null)
  const feedEndRef = useRef<HTMLDivElement | null>(null)

  const activePersona =
    PERSONAS.find((p) => p.id === selectedPersonaId) ?? PERSONAS[0]
  const effectiveCadence = cadenceOverride ?? activePersona.lengthScale

  useEffect(() => {
    saveSessions(sessions)
  }, [sessions])

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [sessions, activeSessionId, streaming])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
      recognitionRef.current?.stop()
      if (simVoiceTimerRef.current !== null) {
        window.clearInterval(simVoiceTimerRef.current)
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
    }
  }, [])

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? null,
    [sessions, activeSessionId]
  )

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const sorted = [...sessions].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
      return b.updatedAt - a.updatedAt
    })
    if (!q) return sorted
    return sorted.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.messages.some((m) => m.content.toLowerCase().includes(q))
    )
  }, [sessions, searchQuery])

  const speakText = (text: string): void => {
    if (!speakReplies || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return
    }
    window.speechSynthesis.cancel()
    const clean = text.replace(/[`*_#>-]/g, ' ').replace(/\s+/g, ' ').trim()
    if (!clean) return
    const words = clean.split(/\s+/)
    const utterance = new SpeechSynthesisUtterance(clean)
    utterance.rate = Math.max(0.85, Math.min(1.18, 1 / effectiveCadence))
    setSpokenCaption({ words, index: 0 })

    utterance.onboundary = (evt) => {
      const prefix = clean.slice(0, evt.charIndex).trim()
      const idx = prefix ? prefix.split(/\s+/).length : 0
      setSpokenCaption({ words, index: Math.min(words.length - 1, idx) })
    }
    utterance.onend = () => setSpokenCaption(null)
    utterance.onerror = () => setSpokenCaption(null)
    window.speechSynthesis.speak(utterance)
  }

  const handleCreateNewSession = (): void => {
    const next: WebSession = {
      id: `sess-${Date.now().toString(36)}`,
      title: 'New Conversation',
      personaId: selectedPersonaId,
      pinned: false,
      updatedAt: Date.now(),
      messages: []
    }
    setSessions((prev) => [next, ...prev])
    setActiveSessionId(next.id)
    setErrorMsg(null)
  }

  const sendMessage = async (
    rawPrompt: string,
    inputMode: 'typed' | 'voice' = 'typed'
  ): Promise<void> => {
    const clean = rawPrompt.trim()
    if (!clean || streaming) return

    setErrorMsg(null)
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    setSpokenCaption(null)

    let targetSessionId = activeSessionId
    let priorMessages: WebMessage[] = activeSession?.messages ?? []

    if (!targetSessionId || !activeSession) {
      targetSessionId = `sess-${Date.now().toString(36)}`
      priorMessages = []
    }

    const userMsg: WebMessage = {
      id: `u-${Date.now().toString(36)}`,
      role: 'user',
      content: clean,
      inputMode,
      createdAt: Date.now()
    }

    const assistantMsgId = `a-${Date.now().toString(36)}`
    const assistantPlaceholder: WebMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      inputMode: 'typed',
      createdAt: Date.now()
    }

    const nextTitle =
      priorMessages.length === 0 ? clean.slice(0, 46) + (clean.length > 46 ? '…' : '') : undefined

    setSessions((prev) => {
      const exists = prev.some((s) => s.id === targetSessionId)
      if (!exists) {
        const created: WebSession = {
          id: targetSessionId!,
          title: nextTitle || 'New Conversation',
          personaId: selectedPersonaId,
          pinned: false,
          updatedAt: Date.now(),
          messages: [userMsg, assistantPlaceholder]
        }
        return [created, ...prev]
      }
      return prev.map((s) =>
        s.id === targetSessionId
          ? {
              ...s,
              title: nextTitle ?? s.title,
              personaId: selectedPersonaId,
              updatedAt: Date.now(),
              messages: [...s.messages, userMsg, assistantPlaceholder]
            }
          : s
      )
    })

    setActiveSessionId(targetSessionId)
    setComposerText('')
    setStreaming(true)

    const controller = new AbortController()
    abortRef.current = controller

    try {
      const result = await streamAssistantResponse({
        prompt: clean,
        persona: activePersona,
        history: priorMessages,
        config: providerConfig,
        signal: controller.signal,
        onDelta: (fullText) => {
          setSessions((prev) =>
            prev.map((s) =>
              s.id === targetSessionId
                ? {
                    ...s,
                    messages: s.messages.map((m) =>
                      m.id === assistantMsgId ? { ...m, content: fullText } : m
                    )
                  }
                : s
            )
          )
        }
      })

      setSessions((prev) =>
        prev.map((s) =>
          s.id === targetSessionId
            ? {
                ...s,
                updatedAt: Date.now(),
                messages: s.messages.map((m) =>
                  m.id === assistantMsgId
                    ? { ...m, content: result.fullText, latencyMs: result.latencyMs }
                    : m
                )
              }
            : s
        )
      )

      if (result.fullText) {
        speakText(result.fullText)
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        const message = err instanceof Error ? err.message : 'Request failed'
        setErrorMsg(message)
      }
    } finally {
      setStreaming(false)
      abortRef.current = null
    }
  }

  const toggleVoiceCapture = (): void => {
    if (listening) {
      recognitionRef.current?.stop()
      if (simVoiceTimerRef.current !== null) {
        window.clearInterval(simVoiceTimerRef.current)
        simVoiceTimerRef.current = null
      }
      setListening(false)
      const captured = liveTranscript.trim()
      setLiveTranscript('')
      if (captured) {
        void sendMessage(captured, 'voice')
      }
      return
    }

    const winAny = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition
    }
    const SpeechRec = winAny.SpeechRecognition ?? winAny.webkitSpeechRecognition

    setListening(true)
    setLiveTranscript('')

    if (SpeechRec) {
      const rec = new SpeechRec()
      recognitionRef.current = rec
      rec.continuous = false
      rec.interimResults = true
      rec.lang = 'en-US'

      let latestText = ''
      rec.onresult = (evt) => {
        let combined = ''
        for (let i = 0; i < evt.results.length; i++) {
          combined += evt.results[i][0].transcript
        }
        latestText = combined.trim()
        setLiveTranscript(latestText)
      }
      rec.onerror = () => {
        setListening(false)
      }
      rec.onend = () => {
        setListening(false)
        setLiveTranscript('')
        if (latestText) {
          void sendMessage(latestText, 'voice')
        }
      }
      try {
        rec.start()
        return
      } catch {
        // Fallback cleanly to interactive simulated voice sample if mic blocked
      }
    }

    const sampleWords = activePersona.samplePrompt.split(/\s+/)
    let idx = 0
    simVoiceTimerRef.current = window.setInterval(() => {
      idx++
      const text = sampleWords.slice(0, idx).join(' ')
      setLiveTranscript(text)
      if (idx >= sampleWords.length) {
        if (simVoiceTimerRef.current !== null) {
          window.clearInterval(simVoiceTimerRef.current)
          simVoiceTimerRef.current = null
        }
        setListening(false)
        setLiveTranscript('')
        void sendMessage(text, 'voice')
      }
    }, 150)
  }

  const handleCopy = async (id: string, text: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(id)
      setTimeout(() => setCopiedId(null), 1500)
    } catch {
      // Ignore clipboard denial
    }
  }

  const avgLatencyMs = useMemo(() => {
    if (!activeSession) return null
    const timings = activeSession.messages
      .map((m) => m.latencyMs)
      .filter((n): n is number => typeof n === 'number')
    if (timings.length === 0) return null
    return Math.round(timings.reduce((a, b) => a + b, 0) / timings.length)
  }, [activeSession])

  const providerBadge =
    providerConfig.mode === 'gemini'
      ? `Gemini · ${providerConfig.geminiModel || '2.5 Flash'}`
      : providerConfig.mode === 'ollama'
        ? `Ollama · ${providerConfig.ollamaModel || 'llama3.2'}`
        : 'Interactive Demo Mode'

  return (
    <div className="mx-auto flex h-[calc(100vh-4rem)] max-w-[1400px] overflow-hidden">
      {/* Left Sessions Sidebar */}
      <aside className="hidden w-72 shrink-0 flex-col border-r border-white/[0.08] bg-[#0A0A0B] md:flex">
        <div className="p-3.5 space-y-3 border-b border-white/[0.06]">
          <button
            type="button"
            onClick={handleCreateNewSession}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#6366F1] px-3 py-2 text-xs font-medium text-white shadow-accent transition hover:bg-[#818CF8]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Session</span>
          </button>

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search sessions…"
              className="w-full rounded-lg border border-white/[0.08] bg-[#121215] py-1.5 pr-3 pl-8 text-xs text-zinc-200 placeholder-zinc-500 outline-none focus:border-[#6366F1]/50"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
          {filteredSessions.length === 0 ? (
            <div className="px-3 py-8 text-center text-xs text-zinc-500">
              No saved sessions yet. Send a message or start voice input.
            </div>
          ) : (
            filteredSessions.map((sess) => {
              const selected = sess.id === activeSessionId
              return (
                <div
                  key={sess.id}
                  className={`group flex items-center justify-between rounded-lg px-2.5 py-2 text-xs transition ${
                    selected
                      ? 'bg-[#17171B] text-zinc-100 border border-white/[0.08]'
                      : 'text-zinc-400 hover:bg-white/[0.03] hover:text-zinc-200 border border-transparent'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveSessionId(sess.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate font-medium">{sess.title}</div>
                    <div className="mt-0.5 text-[10px] text-zinc-500">
                      {(() => {
                        const n = sess.messages.filter((m) => m.role === 'user').length
                        return `${n} ${n === 1 ? 'query' : 'queries'}`
                      })()}
                    </div>
                  </button>

                  <div className="ml-1 flex items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() =>
                        setSessions((prev) =>
                          prev.map((s) =>
                            s.id === sess.id ? { ...s, pinned: !s.pinned } : s
                          )
                        )
                      }
                      title="Pin session"
                      className={`rounded p-1 hover:bg-white/[0.06] ${
                        sess.pinned ? 'text-[#6366F1]' : 'text-zinc-500'
                      }`}
                    >
                      <Pin className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSessions((prev) => prev.filter((s) => s.id !== sess.id))
                        if (activeSessionId === sess.id) {
                          setActiveSessionId(null)
                        }
                      }}
                      title="Delete session"
                      className="rounded p-1 text-zinc-500 hover:bg-white/[0.06] hover:text-rose-400"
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

      {/* Main Conversation Workspace */}
      <main className="flex min-w-0 flex-1 flex-col bg-[#0A0A0B]">
        {/* Top Workspace Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {PERSONAS.map((p) => {
              const active = p.id === selectedPersonaId
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onSelectPersona(p.id)
                    setCadenceOverride(null)
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'bg-[#6366F1]/15 text-indigo-200 border border-[#6366F1]/35'
                      : 'text-zinc-400 hover:text-zinc-200 border border-transparent hover:bg-white/[0.04]'
                  }`}
                >
                  {p.name}
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSpeakReplies((v) => !v)
                if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                  window.speechSynthesis.cancel()
                }
                setSpokenCaption(null)
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#121215] px-2.5 py-1 text-xs text-zinc-300 transition hover:border-white/15"
            >
              {speakReplies ? (
                <Volume2 className="h-3.5 w-3.5 text-[#6366F1]" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-zinc-500" />
              )}
              <span>{speakReplies ? 'Voice On' : 'Muted'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenProviderModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#121215] px-2.5 py-1 text-xs text-zinc-300 transition hover:border-white/15"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-zinc-400" />
              <span>{providerBadge}</span>
            </button>
          </div>
        </div>

        {/* Message Feed */}
        <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
          {!activeSession || activeSession.messages.length === 0 ? (
            <div className="mx-auto mt-10 max-w-xl text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#6366F1]/30 bg-[#6366F1]/10">
                <span className="h-2.5 w-2.5 rounded-full bg-[#6366F1]" />
              </div>
              <h2 className="mt-4 text-xl font-semibold tracking-tight text-zinc-100">
                {activePersona.name} · Web Studio
              </h2>
              <p className="mt-2 text-sm text-zinc-400">{activePersona.summary}</p>

              <div className="mt-7 grid grid-cols-1 gap-2.5 text-left">
                {QUICK_STUDIO_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void sendMessage(q, 'typed')}
                    className="surface-card surface-card-interactive rounded-xl px-4 py-3 text-xs text-zinc-300 transition hover:text-white"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-5">
              {activeSession.messages.map((msg) =>
                msg.role === 'user' ? (
                  <div key={msg.id} className="flex flex-col items-end gap-1">
                    {msg.inputMode === 'voice' && (
                      <span className="font-mono text-[10px] uppercase tracking-wider text-[#6366F1]">
                        You Said · Verbatim Voice
                      </span>
                    )}
                    <div className="max-w-[82%] rounded-2xl border border-[#6366F1]/25 bg-[#6366F1]/12 px-4 py-2.5 text-sm text-zinc-100">
                      {msg.content}
                    </div>
                  </div>
                ) : (
                  <div key={msg.id} className="surface-card rounded-2xl p-4 sm:p-5">
                    <div className="flex items-center justify-between text-[11px] text-zinc-500">
                      <span className="font-medium text-zinc-300">{activePersona.name}</span>
                      <div className="flex items-center gap-2">
                        {msg.latencyMs !== undefined && (
                          <span className="font-mono text-[10px]">{msg.latencyMs}ms</span>
                        )}
                        {msg.content && (
                          <button
                            type="button"
                            onClick={() => void handleCopy(msg.id, msg.content)}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-white/[0.06] hover:text-zinc-200"
                          >
                            {copiedId === msg.id ? (
                              <Check className="h-3 w-3 text-emerald-400" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-2.5 text-sm leading-relaxed text-zinc-200">
                      {msg.content ? (
                        renderFormattedMessage(msg.content)
                      ) : (
                        <span className="font-mono text-xs text-zinc-500">Generating response…</span>
                      )}
                    </div>
                  </div>
                )
              )}
              <div ref={feedEndRef} />
            </div>
          )}
        </div>

        {/* Live Transcript / Caption / Error Strip */}
        {(listening || spokenCaption || errorMsg) && (
          <div className="mx-auto mb-2 w-full max-w-3xl px-4 sm:px-8 space-y-2">
            {listening && (
              <div className="rounded-xl border border-[#6366F1]/40 bg-[#121215] px-4 py-2.5">
                <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-[#6366F1]">
                  <span>You&apos;re Speaking · Live Transcript</span>
                  <span>Click mic to finish</span>
                </div>
                <p className="mt-1 text-sm text-zinc-100">
                  {liveTranscript || 'Listening…'}
                  <span className="ml-1 inline-block h-3.5 w-0.5 animate-pulse bg-[#6366F1] align-middle" />
                </p>
              </div>
            )}

            {spokenCaption && (
              <div className="rounded-xl border border-white/[0.08] bg-[#121215] px-4 py-2">
                <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                  Spoken Out · Live Caption
                </div>
                <p className="mt-1 flex flex-wrap gap-x-1 gap-y-0.5 text-xs">
                  {spokenCaption.words.map((w, i) => (
                    <span
                      key={`${i}-${w}`}
                      className={`rounded px-0.5 ${
                        i === spokenCaption.index
                          ? 'bg-[#6366F1]/25 font-medium text-white'
                          : i < spokenCaption.index
                            ? 'text-zinc-300'
                            : 'text-zinc-600'
                      }`}
                    >
                      {w}
                    </span>
                  ))}
                </p>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
                {errorMsg}
              </div>
            )}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void sendMessage(composerText, 'typed')
          }}
          className="border-t border-white/[0.06] px-4 py-3.5 sm:px-8"
        >
          <div className="mx-auto flex max-w-3xl items-center gap-2 rounded-xl border border-white/[0.08] bg-[#121215] px-3 py-2 focus-within:border-[#6366F1]/50">
            <button
              type="button"
              onClick={toggleVoiceCapture}
              title={listening ? 'Stop voice input' : 'Start live voice input'}
              className={`rounded-lg p-2 transition ${
                listening
                  ? 'bg-[#6366F1] text-white'
                  : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100'
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>

            <input
              type="text"
              value={composerText}
              onChange={(e) => setComposerText(e.target.value)}
              placeholder={`Message ${activePersona.name} or use live voice…`}
              className="w-full bg-transparent text-sm text-zinc-100 placeholder-zinc-500 outline-none"
            />

            {streaming ? (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="inline-flex items-center gap-1 rounded-lg bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.14]"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!composerText.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#6366F1] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#818CF8] disabled:opacity-35"
              >
                <span>Send</span>
                <CornerDownLeft className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </form>
      </main>

      {/* Right Telemetry & Acoustic Inspector */}
      <aside className="hidden w-72 shrink-0 flex-col border-l border-white/[0.08] bg-[#0A0A0B] p-4 space-y-5 lg:flex">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
            Active Persona
          </div>
          <div className="mt-2 rounded-xl border border-white/[0.08] bg-[#121215] p-3.5">
            <div className="text-sm font-semibold text-zinc-100">{activePersona.name}</div>
            <div className="text-xs text-[#818CF8]">{activePersona.role}</div>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">
              {activePersona.systemPrompt}
            </p>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-zinc-500">
            <span>Voice Cadence</span>
            <span className="text-zinc-200">{effectiveCadence.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0.82}
            max={1.18}
            step={0.02}
            value={effectiveCadence}
            onChange={(e) => setCadenceOverride(Number(e.target.value))}
            className="mt-2.5 w-full accent-[#6366F1]"
          />
          <div className="mt-2 rounded-xl border border-white/[0.06] bg-[#121215] p-3 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-zinc-500">Model</span>
              <span className="text-zinc-200">{activePersona.voiceModel.split(' · ')[0]}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">License</span>
              <span className="text-zinc-200">{activePersona.voiceLicense}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">DSP Chain</span>
              <span className="text-zinc-200">{activePersona.dspProfile}</span>
            </div>
          </div>
        </div>

        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
            Session Metrics
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-white/[0.06] bg-[#121215] p-3">
              <div className="text-[10px] text-zinc-500">Messages</div>
              <div className="mt-1 font-mono text-base font-medium text-zinc-100">
                {activeSession?.messages.length ?? 0}
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-[#121215] p-3">
              <div className="text-[10px] text-zinc-500">Avg Latency</div>
              <div className="mt-1 font-mono text-base font-medium text-zinc-100">
                {avgLatencyMs !== null ? `${avgLatencyMs}ms` : '—'}
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  )
}
