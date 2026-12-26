import { readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'
import { edited } from '../check/fixtures/open.ts'
import { read as readSlice } from '../check/read/index.ts'
import { entries, unpack } from '../check/read/zip.ts'
import { before } from './data.ts'
import { COMPENSATIONS, cube, pick, project } from './foot.ts'
import { counting, type Entry, line, type Log, LogError, merge, type Place, read, type Spool, takeBack, type Tuned, write } from './log.ts'
import { match } from './match.ts'
import { flowTest, missing, testOf, tunedName } from './tests.ts'

const place: Place = { variant: 'Direct Drive Standard', nozzle: '0.4', plate: 'Textured PEI Plate', layer: '0.2' }
const spool: Spool = { id: 's1', maker: 'SUNLU', product: 'PLA+ 2.0 HQ', preset: 'SUNLU PLA+ 2.0 HQ', color: '#d0402b', name: 'Red', added: '2026-12-26T09:00:00.000Z' }
let hour = 0
const result = (what: Tuned, value: string, old: string): Entry => ({
  ...line({ spool: spool.id, what, old, new: value, reason: 'test', place, studio: '02.09.02.65', photo: null }, []),
  at: new Date(Date.UTC(2026, 11, 26, hour++)).toISOString(),
})
const logOf = (...lines: Entry[]): Log => ({ spools: [spool], entries: lines })

describe('the sums', () => {
  const work = (what: Exclude<Tuned, 'elefant_foot_compensation'>, values: Record<string, string>) =>
    testOf(what, spool, place, (of) => before(of, spool.preset, place)).work(values)
  it.each<[string, Parameters<typeof work>, string]>([
    ['temperature: the number on the block', ['nozzle_temperature', { block: '215' }], '215'],
    ['flow limit: 10 % under where it fails, rounded down', ['filament_max_volumetric_speed', { start: '5', step: '0.5', height: '23' }], '14.8'],
    ['flow ratio: both plates', ['filament_flow_ratio', { ratio: '0.98', coarse: '5', fine: '-3' }], '0.998'],
    ['flow ratio: first plate only', ['filament_flow_ratio', { ratio: '0.98', coarse: '-5', fine: '' }], '0.931'],
    ['retraction: one step per mm from 0.4 mm on', ['filament_retraction_length', { start: '0', step: '0.1', height: '7.4' }], '0.7'],
    ['retraction: clean from the start', ['filament_retraction_length', { start: '0', step: '0.1', height: '0' }], '0.2'],
  ])('%s', (_, [what, values], value) => {
    expect(work(what, values)).toMatchObject({ value })
  })
  it.each<[string, Parameters<typeof work>, RegExp]>([
    ['above the maker’s range', ['nozzle_temperature', { block: '250' }], /^Outside 205 to 245 °C/],
    ['below the maker’s range', ['nozzle_temperature', { block: '200' }], /^Outside 205 to 245 °C/],
    ['a flow value from a print that was bad from the plate on', ['filament_max_volumetric_speed', { start: '0.8', step: '0.1', height: '0' }], /starting at 0\.4/],
    ['more flow than any filament takes', ['filament_max_volumetric_speed', { start: '5', step: '5', height: '40' }], /^Over 60/],
    ['more retraction than Bambu advises', ['filament_retraction_length', { start: '0', step: '0.1', height: '30' }], /Dry the spool/],
  ])('refuses %s', (_, [what, values], problem) => {
    expect(work(what, values)).toEqual({ problem: expect.stringMatching(problem) })
  })
})

it('starts the flow test below the stock limit and ends far enough above it', () => {
  // 0.2 mm nozzle, Generic PLA (Bambu allows 21 to 22 for the same filaments elsewhere), the highest one
  expect([1.6, 12, 40].map(flowTest)).toEqual([
    { start: '0.8', end: '4', step: '0.1' },
    { start: '6', end: '30', step: '0.8' },
    { start: '20', end: '60', step: '1.3' },
  ])
})

describe('the elephant foot test', () => {
  const rows = (...bottoms: string[]) => bottoms.map((bottom) => ({ bottom, middle: '20.00' }))
  it('takes the smallest foot that is not under size', () => {
    expect(pick(rows('20.30', '20.12', '20.04', '19.95', '19.80'))).toMatchObject({ value: '0.15' })
    expect(pick(rows('20.30', '20.12', '20.08', '19.95', '19.80'))).toMatchObject({ value: '0.15', says: [expect.stringMatching(/0\.08 mm are left/)] })
    expect(pick(rows('20.30', '20.12', '20.04', '19.95', ''))).toBeUndefined()
    expect(pick(rows('20.01', '19.95', '19.90', '19.85', '19.80'))).toMatchObject({ value: '0', says: ['No compensation needed.'] })
    expect(pick(rows('19.95', '19.94', '19.93', '19.92', '19.91'))).toEqual({ problem: expect.stringMatching(/Measure again/) })
    expect(pick(rows('2.03', '20.12', '20.04', '19.95', '19.8'))).toHaveProperty('problem')
  })
  it('takes the smaller compensation when only noise speaks for a bigger one', () => {
    expect(pick(rows('20.20', '20.10', '20.01', '20.02', '20.00'))).toMatchObject({ value: '0.15', says: ['The smallest value that is enough.'] })
  })
  it('makes closed cubes that face outward', () => {
    for (let grooves = 1; grooves <= COMPENSATIONS.length; grooves++) {
      const { points, faces } = cube(grooves)
      const edges = faces.flatMap(([a, b, c]) => [`${a} ${b}`, `${b} ${c}`, `${c} ${a}`])
      expect(new Set(edges).size).toBe(edges.length)
      const all = new Set(edges)
      expect(edges.filter((edge) => !all.has(edge.split(' ').reverse().join(' ')))).toEqual([])
      const volume = faces.reduce((sum, [a, b, c]) => {
        const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = [points[a]!, points[b]!, points[c]!]
        return sum + (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6
      }, 0)
      expect(volume).toBeCloseTo(8000 - grooves * 2 * 20)
    }
  })
  it('gives each cube its own compensation in the project file', async () => {
    const file = project()
    const members = await entries(file)
    expect(members.map(({ name }) => name)).toEqual(['[Content_Types].xml', '_rels/.rels', '3D/3dmodel.model', 'Metadata/model_settings.config'])
    const settings = await new Response(await unpack(file, members[3]!)).text()
    expect([...settings.matchAll(/<object id="(\d)">.*?elefant_foot_compensation" value="([\d.]+)"/g)].map(([, id, value]) => [id, value])).toEqual(
      COMPENSATIONS.map((value, i) => [String(i + 1), value]),
    )
  })
})

describe('take back', () => {
  const take = (log: Log, entry: Entry): Log => ({ ...log, entries: [...log.entries, takeBack(log, entry)] })
  const value = (log: Log) => counting(log, spool.id, 'nozzle_temperature', place)?.new
  it('restores the earlier value, then the one from before the first test', () => {
    const [first, second] = [result('nozzle_temperature', '215', '220'), result('nozzle_temperature', '210', '215')]
    let log = logOf(first, second)
    log = take(log, second)
    expect(value(log)).toBe('215')
    expect(log.entries.at(-1)).toMatchObject({ old: '210', new: '215', takes: second.id })
    log = take(log, first)
    expect(value(log)).toBeUndefined()
    expect(log.entries.at(-1)).toMatchObject({ old: '215', new: '220' })
    expect(log.entries).toHaveLength(4)
    expect(log.entries.slice(0, 2)).toEqual([first, second])
  })
  it('of an earlier line leaves the later one counting', () => {
    const [first, second] = [result('nozzle_temperature', '215', '220'), result('nozzle_temperature', '210', '215')]
    expect(value(take(logOf(first, second), first))).toBe('210')
  })
})

it('counts a new result also after a clock that was four years ahead', () => {
  const early = { ...result('nozzle_temperature', '235', '215'), at: '2030-12-26T09:00:00.000Z' }
  const next = line({ spool: spool.id, what: 'nozzle_temperature', old: '235', new: '220', reason: 'test', place, studio: '02.09.02.65', photo: null }, [early])
  expect(counting(logOf(early, next), spool.id, 'nozzle_temperature', place)?.new).toBe('220')
})

it('asks again for a test from before the temperature changed, and only for tests at this place', () => {
  const flow = result('filament_flow_ratio', '0.97', '0.98')
  const log = logOf(flow, result('nozzle_temperature', '215', '220'))
  const names = (at: Place) => missing(log, spool, at).map(({ what, again }) => (again ? `${what} again` : what))
  expect(names(place)).toEqual(['filament_max_volumetric_speed', 'filament_flow_ratio again', 'filament_retraction_length', 'elefant_foot_compensation'])
  expect(names({ ...place, variant: 'Direct Drive High Flow' })).toHaveLength(5)
})

describe('export and import', () => {
  it('opens a file of version 1, in every later version too', async () => {
    const file = await readFile(new URL('./fixtures/log-v1.json', import.meta.url), 'utf8')
    const log = read(file)
    expect(log.spools).toHaveLength(1)
    expect(log.entries.map(({ what, new: value }) => `${what} ${value}`)).toEqual(['dried 2026-12-24', 'nozzle_temperature 215', 'nozzle_temperature 220'])
    expect(read(write(log))).toEqual(log)
  })
  it('adds what is new, keeps what is here', () => {
    const [mine, both, theirs] = [result('nozzle_temperature', '215', '220'), result('filament_flow_ratio', '0.97', '0.98'), result('filament_retraction_length', '0.6', '0.8')]
    const merged = merge(logOf(mine, both), read(write(logOf({ ...both, new: '1.5' }, theirs))))
    expect(merged).toEqual({ add: { spools: [], entries: [theirs] }, same: 1, differ: 1 })
  })
  it.each<[string, string, RegExp]>([
    ['another file', '{"a":1}', /not a Filamend tuning log/],
    ['a file cut off in the middle', '{"filamend":"tuning log","ver', /damaged/],
    ['a file that is no JSON', 'G28', /not a Filamend tuning log/],
    ['a newer version', '{"filamend":"tuning log","version":2}', /newer version/],
    ['a photo from a server', write(logOf({ ...result('nozzle_temperature', '215', '220'), photo: 'https://example.com/a.jpg' })), /damaged/],
    ['a value that is no number', write(logOf(result('nozzle_temperature', '<b>', '220'))), /damaged/],
  ])('refuses %s', (_, file, message) => {
    expect(() => read(file)).toThrow(message)
    expect(() => read(file)).toThrow(LogError)
  })
  it('refuses a line without its spool', () => {
    expect(() => merge({ spools: [], entries: [] }, { spools: [], entries: [result('nozzle_temperature', '215', '220')] })).toThrow(LogError)
  })
})

it('tells the check where a sliced file differs from the tested values', async () => {
  const { sliced } = await readSlice(await edited('box', { filament_settings_id: '"SUNLU PLA+ 2.0 HQ @H3C 0.4 nozzle"', nozzle_temperature: '220', filament_flow_ratio: '0.98' }), () => undefined)
  const log = logOf(result('nozzle_temperature', '215', '220'), result('filament_flow_ratio', '0.98', '0.95'))
  expect(match(sliced, log)).toMatchObject([{ filament: 1, tested: 2, different: [{ name: 'Nozzle, other layers', file: '220 °C', tested: '215 °C' }] }])
  expect(match(sliced, { ...log, spools: [{ ...spool, product: 'PETG' }] })).toEqual([])
  const other = await readSlice(await edited('box', { filament_settings_id: '"SUNLU PLA+ 2.0 HQ"', printer_settings_id: 'Bambu Lab X1 Carbon 0.4 nozzle', inherits_group: undefined }), () => undefined)
  expect(match(other.sliced, log)).toEqual([])
})

it('names a preset so that Bambu Studio saves it, and the check still finds the spool', async () => {
  const slash = { ...spool, maker: 'colorFabb', product: 'PLA/PHA "\\' }
  const name = tunedName(slash, place)
  expect(name).toBe('colorFabb PLA-PHA -- @tuned 0.4')
  const { sliced } = await readSlice(await edited('box', { filament_settings_id: `"${name}"`, nozzle_temperature: '220' }), () => undefined)
  expect(match(sliced, { spools: [slash], entries: [result('nozzle_temperature', '215', '220')] })).toMatchObject([{ filament: 1, tested: 1 }])
})
