import { describe, expect, it } from 'vitest'
import {
  clampWidgetPosition,
  normalizeOpenAIBaseUrl,
  parseNDJSONStream,
  parseSSEStream,
  WorkAreaRect
} from '../streamUtils'

function readerFromChunks(chunks: string[]): ReadableStreamDefaultReader<Uint8Array> {
  const encoder = new TextEncoder()
  let idx = 0
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (idx < chunks.length) {
        controller.enqueue(encoder.encode(chunks[idx++]))
      } else {
        controller.close()
      }
    }
  })
  return stream.getReader()
}

describe('parseSSEStream', () => {
  it('handles split chunks, ignores comments and [DONE]', async () => {
    const reader = readerFromChunks([
      ': ping\n\ndata: {"delta":"Hel',
      'lo"}\n\ndata: {"delta":" World"}\n\ndata: [DONE]\n'
    ])
    const payloads: string[] = []
    await parseSSEStream(reader, (p) => payloads.push(p))
    expect(payloads).toEqual(['{"delta":"Hello"}', '{"delta":" World"}'])
  })
})

describe('parseNDJSONStream', () => {
  it('parses Ollama NDJSON across arbitrary chunk boundaries', async () => {
    const reader = readerFromChunks([
      '{"message":{"content":"Hi"},"done":fa',
      'lse}\n{"message":{"content":"!"},"done":true}\n'
    ])
    const items: unknown[] = []
    await parseNDJSONStream(reader, (obj) => items.push(obj))
    expect(items).toEqual([
      { message: { content: 'Hi' }, done: false },
      { message: { content: '!' }, done: true }
    ])
  })
})

describe('normalizeOpenAIBaseUrl', () => {
  it('appends /v1 only when version suffix is absent', () => {
    expect(normalizeOpenAIBaseUrl('http://localhost:1234')).toBe('http://localhost:1234/v1')
    expect(normalizeOpenAIBaseUrl('http://localhost:1234/')).toBe('http://localhost:1234/v1')
    expect(normalizeOpenAIBaseUrl('https://api.groq.com/openai/v1/')).toBe(
      'https://api.groq.com/openai/v1'
    )
  })
})

describe('clampWidgetPosition', () => {
  const primary: WorkAreaRect = { x: 0, y: 0, width: 1920, height: 1040 }
  const size = { width: 470, height: 650 }

  it('defaults to top-right corner when position is null', () => {
    expect(clampWidgetPosition(null, size, [primary], primary)).toEqual({
      x: 1450,
      y: 0
    })
  })

  it('keeps custom position when visible on a connected display', () => {
    expect(clampWidgetPosition({ x: 900, y: 120 }, size, [primary], primary)).toEqual({
      x: 900,
      y: 120
    })
  })

  it('resets to top-right when saved display is disconnected', () => {
    expect(clampWidgetPosition({ x: 3000, y: 100 }, size, [primary], primary)).toEqual({
      x: 1450,
      y: 0
    })
  })
})
