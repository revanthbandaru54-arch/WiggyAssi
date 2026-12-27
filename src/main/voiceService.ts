import { ChildProcess, execFile, spawn } from 'child_process'
import { randomUUID } from 'crypto'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { app } from 'electron'
import { detectSpeechLanguage } from '@shared/characters'
import {
  LanguageMode,
  SpeechLanguage,
  VoiceTranscribeRequest,
  VoiceTranscribeResult,
  WhisperStatus
} from '@shared/types'
import { ConfigStore, getEffectiveModel } from './configStore'
import { normalizeOpenAIBaseUrl } from './providers/streamUtils'

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta'
const WHISPER_MODEL_NAME = 'ggml-large-v3-turbo-q5_0.bin'

function cleanWhisperTranscript(raw: string, langMode: LanguageMode): string {
  let cleaned = raw
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*(music|applause|laughter|silence|blank)[^)]*\)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  // Strip stray leading Devanagari/Tamil artifact when user locked Telugu mode
  if (langMode === 'te' && /[\u0C00-\u0C7F]{3,}/.test(cleaned)) {
    cleaned = cleaned.replace(/^[\u0900-\u097F\u0B80-\u0BFF\s"“”]+/, '').trim()
  }
  return cleaned
}

export class VoiceService {
  private activePartialController: AbortController | null = null
  private activeWhisperChild: ChildProcess | null = null

  constructor(private readonly configStore: ConfigStore) {}

  private resolveWhisperDir(): string {
    const candidates = [
      process.env['PORTABLE_EXECUTABLE_DIR']
        ? path.join(process.env['PORTABLE_EXECUTABLE_DIR'], 'resources', 'whisper')
        : '',
      process.resourcesPath ? path.join(process.resourcesPath, 'resources', 'whisper') : '',
      path.join(path.dirname(app.getPath('exe')), 'resources', 'whisper'),
      path.resolve(process.cwd(), 'resources', 'whisper')
    ].filter(Boolean)

    for (const dir of candidates) {
      if (fs.existsSync(path.join(dir, 'whisper-cli.exe'))) {
        return dir
      }
    }
    return candidates[candidates.length - 1]
  }

  public getWhisperStatus(): WhisperStatus {
    const whisperDir = this.resolveWhisperDir()
    const exePath = path.join(whisperDir, 'whisper-cli.exe')
    const modelPath = path.join(whisperDir, 'models', WHISPER_MODEL_NAME)
    const binaryReady = fs.existsSync(exePath)
    const modelReady = fs.existsSync(modelPath) && fs.statSync(modelPath).size > 200 * 1024 * 1024
    const modelSizeMb = modelReady ? Math.round(fs.statSync(modelPath).size / 1048576) : 0
    const threads = Math.max(4, Math.min(16, this.configStore.getConfig().localLlm.threads || 8))
    return {
      binaryReady,
      modelReady,
      modelName: WHISPER_MODEL_NAME,
      modelSizeMb,
      threads
    }
  }

  public cancelActive(): void {
    if (this.activePartialController) {
      this.activePartialController.abort()
      this.activePartialController = null
    }
    if (this.activeWhisperChild && !this.activeWhisperChild.killed) {
      try {
        this.activeWhisperChild.kill()
      } catch {
        // Ignore kill error
      }
      this.activeWhisperChild = null
    }
  }

  public async transcribe(req: VoiceTranscribeRequest): Promise<VoiceTranscribeResult> {
    const cfg = this.configStore.getConfig()
    const isPartial = Boolean(req.partial)
    const langMode: LanguageMode = req.language ?? cfg.appearance.languageMode ?? 'auto'

    this.cancelActive()

    const whisperStatus = this.getWhisperStatus()
    const whisperReady = whisperStatus.binaryReady && whisperStatus.modelReady && Boolean(req.wavBase64)
    const hasGemini = Boolean(cfg.gemini.apiKey.trim())
    const forceLocalStt =
      cfg.aiRoutingMode === 'local' || cfg.appearance.preferLocalStt || !hasGemini

    const signal = isPartial
      ? (this.activePartialController = new AbortController()).signal
      : undefined

    // 1. In Hybrid / Cloud mode with Gemini key (default): use fast, highly accurate
    //    multimodal Indic STT first so Telugu is never misclassified as Hindi/Devanagari.
    if (!forceLocalStt && hasGemini) {
      try {
        const text = await this.transcribeWithGemini(
          cfg.gemini.apiKey.trim(),
          getEffectiveModel(cfg, 'gemini'),
          req.audioBase64,
          req.mimeType,
          langMode,
          isPartial,
          signal
        )
        const detectedLanguage: SpeechLanguage =
          langMode === 'te' || langMode === 'hi' || langMode === 'en'
            ? langMode
            : detectSpeechLanguage(text)
        return { ok: true, text, engine: 'gemini', detectedLanguage }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return { ok: true, text: '', engine: 'gemini' }
        }
        // Automatically fall through to on-device Whisper when offline or Gemini fails
      }
    }

    // 2. On-Device Multilingual Whisper.cpp (fast greedy mode: -bo 1 -bs 1)
    if (whisperReady && req.wavBase64) {
      try {
        const text = await this.transcribeWithLocalWhisper(
          req.wavBase64,
          langMode,
          whisperStatus.threads,
          isPartial
        )
        const detectedLanguage: SpeechLanguage =
          langMode === 'te' || langMode === 'hi' || langMode === 'en'
            ? langMode
            : detectSpeechLanguage(text)
        return { ok: true, text, engine: 'whisper-local', detectedLanguage }
      } catch (err) {
        if (err instanceof Error && err.message === 'ABORTED') {
          return { ok: true, text: '', engine: 'whisper-local' }
        }
        if (isPartial) {
          return { ok: true, text: '', engine: 'whisper-local' }
        }
        // Fall through to Gemini (if available) or Windows SAPI
      }
    }

    // 3. Gemini fallback if local Whisper failed while Gemini key is available
    if (forceLocalStt && hasGemini) {
      try {
        const text = await this.transcribeWithGemini(
          cfg.gemini.apiKey.trim(),
          getEffectiveModel(cfg, 'gemini'),
          req.audioBase64,
          req.mimeType,
          langMode,
          isPartial,
          signal
        )
        const detectedLanguage: SpeechLanguage =
          langMode === 'te' || langMode === 'hi' || langMode === 'en'
            ? langMode
            : detectSpeechLanguage(text)
        return { ok: true, text, engine: 'gemini', detectedLanguage }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return { ok: true, text: '', engine: 'gemini' }
        }
      }
    }

    // 4. OpenAI-compatible /audio/transcriptions endpoint
    if (cfg.activeProvider === 'custom' && cfg.custom.baseUrl.trim()) {
      try {
        const text = await this.transcribeWithWhisperEndpoint(
          cfg.custom.baseUrl,
          cfg.custom.apiKey,
          req.audioBase64,
          req.mimeType,
          langMode,
          signal
        )
        return {
          ok: true,
          text,
          engine: 'whisper',
          detectedLanguage:
            langMode === 'te' || langMode === 'hi' || langMode === 'en'
              ? langMode
              : detectSpeechLanguage(text)
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return { ok: true, text: '', engine: 'whisper' }
        }
      }
    }

    // 5. Offline Windows SAPI fallback
    if (!req.wavBase64) {
      if (isPartial) {
        return { ok: true, text: '', engine: 'windows-sapi' }
      }
      return {
        ok: false,
        engine: 'windows-sapi',
        error: 'Offline voice transcription requires a WAV audio buffer.'
      }
    }
    return this.transcribeWithWindowsSapi(req.wavBase64, isPartial)
  }

  private async runWhisperOnce(
    exePath: string,
    modelPath: string,
    whisperDir: string,
    tempWav: string,
    outPrefix: string,
    outTxt: string,
    whisperLang: string,
    threads: number,
    langMode: LanguageMode,
    isPartial: boolean
  ): Promise<string> {
    try {
      if (fs.existsSync(outTxt)) fs.unlinkSync(outTxt)
    } catch {
      // Ignore stale output cleanup errors
    }

    const args = [
      '-m',
      modelPath,
      '-f',
      tempWav,
      '-l',
      whisperLang,
      '-t',
      String(threads),
      '-bo',
      '1',
      '-bs',
      '1',
      '--no-fallback',
      '--no-timestamps',
      '-otxt',
      '-of',
      outPrefix,
      '--no-prints'
    ]

    await new Promise<void>((resolve, reject) => {
      const child = spawn(exePath, args, {
        cwd: whisperDir,
        windowsHide: true,
        stdio: ['ignore', 'ignore', 'pipe']
      })
      this.activeWhisperChild = child

      let stderrText = ''
      let killedByCancel = false
      const timer = setTimeout(() => {
        killedByCancel = true
        try {
          child.kill()
        } catch {
          // Ignore timeout kill failure
        }
      }, isPartial ? 8000 : 22000)

      child.stderr?.on('data', (chunk: Buffer) => {
        stderrText = (stderrText + chunk.toString('utf-8')).slice(-600)
      })
      child.on('error', (err) => {
        clearTimeout(timer)
        if (this.activeWhisperChild === child) this.activeWhisperChild = null
        reject(err)
      })
      child.on('close', (code) => {
        clearTimeout(timer)
        const wasActive = this.activeWhisperChild === child
        if (wasActive) this.activeWhisperChild = null
        if (!wasActive || killedByCancel) {
          reject(new Error('ABORTED'))
          return
        }
        if (code === 0) {
          resolve()
        } else {
          reject(new Error(stderrText.trim() || `whisper-cli exited with code ${code}`))
        }
      })
    })

    if (!fs.existsSync(outTxt)) {
      return ''
    }

    const raw = fs.readFileSync(outTxt, 'utf-8')
    return cleanWhisperTranscript(raw, langMode)
  }

  private async transcribeWithLocalWhisper(
    wavBase64: string,
    langMode: LanguageMode,
    threads: number,
    isPartial: boolean
  ): Promise<string> {
    const whisperDir = this.resolveWhisperDir()
    const exePath = path.join(whisperDir, 'whisper-cli.exe')
    const modelPath = path.join(whisperDir, 'models', WHISPER_MODEL_NAME)

    const id = randomUUID()
    const tempWav = path.join(os.tmpdir(), `wiggy-wsp-${id}.wav`)
    const outPrefix = path.join(os.tmpdir(), `wiggy-wsp-${id}`)
    const outTxt = `${outPrefix}.txt`

    try {
      fs.writeFileSync(tempWav, Buffer.from(wavBase64, 'base64'))
      const initialLang = langMode === 'auto' ? 'auto' : langMode
      let cleaned = await this.runWhisperOnce(
        exePath,
        modelPath,
        whisperDir,
        tempWav,
        outPrefix,
        outTxt,
        initialLang,
        threads,
        langMode,
        isPartial
      )

      // When auto-detect hallucinates unexpected Tamil/Kannada/Malayalam script (common with Telugu),
      // retry once explicitly in Telugu mode on the same audio buffer.
      if (
        langMode === 'auto' &&
        !isPartial &&
        /[\u0B80-\u0BFF\u0C80-\u0D7F]{3,}/.test(cleaned)
      ) {
        try {
          const teRetry = await this.runWhisperOnce(
            exePath,
            modelPath,
            whisperDir,
            tempWav,
            outPrefix,
            outTxt,
            'te',
            threads,
            'te',
            false
          )
          if (/[\u0C00-\u0C7F]{2,}/.test(teRetry)) {
            cleaned = teRetry
          }
        } catch (err) {
          if (err instanceof Error && err.message === 'ABORTED') throw err
        }
      }

      if (!cleaned && !isPartial) {
        if (!fs.existsSync(outTxt)) {
          throw new Error('No transcript produced by local Whisper.')
        }
        throw new Error('No speech detected.')
      }
      return cleaned
    } finally {
      for (const p of [tempWav, outTxt]) {
        try {
          if (fs.existsSync(p)) fs.unlinkSync(p)
        } catch {
          // Ignore cleanup errors
        }
      }
    }
  }

  private async transcribeWithGemini(
    apiKey: string,
    modelId: string,
    audioBase64: string,
    mimeType: string,
    langMode: LanguageMode,
    isPartial: boolean,
    signal?: AbortSignal
  ): Promise<string> {
    const cleanMime = mimeType.split(';')[0] || 'audio/webm'
    const langHint =
      langMode === 'te'
        ? 'The speaker is speaking TELUGU. Transcribe strictly in native Telugu script (తెలుగు). NEVER write Hindi/Devanagari or Tamil script.'
        : langMode === 'hi'
          ? 'The speaker is speaking HINDI. Transcribe strictly in native Devanagari script (हिन्दी).'
          : langMode === 'en'
            ? 'The speaker is speaking English.'
            : 'Listen carefully to the spoken language: it may be Telugu (తెలుగు), Hindi (हिन्दी), or English (including Tenglish/Hinglish). Carefully distinguish Telugu (e.g. nenu, meeru, ela unnaru, undi, chestunna, Visakhapatnam, Hyderabad) from Hindi and Tamil — NEVER transcribe Telugu speech in Hindi/Devanagari or Tamil script. Always transcribe Telugu strictly in Telugu script (తెలుగు), Hindi strictly in Devanagari (हिन्दी), and English in English.'

    const instruction = isPartial
      ? `Transcribe the exact words spoken so far verbatim. ${langHint} Return ONLY the exact words heard with no quotes, labels, or commentary. If no intelligible words are heard yet, return an empty string.`
      : `Transcribe the exact words spoken verbatim into plain text. ${langHint} Return ONLY the exact spoken words with no quotes, markdown, or commentary.`

    const response = await fetch(
      `${GEMINI_API_BASE}/models/${encodeURIComponent(modelId)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        signal,
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { text: instruction },
                {
                  inlineData: {
                    mimeType: cleanMime,
                    data: audioBase64
                  }
                }
              ]
            }
          ],
          generationConfig: { temperature: 0 }
        })
      }
    )

    if (!response.ok) {
      const errText = await response.text().catch(() => '')
      throw new Error(`Gemini audio error (${response.status}): ${errText}`)
    }

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
    }
    const text = (data.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text ?? '')
      .join(' ')
      .trim()

    if (!text) {
      if (isPartial) return ''
      throw new Error('No speech detected in recording.')
    }
    return text
  }

  private async transcribeWithWhisperEndpoint(
    baseUrl: string,
    apiKey: string,
    audioBase64: string,
    mimeType: string,
    langMode: LanguageMode,
    signal?: AbortSignal
  ): Promise<string> {
    const normalized = normalizeOpenAIBaseUrl(baseUrl)
    const buffer = Buffer.from(audioBase64, 'base64')
    const cleanMime = mimeType.split(';')[0] || 'audio/webm'
    const ext = cleanMime.includes('wav') ? 'wav' : 'webm'

    const form = new FormData()
    form.append('file', new Blob([buffer], { type: cleanMime }), `speech.${ext}`)
    form.append('model', 'whisper-1')
    if (langMode !== 'auto') {
      form.append('language', langMode)
    }

    const headers: Record<string, string> = {}
    if (apiKey.trim()) {
      headers.Authorization = `Bearer ${apiKey.trim()}`
    }

    const response = await fetch(`${normalized}/audio/transcriptions`, {
      method: 'POST',
      headers,
      body: form,
      signal
    })

    if (!response.ok) {
      throw new Error(`Whisper endpoint returned HTTP ${response.status}`)
    }

    const data = (await response.json()) as { text?: string }
    const text = data.text?.trim() ?? ''
    if (!text) {
      throw new Error('No speech detected.')
    }
    return text
  }

  private async transcribeWithWindowsSapi(
    wavBase64: string,
    isPartial = false
  ): Promise<VoiceTranscribeResult> {
    const tempFile = path.join(os.tmpdir(), `jarvis-voice-${randomUUID()}.wav`)
    try {
      fs.writeFileSync(tempFile, Buffer.from(wavBase64, 'base64'))
      const psScript = [
        '$ErrorActionPreference = "Stop"',
        'Add-Type -AssemblyName System.Speech',
        '$rec = New-Object System.Speech.Recognition.SpeechRecognitionEngine',
        '$rec.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))',
        `$rec.SetInputToWaveFile("${tempFile.replace(/\\/g, '\\\\')}")`,
        '$chunks = New-Object System.Collections.Generic.List[string]',
        'while ($true) {',
        '  $res = $rec.Recognize()',
        '  if ($null -eq $res) { break }',
        '  if ($res.Text) { $chunks.Add($res.Text) }',
        '}',
        '$rec.Dispose()',
        '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
        'Write-Output ($chunks -join " ")'
      ].join('; ')

      const transcript = await new Promise<string>((resolve, reject) => {
        execFile(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-Command', psScript],
          { timeout: 15000, windowsHide: true },
          (err, stdout, stderr) => {
            if (err) {
              reject(new Error(stderr?.trim() || err.message))
              return
            }
            resolve(stdout.trim())
          }
        )
      })

      if (!transcript) {
        if (isPartial) {
          return { ok: true, text: '', engine: 'windows-sapi' }
        }
        return {
          ok: false,
          engine: 'windows-sapi',
          error: 'No clear speech recognized by Windows Speech Recognition.'
        }
      }

      return { ok: true, text: transcript, engine: 'windows-sapi', detectedLanguage: 'en' }
    } catch (err) {
      return {
        ok: false,
        engine: 'windows-sapi',
        error:
          err instanceof Error
            ? `Offline Windows Speech unavailable: ${err.message}`
            : 'Offline Windows Speech failed'
      }
    } finally {
      try {
        if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile)
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}
