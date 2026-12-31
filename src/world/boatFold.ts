/**
 * Folding maths for the paper boat. No three.js here, so it can run anywhere.
 *
 * The sheet is a 13-vertex, 16-triangle mesh in unit paper space (half-side 1) whose seams are the
 * creases the real boat is folded along. Three phases are exact hinge folds (rigid rotations about a
 * crease), so panels never tear. The last phase opens the folded diamond into the hull.
 */

export const V = {
  c: 0,
  L: 1,
  R: 2,
  BL: 3,
  BR: 4,
  TL: 5,
  TR: 6,
  B: 7,
  T: 8,
  MBL: 9,
  MBR: 10,
  MTL: 11,
  MTR: 12,
} as const

export const VERTEX_COUNT = 13

const flatXZ: readonly (readonly [number, number])[] = [
  [0, 0],
  [-1, 0],
  [1, 0],
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
  [0, -1],
  [0, 1],
  [-0.5, -0.5],
  [0.5, -0.5],
  [-0.5, 0.5],
  [0.5, 0.5],
]

const rawTriangles: readonly (readonly [number, number, number])[] = [
  [V.c, V.L, V.MBL],
  [V.L, V.BL, V.MBL],
  [V.c, V.MBL, V.B],
  [V.MBL, V.BL, V.B],
  [V.c, V.B, V.MBR],
  [V.B, V.BR, V.MBR],
  [V.c, V.MBR, V.R],
  [V.MBR, V.BR, V.R],
  [V.c, V.L, V.MTL],
  [V.L, V.TL, V.MTL],
  [V.c, V.MTL, V.T],
  [V.MTL, V.TL, V.T],
  [V.c, V.T, V.MTR],
  [V.T, V.TR, V.MTR],
  [V.c, V.MTR, V.R],
  [V.MTR, V.TR, V.R],
]

/** Wound so every triangle faces +y in the flat sheet. */
export const triangles: readonly (readonly [number, number, number])[] = rawTriangles.map(([a, b, c]) => {
  const pa = flatXZ[a]
  const pb = flatXZ[b]
  const pc = flatXZ[c]
  if (!pa || !pb || !pc) throw new Error('bad triangle')
  const ny = (pb[0] - pa[0]) * (pc[1] - pa[1]) - (pb[1] - pa[1]) * (pc[0] - pa[0])
  // Normal.y of (b-a)x(c-a) in xz is (bz-az)(cx-ax) - (bx-ax)(cz-az).
  const up = -ny
  return up >= 0 ? ([a, b, c] as const) : ([a, c, b] as const)
})

interface Step {
  /** Crease from vertex `from` to vertex `to`, read in the pose where the phase starts. */
  readonly from: number
  readonly to: number
  readonly moving: readonly number[]
  readonly up: boolean
  /** Share of the phase to wait before starting, so the two sides do not move in lockstep. */
  readonly delay: number
}

const PHASES: readonly (readonly Step[])[] = [
  [{ from: V.L, to: V.R, moving: [V.TL, V.T, V.TR, V.MTL, V.MTR], up: true, delay: 0 }],
  [
    { from: V.c, to: V.BL, moving: [V.L], up: true, delay: 0 },
    { from: V.c, to: V.BR, moving: [V.R], up: true, delay: 0.22 },
  ],
  [
    { from: V.MTL, to: V.T, moving: [V.TL], up: true, delay: 0 },
    { from: V.MTR, to: V.T, moving: [V.TR], up: true, delay: 0.12 },
    { from: V.MBL, to: V.B, moving: [V.BL], up: false, delay: 0.24 },
    { from: V.MBR, to: V.B, moving: [V.BR], up: false, delay: 0.36 },
  ],
]

/** Paper layers are separated by this much so stacked folds never share a depth. */
const GAP = 0.011

interface Hinge {
  readonly step: Step
  readonly ax: number
  readonly ay: number
  readonly az: number
  readonly dx: number
  readonly dy: number
  readonly dz: number
  readonly lift: number
}

type Pose = Float32Array

function hingeOf(step: Step, start: Pose): Hinge {
  const f = step.from * 3
  const t = step.to * 3
  const ax = start[f] ?? 0
  const ay = start[f + 1] ?? 0
  const az = start[f + 2] ?? 0
  let dx = (start[t] ?? 0) - ax
  let dy = (start[t + 1] ?? 0) - ay
  let dz = (start[t + 2] ?? 0) - az
  const len = Math.hypot(dx, dy, dz)
  dx /= len
  dy /= len
  dz /= len
  const first = step.moving[0] ?? 0
  const rx = (start[first * 3] ?? 0) - ax
  const rz = (start[first * 3 + 2] ?? 0) - az
  const swing = dz * rx - dx * rz
  const sign = step.up === swing > 0 ? 1 : -1
  const hinge: Hinge = { step, ax, ay, az, dx: dx * sign, dy: dy * sign, dz: dz * sign, lift: 0 }
  const moved = new Float32Array(3)
  let lo = Infinity
  let hi = -Infinity
  for (const v of step.moving) {
    rotate(hinge, start, v, Math.PI, moved)
    lo = Math.min(lo, moved[1] ?? 0)
    hi = Math.max(hi, moved[1] ?? 0)
  }
  let statLo = Infinity
  let statHi = -Infinity
  for (let v = 0; v < VERTEX_COUNT; v++) {
    if (step.moving.includes(v)) continue
    statLo = Math.min(statLo, start[v * 3 + 1] ?? 0)
    statHi = Math.max(statHi, start[v * 3 + 1] ?? 0)
  }
  const lift = step.up ? Math.max(0, statHi + GAP - lo) : Math.min(0, statLo - GAP - hi)
  return { ...hinge, lift }
}

function rotate(h: Hinge, pose: Pose, v: number, angle: number, out: Float32Array): void {
  const px = (pose[v * 3] ?? 0) - h.ax
  const py = (pose[v * 3 + 1] ?? 0) - h.ay
  const pz = (pose[v * 3 + 2] ?? 0) - h.az
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const dot = h.dx * px + h.dy * py + h.dz * pz
  const cx = h.dy * pz - h.dz * py
  const cy = h.dz * px - h.dx * pz
  const cz = h.dx * py - h.dy * px
  out[0] = h.ax + px * cos + cx * sin + h.dx * dot * (1 - cos)
  out[1] = h.ay + py * cos + cy * sin + h.dy * dot * (1 - cos)
  out[2] = h.az + pz * cos + cz * sin + h.dz * dot * (1 - cos)
}

function smooth(x: number): number {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}

const scratch = new Float32Array(3)

function applyPhase(hinges: readonly Hinge[], start: Pose, local: number, out: Pose): void {
  out.set(start)
  for (const h of hinges) {
    const p = smooth((local - h.step.delay) / (1 - h.step.delay))
    if (p <= 0) continue
    for (const v of h.step.moving) {
      rotate(h, start, v, Math.PI * p, scratch)
      out[v * 3] = scratch[0] ?? 0
      out[v * 3 + 1] = (scratch[1] ?? 0) + h.lift * p
      out[v * 3 + 2] = scratch[2] ?? 0
    }
  }
}

const flat = new Float32Array(VERTEX_COUNT * 3)
flatXZ.forEach(([x, z], i) => {
  flat[i * 3] = x
  flat[i * 3 + 2] = z
})

const phaseStarts: Pose[] = [flat]
const phaseHinges: Hinge[][] = []
for (const phase of PHASES) {
  const start = phaseStarts[phaseStarts.length - 1] ?? flat
  const hinges = phase.map((step) => hingeOf(step, start))
  phaseHinges.push(hinges)
  const end = new Float32Array(VERTEX_COUNT * 3)
  applyPhase(hinges, start, 1, end)
  phaseStarts.push(end)
}

/** The diamond, folded flat. Phase 3 starts here. */
export const diamond: Pose = phaseStarts[3] ?? flat

type Xyz = readonly [number, number, number]

/**
 * Finished boat. x is the bow axis, y up, z across. Unit paper space, scaled by the caller.
 * The sheet's centre is the floor of the open hull. The peak is a separate piece, see boat.ts.
 */
const BOW: Xyz = [1.24, 0.86, 0]
const STERN: Xyz = [-1.24, 0.86, 0]
const hullTargets: Readonly<Record<keyof typeof V, Xyz>> = {
  c: [0, 0.06, 0],
  L: STERN,
  R: BOW,
  B: [0, 0, 0.3],
  T: [0, 0, -0.3],
  BL: [0, 0.48, 0.62],
  BR: [0, 0.48, 0.62],
  TL: [0, 0.48, -0.62],
  TR: [0, 0.48, -0.62],
  MBL: [-0.78, 0.05, 0.03],
  MBR: [0.78, 0.05, 0.03],
  MTL: [-0.78, 0.05, -0.03],
  MTR: [0.78, 0.05, -0.03],
}

export const boat: Pose = new Float32Array(VERTEX_COUNT * 3)
for (const [name, index] of Object.entries(V)) {
  const target = hullTargets[name as keyof typeof V]
  boat.set(target, index * 3)
}

export const phaseCount = 4

/** Writes the pose at fold amount `t` (0 flat sheet, 1 finished boat) into `out`. */
export function poseAt(t: number, out: Pose): void {
  const x = Math.min(1, Math.max(0, t)) * phaseCount
  const k = Math.min(phaseCount - 1, Math.floor(x))
  const local = x - k
  const start = phaseStarts[k] ?? flat
  if (k < 3) {
    applyPhase(phaseHinges[k] ?? [], start, local, out)
    return
  }
  const e = smooth(local)
  // The mouth of the diamond swells before the ends pull apart, so it reads as opening, not morphing.
  const swell = Math.sin(Math.PI * e)
  for (let v = 0; v < VERTEX_COUNT; v++) {
    for (let a = 0; a < 3; a++) {
      const i = v * 3 + a
      const from = start[i] ?? 0
      const to = boat[i] ?? 0
      out[i] = from + (to - from) * e
    }
    out[v * 3 + 2] = (out[v * 3 + 2] ?? 0) * (1 + 0.25 * swell)
    out[v * 3 + 1] = (out[v * 3 + 1] ?? 0) + 0.12 * swell * Math.min(1, Math.abs(out[v * 3 + 2] ?? 0) * 3)
  }
}
