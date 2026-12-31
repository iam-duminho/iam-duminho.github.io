import { describe, expect, it } from 'vitest'
import { cargo } from '../src/content/profile'
import { dayOf, gateTotal, initialVoyage, reduce, type Voyage, type VoyageEvent } from '../src/game/voyage'

const run = (events: readonly VoyageEvent[], from: Voyage = initialVoyage) => events.reduce(reduce, from)
const pickAll = cargo.map((c): VoyageEvent => ({ type: 'pickup', id: c.id }))
const gatesInOrder = Array.from({ length: gateTotal }, (_, index): VoyageEvent => ({ type: 'gate', index }))

describe('voyage', () => {
  it('ignores game events during the tour', () => {
    expect(run([{ type: 'pickup', id: 'react' }, { type: 'gate', index: 0 }, { type: 'tick', dt: 1 }])).toEqual(initialVoyage)
  })

  it('counts a duplicate pickup once', () => {
    const state = run([{ type: 'start' }, { type: 'pickup', id: 'go' }, { type: 'pickup', id: 'go' }])
    expect(state).toEqual({ kind: 'collecting', held: ['go'], elapsed: 0 })
  })

  it('moves to shipping on the last pickup and keeps the elapsed time', () => {
    const state = run([{ type: 'start' }, { type: 'tick', dt: 12.5 }, ...pickAll])
    expect(state).toEqual({ kind: 'shipping', gatesPassed: 0, elapsed: 12.5 })
  })

  it('counts gates only in order', () => {
    const shipping = run([{ type: 'start' }, ...pickAll])
    expect(run([{ type: 'gate', index: 1 }], shipping)).toEqual(shipping)
    expect(run([{ type: 'gate', index: 0 }, { type: 'gate', index: 0 }, { type: 'gate', index: 2 }], shipping)).toMatchObject({ gatesPassed: 1 })
    expect(run(gatesInOrder, shipping)).toMatchObject({ gatesPassed: gateTotal })
  })

  it('does not dock before every gate is passed', () => {
    const shipping = run([{ type: 'start' }, ...pickAll, { type: 'gate', index: 0 }])
    expect(run([{ type: 'dock', previousBest: Infinity }], shipping)).toEqual(shipping)
  })

  it('ships after the last gate and records the best time', () => {
    const state = run([{ type: 'start' }, { type: 'tick', dt: 90 }, ...pickAll, ...gatesInOrder, { type: 'dock', previousBest: 70 }])
    expect(state).toEqual({ kind: 'shipped', elapsed: 90, best: 70 })
    const faster = run([{ type: 'start' }, { type: 'tick', dt: 50 }, ...pickAll, ...gatesInOrder, { type: 'dock', previousBest: Infinity }])
    expect(faster).toMatchObject({ kind: 'shipped', best: 50 })
  })

  it('stops the clock once shipped, and can start again', () => {
    const shipped = run([{ type: 'start' }, ...pickAll, ...gatesInOrder, { type: 'dock', previousBest: Infinity }])
    expect(run([{ type: 'tick', dt: 5 }], shipped)).toEqual(shipped)
    expect(run([{ type: 'start' }], shipped)).toEqual({ kind: 'collecting', held: [], elapsed: 0 })
  })

  it('quits from any state, and ignores start while sailing', () => {
    const sailing = run([{ type: 'start' }, { type: 'pickup', id: 'vue' }])
    expect(run([{ type: 'start' }], sailing)).toEqual(sailing)
    expect(run([{ type: 'quit' }], sailing)).toEqual(initialVoyage)
    expect(run([{ type: 'quit' }], run([{ type: 'start' }, ...pickAll]))).toEqual(initialVoyage)
  })

  it('runs the day from 0.05 toward 0.85 while collecting, then night', () => {
    expect(dayOf(initialVoyage)).toBeCloseTo(0.05)
    expect(dayOf(run([{ type: 'start' }]))).toBeCloseTo(0.05)
    expect(dayOf(run([{ type: 'start' }, ...pickAll.slice(0, 6)]))).toBeCloseTo(0.05 + (0.8 * 6) / 7)
    expect(dayOf(run([{ type: 'start' }, ...pickAll]))).toBe(1)
  })
})
