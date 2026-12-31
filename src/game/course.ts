import { cargo, type CargoId } from '../content/profile'
import { cargoSpots, gates, gateWidth, isles, nameSpot, type Spot } from '../world/layout'

export const pickupRadius = 6
export const dockSpot: Spot = { x: -64, z: -21 }
export const dockRadius = 8

/** The name's footprint on the water, as a box the boat is kept out of. */
export const nameBox = { x: nameSpot.x, z: nameSpot.z, halfX: 16.5, halfZ: 6 } as const

export const isleList = Object.values(isles)

export interface GateFrame extends Spot {
  /** Rotation.y that spans a gate (built along local x) across the course, with its banner facing the boat that approaches. */
  readonly yaw: number
  readonly axisX: number
  readonly axisZ: number
  readonly alongX: number
  readonly alongZ: number
}

const first = gates[0]
const last = gates[gates.length - 1] ?? first
const run = Math.hypot(last.x - first.x, last.z - first.z)
const alongX = (last.x - first.x) / run
const alongZ = (last.z - first.z) / run
// Perpendicular to the way the course runs.
const axisX = -alongZ
const axisZ = alongX

export const gateFrames: readonly GateFrame[] = gates.map((g) => ({
  x: g.x,
  z: g.z,
  yaw: Math.atan2(-axisZ, axisX) + Math.PI,
  axisX,
  axisZ,
  alongX,
  alongZ,
}))

export function insideGate(frame: GateFrame, x: number, z: number): boolean {
  const dx = x - frame.x
  const dz = z - frame.z
  const lateral = dx * frame.axisX + dz * frame.axisZ
  const along = dx * frame.alongX + dz * frame.alongZ
  return Math.abs(lateral) < gateWidth / 2 && Math.abs(along) < 2.6
}

export const crates: readonly { readonly id: CargoId; readonly x: number; readonly z: number }[] = cargo.map((c) => ({
  id: c.id,
  ...cargoSpots[c.id],
}))
