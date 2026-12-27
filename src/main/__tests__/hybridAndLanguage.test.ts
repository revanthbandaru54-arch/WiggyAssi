import { describe, expect, it } from 'vitest'
import { detectSpeechLanguage, resolveVoiceForLanguage } from '../../shared/characters'
import { WHISPER_MODEL_CATALOG } from '../../shared/types'
import { classifyHybridRoute } from '../providers/providerManager'

describe('detectSpeechLanguage', () => {
  it('detects Telugu, Hindi, and English scripts accurately', () => {
    expect(detectSpeechLanguage('నమస్కారం, నేను మీ సహాయకుడిని.')).toBe('te')
    expect(detectSpeechLanguage('नमस्ते, मैं आपका सहायक हूँ।')).toBe('hi')
    expect(detectSpeechLanguage('Hello, how can I help you today?')).toBe('en')
  })

  it('picks dominant Indic script on mixed text', () => {
    expect(detectSpeechLanguage('React hooks గురించి తెలుగులో వివరంగా చెప్పండి')).toBe('te')
    expect(detectSpeechLanguage('TypeScript के बारे में विस्तार से बताइए।')).toBe('hi')
  })

  it('ignores stray Devanagari/Tamil Whisper artifacts instead of misfiring as Hindi', () => {
    expect(detectSpeechLanguage('हाई நீன் ரேவந்த் என்ன் நீன் விசார்ப்பாட்னம்லா உண்டான்')).toBe('en')
    expect(detectSpeechLanguage('हा hello how are you doing today')).toBe('en')
  })
})

describe('resolveVoiceForLanguage', () => {
  it('routes Telugu and Hindi characters to native voices', () => {
    expect(resolveVoiceForLanguage({ id: 'spidey', voiceId: 'bryce' }, 'en')).toBe('bryce')
    expect(resolveVoiceForLanguage({ id: 'spidey', voiceId: 'bryce' }, 'te')).toBe('venkatesh')
    expect(resolveVoiceForLanguage({ id: 'nova', voiceId: 'ljspeech' }, 'te')).toBe('padmavathi')
    expect(resolveVoiceForLanguage({ id: 'doom', voiceId: 'norman' }, 'hi')).toBe('pratham')
    expect(resolveVoiceForLanguage({ id: 'nova', voiceId: 'ljspeech' }, 'hi')).toBe('priyamvada')
    expect(
      resolveVoiceForLanguage({ id: 'spidey', voiceId: 'bryce' }, 'te', {
        teluguVoiceId: 'padmavathi'
      })
    ).toBe('padmavathi')
    expect(
      resolveVoiceForLanguage({ id: 'spidey', voiceId: 'bryce' }, 'en', {
        englishVoiceId: 'auto'
      })
    ).toBe('bryce')
    expect(
      resolveVoiceForLanguage({ id: 'spidey', voiceId: 'bryce' }, 'en', {
        englishVoiceId: 'cori'
      })
    ).toBe('cori')
  })
})

describe('classifyHybridRoute', () => {
  it('routes live & factual queries to cloud and conversational queries to local in hybrid mode', () => {
    expect(
      classifyHybridRoute('What is the latest weather in Hyderabad today?', {
        routingMode: 'hybrid',
        hasCloud: true,
        hasLocal: true
      }).route
    ).toBe('cloud')

    expect(
      classifyHybridRoute('ఈరోజు హైదరాబాద్ వాతావరణం ఎలా ఉంది?', {
        routingMode: 'hybrid',
        hasCloud: true,
        hasLocal: true
      }).route
    ).toBe('cloud')

    expect(
      classifyHybridRoute('आज की ताज़ा खबर क्या है?', {
        routingMode: 'hybrid',
        hasCloud: true,
        hasLocal: true
      }).route
    ).toBe('cloud')

    expect(
      classifyHybridRoute('Write a quick binary search in TypeScript', {
        routingMode: 'hybrid',
        hasCloud: true,
        hasLocal: true
      }).route
    ).toBe('local')
  })

  it('respects local-only and cloud-first overrides with graceful fallback', () => {
    expect(
      classifyHybridRoute('latest news', {
        routingMode: 'local',
        hasCloud: true,
        hasLocal: true
      }).route
    ).toBe('local')

    expect(
      classifyHybridRoute('hello', {
        routingMode: 'cloud',
        hasCloud: true,
        hasLocal: true
      }).route
    ).toBe('cloud')

    expect(
      classifyHybridRoute('hello', {
        routingMode: 'cloud',
        hasCloud: false,
        hasLocal: true
      }).route
    ).toBe('local')
  })
})

describe('WHISPER_MODEL_CATALOG', () => {
  it('defines four on-demand online tiers with Studio Pro recommended', () => {
    expect(WHISPER_MODEL_CATALOG.map((m) => m.id)).toEqual([
      'base',
      'small',
      'large-v3-turbo-q5_0',
      'large-v3-q5_0'
    ])
    expect(WHISPER_MODEL_CATALOG.every((m) => m.bundled === false)).toBe(true)
    const recommended = WHISPER_MODEL_CATALOG.filter((m) => m.recommended)
    expect(recommended).toHaveLength(1)
    expect(recommended[0].id).toBe('large-v3-turbo-q5_0')
  })
})
