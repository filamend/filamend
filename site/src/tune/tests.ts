// The tests of Bambu Studio 2.9.2, in the order that makes sense: each one builds on the values before it. Menu names,
// defaults and formulas are read in its source; nobody has run them on an H3C for this page yet.
import { stock } from '../check/data/index.ts'
import { bedFor, presetName, rangeOf, stockFor } from './data.ts'
import { counting, type Log, type Place, type Spool, type Tuned } from './log.ts'

const source = (file: string, from: number, to = from) =>
  `https://github.com/bambulab/BambuStudio/blob/v02.09.02.65/src/${file}#L${from}${to === from ? '' : `-L${to}`}`
const GUIDE = 'https://wiki.bambulab.com/en/bambu-studio/Calibration'

export interface Field {
  id: string
  label: string
  unit?: string
  /** What the field starts with. */
  value?: string
  /** A choice instead of a number: value and text. */
  options?: [string, string][]
}

/**
 * The value to enter, how it came about (`sum`, for the log) and what the page says about it, or why there is none.
 * Undefined: something is not filled in yet.
 */
export type Outcome = { value: string; sum: string; says: string[] } | { problem: string } | undefined

export interface Test {
  what: Tuned
  title: string
  why: string
  /** The steps; **bold** as in Markdown. */
  how: string[]
  /** What the test was started with. */
  used: Field[]
  /** What the person reads on the print. */
  read: Field[]
  work: (values: Record<string, string>) => Outcome
  sources: { text: string; url: string }[]
}

/** A number without the noise of binary fractions. */
export const tidy = (value: number, digits = 3): string => String(Number(value.toFixed(digits)))
const down = (value: number, step: number) => Math.floor(value / step + 1e-6) * step

/** The numbers of the fields, or undefined while one is empty or no number. */
function numbers(values: Record<string, string>, ids: string[]): number[] | undefined {
  const all = ids.map((id) => (values[id]?.trim() ? Number(values[id]) : Number.NaN))
  return all.every(Number.isFinite) ? all : undefined
}

export const ORDER: Tuned[] = ['nozzle_temperature', 'filament_max_volumetric_speed', 'filament_flow_ratio', 'filament_retraction_length', 'elefant_foot_compensation']
/** Tests most spools do not need. */
export const OPTIONAL: Tuned[] = ['filament_flow_ratio', 'filament_retraction_length', 'elefant_foot_compensation']

/** The tests still to do at a place, in order. A test from before the temperature changed counts as still to do. */
export function missing(log: Log, spool: Spool, place: Place): { what: Tuned; again: boolean }[] {
  const temperature = counting(log, spool.id, 'nozzle_temperature', place)
  return ORDER.flatMap((what) => {
    const done = counting(log, spool.id, what, place)
    const again = done !== undefined && temperature !== undefined && temperature.old !== temperature.new && done.at < temperature.at && what !== 'elefant_foot_compensation'
    return done && !again ? [] : [{ what, again }]
  })
}

const MOST_FLOW = 60
const BELOW = 'No number can be below 0.'

/**
 * Start, end and step of the flow test for a stock limit, in mm³/s: from half of it to two and a half times, about 30 mm
 * high. Good spools go far above Bambu's Generic value: it allows 21 to 22 for filaments whose H3C preset says 12. Not
 * above 60, Filamend's own limit against typing errors (the highest H3C stock value is 40). Not proven by prints.
 */
export function flowTest(limit: number): { start: string; end: string; step: string } {
  const [start, end] = [limit / 2, Math.min(MOST_FLOW, limit * 2.5)]
  const step = (end - start) / 30
  return { start: tidy(start, 2), end: tidy(end, 2), step: tidy(step, step < 0.1 ? 2 : 1) }
}

type Named = Pick<Spool, 'maker' | 'product' | 'preset'>
export const isTpu = ({ preset }: Named): boolean => /TPU/.test(preset)
/**
 * The name for the tuned filament preset. The sliced file check finds the spool by the part before " @". One preset holds
 * Standard and High Flow, but only one nozzle size.
 */
export const tunedName = ({ maker, product }: Named, { nozzle }: Place): string => `${presetName(`${maker} ${product}`)} @tuned ${nozzle}`

/** One of the tests that Bambu Studio has. `now` is the value that counts for a setting: tested, else the one before. */
export function testOf(
  what: Exclude<Tuned, 'elefant_foot_compensation'>,
  spool: Named,
  place: Place,
  now: (what: Tuned) => string | undefined,
): Test {
  const { preset } = spool
  const usual = stockFor(what, preset, place)
  // the test's values are in the preset now, and only this button drops them (UnsavedChangesDialog.cpp:1146)
  const leave = 'File > New Project, then **Discard Modified Value**.'
  const guide = { text: "Bambu's calibration guide", url: GUIDE }

  if (what === 'nozzle_temperature') {
    const range = rangeOf(preset, place.nozzle)
    // the window takes multiples of 5 from 180 to 350
    const start = Math.min(350, down(range?.high ?? 0, 5))
    const end = Math.max(180, -down(-(range?.low ?? 0), 5))
    return {
      what,
      title: 'Temperature',
      why: 'Start here. The other values depend on it.',
      how: [
        `Calibration > Temperature: Filament type Custom, Start temp ${start}, End temp ${end}.`,
        'Find the blocks with few strings and clean edges. Try to break them: the layers must hold.',
        'Several are good? Take a warmer one. Real parts print faster than this tower.',
        `${leave} The other buttons keep the test's settings.`,
      ],
      used: [],
      read: [{ id: 'block', label: 'Number on the best block', unit: '°C' }],
      work: (values) => {
        if (!range) return { problem: 'No range is known for this filament.' }
        const [block] = numbers(values, ['block']) ?? []
        if (block === undefined) return undefined
        if (block < range.low || block > range.high) return { problem: `Outside ${range.low} to ${range.high} °C, the range for this filament.` }
        if (block % 5 !== 0) return { problem: 'The blocks go in steps of 5.' }
        const sum = `The best block was printed at ${tidy(block)} °C`
        return { value: tidy(block), sum, says: [sum] }
      },
      sources: [
        guide,
        { text: 'Bambu Studio source: 5 °C less every 10 mm', url: source('libslic3r/GCode.cpp', 5135, 5138) },
        { text: 'the model with the numbers', url: 'https://github.com/bambulab/BambuStudio/blob/v02.09.02.65/resources/calib/temperature_tower/temperature_tower.stl' },
      ],
    }
  }

  if (what === 'filament_max_volumetric_speed') {
    // every stock preset has a limit; 8 gives about the numbers the window opens with
    const stockLimit = Number(usual ?? 8)
    const { start: from, end: to, step: by } = flowTest(stockLimit)
    return {
      what,
      title: 'Flow limit',
      why: 'How fast this filament can melt. Too high gives weak walls, too low costs time.',
      how: [
        `Calibration > More... > Max flowrate: Start volumetric speed ${from}, End volumetric speed ${to}, step ${by}.`,
        'Find where the wall turns rough, wavy or thin, usually first in the curves. Less shine alone does not count.',
        `Measure up to there from the underside of the print. Bad from the start? Type 0.${Number(to) < MOST_FLOW ? ' Good to the top? Print again with a higher end value.' : ''}`,
        `${leave} Otherwise a limit of 200 can stay in your preset.`,
      ],
      used: [
        { id: 'start', label: 'Start volumetric speed', unit: 'mm³/s', value: from },
        { id: 'step', label: 'Step', unit: 'mm³/s', value: by },
      ],
      read: [{ id: 'height', label: 'Height', unit: 'mm' }],
      work: (values) => {
        const all = numbers(values, ['start', 'step', 'height'])
        if (!all) return undefined
        const [start, step, height] = all as [number, number, number]
        if (start <= 0 || step <= 0) return { problem: 'Start and step must be above 0.' }
        if (height < 0) return { problem: BELOW }
        // bad within the first step: nothing good was seen, so there is no value to give
        if (height < 1) return { problem: `Too fast from the start. Print again, starting at ${tidy(start / 2)}.` }
        const worst = start + height * step
        if (worst > MOST_FLOW) return { problem: `Over ${MOST_FLOW} mm³/s. Check height and step.` }
        const value = tidy(down(worst * 0.9, 0.1), 1)
        // Bambu's guide: 5 to 10 % below the point where it fails
        const sum = `${tidy(start)} + ${tidy(height)} × ${tidy(step)} = ${tidy(worst)} mm³/s, less 10 % = ${value} mm³/s`
        const above = `More than Bambu's ${stockLimit} mm³/s. Go up in small steps, and test a real part for strength.`
        return { value, sum, says: Number(value) > stockLimit ? [sum, above] : [sum] }
      },
      sources: [
        guide,
        { text: 'OrcaSlicer on shine and strength', url: 'https://www.orcaslicer.com/wiki/calibration/volumetric_speed_calib' },
        { text: 'Bambu Studio source: the flow grows by one step per mm', url: source('libslic3r/GCode.cpp', 5139, 5142) },
      ],
    }
  }

  if (what === 'filament_flow_ratio') {
    const tile = (n: number): [string, string] => [String(n), n > 0 ? `+${n}` : String(n).replace('-', '−')]
    return {
      what,
      title: 'Flow ratio',
      why: 'Only for gaps or ridges on top surfaces.',
      how: [
        'Tab Calibration (not the menu) > Flow Rate > Manual Calibration > Complete Calibration. Choose nozzle, plate and your preset, and print.',
        'Choose the smoothest tile without gaps. Judge its middle, with a lamp held low. In doubt, take the higher number.',
        '**Clear the plate before you press Calibrate again.** The second print starts at once.',
        `Choose again. Under Save to Filament Preset, enter "${tunedName(spool, place)}", then press Finish.`,
      ],
      used: [{ id: 'ratio', label: 'Flow ratio before the test', value: now(what) ?? '' }],
      read: [
        { id: 'coarse', label: 'Best tile, first plate', options: [20, 15, 10, 5, 0, -5, -10, -15, -20].map(tile) },
        { id: 'fine', label: 'Best tile, second plate', options: [['', 'not printed'], ...[0, -1, -2, -3, -4, -5, -6, -7, -8, -9].map(tile)] },
      ],
      work: (values) => {
        const all = numbers(values, ['ratio', 'coarse'])
        if (!all) return undefined
        const [ratio, coarse] = all as [number, number]
        const [fine] = numbers(values, ['fine']) ?? []
        const value = ((ratio * (100 + coarse)) / 100) * ((100 + (fine ?? 0)) / 100)
        // the limits of Bambu Studio's own save window
        if (value <= 0 || value >= 2) return { problem: 'A flow ratio is close to 1. Check your numbers.' }
        const sum = `${tidy(ratio)} × ${tidy(1 + coarse / 100)}${fine === undefined ? '' : ` × ${tidy(1 + fine / 100)}`} = ${tidy(value)}`
        return { value: tidy(value), sum, says: [sum] }
      },
      sources: [{ text: "Bambu's guide to flow rate", url: 'https://wiki.bambulab.com/en/software/bambu-studio/calibration_flow_rate' }],
    }
  }

  const most = Math.max(2, Number(usual ?? 0))
  const more = most > 2 ? ` Bambu advises 2 mm at most, but uses ${most} mm for this nozzle.` : ''
  const careful = isTpu(spool) ? ' Careful: with TPU, retraction can clog the nozzle.' : ''
  return {
    what,
    title: 'Retraction',
    why: 'Only if a dry spool still strings at the right temperature.',
    how: [
      `Calibration > Retraction test: Start retraction length 0, End retraction length ${most}, step 0.1.${more}${careful}`,
      'Measure from the underside of the print to where the strings stop. Strings up to the top? Dry the spool and check the nozzle.',
      leave,
    ],
    used: [
      { id: 'start', label: 'Start retraction length', unit: 'mm', value: '0' },
      { id: 'step', label: 'Step', unit: 'mm', value: '0.1' },
    ],
    read: [{ id: 'height', label: 'Height', unit: 'mm' }],
    work: (values) => {
      const all = numbers(values, ['start', 'step', 'height'])
      if (!all) return undefined
      const [start, step, height] = all as [number, number, number]
      if (step <= 0) return { problem: 'The step must be above 0.' }
      if (start < 0 || height < 0) return { problem: BELOW }
      const steps = Math.max(0, down(height - 0.4, 1))
      const value = start + steps * step
      const sum = `${tidy(start)} + ${steps} × ${tidy(step)} = ${tidy(value)} mm`
      if (value > most + 1e-6) return { problem: `${tidy(value)} mm is too much. Dry the spool and check the nozzle.` }
      if (value < 0.2) return { value: '0.2', sum: `${sum}, so 0.2 mm`, says: ['No strings from the start. Bambu then advises 0.2 to 0.4 mm.'] }
      return { value: tidy(value), sum, says: [sum] }
    },
    sources: [
      guide,
      { text: 'Bambu on strings', url: 'https://wiki.bambulab.com/en/filament-acc/filament/print-quality/stringing-oozing' },
      { text: 'Bambu Studio source: one step more every mm, from 0.4 mm on', url: source('libslic3r/GCode.cpp', 5147, 5154) },
    ],
  }
}

/** Whether a filament prints on a plate at all, by Bambu's preset. */
export const allowed = (preset: string, place: Place): boolean => bedFor(preset, place) !== '0'

export const STUDIO = stock.source.version
