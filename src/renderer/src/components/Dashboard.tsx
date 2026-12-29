import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Cloud,
  Cpu,
  Languages,
  Minus,
  Moon,
  Search,
  Sparkles,
  Square,
  Sun,
  Wand2,
  X,
  Zap
} from 'lucide-react'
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
import { PerformanceView } from './PerformanceView'
import { SettingsView } from './SettingsView'

const LANG_ORDER: LanguageMode[] = ['auto', 'te', 'hi', 'en']
const MODE_ORDER: AiRoutingMode[] = ['hybrid', 'local', 'cloud']

type PrimaryGroup = 'performance' | 'command' | 'models' | 'characters' | 'settings'

function groupForTab(tab: DashboardTab): PrimaryGroup {
  if (tab === 'performance' || tab === 'history') return 'performance'
  if (tab === 'command') return 'command'
  if (tab === 'models') return 'models'
  if (tab === 'characters') return 'characters'
  return 'settings'
}

export const Dashboard: React.FC = () => {
  const [navHistory, setNavHistory] = useState<DashboardTab[]>(['performance'])
  const [navIndex, setNavIndex] = useState(0)
  const tab = navHistory[navIndex] ?? 'performance'

  const navigateTo = useCallback(
    (nextTab: DashboardTab) => {
      setNavHistory((prev) => {
        const current = prev[navIndex]
        if (current === nextTab) return prev
        const sliced = prev.slice(0, navIndex + 1)
        const updated = [...sliced, nextTab].slice(-20)
        setNavIndex(updated.length - 1)
        return updated
      })
    },
    [navIndex]
  )

  const goBack = (): void => {
    setNavIndex((i) => Math.max(0, i - 1))
  }

  const goForward = (): void => {
    setNavIndex((i) => Math.min(navHistory.length - 1, i + 1))
  }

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
    const unsubNav = window.jarvisAPI.dashboard.onNavigate((nextTab) => navigateTo(nextTab))

    // 1.5s live tick so Adrenalin radial dials and area sparklines stay fluid
    const timer = window.setInterval(() => {
      void window.jarvisAPI.telemetry.getSnapshot().then(setTelemetry)
    }, 1500)

    return () => {
      unsubConfig()
      unsubSessions()
      unsubWidget()
      unsubLocal()
      unsubNav()
      window.clearInterval(timer)
    }
  }, [navigateTo])

  const activeTheme = config?.appearance.themeMode ?? 'dark'

  useEffect(() => {
    document.documentElement.dataset.theme = activeTheme
    document.documentElement.classList.toggle('dark', activeTheme === 'dark')
  }, [activeTheme])

  const updateConfig = async (
    patch: Parameters<typeof window.jarvisAPI.config.update>[0]
  ): Promise<void> => {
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
    navigateTo('command')
  }

  const handleOpenSession = async (sessionId: string): Promise<void> => {
    const next = await window.jarvisAPI.sessions.setActive(sessionId)
    setSessionsState(next)
    navigateTo('command')
  }

  // Global Windows Studio Keyboard Shortcuts
  useEffect(() => {
    const tabByKey: Record<string, DashboardTab> = {
      '0': 'performance',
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
        navigateTo('settings')
        return
      }
      if (!e.shiftKey && tabByKey[e.key]) {
        e.preventDefault()
        navigateTo(tabByKey[e.key])
        return
      }
      if (e.shiftKey && key === 't') {
        e.preventDefault()
        void handleToggleTheme()
        return
      }
      if (e.shiftKey && key === 'l' && config) {
        e.preventDefault()
        const next =
          LANG_ORDER[(LANG_ORDER.indexOf(config.appearance.languageMode) + 1) % LANG_ORDER.length]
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

  const activeGroup = groupForTab(tab)
  const primaryTabs: Array<{ id: PrimaryGroup; label: string; target: DashboardTab }> = [
    { id: 'performance', label: 'Overview', target: 'performance' },
    { id: 'command', label: 'Command Center', target: 'command' },
    { id: 'models', label: 'Local AI', target: 'models' },
    { id: 'characters', label: 'Characters', target: 'characters' },
    { id: 'settings', label: 'Settings', target: 'settings' }
  ]

  const modeOptions: Array<{ id: AiRoutingMode; label: string; icon: React.ReactNode }> = [
    { id: 'hybrid', label: 'Hybrid', icon: <Zap className="h-3 w-3" /> },
    { id: 'local', label: 'Local', icon: <Cpu className="h-3 w-3" /> },
    { id: 'cloud', label: 'Cloud', icon: <Cloud className="h-3 w-3" /> }
  ]

  return (
    <div className="flex h-full flex-col bg-[var(--app-bg)] text-[var(--app-text)]">
      {/* Row 0: Slim Frameless Title Bar */}
      <div className="titlebar-drag flex h-7 shrink-0 items-center justify-between border-b border-[var(--app-border)] bg-[var(--app-titlebar)] pl-3">
        <div className="flex items-center gap-2 text-[11px] font-medium tracking-wide text-[var(--app-text-secondary)]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#F43F5E] shadow-[0_0_6px_rgba(244,63,94,0.85)]" />
          <span>WiggyAssi Studio</span>
        </div>

        <div className="titlebar-no-drag flex h-full items-center">
          <button
            type="button"
            onClick={() => void window.jarvisAPI.setup.openWizard()}
            title="Open Interactive Setup Studio"
            className="flex h-full w-8 items-center justify-center text-[var(--app-text-muted)] transition hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]"
          >
            <Wand2 className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => void handleToggleTheme()}
            title="Toggle Light / Dark Theme (Ctrl+Shift+T)"
            className="flex h-full w-8 items-center justify-center text-[var(--app-text-muted)] transition hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]"
          >
            {activeTheme === 'dark' ? (
              <Sun className="h-3 w-3" />
            ) : (
              <Moon className="h-3 w-3" />
            )}
          </button>
          <button
            type="button"
            onClick={() => window.jarvisAPI.dashboard.windowControl('minimize')}
            title="Minimize"
            className="flex h-full w-9 items-center justify-center text-[var(--app-text-muted)] transition hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => window.jarvisAPI.dashboard.windowControl('maximize')}
            title="Maximize / Restore"
            className="flex h-full w-9 items-center justify-center text-[var(--app-text-muted)] transition hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]"
          >
            <Square className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => window.jarvisAPI.dashboard.windowControl('close')}
            title="Close to Tray"
            className="flex h-full w-10 items-center justify-center text-[var(--app-text-muted)] transition hover:bg-[#E11D48] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Row 1: Primary AMD-Adrenalin Horizontal Navigation Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-[var(--app-border)] bg-[var(--app-sidebar)] px-4">
        <div className="flex h-full items-center gap-3 min-w-0">
          {/* Crimson WiggyAssi Brand Tile */}
          <button
            type="button"
            onClick={() => navigateTo('performance')}
            title="WiggyAssi Studio"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] bg-[#E11D48] text-white shadow-sm transition hover:brightness-110"
          >
            <svg viewBox="0 0 32 32" className="h-4.5 w-4.5" aria-hidden="true">
              <path
                d="M6.5 10.5L11.2 22L16 14L20.8 22L25.5 10.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>

          {/* Back / Forward Navigation Arrows */}
          <div className="hidden sm:flex items-center gap-0.5 text-[var(--app-text-muted)]">
            <button
              type="button"
              onClick={goBack}
              disabled={navIndex <= 0}
              title="Back"
              className="rounded p-1 transition hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)] disabled:opacity-30"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={goForward}
              disabled={navIndex >= navHistory.length - 1}
              title="Forward"
              className="rounded p-1 transition hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)] disabled:opacity-30"
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Primary Horizontal Tabs with Crimson Underline */}
          <nav className="flex h-full items-center gap-1 overflow-x-auto">
            {primaryTabs.map((item) => {
              const active = activeGroup === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.target)}
                  className={`relative flex h-full shrink-0 items-center px-3.5 text-[13.5px] font-medium transition whitespace-nowrap border-b-2 ${
                    active
                      ? 'border-[#F43F5E] text-[var(--app-text)] shadow-[inset_0_-6px_12px_-8px_rgba(244,63,94,0.6)]'
                      : 'border-transparent text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                  }`}
                >
                  {item.label}
                </button>
              )
            })}
          </nav>
        </div>

        {/* Right Global Search & Utility Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            title="Command Palette (Ctrl+K)"
            className="hidden md:flex w-44 items-center justify-between gap-2 rounded-[4px] border border-[var(--app-border-strong)] bg-[var(--app-surface-subtle)] px-2.5 py-1 text-[11px] text-[var(--app-text-muted)] transition hover:border-[#E11D48]/60 hover:text-[var(--app-text)]"
          >
            <span>Search</span>
            <Search className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => window.jarvisAPI.widget.testDrop()}
            className="adrenalin-btn-primary inline-flex items-center gap-1.5 rounded-[6px] px-3.5 py-1.5 text-[12px] font-semibold"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Summon</span>
          </button>
        </div>
      </header>

      {/* Row 2: Contextual Sub-Navigation Bar + Live Status Pills */}
      <div className="flex h-10 shrink-0 items-center justify-between gap-3 border-b border-[var(--app-border)] bg-[var(--app-bg)] px-4">
        <div className="flex h-full items-center gap-4 overflow-x-auto">
          {activeGroup === 'performance' && (
            <>
              <button
                type="button"
                onClick={() => navigateTo('performance')}
                className={`flex h-full items-center border-b-2 text-[12.5px] font-medium transition ${
                  tab === 'performance'
                    ? 'border-[#F43F5E] text-[var(--app-text)]'
                    : 'border-transparent text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
                }`}
              >
                Overview
              </button>
              <button
                type="button"
                onClick={() => navigateTo('command')}
                className="flex h-full items-center border-b-2 border-transparent text-[12.5px] font-medium text-[var(--app-text-muted)] transition hover:text-[var(--app-text)]"
              >
                Command Chat
              </button>
              <button
                type="button"
                onClick={() => navigateTo('history')}
                className={`flex h-full items-center border-b-2 text-[12.5px] font-medium transition ${
                  tab === 'history'
                    ? 'border-[#F43F5E] text-[var(--app-text)]'
                    : 'border-transparent text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
                }`}
              >
                History
              </button>
            </>
          )}

          {activeGroup === 'command' && (
            <>
              <button
                type="button"
                onClick={() => navigateTo('command')}
                className="flex h-full items-center border-b-2 border-[#F43F5E] text-[12.5px] font-medium text-[var(--app-text)]"
              >
                Command Chat
              </button>
              <button
                type="button"
                onClick={() => navigateTo('performance')}
                className="flex h-full items-center border-b-2 border-transparent text-[12.5px] font-medium text-[var(--app-text-muted)] transition hover:text-[var(--app-text)]"
              >
                Overview &amp; Telemetry
              </button>
              <button
                type="button"
                onClick={() => navigateTo('history')}
                className="flex h-full items-center border-b-2 border-transparent text-[12.5px] font-medium text-[var(--app-text-muted)] transition hover:text-[var(--app-text)]"
              >
                History
              </button>
            </>
          )}

          {activeGroup === 'models' && (
            <span className="flex h-full items-center border-b-2 border-[#E11D48] text-[12px] font-medium text-[var(--app-text)]">
              Local AI &amp; Whisper Models
            </span>
          )}

          {activeGroup === 'characters' && (
            <span className="flex h-full items-center border-b-2 border-[#E11D48] text-[12px] font-medium text-[var(--app-text)]">
              3D Companions &amp; Neural Voices
            </span>
          )}

          {activeGroup === 'settings' && (
            <>
              <button
                type="button"
                onClick={() => navigateTo('settings')}
                className={`flex h-full items-center border-b-2 text-[12px] font-medium transition ${
                  tab === 'settings'
                    ? 'border-[#E11D48] text-[var(--app-text)]'
                    : 'border-transparent text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
                }`}
              >
                Providers &amp; Keys
              </button>
              <button
                type="button"
                onClick={() => navigateTo('appearance')}
                className={`flex h-full items-center border-b-2 text-[12px] font-medium transition ${
                  tab === 'appearance'
                    ? 'border-[#E11D48] text-[var(--app-text)]'
                    : 'border-transparent text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
                }`}
              >
                Hotkeys &amp; Layout
              </button>
              <button
                type="button"
                onClick={() => void window.jarvisAPI.setup.openWizard()}
                className="flex h-full items-center border-b-2 border-transparent text-[12px] font-medium text-[var(--app-text-muted)] transition hover:text-[var(--app-text)]"
              >
                Setup Wizard
              </button>
            </>
          )}
        </div>

        {/* Right Live Mode & Runtime Indicators */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:inline-flex items-center rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface)] p-0.5">
            {modeOptions.map((opt) => {
              const active = config.aiRoutingMode === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void handleSetRoutingMode(opt.id)}
                  title={`${opt.label} Routing Mode (Ctrl+Shift+M)`}
                  className={`inline-flex items-center gap-1 rounded-[3px] px-2 py-0.5 text-[10.5px] font-medium transition ${
                    active
                      ? 'bg-[#E11D48] text-white'
                      : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                  }`}
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </button>
              )
            })}
          </div>

          <div className="hidden md:flex items-center gap-1 rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface)] px-2 py-0.5">
            <Languages className="h-3 w-3 text-[var(--app-text-muted)]" />
            <select
              value={config.appearance.languageMode}
              onChange={(e) => void handleSetLanguageMode(e.target.value as LanguageMode)}
              title="Response & STT Language (Ctrl+Shift+L)"
              className="bg-transparent text-[11px] font-medium text-[var(--app-text)] outline-none cursor-pointer"
            >
              <option value="auto">Auto</option>
              <option value="te">తెలుగు</option>
              <option value="hi">हिन्दी</option>
              <option value="en">English</option>
            </select>
          </div>

          <span className="hidden lg:inline-flex items-center gap-1.5 font-mono text-[10px] text-[var(--app-text-muted)]">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                localStatus?.whisper.modelReady ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            {localStatus?.whisper.modelReady ? 'Whisper Ready' : 'Whisper Online'}
          </span>

          <kbd className="hidden xl:inline-flex studio-kbd">{config.hotkeys.summonWidget}</kbd>
        </div>
      </div>

      {/* Main Content Stage */}
      <main className="flex-1 overflow-hidden bg-[var(--app-bg)]">
        {tab === 'performance' && (
          <PerformanceView
            config={config}
            telemetry={telemetry}
            localStatus={localStatus}
            widgetState={widgetState}
            onConfigUpdated={setConfig}
            onOpenCommandChat={() => navigateTo('command')}
            onOpenCharacters={() => navigateTo('characters')}
            onOpenSetup={() => void window.jarvisAPI.setup.openWizard()}
          />
        )}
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
            onOpenSettings={() => navigateTo('settings')}
            onOpenModels={() => navigateTo('models')}
            onOpenAppearance={() => navigateTo('appearance')}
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

      <CommandPalette
        open={paletteOpen}
        config={config}
        onClose={() => setPaletteOpen(false)}
        onNavigate={navigateTo}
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
