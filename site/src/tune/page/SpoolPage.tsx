import { type ReactNode, useEffect, useRef, useState } from 'react'
import { settings, shown } from '../../check/data/settings.ts'
import checked from '../../check/page/check.module.css'
import { before, HIGH_FLOW, hotend, layers, nozzles, plates, rangeOf, STANDARD, stockFor, stockOf, usualLayer } from '../data.ts'
import { counting, type Entry, line, linesOf, type Log, type Place, type Spool, takeBack, takenBack, type Tuned, TUNED, type What } from '../log.ts'
import { add, notSaved } from '../store.ts'
import { allowed, isTpu, missing, OPTIONAL, ORDER, STUDIO, testOf, tidy, tunedName } from '../tests.ts'
import { today } from './AddSpool.tsx'
import FootTest from './FootTest.tsx'
import RangeText from './RangeText.tsx'
import TestForm from './TestForm.tsx'
import styles from './tune.module.css'

const day = (date: string) => new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const title = (what: What) => (what === 'dried' ? 'Dried' : what === 'good' ? 'Print is good' : TUNED[what])
const value = (what: What, of: string | null) =>
  of === null ? 'none' : what === 'dried' ? day(of) : what === 'good' ? '' : shown(what, of)
/** Reasons in the log that only repeat the title of their line. */
const SAID = ['Dried', 'The print is good']
const placeText = ({ nozzle, variant, plate, layer }: Place) => `${nozzle} mm ${hotend(variant)}, ${plate}, ${layer} mm layers`

/** The H3C has no High Flow hotend with a 0.2 mm nozzle: https://wiki.bambulab.com/en/h3c/manual/faq */
const variantsOf = (nozzle: string) => (nozzle === '0.2' ? [STANDARD] : [STANDARD, HIGH_FLOW])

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
  const [place, setPlace] = useState<Place>(() => {
    const last = lines.findLast((entry) => entry.place)?.place ?? { variant: STANDARD, nozzle: '0.4', plate: 'Textured PEI Plate', layer: usualLayer('0.4') }
    return { ...last, variant: variantsOf(last.nozzle).includes(last.variant) ? last.variant : STANDARD }
  })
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
  // until then the page asks for a normal print, so no test stands open
  const begun = lines.some(({ what }) => Object.hasOwn(TUNED, what))

  /** Adds a line; false when the browser refused, so that a form keeps what was typed. */
  const save = async (entry: Entry, text: string) => {
    if (busy) return false
    setBusy(true)
    let failure = ''
    try {
      await add({ entries: [entry] })
    } catch (error) {
      failure = notSaved(error)
    }
    await changed()
    setSaid(failure ? { failed: true, text: failure } : { text })
    setBusy(false)
    return !failure
  }
  /** Where a saved result goes. A test's last step throws away every value that is in no preset. */
  const nextStep = (what: Tuned, of: string) => {
    const [now, { menu }] = [shown(what, of), settings[what]!]
    if (what === 'filament_flow_ratio') return `Saved. Your preset must now show ${now}: ${menu}.`
    if (what === 'elefant_foot_compensation') return `Saved. Now enter ${now} in Bambu Studio: ${menu}. Save the process preset.`
    const both = what === 'nozzle_temperature' ? ', for Initial layer and Other layers' : ''
    return `Saved. Now enter ${now} in Bambu Studio${both}: ${menu}, under Direct Drive: ${hotend(place.variant)}. Save the preset as "${tunedName(spool, place)}" and use it from now on.`
  }
  const result = (what: Tuned) => (found: Result) =>
    save(
      line({ spool: spool.id, what, old: now(what) ?? null, new: found.value, reason: found.reason, place, studio: STUDIO, photo: found.photo }, lines),
      nextStep(what, found.value),
    )
  const back = (entry: Entry) => {
    const added = takeBack(log, entry)
    // taking back a line that no longer counted changes no value
    const again = added.new !== null && added.new !== added.old && entry.what !== 'good'
    return save(added, `Taken back.${again ? ` ${value(entry.what, added.new)} counts again.${entry.what === 'dried' ? '' : ' Change it in Bambu Studio too.'}` : ''}`)
  }

  const card = ({ what, again }: { what: Tuned; again: boolean }) => {
    const props = { place, save: result(what), first: begun && what === main[0]?.what, again }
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
        <Choice label="Hotend" value={place.variant} options={variantsOf(place.nozzle).map((v) => [v, hotend(v)])} choose={(variant) => setPlace({ ...place, variant })} />
        <Choice label="Nozzle" value={place.nozzle} options={nozzles.map((n) => [n, `${n} mm`])} choose={(nozzle) => setPlace({ ...place, nozzle, layer: usualLayer(nozzle), variant: variantsOf(nozzle).includes(place.variant) ? place.variant : STANDARD })} />
        <Choice label="Plate" value={place.plate} options={plates.map((p) => [p, p])} choose={(plate) => setPlace({ ...place, plate })} />
        <Choice label="Layer height" value={place.layer} options={layers(place.nozzle).map((l) => [l, `${l} mm`])} choose={(layer) => setPlace({ ...place, layer })} />
      </div>
      <p className={checked.menu}>Results count for this hotend and nozzle only.</p>
      {known && !allowed(spool.preset, place) && (
        <p role="note">
          <strong>Do not use this filament on the {/^Bambu /.test(place.plate) ? place.plate : `Bambu ${place.plate}`}.</strong>
        </p>
      )}

      <p ref={answer} tabIndex={-1} className={styles.said}>
        {said?.text}
      </p>

      {!known ? (
        <p>Bambu Studio has no preset for this filament and nozzle. Choose another nozzle.</p>
      ) : good ? (
        <div className={checked.clean}>
          <h2 className={styles.flat}>The print is good. You are done.</h2>
          <div className={styles.row}>
            <button type="button" disabled={busy} onClick={() => void back(good)}>
              Go on testing
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className={styles.tests}>
            <details className={styles.test} open={!begun}>
              <summary>
                <h2>First</h2>
              </summary>
              <ol>
                <li>
                  Dry the spool as its maker says. Settings rarely cure damp filament.
                  <form
                    className={styles.row}
                    onSubmit={(event) => {
                      event.preventDefault()
                      const date = String(new FormData(event.currentTarget).get('dried'))
                      if (date === dried?.new) return setSaid({ text: 'This date is already in the log.' })
                      void save(line({ spool: spool.id, what: 'dried', old: dried?.new ?? null, new: date, reason: 'Dried', place: null, studio: STUDIO, photo: null }, lines), 'Saved.')
                    }}
                  >
                    <span>{dried?.new ? `Last dried on ${day(dried.new)}` : 'No drying date yet'}</span>
                    <input name="dried" type="date" aria-label="Dried on" required max={today()} defaultValue={today()} />
                    <button type="submit" disabled={busy}>
                      Save the date
                    </button>
                  </form>
                </li>
                <li>
                  Wash the plate with warm water and dish soap. Dry it, hold it by the edges.
                  {place.plate === 'Engineering Plate' && ' Then put on glue.'}
                </li>
                <li>
                  Print a part with the preset as it is. Good? Then you are done.
                  <div className={styles.row}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void save(line({ spool: spool.id, what: 'good', old: null, new: 'yes', reason: 'The print is good', place, studio: STUDIO, photo: null }, lines), 'Saved.')
                      }
                    >
                      The print is good
                    </button>
                  </div>
                </li>
              </ol>
            </details>
            <details className={styles.test} open={!begun}>
              <summary>
                <h2>The same for every test</h2>
              </summary>
              <ol>
                <li>Once: tick Develop mode under Preferences &gt; Other. That gives you the menu Calibration.</li>
                <li>
                  In Prepare, choose the H3C, {place.nozzle} mm {hotend(place.variant)}, your plate and your newest preset for this spool. Start the test from that menu, slice, print.
                </li>
              </ol>
            </details>
          </div>
          <p className={styles.untried}>From Bambu's guide and source code. Nobody has tried it on an H3C yet.</p>
          {main.length > 0 && <h2>Next test</h2>}
          <div className={styles.tests}>
            {main.map(card)}
            <p className={styles.reminder}>
              <strong>Then print a part.</strong>{' '}
              {isTpu(spool)
                ? 'Leave Flow Dynamics Calibration Off. The automatic one does not work for TPU.'
                : place.nozzle === '0.2'
                  ? 'The automatic Flow Dynamics often fails at 0.2 mm. Use tab Calibration > Flow Dynamics > Manual Calibration.'
                  : 'In the print dialog, set Flow Dynamics Calibration to On, afterwards back to Auto.'}{' '}
              Good? You are done.
            </p>
          </div>
          {open.length > main.length && (
            <>
              <h2>Only if you need it</h2>
              <div className={styles.tests}>{open.filter(({ what }) => OPTIONAL.includes(what)).map(card)}</div>
            </>
          )}
          {done.length > 0 && (
            <details className={styles.redo}>
              <summary>Do a test again</summary>
              <div className={styles.tests}>{done.map((what) => card({ what, again: false }))}</div>
            </details>
          )}
        </>
      )}

      <h2>Your values</h2>
      <p className={checked.menu}>{placeText(place)}</p>
      <div className={checked.scroll} tabIndex={0} role="region" aria-label="Your values">
        <table>
          <thead>
            <tr>
              <th scope="col">Setting</th>
              <th scope="col">Yours</th>
              <th scope="col">Bambu's</th>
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
                    {outside && <span className={checked.menu}>Outside the range. Do not use it.</span>}
                  </td>
                  <td>{theirs ? shown(what, theirs) : 'unknown'}</td>
                  <td>{!mine || !theirs ? '' : by === 0 ? 'none' : `${by > 0 ? '+' : '−'}${shown(what, tidy(Math.abs(by)))}`}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <h2>Log</h2>
      {lines.length === 0 ? (
        <p>Nothing here yet. No line is ever deleted.</p>
      ) : (
        <ol className={styles.log}>
          {[...lines].reverse().map((entry) => (
            <li key={entry.id} className={taken.has(entry.id) ? styles.taken : undefined}>
              <p className={styles.change}>
                <strong>{title(entry.what)}</strong>{' '}
                <span>
                  {entry.what === 'good' ? (entry.new ? '' : 'go on testing') : `${value(entry.what, entry.old)} → ${value(entry.what, entry.new)}`}
                </span>
              </p>
              <p>
                {!SAID.includes(entry.reason) && entry.reason}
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
                <button type="button" disabled={busy} onClick={() => void back(entry)} aria-label={`Take back: ${[title(entry.what), value(entry.what, entry.new)].filter(Boolean).join(', ')}`}>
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
