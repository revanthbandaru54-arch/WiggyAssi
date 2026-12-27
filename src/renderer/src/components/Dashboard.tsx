import React, { useEffect, useMemo, useState } from 'react'
import {
  Cloud,
  Cpu,
  History,
  KeyRound,
  Languages,
  Moon,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Terminal,
  Users,
  Zap
} from 'lucide-react'
import { getAllCharacters, resolveCharacter } from '@shared/characters'
import {
  AiRoutingMode,
  DashboardTab,
  LanguageMode,
  LocalAiStatus,
  PublicConfig,
  SessionsState,
  TelemetrySnapshot,
  WidgetRuntimeState
} from '@shared/types'
import { AppearanceView } from './AppearanceView'
import { CharactersView } from './CharactersView'
import { CommandCenterView } from './CommandCenterView'
import { CommandPalette } from './CommandPalette'
import { HistoryView } from './HistoryView'
import { LocalModelsView } from './LocalModelsView'
import { SettingsView } from './SettingsView'
import { StatusOrb } from './StatusOrb'

const LANG_ORDER: LanguageMode[] = ['auto', 'te', 'hi', 'en']
const MODE_ORDER: AiRoutingMode[] = ['hybrid', 'local', 'cloud']

export const Dashboard: React.FC = () => {
  const [tab, setTab] = useState<DashboardTab>('command')
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [config, setConfig] = useState<PublicConfig | null>(null)
  const [localStatus, setLocalStatus] = useState<LocalAiStatus | null>(null)
  const [sessionsState, setSessionsState] = useState<SessionsState>({
    activeSessionId: null,
    sessions: []
  })
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot | null>(null)
  const [widgetState, setWidgetState] = useState<WidgetRuntimeState>({
    visible: false,
    pinned: false,
    locked: true,
    hasCustomPosition: false,
    streaming: false,
    focusSafeOverlay: true,
    typingFocusActive: false,
    position: null
  })

  useEffect(() => {
    void Promise.all([
      window.jarvisAPI.config.get(),
      window.jarvisAPI.sessions.list(),
      window.jarvisAPI.telemetry.getSnapshot(),
      window.jarvisAPI.widget.getState(),
      window.jarvisAPI.localAi.getStatus()
    ]).then(([cfg, sess, tel, wState, loc]) => {
      setConfig(cfg)
      setSessionsState(sess)
      setTelemetry(tel)
      setWidgetState(wState)
      setLocalStatus(loc)
    })

    const unsubConfig = window.jarvisAPI.config.onUpdated((cfg) => setConfig(cfg))
    const unsubSessions = window.jarvisAPI.sessions.onUpdated((sess) => setSessionsState(sess))
    const unsubWidget = window.jarvisAPI.widget.onStateChange((state) => setWidgetState(state))
    const unsubLocal = window.jarvisAPI.localAi.onStatusChange((loc) => setLocalStatus(loc))
    const unsubNav = window.jarvisAPI.dashboard.onNavigate((nextTab) => setTab(nextTab))

    const timer = window.setInterval(() => {
      void window.jarvisAPI.telemetry.getSnapshot().then(setTelemetry)
    }, 2500)

    return () => {
      unsubConfig()
      unsubSessions()
      unsubWidget()
      unsubLocal()
      unsubNav()
      window.clearInterval(timer)
    }
  }, [])

  const activeTheme = config?.appearance.themeMode ?? 'dark'

  useEffect(() => {
    document.documentElement.dataset.theme = activeTheme
    document.documentElement.classList.toggle('dark', activeTheme === 'dark')
  }, [activeTheme])

  const updateConfig = async (patch: Parameters<typeof window.jarvisAPI.config.update>[0]): Promise<void> => {
    const res = await window.jarvisAPI.config.update(patch)
    setConfig(res.config)
  }

  const handleToggleTheme = async (): Promise<void> => {
    if (!config) return
    await updateConfig({ appearance: { themeMode: activeTheme === 'dark' ? 'light' : 'dark' } })
  }

  const handleSetRoutingMode = async (mode: AiRoutingMode): Promise<void> => {
    await updateConfig({ aiRoutingMode: mode })
  }

  const handleSetLanguageMode = async (lang: LanguageMode): Promise<void> => {
    await updateConfig({ appearance: { languageMode: lang } })
  }

  const handleNewSession = async (): Promise<void> => {
    const next = await window.jarvisAPI.sessions.create('dashboard')
    setSessionsState(next)
    setTab('command')
  }

  const handleOpenSession = async (sessionId: string): Promise<void> => {
    const next = await window.jarvisAPI.sessions.setActive(sessionId)
    setSessionsState(next)
    setTab('command')
  }

  // Global Windows Studio Keyboard Shortcuts
  useEffect(() => {
    const tabByKey: Record<string, DashboardTab> = {
      '1': 'command',
      '2': 'models',
      '3': 'characters',
      '4': 'settings',
      '5': 'history',
      '6': 'appearance'
    }

    const onKeyDown = (e: KeyboardEvent): void => {
      const ctrl = e.ctrlKey || e.metaKey
      if (!ctrl) return

      const key = e.key.toLowerCase()
      if (key === 'k') {
        e.preventDefault()
        setPaletteOpen((v) => !v)
        return
      }
      if (key === 'n' && !e.shiftKey) {
        e.preventDefault()
        void handleNewSession()
        return
      }
      if (key === ',' && !e.shiftKey) {
        e.preventDefault()
        setTab('settings')
        return
      }
      if (!e.shiftKey && tabByKey[e.key]) {
        e.preventDefault()
        setTab(tabByKey[e.key])
        return
      }
      if (e.shiftKey && key === 't') {
        e.preventDefault()
        void handleToggleTheme()
        return
      }
      if (e.shiftKey && key === 'l' && config) {
        e.preventDefault()
        const next = LANG_ORDER[(LANG_ORDER.indexOf(config.appearance.languageMode) + 1) % LANG_ORDER.length]
        void handleSetLanguageMode(next)
        return
      }
      if (e.shiftKey && key === 'm' && config) {
        e.preventDefault()
        const next = MODE_ORDER[(MODE_ORDER.indexOf(config.aiRoutingMode) + 1) % MODE_ORDER.length]
        void handleSetRoutingMode(next)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const activeSession = useMemo(() => {
    if (!sessionsState.activeSessionId) return sessionsState.sessions[0] ?? null
    return sessionsState.sessions.find((s) => s.id === sessionsState.activeSessionId) ?? null
  }, [sessionsState])

  if (!config) {
    return (
      <div className="flex h-full items-center justify-center bg-[var(--app-bg)] text-xs font-mono text-[var(--app-text-secondary)]">
        Initializing WiggyAssi Studio…
      </div>
    )
  }

  const allCharacters = getAllCharacters(config.appearance.customCharacters)
  const activeCharacter = resolveCharacter(
    config.appearance.activeCharacter,
    config.appearance.customCharacters,
    config.appearance.characterVoiceOverrides
  )

  const navItems: Array<{
    id: DashboardTab
    label: string
    shortcut: string
    icon: React.ReactNode
  }> = [
    { id: 'command', label: 'Command Center', shortcut: 'Ctrl+1', icon: <Terminal className="h-4 w-4" /> },
    { id: 'models', label: 'Local AI & Models', shortcut: 'Ctrl+2', icon: <Cpu className="h-4 w-4" /> },
    { id: 'characters', label: 'Characters & Voices', shortcut: 'Ctrl+3', icon: <Users className="h-4 w-4" /> },
    { id: 'settings', label: 'Providers & Keys', shortcut: 'Ctrl+4', icon: <KeyRound className="h-4 w-4" /> },
    { id: 'history', label: 'History', shortcut: 'Ctrl+5', icon: <History className="h-4 w-4" /> },
    { id: 'appearance', label: 'Hotkeys & Layout', shortcut: 'Ctrl+6', icon: <SlidersHorizontal className="h-4 w-4" /> }
  ]

  const modeOptions: Array<{ id: AiRoutingMode; label: string; icon: React.ReactNode }> = [
    { id: 'hybrid', label: 'Hybrid', icon: <Zap className="h-3 w-3" /> },
    { id: 'local', label: 'Local', icon: <Cpu className="h-3 w-3" /> },
    { id: 'cloud', label: 'Cloud', icon: <Cloud className="h-3 w-3" /> }
  ]

  return (
    <div className="flex h-full flex-col bg-[var(--app-bg)] text-[var(--app-text)]">
      {/* Unified Studio Top Bar (Raycast x Linear x Ollama) */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[var(--app-border)] bg-[var(--app-sidebar)] px-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)]">
            <svg viewBox="0 0 32 32" className="h-4 w-4" aria-hidden="true">
              <path
                d="M7 11L11.5 22L16 14.5L20.5 22L25 11"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <span className="text-sm font-semibold tracking-tight text-[var(--app-text)]">
            WiggyAssi
          </span>

          {/* Hybrid / Local / Cloud Segmented Switcher */}
          <div className="hidden sm:inline-flex items-center rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] p-0.5">
            {modeOptions.map((opt) => {
              const active = config.aiRoutingMode === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void handleSetRoutingMode(opt.id)}
                  title={`${opt.label} Routing Mode (Ctrl+Shift+M)`}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
                    active
                      ? 'bg-[var(--app-primary-bg)] text-[var(--app-primary-fg)]'
                      : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                  }`}
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </button>
              )
            })}
          </div>

          {/* Language Selector Pill */}
          <div className="hidden md:flex items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2 py-1">
            <Languages className="h-3.5 w-3.5 text-[var(--app-text-secondary)]" />
            <select
              value={config.appearance.languageMode}
              onChange={(e) => void handleSetLanguageMode(e.target.value as LanguageMode)}
              title="Response & STT Language (Ctrl+Shift+L)"
              className="bg-transparent text-xs font-medium text-[var(--app-text)] outline-none cursor-pointer"
            >
              <option value="auto">Auto</option>
              <option value="te">తెలుగు</option>
              <option value="hi">हिन्दी</option>
              <option value="en">English</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Ctrl+K Command Palette Trigger */}
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            title="Command Palette (Ctrl+K)"
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1.5 text-xs text-[var(--app-text-secondary)] transition hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Commands</span>
            <kbd className="studio-kbd">Ctrl+K</kbd>
          </button>

          <div className="hidden xl:flex items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1">
            <Users className="h-3.5 w-3.5 text-[var(--app-text-secondary)]" />
            <select
              value={activeCharacter.id}
              onChange={(e) =>
                void updateConfig({ appearance: { activeCharacter: e.target.value } })
              }
              className="bg-transparent text-xs font-medium text-[var(--app-text)] outline-none cursor-pointer"
            >
              {allCharacters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => void handleToggleTheme()}
            title="Toggle Light / Dark Theme (Ctrl+Shift+T)"
            className="inline-flex items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] p-1.5 text-[var(--app-text)] transition hover:bg-[var(--app-surface-hover)]"
          >
            {activeTheme === 'dark' ? (
              <Sun className="h-3.5 w-3.5" />
            ) : (
              <Moon className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => window.jarvisAPI.widget.testDrop()}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition"
            style={{
              backgroundColor: 'var(--app-primary-bg)',
              color: 'var(--app-primary-fg)'
            }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Overlay</span>
          </button>
        </div>
      </header>

      {/* Main Split: Slim Studio Sidebar + Active View */}
      <div className="flex flex-1 overflow-hidden">
        <aside className="flex w-52 shrink-0 flex-col justify-between border-r border-[var(--app-border)] bg-[var(--app-sidebar)] p-2.5">
          <nav className="space-y-0.5">
            {navItems.map((item) => {
              const active = tab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`group flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition ${
                    active
                      ? 'border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-text)] shadow-sm'
                      : 'border border-transparent text-[var(--app-text-secondary)] hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <span className={active ? 'text-[var(--app-accent)]' : 'text-[var(--app-text-muted)]'}>
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </span>
                  <span className="hidden font-mono text-[9px] text-[var(--app-text-muted)] group-hover:inline">
                    {item.shortcut}
                  </span>
                </button>
              )
            })}
          </nav>

          {/* Compact Live Runtime Status Card */}
          <div className="space-y-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3 text-[11px] text-[var(--app-text-secondary)]">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5">
                <StatusOrb status={telemetry?.status ?? 'ready'} size="sm" />
                <span>Assistant</span>
              </span>
              <span className="font-mono text-[10px] capitalize text-[var(--app-text)]">
                {telemetry?.status ?? 'ready'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Whisper STT</span>
              <span
                className={`font-mono text-[10px] ${
                  localStatus?.whisper.modelReady ? 'text-emerald-400' : 'text-[var(--app-text-muted)]'
                }`}
              >
                {localStatus?.whisper.modelReady ? 'On-Device' : 'Cloud'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Local LLM</span>
              <span
                className={`font-mono text-[10px] ${
                  localStatus?.serverRunning || localStatus?.ollamaReachable
                    ? 'text-emerald-400'
                    : 'text-[var(--app-text-muted)]'
                }`}
              >
                {localStatus?.serverRunning
                  ? 'Running'
                  : localStatus?.ollamaReachable
                    ? 'Ollama'
                    : 'Standby'}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-[var(--app-border)] pt-1.5">
              <span>Summon</span>
              <kbd className="studio-kbd">{config.hotkeys.summonWidget}</kbd>
            </div>
          </div>
        </aside>

        <main className="flex-1 overflow-hidden bg-[var(--app-bg)]">
          {tab === 'command' && (
            <CommandCenterView
              config={config}
              session={activeSession}
              sessionsState={sessionsState}
              telemetry={telemetry}
              localStatus={localStatus}
              streaming={widgetState.streaming}
              onSelectSession={(id) => void handleOpenSession(id)}
              onConfigUpdated={setConfig}
              onOpenSettings={() => setTab('settings')}
              onOpenModels={() => setTab('models')}
              onOpenAppearance={() => setTab('appearance')}
            />
          )}
          {tab === 'models' && <LocalModelsView config={config} onSaved={setConfig} />}
          {tab === 'characters' && <CharactersView config={config} onSaved={setConfig} />}
          {tab === 'settings' && <SettingsView config={config} onSaved={setConfig} />}
          {tab === 'history' && (
            <HistoryView
              sessionsState={sessionsState}
              onOpenSession={(id) => void handleOpenSession(id)}
            />
          )}
          {tab === 'appearance' && (
            <AppearanceView
              config={config}
              widgetState={widgetState}
              onSaved={setConfig}
            />
          )}
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        config={config}
        onClose={() => setPaletteOpen(false)}
        onNavigate={setTab}
        onNewSession={() => void handleNewSession()}
        onSetRoutingMode={(m) => void handleSetRoutingMode(m)}
        onSetLanguageMode={(l) => void handleSetLanguageMode(l)}
        onSelectCharacter={(id) => void updateConfig({ appearance: { activeCharacter: id } })}
        onToggleTheme={() => void handleToggleTheme()}
        onToggleFocusSafe={() =>
          void updateConfig({
            appearance: { focusSafeOverlay: !config.appearance.focusSafeOverlay }
          })
        }
        onToggleContinuous={() =>
          void updateConfig({
            appearance: { continuousConversation: !config.appearance.continuousConversation }
          })
        }
      />
    </div>
  )
}
