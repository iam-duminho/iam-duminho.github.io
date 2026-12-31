import type { Spot } from '../layout'

/** `rotation.y` that turns local +z toward `to`, seen from `from`. */
export function yawToward(from: Spot, to: Spot): number {
  return Math.atan2(to.x - from.x, to.z - from.z)
}

/** Where the tour boat stops, from the brief. Each isle turns its good side toward it. */
export const tourStops = {
  frontend: { x: 38, z: -30 },
  backend: { x: 20, z: -88 },
  ai: { x: -24, z: -80 },
} as const satisfies Record<string, Spot>
