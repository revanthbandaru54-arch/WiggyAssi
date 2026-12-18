import React, { useEffect, useState } from 'react'
import { Download, Layers, Search, SlidersHorizontal, Sparkles, User } from 'lucide-react'
import { PERSONAS, PersonaId, RELEASE_URL } from '../data/wiggyData'
import { AppView } from './Navbar'

interface CommandPaletteProps {
  open: boolean
  onClose: () => void
  onNavigate: (view: AppView) => void
  onSelectPersona: (id: PersonaId) => void
  onOpenProviderModal: () => void
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  onNavigate,
  onSelectPersona,
  onOpenProviderModal
}) => {
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (!open) setQuery('')
  }, [open])

  if (!open) return null

  const items = [
    {
      id: 'nav-overview',
      label: 'Go to Overview',
      hint: 'Product architecture & capabilities',
      icon: <Layers className="h-4 w-4 text-zinc-400" />,
      action: () => {
        onNavigate('overview')
        onClose()
      }
    },
    {
      id: 'nav-studio',
      label: 'Open Web Studio',
      hint: 'Interactive chat & live voice workspace',
      icon: <Sparkles className="h-4 w-4 text-[#6366F1]" />,
      action: () => {
        onNavigate('studio')
        onClose()
      }
    },
    {
      id: 'open-provider',
      label: 'Configure AI Provider (BYOK / Ollama)',
      hint: 'Switch between Demo, Gemini, and Local Ollama',
      icon: <SlidersHorizontal className="h-4 w-4 text-zinc-400" />,
      action: () => {
        onClose()
        onOpenProviderModal()
      }
    },
    ...PERSONAS.map((p) => ({
      id: `persona-${p.id}`,
      label: `Switch Persona: ${p.name}`,
      hint: `${p.role} · ${p.voiceModel}`,
      icon: <User className="h-4 w-4 text-zinc-400" />,
      action: () => {
        onSelectPersona(p.id)
        onNavigate('studio')
        onClose()
      }
    })),
    {
      id: 'download-exe',
      label: 'Download Windows Portable v1.0.0',
      hint: 'GitHub Releases (WiggyAssi.exe)',
      icon: <Download className="h-4 w-4 text-zinc-400" />,
      action: () => {
        window.open(RELEASE_URL, '_blank', 'noreferrer')
        onClose()
      }
    }
  ].filter(
    (item) =>
      !query.trim() ||
      item.label.toLowerCase().includes(query.toLowerCase()) ||
      item.hint.toLowerCase().includes(query.toLowerCase())
  )

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-24 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-white/10 bg-[#121215] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-white/[0.08] px-4 py-3">
          <Search className="h-4 w-4 text-zinc-400" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to view, persona, or action…"
            className="w-full bg-transparent text-sm text-zinc-100 placeholder-zinc-500 outline-none"
          />
          <kbd className="rounded border border-white/10 bg-black/40 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
            ESC
          </kbd>
        </div>

        <div className="max-h-72 overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="py-8 text-center text-xs text-zinc-500">No matching commands.</div>
          ) : (
            items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.action}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-white/[0.05]"
              >
                {item.icon}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-medium text-zinc-100">{item.label}</div>
                  <div className="truncate text-[11px] text-zinc-500">{item.hint}</div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
