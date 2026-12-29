import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  Clipboard,
  Copy,
  CornerDownLeft,
  Keyboard,
  Languages,
  Lock,
  Maximize2,
  Mic,
  Moon,
  Pin,
  PinOff,
  Radio,
  RotateCcw,
  Square,
  Sun,
  Unlock,
  Users,
  Volume2,
  VolumeX,
  X
} from 'lucide-react'
import { getAllCharacters, resolveCharacter } from '@shared/characters'
import {
  LanguageMode,
  PublicConfig,
  SessionsState,
  SpeechLanguage,
  StreamEvent,
  WidgetRuntimeState
} from '@shared/types'
import { BargeInMonitor, VoiceRecorder } from '../utils/audioRecorder'
import { SpeechSpeaker, SpokenWordAnnotation } from '../utils/speechSpeaker'
import { Character3D, CharacterAnimMode } from './Character3D'
import { MarkdownRenderer } from './MarkdownRenderer'

export const WidgetOverlay: React.FC = () => {
  const [config, setConfig] = useState<PublicConfig | null>(null)
  const [sessions, setSessions] = useState<SessionsState>({ activeSessionId: null, sessions: [] })
  const [widgetState, setWidgetState] = useState<WidgetRuntimeState>({
    visible: false,
    pinned: false,
    locked: true,
    hasCustomPosition: false,
    streaming: false,
    focusSafeOverlay: true,
    typingFocusActive: false,
    position: null
  })

  // Siri voice-first + click-Spidey-to-type states
  const [showTextInput, setShowTextInput] = useState(false)
  const [prompt, setPrompt] = useState('')
  const [includeClipboard, setIncludeClipboard] = useState(false)
  const [heardTranscript, setHeardTranscript] = useState<string | null>(null)
  const [heardAnnotation, setHeardAnnotation] = useState<{
    text: string
    engine?: string
  } | null>(null)
  const [liveUserWords, setLiveUserWords] = useState<{
    confirmed: string[]
    live: string[]
    fullText: string
  } | null>(null)
  const [spokenAnnotation, setSpokenAnnotation] = useState<SpokenWordAnnotation | null>(null)

  const [recording, setRecording] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [audioLevel, setAudioLevel] = useState(0)
  const [speaking, setSpeaking] = useState(false)
  const [speakingLevel, setSpeakingLevel] = useState(0)
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null)
  const [widgetSessionId, setWidgetSessionId] = useState<string | null>(null)
  const [replyVisible, setReplyVisible] = useState(false)
  const [statusError, setStatusError] = useState<string | null>(null)
  const [interruptedNotice, setInterruptedNotice] = useState(false)
  const [copiedReply, setCopiedReply] = useState(false)

  const [animClass, setAnimClass] = useState<
    'spider-enter' | 'spider-exit' | 'spider-webdrop-enter' | 'spider-webdrop-exit' | ''
  >('')
  const [summonTrigger, setSummonTrigger] = useState(0)
  const [hoveringControls, setHoveringControls] = useState(false)
  const [isDragging, setIsDragging] = useState(false)

  const inputRef = useRef<HTMLInputElement | null>(null)
  const replyScrollRef = useRef<HTMLDivElement | null>(null)
  const recorderRef = useRef<VoiceRecorder | null>(null)
  const bargeInMonitorRef = useRef<BargeInMonitor | null>(null)
  const relistenTimerRef = useRef<number | null>(null)
  const speakerRef = useRef<SpeechSpeaker | null>(null)
  const inactivityTimerRef = useRef<number | null>(null)
  const animPhaseRef = useRef<'enter' | 'exit' | 'idle'>('idle')

  const isDraggingRef = useRef(false)
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null)
  const didMoveDuringPointerRef = useRef(false)
  const ignoreMouseTimerRef = useRef<number | null>(null)
  const hoveringControlsRef = useRef(false)
  const hadTypingFocusRef = useRef(false)

  const configRef = useRef<PublicConfig | null>(null)
  configRef.current = config
  const recordingRef = useRef(false)
  recordingRef.current = recording
  const speakingRef = useRef(false)
  speakingRef.current = speaking
  const speakingLevelRef = useRef(0)
  speakingLevelRef.current = speakingLevel
  const streamingMsgIdRef = useRef<string | null>(null)
  streamingMsgIdRef.current = streamingMsgId
  const streamingActiveRef = useRef(false)
  streamingActiveRef.current = widgetState.streaming
  const interruptedMsgIdsRef = useRef<Set<string>>(new Set())
  const interruptedTimerRef = useRef<number | null>(null)
  const showTextInputRef = useRef(false)
  showTextInputRef.current = showTextInput
  const widgetSessionIdRef = useRef<string | null>(null)
  widgetSessionIdRef.current = widgetSessionId
  const liveUserWordsRef = useRef(liveUserWords)
  liveUserWordsRef.current = liveUserWords
  const liveSnapshotBusyRef = useRef(false)
  const liveSessionGenRef = useRef(0)
  const liveEngineRef = useRef<string | undefined>(undefined)

  // Strictly scope widget display to the current activation's session (NEVER leak previous sessions)
  const widgetSession = useMemo(() => {
    if (!widgetSessionId) return null
    return sessions.sessions.find((s) => s.id === widgetSessionId) ?? null
  }, [sessions.sessions, widgetSessionId])

  const latestPair = useMemo(() => {
    if (!widgetSession || widgetSession.messages.length === 0) return null
    const msgs = widgetSession.messages
    const lastAssistant = [...msgs].reverse().find((m) => m.role === 'assistant')
    const lastUser = [...msgs].reverse().find((m) => m.role === 'user')
    if (!lastAssistant && !lastUser) return null
    return { user: lastUser, assistant: lastAssistant }
  }, [widgetSession])

  const activeChar = useMemo(() => {
    return resolveCharacter(
      config?.appearance.activeCharacter ?? 'spidey',
      config?.appearance.customCharacters ?? [],
      config?.appearance.characterVoiceOverrides ?? {}
    )
  }, [
    config?.appearance.activeCharacter,
    config?.appearance.customCharacters,
    config?.appearance.characterVoiceOverrides
  ])

  const allCharacters = useMemo(
    () => getAllCharacters(config?.appearance.customCharacters ?? []),
    [config?.appearance.customCharacters]
  )

  const activeArchetypeRef = useRef(activeChar.archetype)
  activeArchetypeRef.current = activeChar.archetype

  const spiderMode: CharacterAnimMode = useMemo(() => {
    if (recording) return 'listening'
    if (transcribing) return 'thinking'
    if (speaking) return 'speaking'
    if (widgetState.streaming || streamingMsgId) {
      return latestPair?.assistant?.content ? 'speaking' : 'thinking'
    }
    return 'idle'
  }, [
    recording,
    transcribing,
    speaking,
    widgetState.streaming,
    streamingMsgId,
    latestPair?.assistant?.content
  ])

  const isBusy = recording || transcribing || speaking || widgetState.streaming || showTextInput

  // Sync busy state to Main Process so blur never interrupts listening/speaking/typing
  useEffect(() => {
    window.jarvisAPI.widget.setBusy(isBusy)
  }, [isBusy])

  const resetInactivityTimer = useCallback(() => {
    if (inactivityTimerRef.current !== null) {
      window.clearTimeout(inactivityTimerRef.current)
      inactivityTimerRef.current = null
    }
    const seconds = config?.appearance.autoHideSeconds ?? 20
    if (
      seconds <= 0 ||
      widgetState.pinned ||
      isBusy ||
      isDraggingRef.current
    ) {
      return
    }
    inactivityTimerRef.current = window.setTimeout(() => {
      window.jarvisAPI.widget.dismiss()
    }, seconds * 1000)
  }, [config?.appearance.autoHideSeconds, widgetState.pinned, isBusy])

  const resetInactivityTimerRef = useRef(resetInactivityTimer)
  resetInactivityTimerRef.current = resetInactivityTimer

  useEffect(() => {
    resetInactivityTimer()
    return () => {
      if (inactivityTimerRef.current !== null) {
        window.clearTimeout(inactivityTimerRef.current)
      }
    }
  }, [resetInactivityTimer])

  const markMsgInterrupted = useCallback((msgId?: string | null) => {
    if (!msgId) return
    const set = interruptedMsgIdsRef.current
    set.add(msgId)
    if (set.size > 20) {
      const oldest = set.values().next().value
      if (oldest) set.delete(oldest)
    }
  }, [])

  const stopAllAudio = useCallback(() => {
    liveSessionGenRef.current++
    liveSnapshotBusyRef.current = false
    if (relistenTimerRef.current !== null) {
      window.clearTimeout(relistenTimerRef.current)
      relistenTimerRef.current = null
    }
    if (interruptedTimerRef.current !== null) {
      window.clearTimeout(interruptedTimerRef.current)
      interruptedTimerRef.current = null
    }
    bargeInMonitorRef.current?.stop()
    if (recorderRef.current?.isRecording()) {
      recorderRef.current.cancel()
    }
    setRecording(false)
    setAudioLevel(0)
    setLiveUserWords(null)
    setInterruptedNotice(false)
    speakerRef.current?.stop()
  }, [])

  const clearWidgetConversation = useCallback(() => {
    liveSessionGenRef.current++
    liveSnapshotBusyRef.current = false
    widgetSessionIdRef.current = null
    setWidgetSessionId(null)
    setReplyVisible(false)
    setHeardTranscript(null)
    setHeardAnnotation(null)
    setLiveUserWords(null)
    setSpokenAnnotation(null)
    setStatusError(null)
    setPrompt('')
    setIncludeClipboard(false)
    setStreamingMsgId(null)
    hadTypingFocusRef.current = false
    setShowTextInput(false)
    void window.jarvisAPI.widget.setTypingFocus(false)
    speakerRef.current?.stop()
    speakerRef.current?.reset()
  }, [])

  const submitPrompt = useCallback(
    async (
      text: string,
      meta?: {
        inputMode?: 'voice' | 'typed'
        sttEngine?: string
        detectedLanguage?: SpeechLanguage
      }
    ) => {
      const clean = text.trim()
      if (!clean) return

      setStatusError(null)
      setHeardTranscript(clean)
      setReplyVisible(true)
      hadTypingFocusRef.current = false
      setShowTextInput(false)
      void window.jarvisAPI.widget.setTypingFocus(false)
      setSpokenAnnotation(null)
      speakerRef.current?.stop()
      speakerRef.current?.reset()

      try {
        const currentSid = widgetSessionIdRef.current
        const res = await window.jarvisAPI.chat.sendPrompt(
          clean,
          'widget',
          currentSid
            ? {
                sessionId: currentSid,
                inputMode: meta?.inputMode,
                sttEngine: meta?.sttEngine,
                detectedLanguage: meta?.detectedLanguage
              }
            : {
                forceNewSession: true,
                inputMode: meta?.inputMode,
                sttEngine: meta?.sttEngine,
                detectedLanguage: meta?.detectedLanguage
              }
        )
        widgetSessionIdRef.current = res.sessionId
        setWidgetSessionId(res.sessionId)
        setStreamingMsgId(res.assistantMessageId)
      } catch (err) {
        setStatusError(err instanceof Error ? err.message : 'Failed to send prompt')
      }
    },
    []
  )

  const finishAndTranscribe = useCallback(
    async (requireDetectedSpeech: boolean) => {
      const recorder = recorderRef.current
      if (!recorder || !recorder.isRecording()) return

      const hadSpeech = recorder.hasDetectedSpeech()
      liveSessionGenRef.current++
      liveSnapshotBusyRef.current = false
      setRecording(false)
      setAudioLevel(0)

      if (requireDetectedSpeech && !hadSpeech) {
        recorder.cancel()
        setLiveUserWords(null)
        return
      }

      setTranscribing(true)
      try {
        const audio = await recorder.stop()
        const res = await window.jarvisAPI.voice.transcribe({
          ...audio,
          partial: false,
          language: configRef.current?.appearance.languageMode ?? 'auto'
        })
        const liveFallback = liveUserWordsRef.current?.fullText.trim()
        const heardText = res.ok && res.text?.trim() ? res.text.trim() : liveFallback
        const engine = res.ok && res.text?.trim() ? res.engine : (liveEngineRef.current ?? res.engine)

        setLiveUserWords(null)
        if (heardText) {
          setHeardAnnotation({ text: heardText, engine })
          await submitPrompt(heardText, {
            inputMode: 'voice',
            sttEngine: engine,
            detectedLanguage: res.detectedLanguage
          })
        } else {
          setStatusError(res.error || 'Could not hear clearly. Click character to type or try again.')
        }
      } catch (err) {
        const liveFallback = liveUserWordsRef.current?.fullText.trim()
        setLiveUserWords(null)
        if (liveFallback) {
          setHeardAnnotation({ text: liveFallback, engine: liveEngineRef.current })
          await submitPrompt(liveFallback, { inputMode: 'voice', sttEngine: liveEngineRef.current })
        } else {
          setStatusError(err instanceof Error ? err.message : 'Voice transcription failed')
        }
      } finally {
        setTranscribing(false)
      }
    },
    [submitPrompt]
  )

  const startVoiceListening = useCallback(async (existingStream?: MediaStream) => {
    if (recordingRef.current) return
    if (relistenTimerRef.current !== null) {
      window.clearTimeout(relistenTimerRef.current)
      relistenTimerRef.current = null
    }
    bargeInMonitorRef.current?.stop()
    setStatusError(null)
    if (showTextInputRef.current) {
      hadTypingFocusRef.current = false
      setShowTextInput(false)
      void window.jarvisAPI.widget.setTypingFocus(false)
    }
    setLiveUserWords(null)
    liveEngineRef.current = undefined
    liveSnapshotBusyRef.current = false
    const myLiveGen = ++liveSessionGenRef.current
    if (streamingMsgIdRef.current) {
      markMsgInterrupted(streamingMsgIdRef.current)
      setStreamingMsgId(null)
    }
    if (streamingActiveRef.current) {
      void window.jarvisAPI.chat.stopStream()
    }
    speakerRef.current?.stop()

    try {
      if (!recorderRef.current) {
        recorderRef.current = new VoiceRecorder()
      }
      await recorderRef.current.start({
        silenceMs: 1300,
        noSpeechTimeoutMs: 12000,
        liveSnapshotIntervalMs: 1050,
        existingStream,
        includeWavInSnapshots: Boolean(
          configRef.current?.appearance.preferLocalStt ||
            configRef.current?.activeProvider === 'ollama'
        ),
        onLevel: (lvl) => setAudioLevel(lvl),
        onLiveSnapshot: (snapshot) => {
          if (
            liveSnapshotBusyRef.current ||
            !recordingRef.current ||
            myLiveGen !== liveSessionGenRef.current
          ) {
            return
          }
          liveSnapshotBusyRef.current = true
          void window.jarvisAPI.voice
            .transcribe({
              ...snapshot,
              partial: true,
              language: configRef.current?.appearance.languageMode ?? 'auto'
            })
            .then((res) => {
              if (myLiveGen !== liveSessionGenRef.current || !recordingRef.current) return
              const text = res.ok ? res.text?.trim() : ''
              if (!text) return
              liveEngineRef.current = res.engine
              const nextWords = text.split(/\s+/).filter(Boolean)
              const prevWords = (liveUserWordsRef.current?.fullText ?? '')
                .split(/\s+/)
                .filter(Boolean)
              let matchLen = 0
              while (
                matchLen < prevWords.length &&
                matchLen < nextWords.length &&
                prevWords[matchLen].toLowerCase() === nextWords[matchLen].toLowerCase()
              ) {
                matchLen++
              }
              setLiveUserWords({
                confirmed: nextWords.slice(0, matchLen),
                live: nextWords.slice(matchLen),
                fullText: text
              })
            })
            .catch(() => {
              // Ignore transient live snapshot error
            })
            .finally(() => {
              liveSnapshotBusyRef.current = false
            })
        },
        onSpeechEnd: () => {
          void finishAndTranscribe(true)
        },
        onNoSpeechTimeout: () => {
          liveSessionGenRef.current++
          recorderRef.current?.cancel()
          setRecording(false)
          setAudioLevel(0)
          setLiveUserWords(null)
          setInterruptedNotice(false)
        }
      })
      setRecording(true)
    } catch (err) {
      setRecording(false)
      setStatusError(err instanceof Error ? err.message : 'Microphone unavailable')
    }
  }, [finishAndTranscribe])

  const startVoiceListeningRef = useRef(startVoiceListening)
  startVoiceListeningRef.current = startVoiceListening

  const interruptAssistantAndListen = useCallback(
    (existingStream?: MediaStream) => {
      if (relistenTimerRef.current !== null) {
        window.clearTimeout(relistenTimerRef.current)
        relistenTimerRef.current = null
      }
      if (streamingMsgIdRef.current) {
        markMsgInterrupted(streamingMsgIdRef.current)
      }
      if (latestPair?.assistant?.id && (streamingActiveRef.current || speakingRef.current)) {
        markMsgInterrupted(latestPair.assistant.id)
      }
      setStreamingMsgId(null)
      speakerRef.current?.stop()
      void window.jarvisAPI.chat.stopStream()
      setInterruptedNotice(true)
      if (interruptedTimerRef.current !== null) {
        window.clearTimeout(interruptedTimerRef.current)
      }
      interruptedTimerRef.current = window.setTimeout(() => {
        setInterruptedNotice(false)
        interruptedTimerRef.current = null
      }, 2200)
      void startVoiceListeningRef.current(existingStream)
    },
    [markMsgInterrupted, latestPair?.assistant?.id]
  )

  const interruptAssistantAndListenRef = useRef(interruptAssistantAndListen)
  interruptAssistantAndListenRef.current = interruptAssistantAndListen

  const stopAllAudioRef = useRef(stopAllAudio)
  stopAllAudioRef.current = stopAllAudio
  const clearWidgetConversationRef = useRef(clearWidgetConversation)
  clearWidgetConversationRef.current = clearWidgetConversation

  // Keep SpeechSpeaker synced with active character's Piper voice, DSP preset, speed & language voices
  useEffect(() => {
    speakerRef.current?.configureVoice(
      activeChar.voiceId,
      activeChar.dspPreset,
      activeChar.rateOverride,
      {
        characterId: activeChar.id,
        englishVoiceId: config?.appearance.englishVoiceId,
        teluguVoiceId: config?.appearance.teluguVoiceId,
        hindiVoiceId: config?.appearance.hindiVoiceId,
        voiceSpeed: config?.appearance.voiceSpeed ?? 1.12
      }
    )
  }, [
    activeChar.id,
    activeChar.voiceId,
    activeChar.dspPreset,
    activeChar.rateOverride,
    config?.appearance.englishVoiceId,
    config?.appearance.teluguVoiceId,
    config?.appearance.hindiVoiceId,
    config?.appearance.voiceSpeed
  ])

  // Siri-style mid-speech & mid-response interruption (continuous echo-canceled barge-in)
  const bargeEnabled = config?.appearance.bargeInEnabled ?? true
  const canBargeIn =
    bargeEnabled &&
    !showTextInput &&
    !recording &&
    !transcribing &&
    (speaking || widgetState.streaming || Boolean(streamingMsgId))

  useEffect(() => {
    if (!canBargeIn) {
      bargeInMonitorRef.current?.stop()
      return
    }
    if (!bargeInMonitorRef.current) {
      bargeInMonitorRef.current = new BargeInMonitor()
    }
    void bargeInMonitorRef.current
      .start({
        isAssistantSpeaking: () => speakingRef.current,
        getSpeakerLevel: () => speakingLevelRef.current,
        sustainMs: 170,
        thinkingSustainMs: 130,
        onBargeIn: (stream) => {
          interruptAssistantAndListenRef.current(stream)
        }
      })
      .catch(() => {
        // Ignore mic monitor errors silently
      })
    return () => {
      bargeInMonitorRef.current?.stop()
    }
  }, [canBargeIn])

  // Initialize SpeechSpeaker & IPC listeners once
  useEffect(() => {
    speakerRef.current = new SpeechSpeaker(
      (isNowSpeaking) => setSpeaking(isNowSpeaking),
      (lvl) => setSpeakingLevel(lvl),
      (annotation) => setSpokenAnnotation(annotation),
      () => {
        if (
          (configRef.current?.appearance.continuousConversation ?? true) &&
          animPhaseRef.current !== 'exit' &&
          !showTextInputRef.current &&
          !recordingRef.current
        ) {
          if (relistenTimerRef.current !== null) {
            window.clearTimeout(relistenTimerRef.current)
          }
          relistenTimerRef.current = window.setTimeout(() => {
            if (
              animPhaseRef.current !== 'exit' &&
              !showTextInputRef.current &&
              !recordingRef.current
            ) {
              void startVoiceListeningRef.current()
            }
          }, 260)
        }
      }
    )

    void Promise.all([
      window.jarvisAPI.config.get(),
      window.jarvisAPI.sessions.list(),
      window.jarvisAPI.widget.getState()
    ]).then(([cfg, sess, wState]) => {
      setConfig(cfg)
      setSessions(sess)
      setWidgetState(wState)
      const resolved = resolveCharacter(
        cfg.appearance.activeCharacter,
        cfg.appearance.customCharacters,
        cfg.appearance.characterVoiceOverrides
      )
      speakerRef.current?.configureVoice(
        resolved.voiceId,
        resolved.dspPreset,
        resolved.rateOverride,
        {
          characterId: resolved.id,
          englishVoiceId: cfg.appearance.englishVoiceId,
          teluguVoiceId: cfg.appearance.teluguVoiceId,
          hindiVoiceId: cfg.appearance.hindiVoiceId,
          voiceSpeed: cfg.appearance.voiceSpeed ?? 1.12
        }
      )
      speakerRef.current?.setMuted(!cfg.appearance.speakReplies)
    })

    const unsubConfig = window.jarvisAPI.config.onUpdated((cfg) => {
      setConfig(cfg)
      const resolved = resolveCharacter(
        cfg.appearance.activeCharacter,
        cfg.appearance.customCharacters,
        cfg.appearance.characterVoiceOverrides
      )
      speakerRef.current?.configureVoice(
        resolved.voiceId,
        resolved.dspPreset,
        resolved.rateOverride,
        {
          characterId: resolved.id,
          englishVoiceId: cfg.appearance.englishVoiceId,
          teluguVoiceId: cfg.appearance.teluguVoiceId,
          hindiVoiceId: cfg.appearance.hindiVoiceId,
          voiceSpeed: cfg.appearance.voiceSpeed ?? 1.12
        }
      )
      speakerRef.current?.setMuted(!cfg.appearance.speakReplies)
    })

    const unsubSessions = window.jarvisAPI.sessions.onUpdated((sess) => setSessions(sess))
    const unsubState = window.jarvisAPI.widget.onStateChange((state) => setWidgetState(state))

    const unsubStream = window.jarvisAPI.chat.onStreamEvent((evt: StreamEvent) => {
      if (widgetSessionIdRef.current && evt.sessionId !== widgetSessionIdRef.current) {
        return
      }
      if (!widgetSessionIdRef.current) {
        return
      }
      const wasInterrupted =
        Boolean(evt.aborted) ||
        interruptedMsgIdsRef.current.has(evt.messageId) ||
        recordingRef.current
      if (evt.done) {
        setStreamingMsgId(null)
        if (evt.error) {
          setStatusError(evt.error)
        } else if (evt.fullContent && !wasInterrupted) {
          speakerRef.current?.enqueueDelta(evt.fullContent, true)
        }
      } else {
        if (wasInterrupted) return
        setStreamingMsgId(evt.messageId)
        setStatusError(null)
        setReplyVisible(true)
        if (evt.fullContent) {
          speakerRef.current?.enqueueDelta(evt.fullContent, false)
        }
      }
    })

    const unsubEnter = window.jarvisAPI.widget.onPlayEnter(() => {
      animPhaseRef.current = 'enter'
      clearWidgetConversationRef.current()
      setAnimClass('')
      const cfg = configRef.current
      if (cfg?.appearance.speakReplies) {
        const speed = Math.max(0.8, Math.min(1.5, cfg.appearance.voiceSpeed ?? 1.12))
        const resolved = resolveCharacter(
          cfg.appearance.activeCharacter,
          cfg.appearance.customCharacters,
          cfg.appearance.characterVoiceOverrides
        )
        const enVoice =
          cfg.appearance.englishVoiceId && cfg.appearance.englishVoiceId !== 'auto'
            ? cfg.appearance.englishVoiceId
            : resolved.voiceId
        const enScale = Number(Math.max(0.68, Math.min(1.25, 0.98 / speed)).toFixed(2))
        const indicScale = Number(Math.max(0.62, Math.min(1.25, 0.94 / speed)).toFixed(2))
        window.jarvisAPI.tts.warmup(enVoice, { lengthScale: enScale })
        if (cfg.appearance.languageMode === 'te') {
          window.jarvisAPI.tts.warmup(cfg.appearance.teluguVoiceId || 'venkatesh', {
            lengthScale: indicScale
          })
        } else if (cfg.appearance.languageMode === 'hi') {
          window.jarvisAPI.tts.warmup(cfg.appearance.hindiVoiceId || 'pratham', {
            lengthScale: indicScale
          })
        }
      }
      requestAnimationFrame(() => {
        setSummonTrigger((n) => n + 1)
        const enterCls =
          activeArchetypeRef.current === 'spidey-drop'
            ? 'spider-webdrop-enter'
            : 'spider-enter'
        setAnimClass(enterCls)
        if (configRef.current?.appearance.autoListenOnSummon ?? true) {
          void startVoiceListeningRef.current()
        }
      })
      resetInactivityTimerRef.current()
    })

    const unsubExit = window.jarvisAPI.widget.onPlayExit(() => {
      animPhaseRef.current = 'exit'
      stopAllAudioRef.current()
      clearWidgetConversationRef.current()
      const prefersReduced =
        window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        configRef.current?.appearance.animationIntensity === 'reduced'
      const exitCls =
        activeArchetypeRef.current === 'spidey-drop'
          ? 'spider-webdrop-exit'
          : 'spider-exit'
      setAnimClass(exitCls)
      if (prefersReduced) {
        setTimeout(() => window.jarvisAPI.widget.notifyExitComplete(), 160)
      }
    })

    return () => {
      unsubConfig()
      unsubSessions()
      unsubState()
      unsubStream()
      unsubEnter()
      unsubExit()
      stopAllAudioRef.current()
    }
  }, [])

  // Auto-scroll multi-query thread inside widget bubble
  useEffect(() => {
    if (replyVisible && replyScrollRef.current) {
      replyScrollRef.current.scrollTop = replyScrollRef.current.scrollHeight
    }
  }, [replyVisible, widgetSession?.messages.length, latestPair?.assistant?.content])

  // Escape dismisses widget
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault()
        stopAllAudio()
        hadTypingFocusRef.current = false
        setShowTextInput(false)
        void window.jarvisAPI.widget.setTypingFocus(false)
        window.jarvisAPI.widget.dismiss()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [stopAllAudio])

  const handleAnimationEnd = (): void => {
    if (animPhaseRef.current === 'exit') {
      animPhaseRef.current = 'idle'
      window.jarvisAPI.widget.notifyExitComplete()
    } else if (animPhaseRef.current === 'enter') {
      animPhaseRef.current = 'idle'
    }
  }

  // Hover mouse pass-through helpers so desktop clicks pass through transparent areas
  const enterInteractiveRegion = (): void => {
    if (ignoreMouseTimerRef.current !== null) {
      window.clearTimeout(ignoreMouseTimerRef.current)
      ignoreMouseTimerRef.current = null
    }
    hoveringControlsRef.current = true
    setHoveringControls(true)
    window.jarvisAPI.widget.setIgnoreMouse(false)
  }

  const leaveInteractiveRegion = (): void => {
    if (isDraggingRef.current) return
    if (ignoreMouseTimerRef.current !== null) {
      window.clearTimeout(ignoreMouseTimerRef.current)
    }
    ignoreMouseTimerRef.current = window.setTimeout(() => {
      hoveringControlsRef.current = false
      setHoveringControls(false)
      if (!isDraggingRef.current && !showTextInputRef.current) {
        window.jarvisAPI.widget.setIgnoreMouse(true)
      }
    }, 90)
  }

  // Pointer handlers on Spider-Man:
  // - When unlocked & dragged >= 6px: moves window via DPI-safe Main Process cursor tracking.
  // - When clicked (< 6px): toggles the hidden typing box!
  const handleSpiderPointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    resetInactivityTimer()
    if (e.button !== 0) return

    pointerDownPosRef.current = { x: e.clientX, y: e.clientY }
    didMoveDuringPointerRef.current = false

    if (!widgetState.locked) {
      isDraggingRef.current = true
      setIsDragging(true)
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        // Ignore capture unsupported
      }
      window.jarvisAPI.widget.startDrag()
    }
  }

  const handleSpiderPointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (pointerDownPosRef.current) {
      const dx = e.clientX - pointerDownPosRef.current.x
      const dy = e.clientY - pointerDownPosRef.current.y
      if (Math.hypot(dx, dy) >= 6) {
        didMoveDuringPointerRef.current = true
      }
    }
    if (isDraggingRef.current) {
      window.jarvisAPI.widget.moveDrag()
    }
  }

  const handleSpiderPointerEnd = (e: React.PointerEvent<HTMLDivElement>): void => {
    const wasClick = pointerDownPosRef.current !== null && !didMoveDuringPointerRef.current
    pointerDownPosRef.current = null

    if (isDraggingRef.current) {
      isDraggingRef.current = false
      setIsDragging(false)
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId)
        }
      } catch {
        // Ignore release errors
      }
      window.jarvisAPI.widget.endDrag()
    }

    if (wasClick) {
      handleClickSpidey()
    }
    resetInactivityTimer()
  }

  const focusSafe = config?.appearance.focusSafeOverlay ?? widgetState.focusSafeOverlay

  const openTextInput = useCallback(async () => {
    stopAllAudio()
    setStatusError(null)
    hadTypingFocusRef.current = false
    setShowTextInput(true)
    try {
      await window.jarvisAPI.widget.setTypingFocus(true)
    } catch {
      // Ignore IPC focus errors
    }
    setTimeout(() => inputRef.current?.focus(), 40)
  }, [stopAllAudio])

  const closeTextInput = useCallback(() => {
    hadTypingFocusRef.current = false
    setShowTextInput(false)
    void window.jarvisAPI.widget.setTypingFocus(false)
    if (!isDraggingRef.current && !hoveringControlsRef.current) {
      window.jarvisAPI.widget.setIgnoreMouse(true)
    }
  }, [])

  // If the user clicks back into their browser while typing, end typing focus cleanly without dismissing the widget
  useEffect(() => {
    if (widgetState.typingFocusActive) {
      hadTypingFocusRef.current = true
    } else if (hadTypingFocusRef.current && focusSafe && showTextInput) {
      hadTypingFocusRef.current = false
      setShowTextInput(false)
      if (!isDraggingRef.current && !hoveringControlsRef.current) {
        window.jarvisAPI.widget.setIgnoreMouse(true)
      }
    }
  }, [widgetState.typingFocusActive, focusSafe, showTextInput])

  const handleClickSpidey = (): void => {
    if (showTextInput) {
      closeTextInput()
      void startVoiceListening()
      return
    }
    if (speakingRef.current || streamingActiveRef.current || Boolean(streamingMsgIdRef.current)) {
      interruptAssistantAndListen()
      return
    }
    if (focusSafe) {
      if (recordingRef.current) {
        void finishAndTranscribe(false)
      } else {
        void startVoiceListening()
      }
      return
    }
    void openTextInput()
  }

  const handleTypedSubmit = async (e?: React.FormEvent): Promise<void> => {
    e?.preventDefault()
    const trimmed = prompt.trim()
    if (!trimmed || widgetState.streaming) return

    let finalPrompt = trimmed
    if (includeClipboard) {
      try {
        const clip = (await window.jarvisAPI.clipboard.readText()).trim()
        if (clip) {
          finalPrompt = `${trimmed}\n\n[Clipboard Context]\n\`\`\`\n${clip.slice(0, 6000)}\n\`\`\``
        }
      } catch {
        // Ignore clipboard errors
      }
    }

    setPrompt('')
    setIncludeClipboard(false)
    await submitPrompt(finalPrompt)
  }

  const handleCycleCharacter = async (): Promise<void> => {
    if (allCharacters.length <= 1) return
    const idx = allCharacters.findIndex((c) => c.id === activeChar.id)
    const next = allCharacters[(idx + 1) % allCharacters.length]
    stopAllAudio()
    const res = await window.jarvisAPI.config.update({
      appearance: { activeCharacter: next.id }
    })
    setConfig(res.config)
  }

  const activeTheme = config?.appearance.themeMode ?? 'dark'

  useEffect(() => {
    document.documentElement.dataset.theme = activeTheme
    document.documentElement.classList.toggle('dark', activeTheme === 'dark')
  }, [activeTheme])

  const handleToggleTheme = async (): Promise<void> => {
    const nextTheme = activeTheme === 'dark' ? 'light' : 'dark'
    const res = await window.jarvisAPI.config.update({
      appearance: { themeMode: nextTheme }
    })
    setConfig(res.config)
  }

  const handleToggleMute = async (): Promise<void> => {
    const nextSpeak = !(config?.appearance.speakReplies ?? true)
    const res = await window.jarvisAPI.config.update({
      appearance: { speakReplies: nextSpeak }
    })
    setConfig(res.config)
    speakerRef.current?.setMuted(!nextSpeak)
  }

  const handleCycleLanguage = async (): Promise<void> => {
    const order: LanguageMode[] = ['auto', 'te', 'hi', 'en']
    const cur = config?.appearance.languageMode ?? 'auto'
    const next = order[(order.indexOf(cur) + 1) % order.length]
    const res = await window.jarvisAPI.config.update({
      appearance: { languageMode: next }
    })
    setConfig(res.config)
  }

  const handleToggleContinuous = async (): Promise<void> => {
    const next = !(config?.appearance.continuousConversation ?? true)
    const res = await window.jarvisAPI.config.update({
      appearance: { continuousConversation: next }
    })
    setConfig(res.config)
  }

  const handleCycleVoiceSpeed = async (): Promise<void> => {
    const presets = [1.0, 1.12, 1.25, 1.4]
    const cur = config?.appearance.voiceSpeed ?? 1.12
    const nextIdx = presets.findIndex((p) => p > cur + 0.03)
    const next = nextIdx >= 0 ? presets[nextIdx] : presets[0]
    const res = await window.jarvisAPI.config.update({
      appearance: { voiceSpeed: next }
    })
    setConfig(res.config)
  }

  const langBadgeLabel =
    config?.appearance.languageMode === 'te'
      ? 'తె'
      : config?.appearance.languageMode === 'hi'
        ? 'हिं'
        : config?.appearance.languageMode === 'en'
          ? 'EN'
          : 'Auto'

  const handleCopyReply = async (): Promise<void> => {
    const text = latestPair?.assistant?.content
    if (!text) return
    await window.jarvisAPI.clipboard.writeText(text)
    setCopiedReply(true)
    setTimeout(() => setCopiedReply(false), 1600)
  }

  const intensity = config?.appearance.animationIntensity ?? 'full'
  const reducedMotion =
    intensity === 'reduced' ||
    (typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const opacity = config?.appearance.widgetOpacity ?? 0.92
  const speakReplies = config?.appearance.speakReplies ?? true

  const replyContent = latestPair?.assistant?.content ?? ''
  const replyError = statusError || latestPair?.assistant?.error

  return (
    <div
      data-intensity={intensity}
      className={`flex h-full w-full flex-col items-center justify-start ${
        activeChar.archetype === 'spidey-drop' ? 'pt-0' : 'pt-2'
      } px-3 pb-4`}
      onMouseMove={resetInactivityTimer}
    >
      <div
        onAnimationEnd={handleAnimationEnd}
        className={`spider-widget-shell ${animClass} flex w-full flex-col items-center`}
      >
        {/* Floating Active 3D Character + MacBook-Siri Halo + Hover Micro-Controls */}
        <div
          onMouseEnter={enterInteractiveRegion}
          onMouseLeave={leaveInteractiveRegion}
          className="relative flex items-center justify-center"
        >
          {/* Soft MacBook-Siri ambient glow matching active character */}
          <div
            aria-hidden="true"
            style={{
              backgroundColor:
                spiderMode === 'speaking'
                  ? activeChar.archetype === 'spidey'
                    ? 'rgba(250, 204, 21, 0.24)'
                    : `${activeChar.accentHex}44`
                  : spiderMode === 'listening'
                    ? `${activeChar.accentHex}44`
                    : `${activeChar.accentHex}22`,
              transform: `scale(${
                spiderMode === 'listening'
                  ? 1 + audioLevel * 0.2
                  : spiderMode === 'speaking'
                    ? 1 + speakingLevel * 0.2
                    : 1
              })`
            }}
            className="pointer-events-none absolute inset-2 rounded-full blur-xl transition-all duration-150"
          />

          <Character3D
            archetype={activeChar.archetype}
            accentHex={activeChar.accentHex}
            mode={spiderMode}
            audioLevel={audioLevel}
            speakingLevel={speakingLevel}
            reducedMotion={reducedMotion}
            summonTrigger={summonTrigger}
            onPointerDown={handleSpiderPointerDown}
            onPointerMove={handleSpiderPointerMove}
            onPointerUp={handleSpiderPointerEnd}
            onPointerCancel={handleSpiderPointerEnd}
            title={
              focusSafe
                ? widgetState.locked
                  ? `Click ${activeChar.name} to speak (Focus-Safe)`
                  : `Drag to move · Click ${activeChar.name} to speak (Focus-Safe)`
                : widgetState.locked
                  ? `Click ${activeChar.name} to type (or speak into mic)`
                  : `Drag to move · Click ${activeChar.name} to type`
            }
            className={
              widgetState.locked
                ? 'cursor-pointer'
                : isDragging
                  ? 'cursor-grabbing'
                  : 'cursor-grab'
            }
          />

          {/* Compact Hover-Only Floating Micro-Controls */}
          <div
            style={{ backgroundColor: 'rgba(var(--app-widget-bg), 0.92)' }}
            className={`absolute top-0 -right-7 flex flex-col gap-0.5 rounded-full border border-[var(--app-border)] p-0.5 backdrop-blur-md shadow-hud transition-opacity duration-150 ${
              hoveringControls || !widgetState.locked || widgetState.pinned
                ? 'opacity-100 pointer-events-auto'
                : 'opacity-0 pointer-events-none'
            }`}
          >
            <button
              type="button"
              onClick={() => void handleToggleTheme()}
              title={`Switch to ${activeTheme === 'dark' ? 'Light' : 'Dark'} Mode`}
              className="rounded-full p-1 text-slate-400 transition hover:bg-[#E11D48]/14 hover:text-[#FECDD3]"
            >
              {activeTheme === 'dark' ? (
                <Sun className="h-3 w-3" />
              ) : (
                <Moon className="h-3 w-3" />
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleCycleCharacter()}
              title={`Switch Character (${activeChar.name})`}
              className="rounded-full p-1 text-[#FB7185] transition hover:bg-[#E11D48]/18"
            >
              <Users className="h-3 w-3" />
            </button>

            <button
              type="button"
              onClick={() => void window.jarvisAPI.widget.setLocked(!widgetState.locked)}
              title={
                widgetState.locked
                  ? `Position Locked — unlock to drag ${activeChar.name}`
                  : `Unlocked — drag ${activeChar.name} or click to lock`
              }
              className={`rounded-full p-1 transition ${
                widgetState.locked
                  ? 'text-slate-400 hover:bg-[#E11D48]/14 hover:text-[#FB7185]'
                  : 'bg-[#E11D48]/22 text-[#FECDD3]'
              }`}
            >
              {widgetState.locked ? (
                <Lock className="h-3 w-3" />
              ) : (
                <Unlock className="h-3 w-3" />
              )}
            </button>

            {!widgetState.locked && widgetState.hasCustomPosition && (
              <button
                type="button"
                onClick={() => void window.jarvisAPI.widget.resetPosition()}
                title="Snap back to top-right"
                className="rounded-full p-1 text-slate-400 transition hover:bg-[#E11D48]/14 hover:text-[#FB7185]"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            )}

            <button
              type="button"
              onClick={() => void window.jarvisAPI.widget.setPinned(!widgetState.pinned)}
              title={widgetState.pinned ? 'Unpin' : 'Pin open'}
              className={`rounded-full p-1 transition ${
                widgetState.pinned
                  ? 'bg-[#E11D48]/22 text-[#FECDD3]'
                  : 'text-slate-400 hover:bg-[#E11D48]/14 hover:text-[#FB7185]'
              }`}
            >
              {widgetState.pinned ? (
                <Pin className="h-3 w-3" />
              ) : (
                <PinOff className="h-3 w-3" />
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleCycleLanguage()}
              title={`Language: ${config?.appearance.languageMode ?? 'auto'} (click to cycle Auto / తెలుగు / हिन्दी / EN)`}
              className="inline-flex items-center justify-center rounded-full p-1 text-[9px] font-semibold text-[#FB7185] transition hover:bg-[#E11D48]/18"
            >
              {langBadgeLabel === 'Auto' ? <Languages className="h-3 w-3" /> : langBadgeLabel}
            </button>

            <button
              type="button"
              onClick={() => void handleToggleContinuous()}
              title={
                (config?.appearance.continuousConversation ?? true)
                  ? 'Hands-Free Loop ON (auto-listens after reply)'
                  : 'Hands-Free Loop OFF'
              }
              className={`rounded-full p-1 transition ${
                (config?.appearance.continuousConversation ?? true)
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'text-slate-400 hover:bg-[#E11D48]/14'
              }`}
            >
              <Radio className="h-3 w-3" />
            </button>

            <button
              type="button"
              onClick={() => void handleCycleVoiceSpeed()}
              title="Voice talking speed (click to cycle 1.0x / 1.12x / 1.25x / 1.4x)"
              className="inline-flex items-center justify-center rounded-full px-1 py-0.5 font-mono text-[8.5px] font-semibold text-slate-300 transition hover:bg-[#E11D48]/18 hover:text-[#FECDD3]"
            >
              {(config?.appearance.voiceSpeed ?? 1.12).toFixed(1)}×
            </button>

            <button
              type="button"
              onClick={() => void handleToggleMute()}
              title={speakReplies ? 'Mute spoken voice' : 'Unmute spoken voice'}
              className={`rounded-full p-1 transition ${
                speakReplies
                  ? 'text-slate-400 hover:bg-[#E11D48]/14 hover:text-[#FB7185]'
                  : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {speakReplies ? (
                <Volume2 className="h-3 w-3" />
              ) : (
                <VolumeX className="h-3 w-3" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                if (showTextInput) {
                  closeTextInput()
                } else {
                  void openTextInput()
                }
              }}
              title={focusSafe ? 'Type prompt (moves focus while typing)' : 'Type prompt'}
              className={`rounded-full p-1 transition ${
                showTextInput
                  ? 'bg-[#E11D48]/22 text-[#FECDD3]'
                  : 'text-slate-400 hover:bg-[#E11D48]/14 hover:text-[#FB7185]'
              }`}
            >
              <Keyboard className="h-3 w-3" />
            </button>

            <button
              type="button"
              onClick={() => {
                stopAllAudio()
                closeTextInput()
                window.jarvisAPI.widget.expandToDashboard(widgetSessionIdRef.current)
              }}
              title="Open WiggyAssi Dashboard"
              className="rounded-full p-1 text-slate-400 transition hover:bg-[#E11D48]/14 hover:text-[#FB7185]"
            >
              <Maximize2 className="h-3 w-3" />
            </button>

            <button
              type="button"
              onClick={() => {
                stopAllAudio()
                closeTextInput()
                window.jarvisAPI.widget.dismiss()
              }}
              title={`Dismiss (Esc · ${config?.hotkeys.summonWidget ?? 'Alt+Space'})`}
              className="rounded-full p-1 text-slate-400 transition hover:bg-rose-500/20 hover:text-rose-300"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Minimal Siri Floating Caption / Voice / Optional Click-to-Type Capsule */}
        <div
          onMouseEnter={enterInteractiveRegion}
          onMouseLeave={leaveInteractiveRegion}
          className="mt-1 flex w-full max-w-[320px] flex-col items-center gap-1.5"
        >
          {/* 1. Typing Textbox — ONLY shown when user clicked on Spidey */}
          {showTextInput && (
            <form
              onSubmit={handleTypedSubmit}
              style={{ backgroundColor: `rgba(var(--app-widget-bg), ${opacity})` }}
              className="w-full rounded-full border border-[#E11D48]/40 px-3 py-1.5 backdrop-blur-xl shadow-hud-strong"
            >
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    closeTextInput()
                    void startVoiceListening()
                  }}
                  title="Switch back to voice listening"
                  className="rounded-full p-1.5 text-[#FB7185] transition hover:bg-[#E11D48]/14"
                >
                  <Mic className="h-3.5 w-3.5" />
                </button>
                <input
                  ref={inputRef}
                  type="text"
                  value={prompt}
                  onChange={(e) => {
                    setPrompt(e.target.value)
                    resetInactivityTimer()
                  }}
                  placeholder={activeChar.placeholder}
                  className="w-full bg-transparent text-[13px] text-slate-100 placeholder-slate-400 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setIncludeClipboard((v) => !v)}
                  title="Attach clipboard text"
                  className={`rounded-full p-1.5 transition ${
                    includeClipboard
                      ? 'bg-[#E11D48]/22 text-[#FECDD3]'
                      : 'text-slate-400 hover:bg-[#E11D48]/14 hover:text-[#FB7185]'
                  }`}
                >
                  <Clipboard className="h-3.5 w-3.5" />
                </button>
                <button
                  type="submit"
                  disabled={!prompt.trim() || widgetState.streaming}
                  title="Send"
                  className="rounded-full bg-[#E11D48]/22 p-1.5 text-[#FECDD3] transition hover:bg-[#E11D48]/35 disabled:opacity-35"
                >
                  <CornerDownLeft className="h-3.5 w-3.5" />
                </button>
              </div>
            </form>
          )}

          {/* 2. Gemini Voice Mode Live Transcript Card (shows exact spoken words in real time) */}
          {!showTextInput && (recording || transcribing) && (
            <div
              style={{ backgroundColor: `rgba(var(--app-widget-bg), ${opacity})` }}
              className="w-full rounded-[8px] border border-[#E11D48]/40 px-3.5 py-2.5 backdrop-blur-xl shadow-hud"
            >
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex items-end gap-0.5 h-3.5">
                    {[0.5, 0.9, 1.0, 0.75, 0.45].map((weight, idx) => (
                      <span
                        key={idx}
                        style={{
                          height: `${
                            recording
                              ? Math.max(25, Math.min(100, (0.25 + audioLevel * weight) * 100))
                              : 45
                          }%`
                        }}
                        className={`w-1 rounded-full transition-all duration-75 ${
                          recording ? 'bg-[#E11D48]' : 'bg-amber-400 animate-pulse'
                        }`}
                      />
                    ))}
                  </span>
                  <span className="text-[11px] font-medium text-[#FECDD3]">
                    {recording
                      ? interruptedNotice
                        ? 'Interrupted · Listening…'
                        : `Listening · ${langBadgeLabel}`
                      : 'Confirming exact words…'}
                  </span>
                </div>

                {recording && (
                  <button
                    type="button"
                    onClick={() => void finishAndTranscribe(false)}
                    className="rounded-full bg-[#E11D48]/18 px-2.5 py-0.5 text-[10px] font-medium text-[#FECDD3] transition hover:bg-[#E11D48]/35"
                  >
                    Send
                  </button>
                )}
              </div>

              <div className="min-h-[20px] text-[12.5px] leading-snug">
                {liveUserWords && (liveUserWords.confirmed.length > 0 || liveUserWords.live.length > 0) ? (
                  <p className="flex flex-wrap items-baseline gap-x-1 gap-y-0.5">
                    {liveUserWords.confirmed.map((w, idx) => (
                      <span key={`c-${idx}-${w}`} className="font-medium text-slate-50">
                        {w}
                      </span>
                    ))}
                    {liveUserWords.live.map((w, idx) => (
                      <span key={`l-${idx}-${w}`} className="font-medium text-[#FB7185]">
                        {w}
                      </span>
                    ))}
                    {recording && (
                      <span className="inline-block text-[#E11D48] animate-pulse">▍</span>
                    )}
                  </p>
                ) : (
                  <span className="text-xs italic text-slate-400">
                    {recording
                      ? 'Speak now — your exact words appear live here…'
                      : 'Processing what you spoke…'}
                  </span>
                )}
              </div>

              <div className="mt-1.5 text-[10px] text-slate-400">
                {focusSafe ? 'Focus-Safe · Browser stays focused' : `Click ${activeChar.name} to type`}
              </div>
            </div>
          )}

          {/* 3. Streaming / Thinking Pill */}
          {!showTextInput && !recording && !transcribing && widgetState.streaming && !replyContent && (
            <div
              style={{ backgroundColor: `rgba(var(--app-widget-bg), ${opacity})` }}
              className="inline-flex items-center gap-2.5 rounded-full border border-[var(--app-border-strong)] px-4 py-1.5 backdrop-blur-xl shadow-hud"
            >
              <span className="h-2 w-2 rounded-full bg-amber-400 animate-ping" />
              <span className="max-w-[230px] truncate text-xs text-slate-200">
                {heardTranscript || 'Thinking…'}
              </span>
              <button
                type="button"
                onClick={() => interruptAssistantAndListen()}
                title="Interrupt & speak now"
                className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-medium text-amber-200 hover:bg-amber-500/30"
              >
                <Mic className="h-2.5 w-2.5" />
                <span>Interrupt</span>
              </button>
            </div>
          )}

          {/* 3b. Live Word-by-Word SPOKEN Annotation Bar */}
          {spokenAnnotation && spokenAnnotation.words.length > 0 && (
            <div
              style={{ backgroundColor: `rgba(var(--app-widget-bg), ${opacity})` }}
              className="w-full rounded-[8px] border border-amber-400/25 px-3 py-2 backdrop-blur-xl shadow-hud"
            >
              <div className="mb-1 flex items-center justify-between gap-2 text-[9px] font-mono uppercase tracking-wider text-amber-300">
                <span>Spoken Out · {bargeEnabled ? 'Talk or click to interrupt' : 'Live Caption'}</span>
                <div className="flex items-center gap-1.5">
                  <span>
                    {spokenAnnotation.activeWordIndex + 1}/{spokenAnnotation.words.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => interruptAssistantAndListen()}
                    className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/20 px-1.5 py-0.5 font-sans text-[9px] font-medium normal-case tracking-normal text-amber-200 hover:bg-amber-500/30"
                  >
                    <Mic className="h-2.5 w-2.5" />
                    <span>Interrupt</span>
                  </button>
                </div>
              </div>
              <p className="flex flex-wrap gap-x-1 gap-y-0.5 text-[12px] leading-snug">
                {spokenAnnotation.words.map((word, idx) => {
                  const isCurrent = idx === spokenAnnotation.activeWordIndex
                  const isPast = idx < spokenAnnotation.activeWordIndex
                  return (
                    <span
                      key={`${idx}-${word}`}
                      style={
                        isCurrent
                          ? {
                              backgroundColor: 'var(--app-accent-tint)',
                              color: 'var(--app-text)'
                            }
                          : undefined
                      }
                      className={`rounded px-0.5 transition-colors duration-75 ${
                        isCurrent
                          ? 'font-semibold'
                          : isPast
                            ? 'text-slate-200'
                            : 'text-slate-500'
                      }`}
                    >
                      {word}
                    </span>
                  )
                })}
              </p>
            </div>
          )}

          {/* 3c. Live HEARD Annotation Pill */}
          {heardAnnotation && (
            <div
              style={{ backgroundColor: `rgba(var(--app-widget-bg), ${opacity})` }}
              className="w-full rounded-[6px] border border-[var(--app-border-strong)] px-3 py-1.5 backdrop-blur-xl shadow-hud"
            >
              <div className="flex items-center justify-between text-[9px] font-mono uppercase tracking-wider text-[#FB7185]">
                <span>You Said · Exact Words</span>
                {heardAnnotation.engine && <span>{heardAnnotation.engine}</span>}
              </div>
              <p className="mt-0.5 text-[11.5px] leading-snug text-slate-100">
                “{heardAnnotation.text}”
              </p>
            </div>
          )}

          {/* 4. Idle Siri Whisper Pill (when silent timeout / finished & reply closed) */}
          {!showTextInput &&
            !recording &&
            !transcribing &&
            !widgetState.streaming &&
            !replyVisible &&
            !replyError && (
              <div
                style={{ backgroundColor: `rgba(var(--app-widget-bg), ${opacity})` }}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--app-border)] px-3 py-1.5 text-xs text-slate-300 backdrop-blur-xl shadow-hud transition hover:border-[#E11D48]/55"
              >
                <button
                  type="button"
                  onClick={() => void startVoiceListening()}
                  className="inline-flex items-center gap-2 hover:text-[var(--app-text)]"
                >
                  <Mic className="h-3.5 w-3.5 text-[#E11D48]" />
                  <span>
                    {focusSafe
                      ? 'Tap to speak · Focus-Safe'
                      : `Tap to speak · Click ${activeChar.name} to type`}
                  </span>
                </button>
                {focusSafe && (
                  <>
                    <span className="text-slate-500">·</span>
                    <button
                      type="button"
                      onClick={() => void openTextInput()}
                      title="Type prompt (moves focus while typing)"
                      className="rounded-full px-1.5 py-0.5 text-[11px] font-medium text-[#FB7185] hover:bg-[#E11D48]/14"
                    >
                      Type
                    </button>
                  </>
                )}
              </div>
            )}

          {/* 5. Floating Gemini-Style Multi-Query Session Bubble */}
          {(replyVisible || Boolean(replyError)) &&
            ((widgetSession && widgetSession.messages.length > 0) || Boolean(replyError)) && (
              <div
                style={{ backgroundColor: `rgba(var(--app-widget-bg), ${opacity})` }}
                className="w-full rounded-[8px] border border-[var(--app-border)] px-3.5 py-2.5 backdrop-blur-xl shadow-hud"
              >
                {widgetSession && widgetSession.messages.length > 0 && (
                  <div className="mb-1.5 flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-slate-400">
                    <span>
                      Session ·{' '}
                      {widgetSession.messages.filter((m) => m.role === 'user').length}{' '}
                      {widgetSession.messages.filter((m) => m.role === 'user').length === 1
                        ? 'query'
                        : 'queries'}
                    </span>
                    <button
                      type="button"
                      onClick={() => clearWidgetConversation()}
                      className="text-[#FB7185] hover:text-[#FECDD3]"
                    >
                      New Session
                    </button>
                  </div>
                )}

                {replyError && (
                  <div className="mb-2 rounded-[6px] border border-amber-400/30 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-200">
                    {replyError}
                  </div>
                )}

                {widgetSession && widgetSession.messages.length > 0 && (
                  <div
                    ref={replyScrollRef}
                    className="max-h-[195px] space-y-2.5 overflow-y-auto pr-1 select-text cursor-text"
                  >
                    {widgetSession.messages.map((msg) =>
                      msg.role === 'user' ? (
                        <div key={msg.id} className="flex flex-col items-end gap-0.5">
                          {msg.inputMode === 'voice' && (
                            <span className="font-mono text-[9px] uppercase tracking-wider text-[#FB7185]">
                              Heard{msg.sttEngine ? ` · ${msg.sttEngine}` : ''}
                            </span>
                          )}
                          <div className="max-w-[90%] rounded-[8px] border border-[var(--app-border-strong)] bg-[#E11D48]/14 px-3 py-1.5 text-xs text-[var(--app-text)]">
                            {msg.content}
                          </div>
                        </div>
                      ) : (
                        <div key={msg.id} className="space-y-1">
                          {msg.error && (
                            <div className="rounded-[6px] border border-amber-400/30 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-200">
                              {msg.error}
                            </div>
                          )}
                          {msg.content ? (
                            <MarkdownRenderer content={msg.content} compact />
                          ) : (
                            <div className="font-mono text-[11px] text-[#FB7185]">
                              Thinking…
                            </div>
                          )}
                        </div>
                      )
                    )}
                  </div>
                )}

                <div className="mt-2 flex items-center justify-between border-t border-[var(--app-border)] pt-2 text-[11px] text-slate-400">
                  <div className="flex items-center gap-1.5">
                    {speaking || widgetState.streaming ? (
                      <>
                        <button
                          type="button"
                          onClick={() => interruptAssistantAndListen()}
                          className="inline-flex items-center gap-1 rounded-full bg-[#E11D48]/18 px-2 py-0.5 text-[#FECDD3] hover:bg-[#E11D48]/28"
                        >
                          <Mic className="h-2.5 w-2.5" />
                          <span>Interrupt &amp; Speak</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (streamingMsgIdRef.current) markMsgInterrupted(streamingMsgIdRef.current)
                            setStreamingMsgId(null)
                            speakerRef.current?.stop()
                            void window.jarvisAPI.chat.stopStream()
                          }}
                          className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-amber-200 hover:bg-amber-500/30"
                        >
                          <Square className="h-2.5 w-2.5 fill-current" />
                          <span>Stop</span>
                        </button>
                      </>
                    ) : (
                      replyContent &&
                      speakReplies && (
                        <button
                          type="button"
                          onClick={() => speakerRef.current?.speakAll(replyContent)}
                          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 hover:bg-[#E11D48]/14 hover:text-[#FECDD3]"
                        >
                          <Volume2 className="h-3 w-3" />
                          <span>Replay</span>
                        </button>
                      )
                    )}

                    {!recording && !widgetState.streaming && (
                      <button
                        type="button"
                        onClick={() => void startVoiceListening()}
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[#FB7185] hover:bg-[#E11D48]/14"
                      >
                        <Mic className="h-3 w-3" />
                        <span>Ask again</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {replyContent && (
                      <button
                        type="button"
                        onClick={() => void handleCopyReply()}
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 hover:bg-[#E11D48]/14 hover:text-[#FECDD3]"
                      >
                        {copiedReply ? (
                          <Check className="h-3 w-3 text-emerald-400" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>{copiedReply ? 'Copied' : 'Copy'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        speakerRef.current?.stop()
                        setReplyVisible(false)
                        setStatusError(null)
                      }}
                      title="Hide reply"
                      className="rounded-full p-0.5 hover:bg-[#E11D48]/14 hover:text-slate-200"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
            )}
        </div>
      </div>
    </div>
  )
}
