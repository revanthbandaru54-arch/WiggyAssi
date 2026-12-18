import React from 'react'
import { AudioLines, Cpu, KeyRound, Layers, Lock, ShieldCheck } from 'lucide-react'

export const FeatureBento: React.FC = () => {
  return (
    <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-24">
      <div className="max-w-2xl">
        <p className="font-mono text-xs uppercase tracking-widest text-[#6366F1]">
          Core Capabilities
        </p>
        <h2 className="mt-3 text-3xl font-semibold tracking-[-0.02em] text-zinc-50 sm:text-4xl">
          Engineered for low-latency desktop workflows.
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-zinc-400 sm:text-base">
          Every subsystem is designed for fast response times, clean isolation between sessions, and
          predictable local behavior without unnecessary background overhead.
        </p>
      </div>

      <div className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-12">
        {/* Card 1 (7 cols): Live Verbatim Voice */}
        <div className="surface-card surface-card-interactive rounded-2xl p-6 md:col-span-7">
          <div className="flex items-center justify-between">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#0A0A0B] text-[#6366F1]">
              <AudioLines className="h-4 w-4" />
            </span>
            <span className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 font-mono text-[10px] text-zinc-400">
              950ms Rolling VAD
            </span>
          </div>
          <h3 className="mt-5 text-base font-semibold tracking-tight text-zinc-100">
            Live Verbatim Speech Mode
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">
            Captures Opus audio with RMS silence detection, streams interim snapshots guarded by{' '}
            <code className="font-mono text-xs text-zinc-300">AbortController</code>, and renders
            confirmed versus live spoken words as you talk.
          </p>
          <div className="mt-6 flex items-center gap-2 rounded-xl border border-white/[0.06] bg-[#0A0A0B] px-3.5 py-2.5">
            <div className="flex items-end gap-1 h-4">
              {[42, 78, 95, 65, 48, 84, 58].map((h, i) => (
                <span
                  key={i}
                  style={{ height: `${h}%` }}
                  className="w-1 rounded-full bg-[#6366F1]/80"
                />
              ))}
            </div>
            <span className="ml-2 text-xs text-zinc-300">
              Automatic fallback to offline Windows <code className="font-mono text-[11px]">System.Speech</code>
            </span>
          </div>
        </div>

        {/* Card 2 (5 cols): Offline Piper Neural TTS */}
        <div className="surface-card surface-card-interactive rounded-2xl p-6 md:col-span-5">
          <div className="flex items-center justify-between">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#0A0A0B] text-[#6366F1]">
              <Cpu className="h-4 w-4" />
            </span>
            <span className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 font-mono text-[10px] text-zinc-400">
              Piper MIT · ONNX
            </span>
          </div>
          <h3 className="mt-5 text-base font-semibold tracking-tight text-zinc-100">
            Natural Offline Neural Voices
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">
            Adjusts speaking cadence natively via <code className="font-mono text-xs text-zinc-300">--length_scale</code>{' '}
            to avoid pitch distortion, paired with N+1 sentence prefetching and a{' '}
            <code className="font-mono text-xs text-zinc-300">-4 dB</code> limiter.
          </p>
        </div>

        {/* Card 3 (4 cols): Isolated Per-Activation Sessions */}
        <div className="surface-card surface-card-interactive rounded-2xl p-6 md:col-span-4">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#0A0A0B] text-[#6366F1]">
            <Layers className="h-4 w-4" />
          </span>
          <h3 className="mt-5 text-base font-semibold tracking-tight text-zinc-100">
            Per-Activation Sessions
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">
            Every summon opens a clean slate with zero stale text from earlier runs. Multi-turn
            queries group cleanly into searchable Dashboard history.
          </p>
        </div>

        {/* Card 4 (4 cols): Multi-Provider & DPAPI Vault */}
        <div className="surface-card surface-card-interactive rounded-2xl p-6 md:col-span-4">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#0A0A0B] text-[#6366F1]">
            <KeyRound className="h-4 w-4" />
          </span>
          <h3 className="mt-5 text-base font-semibold tracking-tight text-zinc-100">
            Hybrid Cloud &amp; Local AI
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">
            Switch between Google Gemini, Local Ollama, and custom OpenAI-compatible endpoints.
            Secrets stay encrypted with Windows DPAPI <code className="font-mono text-xs text-zinc-300">safeStorage</code>.
          </p>
        </div>

        {/* Card 5 (4 cols): Precision Lock/Unlock Overlay */}
        <div className="surface-card surface-card-interactive rounded-2xl p-6 md:col-span-4">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#0A0A0B] text-[#6366F1]">
            <Lock className="h-4 w-4" />
          </span>
          <h3 className="mt-5 text-base font-semibold tracking-tight text-zinc-100">
            DPI-Safe Position Lock
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">
            Locked by default against accidental drags. Unlock anytime to reposition cleanly across
            high-DPI displays using Main Process cursor tracking.
          </p>
        </div>

        {/* Card 6 (12 cols subtle summary strip): Open-Source Integrity */}
        <div className="surface-card rounded-2xl p-5 md:col-span-12">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3.5 sm:items-center">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#0A0A0B] text-[#6366F1]">
                <ShieldCheck className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-zinc-100">
                  100% Open-Source App &amp; Audited Public Domain Voice Models
                </h3>
                <p className="mt-0.5 text-xs text-zinc-400">
                  MIT application codebase paired strictly with Public Domain / CC0 LibriVox neural
                  voices and custom procedural rendering—zero commercial or restrictive model weights.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-zinc-400">
              <span className="rounded-md border border-white/[0.08] bg-[#0A0A0B] px-2.5 py-1">
                MIT License
              </span>
              <span className="rounded-md border border-white/[0.08] bg-[#0A0A0B] px-2.5 py-1">
                sandbox: true
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
