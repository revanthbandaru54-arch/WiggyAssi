<p align="center">
  <img src="build/logo.png" alt="WiggyAssi Logo" width="96" height="96" />
</p>

<h1 align="center">WiggyAssi</h1>

<p align="center">
  <strong>Standalone Windows Desktop AI Assistant</strong><br />
  Voice-first floating 3D companion with Gemini Voice Mode live transcription, natural offline Piper neural TTS, per-activation multi-query sessions, and a multi-provider HUD Dashboard.
</p>

<p align="center">
  <a href="https://github.com/revanthbandaru54-arch/WiggyAssi/releases/latest"><strong>Download Windows Portable EXE (WiggyAssi.exe)</strong></a>
</p>

## Character Showcase: Spidey

<p align="center">
  <img src="docs/assets/spidey-showcase.png" alt="WiggyAssi 3D Spidey Showcase — Idle, Listening with Radio Mic, and Speaking with Golden Saxophone" width="840" />
</p>

---

## Key Features

- **3D Companions (`Three.js`)**: Choose between **Spidey**, **Dr. Doom**, **J.A.R.V.I.S. Core**, **Nova**, and the sleek industrial **Aegis** mascot, or build your own **Custom Character** inside the Dashboard with live preview animation modes (`Idle`, `Mic`, `Think`, `Act`).
- **Focus-Safe ("Tab-Change Proof") Overlay (`showInactive` + `WS_EX_NOACTIVATE`)**: Summoning via hotkey, voice listening, live transcript, streaming, TTS playback, dragging, and button clicks keep your active browser tab or app focused (`0` `window.blur` or tab-switch events), with dynamic `Esc` instant exit while visible, explicit opt-in typing focus, and a 1-click `Ctrl+Shift+Space` preset.
- **Minimal Light & Dark Mode UI**: Ollama Desktop / Wispr Flow-inspired minimalist interface with a synchronized 1-click Light/Dark theme switch across both the Dashboard and floating widget.
- **Gemini Voice Mode Live Transcription**: Watch your exact spoken words appear word-by-word in real time (`You're speaking · Live`) as you talk via rolling VAD snapshots, with automatic silence detection and seamless fallback.
- **Native Telugu & Hindi + English (`Piper MIT` + On-Device `whisper.cpp`)**:
  - Built-in Telugu (`venkatesh`, `padmavathi`, CC-BY-4.0) and Hindi (`pratham`, `priyamvada`, `rohan`) neural voices alongside English (`bryce`, `norman`, `john`, `ljspeech`) — auto-selected per sentence based on Unicode script (`తెలుగు` / `हिन्दी` / English).
  - On-device multilingual speech recognition via **`whisper.cpp` (`ggml-large-v3-turbo-q5_0.bin`)** for lossless private Telugu, Hindi, and English transcripts.
- **Smart Hybrid AI Router + Built-In `llama.cpp` & Ollama Hub**:
  - Switch between **`Hybrid`**, **`Local`**, and **`Cloud`** right from the top bar or `Ctrl+Shift+M`.
  - Run GGUF models (`Gemma 3 4B IT`, `Qwen 2.5 3B`, `Qwen 2.5 7B`, `Llama 3.2 3B`) directly inside WiggyAssi with 1-click download progress bars, **or** auto-detect installed local Ollama models automatically.
- **Siri-Style Hands-Free Loop & Mid-Speech Barge-In**:
  - Continuous echo-canceled conversation automatically reopens the mic after each reply (sleeping after 12s of silence) and lets you interrupt mid-speech without clicking any button.
- **Redesigned Native Studio Dashboard + Windows Shortcuts**:
  - Raycast × Linear × Wispr Flow × Ollama minimal interface with Light/Dark mode, **`Ctrl+K` Command Palette**, **`Ctrl+N`** new chat, **`Ctrl+1`–`6`** tab switching, **`Ctrl+Shift+L/M/T`**, and **`Ctrl+M`** dictation.
  - Full SemVer milestone history maintained in **[CHANGELOG.md](CHANGELOG.md)** (`npm.cmd run version:record`).
- **Siri-Behavior Overlay + Lock/Unlock Positioning (`Alt+Space` / `Ctrl+Shift+Space`)**:
  - Click the 3D character for voice listening in Focus-Safe mode, or click **Type** / the Keyboard icon when you explicitly want to type.
  - **Position Lock / Unlock** via hover micro-controls, tray menu, or Dashboard with DPI-safe pointer-capture dragging and snap-to-corner reset.
  - Per-activation Gemini-style sessions: each widget summon starts clean with zero stale text from prior sessions.
- **Multi-Provider AI & Windows DPAPI Security**:
  - Instant switching between **Google Gemini**, **Local Ollama**, and **Custom OpenAI-Compatible** endpoints.
  - API keys encrypted locally via Windows DPAPI (`safeStorage`).

---

## System Architecture Overview

> Full diagrams (System Context, Multi-Process Security Architecture, Live Voice/TTS Sequence, and Session Lifecycle) are in **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

```mermaid
flowchart TD
  subgraph Renderer["Renderer Process (React 18 + Three.js + Web Audio)"]
    W["WidgetOverlay + Character3D (Siri Overlay & Live Transcript)"]
    D["Dashboard (Command Center, Characters, History, Settings)"]
    Audio["VoiceRecorder (VAD + 950ms Snapshots) & SpeechSpeaker (DSP + Limiter)"]
  end

  IPC["Sandboxed Preload Bridge (window.jarvisAPI · contextIsolation: true)"]

  subgraph Main["Electron Main Process (Node.js)"]
    WM["WindowManager + TrayManager"]
    PM["ProviderManager (Gemini / Ollama / Custom)"]
    VS["VoiceService (Abortable Partial & Final STT)"]
    TS["TtsService (Concurrent Piper CLI Spawner)"]
    Stores["ConfigStore (DPAPI safeStorage) + SessionStore + TelemetryService"]
  end

  W <--> Audio
  W <--> IPC
  D <--> IPC
  Audio <--> IPC
  IPC <--> WM
  IPC <--> PM
  IPC <--> VS
  IPC <--> TS
  IPC <--> Stores
```

---

## Tech Stack & Framework Selection

> Full evaluation matrices, rejected alternatives, and trade-offs are documented in **[docs/FRAMEWORK_DECISIONS.md](docs/FRAMEWORK_DECISIONS.md)**.

| Layer | Choice | Why Selected |
|---|---|---|
| **Desktop Shell** | Electron 33 | Per-pixel transparent always-on-top overlay (`setIgnoreMouseEvents`), DPI-safe cursor tracking, Windows DPAPI (`safeStorage`), and bundled Chromium Web Audio/WebGL2. |
| **Build Pipeline** | `electron-vite` 2 + Vite 5 | Compiles Main, Preload, and Renderer in one pipeline with `@shared/*` TypeScript paths and instant HMR. |
| **UI & Styling** | React 18 + TypeScript 5.7 + Tailwind CSS v3 | Strict shared IPC typing and reactive streaming/voice/telemetry state hooks. |
| **3D Engine** | Procedural Three.js 0.170 | 100% open-source code-sculpted retro characters reacting at 60fps to mic/speech amplitudes with zero copyrighted assets. |
| **Neural TTS** | Piper TTS (MIT) + Public Domain ONNX | 100% offline speech synthesis using `--length_scale` cadence control and concurrent child-process prefetching. |
| **Audio Processing** | Web Audio API | Zero-dependency 3-band EQ, smooth chamber resonance, `DynamicsCompressorNode` safety limiter, and real-time `AnalyserNode`. |
| **Testing & Packaging** | Vitest 2 + `electron-builder` 25 | Fast Vite-aligned unit tests and single-file portable Windows `.exe` builds. |

---

## Windows Setup & Commands

> **PowerShell Note:** If Windows PowerShell execution policy blocks `.ps1` shims, run `npm.cmd` / `npx.cmd` instead of bare `npm`.

1. **Install dependencies**
   ```powershell
   npm.cmd install
   ```
   *(If npm 11 holds install scripts, run `node node_modules\electron\install.js` once.)*

2. **Download open-source Piper TTS + Public Domain neural voices**
   ```powershell
   npm.cmd run setup:voices
   ```
   This downloads MIT `piper.exe` and Public Domain English voice weights into `resources/piper/` and `resources/voices/` (gitignored so the repository stays lightweight). License notes are in [resources/LICENSES.md](resources/LICENSES.md).

3. **Run in development mode**
   ```powershell
   npm.cmd run dev
   ```
   *(Or double-click `launch-dev.bat` / `launch-jarvis.bat`.)*

4. **Typecheck, unit tests & production build**
   ```powershell
   npm.cmd run typecheck
   npm.cmd run test
   npm.cmd run build
   ```

5. **Package portable Windows `.exe`** (outputs to `dist\WiggyAssi.exe`)
   ```powershell
   npm.cmd run dist:win
   ```

---

## Project Structure

- `src/main/` — Electron main process, `WindowManager`, `TrayManager`, `ProviderManager`, `VoiceService`, `TtsService`, `ConfigStore`, `SessionStore`, `TelemetryService`
- `src/preload/` — Narrow sandboxed IPC bridge (`window.jarvisAPI`)
- `src/renderer/src/` — React 18 UI (`WidgetOverlay`, `Character3D`, `Dashboard`, `CharactersView`, `CommandCenterView`, `HistoryView`, `SettingsView`, `AppearanceView`), `VoiceRecorder`, `SpeechSpeaker`
- `src/shared/` — Shared IPC types and character/DSP/voice registries
- `scripts/` — Reproducible voice pack downloader (`download-voices.mjs`) and procedural icon generator (`generate-icon.mjs`)
- `docs/` — [ARCHITECTURE.md](docs/ARCHITECTURE.md) and [FRAMEWORK_DECISIONS.md](docs/FRAMEWORK_DECISIONS.md)
- `logs/` — Local framework & engineering logs (excluded from Git via `.gitignore`)

---

## License

- Application source code: **MIT License** — see [LICENSE](LICENSE).
- Bundled voice engine & datasets: MIT (`rhasspy/piper`) & Public Domain / CC0 corpora — see [resources/LICENSES.md](resources/LICENSES.md).
