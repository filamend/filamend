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
    request.onsuccess = () => resolve(request.result)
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

/** Adds spools and lines, all or none, and tells the other windows. */
export async function add({ spools = [], entries = [] }: Partial<Log>): Promise<void> {
  const change = (await open()).transaction(['spools', 'entries'], 'readwrite')
  for (const spool of spools) change.objectStore('spools').add(spool)
  for (const entry of entries) change.objectStore('entries').add(entry)
  await new Promise<void>((resolve, reject) => {
    change.oncomplete = () => resolve()
    change.onabort = () => reject(change.error)
  })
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
/** When the log was last exported here, as ISO time; empty: never. */
export const exported = (): string => localStorage.getItem(EXPORTED) ?? ''
export const markExported = (at: string): void => localStorage.setItem(EXPORTED, at)
