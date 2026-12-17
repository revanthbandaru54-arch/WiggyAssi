import React, { useEffect, useMemo, useState } from 'react'
import {
  History,
  KeyRound,
  SlidersHorizontal,
  Sparkles,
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
    <div className="flex h-full flex-col bg-obsidian text-slate-100">
      {/* Top HUD Status Bar */}
      <header className="flex h-13 items-center justify-between border-b border-sky-400/15 bg-[#0B1019] px-5 py-2.5 shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-400/35 bg-[#080B12] shadow-[0_0_16px_rgba(56,189,248,0.18)]">
            <svg viewBox="0 0 32 32" className="h-5 w-5" aria-hidden="true">
              <rect
                x="2"
                y="2"
                width="28"
                height="28"
                rx="7"
                fill="#080B12"
                stroke="#38BDF8"
                strokeWidth="1.5"
                strokeOpacity="0.55"
              />
              <circle cx="16" cy="5.5" r="1.6" fill="#F43F5E" />
              <path
                d="M8.5 11.5L12.2 21.5L16 14.8L19.8 21.5L23.5 11.5"
                fill="none"
                stroke="#E0F2FE"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="12.2" cy="21.5" r="1.5" fill="#38BDF8" />
              <circle cx="19.8" cy="21.5" r="1.5" fill="#38BDF8" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold tracking-[0.16em] text-sky-200 uppercase">
                WiggyAssi
              </span>
              <span className="rounded border border-sky-400/25 bg-sky-400/10 px-2 py-0.5 font-mono text-[10px] font-medium uppercase text-sky-300">
                {config.activeProvider}
              </span>
              <span className="font-mono text-xs text-slate-300">{activeModel}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden md:flex items-center gap-2 rounded-lg border border-sky-400/20 bg-[#080B12] px-2.5 py-1">
            <Users className="h-3.5 w-3.5 text-sky-400" />
            <select
              value={activeCharacter.id}
              onChange={(e) =>
                void window.jarvisAPI.config
                  .update({ appearance: { activeCharacter: e.target.value } })
                  .then((res) => setConfig(res.config))
              }
              title="Quick-switch active 3D character & voice"
              className="bg-transparent text-xs font-medium text-slate-200 outline-none cursor-pointer"
            >
              {allCharacters.map((c) => (
                <option key={c.id} value={c.id} className="bg-[#0B1019] text-slate-100">
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="hidden sm:flex items-center gap-2 rounded-lg border border-sky-400/15 bg-[#080B12] px-3 py-1 font-mono text-[11px] text-slate-400">
            <StatusOrb status={telemetry?.status ?? 'ready'} size="sm" />
            <span className="uppercase">{telemetry?.status ?? 'ready'}</span>
            {telemetry?.lastLatencyMs !== null && telemetry?.lastLatencyMs !== undefined && (
              <span className="text-sky-300">· {telemetry.lastLatencyMs}ms</span>
            )}
          </div>

          <button
            type="button"
            onClick={() => window.jarvisAPI.widget.testDrop()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/30 bg-sky-400/15 px-3 py-1.5 text-xs font-medium text-sky-200 transition hover:bg-sky-400/25"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Test Widget Drop</span>
          </button>
        </div>
      </header>

      {/* Main Split: Slim Left Sidebar + Content */}
      <div className="flex flex-1 overflow-hidden">
        <aside className="flex w-52 flex-col justify-between border-r border-sky-400/15 bg-[#0A0E17] p-3 shrink-0">
          <nav className="space-y-1">
            {navItems.map((item) => {
              const active = tab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium transition ${
                    active
                      ? 'border border-sky-400/30 bg-sky-400/15 text-sky-100'
                      : 'border border-transparent text-slate-400 hover:bg-sky-400/5 hover:text-slate-200'
                  }`}
                >
                  <span className={active ? 'text-sky-300' : 'text-slate-500'}>
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              )
            })}
          </nav>

          <div className="rounded-xl border border-sky-400/10 bg-[#0F141F]/80 p-3 text-[11px] text-slate-400 space-y-1">
            <div className="flex items-center justify-between">
              <span>Summon Widget</span>
              <kbd className="rounded border border-sky-400/25 bg-[#080B12] px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                {config.hotkeys.summonWidget}
              </kbd>
            </div>
            <div className="flex items-center justify-between">
              <span>Position</span>
              <span className="font-mono text-slate-300">
                {widgetState.locked ? 'Locked' : 'Unlocked'}
              </span>
            </div>
          </div>
        </aside>

        <main className="flex-1 overflow-hidden bg-obsidian">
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
