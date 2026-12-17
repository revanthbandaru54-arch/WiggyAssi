import { execFile } from 'child_process'
import { randomUUID } from 'crypto'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { VoiceTranscribeRequest, VoiceTranscribeResult } from '@shared/types'
import { ConfigStore, getEffectiveModel } from './configStore'
import { normalizeOpenAIBaseUrl } from './providers/streamUtils'

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta'

export class VoiceService {
  private activePartialController: AbortController | null = null

  constructor(private readonly configStore: ConfigStore) {}

  public async transcribe(req: VoiceTranscribeRequest): Promise<VoiceTranscribeResult> {
    const cfg = this.configStore.getConfig()
    const isPartial = Boolean(req.partial)

    if (this.activePartialController) {
      this.activePartialController.abort()
      this.activePartialController = null
    }

    const signal = isPartial
      ? (this.activePartialController = new AbortController()).signal
      : undefined

    // 1. Gemini native multimodal audio transcription
    if (cfg.activeProvider === 'gemini' && cfg.gemini.apiKey.trim()) {
      try {
        const text = await this.transcribeWithGemini(
          cfg.gemini.apiKey.trim(),
          getEffectiveModel(cfg, 'gemini'),
          req.audioBase64,
          req.mimeType,
          isPartial,
          signal
        )
        return { ok: true, text, engine: 'gemini' }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return { ok: true, text: '', engine: 'gemini' }
        }
        if (!isPartial && req.wavBase64) {
          const fallback = await this.transcribeWithWindowsSapi(req.wavBase64, false)
          if (fallback.ok) return fallback
        }
        return {
          ok: false,
          engine: 'gemini',
          error: err instanceof Error ? err.message : 'Gemini audio transcription failed'
        }
      }
    }

    // 2. OpenAI-compatible /audio/transcriptions endpoint
    if (cfg.activeProvider === 'custom' && cfg.custom.baseUrl.trim()) {
      try {
        const text = await this.transcribeWithWhisper(
          cfg.custom.baseUrl,
          cfg.custom.apiKey,
          req.audioBase64,
          req.mimeType,
          signal
        )
        return { ok: true, text, engine: 'whisper' }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return { ok: true, text: '', engine: 'whisper' }
        }
        // Auto-fallback to Windows SAPI if custom endpoint doesn't serve /audio/transcriptions
      }
    }

    // 3. Offline Windows SAPI Speech Recognition fallback (Ollama or fallback)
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

  private async transcribeWithGemini(
    apiKey: string,
    modelId: string,
    audioBase64: string,
    mimeType: string,
    isPartial: boolean,
    signal?: AbortSignal
  ): Promise<string> {
    const cleanMime = mimeType.split(';')[0] || 'audio/webm'
    const instruction = isPartial
      ? 'Transcribe the exact words spoken so far in this audio verbatim. Return ONLY the exact words heard with no quotes, labels, or commentary. If no intelligible words are heard yet, return an empty string.'
      : 'Transcribe the exact words spoken in this audio verbatim into plain text. Return ONLY the exact spoken words with no quotes, markdown, or commentary.'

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
                {
                  text: instruction
                },
                {
                  inlineData: {
                    mimeType: cleanMime,
                    data: audioBase64
                  }
                }
              ]
            }
          ],
          generationConfig: {
            temperature: 0
          }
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

  private async transcribeWithWhisper(
    baseUrl: string,
    apiKey: string,
    audioBase64: string,
    mimeType: string,
    signal?: AbortSignal
  ): Promise<string> {
    const normalized = normalizeOpenAIBaseUrl(baseUrl)
    const buffer = Buffer.from(audioBase64, 'base64')
    const cleanMime = mimeType.split(';')[0] || 'audio/webm'
    const ext = cleanMime.includes('wav') ? 'wav' : 'webm'

    const form = new FormData()
    form.append('file', new Blob([buffer], { type: cleanMime }), `speech.${ext}`)
    form.append('model', 'whisper-1')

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
          return {
            ok: true,
            text: '',
            engine: 'windows-sapi'
          }
        }
        return {
          ok: false,
          engine: 'windows-sapi',
          error: 'No clear speech recognized by Windows Speech Recognition.'
        }
      }

      return {
        ok: true,
        text: transcript,
        engine: 'windows-sapi'
      }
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
