import React, { useEffect, useMemo, useState } from 'react'
import {
  ChevronDown,
  ChevronUp,
  CornerDownLeft,
  Plus,
  Sparkles,
  Terminal,
  Wand2
} from 'lucide-react'
import {
  getAllCharacters,
  OPEN_SOURCE_VOICE_CATALOG,
  resolveCharacter
} from '@shared/characters'
import {
  AiRoutingMode,
  AnimationIntensity,
  LanguageMode,
  LocalAiStatus,
  PublicConfig,
  TelemetrySnapshot,
  ThemeMode,
  WidgetRuntimeState
} from '@shared/types'
import {
  AdrenalinSelect,
  AdrenalinSlider,
  AdrenalinToggle,
  AreaSparkline,
  RadialDial
} from './TelemetryControls'

interface PerformanceViewProps {
  config: PublicConfig
  telemetry: TelemetrySnapshot | null
  localStatus: LocalAiStatus | null
  widgetState: WidgetRuntimeState
  onConfigUpdated: (config: PublicConfig) => void
  onOpenCommandChat: () => void
  onOpenSetup: () => void
}

const HISTORY_LEN = 36

function pushSample(prev: number[], next: number): number[] {
  const safe = Number.isFinite(next) ? next : 0
  if (prev.length === 0) return Array.from({ length: HISTORY_LEN }, () => safe)
  const arr = prev.length >= HISTORY_LEN ? prev.slice(prev.length - HISTORY_LEN + 1) : [...prev]
  arr.push(safe)
  return arr
}

function seedHistory(val: number): number[] {
  const safe = Number.isFinite(val) ? val : 0
  return Array.from({ length: HISTORY_LEN }, () => safe)
}

interface MetricRowProps {
  title: string
  value: number
  displayValue: string
  unit: string
  min?: number
  max?: number
  color: string
  history: number[]
  onExpand?: () => void
}

const MetricRow: React.FC<MetricRowProps> = ({
  title,
  value,
  displayValue,
  unit,
  min = 0,
  max = 100,
  color,
  history,
  onExpand
}) => {
  return (
    <div className="grid grid-cols-[minmax(132px,0.9fr)_minmax(110px,1.25fr)] items-center gap-3 border-t border-[var(--app-border)] px-3.5 py-2.5">
      <div className="min-w-0 space-y-1.5">
        <div className="flex items-center justify-between gap-1">
          <span className="truncate text-[11px] font-medium text-[var(--app-text-secondary)]">
            {title}
          </span>
          <button
            type="button"
            onClick={onExpand}
            title={`Inspect ${title}`}
            className="text-[var(--app-text-muted)] transition hover:text-[var(--app-text)]"
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>
        <RadialDial
          value={value}
          displayValue={displayValue}
          unit={unit}
          min={min}
          max={max}
          color={color}
          size={44}
        />
      </div>

      <AreaSparkline data={history} min={min} max={max} color={color} height={48} />
    </div>
  )
}

export const PerformanceView: React.FC<PerformanceViewProps> = ({
  config,
  telemetry,
  localStatus,
  widgetState,
  onConfigUpdated,
  onOpenCommandChat,
  onOpenSetup
}) => {
  const [rightTab, setRightTab] = useState<'tuning' | 'overlay'>('overlay')
  const [expandAi, setExpandAi] = useState(true)
  const [expandVoice, setExpandVoice] = useState(true)
  const [expandCpu, setExpandCpu] = useState(true)
  const [quickPrompt, setQuickPrompt] = useState('')

  const voiceSpeedPct = Math.round((config.appearance.voiceSpeed ?? 1.12) * 100)
  const opacityPct = Math.round((config.appearance.widgetOpacity ?? 0.94) * 100)
  const transparencyPct = Math.max(0, Math.min(45, 100 - opacityPct))
  const autoHideSec = config.appearance.autoHideSeconds ?? 20
  const maxThreads = Math.max(4, localStatus?.cpuCount || 16)
  const threadsVal = Math.max(1, Math.min(maxThreads, config.localLlm.threads || 8))
  const memTotalGb = telemetry?.memTotalGb ?? localStatus?.totalRamGb ?? 16

  const [cpuHistory, setCpuHistory] = useState<number[]>(() =>
    seedHistory(telemetry?.cpuPercent ?? 0)
  )
  const [memHistory, setMemHistory] = useState<number[]>(() =>
    seedHistory(telemetry?.memUsedGb ?? 0)
  )
  const [latencyHistory, setLatencyHistory] = useState<number[]>(() =>
    seedHistory(telemetry?.lastLatencyMs ?? 0)
  )
  const [avgLatencyHistory, setAvgLatencyHistory] = useState<number[]>(() =>
    seedHistory(telemetry?.avgLatencyMs ?? 0)
  )
  const [msgHistory, setMsgHistory] = useState<number[]>(() =>
    seedHistory(telemetry?.totalMessages ?? 0)
  )
  const [speedHistory, setSpeedHistory] = useState<number[]>(() => seedHistory(voiceSpeedPct))
  const [opacityHistory, setOpacityHistory] = useState<number[]>(() => seedHistory(opacityPct))
  const [autoHideHistory, setAutoHideHistory] = useState<number[]>(() => seedHistory(autoHideSec))
  const [threadsHistory, setThreadsHistory] = useState<number[]>(() => seedHistory(threadsVal))

  useEffect(() => {
    if (!telemetry) return
    setCpuHistory((h) => pushSample(h, telemetry.cpuPercent))
    setMemHistory((h) => pushSample(h, telemetry.memUsedGb))
    setLatencyHistory((h) => pushSample(h, telemetry.lastLatencyMs ?? 0))
    setAvgLatencyHistory((h) => pushSample(h, telemetry.avgLatencyMs ?? 0))
    setMsgHistory((h) => pushSample(h, telemetry.totalMessages))
  }, [telemetry])

  useEffect(() => {
    setSpeedHistory((h) => pushSample(h, voiceSpeedPct))
  }, [voiceSpeedPct])

  useEffect(() => {
    setOpacityHistory((h) => pushSample(h, opacityPct))
  }, [opacityPct])

  useEffect(() => {
    setAutoHideHistory((h) => pushSample(h, autoHideSec))
  }, [autoHideSec])

  useEffect(() => {
    setThreadsHistory((h) => pushSample(h, threadsVal))
  }, [threadsVal])

  const allCharacters = useMemo(
    () => getAllCharacters(config.appearance.customCharacters),
    [config.appearance.customCharacters]
  )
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
  const bundledEnglishVoices = useMemo(
    () => OPEN_SOURCE_VOICE_CATALOG.filter((v) => v.language === 'en' && v.bundled),
    []
  )

  const updateConfig = async (
    patch: Parameters<typeof window.jarvisAPI.config.update>[0]
  ): Promise<void> => {
    const res = await window.jarvisAPI.config.update(patch)
    onConfigUpdated(res.config)
  }

  const handleToggleOverlay = (): void => {
    if (widgetState.visible) {
      window.jarvisAPI.widget.dismiss()
    } else {
      window.jarvisAPI.widget.testDrop()
    }
  }

  const handleQuickCommandSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    const clean = quickPrompt.trim()
    if (!clean) return
    setQuickPrompt('')
    onOpenCommandChat()
    try {
      await window.jarvisAPI.chat.sendPrompt(clean, 'dashboard')
    } catch {
      // Errors surface inside Command Chat view
    }
  }

  const latencyMax = Math.max(1000, ...latencyHistory, ...avgLatencyHistory)
  const msgMax = Math.max(20, ...msgHistory)
  const activeEnglishVoiceLabel =
    config.appearance.englishVoiceId && config.appearance.englishVoiceId !== 'auto'
      ? config.appearance.englishVoiceId
      : activeChar.voiceId

  return (
    <div className="adrenalin-canvas h-full overflow-y-auto p-3.5">
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12 items-start">
        {/* Column 1: AI Engine + Voice & Overlay */}
        <div className="space-y-3.5 lg:col-span-4 min-w-0">
          {/* AI Engine Card */}
          <section className="adrenalin-card overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-3.5 py-2">
              <div className="flex min-w-0 items-baseline gap-2">
                <h3 className="text-[12px] font-semibold text-[var(--app-text)]">AI Engine</h3>
                <span className="truncate font-mono text-[10.5px] text-[var(--app-text-muted)]">
                  {config.aiRoutingMode.toUpperCase()} · {telemetry?.activeModel || config.activeProvider}
                </span>
              </div>
            </div>

            {expandAi && (
              <>
                <MetricRow
                  title="Response Latency"
                  value={telemetry?.lastLatencyMs ?? 0}
                  displayValue={
                    telemetry?.lastLatencyMs != null ? `${telemetry.lastLatencyMs}` : 'N/A'
                  }
                  unit="ms"
                  min={0}
                  max={latencyMax}
                  color="#E11D48"
                  history={latencyHistory}
                  onExpand={onOpenCommandChat}
                />
                <MetricRow
                  title="Average Latency"
                  value={telemetry?.avgLatencyMs ?? 0}
                  displayValue={
                    telemetry?.avgLatencyMs != null ? `${telemetry.avgLatencyMs}` : 'N/A'
                  }
                  unit="ms"
                  min={0}
                  max={latencyMax}
                  color="#EAB308"
                  history={avgLatencyHistory}
                  onExpand={onOpenCommandChat}
                />
                <MetricRow
                  title="Session Activity"
                  value={telemetry?.totalMessages ?? 0}
                  displayValue={`${telemetry?.totalMessages ?? 0}`}
                  unit="msgs"
                  min={0}
                  max={msgMax}
                  color="#10B981"
                  history={msgHistory}
                  onExpand={onOpenCommandChat}
                />
              </>
            )}

            <button
              type="button"
              onClick={() => setExpandAi((v) => !v)}
              className="flex w-full items-center justify-center gap-1.5 border-t border-[var(--app-border)] py-1.5 text-[11px] text-[var(--app-text-muted)] transition hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]"
            >
              {expandAi ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              <span>{expandAi ? 'Less Metrics' : 'More Metrics'}</span>
            </button>
          </section>

          {/* Voice & Overlay Card */}
          <section className="adrenalin-card overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-3.5 py-2">
              <div className="flex min-w-0 items-baseline gap-2">
                <h3 className="text-[12px] font-semibold text-[var(--app-text)]">
                  Voice &amp; Overlay
                </h3>
                <span className="truncate font-mono text-[10.5px] text-[var(--app-text-muted)]">
                  {activeEnglishVoiceLabel} / {config.appearance.teluguVoiceId}
                </span>
              </div>
            </div>

            {expandVoice && (
              <>
                <MetricRow
                  title="Voice Speed"
                  value={voiceSpeedPct}
                  displayValue={(voiceSpeedPct / 100).toFixed(2)}
                  unit="×"
                  min={80}
                  max={150}
                  color="#E11D48"
                  history={speedHistory}
                  onExpand={() => setRightTab('overlay')}
                />
                <MetricRow
                  title="Overlay Opacity"
                  value={opacityPct}
                  displayValue={`${opacityPct}`}
                  unit="%"
                  min={55}
                  max={100}
                  color="#EF4444"
                  history={opacityHistory}
                  onExpand={() => setRightTab('overlay')}
                />
                <MetricRow
                  title="Auto-Hide Timer"
                  value={autoHideSec}
                  displayValue={autoHideSec === 0 ? 'OFF' : `${autoHideSec}`}
                  unit={autoHideSec === 0 ? '' : 's'}
                  min={0}
                  max={120}
                  color="#F59E0B"
                  history={autoHideHistory}
                  onExpand={() => setRightTab('overlay')}
                />
              </>
            )}

            <button
              type="button"
              onClick={() => setExpandVoice((v) => !v)}
              className="flex w-full items-center justify-center gap-1.5 border-t border-[var(--app-border)] py-1.5 text-[11px] text-[var(--app-text-muted)] transition hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]"
            >
              {expandVoice ? (
                <ChevronUp className="h-3 w-3" />
              ) : (
                <ChevronDown className="h-3 w-3" />
              )}
              <span>{expandVoice ? 'Less Metrics' : 'More Metrics'}</span>
            </button>
          </section>
        </div>

        {/* Column 2: CPU + System Memory + Quick Command */}
        <div className="space-y-3.5 lg:col-span-4 min-w-0">
          {/* CPU Card */}
          <section className="adrenalin-card overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-3.5 py-2">
              <div className="flex min-w-0 items-baseline gap-2">
                <h3 className="text-[12px] font-semibold text-[var(--app-text)]">CPU</h3>
                <span className="truncate font-mono text-[10.5px] text-[var(--app-text-muted)]">
                  {localStatus?.cpuModel || 'Host Processor'}
                </span>
              </div>
            </div>

            {expandCpu && (
              <>
                <MetricRow
                  title="Utilization"
                  value={telemetry?.cpuPercent ?? 0}
                  displayValue={`${telemetry?.cpuPercent ?? 0}`}
                  unit="%"
                  min={0}
                  max={100}
                  color="#F97316"
                  history={cpuHistory}
                  onExpand={() => setRightTab('tuning')}
                />
                <MetricRow
                  title="AI / Whisper Threads"
                  value={threadsVal}
                  displayValue={`${threadsVal}`}
                  unit="th"
                  min={1}
                  max={maxThreads}
                  color="#EA580C"
                  history={threadsHistory}
                  onExpand={() => setRightTab('tuning')}
                />
              </>
            )}

            <button
              type="button"
              onClick={() => setExpandCpu((v) => !v)}
              className="flex w-full items-center justify-center gap-1.5 border-t border-[var(--app-border)] py-1.5 text-[11px] text-[var(--app-text-muted)] transition hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]"
            >
              {expandCpu ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              <span>{expandCpu ? 'Less Metrics' : 'More Metrics'}</span>
            </button>
          </section>

          {/* System Memory Card */}
          <section className="adrenalin-card overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-3.5 py-2">
              <div className="flex min-w-0 items-baseline gap-2">
                <h3 className="text-[12px] font-semibold text-[var(--app-text)]">System Memory</h3>
                <span className="truncate font-mono text-[10.5px] text-[var(--app-text-muted)]">
                  {memTotalGb.toFixed(1)} GB System RAM
                </span>
              </div>
            </div>

            <MetricRow
              title="Utilization"
              value={telemetry?.memUsedGb ?? 0}
              displayValue={(telemetry?.memUsedGb ?? 0).toFixed(1)}
              unit="GB"
              min={0}
              max={memTotalGb}
              color="#9333EA"
              history={memHistory}
              onExpand={() => setRightTab('tuning')}
            />
          </section>

          {/* Quick Command Card */}
          <section className="adrenalin-card p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[12px] font-semibold text-[var(--app-text)]">Quick Command</h3>
              <span className="rounded bg-[var(--app-accent-soft)] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[var(--app-accent)]">
                {activeChar.name.toUpperCase()}
              </span>
            </div>

            <form
              onSubmit={(e) => void handleQuickCommandSubmit(e)}
              className="flex items-center gap-1.5 rounded-[4px] border border-[var(--app-border-strong)] bg-[var(--app-surface-subtle)] px-2.5 py-1.5 focus-within:border-[#E11D48]"
            >
              <input
                type="text"
                value={quickPrompt}
                onChange={(e) => setQuickPrompt(e.target.value)}
                placeholder="Ask in English, తెలుగు, or हिन्दी…"
                className="w-full bg-transparent text-xs text-[var(--app-text)] placeholder-[var(--app-text-muted)] outline-none"
              />
              <button
                type="submit"
                disabled={!quickPrompt.trim()}
                title="Send to Command Chat"
                className="rounded-[3px] bg-[#E11D48] p-1 text-white transition hover:brightness-110 disabled:opacity-40"
              >
                <CornerDownLeft className="h-3 w-3" />
              </button>
            </form>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={onOpenCommandChat}
                className="inline-flex items-center justify-center gap-1 rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] py-1.5 text-[11px] font-medium text-[var(--app-text-secondary)] transition hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]"
              >
                <Terminal className="h-3 w-3" />
                <span>Chat</span>
              </button>
              <button
                type="button"
                onClick={() => window.jarvisAPI.widget.testDrop()}
                className="inline-flex items-center justify-center gap-1 rounded-[4px] bg-[#E11D48] py-1.5 text-[11px] font-medium text-white transition hover:brightness-110"
              >
                <Sparkles className="h-3 w-3" />
                <span>Overlay</span>
              </button>
              <button
                type="button"
                onClick={onOpenSetup}
                className="inline-flex items-center justify-center gap-1 rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] py-1.5 text-[11px] font-medium text-[var(--app-text-secondary)] transition hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]"
              >
                <Wand2 className="h-3 w-3" />
                <span>Setup</span>
              </button>
            </div>
          </section>
        </div>

        {/* Column 3: Docked AMD-Adrenalin-Style Tuning / Overlay Sidebar */}
        <aside className="adrenalin-card overflow-hidden lg:col-span-4 min-w-0">
          <div className="grid grid-cols-2 border-b border-[var(--app-border)]">
            <button
              type="button"
              onClick={() => setRightTab('tuning')}
              className={`py-2.5 text-[12px] font-medium transition border-b-2 ${
                rightTab === 'tuning'
                  ? 'border-[#E11D48] text-[var(--app-text)]'
                  : 'border-transparent text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
              }`}
            >
              Tuning
            </button>
            <button
              type="button"
              onClick={() => setRightTab('overlay')}
              className={`py-2.5 text-[12px] font-medium transition border-b-2 ${
                rightTab === 'overlay'
                  ? 'border-[#E11D48] text-[var(--app-text)]'
                  : 'border-transparent text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
              }`}
            >
              Overlay
            </button>
          </div>

          {rightTab === 'overlay' ? (
            <div>
              <AdrenalinToggle
                label="Enable Floating Overlay"
                checked={widgetState.visible}
                onToggle={handleToggleOverlay}
                onText="Visible"
                offText="Hidden"
              />
              <AdrenalinToggle
                label="Focus-Safe Overlay"
                checked={config.appearance.focusSafeOverlay}
                onToggle={() =>
                  void updateConfig({
                    appearance: { focusSafeOverlay: !config.appearance.focusSafeOverlay }
                  })
                }
                onText="Tab-change proof"
                offText="Standard focus"
              />
              <AdrenalinToggle
                label="Lock Widget Position"
                checked={widgetState.locked}
                onToggle={() => void window.jarvisAPI.widget.setLocked(!widgetState.locked)}
                onText="Locked"
                offText="Unlocked · Drag to move"
              />
              <AdrenalinSelect
                label="Companion Character"
                value={activeChar.id}
                options={allCharacters.map((c) => ({ value: c.id, label: c.name }))}
                onChange={(val) => void updateConfig({ appearance: { activeCharacter: val } })}
              />
              <AdrenalinSlider
                label="Voice Speed"
                unit="%"
                value={voiceSpeedPct}
                min={80}
                max={150}
                step={2}
                onChange={(val) => {
                  const nextSpeed = Number((val / 100).toFixed(2))
                  setSpeedHistory((h) => pushSample(h, val))
                  void updateConfig({ appearance: { voiceSpeed: nextSpeed } })
                }}
              />
              <AdrenalinSlider
                label="Transparency"
                unit="%"
                value={transparencyPct}
                min={0}
                max={45}
                step={1}
                onChange={(val) => {
                  const nextOpacity = Number(((100 - val) / 100).toFixed(2))
                  setOpacityHistory((h) => pushSample(h, 100 - val))
                  void updateConfig({ appearance: { widgetOpacity: nextOpacity } })
                }}
              />
              <AdrenalinSlider
                label="Auto-Hide Timeout"
                unit="s"
                value={autoHideSec}
                min={0}
                max={120}
                step={5}
                onChange={(val) => {
                  setAutoHideHistory((h) => pushSample(h, val))
                  void updateConfig({ appearance: { autoHideSeconds: val } })
                }}
              />
              <AdrenalinSelect
                label="Language Mode"
                value={config.appearance.languageMode}
                options={[
                  { value: 'auto', label: 'Auto-Detect (EN / తెలుగు / हिन्दी)' },
                  { value: 'te', label: 'తెలుగు (Telugu Native)' },
                  { value: 'hi', label: 'हिन्दी (Hindi Native)' },
                  { value: 'en', label: 'English' }
                ]}
                onChange={(val) =>
                  void updateConfig({ appearance: { languageMode: val as LanguageMode } })
                }
              />
              <AdrenalinSelect
                label="English Voice"
                value={config.appearance.englishVoiceId ?? 'auto'}
                options={[
                  { value: 'auto', label: 'Auto (Follow Character)' },
                  ...bundledEnglishVoices.map((v) => ({ value: v.id, label: v.label }))
                ]}
                onChange={(val) => void updateConfig({ appearance: { englishVoiceId: val } })}
              />
              <AdrenalinSelect
                label="Telugu Voice"
                value={config.appearance.teluguVoiceId}
                options={[
                  { value: 'venkatesh', label: 'Venkatesh · Male' },
                  { value: 'padmavathi', label: 'Padmavathi · Female' }
                ]}
                onChange={(val) => void updateConfig({ appearance: { teluguVoiceId: val } })}
              />
              <AdrenalinSelect
                label="Color Theme"
                value={config.appearance.themeMode}
                options={[
                  { value: 'dark', label: 'Dark (Adrenalin)' },
                  { value: 'light', label: 'Light' }
                ]}
                onChange={(val) =>
                  void updateConfig({ appearance: { themeMode: val as ThemeMode } })
                }
              />
            </div>
          ) : (
            <div>
              <AdrenalinSelect
                label="AI Routing Mode"
                value={config.aiRoutingMode}
                options={[
                  { value: 'hybrid', label: 'Hybrid Auto (Local + Cloud)' },
                  { value: 'local', label: 'Local Only (On-Device)' },
                  { value: 'cloud', label: 'Cloud First (Gemini / Custom)' }
                ]}
                onChange={(val) => void updateConfig({ aiRoutingMode: val as AiRoutingMode })}
              />
              <AdrenalinToggle
                label="Voice Barge-In"
                checked={config.appearance.bargeInEnabled}
                onToggle={() =>
                  void updateConfig({
                    appearance: { bargeInEnabled: !config.appearance.bargeInEnabled }
                  })
                }
                onText="Interrupt while speaking"
                offText="Manual interrupt only"
              />
              <AdrenalinToggle
                label="Hands-Free Loop"
                checked={config.appearance.continuousConversation}
                onToggle={() =>
                  void updateConfig({
                    appearance: {
                      continuousConversation: !config.appearance.continuousConversation
                    }
                  })
                }
                onText="Auto-listen after reply"
                offText="Single turn"
              />
              <AdrenalinToggle
                label="Speak Replies Aloud"
                checked={config.appearance.speakReplies}
                onToggle={() =>
                  void updateConfig({
                    appearance: { speakReplies: !config.appearance.speakReplies }
                  })
                }
                onText="Warm Piper Neural TTS"
                offText="Muted"
              />
              <AdrenalinToggle
                label="Prefer On-Device Whisper"
                checked={config.appearance.preferLocalStt}
                onToggle={() =>
                  void updateConfig({
                    appearance: { preferLocalStt: !config.appearance.preferLocalStt }
                  })
                }
                onText="Local Whisper first"
                offText="Smart Hybrid STT"
              />
              <AdrenalinSlider
                label="Local AI & Whisper Threads"
                value={threadsVal}
                min={1}
                max={maxThreads}
                step={1}
                onChange={(val) => {
                  setThreadsHistory((h) => pushSample(h, val))
                  void updateConfig({ localLlm: { threads: val } })
                }}
              />
              <AdrenalinSelect
                label="Drop Animation Intensity"
                value={config.appearance.animationIntensity}
                options={[
                  { value: 'full', label: 'Full Swing' },
                  { value: 'subtle', label: 'Subtle' },
                  { value: 'reduced', label: 'Reduced Motion' }
                ]}
                onChange={(val) =>
                  void updateConfig({
                    appearance: { animationIntensity: val as AnimationIntensity }
                  })
                }
              />
              <AdrenalinToggle
                label="Launch at Windows Login"
                checked={config.appearance.launchAtLogin}
                onToggle={() =>
                  void updateConfig({
                    appearance: { launchAtLogin: !config.appearance.launchAtLogin }
                  })
                }
                onText="Starts silently in tray"
                offText="Manual launch"
              />
              <div className="p-3">
                <button
                  type="button"
                  onClick={onOpenSetup}
                  className="flex w-full items-center justify-center gap-1.5 rounded-[4px] border border-[var(--app-border-strong)] bg-[var(--app-surface-subtle)] py-2 text-xs font-medium text-[var(--app-text)] transition hover:bg-[var(--app-surface-hover)]"
                >
                  <Wand2 className="h-3.5 w-3.5 text-[#E11D48]" />
                  <span>Open Interactive Setup Studio</span>
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
