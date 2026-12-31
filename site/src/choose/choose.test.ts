import { describe, expect, it } from 'vitest'
import { ReadError } from '../check/read/index.ts'
import { ball, block, frame, hook, mesh, stl, type Triangles, zip } from './fixtures/shapes.ts'
import { examine, type Model } from './index.ts'
import { modelKind, readModel } from './read/index.ts'
import { choose, type Purpose } from './rules/index.ts'

const none = () => undefined
const open = async (file: Blob, part?: number): Promise<Model> => examine(file, (await modelKind(file))!, none, part)
const notes = async (file: Blob, purpose: Purpose = 'everyday') => choose((await open(file)).measures, purpose, 'PLA').notes
const size = ({ measures }: Model) => measures.stands[0]!.size.map((side) => Number(side.toFixed(2)))

/** An upright post with an arm on one side, or on both. */
const post = block([0, 0, 0], [20, 20, 60])
const cube = block([0, 0, 0], [40, 40, 20])
const insideOut = cube.flatMap((_, i) => (i % 3 ? [] : cube.slice(-3 - i, cube.length - i)))

describe('rules', () => {
  // each shape breaks one rule; the block breaks none
  it.each<[string, Triangles[], Purpose, string[]]>([
    ['a block', [cube], 'load', []],
    ['400 mm in every direction', [block([0, 0, 0], [400, 400, 400])], 'everyday', ['size: Too big for the printer: 400 mm']],
    ['a rod longer than the plate', [block([0, 0, 0], [400, 20, 20])], 'everyday', ['size: It only fits diagonally']],
    ['a post taller than the printer', [block([0, 0, 0], [90, 90, 328])], 'everyday', ['turn: Lay it on its back']],
    ['a part in inches', [block([0, 0, 0], [2, 2, 1])], 'everyday', ['size: Only 2 mm at its longest. Is that right?']],
    ['a block without one triangle', [cube.slice(9)], 'everyday', ['broken: The surface has holes']],
    ['a table on one leg', [block([0, 0, 0], [20, 20, 40]), block([-30, -30, 40], [50, 50, 45])], 'everyday', ['turn: Turn it upside down']],
    ['a cross', [post, block([-20, 0, 25], [0, 20, 35]), block([20, 0, 25], [40, 20, 35]), block([0, -20, 25], [20, 0, 35]), block([0, 20, 25], [20, 40, 35])], 'everyday', ['support: It needs supports']],
    ['a rim of 3 mm around an opening', [frame([[26, 0], [30, 0], [30, 20], [23, 20], [23, 14], [26, 14]])], 'everyday', []],
    ['a ceiling of 18 mm with a hole for a screw', [frame([[9, 0], [15, 0], [15, 20], [2, 20], [2, 10], [9, 10]])], 'everyday', []],
    ['a ceiling of 50 mm with that hole', [frame([[25, 0], [30, 0], [30, 20], [2, 20], [2, 10], [25, 10]])], 'everyday', ['turn: Turn it upside down']],
    ['a wall of 0.3 mm', [block([0, 0, 0], [40, 40, 2]), block([10, 10, 2], [30, 10.3, 12])], 'everyday', ['thin: Some walls are too thin to print']],
    ['a wall of 1.5 mm that carries load', [block([0, 0, 0], [60, 1.5, 8])], 'load', ['thin: Thicker walls would make it stronger']],
    ['a ball', [ball(20)], 'everyday', ['support: It needs supports']],
    ['a round rod that stands as well as it lies', [frame([[0, 0], [15, 0], [15, 200], [0, 200]], 48)], 'everyday', []],
    ['a block that is inside out', [insideOut], 'everyday', []],
    ['the same wall in everyday use', [block([0, 0, 0], [60, 1.5, 8])], 'everyday', []],
  ])('%s', async (_, parts, purpose, wanted) => {
    expect((await notes(stl(...parts), purpose)).map(({ rule, title }) => `${rule}: ${title}`)).toEqual(wanted)
  })

  it('names the side to lay a part on, as seen from the front', async () => {
    // an L whose long side stands on the right: flat on its right side it needs nothing
    const right = stl(block([30, 0, 0], [40, 40, 100]), block([0, 0, 50], [30, 40, 60]))
    expect((await notes(right)).map((n) => n.title)).toEqual(['Lay it on its right side'])
    const back = stl(block([0, 30, 0], [40, 40, 100]), block([0, 0, 50], [40, 30, 60]))
    expect((await notes(back)).map((n) => n.title)).toEqual(['Lay it on its back'])
  })

  it('names all good sides for a part that carries load', async () => {
    // a T on its head's edge: it can lie on its back or its front
    const arm = stl(block([0, 0, 0], [10, 20, 60]), block([10, 0, 25], [60, 20, 35]))
    const [turn] = await notes(arm, 'load')
    expect(turn!.text).toMatch(/prints as well .*on its (back|front).* Take the side where the pull runs along the layers/)
  })

  it('takes the level from the purpose, and Default for TPU', async () => {
    const { measures } = await open(stl(cube))
    const level = (purpose: Purpose, material: 'PLA' | 'TPU') => choose(measures, purpose, material).level
    expect([level('looks', 'PLA'), level('everyday', 'PLA'), level('load', 'PLA')]).toEqual(['0.16mm High Quality', '0.20mm Default', '0.20mm Strong'])
    expect([level('looks', 'TPU'), level('load', 'TPU')]).toEqual(['0.20mm Default', '0.20mm Default'])
    // the thin plate has most of the wall area, but the peg carries the load
    const peg = await open(stl(block([0, 0, 0], [80, 1.6, 120]), block([35, 1.6, 80], [45, 41.6, 90])))
    expect(peg.measures.walls.under18).toBeGreaterThan(0.9)
    expect(choose(peg.measures, 'load', 'PLA').level).toBe('0.20mm Strong')
  })
})

// Bambu Studio 2.9.2's forecast in minutes, without the start, and grams for the hook as it hangs, Generic PLA
it('estimates time and filament of the hook close to its slices', async () => {
  const { estimates } = await open(await hook())
  const sliced = {
    '0.24mm Draft': [45.9, 14.7],
    '0.20mm Default': [56.1, 16.1],
    '0.16mm Default': [68.7, 16.5],
    '0.16mm High Quality': [72.2, 16],
    '0.12mm High Quality': [94, 15.5],
    '0.08mm High Quality': [141.1, 16.4],
    '0.20mm Strong': [69.1, 28.9],
  } as const
  for (const [level, [minutes, grams]] of Object.entries(sliced)) {
    const { PLA } = estimates![level as keyof typeof sliced]
    expect(Math.abs(PLA.minutes / minutes - 1), `${level}: ${PLA.minutes} min`).toBeLessThan(0.15)
    expect(Math.abs(PLA.grams / grams - 1), `${level}: ${PLA.grams} g`).toBeLessThan(0.15)
  }
})

describe('files', () => {
  it('reads a text STL like a binary one', async () => {
    const facets = Array.from({ length: 12 }, (_, t) => {
      const corner = (k: number) => `vertex ${cube.slice(t * 9 + k * 3, t * 9 + k * 3 + 3).map((v) => v.toExponential(4)).join(' ')}`
      return `facet normal 0 0 0\r\n outer loop\r\n  ${corner(0)}\r\n  ${corner(1)}\r\n  ${corner(2)}\r\n endloop\r\nendfacet`
    })
    const text = new Blob([`solid cube\r\n${facets.join('\r\n')}\r\nendsolid cube`])
    expect((await open(text)).estimates).toEqual((await open(stl(cube))).estimates)
  })

  /** A project as Bambu Studio writes it: shapes in files of their own, names and plates beside them. */
  const project = zip({
    '3D/3dmodel.model': `<?xml version="1.0"?><model unit="inch" xmlns:p="x"><resources>
      <object id="1" type="model"><components><component p:path="/3D/Objects/a.model" objectid="7" transform="2 0 0 0 1 0 0 0 -1 5 5 5"/><component p:path="/3D/Objects/a.model" objectid="8"/></components></object>
      <object id="2" name="a &gt; b"><metadata name="note" value="1 > 0"/>${mesh(block([0, 0, 0], [1, 1, 1]))}</object></resources>
      <build><item objectid="1" transform="0 1 0 -1 0 0 0 0 1 100 0 0"/><item objectid="1" transform="0 1 0 -1 0 0 0 0 1 200 0 0"/><item objectid="2"/></build></model>`,
    '3D/Objects/a.model': `<model unit="inch"><resources><object id="7">${mesh(block([0, 0, 0], [1, 2, 3]))}</object><object id="8">${mesh(block([0, 0, 0], [9, 9, 9]))}</object></resources></model>`,
    'Metadata/model_settings.config': `<config><object id="1"><metadata key="name" value="Lid &amp; box"/><part id="7" subtype="normal_part"><metadata key="name" value="inner"/></part><part id="8" subtype="modifier_part"/></object>
      <plate><metadata key="plater_id" value="1"/><model_instance><metadata key="object_id" value="1"/><metadata key="instance_id" value="0"/></model_instance></plate>
      <plate><metadata key="plater_id" value="2"/><model_instance><metadata key="object_id" value="2"/><metadata key="instance_id" value="0"/></model_instance></plate></config>`,
  })

  it('reads the units, places and names of a 3MF, and one part at a time', async () => {
    const first = await open(project)
    // the copy on the same side is no part of its own, and the modifier is no plastic
    expect(first.parts).toEqual(['1. Lid & box, plate 1', '2. a > b, plate 2'])
    // 1 x 2 x 3 inches, twice as wide, mirrored, then a quarter turn
    expect(size(first)).toEqual([50.8, 50.8, 76.2])
    expect(first.measures.stands[0]!.contact).toBeCloseTo(50.8 ** 2, 0)
    expect(size(await open(project, 1))).toEqual([25.4, 25.4, 25.4])
  })

  const model = (resources: string) => zip({ '3D/3dmodel.model': `<model><resources>${resources}</resources><build><item objectid="1"/></build></model>` })
  const twice = (id: number) => `<object id="${id}"><components>${`<component objectid="${id + 1}"/>`.repeat(9)}</components></object>`
  it.each<[string, Blob, RegExp]>([
    ['a STEP file', new Blob(['ISO-10303-21;\nHEADER;']), /STEP/],
    ['a package without a model', zip({ 'hello.txt': 'hello' }), /no model and no sliced plate/],
    ['a cut-off STL', new Blob(['solid a\nfacet normal 0 0 1\nouter loop\nvertex 1 2 3\n']), /cut off/],
    ['a corner that is no number', stl([...cube.slice(0, -1), NaN]), /damaged/],
    ['a triangle without its corner', model('<object id="1"><mesh><vertices><vertex x="1" y="1" z="1"/></vertices><triangles><triangle v1="0" v2="0" v3="4"/></triangles></mesh></object>'), /damaged/],
    ['a shape inside itself', model('<object id="1"><components><component objectid="1"/></components></object>'), /damaged/],
    ['shapes that multiply', model([1, 2, 3, 4, 5, 6].map(twice).join('') + `<object id="7">${mesh(cube)}</object>`), /damaged/],
    ['an empty STL', new Blob(['solid a\nendsolid a\n']), /no model/],
  ])('refuses %s', async (_, file, message) => {
    const error = await readModel(file, (await modelKind(file)) ?? 'stl', none).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ReadError)
    expect((error as Error).message).toMatch(message)
  })

  it('reads a name full of ">" in one go', async () => {
    const name = '>'.repeat(100_000)
    const started = performance.now()
    const { parts } = await open(model(`<object id="1" name="${name}">${mesh(cube)}</object>`))
    expect(parts[0]).toBe(`1. ${name.slice(0, 80)}`)
    // read again at every ">" it took 5 seconds
    expect(performance.now() - started).toBeLessThan(2000)
  })

  it('leaves sliced files to the check', async () => {
    expect(await modelKind(zip({ '3D/3dmodel.model': '<model/>', 'Metadata/plate_1.gcode': '; HEADER_BLOCK_START' }))).toBeUndefined()
    expect(await modelKind(new Blob([`; HEADER_BLOCK_START\n${'G1 X1 Y1 E1\n'.repeat(50)}`]))).toBeUndefined()
  })
})
