# Framework Selection & Architectural Decisions

This document explains the reasoning behind each core framework, runtime, and architectural choice in **WiggyAssi v2.5.0**, along with alternatives considered and trade-offs accepted.

---

## 1. Desktop Runtime: Electron 33 (`electron` + `electron-builder`)

- **Alternatives Considered:** Tauri 2 (Rust + WebView2), Python PySide6 / CustomTkinter, WPF/.NET.
- **Why Selected:**
  - **Multi-window overlay & Focus-Safe control:** Supports a frameless, always-on-top, per-pixel transparent overlay (`WS_EX_NOACTIVATE` / `focusable: false` / `showInactive()`) with click-through transparent regions (`setIgnoreMouseEvents(true, { forward: true })`) and DPI-safe cursor tracking alongside frameless **WiggyAssi Studio** and **Setup Studio** windows.
  - **Consistent Chromium Web Audio & WebGL2:** Guarantees uniform `AudioContext`, `MediaRecorder`, `BiquadFilterNode`, `DynamicsCompressorNode`, and WebGL2 behavior across Windows systems without WebView version drift.
  - **Built-in OS security:** Native `safeStorage` integrates directly with Windows DPAPI for encrypting provider keys at rest.
- **Trade-off & Mitigation:** Larger runtime than Tauri; mitigated via zero native C++ npm add-ons, a lightweight NSIS installer that downloads Whisper models on demand, and isolated per-launch portable unpacking (`portable.unpackDirName: true`) to prevent file-locking conflicts across concurrent launches.

---

## 2. Build Tooling: `electron-vite` 2 + Vite 5

- **Alternatives Considered:** Manual Webpack configs, Electron Forge Webpack, Next.js wrappers.
- **Why Selected:**
  - Compiles **Main**, **Preload**, and **Renderer** (plus statically imported companion media assets) in one unified pipeline with shared `@shared/*` TypeScript path aliases and fast HMR.
  - Avoids unnecessary SSR server overhead since Electron's Main Process provides the local secure backend directly.

---

## 3. UI & Design System: React 18 + TypeScript 5.7 + Tailwind CSS v3

- **Alternatives Considered:** Vue 3, Svelte 5, Vanilla DOM, CSS Modules.
- **Why Selected:**
  - Strict TypeScript across `tsconfig.node.json` and `tsconfig.web.json` enforces a single contract (`src/shared/types.ts`) between Main IPC handlers, `preload/index.ts`, and React views.
  - React hooks cleanly manage streaming token updates, rolling telemetry history ring buffers, partial voice transcripts, and barge-in state transitions.
  - CSS custom properties (`--app-*`) pair with **`Plus Jakarta Sans`** typography and Tailwind utilities to drive synchronized obsidian-crimson Dark mode and crisp Light mode across all windows.
  - Overview **Radial Dials** and **Area Sparklines** use pure SVG (`TelemetryControls.tsx`) with vertical `<linearGradient>` fills and zero heavy charting library dependencies.

---

## 4. Multi-Style Companion Engine: Three.js + 60fps Physics Sprite Rig

- **Alternatives Considered:** Single static GIF approach, external heavy FBX/GLTF rigs, Babylon.js, Lottie.
- **Why Selected:**
  - **Classic Retro 3D (`Character3D.tsx`)**: Procedurally sculpted flat-shaded Three.js companions (**Spidey**, **Dr. Doom**, **J.A.R.V.I.S. Core**, **Nova**) with `NearestFilter` textures and negligible GPU cost.
  - **Modern PBR 3D (`DexterBot3D.tsx`, `AegisMascot.tsx`)**: Anti-aliased physically based materials with lightweight procedural `PMREMGenerator` softbox studio environments and dynamic `CanvasTexture` optics.
  - **Photorealistic Physics Rig (`SpideyWebDrop3D.tsx`)**: Uses cleanly chroma-keyed transparent studio renders (`idle`, `listening`, `speaking`) animated at 60fps via `requestAnimationFrame` spring/pendulum rappel physics and reactive SVG props (acoustic wave rings, Spider-Sense bolts, floating music notes) — achieving cinema-grade realism without heavy 3D shader/mesh overhead.

---

## 5. Offline Neural TTS: Warm Piper Worker Pool + Web Audio Mastering

- **Alternatives Considered:** Browser `speechSynthesis`, paid cloud TTS APIs, heavy GPU-only TTS models.
- **Why Selected:**
  - **Privacy & zero per-token cost:** Piper (MIT) runs 100% locally via ONNX Runtime with audited English, Telugu (`CC-BY-4.0`), and Hindi (`AI4Bharat` / `IITM`) voice models.
  - **Low latency without pitch warping:** A bounded LRU pool of warm `piper.exe --json-input` workers avoids repeated model reloads while respecting each voice's native `.onnx.json` calibration and `--length_scale` speed control.
  - **Clean mastering chain:** Native Web Audio API decodes WAV buffers in memory through a 75 Hz high-pass filter, gentle EQ/high-shelf, optional subtle mask impulse, soft `DynamicsCompressorNode` limiter, and `AnalyserNode` for live animations and word-by-word captions.

---

## 6. Speech Input, Barge-In & Smart Hybrid AI

- **Alternatives Considered:** Chromium `webkitSpeechRecognition`, cloud-only LLM/STT, bundled multi-gigabyte monolithic installer.
- **Why Selected:**
  - **Reliable voice input (`VoiceRecorder` + `VoiceService`):** Local `MediaRecorder` + RMS VAD + rolling snapshots work consistently in Electron without proprietary browser keys.
  - **Best accuracy across EN / TE / HI:** Hybrid mode balances fast multimodal STT with on-demand multi-tier `whisper.cpp` (`Base`, `Small`, `Large v3 Turbo Q5`, `Large v3 Full Q5`), backed by symmetric per-turn language enforcement to prevent cross-language drift.
  - **Continuous natural interruption (`BargeInMonitor`):** Speech-band bandpass filtering plus an adaptive EMA echo floor monitors mic input continuously during thinking, streaming, and speaking so users can interrupt naturally without clicking buttons.
  - **Local + Cloud AI (`LocalLlmManager` + `ProviderManager`):** Built-in `llama.cpp` GGUF management and Ollama auto-discovery give users full offline control alongside Gemini and Custom OpenAI-compatible APIs.

---

## 7. Testing & Dual Windows Packaging: Vitest 2 + `electron-builder` 25

- **Alternatives Considered:** Jest, Mocha, monolithic offline-only installer.
- **Why Selected:**
  - **Vitest** shares Vite's exact TypeScript module graph and aliases (`@shared/*`) for fast verification of SSE/NDJSON parsers, PCM WAV encoding, Indic/English speech chunking, language detection, config migrations, adaptive barge-in thresholds, and radial dial geometry.
  - **Dual packaging:** Ships both a lightweight **NSIS Setup Installer** (bundling Piper, `llama.cpp`, and voices while downloading the selected Whisper tier online in Setup Studio) and a standalone **Portable `.exe`** with `portable.unpackDirName: true` for isolated, conflict-free launches.
