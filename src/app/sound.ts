import { MathUtils } from 'three'
import { topSpeed } from '../game/sailing'
import { isles } from '../world/layout'
import gullFourUrl from '../assets/sound/gull-four.mp3?url'
import gullLongUrl from '../assets/sound/gull-long.mp3?url'
import gullOneUrl from '../assets/sound/gull-one.mp3?url'
import gullTwoUrl from '../assets/sound/gull-two.mp3?url'
import seaUrl from '../assets/sound/sea.mp3?url'

const SOUND_KEY = 'portfolio.sound'
const GULL_URLS = [gullOneUrl, gullTwoUrl, gullFourUrl, gullLongUrl]
/** The recording loops seamlessly between these two points, not at its raw ends. */
const LOOP_START = 0.25
const LOOP_END = 40.25
/** Fade-in and fade-out as setTargetAtTime time constants: about a third of the fade each. */
const FADE_IN = 0.5
const FADE_OUT = 0.1
/** After a fade-out this long the context is silent and can be suspended. */
const SUSPEND_AFTER = 0.5
const FIRST_GULL = 2

function loadWanted(): boolean {
  try {
    return window.localStorage.getItem(SOUND_KEY) !== 'off'
  } catch {
    return true
  }
}

function saveWanted(wanted: boolean): void {
  try {
    window.localStorage.setItem(SOUND_KEY, wanted ? 'on' : 'off')
  } catch {
    // Storage can be blocked. The choice still holds for this visit.
  }
}

export interface Ambience {
  /** 1 beside an isle's shoreline, 0 on open sea. */
  shore: number
  /** 1 at full speed, 0 at rest. */
  wake: number
}

export function ambienceAt(x: number, z: number, speed: number): Ambience {
  let nearest = Infinity
  for (const isle of Object.values(isles)) nearest = Math.min(nearest, Math.hypot(x - isle.x, z - isle.z) - isle.radius)
  return {
    shore: 1 - MathUtils.smoothstep(nearest, 5, 45),
    wake: MathUtils.clamp(speed / topSpeed, 0, 1),
  }
}

interface Layer {
  offset: number
  filter: BiquadFilterType
  frequency: number
  rate: number
  pan: number
  level: (ambience: Ambience) => number
}

/** Three passes over one recording, each coloured and placed differently, so one file sounds like a coast. */
const layers: readonly Layer[] = [
  { offset: 3, filter: 'lowpass', frequency: 1600, rate: 1, pan: -0.25, level: () => 0.8 },
  { offset: 17, filter: 'highpass', frequency: 200, rate: 1, pan: 0.25, level: ({ shore }) => 0.7 * shore },
  { offset: 29, filter: 'highpass', frequency: 1200, rate: 1.2, pan: 0, level: ({ wake }) => 0.5 * wake },
]

interface Graph {
  master: GainNode
  gains: GainNode[]
  gulls: AudioBuffer[]
}

export interface Sound {
  update(dt: number, x: number, z: number, speed: number): void
}

async function fetchBuffer(context: AudioContext, url: string): Promise<AudioBuffer> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: ${response.status}`)
  return context.decodeAudioData(await response.arrayBuffer())
}

function between(low: number, high: number): number {
  return low + (high - low) * Math.random()
}

export function createSound(button: HTMLButtonElement): Sound {
  let wanted = loadWanted()
  let context: AudioContext | null = null
  let graph: Graph | null = null
  let loading = false
  let level = 0
  let silent = 0
  let gullIn = FIRST_GULL
  let lastGull = -1

  const audible = (): boolean => wanted && context?.state === 'running'

  function render(): void {
    const on = audible()
    button.setAttribute('aria-pressed', String(on))
    button.title = on ? 'Turn sound off' : 'Turn sound on'
  }

  function build(ctx: AudioContext, sea: AudioBuffer, gulls: AudioBuffer[]): Graph {
    const master = ctx.createGain()
    master.gain.value = 0
    master.connect(ctx.destination)
    const gains = layers.map((layer) => {
      const source = ctx.createBufferSource()
      source.buffer = sea
      source.loop = true
      source.loopStart = LOOP_START
      source.loopEnd = LOOP_END
      source.playbackRate.value = layer.rate
      const filter = ctx.createBiquadFilter()
      filter.type = layer.filter
      filter.frequency.value = layer.frequency
      const panner = ctx.createStereoPanner()
      panner.pan.value = layer.pan
      const gain = ctx.createGain()
      gain.gain.value = 0
      source.connect(filter).connect(panner).connect(gain).connect(master)
      source.start(0, layer.offset)
      return gain
    })
    return { master, gains, gulls }
  }

  async function load(ctx: AudioContext): Promise<void> {
    loading = true
    try {
      const [sea, ...gulls] = await Promise.all([seaUrl, ...GULL_URLS].map((url) => fetchBuffer(ctx, url)))
      if (!sea) throw new Error('sea.mp3 did not decode')
      graph = build(ctx, sea, gulls)
    } catch {
      // Offline or undecodable. Show OFF, and the next click tries again.
      wanted = false
    } finally {
      loading = false
      render()
    }
  }

  /** Safe to call at any time. Where the browser blocks autoplay, the context waits and the next gesture resumes it. */
  function engage(): void {
    if (!wanted) return
    if (!context) {
      context = new AudioContext()
      context.addEventListener('statechange', render)
    }
    context.resume().catch(() => {})
    if (!graph && !loading) void load(context)
    render()
  }

  function gull(ctx: AudioContext, graph: Graph, shore: number): void {
    let pick = Math.floor(Math.random() * graph.gulls.length)
    if (pick === lastGull) pick = (pick + 1) % graph.gulls.length
    lastGull = pick
    const source = ctx.createBufferSource()
    source.buffer = graph.gulls[pick] ?? null
    source.playbackRate.value = between(0.94, 1.06)
    const panner = ctx.createStereoPanner()
    panner.pan.value = between(-0.8, 0.8)
    const gain = ctx.createGain()
    gain.gain.value = MathUtils.lerp(0.18, 0.45, shore * between(0.5, 1))
    source.connect(panner).connect(gain).connect(graph.master)
    source.start()
  }

  button.hidden = false
  render()

  button.addEventListener('click', () => {
    wanted = !audible()
    saveWanted(wanted)
    if (wanted) engage()
    else render()
  })

  const gesture = (event: Event): void => {
    if (event.target instanceof Node && button.contains(event.target)) return
    if (wanted && context?.state !== 'running') engage()
  }
  window.addEventListener('pointerup', gesture)
  window.addEventListener('keydown', gesture)

  // The render loop stops with the tab, so update cannot do this.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) context?.suspend().catch(() => {})
    else engage()
  })
  // A tab opened in the background stays quiet until it is seen.
  if (!document.hidden) engage()

  return {
    update(dt, x, z, speed) {
      if (!context || !graph) return
      const ambience = ambienceAt(x, z, speed)
      const now = context.currentTime
      const on = audible()

      const next = on ? 1 : 0
      if (next !== level) {
        level = next
        graph.master.gain.setTargetAtTime(next, now, next ? FADE_IN : FADE_OUT)
      }

      if (on) {
        silent = 0
        layers.forEach((layer, i) => graph?.gains[i]?.gain.setTargetAtTime(layer.level(ambience), now, 0.3))
        gullIn -= dt
        if (gullIn <= 0) {
          gull(context, graph, ambience.shore)
          gullIn = MathUtils.lerp(between(9, 18), between(5, 10), ambience.shore)
        }
      } else if (context.state === 'running') {
        silent += dt
        if (silent > SUSPEND_AFTER) {
          silent = 0
          context.suspend().catch(() => {})
        }
      }
    },
  }
}
