# Changelog

All notable changes and architectural milestones for **WiggyAssi** are tracked here as checked Semantic Versioning (`MAJOR.MINOR.PATCH`) checkpoints.  
Use `npm.cmd run version:record -- --type auto --title "..." --items "feat: ...; fix: ..."` to auto-compute the next version and sync `package.json`.

---

## [x] v2.5.1 — 2026-12-29 · Per-Key API Rate Limits Widget & Natural Spidey Web-Drop Persona
- **feat:** Added per-API-key Rate Limits widget on Overview showing live In-Rate (Chat) and Voice (STT) RPM, daily RPD, tokens/min, 429 cooldowns, OpenAI x-ratelimit headers, Gemini tier selector, and shared key pool bar
- **fix:** Toned down Spidey Web-Drop persona prompt to respond naturally and directly without theatrical roleplay

## [x] v2.5.0 — 2026-12-29 · Realistic Spidey Web-Drop Skin, Dexter Orbital Mecha-Bot & Refined WiggyAssi Studio UI
- **feat:** Added **Spidey · Web-Drop** photorealistic inverted skin (`idle`, `listening` chrome retro mic, `speaking` golden brass jazz sax) with 60fps straight-down web-line rappel physics, reactive acoustic wave rings, Spider-Sense bolts, and floating musical notes while keeping **Classic Retro Spidey** intact
- **feat:** Added **Dexter** hovering pearl-white/gunmetal orbital mecha-bot with dynamic glowing cyan LED visor, dorsal stabilizer fins, twin thrusters, claws, and tilted orbiting rings
- **feat:** Refined the frameless **WiggyAssi Studio** Dashboard with **`Plus Jakarta Sans`** typography, obsidian-crimson matte-glass cards, glowing 270° radial dials, vertical gradient area sparklines, crimson gradient CTAs, and **Speech Stack** status cards
- **feat:** Adapted **Overview** strictly to AI voice assistant workflows by removing unrelated overlay-chrome settings and introducing focused **`AI & Voice`** and **`Engine`** control tabs

## [x] v2.4.0 — 2026-12-28 · Dynamic Telemetry Dashboard (Dials, Live Graphs & Sliders) & Portable Launch Fix
- **feat:** Redesigned Dashboard with two-tier horizontal navigation, obsidian-plum theme, 3-column metrics view with dynamic 270° radial dials, rolling 36-sample SVG area sparklines, Quick Command card, and docked dynamic sliders/inputs
- **fix:** Enabled `portable.unpackDirName: true` eliminating missing `ffmpeg.dll` errors on concurrent or repeated portable launches

## [x] v2.3.2 — 2026-12-28 · Fix Portable `ffmpeg.dll` Missing Error on Repeated/Concurrent Launch
- **fix:** Isolated each portable executable launch into its own temporary unpack directory so launching a second instance cannot remove `ffmpeg.dll` from an active instance

## [x] v2.3.1 — 2026-12-27 · Online Whisper Download in Setup Installer
- **feat:** Excluded bundled Whisper binaries and models from the NSIS Setup installer so the selected Whisper runtime and model tier download directly from the internet inside **Setup Studio**
- **feat:** Added automatic `whisper.cpp` Windows x64 runtime download and extraction in `VoiceService` alongside multi-tier model downloads

## [x] v2.3.0 — 2026-12-27 · Windows Setup Installer, Multi-Tier Whisper Catalog & Setup Studio
- **feat:** Added NSIS Windows Setup installer with custom Cyber-Crest artwork and Whisper tier selection page
- **feat:** Added frameless React **Setup Studio (`#setup`)** with system scan, 4-tier Whisper model picker + live downloader, voice audition buttons, and launch summary
- **feat:** Added dynamic multi-tier Whisper catalog (**Base**, **Small**, **Large v3 Turbo Q5**, **Large v3 Full Q5**) in `VoiceService` with installer handoff and Command Palette re-launch
- **fix:** Refined Setup Studio and 3-Zone Command Center responsive spacing for clean desktop framing

## [x] v2.2.0 — 2026-12-27 · Redesigned Command Center, Instant Voice/Click Interruption & High-Quality English/Telugu Voices
- **feat:** Redesigned Command Center into a 3-zone workspace with searchable session rail, live telemetry strip, 6-card Command Deck, multiline composer, per-message Read Aloud, and collapsible Mission Controls inspector
- **feat:** Added Public Domain high-quality English Piper voices (`en_GB-cori-high`, `en_US-ljspeech-high`), Preferred English Voice selector with English/Telugu/Hindi Test audition buttons, native per-voice `.onnx.json` prosody calibration, and upgraded Web Audio mastering (75 Hz high-pass, gentler compressor, smoother Indic pacing)
- **fix:** Fixed mid-response and mid-speech interruption (Barge-In) with continuous speech-band adaptive monitoring across thinking/streaming/speaking, aborted-stream suppression, and one-click **Interrupt & Speak** controls

## [x] v2.1.1 — 2026-12-27 · Fix Hindi Language Stickiness & Auto-Migrate Smart Hybrid STT
- **fix:** Auto-migrated stale `preferLocalStt=true` configs (`configVersion: 2`) to Smart Hybrid STT so multimodal STT accurately distinguishes Telugu, Hindi, and English
- **fix:** Hardened `detectSpeechLanguage` against stray Devanagari/Tamil artifacts and added local Whisper Telugu retry on unexpected script output
- **fix:** Added symmetric per-turn English/Telugu/Hindi LLM language enforcement to prevent multi-turn language stickiness

## [x] v2.1.0 — 2026-12-27 · Warm Piper TTS Pool, Voice Speed Controls & Telugu/Hindi Accuracy Fix
- **feat:** Replaced cold Piper spawning with a warm LRU `--json-input` worker pool and background pre-warming on summon
- **feat:** Added **Voice Speed** slider (`0.80×`–`1.50×`), brisk Indic pace calibration, crisp Indic Studio Clarity DSP, and faster first-sentence streaming
- **fix:** Fixed Telugu speech replying in Hindi by prioritizing high-accuracy multimodal Indic STT in Hybrid mode, passing `detectedLanguage` to LLM system prompts, and adding fast greedy flags (`-bo 1 -bs 1`) to local Whisper

## [x] v2.0.0 — 2026-12-27 · Native Telugu & Hindi, On-Device Hybrid AI, Barge-In & Studio Dashboard
- **feat:** Added native **Telugu (`te_IN`)** and **Hindi (`hi_IN`)** Piper neural voices with automatic Unicode script detection and per-sentence voice switching
- **feat:** Added on-device multilingual STT via `whisper.cpp` with native Telugu, Devanagari Hindi, and English transcription plus abortable partial snapshots
- **feat:** Added **Smart Hybrid AI Router** (`Hybrid` / `Local` / `Cloud`) with built-in **`llama.cpp`** GGUF server catalog and live **Ollama** model auto-discovery
- **feat:** Added continuous hands-free conversation loop and mid-speech barge-in interruption (`BargeInMonitor`)
- **feat:** Added unified top bar (Mode, Language pills), **`Ctrl+K` Command Palette**, **Local AI & Models** hub, Windows keyboard shortcuts, and automated SemVer recording (`scripts/record-version.mjs`)

## [x] v1.2.0 — 2026-12-18 · Focus-Safe Overlay & Dynamic Global Escape Exit
- **feat:** Made floating overlay **tab-change proof** (`focusable: false` / `WS_EX_NOACTIVATE`, `showInactive()`, immediate click-through padding) with opt-in temporary typing focus and Tray/Appearance toggles
- **feat:** Added dynamic global `Escape` registration while the overlay is visible (auto-unregistered on hide/quit)
- **feat:** Added 1-click `Ctrl+Shift+Space` (Focus-Safe) hotkey preset

## [x] v1.1.0 — 2026-12-18 · Aegis 3D Mascot, Minimal Light/Dark UI & Companion Web Studio
- **feat:** Added **Aegis**, a modern industrial Three.js mascot with `PMREMGenerator` softbox studio lighting and smooth state damping
- **feat:** Added persisted **Light / Dark mode** toggle synced across Dashboard, Appearance settings, and floating overlay
- **feat:** Created standalone companion showcase and Web Studio in `web/`

## [x] v1.0.0 — 2026-12-17 · Public GitHub Release & Architecture Docs
- **feat:** Published repository with MIT `LICENSE`, `README.md`, Mermaid diagrams in `docs/ARCHITECTURE.md`, and `docs/FRAMEWORK_DECISIONS.md`
- **feat:** Packaged portable `WiggyAssi.exe` Windows Release asset with companion showcase screenshot

## [x] v0.6.0 — 2026-12-17 · 3D Lighting Fixes, Natural Voice DSP & Live Transcript
- **fix:** Fixed PBR metalness blackout (flat-shaded `MeshPhongMaterial` + 4-light studio rig), Spidey eye/mic/web alignment, Dr. Doom hood/cape, and Nova visor Z-fighting
- **feat:** Switched to Piper native `--length_scale` prosody, soft chamber impulse, `DynamicsCompressorNode` limiter, abbreviation-safe chunking, and live verbatim transcript snapshots

## [x] v0.5.0 — 2026-12-17 · Per-Activation Sessions & Live Spoken Captions
- **feat:** Scoped widget sessions per activation with zero stale text leakage and multi-query threads
- **feat:** Added word-by-word `Spoken Out · Live Caption` highlights synced to audio playback time

## [x] v0.4.0 — 2026-12-17 · Open-Source 3D Companions, Piper TTS & Branding
- **feat:** Sculpted procedural 3D rigs for Spidey, Dr. Doom, J.A.R.V.I.S. Core, and Nova with custom character creator and voice/DSP selector
- **feat:** Integrated offline MIT Piper TTS + Public Domain English ONNX voices and generated the `WiggyAssi` Cyber-Crest logo

## [x] v0.3.0 — 2026-12-17 · Siri Voice-First Overlay
- **feat:** Hid typing textbox until clicking the character, added VAD silence submission, and tuned widget proportions for unobtrusive floating display

## [x] v0.2.0 — 2026-12-17 · DPI-Safe Widget Lock / Unlock Dragging
- **feat:** Added pointer-capture dragging via Main Process `screen.getCursorScreenPoint()` with persistent lock toggle and snap-to-corner reset

## [x] v0.1.0 — 2026-12-17 · Initial Electron Desktop Assistant Scaffold
- **feat:** Built dual-window Electron 33 + React 18 + TypeScript architecture with Gemini, Ollama, and Custom OpenAI providers plus Windows DPAPI `safeStorage` key encryption
