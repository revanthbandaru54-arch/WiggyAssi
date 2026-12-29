<p align="center">
  <img src="build/logo.png" alt="WiggyAssi Logo" width="96" height="96" />
</p>

<h1 align="center">WiggyAssi</h1>

<p align="center">
  <strong>Standalone Windows Desktop AI Assistant</strong><br />
  Voice-first floating companions (including realistic web-drop Spider-Man and orbital mecha-bot Dexter), native English/Telugu/Hindi Piper neural TTS, on-demand Whisper STT, hybrid local + cloud AI, and the frameless <strong>WiggyAssi Studio</strong> Dashboard.
</p>

<p align="center">
  <a href="https://github.com/revanthbandaru54-arch/WiggyAssi/releases/latest"><strong>Download Latest Release (Setup Installer &amp; Portable EXE)</strong></a>
</p>

## Character Showcase

<p align="center">
  <img src="docs/assets/spidey-showcase.png" alt="WiggyAssi Companion Showcase" width="840" />
</p>

---

## Downloads

| Edition | File Pattern | Best For |
|---|---|---|
| **Windows Setup Installer** | `WiggyAssi-Setup-<version>.exe` | Guided installation with Start Menu/Desktop shortcuts, Piper TTS, `llama.cpp`, verified voices, and frameless **Setup Studio** that downloads your chosen `whisper.cpp` tier online. |
| **Portable Edition** | `WiggyAssi-Portable-<version>.exe` | Zero-install standalone executable with isolated per-launch unpacking for safe repeated or concurrent launches. |

---

## Key Features

- **7 Built-In Animated Companions & Custom Builder**:
  - **Spidey** (`Classic Retro` — Three.js pixelated web-slinger with radio mic & jazz sax).
  - **Spidey · Web-Drop** (`Realistic Web-Drop` — photorealistic inverted transparent renders with straight-down web-line rappel physics, brushed-chrome retro radio mic, golden brass saxophone, pulsing acoustic wave rings, Spider-Sense bolts, and floating music notes).
  - **Dexter** (`Orbital Mecha-Bot` — hovering pearl-white & gunmetal PBR drone with dynamic glowing cyan LED visor, dorsal thrusters, claws, and tilted orbiting rings).
  - **Dr. Doom**, **J.A.R.V.I.S. Core**, **Nova**, and **Aegis**, plus a **Custom Character Builder** with live `Idle` / `Mic` / `Thinking` / `Act` / `Drop` previews.
- **Frameless WiggyAssi Studio Dashboard**:
  - Modern **`Plus Jakarta Sans`** typography, obsidian-crimson matte-glass dark mode and synchronized Light mode, custom titlebar, and two-tier navigation.
  - **Overview**: Live 270° glowing radial dials, vertical gradient area sparklines, **Speech Stack** status block (`Piper TTS` + `Whisper STT`), Quick Command box, and focused **`AI & Voice`** / **`Engine`** control panels (keeping widget-appearance controls neatly inside **Settings → Hotkeys & Layout**).
  - **3-Zone Command Center**: Searchable pinned-first session rail, live telemetry strip, 6-card multilingual Command Deck, multiline composer, per-message Read Aloud, and collapsible Mission Controls inspector.
  - **Local AI & Models Hub**, **Characters Studio**, **Session History**, **Settings**, and **`Ctrl+K` Command Palette**.
- **Native English, Telugu (`తెలుగు`) & Hindi (`हिन्दी`) Voice Pipeline**:
  - **Warm Persistent Piper TTS Pool** (MIT engine + Public Domain HQ English voices `cori`/`ljspeech-hq`, CC-BY-4.0 Telugu `venkatesh`/`padmavathi`, and Hindi `pratham`/`priyamvada`) with automatic per-sentence Unicode script detection, **Voice Speed** control (`0.80×`–`1.50×`), and Web Audio mastering.
  - **On-Demand Multi-Tier Whisper STT (`whisper.cpp`)**: Choose **Base**, **Small**, **Large v3 Turbo Q5** (recommended), **Large v3 Full Q5**, or **Cloud STT Only** inside Setup Studio.
  - **Live Verbatim Transcript & Spoken Captions**: Displays exact heard words in real time plus word-by-word spoken captions.
- **Smart Hybrid AI Routing (`Hybrid` / `Local` / `Cloud`)**:
  - Built-in **`llama.cpp`** GGUF runner with download progress/cancel, automatic local **Ollama** model discovery, **Google Gemini** streaming, and **Custom OpenAI-Compatible** endpoints.
  - API credentials encrypted locally via Windows DPAPI (`safeStorage`).
- **Focus-Safe ("Tab-Change Proof") Overlay & Hands-Free Barge-In**:
  - Non-activating overlay (`WS_EX_NOACTIVATE` + `showInactive`) keeps your active browser tab or app focused during summoning, listening, streaming, and playback.
  - Echo-canceled **Barge-In** lets you interrupt mid-response by speaking or clicking the companion; **Hands-Free Loop** automatically reopens the mic after each reply.
  - Global **`Esc`** exit while visible, DPI-safe **Lock / Unlock** dragging, and per-activation clean multi-query sessions.

---

## System Architecture Overview

> Full diagrams (System Context, Multi-Process Security Architecture, Real-Time Voice/TTS/Barge-In Sequence, and Session Lifecycle) are in **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

```mermaid
flowchart TD
  subgraph Renderer["Renderer Process (React 18 + Three.js + 60fps Physics Rig + Web Audio)"]
    W["WidgetOverlay (Focus-Safe Voice Loop & Captions)"]
    C["Companions (Character3D · SpideyWebDrop3D · DexterBot3D · AegisMascot)"]
    D["WiggyAssi Studio (Overview · Command Center · Local AI · Characters · Settings)"]
    Audio["VoiceRecorder / BargeInMonitor & SpeechSpeaker (DSP + Limiter)"]
  end

  IPC["Sandboxed Preload Bridge (window.jarvisAPI · contextIsolation: true)"]

  subgraph Main["Electron Main Process (Node.js)"]
    WM["WindowManager (Overlay · Studio · SetupWizard) + TrayManager"]
    PM["ProviderManager (Hybrid Router: Gemini / llama.cpp / Ollama / Custom)"]
    VS["VoiceService (Hybrid STT + On-Demand Multi-Tier whisper.cpp)"]
    TS["TtsService (Warm LRU Piper Worker Pool)"]
    LLM["LocalLlmManager (GGUF Catalog + Ollama Discovery)"]
    Stores["ConfigStore (DPAPI safeStorage) + SessionStore + TelemetryService"]
  end

  W --> C
  W <--> Audio
  W <--> IPC
  D <--> IPC
  Audio <--> IPC
  IPC <--> WM
  IPC <--> PM
  IPC <--> VS
  IPC <--> TS
  IPC <--> LLM
  IPC <--> Stores
```

---

## Tech Stack

> Detailed rationale and alternatives evaluated are in **[docs/FRAMEWORK_DECISIONS.md](docs/FRAMEWORK_DECISIONS.md)**.

| Layer | Technology | Role |
|---|---|---|
| **Desktop Shell** | Electron 33 | Multi-window Focus-Safe transparent overlay, frameless Studio/Setup windows, Windows DPAPI (`safeStorage`), and tray integration. |
| **Build Pipeline** | `electron-vite` 2 + Vite 5 | Unified compilation for Main, Preload, Renderer, and bundled companion media assets. |
| **UI & Styling** | React 18 + TypeScript 5.7 + Tailwind CSS v3 + `Plus Jakarta Sans` | End-to-end typed IPC, Light/Dark themes, SVG radial dials, and gradient area sparklines. |
| **Companion Engines** | Three.js 0.170 + 60fps Physics Sprite Rig | Retro flat-shaded 3D rigs, PBR studio-lit `DexterBot3D`/`AegisMascot`, and photorealistic transparent `SpideyWebDrop3D`. |
| **Neural TTS** | Piper TTS (MIT) + Public Domain / CC-BY-4.0 ONNX | Offline warm worker pool across English, Telugu, and Hindi with Web Audio mastering. |
| **STT & Local AI** | `whisper.cpp` (on-demand) + `llama.cpp` + Ollama | Private multilingual speech recognition and local GGUF inference alongside cloud APIs. |
| **Testing & Packaging** | Vitest 2 + `electron-builder` 25 | Fast unit tests plus Portable `.exe` (`unpackDirName: true`) and lightweight NSIS Setup Installer. |

---

## Windows Setup & Commands

> **PowerShell Tip:** If execution policy blocks `.ps1` shims, use `npm.cmd` / `npx.cmd`.

1. **Install dependencies**
   ```powershell
   npm.cmd install
   ```

2. **Download open-source Piper TTS & neural voices** *(gitignored)*
   ```powershell
   npm.cmd run setup:voices
   ```
   License details are in [resources/LICENSES.md](resources/LICENSES.md).

3. **Optional: Download local AI runtimes (`whisper.cpp` & `llama.cpp`)** *(gitignored)*
   ```powershell
   npm.cmd run setup:local-ai
   ```

4. **Development mode**
   ```powershell
   npm.cmd run dev
   ```

5. **Typecheck, unit tests & production build**
   ```powershell
   npm.cmd run typecheck
   npm.cmd run test
   npm.cmd run build
   ```

6. **Build distributables**
   ```powershell
   npm.cmd run dist:win     # Portable executable -> dist\WiggyAssi.exe
   npm.cmd run dist:setup   # Windows Setup Installer (online Whisper) -> dist\WiggyAssi-Setup-<version>.exe
   ```

7. **Record a version checkpoint**
   ```powershell
   npm.cmd run version:record -- --type auto --title "Milestone summary" --items "feat: ...; fix: ..."
   ```

---

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Alt+Space` / `Ctrl+Shift+Space` | Summon or dismiss floating companion overlay |
| `Esc` | Dismiss overlay immediately while visible |
| `Ctrl+K` | Open Command Palette |
| `Ctrl+N` | Start a new chat session |
| `Ctrl+0` – `Ctrl+6` | Switch views (Overview, Command Center, Local AI, Characters, Settings, History, Hotkeys & Layout) |
| `Ctrl+M` | Start / stop voice dictation |
| `Ctrl+Shift+L` | Cycle language mode (`Auto` / `తెలుగు` / `हिन्दी` / `English`) |
| `Ctrl+Shift+M` | Cycle AI routing mode (`Hybrid` / `Local` / `Cloud`) |
| `Ctrl+Shift+T` | Toggle Light / Dark theme |

---

## Project Structure

- `src/main/` — Electron main process (`WindowManager`, `TrayManager`, `ProviderManager`, `LocalLlmManager`, `VoiceService`, `TtsService`, `ConfigStore`, `SessionStore`, `TelemetryService`)
- `src/preload/` — Narrow sandboxed IPC bridge (`window.jarvisAPI`)
- `src/renderer/src/` — React 18 UI (`Dashboard`, `PerformanceView`, `TelemetryControls`, `CommandCenterView`, `LocalModelsView`, `CharactersView`, `HistoryView`, `SettingsView`, `AppearanceView`, `SetupWizard`, `WidgetOverlay`), companion rigs (`Character3D`, `SpideyWebDrop3D`, `DexterBot3D`, `AegisMascot`), bundled assets, and audio pipelines
- `src/shared/` — Shared IPC types, Whisper model catalog, and character/voice/DSP registries
- `scripts/` — Voice/local-AI downloaders, icon/installer artwork generators, and SemVer changelog recorder
- `build/` — App icons and NSIS Setup installer script/artwork
- `docs/` — [ARCHITECTURE.md](docs/ARCHITECTURE.md) and [FRAMEWORK_DECISIONS.md](docs/FRAMEWORK_DECISIONS.md)
- `logs/` — Local engineering logs (excluded from Git via `.gitignore`)

---

## License

- Application source code: **MIT License** — see [LICENSE](LICENSE).
- Local voice & AI engines/datasets: See [resources/LICENSES.md](resources/LICENSES.md).
