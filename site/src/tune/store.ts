// Keeps the log in this browser (IndexedDB). A line is added on its own and never rewritten as part of a list, so two
// open windows cannot overwrite each other's results.
import type { Entry, Log, Spool } from './log.ts'

const NAME = 'filamend-tuning'

const answer = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

let opened: Promise<IDBDatabase> | undefined
function open(): Promise<IDBDatabase> {
  opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(NAME, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('spools', { keyPath: 'id' })
      request.result.createObjectStore('entries', { keyPath: 'id' })
    }
    request.onsuccess = () => {
      const database = request.result
      // a later version of this page may change the store: this window must not block it, and can only be reloaded then
      database.onversionchange = () => {
        database.close()
        opened = undefined
      }
      resolve(database)
    }
    request.onerror = () => reject(request.error)
  }).catch((error) => {
    opened = undefined // the next try asks the browser again
    throw error
  })
  return opened
}

export async function load(): Promise<Log> {
  const all = (await open()).transaction(['spools', 'entries'])
  const [spools, entries] = await Promise.all([answer<Spool[]>(all.objectStore('spools').getAll()), answer<Entry[]>(all.objectStore('entries').getAll())])
  return { spools, entries }
}

/** Whether a later version of this page changed the store, so that this one cannot open it any more. */
export const outdated = (error: unknown): boolean => error instanceof DOMException && error.name === 'VersionError'

export const notSaved = (error: unknown): string => (outdated(error) ? 'Not saved. Reload the page first.' : 'Not saved. Try again.')

/** Asks the browser once per visit not to delete the log when it needs space; it may say no. */
let asked: Promise<boolean> | undefined

/** Adds spools and lines, all or none, and tells the other windows. */
export async function add({ spools = [], entries = [] }: Partial<Log>): Promise<void> {
  const change = (await open()).transaction(['spools', 'entries'], 'readwrite')
  for (const spool of spools) change.objectStore('spools').add(spool)
  for (const entry of entries) change.objectStore('entries').add(entry)
  await new Promise<void>((resolve, reject) => {
    change.oncomplete = () => resolve()
    change.onabort = () => reject(change.error)
  })
  asked ??= navigator.storage?.persist?.().catch(() => false)
  const channel = new BroadcastChannel(NAME)
  channel.postMessage('changed')
  channel.close()
}

/** Calls back when another window added something. */
export function watch(changed: () => void): () => void {
  const channel = new BroadcastChannel(NAME)
  channel.onmessage = changed
  return () => channel.close()
}

const EXPORTED = 'filamend-tuning-exported'
/** The ids of the lines that are in a file. Not the time of the export: a clock can be wrong. */
export function exported(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(EXPORTED) ?? '[]') as string[])
  } catch {
    return new Set() // unreadable: one reminder too many, but the page opens
  }
}
export const markExported = (entries: Entry[]): void => localStorage.setItem(EXPORTED, JSON.stringify([...new Set([...exported(), ...entries.map(({ id }) => id)])]))
