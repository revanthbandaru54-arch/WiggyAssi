import {
  detectSpeechLanguage,
  DSP_PRESETS,
  DspPresetId,
  DspSettings,
  resolveVoiceForLanguage
} from '@shared/characters'
import { TtsSynthesizeResult } from '@shared/types'

export interface WordTiming {
  word: string
  startSec: number
  endSec: number
}

export interface SpokenWordAnnotation {
  sentence: string
  words: string[]
  activeWordIndex: number
  spokenWordsText: string
}

const ABBREV_RE =
  /(?:^|[\s.(])(?:Dr|Mr|Mrs|Ms|Prof|Sr|Jr|St|vs|e\.g|i\.e|etc|Fig|No|[A-Za-z]|\d+)\.$/i

export function extractSpeakableChunk(
  remaining: string,
  isDone: boolean,
  isFirstChunk = false
): { chunk: string; consumedLength: number } | null {
  if (!remaining) return null

  if (isDone) {
    const chunk = remaining.trim()
    return chunk ? { chunk, consumedLength: remaining.length } : null
  }

  const minSentenceChars = isFirstChunk ? 12 : 22
  for (let i = 0; i < remaining.length - 1; i++) {
    const ch = remaining[i]
    if (ch !== '.' && ch !== '!' && ch !== '?' && ch !== '।') continue
    if (!/\s/.test(remaining[i + 1])) continue

    const prefix = remaining.slice(0, i + 1)
    if (ch === '.' && ABBREV_RE.test(prefix)) {
      continue
    }

    if (prefix.trim().length >= minSentenceChars) {
      const chunk = prefix.trim()
      return chunk ? { chunk, consumedLength: prefix.length } : null
    }
  }

  // Fallback split on long comma/space phrases so speech begins promptly without long wait
  const fallbackWindow = isFirstChunk ? 90 : 140
  const minComma = isFirstChunk ? 45 : 60
  const minWord = isFirstChunk ? 32 : 45
  if (remaining.length >= fallbackWindow) {
    const windowSlice = remaining.slice(0, fallbackWindow)
    const commaIdx = windowSlice.lastIndexOf(', ')
    const cutIdx =
      commaIdx >= minComma ? commaIdx + 1 : windowSlice.lastIndexOf(' ')
    if (cutIdx >= minWord) {
      const prefix = remaining.slice(0, cutIdx)
      const chunk = prefix.trim()
      if (chunk) {
        return { chunk, consumedLength: prefix.length }
      }
    }
  }

  return null
}

export function computeWordTimings(sentence: string, durationSec: number): WordTiming[] {
  const words = sentence.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const totalDur = Math.max(0.1, durationSec)

  const weights = words.map((w) => {
    const cleanLen = Math.max(2, w.replace(/[^\p{L}\p{M}\p{N}]/gu, '').length)
    const pauseBoost = /[.,!?;:।]$/.test(w) ? 4.2 : 1.1
    return cleanLen + pauseBoost
  })
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1

  let cursor = 0
  return words.map((word, idx) => {
    const slice = (weights[idx] / totalWeight) * totalDur
    const startSec = cursor
    const endSec = idx === words.length - 1 ? totalDur : cursor + slice
    cursor = endSec
    return { word, startSec, endSec }
  })
}

export function getActiveWordIndex(timings: WordTiming[], elapsedSec: number): number {
  if (timings.length === 0) return -1
  if (elapsedSec <= 0) return 0
  for (let i = 0; i < timings.length; i++) {
    if (elapsedSec < timings[i].endSec) return i
  }
  return timings.length - 1
}

export function sanitizeTextForSpeech(markdown: string): string {
  if (!markdown) return ''

  let text = markdown
  // Replace fenced code blocks with a brief spoken cue
  text = text.replace(/```[\s\S]*?```/g, ' Here is the code on screen. ')
  // Strip inline code ticks while keeping the identifier readable
  text = text.replace(/`([^`]+)`/g, '$1')
  // Convert markdown links [label](url) -> label
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
  // Strip raw URLs so TTS does not spell out protocol/slashes
  text = text.replace(/https?:\/\/\S+/gi, ' ')
  // Pronounce J.A.R.V.I.S. smoothly instead of spelling letters
  text = text.replace(/\bJ\.A\.R\.V\.I\.S\.?/gi, 'Jarvis')
  // Convert em/en dashes into natural brief pauses
  text = text.replace(/\s*[—–]\s*/g, ', ')
  // Remove headings, blockquotes, horizontal rules, table pipes, list bullets, emphasis markers
  text = text.replace(/^#{1,6}\s+/gm, '')
  text = text.replace(/^>\s?/gm, '')
  text = text.replace(/^[-*_]{3,}$/gm, '')
  text = text.replace(/\|/g, ' ')
  text = text.replace(/^\s*[-*+]\s+/gm, '')
  text = text.replace(/[*_~]+/g, '')
  // Collapse whitespace
  return text.replace(/\s+/g, ' ').trim()
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64)
  const len = binary.length
  const bytes = new Uint8Array(len)
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes.buffer
}

function createMetallicMaskImpulse(ctx: AudioContext): AudioBuffer {
  // Warm 18ms smoothly damped chamber reflection (no harsh spiky comb ringing)
  const durationSec = 0.018
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec))
  const impulse = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = impulse.getChannelData(0)

  data[0] = 0.65
  const taps = [0.0028, 0.0062, 0.0105, 0.0148]
  for (const t of taps) {
    const idx = Math.min(length - 1, Math.floor(t * ctx.sampleRate))
    data[idx] += Math.exp(-t * 175) * 0.22
  }
  return impulse
}

interface QueuedSpeechItem {
  text: string
  voiceId: string
  dsp: DspSettings
  lengthScale: number
  synthPromise?: Promise<TtsSynthesizeResult>
}

const INDIC_STUDIO_DSP: DspSettings = {
  id: 'studio',
  label: 'Indic Studio Clarity DSP',
  playbackRate: 1.0,
  lengthScale: 0.94,
  bassGainDb: 0.6,
  midFreqHz: 2700,
  midGainDb: 1.2,
  midQ: 0.85,
  trebleGainDb: 0.9,
  metallicMaskMix: 0
}

export class SpeechSpeaker {
  private spokenUpToIndex = 0
  private enqueuedCountInTurn = 0
  private speaking = false
  private muted = false

  private voiceId = 'bryce'
  private dspPreset: DspPresetId = 'youthful'
  private rateOverride?: number
  private voiceSpeed = 1.12
  private characterId = 'spidey'
  private englishVoiceId = 'auto'
  private teluguVoiceId = 'venkatesh'
  private hindiVoiceId = 'pratham'

  private queue: QueuedSpeechItem[] = []
  private draining = false
  private generation = 0

  private audioCtx: AudioContext | null = null
  private activeSource: AudioBufferSourceNode | null = null
  private levelRafId: number | null = null
  private fallbackPulseTimer: number | null = null
  private metallicImpulse: AudioBuffer | null = null

  constructor(
    private readonly onSpeakingChange?: (speaking: boolean) => void,
    private readonly onSpeakingLevel?: (level: number) => void,
    private readonly onWordAnnotation?: (annotation: SpokenWordAnnotation | null) => void,
    private readonly onPlaybackComplete?: () => void
  ) {}

  public configureVoice(
    voiceId: string,
    dspPreset: DspPresetId,
    rateOverride?: number,
    languagePrefs?: {
      characterId?: string
      englishVoiceId?: string
      teluguVoiceId?: string
      hindiVoiceId?: string
      voiceSpeed?: number
    }
  ): void {
    this.voiceId = voiceId
    this.dspPreset = dspPreset
    this.rateOverride = rateOverride
    if (languagePrefs?.characterId) this.characterId = languagePrefs.characterId
    if (languagePrefs?.englishVoiceId) this.englishVoiceId = languagePrefs.englishVoiceId
    if (languagePrefs?.teluguVoiceId) this.teluguVoiceId = languagePrefs.teluguVoiceId
    if (languagePrefs?.hindiVoiceId) this.hindiVoiceId = languagePrefs.hindiVoiceId
    if (typeof languagePrefs?.voiceSpeed === 'number' && Number.isFinite(languagePrefs.voiceSpeed)) {
      this.voiceSpeed = Math.max(0.8, Math.min(1.5, languagePrefs.voiceSpeed))
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted
    if (muted) {
      this.stop()
    }
  }

  public isSpeaking(): boolean {
    return this.speaking
  }

  public reset(): void {
    this.spokenUpToIndex = 0
    this.enqueuedCountInTurn = 0
  }

  public enqueueDelta(fullMarkdownSoFar: string, isDone: boolean): void {
    if (this.muted) return

    const openFenceCount = (fullMarkdownSoFar.match(/```/g) ?? []).length
    if (!isDone && openFenceCount % 2 === 1) {
      return
    }

    const clean = sanitizeTextForSpeech(fullMarkdownSoFar)
    if (clean.length <= this.spokenUpToIndex) return

    if (!isDone) {
      while (this.spokenUpToIndex < clean.length) {
        const remaining = clean.slice(this.spokenUpToIndex)
        const extracted = extractSpeakableChunk(
          remaining,
          false,
          this.enqueuedCountInTurn === 0
        )
        if (!extracted) break
        this.spokenUpToIndex += extracted.consumedLength
        this.enqueuedCountInTurn++
        this.enqueueSentence(extracted.chunk)
      }
      return
    }

    const remaining = clean.slice(this.spokenUpToIndex)
    const extracted = extractSpeakableChunk(remaining, true, this.enqueuedCountInTurn === 0)
    this.spokenUpToIndex = clean.length
    if (extracted) {
      this.enqueuedCountInTurn++
      this.enqueueSentence(extracted.chunk)
    }
  }

  public speakAll(
    markdown: string,
    override?: { voiceId?: string; dspPreset?: DspPresetId; rateOverride?: number }
  ): void {
    this.stop()
    if (this.muted) return
    const clean = sanitizeTextForSpeech(markdown)
    if (!clean) return
    this.spokenUpToIndex = clean.length
    this.enqueueSentence(clean, override)
  }

  public stop(): void {
    this.generation++
    this.spokenUpToIndex = 0
    this.enqueuedCountInTurn = 0
    this.queue = []
    this.draining = false

    this.stopLevelLoop()
    this.onWordAnnotation?.(null)

    if (this.activeSource) {
      try {
        this.activeSource.stop()
      } catch {
        // Ignore already-stopped source
      }
      this.activeSource = null
    }

    try {
      window.jarvisAPI?.tts?.stop()
    } catch {
      // Ignore in test/non-electron environments
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }

    this.setSpeaking(false)
  }

  private getEffectiveVoiceConfig(
    lang: 'en' | 'te' | 'hi',
    override?: {
      dspPreset?: DspPresetId
      rateOverride?: number
    }
  ): { dsp: DspSettings; lengthScale: number } {
    const isIndic = lang === 'te' || lang === 'hi'
    const dsp =
      isIndic && !override?.dspPreset
        ? INDIC_STUDIO_DSP
        : DSP_PRESETS[override?.dspPreset ?? this.dspPreset] ?? DSP_PRESETS.clean
    const baseRate = override?.rateOverride ?? this.rateOverride
    const baseLengthScale = isIndic
      ? 0.94
      : baseRate
        ? 1 / Math.max(0.75, Math.min(1.3, baseRate))
        : dsp.lengthScale
    const scaled = baseLengthScale / Math.max(0.8, Math.min(1.5, this.voiceSpeed))
    const lengthScale = Math.max(isIndic ? 0.62 : 0.68, Math.min(1.25, Number(scaled.toFixed(2))))
    return { dsp, lengthScale }
  }

  private startSynthesis(item: QueuedSpeechItem): Promise<TtsSynthesizeResult> | null {
    if (item.synthPromise) return item.synthPromise
    if (typeof window === 'undefined' || !window.jarvisAPI?.tts) return null
    item.synthPromise = window.jarvisAPI.tts
      .synthesize(item.text, item.voiceId, { lengthScale: item.lengthScale })
      .catch(() => ({ ok: false, engine: 'fallback' as const }))
    return item.synthPromise
  }

  private enqueueSentence(
    text: string,
    override?: { voiceId?: string; dspPreset?: DspPresetId; rateOverride?: number }
  ): void {
    const detectedLang = detectSpeechLanguage(text)
    const { dsp, lengthScale } = this.getEffectiveVoiceConfig(detectedLang, override)
    const resolvedVoice =
      override?.voiceId ??
      resolveVoiceForLanguage(
        { id: this.characterId, voiceId: this.voiceId },
        detectedLang,
        {
          englishVoiceId: this.englishVoiceId,
          teluguVoiceId: this.teluguVoiceId,
          hindiVoiceId: this.hindiVoiceId
        }
      )
    const item: QueuedSpeechItem = {
      text,
      voiceId: resolvedVoice,
      dsp,
      lengthScale
    }
    this.queue.push(item)

    if (!this.draining) {
      void this.drainQueue()
    } else if (this.queue.length === 1) {
      // Prefetch the very next sentence while the current one is playing
      this.startSynthesis(this.queue[0])
    }
  }

  private async drainQueue(): Promise<void> {
    this.draining = true
    const myGen = this.generation
    let completedNaturally = false

    try {
      while (this.queue.length > 0 && myGen === this.generation && !this.muted) {
        const item = this.queue.shift()!
        this.setSpeaking(true)

        const currentSynth = this.startSynthesis(item)
        if (this.queue[0]) {
          // Synthesize upcoming sentence in parallel for gapless playback
          this.startSynthesis(this.queue[0])
        }

        let playedWithPiper = false
        try {
          if (currentSynth) {
            const res = await currentSynth
            if (myGen !== this.generation || this.muted) break
            if (res.ok && res.wavBase64) {
              await this.playWavWithDsp(res.wavBase64, item.text, item.dsp, myGen)
              playedWithPiper = true
            }
          }
        } catch {
          playedWithPiper = false
        }

        if (!playedWithPiper && myGen === this.generation && !this.muted) {
          const fallbackRate = Math.max(0.78, Math.min(1.28, 1 / item.lengthScale))
          await this.playFallbackSpeech(item.text, fallbackRate, myGen)
        }
      }
      if (myGen === this.generation && !this.muted && this.queue.length === 0) {
        completedNaturally = true
      }
    } finally {
      if (myGen === this.generation) {
        this.draining = false
        this.stopLevelLoop()
        this.onWordAnnotation?.(null)
        this.setSpeaking(false)
        if (completedNaturally) {
          this.onPlaybackComplete?.()
        }
      }
    }
  }

  private ensureAudioContext(): AudioContext {
    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      this.audioCtx = new AudioContext()
      this.metallicImpulse = null
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume()
    }
    return this.audioCtx
  }

  private async playWavWithDsp(
    wavBase64: string,
    text: string,
    dsp: DspSettings,
    myGen: number
  ): Promise<void> {
    const ctx = this.ensureAudioContext()
    const audioBuf = await ctx.decodeAudioData(base64ToArrayBuffer(wavBase64))
    if (myGen !== this.generation || this.muted) return

    const effectiveDurationSec = audioBuf.duration / Math.max(0.5, dsp.playbackRate)
    const timings = computeWordTimings(text, effectiveDurationSec)
    const words = timings.map((t) => t.word)

    await new Promise<void>((resolve) => {
      const source = ctx.createBufferSource()
      source.buffer = audioBuf
      source.playbackRate.value = dsp.playbackRate
      this.activeSource = source

      const highPass = ctx.createBiquadFilter()
      highPass.type = 'highpass'
      highPass.frequency.value = 75
      highPass.Q.value = 0.7

      const lowShelf = ctx.createBiquadFilter()
      lowShelf.type = 'lowshelf'
      lowShelf.frequency.value = 130
      lowShelf.gain.value = dsp.bassGainDb

      const midPeak = ctx.createBiquadFilter()
      midPeak.type = 'peaking'
      midPeak.frequency.value = dsp.midFreqHz
      midPeak.Q.value = dsp.midQ
      midPeak.gain.value = dsp.midGainDb

      const highShelf = ctx.createBiquadFilter()
      highShelf.type = 'highshelf'
      highShelf.frequency.value = 5200
      highShelf.gain.value = dsp.trebleGainDb

      const compressor = ctx.createDynamicsCompressor()
      compressor.threshold.value = -10
      compressor.knee.value = 18
      compressor.ratio.value = 2.5
      compressor.attack.value = 0.008
      compressor.release.value = 0.16

      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256

      source.connect(highPass)
      highPass.connect(lowShelf)
      lowShelf.connect(midPeak)
      midPeak.connect(highShelf)

      const masterGain = ctx.createGain()
      masterGain.gain.value = 0.92

      if (dsp.metallicMaskMix > 0) {
        if (!this.metallicImpulse) {
          this.metallicImpulse = createMetallicMaskImpulse(ctx)
        }
        const dryGain = ctx.createGain()
        dryGain.gain.value = 1 - dsp.metallicMaskMix * 0.4

        const wetGain = ctx.createGain()
        wetGain.gain.value = dsp.metallicMaskMix

        const convolver = ctx.createConvolver()
        convolver.buffer = this.metallicImpulse

        highShelf.connect(dryGain)
        dryGain.connect(masterGain)

        highShelf.connect(convolver)
        convolver.connect(wetGain)
        wetGain.connect(masterGain)
      } else {
        highShelf.connect(masterGain)
      }

      masterGain.connect(compressor)
      compressor.connect(analyser)
      analyser.connect(ctx.destination)

      const startedAtCtx = ctx.currentTime
      let lastWordIdx = -1

      const buf = new Float32Array(analyser.fftSize)
      const pump = (): void => {
        if (myGen !== this.generation || this.activeSource !== source) return
        analyser.getFloatTimeDomainData(buf)
        let sum = 0
        for (let i = 0; i < buf.length; i++) {
          sum += buf[i] * buf[i]
        }
        const rms = Math.sqrt(sum / buf.length)
        this.onSpeakingLevel?.(Math.max(0, Math.min(1, rms * 5.2)))

        if (words.length > 0) {
          const elapsed = Math.max(0, ctx.currentTime - startedAtCtx)
          const idx = getActiveWordIndex(timings, elapsed)
          if (idx !== lastWordIdx) {
            lastWordIdx = idx
            this.onWordAnnotation?.({
              sentence: text,
              words,
              activeWordIndex: idx,
              spokenWordsText: words.slice(0, idx + 1).join(' ')
            })
          }
        }

        this.levelRafId = requestAnimationFrame(pump)
      }
      this.levelRafId = requestAnimationFrame(pump)

      source.onended = () => {
        if (this.activeSource === source) {
          this.activeSource = null
        }
        if (words.length > 0 && myGen === this.generation && !this.muted) {
          this.onWordAnnotation?.({
            sentence: text,
            words,
            activeWordIndex: words.length - 1,
            spokenWordsText: words.join(' ')
          })
        }
        this.stopLevelLoop()
        resolve()
      }

      source.start()
    })
  }

  private async playFallbackSpeech(
    text: string,
    rate: number,
    myGen: number
  ): Promise<void> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return

    const words = text.trim().split(/\s+/).filter(Boolean)
    const charOffsets: number[] = []
    let cursor = 0
    for (const w of words) {
      const pos = text.indexOf(w, cursor)
      charOffsets.push(pos >= 0 ? pos : cursor)
      cursor = (pos >= 0 ? pos : cursor) + w.length
    }

    await new Promise<void>((resolve) => {
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.rate = Math.max(0.7, Math.min(1.4, rate))

      const voices = window.speechSynthesis.getVoices()
      const lang = detectSpeechLanguage(text)
      const langPrefix = lang === 'te' ? 'te' : lang === 'hi' ? 'hi' : 'en'
      const preferred =
        voices.find(
          (v) => v.lang.toLowerCase().startsWith(langPrefix) && /(natural|aria|guy|shruti|swara|mohan|madhur|zira|david)/i.test(v.name)
        ) ??
        voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix)) ??
        voices.find((v) => /en/i.test(v.lang))
      if (preferred) utterance.voice = preferred

      if (words.length > 0) {
        this.onWordAnnotation?.({
          sentence: text,
          words,
          activeWordIndex: 0,
          spokenWordsText: words[0]
        })
      }

      utterance.onboundary = (event) => {
        if (myGen !== this.generation || words.length === 0) return
        let idx = 0
        for (let i = 0; i < charOffsets.length; i++) {
          if (event.charIndex >= charOffsets[i]) idx = i
        }
        this.onWordAnnotation?.({
          sentence: text,
          words,
          activeWordIndex: idx,
          spokenWordsText: words.slice(0, idx + 1).join(' ')
        })
      }

      // Synthetic cadence pulse when Web Speech API is used
      let t = 0
      this.fallbackPulseTimer = window.setInterval(() => {
        if (myGen !== this.generation) return
        t += 0.25
        this.onSpeakingLevel?.(0.35 + Math.abs(Math.sin(t * 3.1)) * 0.5)
      }, 60)

      const finish = (): void => {
        this.stopLevelLoop()
        resolve()
      }
      utterance.onend = finish
      utterance.onerror = finish
      window.speechSynthesis.speak(utterance)
    })
  }

  private stopLevelLoop(): void {
    if (this.levelRafId !== null) {
      cancelAnimationFrame(this.levelRafId)
      this.levelRafId = null
    }
    if (this.fallbackPulseTimer !== null) {
      window.clearInterval(this.fallbackPulseTimer)
      this.fallbackPulseTimer = null
    }
    this.onSpeakingLevel?.(0)
  }

  private setSpeaking(next: boolean): void {
    if (this.speaking === next) return
    this.speaking = next
    this.onSpeakingChange?.(next)
  }
}
