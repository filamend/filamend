import { type Stock, type StockPreset, stockValue } from '../data/index.ts'
import { settings, shown } from '../data/settings.ts'
import { changedKeys, processValue, type Sliced, variantValue } from '../read/index.ts'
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

/** Whether the stock values of every preset in the file are known. */
export const compared = (sliced: Sliced, stock: Stock): boolean =>
  stockProcess(stock, sliced) !== undefined && sliced.filaments.every((f) => stockFilament(stock, f))

/** What differs from Bambu's stock presets: compared here, plus what Bambu Studio itself lists as changed. */
export function changes(sliced: Sliced, stock: Stock): Change[] {
  const { config } = sliced
  const out: Change[] = []
  const seen = new Set<string>()
  /** Compares a setting on every hotend type it is printed with. */
  const compare = (of: string, key: string, known: StockPreset, variants: string[], value: (variant: string) => string | undefined) => {
    const rows = variants.flatMap((variant) => {
      const now = value(variant)
      return now === undefined ? [] : [{ variant, now, stock: stockValue(known, key, variant)! }]
    })
    if (rows.length > 0) seen.add(key)
    const alike = rows.every((row) => row.now === rows[0]!.now && row.stock === rows[0]!.stock)
    for (const row of alike ? rows.slice(0, 1) : rows) {
      if (equal(row.now, row.stock)) continue
      const { name, menu } = settings[key] ?? { name: key, menu: '' }
      out.push({ of, name: alike ? name : `${name} (${row.variant.replace('Direct Drive ', '')})`, menu, now: shown(key, row.now), stock: shown(key, row.stock) })
    }
  }
  const process = stockProcess(stock, sliced)
  const used = [...new Set(sliced.filaments.flatMap((f) => f.variants))]
  for (const key of Object.keys(process?.values ?? {})) {
    compare('Print', key, process!, used, (variant) => processValue(config, key, variant))
  }
  for (const filament of sliced.filaments) {
    const known = stockFilament(stock, filament)
    for (const key of Object.keys(known?.values ?? {})) {
      compare(`Filament ${filament.number}`, key, known!, filament.variants, (variant) => variantValue(config, key, filament.number, variant))
    }
  }
  for (const key of changedKeys(config)) {
    const now = config[key]
    if (seen.has(key) || now === undefined) continue
    out.push({ of: 'File', name: settings[key]?.name ?? key, menu: settings[key]?.menu ?? '', now: shown(key, now), stock: null })
  }
  return out
}
