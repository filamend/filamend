import type { Stock } from '../data/index.ts'
import json from '../data/rules.json'
import { settings } from '../data/settings.ts'
import type { Sliced } from '../read/index.ts'
import { check, type Result } from './index.ts'
import { printerOf } from './known.ts'
import type { Finding, Fix, Problem, Topic } from './types.ts'

export type Defect = 'stringing' | 'warping' | 'splitting' | 'bands'

/** From a defect to what the check can find in the file. A rule without a print is a guess from its source. */
export interface DefectRule {
  id: string
  defect: Defect
  problem: Problem
  source: { text: string; url: string }
  /** The printer presets it was checked for. */
  printers: string[]
  /** A test slice with other settings, and the settings the answer names, in order. */
  case: { slice: string; settings: Record<string, string>; changes: string[] }
  /** Links to the prints that confirmed it. */
  prints: string[]
}

export const { defects, rules } = json as unknown as {
  defects: Record<Defect, { name: string; unfixable: string }>
  rules: DefectRule[]
}

const TOPIC: Record<Problem, Topic> = { 'nozzle-hot': 'temperature', 'nozzle-cold': 'temperature', 'bed-cold': 'bed', 'speed-jump': 'jump' }

export interface Change {
  rule: DefectRule
  finding: Finding
  fix: Fix
}

export interface Diagnosis {
  /** The first is the one to make now, the rest wait in this order. None: not known. */
  changes: Change[]
  /** What could have held the answer and was not checked. */
  unchecked: Result['skipped']
}

// the first layer's temperature matters least for a defect higher up, so it waits
const later = ({ fix }: Change) => Number(fix.name === settings.nozzle_temperature_initial_layer!.name)

export function diagnose(sliced: Sliced, stock: Stock, defect: Defect): Diagnosis {
  const printer = printerOf(sliced, stock)
  const known = rules.filter((r) => r.defect === defect && r.printers.includes(printer))
  if (known.length === 0) {
    const because = `The rules are checked for the Bambu Lab H3C only, not for "${printer || 'a printer the file does not name'}".`
    return { changes: [], unchecked: [{ what: [defects[defect].name], topics: [], because }] }
  }
  const { all, skipped } = check(sliced, stock)
  const changes = known.flatMap((rule) =>
    all.flatMap((finding) => finding.fixes.filter((fix) => fix.problem === rule.problem).map((fix) => ({ rule, finding, fix }))),
  )
  return {
    changes: changes.sort((a, b) => later(a) - later(b)),
    unchecked: skipped.filter((s) => known.some((r) => s.topics.includes(TOPIC[r.problem]))),
  }
}
