/**
 * Short solutions from any state, with Herbert Kociemba's two-phase method: first reach a
 * position that needs no more quarter turns of R, L, F and B, then finish inside that group.
 * Longer first phases often allow shorter solutions, so the search keeps going and reports
 * every improvement. `run` works in slices, so a worker can listen in between.
 */
import { seenFrom, toCore, WHITE_UP, rotateHold, type Hold } from './hold'
import { FACES, invert, isSolved, PERMS, write, type Cube, type Move } from './moves'

// Pieces by position; the first sticker of each is the one that counts for its twist
const CORNERS = [[8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11], [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51]]
/** Top and bottom edges first, then the four of the middle layer */
const EDGES = [[5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25], [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14]]

const MOVES: Move[] = FACES.flatMap((f) => [1, 2, 3].map((n) => write(f, n)))
/** Moves that stay inside the second phase: all of U and D, half turns of the rest */
const INNER = MOVES.flatMap((m, i) => (/^[UD]/.test(m) || m.endsWith('2') ? [i] : []))
const isInner = MOVES.map((_, i) => INNER.includes(i))

interface Pieces {
  cp: number[]
  co: number[]
  ep: number[]
  eo: number[]
}

function pieces(cube: Cube): Pieces {
  const read = (spots: number[][]) => spots.map((spot) => {
    const ids = spot.map((i) => cube[i])
    const piece = spots.findIndex((s) => s.includes(ids[0]))
    return [piece, ids.indexOf(spots[piece][0])]
  })
  const c = read(CORNERS)
  const e = read(EDGES)
  return { cp: c.map((x) => x[0]), co: c.map((x) => x[1]), ep: e.map((x) => x[0]), eo: e.map((x) => x[1]) }
}

const TURN = MOVES.map((m) => pieces(PERMS[m]))

// ---------------------------------------------------------------- numbering states

const digits = (value: number, base: number, length: number) => {
  // The last one follows from the others
  const out = new Array<number>(length).fill(0)
  let sum = 0
  for (let i = length - 2; i >= 0; i--) {
    out[i] = value % base
    sum += out[i]
    value = Math.floor(value / base)
  }
  out[length - 1] = (base - (sum % base)) % base
  return out
}
const number = (list: ArrayLike<number>, base: number, length: number) => {
  let value = 0
  for (let i = 0; i < length - 1; i++) value = value * base + list[i]
  return value
}

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040]
function rank(list: ArrayLike<number>, start: number, length: number): number {
  let value = 0
  for (let i = 0; i < length; i++) {
    let smaller = 0
    for (let j = i + 1; j < length; j++) if (list[start + j] < list[start + i]) smaller++
    value += smaller * FACT[length - 1 - i]
  }
  return value
}
function unrank(value: number, length: number): number[] {
  const left = Array.from({ length }, (_, i) => i)
  return Array.from({ length }, (_, i) => {
    const f = FACT[length - 1 - i]
    const k = Math.floor(value / f)
    value %= f
    return left.splice(k, 1)[0]
  })
}

/** Which four places hold the middle-layer edges, solved = 0 */
const SPREAD: number[] = []
const SPREAD_NO = new Int16Array(4096).fill(-1)
for (let mask = 4095; mask >= 0; mask--) {
  if (mask.toString(2).replaceAll('0', '').length !== 4) continue
  SPREAD_NO[mask] = SPREAD.length
  SPREAD.push(mask)
}
// Bit i stands for edge place i, so the solved mask 0b111100000000 is the largest and comes first
const spread = (middle: (place: number) => boolean) => {
  let mask = 0
  for (let i = 0; i < 12; i++) if (middle(i)) mask |= 1 << i
  return SPREAD_NO[mask]
}

// ---------------------------------------------------------------- tables

/** Where each move leads from each state. States are taken apart once and then turned every way. */
function table<T>(size: number, moves: readonly number[], open: (state: number) => T, next: (state: T, turn: Pieces) => number): Uint16Array {
  const out = new Uint16Array(size * moves.length)
  for (let s = 0, at = 0; s < size; s++) {
    const state = open(s)
    for (const m of moves) out[at++] = next(state, TURN[m])
  }
  return out
}

/** Moves to solved for each pair of coordinates: never more than are really needed */
function distances(a: Uint16Array, sizeA: number, b: Uint16Array, sizeB: number, moves: number): Uint8Array {
  const out = new Uint8Array(sizeA * sizeB).fill(255)
  let level = new Int32Array([0])
  out[0] = 0
  for (let n = 1; level.length > 0; n++) {
    const next = new Int32Array(Math.min(out.length, level.length * moves))
    let count = 0
    for (const s of level) {
      const x = Math.floor(s / sizeB) * moves
      const y = (s % sizeB) * moves
      for (let m = 0; m < moves; m++) {
        const t = a[x + m] * sizeB + b[y + m]
        if (out[t] !== 255) continue
        out[t] = n
        next[count++] = t
      }
    }
    level = next.slice(0, count)
  }
  return out
}

const TWISTS = 2187
const FLIPS = 2048
const SPREADS = 495
const PERM8 = 40320

function build() {
  const all = MOVES.map((_, i) => i)
  const twist = table(TWISTS, all, (s) => digits(s, 3, 8), (co, turn) =>
    number(turn.cp.map((from, i) => (co[from] + turn.co[i]) % 3), 3, 8))
  const flip = table(FLIPS, all, (s) => digits(s, 2, 12), (eo, turn) =>
    number(turn.ep.map((from, i) => (eo[from] + turn.eo[i]) % 2), 2, 12))
  const slice = table(SPREADS, all, (s) => SPREAD[s], (mask, turn) => spread((i) => ((mask >> turn.ep[i]) & 1) === 1))
  // Reused, because these two are filled 400 000 times
  const eight = new Uint8Array(8)
  const move8 = (from: (turn: Pieces) => number[]) => (list: number[], turn: Pieces) => {
    const places = from(turn)
    for (let i = 0; i < 8; i++) eight[i] = list[places[i]]
    return rank(eight, 0, 8)
  }
  const corners = table(PERM8, INNER, (s) => unrank(s, 8), move8((turn) => turn.cp))
  const edges = table(PERM8, INNER, (s) => unrank(s, 8), move8((turn) => turn.ep))
  const middle = table(24, INNER, (s) => unrank(s, 4), (list, turn) => rank(turn.ep.slice(8).map((from) => list[from - 8]), 0, 4))
  return {
    twist, flip, slice, corners, edges, middle,
    twistSlice: distances(twist, TWISTS, slice, SPREADS, 18),
    flipSlice: distances(flip, FLIPS, slice, SPREADS, 18),
    twistFlip: distances(twist, TWISTS, flip, FLIPS, 18),
    cornersMiddle: distances(corners, PERM8, middle, 24, INNER.length),
    edgesMiddle: distances(edges, PERM8, middle, 24, INNER.length),
  }
}

let tables: ReturnType<typeof build> | null = null

// ---------------------------------------------------------------- the search

/** Looking at the cube from three sides, and at its inverse, gives six different searches for the same thing */
interface View {
  hold: Hold
  inverse: boolean
  start: Pieces
  least: number
}

const MAX_SECOND = 11
const LONGEST = 30

export class Search {
  /** Shortest so far, in the cube's own notation */
  best: Move[] | null = null
  /** Every shorter solution has been ruled out */
  proven = false
  done = false

  private readonly views: View[]
  private view = 0
  private depth = 0
  /** Total length of the shortest solution that could have been missed by keeping the second phase short */
  private missed = Infinity
  // First phase, one entry per turn
  private readonly path = new Int8Array(LONGEST)
  private readonly twist = new Int32Array(LONGEST + 1)
  private readonly flip = new Int32Array(LONGEST + 1)
  private readonly slice = new Int32Array(LONGEST + 1)
  private readonly cp = Array.from({ length: LONGEST + 1 }, () => new Uint8Array(8))
  private readonly ep = Array.from({ length: LONGEST + 1 }, () => new Uint8Array(12))
  /** How many turns of `path` are worked into cp and ep */
  private valid = 0
  private k = -1

  constructor(cube: Cube) {
    tables ??= build()
    const inverse = new Uint8Array(54)
    cube.forEach((id, i) => (inverse[id] = i))
    const holds = [WHITE_UP, rotateHold(WHITE_UP, 'x'), rotateHold(WHITE_UP, 'z')]
    this.views = [cube, inverse].flatMap((c, n) => holds.map((hold) => {
      const start = pieces(seenFrom(c, hold))
      const [t, f, s] = this.first(start)
      return { hold, inverse: n === 1, start, least: this.bound(t, f, s) }
    }))
    if (isSolved(cube)) {
      this.best = []
      this.proven = this.done = true
      return
    }
    this.depth = Math.min(...this.views.map((v) => v.least))
    this.enter()
  }

  private first({ co, eo, ep }: Pieces): [number, number, number] {
    return [number(co, 3, 8), number(eo, 2, 12), spread((i) => ep[i] >= 8)]
  }

  private bound(t: number, f: number, s: number) {
    const { twistSlice, flipSlice, twistFlip } = tables!
    return Math.max(twistSlice[t * SPREADS + s], flipSlice[f * SPREADS + s], twistFlip[t * FLIPS + f])
  }

  /** Begin the first phase for this view with exactly `depth` turns */
  private enter() {
    const { start, least } = this.views[this.view]
    ;[this.twist[0], this.flip[0], this.slice[0]] = this.first(start)
    this.cp[0].set(start.cp)
    this.ep[0].set(start.ep)
    this.valid = 0
    this.k = -1
    if (this.depth < least) return
    if (this.depth === 0) this.finish()
    else {
      this.k = 0
      this.path[0] = -1
    }
  }

  /** Search for about `ms`. Returns true when something shorter was found. */
  run(ms: number): boolean {
    const { twist, flip, slice, twistSlice, flipSlice, twistFlip } = tables!
    const end = performance.now() + ms
    const before = this.best
    for (let n = 0; !this.done; n++) {
      if ((n & 2047) === 0 && performance.now() > end) break
      if (this.k < 0) {
        this.advance()
        continue
      }
      const k = this.k
      const m = ++this.path[k]
      if (m === 18) {
        this.k--
        this.valid = Math.min(this.valid, Math.max(0, k - 1))
        continue
      }
      this.valid = Math.min(this.valid, k)
      if (k > 0) {
        const face = (m / 3) | 0
        const last = (this.path[k - 1] / 3) | 0
        // Not the same face twice, and opposite faces in one order only
        if (face === last || face + 3 === last) continue
      }
      const t = twist[this.twist[k] * 18 + m]
      const f = flip[this.flip[k] * 18 + m]
      const s = slice[this.slice[k] * 18 + m]
      const left = this.depth - k - 1
      if (twistSlice[t * SPREADS + s] > left || flipSlice[f * SPREADS + s] > left || twistFlip[t * FLIPS + f] > left) continue
      if (left === 0) {
        // Ending on a move of the second phase would repeat a shorter first phase
        if (!isInner[m]) this.finish()
        continue
      }
      this.twist[k + 1] = t
      this.flip[k + 1] = f
      this.slice[k + 1] = s
      this.path[k + 1] = -1
      this.k++
    }
    return this.best !== before
  }

  private advance() {
    this.view++
    if (this.view === this.views.length) {
      this.view = 0
      this.depth++
    }
    if (this.depth >= (this.best?.length ?? LONGEST)) {
      this.done = true
      this.proven = this.missed >= this.best!.length
      return
    }
    this.enter()
  }

  /** The first phase is complete: see whether a short enough second one exists */
  private finish() {
    const d = this.depth
    const room = (this.best ? this.best.length - 1 : LONGEST - 1) - d
    if (room < 0) return
    const { cornersMiddle, edgesMiddle } = tables!
    while (this.valid < d) {
      const { cp, ep } = TURN[this.path[this.valid]]
      const [c0, e0, c1, e1] = [this.cp[this.valid], this.ep[this.valid], this.cp[this.valid + 1], this.ep[this.valid + 1]]
      for (let i = 0; i < 8; i++) c1[i] = c0[cp[i]]
      for (let i = 0; i < 12; i++) e1[i] = e0[ep[i]]
      this.valid++
    }
    const c = rank(this.cp[d], 0, 8)
    const m = rank(this.ep[d], 8, 4)
    const near = cornersMiddle[c * 24 + m]
    if (near > room) return
    const e = rank(this.ep[d], 0, 8)
    const least = Math.max(near, edgesMiddle[e * 24 + m])
    const last = d > 0 ? (this.path[d - 1] / 3) | 0 : -1
    for (let length = least; length <= Math.min(room, MAX_SECOND); length++) {
      const second: number[] = []
      if (this.inside(c, e, m, length, last, second)) {
        this.keep([...Array.from(this.path.slice(0, d)), ...second.reverse()])
        return
      }
    }
    if (room > MAX_SECOND) this.missed = Math.min(this.missed, d + MAX_SECOND + 1)
  }

  private inside(c: number, e: number, m: number, left: number, last: number, out: number[]): boolean {
    if (left === 0) return c === 0 && e === 0 && m === 0
    const { corners, edges, middle, cornersMiddle, edgesMiddle } = tables!
    for (let i = 0; i < INNER.length; i++) {
      const face = (INNER[i] / 3) | 0
      if (face === last || face + 3 === last) continue
      const c1 = corners[c * 10 + i]
      const m1 = middle[m * 10 + i]
      if (cornersMiddle[c1 * 24 + m1] >= left) continue
      const e1 = edges[e * 10 + i]
      if (edgesMiddle[e1 * 24 + m1] >= left) continue
      if (this.inside(c1, e1, m1, left - 1, face, out)) {
        out.push(INNER[i])
        return true
      }
    }
    return false
  }

  private keep(found: number[]) {
    const { hold, inverse } = this.views[this.view]
    const moves = found.map((i) => toCore(hold, MOVES[i]))
    this.best = inverse ? invert(moves) : moves
  }
}

