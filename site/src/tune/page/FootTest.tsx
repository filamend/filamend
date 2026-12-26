import { type ReactNode, useState } from 'react'
import checked from '../../check/page/check.module.css'
import { bedFor, hotend, rangeOf } from '../data.ts'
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
      <p>
        <strong>The setting changes the first layer only, so it cannot reach this bulge.</strong> You can save the best value above, but part of the foot stays.
      </p>
      <ol>
        {cooler && (
          <li>
            Set the bed to 50 °C from layer 2 on, now {bed} °C: Filament &gt; Filament &gt; Print temperature, {place.plate}, other layers. Leave the initial layer as it
            is. Print the cubes again.
          </li>
        )}
        <li>{cooler ? 'Still there? Give' : 'Give'} the model a steep chamfer at the bottom edge, as high as the bulge.</li>
      </ol>
      <p className={checked.menu}>Neither is proven by a print yet.</p>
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
    <Card title="Elephant foot" why="Only for parts that must fit: the first layer is squeezed wider than the rest." first={first} again={again}>
      <p>
        Five 20 mm cubes on one plate, each with its own <em>Elephant foot compensation</em>. Grooves in the top tell them apart.
      </p>
      <div className={styles.row}>
        <button type="button" onClick={() => download(project(), 'filamend-elephant-foot.3mf')}>
          Download the five cubes
        </button>
      </div>
      <p>
        <strong>Nobody has opened this file in Bambu Studio yet.</strong> It is built from the program's source. Check it as in step 3 before you print.
      </p>
      <ol>
        <li>
          In Bambu Studio: <strong>File &gt; Open Project</strong>. Do not import it as geometry only: that drops the five values. Bambu Studio will say that the file is not
          from Bambu Lab and that it loads geometry only. The values should be there all the same.
        </li>
        <li>
          Choose the H3C with the {place.nozzle} mm nozzle, {hotend(place.variant)} flow, the {place.plate}, your filament preset and a print preset with {place.layer} mm layers.
        </li>
        <li>
          Under Process, switch to <em>Objects</em> and click each cube. Quality must show Elephant foot compensation {COMPENSATIONS.join(', ')} mm, for the cubes with 1 to 5
          grooves. If the setting itself is missing, turn on <em>Advance</em> beside Process. If a value is missing, type it in there. Brim type is No-brim for all.
        </li>
        <li>Print. Let the bed cool down before you take the cubes off.</li>
      </ol>
      <p>
        <strong>What to look for:</strong> measure each cube at the very bottom and at 10 mm height, with a caliper that shows 0.01 mm. Measure in the middle of the side, not at
        the corners, always in the same direction, and press lightly.
      </p>
      <fieldset className={styles.cubes}>
        <legend>Widths in mm</legend>
        {rows.map((row, i) => (
          <div key={COMPENSATIONS[i]} role="group" aria-label={cubeName(i)}>
            <span>{cubeName(i)}</span>
            <Input field={{ id: `bottom${i}`, label: 'Bottom' }} value={row.bottom} change={change(i, 'bottom')} />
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
      <Sources
        of={[
          { text: "Bambu's guide to the elephant foot", url: 'https://wiki.bambulab.com/en/software/bambu-studio/parameter/elephant-foot' },
          { text: 'Bambu Studio source: first layer only', url: 'https://github.com/bambulab/BambuStudio/blob/v02.09.02.65/src/libslic3r/PrintObjectSlice.cpp#L2290-L2304' },
        ]}
      />
    </Card>
  )
}
