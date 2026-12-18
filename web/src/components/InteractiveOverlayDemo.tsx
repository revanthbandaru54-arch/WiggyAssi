import React, { useEffect, useRef, useState } from 'react'
import { Lock, Mic, Play, RotateCcw, Unlock, Volume2 } from 'lucide-react'
import { PERSONAS, PersonaId } from '../data/wiggyData'

interface InteractiveOverlayDemoProps {
  onOpenStudio: () => void
}

type DemoPhase = 'idle' | 'listening' | 'speaking'

export const InteractiveOverlayDemo: React.FC<InteractiveOverlayDemoProps> = ({
  onOpenStudio
}) => {
  const [personaId, setPersonaId] = useState<PersonaId>('spidey')
  const [locked, setLocked] = useState(true)
  const [phase, setPhase] = useState<DemoPhase>('idle')
  const [heardWordCount, setHeardWordCount] = useState(0)
  const [spokenWordIndex, setSpokenWordIndex] = useState(-1)
  const timerRef = useRef<number | null>(null)

  const persona = PERSONAS.find((p) => p.id === personaId) ?? PERSONAS[0]
  const promptWords = persona.samplePrompt.split(/\s+/)
  const replyWords = persona.sampleReply.split(/\s+/)

  const clearTimer = (): void => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
  }

  useEffect(() => {
    return () => clearTimer()
  }, [])

  const runLiveDemo = (): void => {
    clearTimer()
    setPhase('listening')
    setHeardWordCount(0)
    setSpokenWordIndex(-1)

    let h = 0
    timerRef.current = window.setInterval(() => {
      h++
      setHeardWordCount(h)
      if (h >= promptWords.length) {
        clearTimer()
        setPhase('speaking')
        let s = 0
        setSpokenWordIndex(0)
        timerRef.current = window.setInterval(() => {
          s++
          if (s >= replyWords.length) {
            clearTimer()
            setTimeout(() => setPhase('idle'), 900)
            return
          }
          setSpokenWordIndex(s)
        }, 125)
      }
    }, 150)
  }

  const resetDemo = (): void => {
    clearTimer()
    setPhase('idle')
    setHeardWordCount(0)
    setSpokenWordIndex(-1)
  }

  return (
    <div className="surface-card rounded-2xl p-5 sm:p-6">
      {/* Top Window Chrome */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
          <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
          <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
          <span className="ml-2 font-mono text-[11px] text-zinc-400">
            overlay-session · live simulation
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLocked((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#0A0A0B] px-2 py-1 text-[11px] text-zinc-300 transition hover:border-white/15"
            title="Toggle position lock"
          >
            {locked ? (
              <Lock className="h-3 w-3 text-zinc-400" />
            ) : (
              <Unlock className="h-3 w-3 text-[#6366F1]" />
            )}
            <span>{locked ? 'Locked' : 'Unlocked'}</span>
          </button>

          {phase !== 'idle' && (
            <button
              type="button"
              onClick={resetDemo}
              className="rounded-md border border-white/[0.08] bg-[#0A0A0B] p-1 text-zinc-400 hover:text-zinc-200"
              title="Reset preview"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Persona Selector Pills */}
      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        {PERSONAS.map((p) => {
          const active = p.id === personaId
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                resetDemo()
                setPersonaId(p.id)
              }}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                active
                  ? 'border border-[#6366F1]/40 bg-[#6366F1]/15 text-indigo-200'
                  : 'border border-white/[0.06] bg-white/[0.02] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {p.name}
            </button>
          )
        })}
      </div>

      {/* Sleek Acoustic Core + Voice State */}
      <div className="mt-6 flex flex-col items-center rounded-xl border border-white/[0.06] bg-[#0A0A0B] px-5 py-6">
        <div className="relative flex h-24 w-24 items-center justify-center">
          <div
            className={`absolute inset-0 rounded-full border border-[#6366F1]/35 transition-transform duration-300 ${
              phase === 'idle' ? 'animate-acoustic-ring' : 'scale-110 border-[#6366F1]/70'
            }`}
          />
          <div
            className={`absolute inset-2 rounded-full border border-white/10 transition-transform duration-300 ${
              phase === 'speaking' ? 'scale-105 border-[#6366F1]/50' : ''
            }`}
          />
          <div className="relative flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-b from-[#6366F1]/25 to-[#121215] border border-[#6366F1]/40 shadow-accent">
            {phase === 'listening' ? (
              <Mic className="h-5 w-5 text-indigo-300" />
            ) : phase === 'speaking' ? (
              <Volume2 className="h-5 w-5 text-indigo-300" />
            ) : (
              <span className="h-2.5 w-2.5 rounded-full bg-[#6366F1]" />
            )}
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 text-xs">
          <span className="font-medium text-zinc-200">{persona.name}</span>
          <span className="text-zinc-600">·</span>
          <span className="font-mono text-[11px] text-zinc-400">
            {phase === 'listening'
              ? 'Capturing live audio (950ms snapshots)'
              : phase === 'speaking'
                ? `Speaking via ${persona.voiceModel}`
                : 'Ready — click Run Voice Simulation'}
          </span>
        </div>

        {/* Live Transcript / Caption Surface */}
        <div className="mt-5 w-full space-y-2.5">
          <div className="rounded-lg border border-white/[0.06] bg-[#121215] px-3.5 py-2.5">
            <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-zinc-500">
              <span>You Said · Live Verbatim</span>
              <span>{phase === 'listening' ? 'Live' : heardWordCount > 0 ? 'Confirmed' : 'Sample'}</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-200">
              {heardWordCount > 0
                ? promptWords.slice(0, heardWordCount).join(' ')
                : persona.samplePrompt}
              {phase === 'listening' && (
                <span className="ml-1 inline-block h-3 w-0.5 animate-pulse bg-[#6366F1] align-middle" />
              )}
            </p>
          </div>

          <div className="rounded-lg border border-white/[0.06] bg-[#121215] px-3.5 py-2.5">
            <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-zinc-500">
              <span>Spoken Out · Word Caption</span>
              <span>length_scale {persona.lengthScale.toFixed(2)}</span>
            </div>
            <p className="mt-1.5 flex flex-wrap gap-x-1 gap-y-0.5 text-xs leading-relaxed">
              {replyWords.map((word, idx) => {
                const isActive = phase === 'speaking' && idx === spokenWordIndex
                const isPast = phase === 'speaking' && idx < spokenWordIndex
                return (
                  <span
                    key={`${idx}-${word}`}
                    className={`rounded px-0.5 transition-colors duration-100 ${
                      isActive
                        ? 'bg-[#6366F1]/25 font-medium text-white'
                        : isPast || spokenWordIndex === -1
                          ? 'text-zinc-300'
                          : 'text-zinc-600'
                    }`}
                  >
                    {word}
                  </span>
                )
              })}
            </p>
          </div>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="mt-4 flex items-center justify-between">
        <button
          type="button"
          onClick={runLiveDemo}
          className="inline-flex items-center gap-2 rounded-lg bg-[#6366F1] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#818CF8]"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span>{phase === 'idle' ? 'Run Voice Simulation' : 'Restart Simulation'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenStudio}
          className="text-xs font-medium text-zinc-400 transition hover:text-zinc-100"
        >
          Try with your own prompts →
        </button>
      </div>
    </div>
  )
}
