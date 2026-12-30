/** Notices when the whole cube has been turned in the hands, from the orientation the cube reports. */
import { Quaternion, Vector3 } from 'three'
import { pathTo, type Hold } from '../cube/hold'
import { amount, base, TURNS, type Move } from '../cube/moves'

export interface Orientation {
  x: number
  y: number
  z: number
  w: number
}

/** Hands wobble by about 15° while turning. Two holds are at least 90° apart. */
const NEAR = (38 * Math.PI) / 180
const AXES = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)] as const

/** GAN: x red, y blue, z white. Here: x right, y up, z front, with the cube held yellow up. */
export const toScene = ({ x, y, z, w }: Orientation) => new Quaternion(-x, -z, -y, w).normalize()

/** The same turns as one rotation of the picture */
function rotation(moves: readonly Move[]): Quaternion {
  const all = new Quaternion()
  for (const move of moves) {
    const { axis, sign } = TURNS[base(move)]
    all.premultiply(new Quaternion().setFromAxisAngle(AXES[axis], (-sign * amount(move) * Math.PI) / 2))
  }
  return all
}

/** Has a cube that was in `hold` been turned the way `spin` says between two readings? */
export function hasSpun(hold: Hold, spin: readonly Move[], before: Orientation, now: Orientation): boolean {
  // What the cube feels is relative to itself, not to whoever holds it
  const held = rotation(pathTo(hold))
  const wanted = held.clone().invert().multiply(rotation(spin)).multiply(held)
  const felt = toScene(before).invert().multiply(toScene(now))
  return felt.angleTo(wanted) < NEAR
}
