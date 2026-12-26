import { type ReactNode, useState } from 'react'
import checked from '../../check/page/check.module.css'
import { bedFor, rangeOf } from '../data.ts'
import { COMPENSATIONS, cubeName, pick, project, type Widths } from '../foot.ts'
import type { Place } from '../log.ts'
import { save as download } from './Safe.tsx'
import type { Result } from './SpoolPage.tsx'
import { Card, Finish, Input, Sources } from './TestForm.tsx'
import styles from './tune.module.css'

const EMPTY: Widths[] = COMPENSATIONS.map(() => ({ bottom: '', middle: '' }))

/** What helps when the bulge is higher than the first layer, the only one the setting changes. */
function Higher({ preset, place }: { preset: string; place: Place }) {
  const bed = Number(bedFor(preset, place) ?? 0)
  // 50 °C is an idea for PLA; other materials let go of a bed that cool
  const cooler = /PLA/.test(preset) && bed > 50 && (rangeOf(preset, place.nozzle)?.bed?.[0] ?? 50) <= 50
  return (
    <div className={checked.note}>
      <p>The setting changes the first layer only. For the rest, {cooler ? 'one of these' : 'this'} may help:</p>
      <ul>
        {cooler && (
          <li>
            Set the {place.plate} from {bed} to 50 °C for Other layers (Filament &gt; Filament &gt; Print temperature). Corners lift? Go back.
          </li>
        )}
        <li>Give your model a small chamfer at the bottom.</li>
      </ul>
    </div>
  )
}

export default function FootTest({
  preset,
  place,
  save,
  first,
  again,
}: {
  preset: string
  place: Place
  save: (found: Result) => Promise<boolean>
  first: boolean
  again: boolean
}): ReactNode {
  const [rows, setRows] = useState(EMPTY)
  const [high, setHigh] = useState(false)
  const change = (at: number, key: keyof Widths) => (value: string) => setRows(rows.map((row, i) => (i === at ? { ...row, [key]: value } : row)))
  return (
    <Card title="Elephant foot" why="Only for parts that must fit: the first layer comes out wider." first={first} again={again}>
      <p>Five cubes, each with its own Elephant foot compensation. The result counts for this plate and layer height only.</p>
      <div className={styles.row}>
        <button type="button" onClick={() => download(project(), 'filamend-elephant-foot.3mf')}>
          Download the five cubes
        </button>
      </div>
      <ol>
        <li>File &gt; Open Project. Bambu Studio may say it loads "geometry data and color data only". Go on.</li>
        <li>Choose printer, plate, filament and {place.layer} mm layers.</li>
        <li>
          Under Process, switch to Objects and click each cube. Elephant foot compensation must be {COMPENSATIONS.join(', ')} mm for 1 to 5 grooves, Brim type No-brim.
          Type in what is missing. No such setting? Turn on Advance.
        </li>
        <li>Print. Let the plate cool to room temperature before you take the cubes off.</li>
        <li>Measure in the middle of a side, always in the same direction. Let the jaws touch lightly.</li>
      </ol>
      <fieldset className={styles.cubes}>
        <legend>Widths in mm</legend>
        {rows.map((row, i) => (
          <div key={COMPENSATIONS[i]} role="group" aria-label={cubeName(i)}>
            <span>{cubeName(i)}</span>
            <Input field={{ id: `bottom${i}`, label: 'Very bottom' }} value={row.bottom} change={change(i, 'bottom')} />
            <Input field={{ id: `middle${i}`, label: 'At 10 mm' }} value={row.middle} change={change(i, 'middle')} />
          </div>
        ))}
      </fieldset>
      <label className={styles.tick}>
        <input type="checkbox" checked={high} onChange={(event) => setHigh(event.target.checked)} /> The bulge is higher than the first layer
      </label>
      <Finish
        outcome={pick(rows)}
        unit="mm"
        save={(found) => save(high ? { ...found, reason: `${found.reason}. The bulge is higher than the first layer` } : found)}
        clear={() => {
          setRows(EMPTY)
          setHigh(false)
        }}
      />
      {high && <Higher preset={preset} place={place} />}
      <Sources of={[{ text: "Bambu's guide to the elephant foot", url: 'https://wiki.bambulab.com/en/software/bambu-studio/parameter/elephant-foot' }]} />
    </Card>
  )
}
