import { explore, type Answer } from './explore'
import { Search } from './shortest'
import { solved, type Cube } from './moves'

export interface Question {
  id: number
  /** Null only gets the tables ready */
  cube: Cube | null
}
export interface Reply extends Answer {
  id: number
}

let current = 0
addEventListener('message', ({ data: { id, cube } }: MessageEvent<Question>) => {
  current = id
  if (!cube) void new Search(solved())
  else void explore(cube, (answer) => postMessage({ id, ...answer } satisfies Reply), () => current === id)
})
