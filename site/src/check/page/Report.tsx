import useBaseUrl from '@docusaurus/useBaseUrl'
import { type ReactNode, useEffect, useMemo, useState } from 'react'
import type { Log } from '../../tune/log.ts'
import { match } from '../../tune/match.ts'
import { load } from '../../tune/store.ts'
import { stock } from '../data/index.ts'
import { plateName } from '../data/settings.ts'
import type { Filament, Read, Sliced } from '../read/index.ts'
import { changes, check, compared, type Finding, jumps, printerOf } from '../rules/index.ts'
import styles from './check.module.css'
import WallChart from './WallChart.tsx'

const version = (app: string) => app.replace(/\b0(\d)/g, '$1')

/** A link that keeps the result: it opens a new tab. */
export const Away = ({ to, children }: { to: string; children: ReactNode }) => (
  <a href={to} target="_blank" rel="noreferrer" title="Opens in a new tab">
    {children}
  </a>
)

const list = (all: string[]) => (all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : (all[0] ?? ''))

function Card({ finding }: { finding: Finding }) {
  return (
    <li className={styles.card}>
      <h3>{finding.title}</h3>
      <p className={styles.where}>{finding.where}</p>
      <p>{finding.evidence}</p>
      {finding.fixes.map((fix) => (
        <dl key={fix.name} className={styles.fix}>
          <div>
            <dt>Setting</dt>
            <dd>
              <strong>{fix.name}</strong>
              <span className={styles.menu}>{fix.menu}</span>
            </dd>
          </div>
          <div>
            <dt>Now</dt>
            <dd>{fix.now}</dd>
          </div>
          <div>
            <dt>Change</dt>
            <dd>{fix.change}</dd>
          </div>
        </dl>
      ))}
      <p>
        <strong>Why:</strong> {finding.why}
      </p>
      <p className={styles.source}>
        Source: {finding.source.url ? <Away to={finding.source.url}>{finding.source.text}</Away> : finding.source.text}
        {finding.unproven && <span className={styles.unproven}>{finding.unproven}</span>}
      </p>
    </li>
  )
}

const tools = (filaments: Filament[], diameter: string) => {
  const kinds = [...new Set(filaments.flatMap((f) => f.variants.map((v) => v.replace(/^Direct Drive /, ''))))].filter(Boolean)
  const count = new Set(filaments.flatMap((f) => f.tools)).size
  return `${count} × ${diameter} mm${kinds.length > 0 ? `, ${kinds.join(' and ')}` : ''}`
}

/** Whether the file uses the values that the tuning log of this browser found for its filaments. */
function Tested({ sliced }: { sliced: Sliced }) {
  const [log, setLog] = useState<Log>()
  const tune = useBaseUrl('/tune')
  useEffect(() => {
    // no log: the check works without it
    load().then(setLog, () => undefined)
  }, [])
  const matches = useMemo(() => (log ? match(sliced, log) : []), [log, sliced])
  if (matches.length === 0) return null
  return (
    <>
      <h2>Your tuning log</h2>
      {matches.map(({ filament, spool, different }, i) => (
        <div key={`${filament} ${spool.id}`} className={styles.note}>
          {matches[i - 1]?.filament !== filament && matches[i + 1]?.filament === filament && (
            <p>
              <strong>Filament {filament}: which of these spools is it?</strong> The file names only the product, {spool.maker} {spool.product}.
            </p>
          )}
          <h3>
            {filament}. <Away to={`${tune}#${spool.id}`}>{spool.name}</Away>
          </h3>
          {different.length === 0 ? (
            <p>The file uses the values you tested.</p>
          ) : (
            <ul>
              {different.map(({ name, menu, file, tested }) => (
                <li key={name}>
                  <strong>{name}:</strong> {file} in the file, {tested} in your log.
                  <span className={styles.menu}>{menu}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </>
  )
}

/** What the page found in one plate. */
export default function Report({ read: { sliced } }: { read: Read }): ReactNode {
  const { findings, more, checked, skipped, notes } = useMemo(() => check(sliced, stock), [sliced])
  const changed = useMemo(() => changes(sliced, stock), [sliced])
  const jumped = useMemo(() => jumps(sliced.layers), [sliced])
  const { config, filaments, layers } = sliced
  const printer = config.printer_settings_id ?? 'not named'
  const based = printerOf(sliced, stock)
  const height = layers.reduce((most, l) => Math.max(most, l.z), 0)
  return (
    <>
      {findings.length === 0 ? (
        <div className={styles.clean}>
          <h2>{skipped.length === 0 ? 'Nothing found' : 'Nothing found, but not everything could be checked'}</h2>
          <p>
            {checked.length > 0 && `Checked, and nothing wrong: ${list(checked)}. `}
            The page cannot see a wet spool or a dirty plate.
          </p>
        </div>
      ) : (
        <>
          <h2>{findings.length === 1 ? 'One thing to look at' : `${findings.length} things to look at`}</h2>
          <ol className={styles.cards}>
            {findings.map((finding) => (
              <Card key={finding.title} finding={finding} />
            ))}
          </ol>
          {more > 0 && <p>{more} less important {more === 1 ? 'one is' : 'ones are'} not shown. Fix these first, slice again and check again.</p>}
        </>
      )}
      {skipped.length > 0 && (
        <div className={styles.note}>
          <h3>Not checked</h3>
          <ul>
            {skipped.map(({ what, because }) => (
              <li key={because}>
                <strong>{list(what).replace(/^./, (c) => c.toUpperCase())}:</strong> {because}
              </li>
            ))}
          </ul>
        </div>
      )}

      <Tested sliced={sliced} />

      <h2>The walls of the part</h2>
      <WallChart key={jumped.length + layers.length} layers={layers} jumps={jumped} />

      <h2>What is in the file</h2>
      <dl className={styles.facts}>
        <div>
          <dt>Printer</dt>
          <dd>
            {printer}
            {based !== printer && <span className={styles.menu}>based on {based}</span>}
          </dd>
        </div>
        <div>
          <dt>PrintTools</dt>
          <dd>{tools(filaments, config.nozzle_diameter?.split(',')[0] ?? '?')}</dd>
        </div>
        <div>
          <dt>Plate</dt>
          <dd>{plateName(config.curr_bed_type ?? 'not named')}</dd>
        </div>
        <div>
          <dt>Print time</dt>
          <dd>
            {sliced.totalTime || 'not in the file'}
            {sliced.printTime && <span className={styles.menu}>{sliced.printTime} without preparation</span>}
          </dd>
        </div>
        <div>
          <dt>Print preset</dt>
          <dd>{config.print_settings_id ?? 'not named'}</dd>
        </div>
        <div>
          <dt>Size</dt>
          <dd>
            {layers.length} layers, {Number(height.toFixed(2))} mm high
          </dd>
        </div>
      </dl>
      {notes.map((note) => (
        <p key={note} className={styles.fact}>
          {note}
        </p>
      ))}
      <h3>Filaments</h3>
      <ul className={styles.filaments}>
        {filaments.map((f) => (
          <li key={f.number}>
            <span className={styles.swatch} style={{ background: f.color || 'transparent' }} aria-hidden="true" />
            <span>
              <strong>
                {f.number}. {f.preset}
              </strong>
              <span className={styles.menu}>
                {[f.type, f.grams !== null && `${f.grams} g`, f.parent && `based on ${f.parent}`].filter(Boolean).join(', ')}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <h3>Changed from Bambu's stock values</h3>
      {changed.length === 0 ? (
        <p>{compared(sliced, stock) ? 'No difference found in the settings Filamend compares.' : 'Not compared: Filamend does not know the stock values of every preset in this file.'}</p>
      ) : (
        <div className={styles.scroll} tabIndex={0} role="region" aria-label="Changed settings">
          <table>
            <thead>
              <tr>
                <th scope="col">Setting</th>
                <th scope="col">In this file</th>
                <th scope="col">Bambu's value</th>
              </tr>
            </thead>
            <tbody>
              {changed.map((c) => (
                <tr key={`${c.of} ${c.name}`}>
                  <th scope="row">
                    {c.name}
                    <span className={styles.menu}>{[c.of !== 'File' && c.of, c.menu].filter(Boolean).join(': ')}</span>
                  </th>
                  <td>{c.now}</td>
                  <td>{c.stock ?? 'not in the data'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className={styles.source}>
        Sliced with {version(sliced.app) || 'an unknown version'}. Stock values: <Away to={stock.source.url}>{version(`${stock.source.app} ${stock.source.version}`)}</Away>.
      </p>
    </>
  )
}
