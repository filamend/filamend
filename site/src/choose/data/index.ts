import json from './levels.json'

export type LevelName =
  | '0.24mm Draft'
  | '0.20mm Default'
  | '0.16mm Default'
  | '0.16mm High Quality'
  | '0.12mm High Quality'
  | '0.08mm High Quality'
  | '0.20mm Strong'
export type Material = 'PLA' | 'PETG' | 'ASA' | 'TPU'

/** A preset's name and its values for the standard hotend, as Bambu Studio stores them. */
export interface Preset {
  preset: string
  values: Record<string, string>
}

/** The levels for the 0.4 nozzle and Bambu's Generic filaments, written by src/page_data.py. */
export const data = json as unknown as {
  /** What fits on the printer in mm: width, depth, height. */
  bed: [number, number, number]
  levels: Record<LevelName, Preset>
  materials: Record<Material, Preset>
}

export const levelNames = Object.keys(data.levels) as LevelName[]
export const materialNames = Object.keys(data.materials) as Material[]

/** "15%" is 15. */
export const value = ({ values }: Preset, key: string): number => parseFloat(values[key]!)
