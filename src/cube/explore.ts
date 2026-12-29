/** Keeps looking for a shorter solution for a few seconds, in slices, so others get a turn */
import type { Cube, Move } from './moves'
import { Search } from './shortest'

export interface Answer {
  /** In the cube's own notation */
  moves: Move[]
  /** Nothing better will come */
  final: boolean
  /** Every shorter solution has been ruled out */
  proven: boolean
}

/** After this the next improvement usually takes minutes */
export const PATIENCE = 4000

export async function explore(cube: Cube, tell: (answer: Answer) => void, wanted: () => boolean, slice = 40) {
  const search = new Search(cube)
  const end = performance.now() + PATIENCE
  if (search.done) return tell({ moves: search.best!, final: true, proven: true })
  while (wanted()) {
    const better = search.run(slice)
    const over = search.done || (search.best !== null && performance.now() > end)
    if (search.best && (better || over)) tell({ moves: search.best, final: over, proven: search.proven })
    if (over) return
    await new Promise((resolve) => setTimeout(resolve))
  }
}
