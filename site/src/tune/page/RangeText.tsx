import type { ReactNode } from 'react'
import checked from '../../check/page/check.module.css'
import { Away } from '../../check/page/Report.tsx'
import type { Range } from '../data.ts'
import styles from './tune.module.css'

/** The temperatures to stay inside, with their source. */
export default function RangeText({ range: { low, high, bed, of, source } }: { range: Range }): ReactNode {
  const link = source.url ? <Away to={source.url}>{source.text}</Away> : source.text
  return (
    <p className={`${styles.wide} ${styles.range}`}>
      Nozzle {low} to {high} °C{bed && `, bed ${bed[0]} to ${bed[1]} °C`}.{' '}
      {of === 'Bambu' ? (
        <>
          {link}. If your spool says less, follow the spool.
        </>
      ) : (
        <span className={checked.menu}>
          Source: {link}
          {of === 'database' && ", not the maker. Your spool's label counts."}
        </span>
      )}
    </p>
  )
}
