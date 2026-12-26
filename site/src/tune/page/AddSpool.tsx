import { type FormEvent, type ReactNode, useState } from 'react'
import checked from '../../check/page/check.module.css'
import { bambu, generic, makers, rangeOf } from '../data.ts'
import { type Entry, line, type Spool } from '../log.ts'
import { notSaved } from '../store.ts'
import { STUDIO } from '../tests.ts'
import RangeText from './RangeText.tsx'
import styles from './tune.module.css'

const OTHER = ''
export const today = (): string => new Date().toLocaleDateString('sv-SE') // 2026-12-31, in local time

const options = (names: string[]) => names.map((name) => <option key={name}>{name}</option>)

export default function AddSpool({ save, cancel }: { save: (spool: Spool, entries: Entry[]) => Promise<void>; cancel?: () => void }): ReactNode {
  const [filament, setFilament] = useState(makers[0]!)
  const [material, setMaterial] = useState('Generic PLA')
  const [failed, setFailed] = useState('')
  const preset = filament === OTHER ? material : filament
  const range = rangeOf(preset, '0.4')

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name) ?? '').trim()
    // "SUNLU PLA+ 2.0 HQ": the maker is the first word
    const [maker, ...product] = filament.split(' ')
    const spool: Spool = {
      id: crypto.randomUUID(),
      maker: filament === OTHER ? text('maker') : maker!,
      product: filament === OTHER ? text('product') : product.join(' '),
      preset,
      color: text('color'),
      name: text('name'),
      added: new Date().toISOString(),
    }
    const dried = text('dried')
    try {
      await save(spool, dried ? [line({ spool: spool.id, what: 'dried', old: null, new: dried, reason: 'Entered with the spool', place: null, studio: STUDIO, photo: null }, [])] : [])
    } catch (error) {
      setFailed(notSaved(error))
    }
  }
  return (
    <form className={styles.form} onSubmit={(event) => void submit(event)}>
      <label className={styles.wide}>
        Filament
        <select value={filament} onChange={(event) => setFilament(event.target.value)}>
          <optgroup label="With a Filamend preset">{options(makers)}</optgroup>
          <optgroup label="Bambu Lab">{options(bambu)}</optgroup>
          <option value={OTHER}>Another filament</option>
        </select>
      </label>
      {filament === OTHER && (
        <>
          <label>
            Maker
            <input name="maker" required maxLength={60} autoComplete="off" />
          </label>
          <label>
            Product
            <input name="product" required maxLength={60} autoComplete="off" placeholder="as on the spool" />
          </label>
          <label className={styles.wide}>
            Material
            <select value={material} onChange={(event) => setMaterial(event.target.value)}>
              {generic.map((name) => (
                <option key={name} value={name}>
                  {name.replace('Generic ', '')}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      {range && <RangeText range={range} />}
      <label>
        Name
        <input name="name" required maxLength={60} autoComplete="off" placeholder="Black, second spool" />
      </label>
      <label>
        Color
        <input name="color" type="color" defaultValue="#808080" />
      </label>
      <label>
        Last dried, if you know
        <input name="dried" type="date" max={today()} />
      </label>
      {failed && (
        <p role="alert" className={styles.wide}>
          {failed}
        </p>
      )}
      <div className={`${styles.row} ${styles.wide}`}>
        <button type="submit" className={checked.primary}>
          Save the spool
        </button>
        {cancel && (
          <button type="button" onClick={cancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}
