/** Where the cube is looked at from, and what that means for "front" and for the arrow. Angles in radians. */
import type { Vector3 } from 'three'

export interface View {
  /** To the right: 0 is straight at the front */
  yaw: number
  /** Up: 0 is level, above it the top can be seen */
  pitch: number
}

const QUARTER = Math.PI / 2
/** Further up or down the front would be too narrow to follow anything on it */
export const STEEP = 1.15
/** Past these the side next to the front has become the front. They overlap, so that small movements do not switch back and forth. */
const FRONT = { from: -0.9, to: 1.1 }

/** Usual, another one, or so far around that another side faces you */
export type Away = 'no' | 'yes' | 'front'

/** How many quarters the cube has been turned around, so that "front" is again the side that faces you */
export function facing(yaw: number): { quarters: number; yaw: number } {
  let quarters = 0
  for (; yaw > FRONT.to; yaw -= QUARTER) quarters++
  for (; yaw < FRONT.from; yaw += QUARTER) quarters--
  return { quarters, yaw }
}

/** The same view, less than half a turn away from `near` */
export const unwind = (yaw: number, near: number) => yaw - Math.round((yaw - near) / (4 * QUARTER)) * 4 * QUARTER

/** Good enough to read an arrow on, and good enough to leave it where it is */
const CLEAR = 0.35
const FAIR = 0.25

/**
 * The side an arrow around `axis` lies on, in quarter turns from the front. The front as long
 * as it can be seen, because that is what the words are about. `now` is where it lies already.
 */
export function sideFor(eye: Vector3, axis: 0 | 1, now = 0): number {
  const { x, y, z } = eye
  const seen = axis === 0 ? [z, -y, -z, y] : [z, x, -z, -x]
  if (seen[0] >= CLEAR) return 0
  if (seen[now] >= FAIR) return now
  return seen.indexOf(Math.max(...seen))
}

/** Whether a round arrow can lie on the front itself */
export const frontSeen = (eye: Vector3, now: boolean) => eye.z >= (now ? FAIR : CLEAR)

/** The corner of the picture a round arrow behind the front stands out over: 0 is top right, then against the clock */
export function cornerFor({ x, y }: Vector3, now = 0): number {
  const right = Math.abs(x) < 0.12 ? now === 0 || now === 3 : x > 0
  const top = Math.abs(y) < 0.12 ? now < 2 : y > 0
  return top ? (right ? 0 : 1) : right ? 3 : 2
}
