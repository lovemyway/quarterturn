/**
 * Finds the cube in a picture.
 *
 * Whatever its colours are, a cube has lines between its stickers and no lines on them.
 * So a position is good when the picture changes along the grid and stays calm inside the
 * fields. Many positions are tried, and the best ones are moved until they fit.
 */
import type { Vec } from '../cube/moves'
import { outlineOf, projector, type Outline, type Pose } from './outline'

export interface Picture {
  width: number
  height: number
  /** Red, green, blue and one more, 0 to 255 */
  data: Uint8ClampedArray | Uint8Array
}

export interface Found {
  pose: Pose
  outline: Outline
  /** 1 is as clear as a drawing. Below UNSURE it may be anything. */
  score: number
}

/** Longest side, in pixels, of the picture that is looked at closely */
const FINE = 400

export const UNSURE = 0.77
/** Nothing better is to be expected */
const CLEAR = 0.84

interface Map2 {
  width: number
  height: number
  /** Pixels of this map per pixel of the picture */
  scale: number
  /** Lines, widened by 1, 2, 3 … pixels: the gaps of a big cube are wide */
  lines: Float32Array[]
  calm: Float32Array
}

/** Average over a square, twice, which is close to a soft lens */
function blur(from: Float32Array, width: number, height: number, radius: number): Float32Array {
  if (radius < 1) return from
  let now = from
  for (let round = 0; round < 2; round++) {
    for (const [step, count, lines, across] of [[1, width, height, width], [width, height, width, 1]]) {
      const to = new Float32Array(now.length)
      for (let line = 0; line < lines; line++) {
        const start = line * across
        const at = (i: number) => now[start + Math.max(0, Math.min(count - 1, i)) * step]
        let sum = 0
        for (let i = -radius; i <= radius; i++) sum += at(i)
        for (let i = 0; i < count; i++) {
          to[start + i * step] = sum / (2 * radius + 1)
          sum += at(i + radius + 1) - at(i - radius)
        }
      }
      now = to
    }
  }
  return now
}

function shrink({ width, height, data }: Picture, longest: number) {
  const scale = Math.min(1, longest / Math.max(width, height))
  const [w, h] = [Math.max(8, Math.round(width * scale)), Math.max(8, Math.round(height * scale))]
  const channels = [0, 1, 2].map(() => new Float32Array(w * h))
  for (let y = 0; y < h; y++) {
    const [top, bottom] = [Math.floor((y * height) / h), Math.max(Math.floor((y * height) / h) + 1, Math.floor(((y + 1) * height) / h))]
    for (let x = 0; x < w; x++) {
      const [left, right] = [Math.floor((x * width) / w), Math.max(Math.floor((x * width) / w) + 1, Math.floor(((x + 1) * width) / w))]
      const n = (right - left) * (bottom - top)
      for (let c = 0; c < 3; c++) {
        let sum = 0
        for (let j = top; j < bottom; j++) for (let i = left; i < right; i++) sum += data[(j * width + i) * 4 + c]
        channels[c][y * w + x] = sum / n
      }
    }
  }
  return { w, h, scale: w / width, channels }
}

/** How much the picture changes at every place, 0 to 1 */
function changes(picture: Picture, longest: number): Map2 {
  const { w, h, scale, channels } = shrink(picture, longest)
  const change = new Float32Array(w * h)
  for (const channel of channels) {
    const soft = longest > 200 ? blur(channel, w, h, 1) : channel
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      const d = Math.hypot(soft[i + 1] - soft[i - 1], soft[i + w] - soft[i - w])
      if (d > change[i]) change[i] = d
    }
  }
  // What counts as a line depends on the light
  const sorted = Float32Array.from(change).sort()
  const strong = Math.max(12, sorted[Math.floor(sorted.length * 0.93)] * 0.75)
  for (let i = 0; i < change.length; i++) change[i] = Math.min(1, change[i] / strong)
  const lines = Array.from({ length: longest > 200 ? 5 : 2 }, (_, i) => {
    const wide = blur(change, w, h, i + 1)
    const gain = 1.9 + i * 0.9
    return wide.map((v) => Math.min(1, v * gain))
  })
  return { width: w, height: h, scale, lines, calm: change }
}

/** On one sticker, from its middle. Wide enough to notice a line that runs through it. */
const INSIDE = [[0, 0], [-0.2, -0.2], [0.2, 0.2], [0.27, 0], [-0.27, 0], [-0.2, 0.2], [0.2, -0.2], [0, 0.27], [0, -0.27]]

/** Places on the grid and places inside the fields, side by side: top, right, front */
const [GRID, FIELDS] = (() => {
  const place = (side: number, u: number, v: number): Vec => {
    const [a, b] = [u * 3 - 1.5, v * 3 - 1.5]
    return side === 0 ? [a, 1.5, b] : side === 1 ? [1.5, -b, -a] : [a, -b, 1.5]
  }
  const grid: Vec[][] = []
  const fields: Vec[][] = []
  for (const side of [0, 1, 2]) {
    const lines: Vec[] = []
    for (const line of [0, 1, 2, 3]) for (const along of [0.1, 0.23, 0.43, 0.57, 0.77, 0.9]) {
      lines.push(place(side, line / 3, along), place(side, along, line / 3))
    }
    grid.push(lines)
    const inside: Vec[] = []
    for (const i of [0, 1, 2]) for (const j of [0, 1, 2]) for (const [du, dv] of INSIDE) {
      inside.push(place(side, (i + 0.5 + du) / 3, (j + 0.5 + dv) / 3))
    }
    fields.push(inside)
  }
  return [grid, fields]
})()

/** Half of a gap, compared to a small cube */
const GAP = 0.085

/** `thin` looks at every third place only, for a first impression */
function rate(pose: Pose, { width, height, scale, lines, calm }: Map2, thin = false): number {
  const { yaw, pitch, roll, far } = pose
  const [x, y, size] = [pose.x * scale, pose.y * scale, pose.size * scale]
  const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)]
  const wide = lines[Math.max(0, Math.min(lines.length, Math.round(size * GAP)) - 1)]
  let sum = 0
  let worst = 1
  const every = thin ? 3 : 1
  const mean = (spots: Vec[], map: Float32Array, outside: number) => {
    let total = 0
    let n = 0
    for (let k = 0; k < spots.length; k += every) {
      n++
      const [a, b, c] = spots[k]
      const right = a * cy - c * sy
      const back = a * sy + c * cy
      const up = b * cp - back * sp
      const near = (far / (far - (b * sp + back * cp))) * size
      const i = Math.round(x + (right * cr + up * sr) * near)
      const j = Math.round(y - (up * cr - right * sr) * near)
      total += i < 0 || j < 0 || i >= width || j >= height ? outside : map[j * width + i]
    }
    return total / n
  }
  for (let side = 0; side < 3; side++) {
    const good = mean(GRID[side], wide, 0) - mean(FIELDS[side], calm, 0.5)
    sum += good
    if (good < worst) worst = good
  }
  // A position that fits two sides and misses the third is not the cube
  return (sum / 3 + worst) / 2
}

/** The same picture always gives the same answer */
function dice(seed: number) {
  let s = seed >>> 0
  const even = () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return { even, around: () => (even() + even() + even() - 1.5) * 1.15 }
}

const clamp = (v: number, from: number, to: number) => Math.max(from, Math.min(to, v))
/** Positions in which all three sides can be read */
const possible = (p: Pose): Pose => ({ ...p, yaw: clamp(p.yaw, 0.3, 1.27), pitch: clamp(p.pitch, 0.16, 1.1), far: clamp(p.far, 7, 40) })

/** How the cube is expected in a picture of this size, when the outline on screen was followed */
export const expected = (width: number, height: number): Pose => ({
  yaw: Math.PI / 4, pitch: 0.58, roll: 0, far: 15, x: width / 2, y: height / 2, size: Math.min(width, height) * 0.185,
})

interface Idea {
  pose: Pose
  score: number
}

/** One sticker further in every direction, and a cube that is one sticker bigger or smaller */
const HOPS = [
  ...[-1, 0, 1].flatMap((a) => [-1, 0, 1].flatMap((b) => [-1, 0, 1].map((c) => [a, b, c, 1]))).filter((h) => h[0] || h[1] || h[2]),
  ...[1.33, 0.75].flatMap((grow) => [[0, 0, 0, grow], ...[-0.5, 0.5].flatMap((a) => [-0.5, 0.5].map((b) => [a, b, -a, grow]))]),
]

const best = (ideas: Idea[], count: number) => ideas.sort((a, b) => b.score - a.score).slice(0, count)

/** The best ones that are really different from each other */
function different(ideas: Idea[], count: number): Idea[] {
  const kept: Idea[] = []
  for (const idea of ideas.sort((a, b) => b.score - a.score)) {
    const { pose: q } = idea
    if (kept.every(({ pose: p }) => Math.hypot(p.x - q.x, p.y - q.y) > p.size * 0.35 || Math.abs(Math.log(p.size / q.size)) > 0.07 || Math.abs(p.roll - q.roll) > 0.15 || Math.abs(p.yaw - q.yaw) > 0.2)) kept.push(idea)
    if (kept.length === count) break
  }
  return kept
}

/**
 * `near` is where the cube should be. Without it the whole picture is searched, for a cube
 * of any size that may stand on a corner as well.
 */
export function find(picture: Picture, near?: Pose): Found {
  const { width, height } = picture
  const short = Math.min(width, height)
  const rough = changes(picture, 120)
  const fine = changes(picture, FINE)
  const { even, around } = dice(width * 31 + height)

  const improve = (from: Idea, map: Map2, rounds: number, reach: number, thin = false): Idea => {
    let { pose: p } = from
    let score = rate(p, map, thin)
    let step = reach
    // One or two things at a time
    const some = () => (even() < 0.4 ? around() * step : 0)
    for (let n = 0; n < rounds; n++) {
      const pose = possible({
        yaw: p.yaw + some() * 0.5, pitch: p.pitch + some() * 0.5, roll: p.roll + some() * 0.4, far: p.far * Math.exp(some() * 1.5),
        x: p.x + some() * p.size, y: p.y + some() * p.size, size: p.size * Math.exp(some() * 0.5),
      })
      const now = rate(pose, map, thin)
      if (now > score) {
        p = pose
        score = now
        step = Math.min(reach, step * 1.25)
      } else step = Math.max(reach * 0.04, step * 0.985)
    }
    return { pose: p, score }
  }
  const finish = (ideas: Idea[]): Found => {
    let [winner] = best(ideas.map((t) => improve(t, fine, 420, 0.14)), 1)
    // The usual mistake is to be off by exactly one sticker, so look what is there
    for (let round = 0; round < 4 && winner.score < CLEAR; round++) {
      const { pose } = winner
      const project = projector(pose)
      const hops = HOPS.map(([a, b, c, grow]) => {
        const { x, y } = project([a, b, c])
        const there = possible({ ...pose, x, y, size: pose.size * grow })
        return improve({ pose: there, score: rate(there, fine) }, fine, 160, 0.16)
      })
      const [other] = best(hops, 1)
      if (other.score < winner.score + 0.004) break
      winner = improve(other, fine, 260, 0.1)
    }
    return { ...winner, outline: outlineOf(winner.pose) }
  }

  const nearby = near && (() => {
    const ideas = Array.from({ length: 5000 }, (): Idea => {
      const pose = possible({
        yaw: near.yaw + around() * 0.3, pitch: near.pitch + around() * 0.25, roll: near.roll + around() * 0.25, far: near.far * (0.8 + even() * 0.7),
        x: near.x + around() * near.size * 1.3, y: near.y + around() * near.size * 1.3, size: near.size * (1 + around() * 0.3),
      })
      return { pose, score: rate(pose, rough) }
    })
    return finish(best(different(ideas, 20).map((t) => improve(t, rough, 220, 0.3)), 6))
  })
  // Somewhere in the picture: many quick looks, then fewer and longer ones
  const anywhere = () => {
    const ideas = Array.from({ length: 30000 }, (): Idea => {
      const pose = possible({
        yaw: 0.45 + even() * 0.67, pitch: 0.35 + even() * 0.55, roll: (even() - 0.5) * (Math.PI / 1.5), far: 9 + even() * 12,
        x: width * (0.5 + around() * 0.3), y: height * (0.5 + around() * 0.3), size: short * (0.07 + even() * 0.17),
      })
      return { pose, score: rate(pose, rough, true) }
    })
    const some = different(ideas, 260).map((t) => improve(t, rough, 70, 0.4, true))
    const few = different(some, 50).map((t) => improve(t, rough, 160, 0.25))
    return finish(best(few, 8))
  }

  let found = (nearby ?? anywhere)()
  for (let round = 0; round < 2 && found.score < CLEAR; round++) {
    const other = (nearby ?? anywhere)()
    if (other.score > found.score) found = other
  }
  return found
}
