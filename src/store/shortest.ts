/** Asks the solver without holding up the screen */
import SolverWorker from '../cube/shortest.worker?worker&inline'
import { explore, type Answer } from '../cube/explore'
import type { Question, Reply } from '../cube/shortest.worker'
import type { Cube } from '../cube/moves'

let worker: Worker | null | undefined
let last = 0

function solver(): Worker | null {
  if (worker === undefined) {
    try {
      worker = new SolverWorker()
    } catch {
      // No workers here: the same search runs in short slices between frames
      worker = null
    }
  }
  return worker
}

/** The tables take a moment, so start on them as soon as someone may need them */
export const prepareShortest = () => solver()?.postMessage({ id: ++last, cube: null } satisfies Question)

/** Calls back with a first solution and then with every shorter one. Returns a way to stop. */
export function findShortest(cube: Cube, tell: (answer: Answer) => void): () => void {
  const id = ++last
  const w = solver()
  if (!w) {
    let wanted = true
    void explore(cube, tell, () => wanted, 10)
    return () => void (wanted = false)
  }
  const hear = ({ data }: MessageEvent<Reply>) => {
    if (data.id === id) tell(data)
  }
  w.addEventListener('message', hear)
  w.postMessage({ id, cube } satisfies Question)
  let open = true
  return () => {
    if (!open) return
    open = false
    w.removeEventListener('message', hear)
    // A newer message is what makes the worker drop this search
    w.postMessage({ id: ++last, cube: null } satisfies Question)
  }
}
