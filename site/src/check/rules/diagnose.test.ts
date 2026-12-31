import { describe, expect, it } from 'vitest'
import { stock } from '../data/index.ts'
import { settings } from '../data/settings.ts'
import { edited, type Slice } from '../fixtures/open.ts'
import { read } from '../read/index.ts'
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
