import { ReadError } from './zip.ts'

/** Unpacked G-code the page reads at most: ten times a very large print, and a stop for a package made to explode. */
const MAX_BYTES = 1024 * 1024 * 1024
/** The longest real line, a start G-code in the settings, has about 20,000 characters. */
const MAX_LINE = 1024 * 1024

/** So often a waiting message gets its turn: the next file must stop this one. */
const PAUSE = 8 * 1024 * 1024

/** Feeds a text stream to `line`, one line (or part up to `separator`) at a time, and `progress` with the bytes read so far. */
export async function eachLine(
  stream: ReadableStream<Uint8Array<ArrayBuffer>>,
  line: (text: string) => void,
  progress: (bytes: number) => void,
  maxBytes = MAX_BYTES,
  separator = '\n',
): Promise<void> {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let bytes = 0
  let paused = 0
  let rest = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > maxBytes) throw new ReadError(`This file is larger than ${Math.round(maxBytes / 1024 ** 2)} MB unpacked. The page does not read that much.`)
      const parts = (rest + decoder.decode(value, { stream: true })).split(separator)
      rest = parts.pop() ?? ''
      if (rest.length > MAX_LINE) throw new ReadError(`This does not look like ${separator === '\n' ? 'G-code' : 'a 3MF model'}.`)
      for (const part of parts) line(part)
      progress(bytes)
      if (bytes - paused > PAUSE) {
        paused = bytes
        await new Promise((next) => setTimeout(next))
      }
    }
    if (rest) line(rest)
  } catch (error) {
    if (error instanceof ReadError) throw error
    // the platform's unpacker throws a bare TypeError on a broken stream
    throw new ReadError('This file is damaged. Export it again.', { cause: error })
  } finally {
    // stops the unpacker when a line or the size ended the reading
    reader.cancel().catch(() => undefined)
  }
}
