import os from 'os'
import { randomUUID } from 'crypto'
import { app, clipboard, globalShortcut, ipcMain } from 'electron'
import { detectSpeechLanguage, resolveCharacter } from '@shared/characters'
import {
  ChatMessage,
  ConfigUpdatePatch,
  DashboardTab,
  MessageSource,
  ProviderType,
  SendPromptOptions,
  SetupInitialState,
  StreamEvent,
  TtsSynthesizeOptions,
  VoiceTranscribeRequest,
  WhisperModelTierId,
  WindowControlAction
} from '@shared/types'
import { ConfigStore, getEffectiveModel } from './configStore'
import { LocalLlmManager } from './localLlmManager'
import { ProviderManager } from './providers/providerManager'
import { ProviderMessage } from './providers/types'
import { RateLimitTracker } from './rateLimitTracker'
import { SessionStore } from './sessionStore'
import { TelemetryService } from './telemetryService'
import { TrayManager } from './trayManager'
import { TtsService } from './ttsService'
import { VoiceService } from './voiceService'
import { WindowManager } from './windowManager'

let registeredHotkey = ''

function registerSummonHotkey(
  accelerator: string,
  windowManager: WindowManager
): { ok: boolean; error?: string } {
  const clean = accelerator.trim()
  if (!clean) {
    return { ok: false, error: 'Hotkey cannot be empty.' }
  }
  if (registeredHotkey === clean) {
    return { ok: true }
  }

  const prev = registeredHotkey
  if (prev) {
    globalShortcut.unregister(prev)
  }

  let success = false
  try {
    success = globalShortcut.register(clean, () => {
      windowManager.toggleWidget()
    })
  } catch {
    success = false
  }

  if (!success) {
    // Restore previous hotkey if new registration fails
    if (prev) {
      try {
        globalShortcut.register(prev, () => windowManager.toggleWidget())
      } catch {
        // Ignore restore failure
      }
    }
    return {
      ok: false,
      error: `Could not register "${clean}". Another Windows app may have claimed it.`
    }
  }

  registeredHotkey = clean
  return { ok: true }
}

const singleInstance = app.requestSingleInstanceLock()

if (!singleInstance) {
  app.quit()
} else {
  let windowManager: WindowManager | null = null
  let trayManager: TrayManager | null = null
  let localLlmManager: LocalLlmManager | null = null
  let ttsServiceRef: TtsService | null = null

  app.on('second-instance', () => {
    windowManager?.openDashboard('command')
  })

  app.whenReady().then(() => {
    const configStore = new ConfigStore()
    const sessionStore = new SessionStore()
    const rateLimitTracker = new RateLimitTracker()
    const voiceService = new VoiceService(configStore)
    voiceService.setRateLimitTracker(rateLimitTracker)
    localLlmManager = new LocalLlmManager(configStore)
    const providerManager = new ProviderManager(configStore)
    providerManager.setLocalLlmManager(localLlmManager)
    providerManager.setRateLimitTracker(rateLimitTracker)
    const ttsService = new TtsService()
    ttsServiceRef = ttsService
    const telemetryService = new TelemetryService(
      configStore,
      providerManager,
      sessionStore,
      rateLimitTracker,
      voiceService
    )

    windowManager = new WindowManager(configStore)
    localLlmManager.setCallbacks({
      getWhisperStatus: () => voiceService.getWhisperStatus(),
      onProgress: (progress) => {
        windowManager?.broadcastToAll('local-ai:download-progress', progress)
      },
      onStatus: (status) => {
        windowManager?.broadcastToAll('local-ai:status-changed', status)
      }
    })
    trayManager = new TrayManager(configStore, windowManager, () => {
      windowManager?.setQuitting(true)
    })

    windowManager.setOnStateChanged(() => {
      trayManager?.refreshMenu()
    })

    const startHidden = process.argv.includes('--hidden')
    const forceSetup = process.argv.includes('--setup')
    const installerChoice = voiceService.readInstallerChoice()
    const shouldShowSetup =
      forceSetup || (Boolean(installerChoice?.pendingWizard) && !configStore.getConfig().setupCompleted)

    if (installerChoice && shouldShowSetup) {
      if (installerChoice.selectedTier === 'cloud') {
        configStore.update({ appearance: { preferLocalStt: false } })
      } else if (voiceService.selectWhisperModel(installerChoice.selectedTier).ok) {
        // Applied pre-selected installed tier
      } else {
        configStore.update({ localLlm: { whisperModelId: installerChoice.selectedTier } })
      }
    }

    configStore.syncLoginSetting(configStore.getConfig().appearance.launchAtLogin)
    windowManager.createWindows(!startHidden && !shouldShowSetup)
    trayManager.init()

    if (shouldShowSetup) {
      windowManager.openSetupWindow()
    }

    const initialHotkey = configStore.getConfig().hotkeys.summonWidget
    const hotkeyRes = registerSummonHotkey(initialHotkey, windowManager)
    if (hotkeyRes.ok) {
      console.log(`[JARVIS] Ready. Global summon hotkey registered: ${initialHotkey}`)
    } else {
      console.warn(`[JARVIS] Hotkey warning: ${hotkeyRes.error}`)
      if (initialHotkey !== 'Control+Shift+Space') {
        const fallbackRes = registerSummonHotkey('Control+Shift+Space', windowManager)
        if (fallbackRes.ok) {
          configStore.update({ hotkeys: { summonWidget: 'Control+Shift+Space' } })
          trayManager.refreshMenu()
          console.log('[JARVIS] Fallback summon hotkey active: Control+Shift+Space')
        }
      }
    }

    // --- IPC: Chat & Streaming ---
    ipcMain.handle(
      'chat:send-prompt',
      async (_evt, prompt: string, source: MessageSource, options?: SendPromptOptions) => {
        const cleanPrompt = prompt.trim()
        if (!cleanPrompt) {
          throw new Error('Prompt cannot be empty.')
        }

        let session = options?.forceNewSession
          ? sessionStore.createNewSessionDirect(source)
          : options?.sessionId
            ? sessionStore.getSession(options.sessionId)
            : sessionStore.ensureActiveSession(source)

        if (!session) {
          session = sessionStore.createNewSessionDirect(source)
        } else {
          sessionStore.setActiveSession(session.id)
        }

        if (!session.origin) {
          session.origin = source
        }
        const cfg = configStore.getConfig()
        const activeModel = getEffectiveModel(cfg)
        const langMode = cfg.appearance.languageMode ?? 'auto'
        const effectiveLang =
          langMode !== 'auto'
            ? langMode
            : options?.detectedLanguage ?? detectSpeechLanguage(cleanPrompt)

        const userMsg: ChatMessage = {
          id: randomUUID(),
          role: 'user',
          content: cleanPrompt,
          createdAt: Date.now(),
          provider: cfg.activeProvider,
          model: activeModel,
          source,
          inputMode: options?.inputMode ?? 'typed',
          sttEngine: options?.sttEngine,
          detectedLanguage: effectiveLang
        }

        const assistantMsg: ChatMessage = {
          id: randomUUID(),
          role: 'assistant',
          content: '',
          createdAt: Date.now(),
          provider: cfg.activeProvider,
          model: activeModel,
          source
        }

        sessionStore.appendMessage(session.id, userMsg)
        const updatedState = sessionStore.appendMessage(session.id, assistantMsg)
        windowManager?.broadcastToAll('sessions:updated', updatedState)
        windowManager?.setStreaming(true)

        const historyMessages: ProviderMessage[] = []
        const systemParts: string[] = []
        if (cfg.systemPrompt.trim()) {
          systemParts.push(cfg.systemPrompt.trim())
        }
        if (cfg.appearance.useCharacterPersona) {
          const activeChar = resolveCharacter(
            cfg.appearance.activeCharacter,
            cfg.appearance.customCharacters,
            cfg.appearance.characterVoiceOverrides
          )
          if (activeChar.personaPrompt.trim()) {
            systemParts.push(
              `Active Persona (${activeChar.name}): ${activeChar.personaPrompt.trim()}`
            )
          }
        }
        if (systemParts.length > 0) {
          historyMessages.push({ role: 'system', content: systemParts.join('\n\n') })
        }
        const langInstruction =
          effectiveLang === 'te'
            ? "CRITICAL LANGUAGE RULE: The user's CURRENT message is in TELUGU. You MUST respond strictly in natural, conversational Telugu using native Telugu script (తెలుగు), even if earlier messages in this session were in Hindi or English. NEVER respond in Hindi or Devanagari. Keep voice replies crisp and concise."
            : effectiveLang === 'hi'
              ? "CRITICAL LANGUAGE RULE: The user's CURRENT message is in HINDI. You MUST respond strictly in natural, conversational Hindi using native Devanagari script (हिन्दी), even if earlier messages in this session were in English or Telugu. Keep voice replies crisp and concise."
              : "CRITICAL LANGUAGE RULE: The user's CURRENT message is in ENGLISH. You MUST respond strictly in clear, concise, natural English, even if earlier messages in this session were in Hindi or Telugu. NEVER respond in Hindi or Telugu unless the user explicitly asks you to translate or speak in that language."
        historyMessages.push({ role: 'system', content: langInstruction })
        // Build multi-turn context excluding the empty assistant placeholder
        const prior = session.messages.slice(0, -1).filter((m) => !m.error && m.content.trim())
        for (const m of prior) {
          historyMessages.push({ role: m.role, content: m.content })
        }

        void (async () => {
          let accumulated = ''
          try {
            const res = await providerManager.streamChat(historyMessages, (delta) => {
              accumulated += delta
              sessionStore.updateMessage(session.id, assistantMsg.id, {
                content: accumulated
              })
              const event: StreamEvent = {
                sessionId: session.id,
                messageId: assistantMsg.id,
                delta,
                fullContent: accumulated
              }
              windowManager?.broadcastToAll('chat:stream', event)
            })

            const finalContent = res.aborted
              ? accumulated || '[Stopped]'
              : res.fullText || accumulated
            sessionStore.updateMessage(session.id, assistantMsg.id, {
              content: finalContent,
              latencyMs: res.latencyMs || undefined,
              routeUsed: res.routeUsed,
              model: res.modelLabel,
              provider: res.providerType,
              detectedLanguage: detectSpeechLanguage(finalContent)
            })
            const committed = sessionStore.commit()
            windowManager?.broadcastToAll('sessions:updated', committed)
            windowManager?.broadcastToAll('chat:stream', {
              sessionId: session.id,
              messageId: assistantMsg.id,
              fullContent: finalContent,
              latencyMs: res.latencyMs,
              done: true,
              aborted: res.aborted
            } satisfies StreamEvent)
          } catch (err) {
            const message = err instanceof Error ? err.message : 'Assistant request failed'
            sessionStore.updateMessage(session.id, assistantMsg.id, {
              content: accumulated,
              error: message
            })
            const committed = sessionStore.commit()
            windowManager?.broadcastToAll('sessions:updated', committed)
            windowManager?.broadcastToAll('chat:stream', {
              sessionId: session.id,
              messageId: assistantMsg.id,
              fullContent: accumulated,
              error: message,
              done: true
            } satisfies StreamEvent)
          } finally {
            windowManager?.setStreaming(false)
          }
        })()

        return {
          sessionId: session.id,
          userMessageId: userMsg.id,
          assistantMessageId: assistantMsg.id
        }
      }
    )

    ipcMain.handle('chat:stop-stream', () => {
      providerManager.stopActiveStream()
      windowManager?.setStreaming(false)
    })

    // --- IPC: Sessions ---
    ipcMain.handle('sessions:list', () => sessionStore.getState())
    ipcMain.handle('sessions:set-active', (_evt, sessionId: string) => {
      const state = sessionStore.setActiveSession(sessionId)
      windowManager?.broadcastToAll('sessions:updated', state)
      return state
    })
    ipcMain.handle('sessions:create', (_evt, origin?: MessageSource) => {
      const state = sessionStore.createSession(origin)
      windowManager?.broadcastToAll('sessions:updated', state)
      return state
    })
    ipcMain.handle(
      'sessions:update-meta',
      (_evt, sessionId: string, patch: { title?: string; pinned?: boolean }) => {
        const state = sessionStore.updateSessionMeta(sessionId, patch)
        windowManager?.broadcastToAll('sessions:updated', state)
        return state
      }
    )
    ipcMain.handle('sessions:delete', (_evt, sessionId: string) => {
      const state = sessionStore.deleteSession(sessionId)
      windowManager?.broadcastToAll('sessions:updated', state)
      return state
    })
    ipcMain.handle('sessions:clear-all', () => {
      const state = sessionStore.clearAllSessions()
      windowManager?.broadcastToAll('sessions:updated', state)
      return state
    })

    // --- IPC: Config & Providers ---
    ipcMain.handle('config:get', () => configStore.getPublicConfig())

    ipcMain.handle('config:update', (_evt, patch: ConfigUpdatePatch) => {
      let hotkeyError: string | undefined
      if (patch.hotkeys?.summonWidget && windowManager) {
        const res = registerSummonHotkey(patch.hotkeys.summonWidget, windowManager)
        if (!res.ok) {
          hotkeyError = res.error
          const safePatch: ConfigUpdatePatch = { ...patch }
          delete safePatch.hotkeys
          patch = safePatch
        }
      }

      const config = configStore.update(patch)
      providerManager.syncInitialStatus()
      windowManager?.syncThemeBackground()
      windowManager?.syncFocusMode()
      windowManager?.broadcastToAll('config:updated', config)
      windowManager?.broadcastWidgetState()
      trayManager?.refreshMenu()
      return { config, hotkeyError }
    })

    ipcMain.handle('config:test-connection', (_evt, overridePatch?: ConfigUpdatePatch) => {
      return providerManager.testConnection(overridePatch)
    })

    ipcMain.handle(
      'config:list-models',
      (_evt, provider: ProviderType, overridePatch?: ConfigUpdatePatch) => {
        return providerManager.listModels(provider, overridePatch)
      }
    )

    // --- IPC: Widget Window & Lock/Unlock Drag ---
    ipcMain.handle('widget:get-state', () => windowManager?.getRuntimeState())
    ipcMain.on('widget:exit-complete', () => windowManager?.completeHideWidget())
    ipcMain.handle('widget:set-pinned', (_evt, pinned: boolean) =>
      windowManager?.setPinned(pinned)
    )
    ipcMain.on('widget:set-busy', (_evt, busy: boolean) => windowManager?.setBusy(busy))
    ipcMain.handle('widget:set-typing-focus', (_evt, enabled: boolean) =>
      windowManager?.setTypingFocus(enabled)
    )
    ipcMain.handle('widget:set-locked', (_evt, locked: boolean) => {
      const state = windowManager?.setLocked(locked)
      trayManager?.refreshMenu()
      return state
    })
    ipcMain.handle('widget:reset-position', () => {
      const state = windowManager?.resetWidgetPosition()
      trayManager?.refreshMenu()
      return state
    })
    ipcMain.on('widget:drag-start', () => windowManager?.startDrag())
    ipcMain.on('widget:drag-move', () => windowManager?.moveDrag())
    ipcMain.on('widget:drag-end', () => {
      windowManager?.endDrag()
      trayManager?.refreshMenu()
    })
    ipcMain.on('widget:set-ignore-mouse', (_evt, ignore: boolean) =>
      windowManager?.setWidgetIgnoreMouse(ignore)
    )
    ipcMain.on('widget:dismiss', () => windowManager?.requestHideWidget())
    ipcMain.on('widget:expand-dashboard', (_evt, sessionId?: string | null) => {
      if (sessionId) {
        const state = sessionStore.setActiveSession(sessionId)
        windowManager?.broadcastToAll('sessions:updated', state)
      }
      windowManager?.expandWidgetToDashboard()
    })
    ipcMain.on('widget:test-drop', () => windowManager?.showWidget())

    // --- IPC: Dashboard, Voice, Clipboard & Telemetry ---
    ipcMain.on('dashboard:open', (_evt, tab?: DashboardTab) =>
      windowManager?.openDashboard(tab)
    )
    ipcMain.on('dashboard:window-control', (_evt, action: WindowControlAction) =>
      windowManager?.controlDashboardWindow(action)
    )
    ipcMain.handle('voice:transcribe', (_evt, payload: VoiceTranscribeRequest) =>
      voiceService.transcribe(payload)
    )
    ipcMain.handle(
      'tts:synthesize',
      (_evt, text: string, voiceId: string, options?: TtsSynthesizeOptions) =>
        ttsService.synthesize(text, voiceId, options)
    )
    ipcMain.handle('tts:status', () => ttsService.getStatus())
    ipcMain.handle('tts:import-voice', () =>
      ttsService.importVoiceFile(windowManager?.getAllWindows().find((w) => w.isVisible()) ?? undefined)
    )
    ipcMain.handle('tts:download-voice', (_evt, catalogId: string) =>
      ttsService.downloadCatalogVoice(catalogId)
    )
    ipcMain.on('tts:warmup', (_evt, voiceId: string, options?: TtsSynthesizeOptions) =>
      ttsService.warmup(voiceId, options)
    )
    ipcMain.on('tts:stop', () => ttsService.stop())
    ipcMain.handle('clipboard:read', () => clipboard.readText())
    ipcMain.handle('clipboard:write', (_evt, text: string) => {
      clipboard.writeText(text)
    })
    ipcMain.handle('telemetry:get', () => telemetryService.getSnapshot())

    // --- IPC: Local AI (llama.cpp + Ollama + Whisper status) ---
    ipcMain.handle('local-ai:status', () => localLlmManager!.getStatus())
    ipcMain.handle('local-ai:start-model', (_evt, modelId: string) =>
      localLlmManager!.startModel(modelId)
    )
    ipcMain.handle('local-ai:stop-server', () => localLlmManager!.stopServer())
    ipcMain.handle('local-ai:download-model', (_evt, modelId: string) =>
      localLlmManager!.downloadModel(modelId)
    )
    ipcMain.handle('local-ai:cancel-download', (_evt, modelId: string) => {
      localLlmManager!.cancelDownload(modelId)
    })
    ipcMain.handle('local-ai:delete-model', (_evt, modelId: string) =>
      localLlmManager!.deleteModel(modelId)
    )

    // --- IPC: Multi-Tier Whisper Models & Interactive Setup Studio ---
    ipcMain.handle('whisper:list-models', () => voiceService.listWhisperModels())
    ipcMain.handle('whisper:select-model', (_evt, modelId: WhisperModelTierId) => {
      const res = voiceService.selectWhisperModel(modelId)
      if (res.ok) {
        windowManager?.broadcastToAll('config:updated', configStore.getPublicConfig())
      }
      return res
    })
    ipcMain.handle('whisper:download-model', async (_evt, modelId: WhisperModelTierId) => {
      const res = await voiceService.downloadWhisperModel(modelId, (progress) => {
        windowManager?.broadcastToAll('whisper:download-progress', progress)
      })
      if (res.ok) {
        windowManager?.broadcastToAll('config:updated', configStore.getPublicConfig())
      }
      return res
    })
    ipcMain.handle('whisper:cancel-download', (_evt, modelId: WhisperModelTierId) => {
      voiceService.cancelWhisperDownload(modelId)
    })

    ipcMain.handle('setup:get-state', async (): Promise<SetupInitialState> => {
      const choice = voiceService.readInstallerChoice()
      const cfg = configStore.getConfig()
      const wStatus = voiceService.getWhisperStatus()
      const ttsStatus = ttsService.getStatus()
      const localStatus = await localLlmManager!.getStatus()
      const cpus = os.cpus()
      return {
        selectedTier: choice?.selectedTier ?? cfg.localLlm.whisperModelId,
        fromInstaller: Boolean(choice?.pendingWizard),
        cpuCount: cpus?.length || 4,
        cpuModel: cpus?.[0]?.model?.trim() || 'Modern CPU',
        totalRamGb: Number((os.totalmem() / 1073741824).toFixed(1)),
        whisperBinaryReady: wStatus.binaryReady,
        piperReady: ttsStatus.piperReady,
        llamaReady: localStatus.llamaBinaryReady,
        models: voiceService.listWhisperModels()
      }
    })
    ipcMain.handle('setup:complete', (_evt, opts?: { launchOverlay?: boolean }) => {
      configStore.update({ setupCompleted: true })
      voiceService.markInstallerWizardComplete()
      windowManager?.broadcastToAll('config:updated', configStore.getPublicConfig())
      windowManager?.closeSetupAndOpenDashboard(Boolean(opts?.launchOverlay))
    })
    ipcMain.handle('setup:open-wizard', () => {
      windowManager?.openSetupWindow()
    })
    ipcMain.on('setup:window-control', (_evt, action: 'minimize' | 'close') => {
      windowManager?.controlSetupWindow(action)
    })
  })

  app.on('before-quit', () => {
    windowManager?.setQuitting(true)
    windowManager?.unregisterEscapeShortcut()
    localLlmManager?.stopServerSync()
    ttsServiceRef?.dispose()
    globalShortcut.unregisterAll()
    trayManager?.destroy()
  })

  app.on('window-all-closed', () => {
    // Keep app running quietly in Windows System Tray
  })
}
