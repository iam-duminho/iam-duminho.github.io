import type { CargoId, ChapterId } from '../content/profile'

/** World units on the XZ plane. The boat is about 4 long. Waterline is y = 0. */
export interface Spot {
  readonly x: number
  readonly z: number
}

/** The boat and the camera are kept outside `radius`. Foam rings are drawn from it. */
export interface Isle extends Spot {
  readonly radius: number
}

export const isles: Readonly<Record<ChapterId, Isle>> = {
  frontend: { x: 58, z: -42, radius: 15 },
  backend: { x: 30, z: -112, radius: 15 },
  ai: { x: -46, z: -92, radius: 14 },
  cicd: { x: -78, z: -18, radius: 11 },
}

/** The name stands in the sea here. MINH behind, HOANG in front, facing +z. */
export const nameSpot: Spot = { x: 0, z: -6 }

export const boatStart: Spot & { readonly heading: number } = { x: 0, z: 14, heading: Math.PI / 2 }

/** The last sail runs through these in order, then docks at the lighthouse. */
export const gates = [
  { label: 'build', x: -34, z: -52 },
  { label: 'test', x: -46, z: -39 },
  { label: 'deploy', x: -58, z: -27 },
] as const
export const gateWidth = 10

export const cargoSpots: Readonly<Record<CargoId, Spot>> = {
  react: { x: 32, z: -18 },
  nextjs: { x: 74, z: -66 },
  vue: { x: 42, z: -66 },
  nodejs: { x: 50, z: -96 },
  go: { x: 6, z: -96 },
  claude: { x: -14, z: -110 },
  codex: { x: -62, z: -70 },
}

export const worldRadius = 125
export const worldCentre: Spot = { x: -6, z: -54 }
