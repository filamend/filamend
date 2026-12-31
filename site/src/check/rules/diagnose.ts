import type { Log } from '../../tune/log.ts'
import { isTested } from '../../tune/match.ts'
import { type Stock, stockValue } from '../data/index.ts'
import json from '../data/rules.json'
import { settings, shown } from '../data/settings.ts'
import { type Filament, filamentValues, items, processValue, type Sliced, texts, variantValue } from '../read/index.ts'
import { check, type Result } from './index.ts'
import { fix, label, printerOf, stockFilament, stockProcess } from './known.ts'
import type { Finding, Fix, Problem, Topic } from './types.ts'

export type Defect = 'stringing' | 'warping' | 'splitting' | 'overhangs' | 'elephant-foot' | 'bands'

/** The settings a rule can send back to stock when the file holds less. */
type Low = 'filament_retraction_length' | 'overhang_fan_speed' | 'elefant_foot_compensation' | 'chamber_temperatures'

/** From a defect to what the file shows. A rule without a print is a guess from its source. */
export interface DefectRule {
  id: string
  defect: Defect
  /** What the check finds, or `low`: a setting below Bambu's stock value. One of the two. */
  problem?: Problem
  low?: Low
  source: { text: string; url: string }
  /** The printer presets it was checked for. */
  printers: string[]
  /** A test slice with other settings, and the settings the answer names, in order. */
  case: { slice: string; settings: Record<string, string>; changes: string[] }
  /** Links to the prints that confirmed it. */
  prints: string[]
}

export const { defects, rules } = json as unknown as {
  defects: Record<Defect, { name: string; unfixable: string; note?: string }>
  rules: DefectRule[]
}

const TOPIC: Record<Problem, Topic> = { 'nozzle-hot': 'temperature', 'nozzle-cold': 'temperature', 'bed-cold': 'bed', 'speed-jump': 'jump' }

export interface Change {
  rule: DefectRule
  finding: Pick<Finding, 'title' | 'where' | 'evidence'> & Partial<Pick<Finding, 'why'>>
  fix: Fix
}

export interface Diagnosis {
  /** The first is the one to make now, the rest wait in this order. None: not known. */
  changes: Change[]
  /** What could have held the answer and was not checked. */
  unchecked: Result['skipped']
}

/** Where the file holds less than stock, and why it could not be compared. A tested value is left alone. */
function lowered(key: Low, sliced: Sliced, stock: Stock, log: Log) {
  const { config, filaments } = sliced
  const printer = printerOf(sliced, stock)
  const { name } = settings[key]!
  const found: Omit<Change, 'rule'>[] = []
  const unknown: string[] = []
  const add = (of: string, where: string, preset: string, now: string, known: string, stored = now) =>
    found.push({
      finding: {
        title: `${of}: ${name.toLowerCase()} is below Bambu's stock value`,
        where,
        evidence: `It is ${shown(key, now)}. Bambu's stock value for "${preset}" is ${shown(key, known)}.`,
      },
      fix: fix(key, stored, `Set it back to ${shown(key, known)}.`),
    })
  const missing = `The file does not hold "${name}".`

  if (key === 'elefant_foot_compensation') {
    const now = processValue(config, key, filaments[0]?.variants[0])
    const known = stockValue(stockProcess(stock, sliced), key)
    const preset = texts(config.inherits_group)[0] || (config.print_settings_id ?? '')
    if (now === undefined) unknown.push(missing)
    else if (known === undefined) unknown.push(`The stock value for "${preset}" is not known.`)
    else if (Number(now) < Number(known) && !filaments.some((f) => f.variants.some((variant) => isTested(sliced, log, f, variant, key, now)))) {
      add('Print preset', 'Layer 1', preset, now, known)
    }
    return { found, unknown }
  }

  // "nil" is the printer's own length: the file's for the file, Bambu's for stock
  const own = (variant: string) => {
    const list = items(config.retraction_length)
    return list[texts(config.printer_extruder_variant).indexOf(variant)] ?? list[0] ?? stock.retraction[printer]!
  }
  // the chamber heats to the highest target of the plate's filaments (GCode.cpp, max_chamber_temp)
  const chamber = Math.max(...filaments.map((f) => Number(filamentValues(config, 'chamber_temperatures', f.number)[0] ?? 0)))
  const compare = (filament: Filament) => {
    // without the forced cooling the overhang speed does nothing
    if (key === 'overhang_fan_speed' && filamentValues(config, 'enable_overhang_bridge_fan', filament.number)[0] === '0') return
    for (const variant of filament.variants) {
      const stored = variantValue(config, key, filament.number, variant)
      const value = stockValue(stockFilament(stock, filament), key, variant)
      if (stored === undefined) return void unknown.push(missing)
      if (value === undefined) return void unknown.push(`The stock value for "${filament.preset}" is not known.`)
      const now = stored === 'nil' ? own(variant) : stored
      const known = value === 'nil' ? stock.retraction[printer]! : value
      if (key === 'chamber_temperatures' && chamber >= Number(known)) continue
      if (Number(now) < Number(known) && !(key === 'filament_retraction_length' && isTested(sliced, log, filament, variant, key, now))) {
        return void add(label(filament), 'Whole print', filament.parent || filament.preset, now, known, stored)
      }
    }
  }
  filaments.forEach(compare)
  return { found, unknown }
}

// the first layer's temperature matters least for a defect higher up, so it waits
const later = ({ fix }: Change) => Number(fix.name === settings.nozzle_temperature_initial_layer!.name)

export function diagnose(sliced: Sliced, stock: Stock, defect: Defect, log: Log = { spools: [], entries: [] }): Diagnosis {
  const printer = printerOf(sliced, stock)
  const known = rules.filter((r) => r.defect === defect && r.printers.includes(printer))
  if (known.length === 0) {
    const because = `The rules are checked for the Bambu Lab H3C only, not for "${printer || 'a printer the file does not name'}".`
    return { changes: [], unchecked: [{ what: [defects[defect].name], topics: [], because }] }
  }
  const { all, skipped } = check(sliced, stock)
  const unchecked: Result['skipped'] = skipped.filter((s) => known.some((r) => r.problem && s.topics.includes(TOPIC[r.problem])))
  const changes = known.flatMap((rule): Change[] => {
    const { low } = rule
    if (!low) return all.flatMap((finding) => finding.fixes.filter((f) => f.problem === rule.problem).map((f) => ({ rule, finding, fix: f })))
    const { found, unknown } = lowered(low, sliced, stock, log)
    unchecked.push(...[...new Set(unknown)].map((because) => ({ what: [settings[low]!.name], topics: [], because })))
    return found.map((change) => ({ rule, ...change }))
  })
  return { changes: changes.sort((a, b) => later(a) - later(b)), unchecked }
}
