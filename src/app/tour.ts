import { CatmullRomCurve3, MathUtils, Vector3 } from 'three'
import type { ChapterId } from '../content/profile'
import { boatStart, isles } from '../world/layout'

/** The boat's course. Control points 3, 5, 7 and the last are the four stops, 8 to 10 are the gates. */
const course: readonly (readonly [number, number])[] = [
  [boatStart.x, boatStart.z],
  [24, 8],
  [38, -14],
  [38, -30],
  [36, -72],
  [22, -88],
  [-6, -94],
  [-24, -80],
  [-34, -52],
  [-46, -39],
  [-58, -27],
  [-64, -21],
]

const DIVISIONS = 200
const curve = new CatmullRomCurve3(
  course.map(([x, z]) => new Vector3(x, 0, z)),
  false,
  'centripetal',
)
curve.arcLengthDivisions = DIVISIONS * (course.length - 1)
const lengths = curve.getLengths()
const total = lengths[lengths.length - 1] ?? 1
const uAt = (control: number): number => (lengths[control * DIVISIONS] ?? total) / total

export const stopIds = ['frontend', 'backend', 'ai', 'cicd'] as const satisfies readonly ChapterId[]
/** Scroll progress at which each chapter's card is on screen and the boat is at rest. */
export const stopProgress = [0.2, 0.42, 0.64, 0.86] as const
const stopControl = [3, 5, 7, course.length - 1] as const
/** Which side of a wide screen the card sits on, -1 left and 1 right. The subject takes the other side. */
const cardSides = [-1, 1, -1, 1] as const

/** The closing card sits opposite the lighthouse card, so the last camera swings across with it. */
function sideAt(stop: number, p: number): number {
  const side = cardSides[stop] ?? 0
  return stop === cardSides.length - 1 ? MathUtils.lerp(side, -side, MathUtils.smoothstep(p, 0.91, 0.99)) : side
}

const DWELL = 0.04
const stopU = stopControl.map(uAt)
const gateU = [8, 9, 10].map(uAt)

// Progress to distance along the curve: the boat rests at a stop while its card is read, then eases to the next.
const knots: readonly (readonly [number, number])[] = [
  [0, 0],
  [stopProgress[0] - DWELL, stopU[0] ?? 0],
  [stopProgress[0] + DWELL, stopU[0] ?? 0],
  [stopProgress[1] - DWELL, stopU[1] ?? 0],
  [stopProgress[1] + DWELL, stopU[1] ?? 0],
  [stopProgress[2] - DWELL, stopU[2] ?? 0],
  [stopProgress[2] + DWELL, stopU[2] ?? 0],
  [stopProgress[3] - DWELL, 1],
  [1, 1],
]

const easeInOut = (t: number): number => 0.5 - 0.5 * Math.cos(Math.PI * t)

export function distanceAt(progress: number): number {
  const p = MathUtils.clamp(progress, 0, 1)
  for (let i = 1; i < knots.length; i++) {
    const [p1, u1] = knots[i] ?? [1, 1]
    if (p <= p1) {
      const [p0, u0] = knots[i - 1] ?? [0, 0]
      return p1 === p0 ? u1 : MathUtils.lerp(u0, u1, easeInOut((p - p0) / (p1 - p0)))
    }
  }
  return 1
}

/** Each stop sits on a palette stop. In between, two inks mix and look muddy, so the boat sails through that. */
const dayKnots = [0, 0.28, 0.54, 0.8, 1, 1] as const
const dayAt = [0, ...stopProgress, 1] as const
function dayOfProgress(p: number): number {
  for (let i = 1; i < dayAt.length; i++) {
    const p1 = dayAt[i] ?? 1
    if (p <= p1) {
      const p0 = dayAt[i - 1] ?? 0
      return MathUtils.lerp(dayKnots[i - 1] ?? 0, dayKnots[i] ?? 1, MathUtils.smoothstep(p, p0, p1))
    }
  }
  return 1
}

export interface CameraPose {
  px: number
  py: number
  pz: number
  tx: number
  ty: number
  tz: number
}

export interface TourPose {
  x: number
  z: number
  heading: number
  day: number
  gatesPassed: number
  /** Lighthouse lit amount, 0 to 1. */
  lit: number
  /** The stop whose framing is blended in, or -1 on the open sea. */
  stop: number
  /** 0 on the open sea, 1 when the camera is fully on a stop. */
  stopWeight: number
  /** -1 card on the left, 1 on the right, 0 none. */
  cardSide: number
  camera: CameraPose
}

export const createTourPose = (): TourPose => ({
  x: 0,
  z: 0,
  heading: 0,
  day: 0,
  gatesPassed: 0,
  lit: 0,
  stop: -1,
  stopWeight: 0,
  cardSide: 0,
  camera: { px: 0, py: 0, pz: 0, tx: 0, ty: 0, tz: 0 },
})

const point = new Vector3()
const tangent = new Vector3()

const HERO = { px: -3.5, py: 10.5, pz: 36, tx: -0.6, ty: 5.2, tz: -4 } as const

export function tourAt(progress: number, out: TourPose): void {
  const p = MathUtils.clamp(progress, 0, 1)
  const u = distanceAt(p)
  curve.getPointAt(u, point)
  curve.getTangentAt(u, tangent)
  out.x = point.x
  out.z = point.z
  out.heading = Math.atan2(-tangent.z, tangent.x)
  out.day = dayOfProgress(p)

  out.gatesPassed = 0
  for (const g of gateU) if (u >= g) out.gatesPassed++
  const lastGate = gateU[gateU.length - 1] ?? 1
  out.lit = MathUtils.smoothstep(u, lastGate, 1)

  // Which stop is nearest, and how fully the camera is on it.
  let stop = -1
  let weight = 0
  for (let i = 0; i < stopProgress.length; i++) {
    const at = stopProgress[i] ?? 0
    const w = i === stopProgress.length - 1 && p > at
      ? 1
      : 1 - MathUtils.smoothstep(Math.abs(p - at), 0.02, 0.1)
    if (w > weight) {
      weight = w
      stop = i
    }
  }
  out.stop = stop
  out.stopWeight = weight
  out.cardSide = stop < 0 ? 0 : sideAt(stop, p) * weight

  frame(p, out, stop, weight)
}

const framePos = new Vector3()
const frameTarget = new Vector3()

function frame(p: number, out: TourPose, stop: number, weight: number): void {
  const dx = Math.cos(out.heading)
  const dz = -Math.sin(out.heading)
  // On the open sea: behind and a little to the side, looking ahead of the bow.
  framePos.set(out.x - dx * 17 - dz * 5, 9, out.z - dz * 17 + dx * 5)
  frameTarget.set(out.x + dx * 7, 1.5, out.z + dz * 7)

  if (stop >= 0 && weight > 0) {
    const isle = isles[stopIds[stop] ?? 'frontend']
    let vx = out.x - isle.x
    let vz = out.z - isle.z
    const away = Math.hypot(vx, vz) || 1
    vx /= away
    vz /= away
    if (stop === stopIds.length - 1) {
      // Parked at the lighthouse: stand clear of the last gate, then drift slowly round as the page ends.
      const a = 0.8 + 0.4 * MathUtils.clamp((p - (stopProgress[3] ?? 1)) / (1 - (stopProgress[3] ?? 1)), 0, 1)
      const c = Math.cos(a)
      const s = Math.sin(a)
      const rx = vx * c - vz * s
      vz = vx * s + vz * c
      vx = rx
    }
    const lighthouse = stop === stopIds.length - 1
    const back = lighthouse ? 28 : 21
    const side = sideAt(stop, p) * 4
    const tall = lighthouse ? 7.6 : 4.5
    const sx = out.x + vx * back - vz * side
    const sz = out.z + vz * back + vx * side
    const tx = MathUtils.lerp(out.x, isle.x, 0.5)
    const tz = MathUtils.lerp(out.z, isle.z, 0.5)
    framePos.x = MathUtils.lerp(framePos.x, sx, weight)
    framePos.y = MathUtils.lerp(framePos.y, lighthouse ? 12 : 9, weight)
    framePos.z = MathUtils.lerp(framePos.z, sz, weight)
    frameTarget.x = MathUtils.lerp(frameTarget.x, tx, weight)
    frameTarget.y = MathUtils.lerp(frameTarget.y, tall, weight)
    frameTarget.z = MathUtils.lerp(frameTarget.z, tz, weight)
  }

  const hero = 1 - MathUtils.smoothstep(p, 0, 0.08)
  const cam = out.camera
  cam.px = MathUtils.lerp(framePos.x, HERO.px, hero)
  cam.py = MathUtils.lerp(framePos.y, HERO.py, hero)
  cam.pz = MathUtils.lerp(framePos.z, HERO.pz, hero)
  cam.tx = MathUtils.lerp(frameTarget.x, HERO.tx, hero)
  cam.ty = MathUtils.lerp(frameTarget.y, HERO.ty, hero)
  cam.tz = MathUtils.lerp(frameTarget.z, HERO.tz, hero)
}
