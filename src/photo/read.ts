/** Reads the stickers of two pictures, and works out how the cube is held in them and what it looks like */
import { ALL_HOLDS, stickerIds, type Hold } from '../cube/hold'
import { FACES, type Cube } from '../cube/moves'
import type { Picture } from './find'
import { onSide, type Outline } from './outline'
import { closest, coloursOf, match } from './pieces'

/** Amounts of red, green and blue light, 0 to 1 */
type Light = readonly [number, number, number]
/** Lightness, green to red, blue to yellow: distances mean about the same everywhere */
type Lab = readonly [number, number, number]

export interface Seen {
  light: Light
  /** 1 when the sticker has one colour all over, less when something covers it or shines on it */
  sure: number
}

const LIGHT = Float64Array.from({ length: 256 }, (_, v) => (v <= 10 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
const root = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)

function lab([r, g, b]: Light): Lab {
  const x = root((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505)
  const y = root(0.2126 * r + 0.7152 * g + 0.0722 * b)
  const z = root((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}

const middle = (list: number[]) => list.sort((a, b) => a - b)[list.length >> 1]
const three = (f: (c: 0 | 1 | 2) => number): Light => [f(0), f(1), f(2)]

/** The colour of each of the 27 stickers inside this outline */
export function sample({ width, height, data }: Picture, outline: Outline): Seen[] {
  return Array.from({ length: 27 }, (_, id) => {
    const at = onSide(outline, Math.floor(id / 9))
    const [col, row] = [id % 3, Math.floor((id % 9) / 3)]
    const spots: { light: Light; lab: Lab }[] = []
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
      const { x, y } = at((col + 0.5 + i * 0.08) / 3, (row + 0.5 + j * 0.08) / 3)
      const [px, py] = [Math.round(x), Math.round(y)]
      if (px < 0 || py < 0 || px >= width || py >= height) continue
      const k = (py * width + px) * 4
      const light = three((c) => LIGHT[data[k + c]])
      spots.push({ light, lab: lab(light) })
    }
    if (spots.length === 0) return { light: [0.2, 0.2, 0.2], sure: 0.05 }
    // A shine takes the colour away, a shadow does not: trust the more colourful part
    const part = spots.sort((p, q) => Math.hypot(q.lab[1], q.lab[2]) - Math.hypot(p.lab[1], p.lab[2])).slice(0, Math.ceil(spots.length * 0.6))
    const light = three((c) => middle(part.map((s) => s.light[c])))
    const mean = lab(light)
    const spread = middle(spots.map((s) => apart(s.lab, mean)))
    return { light, sure: Math.max(0.15, Math.min(1, 1.3 - spread / 14)) * (spots.length / 49) }
  })
}

/** How far apart two colours are. Brightness says less than colour. */
const apart = (p: Lab, q: Lab) => Math.hypot((p[0] - q[0]) * 0.55, p[1] - q[1], p[2] - q[2])

/** White, red, green, yellow, orange, blue in ordinary light */
const USUAL: Lab[] = [[88, 0, 3], [43, 58, 34], [58, -48, 33], [85, -6, 72], [64, 48, 56], [40, 6, -48]]

export interface Reading {
  cube: Cube
  /** Places that were hard to read, hardest first */
  doubts: number[]
  /** How well everything fits. Below 1 is normal. */
  strain: number
}

/** Which place of the cube itself each of the 54 pictured stickers is */
const spots = (first: Hold, second: Hold) => [...stickerIds(first).slice(0, 27), ...stickerIds(second).slice(0, 27)]

/** The second picture shows the corner opposite to the first. Which way up does not matter. */
const PAIRS = ALL_HOLDS.flatMap((first) => {
  const hidden = [first[3], first[4], first[5]].sort().join()
  return ALL_HOLDS.filter((second) => [second[0], second[1], second[2]].sort().join() === hidden).map((second) => [first, second] as const)
})

const CENTRES = [4, 13, 22, 31, 40, 49]

/** The colours of the three centres in one picture, as far as one picture can tell: top, right, front */
export function centres(seen: Seen[]): number[] {
  const mine = [4, 13, 22].map((i) => lab(seen[i].light))
  const fits = (hold: Hold) => mine.reduce((sum, colour, side) => {
    const usual = USUAL[FACES.indexOf(hold[side])]
    // One picture alone does not say how bright the light was
    return sum + Math.hypot((colour[0] - usual[0]) * 0.25, colour[1] - usual[1], colour[2] - usual[2]) ** 2
  }, 0)
  const [best] = [...ALL_HOLDS].sort((a, b) => fits(a) - fits(b))
  return best.slice(0, 3).map((face) => FACES.indexOf(face))
}

/** The same corner again, maybe with another side on top: which sticker is where */
const AGAIN = (() => {
  const [u, r, f] = FACES
  const corner = (hold: Hold) => [hold[0], hold[1], hold[2]]
  const places = (hold: Hold) => [...stickerIds(hold).slice(0, 27)]
  const first = places(FACES)
  return ALL_HOLDS.filter((h) => [u, r, f].every((side) => corner(h).includes(side))).map((h) => places(h).map((place) => first.indexOf(place)))
})()

/** How much two pictures differ, if they show the same corner. Below ALIKE they do. */
export function difference(first: Seen[], second: Seen[]): number {
  const [a, b] = [first, second].map((seen) => seen.map((s) => lab(s.light)))
  return Math.min(...AGAIN.map((turned) => turned.reduce((sum, from, i) =>
    sum + Math.min(60, Math.hypot((a[from][0] - b[i][0]) * 0.25, a[from][1] - b[i][1], a[from][2] - b[i][2])), 0) / 27))
}
const ALIKE = 26

/** More strain than this, and no cube looks like these two pictures */
const TORN = 3.6

export type Result = { reading: Reading } | { problem: 'same' | 'torn' }

interface Sorted {
  group: number[]
  heart: Lab[]
  /** The stickers in even light */
  labs: Lab[]
  cost: number
}

/**
 * Six groups of nine, each around its own centre. Names come later, so it does not matter
 * what the colours are. The light is another on every side and in every picture, and as more
 * stickers find their group, more is known about it.
 */
function sortOut(all: Seen[], start: number[] | null): Sorted {
  const gain = Array.from({ length: 6 }, () => [1, 1, 1])
  const even = (i: number) => three((c) => all[i].light[c] / gain[Math.floor(i / 9)][c])
  let plain = all.map((_, i) => even(i))
  let labs = plain.map(lab)
  let hearts = CENTRES.map((c) => plain[c])
  let group = start ?? []
  const rest = all.map((_, i) => i).filter((i) => !CENTRES.includes(i))

  const light = () => {
    for (const picture of [0, 1]) {
      const mine = all.map((_, i) => i).filter((i) => Math.floor(i / 27) === picture)
      const ratio = (list: number[], channels: number[], by: (i: number) => number) => {
        let [up, down] = [0.02, 0.02]
        for (const i of list) for (const c of channels) {
          const want = hearts[group[i]][c] * by(i)
          up += all[i].sure * all[i].light[c] * want
          down += all[i].sure * want * want
        }
        return up / down
      }
      const side = (i: number) => Math.floor((i % 27) / 9)
      const bright = [0, 1, 2].map((s) => ratio(mine.filter((i) => side(i) === s), [0, 1, 2], () => 1))
      const tint = [0, 1, 2].map((c) => ratio(mine, [c], (i) => bright[side(i)]))
      for (const s of [0, 1, 2]) for (const c of [0, 1, 2]) gain[picture * 3 + s][c] = bright[s] * tint[c]
    }
    // Only the differences matter
    for (const c of [0, 1, 2]) {
      const mean = Math.exp(gain.reduce((sum, g) => sum + Math.log(g[c]), 0) / 6)
      gain.forEach((g) => (g[c] /= mean))
    }
    plain = all.map((_, i) => even(i))
    labs = plain.map(lab)
  }
  const gather = () => {
    hearts = hearts.map((_, g) => {
      const mine = plain.filter((_, i) => group[i] === g && (i === CENTRES[g] || all[i].sure > 0.3))
      return three((c) => middle(mine.map((light) => light[c])))
    })
  }
  if (start) gather()

  for (let round = 0; round < 12; round++) {
    const named = hearts.map(lab)
    const answer = match(rest.map((i) => Array.from({ length: 48 }, (_, k) => all[i].sure * Math.min(60, apart(labs[i], named[k >> 3])) ** 2)))
    const now = all.map((_, i) => CENTRES.indexOf(i))
    rest.forEach((i, k) => (now[i] = answer[k] >> 3))
    const same = now.join() === group.join()
    group = now
    if (same && round > 3) break
    light()
    gather()
  }
  const heart = hearts.map(lab)
  // A centre is never in the wrong group, so it counts for more
  const cost = all.reduce((sum, s, i) => sum + (CENTRES.includes(i) ? 3 : 1) * s.sure * Math.min(40, apart(labs[i], heart[group[i]])) ** 2, 0)
  return { group, heart, labs, cost }
}

export function read(first: Seen[], second: Seen[]): Result {
  if (difference(first, second) < ALIKE) return { problem: 'same' }
  const all = [...first, ...second]

  let sorted = sortOut(all, null)
  // Two groups can end up around each other's centre, most easily red and orange. Their centres notice.
  for (let round = 0; round < 3; round++) {
    const { heart, labs, group } = sorted
    const own = (g: number, h: number) => apart(labs[CENTRES[g]], heart[h])
    const pairs = CENTRES.flatMap((_, g) => CENTRES.flatMap((_, h) => (g < h && own(g, h) + own(h, g) < own(g, g) + own(h, h) ? [[g, h]] : [])))
    const others = pairs.map(([g, h]) => sortOut(all, group.map((x, i) => (CENTRES.includes(i) ? x : x === g ? h : x === h ? g : x))))
    const better = others.sort((x, y) => x.cost - y.cost)[0]
    if (!better || better.cost >= sorted.cost) break
    sorted = better
  }
  const { heart, labs, group } = sorted

  // How much the colours of one group differ: the measure for everything else
  const spread = Math.max(4, Math.sqrt(all.reduce((s, _, i) => s + Math.min(30, apart(labs[i], heart[group[i]])) ** 2, 0) / 54))

  // Every way to hold the cube gives the groups other names. The right one makes a cube that exists.
  let best: { cube: Cube; total: number; strain: number; places: number[]; cost: (i: number, c: number) => number } | null = null
  for (const [a, b] of PAIRS) {
    const places = spots(a, b)
    const names = CENTRES.map((i) => Math.floor(places[i] / 9))
    const unusual = names.reduce((s, name, g) => s + (apart(heart[g], USUAL[name]) / 22) ** 2, 0)
    if (best && unusual > best.total) continue
    const called = names.map((_, name) => heart[names.indexOf(name)])
    const at = new Int32Array(54)
    places.forEach((place, i) => (at[place] = i))
    const cost = (i: number, colour: number) => all[i].sure * Math.min(6, apart(labs[i], called[colour]) / spread) ** 2
    const { cube, cost: fits } = closest((place, colour) => cost(at[place], colour))
    const strain = fits / 48
    if (!best || unusual + fits < best.total) best = { cube, total: unusual + fits, strain, places, cost }
  }
  if (!best || best.strain > TORN) return { problem: 'torn' }

  const { cube, strain, places, cost } = best
  const colours = coloursOf(cube)
  const doubts = places
    .map((place, i) => {
      const mine = cost(i, colours[place])
      const other = Math.min(...FACES.map((_, c) => (c === colours[place] ? Infinity : cost(i, c))))
      return { place, doubt: mine - other }
    })
    .filter(({ place, doubt }) => place % 9 !== 4 && doubt > -3)
    .sort((a, b) => b.doubt - a.doubt)
    .map(({ place }) => place)
  return { reading: { cube, doubts, strain } }
}
