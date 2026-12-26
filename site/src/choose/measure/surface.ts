/** A triangle mesh with what its neighbors tell. Lengths in mm, Z up, the plate at 0. */
export interface Surface {
  /** Nine numbers per triangle. */
  points: Float32Array
  normal: Float32Array
  area: Float32Array
  /** For each side of each triangle the triangle behind it, or -1. */
  next: Int32Array
  /** Share of the sides that an odd number of triangles meet at: a closed shape has none. */
  open: number
  /** Separate shells. */
  bodies: number
  size: [number, number, number]
}

/** STL writers leave tiny differences where corners should meet: closer than this counts as one point. */
const NEAR = 0.0005

export function surfaceOf(points: Float32Array): Surface {
  const n = points.length / 9
  const size: Surface['size'] = [0, 0, 0]
  for (let i = 0; i < points.length; i++) if (points[i]! > size[i % 3]!) size[i % 3] = points[i]!
  const normal = new Float32Array(n * 3)
  const area = new Float32Array(n)
  for (let t = 0, o = 0; t < n; t++, o += 9) {
    const ax = points[o]!, ay = points[o + 1]!, az = points[o + 2]!
    const ux = points[o + 3]! - ax, uy = points[o + 4]! - ay, uz = points[o + 5]! - az
    const vx = points[o + 6]! - ax, vy = points[o + 7]! - ay, vz = points[o + 8]! - az
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
    const l = Math.hypot(x, y, z)
    area[t] = l / 2
    if (l > 0) normal.set([x / l, y / l, z / l], t * 3)
  }
  // a second grid, moved by half a step, for points that the first one puts on two sides of a line
  const first = joined(points, 0)
  const second = first.open > 0 ? joined(points, 0.5) : first
  return { points, normal, area, size, ...(second.open < first.open ? second : first) }
}

/** Finds the triangle behind each side. */
function joined(points: Float32Array, shift: number): Pick<Surface, 'next' | 'open' | 'bodies'> {
  const sides = points.length / 3
  let slots = 1
  while (slots < sides * 1.5) slots *= 2
  const table = new Int32Array(slots).fill(-1)
  const grid = new Int32Array(points.length)
  for (let i = 0; i < points.length; i++) grid[i] = Math.floor(points[i]! / NEAR + 0.5 + shift)
  // the first corner at the same place stands for all of them
  const id = new Int32Array(sides)
  for (let c = 0; c < sides; c++) {
    const x = grid[c * 3]!, y = grid[c * 3 + 1]!, z = grid[c * 3 + 2]!
    let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)
    h = (h ^ (h >>> 15)) & (slots - 1)
    for (;;) {
      const at = table[h]!
      if (at < 0) table[h] = c
      if (at < 0 || (grid[at * 3] === x && grid[at * 3 + 1] === y && grid[at * 3 + 2] === z)) {
        id[c] = at < 0 ? c : at
        break
      }
      h = (h + 1) & (slots - 1)
    }
  }

  const next = new Int32Array(sides).fill(-1)
  const uses = new Uint8Array(sides)
  table.fill(-1)
  let edges = 0
  const end = (s: number) => id[s % 3 === 2 ? s - 2 : s + 1]!
  for (let s = 0; s < sides; s++) {
    const a = id[s]!, b = end(s)
    // a side that rounding made a point
    if (a === b) continue
    const low = Math.min(a, b), high = Math.max(a, b)
    let h = Math.imul(low, 0x9e3779b1) ^ Math.imul(high, 0x85ebca6b)
    h = (h ^ (h >>> 13)) & (slots - 1)
    for (;;) {
      const at = table[h]!
      if (at < 0) {
        table[h] = s
        uses[s] = 1
        edges++
        break
      }
      const c = id[at]!, d = end(at)
      if (Math.min(c, d) === low && Math.max(c, d) === high) {
        uses[at]!++
        if (next[at]! < 0) {
          next[at] = (s / 3) | 0
          next[s] = (at / 3) | 0
        }
        break
      }
      h = (h + 1) & (slots - 1)
    }
  }
  let odd = 0
  for (let s = 0; s < sides; s++) odd += uses[s]! & 1

  const root = new Int32Array(sides / 3)
  for (let t = 0; t < root.length; t++) root[t] = t
  const find = (t: number) => {
    while (root[t] !== t) t = root[t] = root[root[t]!]!
    return t
  }
  for (let s = 0; s < sides; s++) if (next[s]! >= 0) root[find((s / 3) | 0)] = find(next[s]!)
  let bodies = 0
  for (let t = 0; t < root.length; t++) if (root[t] === t && (next[t * 3]! >= 0 || next[t * 3 + 1]! >= 0 || next[t * 3 + 2]! >= 0)) bodies++
  return { next, open: odd / Math.max(1, edges), bodies }
}
