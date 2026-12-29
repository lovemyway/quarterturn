/** What a case looks like and when it counts as solved. Everything is in yellow-up view. */
import { apply, FACES, invert, isSolved, parse, PERMS, solved, STICKERS, turn, type Cube, type Move } from './moves'
import type { Kind } from '../data/algs'

const SPINS: Move[][] = [[], ['y'], ['y2'], ["y'"]]

/** Name stickers after the centres where they are now, so a tilted cube reads as an upright one */
export function settle(cube: Cube): Cube {
  if (FACES.every((_, f) => cube[f * 9 + 4] === f * 9 + 4)) return cube
  for (const a of ['', 'x', 'x2', "x'", 'z', "z'"]) {
    for (const b of ['', 'y', 'y2', "y'"]) {
      const path = [a, b].filter(Boolean)
      const map = apply(solved(), path)
      if (!FACES.every((_, f) => map[f * 9 + 4] === cube[f * 9 + 4])) continue
      const back = new Uint8Array(54)
      map.forEach((id, i) => (back[id] = i))
      return cube.map((id) => back[id])
    }
  }
  return cube
}

/** The state that `alg` solves */
export const before = (alg: readonly Move[]): Cube => settle(apply(solved(), invert(alg)))

const TOP = STICKERS.flatMap((s, i) => (s.pos[1] === 1 ? [i] : []))
const LOWER = STICKERS.flatMap((s, i) => (s.pos[1] < 1 ? [i] : []))
const FRONT_RIGHT = STICKERS.flatMap((s, i) => (s.pos[0] === 1 && s.pos[2] === 1 && s.pos[1] < 1 ? [i] : []))

const home = (cube: Cube, spots: readonly number[]) => spots.every((i) => cube[i] === i)
export const twoLayers = (cube: Cube) => home(cube, LOWER)
export const topYellow = (cube: Cube) => [0, 1, 2, 3, 4, 5, 6, 7, 8].every((i) => cube[i] < 9)

const align = (cube: Cube, test: (c: Cube) => boolean) =>
  test(cube) || (['U', 'U2', "U'"] as Move[]).some((u) => test(turn(cube, u)))

/** Has the goal of this kind of case been reached? Whole-cube tilt and a final top turn are forgiven. */
export function reached(kind: Kind, cube: Cube): boolean {
  const c = settle(cube)
  switch (kind) {
    case 'f2l': return twoLayers(c)
    case 'oll': return twoLayers(c) && topYellow(c)
    case 'pll': return align(c, isSolved)
    case 'free': return isSolved(c)
  }
}

/** Two states are the same case when one becomes the other by turning the top or walking around the cube. */
export function signature(kind: Kind, cube: Cube): string {
  const forms: string[] = []
  const c0 = settle(cube)
  if (kind === 'f2l') {
    for (const u of [[], ['U'], ['U2'], ["U'"]]) {
      const c = apply(c0, u)
      // Only the front-right pair matters
      forms.push(Array.from(c, (id, i) => (FRONT_RIGHT.includes(id) ? `${i}:${id}` : '')).filter(Boolean).join())
    }
    return forms.sort()[0]
  }
  for (const spin of SPINS) {
    const c = settle(apply(c0, spin))
    if (kind === 'oll') {
      forms.push(TOP.map((i) => (c[i] < 9 ? 'y' : '.')).join(''))
    } else {
      for (const u of [[], ['U'], ['U2'], ["U'"]]) {
        const t = apply(c, u)
        for (const v of ['', 'U', 'U2', "U'"]) {
          // Turning the finished layer: rename the top pieces instead of moving them
          const names = v ? PERMS[v] : null
          forms.push(Array.from(t, (id) => (names ? names[id] : id)).join())
        }
      }
    }
  }
  return forms.sort()[0]
}

export type Paint = 'show' | 'dim'

/** Which stickers matter for recognising a case. Returned by sticker id, so it travels with the pieces. */
export function focus(kind: Kind): Paint[] {
  return STICKERS.map((s, id) => {
    if (kind === 'oll') return s.pos[1] === 1 && id >= 9 ? 'dim' : 'show'
    if (kind === 'f2l') return s.pos[1] === 1 && id !== 4 ? 'dim' : 'show'
    return 'show'
  })
}

export interface Arrow {
  from: number
  to: number
  both: boolean
}

/** Where the top pieces have to go, as positions on the top face */
export function arrows(cube: Cube): Arrow[] {
  const c = settle(cube)
  // The final top turn is ours to choose: take the one that moves the fewest pieces
  const options = ['', 'U', 'U2', "U'"].map((u) => {
    const t = u ? c.map((_, i) => PERMS[u][c[i]]) : c
    return [0, 1, 2, 3, 5, 6, 7, 8].filter((i) => t[i] !== i).map((i) => ({ from: i, to: t[i] }))
  })
  const moves = options.sort((a, b) => a.length - b.length)[0]
  const seen = new Set<string>()
  return moves.flatMap(({ from, to }) => {
    const back = moves.some((m) => m.from === to && m.to === from)
    if (back && seen.has(`${to}-${from}`)) return []
    seen.add(`${from}-${to}`)
    return [{ from, to, both: back }]
  })
}

export const algMoves = (text: string) => parse(text)
