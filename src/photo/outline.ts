/**
 * A cube in a picture: seven corners, three sides.
 *
 * The sides are called top, right and front, as on the cube on screen, whatever their
 * colours are. Stickers are numbered like everywhere else: 0-8 on top, 9-17 right, 18-26 front.
 */
import type { Vec } from '../cube/moves'

export interface Point {
  x: number
  y: number
}

/** The corner that points at you, then around it: top left, top, top right, bottom right, bottom, bottom left */
export type Outline = readonly Point[]

const SPOTS: readonly Vec[] = [[1, 1, 1], [-1, 1, 1], [-1, 1, -1], [1, 1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]

/** Corners of each side, starting where its first sticker is and going the way one reads */
export const SIDES = [[2, 3, 0, 1], [0, 3, 4, 5], [1, 0, 5, 6]] as const

/** Where a picture was taken from. Lengths in pixels, angles in radians. */
export interface Pose {
  yaw: number
  pitch: number
  roll: number
  /** Middle of the cube */
  x: number
  y: number
  /** Width of one small cube */
  size: number
  /** Distance of the camera, in small cubes */
  far: number
}

export function projector({ yaw, pitch, roll, x, y, size, far }: Pose): (v: Vec) => Point {
  const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)]
  return ([a, b, c]) => {
    const right = a * cy - c * sy
    const back = a * sy + c * cy
    const up = b * cp - back * sp
    const near = far / (far - (b * sp + back * cp)) * size
    return { x: x + (right * cr + up * sr) * near, y: y - (up * cr - right * sr) * near }
  }
}

export function outlineOf(pose: Pose): Outline {
  const project = projector(pose)
  return SPOTS.map(([a, b, c]) => project([a * 1.5, b * 1.5, c * 1.5]))
}

/** Takes a place on a side, 0 to 1 in both directions, to its place in the picture */
export function onSide(outline: Outline, side: number): (u: number, v: number) => Point {
  const [p, q, r, s] = SIDES[side].map((i) => outline[i])
  const [dx1, dy1, dx2, dy2] = [q.x - r.x, q.y - r.y, s.x - r.x, s.y - r.y]
  const [sx, sy] = [p.x - q.x + r.x - s.x, p.y - q.y + r.y - s.y]
  const det = dx1 * dy2 - dx2 * dy1
  const g = (sx * dy2 - dx2 * sy) / det
  const h = (dx1 * sy - sx * dy1) / det
  const [a, b, d, e] = [q.x - p.x + g * q.x, s.x - p.x + h * s.x, q.y - p.y + g * q.y, s.y - p.y + h * s.y]
  return (u, v) => {
    const w = g * u + h * v + 1
    return { x: (a * u + b * v + p.x) / w, y: (d * u + e * v + p.y) / w }
  }
}

/** Middle of each of the 27 stickers */
export function middles(outline: Outline): Point[] {
  return SIDES.flatMap((_, side) => {
    const at = onSide(outline, side)
    return Array.from({ length: 9 }, (_, i) => at(((i % 3) + 0.5) / 3, (Math.floor(i / 3) + 0.5) / 3))
  })
}

export const scaled = (outline: Outline, by: number): Outline => outline.map(({ x, y }) => ({ x: x * by, y: y * by }))
