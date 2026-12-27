import {
  CharacterDefinition,
  CharacterVoiceOverride
} from './characters'

export type ProviderType = 'gemini' | 'ollama' | 'custom'

export type AssistantStatus = 'ready' | 'thinking' | 'offline' | 'error'

export type AnimationIntensity = 'full' | 'subtle' | 'reduced'

export type ThemeMode = 'light' | 'dark'

export type LanguageMode = 'auto' | 'en' | 'te' | 'hi'

export type SpeechLanguage = 'en' | 'te' | 'hi'

export type AiRoutingMode = 'hybrid' | 'local' | 'cloud'

export type LocalRuntimeType = 'builtin' | 'ollama'

export type DashboardTab =
  | 'command'
  | 'models'
  | 'characters'
  | 'settings'
  | 'history'
  | 'appearance'

export interface ModelPreset {
  id: string
  label: string
}

export const GEMINI_PRESET_MODELS: ModelPreset[] = [
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Default · Fast)' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Ultra-Low Latency)' },
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon (Complex Tasks)' },
  { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon (Deep Reasoning)' }
]

export const DEFAULT_SYSTEM_PROMPT =
  'You are JARVIS, a crisp, accurate, locally hosted desktop AI assistant. Be concise, direct, and technically thorough. Use clean Markdown and code blocks when helpful.'

export interface WidgetPosition {
  x: number
  y: number
}

export interface GeminiConfig {
  apiKey: string
  model: string
  customModel: string
  availableModels: string[]
}

export interface OllamaConfig {
  baseUrl: string
  model: string
  availableModels: string[]
}

export interface CustomProviderConfig {
  baseUrl: string
  apiKey: string
  model: string
  availableModels: string[]
}

export interface HotkeyConfig {
  summonWidget: string
}

export interface LocalLlmConfig {
  runtime: LocalRuntimeType
  activeModelId: string
  port: number
  threads: number
}

export interface AppearanceConfig {
  themeMode: ThemeMode
  autoHideSeconds: number
  animationIntensity: AnimationIntensity
  widgetOpacity: number
  launchAtLogin: boolean
  widgetLocked: boolean
  widgetPosition: WidgetPosition | null
  autoListenOnSummon: boolean
  speakReplies: boolean
  voiceSpeed: number
  focusSafeOverlay: boolean
  languageMode: LanguageMode
  englishVoiceId: string
  teluguVoiceId: string
  hindiVoiceId: string
  continuousConversation: boolean
  bargeInEnabled: boolean
  preferLocalStt: boolean
  activeCharacter: string
  useCharacterPersona: boolean
  customCharacters: CharacterDefinition[]
  characterVoiceOverrides: Record<string, CharacterVoiceOverride>
}

export interface AppConfig {
  configVersion?: number
  activeProvider: ProviderType
  aiRoutingMode: AiRoutingMode
  localLlm: LocalLlmConfig
  systemPrompt: string
  gemini: GeminiConfig
  ollama: OllamaConfig
  custom: CustomProviderConfig
  hotkeys: HotkeyConfig
  appearance: AppearanceConfig
}

export interface PublicGeminiConfig {
  hasApiKey: boolean
  apiKeyPreview: string
  model: string
  customModel: string
  availableModels: string[]
}

export interface PublicCustomProviderConfig {
  baseUrl: string
  hasApiKey: boolean
  apiKeyPreview: string
  model: string
  availableModels: string[]
}

export interface PublicConfig {
  activeProvider: ProviderType
  aiRoutingMode: AiRoutingMode
  localLlm: LocalLlmConfig
  systemPrompt: string
  encryptionAvailable: boolean
  gemini: PublicGeminiConfig
  ollama: OllamaConfig
  custom: PublicCustomProviderConfig
  hotkeys: HotkeyConfig
  appearance: AppearanceConfig
}

export interface ConfigUpdatePatch {
  activeProvider?: ProviderType
  aiRoutingMode?: AiRoutingMode
  localLlm?: Partial<LocalLlmConfig>
  systemPrompt?: string
  gemini?: Partial<GeminiConfig>
  ollama?: Partial<OllamaConfig>
  custom?: Partial<CustomProviderConfig>
  hotkeys?: Partial<HotkeyConfig>
  appearance?: Partial<AppearanceConfig>
}

export type MessageSource = 'widget' | 'dashboard'

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  createdAt: number
  provider: ProviderType
  model: string
  latencyMs?: number
  source: MessageSource
  inputMode?: 'voice' | 'typed'
  sttEngine?: string
  routeUsed?: 'local' | 'cloud'
  detectedLanguage?: SpeechLanguage
  error?: string
}

export interface ChatSession {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  pinned?: boolean
  origin?: MessageSource
  messages: ChatMessage[]
}

export interface SessionsState {
  activeSessionId: string | null
  sessions: ChatSession[]
}

export interface TelemetrySnapshot {
  activeProvider: ProviderType
  activeModel: string
  status: AssistantStatus
  lastLatencyMs: number | null
  avgLatencyMs: number | null
  totalMessages: number
  cpuPercent: number
  memUsedGb: number
  memTotalGb: number
  memPercent: number
  encryptionAvailable: boolean
}

export interface ProviderTestResult {
  ok: boolean
  latencyMs: number
  message: string
  model?: string
}

export interface StreamEvent {
  sessionId: string
  messageId: string
  delta?: string
  fullContent?: string
  latencyMs?: number
  error?: string
  done?: boolean
  aborted?: boolean
}

export interface VoiceTranscribeRequest {
  audioBase64: string
  mimeType: string
  wavBase64?: string
  partial?: boolean
  language?: LanguageMode
}

export interface TtsSynthesizeOptions {
  lengthScale?: number
}

export interface VoiceTranscribeResult {
  ok: boolean
  text?: string
  engine: 'whisper-local' | 'gemini' | 'whisper' | 'windows-sapi'
  detectedLanguage?: SpeechLanguage
  error?: string
}

export interface InstalledVoiceInfo {
  id: string
  label: string
  modelFile: string
  license: string
  language?: SpeechLanguage
  source: 'bundled' | 'custom'
  ready: boolean
}

export interface VoicePackStatus {
  piperReady: boolean
  voices: InstalledVoiceInfo[]
}

export interface TtsSynthesizeResult {
  ok: boolean
  wavBase64?: string
  engine: 'piper' | 'fallback'
  error?: string
}

export interface VoiceMutationResult {
  ok: boolean
  voice?: InstalledVoiceInfo
  error?: string
}

export interface WidgetRuntimeState {
  visible: boolean
  pinned: boolean
  locked: boolean
  hasCustomPosition: boolean
  streaming: boolean
  focusSafeOverlay: boolean
  typingFocusActive: boolean
  position: WidgetPosition | null
}

export interface ConfigUpdateResult {
  config: PublicConfig
  hotkeyError?: string
}

export interface ModelListResult {
  ok: boolean
  models: string[]
  error?: string
}

export type WindowControlAction = 'minimize' | 'maximize' | 'close'

export interface SendPromptOptions {
  sessionId?: string | null
  forceNewSession?: boolean
  inputMode?: 'voice' | 'typed'
  sttEngine?: string
  detectedLanguage?: SpeechLanguage
}

export interface WhisperStatus {
  binaryReady: boolean
  modelReady: boolean
  modelName: string
  modelSizeMb: number
  threads: number
}

export interface LocalModelCatalogItem {
  id: string
  name: string
  family: string
  quantization: string
  sizeGb: number
  ramRecommendedGb: number
  languages: string[]
  summary: string
  downloaded: boolean
  active: boolean
  running: boolean
  filePath?: string
  source: 'builtin' | 'ollama'
}

export interface LocalModelDownloadProgress {
  modelId: string
  receivedBytes: number
  totalBytes: number
  percent: number
  speedMbps: number
  status: 'downloading' | 'complete' | 'canceled' | 'error'
  error?: string
}

export interface LocalAiStatus {
  llamaBinaryReady: boolean
  serverRunning: boolean
  serverStarting: boolean
  serverPort: number
  activeModelId: string
  activeRuntime: LocalRuntimeType
  ollamaReachable: boolean
  cpuCount: number
  cpuModel: string
  totalRamGb: number
  builtinModels: LocalModelCatalogItem[]
  ollamaModels: LocalModelCatalogItem[]
  whisper: WhisperStatus
  error?: string
}

export interface JarvisAPI {
  chat: {
    sendPrompt: (
      prompt: string,
      source: MessageSource,
      options?: SendPromptOptions
    ) => Promise<{ sessionId: string; userMessageId: string; assistantMessageId: string }>
    stopStream: () => Promise<void>
    onStreamEvent: (cb: (event: StreamEvent) => void) => () => void
  }
  sessions: {
    list: () => Promise<SessionsState>
    setActive: (sessionId: string) => Promise<SessionsState>
    create: (origin?: MessageSource) => Promise<SessionsState>
    updateMeta: (
      sessionId: string,
      patch: { title?: string; pinned?: boolean }
    ) => Promise<SessionsState>
    delete: (sessionId: string) => Promise<SessionsState>
    clearAll: () => Promise<SessionsState>
    onUpdated: (cb: (state: SessionsState) => void) => () => void
  }
  config: {
    get: () => Promise<PublicConfig>
    update: (patch: ConfigUpdatePatch) => Promise<ConfigUpdateResult>
    testConnection: (overridePatch?: ConfigUpdatePatch) => Promise<ProviderTestResult>
    listModels: (
      provider: ProviderType,
      overridePatch?: ConfigUpdatePatch
    ) => Promise<ModelListResult>
    onUpdated: (cb: (config: PublicConfig) => void) => () => void
  }
  widget: {
    getState: () => Promise<WidgetRuntimeState>
    notifyExitComplete: () => void
    setPinned: (pinned: boolean) => Promise<WidgetRuntimeState>
    setLocked: (locked: boolean) => Promise<WidgetRuntimeState>
    setBusy: (busy: boolean) => void
    setTypingFocus: (enabled: boolean) => Promise<WidgetRuntimeState>
    resetPosition: () => Promise<WidgetRuntimeState>
    startDrag: () => void
    moveDrag: () => void
    endDrag: () => void
    setIgnoreMouse: (ignore: boolean) => void
    dismiss: () => void
    expandToDashboard: (sessionId?: string | null) => void
    testDrop: () => void
    onPlayEnter: (cb: () => void) => () => void
    onPlayExit: (cb: () => void) => () => void
    onStateChange: (cb: (state: WidgetRuntimeState) => void) => () => void
  }
  dashboard: {
    open: (tab?: DashboardTab) => void
    onNavigate: (cb: (tab: DashboardTab) => void) => () => void
    windowControl: (action: WindowControlAction) => void
  }
  voice: {
    transcribe: (payload: VoiceTranscribeRequest) => Promise<VoiceTranscribeResult>
  }
  tts: {
    synthesize: (
      text: string,
      voiceId: string,
      options?: TtsSynthesizeOptions
    ) => Promise<TtsSynthesizeResult>
    getStatus: () => Promise<VoicePackStatus>
    importVoiceFile: () => Promise<VoiceMutationResult>
    downloadCatalogVoice: (catalogId: string) => Promise<VoiceMutationResult>
    warmup: (voiceId: string, options?: TtsSynthesizeOptions) => void
    stop: () => void
  }
  clipboard: {
    readText: () => Promise<string>
    writeText: (text: string) => Promise<void>
  }
  telemetry: {
    getSnapshot: () => Promise<TelemetrySnapshot>
  }
  localAi: {
    getStatus: () => Promise<LocalAiStatus>
    startModel: (modelId: string) => Promise<{ ok: boolean; error?: string; status: LocalAiStatus }>
    stopServer: () => Promise<LocalAiStatus>
    downloadModel: (modelId: string) => Promise<{ ok: boolean; error?: string }>
    cancelDownload: (modelId: string) => Promise<void>
    deleteModel: (modelId: string) => Promise<{ ok: boolean; error?: string; status: LocalAiStatus }>
    onDownloadProgress: (cb: (progress: LocalModelDownloadProgress) => void) => () => void
    onStatusChange: (cb: (status: LocalAiStatus) => void) => () => void
  }
}
