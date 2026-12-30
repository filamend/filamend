// Turns the lines of a sliced plate into totals per layer. No line is kept.
import { ReadError } from './zip.ts'
import { type Config, type Filament, filaments, items, texts } from './settings.ts'

/** A wall counts as the same one a layer higher when its outline moved by less than this, in mm. */
const SAME_WALL = 1
/** Shorter outer walls, such as those around a small hole, say nothing about how a side looks. In mm. */
const SHORT_WALL = 10
const MAX_LAYERS = 100_000
/** Longer values are G-code blocks, which no rule reads. */
const MAX_VALUE = 2000

/** The outer walls one filament prints in a layer. */
export interface Walls {
  filament: number
  /** The speed most of the length is printed at, in mm/s. */
  speed: number
  /** Plastic per length, in mm³/mm, with the flow ratio in it. */
  section: number
}

/** The largest speed change of one wall against the same wall below. */
export interface Step {
  /** The layer below it is compared with, counted from 1. */
  fromLayer: number
  from: number
  to: number
}

export interface Layer {
  /** Top of the layer, in mm. */
  z: number
  /** The first layer on the plate. With print sequence "by object" every object has one. */
  first: boolean
  /** Time of its moves in s, without acceleration, tool changes and waiting. */
  time: number
  /** Outer wall speed over all filaments; null without an outer wall. */
  speed: number | null
  walls: Walls[]
  /** Changes against the layer below and against the one below that. */
  steps: Step[]
}

export interface Sliced {
  app: string
  config: Config
  filaments: Filament[]
  /** As Bambu Studio writes it, e.g. "17m 48s"; empty when the file has none. */
  printTime: string
  totalTime: string
  layers: Layer[]
}

interface Loop {
  object: string
  filament: number
  x0: number
  x1: number
  y0: number
  y1: number
  speeds: Map<number, number>
  length: number
  plastic: number
  speed: number
  below: Loop | null
}

/** The speed at which half of the length is printed slower, half faster. */
function middle(speeds: Map<number, number>): number {
  const sorted = [...speeds].sort((a, b) => a[0] - b[0])
  let left = sorted.reduce((sum, [, length]) => sum + length, 0) / 2
  for (const [speed, length] of sorted) if ((left -= length) <= 0) return speed
  return sorted.at(-1)?.[0] ?? 0
}

function merged(loops: Loop[]): Map<number, number> {
  const all = new Map<number, number>()
  for (const loop of loops) for (const [speed, length] of loop.speeds) all.set(speed, (all.get(speed) ?? 0) + length)
  return all
}

const change = (step: Step) => Math.abs(step.to - step.from) / Math.max(step.to, step.from)

/** Finds the same wall in the layer below: same object, outline moved by less than SAME_WALL on every side. */
function matcher(loops: Loop[]): (loop: Loop) => Loop | null {
  const cells = new Map<string, Loop[]>()
  const cell = (loop: Loop, dx: number, dy: number) =>
    `${Math.round((loop.x0 + loop.x1) / 2 / SAME_WALL) + dx},${Math.round((loop.y0 + loop.y1) / 2 / SAME_WALL) + dy}`
  for (const loop of loops) {
    const key = cell(loop, 0, 0)
    const there = cells.get(key)
    if (there) there.push(loop)
    else cells.set(key, [loop])
  }
  return (loop) => {
    let best: Loop | null = null
    let least = SAME_WALL
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const other of cells.get(cell(loop, dx, dy)) ?? []) {
          if (other.object !== loop.object) continue
          const moved = Math.max(
            Math.abs(other.x0 - loop.x0),
            Math.abs(other.x1 - loop.x1),
            Math.abs(other.y0 - loop.y0),
            Math.abs(other.y1 - loop.y1),
          )
          if (moved < least) [best, least] = [other, moved]
        }
      }
    }
    return best
  }
}

/** Reads one plate: call `line` for every line, then `finish`. */
export function plateReader(): { line: (text: string) => void; finish: () => Sliced } {
  // no prototype: the keys come from the file
  const config: Config = Object.create(null)
  const header: Record<string, string> = Object.create(null)
  const layers: Layer[] = []
  let app = ''
  let block = ''
  let ended = false
  let feature = ''
  let object = ''
  let filament = 1
  /** Cross-section per filament, in mm². */
  let filamentAreas: number[] = []
  let [x, y, z, speed] = [0, 0, 0, 0]
  let layer: Layer | null = null
  let loop: Loop | null = null
  let loops: Loop[] = []
  let below: Loop[] = []

  const closeLoop = () => {
    // without outer wall length it was an overhang of an inner wall
    if (loop && loop.length > 0) {
      loop.speed = middle(loop.speeds)
      loops.push(loop)
    }
    loop = null
  }

  const closeLayer = () => {
    closeLoop()
    if (!layer) return
    const match = matcher(below)
    const largest: (Step | undefined)[] = [undefined, undefined]
    for (const wall of loops) {
      wall.below = match(wall)
      if (wall.length < SHORT_WALL) continue
      for (const [i, other] of [wall.below, wall.below?.below].entries()) {
        if (!other || other.length < SHORT_WALL) continue
        const step = { fromLayer: layers.length - 1 - i, from: other.speed, to: wall.speed }
        const known = largest[i]
        if (!known || change(step) > change(known)) largest[i] = step
      }
    }
    // the chain ends two layers down, so the walls of the whole part are never held
    for (const wall of below) wall.below = null
    layer.steps = largest.filter((step) => step !== undefined)
    if (loops.length > 0) {
      layer.speed = middle(merged(loops))
      layer.walls = [...new Set(loops.map((l) => l.filament))].map((n) => {
        const own = loops.filter((l) => l.filament === n)
        const total = (of: 'length' | 'plastic') => own.reduce((sum, l) => sum + l[of], 0)
        return { filament: n, speed: middle(merged(own)), section: total('plastic') / total('length') }
      })
    }
    below = loops
    loops = []
  }

  const move = (text: string) => {
    let [nx, ny, nz, e, i, j] = [x, y, z, 0, 0, 0]
    const end = text.indexOf(';')
    const words = (end < 0 ? text : text.slice(0, end)).split(' ')
    for (let w = 1; w < words.length; w++) {
      const word = words[w]!
      const value = Number(word.slice(1))
      if (word === '' || !Number.isFinite(value)) continue
      switch (word.charCodeAt(0)) {
        case 88: nx = value; break // X
        case 89: ny = value; break // Y
        case 90: nz = value; break // Z
        case 69: e = value; break // E, relative (M83)
        case 70: speed = value / 60; break // F, in mm/min
        case 73: i = value; break // I
        case 74: j = value; break // J
      }
    }
    let length = Math.hypot(nx - x, ny - y)
    // the outermost points of the move
    let [x0, x1, y0, y1] = [Math.min(x, nx), Math.max(x, nx), Math.min(y, ny), Math.max(y, ny)]
    if (text.charCodeAt(1) !== 49 && (i !== 0 || j !== 0)) {
      // an arc around (x + i, y + j); G2 runs clockwise, and one that ends where it starts is a full turn
      const [from, to, radius] = [Math.atan2(-j, -i), Math.atan2(ny - y - j, nx - x - i), Math.hypot(i, j)]
      const clockwise = text.charCodeAt(1) === 50
      const whole = 2 * Math.PI
      let angle = clockwise ? from - to : to - from
      if (angle <= 1e-6) angle += whole
      length = radius * angle
      // right, back, left and front of the circle, where the arc passes them
      const passes = (side: number) => ((((clockwise ? from - side : side - from) % whole) + whole) % whole) <= angle
      if (passes(0)) x1 = x + i + radius
      if (passes(Math.PI / 2)) y1 = y + j + radius
      if (passes(Math.PI)) x0 = x + i - radius
      if (passes(-Math.PI / 2)) y0 = y + j - radius
    }
    if (layer && speed > 0) layer.time += (length || Math.abs(nz - z)) / speed
    if (length > 0) {
      const wall = feature === 'Outer wall'
      if (e > 0 && (wall || feature === 'Overhang wall')) {
        loop ??= {
          object, filament, x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity,
          speeds: new Map(), length: 0, plastic: 0, speed: 0, below: null,
        }
        loop.x0 = Math.min(loop.x0, x0)
        loop.x1 = Math.max(loop.x1, x1)
        loop.y0 = Math.min(loop.y0, y0)
        loop.y1 = Math.max(loop.y1, y1)
        if (wall) {
          loop.speeds.set(speed, (loop.speeds.get(speed) ?? 0) + length)
          loop.length += length
          loop.plastic += e * (filamentAreas[filament - 1] ?? 0)
        }
      } else closeLoop()
    }
    ;[x, y, z] = [nx, ny, nz]
  }

  const comment = (text: string) => {
    if (text === '; CHANGE_LAYER') {
      closeLayer()
      if (layers.length >= MAX_LAYERS) throw new ReadError('This file has too many layers to be a print.')
      layer = { z: 0, first: layers.length === 0, time: 0, speed: null, walls: [], steps: [] }
      layers.push(layer)
    } else if (text.startsWith('; Z_HEIGHT: ')) {
      const height = Number(text.slice(12))
      if (layer && Number.isFinite(height)) {
        layer.z = height
        layer.first = height <= (layers.at(-2)?.z ?? Infinity)
      }
    } else if (text.startsWith('; FEATURE: ')) feature = text.slice(11)
    else if (text.startsWith('; OBJECT_ID: ')) object = text.slice(13)
    else if (text === '; MACHINE_END_GCODE_START') {
      closeLayer()
      ended = true
    } else if (text === '; HEADER_BLOCK_START') block = 'header'
    else if (text === '; CONFIG_BLOCK_START') block = 'config'
    else if (text === '; HEADER_BLOCK_END') block = ''
    else if (text === '; CONFIG_BLOCK_END') {
      block = ''
      const diameters = items(config.filament_diameter)
      filamentAreas = texts(config.filament_settings_id).map((_, i) => Math.PI * (Number(diameters[i] ?? diameters[0] ?? 1.75) / 2) ** 2)
    } else if (block === 'config') {
      const at = text.indexOf(' = ')
      if (at > 2 && text.length < MAX_VALUE) config[text.slice(2, at)] = text.slice(at + 3)
    } else if (block === 'header') {
      if (/^; BambuStudio /.test(text)) app = text.slice(2)
      for (const part of text.slice(2).split('; ')) {
        const [key, ...value] = part.split(':')
        if (value.length > 0 && text.length < MAX_VALUE) header[key!.trim()] = value.join(':').trim()
      }
    }
  }

  return {
    line(text) {
      if (ended) return
      if (text.endsWith('\r')) text = text.slice(0, -1)
      const first = text.charCodeAt(0)
      if (first === 59) comment(text)
      else if (first === 84 && /^T\d+$/.test(text)) {
        // T65535 and the like put a filament away
        const next = Number(text.slice(1)) + 1
        if (next <= texts(config.filament_settings_id).length) filament = next
      } else if (layer && first === 71 && /^G[0-3] /.test(text)) move(text)
    },
    finish() {
      if (!ended) closeLayer()
      if (layers.length === 0 || !config.filament_settings_id) {
        throw new ReadError('No model and no sliced plate from Bambu Studio found in this file. Export the model again, or the sliced plate with File > Export > Export plate sliced file.')
      }
      if (!app) {
        throw new ReadError('This file does not come from Bambu Studio. The page reads files from Bambu Studio only, because other slicers name their settings differently.')
      }
      const numbers = (key: string) => items(header[key]).map(Number)
      return {
        app,
        config,
        filaments: filaments(config, numbers('filament'), numbers('total filament weight [g]')),
        printTime: header['model printing time'] ?? '',
        totalTime: header['total estimated time'] ?? '',
        layers,
      }
    },
  }
}
