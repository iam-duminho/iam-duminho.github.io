import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  ShaderMaterial,
  Vector3,
  type BufferGeometry,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { paper } from '../../core/palette'
import type { Frame, Prop } from '../../core/prop'
import { addPlinth, addTree, PaperKit, paperMaterial, rng, tickPaper } from '../paper'

export type Harbour = Prop & {
  /** 0 keeps the lamp dark. 1 turns the beams and lanterns on. */
  setLit(t: number): void
}

const LANTERNS = 40
const TOWER_BASE = new Vector3(-2.4, 0, 2.2)
const LAMP_Y_OFFSET = 9.9

function createBeam(): { mesh: Mesh; lit: { value: number }; night: { value: number } } {
  const lit = { value: 0 }
  const night = { value: 0 }
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: { uLit: lit, uNight: night, uColor: { value: new Color('#ffe3a0') } },
    vertexShader: `
      varying float vAlong;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vAlong = position.x / 56.0;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uLit;
      uniform float uNight;
      uniform vec3 uColor;
      varying float vAlong;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 2.2);
        float fall = smoothstep(1.0, 0.05, vAlong) * smoothstep(0.0, 0.04, vAlong);
        float a = edge * fall * uLit * (0.22 + 0.5 * uNight);
        gl_FragColor = vec4(uColor * a, a);
      }`,
  })
  const geometry = new CylinderGeometry(8.5, 0.35, 56, 18, 1, true)
  geometry.rotateZ(-Math.PI / 2)
  geometry.translate(28, 0, 0)
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  return { mesh, lit, night }
}

export function createHarbour(): Harbour {
  const group = new Group()
  const rand = rng(404)

  const kit = new PaperKit()
  const top = addPlinth(kit, 10.4, { seed: 91, shrink: 0.075, colors: [paper.shade, paper.white, paper.shade, paper.white] })
  const tx = TOWER_BASE.x
  const tz = TOWER_BASE.z

  const bands = 4
  const bandH = 9.6 / bands
  for (let i = 0; i < bands; i++) {
    const r0 = 2.7 - (i / bands) * 1.0
    const r1 = 2.7 - ((i + 1) / bands) * 1.0
    kit.add(new CylinderGeometry(r1, r0, bandH, 8), i % 2 === 0 ? paper.white : paper.signal, { x: tx, y: top + bandH * i + bandH / 2, z: tz })
  }
  const gallery = top + 9.6
  kit.add(new CylinderGeometry(2.5, 2.1, 0.5, 8), paper.ink, { x: tx, y: gallery + 0.25, z: tz })
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    kit.box(0.14, 0.8, 0.14, paper.ink, { x: tx + Math.cos(a) * 2.3, y: gallery + 0.9, z: tz + Math.sin(a) * 2.3 })
  }
  kit.add(new CylinderGeometry(0.0, 2.0, 2.2, 8), paper.signal, { x: tx, y: gallery + 0.5 + 2.0 + 1.1, z: tz })
  kit.box(0.3, 0.9, 0.3, paper.ink, { x: tx, y: gallery + 0.5 + 2.0 + 2.5, z: tz })
  for (const [x, z] of [[1.55, 1.55], [-1.55, 1.55], [1.55, -1.55], [-1.55, -1.55]] as const) {
    kit.box(0.2, 2, 0.2, paper.ink, { x: tx + x, y: gallery + 1.5, z: tz + z })
  }
  kit.box(1.1, 1.9, 0.3, paper.ink, { x: tx, y: top + 0.95, z: tz + 2.55, rx: -0.2 })

  const pierYaw = Math.PI / 4
  const pierStart = new Vector3(3, top, -3)
  const pierLen = 7.4
  const along = new Vector3(Math.cos(pierYaw), 0, -Math.sin(pierYaw))
  const mid = pierStart.clone().addScaledVector(along, pierLen / 2)
  kit.box(pierLen, 0.4, 2.4, paper.white, { x: mid.x, y: top + 0.2, z: mid.z, ry: pierYaw })
  const lampGeometry: BufferGeometry[] = []
  for (let i = 0; i <= 3; i++) {
    for (const side of [-1, 1]) {
      const p = pierStart.clone().addScaledVector(along, (i / 3) * pierLen)
      p.x += Math.sin(pierYaw) * side * 1.25
      p.z += Math.cos(pierYaw) * side * 1.25
      kit.box(0.24, 1.8, 0.24, paper.ink, { x: p.x, y: top + 0.9, z: p.z })
      if (i % 3 !== 1) lampGeometry.push(new BoxGeometry(0.5, 0.45, 0.5).translate(p.x, top + 2, p.z))
    }
  }
  const shed = pierStart.clone().addScaledVector(along, 1.2)
  kit.box(2.6, 2.2, 2.2, paper.white, { x: shed.x + 2.6, y: top + 1.1, z: shed.z + 2.4, ry: pierYaw })
  kit.cone(2.2, 1.4, 4, paper.signal, { x: shed.x + 2.6, y: top + 2.9, z: shed.z + 2.4, ry: pierYaw + Math.PI / 4 })
  kit.box(1.5, 1.5, 1.5, paper.cobalt, { x: mid.x - 1.4, y: top + 1.15, z: mid.z - 1.4, ry: 0.2 })
  kit.box(1.5, 1.5, 1.5, paper.sun, { x: mid.x - 0.2, y: top + 1.15, z: mid.z - 2.2, ry: -0.1 })
  for (const [x, z, h] of [[-6.4, -2.5, 3.2], [-4.6, 5.4, 2.8], [5.6, 4.6, 3]] as const) addTree(kit, x, top, z, h)
  group.add(kit.build())

  const windowGeometry: BufferGeometry[] = []
  for (let i = 0; i < 3; i++) {
    windowGeometry.push(new BoxGeometry(0.5, 0.8, 0.2).translate(tx, top + 2.6 + i * 2.5, tz + 2.2 - i * 0.28))
  }
  const lamps = new Mesh(mergeGeometries([...lampGeometry, ...windowGeometry], false), paperMaterial(paper.sun, { lamp: true }))
  group.add(lamps)

  const lampMaterial = new MeshLambertMaterial({ color: '#c9d3ff', emissive: paper.sun, emissiveIntensity: 0, flatShading: true })
  const lampRoom = new Mesh(new CylinderGeometry(1.5, 1.7, 2.0, 8), lampMaterial)
  lampRoom.position.set(tx, gallery + 0.5 + 1.0, tz)
  group.add(lampRoom)

  const turret = new Group()
  turret.position.set(tx, top + LAMP_Y_OFFSET + 1.4, tz)
  group.add(turret)
  const beams = [0, Math.PI].map((angle) => {
    const beam = createBeam()
    beam.mesh.rotation.y = angle
    turret.add(beam.mesh)
    return beam
  })

  const lanternMesh = new InstancedMesh(new CylinderGeometry(0.42, 0.32, 0.85, 6), new MeshBasicMaterial(), LANTERNS)
  lanternMesh.frustumCulled = false
  const palette = [new Color(paper.signal), new Color(paper.sun), new Color(paper.rose), new Color('#ff8f3a')]
  const lanternData = Array.from({ length: LANTERNS }, (_, i) => ({
    x: pierStart.x + along.x * (rand() * pierLen) + (rand() - 0.5) * 3,
    z: pierStart.z + along.z * (rand() * pierLen) + (rand() - 0.5) * 3,
    speed: 0.014 + rand() * 0.012,
    phase: rand(),
    sway: rand() * 6.28,
    drift: 0.18 + rand() * 0.25,
    size: 0.85 + rand() * 0.6,
    color: palette[i % palette.length] ?? palette[0] ?? new Color(),
  }))
  lanternData.forEach((l, i) => lanternMesh.setColorAt(i, l.color))
  group.add(lanternMesh)

  const matrix = new Matrix4()
  const pos = new Vector3()
  const scl = new Vector3()
  const quat = new Quaternion()
  const yAxis = new Vector3(0, 1, 0)
  const lampOff = new Color('#c9d3ff')
  const lampOn = new Color(paper.sun)
  let target = 0
  let lit = 0

  return {
    object: group,
    setLit(t) {
      target = MathUtils.clamp(t, 0, 1)
    },
    update(frame: Frame) {
      tickPaper(frame)
      lit = MathUtils.damp(lit, target, 2.2, frame.dt)
      const night = frame.mood.lamps
      lampMaterial.emissiveIntensity = lit * 2.4
      lampMaterial.color.copy(lampOff).lerp(lampOn, lit)
      turret.rotation.y = frame.time * 0.32
      for (const beam of beams) {
        beam.lit.value = lit
        beam.night.value = night
      }
      lanternMesh.visible = lit > 0.01
      if (!lanternMesh.visible) return
      lanternData.forEach((l, i) => {
        const p = (frame.time * l.speed + l.phase) % 1
        const y = top + 1.5 + p * 62
        const grow = Math.min(1, p * 8) * Math.min(1, (1 - p) * 5) * lit * l.size
        pos.set(l.x + p * 62 * l.drift + Math.sin(frame.time * 0.6 + l.sway) * 1.2, y, l.z - p * 20 + Math.cos(frame.time * 0.5 + l.sway) * 1.2)
        scl.setScalar(Math.max(0.0001, grow))
        quat.setFromAxisAngle(yAxis, frame.time * 0.4 + l.sway)
        lanternMesh.setMatrixAt(i, matrix.compose(pos, quat, scl))
      })
      lanternMesh.instanceMatrix.needsUpdate = true
    },
  }
}
