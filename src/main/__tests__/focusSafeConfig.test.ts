import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, describe, expect, it, vi } from 'vitest'

const tempDirs: string[] = []
let currentTempDir = ''

vi.mock('electron', () => ({
  app: {
    getPath: (name: string) => {
      if (name === 'userData') return currentTempDir
      return currentTempDir
    },
    setLoginItemSettings: vi.fn()
  },
  safeStorage: {
    isEncryptionAvailable: () => false,
    encryptString: (s: string) => Buffer.from(s, 'utf8'),
    decryptString: (b: Buffer) => b.toString('utf8')
  }
}))

import { ConfigStore, createDefaultConfig } from '../configStore'

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wiggy-focus-test-'))
  tempDirs.push(dir)
  currentTempDir = dir
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('focusSafeOverlay configuration', () => {
  it('defaults focusSafeOverlay to true', () => {
    const defaults = createDefaultConfig()
    expect(defaults.appearance.focusSafeOverlay).toBe(true)
  })

  it('toggles focusSafeOverlay cleanly via update()', () => {
    makeTempDir()
    const store = new ConfigStore()
    expect(store.getPublicConfig().appearance.focusSafeOverlay).toBe(true)

    const disabled = store.update({ appearance: { focusSafeOverlay: false } })
    expect(disabled.appearance.focusSafeOverlay).toBe(false)

    const reEnabled = store.update({ appearance: { focusSafeOverlay: true } })
    expect(reEnabled.appearance.focusSafeOverlay).toBe(true)
  })

  it('migrates legacy config.json without focusSafeOverlay to true', () => {
    const dir = makeTempDir()
    const legacyConfig = {
      activeProvider: 'ollama',
      appearance: {
        themeMode: 'light',
        widgetLocked: false,
        activeCharacter: 'aegis'
      }
    }
    fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(legacyConfig), 'utf-8')

    const store = new ConfigStore()
    const cfg = store.getPublicConfig()
    expect(cfg.activeProvider).toBe('ollama')
    expect(cfg.appearance.themeMode).toBe('light')
    expect(cfg.appearance.widgetLocked).toBe(false)
    expect(cfg.appearance.activeCharacter).toBe('aegis')
    expect(cfg.appearance.focusSafeOverlay).toBe(true)
  })
})
