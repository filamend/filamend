import { texts } from '../read/index.ts'
import { bambuName, label, makerOf, ONLY_H3C, printerOf, studioSource } from './known.ts'
import type { Finding, Rule, Skipped } from './types.ts'

/** A preset made for another printer or nozzle, or one of Bambu's Generic presets. */
export const preset: Rule = (sliced, stock) => {
  const printer = printerOf(sliced, stock)
  const out: Finding[] = []
  const skipped: Skipped[] = []
  const unknown = (name: string) =>
    name ? `"${name}" is not based on a preset Filamend knows.` : 'The file does not name the preset.'
  const wrong = (kind: 'filament' | 'process', name: string, parent: string) => {
    const known = stock[kind][name] ?? stock[kind][parent]
    if (known) return !known.printers.includes(printer)
    // stock presets name their printer after "@BBL"; one for this printer that is missing here is newer than the data
    const made = / @BBL (.+)$/.exec(name)?.[1]
    const model = / Lab (\S+)/.exec(printer)?.[1] ?? ''
    return made !== undefined && made.split(' ')[0] !== model
  }
  const other = (name: string, subject: string, menu: string): Finding => ({
    rule: 'preset',
    weight: 90,
    title: `${subject} uses a preset made for another printer or nozzle`,
    where: 'Whole print',
    evidence: `The preset is "${name}". The file is sliced for "${printer}".`,
    fixes: [{ name: 'Preset', menu, now: name, change: `Pick the preset for ${printer}, then slice again.` }],
    why: 'Temperature, flow limit and cooling in a preset are set for one hotend and nozzle size. Another one needs other values.',
    source: { text: `Bambu's stock presets list the printers they are made for (${stock.source.app} ${stock.source.version})`, url: stock.source.url },
  })
  if (stock.printers.includes(printer)) {
    const process = sliced.config.print_settings_id ?? ''
    const parent = texts(sliced.config.inherits_group)[0] ?? ''
    if (wrong('process', process, parent)) out.push(other(process, 'The print', 'Prepare > Process'))
    else if (!stock.process[process] && !stock.process[parent] && !bambuName(process)) skipped.push({ topic: 'preset', because: unknown(process) })
    for (const filament of sliced.filaments) {
      const { number, preset: name, parent } = filament
      if (wrong('filament', name, parent)) out.push(other(name, label(filament), 'Prepare > Filament'))
      else if (!stock.filament[name] && !stock.filament[parent] && !makerOf(stock, filament) && !bambuName(name)) {
        skipped.push({ topic: 'preset', filament: number, because: unknown(name) })
      }
    }
  } else skipped.push({ topic: 'preset', because: ONLY_H3C })
  const generic = sliced.filaments.filter((f) => f.preset.startsWith('Generic ') && !out.some((o) => o.title.startsWith(label(f))))
  for (const filament of generic) {
    const fitting = Object.entries(stock.makers).filter(([, maker]) => Object.values(maker.parents).includes(filament.preset))
    out.push({
      rule: 'preset',
      weight: 30,
      title: `Filament ${filament.number} uses a Generic preset`,
      where: 'Whole print',
      evidence: `The preset in the file is "${filament.preset}", not one for your brand.`,
      fixes: [
        {
          name: 'Preset',
          menu: 'Prepare > Filament',
          now: filament.preset,
          change:
            `Pick the preset of your filament if there is one.` +
            (fitting.length > 0 ? ` Filamend has one for ${fitting.map(([name]) => name).join(', ')}.` : ''),
        },
      ],
      why: "A Generic preset does not know your maker's temperatures or how fast your filament can melt. Bambu Studio also picks Generic when it reads the AMS and finds no preset of its own for the spool, so your own preset may have been replaced.",
      source: { text: 'Bambu Studio source, reading the AMS (PresetBundle.cpp)', url: studioSource('PresetBundle.cpp', 3068) },
      unproven: 'Read in the source, not tried on a printer. If your filament prints well with Generic, nothing is wrong.',
    })
  }
  return [...out, ...skipped]
}
