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

/** The G-code of a slice with other settings; `wallSpeed` caps the outer walls, as a flow limit does. In mm/s. */
export async function edited(name: Slice, settings: Record<string, string>, wallSpeed = Infinity): Promise<Blob> {
  const file = await open(name)
  const lines: string[] = []
  await eachLine(await unpack(file, (await entries(file))[0]!), (line) => lines.push(line), () => undefined)
  const left = new Map(Object.entries(settings))
  let wall = false
  const out = lines.map((line) => {
    if (line.startsWith('; FEATURE: ')) wall = line === '; FEATURE: Outer wall'
    const key = line.startsWith('; ') ? line.slice(2).split(' = ')[0]! : ''
    if (left.has(key)) {
      const value = left.get(key)
      left.delete(key)
      return `; ${key} = ${value}`
    }
    return wall ? line.replace(/F(\d+)/, (word, f) => (Number(f) < 20_000 ? `F${Math.min(Number(f), wallSpeed * 60)}` : word)) : line
  })
  if (left.size > 0) throw new Error(`${name} has no ${[...left.keys()].join(', ')}`)
  return new Blob([out.join('\n')])
}
