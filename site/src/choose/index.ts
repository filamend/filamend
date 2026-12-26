import { data, type LevelName, levelNames, type Material, materialNames } from './data/index.ts'
import { type Estimate, estimate, layersOf } from './estimate/index.ts'
import { type Measures, measure } from './measure/index.ts'
import { type Kind, readModel } from './read/index.ts'
import { fits } from './rules/index.ts'

export interface Model {
  /** The names of all parts in the file and which one this is. */
  parts: string[]
  part: number
  measures: Measures
  /** Undefined for a part that does not fit on the printer. */
  estimates: Record<LevelName, Record<Material, Estimate>> | undefined
}

const each = <K extends string, V>(keys: K[], of: (key: K) => V) => Object.fromEntries(keys.map((key) => [key, of(key)])) as Record<K, V>

/** Reads and measures one part of a model file. Reading is the first half of the progress. */
export async function examine(file: Blob, kind: Kind, progress: (share: number) => void, wanted?: number): Promise<Model> {
  const { points, parts, part } = await readModel(file, kind, (share) => progress(share / 2), wanted)
  const { surface, measures } = await measure(points, async (share) => {
    progress(0.5 + share / 2)
    // a newer file gets its turn
    await new Promise((next) => setTimeout(next))
  })
  const estimates = fits(measures)
    ? each(levelNames, (name) => {
        const layers = layersOf(surface, data.levels[name])
        return each(materialNames, (material) => estimate(layers, data.materials[material]))
      })
    : undefined
  return { parts, part, measures, estimates }
}
