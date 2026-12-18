import { app, Menu, Tray } from 'electron'
import { ConfigStore } from './configStore'
import { createJarvisIcon } from './trayIcon'
import { WindowManager } from './windowManager'

export class TrayManager {
  private tray: Tray | null = null

  constructor(
    private readonly configStore: ConfigStore,
    private readonly windowManager: WindowManager,
    private readonly onQuitRequested: () => void
  ) {}

  public init(): void {
    this.tray = new Tray(createJarvisIcon())
    this.tray.setToolTip('WiggyAssi — Desktop AI Assistant')
    this.refreshMenu()

    this.tray.on('click', () => {
      this.windowManager.openDashboard('command')
    })

    this.tray.on('double-click', () => {
      this.windowManager.openDashboard('command')
    })

    const hotkey = this.configStore.getConfig().hotkeys.summonWidget
    if (process.platform === 'win32') {
      try {
        this.tray.displayBalloon({
          title: 'WiggyAssi Ready',
          content: `Running silently in tray. Press ${hotkey} to summon widget or click icon for Dashboard.`
        })
      } catch {
        // Ignore balloon failures on restricted Windows setups
      }
    }
  }

  public refreshMenu(): void {
    if (!this.tray) return
    const cfg = this.configStore.getConfig()

    const menu = Menu.buildFromTemplate([
      {
        label: `Summon Widget (${cfg.hotkeys.summonWidget})`,
        click: () => this.windowManager.toggleWidget()
      },
      {
        label: 'Open Dashboard',
        click: () => this.windowManager.openDashboard('command')
      },
      {
        label: 'Settings',
        click: () => this.windowManager.openDashboard('settings')
      },
      { type: 'separator' },
      {
        label: 'Lock Widget Position',
        type: 'checkbox',
        checked: cfg.appearance.widgetLocked,
        click: (item) => {
          this.windowManager.setLocked(item.checked)
          this.refreshMenu()
        }
      },
      {
        label: 'Focus-Safe Mode (Keep Browser Focused)',
        type: 'checkbox',
        checked: cfg.appearance.focusSafeOverlay,
        click: (item) => {
          const updated = this.configStore.update({
            appearance: { focusSafeOverlay: item.checked }
          })
          this.windowManager.syncFocusMode()
          this.windowManager.broadcastToAll('config:updated', updated)
          this.windowManager.broadcastWidgetState()
          this.refreshMenu()
        }
      },
      {
        label: 'Reset Widget Position',
        enabled: cfg.appearance.widgetPosition !== null,
        click: () => {
          this.windowManager.resetWidgetPosition()
          this.refreshMenu()
        }
      },
      {
        label: 'Launch at Windows Login',
        type: 'checkbox',
        checked: cfg.appearance.launchAtLogin,
        click: (item) => {
          const updated = this.configStore.update({
            appearance: { launchAtLogin: item.checked }
          })
          this.windowManager.broadcastToAll('config:updated', updated)
          this.refreshMenu()
        }
      },
      { type: 'separator' },
      {
        label: 'Quit WiggyAssi',
        click: () => {
          this.onQuitRequested()
          app.quit()
        }
      }
    ])

    this.tray.setContextMenu(menu)
  }

  public destroy(): void {
    this.tray?.destroy()
    this.tray = null
  }
}
