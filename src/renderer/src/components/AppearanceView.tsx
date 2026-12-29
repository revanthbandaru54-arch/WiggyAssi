import React, { useEffect, useRef, useState } from 'react'
import {
  Cpu,
  Keyboard,
  Languages,
  Lock,
  Mic,
  Moon,
  Move,
  Power,
  Radio,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Unlock,
  Volume2
} from 'lucide-react'
import { OPEN_SOURCE_VOICE_CATALOG, resolveCharacter } from '@shared/characters'
import { AnimationIntensity, PublicConfig, ThemeMode, WidgetRuntimeState } from '@shared/types'
import { SpeechSpeaker } from '../utils/speechSpeaker'

interface AppearanceViewProps {
  config: PublicConfig
  widgetState: WidgetRuntimeState
  onSaved: (config: PublicConfig) => void
}

function keyEventToAccelerator(e: React.KeyboardEvent): string | null {
  const modifiers: string[] = []
  if (e.ctrlKey) modifiers.push('Control')
  if (e.altKey) modifiers.push('Alt')
  if (e.shiftKey) modifiers.push('Shift')
  if (e.metaKey) modifiers.push('Super')

  const key = e.key
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(key)) return null
  if (modifiers.length === 0) return null

  const normalizedKey =
    key === ' '
      ? 'Space'
      : key.length === 1
        ? key.toUpperCase()
        : key.startsWith('Arrow')
          ? key.replace('Arrow', '')
          : key

  return [...modifiers, normalizedKey].join('+')
}

export const AppearanceView: React.FC<AppearanceViewProps> = ({
  config,
  widgetState,
  onSaved
}) => {
  const [hotkey, setHotkey] = useState(config.hotkeys.summonWidget)
  const [capturingHotkey, setCapturingHotkey] = useState(false)
  const [hotkeyMessage, setHotkeyMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [testingLang, setTestingLang] = useState<'en' | 'te' | 'hi' | null>(null)
  const testerRef = useRef<SpeechSpeaker | null>(null)

  useEffect(() => {
    testerRef.current = new SpeechSpeaker((isNowSpeaking) => {
      if (!isNowSpeaking) setTestingLang(null)
    })
    return () => {
      testerRef.current?.stop()
    }
  }, [])

  const testVoice = (lang: 'en' | 'te' | 'hi'): void => {
    if (!testerRef.current) return
    if (testingLang === lang) {
      testerRef.current.stop()
      setTestingLang(null)
      return
    }
    const activeChar = resolveCharacter(
      config.appearance.activeCharacter,
      config.appearance.customCharacters,
      config.appearance.characterVoiceOverrides
    )
    testerRef.current.configureVoice(
      activeChar.voiceId,
      lang === 'en' ? 'studio' : 'clean',
      activeChar.rateOverride,
      {
        characterId: activeChar.id,
        englishVoiceId: config.appearance.englishVoiceId,
        teluguVoiceId: config.appearance.teluguVoiceId,
        hindiVoiceId: config.appearance.hindiVoiceId,
        voiceSpeed: config.appearance.voiceSpeed ?? 1.12
      }
    )
    setTestingLang(lang)
    if (lang === 'en') {
      const targetVoice =
        config.appearance.englishVoiceId && config.appearance.englishVoiceId !== 'auto'
          ? config.appearance.englishVoiceId
          : activeChar.voiceId
      testerRef.current.speakAll(
        'Hello! Studio voice mastering is active and ready whenever you want to interrupt.',
        { voiceId: targetVoice, dspPreset: 'studio' }
      )
    } else if (lang === 'te') {
      testerRef.current.speakAll(
        'నమస్కారం! తెలుగు వాయిస్ ఇప్పుడు మరింత స్పష్టంగా వినిపిస్తోంది.',
        { voiceId: config.appearance.teluguVoiceId }
      )
    } else {
      testerRef.current.speakAll(
        'नमस्ते! हिंदी आवाज़ अब बिल्कुल साफ़ और स्वाभाविक है।',
        { voiceId: config.appearance.hindiVoiceId }
      )
    }
  }

  const bundledEnglishVoices = OPEN_SOURCE_VOICE_CATALOG.filter(
    (v) => v.language === 'en' && v.bundled
  )

  useEffect(() => {
    setHotkey(config.hotkeys.summonWidget)
  }, [config.hotkeys.summonWidget])

  const updateAppearance = async (
    patch: Partial<PublicConfig['appearance']>
  ): Promise<void> => {
    const res = await window.jarvisAPI.config.update({ appearance: patch })
    onSaved(res.config)
  }

  const applyHotkey = async (nextAccelerator: string): Promise<void> => {
    setHotkeyMessage(null)
    const res = await window.jarvisAPI.config.update({
      hotkeys: { summonWidget: nextAccelerator }
    })
    onSaved(res.config)
    if (res.hotkeyError) {
      setHotkeyMessage({ ok: false, text: res.hotkeyError })
    } else {
      setHotkeyMessage({ ok: true, text: `Global shortcut active: ${res.config.hotkeys.summonWidget}` })
    }
  }

  const handleHotkeyKeyDown = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (!capturingHotkey) return
    e.preventDefault()
    e.stopPropagation()
    const combo = keyEventToAccelerator(e)
    if (!combo) return
    setHotkey(combo)
    setCapturingHotkey(false)
    void applyHotkey(combo)
  }

  return (
    <div className="adrenalin-canvas h-full overflow-y-auto p-5">
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Hotkeys &amp; Appearance</h2>
          <p className="text-xs text-slate-400">
            Configure global summon shortcuts, Spider-Man drop motion, opacity, and widget
            positioning lock.
          </p>
        </div>

        {/* Light / Dark Mode Theme Switch */}
        <section className="adrenalin-card rounded-[6px] p-5 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              {config.appearance.themeMode === 'light' ? (
                <Sun className="h-4 w-4 text-[var(--app-text)]" />
              ) : (
                <Moon className="h-4 w-4 text-[var(--app-text)]" />
              )}
              <div>
                <h3 className="text-sm font-semibold text-slate-100">Color Theme</h3>
                <p className="text-xs text-slate-400">
                  Switch both the desktop app and floating overlay between Light and Dark mode.
                </p>
              </div>
            </div>

            <div className="inline-flex rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] p-1">
              {(
                [
                  { id: 'light', label: 'Light', icon: <Sun className="h-3.5 w-3.5" /> },
                  { id: 'dark', label: 'Dark', icon: <Moon className="h-3.5 w-3.5" /> }
                ] as Array<{ id: ThemeMode; label: string; icon: React.ReactNode }>
              ).map((opt) => {
                const active = config.appearance.themeMode === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => void updateAppearance({ themeMode: opt.id })}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'bg-[var(--app-primary-bg)] text-[var(--app-primary-fg)]'
                        : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                    }`}
                  >
                    {opt.icon}
                    <span>{opt.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </section>

        {/* Global Hotkey */}
        <section className="adrenalin-card rounded-[6px] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-[#E11D48]" />
            <h3 className="text-sm font-semibold text-slate-100">Global Summon Hotkey</h3>
          </div>
          <p className="text-xs text-slate-400">
            Click the box below and press your desired modifier + key combination (for example{' '}
            <code className="font-mono text-[#FB7185]">Alt+Space</code> or{' '}
            <code className="font-mono text-[#FB7185]">Control+Shift+J</code>).
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              readOnly
              value={capturingHotkey ? 'Press key combination…' : hotkey}
              onFocus={() => setCapturingHotkey(true)}
              onBlur={() => setCapturingHotkey(false)}
              onKeyDown={handleHotkeyKeyDown}
              className={`w-64 cursor-pointer rounded-[4px] border px-3.5 py-2 font-mono text-xs outline-none transition ${
                capturingHotkey
                  ? 'border-[#E11D48] bg-[#E11D48]/14 text-[#FECDD3]'
                  : 'border-[var(--app-border)] bg-[var(--app-surface-subtle)] text-slate-100'
              }`}
            />
            <button
              type="button"
              onClick={() => void applyHotkey('Alt+Space')}
              className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3 py-2 text-xs text-slate-300 hover:border-[#E11D48]/55 hover:text-[#FECDD3]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset to Alt+Space</span>
            </button>
            <button
              type="button"
              onClick={() => void applyHotkey('Control+Shift+Space')}
              className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3 py-2 text-xs text-slate-300 hover:border-[#E11D48]/55 hover:text-[#FECDD3]"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              <span>Use Ctrl+Shift+Space (Focus-Safe)</span>
            </button>
          </div>
          {hotkeyMessage && (
            <div
              className={`text-xs ${hotkeyMessage.ok ? 'text-emerald-300' : 'text-amber-300'}`}
            >
              {hotkeyMessage.text}
            </div>
          )}
        </section>

        {/* Widget Position Lock / Unlock */}
        <section className="adrenalin-card rounded-[6px] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Move className="h-4 w-4 text-[#E11D48]" />
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  Widget Position Lock
                </h3>
                <p className="text-xs text-slate-400">
                  Unlock to drag the overlay anywhere on screen; lock to prevent accidental moves.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void window.jarvisAPI.widget.setLocked(!widgetState.locked)}
              className={`inline-flex items-center gap-2 rounded-[4px] border px-3.5 py-2 text-xs font-medium transition ${
                widgetState.locked
                  ? 'border-[var(--app-border-strong)] bg-[var(--app-surface-subtle)] text-slate-200 hover:border-[#E11D48]/55'
                  : 'border-[#E11D48] bg-[#E11D48]/14 text-[#FECDD3]'
              }`}
            >
              {widgetState.locked ? (
                <>
                  <Lock className="h-3.5 w-3.5 text-[#E11D48]" />
                  <span>Locked (Click to Unlock)</span>
                </>
              ) : (
                <>
                  <Unlock className="h-3.5 w-3.5 text-[#FB7185]" />
                  <span>Unlocked · Movable</span>
                </>
              )}
            </button>
          </div>

          <div className="flex items-center justify-between rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-4 py-2.5 text-xs">
            <span className="font-mono text-slate-400">
              {widgetState.position
                ? `Custom anchor: X ${widgetState.position.x}px, Y ${widgetState.position.y}px`
                : 'Anchored to primary display top-right workArea'}
            </span>
            <button
              type="button"
              disabled={!widgetState.hasCustomPosition}
              onClick={() => void window.jarvisAPI.widget.resetPosition()}
              className="inline-flex items-center gap-1.5 text-[#FB7185] hover:underline disabled:opacity-40 disabled:no-underline"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Snap Back to Top-Right</span>
            </button>
          </div>
        </section>

        {/* Animation & Visuals */}
        <section className="adrenalin-card rounded-[6px] p-5 space-y-5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#E11D48]" />
            <h3 className="text-sm font-semibold text-slate-100">
              Animation &amp; Overlay Tuning
            </h3>
          </div>

          <div>
            <label className="mb-2 block text-xs text-slate-400">
              Spider-Man Drop Animation Intensity
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  { id: 'full', label: 'Full Swing', desc: 'Spring overshoot & tilt' },
                  { id: 'subtle', label: 'Subtle', desc: 'Gentle compact drop' },
                  { id: 'reduced', label: 'Reduced Motion', desc: 'Clean opacity fade' }
                ] as Array<{ id: AnimationIntensity; label: string; desc: string }>
              ).map((opt) => {
                const selected = config.appearance.animationIntensity === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => void updateAppearance({ animationIntensity: opt.id })}
                    className={`rounded-[4px] border px-3 py-2.5 text-left transition ${
                      selected
                        ? 'border-[#E11D48] bg-[#E11D48]/14 text-[var(--app-text)]'
                        : 'border-[var(--app-border)] bg-[var(--app-surface-subtle)] text-slate-300 hover:border-[#E11D48]/40'
                    }`}
                  >
                    <div className="text-xs font-medium">{opt.label}</div>
                    <div className="text-[11px] text-slate-400">{opt.desc}</div>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Sliders className="h-3.5 w-3.5 text-[#E11D48]" />
                  Widget Glass Opacity
                </span>
                <span className="font-mono text-[#FB7185]">
                  {Math.round(config.appearance.widgetOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.65}
                max={1}
                step={0.02}
                value={config.appearance.widgetOpacity}
                onChange={(e) =>
                  void updateAppearance({ widgetOpacity: Number(e.target.value) })
                }
                className="w-full accent-[#E11D48]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-slate-400">
                Inactivity Auto-Hide Timeout
              </label>
              <select
                value={config.appearance.autoHideSeconds}
                onChange={(e) =>
                  void updateAppearance({ autoHideSeconds: Number(e.target.value) })
                }
                className="w-full rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3 py-2 text-xs text-slate-100 outline-none focus:border-[#E11D48]/65"
              >
                <option value={0}>Disabled (manual / blur only)</option>
                <option value={10}>10 seconds</option>
                <option value={20}>20 seconds (Default)</option>
                <option value={30}>30 seconds</option>
                <option value={60}>60 seconds</option>
              </select>
            </div>
          </div>
        </section>

        {/* Focus-Safe Overlay (Tab-Change Proof) */}
        <section className="adrenalin-card flex items-center justify-between gap-4 rounded-[6px] p-5">
          <div className="flex items-center gap-3">
            <div className="rounded-[4px] bg-emerald-400/10 p-2 text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-100">
                Focus-Safe Overlay (Tab-Change Proof)
              </div>
              <div className="text-xs text-slate-400">
                Uses non-activating window mode (<code className="font-mono">showInactive</code> +{' '}
                <code className="font-mono">WS_EX_NOACTIVATE</code>) so summoning and voice replies
                never steal focus or fire browser blur/tab-switch events.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              void updateAppearance({
                focusSafeOverlay: !config.appearance.focusSafeOverlay
              })
            }
            className={`relative h-6 w-11 shrink-0 rounded-full transition ${
              config.appearance.focusSafeOverlay ? 'bg-[#E11D48]' : 'bg-slate-700'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                config.appearance.focusSafeOverlay ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </section>

        {/* Multilingual Voice, On-Device Whisper & Hands-Free Barge-In */}
        <section className="adrenalin-card rounded-[6px] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Languages className="h-4 w-4 text-[#E11D48]" />
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                Hands-Free Loop, Barge-In &amp; Indic Voices
              </h3>
              <p className="text-xs text-slate-400">
                Configure Siri-style continuous listening, mid-speech interruption, local Whisper
                STT, and preferred Telugu/Hindi voices.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-[var(--app-border)] pt-3">
            <div className="flex items-center gap-2.5">
              <Radio className="h-4 w-4 text-emerald-400" />
              <div>
                <div className="text-xs font-semibold text-slate-100">
                  Continuous Hands-Free Conversation
                </div>
                <div className="text-[11px] text-slate-400">
                  Automatically reopens the mic after each reply and sleeps after 12s of silence.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                void updateAppearance({
                  continuousConversation: !config.appearance.continuousConversation
                })
              }
              className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                config.appearance.continuousConversation ? 'bg-[#E11D48]' : 'bg-slate-700'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                  config.appearance.continuousConversation ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between border-t border-[var(--app-border)] pt-3">
            <div className="flex items-center gap-2.5">
              <Mic className="h-4 w-4 text-[#E11D48]" />
              <div>
                <div className="text-xs font-semibold text-slate-100">
                  Voice Barge-In (Interrupt While Speaking)
                </div>
                <div className="text-[11px] text-slate-400">
                  Talk anytime while the assistant is speaking to interrupt immediately — echo-canceled.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                void updateAppearance({ bargeInEnabled: !config.appearance.bargeInEnabled })
              }
              className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                config.appearance.bargeInEnabled ? 'bg-[#E11D48]' : 'bg-slate-700'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                  config.appearance.bargeInEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between border-t border-[var(--app-border)] pt-3">
            <div className="flex items-center gap-2.5">
              <Cpu className="h-4 w-4 text-[#E11D48]" />
              <div>
                <div className="text-xs font-semibold text-slate-100">
                  Prefer On-Device Whisper STT (Telugu / Hindi / English)
                </div>
                <div className="text-[11px] text-slate-400">
                  Transcribes voice locally via <code className="font-mono">whisper-large-v3-turbo-q5_0</code> before routing to Local/Cloud AI.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                void updateAppearance({ preferLocalStt: !config.appearance.preferLocalStt })
              }
              className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                config.appearance.preferLocalStt ? 'bg-[#E11D48]' : 'bg-slate-700'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                  config.appearance.preferLocalStt ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="border-t border-[var(--app-border)] pt-3">
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
              <span>Voice Talking Speed (English, తెలుగు &amp; हिन्दी)</span>
              <div className="flex items-center gap-1.5">
                {[1.0, 1.15, 1.3].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => void updateAppearance({ voiceSpeed: preset })}
                    className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] transition ${
                      Math.abs((config.appearance.voiceSpeed ?? 1.12) - preset) < 0.04
                        ? 'border-[#E11D48]/65 bg-[#E11D48]/14 text-[#FECDD3]'
                        : 'border-[var(--app-border)] bg-[var(--app-surface-subtle)] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {preset.toFixed(preset === 1.15 ? 2 : 1)}×
                  </button>
                ))}
                <span className="ml-1 font-mono text-[#FB7185]">
                  {(config.appearance.voiceSpeed ?? 1.12).toFixed(2)}×
                </span>
              </div>
            </div>
            <input
              type="range"
              min={0.8}
              max={1.5}
              step={0.02}
              value={config.appearance.voiceSpeed ?? 1.12}
              onChange={(e) => void updateAppearance({ voiceSpeed: Number(e.target.value) })}
              className="w-full accent-[#E11D48]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-[var(--app-border)] pt-3 sm:grid-cols-3">
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="block text-[11px] text-slate-400">
                  Preferred English Voice
                </label>
                <button
                  type="button"
                  onClick={() => testVoice('en')}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--app-border)] px-1.5 py-0.5 text-[10px] text-[#FB7185] hover:bg-[#E11D48]/14"
                >
                  <Volume2 className="h-2.5 w-2.5" />
                  <span>{testingLang === 'en' ? 'Stop' : 'Test'}</span>
                </button>
              </div>
              <select
                value={config.appearance.englishVoiceId ?? 'auto'}
                onChange={(e) => void updateAppearance({ englishVoiceId: e.target.value })}
                className="w-full rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3 py-2 text-xs text-slate-100 outline-none"
              >
                <option value="auto">Auto (Follow Character)</option>
                {bundledEnglishVoices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="block text-[11px] text-slate-400">
                  Preferred Telugu Voice (తెలుగు)
                </label>
                <button
                  type="button"
                  onClick={() => testVoice('te')}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--app-border)] px-1.5 py-0.5 text-[10px] text-[#FB7185] hover:bg-[#E11D48]/14"
                >
                  <Volume2 className="h-2.5 w-2.5" />
                  <span>{testingLang === 'te' ? 'Stop' : 'Test'}</span>
                </button>
              </div>
              <select
                value={config.appearance.teluguVoiceId}
                onChange={(e) => void updateAppearance({ teluguVoiceId: e.target.value })}
                className="w-full rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3 py-2 text-xs text-slate-100 outline-none"
              >
                <option value="venkatesh">Venkatesh · Male (CC-BY-4.0)</option>
                <option value="padmavathi">Padmavathi · Female (CC-BY-4.0)</option>
              </select>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="block text-[11px] text-slate-400">
                  Preferred Hindi Voice (हिन्दी)
                </label>
                <button
                  type="button"
                  onClick={() => testVoice('hi')}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--app-border)] px-1.5 py-0.5 text-[10px] text-[#FB7185] hover:bg-[#E11D48]/14"
                >
                  <Volume2 className="h-2.5 w-2.5" />
                  <span>{testingLang === 'hi' ? 'Stop' : 'Test'}</span>
                </button>
              </div>
              <select
                value={config.appearance.hindiVoiceId}
                onChange={(e) => void updateAppearance({ hindiVoiceId: e.target.value })}
                className="w-full rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3 py-2 text-xs text-slate-100 outline-none"
              >
                <option value="pratham">Pratham · Male (Recommended · AI4Bharat)</option>
                <option value="priyamvada">Priyamvada · Female (AI4Bharat)</option>
                <option value="rohan">Rohan · Male (Legacy IITM IndicTTS)</option>
              </select>
            </div>
          </div>
        </section>

        {/* Windows Keyboard Shortcuts Reference */}
        <section className="adrenalin-card rounded-[6px] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-[#E11D48]" />
            <h3 className="text-sm font-semibold text-slate-100">Windows Keyboard Shortcuts</h3>
          </div>
          <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
            {[
              ['Open Command Palette', 'Ctrl+K'],
              ['New Chat Session', 'Ctrl+N'],
              ['Switch Studio Tabs', 'Ctrl+1 – Ctrl+6'],
              ['Cycle Language (Auto/తె/हिं/EN)', 'Ctrl+Shift+L'],
              ['Cycle Routing (Hybrid/Local/Cloud)', 'Ctrl+Shift+M'],
              ['Toggle Light / Dark Theme', 'Ctrl+Shift+T'],
              ['Voice Dictation in Chat', 'Ctrl+M'],
              ['Providers & API Keys', 'Ctrl+,'],
              ['Summon Floating Overlay', config.hotkeys.summonWidget],
              ['Dismiss Floating Overlay', 'Esc']
            ].map(([label, keys]) => (
              <div
                key={label}
                className="flex items-center justify-between rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3 py-2"
              >
                <span className="text-slate-300">{label}</span>
                <kbd className="studio-kbd">{keys}</kbd>
              </div>
            ))}
          </div>
        </section>

        {/* Siri Voice-First Behavior */}
        <section className="adrenalin-card rounded-[6px] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="rounded-[4px] bg-[#E11D48]/10 p-2 text-[#E11D48]">
                <Mic className="h-4 w-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-100">
                  Auto-Listen When Summoned (Siri Voice-First)
                </div>
                <div className="text-xs text-slate-400">
                  Spider-Man immediately points out his radio mic and auto-sends when you pause.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                void updateAppearance({
                  autoListenOnSummon: !config.appearance.autoListenOnSummon
                })
              }
              className={`relative h-6 w-11 rounded-full transition ${
                config.appearance.autoListenOnSummon ? 'bg-[#E11D48]' : 'bg-slate-700'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                  config.appearance.autoListenOnSummon ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between border-t border-[var(--app-border)] pt-4">
            <div className="flex items-center gap-3">
              <div className="rounded-[4px] bg-[#E11D48]/10 p-2 text-[#E11D48]">
                <Volume2 className="h-4 w-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-100">
                  Speak Replies Aloud (Saxophone Mode)
                </div>
                <div className="text-xs text-slate-400">
                  Reads responses aloud via Windows speech while Spider-Man plays the saxophone.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                void updateAppearance({ speakReplies: !config.appearance.speakReplies })
              }
              className={`relative h-6 w-11 rounded-full transition ${
                config.appearance.speakReplies ? 'bg-[#E11D48]' : 'bg-slate-700'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                  config.appearance.speakReplies ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </section>

        {/* Windows Startup */}
        <section className="adrenalin-card flex items-center justify-between rounded-[6px] p-5">
          <div className="flex items-center gap-3">
            <div className="rounded-[4px] bg-[#E11D48]/10 p-2 text-[#E11D48]">
              <Power className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-100">
                Launch Silently at Windows Login
              </div>
              <div className="text-xs text-slate-400">
                Starts directly in the System Tray so {config.hotkeys.summonWidget} is ready
                immediately after sign-in.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              void updateAppearance({ launchAtLogin: !config.appearance.launchAtLogin })
            }
            className={`relative h-6 w-11 rounded-full transition ${
              config.appearance.launchAtLogin ? 'bg-[#E11D48]' : 'bg-slate-700'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                config.appearance.launchAtLogin ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </section>
      </div>
    </div>
  )
}
