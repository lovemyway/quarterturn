/** Where the time of a solve went */
import { ALL_HOLDS, seenFrom, type Hold } from './hold'
import { isSolved, parse, turn, type Cube, type Move } from './moves'
import { before, reached, signature, topYellow, twoLayers } from './cases'
import { BY_ID, SETS } from '../data/algs'

export interface TimedTurn {
  move: Move
  /** Milliseconds since the first turn */
  at: number
}

export interface Split {
  name: string
  /** Time from the end of the previous part to the first turn of this one */
  look: number
  /** Time spent turning */
  turn: number
  turns: number
}

const cross = (c: Cube) => [28, 30, 32, 34, 25, 43, 16, 52].every((i) => c[i] === i)

/** Every colour can be the bottom */
const BOTTOMS: Hold[] = ALL_HOLDS.filter((h, i, all) => all.findIndex((o) => o[0] === h[0]) === i)

/** When each part was done, and in which hold: every colour can be the bottom */
function milestones(start: Cube, turns: readonly TimedTurn[]) {
  let cube = start
  const cubes = turns.map(({ move }) => (cube = turn(cube, move)))
  if (cubes.length === 0 || !isSolved(cubes.at(-1)!)) return null
  // A part counts as done the first time it is complete
  const marks = BOTTOMS.map((hold) => {
    const seen = cubes.map((c) => seenFrom(c, hold))
    return {
      seen, cross: seen.findIndex(cross), layers: seen.findIndex(twoLayers),
      top: seen.findIndex((c) => twoLayers(c) && topYellow(c)),
    }
  })
  // The bottom colour is the one whose first two layers were finished first
  return marks.reduce((a, b) => (b.layers < a.layers || (b.layers === a.layers && b.cross < a.cross) ? b : a))
}

/** The last-layer cases a solve ran into, and with that the algorithms that would have solved them */
export function faced(start: Cube, turns: readonly TimedTurn[]): string[] {
  const m = milestones(start, turns)
  if (!m) return []
  const top = m.seen[m.layers]
  const found = topYellow(top) ? [] : [recognise('oll', top)]
  // The second one only came up when the top was yellow before the end
  if (m.top < m.seen.length - 1) found.push(recognise('pll', m.seen[m.top]))
  return found.filter((id) => id !== null)
}

let book: Map<string, string> | null = null
function recognise(kind: 'oll' | 'pll', cube: Cube): string | null {
  if (kind === 'pll' && reached('pll', cube)) return null
  book ??= new Map(
    SETS.filter((s) => s.id === 'oll' || s.id === 'pll').flatMap((s) => s.cases).map((id) => {
      const c = BY_ID.get(id)!
      return [c.kind + signature(c.kind, before(parse(c.algs[0]))), id]
    }),
  )
  return book.get(kind + signature(kind, cube)) ?? null
}

export function splits(start: Cube, turns: readonly TimedTurn[]): Split[] {
  const m = milestones(start, turns)
  if (!m) return []
  const { cross: x, layers, top, seen: cubes } = m
  const last = cubes.length - 1
  const parts: [string, number][] = [['Cross', x], ['First two layers', layers]]
  if (top < last) parts.push(['Top colour', top], ['Last pieces', last])
  else parts.push(['Last layer', last])

  let from = -1
  return parts.flatMap(([name, to]) => {
    if (to <= from) return []
    const begin = from < 0 ? 0 : turns[from].at
    const look = turns[from + 1].at - begin
    const split = { name, look, turn: turns[to].at - turns[from + 1].at, turns: to - from }
    from = to
    return [split]
  })
}

/** Mean without the best and the worst, the way averages are counted at competitions. Null when there are too few. */
export function average(times: readonly number[], of: number): number | null {
  if (times.length < of) return null
  const list = times.slice(-of).sort((a, b) => a - b).slice(1, -1)
  return list.reduce((a, b) => a + b, 0) / list.length
}

export const clockText = (ms: number) => {
  const s = ms / 1000
  if (s < 60) return s.toFixed(2)
  return `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`
}
