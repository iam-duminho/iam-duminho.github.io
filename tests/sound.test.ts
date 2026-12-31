import { describe, expect, it } from 'vitest'
import { topSpeed } from '../src/game/sailing'
import { boatStart, isles } from '../src/world/layout'
import { ambienceAt } from '../src/app/sound'

describe('ambienceAt', () => {
  it('is loud beside every isle', () => {
    for (const isle of Object.values(isles)) {
      expect(ambienceAt(isle.x + isle.radius + 2, isle.z, 0).shore).toBeGreaterThan(0.95)
    }
  })

  it('fades out with distance and is silent on open sea', () => {
    const isle = isles.frontend
    const near = ambienceAt(isle.x + isle.radius + 15, isle.z, 0).shore
    const far = ambienceAt(isle.x + isle.radius + 30, isle.z, 0).shore
    expect(near).toBeGreaterThan(far)
    expect(far).toBeGreaterThan(0)
    expect(ambienceAt(boatStart.x, boatStart.z, 0).shore).toBe(0)
  })

  it('follows speed with the wake, from rest to the cap', () => {
    expect(ambienceAt(0, 0, 0).wake).toBe(0)
    expect(ambienceAt(0, 0, topSpeed / 2).wake).toBeCloseTo(0.5)
    expect(ambienceAt(0, 0, topSpeed * 3).wake).toBe(1)
    expect(ambienceAt(0, 0, -4).wake).toBe(0)
  })
})
