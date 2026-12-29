# WiggyAssi System Architecture

WiggyAssi is a multi-process Electron desktop runtime pairing a **Focus-Safe floating companion overlay** with the frameless **WiggyAssi Studio Dashboard** and **Interactive Setup Studio**, backed by encrypted local secret storage, warm neural TTS pooling, on-demand multilingual Whisper STT, and hybrid local/cloud AI routing.

---

## 1. System Context Diagram

```mermaid
flowchart LR
  User["Desktop User (Voice, Global Hotkey, Esc, Pointer Drag, Clipboard)"]

  subgraph App["WiggyAssi Desktop Runtime"]
    Overlay["Floating Companion Overlay (Focus-Safe Voice-First + Live Captions)"]
    Studio["WiggyAssi Studio Dashboard (Overview · Command Center · Local AI · Characters)"]
    Setup["Interactive Setup Studio (#setup · Online Whisper Tier Picker)"]
    Core["Electron Main Process Service Layer"]
  end

  subgraph Local["Local Host Subsystems"]
    Piper["Piper Neural TTS (MIT) · Warm LRU Worker Pool (EN / TE / HI)"]
    Whisper["whisper.cpp On-Demand STT (Base / Small / Large v3 Turbo / Full)"]
    Llama["Built-in llama.cpp GGUF Server & Ollama Auto-Discovery"]
    DPAPI["Windows DPAPI (safeStorage Key Vault)"]
    SAPI["Windows System.Speech Offline Recognizer"]
    OS["Windows Tray, Global Shortcuts & Live System Telemetry"]
  end

  subgraph Cloud["Optional Cloud AI Endpoints"]
    Gemini["Google Gemini API (Streaming Chat + Multimodal STT)"]
    OpenAI["Custom OpenAI-Compatible API (Chat + /audio/transcriptions)"]
  end

  User <-->|"Voice Mic, Barge-In, Live Captions & Spoken Audio"| Overlay
  User <-->|"Telemetry, Chat Sessions, Models & Settings"| Studio
  User <-->|"First-Run Setup & Whisper Tier Download"| Setup
  Overlay <-->|"IPC Bridge"| Core
  Studio <-->|"IPC Bridge"| Core
  Setup <-->|"IPC Bridge"| Core

  Core <-->|"JSON Stdin/Stdout WAV Synthesis"| Piper
  Core <-->|"Local Multilingual Transcription"| Whisper
  Core <-->|"Local NDJSON / OpenAI Streaming"| Llama
  Core <-->|"Encrypt / Decrypt API Keys"| DPAPI
  Core <-->|"Offline Dictation Fallback"| SAPI
  Core <-->|"Window Bounds, Focus-Safe Tray & Stats"| OS
  Core <-->|"HTTPS SSE Stream & Verbatim Audio"| Gemini
  Core <-->|"HTTPS SSE Stream & Audio"| OpenAI
```

---

## 2. Multi-Process Security & Component Architecture

```mermaid
flowchart TD
  subgraph Renderer["Renderer Process (Chromium · contextIsolation: true · sandbox: true)"]
    Widget["WidgetOverlay.tsx (Siri Voice Loop · Captions · Per-Activation Thread)"]
    Companions["Character3D.tsx · SpideyWebDrop3D.tsx · DexterBot3D.tsx · AegisMascot.tsx"]
    Recorder["VoiceRecorder & BargeInMonitor (VAD · Adaptive Echo Floor · Snapshots)"]
    Speaker["SpeechSpeaker (Chunker · Prefetch · Web Audio Mastering · Captions)"]
    Dash["Dashboard.tsx (PerformanceView · CommandCenterView · LocalModelsView · CharactersView · HistoryView · SettingsView · AppearanceView)"]
    Wizard["SetupWizard.tsx (#setup)"]
  end

  Preload["Sandboxed Preload Bridge (src/preload/index.ts -> window.jarvisAPI)"]

  subgraph Main["Electron Main Process (Node.js Host Integration)"]
    WinMgr["WindowManager (WS_EX_NOACTIVATE Overlay · Frameless Studio & Setup · Dynamic Esc)"]
    TrayMgr["TrayManager (Silent Resident Tray · Focus-Safe & Lock Toggles)"]
    ProvMgr["ProviderManager (Hybrid Router: Gemini / llama.cpp / Ollama / Custom)"]
    LocalMgr["LocalLlmManager (GGUF Catalog · Download Progress · Ollama Discovery)"]
    VoiceSvc["VoiceService (Hybrid STT · On-Demand whisper.cpp Runtime & Models)"]
    TtsSvc["TtsService (Warm LRU Piper Pool · Pre-Warm & Cancel)"]
    SessStore["SessionStore (Multi-Query Thread & JSON Persistence)"]
    CfgStore["ConfigStore (DPAPI safeStorage · Schema Migrations)"]
    TelSvc["TelemetryService (CPU, RAM & Provider Latency Snapshots)"]
  end

  Widget --> Companions
  Widget --> Recorder
  Widget --> Speaker
  Widget <-->|"Typed IPC"| Preload
  Dash <-->|"Typed IPC"| Preload
  Wizard <-->|"Typed IPC"| Preload
  Speaker <-->|"tts:synthesize / tts:warmup / tts:stop"| Preload
  Recorder <-->|"voice:transcribe"| Preload

  Preload <-->|"ipcMain / ipcRenderer"| WinMgr
  Preload <-->|"chat:send-prompt / chat:stream"| ProvMgr
  Preload <-->|"local-ai:*"| LocalMgr
  Preload <-->|"voice:transcribe / whisper:*"| VoiceSvc
  Preload <-->|"tts:*"| TtsSvc
  Preload <-->|"sessions:*"| SessStore
  Preload <-->|"config:*"| CfgStore
  Preload <-->|"telemetry:get"| TelSvc
  WinMgr <--> TrayMgr
  ProvMgr --> LocalMgr
  ProvMgr --> SessStore
  CfgStore --> ProvMgr
  CfgStore --> VoiceSvc
```

---

## 3. Real-Time Voice, Live Transcript, TTS & Barge-In Pipeline

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant W as WidgetOverlay
  participant R as VoiceRecorder / BargeInMonitor
  participant V as VoiceService
  participant P as ProviderManager
  participant S as SpeechSpeaker
  participant T as TtsService (Warm Piper Pool)

  U->>W: Summon Overlay (Hotkey / Tray, showInactive WS_EX_NOACTIVATE)
  W->>T: tts:warmup (background worker priming)
  W->>R: start(silenceMs=1300, liveSnapshotIntervalMs=1050)

  loop While user speaks
    R-->>W: onLiveSnapshot(audioBase64)
    W->>V: voice:transcribe(partial=true, languageMode)
    Note over V: AbortController cancels any older in-flight partial request
    V-->>W: Verbatim partial transcript
    W-->>U: Update live word-by-word transcript card
  end

  R-->>W: onSpeechEnd (trailing silence)
  W->>V: voice:transcribe(partial=false)
  V-->>W: Final text + detectedLanguage (en / te / hi)
  W->>P: chat:sendPrompt(text, sessionId / forceNewSession, detectedLanguage)

  par Token streaming & speech synthesis
    P-->>W: chat:stream delta (per-turn language rule enforced)
    W->>S: enqueueDelta(fullContent, done)
    S->>S: extractSpeakableChunk() (EN + Devanagari Danda)
    S->>T: synthesize(chunk N) + prefetch(chunk N+1)
    T-->>S: WAV Base64 from warm Piper worker
    S-->>U: Web Audio Mastering + Live "Spoken Out" Caption
  and Continuous adaptive interruption
    R->>R: Speech-band bandpass + EMA echo floor check
    opt User speaks or clicks companion mid-response
      R-->>W: onBargeIn(existingStream)
      W->>S: stop() & suppress aborted message ID
      W->>P: chat:stopStream()
      W->>R: Seamless mic handoff for next query
    end
  end

  S-->>W: onPlaybackComplete -> auto-reopen mic (hands-free loop)
```

---

## 4. Per-Activation Widget Session Lifecycle

```mermaid
stateDiagram-v2
  [*] --> Hidden: Silent Tray Startup
  Hidden --> ActiveFresh: Summon Hotkey or Tray Click (clearWidgetConversation)
  ActiveFresh --> ActiveSession: First Query Sent (forceNewSession=true)
  ActiveSession --> ActiveSession: Follow-Up Queries (same widgetSessionId)
  ActiveFresh --> Closing: Dismiss / Esc / Silence Timeout (No Empty Session Saved)
  ActiveSession --> Closing: Dismiss / Esc / Idle (Saved in Session History)
  Closing --> Hidden: Exit Animation Complete -> Clear Overlay UI State
```

---

## 5. Security, Focus & Process Isolation

- **Zero Node in Renderer**: `widget`, `dashboard`, and `setup` windows enforce `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true`.
- **Narrow Typed Preload Surface**: Only explicitly declared `window.jarvisAPI` methods (`src/preload/index.ts`) cross process boundaries.
- **Encrypted API Credentials**: Provider keys are encrypted at rest via Electron `safeStorage` (Windows DPAPI) inside `ConfigStore`; `PublicConfig` exposes masked previews only.
- **Focus-Safe Window Discipline**: The overlay launches with `focusable: false` and `showInactive()` plus click-through transparent padding so active apps never lose keyboard focus; global `Escape` is registered dynamically only while the overlay is visible.
- **Safe Subprocess Lifecycle**: `TtsService` manages bounded warm Piper workers (`activeChildren`), `VoiceService` aborts stale STT requests via `AbortController`, and `LocalLlmManager` cleanly stops spawned `llama-server.exe` instances on exit.
