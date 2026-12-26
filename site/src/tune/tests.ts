// The tests of Bambu Studio 2.9.2, in the order that makes sense: each one builds on the values before it. Menu names,
// defaults and formulas are read in its source; nobody has run them on an H3C for this page yet.
import { stock } from '../check/data/index.ts'
import { bedFor, hotend, rangeOf, stockFor } from './data.ts'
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

/** The value to enter and how it came about, or why there is none. Undefined: something is not filled in yet. */
export type Outcome = { value: string; sum: string; note?: string } | { problem: string } | undefined

export interface Test {
  what: Tuned
  title: string
  why: string
  how: string[]
  look: string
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
export const OPTIONAL: Tuned[] = ['filament_retraction_length', 'elefant_foot_compensation']

/** The tests still to do at a place, in order. A test from before the temperature changed counts as still to do. */
export function missing(log: Log, spool: Spool, place: Place): { what: Tuned; again: boolean }[] {
  const temperature = counting(log, spool.id, 'nozzle_temperature', place)
  return ORDER.flatMap((what) => {
    const done = counting(log, spool.id, what, place)
    const again = done !== undefined && temperature !== undefined && temperature.old !== temperature.new && done.at < temperature.at && what !== 'elefant_foot_compensation'
    return done && !again ? [] : [{ what, again }]
  })
}

/** One of the tests that Bambu Studio has. `now` is the value that counts for a setting: tested, else stock. */
export function testOf(what: Exclude<Tuned, 'elefant_foot_compensation'>, preset: string, place: Place, now: (what: Tuned) => string | undefined): Test {
  const usual = stockFor(what, preset, place)
  const prepare = [
    'Open the menu Calibration. It is only there when Developer Mode is ticked in Preferences.',
    `In Prepare, choose the H3C with the ${place.nozzle} mm nozzle, ${hotend(place.variant)} flow, your plate, and the preset you print this spool with.`,
  ]
  const leave = 'The test changes your presets. Do not save them when Bambu Studio asks, and open a new project afterwards.'
  const guide = { text: "Bambu's guide to these tests", url: GUIDE }

  if (what === 'nozzle_temperature') {
    const range = rangeOf(preset, place.nozzle)
    // the window takes multiples of 5 from 180 to 350
    const start = Math.min(350, down(range?.high ?? 0, 5))
    const end = Math.max(180, -down(-(range?.low ?? 0), 5))
    return {
      what,
      title: 'Temperature',
      why: 'First, because flow, strings and strength all depend on it.',
      how: [...prepare, `Calibration > Temperature. Filament type Custom, Start temp ${start}, End temp ${end}. That is the range of ${range?.of ?? 'the maker'}.`, 'Slice and print the tower.', leave],
      look: 'Find the cleanest block: few strings, sharp edges. Then try to break it there, the layers must hold. Count the blocks from the plate up.',
      used: [{ id: 'start', label: 'Start temp', unit: '°C', value: String(start) }],
      read: [{ id: 'block', label: 'Best block, counted from the plate' }],
      work: (values) => {
        if (!range) return { problem: 'No range is known for this filament, so the page gives no temperature.' }
        const [from] = numbers(values, ['start']) ?? []
        if (from === undefined) return undefined
        if (from > range.high) return { problem: `${tidy(from)} °C is above the highest temperature of ${range.of}, ${range.high} °C.` }
        const [block] = numbers(values, ['block']) ?? []
        if (block === undefined) return undefined
        if (!Number.isInteger(block) || block < 1) return { problem: 'Count whole blocks, the one on the plate is 1.' }
        const value = from - (block - 1) * 5
        if (value < range.low) return { problem: `Block ${block} was printed at ${tidy(value)} °C, below the lowest temperature of ${range.of}, ${range.low} °C.` }
        return { value: tidy(value), sum: `${tidy(from)} − ${block - 1} × 5 = ${tidy(value)} °C` }
      },
      sources: [guide, { text: 'Bambu Studio source: 5 °C less every 10 mm', url: source('libslic3r/GCode.cpp', 5135, 5138) }],
    }
  }

  if (what === 'filament_max_volumetric_speed') {
    const above = Number(usual ?? 0)
    return {
      what,
      title: 'Flow limit',
      why: 'How much plastic the hotend can melt per second. Too high makes weak, rough walls. Too low only costs time.',
      how: [
        ...prepare,
        `Calibration > More... > Max flowrate. Start volumetric speed 5, End volumetric speed ${above < 20 ? 20 : `above ${above}`}, step 0.5.`,
        'Slice and print the wall.',
        leave,
      ],
      look: 'Go up the wall to where it first turns rough, thin or dull. Measure the height from the plate to there. If it is good to the top, print again with a higher end value.',
      used: [
        { id: 'start', label: 'Start volumetric speed', unit: 'mm³/s', value: '5' },
        { id: 'step', label: 'Step', unit: 'mm³/s', value: '0.5' },
      ],
      read: [{ id: 'height', label: 'Height where it gets worse', unit: 'mm' }],
      work: (values) => {
        const all = numbers(values, ['start', 'step', 'height'])
        if (!all) return undefined
        const [start, step, height] = all as [number, number, number]
        if (start <= 0 || step <= 0 || height <= 0) return { problem: 'All three numbers must be above 0.' }
        const worst = start + height * step
        if (worst > 60) return { problem: `That would be ${tidy(worst)} mm³/s. Bambu Studio takes at most 60 as a result: check height and step.` }
        const value = tidy(down(worst * 0.9, 0.1), 1)
        return { value, sum: `${tidy(start)} + ${tidy(height)} × ${tidy(step)} = ${tidy(worst)} mm³/s, less 10 % = ${value} mm³/s`, note: 'Bambu advises to stay 5 to 10 % below the point where it fails.' }
      },
      sources: [guide, { text: 'Bambu Studio source: the flow grows by one step per mm', url: source('libslic3r/GCode.cpp', 5139, 5142) }],
    }
  }

  if (what === 'filament_flow_ratio') {
    const tile = (n: number): [string, string] => [String(n), n > 0 ? `+${n}` : String(n).replace('-', '−')]
    return {
      what,
      title: 'Flow ratio',
      why: 'Closes gaps on top surfaces and takes away ridges. It needs the right temperature first.',
      how: [
        'Open the tab Calibration, Flow Rate, and choose Manual Calibration, then Complete Calibration.',
        `Choose the ${place.nozzle} mm nozzle, ${hotend(place.variant)}, your plate and the preset you print this spool with.`,
        'Print the first plate and choose its best tile. Bambu Studio then prints a second, finer one.',
        'At the end it offers to save the result to a filament preset. Say yes, under a new name.',
      ],
      look: 'Put a lamp low beside the plate and feel with a fingertip. The best tile is smooth, without gaps and without ridges.',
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
        if (value <= 0 || value >= 2) return { problem: 'A flow ratio is between 0 and 2, usually close to 1.' }
        return { value: tidy(value), sum: `${tidy(ratio)} × ${tidy(1 + coarse / 100)}${fine === undefined ? '' : ` × ${tidy(1 + fine / 100)}`} = ${tidy(value)}` }
      },
      sources: [
        { text: "Bambu's guide to flow rate calibration", url: 'https://wiki.bambulab.com/en/software/bambu-studio/calibration_flow_rate' },
        { text: 'Bambu Studio source: the sum', url: source('slic3r/GUI/CalibrationWizardSavePage.cpp', 1807) },
      ],
    }
  }

  const most = Math.max(2, Number(usual ?? 0))
  return {
    what,
    title: 'Retraction',
    why: 'Only if it still strings with a dry spool and the right temperature.',
    how: [...prepare, `Calibration > Retraction test. Start retraction length 0, End retraction length ${most}, step 0.1.`, 'Slice and print the two towers.', leave],
    look: 'Go up to the first height without strings and measure it from the plate. The shortest length that prints clean is the best one.',
    used: [
      { id: 'start', label: 'Start retraction length', unit: 'mm', value: '0' },
      { id: 'step', label: 'Step', unit: 'mm', value: '0.1' },
    ],
    read: [{ id: 'height', label: 'Height where the strings end', unit: 'mm' }],
    work: (values) => {
      const all = numbers(values, ['start', 'step', 'height'])
      if (!all) return undefined
      const [start, step, height] = all as [number, number, number]
      if (start < 0 || step <= 0 || height < 0) return { problem: 'The step must be above 0, the other numbers not below 0.' }
      const steps = Math.max(0, down(height - 0.4, 1))
      const value = start + steps * step
      const sum = `${tidy(start)} + ${steps} × ${tidy(step)} = ${tidy(value)} mm`
      if (value > most + 1e-6) return { problem: `${sum}. More than ${most} mm is not a cure for strings: dry the spool and check the nozzle.` }
      if (value < 0.2) return { value: '0.2', sum: `${sum}, so 0.2 mm`, note: 'Clean from the start: Bambu then advises 0.2 to 0.4 mm.' }
      return { value: tidy(value), sum }
    },
    sources: [
      guide,
      { text: 'Bambu on strings: not more than 2 mm', url: 'https://wiki.bambulab.com/en/filament-acc/filament/print-quality/stringing-oozing' },
      { text: 'Bambu Studio source: one step more every mm, from 0.4 mm on', url: source('libslic3r/GCode.cpp', 5147, 5154) },
    ],
  }
}

/** Whether a filament prints on a plate at all, by Bambu's preset. */
export const allowed = (preset: string, place: Place): boolean => bedFor(preset, place) !== '0'

export const STUDIO = stock.source.version
