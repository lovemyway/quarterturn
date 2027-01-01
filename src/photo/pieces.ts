/**
 * From 54 colours to a cube. A cube has twelve edges and eight corners, every one of them
 * once, so colours that were read wrongly give themselves away.
 */
import { pieceOf } from '../cube/moves'
import { STICKERS, type Cube } from '../cube/moves'

/** Places that belong together: twelve pairs and eight threes. The corners go around clockwise. */
export const EDGES: number[][] = []
export const CORNERS: number[][] = []
{
  const seen = new Set<number>()
  // White and yellow first, then green and blue: the place that says which way round a piece is
  for (const i of [...range(0, 9), ...range(27, 36), ...range(18, 27), ...range(45, 54)]) {
    if (i % 9 === 4 || seen.has(i)) continue
    const places = [i, ...pieceOf(i).filter((p) => p !== i)]
    places.forEach((p) => seen.add(p))
    if (places.length === 3) {
      const [a, b, c] = places.map((p) => STICKERS[p].normal)
      const turned = a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])
      // All of them the same way around
      CORNERS.push(turned > 0 ? [places[0], places[2], places[1]] : places)
    } else EDGES.push(places)
  }
}

function range(from: number, to: number) {
  return Array.from({ length: to - from }, (_, i) => from + i)
}

const faceOf = (place: number) => Math.floor(place / 9)
const around = <T>(list: readonly T[], by: number): T[] => list.map((_, i) => list[(i + by) % list.length])

/** Which piece sits in every place, and how it is turned */
interface Setting {
  piece: number[]
  turned: number[]
}

const odd = (perm: readonly number[]) => {
  let swaps = 0
  const seen = new Set<number>()
  for (let i = 0; i < perm.length; i++) for (let j = i, n = 0; !seen.has(j); j = perm[j], n++) {
    seen.add(j)
    if (n > 0) swaps++
  }
  return swaps % 2
}
const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0)

function build(edges: Setting, corners: Setting): Cube {
  const cube = Uint8Array.from({ length: 54 }, (_, i) => i)
  for (const [places, { piece, turned }] of [[EDGES, edges], [CORNERS, corners]] as const) {
    places.forEach((spots, at) => around(places[piece[at]], turned[at]).forEach((id, k) => (cube[spots[k]] = id)))
  }
  return cube
}

export const coloursOf = (cube: Cube): number[] => Array.from(cube, faceOf)

export type Problem =
  /** Too many of one colour, too few of another */
  | { kind: 'count'; places: number[] }
  /** Pieces that do not exist, or exist twice */
  | { kind: 'piece'; places: number[] }
  /** Every piece is there, but no turns lead to this */
  | { kind: 'twist' | 'flip' | 'swap'; places: number[] }

/** Exactly these colours, or why no cube looks like that */
export function assemble(colours: readonly number[]): { cube: Cube } | { problem: Problem } {
  const counts = [0, 0, 0, 0, 0, 0]
  for (const c of colours) counts[c]++
  if (counts.some((n) => n !== 9)) return { problem: { kind: 'count', places: range(0, 54).filter((i) => counts[colours[i]] > 9 && i % 9 !== 4) } }

  const wrong: number[] = []
  const place = (slots: number[][]): Setting => {
    const users = slots.map((): number[] => [])
    const turned = slots.map(() => 0)
    slots.forEach((spots, at) => {
      const now = spots.map((p) => colours[p])
      const piece = slots.findIndex((ids) => ids.some((_, by) => around(ids, by).every((id, k) => faceOf(id) === now[k])))
      if (piece < 0) return void wrong.push(...spots)
      turned[at] = slots[piece].findIndex((_, by) => around(slots[piece], by).every((id, k) => faceOf(id) === now[k]))
      users[piece].push(at)
    })
    users.filter((u) => u.length > 1).forEach((u) => wrong.push(...u.flatMap((at) => slots[at])))
    const piece = slots.map((_, at) => users.findIndex((u) => u.includes(at)))
    return { piece, turned }
  }
  const edges = place(EDGES)
  const corners = place(CORNERS)
  if (wrong.length) return { problem: { kind: 'piece', places: wrong } }
  if (sum(edges.turned) % 2) return { problem: { kind: 'flip', places: [] } }
  if (sum(corners.turned) % 3) return { problem: { kind: 'twist', places: [] } }
  if (odd(edges.piece) !== odd(corners.piece)) return { problem: { kind: 'swap', places: [] } }
  return { cube: build(edges, corners) }
}

/** Cheapest way to give every row its own column */
export function match(cost: readonly (readonly number[])[]): number[] {
  const n = cost.length
  const u = new Float64Array(n + 1)
  const v = new Float64Array(n + 1)
  const row = new Int32Array(n + 1)
  const way = new Int32Array(n + 1)
  for (let i = 1; i <= n; i++) {
    row[0] = i
    let column = 0
    const least = new Float64Array(n + 1).fill(Infinity)
    const used = new Uint8Array(n + 1)
    do {
      used[column] = 1
      const r = row[column]
      let delta = Infinity
      let next = 0
      for (let j = 1; j <= n; j++) {
        if (used[j]) continue
        const c = cost[r - 1][j - 1] - u[r] - v[j]
        if (c < least[j]) {
          least[j] = c
          way[j] = column
        }
        if (least[j] < delta) {
          delta = least[j]
          next = j
        }
      }
      for (let j = 0; j <= n; j++) {
        if (used[j]) {
          u[row[j]] += delta
          v[j] -= delta
        } else least[j] -= delta
      }
      column = next
    } while (row[column] !== 0)
    while (column) {
      row[column] = row[way[column]]
      column = way[column]
    }
  }
  const answer = new Array<number>(n)
  for (let j = 1; j <= n; j++) answer[row[j] - 1] = j - 1
  return answer
}

interface Choice extends Setting {
  cost: number
}

/** For every kind of setting (odd or even, sum of the twists) the cheapest one, from the best one and its neighbours */
function settle(slots: number[][], cost: (place: number, colour: number) => number): Map<string, Choice> {
  const way = slots[0].length
  // price[at][piece][turned]
  const price = slots.map((spots) => slots.map((ids) => range(0, way).map((by) => sum(around(ids, by).map((id, k) => cost(spots[k], faceOf(id)))))))
  const least = price.map((row) => row.map((p) => Math.min(...p)))
  const piece = match(least)
  const turned = piece.map((p, at) => price[at][p].indexOf(least[at][p]))
  const found = new Map<string, Choice>()
  const offer = (piece: number[], turned: number[]) => {
    const key = `${odd(piece)}${sum(turned) % way}`
    const total = sum(piece.map((p, at) => price[at][p][turned[at]]))
    if (total < (found.get(key)?.cost ?? Infinity)) found.set(key, { piece: [...piece], turned: [...turned], cost: total })
  }
  const turns = (piece: number[], turned: number[]) => {
    offer(piece, turned)
    for (let at = 0; at < slots.length; at++) for (let by = 1; by < way; by++) {
      const t = [...turned]
      t[at] = (t[at] + by) % way
      offer(piece, t)
    }
  }
  turns(piece, turned)
  for (let a = 0; a < slots.length; a++) for (let b = a + 1; b < slots.length; b++) {
    const p = [...piece]
    ;[p[a], p[b]] = [p[b], p[a]]
    const t = [...turned]
    t[a] = price[a][p[a]].indexOf(least[a][p[a]])
    t[b] = price[b][p[b]].indexOf(least[b][p[b]])
    turns(p, t)
  }
  return found
}

/** The possible cube that fits best. `cost` says how little a colour suits a place. */
export function closest(cost: (place: number, colour: number) => number): { cube: Cube; cost: number } {
  const edges = settle(EDGES, cost)
  const corners = settle(CORNERS, cost)
  const pairs = ['0', '1'].flatMap((parity) => {
    const [e, c] = [edges.get(`${parity}0`), corners.get(`${parity}0`)]
    return e && c ? [{ e, c, cost: e.cost + c.cost }] : []
  }).sort((a, b) => a.cost - b.cost)
  const { e, c, cost: total } = pairs[0]
  return { cube: build(e, c), cost: total }
}
