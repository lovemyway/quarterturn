/** Paints pictures of a cube as a phone would take them: light, tint, glare, noise, fingers and a messy room */
import { solved, type Cube } from '../src/cube/moves'
import type { Picture } from '../src/photo/find'
import { onSide, outlineOf, type Outline, type Pose } from '../src/photo/outline'
import { stickerIds, type Hold } from '../src/cube/hold'

/** White, red, green, yellow, orange, blue: the order of the faces */
export const PLASTIC = [[236, 238, 240], [200, 28, 38], [20, 160, 70], [245, 215, 30], [250, 110, 25], [20, 80, 190]]

export function random(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The colour on each of the 27 places that can be seen */
export const shown = (cube: Cube, hold: Hold): number[] =>
  Array.from(stickerIds(hold).slice(0, 27), (spot) => Math.floor(cube[spot] / 9))

export interface Look {
  seed: number
  width?: number
  height?: number
  /** 0 is a studio, 1 a bad evening */
  mess?: number
  stickers?: boolean
}

export function paint(colours: number[], pose: Pose, { seed, width = 480, height = 640, mess = 0.5, stickers = false }: Look): { picture: Picture; outline: Outline } {
  const any = random(seed)
  const span = (from: number, to: number) => from + any() * (to - from)
  const pixels = new Float32Array(width * height * 3)
  const put = (i: number, c: readonly number[], a = 1) => { for (let k = 0; k < 3; k++) pixels[i * 3 + k] = pixels[i * 3 + k] * (1 - a) + c[k] * a }

  // The room
  const wall = [span(40, 220), span(40, 220), span(40, 220)]
  const floor = wall.map((c) => c * span(0.6, 1.2))
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) put(y * width + x, wall.map((c, k) => c + ((floor[k] - c) * y) / height))
  for (let n = 0; n < mess * 26; n++) {
    const [cx, cy, w, h, t] = [any() * width, any() * height, span(8, 120), span(8, 120), any() * 3]
    const c = [span(0, 255), span(0, 255), span(0, 255)]
    const round = any() < 0.3
    for (let y = Math.max(0, Math.floor(cy - w - h)); y < Math.min(height, cy + w + h); y++) for (let x = Math.max(0, Math.floor(cx - w - h)); x < Math.min(width, cx + w + h); x++) {
      const [a, b] = [(x - cx) * Math.cos(t) + (y - cy) * Math.sin(t), (y - cy) * Math.cos(t) - (x - cx) * Math.sin(t)]
      if (round ? (a / w) ** 2 + (b / h) ** 2 < 1 : Math.abs(a) < w && Math.abs(b) < h) put(y * width + x, c, 0.85)
    }
  }

  const outline = outlineOf(pose)
  const skin = [span(120, 235), span(80, 180), span(60, 150)]
  const blob = (x0: number, y0: number, x1: number, y1: number, r: number) => {
    for (let y = Math.max(0, Math.floor(Math.min(y0, y1) - r)); y < Math.min(height, Math.max(y0, y1) + r); y++) for (let x = Math.max(0, Math.floor(Math.min(x0, x1) - r)); x < Math.min(width, Math.max(x0, x1) + r); x++) {
      const t = Math.max(0, Math.min(1, ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2 + 1)))
      const d = Math.hypot(x - x0 - t * (x1 - x0), y - y0 - t * (y1 - y0)) / r
      if (d < 1) put(y * width + x, skin.map((c) => c * (1.08 - 0.35 * d * d)))
    }
  }
  // The palm behind it
  blob(pose.x - pose.size * 2, pose.y + pose.size * 2.4, pose.x + pose.size * 2.2, height + 40, pose.size * 2)

  // The cube
  const light = [span(0.95, 1.1), span(0.55, 1), span(0.6, 1.02)].map((l, i) => 1 - (1 - l) * (0.4 + mess) * (i ? 1 : 0.5))
  const gap = stickers ? span(0.07, 0.13) : span(0.025, 0.045)
  const body = stickers ? [span(10, 32), span(10, 32), span(10, 34)] : [30, 30, 34]
  const fine = 3
  for (let side = 0; side < 3; side++) {
    const at = onSide(outline, side)
    const corners = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)]
    const inside = backwards(at)
    const slope = [span(-0.18, 0.18) * mess, span(-0.18, 0.18) * mess]
    const shine = any() < mess * 0.7 ? [any(), any(), span(0.08, 0.28), span(0.3, 0.95)] : null
    for (let y = Math.max(0, Math.floor(Math.min(...corners.map((p) => p.y)))); y <= Math.min(height - 1, Math.max(...corners.map((p) => p.y))); y++) {
      for (let x = Math.max(0, Math.floor(Math.min(...corners.map((p) => p.x)))); x <= Math.min(width - 1, Math.max(...corners.map((p) => p.x))); x++) {
        const sum = [0, 0, 0]
        let covered = 0
        for (let n = 0; n < fine * fine; n++) {
          const [u, v] = inside(x + ((n % fine) + 0.5) / fine - 0.5, y + (Math.floor(n / fine) + 0.5) / fine - 0.5)
          if (u < 0 || v < 0 || u > 1 || v > 1) continue
          covered++
          const [col, row] = [Math.min(2, Math.floor(u * 3)), Math.min(2, Math.floor(v * 3))]
          const [a, b] = [Math.abs(u * 3 - col - 0.5), Math.abs(v * 3 - row - 0.5)]
          const edge = 0.5 - gap
          const rounded = 0.13
          const out = Math.hypot(Math.max(0, a - edge + rounded), Math.max(0, b - edge + rounded)) > rounded
          const id = side * 9 + row * 3 + col
          const c = out ? body : PLASTIC[colours[id]]
          const l = light[side] * (1 + slope[0] * (u - 0.5) * 2 + slope[1] * (v - 0.5) * 2)
          const s = shine ? Math.max(0, 1 - Math.hypot(u - shine[0], v - shine[1]) / shine[2]) * shine[3] : 0
          for (let k = 0; k < 3; k++) sum[k] += c[k] * l * (1 - s) + 255 * s
        }
        if (covered) put(y * width + x, sum.map((c) => c / covered), covered / (fine * fine))
      }
    }
  }
  // Fingers over its edges
  for (let n = 0; n < Math.round(mess * 4); n++) {
    const k = [4, 5, 6, 4][n]
    const [p, q] = [outline[k], outline[[3, 4, 1, 5][n]]]
    const t = span(0.15, 0.85)
    const [x, y] = [p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t]
    const away = [x - pose.x, y - pose.y]
    const l = Math.hypot(away[0], away[1])
    const deep = pose.size * span(-0.25, 0.3)
    blob(x - (away[0] / l) * deep, y - (away[1] / l) * deep, x + (away[0] / l) * pose.size * 2.5, y + (away[1] / l) * pose.size * 2.5, pose.size * span(0.35, 0.5))
  }

  // The camera
  const tint = [span(0.82, 1.15), 1, span(0.72, 1.15)].map((t) => 1 + (t - 1) * mess * 1.4)
  const dark = 1 - mess * span(0, 0.45)
  const noise = 2 + mess * 9
  const data = new Uint8ClampedArray(width * height * 4)
  const soft = mess > 0.3 && any() < 0.6 ? 1 : 0
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let k = 0; k < 4; k++) {
    let c = 255
    if (k < 3) {
      c = 0
      let n = 0
      for (let j = -soft; j <= soft; j++) for (let i = -soft; i <= soft; i++) {
        const [u, v] = [x + i, y + j]
        if (u < 0 || v < 0 || u >= width || v >= height) continue
        c += pixels[(v * width + u) * 3 + k]
        n++
      }
      c = (c / n) * tint[k] * dark + (any() + any() + any() - 1.5) * noise
    }
    data[(y * width + x) * 4 + k] = c
  }
  return { picture: { width, height, data }, outline }
}

/** From a place in the picture to a place on the side */
function backwards(at: (u: number, v: number) => { x: number; y: number }) {
  // at is a projective map: solve it from its four corners
  const [p, q, r, s] = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)]
  const det = (q.x - r.x) * (s.y - r.y) - (s.x - r.x) * (q.y - r.y)
  const [sx, sy] = [p.x - q.x + r.x - s.x, p.y - q.y + r.y - s.y]
  const g = (sx * (s.y - r.y) - (s.x - r.x) * sy) / det
  const h = ((q.x - r.x) * sy - sx * (q.y - r.y)) / det
  const m = [q.x - p.x + g * q.x, s.x - p.x + h * s.x, p.x, q.y - p.y + g * q.y, s.y - p.y + h * s.y, p.y, g, h, 1]
  const inv = [m[4] - m[5] * m[7], m[2] * m[7] - m[1], m[1] * m[5] - m[2] * m[4], m[5] * m[6] - m[3], m[0] - m[2] * m[6], m[2] * m[3] - m[0] * m[5], m[3] * m[7] - m[4] * m[6], m[1] * m[6] - m[0] * m[7], m[0] * m[4] - m[1] * m[3]]
  return (x: number, y: number): [number, number] => {
    const w = inv[6] * x + inv[7] * y + inv[8]
    return [(inv[0] * x + inv[1] * y + inv[2]) / w, (inv[3] * x + inv[4] * y + inv[5]) / w]
  }
}

export const plain = () => shown(solved(), ['D', 'L', 'F', 'U', 'R', 'B'])
