import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  OctahedronGeometry,
  PlaneGeometry,
  ShaderMaterial,
  SRGBColorSpace,
} from 'three'
import type { Cargo } from '../content/profile'
import { paper } from '../core/palette'
import type { Frame, Prop } from '../core/prop'
import { waveSlope } from '../core/waves'
import { easeInOut, PaperKit, paperMaterial, worldXZ } from './paper'

export type Crate = Prop & {
  /** Leaps, unfolds and shrinks away in about 0.8 seconds. */
  collect(): void
  reset(): void
}

const SIZE = 2.4
const HALF = SIZE / 2
const DRAFT = 0.5
const POP_SECONDS = 0.8
const FONT = "'Big Shoulders Variable'"

function drawLabel(canvas: HTMLCanvasElement, text: string, color: string): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const { width, height } = canvas
  ctx.fillStyle = paper.white
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = color
  ctx.fillRect(0, height - 26, width, 26)
  ctx.fillStyle = paper.ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  let size = 200
  do {
    ctx.font = `800 ${size}px ${FONT}, sans-serif`
    size -= 8
  } while (ctx.measureText(text).width > width * 0.84 && size > 40)
  ctx.fillText(text.toUpperCase(), width / 2, (height - 26) / 2 + 6)
}

function createColumn(color: string): { mesh: Mesh; strength: { value: number } } {
  const strength = { value: 1 }
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    fog: false,
    uniforms: { uColor: { value: new Color(color) }, uStrength: strength },
    vertexShader: `
      varying float vH;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vH = position.y / 42.0 + 0.5;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uStrength;
      varying float vH;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.5);
        float a = edge * (1.0 - vH) * 0.55 * uStrength;
        gl_FragColor = vec4(uColor * a, a);
      }`,
  })
  const mesh = new Mesh(new CylinderGeometry(0.45, 1.1, 42, 6, 1, true), material)
  mesh.position.y = 20
  mesh.frustumCulled = false
  return { mesh, strength }
}

export function createCrate(cargo: Cargo): Crate {
  const group = new Group()
  const body = new Group()
  group.add(body)

  const kit = new PaperKit()
  const color = new Color(cargo.color)
  const lid = color.clone().lerp(new Color(paper.white), 0.28)
  kit.box(SIZE, 1.7, SIZE, cargo.color, { y: 1.7 / 2 - DRAFT })
  kit.box(SIZE + 0.1, 0.16, SIZE + 0.1, lid, { y: 1.7 - DRAFT + 0.04 })
  kit.box(SIZE + 0.14, 1.76, 0.3, paper.white, { y: 0.88 - DRAFT, z: HALF - 0.28 })
  kit.box(0.3, 1.76, SIZE + 0.14, paper.white, { y: 0.88 - DRAFT, x: -HALF + 0.28 })
  const shell = kit.build()
  body.add(shell)

  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  const redraw = (): void => {
    drawLabel(canvas, cargo.label, cargo.color)
    texture.needsUpdate = true
  }
  redraw()
  void document.fonts.load(`800 160px ${FONT}`).then(() => document.fonts.ready).then(redraw)
  const labelMaterial = new MeshBasicMaterial({ map: texture, toneMapped: false })
  const labelGeometry = new PlaneGeometry(1.7, 0.85)
  for (let i = 0; i < 4; i++) {
    const label = new Mesh(labelGeometry, labelMaterial)
    const angle = (i * Math.PI) / 2
    label.position.set(Math.sin(angle) * (HALF + 0.05), 0.7 - DRAFT, Math.cos(angle) * (HALF + 0.05))
    label.rotation.y = angle
    body.add(label)
  }

  const flapMaterial = paperMaterial(lid, { double: true })
  const flaps: Group[] = []
  for (let i = 0; i < 4; i++) {
    const pivot = new Group()
    const angle = (i * Math.PI) / 2
    pivot.position.set(Math.sin(angle) * HALF, 1.78 - DRAFT, Math.cos(angle) * HALF)
    pivot.rotation.y = angle
    const flap = new Mesh(new PlaneGeometry(SIZE, 1.3).rotateX(-Math.PI / 2).translate(0, 0, -0.65), flapMaterial)
    pivot.add(flap)
    pivot.visible = false
    body.add(pivot)
    flaps.push(pivot)
  }

  const column = createColumn(cargo.color)
  group.add(column.mesh)

  const marker = new Mesh(new OctahedronGeometry(0.85), paperMaterial(cargo.color))
  marker.scale.y = 1.6
  const markerRing = new Mesh(new OctahedronGeometry(1.1), paperMaterial(paper.white))
  markerRing.scale.set(0.55, 1.1, 0.55)
  const markerGroup = new Group()
  markerGroup.add(marker, markerRing)
  group.add(markerGroup)

  let pop = -1
  const origin = { x: 0, z: 0 }
  const slope = { x: 0, z: 0 }

  return {
    object: group,
    collect() {
      if (pop < 0) pop = 0
    },
    reset() {
      pop = -1
      group.visible = true
    },
    update(frame: Frame) {
      const time = frame.time
      if (pop >= 0) pop = Math.min(1, pop + frame.dt / POP_SECONDS)
      if (pop >= 1) {
        group.visible = false
        return
      }
      group.visible = true
      worldXZ(group, origin)
      waveSlope(origin.x, origin.z, time, slope)
      const p = Math.max(0, pop)
      const leap = Math.sin(Math.PI * Math.min(1, p * 1.15)) * 3.4
      const shrink = 1 - MathUtils.smoothstep(p, 0.4, 1)
      body.position.y = leap
      body.scale.setScalar(Math.max(0.001, shrink))
      body.rotation.z = Math.atan(slope.x) * 0.5 + Math.sin(time * 0.9 + origin.x) * 0.03
      body.rotation.x = -Math.atan(slope.z) * 0.5 + Math.cos(time * 0.8 + origin.z) * 0.03
      body.rotation.y = pop >= 0 ? easeInOut(p) * 2.4 : 0
      const open = pop >= 0 ? easeInOut(MathUtils.clamp(p * 2, 0, 1)) * 1.9 : 0
      for (const flap of flaps) {
        flap.visible = pop >= 0
        flap.rotation.x = open
      }
      const lift = 1 - easeInOut(p)
      column.strength.value = lift
      markerGroup.position.y = 6.2 + Math.sin(time * 1.6 + origin.x) * 0.45 + (pop >= 0 ? p * 5 : 0)
      markerGroup.rotation.y = time * 0.9
      markerGroup.scale.setScalar(Math.max(0.001, 1 - p))
    },
  }
}
