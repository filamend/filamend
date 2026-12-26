import { stockValue } from '../data/index.ts'
import { filamentValues, processValue } from '../read/index.ts'
import { bambuName, fix, layerRange, ONLY_H3C, printerOf, speed, stockFilament, stockProcess, studioSource } from './known.ts'
import type { Outcome, Rule } from './types.ts'

/** Speeds and flows this close count as equal: Bambu Studio rounds both. */
const NEAR = 0.97

/** The filament's flow limit keeps the outer walls below the speed that is set. */
export const flow: Rule = (sliced, stock) =>
  sliced.filaments.flatMap((filament): Outcome[] => {
    const skip = (because: string) => [{ topic: 'flow' as const, filament: filament.number, because }]
    const variant = filament.variants[0]
    const limit = Number(filamentValues(sliced.config, 'filament_max_volumetric_speed', filament.number)[0])
    const ratio = Number(filamentValues(sliced.config, 'filament_flow_ratio', filament.number)[0]) || 1
    const set = Number(processValue(sliced.config, 'outer_wall_speed', variant))
    if (!limit || !set) return skip('The file does not hold the flow limit or the outer wall speed.')
    if (filament.variants.length > 1) return skip('The filament is printed with two hotend types, and each has a flow limit of its own.')
    if (sliced.config.use_relative_e_distances === '0') return skip('The file counts the plastic from the start of the print, which the page cannot read.')
    if (sliced.layers.every((layer) => layer.speed === null)) return skip('The file has no outer walls.')
    const stockLimit = stockValue(stockFilament(stock, filament), 'filament_max_volumetric_speed', variant)
    const stockSet = stockValue(stockProcess(stock, sliced), 'outer_wall_speed', variant)
    if (stockLimit === undefined || stockSet === undefined) {
      // without the stock values a changed limit looks like a normal one
      if (!stock.printers.includes(printerOf(sliced, stock))) return skip(ONLY_H3C)
      if (bambuName(filament.preset)) return skip(`Filamend does not know Bambu's values for "${filament.preset}".`)
    }
    const limited = sliced.layers.flatMap((layer, i) => {
      // a first layer has a speed of its own
      const walls = !layer.first ? layer.walls.find((w) => w.filament === filament.number) : undefined
      if (!walls || walls.speed >= set * NEAR || (walls.speed * walls.section) / ratio < limit * NEAR) return []
      return [{ layer: i + 1, speed: walls.speed }]
    })
    if (limited.length === 0) {
      if (limit <= Number(stockLimit)) return []
      return skip(
        `It is ${limit} mm³/s${stockLimit === undefined ? '' : `, and Bambu's preset has ${stockLimit} mm³/s`}. Whether your filament melts that fast, only the "Max flowrate" test in the Calibration menu shows.`,
      )
    }
    const reached = limited.reduce((most, l) => Math.max(most, l.speed), 0)
    // Bambu's stock presets ask for more than their limit allows on most prints: normal, unless somebody lowered the
    // limit or raised the speed
    if (Number(stockLimit) === limit && set <= Number(stockSet)) {
      const because = set === Number(stockSet) ? "both are Bambu's stock values" : "the limit is Bambu's stock value"
      return [
        {
          note: `The limit of filament ${filament.number}, ${limit} mm³/s, holds the outer walls at ${speed(reached)} instead of ${speed(set)} in ${limited.length} of ${sliced.layers.length} layers. That is normal: ${because}.`,
        },
      ]
    }
    return [
      {
        rule: 'flow' as const,
        weight: 40,
        title: `The flow limit of filament ${filament.number} slows the outer walls`,
        where: `${layerRange(sliced.layers, limited[0]!.layer, limited.at(-1)!.layer)}${
          limited.length < limited.at(-1)!.layer - limited[0]!.layer + 1 ? ` (${limited.length} of these layers)` : ''
        }`,
        evidence: `Outer walls are set to ${speed(set)} but get no faster than ${speed(reached)}. There they need ${limit} mm³/s, the most this filament's preset allows.`,
        fixes: [
          fix(
            'filament_max_volumetric_speed',
            String(limit),
            'Print the "Max flowrate" test from the Calibration menu and enter your result. Do not raise it without a test.',
          ),
        ],
        why: 'The limit says how much plastic can melt per second. If it is lower than needed, it only costs time. If it is higher than your filament can do, too little plastic comes out.',
        source: {
          text: 'Bambu Studio: "Printing speed is limited by max volumetric speed" (PrintConfig.cpp)',
          url: studioSource('PrintConfig.cpp', 3329),
        },
        unproven: 'The file shows the limit is reached. Whether your filament can flow faster, only the test shows.',
      },
    ]
  })
