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

export class TtsService {
  private activeChildren = new Set<ChildProcess>()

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

  public stop(): void {
    for (const child of this.activeChildren) {
      if (!child.killed) {
        try {
          child.kill()
        } catch {
          // Ignore kill error
        }
      }
    }
    this.activeChildren.clear()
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

    const lengthScale = Math.max(0.76, Math.min(1.3, options?.lengthScale ?? 1.0))
    const tempWav = path.join(os.tmpdir(), `jarvis-tts-${randomUUID()}.wav`)
    try {
      await new Promise<void>((resolve, reject) => {
        const child = spawn(
          piperExe,
          [
            '--model',
            voice.onnxPath,
            '--output_file',
            tempWav,
            '--length_scale',
            lengthScale.toFixed(2),
            '--noise_scale',
            '0.62',
            '--noise_w',
            '0.75',
            '--sentence_silence',
            '0.18',
            '--quiet'
          ],
          {
            cwd: piperDir,
            windowsHide: true,
            stdio: ['pipe', 'ignore', 'pipe']
          }
        )
        this.activeChildren.add(child)

        let stderrText = ''
        child.stderr?.on('data', (chunk: Buffer) => {
          stderrText += chunk.toString('utf-8')
        })
        child.on('error', (err) => {
          this.activeChildren.delete(child)
          reject(err)
        })
        child.on('close', (code) => {
          this.activeChildren.delete(child)
          if (code === 0 && fs.existsSync(tempWav) && fs.statSync(tempWav).size > 44) {
            resolve()
          } else {
            reject(new Error(stderrText.trim() || `Piper exited with code ${code}`))
          }
        })

        child.stdin?.write(Buffer.from(`${clean}\n`, 'utf-8'))
        child.stdin?.end()
      })

      const wavBytes = fs.readFileSync(tempWav)
      return {
        ok: true,
        wavBase64: wavBytes.toString('base64'),
        engine: 'piper'
      }
    } catch (err) {
      return {
        ok: false,
        engine: 'fallback',
        error: err instanceof Error ? err.message : 'Piper synthesis failed'
      }
    } finally {
      try {
        if (fs.existsSync(tempWav)) fs.unlinkSync(tempWav)
      } catch {
        // Ignore cleanup failure
      }
    }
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
