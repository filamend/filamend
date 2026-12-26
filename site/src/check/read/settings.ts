// The settings Bambu Studio writes at the top of the G-code ("; key = value"), as it writes them (Config.cpp).

export type Config = Record<string, string>

export interface Filament {
  /** Counted from 1, as in Bambu Studio. */
  number: number
  preset: string
  /** The stock preset a user preset is based on; empty for a stock preset. */
  parent: string
  type: string
  color: string
  grams: number | null
  /** Hotend variants it is printed with, e.g. "Direct Drive Standard". */
  variants: string[]
  /** The PrintTools it is on, as the file numbers them. Not the dock on the printer. */
  tools: string[]
}

/** A list of texts: `;` between them, quotes around one with a space. */
export function texts(value = ''): string[] {
  const out: string[] = []
  const item = /\s*(?:"((?:[^"\\]|\\.)*)"|([^;]*))\s*(;|$)/y
  while (item.lastIndex <= value.length) {
    const found = item.exec(value)
    if (!found) return [value]
    out.push(found[1] !== undefined ? found[1].replace(/\\(.)/g, '$1') : (found[2] ?? '').trim())
    if (!found[3]) break
  }
  return out
}

/** A list of numbers or switches: `,` between them. */
export const items = (value = ''): string[] => (value === '' ? [] : value.split(',').map((v) => v.trim()))

const slots = (config: Config, filament: number) =>
  items(config.filament_self_index).flatMap((owner, slot) => (Number(owner) === filament ? [slot] : []))

/**
 * The values of a filament setting for one filament: one, or one per hotend variant when it is printed with several.
 * A list holds a value per filament, or per filament and variant (`filament_self_index` names the filament).
 */
export function filamentValues(config: Config, key: string, filament: number): string[] {
  const list = items(config[key])
  const own = slots(config, filament)
  if (own.length > 0 && list.length === items(config.filament_self_index).length) return own.map((i) => list[i]!)
  const value = list[filament - 1] ?? (list.length === 1 ? list[0] : undefined)
  return value === undefined ? [] : [value]
}

/** The value of a filament setting for a filament on one hotend variant. */
export function variantValue(config: Config, key: string, filament: number, variant: string): string | undefined {
  const values = filamentValues(config, key, filament)
  return values[slots(config, filament).findIndex((slot) => texts(config.filament_extruder_variant)[slot] === variant)] ?? values[0]
}

/** The value of a print setting for a hotend variant. */
export function processValue(config: Config, key: string, variant: string | undefined): string | undefined {
  const list = items(config[key])
  const at = texts(config.print_extruder_variant).indexOf(variant ?? '')
  return list[at] ?? list[0]
}

/** The filaments the plate uses. `used` and `grams` are the header's lists. */
export function filaments(config: Config, used: number[], grams: number[]): Filament[] {
  const presets = texts(config.filament_settings_id)
  const parents = texts(config.inherits_group)
  const types = texts(config.filament_type)
  const colors = texts(config.filament_colour)
  const variants = texts(config.filament_extruder_variant)
  const tools = items(config.filament_nozzle_map)
  const own = used.filter((n) => Number.isInteger(n) && n >= 1 && n <= presets.length)
  return (own.length > 0 ? own : presets.map((_, i) => i + 1)).map((number, i) => {
    const mine = slots(config, number)
    const weight = grams.length === presets.length ? grams[number - 1] : grams[i]
    return {
      number,
      preset: presets[number - 1] ?? '',
      // print preset first, then the filaments, the printer last
      parent: parents[number] ?? '',
      type: types[number - 1] ?? '',
      color: /^#[0-9a-f]{6}/i.exec(colors[number - 1] ?? '')?.[0] ?? '',
      grams: weight !== undefined && Number.isFinite(weight) ? weight : null,
      variants: [...new Set(mine.length > 0 ? mine.map((s) => variants[s] ?? '') : [variants[0] ?? ''])],
      tools: [...new Set(mine.length > 0 && tools.length === variants.length ? mine.map((s) => tools[s]!) : [tools[number - 1] ?? '0'])],
    }
  })
}

/** The settings Bambu Studio lists as changed against its stock presets. */
export const changedKeys = (config: Config): string[] => [
  ...new Set(texts(config.different_settings_to_system).flatMap((group) => group.split(';')).filter(Boolean)),
]
