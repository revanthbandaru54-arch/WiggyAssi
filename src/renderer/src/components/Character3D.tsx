import React, { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { BaseArchetype } from '@shared/characters'
import { AegisMascot } from './AegisMascot'
import { DexterBot3D } from './DexterBot3D'
import { SpideyWebDrop3D } from './SpideyWebDrop3D'

export type CharacterAnimMode = 'idle' | 'listening' | 'thinking' | 'speaking'

interface Character3DProps {
  archetype: BaseArchetype
  accentHex?: string
  mode: CharacterAnimMode
  audioLevel?: number
  speakingLevel?: number
  reducedMotion?: boolean
  summonTrigger?: number
  size?: 'widget' | 'preview'
  onPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void
  onPointerMove?: (e: React.PointerEvent<HTMLDivElement>) => void
  onPointerUp?: (e: React.PointerEvent<HTMLDivElement>) => void
  onPointerCancel?: (e: React.PointerEvent<HTMLDivElement>) => void
  className?: string
  title?: string
}

const INTERNAL_W = 110
const INTERNAL_H = 120

function pixelTex(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.magFilter = THREE.NearestFilter
  tex.minFilter = THREE.NearestFilter
  tex.generateMipmaps = false
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createSpideyHeadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#EA2434'
  ctx.fillRect(0, 0, 64, 64)

  ctx.strokeStyle = '#2E0810'
  ctx.lineWidth = 1
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    ctx.beginPath()
    ctx.moveTo(32, 32)
    ctx.lineTo(Math.round(32 + Math.cos(a) * 44), Math.round(32 + Math.sin(a) * 44))
    ctx.stroke()
  }
  for (const r of [9, 18, 27, 36]) {
    ctx.beginPath()
    ctx.arc(32, 32, r, 0, Math.PI * 2)
    ctx.stroke()
  }
  return pixelTex(canvas)
}

function createSpideySuitTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#1D4ED8'
  ctx.fillRect(0, 0, 64, 64)
  ctx.fillStyle = '#EA2434'
  ctx.fillRect(18, 6, 28, 22)
  ctx.fillRect(22, 26, 20, 16)
  ctx.fillRect(0, 42, 64, 8)
  ctx.fillStyle = '#2E0810'
  ctx.fillRect(31, 6, 2, 36)
  ctx.fillRect(18, 16, 28, 1)
  ctx.fillRect(22, 32, 20, 1)
  ctx.fillRect(0, 45, 64, 2)
  // Chest spider emblem
  ctx.fillStyle = '#090B10'
  ctx.fillRect(30, 16, 4, 6)
  ctx.fillRect(31, 13, 2, 3)
  ctx.fillRect(26, 14, 4, 1)
  ctx.fillRect(34, 14, 4, 1)
  ctx.fillRect(25, 18, 5, 1)
  ctx.fillRect(34, 18, 5, 1)
  ctx.fillRect(26, 22, 4, 1)
  ctx.fillRect(34, 22, 4, 1)
  return pixelTex(canvas)
}

function createDoomMaskTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')!

  // Bright brushed Latverian steel
  ctx.fillStyle = '#CBD5E1'
  ctx.fillRect(0, 0, 64, 64)
  ctx.fillStyle = '#E2E8F0'
  ctx.fillRect(10, 6, 44, 26)
  ctx.fillStyle = '#94A3B8'
  ctx.fillRect(0, 42, 64, 22)

  // Center faceplate ridge & temple rivets
  ctx.fillStyle = '#475569'
  ctx.fillRect(31, 4, 2, 56)
  for (const ry of [10, 20, 48]) {
    ctx.fillStyle = '#1E293B'
    ctx.fillRect(8, ry, 3, 3)
    ctx.fillRect(53, ry, 3, 3)
  }

  // Dark recessed eye sockets
  ctx.fillStyle = '#070B12'
  ctx.fillRect(12, 20, 15, 9)
  ctx.fillRect(37, 20, 15, 9)

  // Vertical iron mouth grille vents
  ctx.fillStyle = '#0F172A'
  for (let vx = 18; vx <= 44; vx += 5) {
    ctx.fillRect(vx, 39, 3, 14)
  }

  return pixelTex(canvas)
}

function createMicGrilleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 16
  canvas.height = 16
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#CBD5E1'
  ctx.fillRect(0, 0, 16, 16)
  for (let y = 0; y < 16; y += 2) {
    for (let x = 0; x < 16; x += 2) {
      ctx.fillStyle = (x + y) % 4 === 0 ? '#F8FAFC' : '#64748B'
      ctx.fillRect(x, y, 1, 1)
    }
  }
  return pixelTex(canvas)
}

function createNoteTexture(color: string, doubleNote: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 16
  canvas.height = 16
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, 16, 16)
  ctx.fillStyle = color
  if (doubleNote) {
    ctx.fillRect(4, 3, 9, 2)
    ctx.fillRect(4, 3, 2, 9)
    ctx.fillRect(11, 3, 2, 9)
    ctx.fillRect(2, 10, 4, 3)
    ctx.fillRect(9, 10, 4, 3)
  } else {
    ctx.fillRect(7, 2, 2, 10)
    ctx.fillRect(9, 2, 4, 2)
    ctx.fillRect(11, 4, 2, 2)
    ctx.fillRect(4, 10, 5, 4)
  }
  return pixelTex(canvas)
}

function createNovaVisorTexture(
  expression: 'idle' | 'blink' | 'listening' | 'thinking' | 'speaking',
  accentHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 32
  canvas.height = 20
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = '#070B14'
  ctx.fillRect(0, 0, 32, 20)
  ctx.fillStyle = accentHex

  if (expression === 'blink') {
    ctx.fillRect(6, 10, 6, 2)
    ctx.fillRect(20, 10, 6, 2)
  } else if (expression === 'listening') {
    ctx.fillRect(6, 5, 6, 9)
    ctx.fillRect(20, 5, 6, 9)
    ctx.fillStyle = '#E0F2FE'
    ctx.fillRect(7, 6, 2, 2)
    ctx.fillRect(21, 6, 2, 2)
  } else if (expression === 'thinking') {
    ctx.fillRect(7, 9, 3, 3)
    ctx.fillRect(14, 9, 3, 3)
    ctx.fillRect(21, 9, 3, 3)
  } else if (expression === 'speaking') {
    ctx.fillRect(6, 7, 2, 2)
    ctx.fillRect(8, 5, 2, 2)
    ctx.fillRect(10, 7, 2, 2)

    ctx.fillRect(20, 7, 2, 2)
    ctx.fillRect(22, 5, 2, 2)
    ctx.fillRect(24, 7, 2, 2)

    ctx.fillRect(12, 13, 8, 2)
  } else {
    ctx.fillRect(7, 6, 5, 7)
    ctx.fillRect(20, 6, 5, 7)
    ctx.fillStyle = '#E0F2FE'
    ctx.fillRect(8, 7, 2, 2)
    ctx.fillRect(21, 7, 2, 2)
  }
  return pixelTex(canvas)
}

const RetroCharacter3D: React.FC<Character3DProps> = ({
  archetype,
  accentHex = '#38BDF8',
  mode,
  audioLevel = 0,
  speakingLevel = 0,
  reducedMotion = false,
  size = 'widget',
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  className = '',
  title
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null)
  const modeRef = useRef<CharacterAnimMode>(mode)
  const audioLevelRef = useRef(audioLevel)
  const speakingLevelRef = useRef(speakingLevel)
  const reducedMotionRef = useRef(reducedMotion)

  modeRef.current = mode
  audioLevelRef.current = audioLevel
  speakingLevelRef.current = speakingLevel
  reducedMotionRef.current = reducedMotion

  useEffect(() => {
    const container = mountRef.current
    if (!container) return

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(34, INTERNAL_W / INTERNAL_H, 0.1, 30)
    camera.position.set(0, 0.14, 4.75)
    camera.lookAt(0, 0.12, 0)

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: false,
        powerPreference: 'low-power'
      })
    } catch {
      return
    }

    renderer.setPixelRatio(1)
    renderer.setSize(INTERNAL_W, INTERNAL_H, false)
    renderer.setClearColor(0x000000, 0)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.NoToneMapping
    renderer.domElement.className = 'pixelated-canvas w-full h-full block pointer-events-none'

    const handleContextLost = (e: Event): void => {
      e.preventDefault()
    }
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false)

    container.innerHTML = ''
    container.appendChild(renderer.domElement)

    const accentColor = new THREE.Color(accentHex)
    const disposables: Array<{ dispose: () => void }> = []

    // Bright 4-light retro studio rig (eliminates PBR blackout without env map)
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.45)
    scene.add(ambientLight)
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x334155, 0.95)
    scene.add(hemi)
    const keyLight = new THREE.DirectionalLight(0xfffaf0, 1.35)
    keyLight.position.set(2.4, 3.6, 4.5)
    scene.add(keyLight)
    const rimLight = new THREE.DirectionalLight(accentColor, 0.85)
    rimLight.position.set(-2.8, 1.8, -1.8)
    scene.add(rimLight)
    const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.55)
    fillLight.position.set(0, -2.5, 3.2)
    scene.add(fillLight)

    let rafId = 0
    const startTime = performance.now()
    let lastTime = startTime
    const lerp = THREE.MathUtils.lerp

    let updateScene: (
      t: number,
      dt: number,
      currentMode: CharacterAnimMode,
      micLvl: number,
      spkLvl: number,
      reduced: boolean
    ) => void = () => {}

    if (archetype === 'spidey') {
      const headTex = createSpideyHeadTexture()
      const suitTex = createSpideySuitTexture()
      const micTex = createMicGrilleTexture()
      const noteTexCyan = createNoteTexture('#38BDF8', false)
      const noteTexGold = createNoteTexture('#FACC15', true)
      disposables.push(headTex, suitTex, micTex, noteTexCyan, noteTexGold)

      const redMat = new THREE.MeshPhongMaterial({
        color: 0xea2434,
        specular: 0xffcdd2,
        shininess: 35,
        flatShading: true
      })
      const blueMat = new THREE.MeshPhongMaterial({
        color: 0x2563eb,
        specular: 0x93c5fd,
        shininess: 30,
        flatShading: true
      })
      const headMat = new THREE.MeshPhongMaterial({
        map: headTex,
        specular: 0xffcdd2,
        shininess: 30,
        flatShading: true
      })
      const suitMat = new THREE.MeshPhongMaterial({
        map: suitTex,
        specular: 0x93c5fd,
        shininess: 28,
        flatShading: true
      })
      const shooterMat = new THREE.MeshPhongMaterial({
        color: 0xe2e8f0,
        specular: 0xffffff,
        shininess: 85,
        emissive: 0x1e293b,
        flatShading: true
      })
      const eyeBlackMat = new THREE.MeshBasicMaterial({ color: 0x0b0d14 })
      const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff })
      const webMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9 })
      const brassMat = new THREE.MeshPhongMaterial({
        color: 0xfacc15,
        emissive: 0x5c3a00,
        specular: 0xfffbeb,
        shininess: 95,
        flatShading: true
      })
      const darkMat = new THREE.MeshPhongMaterial({
        color: 0x1e293b,
        specular: 0x64748b,
        shininess: 40,
        flatShading: true
      })
      const chromeMat = new THREE.MeshPhongMaterial({
        color: 0xf1f5f9,
        specular: 0xffffff,
        shininess: 95,
        emissive: 0x1e293b,
        flatShading: true
      })
      const micGrilleMat = new THREE.MeshPhongMaterial({
        map: micTex,
        color: 0xf8fafc,
        specular: 0xffffff,
        shininess: 85,
        flatShading: true
      })
      const ledMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e })
      const waveMat1 = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide
      })
      const waveMat2 = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide
      })

      const heroGroup = new THREE.Group()
      heroGroup.position.set(0, -0.06, 0)
      scene.add(heroGroup)

      // Web strand ending cleanly inside Spidey's raised left mitten; retracts upward in speaking mode
      const webStrand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.016, 2.0, 6),
        webMat
      )
      webStrand.position.set(-0.61, 1.52, 0.05)
      heroGroup.add(webStrand)

      const torsoGroup = new THREE.Group()
      torsoGroup.position.set(0, -0.14, 0)
      heroGroup.add(torsoGroup)

      const torsoMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.22, 6, 10), suitMat)
      torsoMesh.rotation.y = -Math.PI / 2
      torsoMesh.position.set(0, 0.08, 0)
      torsoGroup.add(torsoMesh)

      const headPivot = new THREE.Group()
      headPivot.position.set(0, 0.42, 0.02)
      torsoGroup.add(headPivot)

      // Head sphere max front Z = 0.50 * 0.92 = 0.460
      const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 12), headMat)
      headMesh.rotation.y = -Math.PI / 2
      headMesh.scale.set(1.05, 0.95, 0.92)
      headMesh.position.set(0, 0.34, 0)
      headPivot.add(headMesh)

      // Sculpted almond eyes seated outside the head curvature (zero sphere clipping)
      const buildEye = (side: -1 | 1): THREE.Group => {
        const g = new THREE.Group()
        g.position.set(side * 0.21, 0.35, 0.455)
        g.rotation.set(-0.04, side * 0.34, side * -0.18)
        const rim = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), eyeBlackMat)
        rim.scale.set(1.08, 0.82, 0.24)
        g.add(rim)
        const lens = new THREE.Mesh(new THREE.SphereGeometry(0.132, 10, 8), eyeWhiteMat)
        lens.scale.set(1.0, 0.72, 0.22)
        lens.position.set(side * -0.008, 0.005, 0.028)
        g.add(lens)
        headPivot.add(g)
        return g
      }
      const leftEye = buildEye(-1)
      const rightEye = buildEye(1)

      // Spider-Sense lightning bolts framed cleanly below top viewport border
      const tingleGroup = new THREE.Group()
      tingleGroup.position.set(0, 0.78, 0.04)
      headPivot.add(tingleGroup)
      const boltMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      const boltGeo = new THREE.BoxGeometry(0.055, 0.19, 0.04)
      const bolts: THREE.Mesh[] = []
      for (const ang of [-0.9, -0.42, 0.42, 0.9]) {
        const bolt = new THREE.Mesh(boltGeo, boltMat)
        bolt.position.set(Math.sin(ang) * 0.52, Math.cos(ang) * 0.18, 0)
        bolt.rotation.z = -ang
        tingleGroup.add(bolt)
        bolts.push(bolt)
      }

      const buildArm = (side: -1 | 1): { shoulder: THREE.Group; forearm: THREE.Group } => {
        const shoulder = new THREE.Group()
        shoulder.position.set(side * 0.33, 0.24, 0)
        torsoGroup.add(shoulder)
        const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.15, 5, 8), redMat)
        upper.position.set(0, -0.14, 0)
        shoulder.add(upper)
        const forearm = new THREE.Group()
        forearm.position.set(0, -0.27, 0)
        shoulder.add(forearm)
        const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.14, 5, 8), redMat)
        lower.position.set(0, -0.12, 0)
        forearm.add(lower)
        const webShooter = new THREE.Mesh(
          new THREE.CylinderGeometry(0.104, 0.104, 0.06, 8),
          shooterMat
        )
        webShooter.position.set(0, -0.16, 0)
        forearm.add(webShooter)
        const mitten = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), redMat)
        mitten.position.set(0, -0.24, 0.02)
        forearm.add(mitten)
        return { shoulder, forearm }
      }
      const leftArm = buildArm(-1)
      const rightArm = buildArm(1)
      // Initialize left arm in raised web-gripping pose from frame 0
      leftArm.shoulder.rotation.set(-0.12, 0, -2.55)
      leftArm.forearm.rotation.x = 0.22

      const buildLeg = (side: -1 | 1): { thigh: THREE.Group; shin: THREE.Group } => {
        const thigh = new THREE.Group()
        thigh.position.set(side * 0.18, -0.2, 0.04)
        torsoGroup.add(thigh)
        const thighMesh = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.11, 0.15, 5, 8),
          blueMat
        )
        thighMesh.position.set(0, -0.14, 0)
        thigh.add(thighMesh)
        const shin = new THREE.Group()
        shin.position.set(0, -0.25, 0)
        thigh.add(shin)
        const shinMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.14, 5, 8), redMat)
        shinMesh.position.set(0, -0.12, 0)
        shin.add(shinMesh)
        const bootie = new THREE.Mesh(new THREE.SphereGeometry(0.125, 8, 6), redMat)
        bootie.scale.set(0.95, 0.78, 1.26)
        bootie.position.set(0, -0.23, 0.05)
        shin.add(bootie)
        return { thigh, shin }
      }
      const leftLeg = buildLeg(-1)
      const rightLeg = buildLeg(1)
      leftLeg.thigh.rotation.set(-0.92, 0, -0.3)
      leftLeg.shin.rotation.set(1.3, 0, 0)
      rightLeg.thigh.rotation.set(-0.62, 0, 0.28)
      rightLeg.shin.rotation.set(1.02, 0, 0)

      // Radio Mic angled in clear 3/4 silhouette when right arm extends in listening mode
      const radioMicGroup = new THREE.Group()
      radioMicGroup.position.set(0.04, -0.26, 0.06)
      radioMicGroup.rotation.set(1.35, 0, -0.32)
      rightArm.forearm.add(radioMicGroup)
      const micHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.054, 0.28, 7), darkMat)
      micHandle.position.set(0, 0.13, 0)
      radioMicGroup.add(micHandle)
      const micCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.06, 8), redMat)
      micCollar.position.set(0, 0.28, 0)
      radioMicGroup.add(micCollar)
      const micHead = new THREE.Mesh(new THREE.SphereGeometry(0.165, 10, 8), micGrilleMat)
      micHead.scale.set(1, 1.15, 1)
      micHead.position.set(0, 0.44, 0)
      radioMicGroup.add(micHead)
      const micLed = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 6), ledMat)
      micLed.position.set(0, 0.22, 0.07)
      radioMicGroup.add(micLed)
      const micAnt = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.24, 5), chromeMat)
      micAnt.position.set(0.09, 0.31, -0.02)
      micAnt.rotation.z = -0.28
      radioMicGroup.add(micAnt)
      const micAntTip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), redMat)
      micAntTip.position.set(0.13, 0.42, -0.02)
      radioMicGroup.add(micAntTip)
      const waveRing1 = new THREE.Mesh(new THREE.RingGeometry(0.19, 0.24, 12), waveMat1)
      waveRing1.position.set(0, 0.64, 0)
      waveRing1.rotation.x = Math.PI / 2
      radioMicGroup.add(waveRing1)
      const waveRing2 = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.33, 12), waveMat2)
      waveRing2.position.set(0, 0.76, 0)
      waveRing2.rotation.x = Math.PI / 2
      radioMicGroup.add(waveRing2)

      // Bold Gleaming Golden Saxophone
      const saxGroup = new THREE.Group()
      saxGroup.position.set(0.09, 0.08, 0.36)
      saxGroup.rotation.set(0.04, -0.18, -0.1)
      torsoGroup.add(saxGroup)
      const saxCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.08, 0.42, -0.12),
        new THREE.Vector3(0.0, 0.38, -0.01),
        new THREE.Vector3(0.05, 0.16, 0.05),
        new THREE.Vector3(0.09, -0.12, 0.07),
        new THREE.Vector3(0.18, -0.24, 0.08),
        new THREE.Vector3(0.29, -0.12, 0.1),
        new THREE.Vector3(0.34, 0.08, 0.11)
      ])
      saxGroup.add(new THREE.Mesh(new THREE.TubeGeometry(saxCurve, 20, 0.068, 8, false), brassMat))
      const saxMp = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.042, 0.12, 6), darkMat)
      saxMp.position.set(-0.1, 0.43, -0.14)
      saxMp.rotation.set(1.2, 0, 0.5)
      saxGroup.add(saxMp)
      const saxBell = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.075, 0.22, 10), brassMat)
      saxBell.position.set(0.36, 0.14, 0.12)
      saxBell.rotation.z = -0.22
      saxGroup.add(saxBell)
      const saxBellIn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.155, 0.06, 0.045, 10),
        darkMat
      )
      saxBellIn.position.set(0.38, 0.23, 0.12)
      saxBellIn.rotation.z = -0.22
      saxGroup.add(saxBellIn)
      for (let k = 0; k < 4; k++) {
        const keyDot = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), eyeWhiteMat)
        keyDot.position.set(0.05 + k * 0.01, 0.19 - k * 0.09, 0.125)
        saxGroup.add(keyDot)
      }

      const noteSprites: Array<{ sprite: THREE.Sprite; phase: number; speed: number }> = []
      for (let i = 0; i < 5; i++) {
        const mat = new THREE.SpriteMaterial({
          map: i % 2 === 0 ? noteTexCyan : noteTexGold,
          transparent: true,
          opacity: 0
        })
        const sprite = new THREE.Sprite(mat)
        sprite.scale.set(0.21, 0.21, 1)
        torsoGroup.add(sprite)
        noteSprites.push({ sprite, phase: i * 1.25, speed: 0.95 + (i % 3) * 0.25 })
      }

      let micScale = 0
      let saxScale = 0
      let tingleScale = 0
      let webScale = 1

      updateScene = (t, dt, currentMode, micLvl, spkLvl, reduced) => {
        const damp = (speed: number): number => 1 - Math.exp(-speed * dt)
        const groove = spkLvl * 0.65
        if (!reduced) {
          if (currentMode === 'speaking') {
            heroGroup.position.y = -0.06 + Math.sin(t * 5.4) * (0.04 + groove * 0.035)
            heroGroup.rotation.z = Math.sin(t * 2.7) * (0.065 + groove * 0.045)
            heroGroup.rotation.y = Math.sin(t * 2.0) * 0.11
          } else if (currentMode === 'listening') {
            heroGroup.position.y = -0.06 + Math.sin(t * 2.2) * 0.035
            heroGroup.rotation.z = Math.sin(t * 1.3) * 0.03
            heroGroup.rotation.y = lerp(heroGroup.rotation.y, -0.14, damp(6))
          } else {
            heroGroup.position.y = -0.06 + Math.sin(t * 1.9) * 0.04
            heroGroup.rotation.z = Math.sin(t * 1.1) * 0.03
            heroGroup.rotation.y = lerp(heroGroup.rotation.y, 0.05, damp(5))
          }
        } else {
          heroGroup.position.y = -0.06
        }

        const blinkCycle = t % 3.5
        const isBlinking = !reduced && blinkCycle > 3.36 && currentMode !== 'speaking'
        const targetEye = isBlinking
          ? [0.14, 0.14]
          : currentMode === 'speaking'
            ? [0.46, 0.46]
            : currentMode === 'thinking'
              ? [0.54, 1.06]
              : currentMode === 'listening'
                ? [1.08 + micLvl * 0.08, 1.08 + micLvl * 0.08]
                : [1.0, 1.0]
        leftEye.scale.y = lerp(leftEye.scale.y, targetEye[0], damp(16))
        rightEye.scale.y = lerp(rightEye.scale.y, targetEye[1], damp(16))

        let hX = 0.05
        let hY = 0
        let hZ = 0
        // Left arm reaches up to grip web strand cleanly inside raised mitten
        let lShX = -0.12
        let lShZ = -2.55
        let lFA = 0.22
        let rShX = -0.35
        let rShZ = 0.26
        let rFA = -0.55

        if (currentMode === 'listening') {
          hX = 0.1
          hY = -0.14
          hZ = -0.07
          lShX = -0.12
          lShZ = -2.55
          lFA = 0.22
          rShX = -0.82 - micLvl * 0.14
          rShZ = 0.52
          rFA = -0.35
        } else if (currentMode === 'speaking') {
          hX = -0.07 + (reduced ? 0 : Math.sin(t * 6.4) * 0.05)
          hY = -0.08
          hZ = reduced ? 0 : Math.sin(t * 3.2) * 0.065
          lShX = -0.95
          lShZ = 0.52
          lFA = -0.82
          rShX = -1.0
          rShZ = -0.36
          rFA = -0.82
        } else if (currentMode === 'thinking') {
          hX = 0.05
          hZ = 0.08
          lShX = -0.12
          lShZ = -2.55
          lFA = 0.22
          rShX = -0.82
          rFA = -1.3
        } else if (!reduced) {
          rShX = -0.82 + Math.sin(t * 3.0) * 0.11
          rShZ = 0.4 + Math.sin(t * 3.0) * 0.09
          rFA = -0.82
        }

        const jointAlpha = damp(10)
        headPivot.rotation.x = lerp(headPivot.rotation.x, hX, jointAlpha)
        headPivot.rotation.y = lerp(headPivot.rotation.y, hY, jointAlpha)
        headPivot.rotation.z = lerp(headPivot.rotation.z, hZ, jointAlpha)
        leftArm.shoulder.rotation.x = lerp(leftArm.shoulder.rotation.x, lShX, jointAlpha)
        leftArm.shoulder.rotation.z = lerp(leftArm.shoulder.rotation.z, lShZ, jointAlpha)
        leftArm.forearm.rotation.x = lerp(leftArm.forearm.rotation.x, lFA, jointAlpha)
        rightArm.shoulder.rotation.x = lerp(rightArm.shoulder.rotation.x, rShX, jointAlpha)
        rightArm.shoulder.rotation.z = lerp(rightArm.shoulder.rotation.z, rShZ, jointAlpha)
        rightArm.forearm.rotation.x = lerp(rightArm.forearm.rotation.x, rFA, jointAlpha)

        const propAlpha = damp(15)
        webScale = lerp(webScale, currentMode === 'speaking' ? 0 : 1, propAlpha)
        webStrand.visible = webScale > 0.03
        webStrand.scale.set(1, Math.max(0.001, webScale), 1)
        webStrand.position.y = 1.52 + (1 - webScale) * 1.15

        micScale = lerp(micScale, currentMode === 'listening' ? 1.32 : 0, propAlpha)
        radioMicGroup.visible = micScale > 0.03
        radioMicGroup.scale.setScalar(Math.max(0.001, micScale))
        if (radioMicGroup.visible) {
          const pulse = 1 + micLvl * 0.65 + (reduced ? 0 : Math.sin(t * 7) * 0.07)
          waveRing1.scale.setScalar(pulse)
          waveRing2.scale.setScalar(pulse * 1.18)
          waveMat1.opacity = 0.45 + micLvl * 0.55
          waveMat2.opacity = 0.25 + micLvl * 0.45
          ledMat.color.setHex(Math.sin(t * 8) > 0 ? 0xf43f5e : 0x38bdf8)
        }

        saxScale = lerp(saxScale, currentMode === 'speaking' ? 1.12 : 0, propAlpha)
        saxGroup.visible = saxScale > 0.03
        saxGroup.scale.setScalar(Math.max(0.001, saxScale * (1 + groove * 0.12)))
        if (saxGroup.visible && !reduced) {
          saxGroup.rotation.z = -0.1 + Math.sin(t * 6.4) * (0.055 + groove * 0.05)
        }

        for (const item of noteSprites) {
          if (currentMode === 'speaking' && !reduced) {
            const cycle = (t * (item.speed + groove * 0.5) + item.phase) % 2.1
            const norm = cycle / 2.1
            item.sprite.position.set(
              0.3 + norm * 0.5 + Math.sin(t * 4 + item.phase) * 0.06,
              0.24 + norm * 0.72,
              0.46
            )
            item.sprite.material.opacity = norm < 0.2 ? norm * 5 : (1 - norm) * 1.15
          } else {
            item.sprite.material.opacity = lerp(item.sprite.material.opacity, 0, 0.22)
          }
        }

        tingleScale = lerp(tingleScale, currentMode === 'thinking' ? 1 : 0, 0.22)
        tingleGroup.visible = tingleScale > 0.03
        tingleGroup.scale.setScalar(Math.max(0.001, tingleScale))
        if (tingleGroup.visible && !reduced) {
          bolts.forEach((b, idx) => {
            b.visible = Math.sin(t * 16 + idx * 1.7) > -0.2
          })
        }
      }
    } else if (archetype === 'doom') {
      // --- DR. DOOM: Armored Arcane Sovereign ---
      const maskTex = createDoomMaskTexture()
      disposables.push(maskTex)

      const sparkColor = accentColor.clone().lerp(new THREE.Color(0xffffff), 0.45)

      const cloakGreenMat = new THREE.MeshPhongMaterial({
        color: 0x16a34a,
        specular: 0x4ade80,
        shininess: 18,
        flatShading: true,
        side: THREE.DoubleSide
      })
      const deepCloakMat = new THREE.MeshPhongMaterial({
        color: 0x0f7640,
        specular: 0x22c55e,
        shininess: 14,
        flatShading: true,
        side: THREE.DoubleSide
      })
      const steelMat = new THREE.MeshPhongMaterial({
        color: 0xb8c7d9,
        specular: 0xf8fafc,
        shininess: 85,
        emissive: 0x162030,
        flatShading: true
      })
      const maskMat = new THREE.MeshPhongMaterial({
        map: maskTex,
        color: 0xe2e8f0,
        specular: 0xffffff,
        shininess: 90,
        emissive: 0x101824,
        flatShading: true
      })
      const goldMat = new THREE.MeshPhongMaterial({
        color: 0xfbbf24,
        specular: 0xfffbeb,
        shininess: 90,
        emissive: 0x3b2200,
        flatShading: true
      })
      const hoodShadowMat = new THREE.MeshBasicMaterial({ color: 0x05100c })
      const eyeGlowMat = new THREE.MeshBasicMaterial({ color: accentColor })
      const arcaneMat = new THREE.MeshBasicMaterial({
        color: accentColor,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide
      })
      const sparkMat = new THREE.MeshBasicMaterial({ color: sparkColor })

      const doomRoot = new THREE.Group()
      scene.add(doomRoot)

      // Double-sided open-front cloak mantle behind Doom's shoulders
      const capeMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.72, 1.12, 10, 1, true, Math.PI * 0.42, Math.PI * 1.16),
        deepCloakMat
      )
      capeMesh.position.set(0, -0.22, -0.14)
      capeMesh.rotation.x = 0.1
      doomRoot.add(capeMesh)

      const torsoGroup = new THREE.Group()
      torsoGroup.position.set(0, -0.14, 0)
      doomRoot.add(torsoGroup)

      // Armored chestplate + emerald tunic skirt + belt buckle
      const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.27, 0.54, 8), steelMat)
      chest.position.set(0, 0.12, 0)
      torsoGroup.add(chest)

      const tunic = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.4, 8), cloakGreenMat)
      tunic.position.set(0, -0.28, 0)
      torsoGroup.add(tunic)

      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.52), cloakGreenMat)
      belt.position.set(0, -0.12, 0)
      torsoGroup.add(belt)
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.06), goldMat)
      buckle.position.set(0, -0.12, 0.27)
      torsoGroup.add(buckle)

      // Twin golden cloak clasps & steel pauldrons
      for (const side of [-1, 1]) {
        const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 6), goldMat)
        clasp.rotation.x = Math.PI / 2
        clasp.position.set(side * 0.25, 0.32, 0.25)
        torsoGroup.add(clasp)

        const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), steelMat)
        pauldron.scale.set(1.25, 0.85, 1.05)
        pauldron.position.set(side * 0.4, 0.32, 0)
        torsoGroup.add(pauldron)

        // Armored greaves & boots
        const greave = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.12, 0.26, 7),
          steelMat
        )
        greave.position.set(side * 0.16, -0.54, 0)
        torsoGroup.add(greave)

        const boot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.24), steelMat)
        boot.position.set(side * 0.16, -0.66, 0.04)
        torsoGroup.add(boot)
      }

      // Open-Front Hooded Cowl + Unobstructed Riveted Iron Faceplate
      const headPivot = new THREE.Group()
      headPivot.position.set(0, 0.46, 0.02)
      torsoGroup.add(headPivot)

      const hoodBack = new THREE.Mesh(
        new THREE.SphereGeometry(0.52, 12, 10, Math.PI * 0.88, Math.PI * 1.24),
        cloakGreenMat
      )
      hoodBack.scale.set(1.04, 1.08, 0.96)
      hoodBack.position.set(0, 0.32, -0.04)
      headPivot.add(hoodBack)

      const hoodRim = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.095, 7, 14), cloakGreenMat)
      hoodRim.scale.set(0.94, 1.08, 0.85)
      hoodRim.position.set(0, 0.32, 0.17)
      headPivot.add(hoodRim)

      const hoodPeak = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.3, 6), cloakGreenMat)
      hoodPeak.position.set(0, 0.72, -0.14)
      hoodPeak.rotation.x = -0.45
      headPivot.add(hoodPeak)

      const hoodShadow = new THREE.Mesh(new THREE.CircleGeometry(0.39, 12), hoodShadowMat)
      hoodShadow.position.set(0, 0.32, 0.11)
      headPivot.add(hoodShadow)

      const faceplate = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.52, 0.24), [
        steelMat,
        steelMat,
        steelMat,
        steelMat,
        maskMat,
        steelMat
      ])
      faceplate.position.set(0, 0.31, 0.23)
      headPivot.add(faceplate)

      const browRidge = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.065, 0.06), steelMat)
      browRidge.position.set(0, 0.44, 0.34)
      headPivot.add(browRidge)

      const leftEye = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.048, 0.04), eyeGlowMat)
      leftEye.position.set(-0.105, 0.365, 0.37)
      leftEye.rotation.z = -0.16
      headPivot.add(leftEye)

      const rightEye = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.048, 0.04), eyeGlowMat)
      rightEye.position.set(0.105, 0.365, 0.37)
      rightEye.rotation.z = 0.16
      headPivot.add(rightEye)

      // Armored Arms & Gauntlets
      const buildDoomArm = (side: -1 | 1): { shoulder: THREE.Group; forearm: THREE.Group } => {
        const shoulder = new THREE.Group()
        shoulder.position.set(side * 0.42, 0.26, 0)
        torsoGroup.add(shoulder)
        const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.28, 7), steelMat)
        upper.position.set(0, -0.14, 0)
        shoulder.add(upper)
        const forearm = new THREE.Group()
        forearm.position.set(0, -0.28, 0)
        shoulder.add(forearm)
        const gauntlet = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.28, 7), steelMat)
        gauntlet.position.set(0, -0.13, 0)
        forearm.add(gauntlet)
        const fist = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.15, 0.17), steelMat)
        fist.position.set(0, -0.28, 0.02)
        forearm.add(fist)
        return { shoulder, forearm }
      }
      const leftArm = buildDoomArm(-1)
      const rightArm = buildDoomArm(1)

      // Prop 1: Arcane Scrying Orb (listening mode)
      const scryOrbGroup = new THREE.Group()
      scryOrbGroup.position.set(0, -0.38, 0.14)
      rightArm.forearm.add(scryOrbGroup)
      scryOrbGroup.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 1), arcaneMat))
      const scryRing = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.02, 6, 14), sparkMat)
      scryOrbGroup.add(scryRing)

      // Prop 2: Spinning Runic Halo (thinking mode)
      const runeHalo = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.028, 6, 16), arcaneMat)
      runeHalo.position.set(0, 0.34, -0.18)
      headPivot.add(runeHalo)

      // Prop 3: Dual-Gauntlet Arcane Lightning Bolts (speaking mode)
      const magicGroup = new THREE.Group()
      torsoGroup.add(magicGroup)
      const bolts: THREE.Mesh[] = []
      for (let i = 0; i < 6; i++) {
        const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.05), sparkMat)
        const side = i % 2 === 0 ? -1 : 1
        bolt.position.set(side * (0.54 + (i % 3) * 0.09), 0.16 + ((i % 3) - 1) * 0.12, 0.38)
        magicGroup.add(bolt)
        bolts.push(bolt)
      }

      let scryScale = 0
      let haloScale = 0
      let magicScale = 0

      updateScene = (t, dt, currentMode, micLvl, spkLvl, reduced) => {
        const damp = (speed: number): number => 1 - Math.exp(-speed * dt)
        if (!reduced) {
          doomRoot.position.y = Math.sin(t * 1.8) * 0.04
          const speakBillow = currentMode === 'speaking' ? spkLvl * 0.12 : 0
          capeMesh.rotation.x = 0.1 + Math.sin(t * 2.5) * 0.05 + speakBillow
        }

        // Visor eyes flare brightly while speaking
        const eyeBright = currentMode === 'speaking' ? 1.45 + spkLvl * 0.5 : 1.0
        leftEye.scale.set(1, eyeBright, 1)
        rightEye.scale.set(1, eyeBright, 1)

        let lShX = -0.25
        let lShZ = -0.15
        let lFA = -0.45
        let rShX = -0.25
        let rShZ = 0.15
        let rFA = -0.45

        if (currentMode === 'listening') {
          rShX = -1.32 - micLvl * 0.14
          rShZ = 0.12
          rFA = -0.25
          lShX = -0.15
        } else if (currentMode === 'speaking') {
          const surge = reduced ? 0 : Math.sin(t * 6) * 0.12 + spkLvl * 0.24
          lShX = -1.22 - surge
          lShZ = -0.4
          lFA = -0.35
          rShX = -1.22 - surge
          rShZ = 0.4
          rFA = -0.35
        } else if (currentMode === 'thinking') {
          rShX = -0.85
          rFA = -1.3
          lShX = -0.4
          lFA = -0.8
        }

        const doomAlpha = damp(10)
        const doomPropAlpha = damp(14)
        leftArm.shoulder.rotation.x = lerp(leftArm.shoulder.rotation.x, lShX, doomAlpha)
        leftArm.shoulder.rotation.z = lerp(leftArm.shoulder.rotation.z, lShZ, doomAlpha)
        leftArm.forearm.rotation.x = lerp(leftArm.forearm.rotation.x, lFA, doomAlpha)
        rightArm.shoulder.rotation.x = lerp(rightArm.shoulder.rotation.x, rShX, doomAlpha)
        rightArm.shoulder.rotation.z = lerp(rightArm.shoulder.rotation.z, rShZ, doomAlpha)
        rightArm.forearm.rotation.x = lerp(rightArm.forearm.rotation.x, rFA, doomAlpha)

        scryScale = lerp(scryScale, currentMode === 'listening' ? 1 : 0, doomPropAlpha)
        scryOrbGroup.visible = scryScale > 0.03
        scryOrbGroup.scale.setScalar(Math.max(0.001, scryScale * (1 + micLvl * 0.45)))
        if (scryOrbGroup.visible && !reduced) {
          scryRing.rotation.x = t * 2.5
          scryRing.rotation.y = t * 3.1
        }

        haloScale = lerp(haloScale, currentMode === 'thinking' ? 1 : 0, doomPropAlpha)
        runeHalo.visible = haloScale > 0.03
        runeHalo.scale.setScalar(Math.max(0.001, haloScale))
        if (runeHalo.visible && !reduced) {
          runeHalo.rotation.z = t * 1.8
        }

        magicScale = lerp(magicScale, currentMode === 'speaking' ? 1 : 0, doomPropAlpha)
        magicGroup.visible = magicScale > 0.03
        bolts.forEach((b, idx) => {
          const side = idx % 2 === 0 ? -1 : 1
          const baseY = 0.16 + ((idx % 3) - 1) * 0.12
          const yOffset = reduced
            ? 0
            : Math.sin(t * 14 + idx * 1.9) * (0.22 + spkLvl * 0.25)
          b.position.set(side * (0.54 + (idx % 3) * 0.09), baseY + yOffset, 0.38)
          b.rotation.z = reduced ? side * 0.25 : Math.sin(t * 18 + idx) * 0.7
          b.scale.setScalar(0.75 + spkLvl * 0.7)
        })
      }
    } else if (archetype === 'jarvis') {
      // --- J.A.R.V.I.S. CORE: Holographic Gyroscopic Tactical AI ---
      const innerCoreColor = accentColor.clone().lerp(new THREE.Color(0xffffff), 0.72)
      const innerCoreMat = new THREE.MeshBasicMaterial({ color: innerCoreColor })
      const coreMat = new THREE.MeshPhongMaterial({
        color: accentColor,
        emissive: accentColor,
        emissiveIntensity: 0.45,
        specular: 0xffffff,
        shininess: 90,
        transparent: true,
        opacity: 0.85,
        flatShading: true
      })
      const coreWireMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        wireframe: true,
        transparent: true,
        opacity: 0.45
      })
      const ringMat = new THREE.MeshPhongMaterial({
        color: 0xe0f2fe,
        specular: 0xffffff,
        shininess: 95,
        emissive: 0x1e3a5f,
        flatShading: true
      })
      const holoRingMat = new THREE.MeshBasicMaterial({
        color: accentColor,
        transparent: true,
        opacity: 0.75
      })
      const nodeMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc })

      const root = new THREE.Group()
      root.position.set(0, 0.1, 0)
      scene.add(root)

      const coreGroup = new THREE.Group()
      root.add(coreGroup)
      coreGroup.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), innerCoreMat))
      coreGroup.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 1), coreMat))
      coreGroup.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.41, 1), coreWireMat))

      const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.04, 6, 20), ringMat)
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.032, 6, 22), holoRingMat)
      const ring3 = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.024, 6, 24), holoRingMat)
      root.add(ring1, ring2, ring3)

      const nodes: THREE.Mesh[] = []
      for (let i = 0; i < 8; i++) {
        const n = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.075), nodeMat)
        const ang = (i / 8) * Math.PI * 2
        n.position.set(Math.cos(ang) * 0.92, Math.sin(ang) * 0.92, 0)
        ring3.add(n)
        nodes.push(n)
      }

      updateScene = (t, _dt, currentMode, micLvl, spkLvl, reduced) => {
        const pulse =
          currentMode === 'speaking'
            ? 1 + spkLvl * 0.35
            : currentMode === 'listening'
              ? 1 + micLvl * 0.28
              : 1 + (reduced ? 0 : Math.sin(t * 2.5) * 0.05)

        coreGroup.scale.setScalar(pulse)
        if (!reduced) {
          const speed = currentMode === 'thinking' ? 2.6 : currentMode === 'speaking' ? 1.8 : 0.85
          coreGroup.rotation.y = t * speed
          coreGroup.rotation.x = t * speed * 0.5
          ring1.rotation.x = t * speed * 0.9
          ring1.rotation.y = t * speed * 0.7
          ring2.rotation.y = -t * speed * 1.1
          ring2.rotation.z = t * speed * 0.6
          ring3.rotation.z = t * speed * 0.5
          ring3.rotation.x = currentMode === 'listening' ? 0.45 : Math.sin(t * 0.8) * 0.4
          root.position.y = 0.1 + Math.sin(t * 1.9) * 0.045
        }
        ring2.scale.setScalar(1 + (currentMode === 'speaking' ? spkLvl * 0.16 : micLvl * 0.14))
        const targetColor = currentMode === 'thinking' ? 0xfacc15 : accentColor.getHex()
        coreMat.color.setHex(targetColor)
        coreMat.emissive.setHex(targetColor)
      }
    } else {
      // --- NOVA: Cute Cyber-Valkyrie Droid ---
      const texIdle = createNovaVisorTexture('idle', accentHex)
      const texBlink = createNovaVisorTexture('blink', accentHex)
      const texListen = createNovaVisorTexture('listening', accentHex)
      const texThink = createNovaVisorTexture('thinking', accentHex)
      const texSpeak = createNovaVisorTexture('speaking', accentHex)
      disposables.push(texIdle, texBlink, texListen, texThink, texSpeak)

      const whiteMat = new THREE.MeshPhongMaterial({
        color: 0xf1f5f9,
        specular: 0xffffff,
        shininess: 65,
        emissive: 0x0f172a,
        flatShading: true
      })
      const slateMat = new THREE.MeshPhongMaterial({
        color: 0x475569,
        specular: 0xcbd5e1,
        shininess: 60,
        flatShading: true
      })
      const bezelMat = new THREE.MeshBasicMaterial({ color: 0x070b14 })
      const visorMat = new THREE.MeshBasicMaterial({ map: texIdle })
      const cyanGlowMat = new THREE.MeshBasicMaterial({ color: accentColor })
      const holoOrbMat = new THREE.MeshBasicMaterial({
        color: accentColor,
        transparent: true,
        opacity: 0.78
      })

      const root = new THREE.Group()
      scene.add(root)

      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.24, 6, 10), whiteMat)
      body.position.set(0, -0.22, 0)
      root.add(body)

      const chestCore = new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 6), cyanGlowMat)
      chestCore.position.set(0, -0.15, 0.27)
      root.add(chestCore)

      const hoverRing = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.026, 6, 16), cyanGlowMat)
      hoverRing.position.set(0, -0.58, 0)
      hoverRing.rotation.x = Math.PI / 2
      root.add(hoverRing)

      const headPivot = new THREE.Group()
      headPivot.position.set(0, 0.34, 0)
      root.add(headPivot)

      // Rounded helmet shell + top dome cap (front Z = 0.33)
      const headShell = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.6, 0.66), whiteMat)
      headShell.position.set(0, 0.16, 0)
      headPivot.add(headShell)

      const helmetCap = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 8), whiteMat)
      helmetCap.scale.set(1.02, 0.34, 0.8)
      helmetCap.position.set(0, 0.44, 0)
      headPivot.add(helmetCap)

      // Recessed dark bezel + forward-offset visor plane (zero Z-fighting)
      const visorBezel = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.48, 0.06), bezelMat)
      visorBezel.position.set(0, 0.16, 0.325)
      headPivot.add(visorBezel)

      const visor = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.42), visorMat)
      visor.position.set(0, 0.16, 0.368)
      headPivot.add(visor)

      // Cute twin glowing antennae ears
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.24, 6), slateMat)
        ear.position.set(side * 0.48, 0.36, 0)
        ear.rotation.z = side * -0.25
        headPivot.add(ear)
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.062, 6, 6), cyanGlowMat)
        tip.position.set(side * 0.52, 0.5, 0)
        headPivot.add(tip)
      }

      // Floating hover arms
      const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.2, 5, 8), whiteMat)
      leftArm.position.set(-0.46, -0.18, 0.08)
      root.add(leftArm)

      const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.2, 5, 8), whiteMat)
      rightArm.position.set(0.46, -0.18, 0.08)
      root.add(rightArm)

      // Holographic audio orb (listening/speaking) framed inside canvas
      const holoOrb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), holoOrbMat)
      holoOrb.position.set(0.52, 0.02, 0.32)
      root.add(holoOrb)

      let orbScale = 0
      updateScene = (t, dt, currentMode, micLvl, spkLvl, reduced) => {
        const damp = (speed: number): number => 1 - Math.exp(-speed * dt)
        const blink = !reduced && t % 3.6 > 3.44 && currentMode === 'idle'
        const targetTex =
          currentMode === 'listening'
            ? texListen
            : currentMode === 'thinking'
              ? texThink
              : currentMode === 'speaking'
                ? texSpeak
                : blink
                  ? texBlink
                  : texIdle

        if (visorMat.map !== targetTex) {
          visorMat.map = targetTex
          visorMat.needsUpdate = true
        }

        const targetHeadZ =
          currentMode === 'listening'
            ? -0.09
            : currentMode === 'speaking' && !reduced
              ? Math.sin(t * 4) * 0.06
              : 0
        const targetLArmY = -0.18 + (reduced ? 0 : Math.sin(t * 3) * 0.04)
        const targetRArmY =
          currentMode === 'listening' || currentMode === 'speaking'
            ? -0.06
            : -0.18 - (reduced ? 0 : Math.sin(t * 3) * 0.04)
        const targetRArmX = currentMode === 'listening' ? -0.9 : 0

        const novaAlpha = damp(12)
        headPivot.rotation.z = lerp(headPivot.rotation.z, targetHeadZ, novaAlpha)
        leftArm.position.y = lerp(leftArm.position.y, targetLArmY, novaAlpha)
        rightArm.position.y = lerp(rightArm.position.y, targetRArmY, novaAlpha)
        rightArm.rotation.x = lerp(rightArm.rotation.x, targetRArmX, novaAlpha)

        if (!reduced) {
          root.position.y =
            currentMode === 'speaking'
              ? Math.abs(Math.sin(t * 6)) * (0.055 + spkLvl * 0.055)
              : Math.sin(t * 2.1) * 0.045
          hoverRing.scale.setScalar(0.95 + Math.sin(t * 4.5) * 0.08)
        }

        const showOrb = currentMode === 'listening' || currentMode === 'speaking'
        orbScale = lerp(orbScale, showOrb ? 1 : 0, damp(15))
        holoOrb.visible = orbScale > 0.03
        const lvl = currentMode === 'listening' ? micLvl : spkLvl
        holoOrb.scale.setScalar(Math.max(0.001, orbScale * (1 + lvl * 0.55)))
        if (holoOrb.visible && !reduced) {
          holoOrb.rotation.y = t * 3.0
        }
      }
    }

    const animate = (): void => {
      rafId = requestAnimationFrame(animate)
      const now = performance.now()
      const dt = Math.min(0.1, Math.max(0.001, (now - lastTime) * 0.001))
      lastTime = now
      const t = (now - startTime) * 0.001
      updateScene(
        t,
        dt,
        modeRef.current,
        audioLevelRef.current,
        speakingLevelRef.current,
        reducedMotionRef.current
      )
      renderer.render(scene, camera)
    }

    animate()

    return () => {
      cancelAnimationFrame(rafId)
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost)

      const geoSet = new Set<THREE.BufferGeometry>()
      const matSet = new Set<THREE.Material>()
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
          if (obj.geometry) geoSet.add(obj.geometry)
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => matSet.add(m))
          } else if (obj.material) {
            matSet.add(obj.material)
          }
        }
      })
      geoSet.forEach((g) => g.dispose())
      matSet.forEach((m) => m.dispose())
      disposables.forEach((d) => d.dispose())
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [archetype, accentHex])

  const dims = size === 'preview' ? 'h-[132px] w-[124px]' : 'h-[116px] w-[108px]'

  return (
    <div
      ref={mountRef}
      title={title}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      className={`relative ${dims} select-none ${className}`}
    />
  )
}

export const Character3D: React.FC<Character3DProps> = (props) => {
  if (props.archetype === 'spidey-drop') {
    return (
      <SpideyWebDrop3D
        mode={props.mode}
        audioLevel={props.audioLevel}
        speakingLevel={props.speakingLevel}
        reducedMotion={props.reducedMotion}
        accentHex={props.accentHex}
        summonTrigger={props.summonTrigger}
        size={props.size}
        onPointerDown={props.onPointerDown}
        onPointerMove={props.onPointerMove}
        onPointerUp={props.onPointerUp}
        onPointerCancel={props.onPointerCancel}
        className={props.className}
        title={props.title}
      />
    )
  }

  if (props.archetype === 'dexter') {
    return (
      <DexterBot3D
        mode={props.mode}
        audioLevel={props.audioLevel}
        speakingLevel={props.speakingLevel}
        reducedMotion={props.reducedMotion}
        accentHex={props.accentHex}
        summonTrigger={props.summonTrigger}
        size={props.size}
        onPointerDown={props.onPointerDown}
        onPointerMove={props.onPointerMove}
        onPointerUp={props.onPointerUp}
        onPointerCancel={props.onPointerCancel}
        className={props.className}
        title={props.title}
      />
    )
  }

  if (props.archetype === 'aegis') {
    return (
      <AegisMascot
        state={props.mode}
        audioLevel={props.audioLevel}
        speakingLevel={props.speakingLevel}
        reducedMotion={props.reducedMotion}
        accentHex={props.accentHex}
        size={props.size}
        onPointerDown={props.onPointerDown}
        onPointerMove={props.onPointerMove}
        onPointerUp={props.onPointerUp}
        onPointerCancel={props.onPointerCancel}
        className={props.className}
        title={props.title}
      />
    )
  }

  return <RetroCharacter3D {...props} />
}
