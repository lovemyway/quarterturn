/**
 * The white cross, solved in the fewest turns. Only four edges matter, so there are
 * 190 080 states and a table of all of them is made in one go.
 */
import { apply, base, FACES, invert, PERMS, simplify, solved, STICKERS, write, type Cube, type Face, type Move } from './moves'
import { pick, sequence } from './scramble'

/** White stickers of the four white edges, in the yellow-up view */
const WHITE = [28, 30, 32, 34]
const SPOTS = STICKERS.flatMap(({ pos }, i) => (pos.filter((v) => v !== 0).length === 2 ? [i] : []))
const SPOT = new Map(SPOTS.map((position, i) => [position, i]))

const MOVES: Move[] = FACES.flatMap((f) => [1, 3, 2].map((n) => write(f, n)))
/** Where each edge position goes, per move */
const GOES = MOVES.map((move) => {
  const to = new Uint8Array(24)
  PERMS[move].forEach((from, at) => {
    if (SPOT.has(from)) to[SPOT.get(from)!] = SPOT.get(at)!
  })
  return to
})

const pack = (a: number, b: number, c: number, d: number) => ((a * 24 + b) * 24 + c) * 24 + d
const read = (cube: Cube) => {
  const [a, b, c, d] = WHITE.map((id) => SPOT.get(cube.indexOf(id))!)
  return pack(a, b, c, d)
}
const after = (state: number, to: Uint8Array) =>
  pack(to[Math.floor(state / 13824)], to[Math.floor(state / 576) % 24], to[Math.floor(state / 24) % 24], to[state % 24])

/** Turns from every state to `goal`. A half turn counts as one. */
function distances(goal: number): Uint8Array {
  const table = new Uint8Array(24 ** 4).fill(255)
  table[goal] = 0
  let level = [goal]
  for (let n = 1; level.length > 0; n++) {
    const next: number[] = []
    for (const state of level) {
      for (const to of GOES) {
        const s = after(state, to)
        if (table[s] !== 255) continue
        table[s] = n
        next.push(s)
      }
    }
    level = next
  }
  return table
}

let home: Uint8Array | null = null
const toSolved = () => (home ??= distances(read(solved())))

export const crossTurns = (cube: Cube) => toSolved()[read(cube)]

/** How awkward a turn is: the back is hard to see, the bottom hides what it does */
const EFFORT: Record<Face, number> = { R: 0, L: 0, U: 0, F: 0.4, D: 0.5, B: 1.5 }

/** The most comfortable of the shortest ways */
function shortest(from: number, table: Uint8Array): Move[] {
  let best: Move[] = []
  let least = Infinity
  let seen = 0
  const walk = (state: number, path: Move[], effort: number) => {
    if (effort >= least || seen > 2000) return
    if (table[state] === 0) {
      seen++
      best = path
      least = effort
      return
    }
    MOVES.forEach((move, i) => {
      const s = after(state, GOES[i])
      if (table[s] === table[state] - 1) walk(s, [...path, move], effort + EFFORT[base(move) as Face])
    })
  }
  walk(from, [], 0)
  return best
}

export const crossSolution = (cube: Cube): Move[] => shortest(read(cube), toSolved())

/** Moves that lead from here to a cross that needs exactly `turns`. They do not simply undo the answer. */
export function crossMix(cube: Cube, turns: number): Move[] {
  for (;;) {
    let answer = sequence(turns)
    if (crossTurns(apply(solved(), invert(answer))) !== turns) {
      // Long random lines rarely stay that far away, so take a far state from a real scramble instead
      const far = apply(solved(), sequence(20))
      if (crossTurns(far) < turns) continue
      answer = crossSolution(far).slice(-turns)
    }
    const goal = read(apply(solved(), invert(answer)))
    const lead = sequence(pick([3, 4]))
    const mix = simplify([...lead, ...shortest(read(apply(cube, lead)), distances(goal))])
    if (mix.length >= 3 && crossTurns(apply(cube, mix)) === turns) return mix
  }
}

export const crossDone = (cube: Cube) => WHITE.every((id) => cube[id] === id)
