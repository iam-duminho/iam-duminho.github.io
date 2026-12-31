import { describe, expect, it } from 'vitest'
import { crates, dockRadius, dockSpot, isleList, nameBox, pickupRadius } from '../src/game/course'
import { createBoat, hull, stepBoat, topSpeed, type SailInput } from '../src/game/sailing'
import { worldCentre, worldRadius } from '../src/world/layout'

const dt = 1 / 60

function rng(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

function inside(x: number, z: number): string | null {
  for (const isle of isleList) {
    if (Math.hypot(x - isle.x, z - isle.z) < isle.radius + hull - 1e-6) return 'isle'
  }
  if (Math.abs(x - nameBox.x) < nameBox.halfX && Math.abs(z - nameBox.z) < nameBox.halfZ) return 'name'
  if (Math.hypot(x - worldCentre.x, z - worldCentre.z) > worldRadius) return 'edge'
  return null
}

/** Open water, with the position pinned so only the speed and heading are under test. */
function sail(boat: ReturnType<typeof createBoat>, input: SailInput, seconds: number): void {
  const { x, z } = boat
  for (let i = 0; i < seconds * 60; i++) {
    stepBoat(boat, input, dt)
    boat.x = x
    boat.z = z
  }
}
const full: SailInput = { turn: 0, throttle: 1, aim: null }

describe('sailing', () => {
  it('reaches about top speed, no more', () => {
    const boat = createBoat(0, -54, 0)
    sail(boat, full, 12)
    expect(boat.speed).toBeGreaterThan(topSpeed - 0.5)
    expect(boat.speed).toBeLessThanOrEqual(topSpeed + 1e-9)
  })

  it('glides after release instead of stopping', () => {
    const boat = createBoat(0, -54, 0)
    sail(boat, full, 8)
    const before = boat.speed
    sail(boat, { turn: 0, throttle: 0, aim: null }, 1)
    expect(boat.speed).toBeLessThan(before)
    expect(boat.speed).toBeGreaterThan(before * 0.5)
  })

  it('sheds speed in a hard turn but does not stall', () => {
    const straight = createBoat(0, -54, 0)
    const turning = createBoat(0, -54, 0)
    sail(straight, full, 10)
    sail(turning, { turn: 1, throttle: 1, aim: null }, 10)
    expect(turning.speed).toBeLessThan(straight.speed)
    expect(turning.speed).toBeGreaterThan(straight.speed * 0.4)
  })

  it('steers toward an aim heading', () => {
    const boat = createBoat(0, -54, 0)
    const aim = Math.PI / 2
    sail(boat, { turn: 0, throttle: 1, aim }, 8)
    expect(Math.abs(boat.heading - aim)).toBeLessThan(0.15)
  })

  it('never ends inside an isle, the name, or beyond the world edge', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const random = rng(seed)
      const boat = createBoat(-6 + (random() - 0.5) * 80, -54 + (random() - 0.5) * 80, random() * 6)
      if (inside(boat.x, boat.z)) continue
      let input: SailInput = { turn: 0, throttle: 1, aim: null }
      for (let i = 0; i < 60 * 240; i++) {
        if (i % 90 === 0) {
          input = { turn: random() * 2 - 1, throttle: random() < 0.9 ? 1 : 0, aim: random() < 0.3 ? random() * 6 : null }
        }
        // Dive at the nearest isle now and then, to test the hard case.
        if (i % 700 < 120) {
          const target = isleList[seed % isleList.length]
          if (target) input = { turn: 0, throttle: 1, aim: Math.atan2(-(target.z - boat.z), target.x - boat.x) }
        }
        stepBoat(boat, input, dt)
        const hit = inside(boat.x, boat.z)
        if (hit) throw new Error(`seed ${seed} step ${i}: boat inside ${hit} at ${boat.x.toFixed(2)}, ${boat.z.toFixed(2)}`)
      }
    }
  })

  it('keeps moving along a wall instead of stopping dead', () => {
    const isle = isleList[0]
    if (!isle) throw new Error('no isle')
    const boat = createBoat(isle.x - isle.radius - 8, isle.z, 0)
    for (let i = 0; i < 60 * 6; i++) stepBoat(boat, { turn: 0, throttle: 1, aim: 0 }, dt)
    // Heading straight in, then turning away freely: the hull must be able to leave.
    for (let i = 0; i < 60 * 6; i++) stepBoat(boat, { turn: 0, throttle: 1, aim: Math.PI }, dt)
    expect(boat.speed).toBeGreaterThan(5)
  })

  it('can reach the dock', () => {
    expect(inside(dockSpot.x, dockSpot.z)).toBeNull()
  })
})

describe('steering at a target', () => {
  it('reaches every crate and the dock from any heading, and never circles them', () => {
    const targets = [
      ...crates.map((c) => ({ name: c.id, x: c.x, z: c.z, radius: pickupRadius })),
      { name: 'dock', x: dockSpot.x, z: dockSpot.z, radius: dockRadius },
    ]
    const missed: string[] = []
    for (const target of targets) {
      // Distances that include a full-speed turning circle, where an orbit would settle.
      for (const away of [target.radius + 1, 8.5, 12]) {
        for (let i = 0; i < 16; i++) {
          const boat = createBoat(target.x + away, target.z, (i / 16) * Math.PI * 2)
          boat.speed = topSpeed
          let reached = false
          // The longest honest route is once round an isle, about 15 s.
          for (let t = 0; t < 16 && !reached; t += dt) {
            const aim = Math.atan2(-(target.z - boat.z), target.x - boat.x)
            stepBoat(boat, { turn: 0, throttle: 1, aim }, dt)
            reached = Math.hypot(target.x - boat.x, target.z - boat.z) < target.radius
          }
          if (!reached) missed.push(`${target.name} from ${away} away, heading ${i}`)
        }
      }
    }
    expect(missed).toEqual([])
  })

  it('slides round an isle that stands between the boat and where it steers', () => {
    const stuck: string[] = []
    for (const isle of isleList) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2
        const reach = isle.radius + 10
        const goal = { x: isle.x - Math.cos(a) * reach, z: isle.z - Math.sin(a) * reach }
        const boat = createBoat(isle.x + Math.cos(a) * reach, isle.z + Math.sin(a) * reach)
        let reached = false
        for (let t = 0; t < 14 && !reached; t += dt) {
          stepBoat(boat, { turn: 0, throttle: 1, aim: Math.atan2(-(goal.z - boat.z), goal.x - boat.x) }, dt)
          reached = Math.hypot(goal.x - boat.x, goal.z - boat.z) < pickupRadius
        }
        if (!reached) stuck.push(`isle ${isle.x},${isle.z} from side ${i}`)
      }
    }
    expect(stuck).toEqual([])
  })
})
