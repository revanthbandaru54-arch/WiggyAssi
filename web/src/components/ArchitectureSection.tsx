import React, { useState } from 'react'
import { ArrowUpRight, Shield, Workflow } from 'lucide-react'
import {
  ARCHITECTURE_LAYERS,
  ArchitectureLayer,
  DOCS_ARCH_URL,
  DOCS_FRAMEWORK_URL
} from '../data/wiggyData'

export const ArchitectureSection: React.FC = () => {
  const [selectedId, setSelectedId] = useState<ArchitectureLayer['id']>('renderer')
  const activeLayer =
    ARCHITECTURE_LAYERS.find((l) => l.id === selectedId) ?? ARCHITECTURE_LAYERS[0]

  return (
    <section className="border-t border-white/[0.06] py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <p className="font-mono text-xs uppercase tracking-widest text-[#6366F1]">
              System Architecture
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.02em] text-zinc-50 sm:text-4xl">
              Strict process boundaries, end-to-end typing.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-400 sm:text-base">
              Select a layer below to inspect how WiggyAssi separates sandboxed UI rendering from
              OS secrets, local Piper synthesis, and streaming AI providers.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={DOCS_ARCH_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#121215] px-3 py-1.5 text-xs text-zinc-300 transition hover:border-white/15 hover:text-white"
            >
              <span>Architecture Docs</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-zinc-500" />
            </a>
            <a
              href={DOCS_FRAMEWORK_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#121215] px-3 py-1.5 text-xs text-zinc-300 transition hover:border-white/15 hover:text-white"
            >
              <span>Framework ADRs</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-zinc-500" />
            </a>
          </div>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Interactive Layer Stack */}
          <div className="space-y-3 lg:col-span-5">
            {ARCHITECTURE_LAYERS.map((layer, idx) => {
              const active = layer.id === selectedId
              return (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() => setSelectedId(layer.id)}
                  className={`w-full rounded-2xl border p-5 text-left transition duration-150 ${
                    active
                      ? 'border-[#6366F1]/50 bg-[#15151B] shadow-surface'
                      : 'border-white/[0.08] bg-[#121215] hover:border-white/15'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] text-[#6366F1]">0{idx + 1}</span>
                    {layer.id === 'ipc' ? (
                      <Shield className="h-4 w-4 text-zinc-400" />
                    ) : (
                      <Workflow className="h-4 w-4 text-zinc-400" />
                    )}
                  </div>
                  <div className="mt-2 text-sm font-semibold text-zinc-100">{layer.title}</div>
                  <div className="mt-0.5 font-mono text-[11px] text-zinc-400">
                    {layer.subtitle}
                  </div>
                </button>
              )
            })}
          </div>

          {/* Detail Inspector */}
          <div className="surface-card rounded-2xl p-6 sm:p-8 lg:col-span-7">
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-4">
              <div>
                <h3 className="text-lg font-semibold tracking-tight text-zinc-100">
                  {activeLayer.title}
                </h3>
                <p className="mt-0.5 font-mono text-xs text-zinc-400">{activeLayer.subtitle}</p>
              </div>
              <span className="rounded-md border border-[#6366F1]/30 bg-[#6366F1]/10 px-2.5 py-1 font-mono text-[11px] text-indigo-200">
                Verified Isolation
              </span>
            </div>

            <p className="mt-5 text-sm leading-relaxed text-zinc-300">{activeLayer.summary}</p>

            <div className="mt-6 space-y-3">
              {activeLayer.modules.map((mod) => (
                <div
                  key={mod.name}
                  className="rounded-xl border border-white/[0.06] bg-[#0A0A0B] p-4"
                >
                  <div className="font-mono text-xs font-medium text-zinc-100">{mod.name}</div>
                  <div className="mt-1 text-xs leading-relaxed text-zinc-400">{mod.detail}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
