export type PersonaId = 'spidey' | 'doom' | 'jarvis' | 'nova'

export interface PersonaSpec {
  id: PersonaId
  name: string
  role: string
  summary: string
  voiceModel: string
  voiceLicense: string
  dspProfile: string
  lengthScale: number
  eqBands: {
    lowDb: number
    midDb: number
    highDb: number
  }
  samplePrompt: string
  sampleReply: string
  systemPrompt: string
}

export interface ArchitectureLayer {
  id: 'renderer' | 'ipc' | 'main'
  title: string
  subtitle: string
  summary: string
  modules: Array<{ name: string; detail: string }>
}

export const RELEASE_URL =
  'https://github.com/revanthbandaru54-arch/WiggyAssi/releases/latest'
export const REPO_URL = 'https://github.com/revanthbandaru54-arch/WiggyAssi'
export const DOCS_ARCH_URL =
  'https://github.com/revanthbandaru54-arch/WiggyAssi/blob/main/docs/ARCHITECTURE.md'
export const DOCS_FRAMEWORK_URL =
  'https://github.com/revanthbandaru54-arch/WiggyAssi/blob/main/docs/FRAMEWORK_DECISIONS.md'
export const LICENSE_URL =
  'https://github.com/revanthbandaru54-arch/WiggyAssi/blob/main/LICENSE'

export const PERSONAS: PersonaSpec[] = [
  {
    id: 'spidey',
    name: 'Spidey',
    role: 'Quick-Witted Companion',
    summary: 'Crisp, upbeat engineering partner tuned for rapid debugging and clear explanations.',
    voiceModel: 'Bryce · US Male (Medium)',
    voiceLicense: 'Public Domain',
    dspProfile: 'Youthful Crisp EQ',
    lengthScale: 0.94,
    eqBands: { lowDb: 0.5, midDb: 1.5, highDb: 1.2 },
    samplePrompt: 'Summarize the voice transcription latency improvements.',
    sampleReply:
      'Rolling 950ms audio snapshots stream your exact words while you speak, then prefetching queues sentence N+1 in parallel so playback moves seamlessly.',
    systemPrompt:
      'Respond with sharp technical clarity, concise sentences, and approachable collaborative energy.'
  },
  {
    id: 'doom',
    name: 'Dr. Doom',
    role: 'Commanding Strategist',
    summary: 'Authoritative architectural reviewer with deep sovereign vocal presence.',
    voiceModel: 'Norman · US Baritone (Medium)',
    voiceLicense: 'Public Domain · LibriVox',
    dspProfile: 'Warm Sovereign Chamber',
    lengthScale: 1.06,
    eqBands: { lowDb: 3.2, midDb: 1.6, highDb: -0.5 },
    samplePrompt: 'Evaluate our Electron IPC isolation boundary.',
    sampleReply:
      'Context isolation remains absolute. Credentials stay encrypted within Windows DPAPI safeStorage, never crossing into the sandboxed renderer.',
    systemPrompt:
      'Deliver authoritative, precision-focused architectural analysis with direct technical recommendations.'
  },
  {
    id: 'jarvis',
    name: 'J.A.R.V.I.S.',
    role: 'Tactical Systems AI',
    summary: 'Balanced executive assistant built for structured operational summaries.',
    voiceModel: 'John · Tactical US Male',
    voiceLicense: 'Public Domain · CC0',
    dspProfile: 'Studio Clarity EQ',
    lengthScale: 0.98,
    eqBands: { lowDb: 1.2, midDb: 1.2, highDb: 1.0 },
    samplePrompt: 'Check local voice runtime and model readiness.',
    sampleReply:
      'All four Public Domain ONNX models verified. Dynamics compression limiter is active at -4 dB threshold with zero output clipping.',
    systemPrompt:
      'Respond with calm, structured, executive precision suitable for live operational telemetry.'
  },
  {
    id: 'nova',
    name: 'Nova',
    role: 'Expressive Co-Pilot',
    summary: 'Articulate high-clarity assistant tailored for documentation and synthesis.',
    voiceModel: 'LJSpeech · Clear US Female',
    voiceLicense: 'Public Domain · LibriVox',
    dspProfile: 'Bright Holo Clarity',
    lengthScale: 0.96,
    eqBands: { lowDb: 0.0, midDb: 1.4, highDb: 1.4 },
    samplePrompt: 'Explain how abbreviation-safe chunking improves spoken replies.',
    sampleReply:
      'Streamed tokens skip abbreviations like Dr., numbered lists, and filenames so Piper synthesizes complete natural thoughts instead of fragmented clips.',
    systemPrompt:
      'Explain complex engineering concepts with warm, articulate structure and clean scannable clarity.'
  }
]

export const ARCHITECTURE_LAYERS: ArchitectureLayer[] = [
  {
    id: 'renderer',
    title: 'Renderer Layer',
    subtitle: 'Chromium · Sandboxed UI & Web Audio',
    summary:
      'Coordinates real-time voice capture, reactive acoustics, per-activation session threads, and clipping-safe Web Audio filtering inside strict sandbox isolation.',
    modules: [
      {
        name: 'VoiceRecorder',
        detail: 'Opus MediaRecorder + RMS VAD (1300ms silence) + 950ms rolling partial snapshots'
      },
      {
        name: 'SpeechSpeaker',
        detail: 'Abbreviation-safe chunker, N+1 prefetch queue, 3-band EQ, and DynamicsCompressor limiter'
      },
      {
        name: 'Overlay & Dashboard Views',
        detail: 'Separate focused surfaces synchronized via immutable snapshots over IPC'
      }
    ]
  },
  {
    id: 'ipc',
    title: 'Preload Security Boundary',
    subtitle: 'contextIsolation: true · sandbox: true',
    summary:
      'Exposes a single strictly typed capability surface (window.jarvisAPI) so zero Node.js primitives or raw filesystem handles reach renderer scripts.',
    modules: [
      {
        name: 'Typed Channel Contract',
        detail: 'Shared TypeScript interfaces validated across Main, Preload, and React clients'
      },
      {
        name: 'PublicConfig Sanitization',
        detail: 'Raw API keys remain encrypted in Main; renderer receives masked key previews only'
      },
      {
        name: 'Focused Event Streams',
        detail: 'Dedicated subscriptions for token deltas, session updates, and pointer state'
      }
    ]
  },
  {
    id: 'main',
    title: 'Main Process Service Layer',
    subtitle: 'Node.js · OS Integration & Encryption',
    summary:
      'Handles encrypted credential persistence, multi-provider AI streaming, abortable verbatim STT routing, and concurrent local Piper TTS synthesis.',
    modules: [
      {
        name: 'VoiceService & TtsService',
        detail: 'AbortController-guarded live partial STT + concurrent Set<ChildProcess> Piper runner'
      },
      {
        name: 'ProviderManager',
        detail: 'Unified adapter interface across Google Gemini SSE, local Ollama NDJSON, and OpenAI-compatible endpoints'
      },
      {
        name: 'ConfigStore & WindowManager',
        detail: 'Windows DPAPI safeStorage encryption, workArea clamping, and DPI-safe cursor dragging'
      }
    ]
  }
]

export const QUICK_STUDIO_PROMPTS = [
  'How does live verbatim transcription avoid lag?',
  'Compare Piper length_scale vs audio resampling',
  'Walk through the security boundary in WiggyAssi'
]
