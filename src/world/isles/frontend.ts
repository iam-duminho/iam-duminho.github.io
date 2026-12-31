import {
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  Quaternion,
  Shape,
  SRGBColorSpace,
  Vector3,
  type BufferGeometry,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { cargo } from '../../content/profile'
import { paper } from '../../core/palette'
import type { Frame, Prop } from '../../core/prop'
import { isles } from '../layout'
import { addPlinth, addTree, PaperKit, paperMaterial, tickPaper } from '../paper'
import { tourStops, yawToward } from './common'

const FONT = "'Big Shoulders Variable'"
const WINDOW_W = 6
const DEPTH = 3.6
const SCREEN_W = 5.2
const BAR_H = 0.95
const SWAP_EVERY = 3.8

/** Five rectangles per layout, as left, top, width, height in 0..1 of the page. Blocks keep their role across layouts. */
const LAYOUTS: readonly (readonly (readonly [number, number, number, number])[])[] = [
  [[0, 0, 1, 0.16], [0, 0.2, 1, 0.34], [0, 0.58, 0.48, 0.4], [0.52, 0.58, 0.48, 0.18], [0.52, 0.8, 0.48, 0.18]],
  [[0.34, 0, 0.66, 0.18], [0.34, 0.22, 0.66, 0.3], [0, 0, 0.3, 1], [0.34, 0.56, 0.31, 0.42], [0.69, 0.56, 0.31, 0.42]],
  [[0, 0, 0.48, 0.5], [0.52, 0, 0.48, 0.24], [0, 0.54, 1, 0.16], [0.52, 0.28, 0.48, 0.22], [0, 0.74, 1, 0.24]],
]

const ACCENTS = ['react', 'nextjs', 'vue'] as const

interface Win {
  readonly x: number
  readonly z: number
  readonly height: number
  readonly accent: string
  readonly label: string
}

function titleTexture(labels: readonly string[]): { texture: CanvasTexture; redraw: () => void } {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 192
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  const redraw = (): void => {
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#ffffff'
    ctx.textBaseline = 'middle'
    ctx.font = `800 46px ${FONT}, sans-serif`
    labels.forEach((label, i) => ctx.fillText(label.toUpperCase(), 8, 32 + i * 64))
    texture.needsUpdate = true
  }
  redraw()
  void document.fonts.load(`800 46px ${FONT}`).then(() => document.fonts.ready).then(redraw)
  return { texture, redraw }
}

function cursorGeometry(scale: number, depth: number): BufferGeometry {
  const pts: readonly (readonly [number, number])[] = [[0, 0], [0, -10], [2.5, -7.6], [4.3, -11.8], [6.2, -11], [4.4, -7], [7.6, -7]]
  const shape = new Shape()
  pts.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x * scale, y * scale) : shape.lineTo(x * scale, y * scale)))
  shape.closePath()
  return new ExtrudeGeometry(shape, { depth, bevelEnabled: false })
}

export function createFrontendIsle(): Prop {
  const group = new Group()
  const isle = isles.frontend
  const yaw = yawToward(isle, tourStops.frontend)
  const turn = new Group()
  turn.rotation.y = yaw
  group.add(turn)

  const accents = ACCENTS.map((id) => cargo.find((c) => c.id === id))
  const wins: Win[] = [
    { x: -6.8, z: -0.4, height: 8.2, accent: accents[0]?.color ?? paper.cobalt, label: accents[0]?.label ?? '' },
    { x: 0, z: 0.9, height: 9.8, accent: accents[1]?.color ?? paper.ink, label: accents[1]?.label ?? '' },
    { x: 6.8, z: -0.4, height: 8.6, accent: accents[2]?.color ?? paper.leaf, label: accents[2]?.label ?? '' },
  ]

  const kit = new PaperKit()
  const top = addPlinth(kit, 14.4, { seed: 5, shrink: 0.055 })
  const roofShape = new Shape()
  roofShape.moveTo(-WINDOW_W / 2 - 0.5, 0)
  roofShape.lineTo(WINDOW_W / 2 + 0.5, 0)
  roofShape.lineTo(0, 2.6)
  roofShape.closePath()

  const dotGeometry = new CylinderGeometry(0.14, 0.14, 0.08, 10).rotateX(Math.PI / 2)
  const screens: BufferGeometry[] = []
  const titles: BufferGeometry[] = []
  const lamps: BufferGeometry[] = []

  wins.forEach((win, i) => {
    kit.box(WINDOW_W, win.height, DEPTH, paper.white, { x: win.x, y: top + win.height / 2, z: win.z })
    kit.add(new ExtrudeGeometry(roofShape, { depth: DEPTH + 0.8, bevelEnabled: false }), win.accent, {
      x: win.x,
      y: top + win.height,
      z: win.z - DEPTH / 2 - 0.4,
    })
    const front = win.z + DEPTH / 2
    const barY = top + win.height - BAR_H / 2 - 0.25
    kit.box(SCREEN_W + 0.5, BAR_H, 0.14, paper.ink, { x: win.x, y: barY, z: front + 0.05 })
    ;[paper.rose, paper.sun, paper.leaf].forEach((color, d) => {
      kit.add(dotGeometry, color, { x: win.x - SCREEN_W / 2 + 0.2 + d * 0.42, y: barY, z: front + 0.14 })
    })
    const contentH = win.height - BAR_H - 0.9
    const screen = new PlaneGeometry(SCREEN_W, contentH)
    screen.translate(win.x, top + 0.45 + contentH / 2, front + 0.04)
    screens.push(screen)
    const title = new PlaneGeometry(2.6, 0.6)
    const uv = title.getAttribute('uv')
    for (let v = 0; v < uv.count; v++) uv.setXY(v, uv.getX(v) * 0.5, 1 - (i + 1 - uv.getY(v)) / 3)
    title.translate(win.x - SCREEN_W / 2 + 2.75, barY, front + 0.16)
    titles.push(title)
    for (const side of [-1, 1]) {
      const lampX = win.x + side * (WINDOW_W / 2 + 0.9)
      kit.box(0.12, 2.6, 0.12, paper.ink, { x: lampX, y: top + 1.3, z: front + 0.9 })
      lamps.push(new BoxGeometry(0.5, 0.4, 0.5).translate(lampX, top + 2.7, front + 0.9))
    }
  })
  for (const [x, z, h] of [[-11.5, 1.5, 3.6], [11.2, 0.5, 4.2], [-9.4, -4.4, 3.2], [9.6, -4.8, 3.8], [0, -5.6, 4.4], [-3.6, 5.8, 2.6]] as const) {
    addTree(kit, x, top, z, h)
  }
  turn.add(kit.build())

  const screenMesh = new Mesh(mergeGeometries(screens, false), paperMaterial(paper.white, { lamp: true }))
  turn.add(screenMesh)
  const lampMesh = new Mesh(mergeGeometries(lamps, false), paperMaterial(paper.sun, { lamp: true }))
  turn.add(lampMesh)

  const labels = wins.map((w) => w.label)
  const atlas = titleTexture(labels)
  const titleMesh = new Mesh(mergeGeometries(titles, false), new MeshBasicMaterial({ map: atlas.texture, transparent: true, alphaTest: 0.4 }))
  turn.add(titleMesh)

  const blockCount = wins.length * 5
  const blocks = new InstancedMesh(new BoxGeometry(1, 1, 0.14), new MeshLambertMaterial({ flatShading: true }), blockCount)
  blocks.frustumCulled = false
  const shade = new Color(paper.shade)
  const rose = new Color(paper.rose)
  wins.forEach((win, w) => {
    const accent = new Color(win.accent)
    const tones = [accent, shade, accent.clone().lerp(new Color(paper.white), 0.45), rose, shade]
    tones.forEach((tone, j) => blocks.setColorAt(w * 5 + j, tone))
  })
  turn.add(blocks)

  const state = new Float32Array(blockCount * 4)
  const first = LAYOUTS[0]
  wins.forEach((_, w) => first?.forEach((r, j) => state.set(r, (w * 5 + j) * 4)))
  const matrix = new Matrix4()
  const pos = new Vector3()
  const scl = new Vector3()
  const rot = new Quaternion()

  const cursorBody = new Group()
  const cursorMain = new Mesh(cursorGeometry(0.55, 0.16), paperMaterial(paper.ink))
  const cursorEdge = new Mesh(cursorGeometry(0.7, 0.1), paperMaterial(paper.white))
  cursorEdge.position.set(-0.08, 0.07, -0.08)
  cursorBody.add(cursorEdge, cursorMain)
  cursorMain.castShadow = true
  turn.add(cursorBody)
  const cursor = new Vector3(wins[0]?.x ?? 0, top + 8, 3)

  return {
    object: group,
    update(frame: Frame) {
      tickPaper(frame)
      const slot = Math.floor(frame.time / SWAP_EVERY)
      const phase = (frame.time / SWAP_EVERY) % 1
      wins.forEach((win, w) => {
        const layout = LAYOUTS[(slot + w) % LAYOUTS.length] ?? LAYOUTS[0]
        const contentH = win.height - BAR_H - 0.9
        const bottom = top + 0.45
        const front = win.z + DEPTH / 2
        layout?.forEach((rect, j) => {
          const i = (w * 5 + j) * 4
          for (let k = 0; k < 4; k++) {
            state[i + k] = MathUtils.damp(state[i + k] ?? 0, rect[k] ?? 0, 5 - j * 0.35, frame.dt)
          }
          const [l = 0, t = 0, rw = 1, rh = 1] = [state[i], state[i + 1], state[i + 2], state[i + 3]]
          const pad = 0.05
          const width = Math.max(0.01, rw * SCREEN_W - pad * 2)
          const height = Math.max(0.01, rh * contentH - pad * 2)
          pos.set(win.x - SCREEN_W / 2 + l * SCREEN_W + pad + width / 2, bottom + contentH - t * contentH - pad - height / 2, front + 0.12 + j * 0.09)
          scl.set(width, height, 1)
          blocks.setMatrixAt(w * 5 + j, matrix.compose(pos, rot, scl))
        })
      })
      blocks.instanceMatrix.needsUpdate = true

      const target = wins[slot % wins.length] ?? wins[0]
      if (target) {
        const click = Math.exp(-Math.pow((phase - 0.9) * 9, 2))
        const tx = target.x + 1.3
        const ty = top + target.height * 0.55
        cursor.x = MathUtils.damp(cursor.x, tx, 2.2, frame.dt)
        cursor.y = MathUtils.damp(cursor.y, ty, 2.2, frame.dt)
        cursor.z = target.z + DEPTH / 2 + 1.1
        cursorBody.position.set(cursor.x, cursor.y + Math.sin(frame.time * 1.7) * 0.18 - click * 0.25, cursor.z)
        cursorBody.scale.setScalar(1 - click * 0.12)
      }
    },
  }
}
