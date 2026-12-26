import useBaseUrl from '@docusaurus/useBaseUrl'
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import type { Read } from '../read/index.ts'
import styles from './check.module.css'
import Report from './Report.tsx'
import type { Answer, Job } from './worker.ts'

type State =
  | { step: 'empty' }
  | { step: 'reading'; name: string; share: number }
  | { step: 'failed'; name: string; message: string }
  | { step: 'done'; name: string; file: Blob; read: Read }

const EXAMPLE = 'Example: a block with a pillar'

/** Keeps the page's own files in the browser, so that it opens again without network. */
async function keep(script: string) {
  // before the first wait: afterwards somebody may be on another page
  const loaded = performance.getEntriesByType('resource').map((entry) => entry.name)
  const files = [location.origin + location.pathname, ...loaded].filter((name) => name.startsWith(`${location.origin}/`))
  await navigator.serviceWorker.register(script)
  const { active } = await navigator.serviceWorker.ready
  active?.postMessage([...new Set(files)])
}

/** The whole page: drop a file, see what is wrong with it. Nothing leaves the browser. */
export default function Check(): ReactNode {
  const [state, setState] = useState<State>({ step: 'empty' })
  const [over, setOver] = useState(false)
  const [example, setExample] = useState<Blob>()
  const [ready, setReady] = useState(false)
  const offline = useBaseUrl('/check-offline.js')
  const worker = useRef<Worker>(null)
  const job = useRef<Job & { name: string }>(null)
  const input = useRef<HTMLInputElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  // one worker for all files, started with the page: it must be there when the network is gone
  const start = useCallback(() => {
    const next = new Worker(new URL('./worker.ts', import.meta.url))
    next.onmessage = ({ data }: MessageEvent<Answer>) => {
      if (data.job === 0) setReady(true)
      const current = job.current
      if (!current || data.job !== current.job) return
      const { name, file } = current
      if ('share' in data) setState({ step: 'reading', name, share: data.share })
      else if ('read' in data) setState({ step: 'done', name, file, read: data.read })
      else setState({ step: 'failed', name, message: data.error })
    }
    // it could not start, or ran out of memory: the next file gets a new one
    next.onerror = () => {
      next.terminate()
      worker.current = null
      if (job.current) setState({ step: 'failed', name: job.current.name, message: 'The page could not read this file.' })
    }
    worker.current = next
    return next
  }, [])

  useEffect(() => {
    start()
    // read now, so that the example works offline too
    fetch(new URL('../fixtures/step.gcode.3mf', import.meta.url))
      .then(async (response) => response.ok && setExample(await response.blob()))
      .catch(() => undefined)
    return () => worker.current?.terminate()
  }, [start])

  useEffect(() => {
    // everything the page needs is loaded; a browser that refuses (a private window) just has no copy
    if (example && ready && process.env.NODE_ENV === 'production') keep(offline).catch(() => undefined)
  }, [example, ready, offline])

  const open = useCallback((file: Blob, name: string, plate?: number) => {
    job.current = { job: (job.current?.job ?? 0) + 1, file, plate, name }
    setState({ step: 'reading', name, share: 0 })
    const { name: _, ...message } = job.current
    ;(worker.current ?? start()).postMessage(message)
  }, [start])

  // a drop anywhere counts; without this the browser would leave the page and open the file
  useEffect(() => {
    const files = (event: globalThis.DragEvent) => event.dataTransfer?.types.includes('Files')
    const hover = (event: globalThis.DragEvent) => {
      if (!files(event)) return
      event.preventDefault()
      setOver(true)
    }
    const leave = (event: globalThis.DragEvent) => event.relatedTarget === null && setOver(false)
    const drop = (event: globalThis.DragEvent) => {
      if (!files(event)) return
      event.preventDefault()
      setOver(false)
      const file = event.dataTransfer?.files[0]
      if (file) open(file, file.name)
    }
    window.addEventListener('dragover', hover)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', hover)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [open])

  const { step } = state
  useEffect(() => {
    if (step === 'done' || step === 'failed') heading.current?.focus()
  }, [step])

  const choose = (
    <button type="button" className={styles.primary} onClick={() => input.current?.click()}>
      {step === 'done' ? 'Check another file' : 'Choose a file'}
    </button>
  )
  return (
    <main className={`${styles.page} ${over ? styles.over : ''}`}>
      <input
        ref={input}
        type="file"
        accept=".3mf,.gcode"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) open(file, file.name)
          event.target.value = '' // the same file again, after slicing it again
        }}
      />
      {step === 'done' ? (
        <>
          <header className={styles.head}>
            <h1 ref={heading} tabIndex={-1}>
              {state.name}
            </h1>
            {choose}
          </header>
          {state.read.plates.length > 1 && (
            <label className={styles.plates}>
              Plate{' '}
              <select value={state.read.plate} onChange={(event) => open(state.file, state.name, Number(event.target.value))}>
                {state.read.plates.map((plate) => (
                  <option key={plate}>{plate}</option>
                ))}
              </select>
            </label>
          )}
          <Report read={state.read} />
        </>
      ) : (
        <>
          <h1 className={styles.title}>Check a sliced file before you print</h1>
          <section className={styles.drop} aria-label="Your file">
            {step === 'reading' ? (
              <>
                <p>Reading {state.name}</p>
                <progress max={1} value={state.share} aria-label="Reading the file" />
                <p className={styles.menu}>{Math.round(state.share * 100)} %</p>
              </>
            ) : (
              <>
                {step === 'failed' && (
                  <div role="alert" className={styles.failed}>
                    <h2 ref={heading} tabIndex={-1}>
                      {state.name} could not be checked
                    </h2>
                    <p>{state.message}</p>
                  </div>
                )}
                <p className={styles.invite}>Drop a sliced file here</p>
                <p className={styles.menu}>.gcode.3mf or .gcode from Bambu Studio</p>
                <div className={styles.buttons}>
                  {choose}
                  <button type="button" disabled={!example} onClick={() => example && open(example, EXAMPLE)}>
                    Try an example
                  </button>
                </div>
              </>
            )}
          </section>
          <p className={styles.hint}>
            In Bambu Studio: slice the plate, then <strong>File &gt; Export &gt; Export plate sliced file</strong>. The file stays on your computer. The page
            sends nothing and changes nothing.
          </p>
        </>
      )}
    </main>
  )
}
