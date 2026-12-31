import type { Stock } from '../data/index.ts'
import type { Sliced } from '../read/index.ts'
import { flow } from './flow.ts'
import { jump } from './jumps.ts'
import { plate } from './plate.ts'
import { preset } from './preset.ts'
import { temperature } from './temperature.ts'
import type { Finding, Rule, Topic } from './types.ts'

export { type Change, changes, compared } from './changes.ts'
export { JUMP_LIMIT, type Jump, jumps } from './jumps.ts'
export { printerOf } from './known.ts'
export type { Finding, Fix, Problem, Topic } from './types.ts'

const RULES: Rule[] = [preset, temperature, flow, jump, plate]
const MOST = 5

const TOPICS: Record<Topic, string> = {
  preset: 'preset',
  temperature: 'nozzle temperature',
  flow: 'flow limit',
  jump: 'outer wall speed',
  plate: 'plate',
  bed: 'bed temperature',
}

export interface Result {
  /** At most five, the worst first, and how many more there are. */
  findings: Finding[]
  more: number
  /** Every finding, also the ones beyond the five. */
  all: Finding[]
  /** What was really checked: "nozzle temperature", "flow limit of filament 2". */
  checked: string[]
  skipped: { what: string[]; topics: Topic[]; because: string }[]
  notes: string[]
}

export function check(sliced: Sliced, stock: Stock): Result {
  const all = RULES.flatMap((rule) => rule(sliced, stock))
  const findings = all.filter((o) => 'rule' in o).sort((a, b) => b.weight - a.weight)
  const left = all.filter((o) => 'because' in o)
  const numbers = sliced.filaments.map((f) => f.number)
  const name = (topic: Topic, of: number[]) =>
    of.length === numbers.length ? TOPICS[topic] : `${TOPICS[topic]} of filament ${of.join(' and ')}`

  const checked = (Object.keys(TOPICS) as Topic[]).flatMap((topic) => {
    const gaps = left.filter((s) => s.topic === topic)
    const rest = numbers.filter((n) => !gaps.some((s) => s.filament === undefined || s.filament === n))
    return rest.length > 0 ? [name(topic, rest)] : []
  })
  const skipped: Result['skipped'] = []
  for (const { topic, because } of left) {
    const same = left.filter((s) => s.topic === topic && s.because === because)
    const what = name(topic, same.some((s) => s.filament === undefined) ? numbers : same.map((s) => s.filament!))
    const known = skipped.find((s) => s.because === because)
    if (!known) skipped.push({ what: [what], topics: [topic], because })
    else if (!known.what.includes(what)) {
      known.what.push(what)
      known.topics.push(topic)
    }
  }
  return {
    findings: findings.slice(0, MOST),
    more: Math.max(0, findings.length - MOST),
    all: findings,
    checked,
    skipped,
    notes: all.filter((o) => 'note' in o).map((o) => o.note),
  }
}
