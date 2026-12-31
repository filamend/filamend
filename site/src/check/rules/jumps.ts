import type { Filament, Layer, Sliced, Step } from '../read/index.ts'
import { filamentValues, processValue } from '../read/index.ts'
import { fix, mm, speed } from './known.ts'
import type { Rule } from './types.ts'

/**
 * A wall that prints this much slower or faster than the same wall just below is a jump.
 * A starting value: no print has confirmed yet from where on the eye sees it.
 */
export const JUMP_LIMIT = 0.2

export interface Jump extends Step {
  layer: number
  z: number
}

export const share = (step: Step): number => Math.abs(step.to - step.from) / Math.max(step.to, step.from)

/** The layers where the outer wall speed jumps. A change spread over two layers counts once, at the second. */
export function jumps(layers: Layer[]): Jump[] {
  const out: Jump[] = []
  layers.forEach((layer, i) => {
    const after = out.at(-1)?.layer ?? 0
    // a first layer has a speed of its own; a step from before the last jump is that jump again
    const step = layer.steps.find(
      (s) => s.fromLayer >= after && share(s) > JUMP_LIMIT && !layers.slice(s.fromLayer - 1, i + 1).some((l) => l.first),
    )
    if (step) out.push({ ...step, layer: i + 1, z: layer.z })
  })
  return out
}

const list = (all: string[]) => (all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0])

function fixes(sliced: Sliced, worst: Jump) {
  const out = []
  if (sliced.config.z_direction_outwall_speed_continuous !== '1') {
    out.push(fix('z_direction_outwall_speed_continuous', sliced.config.z_direction_outwall_speed_continuous, 'Turn it on. It spreads a jump over many layers.'))
  }
  const logic = (f: Filament) => filamentValues(sliced.config, 'cooling_slowdown_logic', f.number)[0]
  const uniform = sliced.filaments.filter((f) => logic(f) !== 'consistent_surface')
  if (uniform.length > 0) {
    const which = sliced.filaments.length > 1 ? ` for filament ${list(uniform.map((f) => String(f.number)))}` : ''
    out.push(fix('cooling_slowdown_logic', logic(uniform[0]!), `Choose "Consistent surface"${which}. It slows the infill before the outer walls.`))
  }
  if (out.length === 0) {
    const set = processValue(sliced.config, 'outer_wall_speed', sliced.filaments[0]?.variants[0])
    out.push(
      fix(
        'outer_wall_speed',
        set,
        `Both options for even walls are on already. A value closer to ${speed(Math.min(worst.from, worst.to))}, the slow side of the jump, evens out the rest. The print takes longer, so it is only worth it if the band bothers you.`,
      ),
    )
  }
  return out
}

/** The outer wall changes its speed from one layer to the next. */
export const jump: Rule = (sliced) => {
  if (sliced.layers.every((layer) => layer.speed === null)) return [{ topic: 'jump', because: 'The file has no outer walls.' }]
  const all = jumps(sliced.layers)
  if (all.length === 0) return []
  const worst = all.reduce((a, b) => (share(b) > share(a) ? b : a))
  const rest = all.filter((j) => j !== worst)
  return [
    {
      rule: 'jump',
      weight: 60,
      title: all.length > 1 ? `The outer wall speed jumps ${all.length} times` : 'The outer wall speed jumps',
      where: `Layer ${worst.layer}, ${mm(worst.z)} high${
        rest.length > 0 ? `; also at ${list(rest.slice(0, 4).map((j) => mm(j.z)))}${rest.length > 4 ? ` and ${rest.length - 4} more` : ''}` : ''
      }`,
      evidence: `The same wall goes from ${speed(worst.from)} in layer ${worst.fromLayer} to ${speed(worst.to)} in layer ${worst.layer}.`,
      fixes: fixes(sliced, worst).map((f) => ({ ...f, problem: 'speed-jump' as const })),
      why: 'Plastic that moves slowly stays longer in the hot nozzle and turns out glossier. A jump can show as a band around the part, most of all with silk and glossy filament.',
      source: {
        text: 'Bambu Lab wiki, different gloss on one print',
        url: 'https://wiki.bambulab.com/en/filament-acc/filament/print-quality/different-gloss',
      },
      unproven: `Not proven by a print. Changes above ${JUMP_LIMIT * 100} % are marked; that limit is a starting value.`,
    },
  ]
}
