import type { ReactNode } from 'react'
import checked from '../../check/page/check.module.css'
import { Away } from '../../check/page/Report.tsx'
import type { Range } from '../data.ts'
import styles from './tune.module.css'

/** The temperatures to stay inside, with their source. */
export default function RangeText({ range: { low, high, bed, of, source } }: { range: Range }): ReactNode {
  return (
    <p className={`${styles.wide} ${styles.range}`}>
      Nozzle {low} to {high} °C{bed && `, bed ${bed[0]} to ${bed[1]} °C`}.{' '}
      {of === 'Bambu' && 'This is Bambu\'s range, not your maker\'s: when the label on the spool allows less, the label counts. '}
      <span className={checked.menu}>Source: {source.url ? <Away to={source.url}>{source.text}</Away> : source.text}</span>
    </p>
  )
}
