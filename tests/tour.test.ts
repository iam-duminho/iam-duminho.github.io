import { describe, expect, it } from 'vitest'
import { hull } from '../src/game/sailing'
import { nameBox, isleList } from '../src/game/course'
import { createTourPose, stopProgress, tourAt, distanceAt } from '../src/app/tour'

const pose = createTourPose()
const steps = 4000

describe('tour', () => {
  it('starts at the boat start and ends docked, lit, at night', () => {
    tourAt(0, pose)
    expect(pose).toMatchObject({ x: 0, z: 14, gatesPassed: 0, lit: 0 })
    expect(pose.day).toBe(0)
    tourAt(1, pose)
    expect(pose.x).toBeCloseTo(-64, 1)
    expect(pose.z).toBeCloseTo(-21, 1)
    expect(pose.gatesPassed).toBe(3)
    expect(pose.lit).toBeCloseTo(1)
    expect(pose.day).toBe(1)
  })

  it('clears every isle and the name along the whole way', () => {
    for (let i = 0; i <= steps; i++) {
      tourAt(i / steps, pose)
      for (const isle of isleList) {
        expect(Math.hypot(pose.x - isle.x, pose.z - isle.z)).toBeGreaterThan(isle.radius + hull)
      }
      const inName = Math.abs(pose.x - nameBox.x) < nameBox.halfX + hull && Math.abs(pose.z - nameBox.z) < nameBox.halfZ + hull
      expect(inName).toBe(false)
    }
  })

  it('never moves backwards, and the camera stays above the water', () => {
    let last = 0
    for (let i = 0; i <= steps; i++) {
      const u = distanceAt(i / steps)
      expect(u).toBeGreaterThanOrEqual(last - 1e-9)
      last = u
      tourAt(i / steps, pose)
      expect(pose.camera.py).toBeGreaterThan(3)
    }
  })

  it('rests at each stop while its card is read', () => {
    for (const at of stopProgress) {
      const from = distanceAt(at - 0.03)
      const to = distanceAt(at + 0.03)
      expect(Math.abs(to - from)).toBeLessThan(1e-9)
    }
  })

  it('moves smoothly: no jump between neighbouring scroll positions', () => {
    let lx = 0
    let lz = 14
    for (let i = 0; i <= steps; i++) {
      tourAt(i / steps, pose)
      expect(Math.hypot(pose.x - lx, pose.z - lz)).toBeLessThan(1.2)
      lx = pose.x
      lz = pose.z
    }
  })

  it('opens the gates in order and lights the lighthouse after the last', () => {
    let gates = 0
    let lit = 0
    for (let i = 0; i <= steps; i++) {
      tourAt(i / steps, pose)
      expect(pose.gatesPassed).toBeGreaterThanOrEqual(gates)
      expect(pose.lit).toBeGreaterThanOrEqual(lit)
      if (pose.lit > 0) expect(pose.gatesPassed).toBe(3)
      gates = pose.gatesPassed
      lit = pose.lit
    }
  })
})
