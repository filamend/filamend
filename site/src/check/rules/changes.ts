import { type Stock, stockValue } from '../data/index.ts'
import { settings, shown } from '../data/settings.ts'
import { changedKeys, filamentValues, processValue, type Sliced } from '../read/index.ts'
import { stockFilament, stockProcess } from './known.ts'

export interface Change {
  /** "Print", or the filament. */
  of: string
  name: string
  menu: string
  now: string
  /** Null when Bambu Studio marks the setting as changed but its stock value is not in the data. */
  stock: string | null
}

const equal = (a: string, b: string) => a === b || (a !== '' && b !== '' && Number(a) === Number(b))

/** What differs from Bambu's stock presets: compared here, plus what Bambu Studio itself lists as changed. */
export function changes(sliced: Sliced, stock: Stock): Change[] {
  const { config } = sliced
  const out: Change[] = []
  const seen = new Set<string>()
  const add = (of: string, key: string, now: string, known: string | null) => {
    seen.add(key)
    if (known !== null && equal(now, known)) return
    const setting = settings[key]
    out.push({ of, name: setting?.name ?? key, menu: setting?.menu ?? '', now: shown(key, now), stock: known === null ? null : shown(key, known) })
  }
  const variant = sliced.filaments[0]?.variants[0]
  const process = stockProcess(stock, sliced)
  for (const key of Object.keys(process?.values ?? {})) {
    const now = processValue(config, key, variant)
    if (now !== undefined) add('Print', key, now, stockValue(process, key, variant)!)
  }
  for (const filament of sliced.filaments) {
    const known = stockFilament(stock, filament)
    for (const key of Object.keys(known?.values ?? {})) {
      const now = filamentValues(config, key, filament.number)[0]
      if (now !== undefined) add(`Filament ${filament.number}`, key, now, stockValue(known, key, filament.variants[0])!)
    }
  }
  for (const key of changedKeys(config)) {
    if (!seen.has(key) && config[key] !== undefined) add('File', key, config[key], null)
  }
  return out
}
