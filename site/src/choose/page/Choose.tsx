import type { ReactNode } from 'react'
import styles from '../../check/page/check.module.css'
import { Away } from '../../check/page/Report.tsx'
import { data, type LevelName, levelNames, type Material, materialNames, value } from '../data/index.ts'
import type { Estimate } from '../estimate/index.ts'
import type { Model } from '../index.ts'
import { choose, type Note, type Purpose } from '../rules/index.ts'

export interface Answers {
  purpose: Purpose
  material: Material
}
export const FIRST_ANSWERS: Answers = { purpose: 'everyday', material: 'PLA' }

const PURPOSES: Record<Purpose, string> = { looks: 'It should look good', everyday: 'Everyday use', load: 'It carries load' }

function time({ minutes }: Estimate): string {
  if (minutes < 5) return 'a few minutes'
  const near = minutes < 20 ? Math.round(minutes) : Math.round(minutes / 5) * 5
  if (near < 60) return `about ${near} min`
  return `about ${Math.floor(near / 60)} h${near % 60 > 0 ? ` ${near % 60} min` : ''}`
}
/** The time of each level. Two within 10 % are in no order that the estimate can know, so the later one names the earlier. */
function times(estimates: Record<LevelName, Record<Material, Estimate>>, material: Material): Record<LevelName, string> {
  const minutes = (name: LevelName) => estimates[name][material].minutes
  const out = {} as Record<LevelName, string>
  const shown: LevelName[] = []
  for (const name of levelNames) {
    const like = minutes(name) < 5 ? undefined : shown.find((other) => Math.abs(minutes(name) / minutes(other) - 1) < 0.1)
    out[name] = like ? `about the same as ${like}` : time(estimates[name][material])
    if (!like) shown.push(name)
  }
  return out
}
const weight = ({ grams }: Estimate) => (grams < 1 ? 'under 1 g' : `about ${grams < 10 ? Number(grams.toFixed(1)) : Math.round(grams)} g`)

function Question<K extends string>({ legend, name, options, value, onChange }: { legend: string; name: string; options: Record<K, string>; value: K; onChange: (value: K) => void }) {
  return (
    <fieldset className={styles.question}>
      <legend>{legend}</legend>
      {(Object.keys(options) as K[]).map((key) => (
        <label key={key}>
          <input type="radio" name={name} checked={value === key} onChange={() => onChange(key)} />
          {options[key]}
        </label>
      ))}
    </fieldset>
  )
}

const Card = ({ note }: { note: Note }) => (
  <li className={styles.card}>
    <h3>{note.title}</h3>
    <p>{note.text}</p>
    {note.fix && (
      <p>
        <strong>{note.fix.name}</strong>
        <span className={styles.menu}>{note.fix.menu}</span>
      </p>
    )}
    <p className={styles.source}>
      Source: {note.source.url ? <Away to={note.source.url}>{note.source.text}</Away> : note.source.text}
      {note.unproven && <span className={styles.unproven}>{note.unproven}</span>}
    </p>
  </li>
)

/** What the page suggests for one part. */
export default function Choose({ model, answers, onAnswers }: { model: Model; answers: Answers; onAnswers: (answers: Answers) => void }): ReactNode {
  const { purpose, material } = answers
  const { level, why, notes } = choose(model.measures, purpose, material)
  const { estimates } = model
  const took = estimates && times(estimates, material)
  return (
    <>
      <p className={styles.fact}>{model.measures.stands[0]!.size.map((side) => side.toFixed(side < 10 ? 1 : 0)).join(' × ')} mm as it lies in the file</p>
      <div className={styles.questions}>
        <Question legend="What is it for?" name="purpose" options={PURPOSES} value={purpose} onChange={(next) => onAnswers({ purpose: next, material })} />
        <Question
          legend="Which material?"
          name="material"
          options={Object.fromEntries(materialNames.map((name) => [name, name])) as Record<Material, string>}
          value={material}
          onChange={(next) => onAnswers({ purpose, material: next })}
        />
      </div>

      <div aria-live="polite">
        <div className={styles.clean}>
          <p>Choose this print preset</p>
          <h2>{data.levels[level].preset}</h2>
          <p>{why}</p>
        </div>
        {notes.length > 0 ? (
          <>
            <h2>Before you slice</h2>
            <ul className={styles.cards}>
              {notes.map((note) => (
                <Card key={note.title} note={note} />
              ))}
            </ul>
          </>
        ) : (
          <p className={styles.fact}>The shape looks fine: the size, the way it lies and the walls need no change.</p>
        )}
      </div>

      <h2>The four levels for this part</h2>
      <div className={styles.scroll} tabIndex={0} role="region" aria-label="The four levels">
        <table>
          <thead>
            <tr>
              <th scope="col">Level</th>
              {estimates && (
                <>
                  <th scope="col">Time</th>
                  <th scope="col">{material}</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {levelNames.map((name) => {
              const { layer_height, wall_loops } = data.levels[name].values
              return (
                <tr key={name} className={name === level ? styles.chosen : undefined}>
                  <th scope="row">
                    {name}
                    {name === level && ' (suggested)'}
                    <span className={styles.menu}>
                      {layer_height} mm layers, {wall_loops} walls, {value(data.levels[name], 'sparse_infill_density')} % infill
                    </span>
                  </th>
                  {estimates && (
                    <>
                      <td>{took![name]}</td>
                      <td>{weight(estimates[name][material])}</td>
                    </>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {estimates ? (
        <p className={styles.source}>
          Estimates for the part as it lies in the file, usually within 15 % of what Bambu Studio says after slicing. A rough surface can take half as long again, a small flat part a third less, and levels that are close
          can still swap places. Not included: about 7 minutes before the first layer, supports and brim. No print has been timed yet.
        </p>
      ) : (
        <p className={styles.source}>Times and weights appear once the part fits on the printer.</p>
      )}
      <p className={styles.source}>
        For the 0.4 nozzle of the Bambu Lab H3C, the only one with four levels. The preset is not in your list? <Away to="/filamend/docs/install">Install the presets</Away>.
      </p>
      <p className={styles.next}>Slice it, then drop the sliced file here.</p>
    </>
  )
}
