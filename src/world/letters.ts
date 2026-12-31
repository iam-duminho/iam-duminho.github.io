import { ExtrudeGeometry, Group, MathUtils, Mesh, Path, Shape } from 'three'
import { paper } from '../core/palette'
import type { Frame, Prop } from '../core/prop'
import { waveHeight, waveSlope } from '../core/waves'
import { easeOutBack, paperMaterial, worldXZ } from './paper'

export type Name = Prop & {
  /** 0 keeps the letters under the sea, 1 has every one standing. They come up one after another, left to right. */
  rise(t: number): void
}

type Pt = readonly [number, number]

function poly(points: readonly Pt[]): Shape {
  const shape = new Shape()
  points.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)))
  shape.closePath()
  return shape
}

function hole(points: readonly Pt[]): Path {
  const path = new Path()
  points.forEach(([x, y], i) => (i === 0 ? path.moveTo(x, y) : path.lineTo(x, y)))
  path.closePath()
  return path
}

/** Chunky, angular capitals. `w` wide, `h` tall, `t` stroke. Origin at the bottom left. */
function glyph(ch: string, w: number, h: number, t: number): Shape {
  const mid0 = h / 2 - t * 0.5
  const mid1 = h / 2 + t * 0.5
  switch (ch) {
    case 'H':
      return poly([[0, 0], [t, 0], [t, mid0], [w - t, mid0], [w - t, 0], [w, 0], [w, h], [w - t, h], [w - t, mid1], [t, mid1], [t, h], [0, h]])
    case 'I':
      return poly([[0, 0], [w, 0], [w, h * 0.9], [w * 0.7, h], [0, h]])
    case 'M':
      return poly([[0, 0], [t, 0], [t, h * 0.56], [w / 2, h * 0.12], [w - t, h * 0.56], [w - t, 0], [w, 0], [w, h], [w - t * 0.9, h], [w / 2, h * 0.4], [t * 0.9, h], [0, h]])
    case 'N':
      return poly([[0, 0], [t, 0], [t, h * 0.62], [w - t, 0], [w, 0], [w, h], [w - t, h], [w - t, h * 0.38], [t, h], [0, h]])
    case 'O': {
      const c = w * 0.28
      const outer = poly([[c, 0], [w - c, 0], [w, c], [w, h - c], [w - c, h], [c, h], [0, h - c], [0, c]])
      const k = t * 0.85
      const inner: Pt[] = [[c + k * 0.3, k], [c + k * 0.3, h - k], [w - c - k * 0.3, h - k], [w - k, h - c - k * 0.2], [w - k, c + k * 0.2], [w - c - k * 0.3, k]]
      outer.holes.push(hole(inner))
      return outer
    }
    case 'A': {
      const a = t * 0.55
      const run = w / 2 - a
      const xo = (y: number) => (run * y) / h
      const cb0 = h * 0.2
      const cb1 = cb0 + t * 0.85
      const apexY = (h * (w / 2 - t)) / run
      const shape = poly([[0, 0], [t, 0], [t + xo(cb0), cb0], [w - t - xo(cb0), cb0], [w - t, 0], [w, 0], [w / 2 + a, h], [w / 2 - a, h]])
      shape.holes.push(hole([[t + xo(cb1), cb1], [w / 2, apexY - t * 0.5], [w - t - xo(cb1), cb1]]))
      return shape
    }
    case 'G': {
      const c = w * 0.26
      const c1 = c * 0.85
      const bar = h * 0.5
      return poly([
        [c, 0], [w - c, 0], [w, c], [w, bar], [w * 0.5, bar], [w * 0.5, bar - t * 0.9], [w - t, bar - t * 0.9],
        [w - t, c1 + 0.1], [w - c1, t], [c1, t], [t, c1], [t, h - c1], [c1, h - t], [w - c * 0.5, h - t],
        [w - c * 0.5, h], [c, h], [0, h - c], [0, c],
      ])
    }
    default:
      throw new Error(`no glyph for ${ch}`)
  }
}

const WIDTHS: Readonly<Record<string, number>> = { H: 5, I: 2.4, M: 6, N: 5.2, O: 5.2, A: 5.8, G: 5.2 }
const DEPTH = 1.6

interface Row {
  readonly text: string
  readonly scale: number
  readonly z: number
  readonly lift: number
}

const ROWS: readonly Row[] = [
  { text: 'MINH', scale: 1.34, z: -5.2, lift: 3.2 },
  { text: 'HOANG', scale: 1, z: 3.4, lift: 0 },
]

interface Letter {
  readonly mesh: Mesh
  readonly x: number
  readonly z: number
  readonly lift: number
  readonly height: number
  readonly order: number
  readonly phase: number
}

export function createName(): Name {
  const group = new Group()
  const letters: Letter[] = []
  const faces = paperMaterial(paper.white)
  const sides = paperMaterial(paper.signal)
  const gap = 1.1

  for (const row of ROWS) {
    const widths = [...row.text].map((ch) => (WIDTHS[ch] ?? 5) * row.scale)
    const total = widths.reduce((a, b) => a + b, 0) + gap * row.scale * (widths.length - 1)
    let cursor = -total / 2
    const h = 6.2 * row.scale
    const t = 1.55 * row.scale
    ;[...row.text].forEach((ch, i) => {
      const w = widths[i] ?? 5
      const geometry = new ExtrudeGeometry(glyph(ch, w, h, t), { depth: DEPTH, bevelEnabled: false, steps: 1 })
      geometry.translate(-w / 2, 0, -DEPTH / 2)
      const mesh = new Mesh(geometry, [faces, sides])
      mesh.castShadow = true
      mesh.receiveShadow = true
      const x = cursor + w / 2
      mesh.position.set(x, 0, row.z)
      group.add(mesh)
      letters.push({ mesh, x, z: row.z, lift: row.lift, height: h, order: x + (row.z > 0 ? 0.7 : 0), phase: x * 0.37 + row.z })
      cursor += w + gap * row.scale
    })
  }
  letters.sort((a, b) => a.order - b.order)
  const rank = new Map(letters.map((l, i) => [l, i]))

  let rising = 0
  const origin = { x: 0, z: 0 }
  const slope = { x: 0, z: 0 }
  const span = 0.42

  return {
    object: group,
    rise(t) {
      rising = MathUtils.clamp(t, 0, 1)
    },
    update(frame: Frame) {
      worldXZ(group, origin)
      const n = letters.length
      for (const letter of letters) {
        const i = rank.get(letter) ?? 0
        const start = (i / (n - 1)) * (1 - span)
        const q = MathUtils.clamp((rising - start) / span, 0, 1)
        const mesh = letter.mesh
        mesh.visible = q > 0
        if (q <= 0) continue
        const wx = origin.x + letter.x
        const wz = origin.z + letter.z
        waveSlope(wx, wz, frame.time, slope)
        const sway = Math.sin(frame.time * 0.7 + letter.phase) * 0.012
        mesh.rotation.z = Math.atan(slope.x) * 0.35 + sway
        mesh.rotation.x = -Math.atan(slope.z) * 0.35 + sway * 0.7
        const out = (letter.height + 2) * (1 - easeOutBack(q))
        mesh.position.y = waveHeight(wx, wz, frame.time) * 0.9 + letter.lift - 0.5 - out
      }
    },
  }
}
