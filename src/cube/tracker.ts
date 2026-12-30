/**
 * Follows a written algorithm while the cube reports raw face turns.
 *
 * It copes with what real hands do: U2 as two turns in either direction, both halves
 * of an M slice in any order, R and L swapped, any side in front, and mistakes, for
 * which it works out the moves that take you back.
 */
import { base, amount, simplify, invert, isRotation, write, FACES, type Face, type Move } from './moves'
import { between, felt, rotateHold, toCore, toView, type Hold } from './hold'

/**
 * step: one or more written moves done · half: part of a double turn or slice
 * slip: not the expected move · undoing: on the way back · back: slip undone
 */
export type Outcome = 'step' | 'half' | 'slip' | 'undoing' | 'back'

type Pair = readonly [number, number]
const AXIS: Record<Face, readonly [Face, Face]> = {
  U: ['U', 'D'], D: ['U', 'D'],
  R: ['R', 'L'], L: ['R', 'L'],
  F: ['F', 'B'], B: ['F', 'B'],
}

/** Neighbouring moves of different faces around one axis: their order does not matter */
interface Group {
  from: number
  to: number
  axis: readonly [Face, Face]
  /** Quarter turns of both faces after each written move, starting at [0, 0] */
  marks: Pair[]
  /** Everything that can legitimately be seen on the way */
  allowed: readonly [Set<number>, Set<number>]
  /** Only outer-face turns, so each one can be shown the moment it happens */
  plain: boolean
  /** Hold once the group is finished */
  hold: Hold
}

function groupAt(moves: readonly Move[], from: number, hold: Hold): Group | null {
  if (from >= moves.length) return null
  let axis: readonly [Face, Face] | null = null
  let total: [number, number] = [0, 0]
  let plain = true
  let to = from
  const marks: Pair[] = [[0, 0]]
  const allowed = [new Set([0]), new Set([0])] as const
  const used = new Set<string>()

  for (; to < moves.length && !isRotation(moves[to]); to++) {
    const { turns, rotation } = felt(moves[to])
    const core = turns.map((t) => toCore(hold, t))
    const own = AXIS[base(core[0]) as Face]
    // The same face twice, as in U2 U', stays in order: otherwise U would look like both at once
    if (axis && (own[0] !== axis[0] || core.some((t) => used.has(t[0])))) break
    axis = own
    core.forEach((t) => used.add(t[0]))
    for (const t of core) {
      const side = base(t) === own[0] ? 0 : 1
      const n = amount(t)
      if (n === 2) allowed[side].add((total[side] + 1) % 4).add((total[side] + 3) % 4)
      total = [...total]
      total[side] = (total[side] + n) % 4
      allowed[side].add(total[side])
    }
    marks.push(total)
    if (rotation) {
      plain = false
      hold = rotateHold(hold, rotation)
    }
  }
  return { from, to, axis: axis!, marks, allowed, plain, hold }
}

/** One guess at how the cube is held */
class Lane {
  at = 0
  hold: Hold
  readonly shown: Move[] = []
  private group: Group | null = null
  private got: [number, number] = [0, 0]
  /** Turns of an unfinished slice, not on screen yet */
  private pending: Move[] = []
  private loose = false
  /** Nothing has been turned since the last whole-cube turns, so they may still be ahead */
  private fresh = true

  constructor(readonly moves: readonly Move[], readonly started: Hold) {
    this.hold = started
    this.enter()
  }

  /** Take leading rotations as done and look at what comes next */
  private enter() {
    while (this.at < this.moves.length && isRotation(this.moves[this.at])) this.show(this.moves[this.at++])
    this.group = groupAt(this.moves, this.at, this.hold)
    this.got = [0, 0]
    this.pending = []
    this.loose = false
    this.fresh = true
  }

  private show(move: Move) {
    this.shown.push(move)
    const { rotation } = felt(move)
    if (rotation) this.hold = rotateHold(this.hold, rotation)
  }

  showTurn(core: Move) {
    this.fresh = false
    this.shown.push(toView(this.hold, core))
  }

  fits(core: Move): boolean {
    if (!this.group) return false
    const side = this.group.axis.indexOf(base(core) as Face)
    return side >= 0 && this.group.allowed[side].has((this.got[side] + amount(core)) % 4)
  }

  take(core: Move) {
    const group = this.group!
    this.fresh = false
    const side = group.axis.indexOf(base(core) as Face)
    this.got[side] = (this.got[side] + amount(core)) % 4
    const hit = group.marks.findLastIndex((m) => m[0] === this.got[0] && m[1] === this.got[1])
    const reached = Math.max(this.at, group.from + Math.max(hit, 0))

    if (group.plain || this.loose) this.showTurn(core)
    else {
      this.pending.push(core)
      if (reached > this.at) {
        for (const m of this.moves.slice(this.at, reached)) this.show(m)
        this.pending = []
      }
    }
    this.at = reached
    if (reached === group.to) {
      for (const r of between(this.hold, group.hold)) this.show(r)
      this.enter()
    }
  }

  /** What is left of the next written move: all of it, or the second half of a U2 that has begun */
  get next(): Move | undefined {
    const move = this.moves[this.at]
    const { group } = this
    if (!move || !group?.plain) return move
    const [before, after] = group.marks.slice(this.at - group.from)
    const side = after[0] === before[0] ? 1 : 0
    const left = (after[side] - this.got[side] + 4) % 4
    return left ? write(base(move), left) : move
  }

  /** Whole-cube turns right before the next move, as long as that one has not begun */
  get spin(): Move[] {
    if (!this.fresh) return []
    let from = this.at
    while (from > 0 && isRotation(this.moves[from - 1])) from--
    return this.moves.slice(from, this.at)
  }

  /** A slip in the middle of a slice: show its first half as the plain turn it was */
  loosen() {
    if (this.pending.length === 0) return
    this.pending.forEach((m) => this.showTurn(m))
    this.pending = []
    this.loose = true
  }
}

export class Tracker {
  private lanes: Lane[]
  /** Turns, as the cube reported them, that still have to be undone */
  private slips: Move[] = []

  constructor(readonly moves: readonly Move[], holds: readonly Hold[]) {
    this.lanes = holds.map((hold) => new Lane(moves, hold))
  }

  /** Number of written moves done */
  get at() {
    return this.lanes[0].at
  }

  get done() {
    return this.slips.length === 0 && this.at >= this.moves.length
  }

  get slipped() {
    return this.slips.length > 0
  }

  /** Everything that happened so far, written the way the solver sees it */
  get shown(): readonly Move[] {
    return this.lanes[0].shown
  }

  get hold(): Hold {
    return this.lanes[0].hold
  }

  /** What to do now: the way back after a slip, else what is left of the next move */
  get next(): Move | undefined {
    return this.slipped ? this.undo[0] : this.lanes[0].next
  }

  /** Whole-cube turns to make before that. The last ones in `shown`. */
  get spin(): Move[] {
    return this.slipped || this.done ? [] : this.lanes[0].spin
  }

  /** The hold the algorithm was started in, best guess so far */
  get started(): Hold {
    return this.lanes[0].started
  }

  /** Moves that lead back to where the algorithm was left */
  get undo(): Move[] {
    return simplify(invert(this.slips)).map((m) => toView(this.hold, m))
  }

  /** Feed one reported quarter turn, in the cube's own notation */
  feed(core: Move): Outcome {
    if (this.slips.length > 0) {
      this.slips = simplify([...this.slips, core])
      this.lanes.forEach((lane) => lane.showTurn(core))
      return this.slips.length === 0 ? 'back' : 'undoing'
    }
    const fitting = this.lanes.filter((lane) => lane.fits(core))
    if (fitting.length === 0) {
      this.slips = [core]
      this.lanes.forEach((lane) => {
        lane.loosen()
        lane.showTurn(core)
      })
      return 'slip'
    }
    this.lanes = fitting
    const before = this.at
    this.lanes.forEach((lane) => lane.take(core))
    return this.at > before ? 'step' : 'half'
  }

  /** What a real cube would report for a move pressed on screen */
  press(move: Move): Move[] {
    return report(this.hold, move)
  }
}

/** Quarter turns a smart cube sends when `move` is done in `hold` */
export function report(hold: Hold, move: Move): Move[] {
  return felt(move).turns.flatMap((t) => {
    const core = toCore(hold, t)
    return amount(core) === 2 ? [write(base(core), 1), write(base(core), 1)] : [core]
  })
}

/** U2 U' may just as well be done as U: the path as written, and without the detour if there is one */
export function shortcuts(path: Move[]): Move[][] {
  const short: Move[] = []
  for (const move of path) {
    const last = short.at(-1)
    if (!last || base(last) !== base(move)) short.push(move)
    else {
      const total = (amount(last) + amount(move)) % 4
      short.pop()
      if (total) short.push(write(base(move), total))
    }
  }
  return short.length === path.length ? [path] : [path, short]
}

/** Several acceptable ways to do the same thing, followed at once. */
export class Paths {
  readonly trackers: Tracker[]
  slips = 0

  constructor(paths: readonly (readonly Move[])[], holds: readonly Hold[]) {
    this.trackers = paths.map((p) => new Tracker(p, holds))
  }

  /**
   * The path being followed: a finished one, else the first that still fits. Being further
   * along is no reason to switch, since paths that begin with a rotation are ahead before
   * anything has been turned. When none fits, the one that went wrong last.
   */
  get best(): Tracker {
    const going = this.trackers.filter((t) => !t.slipped)
    if (going.length > 0) return going.find((t) => t.done) ?? going[0]
    return this.trackers.reduce((a, b) => (b.undo.length < a.undo.length ? b : a))
  }

  feed(core: Move): Outcome {
    const clean = !this.best.slipped
    const outcomes = new Map(this.trackers.map((t) => [t, t.feed(core)]))
    if (clean && this.best.slipped) this.slips++
    return outcomes.get(this.best)!
  }
}

export const isFace = (move: Move) => FACES.includes(move[0] as Face)
