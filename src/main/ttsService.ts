import { ChildProcess, spawn } from 'child_process'
import { randomUUID } from 'crypto'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { Readable } from 'stream'
import { finished } from 'stream/promises'
import { app, BrowserWindow, dialog } from 'electron'
import { OPEN_SOURCE_VOICE_CATALOG } from '@shared/characters'
import {
  InstalledVoiceInfo,
  TtsSynthesizeOptions,
  TtsSynthesizeResult,
  VoiceMutationResult,
  VoicePackStatus
} from '@shared/types'

interface ResolvedVoiceEntry extends InstalledVoiceInfo {
  onnxPath: string
}

interface PendingJob {
  tempWav: string
  aborted: boolean
  resolve: (wavBytes: Buffer | null) => void
  reject: (err: Error) => void
  timer: NodeJS.Timeout
}

interface WarmWorker {
  key: string
  child: ChildProcess
  queue: PendingJob[]
  stdoutBuf: string
  stderrTail: string
  lastUsedAt: number
  dead: boolean
}

const MAX_WARM_WORKERS = 3
const JOB_TIMEOUT_MS = 18000

export class TtsService {
  private workers = new Map<string, WarmWorker>()
  private synthEpoch = 0

  private resolveResourcesDir(): string {
    const candidates = [
      process.env['PORTABLE_EXECUTABLE_DIR']
        ? path.join(process.env['PORTABLE_EXECUTABLE_DIR'], 'resources')
        : '',
      process.resourcesPath ? path.join(process.resourcesPath, 'resources') : '',
      path.join(path.dirname(app.getPath('exe')), 'resources'),
      path.resolve(process.cwd(), 'resources')
    ].filter(Boolean)

    for (const dir of candidates) {
      if (fs.existsSync(path.join(dir, 'piper', 'piper.exe'))) {
        return dir
      }
    }
    return candidates[candidates.length - 1]
  }

  private getCustomVoicesDir(): string {
    return path.join(app.getPath('userData'), 'custom-voices')
  }

  private getPiperExePath(): { resourcesDir: string; piperDir: string; piperExe: string } {
    const resourcesDir = this.resolveResourcesDir()
    const piperDir = path.join(resourcesDir, 'piper')
    const piperExe = path.join(piperDir, 'piper.exe')
    return { resourcesDir, piperDir, piperExe }
  }

  private listAllVoiceEntries(): ResolvedVoiceEntry[] {
    const { resourcesDir } = this.getPiperExePath()
    const entries: ResolvedVoiceEntry[] = []

    // 1. Bundled open-source catalog voices
    for (const item of OPEN_SOURCE_VOICE_CATALOG) {
      const onnxPath = path.join(
        resourcesDir,
        'voices',
        item.id,
        `${item.modelPrefix}.onnx`
      )
      const jsonPath = `${onnxPath}.json`
      const customOnnx = path.join(
        this.getCustomVoicesDir(),
        item.id,
        `${item.modelPrefix}.onnx`
      )
      const customJson = `${customOnnx}.json`

      if (fs.existsSync(onnxPath) && fs.existsSync(jsonPath)) {
        entries.push({
          id: item.id,
          label: item.label,
          modelFile: `${item.modelPrefix}.onnx`,
          license: item.license,
          language: item.language,
          source: 'bundled',
          ready: true,
          onnxPath
        })
      } else if (fs.existsSync(customOnnx) && fs.existsSync(customJson)) {
        entries.push({
          id: item.id,
          label: item.label,
          modelFile: `${item.modelPrefix}.onnx`,
          license: item.license,
          language: item.language,
          source: 'custom',
          ready: true,
          onnxPath: customOnnx
        })
      }
    }

    // 2. User-imported custom voices in userData/custom-voices/<id>/*.onnx
    const customDir = this.getCustomVoicesDir()
    if (fs.existsSync(customDir)) {
      for (const folder of fs.readdirSync(customDir, { withFileTypes: true })) {
        if (!folder.isDirectory()) continue
        if (entries.some((e) => e.id === folder.name)) continue

        const folderPath = path.join(customDir, folder.name)
        const files = fs.readdirSync(folderPath)
        const onnxFile = files.find((f) => f.endsWith('.onnx'))
        if (!onnxFile) continue
        const onnxPath = path.join(folderPath, onnxFile)
        const jsonPath = `${onnxPath}.json`
        if (!fs.existsSync(jsonPath)) continue

        entries.push({
          id: folder.name,
          label: folder.name.replace(/[-_]+/g, ' '),
          modelFile: onnxFile,
          license: 'Custom / Local ONNX',
          source: 'custom',
          ready: true,
          onnxPath
        })
      }
    }

    return entries
  }

  public getStatus(): VoicePackStatus {
    const { piperExe } = this.getPiperExePath()
    const piperReady = fs.existsSync(piperExe)
    const voices = this.listAllVoiceEntries().map(({ onnxPath: _omit, ...rest }) => rest)
    return { piperReady, voices }
  }

  private evictLruWorkers(): void {
    while (this.workers.size >= MAX_WARM_WORKERS) {
      let oldest: WarmWorker | null = null
      for (const w of this.workers.values()) {
        if (w.queue.length > 0) continue
        if (!oldest || w.lastUsedAt < oldest.lastUsedAt) {
          oldest = w
        }
      }
      if (!oldest) {
        // Fallback: pick oldest even if busy
        for (const w of this.workers.values()) {
          if (!oldest || w.lastUsedAt < oldest.lastUsedAt) {
            oldest = w
          }
        }
      }
      if (!oldest) break
      this.destroyWorker(oldest)
    }
  }

  private destroyWorker(worker: WarmWorker): void {
    if (worker.dead) return
    worker.dead = true
    if (this.workers.get(worker.key) === worker) {
      this.workers.delete(worker.key)
    }
    while (worker.queue.length > 0) {
      const job = worker.queue.shift()!
      clearTimeout(job.timer)
      this.safeUnlink(job.tempWav)
      if (job.aborted) {
        job.resolve(null)
      } else {
        job.reject(new Error(worker.stderrTail.trim() || 'Piper worker closed unexpectedly'))
      }
    }
    try {
      worker.child.kill()
    } catch {
      // Ignore kill error
    }
  }

  private safeUnlink(filePath: string): void {
    try {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath)
    } catch {
      // Ignore cleanup failure
    }
  }

  private getOrCreateWorker(
    voice: ResolvedVoiceEntry,
    lengthScale: number,
    piperDir: string,
    piperExe: string
  ): WarmWorker {
    const lsStr = lengthScale.toFixed(2)
    const key = `${voice.id}@${lsStr}`
    const existing = this.workers.get(key)
    if (existing && !existing.dead && !existing.child.killed) {
      existing.lastUsedAt = Date.now()
      return existing
    }

    this.evictLruWorkers()

    const child = spawn(
      piperExe,
      [
        '--model',
        voice.onnxPath,
        '--json-input',
        '--length_scale',
        lsStr,
        '--noise_scale',
        '0.55',
        '--noise_w',
        '0.65',
        '--sentence_silence',
        '0.06'
      ],
      {
        cwd: piperDir,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe']
      }
    )

    const worker: WarmWorker = {
      key,
      child,
      queue: [],
      stdoutBuf: '',
      stderrTail: '',
      lastUsedAt: Date.now(),
      dead: false
    }

    child.stdout?.on('data', (chunk: Buffer) => {
      worker.stdoutBuf += chunk.toString('utf-8')
      let nlIdx = worker.stdoutBuf.indexOf('\n')
      while (nlIdx !== -1) {
        const line = worker.stdoutBuf.slice(0, nlIdx).trim()
        worker.stdoutBuf = worker.stdoutBuf.slice(nlIdx + 1)
        if (line && worker.queue.length > 0) {
          const job = worker.queue.shift()!
          clearTimeout(job.timer)
          worker.lastUsedAt = Date.now()
          if (job.aborted) {
            this.safeUnlink(job.tempWav)
            job.resolve(null)
          } else {
            try {
              if (fs.existsSync(job.tempWav) && fs.statSync(job.tempWav).size > 44) {
                const wavBytes = fs.readFileSync(job.tempWav)
                this.safeUnlink(job.tempWav)
                job.resolve(wavBytes)
              } else {
                this.safeUnlink(job.tempWav)
                job.reject(new Error('Piper produced empty audio output'))
              }
            } catch (err) {
              this.safeUnlink(job.tempWav)
              job.reject(err instanceof Error ? err : new Error('Failed reading Piper WAV'))
            }
          }
        }
        nlIdx = worker.stdoutBuf.indexOf('\n')
      }
    })

    child.stderr?.on('data', (chunk: Buffer) => {
      worker.stderrTail = (worker.stderrTail + chunk.toString('utf-8')).slice(-800)
    })

    child.on('error', () => {
      this.destroyWorker(worker)
    })

    child.on('close', () => {
      this.destroyWorker(worker)
    })

    this.workers.set(key, worker)
    return worker
  }

  public warmup(voiceId: string, options?: TtsSynthesizeOptions): void {
    const { piperDir, piperExe } = this.getPiperExePath()
    if (!fs.existsSync(piperExe)) return
    const entries = this.listAllVoiceEntries()
    const voice = entries.find((v) => v.id === voiceId)
    if (!voice) return
    const lengthScale = Math.max(0.62, Math.min(1.3, options?.lengthScale ?? 0.92))
    try {
      this.getOrCreateWorker(voice, lengthScale, piperDir, piperExe)
    } catch {
      // Non-fatal background warmup error
    }
  }

  public stop(): void {
    // Cancel pending/in-flight synthesis results WITHOUT killing warm Piper processes
    // so the very next sentence starts in ~250ms instead of paying a 2s cold load.
    this.synthEpoch++
    for (const worker of this.workers.values()) {
      for (const job of worker.queue) {
        job.aborted = true
      }
    }
  }

  public dispose(): void {
    this.synthEpoch++
    for (const worker of [...this.workers.values()]) {
      this.destroyWorker(worker)
    }
    this.workers.clear()
  }

  private runJobOnWorker(worker: WarmWorker, cleanText: string): Promise<Buffer | null> {
    const tempWav = path.join(os.tmpdir(), `jarvis-tts-${randomUUID()}.wav`)
    return new Promise<Buffer | null>((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = worker.queue.findIndex((j) => j.tempWav === tempWav)
        if (idx !== -1) worker.queue.splice(idx, 1)
        this.safeUnlink(tempWav)
        reject(new Error('Piper warm synthesis timed out'))
      }, JOB_TIMEOUT_MS)

      const job: PendingJob = {
        tempWav,
        aborted: false,
        resolve,
        reject,
        timer
      }

      worker.queue.push(job)
      worker.lastUsedAt = Date.now()
      try {
        const payload = JSON.stringify({ text: cleanText, output_file: tempWav }) + '\n'
        worker.child.stdin?.write(Buffer.from(payload, 'utf-8'))
      } catch (err) {
        const idx = worker.queue.indexOf(job)
        if (idx !== -1) worker.queue.splice(idx, 1)
        clearTimeout(timer)
        this.safeUnlink(tempWav)
        this.destroyWorker(worker)
        reject(err instanceof Error ? err : new Error('Failed writing to Piper stdin'))
      }
    })
  }

  public async synthesize(
    text: string,
    voiceId: string,
    options?: TtsSynthesizeOptions
  ): Promise<TtsSynthesizeResult> {
    const clean = text.trim()
    if (!clean) {
      return { ok: false, engine: 'fallback', error: 'Empty text' }
    }

    const { piperDir, piperExe } = this.getPiperExePath()
    if (!fs.existsSync(piperExe)) {
      return { ok: false, engine: 'fallback', error: 'Piper TTS binary not found' }
    }

    const entries = this.listAllVoiceEntries()
    const voice = entries.find((v) => v.id === voiceId) ?? entries[0]
    if (!voice) {
      return { ok: false, engine: 'fallback', error: `Voice "${voiceId}" is not installed` }
    }

    const lengthScale = Math.max(0.62, Math.min(1.3, options?.lengthScale ?? 0.92))
    const myEpoch = this.synthEpoch

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const worker = this.getOrCreateWorker(voice, lengthScale, piperDir, piperExe)
        const wavBytes = await this.runJobOnWorker(worker, clean)
        if (myEpoch !== this.synthEpoch || !wavBytes) {
          return { ok: false, engine: 'fallback', error: 'Stopped' }
        }
        return {
          ok: true,
          wavBase64: wavBytes.toString('base64'),
          engine: 'piper'
        }
      } catch (err) {
        if (attempt === 1) {
          return {
            ok: false,
            engine: 'fallback',
            error: err instanceof Error ? err.message : 'Piper synthesis failed'
          }
        }
      }
    }

    return { ok: false, engine: 'fallback', error: 'Piper synthesis failed' }
  }

  public async importVoiceFile(parentWin?: BrowserWindow): Promise<VoiceMutationResult> {
    const picker = parentWin
      ? await dialog.showOpenDialog(parentWin, {
          title: 'Import Open-Source Piper ONNX Voice Model',
          filters: [{ name: 'Piper Voice Model (*.onnx)', extensions: ['onnx'] }],
          properties: ['openFile']
        })
      : await dialog.showOpenDialog({
          title: 'Import Open-Source Piper ONNX Voice Model',
          filters: [{ name: 'Piper Voice Model (*.onnx)', extensions: ['onnx'] }],
          properties: ['openFile']
        })

    if (picker.canceled || picker.filePaths.length === 0) {
      return { ok: false, error: 'Canceled' }
    }

    const srcOnnx = picker.filePaths[0]
    const srcJson = `${srcOnnx}.json`
    if (!fs.existsSync(srcJson)) {
      return {
        ok: false,
        error: `Missing companion "${path.basename(srcJson)}" config file in the same folder.`
      }
    }

    const baseName = path.basename(srcOnnx, '.onnx')
    const slug = baseName.replace(/[^a-zA-Z0-9_-]/g, '-').toLowerCase()
    const destDir = path.join(this.getCustomVoicesDir(), slug)
    fs.mkdirSync(destDir, { recursive: true })

    fs.copyFileSync(srcOnnx, path.join(destDir, `${baseName}.onnx`))
    fs.copyFileSync(srcJson, path.join(destDir, `${baseName}.onnx.json`))

    const voice: InstalledVoiceInfo = {
      id: slug,
      label: baseName.replace(/[-_]+/g, ' '),
      modelFile: `${baseName}.onnx`,
      license: 'Custom / Local ONNX',
      source: 'custom',
      ready: true
    }
    return { ok: true, voice }
  }

  public async downloadCatalogVoice(catalogId: string): Promise<VoiceMutationResult> {
    const item = OPEN_SOURCE_VOICE_CATALOG.find((v) => v.id === catalogId)
    if (!item) {
      return { ok: false, error: `Unknown catalog voice "${catalogId}".` }
    }

    const destDir = path.join(this.getCustomVoicesDir(), item.id)
    fs.mkdirSync(destDir, { recursive: true })

    const files = [
      {
        url: `${item.baseUrl}/${item.modelPrefix}.onnx`,
        dest: path.join(destDir, `${item.modelPrefix}.onnx`)
      },
      {
        url: `${item.baseUrl}/${item.modelPrefix}.onnx.json`,
        dest: path.join(destDir, `${item.modelPrefix}.onnx.json`)
      },
      {
        url: `${item.baseUrl}/MODEL_CARD`,
        dest: path.join(destDir, 'MODEL_CARD')
      }
    ]

    try {
      for (const f of files) {
        const res = await fetch(f.url, { redirect: 'follow' })
        if (!res.ok || !res.body) {
          throw new Error(`HTTP ${res.status} fetching ${f.url}`)
        }
        const tmp = `${f.dest}.tmp`
        const ws = fs.createWriteStream(tmp)
        await finished(Readable.fromWeb(res.body as unknown as import('stream/web').ReadableStream).pipe(ws))
        fs.renameSync(tmp, f.dest)
      }

      return {
        ok: true,
        voice: {
          id: item.id,
          label: item.label,
          modelFile: `${item.modelPrefix}.onnx`,
          license: item.license,
          language: item.language,
          source: 'custom',
          ready: true
        }
      }
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to download voice'
      }
    }
  }
}
