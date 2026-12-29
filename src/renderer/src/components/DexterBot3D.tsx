import React, { useEffect, useRef } from 'react'
import * as THREE from 'three'
import type { CharacterAnimMode } from './Character3D'

export interface DexterBot3DProps {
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

function buildStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()
  const envScene = new THREE.Scene()
  envScene.background = new THREE.Color(0x131720)

  const geo = new THREE.PlaneGeometry(6, 4)
  const top = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide })
  )
  top.position.set(0, 4.2, 1.2)
  top.rotation.x = Math.PI / 2

  const cyan = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ color: 0x67e8f9, side: THREE.DoubleSide })
  )
  cyan.position.set(-4.5, 1.2, 1.5)
  cyan.rotation.y = Math.PI / 2

  const warm = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ color: 0xfed7aa, side: THREE.DoubleSide })
  )
  warm.position.set(4.5, 0.8, 0.6)
  warm.rotation.y = -Math.PI / 2

  envScene.add(top, cyan, warm)
  const envRT = pmrem.fromScene(envScene, 0.04)

  geo.dispose()
  ;(top.material as THREE.Material).dispose()
  ;(cyan.material as THREE.Material).dispose()
  ;(warm.material as THREE.Material).dispose()
  pmrem.dispose()

  return envRT
}

function drawDexterVisor(
  ctx: CanvasRenderingContext2D,
  mode: CharacterAnimMode,
  t: number,
  level: number,
  accentHex: string,
  blink: boolean
): void {
  const w = ctx.canvas.width
  const h = ctx.canvas.height

  // Deep glass screen background
  ctx.fillStyle = '#061218'
  ctx.fillRect(0, 0, w, h)

  // Subtle horizontal scanlines
  ctx.fillStyle = 'rgba(34, 211, 238, 0.08)'
  for (let y = 0; y < h; y += 4) {
    ctx.fillRect(0, y, w, 1)
  }

  // Outer soft glow frame
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)'
  ctx.lineWidth = 3
  ctx.strokeRect(4, 4, w - 8, h - 8)

  ctx.fillStyle = accentHex
  ctx.shadowColor = accentHex
  ctx.shadowBlur = 10

  if (mode === 'thinking') {
    const activeIdx = Math.floor(t * 5) % 4
    for (let i = 0; i < 4; i++) {
      ctx.globalAlpha = i === activeIdx ? 1 : 0.28
      ctx.fillStyle = i === activeIdx ? '#FBBF24' : accentHex
      ctx.beginPath()
      ctx.roundRect(22 + i * 24, 24, 14, 16, 4)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  } else if (mode === 'speaking') {
    // Live animated acoustic equalizer bars across visor
    const barCount = 7
    const barW = 10
    const gap = 5
    const startX = (w - (barCount * barW + (barCount - 1) * gap)) / 2
    for (let i = 0; i < barCount; i++) {
      const wave = 0.4 + 0.6 * Math.abs(Math.sin(t * 11 + i * 0.9))
      const bh = Math.max(8, Math.min(h - 14, (12 + level * 34) * wave + 8))
      ctx.beginPath()
      ctx.roundRect(startX + i * (barW + gap), (h - bh) / 2, barW, bh, 4)
      ctx.fill()
    }
  } else if (blink) {
    ctx.beginPath()
    ctx.roundRect(22, 29, 30, 6, 3)
    ctx.roundRect(w - 52, 29, 30, 6, 3)
    ctx.fill()
  } else if (mode === 'listening') {
    // Wide attentive glowing optics + audio level ring
    const expand = Math.min(10, level * 14)
    ctx.beginPath()
    ctx.roundRect(20, 14 - expand * 0.3, 32, 34 + expand * 0.5, 10)
    ctx.roundRect(w - 52, 14 - expand * 0.3, 32, 34 + expand * 0.5, 10)
    ctx.fill()

    // Crisp bright center glints
    ctx.shadowBlur = 0
    ctx.fillStyle = '#ECFEFF'
    ctx.beginPath()
    ctx.arc(31, 24, 4.5, 0, Math.PI * 2)
    ctx.arc(w - 41, 24, 4.5, 0, Math.PI * 2)
    ctx.fill()
  } else {
    // Idle friendly mecha eyes
    ctx.beginPath()
    ctx.roundRect(24, 17, 28, 30, 9)
    ctx.roundRect(w - 52, 17, 28, 30, 9)
    ctx.fill()

    ctx.shadowBlur = 0
    ctx.fillStyle = '#ECFEFF'
    ctx.beginPath()
    ctx.arc(33, 25, 3.8, 0, Math.PI * 2)
    ctx.arc(w - 43, 25, 3.8, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.shadowBlur = 0
}

function createSparkTexture(color: string): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const ctx = c.getContext('2d')!
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 28)
  grad.addColorStop(0, '#FFFFFF')
  grad.addColorStop(0.35, color)
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 64, 64)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export const DexterBot3D: React.FC<DexterBot3DProps> = ({
  mode,
  audioLevel = 0,
  speakingLevel = 0,
  reducedMotion = false,
  accentHex = '#22D3EE',
  summonTrigger = 0,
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
  const summonClockRef = useRef<number>(summonTrigger > 0 ? 0 : 10)
  const prevSummonRef = useRef<number>(summonTrigger)

  modeRef.current = mode
  audioLevelRef.current = audioLevel
  speakingLevelRef.current = speakingLevel
  reducedMotionRef.current = reducedMotion

  if (summonTrigger !== prevSummonRef.current) {
    prevSummonRef.current = summonTrigger
    summonClockRef.current = 0
  }

  useEffect(() => {
    const container = mountRef.current
    if (!container) return

    const width = container.clientWidth || (size === 'preview' ? 136 : 128)
    const height = container.clientHeight || (size === 'preview' ? 136 : 128)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 30)
    camera.position.set(0.18, 0.14, 4.9)
    camera.lookAt(0, -0.02, 0)

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance'
      })
    } catch {
      return
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height, false)
    renderer.setClearColor(0x000000, 0)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.08
    renderer.domElement.className = 'w-full h-full block pointer-events-none'

    const onContextLost = (e: Event): void => e.preventDefault()
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false)

    container.innerHTML = ''
    container.appendChild(renderer.domElement)

    const envRT = buildStudioEnvironment(renderer)
    scene.environment = envRT.texture

    const accentColor = new THREE.Color(accentHex || '#22D3EE')
    const amberColor = new THREE.Color(0xfb923c)

    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 0.9)
    const key = new THREE.DirectionalLight(0xfffaf0, 1.45)
    key.position.set(2.8, 3.6, 4.2)
    const rim = new THREE.DirectionalLight(accentColor, 1.0)
    rim.position.set(-2.6, 1.4, -2.0)
    const under = new THREE.DirectionalLight(0x38bdf8, 0.55)
    under.position.set(0, -2.5, 2.2)
    scene.add(hemi, key, rim, under)

    // Dynamic glowing cyan visor canvas
    const visorCanvas = document.createElement('canvas')
    visorCanvas.width = 128
    visorCanvas.height = 64
    const visorCtx = visorCanvas.getContext('2d')!
    drawDexterVisor(visorCtx, 'idle', 0, 0, accentHex || '#22D3EE', false)
    const visorTex = new THREE.CanvasTexture(visorCanvas)
    visorTex.colorSpace = THREE.SRGBColorSpace

    const sparkCyanTex = createSparkTexture('#22D3EE')
    const sparkGoldTex = createSparkTexture('#FBBF24')

    // Mecha PBR Materials (pearl-white armor, gunmetal chassis, amber LED accents, cyan optics)
    const armorMat = new THREE.MeshPhysicalMaterial({
      color: 0xf1f5f9,
      roughness: 0.28,
      metalness: 0.12,
      clearcoat: 0.35,
      clearcoatRoughness: 0.24
    })
    const gunmetalMat = new THREE.MeshPhysicalMaterial({
      color: 0x27303f,
      roughness: 0.42,
      metalness: 0.58,
      clearcoat: 0.15
    })
    const darkGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x061018,
      roughness: 0.1,
      metalness: 0.2,
      clearcoat: 0.92
    })
    const visorMat = new THREE.MeshBasicMaterial({ map: visorTex })
    const amberLedMat = new THREE.MeshStandardMaterial({
      color: amberColor,
      emissive: amberColor,
      emissiveIntensity: 1.5,
      roughness: 0.2
    })
    const cyanGlowMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 1.35,
      roughness: 0.15
    })
    const thrusterMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85
    })
    const orbitMat = new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.62
    })
    const waveMat1 = new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide
    })
    const waveMat2 = new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide
    })

    const root = new THREE.Group()
    scene.add(root)

    // --- 3 Tilted Glowing Cyan Elliptical Orbital Rings ---
    const orbitGroup = new THREE.Group()
    root.add(orbitGroup)
    const ringConfigs = [
      { rx: 0.35, ry: 0.2, rz: 0.62, radius: 1.18, sy: 0.68 },
      { rx: -0.4, ry: 0.35, rz: -0.58, radius: 1.14, sy: 0.72 },
      { rx: 1.05, ry: 0.1, rz: 0.18, radius: 1.22, sy: 0.62 }
    ]
    const rings: THREE.Group[] = []
    for (let i = 0; i < ringConfigs.length; i++) {
      const cfg = ringConfigs[i]
      const pivot = new THREE.Group()
      pivot.rotation.set(cfg.rx, cfg.ry, cfg.rz)
      const torus = new THREE.Mesh(
        new THREE.TorusGeometry(cfg.radius, 0.015, 8, 48),
        orbitMat.clone()
      )
      torus.scale.set(1, cfg.sy, 1)
      pivot.add(torus)

      // Orbiting cyan electron bead
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), cyanGlowMat)
      bead.userData.radius = cfg.radius
      bead.userData.sy = cfg.sy
      bead.userData.phase = i * 2.1
      pivot.add(bead)

      orbitGroup.add(pivot)
      rings.push(pivot)
    }

    // --- Core Hovering Mecha Body ---
    const botGroup = new THREE.Group()
    botGroup.rotation.y = -0.18
    root.add(botGroup)

    // Inner dark gunmetal chassis
    const coreChassis = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.62, 0.6), gunmetalMat)
    coreChassis.position.set(0, -0.34, -0.04)
    botGroup.add(coreChassis)

    // Sculpted white chest armor plates
    const chestArmor = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.44, 0.42), armorMat)
    chestArmor.position.set(0, -0.24, 0.12)
    botGroup.add(chestArmor)

    const chestVent = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.06), gunmetalMat)
    chestVent.position.set(0, -0.24, 0.33)
    botGroup.add(chestVent)
    const chestCoreLed = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 12), cyanGlowMat)
    chestCoreLed.rotation.x = Math.PI / 2
    chestCoreLed.position.set(0, -0.24, 0.36)
    botGroup.add(chestCoreLed)

    // Lower armored pelvis / thruster skirt
    const lowerSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.24, 0.24, 10), armorMat)
    lowerSkirt.position.set(0, -0.62, -0.02)
    botGroup.add(lowerSkirt)

    // Twin bottom glowing cyan thrusters
    const thrusters: THREE.Mesh[] = []
    for (const side of [-1, 1]) {
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.16, 12), gunmetalMat)
      nozzle.position.set(side * 0.2, -0.74, -0.06)
      botGroup.add(nozzle)
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.082, 0.26, 10), thrusterMat)
      flame.rotation.x = Math.PI
      flame.position.set(side * 0.2, -0.92, -0.06)
      botGroup.add(flame)
      thrusters.push(flame)
    }

    // Swept dorsal & side white jetpack stabilizer fins
    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.36, 0.42), armorMat)
      fin.position.set(side * 0.46, 0.02, -0.34)
      fin.rotation.set(0.45, side * -0.22, side * -0.35)
      botGroup.add(fin)
      const finTip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.08), amberLedMat)
      finTip.position.set(side * 0.48, 0.16, -0.44)
      botGroup.add(finTip)
    }
    const backPack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.52, 0.28), armorMat)
    backPack.position.set(0, -0.18, -0.38)
    botGroup.add(backPack)

    // --- Chunky Beveled Helmet Head with Curved Cyan LED Visor ---
    const headPivot = new THREE.Group()
    headPivot.position.set(0, 0.18, 0.04)
    botGroup.add(headPivot)

    const headShell = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.58, 0.72), armorMat)
    headShell.position.set(0, 0.14, 0)
    headPivot.add(headShell)

    const helmetCrown = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.14, 0.56), armorMat)
    helmetCrown.position.set(0, 0.46, -0.04)
    headPivot.add(helmetCrown)

    // Amber micro-LED accent dots on helmet temples
    for (const side of [-1, 1]) {
      const earPod = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.16, 12), gunmetalMat)
      earPod.rotation.z = Math.PI / 2
      earPod.position.set(side * 0.47, 0.14, -0.02)
      headPivot.add(earPod)

      const earRing = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.022, 8, 18), cyanGlowMat)
      earRing.rotation.y = Math.PI / 2
      earRing.position.set(side * 0.555, 0.14, -0.02)
      headPivot.add(earRing)

      const templeLed = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), amberLedMat)
      templeLed.position.set(side * 0.36, 0.36, 0.35)
      headPivot.add(templeLed)
    }

    // Recessed visor bezel + glowing dynamic LED screen
    const visorBezel = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.42, 0.08), darkGlassMat)
    visorBezel.position.set(0, 0.13, 0.355)
    headPivot.add(visorBezel)

    const visorPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.34), visorMat)
    visorPlane.position.set(0, 0.13, 0.402)
    headPivot.add(visorPlane)

    // --- Articulated Mecha Arms with Dual Gripping Claws ---
    const buildMechaArm = (side: -1 | 1): { shoulder: THREE.Group; forearm: THREE.Group } => {
      const shoulder = new THREE.Group()
      shoulder.position.set(side * 0.52, -0.14, 0.02)
      botGroup.add(shoulder)

      const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.26), armorMat)
      shoulder.add(pauldron)
      const pauldronDot = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), amberLedMat)
      pauldronDot.position.set(side * 0.12, 0.05, 0.08)
      shoulder.add(pauldronDot)

      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.07, 0.24, 10), gunmetalMat)
      upper.position.set(side * 0.02, -0.2, 0)
      shoulder.add(upper)

      const forearm = new THREE.Group()
      forearm.position.set(side * 0.02, -0.34, 0)
      shoulder.add(forearm)

      const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.18), armorMat)
      cuff.position.set(0, -0.1, 0.02)
      forearm.add(cuff)

      // Dual gripping claw fingers
      for (const cSide of [-1, 1]) {
        const finger = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.06), gunmetalMat)
        finger.position.set(cSide * 0.06, -0.25, 0.06)
        finger.rotation.z = cSide * -0.25
        forearm.add(finger)
      }

      return { shoulder, forearm }
    }
    const leftArm = buildMechaArm(-1)
    const rightArm = buildMechaArm(1)

    // Cyber-Radio Acoustic Dish / Mic (listening mode)
    const dishGroup = new THREE.Group()
    dishGroup.position.set(0.02, -0.26, 0.16)
    dishGroup.rotation.set(1.2, 0, -0.25)
    rightArm.forearm.add(dishGroup)
    const dishStem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.18, 10), gunmetalMat)
    dishStem.position.set(0, 0.09, 0)
    dishGroup.add(dishStem)
    const dishCone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.14, 16, 1, true), armorMat)
    dishCone.rotation.x = Math.PI
    dishCone.position.set(0, 0.22, 0)
    dishGroup.add(dishCone)
    const dishTip = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), cyanGlowMat)
    dishTip.position.set(0, 0.26, 0)
    dishGroup.add(dishTip)
    const waveRing1 = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.22, 20), waveMat1)
    waveRing1.position.set(0, 0.36, 0)
    waveRing1.rotation.x = Math.PI / 2
    dishGroup.add(waveRing1)
    const waveRing2 = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.32, 20), waveMat2)
    waveRing2.position.set(0, 0.48, 0)
    waveRing2.rotation.x = Math.PI / 2
    dishGroup.add(waveRing2)

    // Floating energy/sound particles (speaking mode)
    const sparkSprites: Array<{ sprite: THREE.Sprite; phase: number; speed: number }> = []
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.SpriteMaterial({
        map: i % 2 === 0 ? sparkCyanTex : sparkGoldTex,
        transparent: true,
        opacity: 0
      })
      const sp = new THREE.Sprite(mat)
      sp.scale.set(0.2, 0.2, 1)
      botGroup.add(sp)
      sparkSprites.push({ sprite: sp, phase: i * 1.05, speed: 1.0 + (i % 3) * 0.25 })
    }

    let dishScale = 0
    let rafId = 0
    const startTime = performance.now()
    let lastTime = startTime
    const lerp = THREE.MathUtils.lerp

    const animate = (): void => {
      rafId = requestAnimationFrame(animate)
      const now = performance.now()
      const dt = Math.min(0.1, Math.max(0.001, (now - lastTime) * 0.001))
      lastTime = now
      const t = (now - startTime) * 0.001
      const currentMode = modeRef.current
      const micLvl = audioLevelRef.current
      const spkLvl = speakingLevelRef.current
      const reduced = reducedMotionRef.current
      const damp = (spd: number): number => 1 - Math.exp(-spd * dt)

      // Crisp thruster drop-in on summon
      summonClockRef.current = Math.min(10, summonClockRef.current + dt)
      const s = summonClockRef.current
      let dropY = 0
      let ringFlare = 1
      if (!reduced && s < 0.6) {
        const u = s / 0.6
        dropY = 1.65 * Math.pow(1 - u, 3)
        ringFlare = 1 + 0.22 * (1 - u)
      }

      // Hover & bounce
      if (!reduced) {
        const bounce =
          currentMode === 'speaking'
            ? Math.sin(t * 5.8) * (0.045 + spkLvl * 0.05)
            : Math.sin(t * 2.2) * 0.05
        root.position.y = dropY + bounce
        botGroup.rotation.y =
          currentMode === 'listening'
            ? lerp(botGroup.rotation.y, -0.06, damp(6))
            : -0.18 + Math.sin(t * 1.1) * 0.08
      } else {
        root.position.y = 0
      }

      // Head tilt
      const hZ =
        currentMode === 'listening'
          ? -0.08
          : currentMode === 'thinking'
            ? 0.07
            : currentMode === 'speaking' && !reduced
              ? Math.sin(t * 4.5) * 0.055
              : 0
      const hX = currentMode === 'listening' ? 0.08 : 0
      headPivot.rotation.z = lerp(headPivot.rotation.z, hZ, damp(10))
      headPivot.rotation.x = lerp(headPivot.rotation.x, hX, damp(10))

      // Arm articulation
      let lShX = -0.18
      let lShZ = -0.12
      let rShX = -0.18
      let rShZ = 0.12
      let rFA = -0.25

      if (currentMode === 'listening') {
        rShX = -1.08 - micLvl * 0.15
        rShZ = 0.34
        rFA = -0.28
        lShX = -0.12
      } else if (currentMode === 'thinking') {
        rShX = -0.82
        rFA = -1.1
        lShX = -0.26
      } else if (currentMode === 'speaking' && !reduced) {
        lShX = -0.45 + Math.sin(t * 5.8) * 0.12
        rShX = -0.45 - Math.sin(t * 5.8) * 0.12
        lShZ = -0.22
        rShZ = 0.22
      }

      const jA = damp(10)
      leftArm.shoulder.rotation.x = lerp(leftArm.shoulder.rotation.x, lShX, jA)
      leftArm.shoulder.rotation.z = lerp(leftArm.shoulder.rotation.z, lShZ, jA)
      rightArm.shoulder.rotation.x = lerp(rightArm.shoulder.rotation.x, rShX, jA)
      rightArm.shoulder.rotation.z = lerp(rightArm.shoulder.rotation.z, rShZ, jA)
      rightArm.forearm.rotation.x = lerp(rightArm.forearm.rotation.x, rFA, jA)

      // Thruster exhaust pulse
      const thrustScale =
        currentMode === 'speaking'
          ? 1.15 + spkLvl * 0.7 + (reduced ? 0 : Math.sin(t * 18) * 0.12)
          : currentMode === 'listening'
            ? 1.05 + micLvl * 0.45
            : 0.92 + (reduced ? 0 : Math.sin(t * 14) * 0.08)
      thrusters.forEach((f) => {
        f.scale.set(1, Math.max(0.4, thrustScale), 1)
      })

      // Orbital rings rotation & color reactivity
      const orbitSpeed =
        currentMode === 'thinking' ? 2.5 : currentMode === 'speaking' ? 1.8 : 0.8
      const ringColorHex = currentMode === 'thinking' ? 0xfbbf24 : accentColor.getHex()
      const ringTargetScale =
        ringFlare *
        (currentMode === 'listening'
          ? 0.94 + micLvl * 0.14
          : currentMode === 'speaking'
            ? 1.02 + spkLvl * 0.12
            : 1.0)
      orbitGroup.scale.setScalar(lerp(orbitGroup.scale.x, ringTargetScale, damp(8)))

      rings.forEach((pivot, idx) => {
        const torus = pivot.children[0] as THREE.Mesh
        const tMat = torus.material as THREE.MeshBasicMaterial
        tMat.color.lerp(new THREE.Color(ringColorHex), damp(6))
        tMat.opacity = currentMode === 'idle' ? 0.55 : 0.85

        const bead = pivot.children[1] as THREE.Mesh
        const ang = (reduced ? 0 : t * orbitSpeed * (idx % 2 === 0 ? 1 : -1)) + bead.userData.phase
        bead.position.set(
          Math.cos(ang) * bead.userData.radius,
          Math.sin(ang) * bead.userData.radius * bead.userData.sy,
          0
        )
        if (!reduced) {
          pivot.rotation.y += dt * (idx === 2 ? 0.25 : 0.16) * (idx % 2 === 0 ? 1 : -1)
        }
      })

      // Listening acoustic dish
      dishScale = lerp(dishScale, currentMode === 'listening' ? 1.08 : 0, damp(14))
      dishGroup.visible = dishScale > 0.03
      dishGroup.scale.setScalar(Math.max(0.001, dishScale))
      if (dishGroup.visible) {
        const pulse = 1 + micLvl * 0.6 + (reduced ? 0 : Math.sin(t * 7.5) * 0.08)
        waveRing1.scale.setScalar(pulse)
        waveRing2.scale.setScalar(pulse * 1.18)
        waveMat1.opacity = 0.42 + micLvl * 0.52
        waveMat2.opacity = 0.24 + micLvl * 0.42
      }

      // Speaking energy bursts
      for (const item of sparkSprites) {
        if (currentMode === 'speaking' && !reduced) {
          const cyc = (t * item.speed + item.phase) % 1.8
          const norm = cyc / 1.8
          const side = item.phase > 3 ? 1 : -1
          item.sprite.position.set(
            side * (0.48 + norm * 0.42),
            0.12 + norm * 0.62,
            0.35 + Math.sin(t * 4 + item.phase) * 0.08
          )
          item.sprite.material.opacity = norm < 0.2 ? norm * 5 : (1 - norm) * 1.1
        } else {
          item.sprite.material.opacity = lerp(item.sprite.material.opacity, 0, 0.22)
        }
      }

      // Update glowing cyan visor texture
      const blink = !reduced && t % 3.8 > 3.64 && currentMode === 'idle'
      drawDexterVisor(
        visorCtx,
        currentMode,
        t,
        currentMode === 'listening' ? micLvl : spkLvl,
        accentHex || '#22D3EE',
        blink
      )
      visorTex.needsUpdate = true

      renderer.render(scene, camera)
    }

    animate()

    return () => {
      cancelAnimationFrame(rafId)
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost)

      const geoSet = new Set<THREE.BufferGeometry>()
      const matSet = new Set<THREE.Material>()
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
          if (obj.geometry) geoSet.add(obj.geometry)
          if (Array.isArray(obj.material)) obj.material.forEach((m) => matSet.add(m))
          else if (obj.material) matSet.add(obj.material)
        }
      })
      geoSet.forEach((g) => g.dispose())
      matSet.forEach((m) => m.dispose())
      visorTex.dispose()
      sparkCyanTex.dispose()
      sparkGoldTex.dispose()
      envRT.dispose()
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [accentHex, size])

  const dims = size === 'preview' ? 'h-[136px] w-[136px]' : 'h-[128px] w-[128px]'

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
