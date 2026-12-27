import fs from 'fs'
import path from 'path'
import { randomUUID } from 'crypto'
import { app } from 'electron'
import { ChatMessage, ChatSession, MessageSource, SessionsState } from '@shared/types'

function deriveTitle(prompt: string): string {
  const cleaned = prompt.replace(/\s+/g, ' ').trim()
  if (!cleaned) return 'New Session'
  return cleaned.length > 48 ? `${cleaned.slice(0, 48)}…` : cleaned
}

export class SessionStore {
  private readonly filePath: string
  private state: SessionsState

  constructor() {
    this.filePath = path.join(app.getPath('userData'), 'sessions.json')
    this.state = this.load()
  }

  public getState(): SessionsState {
    return structuredClone(this.state)
  }

  public getSession(id: string): ChatSession | undefined {
    return this.state.sessions.find((s) => s.id === id)
  }

  public getActiveSession(): ChatSession | undefined {
    if (!this.state.activeSessionId) return undefined
    return this.getSession(this.state.activeSessionId)
  }

  public ensureActiveSession(origin?: MessageSource): ChatSession {
    const existing = this.getActiveSession()
    if (existing) return existing
    return this.createSessionInternal(origin)
  }

  public createNewSessionDirect(origin?: MessageSource): ChatSession {
    const created = this.createSessionInternal(origin)
    this.save()
    return created
  }

  public createSession(origin?: MessageSource): SessionsState {
    this.createSessionInternal(origin)
    this.save()
    return this.getState()
  }

  public updateSessionMeta(
    sessionId: string,
    patch: { title?: string; pinned?: boolean }
  ): SessionsState {
    const session = this.state.sessions.find((s) => s.id === sessionId)
    if (!session) return this.getState()

    if (typeof patch.title === 'string' && patch.title.trim()) {
      session.title = patch.title.trim()
    }
    if (typeof patch.pinned === 'boolean') {
      session.pinned = patch.pinned
    }
    this.sortSessions()
    this.save()
    return this.getState()
  }

  public setActiveSession(sessionId: string): SessionsState {
    if (this.state.sessions.some((s) => s.id === sessionId)) {
      this.state.activeSessionId = sessionId
      this.save()
    }
    return this.getState()
  }

  public appendMessage(sessionId: string, message: ChatMessage): SessionsState {
    const session = this.state.sessions.find((s) => s.id === sessionId)
    if (!session) return this.getState()

    if (
      session.messages.length === 0 &&
      message.role === 'user' &&
      session.title === 'New Session'
    ) {
      session.title = deriveTitle(message.content)
    }

    session.messages.push(message)
    session.updatedAt = Date.now()
    this.sortSessions()
    this.save()
    return this.getState()
  }

  public updateMessage(
    sessionId: string,
    messageId: string,
    patch: Partial<
      Pick<
        ChatMessage,
        'content' | 'latencyMs' | 'error' | 'routeUsed' | 'model' | 'provider' | 'detectedLanguage'
      >
    >
  ): void {
    const session = this.state.sessions.find((s) => s.id === sessionId)
    if (!session) return
    const msg = session.messages.find((m) => m.id === messageId)
    if (!msg) return

    if (typeof patch.content === 'string') msg.content = patch.content
    if (typeof patch.latencyMs === 'number') msg.latencyMs = patch.latencyMs
    if (typeof patch.error === 'string') msg.error = patch.error
    if (patch.routeUsed) msg.routeUsed = patch.routeUsed
    if (typeof patch.model === 'string') msg.model = patch.model
    if (patch.provider) msg.provider = patch.provider
    if (patch.detectedLanguage) msg.detectedLanguage = patch.detectedLanguage
    session.updatedAt = Date.now()
  }

  public commit(): SessionsState {
    this.sortSessions()
    this.save()
    return this.getState()
  }

  public deleteSession(sessionId: string): SessionsState {
    this.state.sessions = this.state.sessions.filter((s) => s.id !== sessionId)
    if (this.state.activeSessionId === sessionId) {
      this.state.activeSessionId = this.state.sessions[0]?.id ?? null
    }
    this.save()
    return this.getState()
  }

  public clearAllSessions(): SessionsState {
    this.state = { activeSessionId: null, sessions: [] }
    this.save()
    return this.getState()
  }

  public getTotalMessageCount(): number {
    return this.state.sessions.reduce((sum, s) => sum + s.messages.length, 0)
  }

  private createSessionInternal(origin?: MessageSource): ChatSession {
    const now = Date.now()
    const session: ChatSession = {
      id: randomUUID(),
      title: 'New Session',
      createdAt: now,
      updatedAt: now,
      pinned: false,
      origin,
      messages: []
    }
    this.state.sessions.unshift(session)
    this.state.activeSessionId = session.id
    return session
  }

  private sortSessions(): void {
    this.state.sessions.sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) {
        return a.pinned ? -1 : 1
      }
      return b.updatedAt - a.updatedAt
    })
  }

  private load(): SessionsState {
    try {
      if (!fs.existsSync(this.filePath)) {
        return { activeSessionId: null, sessions: [] }
      }
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as SessionsState
      if (!Array.isArray(parsed.sessions)) {
        return { activeSessionId: null, sessions: [] }
      }
      return {
        activeSessionId: parsed.activeSessionId ?? parsed.sessions[0]?.id ?? null,
        sessions: parsed.sessions
      }
    } catch {
      return { activeSessionId: null, sessions: [] }
    }
  }

  private save(): void {
    const dir = path.dirname(this.filePath)
    fs.mkdirSync(dir, { recursive: true })
    const tmpPath = `${this.filePath}.tmp`
    fs.writeFileSync(tmpPath, JSON.stringify(this.state, null, 2), 'utf-8')
    fs.renameSync(tmpPath, this.filePath)
  }
}
