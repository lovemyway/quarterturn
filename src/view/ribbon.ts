/** Flat arrows that lie on the cube like stickers: along a layer, or in a circle on its front. */
import { BufferAttribute, BufferGeometry } from 'three'

export interface Band {
  /** Where it starts and where it points, measured along its path */
  from: number
  to: number
  /** Half the width of the band, and of the head */
  shaft: number
  head: number
  /** Two heads say "twice" */
  heads: number
  /** A little bigger all around, for the edge underneath */
  grow: number
  /** Height above the stickers */
  lift: number
}

type Point = readonly [number, number, number]
/** A point of the path, `w` off its middle */
type Path = (s: number, w: number, lift: number) => Point

const HALF = 1.5
const ROUND = 0.16

/**
 * Around the z axis, on the surface of the layer: s < 0 on the +x side, 0 at the edge
 * between the sides, s > 0 on the +y side. Each side is 1.5 × 2 long.
 */
export const around: Path = (s, w, lift) => {
  const h = HALF + lift
  const bend = (ROUND * Math.PI) / 4
  if (s < -bend) return [h, h - ROUND + bend + s, w]
  if (s > bend) return [h - ROUND + bend - s, h, w]
  const a = Math.PI / 4 + (s / bend) * (Math.PI / 4)
  return [h - ROUND + Math.cos(a) * ROUND, h - ROUND + Math.sin(a) * ROUND, w]
}

/** In a circle that faces the +z side, at a height along z. Angles grow the usual way. */
export const circle = (radius: number, height: number): Path => (s, w, lift) =>
  [Math.cos(s / radius) * (radius + w), Math.sin(s / radius) * (radius + w), height + lift]

/** Without normals, for unlit paint */
export function ribbon(path: Path, { from, to, shaft, head, heads, grow, lift }: Band): BufferGeometry {
  const way = Math.sign(to - from)
  const length = Math.abs(to - from)
  const long = head * 1.75
  const step = long * 0.82
  const neck = length - long - (heads - 1) * step
  // [how far along, half width]
  const outline: [number, number][] = []
  const line = (a: number, b: number, wa: number, wb: number, n: number) => {
    for (let i = 0; i <= n; i++) outline.push([a + ((b - a) * i) / n, wa + ((wb - wa) * i) / n])
  }
  line(-grow, neck - grow, shaft + grow, shaft + grow, 48)
  for (let i = 0; i < heads; i++) {
    const start = neck + i * step
    const wide = head + grow * 1.7
    if (i === heads - 1) line(start - grow, length + grow * 2, wide, 0, 10)
    else line(start - grow, start + step - grow, wide, wide * (1 - step / long) + grow * 0.6, 10)
  }

  const points = new Float32Array(outline.length * 6)
  outline.forEach(([d, w], i) => points.set([...path(from + way * d, w, lift), ...path(from + way * d, -w, lift)], i * 6))
  const faces: number[] = []
  for (let i = 0; i + 1 < outline.length; i++) {
    const a = i * 2
    // Both sides are drawn, so that the winding does not depend on the direction
    faces.push(a, a + 1, a + 2, a + 1, a + 3, a + 2, a, a + 2, a + 1, a + 1, a + 2, a + 3)
  }
  const shape = new BufferGeometry()
  shape.setAttribute('position', new BufferAttribute(points, 3))
  shape.setIndex(faces)
  return shape
}
