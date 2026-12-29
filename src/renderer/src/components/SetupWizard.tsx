import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Cloud,
  Cpu,
  Download,
  HardDrive,
  Languages,
  Mic,
  Minus,
  Power,
  ShieldCheck,
  Sparkles,
  Volume2,
  X,
  Zap
} from 'lucide-react'
import { OPEN_SOURCE_VOICE_CATALOG } from '@shared/characters'
import {
  LanguageMode,
  PublicConfig,
  SetupInitialState,
  WHISPER_MODEL_CATALOG,
  WhisperDownloadProgress,
  WhisperModelCatalogItem,
  WhisperModelTierId
} from '@shared/types'
import { SpeechSpeaker } from '../utils/speechSpeaker'

type WizardStep = 0 | 1 | 2 | 3

const STEP_LABELS = ['Welcome', 'Whisper AI', 'Voices', 'Ready']

export const SetupWizard: React.FC = () => {
  const [step, setStep] = useState<WizardStep>(0)
  const [setupState, setSetupState] = useState<SetupInitialState | null>(null)
  const [config, setConfig] = useState<PublicConfig | null>(null)
  const [models, setModels] = useState<WhisperModelCatalogItem[]>(WHISPER_MODEL_CATALOG)
  const [selectedTier, setSelectedTier] = useState<WhisperModelTierId | 'cloud'>(
    'large-v3-turbo-q5_0'
  )
  const [progress, setProgress] = useState<WhisperDownloadProgress | null>(null)
  const [downloading, setDownloading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [launchOverlay, setLaunchOverlay] = useState(true)
  const [testingLang, setTestingLang] = useState<'en' | 'te' | null>(null)

  const speakerRef = useRef<SpeechSpeaker | null>(null)

  useEffect(() => {
    speakerRef.current = new SpeechSpeaker((isSpeaking) => {
      if (!isSpeaking) setTestingLang(null)
    })

    void Promise.all([
      window.jarvisAPI.setup.getState(),
      window.jarvisAPI.config.get()
    ]).then(([st, cfg]) => {
      setSetupState(st)
      setConfig(cfg)
      setModels(st.models)
      setSelectedTier(st.selectedTier)
    })

    const unsubProg = window.jarvisAPI.whisper.onDownloadProgress((prog) => {
      setProgress(prog)
      if (prog.status === 'complete') {
        setDownloading(false)
        void window.jarvisAPI.whisper.listModels().then(setModels)
      } else if (prog.status === 'error' || prog.status === 'canceled') {
        setDownloading(false)
        if (prog.status === 'error') {
          setErrorMsg(prog.error || 'Model download failed.')
        }
      }
    })

    return () => {
      unsubProg()
      speakerRef.current?.stop()
    }
  }, [])

  const updateAppearance = async (patch: Partial<PublicConfig['appearance']>): Promise<void> => {
    const res = await window.jarvisAPI.config.update({ appearance: patch })
    setConfig(res.config)
  }

  const handleTierAction = async (): Promise<void> => {
    setErrorMsg(null)
    if (selectedTier === 'cloud') {
      await updateAppearance({ preferLocalStt: false })
      setStep(2)
      return
    }

    const chosen = models.find((m) => m.id === selectedTier)
    if (chosen?.installed && setupState?.whisperBinaryReady) {
      const sel = await window.jarvisAPI.whisper.selectModel(selectedTier)
      if (!sel.ok) {
        setErrorMsg(sel.error || 'Failed to activate Whisper model.')
        return
      }
      await updateAppearance({ preferLocalStt: false })
      setStep(2)
      return
    }

    setDownloading(true)
    setProgress({
      modelId: selectedTier,
      receivedBytes: 0,
      totalBytes: (chosen?.sizeMb ?? 500) * 1048576,
      percent: 1,
      speedMbps: 0,
      status: 'downloading',
      stage: setupState?.whisperBinaryReady
        ? `Downloading ${chosen?.name ?? selectedTier}…`
        : 'Downloading Whisper engine (whisper.cpp)…'
    })
    const res = await window.jarvisAPI.whisper.downloadModel(selectedTier)
    if (res.ok) {
      const [refreshed, nextState] = await Promise.all([
        window.jarvisAPI.whisper.listModels(),
        window.jarvisAPI.setup.getState()
      ])
      setModels(refreshed)
      setSetupState(nextState)
      setStep(2)
    } else if (res.error !== 'Canceled') {
      setErrorMsg(res.error || 'Download failed. Check your internet connection or pick Cloud STT Only.')
    }
    setDownloading(false)
  }

  const handleCancelDownload = async (): Promise<void> => {
    if (selectedTier !== 'cloud') {
      await window.jarvisAPI.whisper.cancelDownload(selectedTier)
    }
    setDownloading(false)
    setProgress(null)
  }

  const handleTestVoice = (lang: 'en' | 'te'): void => {
    if (!speakerRef.current || !config) return
    if (testingLang === lang) {
      speakerRef.current.stop()
      setTestingLang(null)
      return
    }
    speakerRef.current.configureVoice(
      config.appearance.englishVoiceId && config.appearance.englishVoiceId !== 'auto'
        ? config.appearance.englishVoiceId
        : 'cori',
      'studio',
      undefined,
      {
        englishVoiceId: config.appearance.englishVoiceId,
        teluguVoiceId: config.appearance.teluguVoiceId,
        hindiVoiceId: config.appearance.hindiVoiceId,
        voiceSpeed: config.appearance.voiceSpeed ?? 1.12
      }
    )
    setTestingLang(lang)
    if (lang === 'en') {
      const vId =
        config.appearance.englishVoiceId && config.appearance.englishVoiceId !== 'auto'
          ? config.appearance.englishVoiceId
          : 'cori'
      speakerRef.current.speakAll(
        'Welcome to WiggyAssi Studio! Your on-device voice assistant is ready.',
        { voiceId: vId, dspPreset: 'studio' }
      )
    } else {
      speakerRef.current.speakAll(
        'విగ్గీ అసిస్టెంట్ స్టూడియోకి స్వాగతం! తెలుగు వాయిస్ సిద్ధంగా ఉంది.',
        { voiceId: config.appearance.teluguVoiceId || 'venkatesh' }
      )
    }
  }

  const handleFinish = async (): Promise<void> => {
    await window.jarvisAPI.setup.complete({ launchOverlay })
  }

  const englishVoices = OPEN_SOURCE_VOICE_CATALOG.filter((v) => v.language === 'en' && v.bundled)
  const chosenModel = models.find((m) => m.id === selectedTier)
  const recommendedText =
    setupState && setupState.totalRamGb >= 12
      ? 'Recommended for your PC: Studio Pro (Large v3 Turbo Q5) or Ultra Max'
      : setupState && setupState.totalRamGb >= 6
        ? 'Recommended for your PC: Studio Pro (Large v3 Turbo Q5 — Pre-Bundled)'
        : 'Recommended for your PC: Whisper Base (Fast · 142 MB)'

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#121116] text-slate-100 select-none">
      {/* Layered Cyber-Studio Aurora Backdrop */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute -left-24 -top-24 h-80 w-80 rounded-full blur-[96px] opacity-30"
          style={{ background: 'radial-gradient(circle, #6366F1 0%, transparent 70%)' }}
        />
        <div
          className="absolute -right-24 top-10 h-96 w-96 rounded-full blur-[108px] opacity-25"
          style={{ background: 'radial-gradient(circle, #38BDF8 0%, transparent 70%)' }}
        />
        <div
          className="absolute bottom-[-80px] left-1/2 h-72 w-[480px] -translate-x-1/2 rounded-full blur-[96px] opacity-20"
          style={{ background: 'radial-gradient(circle, #10B981 0%, transparent 70%)' }}
        />
        <div
          className="absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage: 'radial-gradient(#94A3B8 1px, transparent 1px)',
            backgroundSize: '24px 24px'
          }}
        />
      </div>

      {/* Custom Frameless Draggable Titlebar */}
      <header
        className="relative z-10 flex h-14 shrink-0 items-center justify-between border-b border-white/10 bg-[#0A0C16]/70 px-5 backdrop-blur-xl"
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      >
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-[4px] border border-[#E11D48]/45 bg-gradient-to-br from-[#E11D48]/30 to-sky-500/20 shadow-[0_0_20px_rgba(56,189,248,0.28)]">
            <svg viewBox="0 0 32 32" className="h-5 w-5" aria-hidden="true">
              <path
                d="M7 11L11.5 22L16 14.5L20.5 22L25 11"
                fill="none"
                stroke="#E0F2FE"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <div>
            <div className="text-xs font-semibold tracking-wide text-white">
              WiggyAssi Studio Setup
            </div>
            <div className="font-mono text-[10px] text-[#FB7185]">
              v2.3.0 · Offline-Ready AI Installer
            </div>
          </div>
        </div>

        {/* Stepper Pills */}
        <div
          className="hidden sm:flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] p-1"
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        >
          {STEP_LABELS.map((label, idx) => {
            const active = step === idx
            const done = step > idx
            return (
              <div
                key={label}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium transition ${
                  active
                    ? 'bg-gradient-to-r from-[#E11D48] to-sky-500 text-white shadow-[0_0_16px_rgba(99,102,241,0.45)]'
                    : done
                      ? 'text-emerald-300'
                      : 'text-slate-400'
                }`}
              >
                {done ? (
                  <Check className="h-3 w-3" />
                ) : (
                  <span className="font-mono text-[10px]">{idx + 1}</span>
                )}
                <span>{label}</span>
              </div>
            )
          })}
        </div>

        {/* Window Controls */}
        <div
          className="flex items-center gap-1"
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        >
          <button
            type="button"
            onClick={() => window.jarvisAPI.setup.windowControl('minimize')}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => window.jarvisAPI.setup.windowControl('close')}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/20 hover:text-rose-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Content Stage */}
      <main className="relative z-10 flex flex-1 flex-col justify-between overflow-y-auto px-8 py-4">
        {step === 0 && (
          <div className="my-auto flex flex-col items-center text-center space-y-6">
            {/* Glowing Cyber-Crest Emblem */}
            <div className="relative flex h-24 w-24 items-center justify-center">
              <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-[#E11D48] via-rose-500 to-orange-500 opacity-30 blur-2xl animate-pulse" />
              <div className="relative flex h-20 w-20 items-center justify-center rounded-3xl border border-sky-300/40 bg-[#0D1120]/90 shadow-[0_0_40px_rgba(56,189,248,0.28)]">
                <svg viewBox="0 0 64 64" className="h-12 w-12" aria-hidden="true">
                  <circle
                    cx="32"
                    cy="32"
                    r="24"
                    fill="none"
                    stroke="rgba(56,189,248,0.45)"
                    strokeWidth="2"
                    strokeDasharray="10 6"
                  />
                  <path
                    d="M16 22L24 44L32 28L40 44L48 22"
                    fill="none"
                    stroke="#E0F2FE"
                    strokeWidth="4.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle cx="32" cy="8" r="3.2" fill="#F43F5E" />
                </svg>
              </div>
            </div>

            <div className="space-y-2 max-w-xl">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#FB7185]/30 bg-[#E11D48]/10 px-3 py-1 text-[11px] font-medium text-[#FECDD3]">
                <Sparkles className="h-3.5 w-3.5 text-[#FB7185]" />
                <span>
                  {setupState?.fromInstaller
                    ? 'Installation Complete · Finalizing Your AI Engines'
                    : 'Interactive On-Device AI & Voice Setup'}
                </span>
              </div>
              <h1 className="bg-gradient-to-r from-white via-rose-100 to-rose-300 bg-clip-text text-3xl font-bold tracking-tight text-transparent">
                Welcome to WiggyAssi Studio
              </h1>
              <p className="text-sm leading-relaxed text-slate-300/90">
                Configure your on-device Whisper speech recognition tier, audition studio-grade
                English, Telugu &amp; Hindi voices, and activate your Focus-Safe desktop companion.
              </p>
            </div>

            {/* Hardware Scan Cards */}
            <div className="grid w-full max-w-3xl grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-[6px] border border-white/10 bg-white/[0.04] p-4 text-left backdrop-blur-md">
                <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  <span>Processor</span>
                  <Cpu className="h-4 w-4 text-[#E11D48]" />
                </div>
                <div className="mt-2 text-lg font-semibold text-white">
                  {setupState?.cpuCount ?? '—'} Threads
                </div>
                <div className="mt-0.5 truncate text-[11px] text-slate-400">
                  {setupState?.cpuModel ?? 'Scanning hardware…'}
                </div>
              </div>

              <div className="rounded-[6px] border border-white/10 bg-white/[0.04] p-4 text-left backdrop-blur-md">
                <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  <span>System Memory</span>
                  <HardDrive className="h-4 w-4 text-[#FB7185]" />
                </div>
                <div className="mt-2 text-lg font-semibold text-white">
                  {setupState?.totalRamGb ?? '—'} GB RAM
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  Plenty of headroom for local AI
                </div>
              </div>

              <div className="rounded-[6px] border border-white/10 bg-white/[0.04] p-4 text-left backdrop-blur-md">
                <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  <span>Local Engines</span>
                  <Zap className="h-4 w-4 text-emerald-400" />
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[
                    {
                      name: setupState?.whisperBinaryReady ? 'Whisper' : 'Whisper (Online)',
                      ok: setupState?.whisperBinaryReady,
                      online: !setupState?.whisperBinaryReady
                    },
                    { name: 'Piper', ok: setupState?.piperReady, online: false },
                    { name: 'llama.cpp', ok: setupState?.llamaReady, online: false }
                  ].map((eng) => (
                    <span
                      key={eng.name}
                      className={`rounded-md border px-2 py-0.5 font-mono text-[10px] ${
                        eng.ok
                          ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300'
                          : eng.online
                            ? 'border-[var(--app-border-strong)] bg-sky-500/15 text-[#FECDD3]'
                            : 'border-white/10 bg-white/5 text-slate-400'
                      }`}
                    >
                      {eng.name}
                    </span>
                  ))}
                </div>
                <div className="mt-1.5 text-[11px] text-slate-400">
                  Ready for offline speech &amp; voices
                </div>
              </div>
            </div>

            <div className="rounded-full border border-emerald-400/25 bg-emerald-500/10 px-4 py-1.5 text-xs text-emerald-200">
              {recommendedText}
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-3">
            <div className="text-center space-y-0.5">
              <h2 className="text-xl font-bold tracking-tight text-white">
                Choose Your On-Device Whisper Model
              </h2>
              <p className="text-xs text-slate-400">
                Select the speech recognition tier to download from the internet.
                <strong className="text-[#FECDD3]"> Studio Pro</strong> is recommended for Telugu, Hindi &amp; English.
              </p>
            </div>

            {errorMsg && (
              <div className="mx-auto max-w-3xl rounded-[4px] border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
                {errorMsg}
              </div>
            )}

            <div className="mx-auto grid max-w-3xl grid-cols-1 gap-2.5 sm:grid-cols-2">
              {models.map((m) => {
                const selected = selectedTier === m.id
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={downloading}
                    onClick={() => {
                      setErrorMsg(null)
                      setSelectedTier(m.id)
                    }}
                    className={`relative rounded-[6px] border p-3.5 text-left backdrop-blur-md transition ${
                      selected
                        ? 'border-[#E11D48] bg-gradient-to-br from-[#E11D48]/20 via-rose-500/10 to-transparent shadow-[0_0_24px_rgba(225,29,72,0.22)]'
                        : 'border-white/10 bg-white/[0.035] hover:border-white/25 hover:bg-white/[0.06]'
                    } disabled:opacity-60`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="whitespace-nowrap text-[13px] font-semibold text-white">
                            {m.name}
                          </span>
                          <span className="shrink-0 whitespace-nowrap rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[9.5px] text-[#FECDD3]">
                            {m.tierLabel}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">{m.indicRating}</div>
                      </div>
                      <span
                        className={`shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[9px] font-semibold uppercase ${
                          m.installed
                            ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                            : m.recommended
                              ? 'border-[#E11D48]/45 bg-sky-500/15 text-[#FECDD3]'
                              : 'border-white/15 bg-white/5 text-slate-300'
                        }`}
                      >
                        {m.installed ? 'Ready Offline' : 'Download'}
                      </span>
                    </div>

                    <p className="mt-1.5 text-[11px] leading-snug text-slate-300/85">
                      {m.summary}
                    </p>

                    <div className="mt-2.5 grid grid-cols-2 gap-3 text-[10px] font-mono">
                      <div className="space-y-1">
                        <div className="flex justify-between text-slate-400">
                          <span>Speed</span>
                          <span className="text-white">{m.speedScore}%</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#E11D48] to-orange-400"
                            style={{ width: `${m.speedScore}%` }}
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-slate-400">
                          <span>Accuracy</span>
                          <span className="text-white">{m.accuracyScore}%</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#FB7185] to-emerald-400"
                            style={{ width: `${m.accuracyScore}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between border-t border-white/10 pt-1.5 font-mono text-[10px] text-slate-400">
                      <span>{m.sizeMb} MB · {m.ramGb} GB RAM</span>
                      {m.recommended && (
                        <span className="font-semibold text-[#FB7185]">★ Recommended</span>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>

            {/* Cloud-Only Optional Row */}
            <div className="mx-auto max-w-3xl">
              <button
                type="button"
                disabled={downloading}
                onClick={() => setSelectedTier('cloud')}
                className={`flex w-full items-center justify-between rounded-[6px] border px-4 py-2.5 text-left transition ${
                  selectedTier === 'cloud'
                    ? 'border-[#E11D48] bg-[#E11D48]/15'
                    : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Cloud className="h-4 w-4 text-[#FB7185]" />
                  <div>
                    <div className="text-xs font-semibold text-white">
                      Cloud STT Only (Skip On-Device Whisper)
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Uses Gemini Multimodal Audio (~500ms, native Telugu/Hindi/English) with zero local model RAM.
                    </div>
                  </div>
                </div>
                <span className="font-mono text-[10px] text-slate-300">0 MB</span>
              </button>
            </div>

            {/* Live Download Progress Panel */}
            {downloading && progress && (
              <div className="mx-auto max-w-3xl rounded-[6px] border border-[#E11D48]/45 bg-[#0C1224]/90 p-4 shadow-[0_0_24px_rgba(56,189,248,0.2)]">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-2 font-medium text-[var(--app-text)]">
                    <Download className="h-4 w-4 animate-bounce text-[#E11D48]" />
                    {progress.stage || `Downloading ${chosenModel?.name ?? selectedTier}…`}
                  </span>
                  <div className="flex items-center gap-3 font-mono text-[11px] text-[#FECDD3]">
                    <span>
                      {(progress.receivedBytes / 1048576).toFixed(0)} /{' '}
                      {(progress.totalBytes / 1048576).toFixed(0)} MB
                    </span>
                    <span>{progress.speedMbps} MB/s</span>
                    <button
                      type="button"
                      onClick={() => void handleCancelDownload()}
                      className="rounded-md border border-rose-400/30 bg-rose-500/15 px-2 py-0.5 text-[10px] text-rose-200 hover:bg-rose-500/25"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#E11D48] via-rose-500 to-orange-400 transition-all duration-150"
                    style={{ width: `${progress.percent}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {step === 2 && config && (
          <div className="mx-auto my-auto w-full max-w-3xl space-y-5">
            <div className="text-center space-y-1">
              <h2 className="text-2xl font-bold tracking-tight text-white">
                Voice &amp; Language Studio
              </h2>
              <p className="text-xs text-slate-400">
                Audition your studio-grade voices and choose your default behavior.
              </p>
            </div>

            <div className="rounded-[6px] border border-white/10 bg-white/[0.04] p-5 space-y-4 backdrop-blur-md">
              <div>
                <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-white">
                  <Languages className="h-4 w-4 text-[#E11D48]" />
                  Default Conversation Language
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'auto', label: 'Auto-Detect' },
                      { id: 'te', label: 'తెలుగు' },
                      { id: 'hi', label: 'हिन्दी' },
                      { id: 'en', label: 'English' }
                    ] as Array<{ id: LanguageMode; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => void updateAppearance({ languageMode: opt.id })}
                      className={`rounded-[4px] border py-2 text-xs font-medium transition ${
                        config.appearance.languageMode === opt.id
                          ? 'border-[#E11D48] bg-gradient-to-r from-[#E11D48]/25 to-rose-600/20 text-white'
                          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 border-t border-white/10 pt-4 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-xs text-slate-300">English Voice (Studio HQ)</span>
                    <button
                      type="button"
                      onClick={() => handleTestVoice('en')}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--app-border-strong)] bg-sky-500/10 px-2 py-0.5 text-[10px] text-[#FECDD3] hover:bg-sky-500/20"
                    >
                      <Volume2 className="h-3 w-3" />
                      <span>{testingLang === 'en' ? 'Stop' : 'Test'}</span>
                    </button>
                  </div>
                  <select
                    value={config.appearance.englishVoiceId ?? 'auto'}
                    onChange={(e) => void updateAppearance({ englishVoiceId: e.target.value })}
                    className="w-full rounded-[4px] border border-white/15 bg-[#0D1120] px-3 py-2 text-xs text-white outline-none"
                  >
                    <option value="auto">Auto (Follow Character)</option>
                    {englishVoices.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-xs text-slate-300">Telugu Voice (తెలుగు)</span>
                    <button
                      type="button"
                      onClick={() => handleTestVoice('te')}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-200 hover:bg-emerald-500/20"
                    >
                      <Volume2 className="h-3 w-3" />
                      <span>{testingLang === 'te' ? 'Stop' : 'Test'}</span>
                    </button>
                  </div>
                  <select
                    value={config.appearance.teluguVoiceId}
                    onChange={(e) => void updateAppearance({ teluguVoiceId: e.target.value })}
                    className="w-full rounded-[4px] border border-white/15 bg-[#0D1120] px-3 py-2 text-xs text-white outline-none"
                  >
                    <option value="venkatesh">Venkatesh · Native Telugu Male</option>
                    <option value="padmavathi">Padmavathi · Native Telugu Female</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-white/10 pt-4 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() =>
                    void updateAppearance({
                      focusSafeOverlay: !config.appearance.focusSafeOverlay
                    })
                  }
                  className="flex items-center justify-between rounded-[4px] border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-left"
                >
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="h-4 w-4 text-emerald-400" />
                    <div>
                      <div className="text-xs font-medium text-white">Focus-Safe Overlay</div>
                      <div className="text-[10px] text-slate-400">Never interrupts browser tabs</div>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                      config.appearance.focusSafeOverlay
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-white/10 text-slate-400'
                    }`}
                  >
                    {config.appearance.focusSafeOverlay ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void updateAppearance({ launchAtLogin: !config.appearance.launchAtLogin })
                  }
                  className="flex items-center justify-between rounded-[4px] border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-left"
                >
                  <div className="flex items-center gap-2.5">
                    <Power className="h-4 w-4 text-[#E11D48]" />
                    <div>
                      <div className="text-xs font-medium text-white">Launch at Startup</div>
                      <div className="text-[10px] text-slate-400">Ready in Windows tray</div>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                      config.appearance.launchAtLogin
                        ? 'bg-sky-500/20 text-[#FB7185]'
                        : 'bg-white/10 text-slate-400'
                    }`}
                  >
                    {config.appearance.launchAtLogin ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="my-auto flex flex-col items-center text-center space-y-5">
            <div className="relative flex h-20 w-20 items-center justify-center">
              <div className="absolute inset-0 rounded-full bg-emerald-400/35 blur-2xl" />
              <div className="relative flex h-16 w-16 items-center justify-center rounded-full border border-emerald-400/50 bg-emerald-500/15">
                <CheckCircle2 className="h-9 w-9 text-emerald-300" />
              </div>
            </div>

            <div className="space-y-1.5 max-w-lg">
              <h2 className="bg-gradient-to-r from-emerald-200 via-white to-sky-200 bg-clip-text text-3xl font-bold tracking-tight text-transparent">
                WiggyAssi Is Ready for Liftoff
              </h2>
              <p className="text-sm text-slate-300">
                Everything is configured. Speak anytime to interrupt, switch languages seamlessly,
                or press <kbd className="rounded border border-white/20 bg-white/10 px-1.5 py-0.5 font-mono text-[11px]">Ctrl+K</kbd> inside Command Center.
              </p>
            </div>

            <div className="flex flex-wrap justify-center gap-2 max-w-2xl">
              {[
                `Whisper: ${selectedTier === 'cloud' ? 'Cloud STT' : chosenModel?.tierLabel ?? selectedTier}`,
                `Voices: EN + తెలుగు + हिन्दी`,
                'Barge-In Armed',
                config?.appearance.focusSafeOverlay ? 'Focus-Safe ON' : 'Standard Focus'
              ].map((chip) => (
                <span
                  key={chip}
                  className="rounded-full border border-white/15 bg-white/[0.05] px-3 py-1 font-mono text-[11px] text-[var(--app-text)]"
                >
                  {chip}
                </span>
              ))}
            </div>

            <div className="grid w-full max-w-2xl grid-cols-3 gap-3">
              {[
                { key: config?.hotkeys.summonWidget ?? 'Alt+Space', label: 'Summon Overlay' },
                { key: 'Esc', label: 'Dismiss Overlay' },
                { key: 'Ctrl+K', label: 'Command Palette' }
              ].map((s) => (
                <div
                  key={s.label}
                  className="rounded-[6px] border border-white/10 bg-white/[0.04] p-3 text-center"
                >
                  <kbd className="inline-block rounded-lg border border-[var(--app-border-strong)] bg-sky-500/15 px-2.5 py-1 font-mono text-xs font-semibold text-[#FECDD3]">
                    {s.key}
                  </kbd>
                  <div className="mt-1.5 text-[11px] text-slate-400">{s.label}</div>
                </div>
              ))}
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={launchOverlay}
                onChange={(e) => setLaunchOverlay(e.target.checked)}
                className="h-4 w-4 rounded accent-[#E11D48]"
              />
              <span>Summon floating companion overlay right after launch</span>
            </label>
          </div>
        )}
      </main>

      {/* Bottom Action Footer */}
      <footer className="relative z-10 flex h-16 shrink-0 items-center justify-between border-t border-white/10 bg-[#0A0C16]/80 px-8 backdrop-blur-xl">
        <div>
          {step > 0 ? (
            <button
              type="button"
              disabled={downloading}
              onClick={() => setStep((s) => Math.max(0, s - 1) as WizardStep)}
              className="inline-flex items-center gap-1.5 rounded-[4px] border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10 disabled:opacity-40"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleFinish()}
              className="text-xs text-slate-400 transition hover:text-slate-200"
            >
              Skip setup &amp; open app
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {step === 0 && (
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-2 rounded-[4px] bg-gradient-to-r from-[#E11D48] via-sky-500 to-cyan-400 px-5 py-2.5 text-xs font-semibold text-white shadow-[0_0_24px_rgba(56,189,248,0.4)] transition hover:brightness-110"
            >
              <span>Configure Setup</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}

          {step === 1 && (
            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleTierAction()}
              className="inline-flex items-center gap-2 rounded-[4px] bg-gradient-to-r from-[#E11D48] via-sky-500 to-cyan-400 px-5 py-2.5 text-xs font-semibold text-white shadow-[0_0_24px_rgba(56,189,248,0.4)] transition hover:brightness-110 disabled:opacity-50"
            >
              {selectedTier === 'cloud' || (chosenModel?.installed && setupState?.whisperBinaryReady) ? (
                <>
                  <Mic className="h-3.5 w-3.5" />
                  <span>Use Selected Tier</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" />
                  <span>Download &amp; Continue</span>
                </>
              )}
            </button>
          )}

          {step === 2 && (
            <button
              type="button"
              onClick={() => setStep(3)}
              className="inline-flex items-center gap-2 rounded-[4px] bg-gradient-to-r from-[#E11D48] via-sky-500 to-cyan-400 px-5 py-2.5 text-xs font-semibold text-white shadow-[0_0_24px_rgba(56,189,248,0.4)] transition hover:brightness-110"
            >
              <span>Continue</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}

          {step === 3 && (
            <button
              type="button"
              onClick={() => void handleFinish()}
              className="inline-flex items-center gap-2 rounded-[4px] bg-gradient-to-r from-emerald-500 via-sky-500 to-[#E11D48] px-6 py-2.5 text-xs font-semibold text-white shadow-[0_0_28px_rgba(16,185,129,0.45)] transition hover:brightness-110"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Launch WiggyAssi Command Center</span>
            </button>
          )}
        </div>
      </footer>
    </div>
  )
}
