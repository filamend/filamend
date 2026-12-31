import { settings } from '../../check/data/settings.ts'
import { studioSource } from '../../check/rules/known.ts'
import { data, type LevelName, type Material, value } from '../data/index.ts'
import type { Measures, Side, Stand } from '../measure/index.ts'

export type Purpose = 'looks' | 'everyday' | 'load'

export interface Note {
  rule: 'size' | 'broken' | 'turn' | 'support' | 'thin'
  title: string
  text: string
  /** What to do in Bambu Studio and where it sits. */
  fix?: { name: string; menu: string }
  source: { text: string; url: string | null }
  /** What no print has confirmed. */
  unproven?: string
}

export interface Choice {
  level: LevelName
  why: string
  /** At most three. */
  notes: Note[]
}

/** Longer than this in mm, a ledge gets a warning from Bambu Studio (PrintObject.cpp). */
const LEDGE = 6
// The next ones are Filamend's own and wait for a print that proves them.
/** Twice the 10 mm that Bambu Studio's program has as "Max bridge length". */
const BRIDGE = 20
/** A part shorter than this in mm may have the wrong unit. */
const SMALL = 15
/** A part stands well on more than this in mm², */
const FOOT = 50
/** and up to so many times as high as its foot is wide. */
const TALL = 6
/** Fewer open sides than this share are gaps that Bambu Studio closes when it slices. */
const OPEN = 0.001
/** Thin walls of less area than this in mm² are an edge, not a wall. */
const THIN_AREA = 5

const gui = (file: string, line: number) => `https://github.com/bambulab/BambuStudio/blob/v02.09.02.65/src/slic3r/GUI/${file}#L${line}`
const OWN = "The limit is Filamend's own. No print has proven it yet."

const mm = (length: number) => `${Number(length.toPrecision(length < 10 ? 2 : 3))} mm`

/** Whether a part fits as it lies: straight, or only turned on the plate. */
function placed([width, depth, height]: Stand['size']): 'straight' | 'diagonal' | undefined {
  const [w, d, h] = data.bed
  if (height > h) return undefined
  const at = (degrees: number) => {
    const c = Math.cos((degrees * Math.PI) / 180), s = Math.sin((degrees * Math.PI) / 180)
    return width * c + depth * s <= w + 1e-6 && width * s + depth * c <= d + 1e-6
  }
  if (at(0) || at(90)) return 'straight'
  return Array.from({ length: 89 }, (_, i) => i + 1).some(at) ? 'diagonal' : undefined
}

/** Whether the part fits on the printer on any side. */
export const fits = ({ stands }: Measures): boolean => stands.some(({ size }) => placed(size))

const hangs = ({ floating, reach }: Stand) => floating || reach > LEDGE
const stands = ({ contact, size }: Stand) => contact > FOOT && size[2] < TALL * Math.sqrt(contact)
/** Next to nothing touches the plate, as under a ball. */
const footless = ({ contact, size }: Stand) => contact <= FOOT && size[2] >= TALL * Math.sqrt(contact)
const easy = (stand: Stand) => !hangs(stand) && stand.span <= BRIDGE && stands(stand) && placed(stand.size) !== undefined

/** The other sides that print without trouble, the one with the widest foot first. If only the foot is small now, it must at least double. */
const better = ({ stands: [now, ...others] }: Measures) =>
  others.filter((side) => easy(side) && (!easy({ ...now!, contact: Infinity }) || side.contact >= 2 * now!.contact)).sort((a, b) => b.contact - a.contact)
const longest = ({ stands }: Measures) => Math.max(...stands[0]!.size)

function size(part: Measures): Note[] {
  const now = part.stands[0]!
  const length = longest(part)
  const [w, d, h] = data.bed
  const place = placed(now.size)
  const source = { text: `Bambu's printer profile: ${w} × ${d} mm, ${h} mm high`, url: 'https://github.com/bambulab/BambuStudio/tree/v02.09.02.65/resources/profiles/BBL/machine' }
  if (!fits(part)) {
    return [
      {
        rule: 'size',
        title: `Too big for the printer: ${mm(length)}`,
        text: 'Is the unit right? If it is, make the part smaller or cut it.',
        fix: { name: 'Scale or Cut', menu: 'Prepare, the tools above the plate' },
        source,
      },
    ]
  }
  if (!place && better(part).length > 0) return [] // the advice to turn it says why
  if (!place) return [{ rule: 'size', title: 'Too long or too tall as it lies', text: 'It fits when you turn it on another side.', fix: { name: 'Rotate', menu: 'Prepare, the tools above the plate' }, source }]
  if (place === 'diagonal') return [{ rule: 'size', title: 'It only fits diagonally', text: `It is ${mm(length)} long. Turn it on the plate until it lies from corner to corner.`, fix: { name: 'Rotate', menu: 'Prepare, the tools above the plate' }, source }]
  if (length >= SMALL) return []
  return [
    {
      rule: 'size',
      title: `Only ${mm(length)} at its longest. Is that right?`,
      text: 'If the part should be bigger, it was probably drawn in inches or meters.',
      fix: { name: 'Convert from inch or Convert from meter', menu: 'Right-click the part' },
      source: { text: 'Bambu Studio asks the same, but only below 8 mm³ (Plater.cpp)', url: gui('Plater.cpp', 13328) },
      unproven: OWN,
    },
  ]
}

const broken = ({ open }: Measures): Note[] =>
  open <= OPEN
    ? []
    : [
        {
          rule: 'broken',
          title: 'The surface has holes',
          text: `${Number((open * 100).toPrecision(2))} % of its edges are not closed, so Bambu Studio has to guess what is inside. Repair it first. The page has not looked for other problems.`,
          fix: { name: 'Fix model', menu: 'Right-click the part (Windows only). On a Mac or Linux, repair it in the program it comes from' },
          source: { text: 'Bambu Studio shows the repair on Windows only (GUI_Factories.cpp)', url: gui('GUI_Factories.cpp', 885) },
          unproven: OWN,
        },
      ]

const DOWN: Record<Side, string> = {
  'as it is': '',
  'upside down': 'Turn it upside down',
  'on its back': 'Lay it on its back',
  'on its front': 'Lay it on its front',
  'on its right side': 'Lay it on its right side',
  'on its left side': 'Lay it on its left side',
}

const ledge = ({ floating, reach }: Stand) => (floating ? 'a spot starts in the air' : `a ledge reaches ${mm(reach)} into the air`)

/** The layers hold least across: a part that carries load may lie better on another good side. */
const alongLayers = (also: Stand[]) =>
  also.length > 0
    ? ` It prints as well ${new Intl.ListFormat('en', { type: 'disjunction' }).format(also.map(({ side }) => side))}. Take the side where the pull runs along the layers, not across them.`
    : ' Check that the pull then runs along the layers, not across them.'

function turnOrSupport(part: Measures, purpose: Purpose): Note[] {
  const now = part.stands[0]!
  if (easy(now)) return []
  const [next, ...also] = better(part)
  const limits = { text: 'Limits of Bambu Studio: 6 mm for a ledge (PrintObject.cpp), 30° for slopes ("Threshold angle")', url: studioSource('PrintObject.cpp', 6789) }
  if (next) {
    const [trouble, gain] = !placed(now.size)
      ? ['it is too long or too tall for the printer', 'it fits']
      : hangs(now)
        ? [ledge(now), 'it needs no supports']
        : now.span > BRIDGE
          ? [`a bridge spans ${mm(now.span)}`, 'nothing has to span that far']
          : [`it stands on ${Math.round(now.contact)} mm² only`, `it stands on ${Math.round(next.contact)} mm²`]
    return [
      {
        rule: 'turn',
        title: DOWN[next.side],
        text: `As it lies now, ${trouble}. Turned, ${gain}.${purpose === 'load' ? alongLayers(also) : ''}`,
        fix: { name: 'Rotate, or Lay on face', menu: 'Prepare, the tools above the plate. Left and right as you see the part from the front' },
        source: hangs(now) ? limits : { text: 'Measured on this part', url: null },
        ...(!hangs(now) && { unproven: OWN }),
      },
    ]
  }
  if (!hangs(now)) {
    if (now.span <= BRIDGE && !footless(now)) return []
    if (now.span <= BRIDGE)
      return [
        {
          rule: 'support',
          title: 'It needs supports',
          text: `It stands on ${now.contact < 1 ? 'less than 1' : Math.round(now.contact)} mm² only, and no side is better. Supports keep it from tipping over.`,
          fix: { name: `${settings.enable_support!.name}: on`, menu: settings.enable_support!.menu },
          source: { text: 'Measured on this part', url: null },
          unproven: OWN,
        },
      ]
    return [
      {
        rule: 'support',
        title: 'A long bridge may sag',
        text: `One spot spans ${mm(now.span)} with nothing below, and no side of the part avoids that. Switch on supports if you see or need its underside.`,
        fix: { name: `${settings.enable_support!.name}: on`, menu: settings.enable_support!.menu },
        source: { text: 'Bambu Studio has 10 mm as "Max bridge length", but its presets switch the limit off (PrintConfig.cpp)', url: studioSource('PrintConfig.cpp', 2814) },
        unproven: OWN,
      },
    ]
  }
  return [
    {
      rule: 'support',
      title: 'It needs supports',
      text: `${ledge(now).replace(/^./, (c) => c.toUpperCase())}. No side of the part prints well without them.`,
      fix: { name: `${settings.enable_support!.name}: on`, menu: settings.enable_support!.menu },
      source: limits,
    },
  ]
}

function thin(part: Measures, purpose: Purpose, material: Material): Note[] {
  if (part.walls.under04 >= THIN_AREA) {
    const line = value(data.levels['0.20mm Default'], 'outer_wall_line_width')
    return [
      {
        rule: 'thin',
        title: 'Some walls are too thin to print',
        text: `They are under 0.4 mm. One line of the 0.4 nozzle is ${line} mm wide, so Bambu Studio leaves them out. Make them thicker or use the 0.2 nozzle.`,
        source: { text: 'Bambu Studio: "Detect thin wall" is off in its presets (PrintConfig.cpp)', url: studioSource('PrintConfig.cpp', 7068) },
      },
    ]
  }
  // so thin that the two walls of Default, from both sides, fill them
  if (purpose !== 'load' || material === 'TPU' || part.walls.under18 <= 0.9) return []
  return [
    {
      rule: 'thin',
      title: 'Thicker walls would make it stronger',
      text: 'Nearly all of its walls are under 1.8 mm. Every level fills those with lines, so Strong only helps where the part is thicker.',
      source: { text: 'Line widths of the presets: four lines side by side are 1.7 mm', url: null },
      unproven: 'Compared in slices, not in prints.',
    },
  ]
}

/** From the shape and two answers to one preset and at most three notes. */
export function choose(part: Measures, purpose: Purpose, material: Material): Choice {
  const level: LevelName = material === 'TPU' || purpose === 'everyday' ? '0.20mm Default' : purpose === 'looks' ? '0.16mm High Quality' : '0.20mm Strong'
  const of = (key: string) => value(data.levels[level], key)
  const why =
    material === 'TPU'
      ? `There is no level made for TPU. Default has only ${of('wall_loops')} walls, so the part stays flexible.`
      : level === '0.16mm High Quality'
        ? `Fine layers of ${of('layer_height')} mm and a slow outer wall (${of('outer_wall_speed')} mm/s), for a smoother surface. For round tops and small detail, 0.12 mm or 0.08 mm layers look finer but take longer.`
        : level === '0.20mm Strong'
          ? `${of('wall_loops')} walls and ${of('sparse_infill_density')} % infill, because strength comes mostly from the walls.`
          : `Layers of ${of('layer_height')} mm and a calm outer wall (${of('outer_wall_speed')} mm/s): right for most parts.`
  const sizes = size(part)
  const holes = broken(part)
  // on a broken shape, or at a size that is probably wrong, the rest would be measured wrong too
  const sound = holes.length === 0 && fits(part) && longest(part) >= SMALL
  return { level, why, notes: [...sizes, ...holes, ...(sound ? [...turnOrSupport(part, purpose), ...thin(part, purpose, material)] : [])] }
}
