import { Color, MathUtils } from 'three'

/** Fixed paper colours. Lighting changes with the time of day, paper does not. */
export const paper = {
  white: '#fffdf8',
  shade: '#dfe4f5',
  ink: '#0b1440',
  signal: '#ff4f2e',
  sun: '#ffc93c',
  cobalt: '#2450e0',
  rose: '#ffb3bd',
  leaf: '#1f9d74',
} as const

/** `day` runs 0 (morning) to 1 (night). It is the only time-of-day input in the app. */
export interface Mood {
  skyTop: Color
  /** Also the fog colour, so the sea dissolves into the horizon. */
  skyHorizon: Color
  sea: Color
  crest: Color
  sunColor: Color
  sunIntensity: number
  ambientIntensity: number
  /** Sun height in degrees. */
  sunElevation: number
  /** 0 to 1. Drives windows, lanterns, stars and the lighthouse beam. */
  lamps: number
}

interface MoodStop {
  readonly at: number
  readonly skyTop: string
  readonly skyHorizon: string
  readonly sea: string
  readonly crest: string
  readonly sunColor: string
  readonly sunIntensity: number
  readonly ambientIntensity: number
  readonly sunElevation: number
  readonly lamps: number
}

const STOPS: readonly [MoodStop, ...MoodStop[]] = [
  { at: 0, skyTop: '#f58fa6', skyHorizon: '#ffd0d2', sea: '#1f49dc', crest: '#5f86ff', sunColor: '#fff0dc', sunIntensity: 2.6, ambientIntensity: 1.5, sunElevation: 34, lamps: 0 },
  { at: 0.28, skyTop: '#4fb2f0', skyHorizon: '#d3efff', sea: '#1468dc', crest: '#58a9ff', sunColor: '#ffffff', sunIntensity: 3.0, ambientIntensity: 1.6, sunElevation: 52, lamps: 0 },
  { at: 0.54, skyTop: '#f79a3a', skyHorizon: '#ffe2a6', sea: '#0c7288', crest: '#3fb3ae', sunColor: '#ffd89a', sunIntensity: 2.9, ambientIntensity: 1.3, sunElevation: 24, lamps: 0.15 },
  { at: 0.8, skyTop: '#472c86', skyHorizon: '#ff7f70', sea: '#2b2f9c', crest: '#7a6be8', sunColor: '#ffab8a', sunIntensity: 2.2, ambientIntensity: 1.2, sunElevation: 13, lamps: 0.7 },
  { at: 1, skyTop: '#070b2a', skyHorizon: '#22327c', sea: '#0c1a63', crest: '#3c58cf', sunColor: '#a9bcff', sunIntensity: 1.5, ambientIntensity: 1.25, sunElevation: 38, lamps: 1 },
]

export function createMood(): Mood {
  return {
    skyTop: new Color(),
    skyHorizon: new Color(),
    sea: new Color(),
    crest: new Color(),
    sunColor: new Color(),
    sunIntensity: 0,
    ambientIntensity: 0,
    sunElevation: 0,
    lamps: 0,
  }
}

const scratch = new Color()

/** Writes the mood for `day` into `out`. Allocation-free, safe to call every frame. */
export function sampleMood(day: number, out: Mood): void {
  const t = MathUtils.clamp(day, 0, 1)
  let from = STOPS[0]
  let to = STOPS[0]
  for (const stop of STOPS) {
    to = stop
    if (stop.at >= t) break
    from = stop
  }
  const span = to.at - from.at
  const k = span === 0 ? 0 : MathUtils.smoothstep((t - from.at) / span, 0, 1)
  for (const key of ['skyTop', 'skyHorizon', 'sea', 'crest', 'sunColor'] as const) {
    out[key].set(from[key]).lerp(scratch.set(to[key]), k)
  }
  for (const key of ['sunIntensity', 'ambientIntensity', 'sunElevation', 'lamps'] as const) {
    out[key] = MathUtils.lerp(from[key], to[key], k)
  }
}
