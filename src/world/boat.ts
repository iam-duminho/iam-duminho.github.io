import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  MathUtils,
  Mesh,
  MeshLambertMaterial,
  type WebGLProgramParametersWithUniforms,
} from 'three'
import { paper } from '../core/palette'
import type { Frame, Prop } from '../core/prop'
import { poseAt, triangles, VERTEX_COUNT } from './boatFold'
import { PaperKit, paperMaterial } from './paper'

export type Boat = Prop & {
  /** 0 is a flat square sheet, 1 the finished boat. */
  setFold(t: number): void
  /** Roll about the bow axis, in radians. */
  setLean(roll: number): void
}

/** Half the side of the square sheet. The finished boat is about 4.8 long. */
const SCALE = 2.05
/** How far the keel sits below the waterline once folded. */
const DRAFT = 0.34
/** Where the pennant's mast stands, just inside the paper peak. */
const PEAK = 2.75

function sheetMaterial(): MeshLambertMaterial {
  const outer = { value: new Color(paper.white) }
  const inner = { value: new Color(paper.signal) }
  const material = new MeshLambertMaterial({ color: paper.white, flatShading: true, side: DoubleSide })
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uOuter = outer
    shader.uniforms.uInner = inner
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uOuter;\nuniform vec3 uInner;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = gl_FrontFacing ? uOuter : uInner;')
  }
  return material
}

export function createBoat(): Boat {
  const group = new Group()
  const roll = new Group()
  group.add(roll)

  const pose = new Float32Array(VERTEX_COUNT * 3)
  const geometry = new BufferGeometry()
  const positions = new BufferAttribute(new Float32Array(VERTEX_COUNT * 3), 3)
  geometry.setAttribute('position', positions)
  geometry.setIndex(triangles.flat())
  const sheet = new Mesh(geometry, sheetMaterial())
  sheet.scale.setScalar(SCALE)
  sheet.castShadow = true
  sheet.receiveShadow = true
  sheet.frustumCulled = false
  roll.add(sheet)

  const kit = new PaperKit()
  kit.box(0.07, 1.5, 0.07, paper.white, { y: 0.75 })
  const mast = kit.build({ double: true })
  mast.position.set(0, 0, 0)
  const mastRig = new Group()
  mastRig.add(mast)

  const flagGeometry = new BufferGeometry()
  flagGeometry.setAttribute('position', new BufferAttribute(new Float32Array([0, 0.34, 0, 0, -0.34, 0, -1.25, 0, 0.02]), 3))
  flagGeometry.setIndex([0, 1, 2])
  flagGeometry.computeVertexNormals()
  const flag = new Mesh(flagGeometry, paperMaterial(paper.signal, { double: true }))
  flag.position.y = 1.16
  flag.castShadow = true
  mastRig.add(flag)
  roll.add(mastRig)

  // Four facets from the apex down to the bow, stern and side creases inside the hull.
  const peakGeometry = new BufferGeometry()
  peakGeometry.setAttribute('position', new BufferAttribute(new Float32Array([0, PEAK, 0, 1.5, 0.5, 0, 0, 0.35, 0.72, -1.5, 0.5, 0, 0, 0.35, -0.72]), 3))
  peakGeometry.setIndex([0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 1, 4])
  peakGeometry.computeVertexNormals()
  const peak = new Mesh(peakGeometry, paperMaterial(paper.white, { double: true }))
  peak.position.y = -DRAFT
  peak.castShadow = true
  peak.receiveShadow = true
  roll.add(peak)

  let fold = -1

  function setFold(t: number): void {
    const next = MathUtils.clamp(t, 0, 1)
    if (next === fold) return
    fold = next
    poseAt(fold, pose)
    positions.array.set(pose)
    positions.needsUpdate = true
    const settle = MathUtils.smoothstep(fold, 0.74, 1)
    sheet.position.y = -DRAFT * settle
    const rig = MathUtils.smoothstep(fold, 0.9, 1)
    const rise = MathUtils.smoothstep(fold, 0.8, 0.96)
    peak.visible = rise > 0.01
    peak.scale.set(rise, Math.max(0.001, rise), rise)
    mastRig.visible = rig > 0.01
    mastRig.scale.setScalar(Math.max(0.001, rig))
    mastRig.position.y = PEAK - DRAFT - 0.12
  }

  setFold(1)

  return {
    object: group,
    setFold,
    setLean(r) {
      roll.rotation.x = r
    },
    update(frame: Frame) {
      flag.rotation.y = Math.sin(frame.time * 3.1) * 0.22
      flag.scale.x = 1 + Math.sin(frame.time * 5.3) * 0.08
    },
  }
}
