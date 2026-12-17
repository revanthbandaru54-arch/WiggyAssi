# WiggyAssi System Architecture

WiggyAssi is structured as an isolated multi-process Electron desktop runtime pairing a **Siri-style voice-first floating 3D widget** with a **multi-provider HUD Dashboard**, backed by encrypted local secret storage, local neural TTS synthesis, and live streaming AI adapters.

---

## 1. System Context Diagram

```mermaid
flowchart LR
  User["Desktop User (Voice, Hotkey Alt+Space / Ctrl+Shift+Space, Pointer Drag, Clipboard)"]

  subgraph App["WiggyAssi Desktop Runtime"]
    Overlay["Floating 3D Overlay Widget (Voice-First + Live Caption)"]
    Dashboard["HUD Command Center & Settings Dashboard"]
    Core["Electron Main Process Service Layer"]
  end

  subgraph Local["Local Host Subsystems"]
    Piper["Piper Neural TTS Engine (MIT) + Public Domain ONNX Voices"]
    Ollama["Local Ollama Runtime (localhost:11434)"]
    DPAPI["Windows DPAPI (safeStorage Key Vault)"]
    SAPI["Windows System.Speech Offline Recognizer"]
    OS["Windows Tray, Global Shortcuts & OS Telemetry"]
  end

  subgraph Cloud["Optional Cloud AI Endpoints"]
    Gemini["Google Gemini API (Chat Streaming + Live STT)"]
    OpenAI["Custom OpenAI-Compatible API (Chat + /audio/transcriptions)"]
  end

  User <-->|"Voice Mic, Live Transcript & Spoken Audio"| Overlay
  User <-->|"Sessions, Character Studio & Provider Settings"| Dashboard
  Overlay <-->|"IPC Bridge"| Core
  Dashboard <-->|"IPC Bridge"| Core

  Core <-->|"WAV Synthesis via Stdin/Stdout"| Piper
  Core <-->|"Local NDJSON Streaming"| Ollama
  Core <-->|"Encrypt / Decrypt API Keys"| DPAPI
  Core <-->|"Offline Dictation Fallback"| SAPI
  Core <-->|"Window Positioning, Tray & Stats"| OS
  Core <-->|"HTTPS SSE Stream & Verbatim Audio"| Gemini
  Core <-->|"HTTPS SSE Stream & Whisper Audio"| OpenAI
```

---

## 2. System Architecture Diagram (Process & Security Boundaries)

```mermaid
flowchart TD
  subgraph Renderer["Renderer Process (Chromium · contextIsolation: true · sandbox: true)"]
    Widget["WidgetOverlay.tsx (Siri Voice Loop + Live Transcript + Per-Activation Thread)"]
    Char3D["Character3D.tsx (Three.js 110x120 Retro Pixelated Viewport)"]
    Recorder["VoiceRecorder (MediaRecorder + VAD + 950ms Live Snapshots)"]
    Speaker["SpeechSpeaker (Chunker + Prefetch Queue + Web Audio DSP + Limiter)"]
    Dash["Dashboard.tsx (Command Center, CharactersView, HistoryView, SettingsView, AppearanceView)"]
  end

  Preload["Sandboxed Preload Bridge (src/preload/index.ts -> window.jarvisAPI)"]

  subgraph Main["Electron Main Process (Node.js Host Integration)"]
    WinMgr["WindowManager (workArea Bounds, Pointer-Capture Drag, Blur Guard)"]
    TrayMgr["TrayManager (Silent Resident Tray Menu & Lock/Unlock Toggle)"]
    ProvMgr["ProviderManager (Gemini, Ollama, OpenAI-Compatible Adapters)"]
    VoiceSvc["VoiceService (Abortable Partial/Final STT Router)"]
    TtsSvc["TtsService (Concurrent Child Set -> Piper CLI Spawner)"]
    SessStore["SessionStore (Multi-Query Thread & JSON Persistence)"]
    CfgStore["ConfigStore (DPAPI safeStorage Encryption & Schema Merge)"]
    TelSvc["TelemetryService (CPU, RAM & Provider Latency Snapshot)"]
  end

  Widget --> Char3D
  Widget --> Recorder
  Widget --> Speaker
  Widget <-->|"Typed IPC"| Preload
  Dash <-->|"Typed IPC"| Preload
  Speaker <-->|"tts:synthesize / tts:stop"| Preload
  Recorder <-->|"voice:transcribe"| Preload

  Preload <-->|"ipcMain / ipcRenderer"| WinMgr
  Preload <-->|"chat:send-prompt / chat:stream"| ProvMgr
  Preload <-->|"voice:transcribe"| VoiceSvc
  Preload <-->|"tts:*"| TtsSvc
  Preload <-->|"sessions:*"| SessStore
  Preload <-->|"config:*"| CfgStore
  Preload <-->|"telemetry:get"| TelSvc
  WinMgr <--> TrayMgr
  ProvMgr --> SessStore
  CfgStore --> ProvMgr
  CfgStore --> VoiceSvc
```

---

## 3. Real-Time Voice, Live Transcript & Speech Pipeline

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant W as WidgetOverlay
  participant R as VoiceRecorder
  participant V as VoiceService
  participant P as ProviderManager
  participant S as SpeechSpeaker
  participant T as TtsService (Piper)

  U->>W: Summon Widget (Hotkey / Tray)
  W->>R: start(silenceMs=1300, liveSnapshotIntervalMs=950)
  loop Every 950ms while speech is active
    R-->>W: onLiveSnapshot(audioBase64)
    W->>V: voice:transcribe(partial=true)
    Note over V: AbortController cancels any older in-flight partial request
    V-->>W: Verbatim words spoken so far
    W-->>U: Update "You're speaking · Live" word-by-word card
  end

  R-->>W: onSpeechEnd (1300ms trailing silence)
  W->>V: voice:transcribe(partial=false, wav + webm)
  V-->>W: Final verbatim transcript (or fallback to captured live text)
  W->>P: chat:sendPrompt(text, sessionId / forceNewSession)

  loop Token streaming
    P-->>W: chat:stream delta
    W->>S: enqueueDelta(fullContent, done)
    S->>S: extractSpeakableChunk() skips Dr., 1., 3.14, npm.cmd
    S->>T: synthesize(chunk N, lengthScale) + prefetch(chunk N+1)
    T-->>S: WAV Base64 (--length_scale, --noise_scale 0.62)
    S-->>U: Web Audio EQ + DynamicsCompressorNode + Live "Spoken Out" Caption
  end
```

---

## 4. Per-Activation Widget Session Lifecycle

```mermaid
stateDiagram-v2
  [*] --> Hidden: Silent Tray Startup
  Hidden --> ActiveFresh: Summon Hotkey or Tray Click (clearWidgetConversation)
  ActiveFresh --> ActiveSession: First Query Sent (forceNewSession=true)
  ActiveSession --> ActiveSession: Follow-Up Queries (same widgetSessionId)
  ActiveFresh --> Closing: Dismiss / Blur Timeout (Zero Empty Sessions Saved)
  ActiveSession --> Closing: Dismiss / Blur While Idle (Session Saved in History)
  Closing --> Hidden: Exit Animation Complete -> Wipe Local Widget UI State
```

---

## 5. Security & Isolation Design

- **Zero Node in Renderer**: Both `widget` and `dashboard` BrowserWindows enforce `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true`.
- **Single Narrow Preload Surface**: Only the explicitly typed `window.jarvisAPI` contract (`src/preload/index.ts`) is exposed across process boundaries.
- **Encrypted API Credentials**: Provider keys are encrypted at rest using Electron `safeStorage` (Windows DPAPI) inside `ConfigStore` (`src/main/configStore.ts`), and `PublicConfig` returned to the renderer omits raw decrypted credentials in favor of masked previews.
- **Aborted Stale Requests & Safe Subprocess Management**: `VoiceService` cancels superseded partial STT HTTP requests via `AbortController`, and `TtsService` tracks all spawned `piper.exe` subprocesses in `activeChildren` with immediate cleanup on barge-in or dismissal.
