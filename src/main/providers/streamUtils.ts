import { WidgetPosition } from '@shared/types'

export interface WorkAreaRect {
  x: number
  y: number
  width: number
  height: number
}

export async function parseSSEStream(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  onData: (payload: string) => void,
  signal?: AbortSignal
): Promise<void> {
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    if (signal?.aborted) break
    const { done, value } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split(/\r?\n/)
    buffer = lines.pop() ?? ''

    for (const rawLine of lines) {
      const line = rawLine.trim()
      if (!line || line.startsWith(':')) continue
      if (line.startsWith('data:')) {
        const payload = line.slice(5).trim()
        if (!payload || payload === '[DONE]') continue
        onData(payload)
      }
    }
  }

  const trailing = buffer.trim()
  if (trailing.startsWith('data:')) {
    const payload = trailing.slice(5).trim()
    if (payload && payload !== '[DONE]') {
      onData(payload)
    }
  }
}

export async function parseNDJSONStream(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  onJson: (obj: unknown) => void,
  signal?: AbortSignal
): Promise<void> {
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    if (signal?.aborted) break
    const { done, value } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split(/\r?\n/)
    buffer = lines.pop() ?? ''

    for (const rawLine of lines) {
      const line = rawLine.trim()
      if (!line) continue
      try {
        onJson(JSON.parse(line))
      } catch {
        // Ignore incomplete/malformed fragments
      }
    }
  }

  const trailing = buffer.trim()
  if (trailing) {
    try {
      onJson(JSON.parse(trailing))
    } catch {
      // Ignore trailing incomplete JSON
    }
  }
}

export function normalizeOpenAIBaseUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '')
  if (!trimmed) return 'http://localhost:1234/v1'
  if (/\/v\d+$/i.test(trimmed)) return trimmed
  return `${trimmed}/v1`
}

export function getDefaultTopRightPosition(
  primaryWorkArea: WorkAreaRect,
  widgetWidth: number
): WidgetPosition {
  return {
    x: Math.round(primaryWorkArea.x + primaryWorkArea.width - widgetWidth),
    y: Math.round(primaryWorkArea.y)
  }
}

export function clampWidgetPosition(
  pos: WidgetPosition | null,
  widgetSize: { width: number; height: number },
  workAreas: WorkAreaRect[],
  primaryWorkArea: WorkAreaRect
): WidgetPosition {
  if (!pos) {
    return getDefaultTopRightPosition(primaryWorkArea, widgetSize.width)
  }

  // Keep a generous 80px handle visible inside at least one connected display
  const minVisible = 80
  const matching = workAreas.find((area) => {
    const overlapX =
      Math.min(pos.x + widgetSize.width, area.x + area.width) - Math.max(pos.x, area.x)
    const overlapY =
      Math.min(pos.y + widgetSize.height, area.y + area.height) - Math.max(pos.y, area.y)
    return overlapX >= minVisible && overlapY >= minVisible
  })

  if (!matching) {
    return getDefaultTopRightPosition(primaryWorkArea, widgetSize.width)
  }

  const minX = matching.x - widgetSize.width + minVisible
  const maxX = matching.x + matching.width - minVisible
  const minY = matching.y
  const maxY = matching.y + matching.height - minVisible

  return {
    x: Math.round(Math.max(minX, Math.min(maxX, pos.x))),
    y: Math.round(Math.max(minY, Math.min(maxY, pos.y)))
  }
}
