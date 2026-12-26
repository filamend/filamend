import { type ReactNode, useRef, useState } from 'react'
import checked from '../../check/page/check.module.css'
import { type Log, LogError, merge, read, write } from '../log.ts'
import { add, exported, markExported } from '../store.ts'
import styles from './tune.module.css'

/** Results since the last export after which the page reminds. */
const REMIND = 3

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Hands a file to the browser's download. */
export function save(file: Blob, name: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = name
  link.click()
  // not at once: Safari still reads it
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}

/** Export, import and the reminder that the log lives in this browser only. */
export default function Safe({ log, changed }: { log: Log; changed: () => Promise<void> }): ReactNode {
  const input = useRef<HTMLInputElement>(null)
  const [said, setSaid] = useState<{ text: string; failed?: boolean }>()
  const last = exported()
  const open = log.entries.filter((entry) => entry.at > last).length

  const exportAll = () => {
    const at = new Date().toISOString()
    save(new Blob([write(log)], { type: 'application/json' }), `filamend-tuning-${at.slice(0, 10)}.json`)
    // the newest line that is in the file: one that another window adds now must still count as open
    markExported(log.entries.reduce((most, entry) => (entry.at > most ? entry.at : most), last))
    setSaid({ text: 'Exported. Keep the file somewhere safe.' })
  }
  const importFile = async (file: File) => {
    try {
      const { add: fresh, same, differ } = merge(log, read(await file.text()))
      await add(fresh)
      await changed()
      setSaid({
        text:
          `Added ${count(fresh.spools.length, 'spool', 'spools')} and ${count(fresh.entries.length, 'line', 'lines')}. ` +
          `${count(same, 'item was', 'items were')} already here. Nothing was deleted.` +
          (differ > 0 ? ` ${count(differ, 'item differs', 'items differ')} from the file: the version in this browser stays.` : ''),
      })
    } catch (error) {
      setSaid({ failed: true, text: error instanceof LogError ? error.message : 'The browser could not save the import. Nothing was changed.' })
    }
  }
  return (
    <section className={`${styles.safe} ${open >= REMIND ? styles.remind : checked.note}`} aria-labelledby="safe">
      <h2 id="safe">{open >= REMIND ? `${open} lines are only in this browser` : 'Keep your log safe'}</h2>
      <p>
        The log stays in this browser and is sent nowhere. <strong>Clearing the browser's data deletes it,</strong> and some browsers do that by themselves when a
        page is not opened for a while. Export it to a file now and then. An import adds what is missing and deletes nothing.
      </p>
      <div className={styles.row}>
        <button type="button" onClick={exportAll} disabled={log.spools.length === 0}>
          Export the log
        </button>
        <button type="button" onClick={() => input.current?.click()}>
          Import a file
        </button>
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) void importFile(file)
            event.target.value = ''
          }}
        />
      </div>
      <p role={said?.failed ? 'alert' : 'status'} className={styles.said}>
        {said?.text}
      </p>
    </section>
  )
}
