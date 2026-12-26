import { ReadError } from '../../check/read/index.ts'
import { eachLine } from '../../check/read/lines.ts'

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const plain = (text: string) =>
  text.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w+));/gi, (all, hex?: string, decimal?: string, name?: string) => {
    if (name !== undefined) return ENTITIES[name] ?? all
    const code = hex === undefined ? Number(decimal) : parseInt(hex, 16)
    return code <= 0x10ffff ? String.fromCodePoint(code) : all
  })

/** The longest real tag, a painted triangle, has a few thousand characters. */
const MAX_TAG = 256 * 1024

export type Attributes = Record<string, string>

/** The attributes of a tag without their prefixes: "p:path" is "path". */
export function attributes(text: string): Attributes {
  const out: Attributes = Object.create(null)
  for (const [, name, double, single] of text.matchAll(/([\w.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) out[name!] = plain(double ?? single ?? '')
  return out
}

/** The quote that is still open after `text`, when `quote` was open before it. */
function openQuote(text: string, quote: string): string {
  for (const c of text) {
    if (quote ? c === quote : c === '"' || c === "'") quote = quote ? '' : c
  }
  return quote
}

/** Calls `tag` for every tag of an XML text with its name, without prefix, and the text of its attributes. "/name" closes. */
export async function eachTag(
  stream: ReadableStream<Uint8Array<ArrayBuffer>>,
  tag: (name: string, attributes: string) => void,
  progress: (bytes: number) => void,
  maxBytes: number,
): Promise<void> {
  // a ">" inside a quoted name does not end the tag: what came before it, and the quote
  let open = ''
  let quote = ''
  await eachLine(
    stream,
    (piece) => {
      const at = piece.lastIndexOf('<')
      if (!quote && at < 0) return
      const text = quote ? open + piece : piece.slice(at + 1)
      if (!quote && /^[!?]/.test(text)) return
      if (text.length > MAX_TAG) throw new ReadError('This file is damaged. Export it again.')
      // only the new piece: a tag may come in thousands. The two tags of the shape come by the million and have no names
      quote = quote || !/^(?:[\w.-]+:)?(?:vertex|triangle)\b/.test(text) ? openQuote(quote ? piece : text, quote) : ''
      if (quote) {
        open = `${text}>`
        return
      }
      const found = /^(\/?)(?:[\w.-]+:)?([\w.-]+)/.exec(text)
      if (!found) return
      const rest = text.slice(found[0].length)
      tag(found[1]! + found[2]!, rest)
      if (rest.endsWith('/')) tag(`/${found[2]!}`, '')
    },
    progress,
    maxBytes,
    '>',
  )
}
