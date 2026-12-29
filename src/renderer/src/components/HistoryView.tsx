import React, { useMemo, useState } from 'react'
import {
  ArrowUpRight,
  Check,
  Clock,
  Edit3,
  MessageSquare,
  Pin,
  Search,
  Trash2,
  X
} from 'lucide-react'
import { SessionsState } from '@shared/types'

interface HistoryViewProps {
  sessionsState: SessionsState
  onOpenSession: (sessionId: string) => void
}

type SessionFilter = 'all' | 'pinned' | 'widget' | 'dashboard'

export const HistoryView: React.FC<HistoryViewProps> = ({
  sessionsState,
  onOpenSession
}) => {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<SessionFilter>('all')
  const [confirmClear, setConfirmClear] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftTitle, setDraftTitle] = useState('')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return sessionsState.sessions.filter((s) => {
      if (filter === 'pinned' && !s.pinned) return false
      if (filter === 'widget') {
        const isWidget =
          s.origin === 'widget' || s.messages.some((m) => m.source === 'widget')
        if (!isWidget) return false
      }
      if (filter === 'dashboard') {
        const isDash =
          s.origin === 'dashboard' || s.messages.some((m) => m.source === 'dashboard')
        if (!isDash) return false
      }
      if (!q) return true
      return (
        s.title.toLowerCase().includes(q) ||
        s.messages.some((m) => m.content.toLowerCase().includes(q))
      )
    })
  }, [sessionsState.sessions, query, filter])

  const handleClearAll = async (): Promise<void> => {
    if (!confirmClear) {
      setConfirmClear(true)
      setTimeout(() => setConfirmClear(false), 3000)
      return
    }
    setConfirmClear(false)
    await window.jarvisAPI.sessions.clearAll()
  }

  const startRename = (id: string, currentTitle: string): void => {
    setEditingId(id)
    setDraftTitle(currentTitle)
  }

  const commitRename = async (id: string): Promise<void> => {
    const clean = draftTitle.trim()
    setEditingId(null)
    if (!clean) return
    await window.jarvisAPI.sessions.updateMeta(id, { title: clean })
  }

  return (
    <div className="adrenalin-canvas flex h-full flex-col gap-4 overflow-hidden p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">
            Session Organizer &amp; History
          </h2>
          <p className="text-xs text-slate-400">
            Every widget activation groups its queries into one session. Rename, pin, filter, or
            reopen any session in Command Center.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleClearAll()}
          disabled={sessionsState.sessions.length === 0}
          className={`inline-flex items-center gap-1.5 rounded-[4px] border px-3 py-1.5 text-xs transition disabled:opacity-40 ${
            confirmClear
              ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
              : 'border-[var(--app-border)] bg-[var(--app-surface)] text-slate-300 hover:border-rose-400/40 hover:text-rose-200'
          }`}
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>{confirmClear ? 'Click again to confirm Clear All' : 'Clear All'}</span>
        </button>
      </div>

      {/* Search + Gemini-Style Filter Pills */}
      <div className="flex flex-wrap items-center gap-3 shrink-0">
        <div className="flex min-w-[260px] flex-1 items-center gap-2 rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface)] px-3.5 py-2 focus-within:border-[#E11D48]/65">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search across session titles, queries, and answers…"
            className="w-full bg-transparent text-xs text-slate-100 placeholder-slate-500 outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface)] p-1">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'pinned', label: 'Pinned' },
              { id: 'widget', label: 'Widget Runs' },
              { id: 'dashboard', label: 'Dashboard' }
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilter(pill.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                filter === pill.id
                  ? 'bg-[#E11D48]/18 text-[#FECDD3]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* Session List */}
      <div className="flex-1 space-y-2.5 overflow-y-auto pr-1">
        {filtered.length === 0 ? (
          <div className="adrenalin-card flex h-56 flex-col items-center justify-center rounded-[6px] text-center">
            <MessageSquare className="mb-2 h-6 w-6 text-slate-500" />
            <div className="text-sm text-slate-300">
              {query.trim() || filter !== 'all'
                ? 'No matching sessions found'
                : 'No conversation history yet'}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Each time you summon the widget and ask questions, they save together as one clean
              session here.
            </div>
          </div>
        ) : (
          filtered.map((session) => {
            const isActive = session.id === sessionsState.activeSessionId
            const userQueries = session.messages.filter((m) => m.role === 'user')
            const isEditing = editingId === session.id

            return (
              <div
                key={session.id}
                className={`adrenalin-card flex items-start justify-between gap-4 rounded-[4px] px-4 py-3 transition ${
                  isActive ? 'border-[#E11D48]/55 bg-[#121A29]' : 'hover:border-[var(--app-border-strong)]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  {isEditing ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        autoFocus
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void commitRename(session.id)
                          if (e.key === 'Escape') setEditingId(null)
                        }}
                        className="w-full max-w-md rounded-lg border border-[#E11D48]/55 bg-[var(--app-surface-subtle)] px-2.5 py-1 text-xs text-slate-100 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void commitRename(session.id)}
                        className="rounded-lg bg-[#E11D48]/18 p-1 text-[#FECDD3] hover:bg-[#E11D48]/28"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-lg p-1 text-slate-400 hover:text-slate-200"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenSession(session.id)}
                      className="flex flex-wrap items-center gap-2 text-left"
                    >
                      {session.pinned && (
                        <Pin className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                      )}
                      <span className="truncate text-sm font-medium text-slate-100 hover:text-[#FECDD3]">
                        {session.title}
                      </span>
                      {isActive && (
                        <span className="rounded bg-[#E11D48]/14 px-1.5 py-0.5 text-[10px] font-medium text-[#FB7185]">
                          Active
                        </span>
                      )}
                      {session.origin && (
                        <span className="rounded border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-400">
                          {session.origin}
                        </span>
                      )}
                    </button>
                  )}

                  {/* Show queries asked inside this session */}
                  {userQueries.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {userQueries.slice(0, 4).map((q, idx) => (
                        <span
                          key={q.id}
                          className="max-w-[260px] truncate rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-2 py-0.5 text-[11px] text-slate-300"
                        >
                          Q{idx + 1}: {q.content}
                        </span>
                      ))}
                      {userQueries.length > 4 && (
                        <span className="px-1.5 py-0.5 text-[11px] text-slate-500">
                          +{userQueries.length - 4} more
                        </span>
                      )}
                    </div>
                  )}

                  <div className="mt-2 flex items-center gap-3 font-mono text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {new Date(session.updatedAt).toLocaleString()}
                    </span>
                    <span>
                      {userQueries.length}{' '}
                      {userQueries.length === 1 ? 'query' : 'queries'} ·{' '}
                      {session.messages.length} msgs
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      void window.jarvisAPI.sessions.updateMeta(session.id, {
                        pinned: !session.pinned
                      })
                    }
                    title={session.pinned ? 'Unpin session' : 'Pin session'}
                    className={`rounded-lg p-1.5 transition ${
                      session.pinned
                        ? 'bg-amber-400/15 text-amber-300'
                        : 'text-slate-400 hover:bg-[#E11D48]/10 hover:text-amber-300'
                    }`}
                  >
                    <Pin className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => startRename(session.id, session.title)}
                    title="Rename session"
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-[#E11D48]/10 hover:text-[#FB7185]"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenSession(session.id)}
                    title="Open in Command Center"
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--app-border)] bg-[#E11D48]/10 px-2.5 py-1.5 text-xs text-[#FECDD3] transition hover:bg-[#E11D48]/18"
                  >
                    <span>Open</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void window.jarvisAPI.sessions.delete(session.id)}
                    title="Delete session"
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
