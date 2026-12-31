import {
  BoxGeometry,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  MathUtils,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
  type WebGLProgramParametersWithUniforms,
} from 'three'
import { cargo } from '../../content/profile'
import { paper } from '../../core/palette'
import type { Frame, Prop } from '../../core/prop'
import { addPlinth, addTree, easeInOut, PaperKit, rng, tickPaper } from '../paper'

const GRID = 3
const LAYERS = 4
const BLOCK = 1.9
const CAPACITY = GRID * GRID * LAYERS
const CARRY_CYCLE = 5.6
const CARRIERS = 3
const CRANES = 10
const HOLD = 3.5
const FADE = 4.5

type Tri = readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]]

/** A folded-paper crane about 3.5 long, bow toward +x. Wings are marked so the shader can flap them. */
function craneGeometry(): BufferGeometry {
  const N = [0.85, 0.28, 0] as const
  const T = [-0.9, 0.38, 0] as const
  const Lb = [0, 0.08, -0.42] as const
  const Rb = [0, 0.08, 0.42] as const
  const U = [0, 0.42, 0] as const
  const D = [0, -0.16, 0] as const
  const body: readonly Tri[] = [
    [N, U, Rb], [Rb, U, T], [T, U, Lb], [Lb, U, N],
    [N, Rb, D], [Rb, T, D], [T, Lb, D], [Lb, N, D],
    [[0.7, 0.3, 0.1], [0.7, 0.3, -0.1], [1.15, 0.86, 0]],
    [[1.15, 0.86, 0], [1.1, 0.9, 0.07], [1.62, 1.0, 0]],
    [[1.15, 0.86, 0], [1.62, 1.0, 0], [1.1, 0.9, -0.07]],
    [[-0.85, 0.34, 0.1], [-0.85, 0.34, -0.1], [-1.65, 0.9, 0]],
  ]
  const wing = (s: number): readonly Tri[] => [
    [[0.45, 0.32, 0.05 * s], [0.35, 0.44, 1.3 * s], [-0.45, 0.5, 1.95 * s]],
    [[0.45, 0.32, 0.05 * s], [-0.45, 0.5, 1.95 * s], [-0.5, 0.34, 0.05 * s]],
  ]
  const positions: number[] = []
  const wings: number[] = []
  const push = (tris: readonly Tri[], w: number): void => {
    for (const tri of tris) {
      for (const v of tri) {
        positions.push(v[0], v[1], v[2])
        wings.push(w)
      }
    }
  }
  push(body, 0)
  push(wing(1), 1)
  push(wing(-1), 1)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('aWing', new Float32BufferAttribute(wings, 1))
  return geometry
}

function craneMaterial(time: { value: number }): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ flatShading: true, side: DoubleSide })
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uTime = time
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nattribute float aWing;\nattribute vec3 aFlap;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float ang = sin(uTime * aFlap.y + aFlap.x) * aFlap.z;
        transformed.y += aWing * abs(position.z) * sin(ang);
        transformed.z *= mix(1.0, cos(ang), aWing);`,
      )
  }
  return material
}

interface Flyer {
  readonly lead: boolean
  readonly carrier: boolean
  readonly radius: number
  readonly height: number
  readonly speed: number
  readonly phase: number
  readonly size: number
}

export function createAiIsle(): Prop {
  const group = new Group()
  const rand = rng(77)

  const kit = new PaperKit()
  const top = addPlinth(kit, 13, { seed: 63, shrink: 0.07 })
  const base = top + 0.5
  kit.box(GRID * BLOCK + 1.2, 1, GRID * BLOCK + 1.2, paper.shade, { y: top + 0.25 })
  const half = (GRID * BLOCK) / 2 + 0.55
  const mastTop = top + 11.4
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      kit.box(0.2, mastTop - top, 0.2, paper.signal, { x: sx * half, y: (mastTop + top) / 2, z: sz * half })
    }
  }
  for (let level = 1; level <= 3; level++) {
    const y = top + level * 3.6
    kit.box(half * 2 + 0.2, 0.16, 0.16, paper.ink, { y, z: half })
    kit.box(half * 2 + 0.2, 0.16, 0.16, paper.ink, { y, z: -half })
    kit.box(0.16, 0.16, half * 2 + 0.2, paper.ink, { y, x: half })
    kit.box(0.16, 0.16, half * 2 + 0.2, paper.ink, { y, x: -half })
    if (level < 3) {
      const flip = level % 2 === 0 ? 1 : -1
      const length = Math.hypot(half * 2, 3.6)
      const angle = Math.atan2(3.6, half * 2) * flip
      kit.box(length, 0.12, 0.12, paper.ink, { y: y + 1.8, z: half, rz: angle })
      kit.box(length, 0.12, 0.12, paper.ink, { y: y + 1.8, z: -half, rz: -angle })
    }
  }
  const depot = new Vector3(-7.4, top + 0.2, 5.4)
  for (let i = 0; i < 5; i++) {
    kit.box(1.3, 1.3, 1.3, i % 2 === 0 ? paper.white : paper.shade, {
      x: depot.x + (i % 3) * 1.4 - 0.7,
      y: top + 0.65 + Math.floor(i / 3) * 1.3,
      z: depot.z + (i % 2) * 0.4,
      ry: i * 0.3,
    })
  }
  for (const [x, z, h] of [[8.6, 3.6, 3.4], [7.2, -5.4, 3], [-8.4, -4.6, 3.6], [3.4, 8, 2.8]] as const) {
    addTree(kit, x, top, z, h)
  }
  group.add(kit.build())

  const slotOrder: { x: number; y: number; z: number }[] = []
  for (let layer = 0; layer < LAYERS; layer++) {
    const cells: { x: number; z: number }[] = []
    for (let gx = 0; gx < GRID; gx++) {
      for (let gz = 0; gz < GRID; gz++) {
        cells.push({ x: (gx - (GRID - 1) / 2) * BLOCK, z: (gz - (GRID - 1) / 2) * BLOCK })
      }
    }
    cells.sort(() => rand() - 0.5)
    for (const cell of cells) slotOrder.push({ x: cell.x, y: base + BLOCK / 2 + layer * BLOCK, z: cell.z })
  }

  const blocks = new InstancedMesh(new BoxGeometry(BLOCK - 0.08, BLOCK - 0.08, BLOCK - 0.08), new MeshLambertMaterial({ flatShading: true }), CAPACITY)
  blocks.castShadow = true
  blocks.receiveShadow = true
  blocks.frustumCulled = false
  const tints = [new Color(paper.white), new Color(paper.shade), new Color(paper.white), new Color(paper.rose)]
  slotOrder.forEach((_, i) => blocks.setColorAt(i, i % 11 === 6 ? new Color(paper.signal) : (tints[i % tints.length] ?? tints[0] ?? new Color())))
  group.add(blocks)

  const carried = new InstancedMesh(new BoxGeometry(1.05, 1.05, 1.05), new MeshLambertMaterial({ flatShading: true }), CARRIERS)
  carried.frustumCulled = false
  for (let i = 0; i < CARRIERS; i++) carried.setColorAt(i, new Color(i % 2 === 0 ? paper.white : paper.signal))
  group.add(carried)

  const time = { value: 0 }
  const claude = new Color(cargo.find((c) => c.id === 'claude')?.color ?? paper.signal)
  const codex = new Color(cargo.find((c) => c.id === 'codex')?.color ?? paper.cobalt)
  const flyers: Flyer[] = []
  for (let i = 0; i < CRANES; i++) {
    const lead = i < 2
    const carrier = i >= CRANES - CARRIERS
    flyers.push({
      lead,
      carrier,
      radius: lead ? 14 + i * 2.5 : 8 + rand() * 5,
      height: top + (lead ? 12 + i * 2.5 : 5 + rand() * 6),
      speed: (lead ? 0.17 : 0.2 + rand() * 0.12) * (i % 2 === 0 ? 1 : -1),
      phase: rand() * 6.28,
      size: lead ? 1.55 : 0.9 + rand() * 0.2,
    })
  }
  const geometry = craneGeometry()
  const flap = new Float32Array(CRANES * 3)
  flyers.forEach((f, i) => {
    flap[i * 3] = f.phase
    flap[i * 3 + 1] = f.lead ? 3.2 : f.carrier ? 7 : 4.5 + rand() * 2.5
    flap[i * 3 + 2] = f.lead ? 0.38 : f.carrier ? 0.8 : 0.55
  })
  geometry.setAttribute('aFlap', new InstancedBufferAttribute(flap, 3))
  const cranes = new InstancedMesh(geometry, craneMaterial(time), CRANES)
  cranes.castShadow = true
  cranes.frustumCulled = false
  flyers.forEach((f, i) => {
    cranes.setColorAt(i, f.lead ? (i === 0 ? claude : codex) : new Color(i % 3 === 0 ? paper.rose : paper.white))
  })
  group.add(cranes)

  const matrix = new Matrix4()
  const pos = new Vector3()
  const scl = new Vector3()
  const quat = new Quaternion()
  const up = new Vector3(0, 1, 0)
  const bank = new Quaternion()
  const rollAxis = new Vector3(1, 0, 0)

  let placed = 0
  let mode: 'build' | 'hold' | 'fade' = 'build'
  let modeTime = 0
  const placedAt = new Float32Array(CAPACITY)
  const lastCycle = new Int32Array(CARRIERS).fill(-1)

  const place = (i: number, x: number, y: number, z: number, vx: number, vz: number, roll: number, scale: number): void => {
    const heading = Math.atan2(-vz, vx)
    quat.setFromAxisAngle(up, heading)
    bank.setFromAxisAngle(rollAxis, roll)
    quat.multiply(bank)
    pos.set(x, y, z)
    scl.setScalar(scale)
    cranes.setMatrixAt(i, matrix.compose(pos, quat, scl))
  }

  return {
    object: group,
    update(frame: Frame) {
      tickPaper(frame)
      time.value = frame.time
      const t = frame.time
      modeTime += frame.dt
      if (mode === 'hold' && modeTime > HOLD) {
        mode = 'fade'
        modeTime = 0
      } else if (mode === 'fade' && modeTime > FADE) {
        mode = 'build'
        modeTime = 0
        placed = 0
      }

      let carrierIndex = 0
      flyers.forEach((f, i) => {
        if (!f.carrier) {
          const a = f.phase + t * f.speed
          const sway = Math.sin(t * 0.5 + f.phase) * 0.9
          const x = Math.cos(a) * f.radius
          const z = Math.sin(a) * f.radius * 0.85
          const dir = Math.sign(f.speed)
          const vx = -Math.sin(a) * dir
          const vz = Math.cos(a) * 0.85 * dir
          place(i, x, f.height + sway, z, vx, vz, -0.32 * dir, f.size)
          return
        }
        const k = carrierIndex++
        const cyc = t / CARRY_CYCLE + k / CARRIERS
        const n = Math.floor(cyc)
        const u = cyc - n
        const slot = slotOrder[Math.min(placed, CAPACITY - 1)] ?? slotOrder[0]
        const drop = slot ?? { x: 0, y: base + BLOCK, z: 0 }
        const hover = Math.max(drop.y, base + LAYERS * BLOCK) + 3.2
        let x: number
        let y: number
        let z: number
        let vx: number
        let vz: number
        let hasBlock = false
        if (u < 0.5) {
          const s = easeInOut(u / 0.5)
          x = MathUtils.lerp(depot.x, drop.x, s)
          z = MathUtils.lerp(depot.z, drop.z, s)
          y = MathUtils.lerp(depot.y + 1.5, hover, Math.sin((s * Math.PI) / 2)) + Math.sin(s * Math.PI) * 2.2
          vx = drop.x - depot.x
          vz = drop.z - depot.z
          hasBlock = true
          if (u > 0.4) {
            const d = (u - 0.4) / 0.1
            y = MathUtils.lerp(y, drop.y + 1.4, d * d)
          }
        } else {
          const s = easeInOut((u - 0.5) / 0.5)
          const swing = Math.sin(s * Math.PI) * 6
          x = MathUtils.lerp(drop.x, depot.x, s) + swing
          z = MathUtils.lerp(drop.z, depot.z, s) - swing * 0.6
          y = MathUtils.lerp(hover, depot.y + 1.5, s) + Math.sin(s * Math.PI) * 3
          vx = depot.x - drop.x
          vz = depot.z - drop.z
        }
        place(i, x, y, z, vx, vz, 0.12, f.size)
        if (hasBlock && mode === 'build') {
          pos.set(x, y - 1.15, z)
          scl.setScalar(1)
          carried.setMatrixAt(k, matrix.compose(pos, quat.identity(), scl))
        } else {
          pos.set(0, -50, 0)
          scl.setScalar(0.0001)
          carried.setMatrixAt(k, matrix.compose(pos, quat.identity(), scl))
        }
        const cycleId = n
        if (u >= 0.5 && lastCycle[k] !== cycleId) {
          lastCycle[k] = cycleId
          if (mode === 'build' && placed < CAPACITY) {
            placedAt[placed] = t
            placed++
            if (placed >= CAPACITY) {
              mode = 'hold'
              modeTime = 0
            }
          }
        }
      })
      cranes.instanceMatrix.needsUpdate = true
      carried.instanceMatrix.needsUpdate = true

      for (let i = 0; i < CAPACITY; i++) {
        const slot = slotOrder[i]
        if (!slot) continue
        let s = 0
        if (i < placed || mode !== 'build') {
          const pop = MathUtils.clamp((t - (placedAt[i] ?? 0)) / 0.55, 0, 1)
          s = 0.58 + 0.42 * easeInOut(pop)
          if (mode === 'fade') {
            const order = (CAPACITY - 1 - i) / CAPACITY
            s *= 1 - MathUtils.smoothstep(modeTime / FADE, order * 0.7, order * 0.7 + 0.3)
          }
          if (mode === 'build' && i >= placed) s = 0
        }
        pos.set(slot.x, slot.y - (1 - Math.min(1, s)) * 0.0, slot.z)
        scl.setScalar(Math.max(0.0001, s))
        blocks.setMatrixAt(i, matrix.compose(pos, quat.identity(), scl))
      }
      blocks.instanceMatrix.needsUpdate = true
    },
  }
}
