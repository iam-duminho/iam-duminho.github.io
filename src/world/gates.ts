import {
  CanvasTexture,
  CylinderGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshLambertMaterial,
  OctahedronGeometry,
  PlaneGeometry,
  SRGBColorSpace,
} from 'three'
import { paper } from '../core/palette'
import type { Frame, Prop } from '../core/prop'
import { waveHeight } from '../core/waves'
import { easeOutBack, PaperKit, worldXZ } from './paper'

export type Gate = Prop & {
  /** The banner flips from white to green and the lanterns light. */
  pass(): void
  reset(): void
}

const FONT = "'Big Shoulders Variable'"
const BANNER_BOTTOM = 6.8
const BANNER_HEIGHT = 2.8

function drawBanner(canvas: HTMLCanvasElement, label: string, passed: boolean): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const { width, height } = canvas
  ctx.fillStyle = passed ? paper.leaf : paper.white
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = passed ? paper.white : paper.signal
  ctx.fillRect(0, 0, width, 14)
  ctx.fillRect(0, height - 14, width, 14)
  ctx.fillStyle = passed ? paper.white : paper.ink
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  const text = label.toUpperCase()
  let size = 190
  do {
    ctx.font = `800 ${size}px ${FONT}, sans-serif`
    size -= 8
  } while (ctx.measureText(text).width > width * 0.62 && size > 40)
  ctx.fillText(text, width / 2, height / 2 + 6)
  if (passed) {
    ctx.strokeStyle = paper.white
    ctx.lineWidth = 22
    ctx.lineCap = 'square'
    ctx.beginPath()
    ctx.moveTo(width * 0.08, height * 0.52)
    ctx.lineTo(width * 0.13, height * 0.68)
    ctx.lineTo(width * 0.2, height * 0.32)
    ctx.stroke()
  }
}

function bannerFace(label: string, passed: boolean, width: number): { mesh: Mesh; material: MeshLambertMaterial; redraw: () => void } {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = Math.round((1024 * BANNER_HEIGHT) / width)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  const redraw = (): void => {
    drawBanner(canvas, label, passed)
    texture.needsUpdate = true
  }
  redraw()
  const material = new MeshLambertMaterial({ map: texture, emissive: '#ffffff', emissiveMap: texture, emissiveIntensity: 0, flatShading: true })
  const mesh = new Mesh(new PlaneGeometry(width, BANNER_HEIGHT), material)
  mesh.castShadow = true
  return { mesh, material, redraw }
}

export function createGate(label: string, width: number): Gate {
  const group = new Group()
  const half = width / 2

  const kit = new PaperKit()
  for (const side of [-1, 1]) {
    kit.add(new CylinderGeometry(1.15, 1.45, 1.1, 6), paper.signal, { x: side * half, y: 0.05 })
    kit.add(new CylinderGeometry(1.0, 1.15, 0.9, 6), paper.white, { x: side * half, y: 1.05 })
    kit.cone(0.95, 1.1, 6, paper.signal, { x: side * half, y: 2.05 })
    kit.box(0.16, 8.8, 0.16, paper.white, { x: side * half, y: 6.4 })
    kit.cone(0.32, 0.8, 4, paper.signal, { x: side * half, y: 11.2 })
  }
  const buoys = kit.build()
  group.add(buoys)

  const banner = new Group()
  banner.position.y = BANNER_BOTTOM + BANNER_HEIGHT / 2
  group.add(banner)
  const bannerWidth = width - 1.2
  const cards: { front: ReturnType<typeof bannerFace>; back: ReturnType<typeof bannerFace>; pivot: Group }[] = []
  for (const side of [1, -1]) {
    const pivot = new Group()
    const front = bannerFace(label, false, bannerWidth)
    const back = bannerFace(label, true, bannerWidth)
    pivot.position.z = side * 0.06
    front.mesh.position.z = side * 0.02
    back.mesh.position.z = -side * 0.02
    // The banner flips about its long axis, so the green face is printed upside down to land upright.
    if (side === 1) {
      back.mesh.rotation.x = Math.PI
    } else {
      front.mesh.rotation.y = Math.PI
      back.mesh.rotation.z = Math.PI
    }
    pivot.add(front.mesh, back.mesh)
    banner.add(pivot)
    cards.push({ front, back, pivot })
  }
  void document.fonts.load(`800 160px ${FONT}`).then(() => document.fonts.ready).then(() => {
    for (const card of cards) {
      card.front.redraw()
      card.back.redraw()
    }
  })

  const rope = new PaperKit()
  rope.box(bannerWidth + 0.6, 0.1, 0.1, paper.ink, { y: BANNER_HEIGHT / 2 + 0.08 })
  rope.box(bannerWidth + 0.6, 0.1, 0.1, paper.ink, { y: -BANNER_HEIGHT / 2 - 0.08 })
  banner.add(rope.build({ cast: false }))

  const lanternMaterial = new MeshLambertMaterial({ color: paper.sun, emissive: paper.sun, emissiveIntensity: 0, flatShading: true })
  const lanternGeometry = new OctahedronGeometry(0.55)
  const lanterns: Mesh[] = []
  for (const [x, y] of [
    [-half, 2.2],
    [half, 2.2],
    [-half + 0.2, BANNER_BOTTOM - 0.9],
    [half - 0.2, BANNER_BOTTOM - 0.9],
  ] as const) {
    const lantern = new Mesh(lanternGeometry, lanternMaterial)
    lantern.scale.set(0.8, 1.2, 0.8)
    lantern.position.set(x, y, 0)
    group.add(lantern)
    lanterns.push(lantern)
  }

  const dim = 0.7
  let passed = false
  let flip = 0
  let lit = 0
  const centre = { x: 0, z: 0 }
  const left = { x: 0, z: 0 }
  const right = { x: 0, z: 0 }

  return {
    object: group,
    pass() {
      passed = true
    },
    reset() {
      passed = false
      flip = 0
      lit = 0
    },
    update(frame: Frame) {
      const time = frame.time
      flip = MathUtils.clamp(flip + (passed ? frame.dt : -frame.dt) / 1.1, 0, 1)
      lit = MathUtils.damp(lit, passed ? 1 : 0, 3, frame.dt)
      worldXZ(group, centre)
      const e = group.matrixWorld.elements
      const ax = e[0] ?? 1
      const az = e[2] ?? 0
      left.x = centre.x - ax * half
      left.z = centre.z - az * half
      right.x = centre.x + ax * half
      right.z = centre.z + az * half
      const base = waveHeight(centre.x, centre.z, time)
      const yl = waveHeight(left.x, left.z, time) - base
      const yr = waveHeight(right.x, right.z, time) - base
      buoys.position.y = (yl + yr) / 2
      buoys.rotation.z = Math.atan2(yr - yl, width) * 0.7
      banner.position.y = BANNER_BOTTOM + BANNER_HEIGHT / 2 + (yl + yr) / 2
      banner.rotation.z = buoys.rotation.z
      banner.rotation.y = Math.sin(time * 0.8) * 0.02
      banner.rotation.x = Math.sin(time * 1.3 + centre.x) * 0.015
      for (const card of cards) card.pivot.rotation.x = Math.PI * easeOutBack(flip)
      const tint = dim + (1 - dim) * MathUtils.smoothstep(flip, 0, 0.5)
      for (const card of cards) {
        card.front.material.color.setScalar(tint)
        card.back.material.color.setScalar(tint)
        card.front.material.emissiveIntensity = frame.mood.lamps * 0.5
        card.back.material.emissiveIntensity = frame.mood.lamps * 0.5
      }
      lanternMaterial.emissiveIntensity = Math.max(frame.mood.lamps * 1.5, lit * 1.7)
      const glow = 0.45 + 0.55 * lit
      lanternMaterial.color.set(paper.sun).multiplyScalar(glow + 0.2)
      lanterns.forEach((lantern, i) => {
        lantern.rotation.y = time * 0.6 + i
        lantern.position.y = (i < 2 ? 2.2 : BANNER_BOTTOM - 0.9) + (i < 2 ? yl * (i === 0 ? 1 : 0) + yr * (i === 1 ? 1 : 0) : (yl + yr) / 2) + Math.sin(time * 1.4 + i) * 0.08
      })
    },
  }
}
