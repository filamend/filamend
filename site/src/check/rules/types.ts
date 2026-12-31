import type { Stock } from '../data/index.ts'
import type { Sliced } from '../read/index.ts'

export interface Fix {
  /** The setting in Bambu Studio's words and where it sits. */
  name: string
  menu: string
  now: string
  change: string
  /** What it solves, for the answer to a defect. */
  problem?: Problem
}

export type Problem = 'nozzle-hot' | 'nozzle-cold' | 'bed-cold' | 'speed-jump'

export interface Finding {
  rule: 'preset' | 'temperature' | 'flow' | 'jump' | 'plate'
  /** Higher comes first. */
  weight: number
  title: string
  /** The part of the print it is about: layers with their height, or the whole print. */
  where: string
  evidence: string
  fixes: Fix[]
  why: string
  source: { text: string; url: string | null }
  /** What no print has confirmed; absent for a plain fact. */
  unproven?: string
}

export type Topic = 'preset' | 'temperature' | 'flow' | 'jump' | 'plate' | 'bed'

/** What a rule could not check. A rule that leaves early without a finding must say so with this. */
export interface Skipped {
  topic: Topic
  /** One filament, or the whole topic. */
  filament?: number
  because: string
}

/** Something to know that is no fault. */
export interface Note {
  note: string
}

export type Outcome = Finding | Skipped | Note
export type Rule = (sliced: Sliced, stock: Stock) => Outcome[]
