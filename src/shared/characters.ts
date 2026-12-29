export type BaseArchetype =
  | 'spidey'
  | 'spidey-drop'
  | 'dexter'
  | 'doom'
  | 'jarvis'
  | 'nova'
  | 'aegis'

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
    lengthScale: 0.98,
    bassGainDb: 0.6,
    midFreqHz: 2600,
    midGainDb: 1.0,
    midQ: 0.85,
    trebleGainDb: 0.9,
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
    lengthScale: 0.99,
    bassGainDb: 0.8,
    midFreqHz: 2500,
    midGainDb: 1.0,
    midQ: 0.9,
    trebleGainDb: 0.9,
    metallicMaskMix: 0
  },
  holo: {
    id: 'holo',
    label: 'Bright Holo DSP',
    playbackRate: 1.0,
    lengthScale: 0.98,
    bassGainDb: 0.3,
    midFreqHz: 2800,
    midGainDb: 1.0,
    midQ: 0.85,
    trebleGainDb: 1.0,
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

export type VoiceLanguage = 'en' | 'te' | 'hi'

export interface OpenSourceCatalogVoice {
  id: string
  label: string
  modelPrefix: string
  baseUrl: string
  license: string
  description: string
  language: VoiceLanguage
  gender: 'male' | 'female'
  bundled: boolean
}

export const OPEN_SOURCE_VOICE_CATALOG: OpenSourceCatalogVoice[] = [
  {
    id: 'cori',
    label: 'Cori · High UK Female (HQ)',
    modelPrefix: 'en_GB-cori-high',
    baseUrl: 'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_GB/cori/high',
    license: 'Public Domain (LibriVox)',
    description: 'Studio-grade high-quality 28M-parameter UK English female neural voice',
    language: 'en',
    gender: 'female',
    bundled: true
  },
  {
    id: 'ljspeech-hq',
    label: 'LJSpeech · High US Female (HQ)',
    modelPrefix: 'en_US-ljspeech-high',
    baseUrl: 'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/ljspeech/high',
    license: 'Public Domain (LJ Speech)',
    description: 'Studio-grade high-quality 28M-parameter US English female neural voice',
    language: 'en',
    gender: 'female',
    bundled: true
  },
  {
    id: 'bryce',
    label: 'Bryce · Bright US Male',
    modelPrefix: 'en_US-bryce-medium',
    baseUrl: 'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/bryce/medium',
    license: 'Public Domain',
    description: 'Clear, youthful US English male neural voice',
    language: 'en',
    gender: 'male',
    bundled: true
  },
  {
    id: 'norman',
    label: 'Norman · Deep US Male',
    modelPrefix: 'en_US-norman-medium',
    baseUrl: 'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/norman/medium',
    license: 'Public Domain (LibriVox)',
    description: 'Rich, commanding deep baritone US English male voice',
    language: 'en',
    gender: 'male',
    bundled: true
  },
  {
    id: 'john',
    label: 'John · Tactical US Male',
    modelPrefix: 'en_US-john-medium',
    baseUrl: 'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/john/medium',
    license: 'Public Domain (LibriVox)',
    description: 'Balanced, crisp studio US English male voice',
    language: 'en',
    gender: 'male',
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
    language: 'en',
    gender: 'female',
    bundled: true
  },
  {
    id: 'venkatesh',
    label: 'Venkatesh · Native Telugu Male',
    modelPrefix: 'te_IN-venkatesh-medium',
    baseUrl: 'https://huggingface.co/rhasspy/piper-voices/resolve/main/te/te_IN/venkatesh/medium',
    license: 'CC-BY-4.0 (AI4Bharat IndicVoices)',
    description: 'Natural, expressive native Telugu male voice (తెలుగు)',
    language: 'te',
    gender: 'male',
    bundled: true
  },
  {
    id: 'padmavathi',
    label: 'Padmavathi · Native Telugu Female',
    modelPrefix: 'te_IN-padmavathi-medium',
    baseUrl: 'https://huggingface.co/rhasspy/piper-voices/resolve/main/te/te_IN/padmavathi/medium',
    license: 'CC-BY-4.0 (AI4Bharat IndicVoices)',
    description: 'Warm, clear native Telugu female voice (తెలుగు)',
    language: 'te',
    gender: 'female',
    bundled: true
  },
  {
    id: 'rohan',
    label: 'Rohan · Native Hindi Male',
    modelPrefix: 'hi_IN-rohan-medium',
    baseUrl: 'https://huggingface.co/rhasspy/piper-voices/resolve/main/hi/hi_IN/rohan/medium',
    license: 'IIT Madras IndicTTS (Royalty-Free)',
    description: 'Crisp, balanced native Hindi male voice (हिन्दी)',
    language: 'hi',
    gender: 'male',
    bundled: true
  },
  {
    id: 'pratham',
    label: 'Pratham · Expressive Hindi Male',
    modelPrefix: 'hi_IN-pratham-medium',
    baseUrl: 'https://huggingface.co/rhasspy/piper-voices/resolve/main/hi/hi_IN/pratham/medium',
    license: 'CC-BY-NC-SA 4.0 (AI4Bharat IndicNLP)',
    description: 'Natural conversational Hindi male voice (हिन्दी)',
    language: 'hi',
    gender: 'male',
    bundled: true
  },
  {
    id: 'priyamvada',
    label: 'Priyamvada · Native Hindi Female',
    modelPrefix: 'hi_IN-priyamvada-medium',
    baseUrl: 'https://huggingface.co/rhasspy/piper-voices/resolve/main/hi/hi_IN/priyamvada/medium',
    license: 'CC-BY-NC-SA 4.0 (AI4Bharat IndicNLP)',
    description: 'Clear, melodic native Hindi female voice (हिन्दी)',
    language: 'hi',
    gender: 'female',
    bundled: true
  },
  {
    id: 'kristin',
    label: 'Kristin · Warm US Female',
    modelPrefix: 'en_US-kristin-medium',
    baseUrl: 'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/kristin/medium',
    license: 'Public Domain (LibriVox)',
    description: 'Expressive public-domain US female narrator voice',
    language: 'en',
    gender: 'female',
    bundled: false
  },
  {
    id: 'danny',
    label: 'Danny · Fast Compact US Male',
    modelPrefix: 'en_US-danny-low',
    baseUrl: 'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/danny/low',
    license: 'Public Domain (LibriVox)',
    description: 'Ultra-low-latency public-domain US male voice',
    language: 'en',
    gender: 'male',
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
  skinGroup?: string
  skinLabel?: string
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
    skinGroup: 'spidey',
    skinLabel: 'Classic Retro',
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
    id: 'spidey-drop',
    name: 'Spidey · Web-Drop',
    title: 'Realistic Inverted Skin',
    tagline: 'Photorealistic inverted Spider-Man that rappels straight down on a web-line when summoned',
    archetype: 'spidey-drop',
    skinGroup: 'spidey',
    skinLabel: 'Realistic Web-Drop',
    accentHex: '#E11D48',
    voiceId: 'bryce',
    dspPreset: 'youthful',
    placeholder: 'Ask Spidey…',
    personaPrompt:
      'Channel an acrobatic, quick-witted web-slinging hero hanging upside-down from a ceiling web-line: playful, energetic, concise, and technically sharp.',
    sampleLine:
      'Dropping in upside-down! Great view from up here—what are we swinging through today?',
    builtIn: true
  },
  {
    id: 'dexter',
    name: 'Dexter',
    title: 'Orbital Mecha-Bot',
    tagline: 'Hovering white-and-gunmetal drone with cyan LED visor, thrusters & orbital rings',
    archetype: 'dexter',
    accentHex: '#22D3EE',
    voiceId: 'john',
    dspPreset: 'holo',
    placeholder: 'Ask Dexter…',
    personaPrompt:
      'Respond like Dexter, a sharp, inventive hovering mecha-bot drone: crisp, upbeat, analytical, and eager to optimize or solve problems.',
    sampleLine:
      'Orbital rings stabilized. Dexter online—ready to scan, build, and optimize!',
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
    voiceId: 'cori',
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
    voiceId: 'ljspeech-hq',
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

export function detectSpeechLanguage(text: string): VoiceLanguage {
  if (!text) return 'en'
  const teluguCount = (text.match(/[\u0C00-\u0C7F]/g) ?? []).length
  const hindiCount = (text.match(/[\u0900-\u097F]/g) ?? []).length
  // Other Indic scripts (Bengali, Gurmukhi, Gujarati, Oriya, Tamil, Kannada, Malayalam)
  const otherIndicCount = (text.match(/[\u0980-\u0BFF\u0C80-\u0D7F]/g) ?? []).length
  const latinCount = (text.match(/[A-Za-z]/g) ?? []).length
  const totalLetters = Math.max(1, teluguCount + hindiCount + otherIndicCount + latinCount)

  if (
    teluguCount >= 2 &&
    teluguCount >= hindiCount &&
    (teluguCount / totalLetters >= 0.25 || teluguCount >= 5)
  ) {
    return 'te'
  }
  if (
    hindiCount >= 2 &&
    hindiCount > teluguCount &&
    hindiCount >= otherIndicCount &&
    (hindiCount / totalLetters >= 0.3 || (hindiCount >= 5 && otherIndicCount < hindiCount))
  ) {
    return 'hi'
  }
  return 'en'
}

export function resolveVoiceForLanguage(
  character: Pick<CharacterDefinition, 'id' | 'voiceId'>,
  lang: VoiceLanguage,
  prefs?: { englishVoiceId?: string; teluguVoiceId?: string; hindiVoiceId?: string }
): string {
  if (lang === 'te') {
    const custom = prefs?.teluguVoiceId?.trim()
    if (custom) {
      if (character.id === 'nova' && custom === 'venkatesh') return 'padmavathi'
      return custom
    }
    return character.id === 'nova' ? 'padmavathi' : 'venkatesh'
  }
  if (lang === 'hi') {
    const custom = prefs?.hindiVoiceId?.trim()
    if (custom) {
      if (character.id === 'nova' && (custom === 'pratham' || custom === 'rohan')) return 'priyamvada'
      return custom
    }
    return character.id === 'nova' ? 'priyamvada' : 'pratham'
  }
  const enPref = prefs?.englishVoiceId?.trim()
  if (enPref && enPref !== 'auto') {
    return enPref
  }
  return character.voiceId
}
