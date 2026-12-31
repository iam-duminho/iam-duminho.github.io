import { DoubleSide, Mesh, MeshBasicMaterial, RingGeometry, type Scene } from 'three'
import { waveHeight } from '../core/waves'
import type { Frame } from '../core/prop'

const RINGS = 3
const LIFE = 1.7

/** Rings of paper-white foam that spread from the boat when it settles. They ride the waves. */
export function createSplash(scene: Scene): { trigger(x: number, z: number, time: number): void; update(frame: Frame): void } {
  const geometry = new RingGeometry(1, 1.35, 56, 1)
  geometry.rotateX(-Math.PI / 2)
  const base = Float32Array.from(geometry.attributes.position?.array ?? [])
  const rings = Array.from({ length: RINGS }, () => {
    const material = new MeshBasicMaterial({ color: 0xfffdf8, transparent: true, depthWrite: false, side: DoubleSide, fog: false })
    const mesh = new Mesh(geometry.clone(), material)
    mesh.visible = false
    mesh.renderOrder = 4
    scene.add(mesh)
    return { mesh, material, start: -1, x: 0, z: 0 }
  })

  return {
    trigger(x, z, time) {
      rings.forEach((ring, i) => {
        ring.start = time + i * 0.22
        ring.x = x
        ring.z = z
      })
    },
    update(frame: Frame) {
      for (const ring of rings) {
        const age = (frame.time - ring.start) / LIFE
        const live = ring.start >= 0 && age >= 0 && age < 1
        ring.mesh.visible = live
        if (!live) continue
        const scale = 1.5 + age * 9
        ring.material.opacity = (1 - age) * 0.9
        const position = ring.mesh.geometry.attributes.position
        if (!position) continue
        for (let i = 0; i < position.count; i++) {
          const px = (base[i * 3] ?? 0) * scale + ring.x
          const pz = (base[i * 3 + 2] ?? 0) * scale + ring.z
          position.setXYZ(i, px - ring.x, waveHeight(px, pz, frame.time) + 0.18, pz - ring.z)
        }
        position.needsUpdate = true
        ring.mesh.position.set(ring.x, 0, ring.z)
      }
    },
  }
}
