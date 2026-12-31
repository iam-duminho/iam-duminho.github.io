import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { dockSpot } from '../game/course'
import { angleDiff, type Boat } from '../game/sailing'
import { isles } from '../world/layout'
import type { CameraPose } from './tour'

export type CameraMode = 'tour' | 'sail' | 'shipped'

/** Everything the rig needs from this frame. The owner fills it in place. */
export interface CameraView {
  mode: CameraMode
  tour: CameraPose
  /** -1 card on the left, 1 on the right, 0 none. */
  cardSide: number
  stopWeight: number
  /** 1 while the opening holds the camera close to the sheet, easing to 0. */
  intro: number
  /** Where the boat is drawn. The opening and the sail framing follow it. */
  boat: Pick<Boat, 'x' | 'z' | 'heading' | 'speed'>
}

export function createCameraView(boat: CameraView['boat']): CameraView {
  return {
    mode: 'tour',
    tour: { px: 0, py: 0, pz: 0, tx: 0, ty: 0, tz: 0 },
    cardSide: 0,
    stopWeight: 0,
    intro: 0,
    boat,
  }
}

const lighthouse = isles.cicd
const shippedAngle = Math.atan2(dockSpot.z - lighthouse.z, dockSpot.x - lighthouse.x)

export class CameraRig {
  readonly camera: PerspectiveCamera
  private readonly pos = new Vector3()
  private readonly target = new Vector3()
  private readonly wantPos = new Vector3()
  private readonly wantTarget = new Vector3()
  private readonly look = new Vector3()
  private heading = 0
  private shiftX = 0
  private shiftY = 0
  private fov = 42
  private mode: CameraMode = 'tour'
  private orbit = 0
  private ready = false

  constructor(camera: PerspectiveCamera, private readonly calm: boolean) {
    this.camera = camera
  }

  update(dt: number, time: number, view: CameraView): void {
    const { boat } = view
    const portrait = this.camera.aspect < 1
    let lambdaPos = 3.2
    let lambdaLook = 4
    let wantShiftX = 0
    let wantShiftY = 0
    let wantFov = portrait ? 42 + (1 - this.camera.aspect) * 36 : 42

    if (view.mode !== this.mode) {
      if (view.mode === 'sail') this.heading = boat.heading
      if (view.mode === 'shipped') this.orbit = shippedAngle
      this.mode = view.mode
    }

    if (view.mode === 'tour') {
      const t = view.tour
      const near = view.intro
      // Opening: close above the sheet, easing back to the hero shot.
      this.wantPos.set(
        MathUtils.lerp(t.px, boat.x + 2.5, near),
        MathUtils.lerp(t.py, 7.2, near),
        MathUtils.lerp(t.pz, boat.z + 9.5, near),
      )
      this.wantTarget.set(MathUtils.lerp(t.tx, boat.x, near), MathUtils.lerp(t.ty, 0.6, near), MathUtils.lerp(t.tz, boat.z, near))
      if (portrait) {
        // A narrow frame needs more distance to fit the same island.
        const back = 1 + (1 - this.camera.aspect) * (0.9 + 0.35 * (1 - view.stopWeight))
        this.wantPos.sub(this.wantTarget).multiplyScalar(back).add(this.wantTarget)
        // Higher too, so the pulled-back camera looks over the name instead of through it.
        this.wantPos.y += (back - 1) * 24
        wantShiftY = 0.12 + 0.1 * view.stopWeight
      } else {
        wantShiftX = -view.cardSide * 0.2
        wantShiftY = 0.06 * (1 - view.stopWeight)
      }
    } else if (view.mode === 'sail') {
      // The camera heading trails the boat's, so turns swing the view round late.
      this.heading += angleDiff(boat.heading, this.heading) * (1 - Math.exp(-1.7 * dt))
      const dx = Math.cos(this.heading)
      const dz = -Math.sin(this.heading)
      const back = 17 + boat.speed * 0.3
      this.wantPos.set(boat.x - dx * back, 9 + boat.speed * 0.09, boat.z - dz * back)
      this.wantTarget.set(boat.x + dx * 8, 1.4, boat.z + dz * 8)
      lambdaPos = 5
      lambdaLook = 6
      wantFov += boat.speed * 0.14
    } else {
      this.orbit += dt * (this.calm ? 0 : 0.07)
      const radius = 40
      this.wantPos.set(lighthouse.x + Math.cos(this.orbit) * radius, 16, lighthouse.z + Math.sin(this.orbit) * radius)
      this.wantTarget.set(lighthouse.x, 11, lighthouse.z)
      lambdaPos = 1.6
      lambdaLook = 2.4
    }

    if (!this.ready) {
      this.pos.copy(this.wantPos)
      this.target.copy(this.wantTarget)
      this.ready = true
    }
    const sway = this.calm ? 0 : 1
    this.pos.x = MathUtils.damp(this.pos.x, this.wantPos.x, lambdaPos, dt)
    this.pos.y = MathUtils.damp(this.pos.y, this.wantPos.y, lambdaPos, dt)
    this.pos.z = MathUtils.damp(this.pos.z, this.wantPos.z, lambdaPos, dt)
    this.target.x = MathUtils.damp(this.target.x, this.wantTarget.x, lambdaLook, dt)
    this.target.y = MathUtils.damp(this.target.y, this.wantTarget.y, lambdaLook, dt)
    this.target.z = MathUtils.damp(this.target.z, this.wantTarget.z, lambdaLook, dt)
    this.shiftX = MathUtils.damp(this.shiftX, wantShiftX, 3, dt)
    this.shiftY = MathUtils.damp(this.shiftY, wantShiftY, 3, dt)
    this.fov = MathUtils.damp(this.fov, wantFov, 3, dt)

    this.camera.position.set(
      this.pos.x + Math.sin(time * 0.37) * 0.35 * sway,
      this.pos.y + Math.sin(time * 0.61) * 0.28 * sway,
      this.pos.z,
    )
    this.look.copy(this.target)
    this.camera.lookAt(this.look)
    if (Math.abs(this.camera.fov - this.fov) > 0.01) this.camera.fov = this.fov

    const w = window.innerWidth
    const h = window.innerHeight
    if (Math.abs(this.shiftX) + Math.abs(this.shiftY) > 1e-3) {
      this.camera.setViewOffset(w, h, -this.shiftX * w, this.shiftY * h, w, h)
    } else {
      this.camera.clearViewOffset()
    }
    this.camera.updateProjectionMatrix()
  }

  /** Heading of the view on the XZ plane, for pointing the HUD arrow and mapping a drag onto the sea. */
  forward(out: { x: number; z: number }): void {
    const dx = this.target.x - this.pos.x
    const dz = this.target.z - this.pos.z
    const d = Math.hypot(dx, dz) || 1
    out.x = dx / d
    out.z = dz / d
  }
}
