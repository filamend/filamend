import useBaseUrl from '@docusaurus/useBaseUrl'
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import type { Model } from '../../choose/index.ts'
import Choose, { type Answers, FIRST_ANSWERS } from '../../choose/page/Choose.tsx'
import { keep } from '../../offline.ts'
import type { Read } from '../read/index.ts'
import styles from './check.module.css'
import Diagnose from './Diagnose.tsx'
import Report from './Report.tsx'
import type { Answer, Job } from './worker.ts'

type State =
  | { step: 'empty' }
  | { step: 'reading'; name: string; share: number }
  | { step: 'failed'; name: string; message: string }
  | { step: 'done'; name: string; file: Blob; read: Read }
  | { step: 'done'; name: string; file: Blob; model: Model }

interface Example {
  name: string
  file: Blob
}

/** The whole page: drop a model and get a preset for it, drop a sliced file and see what is wrong with it. Nothing leaves the browser. */
export default function Check(): ReactNode {
  const [state, setState] = useState<State>({ step: 'empty' })
  const [over, setOver] = useState(false)
  const [examples, setExamples] = useState<Example[]>()
  const [answers, setAnswers] = useState<Answers>(FIRST_ANSWERS)
  const [ready, setReady] = useState(false)
  const offline = useBaseUrl('/check-offline.js')
  const worker = useRef<Worker>(null)
  const job = useRef<Job & { name: string }>(null)
  const reading = useRef(false)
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
      reading.current = 'share' in data
      if ('share' in data) setState({ step: 'reading', name, share: data.share })
      else if ('read' in data) setState({ step: 'done', name, file, read: data.read })
      else if ('model' in data) setState({ step: 'done', name, file, model: data.model })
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
    // read now, so that the examples work offline too
    const load = async (name: string, url: URL): Promise<Example> => {
      const response = await fetch(url)
      if (!response.ok) throw new Error(response.statusText)
      return { name, file: await response.blob() }
    }
    Promise.all([
      load('Example: a hook', new URL('../../choose/fixtures/hook.stl', import.meta.url)),
      load('Example: a block with a pillar', new URL('../fixtures/step.gcode.3mf', import.meta.url)),
    ]).then(setExamples, () => undefined)
    return () => worker.current?.terminate()
  }, [start])

  useEffect(() => {
    // everything the page needs is loaded; a browser that refuses (a private window) just has no copy
    if (examples && ready && process.env.NODE_ENV === 'production') keep(offline).catch(() => undefined)
  }, [examples, ready, offline])

  const open = useCallback((file: Blob, name: string, pick?: number) => {
    // a worker that still reads may take minutes: the next file gets a new one
    if (reading.current) {
      worker.current?.terminate()
      worker.current = null
    }
    reading.current = true
    job.current = { job: (job.current?.job ?? 0) + 1, file, pick, name }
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
      {step === 'done' ? 'Open another file' : 'Choose a file'}
    </button>
  )
  return (
    <main className={`${styles.page} ${over ? styles.over : ''}`}>
      <input
        ref={input}
        type="file"
        accept=".stl,.3mf,.gcode"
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
          {'model' in state ? (
            <>
              {state.model.parts.length > 1 && (
                <Pick label="Part" value={state.model.part} options={state.model.parts.map((part, i) => [i, part])} onPick={(part) => open(state.file, state.name, part)} />
              )}
              <Choose model={state.model} answers={answers} onAnswers={setAnswers} />
            </>
          ) : (
            <>
              {state.read.plates.length > 1 && (
                <Pick label="Plate" value={state.read.plate} options={state.read.plates.map((plate) => [plate, String(plate)])} onPick={(plate) => open(state.file, state.name, plate)} />
              )}
              <Report read={state.read} />
              <Diagnose sliced={state.read.sliced} file={state.read.plates.length > 1 ? `${state.name}, plate ${state.read.plate}` : state.name} />
            </>
          )}
        </>
      ) : (
        <>
          <h1 className={styles.title}>Choose a preset before slicing, check the file after</h1>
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
                      {state.name} could not be read
                    </h2>
                    <p>{state.message}</p>
                  </div>
                )}
                <p className={styles.invite}>Drop a model or a sliced file here</p>
                <p className={styles.menu}>.stl or .3mf before slicing, .gcode.3mf or .gcode after</p>
                <div className={styles.buttons}>
                  {choose}
                  {['Example model', 'Example sliced file'].map((label, i) => (
                    <button key={label} type="button" disabled={!examples} onClick={() => examples && open(examples[i]!.file, examples[i]!.name)}>
                      {label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>
          <div className={styles.ways}>
            <section>
              <h2>Before slicing</h2>
              <p>Drop the model. You get a print preset, a note if the part should lie another way or needs supports, and about how long each level takes.</p>
            </section>
            <section>
              <h2>After slicing</h2>
              <p>
                Drop the sliced file. You see what will go wrong and which setting fixes it. In Bambu Studio: <strong>File &gt; Export &gt; Export plate sliced file</strong>.
              </p>
            </section>
          </div>
          <p className={styles.hint}>For the Bambu Lab H3C. The file stays on your computer. The page sends nothing and changes nothing.</p>
        </>
      )}
    </main>
  )
}

function Pick({ label, value, options, onPick }: { label: string; value: number; options: [number, string][]; onPick: (value: number) => void }) {
  return (
    <label className={styles.plates}>
      {label}{' '}
      <select value={value} onChange={(event) => onPick(Number(event.target.value))}>
        {options.map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )
}
