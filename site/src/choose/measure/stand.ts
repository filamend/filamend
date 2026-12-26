import type { Surface } from './surface.ts'

/** The sides a part can lie on without a tilt. */
export const SIDES = ['as it is', 'upside down', 'on its back', 'on its front', 'on its right side', 'on its left side'] as const
export type Side = (typeof SIDES)[number]

/** How the part prints on one side. */
export interface Stand {
  side: Side
  size: Surface['size']
  /** Area on the plate in mm². */
  contact: number
  /** Something starts in the air. */
  floating: boolean
  /** How far the longest ledge reaches out from what carries it, in mm. */
  reach: number
  /** The longest bridge in mm. */
  span: number
}

/** Bambu Studio's stock "Threshold angle": flatter than this needs support. */
const FLAT = -Math.cos((30 * Math.PI) / 180)
/** Hanging spots smaller than this in mm² are noise of the mesh. */
const SPOT = 1

const TURNS: ((x: number, y: number, z: number) => [number, number, number])[] = [
  (x, y, z) => [x, y, z],
  (x, y, z) => [x, -y, -z],
  (x, y, z) => [x, z, -y],
  (x, y, z) => [x, -z, y],
  (x, y, z) => [z, y, -x],
  (x, y, z) => [-z, y, x],
]

/** The part on its side number `side` of SIDES. */
export function turned(surface: Surface, side: number): Surface {
  if (side === 0) return surface
  const turn = TURNS[side]!
  const all = (from: Float32Array) => {
    const to = new Float32Array(from.length)
    for (let i = 0; i < from.length; i += 3) to.set(turn(from[i]!, from[i + 1]!, from[i + 2]!), i)
    return to
  }
  const points = all(surface.points)
  let low = Infinity
  for (let i = 2; i < points.length; i += 3) low = Math.min(low, points[i]!)
  for (let i = 2; i < points.length; i += 3) points[i]! -= low
  const size = turn(...surface.size).map(Math.abs) as Surface['size']
  return { ...surface, points, normal: all(surface.normal), size }
}

export function standing(surface: Surface, side: number): Stand {
  const { points, normal, area, size } = turned(surface, side)
  const hangs = new Uint8Array(area.length)
  let contact = 0
  for (let t = 0; t < area.length; t++) {
    const down = normal[t * 3 + 2]!
    if (down >= -0.5) continue
    const a = points[t * 9 + 2]!, b = points[t * 9 + 5]!, c = points[t * 9 + 8]!
    if (Math.max(a, b, c) < 0.15) contact -= area[t]! * down
    else if (down < FLAT && Math.min(a, b, c) > 0.3) hangs[t] = 1
  }
  return { side: SIDES[side]!, size, contact, ...hanging(points, normal, area, surface.next, hangs) }
}

/** Whether a point is inside another shell or right on top of one: then its plastic carries what hangs there. */
function carried(points: Float32Array, normal: Float32Array, x: number, y: number, z: number): boolean {
  let around = 0
  for (let t = 0, o = 0; t < normal.length / 3; t++, o += 9) {
    const up = normal[t * 3 + 2]!
    if (Math.abs(up) < 1e-6) continue
    const ax = points[o]!, ay = points[o + 1]!, bx = points[o + 3]!, by = points[o + 4]!, cx = points[o + 6]!, cy = points[o + 7]!
    const u = (bx - ax) * (y - ay) - (by - ay) * (x - ax)
    const v = (cx - bx) * (y - by) - (cy - by) * (x - bx)
    const w = (ax - cx) * (y - cy) - (ay - cy) * (x - cx)
    if (!((u >= 0 && v >= 0 && w >= 0) || (u <= 0 && v <= 0 && w <= 0))) continue
    const at = points[o + 2]! - (normal[t * 3]! * (x - ax) + normal[t * 3 + 1]! * (y - ay)) / up
    // from below: into a shell through a face that looks down, out through one that looks up
    if (at < z) around += up < 0 ? 1 : -1
  }
  return around > 0
}

/** Joins the hanging faces to groups and measures how far each is from what carries it. */
function hanging(points: Float32Array, normal: Float32Array, area: Float32Array, next: Int32Array, hangs: Uint8Array) {
  const seen = new Uint8Array(hangs.length)
  let floating = false
  let reach = 0
  let span = 0
  for (let start = 0; start < hangs.length; start++) {
    if (!hangs[start] || seen[start]) continue
    const group = [start]
    seen[start] = 1
    /** x1 y1 x2 y2 of the borders from which the part goes on down. */
    const held: number[] = []
    /** The other borders: there the air begins. */
    const free: number[] = []
    let sum = 0
    let largest = start
    for (let i = 0; i < group.length; i++) {
      const t = group[i]!
      sum -= area[t]! * normal[t * 3 + 2]!
      if (area[t]! > area[largest]!) largest = t
      for (let k = 0; k < 3; k++) {
        const u = next[t * 3 + k]!
        if (u >= 0 && hangs[u]) {
          if (!seen[u]) {
            seen[u] = 1
            group.push(u)
          }
          continue
        }
        const a = (t * 3 + k) * 3, b = (t * 3 + ((k + 1) % 3)) * 3
        const dx = points[b]! - points[a]!, dy = points[b + 1]! - points[a + 1]!
        // the neighbor runs the border the other way round; where its inside lies tells whether it leads down
        const down = u >= 0 && normal[u * 3 + 1]! * dx - normal[u * 3]! * dy < 0
        ;(down ? held : free).push(points[a]!, points[a + 1]!, points[b]!, points[b + 1]!)
      }
    }
    if (sum < SPOT) continue
    if (held.length === 0) {
      const o = largest * 9
      const middle = (axis: number) => (points[o + axis]! + points[o + 3 + axis]! + points[o + 6 + axis]!) / 3
      floating ||= !carried(points, normal, middle(0), middle(1), middle(2) - 0.05)
      continue
    }
    const far = distances(points, group, held, free)
    reach = Math.max(reach, far.reach)
    span = Math.max(span, far.span)
  }
  return { floating, reach, span }
}

/** Points on a triangle: the middle, close to the corners and close to the middle of the sides. */
const SPOTS = [
  [1 / 3, 1 / 3, 1 / 3],
  [0.96, 0.02, 0.02],
  [0.02, 0.96, 0.02],
  [0.02, 0.02, 0.96],
  [0.5, 0.48, 0.02],
  [0.02, 0.5, 0.48],
  [0.48, 0.02, 0.5],
] as const

/**
 * From x y along dx dy, a direction of length 1: how far it is to a border that holds, and how much air lies before it.
 * Infinity, if none holds there.
 */
function toBorder(held: number[], free: number[], x: number, y: number, dx: number, dy: number): { far: number; air: number } {
  let first = Infinity, last = 0
  const crossings = (borders: number[], found: (at: number) => void) => {
    // 2000 borders are enough
    const hop = Math.max(1, Math.floor(borders.length / 8000)) * 4
    for (let j = 0; j < borders.length; j += hop) {
      const ex = borders[j + 2]! - borders[j]!, ey = borders[j + 3]! - borders[j + 1]!
      const det = ex * dy - dx * ey
      if (Math.abs(det) < 1e-9) continue
      const wx = borders[j]! - x, wy = borders[j + 1]! - y
      const at = (ex * wy - wx * ey) / det
      const along = (dx * wy - dy * wx) / det
      if (at > 0 && along >= -0.01 && along <= 1.01) found(at)
    }
  }
  let far = Infinity
  crossings(held, (at) => (far = Math.min(far, at)))
  if (far === Infinity) return { far, air: 0 }
  crossings(free, (at) => {
    if (at >= far - 1e-3) return
    first = Math.min(first, at)
    last = Math.max(last, at)
  })
  return { far, air: Math.max(0, last - first) }
}

/** The farthest point from a border that holds it on one side only (reach), and the widest gap held on both sides (span). */
function distances(points: Float32Array, group: number[], held: number[], free: number[]) {
  let reach = 0
  let span = 0
  // about 100 faces against 2000 borders are enough for the longest one
  const step = Math.max(1, Math.floor(group.length / 100))
  const hop = Math.max(1, Math.floor(held.length / 8000)) * 4
  for (let i = 0; i < group.length; i += step) {
    const o = group[i]! * 9
    for (const [u, v, w] of SPOTS) {
      const x = points[o]! * u + points[o + 3]! * v + points[o + 6]! * w
      const y = points[o + 1]! * u + points[o + 4]! * v + points[o + 7]! * w
      let near = Infinity, dx = 0, dy = 0
      for (let j = 0; j < held.length; j += hop) {
        const ax = held[j]!, ay = held[j + 1]!, ex = held[j + 2]! - ax, ey = held[j + 3]! - ay
        const f = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)))
        const qx = ax + ex * f - x, qy = ay + ey * f - y
        const d = Math.hypot(qx, qy)
        if (d < near) {
          near = d
          dx = qx / d
          dy = qy / d
        }
      }
      if (near < 0.5) continue
      let bridge = Infinity, ledge = Infinity
      const axis = (from: { far: number; air: number }, ax: number, ay: number): boolean => {
        const back = toBorder(held, free, x, y, -ax, -ay)
        const gap = from.far + back.far
        // a hole for a screw is still bridged; a rim around a wide opening is a ledge on both sides
        if (gap < Infinity && from.air + back.air <= gap / 2) {
          bridge = Math.min(bridge, gap)
          return true
        }
        for (const { far, air } of [from, back]) if (air === 0) ledge = Math.min(ledge, far)
        return false
      }
      const both = (ax: number, ay: number) => axis(toBorder(held, free, x, y, ax, ay), ax, ay)
      // to the nearest border and back, and across it; in the corner of a rim only the diagonals meet the air
      if (axis({ far: near, air: 0 }, dx, dy) && both(-dy, dx)) {
        both((dx - dy) * Math.SQRT1_2, (dx + dy) * Math.SQRT1_2)
        both((dx + dy) * Math.SQRT1_2, (dy - dx) * Math.SQRT1_2)
      }
      // a bridge holds about three times as far as a ledge
      if (bridge < 3 * ledge) span = Math.max(span, bridge)
      else if (ledge < Infinity) reach = Math.max(reach, ledge)
    }
  }
  return { reach, span }
}
