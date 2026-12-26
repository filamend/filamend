import useBaseUrl from '@docusaurus/useBaseUrl'
import { type ReactNode, useCallback, useEffect, useState } from 'react'
import checked from '../../check/page/check.module.css'
import { keep } from '../../offline.ts'
import type { Log } from '../log.ts'
import { add, load, outdated, watch } from '../store.ts'
import AddSpool from './AddSpool.tsx'
import Safe from './Safe.tsx'
import SpoolPage from './SpoolPage.tsx'
import styles from './tune.module.css'

const chosen = () => location.hash.slice(1)

/** The whole page: spools, their tests and the log. Everything stays in this browser. */
export default function Tune(): ReactNode {
  const [log, setLog] = useState<Log>()
  const [failed, setFailed] = useState<'blocked' | 'outdated'>()
  const [adding, setAdding] = useState(false)
  // the spool is in the address, so that a reload and the back button work
  const [open, setOpen] = useState('')
  const offline = useBaseUrl('/check-offline.js')

  const refresh = useCallback(
    () =>
      load().then(
        (now) => {
          setLog(now)
          setFailed(undefined)
        },
        (error: unknown) => setFailed(outdated(error) ? 'outdated' : 'blocked'),
      ),
    [],
  )
  useEffect(() => {
    const go = () => setOpen(chosen())
    go()
    window.addEventListener('hashchange', go)
    void refresh()
    const stop = watch(() => void refresh())
    if (process.env.NODE_ENV === 'production') keep(offline).catch(() => undefined)
    return () => {
      window.removeEventListener('hashchange', go)
      stop()
    }
  }, [refresh, offline])

  const spool = log?.spools.find(({ id }) => id === open)
  const empty = log?.spools.length === 0
  const problem = failed && (
    <p role="alert">
      {failed === 'outdated'
        ? 'A newer version of this page is in use. Reload this window, or it cannot save anything.'
        : 'This browser does not let the page store anything, so results would be lost. A private window can be the reason. Try a normal window or another browser.'}
    </p>
  )
  if (log && spool) {
    return (
      <main className={checked.page}>
        {problem}
        <SpoolPage key={spool.id} spool={spool} log={log} changed={refresh} />
        <Safe log={log} changed={refresh} />
      </main>
    )
  }
  return (
    <main className={checked.page}>
      <h1>Tune a filament</h1>
      <p className={styles.lead}>Find the values for a spool with a few small prints, and keep them. For the Bambu Lab H3C and Bambu Studio 2.9.2.</p>
      {problem}
      {log && (
        <>
          {empty ? (
            <h2>Add your first spool</h2>
          ) : (
            <>
              <h2>Your spools</h2>
              <ul className={styles.spools}>
                {[...log.spools]
                  .sort((a, b) => (a.added < b.added ? 1 : -1))
                  .map(({ id, color, name, maker, product }) => {
                    const lines = log.entries.filter((entry) => entry.spool === id).length
                    return (
                      <li key={id}>
                        <a href={`#${id}`}>
                          <span className={checked.swatch} style={{ background: color }} aria-hidden="true" />
                          <span>
                            <strong>{name}</strong>
                            <span className={checked.menu}>
                              {maker} {product}, {lines === 1 ? '1 line' : `${lines} lines`} in the log
                            </span>
                          </span>
                        </a>
                      </li>
                    )
                  })}
              </ul>
            </>
          )}
          {empty || adding ? (
            <AddSpool
              cancel={empty ? undefined : () => setAdding(false)}
              save={async (spool, entries) => {
                await add({ spools: [spool], entries })
                await refresh()
                setAdding(false)
                location.hash = spool.id
              }}
            />
          ) : (
            <button type="button" className={checked.primary} onClick={() => setAdding(true)}>
              Add a spool
            </button>
          )}
          <Safe log={log} changed={refresh} />
        </>
      )}
    </main>
  )
}
