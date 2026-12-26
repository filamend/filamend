import { ReadError } from '../../check/read/index.ts'
import { type Entry, entries, unpack } from '../../check/read/zip.ts'
import { MAX_TRIANGLES, MAX_UNPACKED, tooMany } from './limits.ts'
import { type Attributes, attributes, eachTag } from './xml.ts'

/** A place: x, y and z of the first axis, of the second, of the third, then the shift. As the file writes it. */
type Transform = number[]
const HERE: Transform = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]

interface Use {
  /** The file with the object; empty for the same one. */
  path: string
  id: string
  at: Transform
}
interface Shape {
  name: string
  points: number[]
  corners: number[]
  parts: Use[]
}
interface Model {
  scale: number
  shapes: Map<string, Shape>
  items: Use[]
}
/** What Bambu Studio notes beside the shapes. */
interface Notes {
  names: Map<string, string>
  /** "object part" of the parts that are no plastic: cutouts, modifiers, support painters. */
  tools: Set<string>
  /** "object copy" -> plate. */
  plates: Map<string, string>
}

const UNITS: Record<string, number> = { micron: 0.001, centimeter: 10, inch: 25.4, foot: 304.8, meter: 1000 }
/** Uses of shapes within shapes, a stop for a file that multiplies itself. */
const MAX_USES = 10_000
const MAX_DEPTH = 10

const damaged = () => new ReadError('This 3MF file is damaged. Export it again.')

function transform(text: string | undefined): Transform {
  if (!text) return HERE
  const at = text.trim().split(/\s+/).map(Number)
  if (at.length !== 12 || !at.every(Number.isFinite)) throw damaged()
  return at
}

/** First `inner`, then `outer`. */
const combine = (inner: Transform, outer: Transform): Transform =>
  inner.map((_, i) => {
    const row = i - (i % 3)
    const sum = inner[row]! * outer[i % 3]! + inner[row + 1]! * outer[3 + (i % 3)]! + inner[row + 2]! * outer[6 + (i % 3)]!
    return i < 9 ? sum : sum + outer[i]!
  })

const use = (a: Attributes): Use => ({ path: (a.path ?? '').replace(/^\//, ''), id: a.objectid ?? '', at: transform(a.transform) })

/** Reads one model file of the package. `count` is told every triangle. */
async function readShapes(file: Blob, entry: Entry, budget: { bytes: number; triangles: number }, progress: (share: number) => void): Promise<Model> {
  const model: Model = { scale: 1, shapes: new Map(), items: [] }
  let shape: Shape | undefined
  let read = 0
  await eachTag(
    await unpack(file, entry),
    (tag, text) => {
      if (tag === 'vertex' || tag === 'triangle') {
        if (!shape) return
        const a = attributes(text)
        if (tag === 'vertex') {
          if (shape.points.length > MAX_TRIANGLES * 9) throw tooMany()
          shape.points.push(Number(a.x), Number(a.y), Number(a.z))
        } else {
          if (++budget.triangles > MAX_TRIANGLES) throw tooMany()
          shape.corners.push(Number(a.v1), Number(a.v2), Number(a.v3))
        }
      } else if (tag === 'model') model.scale = UNITS[attributes(text).unit ?? ''] ?? 1
      else if (tag === 'object') {
        const a = attributes(text)
        shape = { name: a.name ?? '', points: [], corners: [], parts: [] }
        model.shapes.set(a.id ?? '', shape)
      } else if (tag === '/object') shape = undefined
      else if (tag === 'component') shape?.parts.push(use(attributes(text)))
      else if (tag === 'item') model.items.push(use(attributes(text)))
    },
    (bytes) => {
      read = bytes
      progress(Math.min(1, bytes / entry.unpacked))
    },
    budget.bytes,
  )
  budget.bytes -= read
  return model
}

async function readNotes(file: Blob, entry: Entry | undefined): Promise<Notes> {
  const notes: Notes = { names: new Map(), tools: new Set(), plates: new Map() }
  if (!entry) return notes
  let object = ''
  let inPart = false
  let plate = ''
  let copy: { object: string; copy: string } | undefined
  await eachTag(
    await unpack(file, entry),
    (tag, text) => {
      const a = attributes(text)
      if (tag === 'object') object = a.id ?? ''
      else if (tag === 'part') {
        inPart = true
        if ((a.subtype ?? 'normal_part') !== 'normal_part') notes.tools.add(`${object} ${a.id}`)
      } else if (tag === '/part') inPart = false
      else if (tag === '/object') object = ''
      else if (tag === 'plate') plate = ''
      else if (tag === 'model_instance') copy = { object: '', copy: '0' }
      else if (tag === '/model_instance') {
        if (copy) notes.plates.set(`${copy.object} ${copy.copy}`, plate)
        copy = undefined
      } else if (tag === 'metadata') {
        const { key, value = '' } = a
        if (copy) {
          if (key === 'object_id') copy.object = value
          else if (key === 'instance_id') copy.copy = value
        } else if (key === 'plater_id') plate = value
        else if (key === 'name' && object && !inPart) notes.names.set(object, value)
      }
    },
    () => undefined,
    MAX_UNPACKED,
  )
  return notes
}

/** Reads one part of a 3MF as nine numbers per triangle in mm, lying as it does in the file, and names all parts. */
export async function readPackage(file: Blob, progress: (share: number) => void, part: number): Promise<{ points: Float32Array; parts: string[] }> {
  const members = new Map((await entries(file)).map((entry) => [entry.name.replace(/^\//, ''), entry]))
  // shortcut: the usual place, not the one _rels/.rels names. Read that when a file turns up that keeps its model elsewhere
  const root = [...members.keys()].find((name) => /^3D\/[^/]+\.model$/i.test(name))
  if (root === undefined) throw new ReadError('There is no model and no sliced plate in this file.')
  const budget = { bytes: MAX_UNPACKED, triangles: 0 }
  const files = new Map([[root, await readShapes(file, members.get(root)!, budget, progress)]])
  const { items, scale } = files.get(root)!
  const notes = await readNotes(file, members.get('Metadata/model_settings.config'))

  // copies that lie the same way are one part
  const copies = new Map<string, number>()
  const found = new Map<string, { item: Use; plate: string | undefined }>()
  for (const item of items) {
    const copy = copies.get(item.id) ?? 0
    copies.set(item.id, copy + 1)
    const key = [item.path, item.id, ...item.at.slice(0, 9)].join(' ')
    if (!found.has(key)) found.set(key, { item, plate: notes.plates.get(`${item.id} ${copy}`) })
  }
  const list = [...found.values()]
  const plates = new Set(list.map((p) => p.plate)).size > 1
  const parts = list.map(({ item, plate }, i) => {
    const name = notes.names.get(item.id) || files.get(root)!.shapes.get(item.id)?.name || 'Part'
    return `${i + 1}. ${name.slice(0, 80)}${plates && plate ? `, plate ${plate}` : ''}`
  })
  const wanted = list[part]?.item
  if (!wanted) throw new ReadError('There is no model in this file.')

  const pieces: { shape: Shape; at: Transform }[] = []
  let uses = 0
  const collect = async (from: string, { path, id, at }: Use, depth: number): Promise<void> => {
    const name = path || from
    if (++uses > MAX_USES || depth > MAX_DEPTH) throw damaged()
    let model = files.get(name)
    if (!model) {
      const entry = members.get(name)
      if (!entry) throw damaged()
      model = await readShapes(file, entry, budget, progress)
      files.set(name, model)
    }
    const shape = model.shapes.get(id)
    if (!shape) throw damaged()
    if (shape.corners.length > 0) pieces.push({ shape, at })
    for (const inner of shape.parts) {
      if (depth === 0 && notes.tools.has(`${id} ${inner.id}`)) continue
      await collect(name, { ...inner, at: combine(inner.at, at) }, depth + 1)
    }
  }
  await collect(root, wanted, 0)
  return { points: place(pieces, scale), parts }
}

function place(pieces: { shape: Shape; at: Transform }[], scale: number): Float32Array {
  const count = pieces.reduce((sum, { shape }) => sum + shape.corners.length, 0)
  if (count > MAX_TRIANGLES * 3) throw tooMany()
  const out = new Float32Array(count * 3)
  let next = 0
  for (const { shape, at } of pieces) {
    const [a, b, c, d, e, f, g, h, i] = at as [number, number, number, number, number, number, number, number, number]
    // a mirrored part would be inside out: its corners go round the other way
    const mirrored = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g) < 0
    for (let k = 0; k < shape.corners.length; k++) {
      const corner = shape.corners[mirrored ? k - (k % 3) + (2 - (k % 3)) : k]! * 3
      const x = shape.points[corner], y = shape.points[corner + 1], z = shape.points[corner + 2]
      if (x === undefined || y === undefined || z === undefined) throw damaged()
      for (let axis = 0; axis < 3; axis++) out[next++] = (x * at[axis]! + y * at[3 + axis]! + z * at[6 + axis]! + at[9 + axis]!) * scale
    }
  }
  return out
}
