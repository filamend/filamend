import { type ReactNode, useEffect, useRef, useState } from 'react'
import type { Log } from '../../tune/log.ts'
import { load } from '../../tune/store.ts'
import { stock } from '../data/index.ts'
import type { Sliced } from '../read/index.ts'
import { type Defect, defects, diagnose } from '../rules/diagnose.ts'
import styles from './check.module.css'
import { Away, FixList } from './Report.tsx'
import Save from './Save.tsx'

/** After a failed print: the person picks the defect, the page names one setting to change. */
export default function Diagnose({ sliced, file }: { sliced: Sliced; file: string }): ReactNode {
  // a new object for each press, so that the same defect again moves the focus again
  const [picked, setPicked] = useState<{ defect: Defect }>()
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [picked])
  const [log, setLog] = useState<Log>()
  useEffect(() => {
    // no log: the diagnosis works without it
    load().then(setLog, () => undefined)
  }, [])
  return (
    <>
      <h2 id="failed-print">Did the print fail?</h2>
      <p>Pick what you see on it. You get one setting to change next.</p>
      <div className={styles.defects} role="group" aria-labelledby="failed-print">
        {(Object.keys(defects) as Defect[]).map((defect) => (
          <button key={defect} type="button" aria-pressed={picked?.defect === defect} onClick={() => setPicked({ defect })}>
            {defects[defect].name}
          </button>
        ))}
      </div>
      {picked && (
        <>
          <Answer sliced={sliced} defect={picked.defect} log={log} heading={heading} />
          <Save sliced={sliced} file={file} defect={picked.defect} log={log} />
        </>
      )}
    </>
  )
}

function Answer({ sliced, defect, log, heading }: { sliced: Sliced; defect: Defect; log: Log | undefined; heading: React.RefObject<HTMLHeadingElement | null> }) {
  const { changes, unchecked } = diagnose(sliced, stock, defect, log)
  const [first, ...queue] = changes
  const { name, unfixable, note } = defects[defect]
  return (
    <div className={styles.card}>
      <h3 ref={heading} tabIndex={-1}>
        {name}: {first ? `change ${first.fix.name} first` : 'not known'}
      </h3>
      {first ? (
        <>
          <p className={styles.where}>
            {first.finding.title}. {first.finding.where}.
          </p>
          <p>{first.finding.evidence}</p>
          <FixList fix={first.fix} />
          {queue.length > 0 && (
            <>
              <p>If the next print still shows it, change these, one at a time:</p>
              <ol>
                {queue.map(({ finding, fix }) => (
                  <li key={`${finding.title} ${fix.name}`}>
                    <strong>{fix.name}</strong> (now {fix.now}): {fix.change}
                    <span className={styles.menu}>{finding.title}</span>
                  </li>
                ))}
              </ol>
            </>
          )}
        </>
      ) : (
        <>
          <p>The page has no setting in this file to name for it.</p>
          {unchecked.length > 0 && (
            <>
              <p>It could not check:</p>
              <ul>
                {unchecked.map(({ what, because }) => (
                  <li key={because}>
                    <strong>{what.join(', ').replace(/^./, (c) => c.toUpperCase())}:</strong> {because}
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      <p>
        <strong>No setting fixes this:</strong> {unfixable}
      </p>
      {note && <p>{note}</p>}
      {first && (
        <p className={styles.source}>
          Source: <Away to={first.rule.source.url}>{first.rule.source.text}</Away>
          <span className={styles.unproven}>
            {first.rule.prints.length === 0
              ? 'This rule is not tried on a print.'
              : first.rule.prints.map((url, i) => (
                  <Away key={url} to={url}>
                    Confirmed by print {i + 1}{' '}
                  </Away>
                ))}
          </span>
        </p>
      )}
    </div>
  )
}
