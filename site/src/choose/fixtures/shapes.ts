// Test files made of blocks, so that every measure is known. hook.stl is a wall hook of our own, drawn as it hangs.
import { readFile } from 'node:fs/promises'
import { deflateRawSync } from 'node:zlib'

export type Triangles = number[]
type Point = [number, number, number]

/** A block from one corner to the other. */
export function block([x, y, z]: Point, [X, Y, Z]: Point): Triangles {
  const c: Point[] = [[x, y, z], [X, y, z], [X, Y, z], [x, Y, z], [x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]]
  const sides = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]] as const
  return sides.flatMap(([a, b, d, e]) => [a, b, d, a, d, e].flatMap((i) => c[i]!))
}

/** A closed outline of distance from the middle and height, counterclockwise, led around a square, or around more sides. */
export function frame(outline: [number, number][], sides = 4): Triangles {
  const corner = ([r, z]: [number, number], turn: number): Point => {
    const angle = ((2 * (turn % sides) + 1) * Math.PI) / sides
    const far = r / Math.cos(Math.PI / sides)
    return [far * Math.cos(angle), far * Math.sin(angle), z]
  }
  return outline.flatMap((from, i) => {
    const to = outline[(i + 1) % outline.length]!
    if (from[0] === 0 && to[0] === 0) return []
    return Array.from({ length: sides }, (_, turn) => [corner(from, turn), corner(from, turn + 1), corner(to, turn + 1), corner(from, turn), corner(to, turn + 1), corner(to, turn)].flat()).flat()
  })
}

export const ball = (r: number): Triangles =>
  frame(Array.from({ length: 25 }, (_, i) => [i % 24 === 0 ? 0 : r * Math.sin((i * Math.PI) / 24), r - r * Math.cos((i * Math.PI) / 24)]), 48)

/** A binary STL. */
export function stl(...parts: Triangles[]): Blob {
  const points = parts.flat()
  const view = new DataView(new ArrayBuffer(84 + (points.length / 9) * 50))
  view.setUint32(80, points.length / 9, true)
  points.forEach((v, i) => view.setFloat32(84 + Math.floor(i / 9) * 50 + 12 + (i % 9) * 4, v, true))
  return new Blob([view.buffer])
}

/** The shape of a 3MF object. */
export function mesh(points: Triangles): string {
  const vertices = Array.from({ length: points.length / 3 }, (_, i) => `<vertex x="${points[i * 3]}" y="${points[i * 3 + 1]}" z="${points[i * 3 + 2]}"/>`)
  const triangles = Array.from({ length: points.length / 9 }, (_, i) => `<triangle v1="${i * 3}" v2="${i * 3 + 1}" v3="${i * 3 + 2}"/>`)
  return `<mesh><vertices>${vertices.join('')}</vertices><triangles>${triangles.join('')}</triangles></mesh>`
}

/** A packed ZIP. The page checks no checksum, so they are 0. */
export function zip(files: Record<string, string>): Blob {
  const parts: Uint8Array<ArrayBuffer>[] = []
  const directory: Uint8Array<ArrayBuffer>[] = []
  let at = 0
  for (const [name, text] of Object.entries(files)) {
    const label = new TextEncoder().encode(name)
    const data = new Uint8Array(deflateRawSync(text))
    const head = (size: number, signature: number, from: number) => {
      const view = new DataView(new ArrayBuffer(size))
      view.setUint32(0, signature, true)
      view.setUint16(from, 8, true)
      view.setUint32(from + 10, data.length, true)
      view.setUint32(from + 14, text.length, true)
      view.setUint16(from + 18, label.length, true)
      return view
    }
    const local = head(30, 0x04034b50, 8)
    const central = head(46, 0x02014b50, 10)
    central.setUint32(42, at, true)
    parts.push(new Uint8Array(local.buffer), label, data)
    directory.push(new Uint8Array(central.buffer), label)
    at += 30 + label.length + data.length
  }
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(10, Object.keys(files).length, true)
  end.setUint32(12, directory.reduce((sum, part) => sum + part.length, 0), true)
  end.setUint32(16, at, true)
  return new Blob([...parts, ...directory, new Uint8Array(end.buffer)])
}

export const hook = async (): Promise<Blob> => new Blob([await readFile(new URL('./hook.stl', import.meta.url))])
