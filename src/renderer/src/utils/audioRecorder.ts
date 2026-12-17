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
  silenceMs?: number
  noSpeechTimeoutMs?: number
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

    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true })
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
