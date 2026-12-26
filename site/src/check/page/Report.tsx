import { type ReactNode, useMemo } from 'react'
import { stock } from '../data/index.ts'
import { plateName } from '../data/settings.ts'
import type { Filament, Read } from '../read/index.ts'
import { changes, check, type Finding, jumps } from '../rules/index.ts'
import styles from './check.module.css'
import WallChart from './WallChart.tsx'

const version = (app: string) => app.replace(/\b0(\d)/g, '$1')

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
        Source: {finding.source.url ? <a href={finding.source.url}>{finding.source.text}</a> : finding.source.text}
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

/** What the page found in one plate. */
export default function Report({ read: { sliced } }: { read: Read }): ReactNode {
  const { findings, more } = useMemo(() => check(sliced, stock), [sliced])
  const changed = useMemo(() => changes(sliced, stock), [sliced])
  const jumped = useMemo(() => jumps(sliced.layers), [sliced])
  const { config, filaments, layers } = sliced
  const printer = config.printer_settings_id ?? 'not named'
  const known = stock.printers.includes(printer)
  const height = layers.reduce((most, l) => Math.max(most, l.z), 0)
  return (
    <>
      {findings.length === 0 ? (
        <div className={styles.clean}>
          <h2>Nothing found</h2>
          <p>
            {known
              ? 'The preset, the nozzle temperature, the flow limit, the wall speed and the plate look right.'
              : 'The nozzle temperature, the flow limit and the wall speed look right.'}{' '}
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
      {!known && (
        <p className={styles.note}>
          Filamend has data for the Bambu Lab H3C only. For this printer it checks the temperature against the preset's own range, the wall speed and the flow
          limit.
        </p>
      )}

      <h2>The walls of the part</h2>
      <WallChart key={jumped.length + layers.length} layers={layers} jumps={jumped} />

      <h2>What is in the file</h2>
      <dl className={styles.facts}>
        <div>
          <dt>Printer</dt>
          <dd>{printer}</dd>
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
        <p>{known ? 'No difference found in the settings Filamend compares.' : 'Not compared: Filamend has the stock values of the H3C only.'}</p>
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
        Sliced with {version(sliced.app) || 'an unknown version'}. Stock values: <a href={stock.source.url}>{version(`${stock.source.app} ${stock.source.version}`)}</a>.
      </p>
    </>
  )
}
