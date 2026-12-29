import React, { useEffect, useMemo, useState } from 'react'
import {
  ChevronDown,
  ChevronUp,
  CornerDownLeft,
  Mic,
  Plus,
  Sparkles,
  Terminal,
  Users,
  Volume2,
  Wand2
} from 'lucide-react'
import {
  getAllCharacters,
  OPEN_SOURCE_VOICE_CATALOG,
  resolveCharacter
} from '@shared/characters'
import {
  AiRoutingMode,
  LanguageMode,
  LocalAiStatus,
  PublicConfig,
  RateLimitLaneSnapshot,
  RateLimitTierId,
  TelemetrySnapshot,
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
  onOpenCharacters: () => void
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
    <div className="grid grid-cols-[minmax(138px,0.95fr)_minmax(112px,1.25fr)] items-center gap-3.5 border-t border-[var(--app-border)] px-4 py-3">
      <div className="min-w-0 space-y-2">
        <div className="flex items-center justify-between gap-1">
          <span className="truncate text-[12px] font-medium text-[var(--app-text-secondary)]">
            {title}
          </span>
          {onExpand && (
            <button
              type="button"
              onClick={onExpand}
              title={`Open ${title}`}
              className="rounded p-0.5 text-[var(--app-text-muted)] transition hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <RadialDial
          value={value}
          displayValue={displayValue}
          unit={unit}
          min={min}
          max={max}
          color={color}
          size={50}
        />
      </div>

      <AreaSparkline data={history} min={min} max={max} color={color} height={54} />
    </div>
  )
}

function formatCompactNumber(val: number): string {
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`
  if (val >= 1_000) return `${(val / 1_000).toFixed(1)}K`
  return `${val}`
}

interface RateLimitLaneCardProps {
  title: string
  accent: string
  lane: RateLimitLaneSnapshot
  localLabel: string
  nowMs: number
}

const RateLimitLaneCard: React.FC<RateLimitLaneCardProps> = ({
  title,
  accent,
  lane,
  localLabel,
  nowMs
}) => {
  const cooldownSec =
    lane.cooldownUntilMs && lane.cooldownUntilMs > nowMs
      ? Math.ceil((lane.cooldownUntilMs - nowMs) / 1000)
      : 0

  if (lane.mode === 'local') {
    return (
      <div className="rounded-[6px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] p-2.5 space-y-1.5">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] font-semibold text-[var(--app-text-secondary)]">
            {title}
          </span>
          <span className="rounded-[3px] bg-emerald-500/15 px-1.5 py-0.5 text-[9.5px] font-semibold text-emerald-300">
            Local
          </span>
        </div>
        <div className="text-[14px] font-semibold text-[var(--app-text)]">Unlimited</div>
        <div className="text-[10.5px] text-[var(--app-text-muted)]">{localLabel}</div>
      </div>
    )
  }

  if (lane.mode === 'unconfigured') {
    return (
      <div className="rounded-[6px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] p-2.5 space-y-1.5">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] font-semibold text-[var(--app-text-secondary)]">
            {title}
          </span>
          <span className="rounded-[3px] bg-[var(--app-surface-hover)] px-1.5 py-0.5 text-[9.5px] text-[var(--app-text-muted)]">
            Off
          </span>
        </div>
        <div className="text-[13px] font-medium text-[var(--app-text-muted)]">No Key</div>
        <div className="text-[10.5px] text-[var(--app-text-muted)]">Add API key in Settings</div>
      </div>
    )
  }

  const rpmLimit = lane.rpmLimit ?? 0
  const rpmPct = rpmLimit > 0 ? Math.min(100, Math.round((lane.rpmUsed / rpmLimit) * 100)) : 0
  const rpdLimit = lane.rpdLimit ?? 0
  const barColor = cooldownSec > 0 ? '#F59E0B' : rpmPct >= 85 ? '#EF4444' : accent

  return (
    <div className="rounded-[6px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[11px] font-semibold text-[var(--app-text-secondary)]">
          {title}
        </span>
        {cooldownSec > 0 ? (
          <span className="rounded-[3px] bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-amber-300">
            429 · {cooldownSec}s
          </span>
        ) : (
          <span className="rounded-[3px] bg-[var(--app-surface-hover)] px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--app-text-muted)]">
            {lane.limitSource === 'headers' ? 'Live' : 'Est.'}
          </span>
        )}
      </div>

      <div className="flex items-baseline justify-between gap-1">
        <span className="font-mono text-[15px] font-semibold tabular-nums text-[var(--app-text)]">
          {lane.rpmUsed}
          <span className="text-[11px] font-normal text-[var(--app-text-muted)]">
            /{rpmLimit || '—'}
          </span>
        </span>
        <span className="font-mono text-[10px] text-[var(--app-text-muted)]">RPM</span>
      </div>

      <div className="h-[4px] w-full overflow-hidden rounded-full bg-[var(--app-dial-track)]">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${Math.max(lane.rpmUsed > 0 ? 4 : 0, rpmPct)}%`, backgroundColor: barColor }}
        />
      </div>

      <div className="flex items-center justify-between gap-1 font-mono text-[10px] text-[var(--app-text-secondary)]">
        <span>
          Day {lane.rpdUsed}/{rpdLimit || '—'}
        </span>
        <span>{formatCompactNumber(lane.tpmUsed)} tok/m</span>
      </div>
    </div>
  )
}

export const PerformanceView: React.FC<PerformanceViewProps> = ({
  config,
  telemetry,
  localStatus,
  onConfigUpdated,
  onOpenCommandChat,
  onOpenCharacters,
  onOpenSetup
}) => {
  const [rightTab, setRightTab] = useState<'assistant' | 'engine'>('assistant')
  const [expandAi, setExpandAi] = useState(true)
  const [expandCpu, setExpandCpu] = useState(true)
  const [quickPrompt, setQuickPrompt] = useState('')

  const voiceSpeedPct = Math.round((config.appearance.voiceSpeed ?? 1.12) * 100)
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
    <div className="adrenalin-canvas h-full overflow-y-auto p-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
        {/* Column 1: AI Engine + Voice & Speech Stack */}
        <div className="space-y-4 lg:col-span-4 min-w-0">
          {/* AI Engine Card */}
          <section className="adrenalin-card overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 py-2.5">
              <div className="flex min-w-0 items-baseline gap-2.5">
                <h3 className="text-[13.5px] font-semibold text-[var(--app-text)]">AI Engine</h3>
                <span className="truncate font-mono text-[11px] text-[var(--app-text-muted)]">
                  {config.aiRoutingMode.toUpperCase()} ·{' '}
                  {telemetry?.activeModel || config.activeProvider}
                </span>
              </div>
              <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.75)]" />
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
                  color="#F43F5E"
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
                  color="#F59E0B"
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
              className="flex w-full items-center justify-center gap-1.5 border-t border-[var(--app-border)] py-2 text-[11.5px] font-medium text-[var(--app-text-muted)] transition hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]"
            >
              {expandAi ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              <span>{expandAi ? 'Collapse Metrics' : 'Expand Metrics'}</span>
            </button>
          </section>

          {/* Voice & Speech Engine Card */}
          <section className="adrenalin-card overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 py-2.5">
              <div className="flex min-w-0 items-baseline gap-2.5">
                <h3 className="text-[13.5px] font-semibold text-[var(--app-text)]">
                  Voice &amp; Speech
                </h3>
                <span className="truncate font-mono text-[11px] text-[var(--app-text-muted)]">
                  {activeEnglishVoiceLabel} / {config.appearance.teluguVoiceId}
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenCharacters}
                className="text-[11px] font-medium text-[#FB7185] transition hover:underline shrink-0"
              >
                Manage
              </button>
            </div>

            <MetricRow
              title="Voice Cadence"
              value={voiceSpeedPct}
              displayValue={(voiceSpeedPct / 100).toFixed(2)}
              unit="×"
              min={80}
              max={150}
              color="#22D3EE"
              history={speedHistory}
              onExpand={() => setRightTab('assistant')}
            />

            {/* Crisp Speech Stack Status Strip */}
            <div className="grid grid-cols-2 gap-2.5 border-t border-[var(--app-border)] p-3.5">
              <div className="rounded-[6px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3 py-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--app-text-muted)]">
                  <Volume2 className="h-3.5 w-3.5 text-[#22D3EE]" />
                  <span>Piper TTS</span>
                </div>
                <div className="mt-1 text-[12.5px] font-semibold text-[var(--app-text)]">
                  {config.appearance.speakReplies ? 'Warm Neural Pool' : 'Muted'}
                </div>
                <div className="mt-0.5 truncate font-mono text-[10.5px] text-[var(--app-text-secondary)]">
                  EN · తెలుగు · हिन्दी
                </div>
              </div>

              <div className="rounded-[6px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3 py-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--app-text-muted)]">
                  <Mic className="h-3.5 w-3.5 text-[#F43F5E]" />
                  <span>Whisper STT</span>
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--app-text)]">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      localStatus?.whisper.modelReady ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                  />
                  <span>{localStatus?.whisper.modelReady ? 'Ready' : 'Online Mode'}</span>
                </div>
                <div className="mt-0.5 truncate font-mono text-[10.5px] text-[var(--app-text-secondary)]">
                  {config.localLlm.whisperModelId}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Column 2: Processor, Memory & Quick Command */}
        <div className="space-y-4 lg:col-span-4 min-w-0">
          {/* Processor & AI Compute Card */}
          <section className="adrenalin-card overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 py-2.5">
              <div className="flex min-w-0 items-baseline gap-2.5">
                <h3 className="text-[13.5px] font-semibold text-[var(--app-text)]">
                  Processor &amp; Compute
                </h3>
                <span className="truncate font-mono text-[11px] text-[var(--app-text-muted)]">
                  {localStatus?.cpuModel || 'Host Processor'}
                </span>
              </div>
            </div>

            {expandCpu && (
              <>
                <MetricRow
                  title="CPU Utilization"
                  value={telemetry?.cpuPercent ?? 0}
                  displayValue={`${telemetry?.cpuPercent ?? 0}`}
                  unit="%"
                  min={0}
                  max={100}
                  color="#FB923C"
                  history={cpuHistory}
                  onExpand={() => setRightTab('engine')}
                />
                <MetricRow
                  title="AI Compute Threads"
                  value={threadsVal}
                  displayValue={`${threadsVal}`}
                  unit="th"
                  min={1}
                  max={maxThreads}
                  color="#F97316"
                  history={threadsHistory}
                  onExpand={() => setRightTab('engine')}
                />
              </>
            )}

            <button
              type="button"
              onClick={() => setExpandCpu((v) => !v)}
              className="flex w-full items-center justify-center gap-1.5 border-t border-[var(--app-border)] py-2 text-[11.5px] font-medium text-[var(--app-text-muted)] transition hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]"
            >
              {expandCpu ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              <span>{expandCpu ? 'Collapse Metrics' : 'Expand Metrics'}</span>
            </button>
          </section>

          {/* System Memory Card */}
          <section className="adrenalin-card overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 py-2.5">
              <div className="flex min-w-0 items-baseline gap-2.5">
                <h3 className="text-[13.5px] font-semibold text-[var(--app-text)]">
                  System Memory
                </h3>
                <span className="truncate font-mono text-[11px] text-[var(--app-text-muted)]">
                  {memTotalGb.toFixed(1)} GB RAM
                </span>
              </div>
            </div>

            <MetricRow
              title="RAM Utilization"
              value={telemetry?.memUsedGb ?? 0}
              displayValue={(telemetry?.memUsedGb ?? 0).toFixed(1)}
              unit="GB"
              min={0}
              max={memTotalGb}
              color="#A855F7"
              history={memHistory}
              onExpand={() => setRightTab('engine')}
            />
          </section>

          {/* Quick Command Card */}
          <section className="adrenalin-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13.5px] font-semibold text-[var(--app-text)]">Quick Command</h3>
              <span className="rounded-[4px] border border-[#F43F5E]/30 bg-[var(--app-accent-soft)] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#FB7185]">
                {activeChar.name}
              </span>
            </div>

            <form
              onSubmit={(e) => void handleQuickCommandSubmit(e)}
              className="flex items-center gap-2 rounded-[6px] border border-[var(--app-border-strong)] bg-[var(--app-surface-subtle)] px-3 py-2 focus-within:border-[#F43F5E]"
            >
              <input
                type="text"
                value={quickPrompt}
                onChange={(e) => setQuickPrompt(e.target.value)}
                placeholder="Ask in English, తెలుగు, or हिन्दी…"
                className="w-full bg-transparent text-[13px] text-[var(--app-text)] placeholder-[var(--app-text-muted)] outline-none"
              />
              <button
                type="submit"
                disabled={!quickPrompt.trim()}
                title="Send to Command Chat"
                className="adrenalin-btn-primary rounded-[5px] p-1.5 disabled:opacity-40"
              >
                <CornerDownLeft className="h-3.5 w-3.5" />
              </button>
            </form>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={onOpenCommandChat}
                className="inline-flex items-center justify-center gap-1.5 rounded-[6px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] py-2 text-[12px] font-medium text-[var(--app-text-secondary)] transition hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]"
              >
                <Terminal className="h-3.5 w-3.5" />
                <span>Chat</span>
              </button>
              <button
                type="button"
                onClick={() => window.jarvisAPI.widget.testDrop()}
                className="adrenalin-btn-primary inline-flex items-center justify-center gap-1.5 rounded-[6px] py-2 text-[12px] font-semibold"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Summon</span>
              </button>
              <button
                type="button"
                onClick={onOpenCharacters}
                className="inline-flex items-center justify-center gap-1.5 rounded-[6px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] py-2 text-[12px] font-medium text-[var(--app-text-secondary)] transition hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]"
              >
                <Users className="h-3.5 w-3.5" />
                <span>Skins</span>
              </button>
            </div>
          </section>
        </div>

        {/* Column 3: Dynamic AI Assistant Control Panel + API Rate Limits Widget */}
        <div className="space-y-4 lg:col-span-4 min-w-0">
        <aside className="adrenalin-card overflow-hidden">
          <div className="grid grid-cols-2 border-b border-[var(--app-border)]">
            <button
              type="button"
              onClick={() => setRightTab('assistant')}
              className={`py-3 text-[13px] font-semibold transition border-b-2 ${
                rightTab === 'assistant'
                  ? 'border-[#F43F5E] text-[var(--app-text)]'
                  : 'border-transparent text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
              }`}
            >
              AI &amp; Voice
            </button>
            <button
              type="button"
              onClick={() => setRightTab('engine')}
              className={`py-3 text-[13px] font-semibold transition border-b-2 ${
                rightTab === 'engine'
                  ? 'border-[#F43F5E] text-[var(--app-text)]'
                  : 'border-transparent text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
              }`}
            >
              Engine
            </button>
          </div>

          {rightTab === 'assistant' ? (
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
              <AdrenalinSelect
                label="Active Companion"
                value={activeChar.id}
                options={allCharacters.map((c) => ({ value: c.id, label: c.name }))}
                onChange={(val) => void updateConfig({ appearance: { activeCharacter: val } })}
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
              <AdrenalinToggle
                label="Voice Barge-In"
                checked={config.appearance.bargeInEnabled}
                onToggle={() =>
                  void updateConfig({
                    appearance: { bargeInEnabled: !config.appearance.bargeInEnabled }
                  })
                }
                onText="Interrupt naturally while speaking"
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
                onText="Auto-listen after every reply"
                offText="Single turn per summon"
              />
              <AdrenalinToggle
                label="Speak Replies Aloud"
                checked={config.appearance.speakReplies}
                onToggle={() =>
                  void updateConfig({
                    appearance: { speakReplies: !config.appearance.speakReplies }
                  })
                }
                onText="Warm Piper neural synthesis"
                offText="Text-only responses"
              />
            </div>
          ) : (
            <div>
              <AdrenalinSlider
                label="AI & Whisper Threads"
                value={threadsVal}
                min={1}
                max={maxThreads}
                step={1}
                onChange={(val) => {
                  setThreadsHistory((h) => pushSample(h, val))
                  void updateConfig({ localLlm: { threads: val } })
                }}
              />
              <AdrenalinToggle
                label="On-Device Whisper First"
                checked={config.appearance.preferLocalStt}
                onToggle={() =>
                  void updateConfig({
                    appearance: { preferLocalStt: !config.appearance.preferLocalStt }
                  })
                }
                onText="Local Whisper STT prioritized"
                offText="Smart Hybrid STT routing"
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
                label="Hindi Voice"
                value={config.appearance.hindiVoiceId}
                options={[
                  { value: 'pratham', label: 'Pratham · Male' },
                  { value: 'priyamvada', label: 'Priyamvada · Female' }
                ]}
                onChange={(val) => void updateConfig({ appearance: { hindiVoiceId: val } })}
              />
              <AdrenalinToggle
                label="Focus-Safe Mode"
                checked={config.appearance.focusSafeOverlay}
                onToggle={() =>
                  void updateConfig({
                    appearance: { focusSafeOverlay: !config.appearance.focusSafeOverlay }
                  })
                }
                onText="Browser tab stays focused"
                offText="Standard window focus"
              />
              <div className="p-3.5">
                <button
                  type="button"
                  onClick={onOpenSetup}
                  className="flex w-full items-center justify-center gap-2 rounded-[6px] border border-[var(--app-border-strong)] bg-[var(--app-surface-subtle)] py-2.5 text-[12.5px] font-medium text-[var(--app-text)] transition hover:bg-[var(--app-surface-hover)]"
                >
                  <Wand2 className="h-4 w-4 text-[#F43F5E]" />
                  <span>Open Interactive Setup Studio</span>
                </button>
              </div>
            </div>
          )}
        </aside>

        {/* Per-API-Key Rate Limits Widget (In-Rate Chat & Voice STT) */}
        {(() => {
          const rl = telemetry?.rateLimits
          const nowMs = Date.now()
          const chatLane: RateLimitLaneSnapshot = rl?.chat ?? {
            mode: 'unconfigured',
            rpmUsed: 0,
            rpmLimit: null,
            rpdUsed: 0,
            rpdLimit: null,
            tpmUsed: 0,
            tpmLimit: null,
            tokensToday: 0,
            serverRemainingRequests: null,
            serverRemainingTokens: null,
            cooldownUntilMs: null,
            lastStatus: null,
            limitSource: 'preset'
          }
          const voiceLane: RateLimitLaneSnapshot = rl?.voice ?? chatLane
          const activeTier: RateLimitTierId = rl?.tier ?? config.rateLimitTier ?? 'gemini-free'
          const isGemini = (rl?.provider ?? config.activeProvider) === 'gemini'
          const sharedRpmLimit = chatLane.rpmLimit ?? 0
          const sharedPct =
            sharedRpmLimit > 0
              ? Math.min(100, Math.round(((rl?.combinedRpmUsed ?? 0) / sharedRpmLimit) * 100))
              : 0

          return (
            <section className="adrenalin-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-[13.5px] font-semibold text-[var(--app-text)]">
                    API Rate Limits
                  </h3>
                  <div className="mt-0.5 truncate font-mono text-[10.5px] text-[var(--app-text-muted)]">
                    {(rl?.provider ?? config.activeProvider).toUpperCase()} ·{' '}
                    {rl?.keyPreview ?? 'Active Key'}
                  </div>
                </div>

                {isGemini ? (
                  <select
                    value={activeTier}
                    aria-label="Gemini rate limit tier"
                    onChange={(e) =>
                      void updateConfig({
                        rateLimitTier: e.target.value as RateLimitTierId
                      })
                    }
                    className="rounded-[4px] border border-[var(--app-border-strong)] bg-[var(--app-surface-subtle)] px-2 py-1 text-[10.5px] font-medium text-[var(--app-text)] outline-none focus:border-[#F43F5E]"
                  >
                    <option value="gemini-free">Free Tier</option>
                    <option value="gemini-tier1">Tier 1</option>
                  </select>
                ) : (
                  <span className="rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-2 py-0.5 font-mono text-[10px] text-[var(--app-text-secondary)]">
                    {chatLane.limitSource === 'headers' ? 'Live Headers' : 'Tracked'}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <RateLimitLaneCard
                  title="In-Rate (Chat)"
                  accent="#F43F5E"
                  lane={chatLane}
                  localLabel="On-device LLM"
                  nowMs={nowMs}
                />
                <RateLimitLaneCard
                  title="Voice (STT)"
                  accent="#22D3EE"
                  lane={voiceLane}
                  localLabel="Local Whisper"
                  nowMs={nowMs}
                />
              </div>

              {rl?.sharedQuotaPool && sharedRpmLimit > 0 && (
                <div className="space-y-1 rounded-[5px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-2.5 py-2">
                  <div className="flex items-center justify-between font-mono text-[10px] text-[var(--app-text-secondary)]">
                    <span>Shared Key Pool</span>
                    <span>
                      {rl.combinedRpmUsed}/{sharedRpmLimit} RPM · Day {rl.combinedRpdUsed}/
                      {chatLane.rpdLimit ?? '—'}
                    </span>
                  </div>
                  <div className="h-[3px] w-full overflow-hidden rounded-full bg-[var(--app-dial-track)]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#F43F5E] to-[#22D3EE] transition-all duration-300"
                      style={{
                        width: `${Math.max(rl.combinedRpmUsed > 0 ? 4 : 0, sharedPct)}%`
                      }}
                    />
                  </div>
                </div>
              )}

              <p
                className="text-[10.5px] leading-snug text-[var(--app-text-muted)]"
                title={rl?.sourceNote}
              >
                {rl?.sourceNote ??
                  'Per-key rolling usage and 429 cooldowns update live every 1.5s.'}
              </p>
            </section>
          )
        })()}
        </div>
      </div>
    </div>
  )
}
