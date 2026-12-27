import { contextBridge, ipcRenderer } from 'electron'
import {
  ConfigUpdatePatch,
  DashboardTab,
  JarvisAPI,
  LocalAiStatus,
  LocalModelDownloadProgress,
  MessageSource,
  ProviderType,
  PublicConfig,
  SendPromptOptions,
  SessionsState,
  StreamEvent,
  TtsSynthesizeOptions,
  VoiceTranscribeRequest,
  WhisperDownloadProgress,
  WhisperModelTierId,
  WidgetRuntimeState,
  WindowControlAction
} from '@shared/types'

function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, payload: T): void => {
    cb(payload)
  }
  ipcRenderer.on(channel, listener)
  return () => {
    ipcRenderer.removeListener(channel, listener)
  }
}

function subscribeSignal(channel: string, cb: () => void): () => void {
  const listener = (): void => cb()
  ipcRenderer.on(channel, listener)
  return () => {
    ipcRenderer.removeListener(channel, listener)
  }
}

const api: JarvisAPI = {
  chat: {
    sendPrompt: (prompt: string, source: MessageSource, options?: SendPromptOptions) =>
      ipcRenderer.invoke('chat:send-prompt', prompt, source, options),
    stopStream: () => ipcRenderer.invoke('chat:stop-stream'),
    onStreamEvent: (cb: (event: StreamEvent) => void) => subscribe('chat:stream', cb)
  },
  sessions: {
    list: () => ipcRenderer.invoke('sessions:list'),
    setActive: (sessionId: string) => ipcRenderer.invoke('sessions:set-active', sessionId),
    create: (origin?: MessageSource) => ipcRenderer.invoke('sessions:create', origin),
    updateMeta: (sessionId: string, patch: { title?: string; pinned?: boolean }) =>
      ipcRenderer.invoke('sessions:update-meta', sessionId, patch),
    delete: (sessionId: string) => ipcRenderer.invoke('sessions:delete', sessionId),
    clearAll: () => ipcRenderer.invoke('sessions:clear-all'),
    onUpdated: (cb: (state: SessionsState) => void) => subscribe('sessions:updated', cb)
  },
  config: {
    get: () => ipcRenderer.invoke('config:get'),
    update: (patch: ConfigUpdatePatch) => ipcRenderer.invoke('config:update', patch),
    testConnection: (overridePatch?: ConfigUpdatePatch) =>
      ipcRenderer.invoke('config:test-connection', overridePatch),
    listModels: (provider: ProviderType, overridePatch?: ConfigUpdatePatch) =>
      ipcRenderer.invoke('config:list-models', provider, overridePatch),
    onUpdated: (cb: (config: PublicConfig) => void) => subscribe('config:updated', cb)
  },
  widget: {
    getState: () => ipcRenderer.invoke('widget:get-state'),
    notifyExitComplete: () => ipcRenderer.send('widget:exit-complete'),
    setPinned: (pinned: boolean) => ipcRenderer.invoke('widget:set-pinned', pinned),
    setLocked: (locked: boolean) => ipcRenderer.invoke('widget:set-locked', locked),
    setBusy: (busy: boolean) => ipcRenderer.send('widget:set-busy', busy),
    setTypingFocus: (enabled: boolean) => ipcRenderer.invoke('widget:set-typing-focus', enabled),
    resetPosition: () => ipcRenderer.invoke('widget:reset-position'),
    startDrag: () => ipcRenderer.send('widget:drag-start'),
    moveDrag: () => ipcRenderer.send('widget:drag-move'),
    endDrag: () => ipcRenderer.send('widget:drag-end'),
    setIgnoreMouse: (ignore: boolean) => ipcRenderer.send('widget:set-ignore-mouse', ignore),
    dismiss: () => ipcRenderer.send('widget:dismiss'),
    expandToDashboard: (sessionId?: string | null) =>
      ipcRenderer.send('widget:expand-dashboard', sessionId),
    testDrop: () => ipcRenderer.send('widget:test-drop'),
    onPlayEnter: (cb: () => void) => subscribeSignal('widget:play-enter', cb),
    onPlayExit: (cb: () => void) => subscribeSignal('widget:play-exit', cb),
    onStateChange: (cb: (state: WidgetRuntimeState) => void) =>
      subscribe('widget:state', cb)
  },
  dashboard: {
    open: (tab?: DashboardTab) => ipcRenderer.send('dashboard:open', tab),
    onNavigate: (cb: (tab: DashboardTab) => void) => subscribe('dashboard:navigate', cb),
    windowControl: (action: WindowControlAction) =>
      ipcRenderer.send('dashboard:window-control', action)
  },
  voice: {
    transcribe: (payload: VoiceTranscribeRequest) =>
      ipcRenderer.invoke('voice:transcribe', payload)
  },
  tts: {
    synthesize: (text: string, voiceId: string, options?: TtsSynthesizeOptions) =>
      ipcRenderer.invoke('tts:synthesize', text, voiceId, options),
    getStatus: () => ipcRenderer.invoke('tts:status'),
    importVoiceFile: () => ipcRenderer.invoke('tts:import-voice'),
    downloadCatalogVoice: (catalogId: string) =>
      ipcRenderer.invoke('tts:download-voice', catalogId),
    warmup: (voiceId: string, options?: TtsSynthesizeOptions) =>
      ipcRenderer.send('tts:warmup', voiceId, options),
    stop: () => ipcRenderer.send('tts:stop')
  },
  clipboard: {
    readText: () => ipcRenderer.invoke('clipboard:read'),
    writeText: (text: string) => ipcRenderer.invoke('clipboard:write', text)
  },
  telemetry: {
    getSnapshot: () => ipcRenderer.invoke('telemetry:get')
  },
  localAi: {
    getStatus: () => ipcRenderer.invoke('local-ai:status'),
    startModel: (modelId: string) => ipcRenderer.invoke('local-ai:start-model', modelId),
    stopServer: () => ipcRenderer.invoke('local-ai:stop-server'),
    downloadModel: (modelId: string) => ipcRenderer.invoke('local-ai:download-model', modelId),
    cancelDownload: (modelId: string) => ipcRenderer.invoke('local-ai:cancel-download', modelId),
    deleteModel: (modelId: string) => ipcRenderer.invoke('local-ai:delete-model', modelId),
    onDownloadProgress: (cb: (progress: LocalModelDownloadProgress) => void) =>
      subscribe('local-ai:download-progress', cb),
    onStatusChange: (cb: (status: LocalAiStatus) => void) =>
      subscribe('local-ai:status-changed', cb)
  },
  whisper: {
    listModels: () => ipcRenderer.invoke('whisper:list-models'),
    selectModel: (modelId: WhisperModelTierId) =>
      ipcRenderer.invoke('whisper:select-model', modelId),
    downloadModel: (modelId: WhisperModelTierId) =>
      ipcRenderer.invoke('whisper:download-model', modelId),
    cancelDownload: (modelId: WhisperModelTierId) =>
      ipcRenderer.invoke('whisper:cancel-download', modelId),
    onDownloadProgress: (cb: (progress: WhisperDownloadProgress) => void) =>
      subscribe('whisper:download-progress', cb)
  },
  setup: {
    getState: () => ipcRenderer.invoke('setup:get-state'),
    complete: (opts?: { launchOverlay?: boolean }) => ipcRenderer.invoke('setup:complete', opts),
    openWizard: () => ipcRenderer.invoke('setup:open-wizard'),
    windowControl: (action: 'minimize' | 'close') =>
      ipcRenderer.send('setup:window-control', action)
  }
}

contextBridge.exposeInMainWorld('jarvisAPI', api)
