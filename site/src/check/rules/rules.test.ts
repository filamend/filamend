import { describe, expect, it } from 'vitest'
import { stock } from '../data/index.ts'
import { edited, open } from '../fixtures/open.ts'
import { read } from '../read/index.ts'
import { changes, check } from './index.ts'

const result = async (file: Blob) => check((await read(file, () => undefined)).sliced, stock)
const findings = async (file: Blob) => (await result(file)).findings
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
    ['a flow limit below the one of Generic', () => edited('box', { filament_settings_id: quoted('SUNLU PLA+ 2.0 HQ'), filament_max_volumetric_speed: '8' }, 106), ['flow'], /106 mm\/s.*8 mm³\/s/],
    ['speed jumps, stock options', () => open('step'), ['jump', 'preset'], /27 mm\/s.*87 mm\/s/],
    ['speed jumps with both options on', () => open('step-even-walls'), ['jump', 'preset'], /36 mm\/s.*155 mm\/s/],
    ['a plate the H3C does not take', () => edited('box', { curr_bed_type: 'Cool Plate' }), ['plate'], /Cool Plate/],
    ['a bed too hot for the maker', () => edited('box', { filament_settings_id: quoted('SUNLU PLA+ 2.0 HQ'), ...bed('80') }), ['plate'], /80 °C.*50 to 60/],
  ])('%s', async (_, file, rules, evidence) => {
    const found = await findings(await file())
    expect(found.map((f) => f.rule)).toEqual(rules)
    expect(found[0]!.evidence).toMatch(evidence)
  })
})

describe('stock files give no finding, with everything checked', () => {
  it.each<[string, () => Promise<Blob>]>([
    ['Bambu PLA Basic', () => open('box')],
    ['two filaments on two PrintTools', () => open('two-filaments')],
    ['the SuperTack plate, 45 °C', () => edited('box', { curr_bed_type: 'Supertack Plate' })],
    ['the Engineering Plate with PLA Matte', () => edited('box', { curr_bed_type: 'Engineering Plate', filament_settings_id: quoted('Bambu PLA Matte @BBL H3C') })],
    ['PLA Tough+, 245 °C at 21 mm³/s', () => edited('box', { filament_settings_id: quoted('Bambu PLA Tough+ @BBL H3C'), nozzle_temperature: '245', nozzle_temperature_initial_layer: '245', filament_max_volumetric_speed: '21' })],
    // its bed value for the first layer is 0, as Bambu ships it
    ['a support filament on the SuperTack plate', () => edited('box', { curr_bed_type: 'Supertack Plate', filament_settings_id: quoted('Bambu Support For PLA/PETG @BBL H3C'), nozzle_temperature: '230', nozzle_temperature_initial_layer: '230', filament_max_volumetric_speed: '6', supertack_plate_temp_initial_layer: '0', supertack_plate_temp: '45' }, 79)],
    // the walls are slower than Bambu's on purpose, and the limit is Bambu's own
    ['a print preset of this repository with TPU', () => edited('box', { filament_settings_id: quoted('SUNLU TPU 95A HQ'), nozzle_temperature: '220', nozzle_temperature_initial_layer: '225', ...bed('35'), filament_max_volumetric_speed: '3.2', print_settings_id: '0.20mm Default @H3C 0.4', inherits_group: '"0.20mm Standard @BBL H3C";"Generic TPU @BBL H3C";', outer_wall_speed: '60' }, 42)],
    ['a preset of this repository with Bambu\'s flow limit', () => edited('box', { filament_settings_id: quoted('SUNLU PLA+ 2.0 HQ'), filament_max_volumetric_speed: '12' }, 159)],
  ])('%s', async (_, file) => {
    const { findings, checked, skipped } = await result(await file())
    expect(findings).toEqual([])
    expect(skipped).toEqual([])
    expect(checked).toHaveLength(6)
  })
})

it('names the filament that is wrong when a plate uses two', async () => {
  const found = await findings(await edited('two-filaments', { nozzle_temperature: '220,260' }))
  expect(found.map((f) => f.title)).toEqual(['Filament 2 (Bambu PLA Matte @BBL H3C) prints too hot'])
})

const own = { filament_settings_id: quoted('My PLA'), inherits_group: ';"Generic PLA @BBL H3C";' }

it('warns of a preset of your own outside the range of its Bambu preset, and names the bed with it', async () => {
  const hot = { nozzle_temperature: '300', nozzle_temperature_initial_layer: '300', nozzle_temperature_range_high: '300' }
  const found = await findings(await edited('box', { ...own, ...hot, ...bed('110') }))
  expect(found.map((f) => f.rule)).toEqual(['temperature'])
  expect(found[0]!.evidence).toMatch(/300 °C.*190 to 240 °C.*maker's range is not known.*110 °C.*Bambu's stock value is 55 °C/)
  expect(found[0]!.fixes[0]!.change).toMatch(/on the spool/)
})

describe('says what it did not check', () => {
  const topics = async (file: Blob) => {
    const { findings, checked, skipped } = await result(file)
    expect(findings).toEqual([])
    return { checked, skipped: Object.fromEntries(skipped.flatMap(({ what, because }) => what.map((w) => [w, because]))) }
  }

  it('a preset of your own inside the range of its Bambu preset, also with a hot bed', async () => {
    const { checked, skipped } = await topics(await edited('box', { ...own, ...bed('110') }))
    expect(checked).toEqual(['preset', 'outer wall speed', 'plate'])
    expect(skipped['nozzle temperature']).toMatch(/maker's range for "My PLA" is not known.*220 °C.*inside Bambu's range/)
    expect(skipped['bed temperature']).toMatch(/110 °C.*45 to 55 °C.*Compare/)
    expect(skipped['flow limit']).toMatch(/25 mm³\/s, and Bambu's preset has 12 mm³\/s/)
  })

  it('settings the file does not hold', async () => {
    const none = { curr_bed_type: undefined, nozzle_temperature: undefined, nozzle_temperature_initial_layer: undefined, filament_max_volumetric_speed: undefined, outer_wall_speed: undefined }
    expect((await topics(await edited('box', none))).checked).toEqual(['preset', 'outer wall speed'])
  })

  it('a printer without data', async () => {
    const x1 = {
      printer_settings_id: 'Bambu Lab X1 Carbon 0.4 nozzle',
      print_settings_id: '0.20mm Standard @BBL X1C',
      filament_settings_id: quoted('Bambu PLA Basic @BBL X1C'),
      curr_bed_type: 'Cool Plate',
      filament_max_volumetric_speed: '12',
    }
    expect((await topics(await edited('box', x1, 159))).checked).toEqual(['nozzle temperature', 'outer wall speed'])
  })

  it('the flow limit when the file counts the plastic from the start', async () => {
    const { checked, skipped } = await topics(await edited('box', { use_relative_e_distances: '0', filament_max_volumetric_speed: '6' }, 79))
    expect(checked).not.toContain('flow limit')
    expect(skipped['flow limit']).toMatch(/counts the plastic/)
  })
})

it('shows a flow limit that is Bambu\'s own as a note, not as a finding', async () => {
  const { notes } = await result(await open('step'))
  expect(notes).toEqual([expect.stringMatching(/12 mm³\/s.*159 mm\/s instead of 200 mm\/s in 7 of 100 layers/)])
})

it('knows a printer preset of your own by the one it is based on', async () => {
  const own = { printer_settings_id: 'My H3C', inherits_group: ';;"Bambu Lab H3C 0.4 nozzle"', curr_bed_type: 'Cool Plate' }
  expect((await findings(await edited('box', own))).map((f) => f.rule)).toEqual(['plate'])
})

it('finds no jump between the first two layers of a second object', async () => {
  const lines = (await (await edited('box', {})).text()).split('\n')
  const [from, to] = [lines.indexOf('; CHANGE_LAYER'), lines.indexOf('; MACHINE_END_GCODE_START')]
  const twice = new Blob([[...lines.slice(0, to), ...lines.slice(from)].join('\n')])
  const { sliced } = await read(twice, () => undefined)
  expect(sliced.layers.filter((l) => l.first)).toHaveLength(2)
  expect(check(sliced, stock).findings).toEqual([])
})

it('lists a changed value of the second hotend type', async () => {
  const two = {
    filament_self_index: '1,1',
    filament_extruder_variant: '"Direct Drive Standard";"Direct Drive High Flow"',
    print_extruder_variant: '"Direct Drive Standard";"Direct Drive High Flow"',
    nozzle_temperature: '220,235',
    outer_wall_speed: '200,300',
    different_settings_to_system: 'outer_wall_speed;nozzle_temperature;',
  }
  const { sliced } = await read(await edited('box', two), () => undefined)
  expect(changes(sliced, stock).map((c) => `${c.name}: ${c.now}`)).toEqual(
    expect.arrayContaining(['Outer wall (High Flow): 300 mm/s', 'Nozzle, other layers (High Flow): 235 °C']),
  )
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
