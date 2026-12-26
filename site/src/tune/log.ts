// The tuning log: spools, and lines that are only ever added. What counts now follows from the lines. Pure, no browser.

/** The settings the tests find, by their key in Bambu Studio. */
export const TUNED = {
  nozzle_temperature: 'Temperature',
  filament_max_volumetric_speed: 'Flow limit',
  filament_flow_ratio: 'Flow ratio',
  filament_retraction_length: 'Retraction',
  elefant_foot_compensation: 'Elephant foot',
} as const
export type Tuned = keyof typeof TUNED
/** A tested setting, the day the spool was dried, or "the print is good, stop here". */
export type What = Tuned | 'dried' | 'good'

export interface Spool {
  id: string
  maker: string
  product: string
  /** What it is based on: a filament of this repository, or Bambu's stock preset without printer and nozzle. */
  preset: string
  /** #rrggbb */
  color: string
  name: string
  added: string
}

/** What a result belongs to. The numbers are texts, as Bambu Studio stores them. */
export interface Place {
  variant: string
  nozzle: string
  plate: string
  layer: string
}

export interface Entry {
  id: string
  spool: string
  /** ISO time, for the order of the lines. */
  at: string
  what: What
  old: string | null
  new: string | null
  reason: string
  /** Null for the drying date: it belongs to the whole spool. */
  place: Place | null
  /** The line this one takes back. */
  takes: string | null
  /** The Bambu Studio version whose stock values and menus the test used. */
  studio: string
  /** A small JPEG as a data: address. */
  photo: string | null
}

export interface Log {
  spools: Spool[]
  entries: Entry[]
}

const order = (a: Entry, b: Entry) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1)

/** The lines of one spool, the oldest first. */
export const linesOf = (log: Log, spool: string): Entry[] => log.entries.filter((e) => e.spool === spool).sort(order)

function samePlace(what: What, a: Place | null, b: Place | null): boolean {
  if (what === 'dried') return true
  if (!a || !b || a.variant !== b.variant || a.nozzle !== b.nozzle) return false
  return what !== 'elefant_foot_compensation' || (a.plate === b.plate && a.layer === b.layer)
}

export const takenBack = (log: Log): Set<string> => new Set(log.entries.flatMap((e) => e.takes ?? []))

/** The results for a setting at a place, without the lines that only take back. */
const results = (log: Log, spool: string, what: What, place: Place | null) =>
  linesOf(log, spool).filter((e) => e.what === what && e.takes === null && samePlace(what, e.place, place))

/** The line whose value counts now: the newest one nobody took back. */
export function counting(log: Log, spool: string, what: What, place: Place | null): Entry | undefined {
  const taken = takenBack(log)
  return results(log, spool, what, place).findLast((e) => !taken.has(e.id))
}

/** A new line, always after the spool's other `lines` (the oldest first): a clock that was ahead once must not hide later results. */
export const line = (rest: Omit<Entry, 'id' | 'at' | 'takes'> & { takes?: string }, lines: Entry[]): Entry => ({
  id: crypto.randomUUID(),
  at: new Date(Math.max(Date.now(), lines.length > 0 ? Date.parse(lines.at(-1)!.at) + 1 : 0)).toISOString(),
  ...rest,
  takes: rest.takes ?? null,
})

/** The line that takes `entry` back: the value before it counts again, unless a later one already does. */
export function takeBack(log: Log, entry: Entry): Entry {
  const { spool, what, place, studio } = entry
  const now = counting(log, spool, what, place)
  const back = line({ spool, what, place, studio, old: now?.new ?? null, new: null, reason: 'Taken back', photo: null, takes: entry.id }, linesOf(log, spool))
  const after = counting({ ...log, entries: [...log.entries, back] }, spool, what, place)
  // nothing tested is left: the value from before the first test
  return { ...back, new: after ? after.new : results(log, spool, what, place)[0]!.old }
}

// The file. Raise VERSION when the shape changes, and read the older shapes here: fixtures/log-v1.json must always open.

export const VERSION = 1
const KIND = 'tuning log'

/** A file the page cannot take, with a message for the person who chose it. */
export class LogError extends Error {}

const broken = () => new LogError('This file is damaged or was changed by hand. Nothing was imported.')

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw broken()
  return value as Record<string, unknown>
}

function text(value: unknown, form = /^[^]{0,1000}$/): string {
  if (typeof value !== 'string' || !form.test(value)) throw broken()
  return value
}

function time(value: unknown): string {
  const at = text(value, TIME)
  // the year 9999: the line after it would need a fifth digit
  if (Number.isNaN(Date.parse(at)) || at.startsWith('9999')) throw broken()
  return at
}

const orNull = <T>(value: unknown, read: (value: unknown) => T): T | null => (value === null || value === undefined ? null : read(value))

const ID = /^[\w-]{1,64}$/
const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/
const DAY = /^\d{4}-\d\d-\d\d$/
const NUMBER = /^\d{1,4}(\.\d{1,6})?$/
// only a picture inside the file: any other address would ask a server
const PHOTO = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]{1,4000000}$/

function spoolOf(value: unknown): Spool {
  const v = record(value)
  return {
    id: text(v.id, ID),
    maker: text(v.maker),
    product: text(v.product),
    preset: text(v.preset),
    color: text(v.color, /^#[0-9a-f]{6}$/i),
    name: text(v.name),
    added: time(v.added),
  }
}

function entryOf(value: unknown): Entry {
  const v = record(value)
  const what = text(v.what) as What
  if (what !== 'dried' && what !== 'good' && !Object.hasOwn(TUNED, what)) throw broken()
  const read = (of: unknown) => text(of, what === 'dried' ? DAY : what === 'good' ? /^yes$/ : NUMBER)
  const place = orNull(v.place, (of) => {
    const p = record(of)
    return { variant: text(p.variant), nozzle: text(p.nozzle, NUMBER), plate: text(p.plate), layer: text(p.layer, NUMBER) }
  })
  if (!place && what !== 'dried') throw broken()
  return {
    id: text(v.id, ID),
    spool: text(v.spool, ID),
    at: time(v.at),
    what,
    old: orNull(v.old, read),
    new: orNull(v.new, read),
    reason: text(v.reason),
    place,
    takes: orNull(v.takes, (of) => text(of, ID)),
    studio: text(v.studio),
    photo: orNull(v.photo, (of) => text(of, PHOTO)),
  }
}

export const write = (log: Log): string => JSON.stringify({ filamend: KIND, version: VERSION, ...log })

/** Reads an exported file. All or nothing: one broken line refuses the whole file. */
export function read(file: string): Log {
  let value: unknown
  try {
    value = JSON.parse(file)
  } catch {
    throw new LogError('This file is damaged or is not a Filamend tuning log. Nothing was imported.')
  }
  const v = record(value)
  if (v.filamend !== KIND || typeof v.version !== 'number') throw new LogError('This is not a Filamend tuning log.')
  if (v.version > VERSION) throw new LogError('This file comes from a newer version of this page. Reload the page, then import it again.')
  if (v.version !== VERSION || !Array.isArray(v.spools) || !Array.isArray(v.entries)) throw broken()
  return { spools: v.spools.map(spoolOf), entries: v.entries.map(entryOf) }
}

export interface Merge {
  /** What the file has and this browser does not. */
  add: Log
  /** Already here. */
  same: number
  /** Here with other content: this browser's version stays. */
  differ: number
}

export function merge(ours: Log, theirs: Log): Merge {
  const out: Merge = { add: { spools: [], entries: [] }, same: 0, differ: 0 }
  function sort<T extends { id: string }>(mine: T[], file: T[], add: T[], clean: (of: unknown) => T) {
    const known = new Map(mine.map((one) => [one.id, JSON.stringify(clean(one))]))
    for (const one of file) {
      const here = known.get(one.id)
      const now = JSON.stringify(one)
      if (here === undefined) add.push(one)
      else if (here === now) out.same++
      else out.differ++
      known.set(one.id, here ?? now)
    }
  }
  sort(ours.spools, theirs.spools, out.add.spools, spoolOf)
  sort(ours.entries, theirs.entries, out.add.entries, entryOf)
  const spools = new Set([...ours.spools, ...out.add.spools].map((s) => s.id))
  if (out.add.entries.some((e) => !spools.has(e.spool))) throw broken()
  return out
}
