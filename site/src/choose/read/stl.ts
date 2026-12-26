import { ReadError } from '../../check/read/index.ts'
import { eachLine } from '../../check/read/lines.ts'
import { tooMany, MAX_TRIANGLES } from './limits.ts'

const HEAD = 84
const FACET = 50

/** The number of triangles when the file is a binary STL. Text gives a number far beyond the file's size. */
export async function binaryCount(file: Blob): Promise<number> {
  if (file.size < HEAD) return 0
  const count = new DataView(await file.slice(80, HEAD).arrayBuffer()).getUint32(0, true)
  return HEAD + count * FACET <= file.size ? count : 0
}

export const isTextStl = (start: string): boolean => /^\s*solid\b/i.test(start) && /\b(facet|endsolid)\b/i.test(start)

/** Nine numbers per triangle. An STL has no unit: Bambu Studio takes millimeters. */
export async function readStl(file: Blob, progress: (share: number) => void): Promise<Float32Array> {
  const count = await binaryCount(file)
  if (count > MAX_TRIANGLES) throw tooMany()
  if (count > 0) {
    const view = new DataView(await file.slice(HEAD, HEAD + count * FACET).arrayBuffer())
    const points = new Float32Array(count * 9)
    // a facet: its normal (12 bytes, often wrong, so not used), three corners, two spare bytes
    for (let t = 0; t < count; t++) for (let i = 0; i < 9; i++) points[t * 9 + i] = view.getFloat32(t * FACET + 12 + i * 4, true)
    return points
  }
  const points: number[] = []
  await eachLine(
    file.stream(),
    (line) => {
      const corner = /^\s*vertex\s+(\S+)\s+(\S+)\s+(\S+)/i.exec(line)
      if (!corner) return
      if (points.length >= MAX_TRIANGLES * 9) throw tooMany()
      points.push(Number(corner[1]), Number(corner[2]), Number(corner[3]))
    },
    (bytes) => progress(bytes / file.size),
  )
  if (points.length % 9 !== 0) throw new ReadError('This STL file is cut off. Export it again.')
  return Float32Array.from(points)
}
