import { stockValue } from '../data/index.ts'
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
    const outside = ['nozzle_temperature_initial_layer', 'nozzle_temperature'].flatMap((key) =>
      own(key)
        .filter((value) => (low && Number(value) < low) || (high && Number(value) > high))
        .slice(0, 1)
        .map((value) => ({ key, value })),
    )
    if (outside.length === 0) {
      if (!mine) return []
      const [least, most] = [stockValue(bambu, 'nozzle_temperature_range_low'), stockValue(bambu, 'nozzle_temperature_range_high')]
      const off = set.some((value) => Number(value) < Number(least) || Number(value) > Number(most))
      return skip(
        `The maker's range for "${filament.preset}" is not known. The nozzle is set to ${[...new Set(set)].join(' and ')} °C.` +
          (bambu ? ` Bambu's range for "${filament.parent}" is ${least} to ${most} °C.${off ? ' Compare with the label on the spool before you print.' : ''}` : ''),
      )
    }
    const cold = Number(outside.at(-1)!.value) < low
    const whole = outside.length === 2 || outside[0]!.key === 'nozzle_temperature'
    return [
      {
        rule: 'temperature' as const,
        weight: 80,
        title: `${label(filament)} prints too ${cold ? 'cold' : 'hot'}`,
        where: whole ? 'Whole print' : 'Layer 1',
        evidence: `The nozzle is set to ${[...new Set(outside.map((o) => o.value))].join(' and ')} °C. The range is ${low} to ${high} °C.`,
        fixes: outside.map(({ key, value }) => fix(key, value, `Set it between ${low} and ${high} °C.`)),
        why: cold
          ? 'Plastic that is too cold melts badly: layers hold less well and the nozzle can clog.'
          : 'Plastic that is too hot runs and strings, and it can break down in the nozzle.',
        source: maker
          ? makerSource(maker)
          : trusted
            ? { text: `Bambu's range for this filament (${stock.source.app} ${stock.source.version})`, url: stock.source.url }
            : { text: 'The range saved in the preset itself, as "Recommended nozzle temperature"', url: null },
      },
    ]
  })
