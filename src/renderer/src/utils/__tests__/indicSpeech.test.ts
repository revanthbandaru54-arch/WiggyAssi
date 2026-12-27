import { describe, expect, it } from 'vitest'
import { computeWordTimings, extractSpeakableChunk } from '../speechSpeaker'

describe('Indic speech chunking & word timings', () => {
  it('splits Hindi sentences cleanly on Devanagari Danda (।)', () => {
    const text = 'नमस्ते, मैं आपका डिजिटल सहायक हूँ। आज मैं आपकी क्या मदद कर सकता हूँ?'
    const chunk = extractSpeakableChunk(text, false)
    expect(chunk?.chunk).toBe('नमस्ते, मैं आपका डिजिटल सहायक हूँ।')
  })

  it('computes monotonically increasing word timings for Telugu & Hindi', () => {
    const te = computeWordTimings('నమస్కారం మీరు ఎలా ఉన్నారు?', 2.4)
    expect(te.length).toBe(4)
    expect(te[0].startSec).toBe(0)
    expect(te[3].endSec).toBeCloseTo(2.4, 5)

    const hi = computeWordTimings('नमस्ते आप कैसे हैं।', 1.8)
    expect(hi.length).toBe(4)
    expect(hi[3].endSec).toBeCloseTo(1.8, 5)
  })

  it('splits first sentence early for faster time-to-first-audio', () => {
    const first = extractSpeakableChunk('Sure, got it! Here is a longer follow-up sentence.', false, true)
    expect(first?.chunk).toBe('Sure, got it!')

    const normal = extractSpeakableChunk('Sure, got it! Here is a longer follow-up sentence.', false, false)
    expect(normal).toBeNull()
  })
})
