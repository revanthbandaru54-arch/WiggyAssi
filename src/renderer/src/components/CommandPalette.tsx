import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  Cloud,
  Cpu,
  History,
  KeyRound,
  Languages,
  Moon,
  Plus,
  Radio,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Terminal,
  Users,
  Wand2,
  Zap
} from 'lucide-react'
import { getAllCharacters } from '@shared/characters'
import { AiRoutingMode, DashboardTab, LanguageMode, PublicConfig } from '@shared/types'

interface CommandItem {
  id: string
  group: string
  title: string
  subtitle?: string
  shortcut?: string
  icon: React.ReactNode
  run: () => void
}

interface CommandPaletteProps {
  open: boolean
  config: PublicConfig
  onClose: () => void
  onNavigate: (tab: DashboardTab) => void
  onNewSession: () => void
  onSetRoutingMode: (mode: AiRoutingMode) => void
  onSetLanguageMode: (lang: LanguageMode) => void
  onSelectCharacter: (characterId: string) => void
  onToggleTheme: () => void
  onToggleFocusSafe: () => void
  onToggleContinuous: () => void
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  config,
  onClose,
  onNavigate,
  onNewSession,
  onSetRoutingMode,
  onSetLanguageMode,
  onSelectCharacter,
  onToggleTheme,
  onToggleFocusSafe,
  onToggleContinuous
}) => {
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const items = useMemo<CommandItem[]>(() => {
    const chars = getAllCharacters(config.appearance.customCharacters)
    return [
      {
        id: 'act-new-chat',
        group: 'Quick Actions',
        title: 'New Chat Session',
        subtitle: 'Start a clean multi-query conversation',
        shortcut: 'Ctrl+N',
        icon: <Plus className="h-4 w-4" />,
        run: onNewSession
      },
      {
        id: 'act-overlay',
        group: 'Quick Actions',
        title: 'Open Floating Companion Overlay',
        subtitle: `Global shortcut ${config.hotkeys.summonWidget}`,
        shortcut: config.hotkeys.summonWidget,
        icon: <Sparkles className="h-4 w-4" />,
        run: () => window.jarvisAPI.widget.testDrop()
      },
      {
        id: 'act-setup-wizard',
        group: 'Quick Actions',
        title: 'Run Interactive Setup Wizard (Whisper & Voices)',
        subtitle: 'Choose Whisper model tier, test voices, and configure startup',
        icon: <Wand2 className="h-4 w-4" />,
        run: () => {
          void window.jarvisAPI.setup.openWizard()
        }
      },
      {
        id: 'act-theme',
        group: 'Quick Actions',
        title: `Switch to ${config.appearance.themeMode === 'dark' ? 'Light' : 'Dark'} Mode`,
        shortcut: 'Ctrl+Shift+T',
        icon: config.appearance.themeMode === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />,
        run: onToggleTheme
      },
      {
        id: 'act-focus-safe',
        group: 'Quick Actions',
        title: `Focus-Safe Mode: ${config.appearance.focusSafeOverlay ? 'Turn Off' : 'Turn On'}`,
        subtitle: 'Keep active browser tab focused while talking',
        icon: <ShieldCheck className="h-4 w-4" />,
        run: onToggleFocusSafe
      },
      {
        id: 'act-hands-free',
        group: 'Quick Actions',
        title: `Hands-Free Loop: ${config.appearance.continuousConversation ? 'Turn Off' : 'Turn On'}`,
        subtitle: 'Auto-reopen mic & allow mid-speech barge-in',
        icon: <Radio className="h-4 w-4" />,
        run: onToggleContinuous
      },
      {
        id: 'nav-performance',
        group: 'Navigation',
        title: 'Performance & Telemetry Metrics',
        subtitle: 'Live dials, sparklines & dynamic overlay/tuning sliders',
        shortcut: 'Ctrl+0',
        icon: <Activity className="h-4 w-4" />,
        run: () => onNavigate('performance')
      },
      {
        id: 'nav-command',
        group: 'Navigation',
        title: 'Command Center',
        shortcut: 'Ctrl+1',
        icon: <Terminal className="h-4 w-4" />,
        run: () => onNavigate('command')
      },
      {
        id: 'nav-models',
        group: 'Navigation',
        title: 'Local AI & Models',
        subtitle: 'Built-in llama.cpp GGUF, Ollama & Whisper STT',
        shortcut: 'Ctrl+2',
        icon: <Cpu className="h-4 w-4" />,
        run: () => onNavigate('models')
      },
      {
        id: 'nav-characters',
        group: 'Navigation',
        title: 'Characters & Voices',
        shortcut: 'Ctrl+3',
        icon: <Users className="h-4 w-4" />,
        run: () => onNavigate('characters')
      },
      {
        id: 'nav-settings',
        group: 'Navigation',
        title: 'Providers & API Keys',
        shortcut: 'Ctrl+4',
        icon: <KeyRound className="h-4 w-4" />,
        run: () => onNavigate('settings')
      },
      {
        id: 'nav-history',
        group: 'Navigation',
        title: 'Session History',
        shortcut: 'Ctrl+5',
        icon: <History className="h-4 w-4" />,
        run: () => onNavigate('history')
      },
      {
        id: 'nav-appearance',
        group: 'Navigation',
        title: 'Hotkeys & Layout',
        shortcut: 'Ctrl+6',
        icon: <SlidersHorizontal className="h-4 w-4" />,
        run: () => onNavigate('appearance')
      },
      {
        id: 'mode-hybrid',
        group: 'AI Routing',
        title: 'Hybrid Auto Mode',
        subtitle: 'On-device AI for speed & privacy; Cloud for live/deep queries',
        shortcut: 'Ctrl+Shift+M',
        icon: <Zap className="h-4 w-4" />,
        run: () => onSetRoutingMode('hybrid')
      },
      {
        id: 'mode-local',
        group: 'AI Routing',
        title: 'Local Only Mode',
        subtitle: '100% on-device via built-in llama.cpp or Ollama',
        icon: <Cpu className="h-4 w-4" />,
        run: () => onSetRoutingMode('local')
      },
      {
        id: 'mode-cloud',
        group: 'AI Routing',
        title: 'Cloud First Mode',
        subtitle: 'Use Gemini / Custom API with local fallback',
        icon: <Cloud className="h-4 w-4" />,
        run: () => onSetRoutingMode('cloud')
      },
      {
        id: 'lang-auto',
        group: 'Language',
        title: 'Language: Auto-Detect (తెలుగు / हिन्दी / EN)',
        shortcut: 'Ctrl+Shift+L',
        icon: <Languages className="h-4 w-4" />,
        run: () => onSetLanguageMode('auto')
      },
      {
        id: 'lang-te',
        group: 'Language',
        title: 'Language: తెలుగు (Telugu Native)',
        icon: <Languages className="h-4 w-4" />,
        run: () => onSetLanguageMode('te')
      },
      {
        id: 'lang-hi',
        group: 'Language',
        title: 'Language: हिन्दी (Hindi Native)',
        icon: <Languages className="h-4 w-4" />,
        run: () => onSetLanguageMode('hi')
      },
      {
        id: 'lang-en',
        group: 'Language',
        title: 'Language: English',
        icon: <Languages className="h-4 w-4" />,
        run: () => onSetLanguageMode('en')
      },
      ...chars.map((c) => ({
        id: `char-${c.id}`,
        group: 'Companions',
        title: `Switch to ${c.name}`,
        subtitle: c.title,
        icon: <Users className="h-4 w-4" />,
        run: () => onSelectCharacter(c.id)
      }))
    ]
  }, [
    config,
    onNavigate,
    onNewSession,
    onSelectCharacter,
    onSetLanguageMode,
    onSetRoutingMode,
    onToggleContinuous,
    onToggleFocusSafe,
    onToggleTheme
  ])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return items
    return items.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        i.group.toLowerCase().includes(q) ||
        (i.subtitle ?? '').toLowerCase().includes(q)
    )
  }, [items, query])

  useEffect(() => {
    if (open) {
      setQuery('')
      setSelectedIndex(0)
      setTimeout(() => inputRef.current?.focus(), 20)
    }
  }, [open])

  useEffect(() => {
    setSelectedIndex(0)
  }, [query])

  if (!open) return null

  const execute = (item: CommandItem): void => {
    onClose()
    item.run()
  }

  const handleKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0))
    } else if (e.key === 'Enter' && filtered[selectedIndex]) {
      e.preventDefault()
      execute(filtered[selectedIndex])
    }
  }

  const grouped = filtered.reduce<Record<string, Array<{ item: CommandItem; flatIdx: number }>>>(
    (acc, item, idx) => {
      if (!acc[item.group]) acc[item.group] = []
      acc[item.group].push({ item, flatIdx: idx })
      return acc
    },
    {}
  )

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-[12vh] backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-[6px] border border-[var(--app-border-strong)] bg-[var(--app-surface)]"
        style={{ boxShadow: 'var(--app-shadow-strong)' }}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--app-border)] px-4 py-3">
          <Search className="h-4 w-4 text-[var(--app-text-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a model, language (తెలుగు / हिन्दी), companion, or command…"
            className="w-full bg-transparent text-sm text-[var(--app-text)] placeholder-[var(--app-text-muted)] outline-none"
          />
          <kbd className="studio-kbd">Esc</kbd>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--app-text-muted)]">
              No matching commands found.
            </div>
          ) : (
            Object.entries(grouped).map(([group, entries]) => (
              <div key={group} className="mb-2 last:mb-0">
                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                  {group}
                </div>
                {entries.map(({ item, flatIdx }) => {
                  const active = flatIdx === selectedIndex
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setSelectedIndex(flatIdx)}
                      onClick={() => execute(item)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left transition ${
                        active
                          ? 'bg-[var(--app-accent-soft)] text-[var(--app-text)]'
                          : 'text-[var(--app-text-secondary)] hover:bg-[var(--app-surface-hover)]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className={active ? 'text-[var(--app-accent)]' : 'text-[var(--app-text-muted)]'}>
                          {item.icon}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-[var(--app-text)]">
                            {item.title}
                          </div>
                          {item.subtitle && (
                            <div className="truncate text-[11px] text-[var(--app-text-muted)]">
                              {item.subtitle}
                            </div>
                          )}
                        </div>
                      </div>
                      {item.shortcut && <kbd className="studio-kbd shrink-0">{item.shortcut}</kbd>}
                    </button>
                  )
                })}
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-4 py-2 text-[10px] text-[var(--app-text-muted)]">
          <span>↑↓ Navigate · Enter Execute</span>
          <span>WiggyAssi Studio Command Palette</span>
        </div>
      </div>
    </div>
  )
}
