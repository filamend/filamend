import { type Preset, value } from '../data/index.ts'
import type { Surface } from '../measure/surface.ts'

// Time and filament without slicing. The outline and the area of every layer come from level cuts through the triangles;
// the lines inside are not laid, only counted: length = area / line width.

export interface Estimate {
  /** Without the printer's start, supports, brim and filament changes. */
  minutes: number
  grams: number
}

/**
 * Fitted to 56 slices of 14 parts with Generic PLA in Bambu Studio 2.9.2, not to prints. On 41 other parts the times were
 * 9 % off on average and 40 % at worst, the weights 5 % and 12 %. The page says so: change both together.
 */
export const FIT = {
  /** Mean speed of gyroid in mm/s: `gyroid[0] - gyroid[1] * density`. Its short arcs never reach the set speed. */
  gyroid: [96, 170] as [number, number],
  /** Seconds from one line of the inside to the next, beside the time to speed up and slow down. */
  turn: 0.04,
  /** Seconds per layer, and per separate shell in it. */
  layer: 0.8,
  body: 0.42,
}

const numbers = (level: Preset) => {
  const layer = value(level, 'layer_height')
  const shell = (side: string) => Math.max(value(level, `${side}_shell_layers`), Math.ceil(value(level, `${side}_shell_thickness`) / layer - 1e-6))
  const accel = value(level, 'default_acceleration')
  const infill = value(level, 'sparse_infill_acceleration')
  return {
    layer,
    first: value(level, 'initial_layer_print_height'),
    walls: value(level, 'wall_loops'),
    top: shell('top'),
    bottom: shell('bottom'),
    density: value(level, 'sparse_infill_density') / 100,
    gyroid: level.values.sparse_infill_pattern === 'gyroid',
    outerWidth: value(level, 'outer_wall_line_width'),
    innerWidth: value(level, 'inner_wall_line_width'),
    sparseWidth: value(level, 'sparse_infill_line_width'),
    solidWidth: value(level, 'internal_solid_infill_line_width'),
    firstSpeed: value(level, 'initial_layer_speed'),
    outer: value(level, 'outer_wall_speed'),
    inner: value(level, 'inner_wall_speed'),
    sparse: value(level, 'sparse_infill_speed'),
    solid: value(level, 'internal_solid_infill_speed'),
    topSpeed: value(level, 'top_surface_speed'),
    bridge: value(level, 'bridge_speed'),
    /** For lines 10 to 25, 25 to 50, 50 to 75 and more % in the air; 0 is no limit. */
    hang: ['1_4', '2_4', '3_4', '4_4'].map((part) => value(level, `overhang_${part}_speed`) || Infinity),
    // 0 and a share mean the default one
    innerAccel: value(level, 'inner_wall_acceleration') || accel,
    outerAccel: value(level, 'outer_wall_acceleration'),
    sparseAccel: level.values.sparse_infill_acceleration!.endsWith('%') ? (accel * infill) / 100 : infill,
    topAccel: value(level, 'top_surface_acceleration'),
    accel,
  }
}
type Numbers = ReturnType<typeof numbers>

/** What the layers of a part look like at one level, whatever the filament. */
export interface Layers {
  level: Numbers
  bodies: number
  /** Per layer: length of the outline, */
  outline: Float64Array
  /** of its parts that hang, by the four kinds of `hang`, */
  hanging: Float64Array[]
  /** cross-section, */
  section: Float64Array
  /** area open to the top and to the bottom beyond what the walls cover, */
  up: Float64Array
  down: Float64Array
  /** and sharp corners of the outline. */
  corners: Float64Array
}

export function layersOf({ points, normal, area, next, size, bodies }: Surface, preset: Preset): Layers {
  const level = numbers(preset)
  const count = Math.max(1, Math.round((size[2] - level.first) / level.layer) + 1)
  const middle = (k: number) => (k > 0 ? level.first + (k - 0.5) * level.layer : level.first / 2)
  const layerAt = (z: number) => (z < level.first ? 0 : Math.min(count - 1, 1 + Math.floor((z - level.first) / level.layer)))
  const outline = new Float64Array(count)
  const hanging = level.hang.map(() => new Float64Array(count))
  const section = new Float64Array(count)
  const up = new Float64Array(count)
  const down = new Float64Array(count)
  const corners = new Float64Array(count)
  const wallBand = level.outerWidth + (level.walls - 1) * level.innerWidth
  for (let t = 0; t < area.length; t++) {
    const nx = normal[t * 3]!, ny = normal[t * 3 + 1]!, nz = normal[t * 3 + 2]!
    const o = t * 9
    const z0 = points[o + 2]!, z1 = points[o + 5]!, z2 = points[o + 8]!
    const low = Math.min(z0, z1, z2), high = Math.max(z0, z1, z2)
    const flat = Math.hypot(nx, ny)
    // how far this face steps in or out per layer
    const step = flat > 1e-6 ? (level.layer * Math.abs(nz)) / flat : Infinity
    if (Math.abs(nz) > 1e-3) {
      const open = Math.max(0, 1 - wallBand / (step * (nz > 0 ? level.top : level.bottom)))
      if (open > 0) {
        const from = layerAt(low + 1e-4), to = Math.max(from, layerAt(high - 1e-4))
        // a level face that looks up closes the layer below it
        const shift = nz > 0 && high - low < 1e-3 ? layerAt(low - 1e-3) - from : 0
        const each = (area[t]! * Math.abs(nz) * open) / (to - from + 1)
        for (let k = from; k <= to; k++) (nz > 0 ? up : down)[Math.max(0, k + shift)]! += each
      }
    }
    // upright edges with a turn of more than 35 degrees
    for (let k = 0; k < 3; k++) {
      const u = next[t * 3 + k]!
      if (u < t || Math.abs(nz) > 0.7 || Math.abs(normal[u * 3 + 2]!) > 0.7) continue
      if (nx * normal[u * 3]! + ny * normal[u * 3 + 1]! + nz * normal[u * 3 + 2]! > 0.82) continue
      const a = points[o + k * 3 + 2]!, b = points[o + ((k + 1) % 3) * 3 + 2]!
      const from = Math.min(a, b), to = Math.max(a, b)
      for (let j = Math.max(0, layerAt(from) - 1); j < count && middle(j) < to; j++) if (middle(j) >= from) corners[j]!++
    }
    if (high - low < 1e-6) continue
    const air = nz < 0 ? step / level.outerWidth : 0
    const kind = air > 0.75 ? 3 : air > 0.5 ? 2 : air > 0.25 ? 1 : air > 0.1 ? 0 : -1
    for (let k = Math.max(0, layerAt(low) - 1); k < count; k++) {
      const z = middle(k)
      if (z >= high) break
      if (z < low) continue
      // where the level cut meets the three sides
      let x1 = 0, y1 = 0, x2 = 0, y2 = 0, met = 0
      for (let e = 0; e < 3; e++) {
        const a = o + e * 3, b = o + ((e + 1) % 3) * 3
        const za = points[a + 2]!, zb = points[b + 2]!
        if (za <= z === zb <= z) continue
        const f = (z - za) / (zb - za)
        x1 = x2
        y1 = y2
        x2 = points[a]! + (points[b]! - points[a]!) * f
        y2 = points[a + 1]! + (points[b + 1]! - points[a + 1]!) * f
        met++
      }
      if (met !== 2) continue
      const length = Math.hypot(x2 - x1, y2 - y1)
      outline[k]! += length
      if (kind >= 0) hanging[kind]![k]! += length
      // Green's rule, with the outside on the side of the normal
      const sign = (x2 - x1) * ny - (y2 - y1) * nx < 0 ? 1 : -1
      section[k]! += (sign * (x1 * y2 - x2 * y1)) / 2
    }
  }
  return { level, bodies, outline, hanging, section, up, down, corners }
}

/** Time and filament for one filament. `by` gets the seconds by kind of line, to compare with a slice. */
export function estimate({ level: s, bodies, outline, hanging, section, up, down, corners }: Layers, filament: Preset, by: Record<string, number> = {}, fit = FIT): Estimate {
  const flow = value(filament, 'filament_max_volumetric_speed')
  const layerTime = value(filament, 'slow_down_layer_time')
  const minSpeed = value(filament, 'slow_down_min_speed')
  const wallBand = s.outerWidth + (s.walls - 1) * s.innerWidth
  const add = (kind: string, seconds: number) => (by[kind] = (by[kind] ?? 0) + seconds)
  let seconds = 0
  let volume = 0
  let sparseBelow = 0
  for (let k = 0; k < outline.length; k++) {
    const R = outline[k]!
    const F = Math.max(0, section[k]!)
    if (R === 0) continue
    const h = k > 0 ? s.layer : s.first
    const flowSpeed = (width: number) => flow / (h * (width - 0.215 * h))
    const reach = (wanted: number, width: number) => (k > 0 ? Math.min(wanted, flowSpeed(width)) : Math.min(s.firstSpeed, flowSpeed(width)))
    // thin parts have no room for all walls
    const room = Math.min(s.walls, F / R / s.outerWidth)
    const outerLength = R * Math.min(1, room)
    const innerLength = R * Math.max(0, room - 1) * 0.97
    const core = Math.max(0, F - R * Math.min(wallBand, F / R))
    let above = 0, below = 0
    for (let j = k; j < Math.min(outline.length, k + s.top); j++) above += up[j]!
    for (let j = Math.max(0, k - s.bottom + 1); j <= k; j++) below += down[j]!
    const top = Math.min(core, up[k]!)
    // the floor over sparse infill or air is laid as a bridge
    const bridge = k > 0 ? Math.min(core - top, down[k]! + Math.min(sparseBelow, up[k + s.top - 1] ?? 0)) : 0
    const solid = Math.max(0, Math.min(core, above + below) - top - bridge)
    const sparse = Math.max(0, core - top - bridge - solid)
    sparseBelow = sparse
    // the usual length of a line across the inside
    const across = Math.max(1, (2 * core) / R)
    const lines = (length: number, speed: number, accel: number, line: number) => length / speed + (length / line) * (speed / accel)

    const outerSpeed = reach(s.outer, s.outerWidth)
    const innerSpeed = reach(s.inner, s.innerWidth)
    const slowed = s.hang.reduce((sum, speed, kind) => sum + hanging[kind]![k]! * Math.max(0, 1 / speed - 1 / outerSpeed), 0)
    const outer = lines(outerLength, outerSpeed, s.outerAccel, 20) + slowed + (corners[k]! * outerSpeed) / s.outerAccel
    const inner = lines(innerLength, innerSpeed, s.innerAccel, 20) + (corners[k]! * Math.max(0, room - 1) * innerSpeed) / s.innerAccel
    const sparseLength = (sparse * s.density) / s.sparseWidth
    const sparseSpeed = reach(s.sparse, s.sparseWidth)
    const infill = s.gyroid ? sparseLength / Math.min(sparseSpeed, fit.gyroid[0] - fit.gyroid[1] * s.density) : lines(sparseLength, sparseSpeed, s.sparseAccel, across) + (sparseLength / across) * fit.turn
    const flat =
      lines(solid / s.solidWidth, reach(s.solid, s.solidWidth), s.accel, across) +
      lines(top / s.solidWidth, reach(s.topSpeed, s.solidWidth), s.topAccel, across) +
      lines(bridge / s.solidWidth, reach(s.bridge, s.solidWidth), s.accel, across) +
      ((solid + top + bridge) / s.solidWidth / across) * fit.turn
    const moves = fit.body * bodies
    const layer = outer + inner + infill + flat + moves
    // a short layer is slowed down until it has cooled, but not below the slowest speed
    const length = outerLength + innerLength + (solid + top + bridge) / s.solidWidth + sparseLength
    const cooled = Math.max(layer, Math.min(layerTime, length / minSpeed))
    add('outer', outer)
    add('inner', inner)
    add('sparse', infill)
    add('flat', flat)
    add('moves', moves)
    add('cooling', cooled - layer)
    seconds += cooled + fit.layer
    volume += h * (R * Math.min(room * s.innerWidth, wallBand) + solid + top + bridge + sparse * s.density)
  }
  return { minutes: seconds / 60, grams: (volume / 1000) * value(filament, 'filament_density') }
}
