import { ReadError } from '../../check/read/index.ts'

/** Measured in Chromium: this many as an STL take 2.4 s and 420 MB, as a 3MF 3.5 s and 740 MB. The limit for a browser is 1 GB. */
export const MAX_TRIANGLES = 2_000_000
export const MAX_FILE = 100 * 1024 * 1024
/** A 3MF is packed text: two million triangles have about 150 MB, painted ones more. */
export const MAX_UNPACKED = 500 * 1024 * 1024

export const tooMany = () =>
  new ReadError('This model has more than 2 million triangles. That is too much for this page. In Bambu Studio, right-click it, choose "Simplify Model" and export it again.')
