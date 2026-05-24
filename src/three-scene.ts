import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

export interface SceneController {
  dispose: () => void
  rotateToAngle: (angle: number) => void
  triggerEngineEffect: () => void
  setShowroomLights: (on: boolean) => void
  setSpotlight: (on: boolean) => void
}

export function initThreeScene(
  canvas: HTMLCanvasElement,
  modelUrl: string,
  onProgress: (p: number) => void,
  onLoaded: () => void
): SceneController {
  const getSize = () => ({
    w: canvas.parentElement?.clientWidth ?? window.innerWidth,
    h: canvas.parentElement?.clientHeight ?? window.innerHeight,
  })

  const { w: W, h: H } = getSize()

  // ── Renderer ───────────────────────────────────────────────────────────
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false })
  renderer.setSize(W, H, false)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.15

  // ── Scene ────────────────────────────────────────────────────────────────
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0xf4f4f4)
  scene.fog = new THREE.FogExp2(0xf4f4f4, 0.03)

  // ── Camera ───────────────────────────────────────────────────────────────
  const camera = new THREE.PerspectiveCamera(40, W / H, 0.01, 200)
  camera.position.set(5, 2.2, 7)
  camera.lookAt(0, 0.5, 0)

  // ══════════════════════════════════════════════════════════════════════════
  //  ALWAYS-ON BASE AMBIENT  (very dim so spotlight pops)
  // ══════════════════════════════════════════════════════════════════════════
  const ambient = new THREE.AmbientLight(0xffffff, 0.8)
  scene.add(ambient)

  const hemi = new THREE.HemisphereLight(0xdfe9ff, 0xffffff, 0.5)
  scene.add(hemi)

  // ══════════════════════════════════════════════════════════════════════════
  //  SHOWROOM LIGHTS  (toggled as a group via setShowroomLights)
  // ══════════════════════════════════════════════════════════════════════════
  const key = new THREE.DirectionalLight(0xffffff, 1.8)
  key.position.set(0, 10, 4)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.camera.near = 1
  key.shadow.camera.far = 30
  key.shadow.camera.left   = -6
  key.shadow.camera.right  =  6
  key.shadow.camera.top    =  6
  key.shadow.camera.bottom = -6
  key.shadow.bias = -0.001
  key.intensity = 0
  scene.add(key)

  const fill = new THREE.DirectionalLight(0xffffff, 0.7)
  fill.position.set(-6, 6, 2)
  fill.intensity = 0
  scene.add(fill)

  const rimL = new THREE.DirectionalLight(0xffffff, 0.9)
  rimL.position.set(-8, 4, 0)
  rimL.intensity = 0
  scene.add(rimL)

  const rimR = new THREE.DirectionalLight(0xffffff, 0.7)
  rimR.position.set(8, 3, 0)
  rimR.intensity = 0
  scene.add(rimR)

  const back = new THREE.DirectionalLight(0xffffff, 0.5)
  back.position.set(0, 5, -8)
  back.intensity = 0
  scene.add(back)

  const frontRoomFill = new THREE.DirectionalLight(0xffffff, 1.2)
  frontRoomFill.position.set(0, 4.5, 7)
  frontRoomFill.target.position.set(0, 0.5, 0)
  frontRoomFill.castShadow = false
  scene.add(frontRoomFill)
  scene.add(frontRoomFill.target)

  const frontRoomBounce = new THREE.PointLight(0xffffff, 1.0, 16)
  frontRoomBounce.position.set(0, 1.4, 5)
  scene.add(frontRoomBounce)

  const showroomLightDefs = [
    { light: key   as THREE.Light, base: 2.4 },
    { light: fill  as THREE.Light, base: 1.3 },
    { light: rimL  as THREE.Light, base: 1.3 },
    { light: rimR  as THREE.Light, base: 1.0 },
    { light: back  as THREE.Light, base: 0.8 },
    { light: frontRoomFill as THREE.Light, base: 1.2 },
    { light: frontRoomBounce as THREE.Light, base: 1.0 },
  ]

  // ══════════════════════════════════════════════════════════════════════════
  //  CEILING TRACK LIGHTS  (also part of showroom group)
  // ══════════════════════════════════════════════════════════════════════════
  const trackSpots: THREE.SpotLight[] = []
  const trackDiscs: THREE.Mesh[] = []

  const trackPositions = [[-2.5, 1], [2.5, 1], [-2.5, -3.5], [2.5, -3.5]]
  trackPositions.forEach(([x, z]) => {
    const discGeo = new THREE.CircleGeometry(0.14, 24)
    const discMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0,
      roughness: 1,
    })
    const disc = new THREE.Mesh(discGeo, discMat)
    disc.rotation.x = Math.PI / 2
    disc.position.set(x, 7.8, z)
    scene.add(disc)
    trackDiscs.push(disc)

    const spot = new THREE.SpotLight(0xffffff, 0, 22, Math.PI / 7, 0.45, 1.4)
    spot.position.set(x, 7.8, z)
    spot.target.position.set(x * 0.18, 0, z * 0.18)
    spot.castShadow = false
    scene.add(spot)
    scene.add(spot.target)
    trackSpots.push(spot)
  })

  // ══════════════════════════════════════════════════════════════════════════
  //  DEDICATED BIKE SPOTLIGHT  (toggled separately via setSpotlight)
  //  KEY (tight cone) + FILL (wide soft) + colour accents = bike fully lit
  // ══════════════════════════════════════════════════════════════════════════

  // 1. Tight key spot: intense punch from directly above
  const bikeSpot = new THREE.SpotLight(0xffffff, 20.0, 24, Math.PI / 9, 0.15, 1.1)
  bikeSpot.position.set(0, 9, 0)
  bikeSpot.target.position.set(0, 0.4, 0)
  bikeSpot.castShadow = true
  bikeSpot.shadow.mapSize.set(2048, 2048)
  bikeSpot.shadow.bias = -0.0004
  scene.add(bikeSpot)
  scene.add(bikeSpot.target)

  // 2. Wide fill: soft cone from front-above so whole bike is visible
  const bikeFill = new THREE.SpotLight(0xffffff, 12.0, 24, Math.PI / 4, 0.55, 1.0)
  bikeFill.position.set(0, 6.5, 5)
  bikeFill.target.position.set(0, 0.5, 0)
  bikeFill.castShadow = false
  scene.add(bikeFill)
  scene.add(bikeFill.target)

  // 3. Kawasaki red accent from lower-right
  const bikeAccent = new THREE.PointLight(0xff1a2e, 1.5, 5.5)
  bikeAccent.position.set(3, 0.2, 2)
  scene.add(bikeAccent)

  // 4. Cool blue rim from left-rear
  const bikeRimBlue = new THREE.PointLight(0x2244ff, 1.0, 5.5)
  bikeRimBlue.position.set(-3, 1.8, -1.5)
  scene.add(bikeRimBlue)

  // Visual disc on ceiling
  const bikeSpotDiscGeo = new THREE.CircleGeometry(0.18, 24)
  const bikeSpotDiscMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 5.0,
    roughness: 1,
  })
  const bikeSpotDisc = new THREE.Mesh(bikeSpotDiscGeo, bikeSpotDiscMat)
  bikeSpotDisc.rotation.x = Math.PI / 2
  bikeSpotDisc.position.set(0, 8.95, 0)
  scene.add(bikeSpotDisc)

  // ── Light toggle controllers ──────────────────────────────────────────────
  const setShowroomLights = (on: boolean) => {
    showroomLightDefs.forEach(({ light, base }) => {
      light.intensity = on ? base : 0
    })
    trackSpots.forEach(s => { s.intensity = on ? 3.0 : 0 })
    trackDiscs.forEach(d => {
      ;(d.material as THREE.MeshStandardMaterial).emissiveIntensity = on ? 4.5 : 0
    })
    ambient.intensity = on ? 0.8 : 0.4
    hemi.intensity    = on ? 0.5 : 0.25
  }

  const setSpotlight = (on: boolean) => {
    bikeSpot.intensity    = on ? 20.0 : 0
    bikeFill.intensity    = on ? 12.0 : 0
    bikeAccent.intensity  = on ? 1.5  : 0
    bikeRimBlue.intensity = on ? 1.0  : 0
    ;(bikeSpotDiscMat as THREE.MeshStandardMaterial).emissiveIntensity = on ? 5.0 : 0
  }

  // ── Floor: jet-black polished mirror ─────────────────────────────────────
  const floorGeo = new THREE.PlaneGeometry(60, 60)
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x18181a,
    metalness: 0.72,
    roughness: 0.14,
  })
  const floor = new THREE.Mesh(floorGeo, floorMat)
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -1.2
  floor.receiveShadow = true
  scene.add(floor)

  // Fine grid on floor
  const gridHelper = new THREE.GridHelper(60, 60, 0x444444, 0x2c2c2c)
  gridHelper.position.y = -1.195
  ;(gridHelper.material as THREE.Material & { opacity: number; transparent: boolean }).opacity = 0.28
  ;(gridHelper.material as THREE.Material & { opacity: number; transparent: boolean }).transparent = true
  scene.add(gridHelper)

  // ── Walls: bright white showroom ──────────────────────────────────────────
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.08 })

  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(60, 22), wallMat)
  backWall.position.set(0, 9, -14)
  scene.add(backWall)

  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(60, 22), wallMat)
  leftWall.rotation.y = Math.PI / 2
  leftWall.position.set(-14, 9, 0)
  scene.add(leftWall)

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(60, 22), wallMat)
  rightWall.rotation.y = -Math.PI / 2
  rightWall.position.set(14, 9, 0)
  scene.add(rightWall)

  const ceilGeo = new THREE.PlaneGeometry(60, 60)
  const ceilMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0.0 })
  const ceil = new THREE.Mesh(ceilGeo, ceilMat)
  ceil.rotation.x = Math.PI / 2
  ceil.position.y = 9.5
  scene.add(ceil)

  // ── Podium: deep black gloss with glowing red ring ────────────────────────
  const podiumGeo = new THREE.CylinderGeometry(2.4, 2.6, 0.12, 80)
  const podiumMat = new THREE.MeshStandardMaterial({ color: 0x020204, metalness: 0.92, roughness: 0.05 })
  const podium = new THREE.Mesh(podiumGeo, podiumMat)
  podium.position.y = -1.14
  podium.receiveShadow = true
  scene.add(podium)

  // Glowing red ring
  const podiumRingMat = new THREE.MeshStandardMaterial({
    color: 0xff0022,
    emissive: new THREE.Color(0xff0022),
    emissiveIntensity: 5.0,
    roughness: 1,
  })
  const podiumRimGeo = new THREE.TorusGeometry(2.5, 0.022, 12, 100)
  const podiumRim = new THREE.Mesh(podiumRimGeo, podiumRingMat)
  podiumRim.rotation.x = Math.PI / 2
  podiumRim.position.y = -1.08
  scene.add(podiumRim)

  // Glow light from ring onto floor
  const podiumGlow = new THREE.PointLight(0xff0022, 2.2, 5)
  podiumGlow.position.set(0, -1.06, 0)
  scene.add(podiumGlow)

  // ── Drag rotation ──────────────────────────────────────────────────────
  let isDragging  = false
  let lastMouseX  = 0
  let lastMouseY  = 0
  let manualYaw   = 0
  let manualPitch = 0

  const BASE_R     = Math.sqrt(5 * 5 + 2.2 * 2.2 + 7 * 7)
  const BASE_THETA = Math.atan2(5, 7)
  const BASE_PHI   = Math.asin(2.2 / BASE_R)

  const onPointerDown = (e: PointerEvent) => {
    isDragging = true; lastMouseX = e.clientX; lastMouseY = e.clientY
    canvas.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e: PointerEvent) => {
    if (!isDragging) return
    const dx = e.clientX - lastMouseX
    const dy = e.clientY - lastMouseY
    lastMouseX = e.clientX; lastMouseY = e.clientY
    // horizontal: inverted – drag right orbits left
    manualYaw  -= dx * 0.007
    // vertical: inverted – drag up tilts camera down (natural pan feel)
    manualPitch = Math.max(-0.55, Math.min(0.55, manualPitch + dy * 0.004))
  }
  const onPointerUp = () => { isDragging = false }

  let zoomR = BASE_R
  const onWheel = (e: WheelEvent) => {
    zoomR = Math.max(3, Math.min(16, zoomR + e.deltaY * 0.01))
  }

  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup',   onPointerUp)
  canvas.addEventListener('pointercancel', onPointerUp)
  canvas.addEventListener('wheel', onWheel, { passive: true })

  // ── Model load ─────────────────────────────────────────────────────────
  let bikeGroup: THREE.Group | null = null
  let targetRotationY  = 0
  let currentRotationY = 0
  let bikeBaseY        = 0

  const loader = new GLTFLoader()

  loader.load(
    modelUrl,
    (gltf) => {
      bikeGroup = gltf.scene

      const box    = new THREE.Box3().setFromObject(bikeGroup)
      const size   = box.getSize(new THREE.Vector3())
      const maxDim = Math.max(size.x, size.y, size.z)
      bikeGroup.scale.setScalar(3.5 / maxDim)

      bikeGroup.updateMatrixWorld(true)
      const box2   = new THREE.Box3().setFromObject(bikeGroup)
      const center = box2.getCenter(new THREE.Vector3())
      bikeGroup.position.x -= center.x
      bikeGroup.position.z -= center.z
      bikeGroup.position.y -= box2.min.y + 1.2
      bikeBaseY = bikeGroup.position.y

      bikeGroup.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.castShadow = true
          child.receiveShadow = true
          const mats = Array.isArray(child.material) ? child.material : [child.material]
          mats.forEach((mat) => {
            if (mat instanceof THREE.MeshStandardMaterial) {
              mat.envMapIntensity = 1.8
              mat.roughness = Math.max(mat.roughness, 0.05)
              mat.needsUpdate = true
            }
          })
        }
      })

      scene.add(bikeGroup)
      onProgress(1)
      onLoaded()
    },
    (evt) => { onProgress(evt.total > 0 ? evt.loaded / evt.total : 0.5) },
    (err) => {
      console.warn('GLB load failed, using placeholder:', err)
      const group = new THREE.Group()
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x0055aa, metalness: 0.9, roughness: 0.12 })
      group.add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.55, 2.4), bodyMat))
      const wMat = new THREE.MeshStandardMaterial({ color: 0x111122, metalness: 0.95, roughness: 0.05 })
      const wGeo = new THREE.TorusGeometry(0.45, 0.09, 12, 32)
      const wF = new THREE.Mesh(wGeo, wMat); wF.position.set(0, -0.18, 0.95); group.add(wF)
      const wR = new THREE.Mesh(wGeo, wMat); wR.position.set(0, -0.18, -0.95); group.add(wR)
      group.position.y = 0; bikeBaseY = 0
      scene.add(group); bikeGroup = group
      onProgress(1); onLoaded()
    }
  )

  // ── Engine shake state ─────────────────────────────────────────────────
  let engineEffect = false
  let engineTimer  = 0

  const rotateToAngle       = (a: number) => { targetRotationY = a }
  const triggerEngineEffect = () => { engineEffect = true; engineTimer = 0 }

  // ── Animate ────────────────────────────────────────────────────────────
  const clock = new THREE.Clock()
  let animId  = 0

  const animate = () => {
    animId = requestAnimationFrame(animate)
    const delta = Math.min(clock.getDelta(), 0.05)
    const time  = clock.elapsedTime

    const engineIntensity = engineEffect ? Math.max(0, 1 - engineTimer / 1.5) : 0
    engineTimer += delta
    if (engineTimer >= 1.5) engineEffect = false

    currentRotationY += (targetRotationY - currentRotationY) * 0.05

    const theta = BASE_THETA + manualYaw
    const phi   = BASE_PHI   + manualPitch
    const r     = zoomR
    camera.position.set(
      r * Math.sin(theta) * Math.cos(phi),
      r * Math.sin(phi),
      r * Math.cos(theta) * Math.cos(phi)
    )
    camera.lookAt(0, 0.5, 0)

    if (bikeGroup) {
      bikeGroup.rotation.y = currentRotationY + Math.sin(time * 0.2) * 0.015
      bikeGroup.position.y = bikeBaseY
        + Math.sin(time * 0.8) * 0.004
        + engineIntensity * (Math.random() - 0.5) * 0.018
      bikeGroup.rotation.z =
        Math.cos(time * 0.5) * 0.002
        + engineIntensity * (Math.random() - 0.5) * 0.008
    }

    renderer.render(scene, camera)
  }

  animate()

  const handleResize = () => {
    const { w, h } = getSize()
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, false)
  }
  window.addEventListener('resize', handleResize)
  setTimeout(handleResize, 200)

  return {
    dispose: () => {
      cancelAnimationFrame(animId)
      window.removeEventListener('resize', handleResize)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup',   onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
      canvas.removeEventListener('wheel', onWheel)
      renderer.dispose()
    },
    rotateToAngle,
    triggerEngineEffect,
    setShowroomLights,
    setSpotlight,
  }
}
