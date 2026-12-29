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
  { id: 'spidey', label: 'Spidey (Classic Retro)' },
  { id: 'spidey-drop', label: 'Spidey · Web-Drop (Inverted Skin)' },
  { id: 'dexter', label: 'Dexter (Orbital Mecha-Bot)' },
  { id: 'doom', label: 'Dr. Doom (Armored Sovereign)' },
  { id: 'jarvis', label: 'J.A.R.V.I.S. Core (Holo Orb)' },
  { id: 'nova', label: 'Nova (Cyber Droid)' },
  { id: 'aegis', label: 'Aegis (Modern Industrial Core)' }
]

const ACCENT_PRESETS = ['#E11D48', '#22D3EE', '#22C55E', '#38BDF8', '#F59E0B']

export const CharactersView: React.FC<CharactersViewProps> = ({ config, onSaved }) => {
  const [voicePack, setVoicePack] = useState<VoicePackStatus>({
    piperReady: false,
    voices: []
  })
  const [previewModes, setPreviewModes] = useState<Record<string, CharacterAnimMode>>({})
  const [previewDropCounts, setPreviewDropCounts] = useState<Record<string, number>>({})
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
    <div className="adrenalin-canvas h-full overflow-y-auto p-5">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-[var(--app-text)]">
              Characters &amp; Open-Source Neural Voices
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[var(--app-text-secondary)]">
              Select your floating 3D companion, switch Spider-Man skins, customize Piper neural
              voices &amp; DSP chains, or create new characters.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`inline-flex items-center gap-1.5 rounded-[4px] border px-3 py-1 text-[11px] ${
                voicePack.piperReady
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-500/35 bg-amber-500/10 text-amber-200'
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
              className="adrenalin-btn-primary inline-flex items-center gap-1.5 rounded-[6px] px-4 py-2 text-[12.5px] font-semibold"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>{showBuilder ? 'Close Builder' : 'Add Custom Character'}</span>
            </button>
          </div>
        </div>

        {/* Persona Prompt Toggle */}
        <div className="adrenalin-card flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <Sparkles className="h-4 w-4 text-[#E11D48]" />
            <div>
              <div className="text-xs font-semibold text-[var(--app-text)]">
                Speak &amp; Respond in Character Persona
              </div>
              <div className="text-[11px] text-[var(--app-text-secondary)]">
                Automatically applies the active character’s personality prompt (e.g., witty Spidey,
                analytical Dexter, or commanding Dr. Doom) to replies.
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
            className={`relative h-[18px] w-9 rounded-full transition-colors ${
              config.appearance.useCharacterPersona ? 'bg-[#E11D48]' : 'bg-[var(--app-border-strong)]'
            }`}
          >
            <span
              className={`absolute top-[2px] left-[2px] h-[14px] w-[14px] rounded-full bg-white shadow transition-transform ${
                config.appearance.useCharacterPersona ? 'translate-x-[18px]' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {notice && (
          <div
            className={`rounded-[4px] border px-4 py-2 text-xs ${
              notice.ok
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Add Custom Character Form */}
        {showBuilder && (
          <form
            onSubmit={(e) => void handleCreateCharacter(e)}
            className="adrenalin-card border-[#E11D48]/50 p-4 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--app-text)]">
                Create Custom 3D Character
              </h3>
              <span className="text-[11px] text-[var(--app-text-muted)]">
                Uses local 3D rig + open-source Piper neural voice
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] text-[var(--app-text-secondary)]">
                  Character Name
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Iron Sovereign"
                  className="w-full rounded-[4px] border border-[var(--app-border-strong)] bg-[var(--app-surface-subtle)] px-3 py-1.5 text-xs text-[var(--app-text)] outline-none focus:border-[#E11D48]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-[var(--app-text-secondary)]">
                  Title / Subtitle
                </label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Arcane Strategist"
                  className="w-full rounded-[4px] border border-[var(--app-border-strong)] bg-[var(--app-surface-subtle)] px-3 py-1.5 text-xs text-[var(--app-text)] outline-none focus:border-[#E11D48]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-[var(--app-text-secondary)]">
                  3D Model Archetype
                </label>
                <select
                  value={newArchetype}
                  onChange={(e) => setNewArchetype(e.target.value as BaseArchetype)}
                  className="w-full rounded-[4px] border border-[var(--app-border-strong)] bg-[var(--app-surface-subtle)] px-3 py-1.5 text-xs text-[var(--app-text)] outline-none focus:border-[#E11D48]"
                >
                  {ARCHETYPE_OPTIONS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-[var(--app-text-secondary)]">
                  Neural Voice
                </label>
                <select
                  value={newVoiceId}
                  onChange={(e) => setNewVoiceId(e.target.value)}
                  className="w-full rounded-[4px] border border-[var(--app-border-strong)] bg-[var(--app-surface-subtle)] px-3 py-1.5 text-xs text-[var(--app-text)] outline-none focus:border-[#E11D48]"
                >
                  {voicePack.voices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-[var(--app-text-secondary)]">
                  Voice DSP Filter
                </label>
                <select
                  value={newDspPreset}
                  onChange={(e) => setNewDspPreset(e.target.value as DspPresetId)}
                  className="w-full rounded-[4px] border border-[var(--app-border-strong)] bg-[var(--app-surface-subtle)] px-3 py-1.5 text-xs text-[var(--app-text)] outline-none focus:border-[#E11D48]"
                >
                  {Object.values(DSP_PRESETS).map((dsp) => (
                    <option key={dsp.id} value={dsp.id}>
                      {dsp.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 flex items-center justify-between text-[11px] text-[var(--app-text-secondary)]">
                  <span>Speech Speed</span>
                  <span className="font-mono text-[#E11D48]">{newRate.toFixed(2)}x</span>
                </label>
                <input
                  type="range"
                  min={0.78}
                  max={1.25}
                  step={0.02}
                  value={newRate}
                  onChange={(e) => setNewRate(Number(e.target.value))}
                  className="adrenalin-range mt-2 w-full"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs text-[var(--app-text-secondary)]">Aura Color:</span>
              {ACCENT_PRESETS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setNewAccent(hex)}
                  style={{ backgroundColor: hex }}
                  className={`h-5 w-5 rounded-[4px] transition ${
                    newAccent === hex ? 'ring-2 ring-white ring-offset-2 ring-offset-[#18181D]' : ''
                  }`}
                />
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] text-[var(--app-text-secondary)]">
                  Character Persona Prompt
                </label>
                <input
                  type="text"
                  value={newPersona}
                  onChange={(e) => setNewPersona(e.target.value)}
                  placeholder="Tone & style instructions for AI responses…"
                  className="w-full rounded-[4px] border border-[var(--app-border-strong)] bg-[var(--app-surface-subtle)] px-3 py-1.5 text-xs text-[var(--app-text)] outline-none focus:border-[#E11D48]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--app-text-secondary)]">
                  Sample Voice Line
                </label>
                <input
                  type="text"
                  value={newSample}
                  onChange={(e) => setNewSample(e.target.value)}
                  className="w-full rounded-[4px] border border-[var(--app-border-strong)] bg-[var(--app-surface-subtle)] px-3 py-1.5 text-xs text-[var(--app-text)] outline-none focus:border-[#E11D48]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBuilder(false)}
                className="rounded-[4px] border border-[var(--app-border-strong)] px-4 py-1.5 text-xs text-[var(--app-text-secondary)] hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!newName.trim()}
                className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#E11D48] px-4 py-1.5 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create &amp; Select</span>
              </button>
            </div>
          </form>
        )}

        {/* Character Selection Grid */}
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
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
            const supportsDrop =
              resolved.archetype === 'spidey-drop' || resolved.archetype === 'dexter'

            return (
              <div
                key={char.id}
                className={`adrenalin-card flex flex-col justify-between p-4 transition ${
                  isSelected
                    ? 'border-[#E11D48] shadow-[0_0_0_1px_rgba(225,29,72,0.4)]'
                    : 'hover:border-[var(--app-border-strong)]'
                }`}
              >
                <div className="flex gap-4">
                  {/* Live 3D Character Preview */}
                  <div className="flex flex-col items-center gap-2 shrink-0">
                    <div className="relative flex h-[156px] w-[142px] items-center justify-center overflow-hidden rounded-[6px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] p-1">
                      <div
                        style={{ backgroundColor: `${resolved.accentHex}24` }}
                        className="pointer-events-none absolute inset-4 rounded-full blur-xl"
                      />
                      <Character3D
                        archetype={resolved.archetype}
                        accentHex={resolved.accentHex}
                        mode={cardAnimMode}
                        audioLevel={cardAnimMode === 'listening' ? 0.55 : 0}
                        speakingLevel={
                          isSpeakingThis ? speakingLevel : cardAnimMode === 'speaking' ? 0.55 : 0
                        }
                        summonTrigger={previewDropCounts[char.id] ?? 0}
                        size="preview"
                      />
                    </div>

                    {/* Interactive Animation Tester Pills */}
                    <div className="flex flex-wrap items-center justify-center gap-1">
                      {(['idle', 'listening', 'thinking', 'speaking'] as CharacterAnimMode[]).map(
                        (m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() =>
                              setPreviewModes((prev) => ({ ...prev, [char.id]: m }))
                            }
                            className={`rounded-[3px] px-1.5 py-0.5 text-[10px] capitalize transition ${
                              cardAnimMode === m
                                ? 'bg-[#E11D48]/20 text-[#FB7185] font-medium'
                                : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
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
                      {supportsDrop && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewDropCounts((prev) => ({
                              ...prev,
                              [char.id]: (prev[char.id] ?? 0) + 1
                            }))
                          }
                          title="Replay summon drop animation"
                          className="rounded-[3px] border border-[#E11D48]/40 bg-[#E11D48]/10 px-1.5 py-0.5 text-[10px] font-medium text-[#FB7185] transition hover:bg-[#E11D48]/25"
                        >
                          Drop
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Metadata & Voice/DSP Dropdowns */}
                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="text-[15px] font-semibold text-[var(--app-text)]">
                              {resolved.name}
                            </h3>
                            {resolved.skinLabel && (
                              <span className="rounded-[3px] border border-[var(--app-border-strong)] bg-[var(--app-surface-subtle)] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-[var(--app-text-secondary)]">
                                {resolved.skinLabel}
                              </span>
                            )}
                            {isSelected && (
                              <span className="rounded-[3px] bg-[#E11D48] px-1.5 py-0.5 text-[9.5px] font-semibold text-white">
                                Active
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[11px] font-medium text-[var(--app-text-secondary)]">
                            {resolved.title}
                          </div>
                        </div>

                        {!char.builtIn && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteCustomCharacter(char.id)}
                            title="Delete custom character"
                            className="rounded-[4px] p-1 text-[var(--app-text-muted)] hover:bg-rose-500/15 hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--app-text-secondary)]">
                        {resolved.tagline}
                      </p>
                    </div>

                    {/* Per-Character Voice & DSP Selectors */}
                    <div className="mt-3 space-y-2">
                      <div>
                        <label className="mb-1 block text-[10px] uppercase tracking-wider text-[var(--app-text-muted)]">
                          Neural Voice
                        </label>
                        <select
                          value={resolved.voiceId}
                          onChange={(e) =>
                            void updateCharacterVoice(char.id, { voiceId: e.target.value })
                          }
                          className="w-full rounded-[5px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-2.5 py-1.5 text-[12px] text-[var(--app-text)] outline-none focus:border-[#F43F5E]"
                        >
                          {voicePack.voices.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.label} ({v.license})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 block text-[10.5px] font-medium uppercase tracking-wider text-[var(--app-text-muted)]">
                          Voice DSP Style
                        </label>
                        <select
                          value={resolved.dspPreset}
                          onChange={(e) =>
                            void updateCharacterVoice(char.id, {
                              dspPreset: e.target.value as DspPresetId
                            })
                          }
                          className="w-full rounded-[5px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-2.5 py-1.5 text-[12px] text-[var(--app-text)] outline-none focus:border-[#F43F5E]"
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
                <div className="mt-3.5 flex items-center justify-between border-t border-[var(--app-border)] pt-3">
                  <button
                    type="button"
                    onClick={() => handleTestVoice(resolved)}
                    className={`inline-flex items-center gap-1.5 rounded-[4px] border px-3 py-1.5 text-xs transition ${
                      isSpeakingThis
                        ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                        : 'border-[var(--app-border-strong)] bg-[var(--app-surface-subtle)] text-[var(--app-text-secondary)] hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)]'
                    }`}
                  >
                    {isSpeakingThis ? (
                      <>
                        <Square className="h-3 w-3 fill-current" />
                        <span>Stop Voice</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3.5 w-3.5 text-[#E11D48]" />
                        <span>Test Voice</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void selectActiveCharacter(char.id)}
                    className={`inline-flex items-center gap-1.5 rounded-[6px] px-4 py-1.5 text-[12.5px] font-semibold transition ${
                      isSelected
                        ? 'bg-[#F43F5E]/15 text-[#FB7185] border border-[#F43F5E]/40'
                        : 'adrenalin-btn-primary'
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
        <section className="adrenalin-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[var(--app-text)]">
                Open-Source Voice Library
              </h3>
              <p className="text-xs text-[var(--app-text-secondary)]">
                All voices run 100% locally via Piper TTS (MIT). Import your own{' '}
                <code className="font-mono text-[#FB7185]">.onnx</code> +{' '}
                <code className="font-mono text-[#FB7185]">.onnx.json</code> or download extra
                Public Domain voices below.
              </p>
            </div>

            <button
              type="button"
              disabled={importingVoice}
              onClick={() => void handleImportVoice()}
              className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#E11D48]/40 bg-[#E11D48]/12 px-3 py-1.5 text-xs font-medium text-[#FB7185] transition hover:bg-[#E11D48]/22 disabled:opacity-50"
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
                className="flex items-center justify-between rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-[var(--app-text)]">
                    {v.label}
                  </div>
                  <div className="truncate font-mono text-[10px] text-[var(--app-text-muted)]">
                    {v.modelFile} · <span className="text-emerald-400">{v.license}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handlePreviewRawVoice(v.id, v.label)}
                  className="ml-2 rounded-[4px] border border-[var(--app-border-strong)] px-2.5 py-1 text-[11px] text-[var(--app-text-secondary)] hover:bg-[var(--app-surface-hover)] hover:text-[var(--app-text)] shrink-0"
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
                  className="flex items-center justify-between rounded-[4px] border border-dashed border-[var(--app-border-strong)] bg-[var(--app-surface-subtle)] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-[var(--app-text)]">
                      {item.label}
                    </div>
                    <div className="truncate text-[10px] text-[var(--app-text-muted)]">
                      {item.description} · <span className="text-emerald-400">{item.license}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={downloading}
                    onClick={() => void handleDownloadCatalogVoice(item.id)}
                    className="ml-2 inline-flex items-center gap-1 rounded-[4px] bg-[#E11D48] px-2.5 py-1 text-[11px] font-medium text-white hover:brightness-110 disabled:opacity-50 shrink-0"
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
