import {
  AmbientLight,
  Color,
  DirectionalLight,
  Fog,
  MathUtils,
  NoToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three'
import type { Frame } from '../core/prop'
import { createMood, sampleMood, type Mood } from '../core/palette'

/** Direction of the key light, radians from +x toward -z. It leans in from the front so the camera sees lit paper, not the back of it. */
export const sunAzimuth = -1.1

export interface Stage {
  readonly scene: Scene
  readonly camera: PerspectiveCamera
  readonly mood: Mood
  readonly renderer: WebGLRenderer
  /** Applies `day` to the sky colours, lights and fog. Shadows follow (x, z). */
  light(day: number, x: number, z: number): void
  onFrame(update: (frame: Frame) => void): void
  start(): void
  /** Advances by `seconds` of simulated time without waiting for the display. */
  advance(seconds: number): void
  stats(): { fps: number; drawCalls: number; pixelRatio: number }
  onContextLost(listener: () => void): void
  resize(): void
}

const SHADOW_SPAN = 60
const MAX_RATIO = 2
const MIN_RATIO = 0.75

export function createStage(canvas: HTMLCanvasElement): Stage | null {
  // Probe on a throwaway canvas so a missing GPU stays quiet and the page falls back to its static sea.
  if (!document.createElement('canvas').getContext('webgl2')) return null
  let renderer: WebGLRenderer
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  } catch {
    return null
  }
  renderer.toneMapping = NoToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  let pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_RATIO)
  renderer.setPixelRatio(pixelRatio)

  const scene = new Scene()
  const mood = createMood()
  sampleMood(0, mood)
  const background = new Color().copy(mood.skyHorizon)
  scene.background = background
  const fog = new Fog(mood.skyHorizon.getHex(), 80, 270)
  scene.fog = fog

  const camera = new PerspectiveCamera(42, 1, 0.5, 700)
  scene.add(camera)

  const sun = new DirectionalLight(0xffffff, 1)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  const cam = sun.shadow.camera
  cam.left = -SHADOW_SPAN
  cam.right = SHADOW_SPAN
  cam.top = SHADOW_SPAN
  cam.bottom = -SHADOW_SPAN
  cam.near = 10
  cam.far = 260
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.35
  scene.add(sun, sun.target)
  const ambient = new AmbientLight(0xffffff, 1)
  scene.add(ambient)

  const white = new Color('#ffffff')
  const sunDir = new Vector3()
  const focus = new Vector3()

  function light(day: number, x: number, z: number): void {
    sampleMood(day, mood)
    background.copy(mood.skyHorizon)
    fog.color.copy(mood.skyHorizon)
    sun.color.copy(mood.sunColor)
    sun.intensity = mood.sunIntensity
    ambient.color.copy(mood.skyHorizon).lerp(white, 0.6)
    ambient.intensity = mood.ambientIntensity
    const e = MathUtils.degToRad(Math.max(mood.sunElevation, 14))
    sunDir.set(Math.cos(sunAzimuth) * Math.cos(e), Math.sin(e), -Math.sin(sunAzimuth) * Math.cos(e))
    focus.set(x, 0, z)
    sun.target.position.copy(focus)
    sun.position.copy(focus).addScaledVector(sunDir, 150)
  }

  let updater: (frame: Frame) => void = () => {}
  let time = 0
  let last = 0
  let running = false
  let slowFor = 0
  let fps = 60
  const frame = { time: 0, dt: 0, mood }

  function step(dt: number): void {
    time += dt
    frame.time = time
    frame.dt = dt
    updater(frame)
    renderer.info.reset()
    renderer.render(scene, camera)
  }

  function tick(now: number): void {
    requestAnimationFrame(tick)
    if (document.hidden) {
      last = 0
      return
    }
    const raw = last === 0 ? 1 / 60 : (now - last) / 1000
    last = now
    const dt = Math.min(raw, 0.05)
    fps = MathUtils.lerp(fps, 1 / Math.max(raw, 1e-3), 0.05)
    // Ease off the pixel ratio when frames stay slow. It never climbs back, so it cannot flap.
    slowFor = fps < 42 ? slowFor + raw : 0
    if (slowFor > 1.5 && pixelRatio > MIN_RATIO) {
      pixelRatio = Math.max(MIN_RATIO, pixelRatio - 0.25)
      renderer.setPixelRatio(pixelRatio)
      slowFor = 0
    }
    step(dt)
  }

  let width = 0
  let height = 0
  function resize(): void {
    const w = canvas.clientWidth || window.innerWidth
    const h = canvas.clientHeight || window.innerHeight
    if (w === width && h === height) return
    width = w
    height = h
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  window.addEventListener('resize', resize)
  resize()

  renderer.info.autoReset = false

  return {
    scene,
    camera,
    mood,
    renderer,
    light,
    onFrame: (update) => {
      updater = update
    },
    start: () => {
      if (running) return
      running = true
      // The canvas has no size of its own until the page shows it.
      resize()
      requestAnimationFrame(tick)
    },
    advance: (seconds) => {
      for (let t = 0; t < seconds; t += 1 / 60) step(Math.min(1 / 60, seconds - t))
    },
    stats: () => ({ fps, drawCalls: renderer.info.render.calls, pixelRatio }),
    onContextLost: (listener) => {
      canvas.addEventListener('webglcontextlost', (event) => {
        event.preventDefault()
        listener()
      })
    },
    resize,
  }
}
