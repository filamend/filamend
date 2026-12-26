import type { Maker, Stock, StockPreset } from '../data/index.ts'
import { settings, shown } from '../data/settings.ts'
import { type Filament, type Layer, type Sliced, texts } from '../read/index.ts'
import type { Fix } from './types.ts'

/** The tagged source a rule cites. */
export const studioSource = (file: string, line: number) =>
  `https://github.com/bambulab/BambuStudio/blob/v02.09.02.65/src/libslic3r/${file}#L${line}`

export const printerOf = (sliced: Sliced): string => sliced.config.printer_settings_id ?? ''

/** The maker behind a preset of this repository, by the preset's name ("<name>" or "<name> 0.2 nozzle"). */
export function makerOf(stock: Stock, filament: Filament): Maker | undefined {
  const name = Object.keys(stock.makers).find((n) => filament.preset === n || filament.preset.startsWith(`${n} `))
  return name === undefined ? undefined : stock.makers[name]
}

/** The stock preset a filament is printed with or based on. */
export const stockFilament = (stock: Stock, filament: Filament): StockPreset | undefined =>
  stock.filament[filament.preset] ??
  stock.filament[filament.parent] ??
  stock.filament[Object.values(makerOf(stock, filament)?.parents ?? {}).at(-1) ?? '']

/** The stock print preset the plate is sliced with or based on. */
export const stockProcess = (stock: Stock, { config }: Sliced): StockPreset | undefined =>
  stock.process[config.print_settings_id ?? ''] ?? stock.process[texts(config.inherits_group)[0] ?? '']

export const makerSource = (maker: Maker) => ({
  text: `${maker.source}${maker.read ? `. Read on ${maker.read}` : '. The day it was read is not recorded'}`,
  url: maker.url,
})

export const label = (filament: Filament): string => `Filament ${filament.number} (${filament.preset})`

export const fix = (key: string, now: string, change: string): Fix => ({
  name: settings[key]!.name,
  menu: settings[key]!.menu,
  now: shown(key, now),
  change,
})

export const mm = (value: number): string => `${Number(value.toFixed(2))} mm`
export const speed = (value: number): string => `${Math.round(value)} mm/s`

/** "Layers 4 to 26, 0.8 mm to 5.2 mm high". */
export function layerRange(layers: Layer[], first: number, last: number): string {
  const z = (n: number) => mm(layers[n - 1]!.z)
  return first === last ? `Layer ${first}, ${z(first)} high` : `Layers ${first} to ${last}, ${z(first)} to ${z(last)} high`
}
