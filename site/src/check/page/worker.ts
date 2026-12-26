import { read, ReadError, type Read } from '../read/index.ts'

export interface Job {
  job: number
  file: Blob
  plate?: number
}
/** Job 0 says that the worker is there. */
export type Answer = { job: number } & ({ share: number } | { read: Read } | { error: string })

declare const __webpack_public_path__: string
// Docusaurus adds a helper to every bundle that needs webpack's runtime, which a worker of one module lacks: naming
// a part of the runtime brings it in. Without this line the worker fails on its first line.
void __webpack_public_path__

const answer = (message: Answer) => postMessage(message)
let latest = 0

onmessage = async ({ data: { job, file, plate } }: MessageEvent<Job>) => {
  latest = job
  let shown = 0
  try {
    const done = await read(
      file,
      (share) => {
        // a newer file: stop unpacking this one
        if (job !== latest) throw new ReadError('replaced')
        if (share - shown < 0.01) return
        shown = share
        answer({ job, share })
      },
      plate,
    )
    answer({ job, read: done })
  } catch (error) {
    if (!(error instanceof ReadError)) console.error(error)
    answer({ job, error: error instanceof ReadError ? error.message : 'The page could not read this file.' })
  }
}
answer({ job: 0, share: 0 })
