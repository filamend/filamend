// Reads single members of a ZIP package without unpacking the rest. The package is untrusted: sizes are counted while
// unpacking, never believed.

const END = 0x06054b50
const CENTRAL = 0x02014b50
const LOCAL = 0x04034b50
/** A sliced package has about 20 members per plate. */
const MAX_ENTRIES = 2000
const MAX_DIRECTORY = 4 * 1024 * 1024

/** A file the page cannot read, with a message for the person who dropped it. */
export class ReadError extends Error {}

const damaged = () => new ReadError('This file is damaged. Export it again from Bambu Studio.')

export interface Entry {
  name: string
  method: number
  packed: number
  /** What the package claims; good for a progress bar only. */
  unpacked: number
  offset: number
}

const view = async (file: Blob, from: number, to: number) => new DataView(await file.slice(from, to).arrayBuffer())

/** Lists the members of the package. */
export async function entries(file: Blob): Promise<Entry[]> {
  // the end record is 22 bytes plus a comment of at most 65535
  const tail = await view(file, Math.max(0, file.size - 65557), file.size)
  let end = tail.byteLength - 22
  while (end >= 0 && tail.getUint32(end, true) !== END) end--
  if (end < 0) throw damaged()
  const count = tail.getUint16(end + 10, true)
  const size = tail.getUint32(end + 12, true)
  const start = tail.getUint32(end + 16, true)
  if (count > MAX_ENTRIES || size > MAX_DIRECTORY) throw new ReadError('This package holds too many files to be a sliced plate.')
  const directory = await view(file, start, start + size)
  const out: Entry[] = []
  for (let at = 0, i = 0; i < count; i++) {
    if (at + 46 > directory.byteLength || directory.getUint32(at, true) !== CENTRAL) throw damaged()
    const nameLength = directory.getUint16(at + 28, true)
    const next = at + 46 + nameLength + directory.getUint16(at + 30, true) + directory.getUint16(at + 32, true)
    if (next > directory.byteLength) throw damaged()
    out.push({
      name: new TextDecoder().decode(new Uint8Array(directory.buffer, at + 46, nameLength)),
      method: directory.getUint16(at + 10, true),
      packed: directory.getUint32(at + 20, true),
      unpacked: directory.getUint32(at + 24, true),
      offset: directory.getUint32(at + 42, true),
    })
    at = next
  }
  return out
}

/** Unpacks one member as a stream. */
export async function unpack(file: Blob, entry: Entry): Promise<ReadableStream<Uint8Array<ArrayBuffer>>> {
  const head = await view(file, entry.offset, entry.offset + 30)
  if (head.byteLength < 30 || head.getUint32(0, true) !== LOCAL) throw damaged()
  const start = entry.offset + 30 + head.getUint16(26, true) + head.getUint16(28, true)
  const data = file.slice(start, start + entry.packed).stream()
  if (entry.method === 0) return data
  if (entry.method === 8) return data.pipeThrough(new DecompressionStream('deflate-raw'))
  throw damaged()
}
