import { describe, expect, it } from 'vitest'
import {
  BUILT_IN_CHARACTERS,
  DSP_PRESETS,
  resolveCharacter
} from '@shared/characters'
import {
  computeWordTimings,
  extractSpeakableChunk,
  getActiveWordIndex,
  sanitizeTextForSpeech
} from '../speechSpeaker'
import { computeAdaptiveBargeInThreshold } from '../audioRecorder'
import { computeDialArc } from '../../components/TelemetryControls'

describe('sanitizeTextForSpeech', () => {
  it('replaces fenced code blocks and strips markdown formatting', () => {
    const md = [
      '## Summary',
      'Use **npm.cmd** with [the guide](https://example.com) and `electron-vite`.',
      '```ts',
      'const x = 42',
      '```',
      '- Fast startup'
    ].join('\n')

    expect(sanitizeTextForSpeech(md)).toBe(
      'Summary Use npm.cmd with the guide and electron-vite. Here is the code on screen. Fast startup'
    )
  })

  it('normalizes J.A.R.V.I.S. and em-dashes into natural spoken phrasing', () => {
    expect(sanitizeTextForSpeech('J.A.R.V.I.S. online — ready when you are.')).toBe(
      'Jarvis online, ready when you are.'
    )
  })

  it('strips raw URLs cleanly and returns empty string for blank input', () => {
    expect(sanitizeTextForSpeech('See https://github.com/revanthbandaru54-arch/WiggyAssi for details.')).toBe(
      'See for details.'
    )
    expect(sanitizeTextForSpeech('   \n  ')).toBe('')
  })
})

describe('extractSpeakableChunk', () => {
  it('does not split mid-sentence on abbreviations, numbers, or filenames while streaming', () => {
    const s = 'Dr. Doom inspected 1. First step at 3.14 seconds using npm.cmd and then finished. Next!'
    const first = extractSpeakableChunk(s, false)
    expect(first?.chunk).toBe(
      'Dr. Doom inspected 1. First step at 3.14 seconds using npm.cmd and then finished.'
    )
    const rest = s.slice(first!.consumedLength)
    expect(extractSpeakableChunk(rest, true)?.chunk).toBe('Next!')
  })

  it('splits a long comma clause after 180 characters when no terminator appears', () => {
    const longLine =
      'Here is a detailed explanation of how the neural voice synthesizer operates locally without external servers, including buffering, equalization, dynamic limiting, and parallel prefetching for smooth cadence'
    const first = extractSpeakableChunk(longLine, false)
    expect(first).not.toBeNull()
    expect(first!.chunk.endsWith(',')).toBe(true)
  })
})

describe('character & voice registry', () => {
  it('includes Spidey, Spidey · Web-Drop, Dexter, Dr. Doom, J.A.R.V.I.S. Core, Nova, and Aegis with natural DSP presets', () => {
    const ids = BUILT_IN_CHARACTERS.map((c) => c.id)
    expect(ids).toEqual(['spidey', 'spidey-drop', 'dexter', 'doom', 'jarvis', 'nova', 'aegis'])
    for (const char of BUILT_IN_CHARACTERS) {
      const dsp = DSP_PRESETS[char.dspPreset]
      expect(dsp).toBeDefined()
      expect(dsp.playbackRate).toBeGreaterThanOrEqual(0.95)
      expect(dsp.playbackRate).toBeLessThanOrEqual(1.05)
      expect(dsp.lengthScale).toBeGreaterThan(0.8)
      expect(dsp.lengthScale).toBeLessThan(1.2)
    }
    const classicSpidey = BUILT_IN_CHARACTERS.find((c) => c.id === 'spidey')!
    const dropSpidey = BUILT_IN_CHARACTERS.find((c) => c.id === 'spidey-drop')!
    expect(classicSpidey.skinGroup).toBe('spidey')
    expect(dropSpidey.skinGroup).toBe('spidey')
    expect(dropSpidey.archetype).toBe('spidey-drop')

    const dexter = BUILT_IN_CHARACTERS.find((c) => c.id === 'dexter')!
    expect(dexter.archetype).toBe('dexter')
    expect(dexter.voiceId).toBe('john')

    const doom = BUILT_IN_CHARACTERS.find((c) => c.id === 'doom')!
    expect(DSP_PRESETS[doom.dspPreset].metallicMaskMix).toBeGreaterThan(0)
  })

  it('applies voice overrides and resolves custom characters cleanly', () => {
    const overridden = resolveCharacter('spidey', [], {
      spidey: { voiceId: 'john', dspPreset: 'studio' }
    })
    expect(overridden.voiceId).toBe('john')
    expect(overridden.dspPreset).toBe('studio')

    const customChar = {
      ...BUILT_IN_CHARACTERS[1],
      id: 'custom-latveria',
      name: 'Latveria Bot',
      builtIn: false
    }
    expect(resolveCharacter('custom-latveria', [customChar], {}).name).toBe('Latveria Bot')
    expect(resolveCharacter('nonexistent', [], {}).id).toBe('spidey')
  })
})

describe('word-by-word spoken annotation timings', () => {
  it('distributes word timings across playback duration and resolves active word', () => {
    const timings = computeWordTimings('Hello there, Spidey!', 2.0)
    expect(timings.map((t) => t.word)).toEqual(['Hello', 'there,', 'Spidey!'])
    expect(timings[0].startSec).toBe(0)
    expect(timings[timings.length - 1].endSec).toBeCloseTo(2.0, 5)
    expect(getActiveWordIndex(timings, 0)).toBe(0)
    expect(getActiveWordIndex(timings, timings[1].startSec + 0.01)).toBe(1)
    expect(getActiveWordIndex(timings, 5.0)).toBe(2)
  })
})

describe('computeAdaptiveBargeInThreshold', () => {
  it('uses low threshold when silent/thinking and adapts safely while speaking', () => {
    expect(computeAdaptiveBargeInThreshold(false, 0.03)).toBe(0.022)
    expect(computeAdaptiveBargeInThreshold(true, 0.01)).toBe(0.026)
    expect(computeAdaptiveBargeInThreshold(true, 0.025)).toBeCloseTo(0.03625, 5)
    expect(computeAdaptiveBargeInThreshold(true, 0.06)).toBe(0.05)
  })
})

describe('computeDialArc', () => {
  it('computes 270-degree open-bottom dial dash offsets with safe clamping', () => {
    const r = 20
    const zero = computeDialArc(0, 0, 100, r)
    expect(zero.ratio).toBe(0)
    expect(zero.dashOffset).toBeCloseTo(zero.arcLength, 5)

    const half = computeDialArc(50, 0, 100, r)
    expect(half.ratio).toBe(0.5)
    expect(half.dashOffset).toBeCloseTo(half.arcLength * 0.5, 5)

    const full = computeDialArc(150, 0, 100, r)
    expect(full.ratio).toBe(1)
    expect(full.dashOffset).toBeCloseTo(0, 5)

    const under = computeDialArc(-25, 0, 100, r)
    expect(under.ratio).toBe(0)
    expect(under.dashOffset).toBeCloseTo(under.arcLength, 5)
  })
})
