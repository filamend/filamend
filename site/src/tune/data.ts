import { type StockPreset, stock, stockValue } from '../check/data/index.ts'
import { makerSource } from '../check/rules/known.ts'
import type { Place, Tuned } from './log.ts'

export const STANDARD = 'Direct Drive Standard'
export const HIGH_FLOW = 'Direct Drive High Flow'
export const hotend = (variant: string): string => variant.replace('Direct Drive ', '')
/** The spool's name as Bambu Studio can save it: its window refuses these characters (SavePresetDialog.cpp:192). */
export const presetName = (name: string): string => name.replace(/[<>[\]:/\\|?*"]/g, '-')

const printer = (nozzle: string) => `Bambu Lab H3C ${nozzle} nozzle`
/** "Generic PLA" of "Generic PLA @BBL H3C 0.2 nozzle". */
const family = (preset: string) => preset.split(' @')[0]!

export const nozzles = stock.printers.map((name) => / (\S+) nozzle$/.exec(name)![1]!)
export const plates = Object.keys(stock.plateKeys).filter((name) => !stock.unsupportedPlates.includes(name))
/** The filaments this repository has a preset for. */
export const makers = Object.keys(stock.makers)
/** Bambu's stock presets for a Standard or High Flow hotend, without printer and nozzle. */
const families = [...new Set(Object.entries(stock.filament).flatMap(([name, { variants }]) => (variants.includes(STANDARD) ? [family(name)] : [])))]
export const bambu = families.filter((name) => name.startsWith('Bambu '))
export const generic = families.filter((name) => name.startsWith('Generic '))

/** Bambu's stock preset behind a filament for one nozzle size; none when Bambu has none. */
export function stockOf(preset: string, nozzle: string): StockPreset | undefined {
  const maker = stock.makers[preset]
  if (maker) return stock.filament[maker.parents[nozzle] ?? '']
  return Object.entries(stock.filament).find(
    ([name, { printers, variants }]) => family(name) === preset && printers.includes(printer(nozzle)) && variants.includes(STANDARD),
  )?.[1]
}

const processes = (nozzle: string) => Object.entries(stock.process).filter(([, { printers }]) => printers.includes(printer(nozzle)))
/** The layer heights of Bambu's print presets for a nozzle. */
export const layers = (nozzle: string): string[] => [...new Set(processes(nozzle).map(([, { values }]) => String(values.layer_height)))]
/** The one of Bambu's Standard print preset. */
export const usualLayer = (nozzle: string): string => String(Number(nozzle) / 2)

/** Bambu's stock value of a setting that the tests find. */
export function stockFor(what: Tuned, preset: string, place: Place): string | undefined {
  if (what === 'elefant_foot_compensation') {
    return stockValue(processes(place.nozzle).find(([, { values }]) => values.layer_height === place.layer)?.[1], what, place.variant)
  }
  const value = stockValue(stockOf(preset, place.nozzle), what, place.variant)
  return value === 'nil' ? stock.retraction[printer(place.nozzle)] : value
}

/** The value people print with before any test: this repository's preset sets its own temperature, the rest is stock. */
export const before = (what: Tuned, preset: string, place: Place): string | undefined =>
  (what === 'nozzle_temperature' ? stock.makers[preset]?.temperature : undefined) ?? stockFor(what, preset, place)

/** The bed temperature after the first layer; "0" where Bambu does not allow the plate. */
export const bedFor = (preset: string, place: Place): string | undefined => {
  const key = stock.plateKeys[place.plate] ?? ''
  const own = stock.makers[preset]?.plates[key]
  return own === undefined ? stockValue(stockOf(preset, place.nozzle), key, place.variant) : String(own)
}

export interface Range {
  low: number
  high: number
  /** The maker's own bed range; Bambu gives none. */
  bed?: [number, number]
  /** Whose range it is. For a filament without a maker's data sheet, a database is all there is. */
  of: 'maker' | 'database' | 'Bambu'
  source: { text: string; url: string | null }
}

/** The nozzle temperatures nobody should leave: the maker's or a database's, else Bambu's for this kind of filament. */
export function rangeOf(preset: string, nozzle: string): Range | undefined {
  const maker = stock.makers[preset]
  if (maker) {
    // "SUNLU data sheet for ..." under "SUNLU PLA+ 2.0 HQ"
    const of = maker.source.startsWith(preset.split(' ')[0]!) ? 'maker' : 'database'
    return { low: maker.nozzle[0], high: maker.nozzle[1], bed: maker.bed, of, source: makerSource(maker) }
  }
  const known = stockOf(preset, nozzle)
  const [low, high] = [stockValue(known, 'nozzle_temperature_range_low'), stockValue(known, 'nozzle_temperature_range_high')]
  if (!low || !high) return undefined
  return { low: Number(low), high: Number(high), of: 'Bambu', source: { text: "Bambu's range for this material", url: stock.source.url } }
}
