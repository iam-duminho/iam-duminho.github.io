import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
  type IUniform,
  type WebGLProgramParametersWithUniforms,
} from 'three'
import type { Frame, Prop } from '../core/prop'
import { waveGLSL } from '../core/waves'
import { isles } from './layout'
import { rng } from './paper'

export type Sea = Prop & {
  follow(x: number, z: number): void
  /** `heading` is the boat's `rotation.y`. `speed` is world units per second. */
  setBoat(x: number, z: number, heading: number, speed: number): void
}

const SIZE = 320
const CELLS = 160
const STEP = SIZE / CELLS

const timeUniform: IUniform<number> = { value: 0 }
const seaColor: IUniform<Color> = { value: new Color() }
const crestColor: IUniform<Color> = { value: new Color() }

function patchSea(shader: WebGLProgramParametersWithUniforms): void {
  shader.uniforms.uTime = timeUniform
  shader.uniforms.uSea = seaColor
  shader.uniforms.uCrest = crestColor
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nuniform float uTime;\nvarying vec3 vWorldPos;\n${waveGLSL}`)
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vec2 wp = (modelMatrix * vec4(transformed, 1.0)).xz;
      transformed.y += waveHeight(wp, uTime);
      vWorldPos = vec3(wp.x, transformed.y, wp.y);`,
    )
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 uSea;\nuniform vec3 uCrest;\nvarying vec3 vWorldPos;')
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      vec3 facet = normalize(cross(dFdx(vWorldPos), dFdy(vWorldPos)));
      float tint = fract(sin(dot(floor(facet.xz * 240.0), vec2(12.9898, 78.233))) * 43758.5453);
      float k = clamp((1.0 - facet.y) * 9.0 + vWorldPos.y * 0.55 + 0.12 + (tint - 0.5) * 0.14, 0.0, 1.0);
      diffuseColor.rgb = mix(uSea, uCrest, k);`,
    )
}

/** Foam is a flat white cutout draped over the waves by the same function as the water. */
function patchFoam(shader: WebGLProgramParametersWithUniforms): void {
  shader.uniforms.uTime = timeUniform
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nuniform float uTime;\n${waveGLSL}`)
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vec4 local = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        local = instanceMatrix * local;
      #endif
      vec2 wp = (modelMatrix * local).xz;
      transformed.y += waveHeight(wp, uTime) + 0.14;`,
    )
}

function createFoamMaterial(): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ color: '#fffdf8', flatShading: true })
  material.onBeforeCompile = patchFoam
  return material
}

/** A cut-paper band around an ellipse. The outer edge is scalloped, the inner edge wanders. */
function ringGeometry(rx: number, rz: number, width: number, seed: number, scallops: number): BufferGeometry {
  const segments = 120
  const rand = rng(seed)
  const phase = [rand() * 6.28, rand() * 6.28, rand() * 6.28]
  const positions: number[] = []
  const indices: number[] = []
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2
    const wander = 1 + 0.035 * Math.sin(3 * a + (phase[0] ?? 0)) + 0.02 * Math.sin(7 * a + (phase[1] ?? 0))
    const scallop = Math.abs(Math.sin((a * scallops) / 2 + (phase[2] ?? 0)))
    const w = width * (0.45 + 0.55 * scallop)
    const c = Math.cos(a)
    const s = Math.sin(a)
    positions.push(c * rx * wander, 0, s * rz * wander)
    positions.push(c * (rx * wander + w), 0, s * (rz * wander + w))
  }
  for (let i = 0; i < segments; i++) {
    const a = i * 2
    const b = ((i + 1) % segments) * 2
    indices.push(a, b, a + 1, a + 1, b, b + 1)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

interface Ring {
  readonly mesh: Mesh
  readonly phase: number
  readonly spin: number
}

const DASH_ARM = 10
const DASH_TRAIL = 5
const DASH_BOW = 4
const DASH_COUNT = DASH_ARM * 2 + DASH_TRAIL + DASH_BOW
const ARM_ANGLE = 0.34

function dashGeometry(): BufferGeometry {
  // A long paper sliver with 4 columns so it can drape over a wave.
  const geometry = new PlaneGeometry(1, 0.22, 4, 1)
  geometry.rotateX(-Math.PI / 2)
  return geometry
}

export function createSea(): Sea {
  const group = new Group()

  const material = new MeshLambertMaterial({ color: '#2450e0', flatShading: true })
  material.onBeforeCompile = patchSea
  const plane = new PlaneGeometry(SIZE, SIZE, CELLS, CELLS)
  plane.rotateX(-Math.PI / 2)
  const water = new Mesh(plane, material)
  water.receiveShadow = true
  water.frustumCulled = false
  group.add(water)

  const foamMaterial = createFoamMaterial()
  const rings: Ring[] = []
  const addRing = (x: number, z: number, rx: number, rz: number, width: number, seed: number, scallops: number): void => {
    const mesh = new Mesh(ringGeometry(rx, rz, width, seed, scallops), foamMaterial)
    mesh.position.set(x, 0, z)
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    group.add(mesh)
    const rand = rng(seed + 99)
    // An ellipse that turns would cross its neighbours.
    const spin = rx === rz ? (rand() - 0.5) * 0.05 : 0
    rings.push({ mesh, phase: rand() * 6.28, spin })
  }

  let seed = 11
  for (const isle of Object.values(isles)) {
    const r = isle.radius
    addRing(isle.x, isle.z, r * 0.9, r * 0.9, r * 0.12, (seed += 5), 14)
    addRing(isle.x, isle.z, r * 1.08, r * 1.08, r * 0.07, (seed += 5), 22)
    addRing(isle.x, isle.z, r * 1.24, r * 1.24, r * 0.045, (seed += 5), 30)
  }
  addRing(0, -6, 18.5, 8.6, 1.3, 41, 16)
  addRing(0, -6, 21, 10.8, 0.75, 43, 26)
  addRing(0, -6, 23.4, 12.9, 0.5, 47, 34)

  const dashes = new InstancedMesh(dashGeometry(), foamMaterial, DASH_COUNT)
  dashes.frustumCulled = false
  dashes.receiveShadow = true
  group.add(dashes)

  const boat = { x: 0, z: 0, heading: 0, speed: 0, power: 0 }
  const origin = new Vector3()
  const scale = new Vector3()
  const lift = new Quaternion()
  const yAxis = new Vector3(0, 1, 0)
  const matrix = new Matrix4()

  const placeDash = (index: number, lx: number, lz: number, angle: number, length: number, thick: number): void => {
    const cos = Math.cos(boat.heading)
    const sin = Math.sin(boat.heading)
    origin.set(boat.x + lx * cos + lz * sin, 0, boat.z - lx * sin + lz * cos)
    lift.setFromAxisAngle(yAxis, boat.heading + angle)
    scale.set(Math.max(0.0001, length), 1, Math.max(0.0001, thick))
    dashes.setMatrixAt(index, matrix.compose(origin, lift, scale))
  }

  const updateWake = (time: number): void => {
    const p = boat.power
    let n = 0
    const speedPhase = time * (0.35 + p * 0.5)
    for (const side of [-1, 1]) {
      for (let j = 0; j < DASH_ARM; j++) {
        const s = ((j + speedPhase) % DASH_ARM) / DASH_ARM
        const dist = 1.6 + s * 15 * (0.4 + 0.6 * p)
        const fade = Math.min(1, s * 6) * (1 - s * s)
        const lx = -dist * Math.cos(ARM_ANGLE) - 0.9
        const lz = side * (0.9 + dist * Math.sin(ARM_ANGLE))
        const angle = Math.atan2(-side * Math.sin(ARM_ANGLE), -Math.cos(ARM_ANGLE))
        placeDash(n++, lx, lz, angle, (0.9 + s * 2.2) * p * fade * 1.4, (0.8 + s * 0.4) * p * fade)
      }
    }
    for (let j = 0; j < DASH_TRAIL; j++) {
      const s = ((j + speedPhase * 1.3) % DASH_TRAIL) / DASH_TRAIL
      const fade = Math.min(1, s * 5) * (1 - s)
      placeDash(n++, -2.6 - s * 9 * p, Math.sin(time * 0.9 + j * 2.1) * 0.35, Math.PI, (1.4 + s) * p * fade, 1.6 * p * fade)
    }
    for (let j = 0; j < DASH_BOW; j++) {
      const side = j % 2 === 0 ? -1 : 1
      const row = j < 2 ? 0 : 1
      const pulse = 0.75 + 0.25 * Math.sin(time * 4 + j * 1.7)
      placeDash(n++, 1.7 - row * 0.5, side * (0.62 + row * 0.18), Math.atan2(side * 0.5, -1) + Math.PI, (0.9 - row * 0.2) * p * pulse, 1.3 * p)
    }
    dashes.instanceMatrix.needsUpdate = true
  }

  return {
    object: group,
    follow(x, z) {
      water.position.set(Math.round(x / STEP) * STEP, 0, Math.round(z / STEP) * STEP)
    },
    setBoat(x, z, heading, speed) {
      boat.x = x
      boat.z = z
      boat.heading = heading
      boat.speed = speed
    },
    update(frame: Frame) {
      timeUniform.value = frame.time
      seaColor.value.copy(frame.mood.sea)
      crestColor.value.copy(frame.mood.crest)
      boat.power = MathUtils.damp(boat.power, MathUtils.smoothstep(boat.speed, 0.3, 7), 3, frame.dt)
      for (const ring of rings) {
        const breathe = 1 + 0.018 * Math.sin(frame.time * 0.55 + ring.phase)
        ring.mesh.scale.set(breathe, 1, breathe)
        ring.mesh.rotation.y = frame.time * ring.spin
      }
      updateWake(frame.time)
    },
  }
}
