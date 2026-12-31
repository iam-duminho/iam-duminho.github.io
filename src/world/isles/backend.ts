import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Path,
  Quaternion,
  Shape,
  Vector3,
} from 'three'
import { cargo } from '../../content/profile'
import { paper } from '../../core/palette'
import type { Frame, Prop } from '../../core/prop'
import { isles } from '../layout'
import { addPlinth, addTree, PaperKit, paperMaterial, tickPaper } from '../paper'
import { tourStops, yawToward } from './common'

const TOWERS = 4
const ROWS = 6
const DRAWERS = TOWERS * ROWS
const TOWER_X = [-5.7, -1.9, 1.9, 5.7] as const
const TOWER_H = [10.4, 9, 10.8, 9.6] as const
const TOWER_Z = -2.2
const SLIDE = 1.3

function gearGeometry(outer: number, teeth: number, thick: number): ExtrudeGeometry {
  const root = outer - 0.5
  const shape = new Shape()
  const step = (Math.PI * 2) / teeth
  for (let i = 0; i < teeth; i++) {
    const a = i * step
    const pts: readonly (readonly [number, number])[] = [
      [root, a],
      [outer, a + step * 0.12],
      [outer, a + step * 0.38],
      [root, a + step * 0.5],
    ]
    for (const [r, angle] of pts) {
      const x = Math.cos(angle) * r
      const y = Math.sin(angle) * r
      if (i === 0 && r === root && angle === a) shape.moveTo(x, y)
      else shape.lineTo(x, y)
    }
  }
  shape.closePath()
  const hole = new Path()
  hole.absarc(0, 0, root * 0.32, 0, Math.PI * 2, true)
  shape.holes.push(hole)
  return new ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false })
}

interface GearSpec {
  readonly x: number
  readonly y: number
  readonly outer: number
  readonly teeth: number
  readonly color: string
}

export function createBackendIsle(): Prop {
  const group = new Group()
  const isle = isles.backend
  const turn = new Group()
  turn.rotation.y = yawToward(isle, tourStops.backend)
  group.add(turn)

  const node = cargo.find((c) => c.id === 'nodejs')?.color ?? paper.leaf
  const go = cargo.find((c) => c.id === 'go')?.color ?? paper.cobalt

  const kit = new PaperKit()
  const top = addPlinth(kit, 14, { seed: 31, shrink: 0.07 })

  TOWER_X.forEach((x, i) => {
    const h = TOWER_H[i] ?? 9
    kit.box(3.3, h, 3.4, paper.ink, { x, y: top + h / 2, z: TOWER_Z })
    kit.box(3.6, 0.3, 3.7, paper.white, { x, y: top + h + 0.15, z: TOWER_Z })
    kit.box(1.4, 0.7, 1.4, i % 2 === 0 ? node : go, { x, y: top + h + 0.65, z: TOWER_Z })
  })

  kit.box(9.4, 4, 1, paper.white, { x: 0, y: top + 2, z: 5 })
  kit.box(9.8, 0.35, 1.3, paper.signal, { x: 0, y: top + 4.15, z: 5 })

  for (const side of [-1, 1]) {
    const x = side * 7.4
    const z = 0.2
    kit.add(new CylinderGeometry(0.95, 1.7, 8.4, 6), paper.white, { x, y: top + 4.2, z })
    kit.add(new CylinderGeometry(1.0, 1.0, 0.45, 6), paper.signal, { x, y: top + 3.2, z })
    kit.add(new CylinderGeometry(0.0, 1.35, 1.4, 6), paper.signal, { x, y: top + 9.1, z })
  }
  for (const [x, z, h] of [[-9.2, 5.2, 3.6], [9.1, 4.8, 3.2], [-8.4, -6.2, 3.8], [8.6, -6.4, 3.4], [-3.4, -7.6, 3]] as const) {
    addTree(kit, x, top, z, h)
  }
  turn.add(kit.build())

  const bladeKit = new PaperKit()
  for (let k = 0; k < 4; k++) {
    const angle = (k * Math.PI) / 2
    bladeKit.box(0.9, 3.6, 0.1, k % 2 === 0 ? paper.white : paper.signal, {
      x: -Math.sin(angle) * 2.3,
      y: Math.cos(angle) * 2.3,
      rz: angle,
    })
  }
  bladeKit.add(new CylinderGeometry(0.45, 0.45, 0.5, 8).rotateX(Math.PI / 2), paper.ink)
  const mills: Mesh[] = [-1, 1].map((side) => {
    const mesh = bladeKit.build()
    mesh.position.set(side * 7.4, top + 8.6, 1.35)
    turn.add(mesh)
    return mesh
  })

  const specs: readonly GearSpec[] = [
    { x: -2.6, y: top + 2.3, outer: 2.7, teeth: 16, color: paper.ink },
    { x: 1.4, y: top + 2.0, outer: 1.7, teeth: 10, color: node },
    { x: 3.2, y: top + 4.7, outer: 1.2, teeth: 7, color: paper.signal },
  ]
  const gears = specs.map((spec, i) => {
    const mesh = new Mesh(gearGeometry(spec.outer, spec.teeth, 0.5), paperMaterial(spec.color))
    mesh.position.set(spec.x, spec.y, 5.6)
    mesh.castShadow = true
    turn.add(mesh)
    return { mesh, spec, sign: i % 2 === 0 ? 1 : -1, offset: i % 2 === 0 ? 0 : Math.PI / spec.teeth }
  })

  const drawers = new InstancedMesh(new BoxGeometry(2.9, 0.95, 2.9), new MeshLambertMaterial({ flatShading: true }), DRAWERS)
  const leds = new InstancedMesh(new BoxGeometry(0.34, 0.2, 0.2), new MeshBasicMaterial(), DRAWERS)
  drawers.frustumCulled = false
  leds.frustumCulled = false
  drawers.castShadow = true
  const white = new Color(paper.white)
  const stripe = new Color(paper.shade)
  for (let i = 0; i < DRAWERS; i++) drawers.setColorAt(i, i % 2 === 0 ? white : stripe)
  turn.add(drawers, leds)

  const matrix = new Matrix4()
  const pos = new Vector3()
  const identity = new Quaternion()
  const one = new Vector3(1, 1, 1)
  const ok = new Color('#37e08a')
  const warn = new Color(paper.signal)
  const dark = new Color('#1b2a55')
  const tint = new Color()

  return {
    object: group,
    update(frame: Frame) {
      tickPaper(frame)
      const time = frame.time
      for (let t = 0; t < TOWERS; t++) {
        const x = TOWER_X[t] ?? 0
        for (let r = 0; r < ROWS; r++) {
          const index = t * ROWS + r
          const u = (((time * 0.3 - (t * 0.19 + r * 0.07)) % 1) + 1) % 1
          const open = u < 0.55 ? Math.pow(Math.sin((Math.PI * u) / 0.55), 2) : 0
          const y = top + 1.1 + r * 1.35
          const z = TOWER_Z + 0.35 + open * SLIDE
          pos.set(x, y, z)
          drawers.setMatrixAt(index, matrix.compose(pos, identity, one))
          pos.set(x + 1.0, y, z + 1.5)
          leds.setMatrixAt(index, matrix.compose(pos, identity, one))
          const blink = Math.sin(time * (2 + (index % 5) * 0.7) + index * 1.9)
          tint.copy(blink > 0.35 ? ok : blink < -0.7 ? warn : dark)
          leds.setColorAt(index, tint)
        }
      }
      drawers.instanceMatrix.needsUpdate = true
      leds.instanceMatrix.needsUpdate = true
      if (leds.instanceColor) leds.instanceColor.needsUpdate = true

      mills.forEach((mill, i) => {
        mill.rotation.z = -time * (0.85 + i * 0.18)
      })
      gears.forEach(({ mesh, spec, sign, offset }) => {
        mesh.rotation.z = sign * ((time * 1.6) / spec.teeth) * 4 + offset
      })
    },
  }
}
