import { MathUtils } from 'three'
import { cargo, type Cargo } from '../content/profile'
import { crates, dockRadius, dockSpot, gateFrames, insideGate, pickupRadius } from '../game/course'
import { angleDiff, createBoat, stepBoat, topSpeed, type Boat, type SailInput } from '../game/sailing'
import { dayOf, gateTotal, initialVoyage, reduce, type Voyage, type VoyageEvent } from '../game/voyage'
import { gates } from '../world/layout'
import { allAboard, gateText, progressText, type Hud } from './hud'
import type { Input } from './input'
import type { TourPose } from './tour'
import type { World } from './world'

const BEST_KEY = 'portfolio.best-time'
/** The lanterns and beam get this long to themselves before the panel arrives. */
const SHIPPED_DELAY = 2

function loadBest(): number {
  try {
    const stored = Number(window.localStorage.getItem(BEST_KEY))
    return stored > 0 && Number.isFinite(stored) ? stored : Infinity
  } catch {
    return Infinity
  }
}

function saveBest(seconds: number): void {
  try {
    window.localStorage.setItem(BEST_KEY, String(seconds))
  } catch {
    // Storage can be blocked. The time still shows for this visit.
  }
}

/** What the world draws for the boat this frame. */
export interface Drawn {
  x: number
  z: number
  heading: number
  speed: number
  lean: number
}

export interface Game {
  readonly voyage: Voyage
  readonly boat: Boat
  readonly drawn: Drawn
  /** The day the sky shows. It eases toward what the voyage asks for. */
  readonly day: number
  readonly lit: number
  readonly target: { x: number; z: number; name: string }
  /** Camera forward on the sea plane. The owner refreshes it each frame. */
  readonly view: { x: number; z: number }
  start(): void
  quit(): void
  /** Steps the voyage by `dt` seconds. In the tour the boat follows `pose`. */
  update(dt: number, pose: TourPose): void
  onShipped(listener: (time: number, best: number) => void): void
  /** Sets the sky for the tour without easing, used once at load. */
  snapDay(day: number): void
}

export function createGame(world: World, hud: Hud, input: Input): Game {
  let voyage: Voyage = initialVoyage
  const boat = createBoat()
  const drawn: Drawn = { x: 0, z: 0, heading: 0, speed: 0, lean: 0 }
  const from: Drawn = { x: 0, z: 0, heading: 0, speed: 0, lean: 0 }
  const target = { x: 0, z: 0, name: '' }
  const view = { x: 0, z: -1 }
  const dragView = { x: 0, z: -1 }
  let wasDragging = false
  const aimInput: SailInput = { turn: 0, throttle: 0, aim: null }
  let day = 0.05
  let lit = 0
  let blend = 1
  let shownGates = 0
  let shippedFor = -1
  let hintUntil = 0
  let clock = 0
  let announcedHint = false
  let shippedListener: (time: number, best: number) => void = () => {}
  let first = true

  function dispatch(event: VoyageEvent): Voyage {
    voyage = reduce(voyage, event)
    return voyage
  }

  function nearestCrate(): Cargo | null {
    if (voyage.kind !== 'collecting') return null
    let best: Cargo | null = null
    let bestD = Infinity
    for (const spot of crates) {
      if (voyage.held.includes(spot.id)) continue
      const d = Math.hypot(spot.x - boat.x, spot.z - boat.z)
      if (d < bestD) {
        bestD = d
        best = cargo.find((c) => c.id === spot.id) ?? null
      }
    }
    return best
  }

  function aim(): void {
    target.name = ''
    if (voyage.kind === 'collecting') {
      const item = nearestCrate()
      const spot = crates.find((c) => c.id === item?.id)
      if (item && spot) {
        target.x = spot.x
        target.z = spot.z
        target.name = item.label
      }
    } else if (voyage.kind === 'shipping') {
      const gate = gates[voyage.gatesPassed]
      if (gate) {
        target.x = gate.x
        target.z = gate.z
        target.name = `${gate.label} gate`
      } else {
        target.x = dockSpot.x
        target.z = dockSpot.z
        target.name = 'Lighthouse'
      }
    }
    if (target.name === '') return
    const dx = target.x - boat.x
    const dz = target.z - boat.z
    const ahead = dx * view.x + dz * view.z
    const right = dx * -view.z + dz * view.x
    hud.setPointer(target.name, Math.hypot(dx, dz), Math.atan2(right, ahead))
  }

  function collect(): void {
    if (voyage.kind !== 'collecting') return
    for (const spot of crates) {
      if (voyage.held.includes(spot.id)) continue
      if (Math.hypot(spot.x - boat.x, spot.z - boat.z) > pickupRadius) continue
      const after = dispatch({ type: 'pickup', id: spot.id })
      world.collect(spot.id)
      const item = cargo.find((c) => c.id === spot.id)
      if (item) {
        hud.showLabel(item)
        hud.announce(`${item.label} loaded. ${item.note}`)
      }
      const held = after.kind === 'collecting' ? after.held : cargo.map((c) => c.id)
      hud.setHeld(held)
      if (after.kind === 'shipping') {
        hud.setHint(allAboard)
        hintUntil = clock + 6
        announcedHint = true
        hud.announce(allAboard)
      } else {
        hud.announce(`${item?.label ?? 'Crate'} loaded. ${progressText(held.length)}`)
      }
      return
    }
  }

  function passGates(): void {
    if (voyage.kind !== 'shipping') return
    const index = voyage.gatesPassed
    const frame = gateFrames[index]
    if (frame && insideGate(frame, boat.x, boat.z)) {
      dispatch({ type: 'gate', index })
      world.passGate(index)
      const label = gates[index]?.label ?? 'gate'
      hud.announce(`${label} gate passed. ${gateText(index + 1)}`)
      return
    }
    if (index === gateTotal && Math.hypot(boat.x - dockSpot.x, boat.z - dockSpot.z) < dockRadius) {
      const previous = loadBest()
      const after = dispatch({ type: 'dock', previousBest: previous })
      if (after.kind === 'shipped') {
        if (after.elapsed <= previous) saveBest(after.elapsed)
        shippedFor = 0
        hud.announce('Docked. The lighthouse is lit.')
        hud.hidePointer()
        hud.clearHint()
      }
    }
  }

  function idle(): SailInput {
    aimInput.turn = 0
    aimInput.throttle = 0
    aimInput.aim = null
    return aimInput
  }

  function readInput(): SailInput {
    const intent = input.intent
    const out = aimInput
    out.turn = intent.turn
    out.throttle = intent.throttle
    out.aim = null
    const length = Math.hypot(intent.dragX, intent.dragY)
    // The drag is read against the view as it was when the finger went down. The camera trails the boat,
    // so reading against the live view would turn a held drag into endless circles.
    if (intent.dragging && !wasDragging) {
      dragView.x = view.x
      dragView.z = view.z
    }
    wasDragging = intent.dragging
    if (intent.dragging && length > 12) {
      const ahead = -intent.dragY
      const right = intent.dragX
      const wx = dragView.x * ahead + -dragView.z * right
      const wz = dragView.z * ahead + dragView.x * right
      out.aim = Math.atan2(-wz, wx)
      out.throttle = MathUtils.clamp(length / 60, 0.4, 1)
    }
    return out
  }

  function start(): void {
    if (voyage.kind !== 'tour' && voyage.kind !== 'shipped') return
    dispatch({ type: 'start' })
    boat.x = drawn.x
    boat.z = drawn.z
    boat.heading = drawn.heading
    boat.speed = Math.min(drawn.speed, topSpeed)
    boat.turnRate = 0
    shownGates = 0
    shippedFor = -1
    announcedHint = false
    world.resetCourse()
    hud.reset()
    hud.setHint(input.coarse ? 'Touch and drag anywhere. The boat heads where you drag.' : 'Hold W or the up arrow to sail, A and D or the side arrows to steer. You can also drag.')
    hintUntil = Infinity
    input.reset()
    input.enabled = true
    input.intent.moved = false
    hud.show()
  }

  function quit(): void {
    if (voyage.kind === 'tour') return
    dispatch({ type: 'quit' })
    input.enabled = false
    input.reset()
    hud.hide()
    Object.assign(from, drawn)
    blend = 0
    world.resetCourse()
    shownGates = 0
  }

  return {
    get voyage() {
      return voyage
    },
    boat,
    drawn,
    get day() {
      return day
    },
    get lit() {
      return lit
    },
    target,
    view,
    start,
    quit,
    onShipped: (listener) => {
      shippedListener = listener
    },
    snapDay: (value) => {
      day = value
    },
    update(dt, pose) {
      clock += dt
      let wantDay: number
      let wantLit: number
      let dayRate = 1.1

      if (voyage.kind === 'tour') {
        wantDay = pose.day
        wantLit = pose.lit
        dayRate = 5
        // Mirror the tour's gates on the water, passing and un-passing with the scroll.
        while (shownGates < pose.gatesPassed) world.passGate(shownGates++)
        if (shownGates > pose.gatesPassed) {
          world.resetCourse()
          shownGates = 0
          while (shownGates < pose.gatesPassed) world.passGate(shownGates++)
        }
        if (first) {
          drawn.x = pose.x
          drawn.z = pose.z
          drawn.heading = pose.heading
          first = false
        }
        // After a sail, the boat glides back to where the tour has it instead of jumping.
        blend = MathUtils.damp(blend, 1, 1.6, dt)
        const k = MathUtils.smootherstep(blend, 0, 1)
        const px = drawn.x
        const pz = drawn.z
        drawn.x = MathUtils.lerp(from.x, pose.x, k)
        drawn.z = MathUtils.lerp(from.z, pose.z, k)
        drawn.heading = from.heading + angleDiff(pose.heading, from.heading) * k
        const speed = Math.hypot(drawn.x - px, drawn.z - pz) / Math.max(dt, 1e-3)
        drawn.speed = MathUtils.lerp(drawn.speed, speed, 1 - Math.exp(-6 * dt))
        drawn.lean = MathUtils.damp(drawn.lean, 0, 4, dt)
        if (blend > 0.999) Object.assign(from, drawn)
      } else {
        const sailing = voyage.kind === 'collecting' || voyage.kind === 'shipping'
        stepBoat(boat, sailing ? readInput() : idle(), dt)
        if (sailing) {
          dispatch({ type: 'tick', dt })
          collect()
          passGates()
          if (input.intent.moved && !announcedHint) {
            hud.clearHint()
            announcedHint = true
          }
          if (clock > hintUntil) hud.clearHint()
          if (voyage.kind === 'collecting') hud.setTime(voyage.elapsed)
          if (voyage.kind === 'shipping') hud.setTime(voyage.elapsed)
          aim()
        }
        if (voyage.kind === 'shipped') {
          hud.setTime(voyage.elapsed)
          if (shippedFor >= 0) {
            shippedFor += dt
            if (shippedFor > SHIPPED_DELAY) {
              shippedFor = -1
              input.enabled = false
              input.reset()
              shippedListener(voyage.elapsed, voyage.best)
            }
          }
        }
        drawn.x = boat.x
        drawn.z = boat.z
        drawn.heading = boat.heading
        drawn.speed = boat.speed
        drawn.lean = MathUtils.damp(drawn.lean, boat.turnRate * 0.16, 6, dt)
        wantDay = dayOf(voyage)
        wantLit = voyage.kind === 'shipped' ? 1 : voyage.kind === 'shipping' && voyage.gatesPassed === gateTotal ? 0.3 : 0
      }
      day = MathUtils.damp(day, wantDay, dayRate, dt)
      lit = MathUtils.damp(lit, wantLit, 1.6, dt)
    },
  }
}
