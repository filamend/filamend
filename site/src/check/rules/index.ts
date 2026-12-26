import type { Stock } from '../data/index.ts'
import type { Sliced } from '../read/index.ts'
import { flow } from './flow.ts'
import { jump } from './jumps.ts'
import { plate } from './plate.ts'
import { preset } from './preset.ts'
import { temperature } from './temperature.ts'
import type { Finding, Rule } from './types.ts'

export { type Change, changes } from './changes.ts'
export { JUMP_LIMIT, type Jump, jumps } from './jumps.ts'
export type { Finding, Fix } from './types.ts'

const RULES: Rule[] = [preset, temperature, flow, jump, plate]
const MOST = 5

/** At most five findings, the worst first, and how many more there are. */
export function check(sliced: Sliced, stock: Stock): { findings: Finding[]; more: number } {
  const all = RULES.flatMap((rule) => rule(sliced, stock)).sort((a, b) => b.weight - a.weight)
  return { findings: all.slice(0, MOST), more: Math.max(0, all.length - MOST) }
}
