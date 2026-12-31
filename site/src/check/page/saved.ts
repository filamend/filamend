import type { Log } from '../../tune/log.ts'
import type { Stock } from '../data/index.ts'
import type { Sliced } from '../read/index.ts'
import { type Change, type Defect, type DefectRule, defects, diagnose } from '../rules/diagnose.ts'
import { changes, compared, printerOf } from '../rules/index.ts'

export interface Saved {
  date: string
  file: string
  sliced: Sliced
  stock: Stock
  defect: Defect
  /** The tuning log the page used, so that the file gives the same advice. */
  log: Log | undefined
  note: string
  /** data: addresses, drawn anew by `shrink`. */
  photos: string[]
}

const STYLE = `
body { max-width: 48rem; margin: 0 auto; padding: 1rem; font: 16px/1.5 system-ui, sans-serif; overflow-wrap: anywhere }
dt { font-weight: 600 }
dd { margin: 0 0 0.5rem }
table { border-collapse: collapse; width: 100% }
th, td { border: 1px solid #888; padding: 0.25rem 0.5rem; text-align: left; vertical-align: top }
img { display: block; max-width: 100%; margin: 0 0 1rem }
.note { white-space: pre-wrap }
`
/** The SHA-256 of STYLE: the policy allows these styles and no others. saved.test.ts checks it. */
const HASH = 'wsVkFvaXqooC8Fxc+d9Vh6y7lIOkrVskY5cSlYNnsf0='

const POLICY = `default-src 'none'; style-src 'sha256-${HASH}'; img-src data:; base-uri 'none'; form-action 'none'`

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

const link = ({ url, text }: DefectRule['source']) => `<a href="${escape(url)}">${escape(text)}</a>`

const proof = ({ prints }: DefectRule) =>
  prints.length === 0
    ? '<strong>This rule is not tried on a print.</strong>'
    : prints.map((url, i) => `<a href="${escape(url)}">Confirmed by print ${i + 1}</a>`).join(' ')

const advice = ({ rule, finding, fix }: Change) => `<p><strong>${escape(fix.name)}</strong> (${escape(fix.menu)})<br>
Now: ${escape(fix.now)}<br>
Change: ${escape(fix.change)}</p>
<p>Reason: ${escape(`${finding.title}. ${finding.where}. ${finding.evidence} ${finding.why ?? ''}`.trim())}</p>
<p>Source: ${link(rule.source)}<br>${proof(rule)}</p>`

/** The diagnosis as one HTML file without a script. Every text from the sliced file or the person is escaped. */
export function savedHtml({ date, file, sliced, stock, defect, log, note, photos }: Saved): string {
  const { changes: found, unchecked } = diagnose(sliced, stock, defect, log)
  const [first, ...queue] = found
  const { name, unfixable, note: hint } = defects[defect]
  const differ = changes(sliced, stock)
  const facts: [string, string][] = [
    ['Date', date],
    ['File', file],
    ['Printer', printerOf(sliced, stock) || 'not named'],
    ['Printer preset', sliced.config.printer_settings_id ?? 'not named'],
    ['Print preset', sliced.config.print_settings_id ?? 'not named'],
    ...sliced.filaments.map((f): [string, string] => [`Filament ${f.number} preset`, f.preset || 'not named']),
    ['Defect', name],
  ]
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${POLICY}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(`${name}: ${file}`)}</title>
<style>${STYLE}</style>
</head>
<body>
<h1>Diagnosis of a failed print</h1>
<dl>
${facts.map(([term, value]) => `<dt>${escape(term)}</dt><dd>${escape(value)}</dd>`).join('\n')}
</dl>
<h2>Next change: ${first ? escape(first.fix.name) : 'not known'}</h2>
${
  first
    ? advice(first)
    : `<p>The page has no setting in this file to name for it.</p>
${unchecked.length > 0 ? `<p>It could not check:</p>\n<ul>${unchecked.map((s) => `<li>${escape(`${s.what.join(', ')}: ${s.because}`)}</li>`).join('')}</ul>` : ''}`
}
${queue.length > 0 ? `<h2>Queue</h2>\n<p>If the next print still shows it, change these, one at a time.</p>\n<ol>${queue.map((c) => `<li>${advice(c)}</li>`).join('')}</ol>` : ''}
<p><strong>No setting fixes this:</strong> ${escape(unfixable)}</p>
${hint ? `<p>${escape(hint)}</p>` : ''}
<h2>Settings that differ from stock</h2>
${
  differ.length === 0
    ? `<p>${compared(sliced, stock) ? 'No difference found in the settings Filamend compares.' : 'Not compared: Filamend does not know the stock values of every preset in this file.'}</p>`
    : `<table>
<tr><th scope="col">Setting</th><th scope="col">In this file</th><th scope="col">Bambu's value</th></tr>
${differ.map((c) => `<tr><th scope="row">${escape(c.of === 'File' ? c.name : `${c.of}: ${c.name}`)}</th><td>${escape(c.now)}</td><td>${escape(c.stock ?? 'not in the data')}</td></tr>`).join('\n')}
</table>`
}
${note || photos.length > 0 ? '<h2>Your note and photos</h2>\n<p>They help your memory. They did not change the advice.</p>' : ''}
${note ? `<p class="note">${escape(note)}</p>` : ''}
${photos.map((src, i) => `<img src="${escape(src)}" alt="Your photo ${i + 1}">`).join('\n')}
</body>
</html>
`
}
