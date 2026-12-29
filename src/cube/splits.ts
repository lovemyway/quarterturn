/** Where the time of a solve went */
import { ALL_HOLDS, seenFrom, type Hold } from './hold'
import { isSolved, turn, type Cube, type Move } from './moves'
import { topYellow, twoLayers } from './cases'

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

export function splits(start: Cube, turns: readonly TimedTurn[]): Split[] {
  let cube = start
  const cubes = turns.map(({ move }) => (cube = turn(cube, move)))
  if (cubes.length === 0 || !isSolved(cubes.at(-1)!)) return []

  /** First turn after which it stays reachable: the part counts as done the first time it is complete */
  const marks = BOTTOMS.map((hold) => {
    const seen = cubes.map((c) => seenFrom(c, hold))
    return [seen.findIndex(cross), seen.findIndex(twoLayers), seen.findIndex((c) => twoLayers(c) && topYellow(c))]
  })
  // The bottom colour is the one whose first two layers were finished first
  const [x, layers, top] = marks.reduce((a, b) => (b[1] < a[1] || (b[1] === a[1] && b[0] < a[0]) ? b : a))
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
