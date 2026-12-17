import { describe, expect, it } from 'vitest'
import { downsampleTo16k, encodePcm16MonoWav } from '../wavEncoder'

describe('wavEncoder', () => {
  it('encodes valid RIFF/WAVE 16kHz PCM16 mono headers and sample bytes', () => {
    const samples = new Float32Array([0, 0.5, -0.5, 1.0])
    const wav = encodePcm16MonoWav(samples, 16000)

    expect(wav.length).toBe(44 + samples.length * 2)
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe('RIFF')
    expect(String.fromCharCode(...wav.slice(8, 12))).toBe('WAVE')
    expect(String.fromCharCode(...wav.slice(12, 16))).toBe('fmt ')
    expect(String.fromCharCode(...wav.slice(36, 40))).toBe('data')

    const view = new DataView(wav.buffer)
    expect(view.getUint16(22, true)).toBe(1) // mono
    expect(view.getUint32(24, true)).toBe(16000) // sample rate
    expect(view.getUint16(34, true)).toBe(16) // bits per sample
    expect(view.getInt16(44, true)).toBe(0)
    expect(view.getInt16(50, true)).toBe(0x7fff)
  })

  it('downsamples 48kHz audio to 16kHz proportionally', () => {
    const input = new Float32Array(4800).fill(0.25)
    const out = downsampleTo16k(input, 48000)
    expect(out.length).toBe(1600)
    expect(out[0]).toBeCloseTo(0.25, 4)
  })
})
