import { type Stand, SIDES, standing } from './stand.ts'
import { type Surface, surfaceOf } from './surface.ts'
import { type Walls, wallsOf } from './walls.ts'

export type { Side, Stand } from './stand.ts'
export type { Surface } from './surface.ts'

export interface Measures {
  /** Share of the sides where the surface does not close, 0 to 1. */
  open: number
  walls: Walls
  /** The part on each of its six sides, as it lies in the file first. */
  stands: Stand[]
}

/** Measures a part. `step` is called between the slow parts with the share done. */
export async function measure(points: Float32Array, step: (share: number) => Promise<void>): Promise<{ surface: Surface; measures: Measures }> {
  const surface = surfaceOf(points)
  await step(1 / 8)
  const walls = wallsOf(surface)
  const stands: Stand[] = []
  for (let side = 0; side < SIDES.length; side++) {
    await step((side + 2) / 8)
    stands.push(standing(surface, side))
  }
  return { surface, measures: { open: surface.open, walls, stands } }
}
