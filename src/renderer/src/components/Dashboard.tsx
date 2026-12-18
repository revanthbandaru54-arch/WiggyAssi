import React, { useEffect, useMemo, useState } from 'react'
import {
  History,
  KeyRound,
  Moon,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Terminal,
  Users
} from 'lucide-react'
import { getAllCharacters, resolveCharacter } from '@shared/characters'
import {
  DashboardTab,
  PublicConfig,
  SessionsState,
  TelemetrySnapshot,
  WidgetRuntimeState
} from '@shared/types'
import { AppearanceView } from './AppearanceView'
import { CharactersView } from './CharactersView'
import { CommandCenterView } from './CommandCenterView'
import { HistoryView } from './HistoryView'
import { SettingsView } from './SettingsView'
import { StatusOrb } from './StatusOrb'

export const Dashboard: React.FC = () => {
  const [tab, setTab] = useState<DashboardTab>('command')
  const [config, setConfig] = useState<PublicConfig | null>(null)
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
      window.jarvisAPI.widget.getState()
    ]).then(([cfg, sess, tel, wState]) => {
      setConfig(cfg)
      setSessionsState(sess)
      setTelemetry(tel)
      setWidgetState(wState)
    })

    const unsubConfig = window.jarvisAPI.config.onUpdated((cfg) => setConfig(cfg))
    const unsubSessions = window.jarvisAPI.sessions.onUpdated((sess) => setSessionsState(sess))
    const unsubWidget = window.jarvisAPI.widget.onStateChange((state) => setWidgetState(state))
    const unsubNav = window.jarvisAPI.dashboard.onNavigate((nextTab) => setTab(nextTab))

    const timer = window.setInterval(() => {
      void window.jarvisAPI.telemetry.getSnapshot().then(setTelemetry)
    }, 2500)

    return () => {
      unsubConfig()
      unsubSessions()
      unsubWidget()
      unsubNav()
      window.clearInterval(timer)
    }
  }, [])

  const activeSession = useMemo(() => {
    if (!sessionsState.activeSessionId) return sessionsState.sessions[0] ?? null
    return (
      sessionsState.sessions.find((s) => s.id === sessionsState.activeSessionId) ?? null
    )
  }, [sessionsState])

  const activeTheme = config?.appearance.themeMode ?? 'dark'

  useEffect(() => {
    document.documentElement.dataset.theme = activeTheme
    document.documentElement.classList.toggle('dark', activeTheme === 'dark')
  }, [activeTheme])

  const handleToggleTheme = async (): Promise<void> => {
    if (!config) return
    const nextTheme = activeTheme === 'dark' ? 'light' : 'dark'
    const res = await window.jarvisAPI.config.update({
      appearance: { themeMode: nextTheme }
    })
    setConfig(res.config)
  }

  const handleOpenSession = async (sessionId: string): Promise<void> => {
    const next = await window.jarvisAPI.sessions.setActive(sessionId)
    setSessionsState(next)
    setTab('command')
  }

  if (!config) {
    return (
      <div className="flex h-full items-center justify-center bg-obsidian text-xs font-mono text-sky-300">
        Initializing JARVIS HUD…
      </div>
    )
  }

  const activeModel =
    config.activeProvider === 'gemini'
      ? config.gemini.customModel.trim() || config.gemini.model
      : config.activeProvider === 'ollama'
        ? config.ollama.model || 'ollama'
        : config.custom.model || 'custom'

  const allCharacters = getAllCharacters(config.appearance.customCharacters)
  const activeCharacter = resolveCharacter(
    config.appearance.activeCharacter,
    config.appearance.customCharacters,
    config.appearance.characterVoiceOverrides
  )

  const navItems: Array<{ id: DashboardTab; label: string; icon: React.ReactNode }> = [
    { id: 'command', label: 'Command Center', icon: <Terminal className="h-4 w-4" /> },
    { id: 'characters', label: 'Characters & Voices', icon: <Users className="h-4 w-4" /> },
    { id: 'settings', label: 'Providers & Keys', icon: <KeyRound className="h-4 w-4" /> },
    { id: 'history', label: 'History', icon: <History className="h-4 w-4" /> },
    {
      id: 'appearance',
      label: 'Hotkeys & Layout',
      icon: <SlidersHorizontal className="h-4 w-4" />
    }
  ]

  return (
    <div className="flex h-full flex-col bg-[var(--app-bg)] text-[var(--app-text)]">
      {/* Minimal Native Windows Utility Top Bar (Ollama / Wispr Flow aesthetic) */}
      <header className="flex h-12 items-center justify-between border-b border-[var(--app-border)] bg-[var(--app-sidebar)] px-4 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)]">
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
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold tracking-tight text-[var(--app-text)]">
              WiggyAssi
            </span>
            <span className="rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[var(--app-text-secondary)]">
              {config.activeProvider}
            </span>
            <span className="hidden sm:inline font-mono text-[11px] text-[var(--app-text-muted)]">
              {activeModel}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden md:flex items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1">
            <Users className="h-3.5 w-3.5 text-[var(--app-text-secondary)]" />
            <select
              value={activeCharacter.id}
              onChange={(e) =>
                void window.jarvisAPI.config
                  .update({ appearance: { activeCharacter: e.target.value } })
                  .then((res) => setConfig(res.config))
              }
              title="Switch active 3D companion & voice"
              className="bg-transparent text-xs font-medium text-[var(--app-text)] outline-none cursor-pointer"
            >
              {allCharacters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="hidden lg:flex items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1 font-mono text-[11px] text-[var(--app-text-secondary)]">
            <StatusOrb status={telemetry?.status ?? 'ready'} size="sm" />
            <span className="capitalize">{telemetry?.status ?? 'ready'}</span>
            {telemetry?.lastLatencyMs !== null && telemetry?.lastLatencyMs !== undefined && (
              <span>· {telemetry.lastLatencyMs}ms</span>
            )}
          </div>

          {/* 1-Click Light / Dark Mode Switch */}
          <button
            type="button"
            onClick={() => void handleToggleTheme()}
            title={`Switch to ${activeTheme === 'dark' ? 'Light' : 'Dark'} Mode`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--app-text)] transition hover:bg-[var(--app-surface-hover)]"
          >
            {activeTheme === 'dark' ? (
              <>
                <Sun className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Dark</span>
              </>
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
            <span>Open Overlay</span>
          </button>
        </div>
      </header>

      {/* Main Split: Clean Slim Left Sidebar + Content */}
      <div className="flex flex-1 overflow-hidden">
        <aside className="flex w-48 flex-col justify-between border-r border-[var(--app-border)] bg-[var(--app-sidebar)] p-2.5 shrink-0">
          <nav className="space-y-0.5">
            {navItems.map((item) => {
              const active = tab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition ${
                    active
                      ? 'bg-[var(--app-surface)] text-[var(--app-text)] shadow-sm border border-[var(--app-border)]'
                      : 'border border-transparent text-[var(--app-text-secondary)] hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]'
                  }`}
                >
                  <span
                    className={
                      active ? 'text-[var(--app-text)]' : 'text-[var(--app-text-muted)]'
                    }
                  >
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              )
            })}
          </nav>

          <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3 text-[11px] text-[var(--app-text-secondary)] space-y-1.5">
            <div className="flex items-center justify-between">
              <span>Shortcut</span>
              <kbd className="rounded border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--app-text)]">
                {config.hotkeys.summonWidget}
              </kbd>
            </div>
            <div className="flex items-center justify-between">
              <span>Position</span>
              <span className="font-mono text-[var(--app-text)]">
                {widgetState.locked ? 'Locked' : 'Unlocked'}
              </span>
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
              streaming={widgetState.streaming}
              onSelectSession={(id) => void handleOpenSession(id)}
              onOpenSettings={() => setTab('settings')}
            />
          )}
          {tab === 'characters' && (
            <CharactersView config={config} onSaved={setConfig} />
          )}
          {tab === 'settings' && (
            <SettingsView config={config} onSaved={setConfig} />
          )}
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
    </div>
  )
}
