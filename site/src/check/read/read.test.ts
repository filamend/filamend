import { describe, expect, it } from 'vitest'
import { open } from '../fixtures/open.ts'
import { jumps } from '../rules/index.ts'
import { read, ReadError } from './index.ts'
import { eachLine } from './lines.ts'
import { filamentValues, texts } from './settings.ts'

const none = () => undefined
const sliced = async (file: Blob) => (await read(file, none)).sliced

/** A plate with two PrintTools; the tool changes follow Studio's order: the T line, then the next filament's walls. */
const wall = (f: number) =>
  ['; FEATURE: Outer wall', `G1 X0 Y0 F60000`, `G1 F${f}`, 'G1 X30 Y0 E1', 'G1 X30 Y30 E1', 'G1 X0 Y30 E1', 'G1 X0 Y.1 E1', 'G1 X5 Y5 F60000']
const twoTools = [
  '; HEADER_BLOCK_START', '; BambuStudio 02.09.02.65', '; model printing time: 1m 2s; total estimated time: 3m 4s',
  '; total filament weight [g] : 1.50,2.50', '; filament: 1,3', '; HEADER_BLOCK_END', '; CONFIG_BLOCK_START',
  '; filament_settings_id = "A one";"B; two";Three', '; filament_type = PLA;PETG;PLA', '; filament_colour = #112233;#445566;#778899',
  '; filament_diameter = 1.75,1.75,1.75', '; filament_self_index = 1,2,3,3',
  '; filament_extruder_variant = "Direct Drive Standard";"Direct Drive Standard";"Direct Drive Standard";"Direct Drive High Flow"',
  '; filament_nozzle_map = 0,1,2,3', '; nozzle_temperature = 210,240,220,230', '; slow_down_layer_time = 4,10,8',
  '; CONFIG_BLOCK_END', 'T0', '; MACHINE_START_GCODE_END',
  ...[1, 2].flatMap((n) => [
    '; CHANGE_LAYER', `; Z_HEIGHT: ${n * 0.2}`, '; OBJECT_ID: 7', ...wall(6000), 'M620 S2A', 'T2', 'M621 S2A',
    '; OBJECT_ID: 9', ...wall(3000), 'M620 S0A', 'T0', 'M621 S0A',
  ]),
  '; MACHINE_END_GCODE_START', 'T65535', '; CHANGE_LAYER',
].join('\n')

describe('settings', () => {
  it('splits texts as Bambu Studio joins them', () => {
    expect(texts('"A \\"one\\"";;"B; two";Three')).toEqual(['A "one"', '', 'B; two', 'Three'])
    expect(texts('')).toEqual([''])
  })

  it('gives each filament its own walls, values and PrintTools', async () => {
    const plate = await sliced(new Blob([twoTools]))
    expect(plate.filaments.map((f) => [f.number, f.preset, f.grams, f.tools])).toEqual([[1, 'A one', 1.5, ['0']], [3, 'Three', 2.5, ['2', '3']]])
    expect(filamentValues(plate.config, 'nozzle_temperature', 3)).toEqual(['220', '230'])
    expect(filamentValues(plate.config, 'slow_down_layer_time', 3)).toEqual(['8'])
    expect(plate.layers).toHaveLength(2)
    expect(plate.layers[1]!.walls.map((w) => [w.filament, w.speed])).toEqual([[1, 100], [3, 50]])
  })

  it('works out the plastic of each filament with its own diameter', async () => {
    const thick = await sliced(new Blob([twoTools.replace('= 1.75,1.75,1.75', '= 1.75,1.75,2.85')]))
    const [thin, tpu] = thick.layers[1]!.walls
    expect(tpu!.section / thin!.section).toBeCloseTo((2.85 / 1.75) ** 2)
  })
})

// the speeds measured in the same two files with a separate script when they were sliced
it('reads the outer wall speeds and jumps of a stock slice and of one with even walls', async () => {
  const speeds = (layers: { speed: number | null }[], from: number, to: number) =>
    layers.slice(from - 1, to).map((l) => Math.round(l.speed!))
  const stock = await sliced(await open('step'))
  expect(stock.printTime).toBe('17m 48s')
  expect(speeds(stock.layers, 1, 4)).toEqual([50, 159, 159, 113])
  expect(speeds(stock.layers, 24, 26)).toEqual([113, 132, 159])
  expect(speeds(stock.layers, 95, 100)).toEqual([27, 87, 63, 63, 63, 72])
  expect(jumps(stock.layers).map((j) => j.layer)).toEqual([4, 26, 96, 97])
  const even = await sliced(await open('step-even-walls'))
  expect(speeds(even.layers, 1, 4)).toEqual([50, 36, 155, 159])
  expect(speeds(even.layers, 95, 100)).toEqual([20, 25, 27, 29, 30, 31])
})

it('knows a round wall again when its seam moved', async () => {
  // a circle of 10 mm around 0,0 in two arcs, from the right in one layer and from the back in the next
  const arcs = ['G1 X10 Y0 F60000', 'G1 F9540', 'G3 X-10 Y0 I-10 J0 E1', 'G3 X10 Y0 I10 J0 E1', 'G1 X0 Y0 F60000']
  const moved = ['G1 X0 Y10 F60000', 'G1 F4800', 'G2 X0 Y-10 I0 J-10 E1', 'G2 X0 Y10 I0 J10 E1', 'G1 X0 Y0 F60000']
  const head = twoTools.split('\n').slice(0, twoTools.split('\n').indexOf('; CHANGE_LAYER'))
  const layers = [arcs, arcs, moved].flatMap((walls, i) => ['; CHANGE_LAYER', `; Z_HEIGHT: ${(i + 1) * 0.2}`, '; FEATURE: Outer wall', ...walls])
  const { layers: found } = await sliced(new Blob([[...head, ...layers].join('\n')]))
  expect(jumps(found).map((j) => [j.layer, j.from, j.to])).toEqual([[3, 159, 80]])
})

describe('files that are no sliced plate', () => {
  it.each<[string, () => Promise<Blob>, RegExp]>([
    ['text', async () => new Blob(['hello']), /no sliced plate/],
    ['a cut-off package', async () => (await open('box')).slice(0, 9000), /damaged/],
    ['a package without a plate', async () => new Blob([new Uint8Array([0x50, 0x4b, 5, 6, ...Array(18).fill(0)])]), /not sliced/],
    ['a file of another slicer', async () => new Blob([twoTools.replace('; BambuStudio 02.09.02.65', '; generated by OrcaSlicer 2.4.0')]), /Bambu Studio only/],
    ['one endless line', async () => new Blob(['x'.repeat(3 * 1024 * 1024)]), /not look like G-code/],
  ])('%s', async (_, file, message) => {
    const error = await read(await file(), none).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ReadError)
    expect((error as Error).message).toMatch(message)
  })

  it('stops at the size limit whatever the package claims', async () => {
    const zeros = new Blob(['\n'.repeat(500_000)]).stream()
    await expect(eachLine(zeros, none, none, 1000)).rejects.toThrow(/larger than/)
  })
})
