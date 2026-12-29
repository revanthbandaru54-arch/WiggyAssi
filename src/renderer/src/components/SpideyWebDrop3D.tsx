import React, { useEffect, useRef } from 'react'
import idleImg from '../assets/spidey-drop/idle.png'
import listeningImg from '../assets/spidey-drop/listening.png'
import speakingImg from '../assets/spidey-drop/speaking.png'
import type { CharacterAnimMode } from './Character3D'

export interface SpideyWebDrop3DProps {
  mode: CharacterAnimMode
  audioLevel?: number
  speakingLevel?: number
  reducedMotion?: boolean
  accentHex?: string
  summonTrigger?: number
  size?: 'widget' | 'preview'
  onPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void
  onPointerMove?: (e: React.PointerEvent<HTMLDivElement>) => void
  onPointerUp?: (e: React.PointerEvent<HTMLDivElement>) => void
  onPointerCancel?: (e: React.PointerEvent<HTMLDivElement>) => void
  className?: string
  title?: string
}

/**
 * Photorealistic inverted Spider-Man rig driven by 60fps spring & pendulum physics.
 * Drops straight down from the top monitor edge on a vertical silk web-line when summoned,
 * seamlessly cross-fading between high-resolution transparent CGI renders for idle,
 * listening (radio mic + pulsing wave rings), thinking (Spider-Sense bolts), and
 * speaking (golden brass saxophone + floating musical notes).
 */
export const SpideyWebDrop3D: React.FC<SpideyWebDrop3DProps> = ({
  mode,
  audioLevel = 0,
  speakingLevel = 0,
  reducedMotion = false,
  accentHex = '#E11D48',
  summonTrigger = 0,
  size = 'widget',
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  className = '',
  title
}) => {
  const rigRef = useRef<HTMLDivElement | null>(null)
  const webExtensionRef = useRef<SVGLineElement | null>(null)
  const micWave1Ref = useRef<SVGCircleElement | null>(null)
  const micWave2Ref = useRef<SVGCircleElement | null>(null)
  const senseRef = useRef<SVGGElement | null>(null)
  const notesRef = useRef<Array<SVGGElement | null>>([])

  const modeRef = useRef<CharacterAnimMode>(mode)
  const audioLevelRef = useRef(audioLevel)
  const speakingLevelRef = useRef(speakingLevel)
  const reducedMotionRef = useRef(reducedMotion)
  const dropClockRef = useRef<number>(summonTrigger > 0 ? 0 : 10)
  const prevSummonRef = useRef<number>(summonTrigger)

  modeRef.current = mode
  audioLevelRef.current = audioLevel
  speakingLevelRef.current = speakingLevel
  reducedMotionRef.current = reducedMotion

  if (summonTrigger !== prevSummonRef.current) {
    prevSummonRef.current = summonTrigger
    dropClockRef.current = 0
  }

  useEffect(() => {
    let rafId = 0
    const startTime = performance.now()
    let lastTime = startTime
    let curAngle = 0
    let curBobY = 0
    let curScaleY = 1

    const animate = (): void => {
      rafId = requestAnimationFrame(animate)
      const now = performance.now()
      const dt = Math.min(0.08, Math.max(0.001, (now - lastTime) * 0.001))
      lastTime = now
      const t = (now - startTime) * 0.001
      const currentMode = modeRef.current
      const micLvl = audioLevelRef.current
      const spkLvl = speakingLevelRef.current
      const reduced = reducedMotionRef.current
      const damp = (spd: number): number => 1 - Math.exp(-spd * dt)

      // Straight-down rappel drop with elastic bungee catch on summon (0 -> 0.86s)
      dropClockRef.current = Math.min(10, dropClockRef.current + dt)
      const d = dropClockRef.current
      let dropY = 0
      let dropSway = 0
      let dropStretch = 1

      if (!reduced && d < 0.86) {
        if (d < 0.34) {
          const u = d / 0.34
          dropY = -142 * (1 - u * u)
          dropStretch = 1 + 0.03 * u
        } else {
          const u = (d - 0.34) / 0.52
          dropY = Math.sin(u * Math.PI * 2.2) * 14 * (1 - u)
          dropSway = Math.sin(u * Math.PI * 2.6) * 5.2 * (1 - u)
          dropStretch = 1 + Math.sin(u * Math.PI * 2.2) * 0.025 * (1 - u)
        }
      }

      // Target pendulum angle & gentle breathing/groove bob per state
      let targetAngle = 0
      let targetBobY = 0
      if (!reduced) {
        if (currentMode === 'speaking') {
          targetAngle = Math.sin(t * 3.1) * (3.6 + spkLvl * 3.4)
          targetBobY = Math.sin(t * 6.2) * (2.5 + spkLvl * 3.5)
        } else if (currentMode === 'listening') {
          targetAngle = -2.2 + Math.sin(t * 1.6) * 1.4
          targetBobY = Math.sin(t * 2.2) * 2
        } else if (currentMode === 'thinking') {
          targetAngle = -4.2 + Math.sin(t * 1.8) * 1.6
          targetBobY = Math.sin(t * 2.0) * 1.8
        } else {
          targetAngle = Math.sin(t * 1.35) * 2.2
          targetBobY = Math.sin(t * 1.9) * 2.1
        }
      }

      curAngle += (targetAngle + dropSway - curAngle) * damp(9)
      curBobY += (targetBobY + dropY - curBobY) * damp(12)
      curScaleY += (dropStretch - curScaleY) * damp(14)

      if (rigRef.current) {
        rigRef.current.style.transform = `translate3d(0, ${curBobY.toFixed(2)}px, 0) rotate(${curAngle.toFixed(2)}deg) scaleY(${curScaleY.toFixed(3)})`
      }

      // Keep taut vertical web strand extending continuously off the top edge
      if (webExtensionRef.current) {
        const topY = Math.min(-4, curBobY + 6)
        webExtensionRef.current.setAttribute('y2', String(Math.max(4, topY + 26)))
      }

      // Listening acoustic wave rings radiating from the brushed-chrome retro mic
      if (micWave1Ref.current && micWave2Ref.current) {
        const show = currentMode === 'listening'
        if (show) {
          const pulse = 1 + micLvl * 0.7 + (reduced ? 0 : Math.sin(t * 7.5) * 0.1)
          const r1 = (11 * pulse).toFixed(1)
          const r2 = (17 * pulse).toFixed(1)
          micWave1Ref.current.setAttribute('r', r1)
          micWave2Ref.current.setAttribute('r', r2)
          micWave1Ref.current.style.opacity = String(0.5 + micLvl * 0.48)
          micWave2Ref.current.style.opacity = String(0.28 + micLvl * 0.4)
        } else {
          micWave1Ref.current.style.opacity = '0'
          micWave2Ref.current.style.opacity = '0'
        }
      }

      // Thinking crackling golden Spider-Sense lightning bolts around inverted head
      if (senseRef.current) {
        if (currentMode === 'thinking' && !reduced) {
          const children = senseRef.current.children
          for (let i = 0; i < children.length; i++) {
            const el = children[i] as SVGElement
            el.style.opacity = Math.sin(t * 17 + i * 1.6) > -0.15 ? '1' : '0.18'
          }
          senseRef.current.style.opacity = '1'
        } else {
          senseRef.current.style.opacity = currentMode === 'thinking' ? '0.9' : '0'
        }
      }

      // Speaking floating cyan & gold musical notes drifting upward from saxophone bell
      for (let i = 0; i < 4; i++) {
        const noteEl = notesRef.current[i]
        if (!noteEl) continue
        if (currentMode === 'speaking' && !reduced) {
          const phase = i * 0.55
          const cycle = (t * (0.65 + (i % 2) * 0.18) + phase) % 1.8
          const norm = cycle / 1.8
          const nx = 96 + norm * 34 + Math.sin(t * 4.2 + phase) * 5
          const ny = 102 - norm * 62
          const op = norm < 0.2 ? norm * 5 : Math.max(0, (1 - norm) * 1.25)
          const sc = 0.78 + norm * 0.35
          noteEl.setAttribute(
            'transform',
            `translate(${nx.toFixed(1)}, ${ny.toFixed(1)}) scale(${sc.toFixed(2)})`
          )
          noteEl.style.opacity = op.toFixed(2)
        } else {
          noteEl.style.opacity = '0'
        }
      }
    }

    animate()
    return () => cancelAnimationFrame(rafId)
  }, [])

  const isListening = mode === 'listening'
  const isSpeaking = mode === 'speaking'
  const isIdleOrThinking = !isListening && !isSpeaking
  const dims = size === 'preview' ? 'h-[154px] w-[134px]' : 'h-[178px] w-[150px]'

  return (
    <div
      title={title}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      className={`relative ${dims} select-none overflow-visible ${className}`}
    >
      {/* Continuous top anchor white silk web strand (zero gap during rappel drop) */}
      <svg
        viewBox="0 0 150 178"
        className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
        aria-hidden="true"
      >
        <line
          ref={webExtensionRef}
          x1="75"
          y1="-28"
          x2="75"
          y2="18"
          stroke="#F1F5F9"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.92"
        />
      </svg>

      {/* Physics-animated inverted realistic Spider-Man container pinned at top-center anchor */}
      <div
        ref={rigRef}
        style={{
          transformOrigin: '50% 0%',
          filter: `drop-shadow(0 6px 14px rgba(0, 0, 0, 0.55)) drop-shadow(0 0 10px ${accentHex}33)`
        }}
        className="relative h-full w-full will-change-transform pointer-events-none"
      >
        {/* Cross-fading cinema-grade transparent renders */}
        <img
          src={idleImg}
          alt="Spider-Man hanging upside down"
          draggable={false}
          className={`absolute inset-0 h-full w-full object-contain object-top transition-opacity duration-200 ${
            isIdleOrThinking ? 'opacity-100' : 'opacity-0'
          }`}
        />
        <img
          src={listeningImg}
          alt="Spider-Man listening with radio microphone"
          draggable={false}
          className={`absolute inset-0 h-full w-full object-contain object-top transition-opacity duration-200 ${
            isListening ? 'opacity-100' : 'opacity-0'
          }`}
        />
        <img
          src={speakingImg}
          alt="Spider-Man playing golden saxophone"
          draggable={false}
          className={`absolute inset-0 h-full w-full object-contain object-top transition-opacity duration-200 ${
            isSpeaking ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* Reactive SVG Overlay Props (mic waves, Spider-Sense bolts, floating jazz notes) */}
        <svg
          viewBox="0 0 150 178"
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          aria-hidden="true"
        >
          {/* Listening soundwave rings near chrome retro microphone */}
          <circle
            ref={micWave1Ref}
            cx="118"
            cy="128"
            r="11"
            fill="none"
            stroke="#22D3EE"
            strokeWidth="1.8"
            style={{ opacity: 0, filter: 'drop-shadow(0 0 4px #22D3EE)' }}
          />
          <circle
            ref={micWave2Ref}
            cx="118"
            cy="128"
            r="17"
            fill="none"
            stroke={accentHex}
            strokeWidth="1.3"
            style={{ opacity: 0, filter: `drop-shadow(0 0 4px ${accentHex})` }}
          />

          {/* Thinking Spider-Sense golden lightning bolts around inverted head */}
          <g
            ref={senseRef}
            style={{
              opacity: 0,
              filter: 'drop-shadow(0 0 5px rgba(250, 204, 21, 0.9))',
              transition: 'opacity 140ms ease'
            }}
          >
            <path
              d="M42 134 L34 140 L40 144 L31 151"
              fill="none"
              stroke="#FACC15"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M52 154 L46 162 L52 164 L45 172"
              fill="none"
              stroke="#FDE047"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M108 134 L116 140 L110 144 L119 151"
              fill="none"
              stroke="#FACC15"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M98 154 L104 162 L98 164 L105 172"
              fill="none"
              stroke="#FDE047"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          {/* Speaking floating musical notes drifting up from golden saxophone bell */}
          {[
            { color: '#22D3EE', double: false },
            { color: '#FACC15', double: true },
            { color: '#FB7185', double: false },
            { color: '#38BDF8', double: true }
          ].map((note, idx) => (
            <g
              key={idx}
              ref={(el) => {
                notesRef.current[idx] = el
              }}
              style={{ opacity: 0, filter: `drop-shadow(0 0 4px ${note.color})` }}
            >
              {note.double ? (
                <path
                  d="M0 10 L0 2 L8 0 L8 8 M-2 10 a2.5 2 0 1 0 2.5 -2 M6 8 a2.5 2 0 1 0 2.5 -2"
                  fill={note.color}
                  stroke={note.color}
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              ) : (
                <path
                  d="M0 10 L0 1 L6 3 M-2 10 a2.8 2.2 0 1 0 2.8 -2"
                  fill={note.color}
                  stroke={note.color}
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              )}
            </g>
          ))}
        </svg>
      </div>
    </div>
  )
}
