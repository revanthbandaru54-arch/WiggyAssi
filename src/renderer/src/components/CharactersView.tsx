import React, { useEffect, useRef, useState } from 'react'
import {
  Check,
  Download,
  FolderPlus,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  UserPlus,
  Volume2
} from 'lucide-react'
import {
  BaseArchetype,
  CharacterDefinition,
  DSP_PRESETS,
  DspPresetId,
  getAllCharacters,
  OPEN_SOURCE_VOICE_CATALOG,
  resolveCharacter
} from '@shared/characters'
import { PublicConfig, VoicePackStatus } from '@shared/types'
import { SpeechSpeaker } from '../utils/speechSpeaker'
import { Character3D, CharacterAnimMode } from './Character3D'

interface CharactersViewProps {
  config: PublicConfig
  onSaved: (config: PublicConfig) => void
}

const ARCHETYPE_OPTIONS: Array<{ id: BaseArchetype; label: string }> = [
  { id: 'spidey', label: 'Spidey (Web-Slinger)' },
  { id: 'doom', label: 'Dr. Doom (Armored Sovereign)' },
  { id: 'jarvis', label: 'J.A.R.V.I.S. Core (Holo Orb)' },
  { id: 'nova', label: 'Nova (Cyber Droid)' },
  { id: 'aegis', label: 'Aegis (Modern Industrial Core)' }
]

const ACCENT_PRESETS = ['#38BDF8', '#22C55E', '#EF4444', '#60A5FA', '#F59E0B']

export const CharactersView: React.FC<CharactersViewProps> = ({ config, onSaved }) => {
  const [voicePack, setVoicePack] = useState<VoicePackStatus>({
    piperReady: false,
    voices: []
  })
  const [previewModes, setPreviewModes] = useState<Record<string, CharacterAnimMode>>({})
  const [speakingCardId, setSpeakingCardId] = useState<string | null>(null)
  const [speakingLevel, setSpeakingLevel] = useState(0)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)
  const [busyDownloadId, setBusyDownloadId] = useState<string | null>(null)
  const [importingVoice, setImportingVoice] = useState(false)

  // Add Custom Character builder toggle & fields
  const [showBuilder, setShowBuilder] = useState(false)
  const [newName, setNewName] = useState('')
  const [newTitle, setNewTitle] = useState('')
  const [newArchetype, setNewArchetype] = useState<BaseArchetype>('doom')
  const [newAccent, setNewAccent] = useState('#22C55E')
  const [newVoiceId, setNewVoiceId] = useState('norman')
  const [newDspPreset, setNewDspPreset] = useState<DspPresetId>('sovereign')
  const [newRate, setNewRate] = useState(1.0)
  const [newPersona, setNewPersona] = useState('')
  const [newSample, setNewSample] = useState(
    'Custom assistant online and awaiting your command.'
  )

  const speakerRef = useRef<SpeechSpeaker | null>(null)
  const activeCharIdSpeakingRef = useRef<string | null>(null)

  const refreshVoices = async (): Promise<void> => {
    const status = await window.jarvisAPI.tts.getStatus()
    setVoicePack(status)
  }

  useEffect(() => {
    void refreshVoices()
    speakerRef.current = new SpeechSpeaker(
      (isSpeaking) => {
        if (!isSpeaking) {
          setSpeakingCardId(null)
          activeCharIdSpeakingRef.current = null
        } else {
          setSpeakingCardId(activeCharIdSpeakingRef.current)
        }
      },
      (lvl) => setSpeakingLevel(lvl)
    )
    return () => {
      speakerRef.current?.stop()
    }
  }, [])

  const allCharacters = getAllCharacters(config.appearance.customCharacters)

  const selectActiveCharacter = async (characterId: string): Promise<void> => {
    const res = await window.jarvisAPI.config.update({
      appearance: { activeCharacter: characterId }
    })
    onSaved(res.config)
  }

  const updateCharacterVoice = async (
    characterId: string,
    patch: { voiceId?: string; dspPreset?: DspPresetId }
  ): Promise<void> => {
    const existing = config.appearance.characterVoiceOverrides[characterId] ?? {}
    const res = await window.jarvisAPI.config.update({
      appearance: {
        characterVoiceOverrides: {
          [characterId]: { ...existing, ...patch }
        }
      }
    })
    onSaved(res.config)
  }

  const handleTestVoice = (char: CharacterDefinition): void => {
    if (speakingCardId === char.id) {
      speakerRef.current?.stop()
      return
    }
    const resolved = resolveCharacter(
      char.id,
      config.appearance.customCharacters,
      config.appearance.characterVoiceOverrides
    )
    activeCharIdSpeakingRef.current = char.id
    setSpeakingCardId(char.id)
    speakerRef.current?.speakAll(resolved.sampleLine, {
      voiceId: resolved.voiceId,
      dspPreset: resolved.dspPreset,
      rateOverride: resolved.rateOverride
    })
  }

  const handlePreviewRawVoice = (voiceId: string, label: string): void => {
    activeCharIdSpeakingRef.current = `voice:${voiceId}`
    setSpeakingCardId(`voice:${voiceId}`)
    speakerRef.current?.speakAll(
      `Testing open-source neural voice ${label}. Systems operational.`,
      { voiceId, dspPreset: 'clean' }
    )
  }

  const handleCreateCharacter = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    const cleanName = newName.trim()
    if (!cleanName) return

    const id = `custom-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`
    const created: CharacterDefinition = {
      id,
      name: cleanName,
      title: newTitle.trim() || 'Custom Companion',
      tagline: `Custom ${newArchetype.toUpperCase()} character`,
      archetype: newArchetype,
      accentHex: newAccent,
      voiceId: newVoiceId,
      dspPreset: newDspPreset,
      rateOverride: newRate,
      placeholder: `Ask ${cleanName}…`,
      personaPrompt:
        newPersona.trim() ||
        `Speak in character as ${cleanName}, keeping answers crisp, accurate, and helpful.`,
      sampleLine:
        newSample.trim() || `${cleanName} online and ready for your command.`,
      builtIn: false
    }

    const res = await window.jarvisAPI.config.update({
      appearance: {
        customCharacters: [...config.appearance.customCharacters, created],
        activeCharacter: created.id
      }
    })
    onSaved(res.config)
    setShowBuilder(false)
    setNewName('')
    setNewTitle('')
    setNewPersona('')
    setNotice({ ok: true, text: `Created and activated "${created.name}".` })
  }

  const handleDeleteCustomCharacter = async (id: string): Promise<void> => {
    const nextCustom = config.appearance.customCharacters.filter((c) => c.id !== id)
    const nextActive =
      config.appearance.activeCharacter === id ? 'spidey' : config.appearance.activeCharacter
    const res = await window.jarvisAPI.config.update({
      appearance: {
        customCharacters: nextCustom,
        activeCharacter: nextActive
      }
    })
    onSaved(res.config)
  }

  const handleImportVoice = async (): Promise<void> => {
    setImportingVoice(true)
    setNotice(null)
    try {
      const res = await window.jarvisAPI.tts.importVoiceFile()
      if (res.ok && res.voice) {
        await refreshVoices()
        setNotice({
          ok: true,
          text: `Imported voice "${res.voice.label}" (${res.voice.modelFile}).`
        })
      } else if (res.error && res.error !== 'Canceled') {
        setNotice({ ok: false, text: res.error })
      }
    } finally {
      setImportingVoice(false)
    }
  }

  const handleDownloadCatalogVoice = async (catalogId: string): Promise<void> => {
    setBusyDownloadId(catalogId)
    setNotice(null)
    try {
      const res = await window.jarvisAPI.tts.downloadCatalogVoice(catalogId)
      if (res.ok && res.voice) {
        await refreshVoices()
        setNotice({
          ok: true,
          text: `Downloaded "${res.voice.label}" (${res.voice.license}).`
        })
      } else {
        setNotice({ ok: false, text: res.error || 'Voice download failed' })
      }
    } finally {
      setBusyDownloadId(null)
    }
  }

  const extraCatalog = OPEN_SOURCE_VOICE_CATALOG.filter(
    (c) => !voicePack.voices.some((v) => v.id === c.id)
  )

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">
              Characters &amp; Open-Source Neural Voices
            </h2>
            <p className="text-xs text-slate-400">
              Select your floating 3D companion, customize their Piper neural voice &amp; DSP
              chain, or create new characters.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] ${
                voicePack.piperReady
                  ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-400/30 bg-amber-500/10 text-amber-200'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>
                {voicePack.piperReady
                  ? `Piper Neural TTS Ready (${voicePack.voices.length} voices · MIT / PD)`
                  : 'Piper Offline Fallback'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowBuilder((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-400 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-300"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>{showBuilder ? 'Close Builder' : 'Add Custom Character'}</span>
            </button>
          </div>
        </div>

        {/* Persona Prompt Toggle */}
        <div className="hud-panel-solid flex items-center justify-between rounded-2xl px-5 py-3.5">
          <div className="flex items-center gap-3">
            <Sparkles className="h-4 w-4 text-sky-400" />
            <div>
              <div className="text-xs font-semibold text-slate-100">
                Speak &amp; Respond in Character Persona
              </div>
              <div className="text-[11px] text-slate-400">
                Automatically applies the active character’s personality prompt (e.g., witty Spidey
                or commanding Dr. Doom) to replies.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              void window.jarvisAPI.config
                .update({
                  appearance: { useCharacterPersona: !config.appearance.useCharacterPersona }
                })
                .then((res) => onSaved(res.config))
            }
            className={`relative h-6 w-11 rounded-full transition ${
              config.appearance.useCharacterPersona ? 'bg-sky-400' : 'bg-slate-700'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-slate-950 transition-transform ${
                config.appearance.useCharacterPersona ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {notice && (
          <div
            className={`rounded-xl border px-4 py-2.5 text-xs ${
              notice.ok
                ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-400/35 bg-rose-500/10 text-rose-200'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Add Custom Character Form */}
        {showBuilder && (
          <form
            onSubmit={(e) => void handleCreateCharacter(e)}
            className="hud-panel-solid rounded-2xl border-sky-400/35 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-sky-200">
                Create Custom 3D Character
              </h3>
              <span className="text-[11px] text-slate-400">
                Uses local retro 3D rig + open-source Piper neural voice
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Character Name</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Iron Sovereign"
                  className="w-full rounded-xl border border-sky-400/20 bg-[#080B12] px-3 py-2 text-xs text-slate-100 outline-none focus:border-sky-400/50"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-400">Title / Subtitle</label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Arcane Strategist"
                  className="w-full rounded-xl border border-sky-400/20 bg-[#080B12] px-3 py-2 text-xs text-slate-100 outline-none focus:border-sky-400/50"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-400">3D Model Archetype</label>
                <select
                  value={newArchetype}
                  onChange={(e) => setNewArchetype(e.target.value as BaseArchetype)}
                  className="w-full rounded-xl border border-sky-400/20 bg-[#080B12] px-3 py-2 text-xs text-slate-100 outline-none focus:border-sky-400/50"
                >
                  {ARCHETYPE_OPTIONS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-400">Neural Voice</label>
                <select
                  value={newVoiceId}
                  onChange={(e) => setNewVoiceId(e.target.value)}
                  className="w-full rounded-xl border border-sky-400/20 bg-[#080B12] px-3 py-2 text-xs text-slate-100 outline-none focus:border-sky-400/50"
                >
                  {voicePack.voices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-400">Voice DSP Filter</label>
                <select
                  value={newDspPreset}
                  onChange={(e) => setNewDspPreset(e.target.value as DspPresetId)}
                  className="w-full rounded-xl border border-sky-400/20 bg-[#080B12] px-3 py-2 text-xs text-slate-100 outline-none focus:border-sky-400/50"
                >
                  {Object.values(DSP_PRESETS).map((dsp) => (
                    <option key={dsp.id} value={dsp.id}>
                      {dsp.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 flex items-center justify-between text-xs text-slate-400">
                  <span>Speech Speed</span>
                  <span className="font-mono text-sky-300">{newRate.toFixed(2)}x</span>
                </label>
                <input
                  type="range"
                  min={0.78}
                  max={1.25}
                  step={0.02}
                  value={newRate}
                  onChange={(e) => setNewRate(Number(e.target.value))}
                  className="mt-2 w-full accent-sky-400"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs text-slate-400">Aura Color:</span>
              {ACCENT_PRESETS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setNewAccent(hex)}
                  style={{ backgroundColor: hex }}
                  className={`h-5 w-5 rounded-full transition ${
                    newAccent === hex ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0F141F]' : ''
                  }`}
                />
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  Character Persona Prompt
                </label>
                <input
                  type="text"
                  value={newPersona}
                  onChange={(e) => setNewPersona(e.target.value)}
                  placeholder="Tone & style instructions for AI responses…"
                  className="w-full rounded-xl border border-sky-400/20 bg-[#080B12] px-3 py-2 text-xs text-slate-100 outline-none focus:border-sky-400/50"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Sample Voice Line</label>
                <input
                  type="text"
                  value={newSample}
                  onChange={(e) => setNewSample(e.target.value)}
                  className="w-full rounded-xl border border-sky-400/20 bg-[#080B12] px-3 py-2 text-xs text-slate-100 outline-none focus:border-sky-400/50"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBuilder(false)}
                className="rounded-xl border border-sky-400/20 px-4 py-2 text-xs text-slate-300 hover:bg-sky-400/10"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!newName.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-400 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-300 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create &amp; Select</span>
              </button>
            </div>
          </form>
        )}

        {/* Character Selection Grid */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {allCharacters.map((char) => {
            const resolved = resolveCharacter(
              char.id,
              config.appearance.customCharacters,
              config.appearance.characterVoiceOverrides
            )
            const isSelected = config.appearance.activeCharacter === char.id
            const isSpeakingThis = speakingCardId === char.id
            const cardAnimMode: CharacterAnimMode = isSpeakingThis
              ? 'speaking'
              : previewModes[char.id] ?? 'idle'

            return (
              <div
                key={char.id}
                className={`hud-panel-solid flex flex-col justify-between rounded-2xl p-4 transition ${
                  isSelected
                    ? 'border-sky-400/60 shadow-[0_0_26px_rgba(56,189,248,0.14)]'
                    : 'hover:border-sky-400/30'
                }`}
              >
                <div className="flex gap-4">
                  {/* Live 3D Character Preview */}
                  <div className="flex flex-col items-center gap-2 shrink-0">
                    <div className="relative flex items-center justify-center rounded-2xl border border-sky-400/15 bg-[#080B12] p-1.5">
                      <div
                        style={{ backgroundColor: `${resolved.accentHex}28` }}
                        className="pointer-events-none absolute inset-3 rounded-full blur-xl"
                      />
                      <Character3D
                        archetype={resolved.archetype}
                        accentHex={resolved.accentHex}
                        mode={cardAnimMode}
                        audioLevel={cardAnimMode === 'listening' ? 0.55 : 0}
                        speakingLevel={
                          isSpeakingThis ? speakingLevel : cardAnimMode === 'speaking' ? 0.55 : 0
                        }
                        size="preview"
                      />
                    </div>

                    {/* Interactive Animation Tester Pills */}
                    <div className="flex items-center gap-1">
                      {(['idle', 'listening', 'thinking', 'speaking'] as CharacterAnimMode[]).map(
                        (m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() =>
                              setPreviewModes((prev) => ({ ...prev, [char.id]: m }))
                            }
                            className={`rounded-md px-1.5 py-0.5 text-[10px] capitalize transition ${
                              cardAnimMode === m
                                ? 'bg-sky-400/20 text-sky-200'
                                : 'text-slate-500 hover:text-slate-300'
                            }`}
                          >
                            {m === 'listening'
                              ? 'Mic'
                              : m === 'speaking'
                                ? 'Act'
                                : m}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {/* Metadata & Voice/DSP Dropdowns */}
                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-semibold text-slate-100">
                              {resolved.name}
                            </h3>
                            {isSelected && (
                              <span className="rounded-full bg-sky-400/20 px-2 py-0.5 text-[10px] font-medium text-sky-300">
                                Active
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-medium text-sky-300/85">
                            {resolved.title}
                          </div>
                        </div>

                        {!char.builtIn && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteCustomCharacter(char.id)}
                            title="Delete custom character"
                            className="rounded-lg p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                        {resolved.tagline}
                      </p>
                    </div>

                    {/* Per-Character Voice & DSP Selectors */}
                    <div className="mt-3 space-y-2">
                      <div>
                        <label className="mb-1 block text-[10px] uppercase tracking-wider text-slate-500">
                          Neural Voice
                        </label>
                        <select
                          value={resolved.voiceId}
                          onChange={(e) =>
                            void updateCharacterVoice(char.id, { voiceId: e.target.value })
                          }
                          className="w-full rounded-lg border border-sky-400/15 bg-[#080B12] px-2.5 py-1.5 text-[11px] text-slate-200 outline-none focus:border-sky-400/45"
                        >
                          {voicePack.voices.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.label} ({v.license})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 block text-[10px] uppercase tracking-wider text-slate-500">
                          Voice DSP Style
                        </label>
                        <select
                          value={resolved.dspPreset}
                          onChange={(e) =>
                            void updateCharacterVoice(char.id, {
                              dspPreset: e.target.value as DspPresetId
                            })
                          }
                          className="w-full rounded-lg border border-sky-400/15 bg-[#080B12] px-2.5 py-1.5 text-[11px] text-slate-200 outline-none focus:border-sky-400/45"
                        >
                          {Object.values(DSP_PRESETS).map((dsp) => (
                            <option key={dsp.id} value={dsp.id}>
                              {dsp.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Action Footer */}
                <div className="mt-4 flex items-center justify-between border-t border-sky-400/10 pt-3">
                  <button
                    type="button"
                    onClick={() => handleTestVoice(resolved)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition ${
                      isSpeakingThis
                        ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                        : 'border-sky-400/20 bg-[#080B12] text-slate-300 hover:border-sky-400/45 hover:text-sky-200'
                    }`}
                  >
                    {isSpeakingThis ? (
                      <>
                        <Square className="h-3 w-3 fill-current" />
                        <span>Stop Voice</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3.5 w-3.5 text-sky-400" />
                        <span>Test Voice</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void selectActiveCharacter(char.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
                      isSelected
                        ? 'bg-sky-400/20 text-sky-200'
                        : 'bg-sky-400 text-slate-950 hover:bg-sky-300'
                    }`}
                  >
                    {isSelected && <Check className="h-3.5 w-3.5" />}
                    <span>{isSelected ? 'Selected' : 'Use Character'}</span>
                  </button>
                </div>
              </div>
            )
          })}
        </div>

        {/* Open-Source Voice Library (+ Import / + Download Public Domain Voices) */}
        <section className="hud-panel-solid rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                Open-Source Voice Library
              </h3>
              <p className="text-xs text-slate-400">
                All voices run 100% locally via Piper TTS (MIT). Import your own{' '}
                <code className="font-mono text-sky-300">.onnx</code> +{' '}
                <code className="font-mono text-sky-300">.onnx.json</code> or download extra
                Public Domain voices below.
              </p>
            </div>

            <button
              type="button"
              disabled={importingVoice}
              onClick={() => void handleImportVoice()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/25 bg-sky-400/10 px-3 py-1.5 text-xs font-medium text-sky-200 transition hover:bg-sky-400/20 disabled:opacity-50"
            >
              {importingVoice ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FolderPlus className="h-3.5 w-3.5" />
              )}
              <span>Import Local .onnx Voice</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {voicePack.voices.map((v) => (
              <div
                key={v.id}
                className="flex items-center justify-between rounded-xl border border-sky-400/15 bg-[#080B12] px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-slate-100">{v.label}</div>
                  <div className="truncate font-mono text-[10px] text-slate-400">
                    {v.modelFile} · <span className="text-emerald-400">{v.license}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handlePreviewRawVoice(v.id, v.label)}
                  className="ml-2 rounded-lg border border-sky-400/20 px-2.5 py-1 text-[11px] text-sky-300 hover:bg-sky-400/15 shrink-0"
                >
                  Play
                </button>
              </div>
            ))}

            {extraCatalog.map((item) => {
              const downloading = busyDownloadId === item.id
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-xl border border-dashed border-sky-400/20 bg-[#080B12]/70 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-slate-200">
                      {item.label}
                    </div>
                    <div className="truncate text-[10px] text-slate-400">
                      {item.description} · <span className="text-emerald-400">{item.license}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={downloading}
                    onClick={() => void handleDownloadCatalogVoice(item.id)}
                    className="ml-2 inline-flex items-center gap-1 rounded-lg bg-sky-400/20 px-2.5 py-1 text-[11px] font-medium text-sky-200 hover:bg-sky-400/30 disabled:opacity-50 shrink-0"
                  >
                    {downloading ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Download className="h-3 w-3" />
                    )}
                    <span>{downloading ? 'Fetching…' : 'Download'}</span>
                  </button>
                </div>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
