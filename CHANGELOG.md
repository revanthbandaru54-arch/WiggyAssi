# Changelog

All notable changes and architectural milestones for **WiggyAssi** are tracked here as checked Semantic Versioning (`MAJOR.MINOR.PATCH`) checkpoints.  
Use `npm.cmd run version:record -- --type auto --title "..." --items "feat: ...; fix: ..."` to auto-compute the next version and sync `package.json`.

---

## [x] v2.4.0 — 2026-12-28 · AMD-Adrenalin-Inspired Dynamic Telemetry Dashboard (Dials, Live Graphs & Sliders) & Portable Launch Fix
- **feat:** Redesigned Dashboard with two-tier horizontal navigation, obsidian-plum Adrenalin theme, 3-column Performance & Metrics view with dynamic 270-degree radial dials, rolling 36-sample SVG area sparklines, Quick Command card, and docked Tuning/Overlay panel featuring live crimson sliders and numeric inputs
- **fix:** Includes verified portable.unpackDirName=true fix eliminating ffmpeg.dll missing errors on concurrent/repeated launches

## [x] v2.3.2 — 2026-12-28 · Fix Portable ffmpeg.dll Missing Error on Repeated/Concurrent Launch
- **fix:** Enabled portable.unpackDirName=true in electron-builder.yml so each launch of WiggyAssi.exe unpacks into its own isolated temp directory instead of sharing a fixed KSUID folder where a second launch could delete ffmpeg.dll via RMDir /r

## [x] v2.3.1 — 2026-12-27 · Online Whisper Download in Setup Installer (Zero Bundled Whisper Files)
- **feat:** Removed all Whisper binaries and models from WiggyAssi-Setup installer (~560 MB smaller) so Whisper runtime and the selected model tier download directly from the internet inside Setup Studio
- **feat:** Added automatic whisper.cpp Windows x64 runtime download and extraction in VoiceService into userData/whisper-runtime alongside multi-tier model downloads

## [x] v2.3.0 — 2026-12-27 · All-In-One Windows Setup Installer with Bundled Whisper, Model Tier Picker & Eye-Catchy Setup Studio
- **feat:** Added NSIS Windows Setup installer (WiggyAssi-Setup-2.3.0.exe) bundling on-device Whisper runtime + ggml-large-v3-turbo-q5_0.bin (547 MB), Piper TTS, all 10 verified voices, and llama.cpp with custom obsidian Cyber-Crest artwork and Whisper tier selection page
- **feat:** Added eye-catchy frameless React Setup Studio (#setup) with hardware scan, 4-tier Whisper model picker + live downloader, voice audition buttons, and launch summary
- **feat:** Added dynamic multi-tier Whisper catalog (Base, Small, Large v3 Turbo Q5, Large v3 Full Q5) in VoiceService with installer-choice.json handoff and Command Palette re-launch
- **fix:** Refined Setup Studio and 3-Zone Command Center responsive spacing so all cards fit cleanly without truncation at 1280px

## [x] v2.2.0 — 2026-12-27 · Redesigned Command Center, Instant Voice/Click Interruption & High-Quality English/Telugu Voices
- **feat:** Redesigned Command Center into a 3-zone workspace with searchable session rail, 4-tile live telemetry strip, 6-card command deck, multi-line composer, per-message Read Aloud, and collapsible live Mission Controls inspector
- **feat:** Bundled Public Domain HIGH-quality English Piper voices (en_GB-cori-high, en_US-ljspeech-high), added Preferred English Voice selector with English/Telugu/Hindi Test audition buttons, removed hardcoded Piper noise overrides to restore native VITS prosody, and upgraded Web Audio studio mastering (75 Hz high-pass, softer compressor, smoother Indic pacing)
- **fix:** Fixed mid-response and mid-speech interruption (Barge-In) with continuous speech-band adaptive monitoring across thinking/streaming/speaking, aborted-stream suppression so stopped replies never re-speak, and one-click Interrupt & Speak controls

## [x] v2.1.1 — 2026-12-27 · Fix Hindi Language Stickiness & Auto-Migrate Smart Hybrid STT
- **fix:** Auto-migrate stale preferLocalStt=true from v2.0.0 configs to Smart Hybrid STT (configVersion 2) so Gemini accurately distinguishes Telugu, Hindi, and English
- **fix:** Hardened detectSpeechLanguage against stray Devanagari/Tamil Whisper artifacts and added local Whisper Telugu retry on Tamil hallucination
- **fix:** Added symmetric per-turn English/Telugu/Hindi LLM language enforcement to prevent multi-turn Hindi stickiness

## [x] v2.1.0 — 2026-12-27 · Warm Piper TTS Pool, Voice Speed Controls & Telugu/Hindi Accuracy Fix
- **feat:** Replaced cold Piper spawning with warm --json-input worker pool (~7x faster TTS) and background pre-warming
- **feat:** Added Voice Talking Speed slider (0.8x-1.5x), brisk Indic pace calibration, crisp Indic Studio Clarity DSP, and faster first-sentence streaming
- **fix:** Fixed Telugu speech replying in Hindi by prioritizing high-accuracy multimodal Telugu/Hindi STT in Hybrid mode, passing detectedLanguage to LLM system prompts, and adding greedy fast flags (-bo 1 -bs 1) to local Whisper

## [x] v2.0.0 — 2026-12-27 · Native Telugu & Hindi, On-Device Hybrid AI, Barge-In & Studio Dashboard
- **feat:** Added native **Telugu (`te_IN`)** Piper neural voices (`venkatesh`, `padmavathi`) and **Hindi (`hi_IN`)** Piper neural voices (`rohan`, `pratham`, `priyamvada`) with automatic Unicode script detection and per-sentence voice switching.
- **feat:** Added **on-device multilingual STT** via `whisper.cpp` (`ggml-large-v3-turbo-q5_0.bin`) with native Telugu, Devanagari Hindi, and English transcription plus abortable partial snapshots.
- **feat:** Added **Smart Hybrid AI Router** (`Hybrid` / `Local` / `Cloud`) with built-in **`llama.cpp` server** (`Gemma 3 4B IT`, `Qwen 2.5 3B`, `Qwen 2.5 7B`, `Llama 3.2 3B` GGUF catalog + 1-click download/progress) and live **Ollama** model auto-discovery.
- **feat:** Added **Siri-style continuous hands-free loop** (auto-reopens echo-canceled mic after reply, sleeps after 12s silence) and **mid-speech barge-in interruption** (`BargeInMonitor`).
- **feat:** Redesigned Dashboard into a **Raycast × Linear × Wispr Flow × Ollama** native studio with unified top bar (Mode, Model, Language pills), **`Ctrl+K` Command Palette**, **Local AI & Models** hub, and full Windows keyboard shortcuts (`Ctrl+1`–`6`, `Ctrl+N`, `Ctrl+Shift+L/M/T`, `Ctrl+M`, `Ctrl+,`).
- **feat:** Added `CHANGELOG.md` and automated SemVer recorder (`scripts/record-version.mjs`).

## [x] v1.2.0 — 2026-12-18 · Focus-Safe Overlay & Dynamic Global Escape Exit
- **feat:** Made floating overlay **tab-change proof** (`focusable: false` / `WS_EX_NOACTIVATE`, `showInactive()`, immediate click-through padding) with opt-in temporary typing focus and Tray/Appearance toggles.
- **feat:** Added dynamic global `Escape` registration while the overlay is visible (auto-unregistered on hide/quit).
- **feat:** Added 1-click `Ctrl+Shift+Space` (Focus-Safe) hotkey preset.

## [x] v1.1.0 — 2026-12-18 · Aegis 3D Mascot, Minimal Light/Dark UI & Companion Web Studio
- **feat:** Added **Aegis**, a modern industrial-meets-editorial Three.js mascot with `PMREMGenerator` softbox studio lighting and smooth state damping.
- **feat:** Redesigned desktop UI with persisted **Light / Dark mode** toggle synced across Dashboard, Appearance settings, and floating widget.
- **feat:** Created standalone companion SaaS showcase and interactive Web Studio in `web/`.

## [x] v1.0.0 — 2026-12-17 · Public GitHub Release & Architecture Docs
- **feat:** Published repository with MIT `LICENSE`, `README.md`, 4 Mermaid diagrams in `docs/ARCHITECTURE.md`, and `docs/FRAMEWORK_DECISIONS.md`.
- **feat:** Packaged portable `WiggyAssi.exe` Windows Release asset with 3D Spidey showcase screenshot.

## [x] v0.6.0 — 2026-12-17 · 3D Lighting Fixes, Natural Voice DSP & Live Transcript
- **fix:** Fixed PBR metalness blackout (flat-shaded `MeshPhongMaterial` + 4-light studio rig), Spidey eye/mic/web alignment, Dr. Doom hood/cape, and Nova visor Z-fighting.
- **feat:** Switched to Piper native `--length_scale` prosody, 18ms chamber impulse, `DynamicsCompressorNode` limiter, abbreviation-safe chunking, and 950ms live verbatim transcript snapshots.

## [x] v0.5.0 — 2026-12-17 · Per-Activation Sessions & Live Spoken Captions
- **feat:** Scoped widget sessions per activation with zero stale text leakage and Gemini-style multi-query threads.
- **feat:** Added word-by-word `Spoken Out · Live Caption` highlights synced to audio playback time.

## [x] v0.4.0 — 2026-12-17 · Open-Source 3D Companions, Piper TTS & Branding
- **feat:** Sculpted procedural 3D rigs for Spidey, Dr. Doom, J.A.R.V.I.S. Core, and Nova with custom character creator and voice/DSP selector.
- **feat:** Integrated offline MIT Piper TTS + Public Domain English ONNX voices and generated `WiggyAssi` Cyber-Crest logo.

## [x] v0.3.0 — 2026-12-17 · Siri Voice-First Overlay
- **feat:** Hid typing textbox until clicking the character, added VAD silence submission, and shrank widget proportions to match macOS Siri.

## [x] v0.2.0 — 2026-12-17 · DPI-Safe Widget Lock / Unlock Dragging
- **feat:** Added pointer-capture dragging via Main Process `screen.getCursorScreenPoint()` with persistent lock toggle and snap-to-corner reset.

## [x] v0.1.0 — 2026-12-17 · Initial Electron Desktop Assistant Scaffold
- **feat:** Built dual-window Electron 33 + React 18 + TypeScript architecture with Gemini, Ollama, and Custom OpenAI providers plus Windows DPAPI `safeStorage` key encryption.
