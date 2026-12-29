import React, { useEffect, useRef, useState } from 'react'
import {
  CheckCircle2,
  Cpu,
  Download,
  HardDrive,
  Loader2,
  Mic,
  Play,
  RefreshCw,
  Square,
  Trash2,
  Volume2,
  X
} from 'lucide-react'
import {
  LocalAiStatus,
  LocalModelDownloadProgress,
  PublicConfig,
  VoicePackStatus
} from '@shared/types'
import { SpeechSpeaker } from '../utils/speechSpeaker'

interface LocalModelsViewProps {
  config: PublicConfig
  onSaved: (config: PublicConfig) => void
}

const SAMPLE_LINES: Record<'en' | 'te' | 'hi', string> = {
  en: 'Hello! On-device English voice synthesis is ready.',
  te: 'నమస్కారం! నేను మీ స్థానిక తెలుగు సహాయకుడిని.',
  hi: 'नमस्ते! मैं आपका स्थानीय हिन्दी सहायक हूँ।'
}

export const LocalModelsView: React.FC<LocalModelsViewProps> = ({ config, onSaved }) => {
  const [status, setStatus] = useState<LocalAiStatus | null>(null)
  const [voicePack, setVoicePack] = useState<VoicePackStatus>({ piperReady: false, voices: [] })
  const [downloads, setDownloads] = useState<Record<string, LocalModelDownloadProgress>>({})
  const [busyModelId, setBusyModelId] = useState<string | null>(null)
  const [testingVoiceId, setTestingVoiceId] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  const speakerRef = useRef<SpeechSpeaker | null>(null)

  const refresh = async (): Promise<void> => {
    const [aiStatus, voices] = await Promise.all([
      window.jarvisAPI.localAi.getStatus(),
      window.jarvisAPI.tts.getStatus()
    ])
    setStatus(aiStatus)
    setVoicePack(voices)
  }

  useEffect(() => {
    void refresh()
    speakerRef.current = new SpeechSpeaker((speaking) => {
      if (!speaking) setTestingVoiceId(null)
    })

    const unsubProg = window.jarvisAPI.localAi.onDownloadProgress((prog) => {
      setDownloads((prev) => ({ ...prev, [prog.modelId]: prog }))
      if (prog.status === 'complete' || prog.status === 'error' || prog.status === 'canceled') {
        setTimeout(() => {
          setDownloads((prev) => {
            const copy = { ...prev }
            delete copy[prog.modelId]
            return copy
          })
          void refresh()
        }, 900)
      }
    })
    const unsubStatus = window.jarvisAPI.localAi.onStatusChange((next) => setStatus(next))
    return () => {
      unsubProg()
      unsubStatus()
      speakerRef.current?.stop()
    }
  }, [])

  const handleStartModel = async (modelId: string): Promise<void> => {
    setNotice(null)
    setBusyModelId(modelId)
    try {
      const res = await window.jarvisAPI.localAi.startModel(modelId)
      setStatus(res.status)
      if (!res.ok) {
        setNotice({ ok: false, text: res.error || 'Could not start model.' })
      } else {
        const updatedCfg = await window.jarvisAPI.config.get()
        onSaved(updatedCfg)
        setNotice({ ok: true, text: `Local model "${modelId}" is active and ready.` })
      }
    } finally {
      setBusyModelId(null)
    }
  }

  const handleStopServer = async (): Promise<void> => {
    const next = await window.jarvisAPI.localAi.stopServer()
    setStatus(next)
    setNotice({ ok: true, text: 'Built-in llama.cpp server stopped.' })
  }

  const handleDownload = async (modelId: string): Promise<void> => {
    setNotice(null)
    const res = await window.jarvisAPI.localAi.downloadModel(modelId)
    if (!res.ok && res.error !== 'Download canceled') {
      setNotice({ ok: false, text: res.error || 'Download failed.' })
    }
  }

  const handleDelete = async (modelId: string): Promise<void> => {
    const res = await window.jarvisAPI.localAi.deleteModel(modelId)
    setStatus(res.status)
    if (!res.ok) setNotice({ ok: false, text: res.error || 'Delete failed.' })
  }

  const handleTestVoice = (voiceId: string, lang: 'en' | 'te' | 'hi' = 'en'): void => {
    if (testingVoiceId === voiceId) {
      speakerRef.current?.stop()
      setTestingVoiceId(null)
      return
    }
    setTestingVoiceId(voiceId)
    speakerRef.current?.speakAll(SAMPLE_LINES[lang], { voiceId, dspPreset: 'clean' })
  }

  return (
    <div className="adrenalin-canvas h-full overflow-y-auto px-5 py-5">
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-[var(--app-text)]">
              Local AI &amp; On-Device Models
            </h2>
            <p className="mt-0.5 text-xs text-[var(--app-text-secondary)]">
              Manage on-device Telugu/Hindi/English Whisper STT, built-in{' '}
              <code className="font-mono">llama.cpp</code> GGUF models, Ollama auto-discovery, and
              offline Piper neural voices.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {status?.serverRunning && (
              <button
                type="button"
                onClick={() => void handleStopServer()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-1.5 text-xs font-medium text-[var(--app-text)] hover:bg-[var(--app-surface-hover)]"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>Stop Server</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void refresh()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-1.5 text-xs font-medium text-[var(--app-text)] hover:bg-[var(--app-surface-hover)]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {notice && (
          <div
            className={`rounded-xl border px-4 py-2.5 text-xs ${
              notice.ok
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Hardware & Engine Telemetry Strip */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="studio-card p-4">
            <div className="flex items-center justify-between text-[11px] text-[var(--app-text-muted)]">
              <span>ON-DEVICE STT (WHISPER.CPP)</span>
              <Mic className="h-3.5 w-3.5" />
            </div>
            <div className="mt-2 flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  status?.whisper.binaryReady && status?.whisper.modelReady
                    ? 'bg-emerald-400'
                    : 'bg-amber-400'
                }`}
              />
              <span className="text-sm font-semibold text-[var(--app-text)]">
                {status?.whisper.modelReady ? 'large-v3-turbo-q5_0' : 'Not Installed'}
              </span>
            </div>
            <div className="mt-1 font-mono text-[11px] text-[var(--app-text-secondary)]">
              {status?.whisper.modelReady
                ? `${status.whisper.modelSizeMb} MB · ${status.whisper.threads} threads · te / hi / en`
                : 'Run npm.cmd run setup:local-ai'}
            </div>
          </div>

          <div className="studio-card p-4">
            <div className="flex items-center justify-between text-[11px] text-[var(--app-text-muted)]">
              <span>LOCAL LLM RUNTIME</span>
              <Cpu className="h-3.5 w-3.5" />
            </div>
            <div className="mt-2 flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  status?.serverRunning || status?.ollamaReachable
                    ? 'bg-emerald-400'
                    : status?.llamaBinaryReady
                      ? 'bg-[#E11D48]'
                      : 'bg-amber-400'
                }`}
              />
              <span className="text-sm font-semibold text-[var(--app-text)]">
                {status?.serverRunning
                  ? `Running :${status.serverPort}`
                  : status?.serverStarting
                    ? 'Starting…'
                    : status?.llamaBinaryReady
                      ? 'llama.cpp Ready'
                      : 'Runtime Missing'}
              </span>
            </div>
            <div className="mt-1 font-mono text-[11px] text-[var(--app-text-secondary)]">
              Ollama: {status?.ollamaReachable ? `${status.ollamaModels.length} detected` : 'Offline'}
            </div>
          </div>

          <div className="studio-card p-4">
            <div className="flex items-center justify-between text-[11px] text-[var(--app-text-muted)]">
              <span>HOST COMPUTE</span>
              <HardDrive className="h-3.5 w-3.5" />
            </div>
            <div className="mt-2 text-sm font-semibold text-[var(--app-text)]">
              {status ? `${status.cpuCount} Threads · ${status.totalRamGb} GB RAM` : 'Probing…'}
            </div>
            <div className="mt-1 truncate font-mono text-[11px] text-[var(--app-text-secondary)]">
              {status?.cpuModel || 'Windows x64'}
            </div>
          </div>
        </div>

        {/* Built-In GGUF Multilingual Models */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--app-text)]">
              Built-In Multilingual Models (llama.cpp GGUF)
            </h3>
            <span className="text-[11px] text-[var(--app-text-muted)]">
              Stored locally beside app · Active route:{' '}
              <strong className="uppercase text-[var(--app-text)]">{config.aiRoutingMode}</strong>
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {(status?.builtinModels ?? []).map((m) => {
              const dl = downloads[m.id]
              const isBusy = busyModelId === m.id
              const fitsRam = status ? status.totalRamGb >= m.ramRecommendedGb : true

              return (
                <div key={m.id} className="studio-card flex flex-col justify-between p-4 gap-3">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[var(--app-text)]">
                            {m.name}
                          </span>
                          <span className="rounded-md border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--app-text-secondary)]">
                            {m.quantization}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[var(--app-text-secondary)]">{m.summary}</p>
                      </div>
                      <span className="shrink-0 font-mono text-xs text-[var(--app-text-muted)]">
                        {m.sizeGb} GB
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      {m.languages.map((lang) => (
                        <span
                          key={lang}
                          className="rounded-full border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-2 py-0.5 text-[10px] text-[var(--app-text-secondary)]"
                        >
                          {lang}
                        </span>
                      ))}
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          fitsRam
                            ? 'bg-emerald-500/10 text-emerald-300'
                            : 'bg-amber-500/10 text-amber-300'
                        }`}
                      >
                        {fitsRam ? `Fits ${status?.totalRamGb ?? 16} GB RAM` : `Needs ${m.ramRecommendedGb} GB`}
                      </span>
                    </div>
                  </div>

                  {dl && dl.status === 'downloading' ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between font-mono text-[11px] text-[var(--app-text-secondary)]">
                        <span>
                          Downloading… {dl.percent}% ({dl.speedMbps} MB/s)
                        </span>
                        <button
                          type="button"
                          onClick={() => void window.jarvisAPI.localAi.cancelDownload(m.id)}
                          className="inline-flex items-center gap-1 text-rose-300 hover:underline"
                        >
                          <X className="h-3 w-3" />
                          <span>Cancel</span>
                        </button>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--app-surface-hover)]">
                        <div
                          className="h-full rounded-full transition-all duration-150"
                          style={{ width: `${dl.percent}%`, backgroundColor: 'var(--app-accent)' }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 pt-1">
                      {m.downloaded ? (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleStartModel(m.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition disabled:opacity-50"
                            style={
                              m.running
                                ? {
                                    backgroundColor: 'var(--app-emerald-soft)',
                                    color: 'var(--app-emerald)'
                                  }
                                : {
                                    backgroundColor: 'var(--app-primary-bg)',
                                    color: 'var(--app-primary-fg)'
                                  }
                            }
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : m.running ? (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            ) : (
                              <Play className="h-3.5 w-3.5" />
                            )}
                            <span>{m.running ? 'Running & Active' : m.active ? 'Start Server' : 'Use Model'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleDelete(m.id)}
                            title="Delete local GGUF file"
                            className="rounded-lg border border-[var(--app-border)] p-1.5 text-[var(--app-text-muted)] hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleDownload(m.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--app-border-strong)] bg-[var(--app-surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--app-text)] transition hover:bg-[var(--app-surface-hover)]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Download ({m.sizeGb} GB)</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>

        {/* Auto-Detected Ollama Models */}
        <section className="studio-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--app-text)]">
              Detected Ollama Models
            </h3>
            <span className="font-mono text-[11px] text-[var(--app-text-muted)]">
              {config.ollama.baseUrl}
            </span>
          </div>
          {status && status.ollamaModels.length > 0 ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {status.ollamaModels.map((om) => (
                <div
                  key={om.id}
                  className="flex items-center justify-between rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="truncate font-mono text-xs font-medium text-[var(--app-text)]">
                      {om.name}
                    </div>
                    <div className="text-[10px] text-[var(--app-text-muted)]">
                      {om.sizeGb} GB · {om.family}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleStartModel(om.id)}
                    className="rounded-lg border border-[var(--app-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--app-text)] hover:bg-[var(--app-surface-hover)]"
                  >
                    {om.active ? 'Active' : 'Use'}
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--app-text-muted)]">
              Ollama is not running on this PC right now. You can use the built-in{' '}
              <code className="font-mono">llama.cpp</code> models above without installing Ollama,
              or start Ollama anytime and hit Refresh.
            </p>
          )}
        </section>

        {/* Native Multilingual Piper Voice Pack */}
        <section className="studio-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[var(--app-text)]">
                Native Telugu, Hindi &amp; English Voices (Piper ONNX)
              </h3>
              <p className="text-xs text-[var(--app-text-secondary)]">
                Auto-selected per sentence based on script (తెలుగు / हिन्दी / English).
              </p>
            </div>
            <span className="font-mono text-[11px] text-[var(--app-text-muted)]">
              {voicePack.voices.length} installed
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {voicePack.voices.map((v) => {
              const lang = v.language ?? 'en'
              const isPlaying = testingVoiceId === v.id
              return (
                <div
                  key={v.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-medium text-[var(--app-text)]">
                        {v.label.split('·')[0].trim()}
                      </span>
                      <span className="rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase bg-[var(--app-accent-soft)] text-[var(--app-text)]">
                        {lang === 'te' ? 'తెలుగు' : lang === 'hi' ? 'हिन्दी' : 'EN'}
                      </span>
                    </div>
                    <div className="truncate text-[10px] text-[var(--app-text-muted)]">
                      {v.license}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTestVoice(v.id, lang)}
                    className="rounded-lg border border-[var(--app-border)] p-1.5 text-[var(--app-text-secondary)] hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]"
                    title="Preview native voice"
                  >
                    {isPlaying ? (
                      <Square className="h-3 w-3 fill-current" />
                    ) : (
                      <Volume2 className="h-3 w-3" />
                    )}
                  </button>
                </div>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
