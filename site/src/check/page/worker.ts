import { examine, type Model } from '../../choose/index.ts'
import { modelKind } from '../../choose/read/index.ts'
import { read, ReadError, type Read } from '../read/index.ts'

export interface Job {
  job: number
  file: Blob
  /** The plate of a sliced file, or the part of a model file, counted from 0. */
  pick?: number
}
/** Job 0 says that the worker is there. */
export type Answer = { job: number } & ({ share: number } | { read: Read } | { model: Model } | { error: string })

declare const __webpack_public_path__: string
// Docusaurus adds a helper to every bundle that needs webpack's runtime, which a worker of one module lacks: naming
// a part of the runtime brings it in. Without this line the worker fails on its first line.
void __webpack_public_path__

const answer = (message: Answer) => postMessage(message)
let latest = 0

onmessage = async ({ data: { job, file, pick } }: MessageEvent<Job>) => {
  latest = job
  let shown = 0
  try {
    const progress = (share: number) => {
      // a newer file: stop with this one
      if (job !== latest) throw new ReadError('replaced')
      if (share - shown < 0.01) return
      shown = share
      answer({ job, share })
    }
    const kind = await modelKind(file)
    if (kind) answer({ job, model: await examine(file, kind, progress, pick) })
    else answer({ job, read: await read(file, progress, pick) })
  } catch (error) {
    if (!(error instanceof ReadError)) console.error(error)
    answer({ job, error: error instanceof ReadError ? error.message : 'The page could not read this file.' })
  }
}
answer({ job: 0, share: 0 })
