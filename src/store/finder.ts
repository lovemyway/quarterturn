/** Looks for the cube in a picture without holding up the screen */
import FindWorker from '../photo/find.worker?worker&inline'
import { search, type Answer, type Search } from '../photo/find.worker'
import type { Found, Picture } from '../photo/find'

let worker: Worker | null | undefined
let last = 0

export function locate(picture: Picture, guided: boolean): Promise<Found> {
  if (worker === undefined) {
    try {
      worker = new FindWorker()
    } catch {
      worker = null
    }
  }
  const w = worker
  // Without a worker the screen stands still for a moment, after it has said why
  const here = () => new Promise<Found>((done) => setTimeout(() => done(search(picture, guided)), 50))
  if (!w) return here()
  const id = ++last
  return new Promise((done) => {
    const stop = () => {
      w.removeEventListener('message', hear)
      w.removeEventListener('error', fail)
    }
    const hear = ({ data }: MessageEvent<Answer>) => {
      if (data.id !== id) return
      stop()
      done(data.found)
    }
    // Some pages let a worker be made, but not run
    const fail = () => {
      stop()
      worker = null
      void here().then(done)
    }
    w.addEventListener('message', hear)
    w.addEventListener('error', fail)
    w.postMessage({ id, picture, guided } satisfies Search)
  })
}
