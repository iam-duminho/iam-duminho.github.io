import {
  BackSide,
  BufferGeometry,
  CircleGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  Points,
  Shape,
  ShapeGeometry,
  ShaderMaterial,
  SphereGeometry,
  type WebGLProgramParametersWithUniforms,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { paper } from '../core/palette'
import type { Frame, Prop } from '../core/prop'
import { placement, rng } from './paper'

const RADIUS = 380

/** Pins everything to the far plane, so the sky never clips and never needs a far plane that reaches it. */
function pinToFar(shader: WebGLProgramParametersWithUniforms): void {
  shader.vertexShader = shader.vertexShader.replace(
    '#include <project_vertex>',
    '#include <project_vertex>\n  gl_Position = gl_Position.xyww;',
  )
}

function skyBasic(color: string): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ color, fog: false, depthWrite: false })
  material.onBeforeCompile = pinToFar
  return material
}

function createDome(): { mesh: Mesh; top: { value: Color }; horizon: { value: Color } } {
  const top = { value: new Color() }
  const horizon = { value: new Color() }
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uTop: top, uHorizon: horizon },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww;
      }`,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        float t = pow(smoothstep(0.0, 0.8, h), 0.75);
        // Six torn-paper bands with soft seams.
        float bands = 6.0;
        float b = t * bands;
        float seam = smoothstep(0.0, 0.06, fract(b));
        float level = (floor(b) + seam) / bands;
        gl_FragColor = vec4(mix(uHorizon, uTop, level), 1.0);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new Mesh(new SphereGeometry(RADIUS * 1.15, 32, 20), material)
  mesh.renderOrder = -100
  mesh.frustumCulled = false
  return { mesh, top, horizon }
}

function sunRays(inner: number, outer: number, rays: number): Shape {
  const shape = new Shape()
  for (let i = 0; i < rays * 2; i++) {
    const a = (i / (rays * 2)) * Math.PI * 2
    const r = i % 2 === 0 ? outer : inner
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  shape.closePath()
  return shape
}

function crescent(radius: number): Shape {
  const bite = radius * 0.8
  const d = radius * 0.5
  const x = (d * d + radius * radius - bite * bite) / (2 * d)
  const y = Math.sqrt(radius * radius - x * x)
  const phi = Math.atan2(y, x)
  const psi = Math.atan2(y, x - d)
  const shape = new Shape()
  const steps = 28
  for (let i = 0; i <= steps; i++) {
    const a = phi + ((Math.PI * 2 - 2 * phi) * i) / steps
    const px = Math.cos(a) * radius
    const py = Math.sin(a) * radius
    if (i === 0) shape.moveTo(px, py)
    else shape.lineTo(px, py)
  }
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI * 2 - psi - ((Math.PI * 2 - 2 * psi) * i) / steps
    shape.lineTo(d + Math.cos(a) * bite, Math.sin(a) * bite)
  }
  shape.closePath()
  return shape
}

function cloudShape(rand: () => number): { shape: Shape; width: number } {
  const radii: number[] = []
  const count = 3 + Math.floor(rand() * 3)
  for (let i = 0; i < count; i++) radii.push(3 + rand() * 4.5)
  const width = radii.reduce((a, r) => a + r * 2, 0)
  const shape = new Shape()
  shape.moveTo(-width / 2, 0)
  shape.lineTo(width / 2, 0)
  let cx = width / 2
  for (const r of radii) {
    cx -= r
    shape.absarc(cx, 0, r, 0, Math.PI, false)
    cx -= r
  }
  shape.closePath()
  return { shape, width }
}

const LAYER_SCALE = [1, 0.8, 0.58] as const

function createClouds(): { belt: Group; layers: Mesh[] } {
  const rand = rng(7)
  const buckets: BufferGeometry[][] = [[], [], []]
  const clouds = 16
  for (let c = 0; c < clouds; c++) {
    const azimuth = (c / clouds) * Math.PI * 2 + (rand() - 0.5) * 0.25
    const elevation = MathUtils.degToRad(7 + rand() * 24)
    const scale = 0.9 + rand() * 0.9
    const { shape } = cloudShape(rand)
    for (let layer = 0; layer < 3; layer++) {
      const k = LAYER_SCALE[layer] ?? 1
      const geometry = new ShapeGeometry(shape, 8)
      geometry.deleteAttribute('uv')
      geometry.deleteAttribute('normal')
      geometry.applyMatrix4(
        placement({ sx: scale * k, sy: scale * k, y: -layer * 0.6 * scale, z: -(RADIUS - layer * 1.5) }),
      )
      geometry.applyMatrix4(placement({ rx: elevation }))
      geometry.applyMatrix4(placement({ ry: azimuth }))
      buckets[layer]?.push(geometry)
    }
  }
  const belt = new Group()
  const layers = buckets.map((parts, i) => {
    const mesh = new Mesh(mergeGeometries(parts, false), skyBasic('#ffffff'))
    mesh.renderOrder = -70 + i
    mesh.frustumCulled = false
    belt.add(mesh)
    return mesh
  })
  return { belt, layers }
}

function createStars(): { points: Points; lamps: { value: number }; time: { value: number } } {
  const rand = rng(23)
  const count = 170
  const positions = new Float32Array(count * 3)
  const sizes = new Float32Array(count)
  const phases = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const azimuth = rand() * Math.PI * 2
    const elevation = MathUtils.degToRad(6 + Math.pow(rand(), 0.8) * 78)
    positions[i * 3] = Math.sin(azimuth) * Math.cos(elevation) * RADIUS
    positions[i * 3 + 1] = Math.sin(elevation) * RADIUS
    positions[i * 3 + 2] = -Math.cos(azimuth) * Math.cos(elevation) * RADIUS
    sizes[i] = rand() < 0.12 ? 9 : 3.5 + rand() * 2.5
    phases[i] = rand() * 6.28
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('aSize', new Float32BufferAttribute(sizes, 1))
  geometry.setAttribute('aPhase', new Float32BufferAttribute(phases, 1))
  const lamps = { value: 0 }
  const time = { value: 0 }
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: { uLamps: lamps, uTime: time },
    vertexShader: `
      attribute float aSize;
      attribute float aPhase;
      uniform float uLamps;
      uniform float uTime;
      varying float vAlpha;
      void main() {
        float twinkle = 0.65 + 0.35 * sin(uTime * 1.3 + aPhase);
        float horizon = smoothstep(0.02, 0.2, normalize(position).y);
        vAlpha = smoothstep(0.35, 0.9, uLamps) * twinkle * horizon;
        gl_PointSize = aSize;
        gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww;
      }`,
    fragmentShader: `
      varying float vAlpha;
      void main() {
        vec2 p = abs(gl_PointCoord - 0.5);
        if (p.x + p.y > 0.5) discard;
        gl_FragColor = vec4(1.0, 0.98, 0.9, vAlpha);
      }`,
  })
  const points = new Points(geometry, material)
  points.frustumCulled = false
  points.renderOrder = -90
  return { points, lamps, time }
}

export function createSky(): Prop {
  const group = new Group()
  const dome = createDome()
  group.add(dome.mesh)
  const stars = createStars()
  group.add(stars.points)

  const sunPivot = new Group()
  sunPivot.rotation.order = 'YXZ'
  const sunHalo = new Mesh(new ShapeGeometry(sunRays(34, 52, 18)), skyBasic(paper.sun))
  const sunDisc = new Mesh(new CircleGeometry(28, 56), skyBasic(paper.sun))
  const sunCore = new Mesh(new CircleGeometry(20, 56), skyBasic('#fff4cf'))
  sunHalo.position.z = -RADIUS
  sunDisc.position.z = -RADIUS + 0.5
  sunCore.position.z = -RADIUS + 1
  for (const [i, m] of [sunHalo, sunDisc, sunCore].entries()) {
    m.renderOrder = -80 + i
    m.frustumCulled = false
  }
  sunPivot.add(sunHalo, sunDisc, sunCore)
  group.add(sunPivot)

  const moonPivot = new Group()
  moonPivot.rotation.order = 'YXZ'
  const moon = new Mesh(new ShapeGeometry(crescent(26), 12), skyBasic('#fff7e0'))
  const moonGlow = new Mesh(new CircleGeometry(34, 56), skyBasic('#8fa0e0'))
  moon.position.z = -RADIUS
  moon.rotation.z = 0.5
  moonGlow.position.z = -RADIUS - 0.5
  moon.renderOrder = -79
  moonGlow.renderOrder = -81
  moon.frustumCulled = false
  moonGlow.frustumCulled = false
  moonPivot.add(moonGlow, moon)
  group.add(moonPivot)

  const clouds = createClouds()
  group.add(clouds.belt)

  const white = new Color(paper.white)
  const scratch = new Color()
  const tints = [0.55, 0.3, 0.0] as const

  return {
    object: group,
    update(frame: Frame) {
      const { mood } = frame
      dome.top.value.copy(mood.skyTop)
      dome.horizon.value.copy(mood.skyHorizon)
      stars.lamps.value = mood.lamps
      stars.time.value = frame.time

      const lift = MathUtils.degToRad(mood.sunElevation * 0.22 + 3)
      // The sun crosses with the day so it stands behind the name in the morning and behind the AI isle at dusk.
      sunPivot.rotation.set(lift, MathUtils.lerp(-0.3, 1.2, Math.min(1, mood.lamps / 0.7)), 0)
      moonPivot.rotation.set(lift * 0.95, 1.5, 0)
      const sunScale = 1 - MathUtils.smoothstep(mood.lamps, 0.5, 0.85)
      sunPivot.visible = sunScale > 0.01
      sunPivot.scale.setScalar(Math.max(0.001, sunScale))
      sunHalo.rotation.z = frame.time * 0.04
      sunDisc.material.color.set(paper.sun).lerp(scratch.set(paper.signal), MathUtils.smoothstep(mood.lamps, 0.3, 0.8) * 0.7)
      const moonScale = MathUtils.smoothstep(mood.lamps, 0.7, 0.95)
      moonPivot.visible = moonScale > 0.01
      moonPivot.scale.setScalar(Math.max(0.001, moonScale))

      const night = MathUtils.smoothstep(mood.lamps, 0.1, 0.9)
      clouds.belt.rotation.y = frame.time * 0.004
      clouds.layers.forEach((mesh, i) => {
        const material = mesh.material
        if (!(material instanceof MeshBasicMaterial)) return
        const k = tints[i] ?? 0
        material.color.copy(mood.skyHorizon).lerp(white, (0.35 + k) * (1 - night * 0.8))
        material.color.lerp(mood.skyTop, (0.15 + (0.55 - k) * 0.35) * night)
      })
    },
  }
}
