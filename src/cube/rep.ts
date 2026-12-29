/** Turns a case into something to perform: a state, and every known way to solve it. */
import type { Case } from '../data/algs'
import { before, reached } from './cases'
import { felt, rotateHold, spins, YELLOW_UP, type Hold } from './hold'
import { amount, apply, base, chunks, parse, write, type Cube, type Move } from './moves'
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

/** An algorithm with the moves that line it up. U2 before an algorithm that starts with U' becomes U. */
export function lineUp(setup: readonly Move[], alg: string): { path: Move[]; parts: Move[][] } {
  const [first, ...rest] = chunks(alg)
  const last = setup.at(-1)
  let parts = [[...setup], first, ...rest]
  if (last && base(last) === base(first[0])) {
    const total = (amount(last) + amount(first[0])) % 4
    parts = [[...setup.slice(0, -1), ...(total ? [write(base(last), total)] : [])], first.slice(1), ...rest]
  }
  parts = parts.filter((part) => part.length > 0)
  return { path: parts.flat(), parts }
}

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
  const { path, parts } = lineUp(options[0].setup, alg)
  const paths = [path, ...options.flatMap((o) => shortcuts(o.path))]
  return { start, paths: paths.filter((p, i) => paths.findIndex((q) => q.join() === p.join()) === i), parts }
}
