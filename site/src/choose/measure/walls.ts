import type { Surface } from './surface.ts'

export interface Walls {
  /** Wall area in mm² thinner than 0.4 mm. */
  under04: number
  /** Share of all wall area thinner than 1.8 mm, 0 to 1. */
  under18: number
}

const RAYS = 6000
/** Fewer rays than this are noise of the mesh. */
const FEW = RAYS * 0.004
/** Thicker than this in mm changes nothing. */
const THICK = 4

/** How thick the upright walls are: level rays go from their surface into the part until they leave through a parallel face. */
export function wallsOf({ points, normal, area, size }: Surface): Walls {
  const n = area.length
  const cells = Math.max(8, Math.min(96, Math.round(Math.cbrt(n) * 1.2)))
  const cell = Math.max(...size) / cells + 1e-6
  const at = (v: number) => Math.max(0, Math.min(cells - 1, Math.floor(v / cell)))
  // the faces of each cell of a grid, one list after the other
  const first = new Int32Array(cells ** 3 + 1)
  const visit = (each: (cell: number, t: number) => void) => {
    const range = (o: number) => {
      const a = points[o]!, b = points[o + 3]!, c = points[o + 6]!
      return [at(Math.min(a, b, c)), at(Math.max(a, b, c))] as const
    }
    for (let t = 0; t < n; t++) {
      // a level ray never leaves through a nearly flat face
      if (Math.abs(normal[t * 3 + 2]!) > 0.6) continue
      const [x0, x1] = range(t * 9), [y0, y1] = range(t * 9 + 1), [z0, z1] = range(t * 9 + 2)
      for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) each((z * cells + y) * cells + x, t)
    }
  }
  visit((c) => first[c + 1]!++)
  for (let c = 0; c < cells ** 3; c++) first[c + 1]! += first[c]!
  const faces = new Int32Array(first[cells ** 3]!)
  const fill = first.slice()
  visit((c, t) => (faces[fill[c]!++] = t))

  const upright = (t: number) => Math.abs(normal[t * 3 + 2]!) < 0.5
  let wall = 0
  for (let t = 0; t < n; t++) if (upright(t)) wall += area[t]!
  // the same places on every run
  let seed = 1
  const random = () => (seed = (Math.imul(seed, 48271) >>> 0) % 2147483647) / 2147483647
  let passed = 0, rays = 0, under04 = 0, under18 = 0
  for (let t = 0; t < n; t++) {
    if (!upright(t)) continue
    passed += area[t]!
    for (; rays < (passed / wall) * RAYS; rays++) {
      const a = Math.sqrt(random()), b = random()
      const spot = (axis: number) => points[t * 9 + axis]! * (1 - a) + points[t * 9 + 3 + axis]! * a * (1 - b) + points[t * 9 + 6 + axis]! * a * b
      const flat = Math.hypot(normal[t * 3]!, normal[t * 3 + 1]!)
      const dx = -normal[t * 3]! / flat, dy = -normal[t * 3 + 1]! / flat
      const x = spot(0) + dx * 1e-3, y = spot(1) + dy * 1e-3, z = spot(2)
      let thick = THICK
      let hit = -1
      for (let far = 0; far < thick + cell; far += cell / 2) {
        const c = (at(z) * cells + at(y + dy * far)) * cells + at(x + dx * far)
        for (let i = first[c]!; i < first[c + 1]!; i++) {
          const f = faces[i]!
          const against = normal[f * 3]! * dx + normal[f * 3 + 1]! * dy
          if (against <= 1e-6) continue
          const o = f * 9
          const d = ((points[o]! - x) * normal[f * 3]! + (points[o + 1]! - y) * normal[f * 3 + 1]! + (points[o + 2]! - z) * normal[f * 3 + 2]!) / against
          if (d < 0 || d >= thick || !inside(points, normal, f, x + dx * d, y + dy * d, z)) continue
          thick = d
          hit = f
        }
      }
      // a wedge or a corner is no wall
      if (hit < 0 || normal[hit * 3]! * normal[t * 3]! + normal[hit * 3 + 1]! * normal[t * 3 + 1]! + normal[hit * 3 + 2]! * normal[t * 3 + 2]! > -0.95) continue
      if (thick < 1.8) under18++
      if (thick < 0.4) under04++
    }
  }
  return { under04: under04 < FEW ? 0 : (under04 / rays) * wall, under18: under18 / Math.max(1, rays) }
}

function inside(points: Float32Array, normal: Float32Array, f: number, x: number, y: number, z: number): boolean {
  const nx = normal[f * 3]!, ny = normal[f * 3 + 1]!, nz = normal[f * 3 + 2]!
  for (let k = 0; k < 3; k++) {
    const a = f * 9 + k * 3, b = f * 9 + ((k + 1) % 3) * 3
    const ex = points[b]! - points[a]!, ey = points[b + 1]! - points[a + 1]!, ez = points[b + 2]! - points[a + 2]!
    const wx = x - points[a]!, wy = y - points[a + 1]!, wz = z - points[a + 2]!
    if ((ey * wz - ez * wy) * nx + (ez * wx - ex * wz) * ny + (ex * wy - ey * wx) * nz < -1e-5) return false
  }
  return true
}
