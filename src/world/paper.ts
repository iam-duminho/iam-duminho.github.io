import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  DoubleSide,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  FrontSide,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  Quaternion,
  Shape,
  Vector3,
  type ColorRepresentation,
  type Object3D,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { paper } from '../core/palette'
import type { Frame } from '../core/prop'
import { waveHeight, waveSlope } from '../core/waves'

export interface PaperOptions {
  /** Both faces lit. Use for sheets. */
  double?: boolean
  /** Emissive follows `mood.lamps`. Call `tickPaper(frame)` once per frame. */
  lamp?: boolean
  /** Read colour from a `color` attribute, so many tints share one draw call. */
  vertexColors?: boolean
}

const cache = new Map<string, MeshLambertMaterial>()
const lampMaterials = new Set<MeshLambertMaterial>()

/** Cached flat-shaded paper. The same arguments return the same material. */
export function paperMaterial(color: ColorRepresentation, options: PaperOptions = {}): MeshLambertMaterial {
  const hex = new Color(color).getHexString()
  const key = `${hex}|${options.double ? 'd' : 's'}${options.lamp ? 'l' : ''}${options.vertexColors ? 'v' : ''}`
  const hit = cache.get(key)
  if (hit) return hit
  const material = new MeshLambertMaterial({
    color,
    flatShading: true,
    side: options.double ? DoubleSide : FrontSide,
    vertexColors: options.vertexColors ?? false,
    emissive: options.lamp ? color : '#000000',
    emissiveIntensity: 0,
  })
  if (options.lamp) lampMaterials.add(material)
  cache.set(key, material)
  return material
}

let lastLampTime = Number.NaN

/** Drives every `lamp` material from the mood. Cheap to call from several props in one frame. */
export function tickPaper(frame: Frame): void {
  if (frame.time === lastLampTime) return
  lastLampTime = frame.time
  const glow = frame.mood.lamps * 1.5
  for (const material of lampMaterials) material.emissiveIntensity = glow
}

/** The material for meshes built with `PaperKit`. */
export const kitMaterial = paperMaterial('#ffffff', { vertexColors: true })
export const kitMaterialDouble = paperMaterial('#ffffff', { vertexColors: true, double: true })

export interface Place {
  x?: number
  y?: number
  z?: number
  rx?: number
  ry?: number
  rz?: number
  sx?: number
  sy?: number
  sz?: number
}

export function placement(p: Place = {}): Matrix4 {
  return new Matrix4().compose(
    new Vector3(p.x ?? 0, p.y ?? 0, p.z ?? 0),
    new Quaternion().setFromEuler(new Euler(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0)),
    new Vector3(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1),
  )
}

/** Collects tinted, flat-shaded pieces and merges them into one mesh, so a whole building is one draw call. */
export class PaperKit {
  private readonly parts: BufferGeometry[] = []

  add(geometry: BufferGeometry, color: ColorRepresentation, place?: Place): this {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone()
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position') g.deleteAttribute(name)
    }
    g.clearGroups()
    if (place) g.applyMatrix4(placement(place))
    g.computeVertexNormals()
    const tint = new Color(color)
    const count = g.getAttribute('position').count
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) tint.toArray(colors, i * 3)
    g.setAttribute('color', new Float32BufferAttribute(colors, 3))
    this.parts.push(g)
    return this
  }

  box(w: number, h: number, d: number, color: ColorRepresentation, place?: Place): this {
    return this.add(new BoxGeometry(w, h, d), color, place)
  }

  /** A pyramid or cone on its base, `sides` around. */
  cone(radius: number, height: number, sides: number, color: ColorRepresentation, place?: Place): this {
    return this.add(new ConeGeometry(radius, height, sides, 1), color, place)
  }

  get size(): number {
    return this.parts.length
  }

  build(options: { double?: boolean; cast?: boolean; receive?: boolean } = {}): Mesh {
    const merged = mergeGeometries(this.parts, false)
    const mesh = new Mesh(merged, options.double ? kitMaterialDouble : kitMaterial)
    mesh.castShadow = options.cast ?? true
    mesh.receiveShadow = options.receive ?? true
    return mesh
  }
}

export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function easeInOut(t: number): number {
  const x = Math.min(1, Math.max(0, t))
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}

export function easeOutBack(t: number): number {
  const x = Math.min(1, Math.max(0, t))
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2)
}

const scratchSlope = { x: 0, z: 0 }

/**
 * Sits `body` on the drawn water at the world position of `anchor`
 * (its parent chain must only translate and yaw). `anchor` must be the parent of `body`.
 */
export function floatOn(anchor: Object3D, body: Object3D, time: number, offsetX = 0, offsetZ = 0, tilt = 0.8): void {
  const x = anchor.position.x + offsetX
  const z = anchor.position.z + offsetZ
  body.position.y = waveHeight(x, z, time)
  waveSlope(x, z, time, scratchSlope)
  body.rotation.z = Math.atan(scratchSlope.x) * tilt
  body.rotation.x = -Math.atan(scratchSlope.z) * tilt
}

/** An irregular closed outline, lobed so layered islands read as hand-cut. */
export function blobShape(radius: number, seed: number, sides = 26): Shape {
  const shape = new Shape()
  const rand = rng(seed)
  const p1 = rand() * 6.28
  const p2 = rand() * 6.28
  const p3 = rand() * 6.28
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2
    const r = radius * (1 + 0.1 * Math.sin(3 * a + p1) + 0.06 * Math.sin(5 * a + p2) + 0.04 * Math.sin(8 * a + p3))
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  shape.closePath()
  return shape
}

export interface PlinthOptions {
  seed: number
  /** Layer colours from the waterline up. The last one is the top. */
  colors?: readonly string[]
  /** Radii of each layer as a fraction of `radius`. */
  shrink?: number
}

/** Stepped cut-paper contour island. Adds to `kit` and returns the top surface height. */
export function addPlinth(kit: PaperKit, radius: number, options: PlinthOptions): number {
  const colors = options.colors ?? [paper.shade, paper.white, paper.white, paper.leaf]
  const shrink = options.shrink ?? 0.1
  const thickness = 0.85
  let y = -0.9
  colors.forEach((color, i) => {
    const r = radius * (0.9 - shrink * i * 0.9)
    const geometry = new ExtrudeGeometry(blobShape(r, options.seed + i * 7), { depth: thickness + (i === 0 ? 0.5 : 0), bevelEnabled: false, steps: 1 })
    geometry.rotateX(-Math.PI / 2)
    kit.add(geometry, color, { y })
    y += thickness + (i === 0 ? 0.5 : 0)
  })
  return y
}

/** A stacked-cone paper tree, `height` tall, standing at (x, y, z). */
export function addTree(kit: PaperKit, x: number, y: number, z: number, height: number, color: string = paper.leaf): void {
  kit.box(height * 0.08, height * 0.25, height * 0.08, paper.signal, { x, y: y + height * 0.12, z })
  kit.cone(height * 0.3, height * 0.5, 5, color, { x, y: y + height * 0.45, z })
  kit.cone(height * 0.22, height * 0.4, 5, color, { x, y: y + height * 0.72, z })
}

/** World x and z of `object` without allocating. The parent chain is read as it stands this frame. */
export function worldXZ(object: Object3D, out: { x: number; z: number }): void {
  object.updateWorldMatrix(true, false)
  const e = object.matrixWorld.elements
  out.x = e[12] ?? 0
  out.z = e[14] ?? 0
}
