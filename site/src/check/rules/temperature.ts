import { stockValue } from '../data/index.ts'
import { plateName } from '../data/settings.ts'
import { filamentValues } from '../read/index.ts'
import { fix, isOwn, label, makerOf, makerSource, stockFilament } from './known.ts'
import type { Outcome, Rule } from './types.ts'

/** A nozzle temperature outside the range of the maker, else of Bambu's preset, else of the preset in the file. */
export const temperature: Rule = (sliced, stock) =>
  sliced.filaments.flatMap((filament): Outcome[] => {
    const skip = (because: string) => [{ topic: 'temperature' as const, filament: filament.number, because }]
    const own = (key: string) => filamentValues(sliced.config, key, filament.number)
    const maker = makerOf(stock, filament)
    const bambu = stockFilament(stock, filament)
    const mine = isOwn(stock, filament)
    // a preset of your own based on Generic keeps its own range: Bambu knows nothing about that filament
    const trusted = mine ? undefined : bambu
    const bound = (key: string) => Number(stockValue(trusted, key) ?? own(key)[0] ?? 0)
    const [low, high] = maker?.nozzle ?? [bound('nozzle_temperature_range_low'), bound('nozzle_temperature_range_high')]
    const set = [...own('nozzle_temperature_initial_layer'), ...own('nozzle_temperature')]
    if (set.length === 0) return skip('The file does not hold the nozzle temperature.')
    if (!mine && (!low || !high)) return skip(`The range for "${filament.preset}" is not known.`)
    const beyond = (low: number, high: number) =>
      ['nozzle_temperature_initial_layer', 'nozzle_temperature'].flatMap((key) =>
        own(key)
          .filter((value) => (low && Number(value) < low) || (high && Number(value) > high))
          .slice(0, 1)
          .map((value) => ({ key, value })),
      )
    const where = (found: { key: string }[]) => (found.some((o) => o.key === 'nozzle_temperature') ? 'Whole print' : 'Layer 1')
    const list = (values: string[]) => [...new Set(values)].join(' and ')
    const solves = (key: string, value: string, least: number, change: string) => ({
      ...fix(key, value, change),
      problem: Number(value) < least ? ('nozzle-cold' as const) : ('nozzle-hot' as const),
    })
    const why = (cold: boolean) =>
      cold
        ? 'Plastic that is too cold melts badly: layers hold less well and the nozzle can clog.'
        : 'Plastic that is too hot runs and strings, and it can break down in the nozzle.'

    if (mine && bambu) {
      const [least, most] = [stockValue(bambu, 'nozzle_temperature_range_low'), stockValue(bambu, 'nozzle_temperature_range_high')]
      const off = beyond(Number(least), Number(most))
      if (off.length > 0) {
        const cold = Number(off.at(-1)!.value) < Number(least)
        // Bambu gives no range for the bed, only a value per plate: named here, judged nowhere
        const plate = plateName(sliced.config.curr_bed_type ?? '')
        const bed = stock.plateKeys[plate] ?? ''
        const [now, usual] = [own(bed)[0], stockValue(bambu, bed)]
        return [
          {
            rule: 'temperature' as const,
            weight: 80,
            title: `${label(filament)} is set ${cold ? 'colder' : 'hotter'} than Bambu's range`,
            where: where(off),
            evidence:
              `The nozzle is set to ${list(off.map((o) => o.value))} °C. Bambu's range for "${filament.parent}", which this preset is based on, is ${least} to ${most} °C. The maker's range is not known.` +
              (now !== undefined && usual !== undefined && now !== usual ? ` The bed is set to ${now} °C on the ${plate}, where Bambu's stock value is ${usual} °C.` : ''),
            fixes: off.map(({ key, value }) => solves(key, value, Number(least), 'Compare it with the range on the spool, and set it inside that range.')),
            why: why(cold),
            source: { text: `Bambu's range for "${filament.parent}" (${stock.source.app} ${stock.source.version})`, url: stock.source.url },
          },
        ]
      }
    }
    const outside = beyond(low, high)
    if (outside.length === 0) {
      if (!mine) return []
      return skip(
        `The maker's range for "${filament.preset}" is not known. The nozzle is set to ${list(set)} °C.` +
          (bambu ? ` That is inside Bambu's range for "${filament.parent}".` : ''),
      )
    }
    const cold = Number(outside.at(-1)!.value) < low
    return [
      {
        rule: 'temperature' as const,
        weight: 80,
        title: `${label(filament)} prints too ${cold ? 'cold' : 'hot'}`,
        where: where(outside),
        evidence: `The nozzle is set to ${list(outside.map((o) => o.value))} °C. The range is ${low} to ${high} °C.`,
        fixes: outside.map(({ key, value }) => solves(key, value, low, `Set it between ${low} and ${high} °C.`)),
        why: why(cold),
        source: maker
          ? makerSource(maker)
          : trusted
            ? { text: `Bambu's range for this filament (${stock.source.app} ${stock.source.version})`, url: stock.source.url }
            : { text: 'The range saved in the preset itself, as "Recommended nozzle temperature"', url: null },
      },
    ]
  })
