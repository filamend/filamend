import type { Stock } from '../data/index.ts'
import type { Sliced } from '../read/index.ts'

export interface Fix {
  /** The setting in Bambu Studio's words and where it sits. */
  name: string
  menu: string
  now: string
  change: string
}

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

export type Rule = (sliced: Sliced, stock: Stock) => Finding[]
