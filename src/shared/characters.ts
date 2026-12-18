export type BaseArchetype = 'spidey' | 'doom' | 'jarvis' | 'nova' | 'aegis'

export type DspPresetId =
  | 'youthful'
  | 'iron-mask'
  | 'studio'
  | 'holo'
  | 'sovereign'
  | 'clean'

export interface DspSettings {
  id: DspPresetId
  label: string
  playbackRate: number
  lengthScale: number
  bassGainDb: number
  midFreqHz: number
  midGainDb: number
  midQ: number
  trebleGainDb: number
  metallicMaskMix: number
}

export const DSP_PRESETS: Record<DspPresetId, DspSettings> = {
  youthful: {
    id: 'youthful',
    label: 'Youthful Crisp DSP',
    playbackRate: 1.0,
    lengthScale: 0.94,
    bassGainDb: 0.5,
    midFreqHz: 2800,
    midGainDb: 1.5,
    midQ: 0.8,
    trebleGainDb: 1.2,
    metallicMaskMix: 0
  },
  'iron-mask': {
    id: 'iron-mask',
    label: 'Iron-Mask Metallic DSP',
    playbackRate: 0.97,
    lengthScale: 1.06,
    bassGainDb: 3.2,
    midFreqHz: 1150,
    midGainDb: 1.6,
    midQ: 1.0,
    trebleGainDb: -0.5,
    metallicMaskMix: 0.08
  },
  studio: {
    id: 'studio',
    label: 'Studio Clarity DSP',
    playbackRate: 1.0,
    lengthScale: 0.98,
    bassGainDb: 1.2,
    midFreqHz: 2400,
    midGainDb: 1.2,
    midQ: 0.9,
    trebleGainDb: 1.0,
    metallicMaskMix: 0
  },
  holo: {
    id: 'holo',
    label: 'Bright Holo DSP',
    playbackRate: 1.0,
    lengthScale: 0.96,
    bassGainDb: 0,
    midFreqHz: 3000,
    midGainDb: 1.4,
    midQ: 0.9,
    trebleGainDb: 1.4,
    metallicMaskMix: 0
  },
  sovereign: {
    id: 'sovereign',
    label: 'Deep Sovereign DSP',
    playbackRate: 0.98,
    lengthScale: 1.05,
    bassGainDb: 2.8,
    midFreqHz: 1400,
    midGainDb: 1.4,
    midQ: 1.0,
    trebleGainDb: 0.4,
    metallicMaskMix: 0.04
  },
  clean: {
    id: 'clean',
    label: 'Clean Raw Neural Voice',
    playbackRate: 1.0,
    lengthScale: 1.0,
    bassGainDb: 0,
    midFreqHz: 1000,
    midGainDb: 0,
    midQ: 1.0,
    trebleGainDb: 0,
    metallicMaskMix: 0
  }
}

export interface OpenSourceCatalogVoice {
  id: string
  label: string
  modelPrefix: string
  baseUrl: string
  license: string
  description: string
  bundled: boolean
}

export const OPEN_SOURCE_VOICE_CATALOG: OpenSourceCatalogVoice[] = [
  {
    id: 'bryce',
    label: 'Bryce · Bright US Male',
    modelPrefix: 'en_US-bryce-medium',
    baseUrl: 'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/bryce/medium',
    license: 'Public Domain',
    description: 'Clear, youthful US English male neural voice',
    bundled: true
  },
  {
    id: 'norman',
    label: 'Norman · Deep US Male',
    modelPrefix: 'en_US-norman-medium',
    baseUrl: 'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/norman/medium',
    license: 'Public Domain (LibriVox)',
    description: 'Rich, commanding deep baritone US English male voice',
    bundled: true
  },
  {
    id: 'john',
    label: 'John · Tactical US Male',
    modelPrefix: 'en_US-john-medium',
    baseUrl: 'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/john/medium',
    license: 'Public Domain (LibriVox)',
    description: 'Balanced, crisp studio US English male voice',
    bundled: true
  },
  {
    id: 'ljspeech',
    label: 'LJSpeech · Clear US Female',
    modelPrefix: 'en_US-ljspeech-medium',
    baseUrl:
      'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/ljspeech/medium',
    license: 'Public Domain (LibriVox)',
    description: 'Bright, articulate US English female neural voice',
    bundled: true
  },
  {
    id: 'kristin',
    label: 'Kristin · Warm US Female',
    modelPrefix: 'en_US-kristin-medium',
    baseUrl: 'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/kristin/medium',
    license: 'Public Domain (LibriVox)',
    description: 'Expressive public-domain US female narrator voice',
    bundled: false
  },
  {
    id: 'danny',
    label: 'Danny · Fast Compact US Male',
    modelPrefix: 'en_US-danny-low',
    baseUrl: 'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/danny/low',
    license: 'Public Domain (LibriVox)',
    description: 'Ultra-low-latency public-domain US male voice',
    bundled: false
  }
]

export interface CharacterVoiceOverride {
  voiceId?: string
  dspPreset?: DspPresetId
  rateOverride?: number
}

export interface CharacterDefinition {
  id: string
  name: string
  title: string
  tagline: string
  archetype: BaseArchetype
  accentHex: string
  voiceId: string
  dspPreset: DspPresetId
  rateOverride?: number
  placeholder: string
  personaPrompt: string
  sampleLine: string
  builtIn: boolean
}

export const BUILT_IN_CHARACTERS: CharacterDefinition[] = [
  {
    id: 'spidey',
    name: 'Spidey',
    title: 'Retro Web-Slinger',
    tagline: 'Upbeat, quick-witted companion with radio mic & jazz sax',
    archetype: 'spidey',
    accentHex: '#38BDF8',
    voiceId: 'bryce',
    dspPreset: 'youthful',
    placeholder: 'Ask Spidey…',
    personaPrompt:
      'Channel a bright, friendly, quick-witted web-slinging hero assistant: upbeat, concise, encouraging, and technically sharp.',
    sampleLine:
      'Hey! Friendly neighborhood assistant here—tell me what we are building today!',
    builtIn: true
  },
  {
    id: 'doom',
    name: 'Dr. Doom',
    title: 'Armored Arcane Sovereign',
    tagline: 'Commanding Latverian intellect with iron-mask resonance & emerald magic',
    archetype: 'doom',
    accentHex: '#22C55E',
    voiceId: 'norman',
    dspPreset: 'iron-mask',
    placeholder: 'Address Doom…',
    personaPrompt:
      'Speak in the regal, commanding, hyper-intelligent tone of Doctor Doom: authoritative, razor-sharp, concise, referring to yourself occasionally in the third person as Doom while delivering accurate technical answers.',
    sampleLine:
      'Speak your query. Doom tolerates neither delay nor mediocrity—yet he shall grant you clarity.',
    builtIn: true
  },
  {
    id: 'jarvis',
    name: 'J.A.R.V.I.S. Core',
    title: 'Holographic Tactical AI',
    tagline: 'Precision HUD telemetry orb with counter-rotating gyroscopic rings',
    archetype: 'jarvis',
    accentHex: '#38BDF8',
    voiceId: 'john',
    dspPreset: 'studio',
    placeholder: 'Command JARVIS…',
    personaPrompt:
      'Respond with calm, poised, hyper-capable tactical precision like a refined desktop AI steward.',
    sampleLine: 'Systems nominal. Tactical HUD online and awaiting your command.',
    builtIn: true
  },
  {
    id: 'nova',
    name: 'Nova',
    title: 'Cyber-Valkyrie Droid',
    tagline: 'Expressive LED visor droid with holographic receiver & wave orb',
    archetype: 'nova',
    accentHex: '#60A5FA',
    voiceId: 'ljspeech',
    dspPreset: 'holo',
    placeholder: 'Ask Nova…',
    personaPrompt:
      'Respond with crisp, warm, energetic futuristic clarity—like a cheerful cybernetic co-pilot.',
    sampleLine:
      'Hi there! Neural link active—ready to tackle anything on your screen.',
    builtIn: true
  },
  {
    id: 'aegis',
    name: 'Aegis',
    title: 'Autonomous Orbital Core',
    tagline: 'Modern pearl-and-charcoal sculpted mascot with smooth cyan optics & crimson trim',
    archetype: 'aegis',
    accentHex: '#7DD3FC',
    voiceId: 'john',
    dspPreset: 'studio',
    placeholder: 'Ask Aegis…',
    personaPrompt:
      'Respond with composed, modern editorial clarity—concise, thoughtful, and technically exact.',
    sampleLine: 'Aegis core online. Smooth telemetry and voice clarity standing by.',
    builtIn: true
  }
]

export function getAllCharacters(
  customCharacters: CharacterDefinition[] = []
): CharacterDefinition[] {
  return [...BUILT_IN_CHARACTERS, ...customCharacters]
}

export function resolveCharacter(
  id: string,
  customCharacters: CharacterDefinition[] = [],
  overrides: Record<string, CharacterVoiceOverride> = {}
): CharacterDefinition {
  const all = getAllCharacters(customCharacters)
  const base = all.find((c) => c.id === id) ?? BUILT_IN_CHARACTERS[0]
  const patch = overrides[base.id]
  if (!patch) return base
  return {
    ...base,
    voiceId: patch.voiceId || base.voiceId,
    dspPreset: patch.dspPreset || base.dspPreset,
    rateOverride: patch.rateOverride ?? base.rateOverride
  }
}
