import path from 'path'
import { app, BrowserWindow, globalShortcut, screen } from 'electron'
import { DashboardTab, WidgetRuntimeState } from '@shared/types'
import { ConfigStore } from './configStore'
import { clampWidgetPosition } from './providers/streamUtils'
import { createJarvisIcon } from './trayIcon'

export const WIDGET_WIDTH = 360
export const WIDGET_HEIGHT = 560

export class WindowManager {
  private widgetWin: BrowserWindow | null = null
  private dashboardWin: BrowserWindow | null = null
  private setupWin: BrowserWindow | null = null
  private isQuitting = false

  private isPinned = false
  private isStreaming = false
  private isBusy = false
  private isHiding = false
  private typingFocusActive = false
  private escapeShortcutRegistered = false
  private hideFallbackTimer: NodeJS.Timeout | null = null

  private isDragging = false
  private dragOffset: { x: number; y: number } = { x: 0, y: 0 }

  private onStateChangedCallback?: (state: WidgetRuntimeState) => void

  constructor(private readonly configStore: ConfigStore) {
    screen.on('display-metrics-changed', () => this.repositionWidget())
    screen.on('display-removed', () => this.repositionWidget())
  }

  public setOnStateChanged(cb: (state: WidgetRuntimeState) => void): void {
    this.onStateChangedCallback = cb
  }

  public setQuitting(quitting: boolean): void {
    this.isQuitting = quitting
  }

  public setStreaming(streaming: boolean): void {
    this.isStreaming = streaming
    this.broadcastWidgetState()
  }

  public setBusy(busy: boolean): void {
    this.isBusy = busy
  }

  public createWindows(showDashboardOnLaunch = false): void {
    this.createWidgetWindow()
    this.createDashboardWindow(showDashboardOnLaunch)
  }

  public getAllWindows(): BrowserWindow[] {
    const wins: BrowserWindow[] = []
    if (this.widgetWin && !this.widgetWin.isDestroyed()) wins.push(this.widgetWin)
    if (this.dashboardWin && !this.dashboardWin.isDestroyed()) wins.push(this.dashboardWin)
    if (this.setupWin && !this.setupWin.isDestroyed()) wins.push(this.setupWin)
    return wins
  }

  public openSetupWindow(): void {
    if (this.setupWin && !this.setupWin.isDestroyed()) {
      this.setupWin.show()
      this.setupWin.focus()
      return
    }
    this.setupWin = new BrowserWindow({
      width: 920,
      height: 685,
      resizable: false,
      maximizable: false,
      frame: false,
      center: true,
      show: false,
      backgroundColor: '#121116',
      title: 'WiggyAssi Studio Setup',
      icon: createJarvisIcon(),
      webPreferences: {
        preload: path.join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    })
    this.setupWin.once('ready-to-show', () => {
      this.setupWin?.show()
      this.setupWin?.focus()
    })
    this.setupWin.on('closed', () => {
      this.setupWin = null
    })
    this.loadRoute(this.setupWin, 'setup')
  }

  public closeSetupAndOpenDashboard(launchOverlay = false): void {
    if (this.setupWin && !this.setupWin.isDestroyed()) {
      this.setupWin.close()
      this.setupWin = null
    }
    this.openDashboard('command')
    if (launchOverlay) {
      this.showWidget()
    }
  }

  public controlSetupWindow(action: 'minimize' | 'close'): void {
    if (!this.setupWin || this.setupWin.isDestroyed()) return
    if (action === 'minimize') {
      this.setupWin.minimize()
    } else {
      this.setupWin.close()
    }
  }

  public getRuntimeState(): WidgetRuntimeState {
    const cfg = this.configStore.getConfig()
    return {
      visible: Boolean(this.widgetWin && !this.widgetWin.isDestroyed() && this.widgetWin.isVisible()),
      pinned: this.isPinned,
      locked: cfg.appearance.widgetLocked,
      hasCustomPosition: cfg.appearance.widgetPosition !== null,
      streaming: this.isStreaming,
      focusSafeOverlay: cfg.appearance.focusSafeOverlay,
      typingFocusActive: this.typingFocusActive,
      position: cfg.appearance.widgetPosition
    }
  }

  public toggleWidget(): void {
    if (!this.widgetWin || this.widgetWin.isDestroyed()) {
      this.createWidgetWindow()
    }
    if (!this.widgetWin) return

    if (this.widgetWin.isVisible() && !this.isHiding) {
      this.requestHideWidget()
    } else {
      this.showWidget()
    }
  }

  public showWidget(): void {
    if (!this.widgetWin || this.widgetWin.isDestroyed()) {
      this.createWidgetWindow()
    }
    if (!this.widgetWin) return

    if (this.hideFallbackTimer) {
      clearTimeout(this.hideFallbackTimer)
      this.hideFallbackTimer = null
    }
    this.isHiding = false
    this.typingFocusActive = false

    const focusSafe = this.configStore.getConfig().appearance.focusSafeOverlay
    this.repositionWidget()
    // Start click-through on transparent padding immediately; hover over character/cards enables pointer events
    this.widgetWin.setIgnoreMouseEvents(true, { forward: true })

    if (focusSafe) {
      this.widgetWin.setFocusable(false)
      this.widgetWin.showInactive()
      this.widgetWin.setAlwaysOnTop(true, 'screen-saver')
    } else {
      this.widgetWin.setFocusable(true)
      this.widgetWin.show()
      this.widgetWin.setAlwaysOnTop(true, 'screen-saver')
      this.widgetWin.focus()
    }
    this.registerEscapeShortcut()
    this.widgetWin.webContents.send('widget:play-enter')
    this.broadcastWidgetState()
  }

  public requestHideWidget(): void {
    if (!this.widgetWin || this.widgetWin.isDestroyed() || !this.widgetWin.isVisible()) {
      this.unregisterEscapeShortcut()
      return
    }
    if (this.isHiding) return

    this.isHiding = true
    this.isDragging = false
    this.typingFocusActive = false
    this.unregisterEscapeShortcut()
    this.widgetWin.webContents.send('widget:play-exit')

    if (this.hideFallbackTimer) {
      clearTimeout(this.hideFallbackTimer)
    }
    // Safety fallback if reduced-motion or renderer misses animationend
    this.hideFallbackTimer = setTimeout(() => {
      this.completeHideWidget()
    }, 400)
  }

  public completeHideWidget(): void {
    if (this.hideFallbackTimer) {
      clearTimeout(this.hideFallbackTimer)
      this.hideFallbackTimer = null
    }
    this.isHiding = false
    this.isDragging = false
    this.typingFocusActive = false
    this.unregisterEscapeShortcut()
    if (this.widgetWin && !this.widgetWin.isDestroyed()) {
      if (this.widgetWin.isVisible()) {
        this.widgetWin.hide()
      }
      const focusSafe = this.configStore.getConfig().appearance.focusSafeOverlay
      this.widgetWin.setFocusable(!focusSafe)
    }
    this.broadcastWidgetState()
  }

  private registerEscapeShortcut(): void {
    if (this.escapeShortcutRegistered) return
    try {
      if (globalShortcut.isRegistered('Escape')) return
      this.escapeShortcutRegistered = globalShortcut.register('Escape', () => {
        this.requestHideWidget()
      })
    } catch {
      this.escapeShortcutRegistered = false
    }
  }

  public unregisterEscapeShortcut(): void {
    if (!this.escapeShortcutRegistered) return
    this.escapeShortcutRegistered = false
    try {
      globalShortcut.unregister('Escape')
    } catch {
      // Ignore unregister errors during teardown
    }
  }

  public setTypingFocus(enabled: boolean): WidgetRuntimeState {
    const focusSafe = this.configStore.getConfig().appearance.focusSafeOverlay
    this.typingFocusActive = enabled
    if (this.widgetWin && !this.widgetWin.isDestroyed()) {
      if (enabled) {
        this.widgetWin.setFocusable(true)
        this.widgetWin.setIgnoreMouseEvents(false)
        this.widgetWin.focus()
      } else if (focusSafe) {
        if (this.widgetWin.isFocused()) {
          this.widgetWin.blur()
        }
        this.widgetWin.setFocusable(false)
      }
    }
    this.broadcastWidgetState()
    return this.getRuntimeState()
  }

  public syncFocusMode(): void {
    if (!this.widgetWin || this.widgetWin.isDestroyed()) return
    const focusSafe = this.configStore.getConfig().appearance.focusSafeOverlay
    if (!focusSafe) {
      this.typingFocusActive = false
      this.widgetWin.setFocusable(true)
    } else if (!this.typingFocusActive) {
      if (this.widgetWin.isFocused()) {
        this.widgetWin.blur()
      }
      this.widgetWin.setFocusable(false)
    }
  }

  public setPinned(pinned: boolean): WidgetRuntimeState {
    this.isPinned = pinned
    this.broadcastWidgetState()
    return this.getRuntimeState()
  }

  public setLocked(locked: boolean): WidgetRuntimeState {
    if (locked) {
      this.isDragging = false
    }
    const updated = this.configStore.update({ appearance: { widgetLocked: locked } })
    this.broadcastToAll('config:updated', updated)
    this.broadcastWidgetState()
    return this.getRuntimeState()
  }

  public resetWidgetPosition(): WidgetRuntimeState {
    this.isDragging = false
    const updated = this.configStore.update({ appearance: { widgetPosition: null } })
    this.repositionWidget()
    this.broadcastToAll('config:updated', updated)
    this.broadcastWidgetState()
    return this.getRuntimeState()
  }

  public startDrag(): void {
    const cfg = this.configStore.getConfig()
    if (cfg.appearance.widgetLocked) return
    if (!this.widgetWin || this.widgetWin.isDestroyed()) return

    const cursor = screen.getCursorScreenPoint()
    const [winX, winY] = this.widgetWin.getPosition()
    this.dragOffset = { x: cursor.x - winX, y: cursor.y - winY }
    this.isDragging = true
    this.widgetWin.setIgnoreMouseEvents(false)
  }

  public moveDrag(): void {
    if (!this.isDragging) return
    const cfg = this.configStore.getConfig()
    if (cfg.appearance.widgetLocked) {
      this.isDragging = false
      return
    }
    if (!this.widgetWin || this.widgetWin.isDestroyed()) return

    const cursor = screen.getCursorScreenPoint()
    const nextX = Math.round(cursor.x - this.dragOffset.x)
    const nextY = Math.round(cursor.y - this.dragOffset.y)
    this.widgetWin.setPosition(nextX, nextY, false)
  }

  public endDrag(): void {
    if (!this.isDragging) return
    this.isDragging = false
    if (!this.widgetWin || this.widgetWin.isDestroyed()) return

    const [rawX, rawY] = this.widgetWin.getPosition()
    const clamped = clampWidgetPosition(
      { x: rawX, y: rawY },
      { width: WIDGET_WIDTH, height: WIDGET_HEIGHT },
      screen.getAllDisplays().map((d) => d.workArea),
      screen.getPrimaryDisplay().workArea
    )
    this.widgetWin.setPosition(clamped.x, clamped.y, false)

    const updated = this.configStore.update({
      appearance: { widgetPosition: clamped }
    })
    this.broadcastToAll('config:updated', updated)
    this.broadcastWidgetState()
  }

  public setWidgetIgnoreMouse(ignore: boolean): void {
    if (!this.widgetWin || this.widgetWin.isDestroyed()) return
    if (this.isDragging) {
      this.widgetWin.setIgnoreMouseEvents(false)
      return
    }
    if (ignore) {
      this.widgetWin.setIgnoreMouseEvents(true, { forward: true })
    } else {
      this.widgetWin.setIgnoreMouseEvents(false)
    }
  }

  public openDashboard(tab?: DashboardTab): void {
    if (!this.dashboardWin || this.dashboardWin.isDestroyed()) {
      this.createDashboardWindow()
    }
    if (!this.dashboardWin) return

    if (this.dashboardWin.isMinimized()) {
      this.dashboardWin.restore()
    }
    this.dashboardWin.show()
    this.dashboardWin.focus()
    if (tab) {
      this.dashboardWin.webContents.send('dashboard:navigate', tab)
    }
  }

  public expandWidgetToDashboard(): void {
    this.requestHideWidget()
    this.openDashboard('command')
  }

  public controlDashboardWindow(action: 'minimize' | 'maximize' | 'close'): void {
    if (!this.dashboardWin || this.dashboardWin.isDestroyed()) return
    if (action === 'minimize') {
      this.dashboardWin.minimize()
    } else if (action === 'maximize') {
      if (this.dashboardWin.isMaximized()) {
        this.dashboardWin.unmaximize()
      } else {
        this.dashboardWin.maximize()
      }
    } else {
      this.dashboardWin.close()
    }
  }

  public broadcastToAll(channel: string, payload: unknown): void {
    for (const win of this.getAllWindows()) {
      win.webContents.send(channel, payload)
    }
  }

  public broadcastWidgetState(): void {
    const state = this.getRuntimeState()
    this.broadcastToAll('widget:state', state)
    this.onStateChangedCallback?.(state)
  }

  public syncThemeBackground(): void {
    if (!this.dashboardWin || this.dashboardWin.isDestroyed()) return
    const theme = this.configStore.getConfig().appearance.themeMode
    this.dashboardWin.setBackgroundColor(theme === 'light' ? '#F3F4F6' : '#121116')
  }

  public repositionWidget(): void {
    if (!this.widgetWin || this.widgetWin.isDestroyed()) return
    const cfg = this.configStore.getConfig()
    const pos = clampWidgetPosition(
      cfg.appearance.widgetPosition,
      { width: WIDGET_WIDTH, height: WIDGET_HEIGHT },
      screen.getAllDisplays().map((d) => d.workArea),
      screen.getPrimaryDisplay().workArea
    )
    this.widgetWin.setBounds({
      x: pos.x,
      y: pos.y,
      width: WIDGET_WIDTH,
      height: WIDGET_HEIGHT
    })
  }

  private createWidgetWindow(): void {
    const primaryWorkArea = screen.getPrimaryDisplay().workArea
    const cfg = this.configStore.getConfig()
    const pos = clampWidgetPosition(
      cfg.appearance.widgetPosition,
      { width: WIDGET_WIDTH, height: WIDGET_HEIGHT },
      screen.getAllDisplays().map((d) => d.workArea),
      primaryWorkArea
    )

    this.widgetWin = new BrowserWindow({
      width: WIDGET_WIDTH,
      height: WIDGET_HEIGHT,
      x: pos.x,
      y: pos.y,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      hasShadow: false,
      show: false,
      focusable: !cfg.appearance.focusSafeOverlay,
      backgroundColor: '#00000000',
      icon: createJarvisIcon(),
      webPreferences: {
        preload: path.join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    })

    this.widgetWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })

    this.widgetWin.on('blur', () => {
      const focusSafe = this.configStore.getConfig().appearance.focusSafeOverlay
      if (focusSafe) {
        if (this.typingFocusActive) {
          this.typingFocusActive = false
          if (this.widgetWin && !this.widgetWin.isDestroyed()) {
            this.widgetWin.setFocusable(false)
          }
          this.broadcastWidgetState()
        }
        return
      }
      if (
        !this.isPinned &&
        !this.isStreaming &&
        !this.isBusy &&
        !this.isDragging &&
        !this.isHiding
      ) {
        this.requestHideWidget()
      }
    })

    this.widgetWin.on('closed', () => {
      this.unregisterEscapeShortcut()
    })

    this.loadRoute(this.widgetWin, 'widget')
  }

  private createDashboardWindow(showOnReady = false): void {
    const theme = this.configStore.getConfig().appearance.themeMode
    this.dashboardWin = new BrowserWindow({
      width: 1280,
      height: 800,
      minWidth: 980,
      minHeight: 640,
      frame: false,
      show: false,
      autoHideMenuBar: true,
      backgroundColor: theme === 'light' ? '#F3F4F6' : '#121116',
      title: 'WiggyAssi',
      icon: createJarvisIcon(),
      webPreferences: {
        preload: path.join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    })

    if (showOnReady) {
      this.dashboardWin.once('ready-to-show', () => {
        console.log('[JARVIS] Dashboard ready-to-show, showing window')
        this.dashboardWin?.show()
        this.dashboardWin?.focus()
      })
    }

    this.dashboardWin.webContents.on('did-fail-load', (_e, code, desc, url) => {
      console.error(`[JARVIS] Dashboard failed to load (${code}): ${desc} @ ${url}`)
    })
    this.dashboardWin.webContents.on('did-finish-load', () => {
      console.log(`[JARVIS] Dashboard finished loading: ${this.dashboardWin?.webContents.getURL()}`)
      if (showOnReady && this.dashboardWin && !this.dashboardWin.isVisible()) {
        this.dashboardWin.show()
        this.dashboardWin.focus()
      }
    })

    this.dashboardWin.on('close', (event) => {
      if (!this.isQuitting) {
        event.preventDefault()
        this.dashboardWin?.hide()
      }
    })

    this.loadRoute(this.dashboardWin, 'dashboard')
  }

  private loadRoute(win: BrowserWindow, hash: 'widget' | 'dashboard' | 'setup'): void {
    if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
      win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}#${hash}`)
    } else {
      win.loadFile(path.join(__dirname, '../renderer/index.html'), { hash })
    }
  }
}
