# Framework Selection & Architectural Decisions

This document records the exact reasoning behind each core framework and library selected for **WiggyAssi**, along with the alternatives evaluated and the trade-offs accepted.

---

## 1. Desktop Runtime: Electron 33 (`electron` + `electron-builder`)

- **Alternatives Considered:** Tauri 2 (Rust + WebView2), Python PySide6 / CustomTkinter, WPF/.NET C#.
- **Why Selected:**
  - **Multi-window transparent overlay control:** WiggyAssi needs a frameless, always-on-top, per-pixel transparent widget (`setIgnoreMouseEvents(true, { forward: true })`) with DPI-safe screen cursor tracking (`screen.getCursorScreenPoint()`) alongside a separate HUD Dashboard window and native Windows tray icon (`Tray`). Electron exposes deterministic Win32 window handles and pointer/focus controls out of the box.
  - **Unified Web Audio + WebGL2 runtime:** Bundled Chromium guarantees consistent `AudioContext`, `MediaRecorder` (`audio/webm;codecs=opus`), `BiquadFilterNode`, `DynamicsCompressorNode`, and WebGL2 pixel-art rendering across Windows 10/11 machines without Edge WebView2 version drift.
  - **Native OS security primitives:** Built-in `safeStorage` uses Windows DPAPI directly without external Rust crates or native bindings.
- **Trade-off & Mitigation:** Larger installer binary (`~71 MB` portable `.exe`) than Tauri; mitigated by keeping zero native C++ npm add-ons and shipping single-file portable packaging via `electron-builder`.

---

## 2. Build Tooling: `electron-vite` 2 + Vite 5

- **Alternatives Considered:** Manual Webpack configs, Electron Forge Webpack template, Next.js custom Electron wrapper.
- **Why Selected:**
  - `electron-vite` compiles **Main** (`out/main/index.js`), **Preload** (`out/preload/index.js`), and **Renderer** (`out/renderer/`) in one fast pipeline with shared path aliases (`@shared/*`) and sub-second HMR during development.
  - Next.js SSR adds unnecessary server overhead inside a local desktop binary where Electron's Main Process already acts as the secure backend.

---

## 3. UI & Styling Stack: React 18 + TypeScript 5.7 + Tailwind CSS v3 + `lucide-react`

- **Alternatives Considered:** Vue 3, Svelte 5, Vanilla DOM, CSS Modules.
- **Why Selected:**
  - Strict end-to-end TypeScript (`tsconfig.node.json` + `tsconfig.web.json`) enforces a single contract (`src/shared/types.ts`) across Main IPC handlers, `preload/index.ts`, and React components.
  - React 18 hooks cleanly coordinate dual-stream async state (rolling partial STT transcripts, SSE token streaming, Web Audio speaking telemetry, and inactivity blur guards).
  - Tailwind CSS v3 paired with custom CSS keyframe utilities (`animations.css`) keeps the obsidian/ice-blue HUD minimal and consistent across every panel.

---

## 4. 3D Character Engine: Procedural Three.js (`three` v0.170)

- **Alternatives Considered:** Static sprite sheets / GIFs, external GLTF/FBX 3D models, Babylon.js, Lottie.
- **Why Selected:**
  - **Zero licensing ambiguity & zero asset bloat:** Built-in characters (**Spidey**, **Dr. Doom**, **J.A.R.V.I.S. Core**, **Nova**) plus user-created **Custom Characters** are 100% procedurally constructed in code (`Character3D.tsx`) with Canvas-generated pixel textures (`NearestFilter`) and dynamic color accents (`accentHex`).
  - **Real-time reactivity:** Articulated joints (`headPivot`, shoulders, forearms, blinking eyes, microphone radio rings, rotating sax/music notes, arcane scrying orb, lightning bolts) respond smoothly at 60fps to live mic amplitude (`audioLevel`), TTS amplitude (`speakingLevel`), and reduced-motion preferences.
  - **Retro pixelated look:** Rendering at `110×120` offscreen-equivalent resolution with CSS `image-rendering: pixelated` and flat-shaded `MeshPhongMaterial` reproduces crisp classic PS1/3D-pixel charm at negligible GPU cost.

---

## 5. Offline Neural Voice Engine: Piper TTS (MIT) + Public Domain ONNX Models

- **Alternatives Considered:** Browser Web Speech API (`speechSynthesis`), cloud TTS (ElevenLabs / OpenAI TTS / Google Cloud TTS), Coqui XTTS-v2, Bark.
- **Why Selected:**
  - **Privacy, zero API cost & non-licensed safety:** Piper runs 100% offline via a lightweight MIT-licensed `piper.exe` + ONNX Runtime binary paired strictly with audited **Public Domain / CC0** English voice models (`bryce`, `norman`, `john`, `ljspeech`).
  - **Natural human prosody without pitch artifacts:** Rather than speeding up or slowing down audio via Web Audio resampling (`playbackRate`), WiggyAssi drives Piper's native `--length_scale`, `--noise_scale 0.62`, `--noise_w 0.75`, and `--sentence_silence 0.18`, preserving natural formants and pitch.
  - **Prefetch concurrency:** Tracking child processes in `TtsService.activeChildren` allows sentence `N+1` synthesis to run while sentence `N` plays.

---

## 6. Post-Synthesis Audio Chain: Native Web Audio API (`AudioContext`)

- **Alternatives Considered:** Playing raw `<audio>` elements or ffmpeg subprocess pipelines.
- **Why Selected:**
  - Zero extra binaries or latency: decodes Piper WAV buffers in memory and chains 3-band EQ (`lowshelf`, `peaking`, `highshelf`), a smooth `18ms` damped chamber `ConvolverNode` (for Dr. Doom's subtle mask timbre), a `DynamicsCompressorNode` brickwall safety limiter, and an `AnalyserNode` (`getFloatTimeDomainData`) driving synchronized lip/character animation and word-by-word captions.

---

## 7. Voice Input & Live Transcript Pipeline: MediaRecorder + VAD + Hybrid STT

- **Alternatives Considered:** Chromium Web Speech API (`webkitSpeechRecognition`), bundling a full Whisper C++ binary in the installer.
- **Why Selected:**
  - Electron builds without proprietary Google Chrome keys cannot reliably invoke Chromium's built-in `webkitSpeechRecognition` network service.
  - Instead, `VoiceRecorder` captures local `audio/webm;codecs=opus`, runs an `AudioContext` RMS Voice Activity Detector (`silenceMs: 1300`), and streams `950ms` rolling snapshots (`partial: true`) through `VoiceService` with `AbortController` deduplication.
  - Works seamlessly across **Gemini Multimodal Audio** (default), **OpenAI-compatible `/audio/transcriptions`**, and **100% offline Windows `System.Speech.Recognition`** (for Ollama/offline mode).

---

## 8. Testing & Packaging: Vitest 2 + `electron-builder` 25

- **Alternatives Considered:** Jest, Mocha, Inno Setup scripting alone.
- **Why Selected:**
  - **Vitest** shares Vite's exact TypeScript module graph and aliases (`@shared/*`) with millisecond startup for fast verification of SSE/NDJSON parsers, PCM WAV encoding, abbreviation-safe speech chunking, and word-timing math.
  - **`electron-builder`** bundles `out/` + `build/icon.ico` cleanly into a single portable `dist\WiggyAssi.exe` without requiring admin elevation.
