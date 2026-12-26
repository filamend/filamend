import { stockValue } from '../data/index.ts'
import { filamentValues, processValue } from '../read/index.ts'
import { fix, layerRange, speed, stockProcess, studioSource } from './known.ts'
import type { Rule } from './types.ts'

/** Speeds and flows this close count as equal: Bambu Studio rounds both. */
const NEAR = 0.97

/** The filament's flow limit keeps the outer walls below the speed that is set. */
export const flow: Rule = (sliced, stock) =>
  sliced.filaments.flatMap((filament) => {
    const variant = filament.variants[0]
    const limit = Number(filamentValues(sliced.config, 'filament_max_volumetric_speed', filament.number)[0])
    const ratio = Number(filamentValues(sliced.config, 'filament_flow_ratio', filament.number)[0]) || 1
    const set = Number(processValue(sliced.config, 'outer_wall_speed', variant))
    if (!limit || !set || filament.variants.length > 1) return []
    // Bambu tuned its own filament and print presets together; the limit is part of that, unless somebody changed it.
    // A stock preset that is missing in the data belongs to another printer or a newer version.
    const tuned = filament.preset.includes(' @BBL ') && !filament.preset.startsWith('Generic ')
    const same = (found: string | undefined, value: number) => found === undefined || Number(found) === value
    if (
      tuned &&
      same(stockValue(stock.filament[filament.preset], 'filament_max_volumetric_speed', variant), limit) &&
      same(stockValue(stockProcess(stock, sliced), 'outer_wall_speed', variant), set)
    ) return []
    const limited = sliced.layers.flatMap((layer, i) => {
      // layer 1 has a speed of its own
      const walls = i > 0 ? layer.walls.find((w) => w.filament === filament.number) : undefined
      if (!walls || walls.speed >= set * NEAR || (walls.speed * walls.section) / ratio < limit * NEAR) return []
      return [{ layer: i + 1, speed: walls.speed }]
    })
    if (limited.length === 0) return []
    const reached = Math.max(...limited.map((l) => l.speed))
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
