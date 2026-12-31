import type { Voyage } from '../game/voyage'

/** Read by automated checks. Installed only when the URL has `?debug`. */
export interface DebugHandle {
  readonly state: Voyage
  readonly boat: { x: number; z: number; heading: number; speed: number }
  readonly target: { x: number; z: number; name: string }
  readonly day: number
  readonly fps: number
  readonly drawCalls: number
  readonly pixelRatio: number
  readonly intro: { done: boolean }
  advance(seconds: number): void
}

declare global {
  interface Window {
    __voyage?: DebugHandle
  }
}

export const debugRequested = (): boolean => new URLSearchParams(window.location.search).has('debug')
