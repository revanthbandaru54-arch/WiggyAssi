import { bytesToBase64, downsampleTo16k, encodePcm16MonoWav } from './wavEncoder'

export interface RecordedAudioPayload {
  audioBase64: string
  mimeType: string
  wavBase64?: string
}

export interface VoiceRecorderOptions {
  onLevel?: (level: number) => void
  onSpeechEnd?: () => void
  onNoSpeechTimeout?: () => void
  onLiveSnapshot?: (payload: RecordedAudioPayload) => void
  liveSnapshotIntervalMs?: number
  includeWavInSnapshots?: boolean
  existingStream?: MediaStream
  silenceMs?: number
  noSpeechTimeoutMs?: number
}

export function computeAdaptiveBargeInThreshold(
  isSpeaking: boolean,
  echoFloor: number
): number {
  if (!isSpeaking) return 0.022
  return Math.max(0.026, Math.min(0.05, echoFloor * 1.45))
}

export class BargeInMonitor {
  private stream: MediaStream | null = null
  private ctx: AudioContext | null = null
  private rafId: number | null = null
  private active = false
  private detached = false

  public async start(opts: {
    getSpeakerLevel?: () => number
    isAssistantSpeaking?: () => boolean
    thresholdRms?: number
    sustainMs?: number
    thinkingSustainMs?: number
    onBargeIn: (stream: MediaStream) => void
  }): Promise<void> {
    this.stop()
    if (!navigator.mediaDevices?.getUserMedia) return

    this.active = true
    this.detached = false
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1
      }
    })
    if (!this.active) {
      for (const t of stream.getTracks()) t.stop()
      return
    }
    this.stream = stream

    const ctx = new AudioContext()
    this.ctx = ctx
    const source = ctx.createMediaStreamSource(stream)
    // Focus detection on human speech frequencies (300–3400 Hz) to reject fan/desk rumble
    const bandpass = ctx.createBiquadFilter()
    bandpass.type = 'bandpass'
    bandpass.frequency.value = 1200
    bandpass.Q.value = 0.7

    const analyser = ctx.createAnalyser()
    analyser.fftSize = 512
    source.connect(bandpass)
    bandpass.connect(analyser)

    const buf = new Float32Array(analyser.fftSize)
    const speakingSustainMs = opts.sustainMs ?? 170
    const thinkingSustainMs = opts.thinkingSustainMs ?? 130
    const startedAt = performance.now()
    let lastFrameAt = startedAt
    let loudMs = 0
    let echoFloor = 0.015

    const tick = (): void => {
      if (!this.active || this.detached) return
      const now = performance.now()
      const dt = now - lastFrameAt
      lastFrameAt = now

      const assistantSpeaking = opts.isAssistantSpeaking ? opts.isAssistantSpeaking() : true
      const graceMs = assistantSpeaking ? 260 : 160
      if (now - startedAt < graceMs) {
        this.rafId = requestAnimationFrame(tick)
        return
      }

      analyser.getFloatTimeDomainData(buf)
      let sumSq = 0
      for (let i = 0; i < buf.length; i++) {
        sumSq += buf[i] * buf[i]
      }
      const rms = Math.sqrt(sumSq / buf.length)
      const speakerLvl = opts.getSpeakerLevel ? opts.getSpeakerLevel() : 0
      const threshold =
        opts.thresholdRms ??
        computeAdaptiveBargeInThreshold(
          assistantSpeaking,
          Math.max(echoFloor, speakerLvl * 0.028)
        )

      if (assistantSpeaking && rms < threshold * 1.15) {
        echoFloor = Math.max(0.012, Math.min(0.042, echoFloor * 0.94 + rms * 0.06))
      }

      const neededSustain = assistantSpeaking ? speakingSustainMs : thinkingSustainMs
      if (rms >= threshold) {
        loudMs += dt
        if (loudMs >= neededSustain && this.stream) {
          const handoff = this.stream
          this.detached = true
          this.stream = null
          this.stop()
          opts.onBargeIn(handoff)
          return
        }
      } else {
        loudMs = Math.max(0, loudMs - dt * 1.1)
      }

      this.rafId = requestAnimationFrame(tick)
    }

    this.rafId = requestAnimationFrame(tick)
  }

  public stop(): void {
    this.active = false
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {})
      this.ctx = null
    }
    if (this.stream && !this.detached) {
      for (const t of this.stream.getTracks()) {
        t.stop()
      }
    }
    this.stream = null
  }
}

export class VoiceRecorder {
  private mediaRecorder: MediaRecorder | null = null
  private stream: MediaStream | null = null
  private chunks: Blob[] = []
  private mimeType = 'audio/webm'

  private vadCtx: AudioContext | null = null
  private vadRafId: number | null = null
  private snapshotTimer: number | null = null
  private snapshotBusy = false
  private lastSnapshotChunkCount = 0
  private hasSpoken = false
  private vadFired = false

  public isRecording(): boolean {
    return this.mediaRecorder !== null && this.mediaRecorder.state === 'recording'
  }

  public hasDetectedSpeech(): boolean {
    return this.hasSpoken
  }

  public async start(options?: VoiceRecorderOptions): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone capture is unavailable in this environment.')
    }

    this.stopVad()
    this.stopSnapshotLoop()
    this.hasSpoken = false
    this.vadFired = false
    this.snapshotBusy = false
    this.lastSnapshotChunkCount = 0

    this.stream =
      options?.existingStream ??
      (await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1
        }
      }))
    const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm'

    this.mimeType = preferredMime
    this.chunks = []
    this.mediaRecorder = new MediaRecorder(this.stream, { mimeType: preferredMime })
    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data)
    }
    this.mediaRecorder.start(100)

    if (options) {
      this.startVad(this.stream, options)
      if (options.onLiveSnapshot) {
        this.startSnapshotLoop(options)
      }
    }
  }

  public async stop(): Promise<RecordedAudioPayload> {
    const recorder = this.mediaRecorder
    if (!recorder) {
      throw new Error('Recorder is not active.')
    }

    this.stopVad()
    this.stopSnapshotLoop()

    const blob = await new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        resolve(new Blob(this.chunks, { type: this.mimeType }))
      }
      recorder.stop()
    })

    this.cleanupStream()
    this.mediaRecorder = null

    return this.encodeBlobPayload(blob, true)
  }

  public cancel(): void {
    this.stopVad()
    this.stopSnapshotLoop()
    try {
      if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
        this.mediaRecorder.stop()
      }
    } catch {
      // Ignore stop error
    }
    this.cleanupStream()
    this.mediaRecorder = null
    this.chunks = []
  }

  private async encodeBlobPayload(blob: Blob, includeWav: boolean): Promise<RecordedAudioPayload> {
    const arrayBuf = await blob.arrayBuffer()
    const audioBase64 = bytesToBase64(new Uint8Array(arrayBuf))

    let wavBase64: string | undefined
    if (includeWav) {
      try {
        const ctx = new AudioContext()
        try {
          const decoded = await ctx.decodeAudioData(arrayBuf.slice(0))
          const mono = mixToMono(decoded)
          const resampled = downsampleTo16k(mono, decoded.sampleRate)
          const wavBytes = encodePcm16MonoWav(resampled, 16000)
          wavBase64 = bytesToBase64(wavBytes)
        } finally {
          await ctx.close()
        }
      } catch {
        // Optional WAV conversion failed; cloud providers still receive audioBase64
      }
    }

    return {
      audioBase64,
      mimeType: this.mimeType,
      wavBase64
    }
  }

  private startSnapshotLoop(options: VoiceRecorderOptions): void {
    const intervalMs = options.liveSnapshotIntervalMs ?? 950
    const includeWav = options.includeWavInSnapshots ?? false

    this.snapshotTimer = window.setInterval(() => {
      if (
        !this.isRecording() ||
        !this.hasSpoken ||
        this.vadFired ||
        this.snapshotBusy ||
        this.chunks.length === 0 ||
        this.chunks.length === this.lastSnapshotChunkCount
      ) {
        return
      }

      this.snapshotBusy = true
      this.lastSnapshotChunkCount = this.chunks.length
      const blob = new Blob([...this.chunks], { type: this.mimeType })

      void this.encodeBlobPayload(blob, includeWav)
        .then((payload) => {
          if (this.isRecording() && !this.vadFired) {
            options.onLiveSnapshot?.(payload)
          }
        })
        .catch(() => {
          // Ignore transient partial snapshot encoding error
        })
        .finally(() => {
          this.snapshotBusy = false
        })
    }, intervalMs)
  }

  private stopSnapshotLoop(): void {
    if (this.snapshotTimer !== null) {
      window.clearInterval(this.snapshotTimer)
      this.snapshotTimer = null
    }
    this.snapshotBusy = false
  }

  private startVad(stream: MediaStream, options: VoiceRecorderOptions): void {
    try {
      const ctx = new AudioContext()
      this.vadCtx = ctx
      const source = ctx.createMediaStreamSource(stream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 512
      source.connect(analyser)

      const buffer = new Float32Array(analyser.fftSize)
      const silenceMs = options.silenceMs ?? 1400
      const noSpeechTimeoutMs = options.noSpeechTimeoutMs ?? 6500

      const startedAt = performance.now()
      let speechAccumMs = 0
      let lastFrameAt = startedAt
      let lastLoudAt = startedAt

      const tick = (): void => {
        if (!this.isRecording() || this.vadFired) return

        const now = performance.now()
        const dt = now - lastFrameAt
        lastFrameAt = now

        analyser.getFloatTimeDomainData(buffer)
        let sumSq = 0
        for (let i = 0; i < buffer.length; i++) {
          sumSq += buffer[i] * buffer[i]
        }
        const rms = Math.sqrt(sumSq / buffer.length)
        const normalized = Math.max(0, Math.min(1, rms * 6.5))
        options.onLevel?.(normalized)

        if (rms >= 0.024) {
          lastLoudAt = now
          speechAccumMs += dt
          if (speechAccumMs >= 160) {
            this.hasSpoken = true
          }
        } else if (!this.hasSpoken) {
          speechAccumMs = Math.max(0, speechAccumMs - dt * 0.5)
        }

        if (this.hasSpoken && rms < 0.018 && now - lastLoudAt >= silenceMs) {
          this.vadFired = true
          options.onSpeechEnd?.()
          return
        }

        if (!this.hasSpoken && now - startedAt >= noSpeechTimeoutMs) {
          this.vadFired = true
          options.onNoSpeechTimeout?.()
          return
        }

        this.vadRafId = requestAnimationFrame(tick)
      }

      this.vadRafId = requestAnimationFrame(tick)
    } catch {
      // If AudioContext/Analyser fails, manual click-to-stop still works
    }
  }

  private stopVad(): void {
    if (this.vadRafId !== null) {
      cancelAnimationFrame(this.vadRafId)
      this.vadRafId = null
    }
    if (this.vadCtx) {
      void this.vadCtx.close().catch(() => {})
      this.vadCtx = null
    }
  }

  private cleanupStream(): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop()
      }
      this.stream = null
    }
  }
}

function mixToMono(buffer: AudioBuffer): Float32Array {
  if (buffer.numberOfChannels === 1) {
    return buffer.getChannelData(0)
  }
  const len = buffer.length
  const out = new Float32Array(len)
  const channels = buffer.numberOfChannels
  for (let c = 0; c < channels; c++) {
    const data = buffer.getChannelData(c)
    for (let i = 0; i < len; i++) {
      out[i] += data[i] / channels
    }
  }
  return out
}
