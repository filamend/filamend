import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import type { Log } from '../../tune/log.ts'
import { stock } from '../data/index.ts'
import { edited, type Slice } from '../fixtures/open.ts'
import { read } from '../read/index.ts'
import { rules } from '../rules/diagnose.ts'
import { savedHtml } from './saved.ts'

const BAD = `<img src=x onerror="alert(1)">&'`
const AS_TEXT = '&#60;img src=x onerror=&#34;alert(1)&#34;&#62;&#38;&#39;'

const html = async (slice: Slice, changed: Record<string, string>, defect = rules[0]!.defect, note = '', photos: string[] = [], log?: Log) => {
  const { sliced } = await read(await edited(slice, changed), () => undefined)
  return savedHtml({ date: '2027-01-01', file: `${BAD}.gcode.3mf`, sliced, stock, defect, log, note, photos })
}

describe('the saved diagnosis', () => {
  it('shows HTML in a file name, preset name or note as text', async () => {
    const out = await html('box', { print_settings_id: BAD }, 'stringing', BAD)
    expect(out).not.toContain('<img')
    expect(out).toContain(`<dt>Print preset</dt><dd>${AS_TEXT}</dd>`)
    expect(out).toContain(`<p class="note">${AS_TEXT}</p>`)
    expect(out).toContain(`<dt>File</dt><dd>${AS_TEXT}.gcode.3mf</dd>`)
  })

  it('marks advice without a print, with its source', async () => {
    const rule = rules[0]!
    const out = await html(rule.case.slice as Slice, rule.case.settings, rule.defect)
    expect(out).not.toContain('Next change: not known')
    expect(out).toContain('This rule is not tried on a print.')
    expect(out).toContain(`<a href="${rule.source.url}">`)
  })

  it('gives the advice of the page: a value below stock is named, a tested one is not', async () => {
    const low = { elefant_foot_compensation: '0' }
    const out = await html('box', low, 'elephant-foot')
    expect(out).not.toContain('Next change: not known')
    expect(out).not.toContain('undefined')
    const log: Log = {
      spools: [{ id: 'pla', maker: 'Bambu', product: 'PLA Basic', preset: '', color: '#000000', name: '', added: '' }],
      entries: [
        {
          id: 'foot',
          spool: 'pla',
          at: '2026-12-01T00:00:00Z',
          what: 'elefant_foot_compensation',
          old: null,
          new: '0',
          reason: '',
          place: { variant: 'Direct Drive Standard', nozzle: '0.4', plate: 'Textured PEI Plate', layer: '0.2' },
          takes: null,
          studio: '',
          photo: null,
        },
      ],
    }
    expect(await html('box', low, 'elephant-foot', '', [], log)).toContain('Next change: not known')
  })

  it('says "not known" where there is no advice', async () => {
    expect(await html('box', {}, 'stringing')).toContain('<h2>Next change: not known</h2>')
  })

  it('has no script, allows only its own styles and photos, and holds the photos', async () => {
    const out = await html('box', {}, 'stringing', '', ['data:image/jpeg;base64,AAAA'])
    const style = /<style>([\s\S]*?)<\/style>/.exec(out)![1]!
    const hash = createHash('sha256').update(style).digest('base64')
    expect(out).toContain(`content="default-src 'none'; style-src 'sha256-${hash}'; img-src data:; base-uri 'none'; form-action 'none'"`)
    expect(out).not.toContain('<script')
    expect(out).toContain('<img src="data:image/jpeg;base64,AAAA" alt="Your photo 1">')
  })
})
