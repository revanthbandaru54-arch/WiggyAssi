import React from 'react'
import { ArrowUpRight, Command, Download, Layers, Sparkles } from 'lucide-react'
import { RELEASE_URL, REPO_URL } from '../data/wiggyData'

export type AppView = 'overview' | 'studio'

interface NavbarProps {
  activeView: AppView
  onChangeView: (view: AppView) => void
  onOpenCommandPalette: () => void
}

export const Navbar: React.FC<NavbarProps> = ({
  activeView,
  onChangeView,
  onOpenCommandPalette
}) => {
  return (
    <header className="glass-nav sticky top-0 z-40">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        {/* Crisp geometric brand mark + wordmark */}
        <button
          type="button"
          onClick={() => onChangeView('overview')}
          className="group flex items-center gap-2.5 text-left focus:outline-none"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#121215] shadow-surface transition duration-200 group-hover:border-white/20">
            <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
              <path
                d="M4.5 7.5L8.25 16.5L12 9.5L15.75 16.5L19.5 7.5"
                fill="none"
                stroke="#F4F4F5"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="12" cy="5.5" r="1.5" fill="#6366F1" />
            </svg>
          </span>
          <span className="text-sm font-semibold tracking-tight text-zinc-100">
            WiggyAssi
          </span>
          <span className="hidden rounded-md border border-white/10 bg-white/[0.03] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 sm:inline-block">
            v1.0.0
          </span>
        </button>

        {/* Centered SaaS Navigation Switcher */}
        <nav
          aria-label="Primary navigation"
          className="flex items-center rounded-lg border border-white/[0.08] bg-[#121215] p-1"
        >
          <button
            type="button"
            onClick={() => onChangeView('overview')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition duration-150 ${
              activeView === 'overview'
                ? 'bg-white/[0.08] text-zinc-100 shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Overview</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeView('studio')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition duration-150 ${
              activeView === 'studio'
                ? 'bg-[#6366F1]/20 text-indigo-200 shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-[#6366F1]" />
            <span>Web Studio</span>
          </button>
        </nav>

        {/* Right Utility & Primary CTA */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenCommandPalette}
            title="Open Command Palette (Ctrl+K)"
            className="hidden items-center gap-2 rounded-lg border border-white/[0.08] bg-[#121215] px-2.5 py-1.5 text-xs text-zinc-400 transition hover:border-white/15 hover:text-zinc-200 md:inline-flex"
          >
            <Command className="h-3.5 w-3.5" />
            <span>Search</span>
            <kbd className="rounded border border-white/10 bg-black/40 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
              ⌘K
            </kbd>
          </button>

          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="hidden items-center gap-1 rounded-lg border border-white/[0.08] bg-transparent px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/15 hover:bg-white/[0.04] hover:text-white sm:inline-flex"
          >
            <span>GitHub</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-zinc-500" />
          </a>

          <a
            href={RELEASE_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#6366F1] px-3.5 py-1.5 text-xs font-medium text-white shadow-accent transition duration-150 hover:bg-[#818CF8]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download</span>
          </a>
        </div>
      </div>
    </header>
  )
}
