import { type ReactNode, useState } from 'react'
import type { Log } from '../../tune/log.ts'
import { shrink } from '../../tune/page/photo.ts'
import { save } from '../../tune/page/Safe.tsx'
import { stock } from '../data/index.ts'
import type { Sliced } from '../read/index.ts'
import type { Defect } from '../rules/diagnose.ts'
import styles from './check.module.css'
import { savedHtml } from './saved.ts'

const MOST = 4

/** Keeps a diagnosis as a file of the person's own. The page stores nothing of it. */
export default function Save({ sliced, file, defect, log }: { sliced: Sliced; file: string; defect: Defect; log: Log | undefined }): ReactNode {
  const [note, setNote] = useState('')
  const [photos, setPhotos] = useState<string[]>([])
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  const choose = async (files: File[]) => {
    setBusy(true)
    setPhotos([])
    setProblem(files.length > MOST ? `Only the first ${MOST} photos are taken.` : '')
    try {
      const drawn: string[] = []
      // one after the other: large photos at once may not fit into a phone's memory
      for (const photo of files.slice(0, MOST)) drawn.push(await shrink(photo))
      setPhotos(drawn)
    } catch {
      setProblem('This browser cannot open one of the pictures. Try JPEGs.')
    }
    setBusy(false)
  }
  const download = () => {
    // the person's own day, as 2027-01-31
    const date = new Date().toLocaleDateString('sv')
    const html = savedHtml({ date, file, sliced, stock, defect, log, note: note.trim(), photos })
    save(new Blob([html], { type: 'text/html' }), `filamend-diagnosis-${date}-${defect}.html`)
  }
  return (
    <section className={styles.note} aria-labelledby="save-diagnosis">
      <h3 id="save-diagnosis">Keep this diagnosis</h3>
      <p>Save it as a file, to see later what you tried and why. The browser keeps no copy.</p>
      <div className={styles.keep}>
        <label>
          Note
          <textarea rows={3} value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
        <label>
          Photos, up to {MOST}
          <input type="file" accept="image/*" multiple disabled={busy} onChange={(event) => void choose([...(event.target.files ?? [])])} />
        </label>
        <p className={styles.menu}>The note and photos only help your memory. They do not change the advice. Photos lose their location.</p>
        {problem && <p role="alert">{problem}</p>}
        {photos.length > 0 && (
          <div className={styles.photos}>
            {photos.map((src, i) => (
              <img key={i} src={src} alt={`Your photo ${i + 1}`} />
            ))}
          </div>
        )}
        <button type="button" disabled={busy} onClick={download}>
          Save the diagnosis
        </button>
      </div>
    </section>
  )
}
