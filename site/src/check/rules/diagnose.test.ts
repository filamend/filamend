import { describe, expect, it } from 'vitest'
import { stock } from '../data/index.ts'
import { settings } from '../data/settings.ts'
import { edited, type Slice } from '../fixtures/open.ts'
import { read } from '../read/index.ts'
import type { Entry } from '../../tune/log.ts'
import { type Defect, defects, diagnose, rules } from './diagnose.ts'
import { check } from './index.ts'

const sliced = async (slice: Slice, changed: Record<string, string>) => (await read(await edited(slice, changed), () => undefined)).sliced
const names = (keys: string[]) => keys.map((key) => settings[key]!.name)
const x1 = { printer_settings_id: 'Bambu Lab X1 Carbon 0.4 nozzle' }

it('has a rule for every defect', () => {
  expect([...new Set(rules.map((r) => r.defect))].sort()).toEqual(Object.keys(defects).sort())
})

describe.each(rules)('$id', (rule) => {
  const { slice, settings: changed, changes } = rule.case

  it('has its proof', () => {
    expect(rule.source.url).toMatch(/^https:\/\//)
    expect(rule.printers.length).toBeGreaterThan(0)
    expect(stock.printers).toEqual(expect.arrayContaining(rule.printers))
    expect(Array.isArray(rule.prints)).toBe(true)
    expect(changes.length).toBeGreaterThan(0)
  })

  it.each(rule.printers)('passes its golden case on %s', async (printer) => {
    const file = await sliced(slice as Slice, { ...changed, printer_settings_id: printer })
    expect(diagnose(file, stock, rule.defect).changes.map((c) => c.fix.name)).toEqual(names(changes))
  })

  it('gives "not known" on another printer', async () => {
    const answer = diagnose(await sliced(slice as Slice, { ...changed, ...x1 }), stock, rule.defect)
    expect(answer.changes).toEqual([])
    expect(answer.unchecked[0]!.because).toMatch(/H3C only.*X1 Carbon/)
  })
})

it.each(Object.keys(defects) as Defect[])('gives "not known" for %s on a file with nothing to find', async (defect) => {
  expect(diagnose(await sliced('box', {}), stock, defect)).toEqual({ changes: [], unchecked: [] })
})

const tested = (what: Entry['what'], value: string): Entry => ({
  id: what,
  spool: 'pla',
  at: '2026-12-01T00:00:00Z',
  what,
  old: null,
  new: value,
  reason: '',
  place: { variant: 'Direct Drive Standard', nozzle: '0.4', plate: 'Textured PEI Plate', layer: '0.2' },
  takes: null,
  studio: '',
  photo: null,
})

it('leaves a value alone that the tuning log holds as tested', async () => {
  const spool = { id: 'pla', maker: 'Bambu', product: 'PLA Basic', preset: '', color: '#000000', name: '', added: '' }
  const log = { spools: [spool], entries: [tested('filament_retraction_length', '0.2'), tested('elefant_foot_compensation', '0')] }
  const file = await sliced('box', { filament_retraction_length: '0.2', elefant_foot_compensation: '0' })
  for (const defect of ['stringing', 'elephant-foot'] as const) {
    expect(diagnose(file, stock, defect).changes).toHaveLength(1)
    expect(diagnose(file, stock, defect, log)).toEqual({ changes: [], unchecked: [] })
  }
})

it('sends a value back that was tested on another hotend only', async () => {
  const spool = { id: 'pla', maker: 'Bambu', product: 'PLA Basic', preset: '', color: '#000000', name: '', added: '' }
  const log = { spools: [spool], entries: [tested('filament_retraction_length', '0.2')] }
  const file = await sliced('box', {
    filament_self_index: '1,1',
    filament_extruder_variant: '"Direct Drive Standard";"Direct Drive High Flow"',
    filament_retraction_length: '0.2,0.2',
  })
  expect(diagnose(file, stock, 'stringing', log).changes).toHaveLength(1)
})

it('names the stock print preset that your own one is based on', async () => {
  const own = { print_settings_id: 'Mine', inherits_group: '"0.20mm Standard @BBL H3C";;', elefant_foot_compensation: '0' }
  expect(diagnose(await sliced('box', own), stock, 'elephant-foot').changes[0]!.finding.evidence).toContain('for "0.20mm Standard @BBL H3C" is 0.15 mm')
})

it('says nothing about the chamber when another filament heats it', async () => {
  const abs = '"Bambu ABS @BBL H3C"'
  const chamber = async (temperatures: string) =>
    diagnose(await sliced('two-filaments', { filament_settings_id: `${abs};${abs}`, chamber_temperatures: temperatures }), stock, 'splitting').changes.filter(
      (c) => c.rule.low,
    )
  expect(await chamber('0,60')).toEqual([])
  expect(await chamber('0,0')).toHaveLength(2)
})

it("takes nil as the printer's own retraction length", async () => {
  const answer = async (printers: string) =>
    diagnose(await sliced('box', { filament_retraction_length: 'nil', retraction_length: printers }), stock, 'stringing').changes
  expect(await answer('0.6')).toEqual([])
  expect((await answer('0.2'))[0]!.finding.evidence).toMatch(/^It is 0\.2 mm\./)
})

it('says nothing about the overhang fan when it is not forced', async () => {
  const file = await sliced('box', { overhang_fan_speed: '40', enable_overhang_bridge_fan: '0' })
  expect(diagnose(file, stock, 'overhangs')).toEqual({ changes: [], unchecked: [] })
})

it('says what it could not check', async () => {
  const none = { nozzle_temperature: '', nozzle_temperature_initial_layer: '' }
  const answer = diagnose(await sliced('box', none), stock, 'stringing')
  expect(answer.changes).toEqual([])
  expect(answer.unchecked.map((s) => s.because)).toEqual(['The file does not hold the nozzle temperature.'])
})

it('counts a finding beyond the five shown', async () => {
  const wrong = '"Bambu PLA Basic @BBL H3C 0.2 nozzle"'
  const file = await sliced('two-filaments', {
    print_settings_id: '0.10mm Standard @BBL H3C 0.2 nozzle',
    filament_settings_id: `${wrong};${wrong}`,
    nozzle_temperature: '180,180',
    textured_plate_temp: '20,20',
    textured_plate_temp_initial_layer: '20,20',
  })
  expect(check(file, stock).findings.map((f) => f.rule)).not.toContain('plate')
  expect(diagnose(file, stock, 'warping').changes.length).toBeGreaterThan(0)
})
