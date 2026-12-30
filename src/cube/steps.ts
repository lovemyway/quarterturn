/** One step of the beginner's way at a time: setting a cube up for it, and helping with it. */
import { headway, next, ORDER, stageOf, type Step } from './coach'
import { rotateHold, spins, toCore, toView, YELLOW_UP, type Hold } from './hold'
import { apply, FACES, invert, isRotation, isSolved, mirror, parse, simplify, solved, turn, write, type Cube, type Move } from './moves'
import { pick, scramble, sequence, shuffle } from './scramble'

export const STEPS = ['daisy', 'cross', 'corners', 'middle', 'top-cross', 'top-edges', 'place', 'twist'] as const
export type StepId = (typeof STEPS)[number]
export const isStep = (id: string): id is StepId => (STEPS as readonly string[]).includes(id)

/** The step a cube is at. The very last turn of the top still belongs to the corners. */
export function stepOf(core: Cube): StepId {
  const stage = stageOf(core)
  return isStep(stage) ? stage : 'twist'
}

/** Is this step behind you? */
export const past = (step: StepId, core: Cube) =>
  step === 'twist' ? isSolved(core) : ORDER.indexOf(stageOf(core)) > ORDER.indexOf(step)

// ------------------------------------------------------------------ setting up

const SPINS = spins(YELLOW_UP)
/** The same moves done with another side in front, written for green in front */
const from = (side: number, moves: readonly Move[]) => moves.map((m) => toView(YELLOW_UP, toCore(SPINS[side], m)))
const both = (...algs: string[]) => algs.map(parse).flatMap((a) => [a, invert(a)])
const top = () => pick([[], ['U'], ['U2'], ["U'"]])
const some = (tools: Move[][], times: number) =>
  Array.from({ length: times }, () => [...from(pick([0, 1, 2, 3]), pick(tools)), ...top()]).flat()

const LIFT = both("R U R'", "R U' R'", "R U2 R'", "F' U F", "F' U2 F")
const EDGE = both("R U' R' U' F' U F", "L' U L U F U' F'")
const LINE = both("F R U R' U' F'", "F U R U' R' F'", "F R U R' U' R U R' U' F'")
const SUNE = both("R U R' U R U2 R'", "L' U' L U' L' U2 L")
const CYCLE = both("U R U' L' U R' U' L", "U' L' U R U' L U R'")
const sune = parse("R' U2 R U R' U R")
const TWISTS = [[...sune, ...mirror(sune)]].flatMap((a) => [a, invert(a), mirror(a), invert(mirror(a))])

/** Few turns that undo just this step, for a cube on which it is done. Written for yellow up, green in front. */
const UNDO: Record<StepId, () => Move[]> = {
  daisy: () => sequence(8),
  cross: () => shuffle(FACES.filter((f) => f !== 'U' && f !== 'D')).slice(0, pick([3, 4])).flatMap((f) => [write(f, 2), ...top()]),
  corners: () => shuffle([0, 1, 2, 3]).slice(0, pick([2, 3])).flatMap((side) => [...from(side, pick(LIFT)), ...top()]),
  middle: () => some(EDGE, pick([1, 1, 2])),
  'top-cross': () => some(LINE, pick([1, 1, 1, 2])),
  'top-edges': () => some(SUNE, pick([1, 1, 1, 2])),
  place: () => some(CYCLE, pick([1, 1, 1, 2])),
  twist: () => some(TWISTS, 1),
}

/** Is there something to do in this step? One leftover piece out of four is too easy, except in the middle layer. */
function worth(step: StepId, core: Cube): boolean {
  if (stageOf(core) !== step) return false
  const done = headway(core) % 10
  return step === 'daisy' || step === 'cross' ? done <= 1 : step === 'corners' ? done <= 2 : true
}

export interface Setup {
  target: Cube
  /** Turns that lead there, seen yellow up. Null when a short way has to be searched for. */
  moves: Move[] | null
}

/** A cube on which this step is what comes next, all earlier ones done and the later ones mixed */
export function setUp(step: StepId, now: Cube): Setup {
  // Right after the step was done, a few turns are enough to have it again
  if (step === 'daisy' || past(step, now)) {
    for (let i = 0; i < 400; i++) {
      const moves = simplify(UNDO[step]())
      const target = apply(now, moves.map((m) => toCore(YELLOW_UP, m)))
      if (worth(step, target)) return { target, moves }
    }
  }
  for (;;) {
    const target = solveUntil(step, apply(solved(), scramble()))
    if (worth(step, target)) return { target, moves: null }
  }
}

function solveUntil(step: StepId, core: Cube): Cube {
  let hold = YELLOW_UP
  while (ORDER.indexOf(stageOf(core)) < ORDER.indexOf(step)) {
    for (const m of next(core, hold).parts.flat()) {
      if (isRotation(m)) hold = rotateHold(hold, m)
      else core = turn(core, toCore(hold, m))
    }
  }
  return core
}

/** The cube whose solution turns `now` into `target` */
export function detour(now: Cube, target: Cube): Cube {
  const place = new Uint8Array(54)
  target.forEach((id, i) => (place[id] = i))
  return now.map((id) => place[id])
}

// ------------------------------------------------------------------ helping

export interface Seated {
  hold: Hold
  parts: Move[][]
  also: Move[][]
}

/**
 * A step for hands that hold the cube in some way or other: instead of turning the whole cube
 * around first, it says how to hold it. `back` are turns of the top to take back before.
 */
export function seated(step: Step, hold: Hold, back: readonly Move[] = []): Seated {
  const sit = (moves: readonly Move[]) => {
    let held = hold
    let i = 0
    const kept: Move[] = []
    for (; i < moves.length && /^[Uy]/.test(moves[i]); i++) {
      if (moves[i][0] === 'y') held = rotateHold(held, moves[i])
      else kept.push(moves[i])
    }
    return { held, kept, taken: i }
  }
  // Only the set-up in front: an algorithm that starts with U stays in one piece
  const [first = [], ...rest] = step.parts
  const lead = first.length > 0 ? sit(first) : sit([])
  const start = simplify([...(step.teaches && rest.length === 0 ? [] : back), ...lead.kept])
  const parts = first.length > lead.taken
    ? [step.teaches ? start : [], [...(step.teaches ? [] : start), ...first.slice(lead.taken)], ...rest]
    : [start, ...rest]
  const also = back.length > 0 ? [] : (step.also ?? []).flatMap((path) => {
    const other = sit(path)
    return other.held.join() === lead.held.join() ? [[...other.kept, ...path.slice(other.taken)]] : []
  })
  return { hold: lead.held, parts: parts.filter((p) => p.length > 0), also }
}
