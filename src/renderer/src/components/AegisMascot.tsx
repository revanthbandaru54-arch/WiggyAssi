import React, { useEffect, useRef } from 'react'
import * as THREE from 'three'

export type AegisMascotState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'alert'

export interface AegisMascotProps {
  /** Operational state controlling posture, optical glow, and telemetry animations */
  state?: AegisMascotState
  /** Normalized microphone input level [0..1] for listening reactivity */
  audioLevel?: number
  /** Normalized speech output level [0..1] for speaking wave reactivity */
  speakingLevel?: number
  /** Disables continuous motion while retaining clean state readability */
  reducedMotion?: boolean
  /** Optional custom optical highlight hex override (defaults to soft cyan #7DD3FC) */
  accentHex?: string
  /** Built-in container size preset or explicit square pixel dimension */
  size?: 'widget' | 'preview' | number
  onPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void
  onPointerMove?: (e: React.PointerEvent<HTMLDivElement>) => void
  onPointerUp?: (e: React.PointerEvent<HTMLDivElement>) => void
  onPointerCancel?: (e: React.PointerEvent<HTMLDivElement>) => void
  className?: string
  title?: string
}

/**
 * Isolated dev-only preview wrapper:
 * ```tsx
 * import { AegisMascotPreview } from './components/AegisMascot'
 * // Renders Aegis centered on a transparent background with zero UI chrome:
 * <AegisMascotPreview state="speaking" size={240} />
 * ```
 */
export const AegisMascotPreview: React.FC<{
  state?: AegisMascotState
  size?: number
}> = ({ state = 'idle', size = 220 }) => {
  return (
    <div
      style={{ width: size, height: size, background: 'transparent' }}
      className="flex items-center justify-center"
    >
      <AegisMascot state={state} size={size} speakingLevel={state === 'speaking' ? 0.55 : 0} audioLevel={state === 'listening' ? 0.55 : 0} />
    </div>
  )
}

function buildStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()

  const envScene = new THREE.Scene()
  envScene.background = new THREE.Color(0x14171f)

  const softboxGeo = new THREE.PlaneGeometry(6, 4)
  const topPanel = new THREE.Mesh(
    softboxGeo,
    new THREE.MeshBasicMaterial({ color: 0xf8f6f2, side: THREE.DoubleSide })
  )
  topPanel.position.set(0, 4.2, 1.2)
  topPanel.rotation.x = Math.PI / 2

  const sideCool = new THREE.Mesh(
    softboxGeo,
    new THREE.MeshBasicMaterial({ color: 0xbae6fd, side: THREE.DoubleSide })
  )
  sideCool.position.set(-4.5, 1.2, 1.5)
  sideCool.rotation.y = Math.PI / 2

  const sideWarm = new THREE.Mesh(
    softboxGeo,
    new THREE.MeshBasicMaterial({ color: 0xffe4e6, side: THREE.DoubleSide })
  )
  sideWarm.position.set(4.5, 0.8, 0.5)
  sideWarm.rotation.y = -Math.PI / 2

  envScene.add(topPanel, sideCool, sideWarm)

  const envRT = pmrem.fromScene(envScene, 0.04)

  softboxGeo.dispose()
  ;(topPanel.material as THREE.Material).dispose()
  ;(sideCool.material as THREE.Material).dispose()
  ;(sideWarm.material as THREE.Material).dispose()
  pmrem.dispose()

  return envRT
}

export const AegisMascot: React.FC<AegisMascotProps> = ({
  state = 'idle',
  audioLevel = 0,
  speakingLevel = 0,
  reducedMotion = false,
  accentHex = '#7DD3FC',
  size = 'widget',
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  className = '',
  title
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null)
  const stateRef = useRef<AegisMascotState>(state)
  const audioLevelRef = useRef(audioLevel)
  const speakingLevelRef = useRef(speakingLevel)
  const reducedMotionRef = useRef(reducedMotion)

  stateRef.current = state
  audioLevelRef.current = audioLevel
  speakingLevelRef.current = speakingLevel
  reducedMotionRef.current = reducedMotion

  useEffect(() => {
    const container = mountRef.current
    if (!container) return

    const width = container.clientWidth || (typeof size === 'number' ? size : 124)
    const height = container.clientHeight || (typeof size === 'number' ? size : 132)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 30)
    camera.position.set(0, 0.12, 4.35)
    camera.lookAt(0, 0.05, 0)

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
    renderer.toneMappingExposure = 1.06
    renderer.domElement.className = 'w-full h-full block pointer-events-none'

    const handleContextLost = (e: Event): void => {
      e.preventDefault()
    }
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false)

    container.innerHTML = ''
    container.appendChild(renderer.domElement)

    const envRT = buildStudioEnvironment(renderer)
    scene.environment = envRT.texture

    // Crisp editorial lighting: warm overhead softbox, ice-blue rim, soft underside bounce
    const hemi = new THREE.HemisphereLight(0xfdfcfb, 0x1e293b, 0.9)
    const keyLight = new THREE.DirectionalLight(0xfffcf7, 1.35)
    keyLight.position.set(2.2, 3.4, 4.2)
    const cyanRim = new THREE.DirectionalLight(0x7dd3fc, 0.95)
    cyanRim.position.set(-2.8, 1.4, -2.4)
    const fillLight = new THREE.DirectionalLight(0xe2e8f0, 0.45)
    fillLight.position.set(0, -2.4, 2.8)
    scene.add(hemi, keyLight, cyanRim, fillLight)

    // Materials: Pearl matte-satin shell, deep charcoal joints, crimson accents, soft cyan optics
    const opticalBase = new THREE.Color(accentHex || '#7DD3FC')
    const crimsonBase = new THREE.Color(0xd92d47)
    const alertCrimson = new THREE.Color(0xef4444)

    const pearlMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4f2ee,
      roughness: 0.34,
      metalness: 0.06,
      clearcoat: 0.22,
      clearcoatRoughness: 0.38
    })
    const charcoalMat = new THREE.MeshPhysicalMaterial({
      color: 0x1c2028,
      roughness: 0.46,
      metalness: 0.32,
      clearcoat: 0.12
    })
    const visorGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x090b10,
      roughness: 0.12,
      metalness: 0.15,
      clearcoat: 0.92,
      clearcoatRoughness: 0.1
    })
    const crimsonMat = new THREE.MeshStandardMaterial({
      color: crimsonBase,
      emissive: crimsonBase,
      emissiveIntensity: 0.32,
      roughness: 0.35,
      metalness: 0.15
    })
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: opticalBase,
      emissiveIntensity: 1.5,
      roughness: 0.18
    })
    const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff })
    const haloMat = new THREE.MeshBasicMaterial({
      color: opticalBase,
      transparent: true,
      opacity: 0.72
    })
    const waveMat = new THREE.MeshBasicMaterial({
      color: opticalBase,
      transparent: true,
      opacity: 0.9
    })
    const pulseRingMat = new THREE.MeshBasicMaterial({
      color: opticalBase,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide
    })
    const alertRingMat = new THREE.MeshBasicMaterial({
      color: alertCrimson,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide
    })

    // Root Hierarchy: Mascot -> Core Pod -> Articulated Gimbal Collar -> Head & Visor
    const mascotRoot = new THREE.Group()
    scene.add(mascotRoot)

    const coreGroup = new THREE.Group()
    coreGroup.position.set(0, -0.22, 0)
    mascotRoot.add(coreGroup)

    // Smooth Lathe teardrop/beveled chassis pod
    const podPoints = [
      new THREE.Vector2(0.0, -0.36),
      new THREE.Vector2(0.11, -0.34),
      new THREE.Vector2(0.21, -0.24),
      new THREE.Vector2(0.285, -0.06),
      new THREE.Vector2(0.295, 0.1),
      new THREE.Vector2(0.255, 0.22),
      new THREE.Vector2(0.17, 0.27),
      new THREE.Vector2(0.0, 0.27)
    ]
    const podGeo = new THREE.LatheGeometry(podPoints, 40)
    const podMesh = new THREE.Mesh(podGeo, pearlMat)
    coreGroup.add(podMesh)

    const baseCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 28, 18, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48),
      charcoalMat
    )
    baseCap.position.set(0, -0.18, 0)
    coreGroup.add(baseCap)

    // Subtle crimson equatorial accent band on core pod
    const chestStripe = new THREE.Mesh(
      new THREE.TorusGeometry(0.293, 0.011, 12, 48),
      crimsonMat
    )
    chestStripe.rotation.x = Math.PI / 2
    chestStripe.position.set(0, 0.05, 0)
    coreGroup.add(chestStripe)

    // Front subtle optical indicator dot
    const coreDot = new THREE.Mesh(new THREE.SphereGeometry(0.03, 14, 12), eyeMat)
    coreDot.position.set(0, 0.13, 0.282)
    coreGroup.add(coreDot)

    // Soft cyan levitation ring beneath chassis
    const hoverHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.21, 0.013, 12, 48),
      haloMat
    )
    hoverHalo.rotation.x = Math.PI / 2
    hoverHalo.position.set(0, -0.49, 0)
    coreGroup.add(hoverHalo)

    // Articulated Charcoal Gimbal Collar
    const collarGroup = new THREE.Group()
    collarGroup.position.set(0, 0.27, 0)
    coreGroup.add(collarGroup)

    const collarTorus = new THREE.Mesh(
      new THREE.TorusGeometry(0.205, 0.042, 16, 44),
      charcoalMat
    )
    collarTorus.rotation.x = Math.PI / 2
    collarTorus.scale.set(1.06, 1.0, 0.92)
    collarGroup.add(collarTorus)

    const collarCrimson = new THREE.Mesh(
      new THREE.TorusGeometry(0.228, 0.009, 10, 44),
      crimsonMat
    )
    collarCrimson.rotation.x = Math.PI / 2
    collarCrimson.position.set(0, 0.018, 0)
    collarGroup.add(collarCrimson)

    for (const side of [-1, 1]) {
      const joint = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.038, 0.09, 8, 16),
        pearlMat
      )
      joint.position.set(side * 0.245, 0.02, 0)
      joint.rotation.z = side * -0.18
      collarGroup.add(joint)
    }

    // Articulated Head & Recessed Obsidian Visor
    const headGroup = new THREE.Group()
    headGroup.position.set(0, 0.34, 0.01)
    collarGroup.add(headGroup)

    const headShell = new THREE.Mesh(new THREE.SphereGeometry(0.44, 40, 30), pearlMat)
    headShell.scale.set(1.13, 0.85, 0.91)
    headGroup.add(headShell)

    // Editorial crimson crest accent along top centerline
    const crestStripe = new THREE.Mesh(
      new THREE.TorusGeometry(0.442, 0.011, 10, 36, Math.PI * 0.38),
      crimsonMat
    )
    crestStripe.scale.set(0.91, 0.85, 1.0)
    crestStripe.rotation.set(0, Math.PI / 2, Math.PI * 0.31)
    headGroup.add(crestStripe)

    // Sleek charcoal ear/sensor housings + fine crimson rings
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(
        new THREE.CylinderGeometry(0.115, 0.125, 0.075, 24),
        charcoalMat
      )
      ear.rotation.z = Math.PI / 2
      ear.position.set(side * 0.485, 0, -0.02)
      headGroup.add(ear)

      const earTrim = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.01, 10, 28), crimsonMat)
      earTrim.rotation.y = Math.PI / 2
      earTrim.position.set(side * 0.522, 0, -0.02)
      headGroup.add(earTrim)
    }

    // Curved Charcoal Bezel + Recessed Glossy Obsidian Visor centered at +Z (phi = PI/2)
    const visorBezel = new THREE.Mesh(
      new THREE.SphereGeometry(0.446, 36, 24, Math.PI * 0.22, Math.PI * 0.56, Math.PI * 0.27, Math.PI * 0.46),
      charcoalMat
    )
    visorBezel.scale.set(1.13, 0.85, 0.925)
    headGroup.add(visorBezel)

    const visorGlass = new THREE.Mesh(
      new THREE.SphereGeometry(0.446, 36, 24, Math.PI * 0.255, Math.PI * 0.49, Math.PI * 0.305, Math.PI * 0.39),
      visorGlassMat
    )
    visorGlass.scale.set(1.13, 0.85, 0.942)
    headGroup.add(visorGlass)

    // Expressive Soft-Cyan Optical Pill Eyes seated cleanly ahead of visor glass
    const buildEye = (side: -1 | 1): THREE.Group => {
      const g = new THREE.Group()
      g.position.set(side * 0.16, 0.005, 0.405)
      g.rotation.set(0, side * 0.28, 0)

      const pill = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.068, 12, 20), eyeMat)
      g.add(pill)

      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), glintMat)
      glint.position.set(side * -0.01, 0.032, 0.044)
      g.add(glint)

      headGroup.add(g)
      return g
    }
    const leftEye = buildEye(-1)
    const rightEye = buildEye(1)

    // Telemetry Props for States:
    // 1. Thinking: 3 smooth orbital nodes around collar
    const orbitGroup = new THREE.Group()
    orbitGroup.position.set(0, 0.06, 0)
    collarGroup.add(orbitGroup)
    const orbitNodes: THREE.Mesh[] = []
    for (let i = 0; i < 3; i++) {
      const node = new THREE.Mesh(
        new THREE.SphereGeometry(0.044, 16, 14),
        i === 0 ? eyeMat : pearlMat
      )
      const ang = (i / 3) * Math.PI * 2
      node.position.set(Math.cos(ang) * 0.46, 0, Math.sin(ang) * 0.46)
      orbitGroup.add(node)
      orbitNodes.push(node)
    }

    // 2. Listening: 2 expanding optical pulse rings forward-tilted from collar/visor
    const pulseGroup = new THREE.Group()
    pulseGroup.position.set(0, 0.04, 0.48)
    headGroup.add(pulseGroup)
    const pulseRing1 = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.165, 32), pulseRingMat)
    const pulseRing2 = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.242, 32), pulseRingMat)
    pulseGroup.add(pulseRing1, pulseRing2)

    // 3. Speaking: 5 sleek optical voice-wave bars floating gently ahead of collar
    const waveGroup = new THREE.Group()
    waveGroup.position.set(0, -0.02, 0.37)
    collarGroup.add(waveGroup)
    const waveBars: THREE.Mesh[] = []
    for (let i = 0; i < 5; i++) {
      const bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.065, 8, 12), waveMat)
      bar.position.set((i - 2) * 0.075, 0, -Math.abs(i - 2) * 0.018)
      waveGroup.add(bar)
      waveBars.push(bar)
    }

    // 4. Alert: Subtle crisp crimson telemetry pulse ring
    const alertRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.014, 12, 48),
      alertRingMat
    )
    alertRing.rotation.x = Math.PI / 2
    alertRing.position.set(0, 0.05, 0)
    collarGroup.add(alertRing)

    // Animation state (smoothed continuously via dt exponential damping)
    let orbitAlpha = 0
    let listenAlpha = 0
    let speakAlpha = 0
    let alertAlpha = 0

    let rafId = 0
    const startTime = performance.now()
    let lastTime = startTime
    const lerp = THREE.MathUtils.lerp

    const animate = (): void => {
      rafId = requestAnimationFrame(animate)
      const now = performance.now()
      const dt = Math.min(0.08, Math.max(0.001, (now - lastTime) * 0.001))
      lastTime = now
      const t = (now - startTime) * 0.001

      const curState = stateRef.current
      const micLvl = audioLevelRef.current
      const spkLvl = speakingLevelRef.current
      const reduced = reducedMotionRef.current

      const damp = (speed: number): number => 1 - Math.exp(-speed * dt)
      const poseDamp = damp(9)
      const propDamp = damp(12)

      // Smooth breathing & posture targets
      let coreTargetY = -0.22 + (reduced ? 0 : Math.sin(t * 2.1) * 0.045)
      let headTargetX = 0.03
      let headTargetY = reduced ? 0 : Math.sin(t * 0.9) * 0.05
      let headTargetZ = 0
      let collarTargetZ = 0
      let collarTargetX = 0

      if (curState === 'listening') {
        headTargetX = -0.06
        headTargetY = -0.14
        headTargetZ = -0.11
        collarTargetZ = 0.06
        collarTargetX = -0.04
        coreTargetY = -0.21 + (reduced ? 0 : Math.sin(t * 2.6) * 0.035)
      } else if (curState === 'thinking') {
        headTargetX = 0.08
        headTargetY = reduced ? 0.14 : Math.sin(t * 1.4) * 0.18
        headTargetZ = 0.09
        collarTargetZ = -0.06
        collarTargetX = 0.05
      } else if (curState === 'speaking') {
        const cadence = spkLvl > 0.02 ? spkLvl : reduced ? 0.2 : 0.35 + Math.abs(Math.sin(t * 5.2)) * 0.45
        coreTargetY = -0.22 + (reduced ? 0 : Math.sin(t * 4.4) * (0.03 + cadence * 0.035))
        headTargetX = reduced ? -0.02 : Math.sin(t * 5.2) * 0.045
        headTargetY = reduced ? 0 : Math.sin(t * 2.1) * 0.07
        headTargetZ = reduced ? 0 : Math.sin(t * 2.6) * 0.04
        collarTargetZ = -headTargetZ * 0.45
      } else if (curState === 'alert') {
        coreTargetY = -0.18 + (reduced ? 0 : Math.sin(t * 6.0) * 0.025)
        headTargetX = -0.04
        headTargetY = 0
        headTargetZ = 0
      }

      coreGroup.position.y = lerp(coreGroup.position.y, coreTargetY, poseDamp)
      headGroup.rotation.x = lerp(headGroup.rotation.x, headTargetX, poseDamp)
      headGroup.rotation.y = lerp(headGroup.rotation.y, headTargetY, poseDamp)
      headGroup.rotation.z = lerp(headGroup.rotation.z, headTargetZ, poseDamp)
      collarGroup.rotation.x = lerp(collarGroup.rotation.x, collarTargetX, poseDamp)
      collarGroup.rotation.z = lerp(collarGroup.rotation.z, collarTargetZ, poseDamp)

      // Expressive blinking + eye scale reactivity
      const blinkCycle = t % 3.8
      const isBlinking = !reduced && blinkCycle > 3.66 && curState !== 'alert'
      let targetEyeScaleY = isBlinking ? 0.14 : 1.0
      let targetEyeScaleX = 1.0
      if (!isBlinking) {
        if (curState === 'listening') {
          targetEyeScaleY = 1.12 + micLvl * 0.14
          targetEyeScaleX = 1.06
        } else if (curState === 'speaking') {
          targetEyeScaleY = 0.72 + (reduced ? 0 : Math.abs(Math.sin(t * 5.5)) * 0.14)
          targetEyeScaleX = 1.12
        } else if (curState === 'thinking') {
          targetEyeScaleY = 0.82
        } else if (curState === 'alert') {
          targetEyeScaleY = 1.15
          targetEyeScaleX = 0.94
        }
      }

      const eyeDamp = damp(18)
      leftEye.scale.y = lerp(leftEye.scale.y, targetEyeScaleY, eyeDamp)
      rightEye.scale.y = lerp(rightEye.scale.y, targetEyeScaleY, eyeDamp)
      leftEye.scale.x = lerp(leftEye.scale.x, targetEyeScaleX, eyeDamp)
      rightEye.scale.x = lerp(rightEye.scale.x, targetEyeScaleX, eyeDamp)

      // Smoothly blend optical/crimson emissives on state shift
      const targetCrimsonIntensity = curState === 'alert' ? 1.45 + Math.sin(t * 8) * 0.35 : 0.32
      crimsonMat.emissiveIntensity = lerp(crimsonMat.emissiveIntensity, targetCrimsonIntensity, propDamp)
      const targetEyeColor = curState === 'alert' ? alertCrimson : opticalBase
      eyeMat.emissive.lerp(targetEyeColor, propDamp)
      haloMat.color.lerp(targetEyeColor, propDamp)

      if (!reduced) {
        const haloPulse = 0.96 + Math.sin(t * 2.8) * 0.06 + (curState === 'speaking' ? spkLvl * 0.14 : micLvl * 0.12)
        hoverHalo.scale.setScalar(haloPulse)
      }

      // Thinking Orbit
      orbitAlpha = lerp(orbitAlpha, curState === 'thinking' ? 1 : 0, propDamp)
      orbitGroup.visible = orbitAlpha > 0.02
      orbitGroup.scale.setScalar(Math.max(0.001, orbitAlpha))
      if (orbitGroup.visible && !reduced) {
        orbitGroup.rotation.y = t * 2.3
        orbitGroup.rotation.x = 0.25 + Math.sin(t * 1.4) * 0.12
      }

      // Listening Pulse
      listenAlpha = lerp(listenAlpha, curState === 'listening' ? 1 : 0, propDamp)
      pulseGroup.visible = listenAlpha > 0.02
      if (pulseGroup.visible) {
        const cycle = reduced ? 0.45 : (t * (1.2 + micLvl * 0.8)) % 1
        pulseRing1.scale.setScalar(0.85 + cycle * 0.75 + micLvl * 0.25)
        pulseRing2.scale.setScalar(0.75 + ((cycle + 0.5) % 1) * 0.75 + micLvl * 0.25)
        pulseRingMat.opacity = listenAlpha * (0.55 * (1 - cycle * 0.6) + micLvl * 0.25)
      }

      // Speaking Wave Bars
      speakAlpha = lerp(speakAlpha, curState === 'speaking' ? 1 : 0, propDamp)
      waveGroup.visible = speakAlpha > 0.02
      waveGroup.scale.setScalar(Math.max(0.001, speakAlpha))
      if (waveGroup.visible) {
        const energy = spkLvl > 0.03 ? spkLvl : 0.45
        waveBars.forEach((bar, i) => {
          const wave = reduced
            ? 0.9
            : 0.45 + Math.abs(Math.sin(t * 8.5 + i * 0.85)) * (0.65 + energy * 0.95)
          bar.scale.y = lerp(bar.scale.y, wave, damp(20))
        })
      }

      // Alert Telemetry Ring
      alertAlpha = lerp(alertAlpha, curState === 'alert' ? 1 : 0, propDamp)
      alertRing.visible = alertAlpha > 0.02
      if (alertRing.visible) {
        const alertBeat = reduced ? 1 : 0.96 + Math.sin(t * 7.5) * 0.08
        alertRing.scale.setScalar(alertAlpha * alertBeat)
        alertRingMat.opacity = alertAlpha * (0.55 + (reduced ? 0.2 : Math.sin(t * 7.5) * 0.3))
      }

      renderer.render(scene, camera)
    }

    animate()

    return () => {
      cancelAnimationFrame(rafId)
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost)

      const geoSet = new Set<THREE.BufferGeometry>()
      const matSet = new Set<THREE.Material>()
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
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
      envRT.dispose()
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [accentHex, size])

  const styleDims =
    typeof size === 'number' ? { width: size, height: size } : undefined
  const classDims =
    typeof size === 'number'
      ? ''
      : size === 'preview'
        ? 'h-[132px] w-[124px]'
        : 'h-[116px] w-[108px]'

  return (
    <div
      ref={mountRef}
      style={styleDims}
      title={title}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      className={`relative ${classDims} select-none ${className}`}
    />
  )
}
