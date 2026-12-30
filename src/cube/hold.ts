/**
 * How the cube is being held.
 *
 * A smart cube only knows its own centres: turning the orange face is always "L" to it.
 * People write moves relative to what is on top and in front. A Hold translates: it
 * lists, for each face you see (U R F D L B), which face of the cube core that is.
 */
import { base, amount, FACES, PERMS, solved, write, type Base, type Cube, type Face, type Move } from './moves'

export type Hold = readonly Face[]

/** What the cube reports when it is held white up, green in front */
export const WHITE_UP: Hold = FACES

/** Rotate the whole cube in your hands */
export function rotateHold(hold: Hold, rotation: Move): Hold {
  const perm = PERMS[rotation]
  return FACES.map((_, i) => hold[Math.floor(perm[i * 9 + 4] / 9)])
}

export const holdAfter = (hold: Hold, rotations: readonly Move[]): Hold => rotations.reduce(rotateHold, hold)

/** Yellow up, green in front: the usual hold once the white layer is done */
export const YELLOW_UP: Hold = holdAfter(WHITE_UP, ['z2'])

const REACH = ['', 'x', 'x2', "x'", 'z', "z'"].flatMap((a) => ['', 'y', 'y2', "y'"].map((b) => [a, b].filter(Boolean)))

/** Whole-cube turns that lead from one hold to another */
export const between = (from: Hold, to: Hold): Move[] =>
  REACH.find((path) => holdAfter(from, path).join('') === to.join('')) ?? []

/** Whole-cube turns that lead from yellow up, green in front to this hold */
export const pathTo = (hold: Hold): Move[] => between(YELLOW_UP, hold)

/** The same face on top, any side in front */
export const spins = (hold: Hold): Hold[] => [
  hold,
  rotateHold(hold, 'y'),
  rotateHold(hold, 'y2'),
  rotateHold(hold, "y'"),
]

export const ALL_HOLDS: Hold[] = ['', 'x', 'x2', "x'", 'z', "z'"].flatMap((r) =>
  spins(r ? rotateHold(WHITE_UP, r) : WHITE_UP),
)

export const toCore = (hold: Hold, move: Move): Move =>
  write(hold[FACES.indexOf(base(move) as Face)], amount(move))

export const toView = (hold: Hold, move: Move): Move =>
  write(FACES[hold.indexOf(base(move) as Face)], amount(move))

/** What a cube actually feels: outer faces turning, then the centres pointing elsewhere. */
interface Felt {
  faces: ReadonlyArray<readonly [Face, number]>
  rotation?: Base
  reverse?: boolean
}

const FELT: Partial<Record<Base, Felt>> = {
  M: { faces: [['R', 1], ['L', 3]], rotation: 'x', reverse: true },
  E: { faces: [['U', 1], ['D', 3]], rotation: 'y', reverse: true },
  S: { faces: [['F', 3], ['B', 1]], rotation: 'z' },
  r: { faces: [['L', 1]], rotation: 'x' },
  l: { faces: [['R', 1]], rotation: 'x', reverse: true },
  u: { faces: [['D', 1]], rotation: 'y' },
  d: { faces: [['U', 1]], rotation: 'y', reverse: true },
  f: { faces: [['B', 1]], rotation: 'z' },
  b: { faces: [['F', 1]], rotation: 'z', reverse: true },
  x: { faces: [], rotation: 'x' },
  y: { faces: [], rotation: 'y' },
  z: { faces: [], rotation: 'z' },
}

/** Outer-face turns the cube will report for a written move, and the rotation that comes with it */
export function felt(move: Move): { turns: Move[]; rotation: Move | null } {
  const b = base(move)
  const n = amount(move)
  const parts = FELT[b]
  if (!parts) return { turns: [move], rotation: null }
  return {
    turns: parts.faces.map(([face, q]) => write(face, q * n)),
    rotation: parts.rotation ? write(parts.rotation, parts.reverse ? 4 - n : n) : null,
  }
}

const VIEW = new Map<string, { from: Uint8Array; to: Uint8Array }>()

/** Sticker maps between the cube's own numbering and the numbering seen in a hold */
function maps(hold: Hold) {
  const k = hold.join('')
  let m = VIEW.get(k)
  if (!m) {
    // Find the rotation sequence that leads to this hold and permute sticker positions with it
    for (const tilt of ['', 'x', 'x2', "x'", 'z', "z'"]) {
      for (const spin of ['', 'y', 'y2', "y'"]) {
        const path = [tilt, spin].filter(Boolean)
        if (holdAfter(WHITE_UP, path).join('') !== k) continue
        let from: Cube = solved()
        for (const r of path) from = from.map((_, i) => from[PERMS[r][i]])
        const to = new Uint8Array(54)
        from.forEach((core, view) => (to[core] = view))
        m = { from, to }
        VIEW.set(k, m)
        return m
      }
    }
    throw new Error(`Not a possible hold: ${k}`)
  }
  return m
}

/** Re-number a core state so it reads as a normal cube in this hold: solved stays [0…53]. */
export function seenFrom(core: Cube, hold: Hold): Cube {
  const { from, to } = maps(hold)
  return core.map((_, i) => to[core[from[i]]])
}

export function toCoreCube(view: Cube, hold: Hold): Cube {
  const { from, to } = maps(hold)
  return view.map((_, i) => from[view[to[i]]])
}

/** For each sticker of an upright cube in this hold: the id it has on the cube itself */
export const stickerIds = (hold: Hold): Uint8Array => maps(hold).from
