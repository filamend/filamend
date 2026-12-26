import { type PointerEvent, type ReactNode, useId, useState } from 'react'
import type { Layer } from '../read/index.ts'
import type { Jump } from '../rules/index.ts'
import styles from './check.module.css'

/** Round axis steps: at most `most` of them up to `max`. */
function ticks(max: number, most: number): number[] {
  const rough = max / most
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough)!
  return Array.from({ length: Math.floor(max / step + 1e-9) + 1 }, (_, i) => Number((i * step).toPrecision(6)))
}

const percent = (share: number) => `${share * 100}%`
const seconds = (time: number) => (time < 60 ? `${time.toFixed(time < 10 ? 1 : 0)} s` : `${Math.floor(time / 60)} min ${Math.round(time % 60)} s`)
const JUMPS_LISTED = 6

/** One panel: a stepped line over the height of the part, bottom to top as it is printed. */
function Panel({ title, layers, value, top, at, className, children }: {
  title: string
  layers: Layer[]
  value: (layer: Layer) => number | null
  top: number
  at: Layer
  className?: string
  children?: (x: (value: number) => string) => ReactNode
}) {
  // not spread into Math.max: a tall print has more layers than a call takes arguments
  const max = layers.reduce((most, layer) => Math.max(most, value(layer) ?? 0), 0) * 1.05 || 1
  let path = ''
  let below = 0
  let last: number | null = null
  for (const layer of layers) {
    const now = value(layer)
    // a part printed after another one starts at the plate again
    if (layer.z < below) [below, last] = [0, null]
    if (now !== null) {
      if (last === null) path += `M${now} ${below}`
      else if (now !== last) path += `H${now}`
      path += `V${layer.z}`
    }
    last = now
    below = layer.z
  }
  const x = (v: number) => percent(v / max)
  const current = value(at)
  return (
    <div className={className}>
      <p className={styles.panelTitle}>{title}</p>
      <div className={styles.plot}>
        {ticks(max, 4).map((t) => (
          <span key={t} className={styles.gridX} style={{ left: x(t) }}>
            <span>{t}</span>
          </span>
        ))}
        <svg viewBox={`0 0 ${max} ${top}`} preserveAspectRatio="none" aria-hidden="true">
          <path d={path} transform={`matrix(1 0 0 -1 0 ${top})`} />
        </svg>
        {children?.(x)}
        <span className={styles.cursor} style={{ bottom: percent(at.z / top) }} />
        {current !== null && <span className={styles.dot} style={{ left: x(current), bottom: percent(at.z / top) }} />}
      </div>
    </div>
  )
}

/** Outer wall speed and layer time over the height, with the jumps marked. */
export default function WallChart({ layers, jumps }: { layers: Layer[]; jumps: Jump[] }): ReactNode {
  const [index, setIndex] = useState(() => (jumps[0]?.layer ?? 1) - 1)
  const id = useId()
  const layer = layers[index]!
  const top = layers.reduce((most, l) => Math.max(most, l.z), 0) || 1
  const point = (event: PointerEvent<HTMLElement>) => {
    const plot = (event.target as HTMLElement).closest(`.${styles.plot}`)?.getBoundingClientRect()
    if (!plot) return
    const z = ((plot.bottom - event.clientY) / plot.height) * top
    const found = layers.findIndex((l) => l.z >= z)
    setIndex(found < 0 ? layers.length - 1 : found)
  }
  const text = `Layer ${index + 1}, ${Number(layer.z.toFixed(2))} mm high: ${
    layer.speed === null ? 'no outer wall' : `outer wall ${Math.round(layer.speed)} mm/s`
  }, ${seconds(layer.time)}`
  return (
    <figure className={styles.chart}>
      <div className={styles.panels} onPointerMove={point} onPointerDown={point}>
        <div className={styles.axis} aria-hidden="true">
          <p className={styles.panelTitle}>mm</p>
          <div className={styles.axisPlot}>
            {ticks(top, 5).map((t) => (
              <span key={t} style={{ bottom: percent(t / top) }}>{t}</span>
            ))}
          </div>
        </div>
        <Panel title="Outer wall speed, mm/s" layers={layers} value={(l) => l.speed} top={top} at={layer} className={styles.speed}>
          {(x) =>
            // at the bottom of the layer, where the line turns
            jumps.map((j) => (
              <span key={j.layer} className={styles.jump} style={{ left: x(Math.min(j.from, j.to)), width: x(Math.abs(j.to - j.from)), bottom: percent((layers[j.layer - 2]?.z ?? 0) / top) }} />
            ))
          }
        </Panel>
        <Panel title="Layer time, s" layers={layers} value={(l) => l.time} top={top} at={layer} className={styles.time} />
      </div>
      <label className={styles.slider} htmlFor={id}>
        <span>Go through the layers</span>
        <input
          id={id}
          type="range"
          min={1}
          max={layers.length}
          value={index + 1}
          aria-valuetext={text}

          onChange={(event) => setIndex(Number(event.target.value) - 1)}
        />
      </label>
      <p className={styles.readout}>{text}</p>
      <figcaption>
        {jumps.length > 0 && (
          <p>
            <span className={styles.jumpKey} aria-hidden="true" /> Jumps:{' '}
            {jumps.slice(0, JUMPS_LISTED).map((j) => `${Number(j.z.toFixed(2))} mm (${Math.round(j.from)} to ${Math.round(j.to)} mm/s)`).join(', ')}
            {jumps.length > JUMPS_LISTED && ` and ${jumps.length - JUMPS_LISTED} more`}
          </p>
        )}
        <p>Layer time counts the moves in the file, without speeding up, slowing down and filament changes. A printed layer takes a little longer.</p>
      </figcaption>
    </figure>
  )
}
