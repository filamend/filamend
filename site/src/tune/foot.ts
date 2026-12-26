// The elephant foot test: five cubes on one plate, each with its own compensation. Bambu Studio reads that setting per
// object (PrintObjectConfig, PrintConfig.hpp:1089), so one project file holds the whole test.
import type { Outcome } from './tests.ts'
import { tidy } from './tests.ts'

export const COMPENSATIONS = ['0', '0.1', '0.15', '0.2', '0.3']
/** What Filamend aims at, in mm. A starting value, not proven by prints. */
const GOOD = 0.05
/** Two readings of the same width differ by this much with a good caliper. An estimate, not measured. */
const NOISE = 0.02

export interface Widths {
  bottom: string
  middle: string
}

/**
 * The smallest compensation that leaves no foot worth caring about, else the one with the smallest foot. Not simply the
 * smallest foot: the jaws of a caliper are higher than one layer, so with too much compensation they probably rest on the wall
 * above and every such cube reads about 0.
 */
export function pick(rows: Widths[]): Outcome {
  const cubes = rows.flatMap(({ bottom, middle }, i) =>
    bottom.trim() && middle.trim() ? [{ compensation: COMPENSATIONS[i]!, foot: Number(tidy(Number(bottom) - Number(middle))), sizes: [Number(bottom), Number(middle)] }] : [],
  )
  if (cubes.length < COMPENSATIONS.length) return undefined
  if (cubes.some(({ sizes }) => sizes.some((size) => !(size > 18 && size < 22)))) return { problem: 'The cubes are 20 mm wide. One of the numbers is far from that.' }
  if (cubes[0]!.foot < -NOISE) return { problem: 'The cube without compensation is narrower at the bottom. Measure again, away from the corners.' }
  // under size by more than the noise is no choice; the cube without compensation always is one
  const fit = cubes.filter(({ foot }) => foot >= -NOISE)
  const [smallest] = [...fit].sort((a, b) => a.foot - b.foot)
  const best = fit.find(({ foot }) => foot <= GOOD) ?? smallest!
  const why =
    best.foot > GOOD
      ? `${tidy(best.foot)} mm of foot are left. Filamend aims at ${GOOD} mm or less.`
      : best.compensation === '0'
        ? `Without compensation the foot is not more than ${GOOD} mm, so none is needed.`
        : `This is the smallest compensation with a foot of not more than ${GOOD} mm. More would only make the bottom narrower, and a caliper may not show that: its jaws can rest on the wall above.`
  return {
    value: best.compensation,
    sum: `Foot with ${cubes.map(({ compensation, foot }) => `${compensation}: ${tidy(foot).replace('-', '−')}`).join(', ')} mm`,
    note: why,
  }
}

const SIZE = 20
const DEPTH = 1

type Point = [number, number, number]

/** A 20 mm cube with 1 to 5 grooves in the top, so that the cubes stay apart after the print. Closed, facing outward. */
export function cube(grooves: number): { points: Point[]; faces: [number, number, number][] } {
  // the outline seen from the front: the top edge, with the grooves (2 mm wide, 3.5 mm apart), from left to right
  const low = SIZE - DEPTH
  const top: [number, number][] = [[0, low]]
  const first = SIZE / 2 - ((grooves - 1) * 3.5) / 2
  for (let i = 0; i < grooves; i++) top.push([first + i * 3.5 - 1, low], [first + i * 3.5 + 1, low])
  top.push([SIZE, low])
  const points: Point[] = []
  const faces: [number, number, number][] = []
  // both ends of the outline: y = 0 and y = 20
  const add = (x: number, z: number) => points.push([x, 0, z], [x, SIZE, z]) - 2
  const flat = (a: number, b: number, c: number) => faces.push([a, b, c], [a + 1, c + 1, b + 1])
  const wall = (a: number, b: number) => faces.push([a, b + 1, a + 1], [a, b, b + 1])
  const [left, right] = [add(0, 0), add(SIZE, 0)]
  const row = top.map(([x, z]) => add(x, z))
  // the body below the grooves
  flat(left, right, row.at(-1)!)
  for (let i = row.length - 1; i > 0; i--) flat(left, row[i]!, row[i - 1]!)
  wall(right, left)
  wall(row.at(-1)!, right)
  wall(left, row[0]!)
  for (let i = 0; i + 1 < row.length; i++) {
    const [a, b] = [row[i]!, row[i + 1]!]
    if (i % 2 === 1) {
      wall(a, b) // the floor of a groove
      continue
    }
    const [c, d] = [add(top[i]![0], SIZE), add(top[i + 1]![0], SIZE)]
    flat(a, b, d)
    flat(a, d, c)
    wall(a, c)
    wall(c, d)
    wall(d, b)
  }
  return { points, faces }
}

function crc32(bytes: Uint8Array): number {
  let crc = ~0
  for (const byte of bytes) {
    crc ^= byte
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  return ~crc >>> 0
}

/** A ZIP package without compression. */
function zip(files: Record<string, string>): Blob {
  const parts: Uint8Array<ArrayBuffer>[] = []
  const directory: Uint8Array<ArrayBuffer>[] = []
  let offset = 0
  const header = (fields: [bytes: 2 | 4, value: number][]) => {
    const view = new DataView(new ArrayBuffer(fields.reduce((sum, [bytes]) => sum + bytes, 0)))
    let at = 0
    for (const [bytes, value] of fields) {
      if (bytes === 2) view.setUint16(at, value, true)
      else view.setUint32(at, value, true)
      at += bytes
    }
    return new Uint8Array(view.buffer)
  }
  for (const [path, content] of Object.entries(files)) {
    const [name, data] = [new TextEncoder().encode(path), new TextEncoder().encode(content)]
    // version, flags, method, time, date (1 January 1980), checksum, packed and unpacked size, name, extra field
    const common: [2 | 4, number][] = [[2, 20], [2, 0], [2, 0], [2, 0], [2, 0x21], [4, crc32(data)], [4, data.length], [4, data.length], [2, name.length], [2, 0]]
    parts.push(header([[4, 0x04034b50], ...common]), name, data)
    directory.push(header([[4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]), name)
    offset += 30 + name.length + data.length
  }
  const size = directory.reduce((sum, { length }) => sum + length, 0)
  const count = Object.keys(files).length
  return new Blob([...parts, ...directory, header([[4, 0x06054b50], [2, 0], [2, 0], [2, count], [2, count], [4, size], [4, offset], [2, 0]])])
}

export const cubeName = (i: number): string => `${i + 1} ${i === 0 ? 'groove' : 'grooves'}: ${COMPENSATIONS[i]} mm`

/** The project file: the five cubes, and for each the compensation and "No-brim". Everything else stays as set in Studio. */
export function project(): Blob {
  const objects = COMPENSATIONS.map((_, i) => ({ id: i + 1, ...cube(i + 1) }))
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n'
  return zip({
    '[Content_Types].xml': `${xml}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="text/xml"/></Types>`,
    '_rels/.rels': `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`,
    '3D/3dmodel.model': `${xml}<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><metadata name="Title">Filamend elephant foot test</metadata><resources>${objects
      .map(
        ({ id, points, faces }) =>
          `<object id="${id}" type="model" name="${cubeName(id - 1)}"><mesh><vertices>${points
            .map(([x, y, z]) => `<vertex x="${x}" y="${y}" z="${z}"/>`)
            .join('')}</vertices><triangles>${faces.map(([a, b, c]) => `<triangle v1="${a}" v2="${b}" v3="${c}"/>`).join('')}</triangles></mesh></object>`,
      )
      .join('')}</resources><build>${objects.map(({ id }) => `<item objectid="${id}" transform="1 0 0 0 1 0 0 0 1 ${(id - 1) * 40} 0 0"/>`).join('')}</build></model>`,
    'Metadata/model_settings.config': `${xml}<config>${objects
      .map(
        ({ id }) =>
          `<object id="${id}"><metadata key="name" value="${cubeName(id - 1)}"/><metadata key="elefant_foot_compensation" value="${COMPENSATIONS[id - 1]}"/><metadata key="brim_type" value="no_brim"/></object>`,
      )
      .join('')}</config>`,
  })
}
