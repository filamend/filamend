import { PLATE, ReadError } from '../../check/read/index.ts'
import { entries } from '../../check/read/zip.ts'
import { MAX_FILE } from './limits.ts'
import { binaryCount, isTextStl, readStl } from './stl.ts'
import { readPackage } from './threemf.ts'

export interface Shape {
  /** Nine numbers per triangle in mm. The part stands as in the file, its lowest corner at 0, 0, 0. */
  points: Float32Array
  /** The names of all parts in the file and which one this is. */
  parts: string[]
  part: number
}

export type Kind = 'package' | 'stl' | 'step'

/** The kind of model a file holds, by its contents; undefined for a sliced file and for anything else. */
export async function modelKind(file: Blob): Promise<Kind | undefined> {
  const start = await file.slice(0, 4096).text()
  if (start.startsWith('PK')) return (await entries(file)).some(({ name }) => PLATE.test(name)) ? undefined : 'package'
  if (start.startsWith('ISO-10303-21')) return 'step'
  return isTextStl(start) || (await binaryCount(file)) > 0 ? 'stl' : undefined
}

/** Reads one part of a model file. `progress` gets the share read, 0 to 1. */
export async function readModel(file: Blob, kind: Kind, progress: (share: number) => void, part = 0): Promise<Shape> {
  if (kind === 'step') throw new ReadError('The page cannot read STEP files. Open it in Bambu Studio, right-click the part, choose "Export as one STL" and drop that file here.')
  if (file.size > MAX_FILE) throw new ReadError('This file is larger than 100 MB. The page does not read that much.')
  const { points, parts } = kind === 'package' ? await readPackage(file, progress, part) : { points: await readStl(file, progress), parts: [''] }
  if (points.length === 0) throw new ReadError('There is no model in this file.')
  const low = [Infinity, Infinity, Infinity]
  for (let i = 0; i < points.length; i++) {
    if (!Number.isFinite(points[i]!)) throw new ReadError('This file is damaged: some corners of the model have no place.')
    if (points[i]! < low[i % 3]!) low[i % 3] = points[i]!
  }
  for (let i = 0; i < points.length; i++) points[i]! -= low[i % 3]!
  return { points, parts, part }
}
