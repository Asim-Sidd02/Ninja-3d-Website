import { useEffect, useRef, useState, useCallback } from 'react'
import { initThreeScene, SceneController } from './three-scene'

const ANGLES = [
  { label: 'SIDE',  angle: Math.PI / 2 },
  { label: 'FRONT', angle: 0 },
  { label: 'REAR',  angle: Math.PI },
  { label: 'TOP',   angle: -Math.PI / 3 },
]

const STATS = [
  { label: 'POWER',     value: '310', unit: 'hp' },
  { label: 'TOP SPEED', value: '299', unit: 'km/h' },
  { label: '0 – 100',   value: '2.8', unit: 's' },
  { label: 'TORQUE',    value: '165', unit: 'nm' },
]

// ─────────────────────────────────────────────────────────────────────────────
//  Kawasaki Ninja H2R – Realistic engine-start sound (Web Audio API)
// ─────────────────────────────────────────────────────────────────────────────
function playEngineStart() {
  const AudioCtx = window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  const ctx = new AudioCtx()
  const now = ctx.currentTime

  const master = ctx.createGain()
  master.gain.setValueAtTime(0.0, now)
  master.gain.linearRampToValueAtTime(0.92, now + 0.05)
  master.gain.setValueAtTime(0.92, now + 3.6)
  master.gain.linearRampToValueAtTime(0.0, now + 5.2)
  master.connect(ctx.destination)

  const makeNoise = (duration: number) => {
    const len = Math.ceil(ctx.sampleRate * duration)
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const d   = buf.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    return buf
  }

  const makeDistortionCurve = (amount: number) => {
    const n   = 512
    const cur = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1
      cur[i]  = ((Math.PI + amount) * x) / (Math.PI + amount * Math.abs(x))
    }
    return cur
  }

  const starterOsc = ctx.createOscillator()
  starterOsc.type = 'sawtooth'
  starterOsc.frequency.setValueAtTime(42, now)
  starterOsc.frequency.linearRampToValueAtTime(78, now + 0.5)

  const crankOsc = ctx.createOscillator()
  crankOsc.type = 'sawtooth'
  crankOsc.frequency.setValueAtTime(130, now + 0.18)
  crankOsc.frequency.linearRampToValueAtTime(60, now + 0.44)

  const starterLP = ctx.createBiquadFilter()
  starterLP.type = 'lowpass'
  starterLP.frequency.value = 600
  starterLP.Q.value = 1.2

  const starterGain = ctx.createGain()
  starterGain.gain.setValueAtTime(0.0, now)
  starterGain.gain.linearRampToValueAtTime(0.28, now + 0.06)
  starterGain.gain.setValueAtTime(0.28, now + 0.40)
  starterGain.gain.linearRampToValueAtTime(0.0, now + 0.52)

  const crankGain = ctx.createGain()
  crankGain.gain.setValueAtTime(0.0, now + 0.16)
  crankGain.gain.linearRampToValueAtTime(0.18, now + 0.22)
  crankGain.gain.linearRampToValueAtTime(0.0, now + 0.46)

  starterOsc.connect(starterLP)
  crankOsc.connect(starterLP)
  starterLP.connect(starterGain)
  starterLP.connect(crankGain)
  starterGain.connect(master)
  crankGain.connect(master)

  starterOsc.start(now);         starterOsc.stop(now + 0.55)
  crankOsc.start(now + 0.16);   crankOsc.stop(now + 0.50)

  const bangNoise = ctx.createBufferSource()
  bangNoise.buffer = makeNoise(0.30)

  const bangBP = ctx.createBiquadFilter()
  bangBP.type = 'bandpass'
  bangBP.frequency.setValueAtTime(140, now + 0.44)
  bangBP.frequency.linearRampToValueAtTime(90, now + 0.70)
  bangBP.Q.value = 0.8

  const bangWave = ctx.createWaveShaper()
  bangWave.curve = makeDistortionCurve(180)

  const bangGain = ctx.createGain()
  bangGain.gain.setValueAtTime(0.0, now + 0.43)
  bangGain.gain.linearRampToValueAtTime(1.1, now + 0.45)
  bangGain.gain.exponentialRampToValueAtTime(0.001, now + 0.76)

  bangNoise.connect(bangBP)
  bangBP.connect(bangWave)
  bangWave.connect(bangGain)
  bangGain.connect(master)
  bangNoise.start(now + 0.44)

  const osc1 = ctx.createOscillator(); osc1.type = 'sawtooth'
  osc1.frequency.setValueAtTime(58, now + 0.48)
  osc1.frequency.exponentialRampToValueAtTime(310, now + 1.10)
  osc1.frequency.exponentialRampToValueAtTime(98,  now + 1.80)
  osc1.frequency.setValueAtTime(98, now + 5.0)

  const osc2 = ctx.createOscillator(); osc2.type = 'sawtooth'
  osc2.frequency.setValueAtTime(116, now + 0.48)
  osc2.frequency.exponentialRampToValueAtTime(620, now + 1.10)
  osc2.frequency.exponentialRampToValueAtTime(196, now + 1.80)
  osc2.frequency.setValueAtTime(196, now + 5.0)

  const osc3 = ctx.createOscillator(); osc3.type = 'square'
  osc3.frequency.setValueAtTime(232, now + 0.48)
  osc3.frequency.exponentialRampToValueAtTime(1240, now + 1.10)
  osc3.frequency.exponentialRampToValueAtTime(392,  now + 1.80)
  osc3.frequency.setValueAtTime(392, now + 5.0)

  const osc4 = ctx.createOscillator(); osc4.type = 'sawtooth'
  osc4.frequency.setValueAtTime(348, now + 0.48)
  osc4.frequency.exponentialRampToValueAtTime(1860, now + 1.10)
  osc4.frequency.exponentialRampToValueAtTime(588,  now + 1.80)
  osc4.frequency.setValueAtTime(588, now + 5.0)

  const g1 = ctx.createGain(); g1.gain.value = 1.00
  const g2 = ctx.createGain(); g2.gain.value = 0.80
  const g3 = ctx.createGain(); g3.gain.value = 0.35
  const g4 = ctx.createGain(); g4.gain.value = 0.18

  const preDist = ctx.createGain(); preDist.gain.value = 1.0
  osc1.connect(g1); g1.connect(preDist)
  osc2.connect(g2); g2.connect(preDist)
  osc3.connect(g3); g3.connect(preDist)
  osc4.connect(g4); g4.connect(preDist)

  const distort = ctx.createWaveShaper()
  distort.curve = makeDistortionCurve(260)
  distort.oversample = '4x'
  preDist.connect(distort)

  const engineLP = ctx.createBiquadFilter()
  engineLP.type = 'lowpass'
  engineLP.frequency.setValueAtTime(1800, now + 0.48)
  engineLP.frequency.exponentialRampToValueAtTime(4200, now + 1.10)
  engineLP.frequency.exponentialRampToValueAtTime(1400, now + 1.80)
  engineLP.Q.value = 1.5
  distort.connect(engineLP)

  const lfo = ctx.createOscillator(); lfo.type = 'sine'
  lfo.frequency.setValueAtTime(0, now + 0.48)
  lfo.frequency.linearRampToValueAtTime(6, now + 1.80)
  lfo.frequency.setValueAtTime(13, now + 2.0)

  const lfoGain = ctx.createGain()
  lfoGain.gain.setValueAtTime(0, now + 0.48)
  lfoGain.gain.linearRampToValueAtTime(280, now + 2.0)
  lfoGain.gain.setValueAtTime(280, now + 5.0)

  lfo.connect(lfoGain)
  lfoGain.connect(engineLP.frequency)
  lfo.start(now + 0.48); lfo.stop(now + 5.3)

  const engGain = ctx.createGain()
  engGain.gain.setValueAtTime(0.0, now + 0.46)
  engGain.gain.linearRampToValueAtTime(0.62, now + 0.55)
  engGain.gain.linearRampToValueAtTime(0.80, now + 1.10)
  engGain.gain.linearRampToValueAtTime(0.52, now + 1.80)
  engGain.gain.setValueAtTime(0.52, now + 3.6)
  engGain.gain.linearRampToValueAtTime(0.0, now + 5.2)

  engineLP.connect(engGain)
  engGain.connect(master)

  osc1.start(now + 0.48); osc1.stop(now + 5.3)
  osc2.start(now + 0.48); osc2.stop(now + 5.3)
  osc3.start(now + 0.48); osc3.stop(now + 5.3)
  osc4.start(now + 0.48); osc4.stop(now + 5.3)

  ;[1.15, 1.28, 1.38, 1.50].forEach((t, i) => {
    const popNoise = ctx.createBufferSource()
    popNoise.buffer = makeNoise(0.14)

    const popBP = ctx.createBiquadFilter()
    popBP.type = 'bandpass'
    popBP.frequency.value = 110 + i * 18
    popBP.Q.value = 1.0

    const popShape = ctx.createWaveShaper()
    popShape.curve = makeDistortionCurve(400)

    const popGain = ctx.createGain()
    const vol = 0.55 - i * 0.10
    popGain.gain.setValueAtTime(0, now + t - 0.005)
    popGain.gain.linearRampToValueAtTime(vol, now + t + 0.008)
    popGain.gain.exponentialRampToValueAtTime(0.001, now + t + 0.13)

    popNoise.connect(popBP)
    popBP.connect(popShape)
    popShape.connect(popGain)
    popGain.connect(master)
    popNoise.start(now + t)
  })

  const idleNoise = ctx.createBufferSource()
  idleNoise.buffer = makeNoise(4.0)
  idleNoise.loop = true

  const idleLP = ctx.createBiquadFilter()
  idleLP.type = 'lowpass'
  idleLP.frequency.value = 320
  idleLP.Q.value = 0.5

  const idleGain = ctx.createGain()
  idleGain.gain.setValueAtTime(0.0, now + 1.80)
  idleGain.gain.linearRampToValueAtTime(0.07, now + 2.2)
  idleGain.gain.setValueAtTime(0.07, now + 3.6)
  idleGain.gain.linearRampToValueAtTime(0.0, now + 5.2)

  idleNoise.connect(idleLP)
  idleLP.connect(idleGain)
  idleGain.connect(master)
  idleNoise.start(now + 1.80)

  setTimeout(() => {
    try { idleNoise.stop() } catch (_) {}
    ctx.close()
  }, 5600)
}

// ─────────────────────────────────────────────────────────────────────────────

function LoadingScreen({ progress, hidden }: { progress: number; hidden: boolean }) {
  return (
    <div className={`loader${hidden ? ' loader--hidden' : ''}`}>
      <p className="loader__label">NINJA H2R</p>
      <div className="loader__bar">
        <div className="loader__fill" style={{ width: `${progress * 100}%` }} />
      </div>
      <p className="loader__pct">{Math.round(progress * 100)}%</p>
    </div>
  )
}

// ── Light toggle button component ─────────────────────────────────────────────
function LightToggle({
  label,
  icon,
  active,
  onClick,
}: {
  label: string
  icon: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      className={`light-btn${active ? ' light-btn--on' : ' light-btn--off'}`}
      onClick={onClick}
      title={`${active ? 'Turn off' : 'Turn on'} ${label}`}
    >
      <span className="light-btn__icon">{icon}</span>
      <span className="light-btn__label">{label}</span>
      <span className={`light-btn__dot${active ? ' light-btn__dot--on' : ''}`} />
    </button>
  )
}

export default function App() {
  const canvasRef  = useRef<HTMLCanvasElement>(null)
  const sceneRef   = useRef<SceneController | null>(null)
  const [loadProgress, setLoadProgress] = useState(0)
  const [loaded, setLoaded]             = useState(false)
  const [activeAngle, setActiveAngle]   = useState(0)

  // Light states
  const [showroomOn, setShowroomOn] = useState(true)
  const [spotlightOn, setSpotlightOn] = useState(true)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctrl = initThreeScene(
      canvas,
      '/kawashaki_ninja_h2.glb',
      setLoadProgress,
      () => { setLoadProgress(1); setTimeout(() => setLoaded(true), 600) }
    )
    sceneRef.current = ctrl
    ctrl.setShowroomLights(true)
    ctrl.setSpotlight(true)
    return () => ctrl.dispose()
  }, [])

  const switchAngle = (idx: number) => {
    setActiveAngle(idx)
    sceneRef.current?.rotateToAngle(ANGLES[idx].angle)
  }

  const fireEngine = useCallback(() => {
    sceneRef.current?.triggerEngineEffect()
    playEngineStart()
  }, [])

  const toggleShowroom = useCallback(() => {
    const next = !showroomOn
    setShowroomOn(next)
    sceneRef.current?.setShowroomLights(next)
  }, [showroomOn])

  const toggleSpotlight = useCallback(() => {
    const next = !spotlightOn
    setSpotlightOn(next)
    sceneRef.current?.setSpotlight(next)
  }, [spotlightOn])

  return (
    <div className="app">
      <LoadingScreen progress={loadProgress} hidden={loaded} />

      <canvas ref={canvasRef} className="main-canvas" />

      {/* Top bar */}
      <header className="topbar">
        <div className="topbar__left">
          <span className="topbar__brand">KAWASAKI</span>
          <span className="topbar__model">NINJA H2R</span>
        </div>
        <button className="btn btn--engine" onClick={fireEngine}>
          <span className="btn__icon">▶</span>
          START ENGINE
        </button>
      </header>

      {/* ── Light Controls Panel ──────────────────────────────────────── */}
      <aside className="light-panel">
        <p className="light-panel__title">LIGHTING</p>
        <LightToggle
          label="SHOWROOM"
          icon="💡"
          active={showroomOn}
          onClick={toggleShowroom}
        />
        <LightToggle
          label="SPOTLIGHT"
          icon="🔦"
          active={spotlightOn}
          onClick={toggleSpotlight}
        />
      </aside>

      {/* Bottom HUD */}
      <footer className="hud">
        <div className="hud__stats">
          {STATS.map(s => (
            <div key={s.label} className="hud__stat">
              <span className="hud__stat-value">
                {s.value}<em>{s.unit}</em>
              </span>
              <span className="hud__stat-label">{s.label}</span>
            </div>
          ))}
        </div>

        <div className="hud__right">
          <div className="hud__angles">
            {ANGLES.map((a, i) => (
              <button
                key={a.label}
                className={`angle-btn${activeAngle === i ? ' angle-btn--active' : ''}`}
                onClick={() => switchAngle(i)}
              >
                {a.label}
              </button>
            ))}
          </div>
          <p className="hud__hint">DRAG · SCROLL TO ZOOM</p>
        </div>
      </footer>
    </div>
  )
}
