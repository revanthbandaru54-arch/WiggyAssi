import { ChildProcess, spawn } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { Readable } from 'stream'
import { finished } from 'stream/promises'
import { app } from 'electron'
import {
  LocalAiStatus,
  LocalModelCatalogItem,
  LocalModelDownloadProgress,
  WhisperStatus
} from '@shared/types'
import { ConfigStore } from './configStore'

interface BuiltinModelDef {
  id: string
  name: string
  family: string
  quantization: string
  sizeGb: number
  ramRecommendedGb: number
  languages: string[]
  summary: string
  filename: string
  url: string
}

export const BUILTIN_GGUF_CATALOG: BuiltinModelDef[] = [
  {
    id: 'gemma-3-4b',
    name: 'Gemma 3 4B IT',
    family: 'Google Gemma',
    quantization: 'Q4_K_M',
    sizeGb: 2.49,
    ramRecommendedGb: 8,
    languages: ['English', 'తెలుగు', 'हिन्दी'],
    summary: 'Best compact native Telugu, Hindi & English fluency for on-device replies',
    filename: 'google_gemma-3-4b-it-Q4_K_M.gguf',
    url: 'https://huggingface.co/bartowski/google_gemma-3-4b-it-GGUF/resolve/main/google_gemma-3-4b-it-Q4_K_M.gguf'
  },
  {
    id: 'qwen-2.5-3b',
    name: 'Qwen 2.5 3B Instruct',
    family: 'Qwen',
    quantization: 'Q4_K_M',
    sizeGb: 1.93,
    ramRecommendedGb: 6,
    languages: ['English', 'हिन्दी', 'తెలుగు'],
    summary: 'Ultra-fast multilingual assistant tuned for snappy voice conversations',
    filename: 'Qwen2.5-3B-Instruct-Q4_K_M.gguf',
    url: 'https://huggingface.co/bartowski/Qwen2.5-3B-Instruct-GGUF/resolve/main/Qwen2.5-3B-Instruct-Q4_K_M.gguf'
  },
  {
    id: 'qwen-2.5-7b',
    name: 'Qwen 2.5 7B Instruct',
    family: 'Qwen',
    quantization: 'Q4_K_M',
    sizeGb: 4.68,
    ramRecommendedGb: 12,
    languages: ['English', 'हिन्दी', 'తెలుగు'],
    summary: 'High-intelligence local coding, reasoning & multilingual model',
    filename: 'Qwen2.5-7B-Instruct-Q4_K_M.gguf',
    url: 'https://huggingface.co/bartowski/Qwen2.5-7B-Instruct-GGUF/resolve/main/Qwen2.5-7B-Instruct-Q4_K_M.gguf'
  },
  {
    id: 'llama-3.2-3b',
    name: 'Llama 3.2 3B Instruct',
    family: 'Meta Llama',
    quantization: 'Q4_K_M',
    sizeGb: 2.02,
    ramRecommendedGb: 6,
    languages: ['English', 'हिन्दी'],
    summary: 'Lightweight everyday assistant with crisp instruction following',
    filename: 'Llama-3.2-3B-Instruct-Q4_K_M.gguf',
    url: 'https://huggingface.co/bartowski/Llama-3.2-3B-Instruct-GGUF/resolve/main/Llama-3.2-3B-Instruct-Q4_K_M.gguf'
  }
]

export class LocalLlmManager {
  private serverProc: ChildProcess | null = null
  private serverRunning = false
  private serverStarting = false
  private runningModelId = ''
  private serverPort = 11435
  private lastError: string | undefined

  private downloadControllers = new Map<string, AbortController>()
  private onProgressCb?: (progress: LocalModelDownloadProgress) => void
  private onStatusCb?: (status: LocalAiStatus) => void
  private getWhisperStatusFn?: () => WhisperStatus

  constructor(private readonly configStore: ConfigStore) {
    this.serverPort = configStore.getConfig().localLlm.port
  }

  public setCallbacks(opts: {
    onProgress?: (progress: LocalModelDownloadProgress) => void
    onStatus?: (status: LocalAiStatus) => void
    getWhisperStatus?: () => WhisperStatus
  }): void {
    this.onProgressCb = opts.onProgress
    this.onStatusCb = opts.onStatus
    this.getWhisperStatusFn = opts.getWhisperStatus
  }

  private resolveLlamaDir(): string {
    const candidates = [
      process.env['PORTABLE_EXECUTABLE_DIR']
        ? path.join(process.env['PORTABLE_EXECUTABLE_DIR'], 'resources', 'llama')
        : '',
      process.resourcesPath ? path.join(process.resourcesPath, 'resources', 'llama') : '',
      path.join(path.dirname(app.getPath('exe')), 'resources', 'llama'),
      path.resolve(process.cwd(), 'resources', 'llama')
    ].filter(Boolean)

    for (const dir of candidates) {
      if (fs.existsSync(path.join(dir, 'llama-server.exe'))) {
        return dir
      }
    }
    return candidates[candidates.length - 1]
  }

  private getModelsDirs(): string[] {
    const userDir = path.join(app.getPath('userData'), 'local-models')
    const llamaModelsDir = path.join(this.resolveLlamaDir(), 'models')
    return [llamaModelsDir, userDir]
  }

  private getPrimaryDownloadDir(): string {
    const llamaDir = this.resolveLlamaDir()
    if (fs.existsSync(path.join(llamaDir, 'llama-server.exe'))) {
      const modelsDir = path.join(llamaDir, 'models')
      try {
        fs.mkdirSync(modelsDir, { recursive: true })
        return modelsDir
      } catch {
        // Fall through to writable userData directory
      }
    }
    const fallback = path.join(app.getPath('userData'), 'local-models')
    fs.mkdirSync(fallback, { recursive: true })
    return fallback
  }

  private findModelPath(filename: string): string | undefined {
    for (const dir of this.getModelsDirs()) {
      const full = path.join(dir, filename)
      if (fs.existsSync(full) && fs.statSync(full).size > 50 * 1024 * 1024) {
        return full
      }
    }
    return undefined
  }

  public isServerRunning(): boolean {
    return this.serverRunning && this.serverProc !== null && !this.serverProc.killed
  }

  public getActiveOpenAIBaseUrl(): string {
    return `http://127.0.0.1:${this.serverPort}/v1`
  }

  public hasAnyReadyLocalModelSync(): boolean {
    const cfg = this.configStore.getConfig()
    if (cfg.localLlm.runtime === 'ollama' && cfg.ollama.model.trim()) {
      return true
    }
    return BUILTIN_GGUF_CATALOG.some((m) => Boolean(this.findModelPath(m.filename)))
  }

  private async fetchOllamaModels(): Promise<{ reachable: boolean; models: LocalModelCatalogItem[] }> {
    const cfg = this.configStore.getConfig()
    const baseUrl = cfg.ollama.baseUrl.replace(/\/+$/, '') || 'http://localhost:11434'
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 1400)
    try {
      const res = await fetch(`${baseUrl}/api/tags`, { signal: controller.signal })
      if (!res.ok) return { reachable: false, models: [] }
      const data = (await res.json()) as {
        models?: Array<{ name: string; size?: number; details?: { family?: string; quantization_level?: string } }>
      }
      const list = (data.models ?? []).map((m) => {
        const sizeGb = m.size ? Number((m.size / 1073741824).toFixed(2)) : 0
        const active =
          cfg.localLlm.runtime === 'ollama' && cfg.ollama.model.trim() === m.name
        return {
          id: `ollama:${m.name}`,
          name: m.name,
          family: m.details?.family || 'Ollama Local',
          quantization: m.details?.quantization_level || 'local',
          sizeGb,
          ramRecommendedGb: Math.max(4, Math.ceil(sizeGb * 1.6)),
          languages: ['Multilingual'],
          summary: 'Installed via local Ollama runtime',
          downloaded: true,
          active,
          running: active,
          source: 'ollama' as const
        }
      })
      return { reachable: true, models: list }
    } catch {
      return { reachable: false, models: [] }
    } finally {
      clearTimeout(timer)
    }
  }

  public async getStatus(): Promise<LocalAiStatus> {
    const cfg = this.configStore.getConfig()
    const llamaExe = path.join(this.resolveLlamaDir(), 'llama-server.exe')
    const llamaBinaryReady = fs.existsSync(llamaExe)
    const ollama = await this.fetchOllamaModels()

    const builtinModels: LocalModelCatalogItem[] = BUILTIN_GGUF_CATALOG.map((m) => {
      const filePath = this.findModelPath(m.filename)
      const isRunning = this.isServerRunning() && this.runningModelId === m.id
      const isActive = cfg.localLlm.runtime === 'builtin' && cfg.localLlm.activeModelId === m.id
      return {
        id: m.id,
        name: m.name,
        family: m.family,
        quantization: m.quantization,
        sizeGb: m.sizeGb,
        ramRecommendedGb: m.ramRecommendedGb,
        languages: m.languages,
        summary: m.summary,
        downloaded: Boolean(filePath),
        active: isActive,
        running: isRunning,
        filePath,
        source: 'builtin'
      }
    })

    const whisper: WhisperStatus = this.getWhisperStatusFn?.() ?? {
      binaryReady: false,
      modelReady: false,
      modelName: 'ggml-large-v3-turbo-q5_0.bin',
      modelSizeMb: 0,
      threads: cfg.localLlm.threads
    }

    const cpus = os.cpus()
    return {
      llamaBinaryReady,
      serverRunning: this.isServerRunning(),
      serverStarting: this.serverStarting,
      serverPort: this.serverPort,
      activeModelId:
        cfg.localLlm.runtime === 'ollama'
          ? `ollama:${cfg.ollama.model}`
          : cfg.localLlm.activeModelId,
      activeRuntime: cfg.localLlm.runtime,
      ollamaReachable: ollama.reachable,
      cpuCount: cpus.length || 8,
      cpuModel: cpus[0]?.model?.trim() || 'CPU',
      totalRamGb: Number((os.totalmem() / 1073741824).toFixed(1)),
      builtinModels,
      ollamaModels: ollama.models,
      whisper,
      error: this.lastError
    }
  }

  private async emitStatus(): Promise<LocalAiStatus> {
    const status = await this.getStatus()
    this.onStatusCb?.(status)
    return status
  }

  public async ensureActiveServerRunning(): Promise<{ ok: boolean; error?: string }> {
    const cfg = this.configStore.getConfig()
    if (cfg.localLlm.runtime === 'ollama') {
      return { ok: true }
    }
    if (this.isServerRunning() && this.runningModelId === cfg.localLlm.activeModelId) {
      return { ok: true }
    }
    const res = await this.startModel(cfg.localLlm.activeModelId)
    return { ok: res.ok, error: res.error }
  }

  public async startModel(
    modelId: string
  ): Promise<{ ok: boolean; error?: string; status: LocalAiStatus }> {
    this.lastError = undefined

    if (modelId.startsWith('ollama:')) {
      const ollamaName = modelId.slice('ollama:'.length).trim()
      this.stopServerSync()
      this.configStore.update({
        localLlm: { runtime: 'ollama', activeModelId: modelId },
        ollama: { model: ollamaName }
      })
      const status = await this.emitStatus()
      return { ok: true, status }
    }

    const def = BUILTIN_GGUF_CATALOG.find((m) => m.id === modelId)
    if (!def) {
      const err = `Unknown local model "${modelId}".`
      this.lastError = err
      return { ok: false, error: err, status: await this.emitStatus() }
    }

    const modelPath = this.findModelPath(def.filename)
    if (!modelPath) {
      const err = `${def.name} is not downloaded yet. Click Download in Local AI & Models first.`
      this.lastError = err
      return { ok: false, error: err, status: await this.emitStatus() }
    }

    const llamaDir = this.resolveLlamaDir()
    const llamaExe = path.join(llamaDir, 'llama-server.exe')
    if (!fs.existsSync(llamaExe)) {
      const err = 'Built-in llama-server.exe runtime not found. Run npm.cmd run setup:local-ai.'
      this.lastError = err
      return { ok: false, error: err, status: await this.emitStatus() }
    }

    this.stopServerSync()
    const cfg = this.configStore.getConfig()
    this.serverPort = cfg.localLlm.port || 11435
    this.serverStarting = true
    this.configStore.update({
      localLlm: { runtime: 'builtin', activeModelId: modelId }
    })
    await this.emitStatus()

    try {
      const child = spawn(
        llamaExe,
        [
          '-m',
          modelPath,
          '--host',
          '127.0.0.1',
          '--port',
          String(this.serverPort),
          '--ctx-size',
          '4096',
          '--threads',
          String(Math.max(2, cfg.localLlm.threads || 8))
        ],
        {
          cwd: llamaDir,
          windowsHide: true,
          stdio: ['ignore', 'ignore', 'pipe']
        }
      )
      this.serverProc = child
      this.runningModelId = modelId

      let stderrTail = ''
      child.stderr?.on('data', (chunk: Buffer) => {
        stderrTail = (stderrTail + chunk.toString('utf-8')).slice(-800)
      })
      child.on('exit', () => {
        if (this.serverProc === child) {
          this.serverProc = null
          this.serverRunning = false
          this.serverStarting = false
          this.runningModelId = ''
          void this.emitStatus()
        }
      })

      const deadline = Date.now() + 35000
      while (Date.now() < deadline) {
        if (!this.serverProc || this.serverProc.killed) {
          throw new Error(stderrTail.trim() || 'llama-server exited before becoming ready.')
        }
        try {
          const health = await fetch(`http://127.0.0.1:${this.serverPort}/health`)
          if (health.ok) {
            this.serverRunning = true
            this.serverStarting = false
            const status = await this.emitStatus()
            return { ok: true, status }
          }
        } catch {
          // Still loading model weights into memory
        }
        await new Promise((r) => setTimeout(r, 350))
      }

      throw new Error('Timed out waiting for local llama-server to start.')
    } catch (err) {
      this.stopServerSync()
      const message = err instanceof Error ? err.message : 'Failed to start local LLM server'
      this.lastError = message
      return { ok: false, error: message, status: await this.emitStatus() }
    }
  }

  public stopServerSync(): void {
    this.serverStarting = false
    this.serverRunning = false
    this.runningModelId = ''
    if (this.serverProc) {
      const proc = this.serverProc
      this.serverProc = null
      try {
        proc.kill()
      } catch {
        // Ignore kill error
      }
    }
  }

  public async stopServer(): Promise<LocalAiStatus> {
    this.stopServerSync()
    return this.emitStatus()
  }

  public async downloadModel(modelId: string): Promise<{ ok: boolean; error?: string }> {
    const def = BUILTIN_GGUF_CATALOG.find((m) => m.id === modelId)
    if (!def) {
      return { ok: false, error: `Unknown model "${modelId}".` }
    }
    if (this.downloadControllers.has(modelId)) {
      return { ok: false, error: 'Download already in progress.' }
    }

    const controller = new AbortController()
    this.downloadControllers.set(modelId, controller)

    const destDir = this.getPrimaryDownloadDir()
    const destPath = path.join(destDir, def.filename)
    const tmpPath = `${destPath}.tmp`

    try {
      const res = await fetch(def.url, {
        headers: { 'User-Agent': 'wiggyassi-desktop' },
        redirect: 'follow',
        signal: controller.signal
      })
      if (!res.ok || !res.body) {
        throw new Error(`HTTP ${res.status} downloading ${def.name}`)
      }
      const totalBytes = Number(res.headers.get('content-length') || Math.round(def.sizeGb * 1073741824))
      const ws = fs.createWriteStream(tmpPath)
      const nodeStream = Readable.fromWeb(res.body as unknown as import('stream/web').ReadableStream)

      let receivedBytes = 0
      const startedAt = Date.now()
      let lastEmit = 0

      nodeStream.on('data', (chunk: Buffer) => {
        receivedBytes += chunk.length
        const now = Date.now()
        if (now - lastEmit >= 250) {
          lastEmit = now
          const elapsedSec = Math.max(0.1, (now - startedAt) / 1000)
          const speedMbps = Number((receivedBytes / 1048576 / elapsedSec).toFixed(1))
          const percent = totalBytes > 0 ? Math.min(99, Math.round((receivedBytes / totalBytes) * 100)) : 0
          this.onProgressCb?.({
            modelId,
            receivedBytes,
            totalBytes,
            percent,
            speedMbps,
            status: 'downloading'
          })
        }
      })

      await finished(nodeStream.pipe(ws))
      fs.renameSync(tmpPath, destPath)

      this.onProgressCb?.({
        modelId,
        receivedBytes,
        totalBytes: receivedBytes,
        percent: 100,
        speedMbps: 0,
        status: 'complete'
      })
      await this.emitStatus()
      return { ok: true }
    } catch (err) {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath)
      } catch {
        // Ignore cleanup failure
      }
      const canceled = controller.signal.aborted
      const message = canceled
        ? 'Download canceled'
        : err instanceof Error
          ? err.message
          : 'Download failed'
      this.onProgressCb?.({
        modelId,
        receivedBytes: 0,
        totalBytes: 0,
        percent: 0,
        speedMbps: 0,
        status: canceled ? 'canceled' : 'error',
        error: message
      })
      return { ok: false, error: message }
    } finally {
      this.downloadControllers.delete(modelId)
    }
  }

  public cancelDownload(modelId: string): void {
    const ctrl = this.downloadControllers.get(modelId)
    if (ctrl) {
      ctrl.abort()
      this.downloadControllers.delete(modelId)
    }
  }

  public async deleteModel(
    modelId: string
  ): Promise<{ ok: boolean; error?: string; status: LocalAiStatus }> {
    const def = BUILTIN_GGUF_CATALOG.find((m) => m.id === modelId)
    if (!def) {
      return { ok: false, error: 'Only built-in GGUF models can be deleted here.', status: await this.emitStatus() }
    }
    if (this.runningModelId === modelId) {
      this.stopServerSync()
    }
    const existing = this.findModelPath(def.filename)
    if (existing) {
      try {
        fs.unlinkSync(existing)
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to remove model file',
          status: await this.emitStatus()
        }
      }
    }
    return { ok: true, status: await this.emitStatus() }
  }
}
