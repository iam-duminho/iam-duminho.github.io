/**
 * One wave definition, evaluated on the GPU for the sea and on the CPU for
 * everything that floats, so hulls sit on the water that is drawn.
 */
interface Wave {
  readonly dirX: number
  readonly dirZ: number
  readonly length: number
  readonly amplitude: number
  readonly speed: number
}

const WAVES: readonly Wave[] = [
  { dirX: 0.8, dirZ: 0.6, length: 26, amplitude: 0.42, speed: 1.0 },
  { dirX: -0.5, dirZ: 0.86, length: 15, amplitude: 0.26, speed: 1.35 },
  { dirX: 0.98, dirZ: -0.2, length: 8.5, amplitude: 0.12, speed: 1.8 },
]

const TAU = Math.PI * 2

export function waveHeight(x: number, z: number, time: number): number {
  let y = 0
  for (const w of WAVES) {
    y += w.amplitude * Math.sin((TAU / w.length) * (w.dirX * x + w.dirZ * z) + w.speed * time)
  }
  return y
}

/** Writes the surface slope into `out` as { x: dh/dx, z: dh/dz }. */
export function waveSlope(x: number, z: number, time: number, out: { x: number; z: number }): void {
  out.x = 0
  out.z = 0
  for (const w of WAVES) {
    const k = TAU / w.length
    const c = w.amplitude * k * Math.cos(k * (w.dirX * x + w.dirZ * z) + w.speed * time)
    out.x += c * w.dirX
    out.z += c * w.dirZ
  }
}

const f = (n: number) => n.toFixed(5)

/** GLSL twin of `waveHeight`. Declares `float waveHeight(vec2 p, float t)`. */
export const waveGLSL = `
float waveHeight(vec2 p, float t) {
  float y = 0.0;
${WAVES.map(
  (w) =>
    `  y += ${f(w.amplitude)} * sin(${f(TAU / w.length)} * dot(vec2(${f(w.dirX)}, ${f(w.dirZ)}), p) + ${f(w.speed)} * t);`,
).join('\n')}
  return y;
}
`
