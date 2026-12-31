import type { Object3D } from 'three'
import type { Mood } from './palette'

export interface Frame {
  /** Seconds since start. Drives waves and idle motion. */
  readonly time: number
  /** Seconds since the previous frame, capped at 0.05. */
  readonly dt: number
  readonly mood: Mood
}

/** Anything placed in the world. It owns its own idle animation. */
export interface Prop {
  readonly object: Object3D
  update(frame: Frame): void
}
