import { type ReactNode, useState } from 'react'
import checked from '../../check/page/check.module.css'
import { Away } from '../../check/page/Report.tsx'
import type { Field, Outcome, Test } from '../tests.ts'
import { shrink } from './photo.ts'
import type { Result } from './SpoolPage.tsx'
import styles from './tune.module.css'

type Values = Record<string, string>

/** The frame of a test: a line to open, with the reason why. */
export function Card({ title, why, first, again, children }: { title: string; why: string; first: boolean; again: boolean; children: ReactNode }): ReactNode {
  return (
    <details className={styles.test} open={first || undefined}>
      <summary>
        <strong>{title}</strong>
        <span className={checked.menu}>{again ? 'Once more: the temperature has changed.' : why}</span>
      </summary>
      {children}
    </details>
  )
}

export function Input({ field: { id, label, unit, options }, value, change }: { field: Field; value: string; change: (value: string) => void }): ReactNode {
  return (
    <label>
      {label}
      {unit && ` (${unit})`}
      {options ? (
        <select value={value} onChange={(event) => change(event.target.value)}>
          {!options.some(([key]) => key === '') && <option value="">choose</option>}
          {options.map(([key, text]) => (
            <option key={key} value={key}>
              {text}
            </option>
          ))}
        </select>
      ) : (
        <input name={id} type="number" inputMode="decimal" step="any" value={value} onChange={(event) => change(event.target.value)} />
      )}
    </label>
  )
}

/** The value a test gives, its sum, and the way into the log. */
export function Finish({ outcome, unit, save, clear }: { outcome: Outcome; unit: string; save: (found: Result) => Promise<boolean>; clear: () => void }): ReactNode {
  const [note, setNote] = useState('')
  const [photo, setPhoto] = useState<string | null>(null)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  // a new number closes the box and empties the file field, which only the browser can fill
  const [round, setRound] = useState(0)
  const found = outcome && 'value' in outcome ? outcome : undefined

  const choose = async (file: File | undefined) => {
    setProblem('')
    setPhoto(null)
    if (!file) return
    setBusy(true)
    try {
      setPhoto(await shrink(file))
    } catch {
      setProblem('This browser cannot open the picture. Try a JPEG.')
    }
    setBusy(false)
  }
  const store = async () => {
    if (!found) return
    setBusy(true)
    const done = await save({ value: found.value, reason: [note.trim(), found.sum].filter(Boolean).join('. '), photo })
    setBusy(false)
    if (!done) return
    setNote('')
    setPhoto(null)
    setRound(round + 1)
    clear()
  }
  return (
    <>
      <div aria-live="polite" className={styles.outcome}>
        {outcome && 'problem' in outcome && <p>{outcome.problem}</p>}
        {found && (
          <>
            <p className={styles.value}>
              {found.value} {unit}
            </p>
            {found.says.map((text) => (
              <p key={text}>{text}</p>
            ))}
          </>
        )}
      </div>
      <details key={round} className={styles.fold}>
        <summary>Add a remark or photo</summary>
        <div className={styles.form}>
          <label>
            Remark
            <input value={note} maxLength={300} onChange={(event) => setNote(event.target.value)} />
          </label>
          <label>
            Photo
            <input type="file" accept="image/*" onChange={(event) => void choose(event.target.files?.[0])} />
            <span className={checked.menu}>Photos lose their location.</span>
          </label>
          {problem && (
            <p role="alert" className={styles.wide}>
              {problem}
            </p>
          )}
        </div>
      </details>
      <div className={styles.row}>
        <button type="button" className={checked.primary} disabled={!found || busy} onClick={() => void store()}>
          Save the result
        </button>
      </div>
    </>
  )
}

export function Sources({ of }: { of: Test['sources'] }): ReactNode {
  return (
    <details className={styles.fold}>
      <summary>Sources</summary>
      <ul>
        {of.map(({ text, url }) => (
          <li key={url}>
            <Away to={url}>{text}</Away>
          </li>
        ))}
      </ul>
    </details>
  )
}

const UNITS: Partial<Record<Test['what'], string>> = { nozzle_temperature: '°C', filament_max_volumetric_speed: 'mm³/s', filament_retraction_length: 'mm' }

/** One test of Bambu Studio: the steps, what was read, and the value. */
export default function TestForm({ test, save, first, again }: { test: Test; save: (found: Result) => Promise<boolean>; first: boolean; again: boolean }): ReactNode {
  // only what was typed: the defaults may change when another window saves a result
  const [typed, setTyped] = useState<Values>({})
  const values: Values = { ...Object.fromEntries([...test.used, ...test.read].map(({ id, value }) => [id, value ?? ''])), ...typed }
  const inputs = (fields: Field[]) =>
    fields.map((field) => <Input key={field.id} field={field} value={values[field.id]!} change={(value) => setTyped({ ...typed, [field.id]: value })} />)
  return (
    <Card title={test.title} why={test.why} first={first} again={again}>
      <ol>
        {test.how.map((step) => (
          <li key={step}>{step.split('**').map((text, i) => (i % 2 === 1 ? <strong key={text}>{text}</strong> : text))}</li>
        ))}
      </ol>
      <div className={styles.form}>{inputs(test.read)}</div>
      {test.used.length > 0 && (
        <details className={styles.fold}>
          <summary>I used other numbers</summary>
          <div className={styles.form}>{inputs(test.used)}</div>
        </details>
      )}
      <Finish outcome={test.work(values)} unit={UNITS[test.what] ?? ''} save={save} clear={() => setTyped({})} />
      <Sources of={test.sources} />
    </Card>
  )
}
