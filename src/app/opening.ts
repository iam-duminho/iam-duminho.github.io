import { MathUtils } from 'three'
import type { World } from './world'
import type { createSplash } from './splash'

const FOLD_START = 0.6
const FOLD_END = 3.4
const RISE_START = 3.5
const RISE_END = 6.0
const END = 6.2

export interface Opening {
  readonly done: boolean
  /** True from the moment the 3D name starts to rise. */
  readonly ready: boolean
  /** 1 while the camera is on the sheet, 0 once it has pulled back. */
  readonly camera: number
  /** A small vertical bob of the boat as it settles, in metres. */
  readonly bob: number
  /** Fast-forwards the rest of the opening. Nothing jumps, it only runs quicker. */
  skip(): void
  update(dt: number, time: number): void
}

export function createOpening(world: World, splash: ReturnType<typeof createSplash>, x: number, z: number, skipAll: boolean): Opening {
  let t = skipAll ? END : 0
  let speed = 1
  let splashed = skipAll
  const state = { done: false, ready: false, camera: 0, bob: 0 }

  function apply(): void {
    world.boat.setFold(MathUtils.smootherstep(t, FOLD_START, FOLD_END))
    world.name.rise(MathUtils.smootherstep(t, RISE_START, RISE_END))
    state.camera = 1 - MathUtils.smoothstep(t, 2.4, 5.6)
    const since = t - FOLD_END
    state.bob = since > 0 ? 0.32 * Math.sin(since * 8) * Math.exp(-since * 2.6) : 0
    state.ready = t >= RISE_START
    state.done = t >= END
  }
  apply()

  return {
    get done() {
      return state.done
    },
    get ready() {
      return state.ready
    },
    get camera() {
      return state.camera
    },
    get bob() {
      return state.bob
    },
    skip: () => {
      speed = 5
    },
    update(dt, time) {
      if (state.done) return
      t += dt * speed
      if (!splashed && t >= FOLD_END) {
        splashed = true
        splash.trigger(x, z, time)
      }
      apply()
    },
  }
}
