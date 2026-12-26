// Test files: slices of small own models by Bambu Studio 2.9.2's command line for the H3C, cut to the header, the
// settings the page knows and the layers' moves. No print came from them.
// box: 60 mm box, 4 mm high, all stock, Bambu PLA Basic. two-filaments: two boxes, stock, one PrintTool each, only the
// walls kept. step: a block with a pillar, stock, Generic PLA. step-even-walls: the same with a chamfered foot and both
// options for even walls on.
import { readFile } from 'node:fs/promises'
import { eachLine } from '../read/lines.ts'
import { entries, unpack } from '../read/zip.ts'

export type Slice = 'box' | 'two-filaments' | 'step' | 'step-even-walls'

export const open = async (name: Slice): Promise<Blob> =>
  new Blob([await readFile(new URL(`./${name}.gcode.3mf`, import.meta.url))])

/**
 * The G-code of a slice with other settings; undefined takes one out, a new one is added.
 * `wallSpeed` caps the outer walls, as a flow limit does. In mm/s.
 */
export async function edited(name: Slice, settings: Record<string, string | undefined>, wallSpeed = Infinity): Promise<Blob> {
  const file = await open(name)
  const lines: string[] = []
  await eachLine(await unpack(file, (await entries(file))[0]!), (line) => lines.push(line), () => undefined)
  let wall = false
  const out = lines.flatMap((line) => {
    if (line.startsWith('; FEATURE: ')) wall = line === '; FEATURE: Outer wall'
    if (line === '; CONFIG_BLOCK_END') {
      return [...Object.entries(settings).flatMap(([key, value]) => (value === undefined ? [] : [`; ${key} = ${value}`])), line]
    }
    if (line.startsWith('; ') && line.slice(2).split(' = ')[0]! in settings) return []
    return wall ? line.replace(/F(\d+)/, (word, f) => (Number(f) < 20_000 ? `F${Math.min(Number(f), wallSpeed * 60)}` : word)) : line
  })
  return new Blob([out.join('\n')])
}
