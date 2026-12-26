import { describe, expect, it } from 'vitest'
import { stock } from '../data/index.ts'
import { edited, open } from '../fixtures/open.ts'
import { read } from '../read/index.ts'
import { changes, check } from './index.ts'

const findings = async (file: Blob) => check((await read(file, () => undefined)).sliced, stock).findings
const quoted = (text: string) => `"${text}"`
const bed = (value: string) => ({ textured_plate_temp: value, textured_plate_temp_initial_layer: value })

describe('ten files with one planted fault each', () => {
  it.each<[string, () => Promise<Blob>, string[], RegExp]>([
    ['a Generic preset', () => edited('box', { filament_settings_id: quoted('Generic PLA High Speed @BBL H3C'), filament_max_volumetric_speed: '18' }), ['preset'], /Generic PLA High Speed/],
    ['a preset for the 0.2 nozzle', () => edited('box', { filament_settings_id: quoted('Bambu PLA Basic @BBL H3C 0.2 nozzle') }), ['preset'], /0\.2 nozzle/],
    ['a nozzle too cold for Bambu PLA', () => edited('box', { nozzle_temperature: '180', nozzle_temperature_initial_layer: '180' }), ['temperature'], /180 °C.*190 to 240/],
    // 250 is inside the range Bambu's Generic PETG saves in the preset, not inside this maker's 205 to 245
    ['a nozzle too hot for the maker', () => edited('box', { filament_settings_id: quoted('SUNLU PLA+ 2.0 HQ'), nozzle_temperature: '250', nozzle_temperature_range_high: '270' }), ['temperature'], /250 °C.*205 to 245/],
    ['a low flow limit', () => edited('box', { filament_max_volumetric_speed: '6' }, 79), ['flow'], /200 mm\/s.*79 mm\/s.*6 mm³\/s/],
    ['the flow limit of a preset based on Generic', () => edited('box', { filament_settings_id: quoted('SUNLU PLA+ 2.0 HQ'), filament_max_volumetric_speed: '12' }, 159), ['flow'], /159 mm\/s.*12 mm³\/s/],
    ['speed jumps, stock options', () => open('step'), ['jump', 'flow', 'preset'], /27 mm\/s.*87 mm\/s/],
    ['speed jumps with both options on', () => open('step-even-walls'), ['jump', 'flow', 'preset'], /36 mm\/s.*155 mm\/s/],
    ['a plate the H3C does not take', () => edited('box', { curr_bed_type: 'Cool Plate' }), ['plate'], /Cool Plate/],
    ['a bed too hot for the maker', () => edited('box', { filament_settings_id: quoted('SUNLU PLA+ 2.0 HQ'), ...bed('80') }), ['plate'], /80 °C.*50 to 60/],
  ])('%s', async (_, file, rules, evidence) => {
    const found = await findings(await file())
    expect(found.map((f) => f.rule)).toEqual(rules)
    expect(found[0]!.evidence).toMatch(evidence)
  })
})

describe('five stock files give no finding', () => {
  it.each<[string, () => Promise<Blob>]>([
    ['Bambu PLA Basic', () => open('box')],
    ['two filaments on two PrintTools', () => open('two-filaments')],
    ['the SuperTack plate, 45 °C', () => edited('box', { curr_bed_type: 'Supertack Plate' })],
    ['the Engineering Plate with PLA Matte', () => edited('box', { curr_bed_type: 'Engineering Plate', filament_settings_id: quoted('Bambu PLA Matte @BBL H3C') })],
    ['PLA Tough+, 245 °C at 21 mm³/s', () => edited('box', { filament_settings_id: quoted('Bambu PLA Tough+ @BBL H3C'), nozzle_temperature: '245', nozzle_temperature_initial_layer: '245', filament_max_volumetric_speed: '21' })],
  ])('%s', async (_, file) => {
    expect(await findings(await file())).toEqual([])
  })
})

it('names the filament that is wrong when a plate uses two', async () => {
  const found = await findings(await edited('two-filaments', { nozzle_temperature: '220,260' }))
  expect(found.map((f) => f.title)).toEqual(['Filament 2 (Bambu PLA Matte @BBL H3C) prints too hot'])
})

it('makes no claim about a printer it has no data for', async () => {
  const x1 = {
    printer_settings_id: 'Bambu Lab X1 Carbon 0.4 nozzle',
    print_settings_id: '0.20mm Standard @BBL X1C',
    filament_settings_id: quoted('Bambu PLA Basic @BBL X1C'),
    curr_bed_type: 'Cool Plate',
    filament_max_volumetric_speed: '12',
  }
  expect(await findings(await edited('box', x1, 159))).toEqual([])
})

it('says nothing about a preset of your own that it does not know', async () => {
  const own = { filament_settings_id: quoted('My PLA'), inherits_group: ';"Generic PLA @BBL H3C";', ...bed('65') }
  expect(await findings(await edited('box', own))).toEqual([])
})

it('lists what differs from the stock presets, and only that', async () => {
  const changed = async (name: Parameters<typeof open>[0]) => changes((await read(await open(name), () => undefined)).sliced, stock).map((c) => `${c.name}: ${c.now}, stock ${c.stock}`)
  expect(await changed('step')).toEqual([])
  expect(await changed('step-even-walls')).toEqual([
    'Smoothing wall speed along Z (experimental): on, stock off',
    'Elephant foot compensation: 0 mm, stock 0.15 mm',
    'Cooling slowdown logic: Consistent surface, stock Uniform cooling',
  ])
})
