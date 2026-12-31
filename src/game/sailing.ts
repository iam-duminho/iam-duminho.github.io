import { MathUtils } from 'three'
import { nameBox, isleList } from './course'
import { worldCentre, worldRadius } from '../world/layout'

export const topSpeed = 17
/** Half the hull's footprint. Obstacles are inflated by it. */
export const hull = 2.2
const band = 4.5
const maxTurn = 1.75

export interface Boat {
  x: number
  z: number
  /** Radians. The bow points along (cos heading, -sin heading), the same as Object3D.rotation.y. */
  heading: number
  speed: number
  /** Radians per second, for leaning into turns. */
  turnRate: number
}

export interface SailInput {
  /** -1 (right) to 1 (left). Ignored while `aim` is set. */
  turn: number
  throttle: number
  /** A heading to steer toward, or null. */
  aim: number | null
}

export const createBoat = (x = 0, z = 0, heading = 0): Boat => ({ x, z, heading, speed: 0, turnRate: 0 })

export function angleDiff(to: number, from: number): number {
  return MathUtils.euclideanModulo(to - from + Math.PI, Math.PI * 2) - Math.PI
}

export function stepBoat(boat: Boat, input: SailInput, dt: number): void {
  const turn = input.aim === null ? input.turn : MathUtils.clamp(angleDiff(input.aim, boat.heading) * 1.8, -1, 1)
  const authority = 0.4 + 0.6 * Math.min(boat.speed / 7, 1)
  boat.turnRate = MathUtils.damp(boat.turnRate, turn * maxTurn * authority, 5, dt)
  boat.heading += boat.turnRate * dt

  // A hard turn sheds enough speed to keep the turning circle inside a crate's pickup radius, so a missed crate is never orbited.
  const hard = Math.max(0, Math.abs(turn) - 0.4) / 0.6
  const wanted = input.throttle * topSpeed * (1 - 0.5 * hard)
  const rate = input.throttle === 0 ? 0.3 : wanted > boat.speed ? 0.9 : 1.5
  boat.speed = MathUtils.damp(boat.speed, wanted, rate, dt)

  boat.x += Math.cos(boat.heading) * boat.speed * dt
  boat.z -= Math.sin(boat.heading) * boat.speed * dt
  keepOut(boat, dt)
}

/** Moves the boat out of anything solid. The band around each obstacle nudges it away before contact. */
function keepOut(boat: Boat, dt: number): void {
  for (const isle of isleList) {
    repel(boat, boat.x - isle.x, boat.z - isle.z, isle.radius + hull, dt)
  }
  const ex = nameBox.halfX + hull
  const ez = nameBox.halfZ + hull
  const bx = boat.x - nameBox.x
  const bz = boat.z - nameBox.z
  if (Math.abs(bx) < ex + band && Math.abs(bz) < ez + band) {
    const qx = MathUtils.clamp(bx, -nameBox.halfX, nameBox.halfX)
    const qz = MathUtils.clamp(bz, -nameBox.halfZ, nameBox.halfZ)
    if (qx === bx && qz === bz) {
      // Inside the footprint itself: leave by the nearest face.
      const toX = nameBox.halfX - Math.abs(bx)
      const toZ = nameBox.halfZ - Math.abs(bz)
      if (toX < toZ) {
        const side = bx < 0 ? -1 : 1
        repel(boat, side, 0, hull, dt, nameBox.x + side * nameBox.halfX, boat.z)
      } else {
        const side = bz < 0 ? -1 : 1
        repel(boat, 0, side, hull, dt, boat.x, nameBox.z + side * nameBox.halfZ)
      }
    } else {
      repel(boat, bx - qx, bz - qz, hull, dt, nameBox.x + qx, nameBox.z + qz)
    }
  }
  // The edge is an obstacle turned inside out.
  const rx = boat.x - worldCentre.x
  const rz = boat.z - worldCentre.z
  const reach = worldRadius - hull - 2
  const d = Math.hypot(rx, rz)
  if (d > reach - band) {
    const nx = rx / d
    const nz = rz / d
    const depth = d - (reach - band)
    boat.x -= nx * (depth / band) ** 2 * 5 * dt
    boat.z -= nz * (depth / band) ** 2 * 5 * dt
    if (d > reach) {
      boat.x = worldCentre.x + nx * reach
      boat.z = worldCentre.z + nz * reach
      glance(boat, -nx, -nz, 1, dt)
    }
  }
}

/**
 * `dx, dz` points from the obstacle's nearest point to the boat. Closer than `clearance` is pushed back
 * out to it, and inside `clearance + band` the boat drifts away gently.
 */
function repel(boat: Boat, dx: number, dz: number, clearance: number, dt: number, anchorX = boat.x - dx, anchorZ = boat.z - dz): void {
  const d = Math.hypot(dx, dz)
  if (d >= clearance + band) return
  const nx = d === 0 ? 1 : dx / d
  const nz = d === 0 ? 0 : dz / d
  if (d < clearance) {
    boat.x = anchorX + nx * clearance
    boat.z = anchorZ + nz * clearance
    glance(boat, nx, nz, 1, dt)
  } else {
    const closeness = (1 - (d - clearance) / band) ** 2
    boat.x += nx * closeness * 5 * dt
    boat.z += nz * closeness * 5 * dt
    glance(boat, nx, nz, closeness, dt)
  }
}

/**
 * Turns the bow along whatever it is running into, so the boat follows a shore instead of pushing against it.
 * `nx, nz` points away from the obstacle. `closeness` is 0 at the edge of the band and 1 at contact.
 */
function glance(boat: Boat, nx: number, nz: number, closeness: number, dt: number): void {
  const cos = Math.cos(boat.heading)
  const sin = Math.sin(boat.heading)
  const into = sin * nz - cos * nx
  if (into <= 0) return
  const side = -sin * nx - cos * nz >= 0 ? 1 : -1
  boat.heading += side * into * closeness * 7 * dt
  boat.speed = MathUtils.damp(boat.speed, 0, into * closeness * 1.5, dt)
}
