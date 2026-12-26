import { stockValue } from '../data/index.ts'
import { filamentValues } from '../read/index.ts'
import { fix, label, makerOf, makerSource, stockFilament } from './known.ts'
import type { Rule } from './types.ts'

/** A nozzle temperature outside the range of the maker, else of Bambu's preset, else of the preset in the file. */
export const temperature: Rule = (sliced, stock) =>
  sliced.filaments.flatMap((filament) => {
    const own = (key: string) => filamentValues(sliced.config, key, filament.number)
    const maker = makerOf(stock, filament)
    const bambu = stockFilament(stock, filament)
    // a preset of your own based on Generic keeps its own range: Bambu knows nothing about that filament
    const trusted = filament.parent && !maker ? undefined : bambu
    const bound = (key: string) => Number(stockValue(trusted, key) ?? own(key)[0] ?? 0)
    const [low, high] = maker?.nozzle ?? [bound('nozzle_temperature_range_low'), bound('nozzle_temperature_range_high')]
    if (!low || !high) return []
    const outside = ['nozzle_temperature_initial_layer', 'nozzle_temperature'].flatMap((key) =>
      own(key)
        .filter((value) => Number(value) < low || Number(value) > high)
        .slice(0, 1)
        .map((value) => ({ key, value })),
    )
    if (outside.length === 0) return []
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
