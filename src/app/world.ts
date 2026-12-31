import { Group, MathUtils, type Object3D, type PerspectiveCamera, type Scene } from 'three'
import { cargo, type CargoId } from '../content/profile'
import { waveHeight, waveSlope } from '../core/waves'
import type { Frame, Prop } from '../core/prop'
import { gateFrames } from '../game/course'
import { createBoat } from '../world/boat'
import { createCrate } from '../world/cargo'
import { createGate } from '../world/gates'
import { createAiIsle } from '../world/isles/ai'
import { createBackendIsle } from '../world/isles/backend'
import { createHarbour } from '../world/isles/cicd'
import { createFrontendIsle } from '../world/isles/frontend'
import { cargoSpots, gates, gateWidth, isles, nameSpot } from '../world/layout'
import { createName } from '../world/letters'
import { createSea } from '../world/sea'
import { createSky } from '../world/sky'

export interface World {
  readonly boat: ReturnType<typeof createBoat>
  readonly name: ReturnType<typeof createName>
  readonly sea: ReturnType<typeof createSea>
  readonly props: readonly Prop[]
  /** Draws the boat on the water: x, z, heading in radians, speed, and how hard it leans into a turn. */
  placeBoat(x: number, z: number, heading: number, speed: number, lean: number, lift: number, time: number): void
  collect(id: CargoId): void
  passGate(index: number): void
  resetCourse(): void
  setLit(amount: number): void
  /** Positions what follows the view, then runs every prop's own animation. */
  update(frame: Frame, camera: PerspectiveCamera): void
}

/** Wraps `prop` in a group so the engine can move it without fighting the prop's own animation. */
function anchored(scene: Scene, prop: Prop, x: number, z: number): Group {
  const anchor = new Group()
  anchor.position.set(x, 0, z)
  anchor.add(prop.object)
  scene.add(anchor)
  return anchor
}

export function createWorld(scene: Scene): World {
  const sea = createSea()
  const sky = createSky()
  const boat = createBoat()
  const name = createName()
  const frontend = createFrontendIsle()
  const backend = createBackendIsle()
  const ai = createAiIsle()
  const harbour = createHarbour()

  const props: Prop[] = [sea, sky, boat, name, frontend, backend, ai, harbour]
  scene.add(sea.object, sky.object)

  const boatAnchor = new Group()
  boatAnchor.rotation.order = 'YZX'
  boatAnchor.add(boat.object)
  scene.add(boatAnchor)

  name.object.position.set(nameSpot.x, 0, nameSpot.z)
  scene.add(name.object)
  for (const [prop, at] of [
    [frontend, isles.frontend],
    [backend, isles.backend],
    [ai, isles.ai],
    [harbour, isles.cicd],
  ] as const) {
    prop.object.position.set(at.x, 0, at.z)
    scene.add(prop.object)
  }

  const floaters: { anchor: Object3D; x: number; z: number }[] = []
  const crates = new Map<CargoId, ReturnType<typeof createCrate>>()
  for (const item of cargo) {
    const crate = createCrate(item)
    const spot = cargoSpots[item.id]
    floaters.push({ anchor: anchored(scene, crate, spot.x, spot.z), x: spot.x, z: spot.z })
    crates.set(item.id, crate)
    props.push(crate)
  }

  const course = gates.map((g, i) => {
    const gate = createGate(g.label, gateWidth)
    const at = anchored(scene, gate, g.x, g.z)
    at.rotation.y = gateFrames[i]?.yaw ?? 0
    floaters.push({ anchor: at, x: g.x, z: g.z })
    props.push(gate)
    return gate
  })

  const slope = { x: 0, z: 0 }

  return {
    boat,
    name,
    sea,
    props,
    placeBoat(x, z, heading, speed, lean, lift, time) {
      const h = waveHeight(x, z, time)
      waveSlope(x, z, time, slope)
      const forward = slope.x * Math.cos(heading) - slope.z * Math.sin(heading)
      const side = slope.x * Math.sin(heading) + slope.z * Math.cos(heading)
      boatAnchor.position.set(x, h + lift, z)
      boatAnchor.rotation.set(0, heading, Math.atan(forward) * 0.9)
      boat.setLean(MathUtils.clamp(lean - Math.atan(side) * 0.6, -0.5, 0.5))
      sea.setBoat(x, z, heading, speed)
    },
    collect: (id) => crates.get(id)?.collect(),
    passGate: (index) => course[index]?.pass(),
    resetCourse: () => {
      for (const crate of crates.values()) crate.reset()
      for (const gate of course) gate.reset()
    },
    setLit: (amount) => harbour.setLit(amount),
    update(frame, camera) {
      for (const f of floaters) f.anchor.position.y = waveHeight(f.x, f.z, frame.time)
      sea.follow(camera.position.x, camera.position.z)
      sky.object.position.copy(camera.position)
      for (const prop of props) prop.update(frame)
    },
  }
}
