import { stockValue } from '../data/index.ts'
import { plateName, settings } from '../data/settings.ts'
import { filamentValues } from '../read/index.ts'
import { fix, label, makerOf, makerSource, printerOf, stockFilament, studioSource } from './known.ts'
import type { Finding, Rule } from './types.ts'

/** A plate the printer or the filament is not made for, or a bed temperature outside the known range. */
export const plate: Rule = (sliced, stock) => {
  const stored = sliced.config.curr_bed_type ?? ''
  const name = plateName(stored)
  const key = stock.plateKeys[name]
  if (!key) return []
  const known = stock.printers.includes(printerOf(sliced))
  const offered = Object.keys(stock.plateKeys).filter((p) => !stock.unsupportedPlates.includes(p))
  if (known && !offered.includes(name)) {
    return [
      {
        rule: 'plate',
        weight: 95,
        title: `The ${name} is not a plate for this printer`,
        where: 'Whole print, from layer 1',
        evidence: `The file is sliced for "${name}". Bambu lists it as not supported on this printer.`,
        fixes: [{ ...settings.curr_bed_type!, now: name, change: `Choose the plate that is on the printer: ${offered.join(', ')}.` }],
        why: 'The plate sets the bed temperature. With the wrong one the part may not stick, or stick too well.',
        source: { text: `Bambu's printer profile (${stock.source.app} ${stock.source.version})`, url: stock.source.url },
      },
    ]
  }
  return sliced.filaments.flatMap((filament): Finding[] => {
    const values = ['_initial_layer', ''].flatMap((layer) =>
      filamentValues(sliced.config, `${key}${layer}`, filament.number).slice(0, 1).map((value) => ({ key: `${key}${layer}`, value })),
    )
    if (values.some((v) => Number(v.value) === 0)) {
      return [
        {
          rule: 'plate',
          weight: 95,
          title: `${label(filament)} is not made for the ${name}`,
          where: 'Whole print, from layer 1',
          evidence: `The bed temperature for the ${name} is 0 °C in this preset. That means: do not use it on this plate.`,
          fixes: [{ ...settings.curr_bed_type!, now: name, change: 'Choose a plate the filament has a bed temperature for, and put it on the printer.' }],
          why: 'The part may not stick to this plate, or not come off again.',
          source: {
            text: 'Bambu Studio: "Value 0 means the filament does not support to print on" this plate (PrintConfig.cpp)',
            url: studioSource('PrintConfig.cpp', 2009),
          },
        },
      ]
    }
    const maker = makerOf(stock, filament)
    const bambu = stockFilament(stock, filament)
    if (filament.parent && !maker) return [] // your own preset: no range known
    const all = Object.values(stock.plateKeys).map((k) => Number(stockValue(bambu, k) ?? 0)).filter((v) => v > 0)
    if (!maker && all.length === 0) return [] // another printer's preset
    const [low, high] = maker?.bed ?? [Math.min(...all), Math.max(...all)]
    // a value the stock preset or this repository sets for the plate is meant that way
    const meant = (k: string, value: string) => [stockValue(bambu, k), maker?.plates[k]?.toString()].includes(value)
    const outside = values.filter(({ key: k, value }) => (Number(value) < low || Number(value) > high) && !meant(k, value))
    if (outside.length === 0) return []
    const cold = Number(outside[0]!.value) < low
    return [
      {
        rule: 'plate',
        weight: 70,
        title: `The bed is too ${cold ? 'cold' : 'hot'} for ${label(filament)}`,
        where: outside.length === 2 || outside[0]!.key === key ? 'Whole print' : 'Layer 1',
        evidence:
          `The bed is set to ${[...new Set(outside.map((o) => o.value))].join(' and ')} °C on the ${name}. ` +
          (maker ? `The maker says ${low} to ${high} °C.` : `Bambu uses ${low === high ? low : `${low} to ${high}`} °C for this filament, depending on the plate.`),
        fixes: outside.map(({ key: k, value }) => fix(k, value, low === high ? `Set it to ${low} °C.` : `Set it between ${low} and ${high} °C.`)),
        why: cold
          ? 'On a bed that is too cold the first layer does not stick and corners lift.'
          : 'On a bed that is too hot the lowest layers stay soft: the foot gets wide and the part is hard to remove.',
        source: maker
          ? makerSource(maker)
          : { text: `Bambu's values for this filament on all plates (${stock.source.app} ${stock.source.version})`, url: stock.source.url },
      },
    ]
  })
}
