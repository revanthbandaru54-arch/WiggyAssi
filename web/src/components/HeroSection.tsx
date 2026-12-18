import React from 'react'
import { ArrowRight, Download, ShieldCheck, Sparkles } from 'lucide-react'
import { RELEASE_URL } from '../data/wiggyData'
import { InteractiveOverlayDemo } from './InteractiveOverlayDemo'

interface HeroSectionProps {
  onOpenStudio: () => void
}

export const HeroSection: React.FC<HeroSectionProps> = ({ onOpenStudio }) => {
  return (
    <section className="relative overflow-hidden border-b border-white/[0.06] pt-16 pb-20 sm:pt-24 sm:pb-28">
      {/* Subtle overhead ambient glow — never overpowering */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 h-[420px] w-[760px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-20 blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(99, 102, 241, 0.55) 0%, rgba(99, 102, 241, 0) 70%)'
        }}
      />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
          {/* Hero Typography & Actions */}
          <div className="lg:col-span-6 animate-panel-in">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#121215] px-3 py-1 text-xs text-zinc-300">
              <span className="h-1.5 w-1.5 rounded-full bg-[#6366F1]" />
              <span>v1.0.0 Portable Windows Release · MIT &amp; Public Domain</span>
            </div>

            <h1 className="mt-6 text-4xl font-semibold tracking-[-0.03em] text-zinc-50 sm:text-5xl lg:text-[54px] lg:leading-[1.08]">
              Voice-first intelligence for your desktop.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-zinc-400 sm:text-[17px]">
              Summon an instant floating companion with real-time verbatim speech transcription,
              local Piper neural voices, isolated per-activation sessions, and DPAPI-encrypted
              provider routing.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                href={RELEASE_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-[#6366F1] px-5 py-2.5 text-sm font-medium text-white shadow-accent transition duration-150 hover:bg-[#818CF8]"
              >
                <Download className="h-4 w-4" />
                <span>Download for Windows</span>
              </a>

              <button
                type="button"
                onClick={onOpenStudio}
                className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#121215] px-5 py-2.5 text-sm font-medium text-zinc-200 transition duration-150 hover:border-white/20 hover:bg-[#17171B]"
              >
                <Sparkles className="h-4 w-4 text-[#6366F1]" />
                <span>Launch Web Studio</span>
                <ArrowRight className="h-4 w-4 text-zinc-500" />
              </button>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-zinc-500">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-zinc-400" />
                Windows DPAPI Credential Vault
              </span>
              <span className="font-mono">Alt+Space / Ctrl+Shift+Space</span>
              <span>Gemini · Ollama · OpenAI-Compatible</span>
            </div>
          </div>

          {/* Interactive SaaS Live Voice Preview Card */}
          <div className="lg:col-span-6 animate-panel-in" style={{ animationDelay: '70ms' }}>
            <InteractiveOverlayDemo onOpenStudio={onOpenStudio} />
          </div>
        </div>
      </div>
    </section>
  )
}
