import { Quaternion } from 'three'
import { describe, expect, it } from 'vitest'
import { ALL_HOLDS, holdAfter, rotateHold, YELLOW_UP, type Hold } from '../src/cube/hold'
import { hasSpun, type Orientation } from '../src/view/tilt'

const DEGREE = Math.PI / 180
/** Directions of the picture, for each face you see: U R F D L B */
const SIDES = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]]

/**
 * What a cube reports in a hold, worked out without the code under test: the rotation that
 * takes the cube's own axes to where its red, blue and white centres are. The world of the
 * sensor has its z axis up and any heading.
 */
function reading(hold: Hold, heading: number, wobble: Quaternion): Orientation {
  // Picture (x right, y up, z front) → sensor world (x right, y away, z up)
  const world = ([x, y, z]: number[]) => [x, -z, y]
  const [r, b, w] = ['R', 'B', 'U'].map((face) => world(SIDES[hold.indexOf(face as 'R')]))
  // Columns are where x, y and z of the cube end up
  const m = [[r[0], b[0], w[0]], [r[1], b[1], w[1]], [r[2], b[2], w[2]]]
  const q = fromMatrix(m)
  const turned = new Quaternion(0, 0, Math.sin(heading / 2), Math.cos(heading / 2)).multiply(wobble).multiply(q)
  return { x: turned.x, y: turned.y, z: turned.z, w: turned.w }
}

/** Tries all half-angle signs instead of the usual case distinction: slow and plain */
function fromMatrix(m: number[][]): Quaternion {
  const size = (v: number) => Math.sqrt(Math.max(0, v)) / 2
  const [w, x, y, z] = [size(1 + m[0][0] + m[1][1] + m[2][2]), size(1 + m[0][0] - m[1][1] - m[2][2]), size(1 - m[0][0] + m[1][1] - m[2][2]), size(1 - m[0][0] - m[1][1] + m[2][2])]
  for (const a of [1, -1]) for (const b of [1, -1]) for (const c of [1, -1]) {
    const q = new Quaternion(a * x, b * y, c * z, w)
    const fits = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].every((axis, col) => {
      const p = new Quaternion(axis[0], axis[1], axis[2], 0)
      const out = q.clone().multiply(p).multiply(q.clone().conjugate())
      return Math.hypot(out.x - m[0][col], out.y - m[1][col], out.z - m[2][col]) < 1e-6
    })
    if (fits) return q
  }
  throw new Error('not a rotation')
}

const none = new Quaternion()
const shaky = (degrees: number, axis: [number, number, number]) => {
  const n = Math.hypot(...axis)
  const s = Math.sin((degrees * DEGREE) / 2)
  return new Quaternion((axis[0] / n) * s, (axis[1] / n) * s, (axis[2] / n) * s, Math.cos((degrees * DEGREE) / 2))
}
const SPINS = ['y', "y'", 'y2', 'x', "x'", 'x2', 'z', "z'", 'z2']

describe('noticing a turn of the whole cube', () => {
  it('knows every turn from every hold, whatever the heading', () => {
    for (const hold of ALL_HOLDS) for (const spin of SPINS) for (const heading of [0, 1.1, 4]) {
      // when
      const seen = hasSpun(hold, [spin], reading(hold, heading, none), reading(rotateHold(hold, spin), heading, none))
      // then
      expect(seen, `${hold.join('')} ${spin}`).toBe(true)
    }
  })

  it('is not fooled by another turn, or by none', () => {
    for (const hold of ALL_HOLDS) for (const spin of SPINS) for (const other of ['', ...SPINS]) {
      // given
      if (other === spin) continue
      const after = other ? rotateHold(hold, other) : hold
      // then
      expect(hasSpun(hold, [spin], reading(hold, 2, none), reading(after, 2, none)), `${spin} against ${other || 'nothing'}`).toBe(false)
    }
  })

  it('copes with wobbling hands, and does not take wobbling for a turn', () => {
    // given
    const before = reading(YELLOW_UP, 0.4, shaky(12, [1, 0.3, 0]))
    // then
    expect(hasSpun(YELLOW_UP, ['y'], before, reading(rotateHold(YELLOW_UP, 'y'), 0.4, shaky(15, [-0.4, 1, 0.5])))).toBe(true)
    expect(hasSpun(YELLOW_UP, ['y'], before, reading(YELLOW_UP, 0.4 - 30 * DEGREE, none))).toBe(false)
  })

  it('takes two turns in a row as one', () => {
    // given
    const spin = ['x', "y'"]
    // then
    expect(hasSpun(YELLOW_UP, spin, reading(YELLOW_UP, 1, none), reading(holdAfter(YELLOW_UP, spin), 1, none))).toBe(true)
    expect(hasSpun(YELLOW_UP, spin, reading(YELLOW_UP, 1, none), reading(rotateHold(YELLOW_UP, 'x'), 1, none))).toBe(false)
  })
})
