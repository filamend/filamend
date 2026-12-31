import { plateReader, type Sliced } from './gcode.ts'
import { eachLine } from './lines.ts'
import { type Entry, entries, ReadError, unpack } from './zip.ts'

export type { Layer, Sliced, Step, Walls } from './gcode.ts'
export { type Config, changedKeys, type Filament, filamentValues, items, processValue, texts, variantValue } from './settings.ts'
export { ReadError } from './zip.ts'

export const PLATE = /^Metadata\/plate_(\d+)\.gcode$/

export interface Read {
  sliced: Sliced
  /** The plate that was read and all plates the file holds. */
  plate: number
  plates: number[]
}

/** Reads one plate of a .gcode.3mf or .gcode file. `progress` gets the share read, 0 to 1. */
export async function read(file: Blob, progress: (share: number) => void, wanted?: number): Promise<Read> {
  const reader = plateReader()
  const start = new Uint8Array(await file.slice(0, 2).arrayBuffer())
  // "PK": a package, whatever the file is called
  if (start[0] !== 0x50 || start[1] !== 0x4b) {
    await eachLine(file.stream(), reader.line, (bytes) => progress(bytes / file.size))
    return { sliced: reader.finish(), plate: 1, plates: [1] }
  }
  const found = new Map<number, Entry>()
  for (const entry of await entries(file)) {
    const number = Number(PLATE.exec(entry.name)?.[1])
    if (number && !found.has(number)) found.set(number, entry)
  }
  const plates = [...found.keys()].sort((a, b) => a - b)
  const plate = wanted ?? plates[0]
  const entry = plate === undefined ? undefined : found.get(plate)
  if (plate === undefined || !entry) {
    throw new ReadError('This project is not sliced. In Bambu Studio, slice the plate, then use File > Export > Export plate sliced file.')
  }
  await eachLine(await unpack(file, entry), reader.line, (bytes) => progress(Math.min(1, bytes / entry.unpacked)))
  return { sliced: reader.finish(), plate, plates }
}
