import { type ReactNode, useEffect, useRef, useState } from 'react'
import { settings, shown } from '../../check/data/settings.ts'
import checked from '../../check/page/check.module.css'
import { before, HIGH_FLOW, hotend, layers, nozzles, plates, rangeOf, STANDARD, stockFor, stockOf, usualLayer } from '../data.ts'
import { counting, type Entry, line, linesOf, type Log, type Place, type Spool, takeBack, takenBack, type Tuned, TUNED, type What } from '../log.ts'
import { add, outdated } from '../store.ts'
import { allowed, missing, OPTIONAL, ORDER, STUDIO, testOf, tidy } from '../tests.ts'
import { today } from './AddSpool.tsx'
import FootTest from './FootTest.tsx'
import RangeText from './RangeText.tsx'
import TestForm from './TestForm.tsx'
import styles from './tune.module.css'

const day = (date: string) => new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const title = (what: What) => (what === 'dried' ? 'Dried' : what === 'good' ? 'Print is good' : TUNED[what])
const value = (what: What, of: string | null) =>
  of === null ? 'none' : what === 'dried' ? day(of) : what === 'good' ? 'stop here' : shown(what, of)
const placeText = ({ nozzle, variant, plate, layer }: Place) => `${nozzle} mm ${hotend(variant)}, ${plate}, ${layer} mm layers`

/** What one test found, on its way into the log. */
export interface Result {
  value: string
  reason: string
  photo: string | null
}

function Choice({ label, value, options, choose }: { label: string; value: string; options: [string, string][]; choose: (value: string) => void }) {
  return (
    <label>
      {label}
      <select value={value} onChange={(event) => choose(event.target.value)}>
        {options.map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )
}

export default function SpoolPage({ spool, log, changed }: { spool: Spool; log: Log; changed: () => Promise<void> }): ReactNode {
  const lines = linesOf(log, spool.id)
  const [place, setPlace] = useState<Place>(
    () => lines.findLast((entry) => entry.place)?.place ?? { variant: STANDARD, nozzle: '0.4', plate: 'Textured PEI Plate', layer: usualLayer('0.4') },
  )
  const [said, setSaid] = useState<{ text: string; failed?: boolean }>()
  // a second click before the page has changed must not write a second line
  const [busy, setBusy] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const answer = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    heading.current?.focus()
    window.scrollTo(0, 0)
  }, [])
  // the button that was pressed is often gone now
  useEffect(() => {
    if (said) answer.current?.focus()
  }, [said])

  const stock = (what: Tuned) => stockFor(what, spool.preset, place)
  const tested = (what: Tuned) => counting(log, spool.id, what, place)
  const now = (what: Tuned) => tested(what)?.new ?? before(what, spool.preset, place)
  const known = stockOf(spool.preset, place.nozzle)
  const range = rangeOf(spool.preset, place.nozzle)
  const good = counting(log, spool.id, 'good', place)
  const dried = counting(log, spool.id, 'dried', null)
  const open = missing(log, spool, place)
  const main = open.filter(({ what }) => !OPTIONAL.includes(what))
  const done = ORDER.filter((what) => !open.some((one) => one.what === what))
  const taken = takenBack(log)

  /** Adds a line; false when the browser refused, so that a form keeps what was typed. */
  const save = async (entry: Entry, text: string) => {
    if (busy) return false
    setBusy(true)
    let failure = ''
    try {
      await add({ entries: [entry] })
    } catch (error) {
      failure = outdated(error) ? 'Nothing was stored. Reload this window first.' : 'The browser could not save this. Nothing was stored. Is it out of space?'
    }
    await changed()
    setSaid(failure ? { failed: true, text: failure } : { text })
    setBusy(false)
    return !failure
  }
  const result = (what: Tuned) => (found: Result) =>
    save(
      line({ spool: spool.id, what, old: now(what) ?? null, new: found.value, reason: found.reason, place, studio: STUDIO, photo: found.photo }, lines),
      `Saved. Enter ${shown(what, found.value)} in Bambu Studio: ${settings[what]!.menu}.` +
        (what === 'nozzle_temperature' && !/TPU/.test(spool.preset) ? ' For the next print, set Flow Dynamics to On.' : ''),
    )
  const back = (entry: Entry) => {
    const added = takeBack(log, entry)
    return save(added, `Taken back. ${title(entry.what)} now: ${value(entry.what, added.new)}.`)
  }

  const card = ({ what, again }: { what: Tuned; again: boolean }) => {
    const props = { place, save: result(what), first: what === main[0]?.what, again }
    if (what === 'elefant_foot_compensation') return <FootTest key={what} {...props} preset={spool.preset} />
    // a new form when the test itself changes: other numbers to type in Bambu Studio
    return <TestForm key={`${what} ${place.nozzle} ${place.variant}`} {...props} test={testOf(what, spool, place, now)} />
  }
  return (
    <>
      <p className={styles.back}>
        <a href="#">All spools</a>
      </p>
      <h1 ref={heading} tabIndex={-1} className={styles.name}>
        <span className={checked.swatch} style={{ background: spool.color }} aria-hidden="true" /> {spool.name}
      </h1>
      <p className={styles.lead}>
        {spool.maker} {spool.product}
      </p>
      {range && <RangeText range={range} />}

      <div className={styles.places}>
        <Choice label="Hotend" value={place.variant} options={[STANDARD, HIGH_FLOW].map((v) => [v, hotend(v)])} choose={(variant) => setPlace({ ...place, variant })} />
        <Choice label="Nozzle" value={place.nozzle} options={nozzles.map((n) => [n, `${n} mm`])} choose={(nozzle) => setPlace({ ...place, nozzle, layer: usualLayer(nozzle) })} />
        <Choice label="Plate" value={place.plate} options={plates.map((p) => [p, p])} choose={(plate) => setPlace({ ...place, plate })} />
        <Choice label="Layer height" value={place.layer} options={layers(place.nozzle).map((l) => [l, `${l} mm`])} choose={(layer) => setPlace({ ...place, layer })} />
      </div>
      <p className={checked.menu}>Results belong to hotend and nozzle. The elephant foot also belongs to plate and layer height.</p>

      <p ref={answer} tabIndex={-1} className={styles.said}>
        {said?.text}
      </p>

      <h2>Which test next</h2>
      {!known ? (
        <p>Bambu Studio has no preset for this filament with the {place.nozzle} mm nozzle, so there is nothing to start from. Choose another nozzle.</p>
      ) : good ? (
        <div className={checked.clean}>
          <h3 className={styles.flat}>The print is good. Stop here.</h3>
          <p>You decided that on {day(good.at)}. More tests would only cost filament.</p>
          <div className={styles.row}>
            <button type="button" disabled={busy} onClick={() => void back(good)}>
              Go on testing
            </button>
          </div>
        </div>
      ) : (
        <>
          {!allowed(spool.preset, place) && (
            <p role="note">
              <strong>Bambu's preset sets the bed to 0 °C on the {place.plate}.</strong> That means: do not use this filament on this plate.
            </p>
          )}
          <div className={`${checked.note} ${styles.before}`}>
            <h3>Before any test</h3>
            <ul>
              <li>
                {dried?.new ? `Dried on ${day(dried.new)}. ` : 'No drying date yet. '}
                Wet filament strings and bubbles, and no setting cures that. Dry it as the label says.
                <form
                  className={styles.row}
                  onSubmit={(event) => {
                    event.preventDefault()
                    const date = String(new FormData(event.currentTarget).get('dried'))
                    if (date === dried?.new) return setSaid({ text: `Dried on ${day(date)}: that is already in the log.` })
                    void save(line({ spool: spool.id, what: 'dried', old: dried?.new ?? null, new: date, reason: 'Dried', place: null, studio: STUDIO, photo: null }, lines), `Saved. Dried on ${day(date)}.`)
                  }}
                >
                  <label>
                    Dried on <input name="dried" type="date" required max={today()} defaultValue={today()} />
                  </label>
                  <button type="submit" disabled={busy}>
                    Save the date
                  </button>
                </form>
              </li>
              <li>Wash the plate with warm water and dish soap, and do not touch it afterwards.</li>
              <li>
                Print a part with the preset as it is. <strong>Is it good? Then stop, you are done.</strong>
              </li>
            </ul>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void save(line({ spool: spool.id, what: 'good', old: null, new: 'yes', reason: 'The print is good', place, studio: STUDIO, photo: null }, lines), 'Saved. The print is good, stop here.')
              }
            >
              The print is good, stop here
            </button>
          </div>
          {main.length > 0 ? (
            <p>Stop as soon as a print is good. Most spools need the first tests only.</p>
          ) : (
            <p>The main tests are done. Print a part with the new values. If it is good, stop here.</p>
          )}
          <div className={styles.tests}>
            {main.filter(({ what }) => what !== 'filament_flow_ratio').map(card)}
            {main.length > 0 && (
              <p className={styles.reminder}>
                <strong>Flow Dynamics: the printer does this.</strong>{' '}
                {/TPU/.test(spool.preset)
                  ? 'For TPU, Bambu Studio blocks the automatic calibration: leave it Off in the print dialog.'
                  : 'After a new temperature, set Flow Dynamics to On in the print dialog. There is nothing to enter here.'}
              </p>
            )}
            {main.filter(({ what }) => what === 'filament_flow_ratio').map(card)}
          </div>
          {open.length > main.length && (
            <>
              <h3>Only if you need it</h3>
              <div className={styles.tests}>{open.filter(({ what }) => OPTIONAL.includes(what)).map(card)}</div>
            </>
          )}
          {done.length > 0 && (
            <details className={styles.redo}>
              <summary>Do a test again</summary>
              <div className={styles.tests}>{done.map((what) => card({ what, again: false }))}</div>
            </details>
          )}
          <p className={checked.source}>
            Menu names, defaults and sums are read in the source of Bambu Studio 2.9.2. No test was run on an H3C for this page yet.
          </p>
        </>
      )}

      <h2>Values that count now</h2>
      <p className={checked.menu}>{placeText(place)}</p>
      <div className={checked.scroll} tabIndex={0} role="region" aria-label="Values that count now">
        <table>
          <thead>
            <tr>
              <th scope="col">Enter in Bambu Studio</th>
              <th scope="col">Value</th>
              <th scope="col">Bambu's value</th>
              <th scope="col">Difference</th>
            </tr>
          </thead>
          <tbody>
            {ORDER.map((what) => {
              const [mine, theirs] = [tested(what)?.new, stock(what)]
              const by = mine && theirs ? Number(tidy(Number(mine) - Number(theirs))) : 0
              const outside = what === 'nozzle_temperature' && mine && range && (Number(mine) < range.low || Number(mine) > range.high)
              return (
                <tr key={what}>
                  <th scope="row">
                    {settings[what]!.name}
                    <span className={checked.menu}>{settings[what]!.menu}</span>
                  </th>
                  <td>
                    {mine ? <strong>{shown(what, mine)}</strong> : 'not tested'}
                    {outside && <span className={checked.menu}>Outside the range of {range.of}. Do not use it.</span>}
                  </td>
                  <td>{theirs ? shown(what, theirs) : 'not in the data'}</td>
                  <td>{!mine || !theirs ? '' : by === 0 ? 'none' : `${by > 0 ? '+' : '−'}${shown(what, tidy(Math.abs(by)))}`}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <h2>Log</h2>
      {lines.length === 0 ? (
        <p>Nothing yet. Every result becomes a line here. Lines are never deleted.</p>
      ) : (
        <ol className={styles.log}>
          {[...lines].reverse().map((entry) => (
            <li key={entry.id} className={taken.has(entry.id) ? styles.taken : undefined}>
              <p className={styles.change}>
                <strong>{title(entry.what)}</strong>{' '}
                <span>
                  {entry.what === 'good' ? (entry.new ? 'stop here' : 'go on testing') : `${value(entry.what, entry.old)} → ${value(entry.what, entry.new)}`}
                </span>
              </p>
              <p>
                {entry.reason}
                {taken.has(entry.id) && ' (taken back)'}
              </p>
              <p className={checked.menu}>
                {day(entry.at)}
                {entry.place && `, ${placeText(entry.place)}`}
              </p>
              {entry.photo && (
                <details>
                  <summary>Photo</summary>
                  <img src={entry.photo} alt={`Test print, ${title(entry.what).toLowerCase()}, ${day(entry.at)}`} />
                </details>
              )}
              {!entry.takes && !taken.has(entry.id) && (
                <button type="button" disabled={busy} onClick={() => void back(entry)} aria-label={`Take back: ${title(entry.what)}, ${value(entry.what, entry.new)}`}>
                  Take back
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
    </>
  )
}
