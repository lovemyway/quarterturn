/** Turns a case into something to perform: a state, and every known way to solve it. */
import type { Case } from '../data/algs'
import { before, reached } from './cases'
import { felt, rotateHold, spins, YELLOW_UP, type Hold } from './hold'
import { apply, chunks, parse, write, type Cube, type Move } from './moves'
import { shortcuts } from './tracker'

export interface Plan {
  start: Cube
  /** The chosen algorithm first, then the others and other ways to line up */
  paths: Move[][]
  /** The chosen path in the groups it is memorised in */
  parts: Move[][]
  /** Only when it starts halfway, where the cube may already be tipped */
  holds?: Hold[]
}

/** Triggers and beginner steps have a fixed hold; the last layer and pairs can be seen from anywhere */
export const turnable = (c: Case) => c.kind !== 'free'

/** Lining up: turn the top, or walk around the cube */
const SETUPS: Move[][] = [[], ['U'], ['U2'], ["U'"], ['y'], ['y2'], ["y'"]]

export function plan(c: Case, alg: string, angle = 0, from = 0): Plan {
  const moves = parse(alg)
  if (from > 0) {
    const done = moves.slice(0, from)
    let skip = from
    const parts = chunks(alg).flatMap((part) => {
      const rest = part.slice(skip)
      skip = Math.max(0, skip - part.length)
      return rest.length > 0 ? [rest] : []
    })
    const tip = (hold: Hold) => done.reduce((h, m) => {
      const { rotation } = felt(m)
      return rotation ? rotateHold(h, rotation) : h
    }, hold)
    return { start: apply(before(moves), done), paths: [moves.slice(from)], parts, holds: spins(YELLOW_UP).map(tip) }
  }

  const start = angle ? apply(before(moves), [write('U', angle)]) : before(moves)
  if (!turnable(c)) return { start, paths: [moves], parts: chunks(alg) }

  const options = [alg, ...c.algs.filter((a) => a !== alg)].flatMap((a) =>
    SETUPS.map((setup) => ({ setup, path: [...setup, ...parse(a)] })).filter(({ path }) => reached(c.kind, apply(start, path))),
  )
  // Lining up with U2 for an algorithm that starts with U' is simply U
  const [main, detour] = shortcuts(options[0].path).reverse()
  const paths = [main, ...(detour ? [detour] : []), ...options.slice(1).flatMap(({ path }) => shortcuts(path))]

  let parts = [options[0].setup, ...chunks(alg)]
  if (detour) {
    const rest = chunks(alg)
    parts = [main.slice(0, main.length - moves.length + 1), rest[0].slice(1), ...rest.slice(1)]
  }
  return { start, paths, parts: parts.filter((part) => part.length > 0) }
}
