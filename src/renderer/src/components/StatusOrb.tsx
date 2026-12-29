import React from 'react'
import { AssistantStatus } from '@shared/types'

interface StatusOrbProps {
  status: AssistantStatus
  recording?: boolean
  size?: 'sm' | 'md' | 'lg'
}

export const StatusOrb: React.FC<StatusOrbProps> = ({
  status,
  recording = false,
  size = 'md'
}) => {
  const dims =
    size === 'sm' ? 'h-2.5 w-2.5' : size === 'lg' ? 'h-4 w-4' : 'h-3 w-3'

  const effective = recording ? 'recording' : status

  const colorMap: Record<string, string> = {
    ready: 'bg-[#E11D48] shadow-[0_0_12px_rgba(225,29,72,0.85)]',
    thinking: 'bg-sky-300 shadow-[0_0_16px_rgba(56,189,248,0.95)] orb-thinking',
    recording: 'bg-rose-400 shadow-[0_0_16px_rgba(251,113,133,0.95)] orb-thinking',
    offline: 'bg-slate-500 shadow-none',
    error: 'bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.8)]'
  }

  const ringColor =
    effective === 'recording'
      ? 'border-rose-400/70'
      : effective === 'thinking'
        ? 'border-[#E11D48]/70'
        : ''

  return (
    <span className="relative inline-flex items-center justify-center shrink-0">
      {(effective === 'thinking' || effective === 'recording') && (
        <span
          className={`absolute inset-0 rounded-full border ${ringColor} orb-ring-ping`}
        />
      )}
      <span className={`rounded-full transition-colors duration-200 ${dims} ${colorMap[effective]}`} />
    </span>
  )
}
