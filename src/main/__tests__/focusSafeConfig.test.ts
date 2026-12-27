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
    expect(defaults.appearance.voiceSpeed).toBe(1.12)
    expect(defaults.appearance.preferLocalStt).toBe(false)
    expect(defaults.appearance.englishVoiceId).toBe('auto')
    expect(defaults.localLlm.whisperModelId).toBe('large-v3-turbo-q5_0')
  })

  it('persists whisperModelId and setupCompleted cleanly via update()', () => {
    makeTempDir()
    const store = new ConfigStore()
    const updated = store.update({
      setupCompleted: true,
      localLlm: { whisperModelId: 'small' }
    })
    expect(updated.setupCompleted).toBe(true)
    expect(updated.localLlm.whisperModelId).toBe('small')
  })

  it('persists englishVoiceId cleanly via update()', () => {
    makeTempDir()
    const store = new ConfigStore()
    expect(store.update({ appearance: { englishVoiceId: 'cori' } }).appearance.englishVoiceId).toBe(
      'cori'
    )
  })

  it('clamps voiceSpeed between 0.8 and 1.5', () => {
    makeTempDir()
    const store = new ConfigStore()
    expect(store.update({ appearance: { voiceSpeed: 2.5 } }).appearance.voiceSpeed).toBe(1.5)
    expect(store.update({ appearance: { voiceSpeed: 0.3 } }).appearance.voiceSpeed).toBe(0.8)
    expect(store.update({ appearance: { voiceSpeed: 1.25 } }).appearance.voiceSpeed).toBe(1.25)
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

  it('auto-migrates legacy preferLocalStt=true without configVersion to Smart Hybrid STT and persists configVersion=2', () => {
    const dir = makeTempDir()
    const legacyConfigPath = path.join(dir, 'config.json')
    fs.writeFileSync(
      legacyConfigPath,
      JSON.stringify({
        activeProvider: 'gemini',
        aiRoutingMode: 'hybrid',
        appearance: {
          preferLocalStt: true,
          languageMode: 'auto'
        }
      }),
      'utf-8'
    )

    const store = new ConfigStore()
    const cfg = store.getConfig()
    expect(cfg.appearance.preferLocalStt).toBe(false)
    expect(cfg.configVersion).toBe(2)

    const persisted = JSON.parse(fs.readFileSync(legacyConfigPath, 'utf-8')) as {
      configVersion?: number
      appearance?: { preferLocalStt?: boolean }
    }
    expect(persisted.configVersion).toBe(2)
    expect(persisted.appearance?.preferLocalStt).toBe(false)
  })

  it('preserves preferLocalStt=true when configVersion is already 2', () => {
    const dir = makeTempDir()
    fs.writeFileSync(
      path.join(dir, 'config.json'),
      JSON.stringify({
        configVersion: 2,
        activeProvider: 'gemini',
        appearance: {
          preferLocalStt: true
        }
      }),
      'utf-8'
    )

    const store = new ConfigStore()
    expect(store.getConfig().appearance.preferLocalStt).toBe(true)
    expect(store.getConfig().configVersion).toBe(2)
  })
})
