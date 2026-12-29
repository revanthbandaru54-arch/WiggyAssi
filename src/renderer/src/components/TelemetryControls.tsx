import React, { useId } from 'react'
import { ChevronDown } from 'lucide-react'

export interface DialArcMetrics {
  ratio: number
  circumference: number
  arcLength: number
  dashOffset: number
}

/**
 * Pure geometry helper for a 270-degree open-bottom circular gauge.
 * Exported for unit testing.
 */
export function computeDialArc(
  value: number,
  min: number,
  max: number,
  radius: number
): DialArcMetrics {
  const span = max - min
  const safeValue = Number.isFinite(value) ? value : min
  const ratio = span <= 0 ? 0 : Math.max(0, Math.min(1, (safeValue - min) / span))
  const circumference = 2 * Math.PI * Math.max(1, radius)
  const arcLength = circumference * 0.75 // 270 deg sweep
  const dashOffset = arcLength * (1 - ratio)
  return { ratio, circumference, arcLength, dashOffset }
}

interface RadialDialProps {
  value: number
  displayValue: string
  unit: string
  min?: number
  max?: number
  color: string
  size?: number
}

export const RadialDial: React.FC<RadialDialProps> = ({
  value,
  displayValue,
  unit,
  min = 0,
  max = 100,
  color,
  size = 50
}) => {
  const strokeWidth = 4.2
  const radius = (size - strokeWidth) / 2
  const center = size / 2
  const { circumference, arcLength, dashOffset } = computeDialArc(value, min, max, radius)

  return (
    <div className="flex items-center gap-3 min-w-0">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="shrink-0 overflow-visible"
        aria-hidden="true"
      >
        <g transform={`rotate(135 ${center} ${center})`}>
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="var(--app-dial-track)"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={`${arcLength} ${circumference}`}
          />
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeDashoffset={dashOffset}
            style={{
              transition: 'stroke-dashoffset 280ms cubic-bezier(0.22, 1, 0.36, 1)',
              filter: `drop-shadow(0 0 6px ${color}88)`
            }}
          />
        </g>
      </svg>

      <div className="flex items-baseline gap-1.5 min-w-0">
        <span className="text-[28px] font-semibold leading-none tracking-tight tabular-nums text-[var(--app-text)]">
          {displayValue}
        </span>
        {unit && (
          <span className="text-[12px] font-medium text-[var(--app-text-secondary)] shrink-0">
            {unit}
          </span>
        )}
      </div>
    </div>
  )
}

interface AreaSparklineProps {
  data: number[]
  min?: number
  max?: number
  color: string
  height?: number
}

export const AreaSparkline: React.FC<AreaSparklineProps> = ({
  data,
  min = 0,
  max = 100,
  color,
  height = 54
}) => {
  const reactId = useId()
  const gradId = `spark-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`
  const width = 200
  const span = Math.max(0.0001, max - min)
  const samples = data.length >= 2 ? data : [data[0] ?? min, data[0] ?? min]

  const pts = samples.map((val, idx) => {
    const x = (idx / Math.max(1, samples.length - 1)) * width
    const clamped = Math.max(min, Math.min(max, Number.isFinite(val) ? val : min))
    const norm = (clamped - min) / span
    const y = height - 4 - norm * (height - 10)
    return { x, y }
  })

  const linePath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ')
  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`

  return (
    <div
      className="w-full overflow-hidden rounded-[6px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)]"
      style={{ height }}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="h-full w-full block"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.48} />
            <stop offset="100%" stopColor={color} stopOpacity={0.03} />
          </linearGradient>
        </defs>
        <line
          x1="0"
          y1={height * 0.34}
          x2={width}
          y2={height * 0.34}
          stroke="rgba(255,255,255,0.06)"
          strokeDasharray="3 4"
        />
        <line
          x1="0"
          y1={height * 0.68}
          x2={width}
          y2={height * 0.68}
          stroke="rgba(255,255,255,0.06)"
          strokeDasharray="3 4"
        />
        <path d={areaPath} fill={`url(#${gradId})`} />
        <path
          d={linePath}
          fill="none"
          stroke={color}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          style={{ filter: `drop-shadow(0 0 3px ${color}66)` }}
        />
      </svg>
    </div>
  )
}

interface AdrenalinSliderProps {
  label: string
  value: number
  min: number
  max: number
  step?: number
  onChange: (value: number) => void
  unit?: string
}

export const AdrenalinSlider: React.FC<AdrenalinSliderProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  unit
}) => {
  const pct = max > min ? Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100)) : 0

  const handleNumberChange = (raw: string): void => {
    const parsed = Number(raw)
    if (!Number.isFinite(parsed)) return
    const clamped = Math.max(min, Math.min(max, parsed))
    onChange(clamped)
  }

  return (
    <div className="flex items-center gap-3 border-b border-[var(--app-border)] px-4 py-3 last:border-b-0">
      <div className="min-w-0 flex-1 truncate text-[13px] font-medium text-[var(--app-text)]">
        {label}
        {unit ? (
          <span className="ml-1 text-[11.5px] font-normal text-[var(--app-text-muted)]">
            ({unit})
          </span>
        ) : null}
      </div>

      <div className="relative flex w-28 shrink-0 items-center">
        <div className="pointer-events-none absolute inset-x-0 h-[4px] overflow-hidden rounded-full bg-[var(--app-dial-track)]">
          <div
            className="h-full rounded-full transition-[width] duration-75"
            style={{
              width: `${pct}%`,
              background: 'linear-gradient(90deg, #E11D48 0%, #FB7185 100%)'
            }}
          />
        </div>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="adrenalin-range relative z-10 h-5 w-full"
          aria-label={label}
        />
      </div>

      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => handleNumberChange(e.target.value)}
        aria-label={`${label} value`}
        className="h-7 w-14 shrink-0 rounded-[5px] border border-[var(--app-border-strong)] bg-[var(--app-surface-subtle)] px-1.5 text-center font-mono text-[12px] font-medium text-[var(--app-text)] outline-none focus:border-[#F43F5E]"
      />
    </div>
  )
}

interface AdrenalinToggleProps {
  label: string
  checked: boolean
  onToggle: () => void
  onText?: string
  offText?: string
}

export const AdrenalinToggle: React.FC<AdrenalinToggleProps> = ({
  label,
  checked,
  onToggle,
  onText = 'Enabled',
  offText = 'Disabled'
}) => {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-[var(--app-border)] px-4 py-3 last:border-b-0">
      <div className="min-w-0">
        <div className="truncate text-[13px] font-medium text-[var(--app-text)]">{label}</div>
        <div className="mt-0.5 text-[11.5px] text-[var(--app-text-secondary)]">
          {checked ? onText : offText}
        </div>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onToggle}
        className={`relative h-[20px] w-10 shrink-0 rounded-full transition-colors ${
          checked
            ? 'bg-gradient-to-r from-[#E11D48] to-[#F43F5E]'
            : 'bg-[var(--app-border-strong)]'
        }`}
      >
        <span
          className={`absolute top-[2px] left-[2px] h-[16px] w-[16px] rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-[20px]' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  )
}

interface AdrenalinSelectOption {
  value: string
  label: string
}

interface AdrenalinSelectProps {
  label: string
  value: string
  options: AdrenalinSelectOption[]
  onChange: (value: string) => void
}

export const AdrenalinSelect: React.FC<AdrenalinSelectProps> = ({
  label,
  value,
  options,
  onChange
}) => {
  const activeLabel = options.find((o) => o.value === value)?.label ?? value

  return (
    <label className="relative flex cursor-pointer items-center justify-between gap-3 border-b border-[var(--app-border)] px-4 py-3 transition-colors hover:bg-[var(--app-surface-hover)] last:border-b-0">
      <div className="min-w-0">
        <div className="truncate text-[13px] font-medium text-[var(--app-text)]">{label}</div>
        <div className="mt-0.5 truncate text-[11.5px] text-[var(--app-text-secondary)]">
          {activeLabel}
        </div>
      </div>

      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>

      <ChevronDown className="h-4 w-4 shrink-0 text-[var(--app-text-muted)]" />
    </label>
  )
}
