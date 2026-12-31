import { settings, plateName, shown } from '../check/data/settings.ts'
import { type Config, type Filament, processValue, type Sliced, variantValue } from '../check/read/index.ts'
import { stock } from '../check/data/index.ts'
import { printerOf } from '../check/rules/known.ts'
import { hotend, presetName } from './data.ts'
import { counting, type Log, type Place, type Spool, TUNED, type Tuned } from './log.ts'

export interface Match {
  /** The filament's number in the file. */
  filament: number
  spool: Spool
  tested: number
  different: { name: string; menu: string; file: string; tested: string }[]
}

/** The preset's name without printer and nozzle, as "maker product". */
const plain = (preset: string) => presetName(preset.split(' @')[0]!.replace(/ \d\.\d nozzle$/, '')).toLowerCase()

const spoolsOf = (log: Log, filament: Filament) =>
  log.spools.filter((spool) => plain(filament.preset) === presetName(`${spool.maker} ${spool.product}`).toLowerCase())

const placeOf = (config: Config, variant: string): Place => ({
  variant,
  nozzle: config.nozzle_diameter?.split(',')[0] ?? '',
  plate: plateName(config.curr_bed_type ?? ''),
  layer: String(Number(config.layer_height)),
})

/** Whether the log holds `value` as the tested one for a spool of this filament's preset. */
export const isTested = ({ config }: Sliced, log: Log, filament: Filament, what: Tuned, value: string): boolean =>
  filament.variants.some((variant) =>
    spoolsOf(log, filament).some((spool) => {
      const tested = counting(log, spool.id, what, placeOf(config, variant))?.new
      return !!tested && Number(tested) === Number(value)
    }),
  )

/** The filaments of a sliced file that have a spool in the log by their preset's name, and where file and log differ. */
export function match(sliced: Sliced, log: Log): Match[] {
  // the results are from the H3C
  if (!stock.printers.includes(printerOf(sliced, stock))) return []
  const { config, filaments } = sliced
  return filaments.flatMap((filament) =>
    spoolsOf(log, filament)
      .flatMap((spool) => {
        const out: Match = { filament: filament.number, spool, tested: 0, different: [] }
        for (const variant of filament.variants) {
          const place = placeOf(config, variant)
          for (const what of Object.keys(TUNED) as Tuned[]) {
            const tested = counting(log, spool.id, what, place)?.new
            const file = what === 'elefant_foot_compensation' ? processValue(config, what, variant) : variantValue(config, what, filament.number, variant)
            // "nil", the printer's own retraction, is no number to compare
            if (!tested || file === undefined || Number.isNaN(Number(file))) continue
            out.tested++
            if (Number(tested) === Number(file)) continue
            const { name, menu } = settings[what]!
            out.different.push({ name: filament.variants.length > 1 ? `${name} (${hotend(variant)})` : name, menu, file: shown(what, file), tested: shown(what, tested) })
          }
        }
        return out.tested > 0 ? [out] : []
      }),
  )
}
