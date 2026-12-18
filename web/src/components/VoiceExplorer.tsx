import React, { useEffect, useState } from 'react'
import { Square, Volume2 } from 'lucide-react'
import { PERSONAS, PersonaSpec } from '../data/wiggyData'

export const VoiceExplorer: React.FC = () => {
  const [playingId, setPlayingId] = useState<string | null>(null)
  const [activeWordIdx, setActiveWordIdx] = useState(-1)

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
    }
  }, [])

  const stopPreview = (): void => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    setPlayingId(null)
    setActiveWordIdx(-1)
  }

  const togglePreview = (persona: PersonaSpec): void => {
    if (playingId === persona.id) {
      stopPreview()
      return
    }

    stopPreview()
    setPlayingId(persona.id)
    setActiveWordIdx(0)

    const words = persona.sampleReply.split(/\s+/)

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(persona.sampleReply)
      utterance.rate = Math.max(0.85, Math.min(1.15, 1 / persona.lengthScale))
      const voices = window.speechSynthesis.getVoices()
      const preferred =
        voices.find((v) => /en/i.test(v.lang) && /(natural|aria|guy|jenny|david)/i.test(v.name)) ??
        voices.find((v) => /en/i.test(v.lang))
      if (preferred) utterance.voice = preferred

      utterance.onboundary = (evt) => {
        const prefix = persona.sampleReply.slice(0, evt.charIndex).trim()
        const idx = prefix ? prefix.split(/\s+/).length : 0
        setActiveWordIdx(Math.min(words.length - 1, idx))
      }
      utterance.onend = () => {
        setPlayingId(null)
        setActiveWordIdx(-1)
      }
      utterance.onerror = () => {
        setPlayingId(null)
        setActiveWordIdx(-1)
      }
      window.speechSynthesis.speak(utterance)
    }
  }

  return (
    <section className="border-t border-white/[0.06] bg-[#0A0A0B] py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <p className="font-mono text-xs uppercase tracking-widest text-[#6366F1]">
              Personas &amp; Neural Voices
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.02em] text-zinc-50 sm:text-4xl">
              Distinct voices without distortion.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-400 sm:text-base">
              Four curated persona profiles paired with Public Domain neural models, tuned EQ
              chains, and abbreviation-safe sentence streaming.
            </p>
          </div>
          <span className="font-mono text-xs text-zinc-500">
            Click Preview Voice to audition live
          </span>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-2">
          {PERSONAS.map((persona) => {
            const isPlaying = playingId === persona.id
            const words = persona.sampleReply.split(/\s+/)

            return (
              <div
                key={persona.id}
                className={`surface-card surface-card-interactive flex flex-col justify-between rounded-2xl p-6 ${
                  isPlaying ? 'border-[#6366F1]/45' : ''
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <h3 className="text-base font-semibold tracking-tight text-zinc-100">
                          {persona.name}
                        </h3>
                        <span className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[11px] text-zinc-400">
                          {persona.role}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm text-zinc-400">{persona.summary}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => togglePreview(persona)}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                        isPlaying
                          ? 'bg-[#6366F1] text-white'
                          : 'border border-white/10 bg-[#0A0A0B] text-zinc-200 hover:border-white/20'
                      }`}
                    >
                      {isPlaying ? (
                        <>
                          <Square className="h-3 w-3 fill-current" />
                          <span>Stop</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-3.5 w-3.5 text-[#6366F1]" />
                          <span>Preview</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Clean EQ Curve & Specs */}
                  <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-white/[0.06] bg-[#0A0A0B] p-3">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                        Voice Model
                      </div>
                      <div className="mt-0.5 truncate text-xs font-medium text-zinc-200">
                        {persona.voiceModel}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                        Cadence
                      </div>
                      <div className="mt-0.5 font-mono text-xs text-zinc-200">
                        length_scale {persona.lengthScale.toFixed(2)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                        3-Band EQ
                      </div>
                      <div className="mt-0.5 font-mono text-xs text-zinc-200">
                        {persona.eqBands.lowDb >= 0 ? `+${persona.eqBands.lowDb}` : persona.eqBands.lowDb} /{' '}
                        {persona.eqBands.midDb >= 0 ? `+${persona.eqBands.midDb}` : persona.eqBands.midDb} /{' '}
                        {persona.eqBands.highDb >= 0 ? `+${persona.eqBands.highDb}` : persona.eqBands.highDb} dB
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Caption Line */}
                <div className="mt-4 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5 text-xs leading-relaxed">
                  {isPlaying ? (
                    <div className="flex flex-wrap gap-x-1 gap-y-0.5">
                      {words.map((w, idx) => (
                        <span
                          key={`${idx}-${w}`}
                          className={`rounded px-0.5 ${
                            idx === activeWordIdx
                              ? 'bg-[#6366F1]/25 font-medium text-white'
                              : idx < activeWordIdx
                                ? 'text-zinc-300'
                                : 'text-zinc-500'
                          }`}
                        >
                          {w}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-zinc-400">“{persona.sampleReply}”</span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
