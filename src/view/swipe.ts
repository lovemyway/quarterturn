/** From a finger on the picture to a turn of the cube. Everything in the cube's own space: 3 wide, centred, x right, y up, z front. */
import { Vector3 } from 'three'
import { TURNS, write, type Base, type Move } from '../cube/moves'

type Axis = 0 | 1 | 2

/** Where the finger is: a point on one side of the cube */
export interface Grip {
  point: Vector3
  axis: Axis
  side: 1 | -1
  /** Not on the cube, but close enough behind it to mean its back layer */
  near?: true
}

/** Which layer it pulls, and how far that turns it for every pixel to the right and down */
export interface Pull {
  axis: Axis
  layer: -1 | 0 | 1
  perPixel: readonly [number, number]
}

const HALF = 1.5
const OTHERS = { 0: [1, 2], 1: [2, 0], 2: [0, 1] } as const
const AXES = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)] as const

/** The first side a line of sight meets. `room` lets a side go on past its edges. */
function meet(eye: Vector3, sight: Vector3, room: (point: Vector3, axis: Axis) => boolean): Grip | null {
  let best: { t: number; grip: Grip } | null = null
  for (const axis of [0, 1, 2] as const) {
    const along = sight.getComponent(axis)
    if (Math.abs(along) < 1e-6) continue
    // Only the side that faces the eye can be touched
    const side = along < 0 ? 1 : -1
    const t = (side * HALF - eye.getComponent(axis)) / along
    if (t <= 0 || (best && t >= best.t)) continue
    const point = eye.clone().addScaledVector(sight, t)
    if (room(point, axis)) best = { t, grip: { point, axis, side } }
  }
  return best?.grip ?? null
}

const on = (v: number) => Math.abs(v) <= HALF
/** The back layer is the smallest one on screen. Fingers that land this far behind its edge still mean it. */
const BEHIND = 1

/** What a finger takes hold of: the sticker under it, or else the back layer right past the edge */
export function grip(eye: Vector3, sight: Vector3): Grip | null {
  const exact = meet(eye, sight, (p, axis) => OTHERS[axis].every((o) => on(p.getComponent(o))))
  if (exact) return exact
  const near = meet(eye, sight, (p, axis) => axis !== 2 && p.z < 0 && p.z >= -HALF - BEHIND && on(axis === 0 ? p.y : p.x))
  if (!near) return null
  near.point.setZ(-HALF)
  return { ...near, near: true }
}

/** The way a finger moves decides between the two layers it could mean. `onScreen` says where a point is, in pixels. */
export function pull({ point, axis, side }: Grip, [dx, dy]: readonly [number, number], onScreen: (p: Vector3) => readonly [number, number]): Pull {
  const from = onScreen(point)
  const ways = OTHERS[axis].map((along) => {
    const to = onScreen(point.clone().add(AXES[along]))
    const [x, y] = [to[0] - from[0], to[1] - from[1]]
    const long = Math.hypot(x, y) || 1
    return { along, x, y, long, fits: Math.abs(dx * x + dy * y) / long }
  })
  const { along, x, y, long } = ways[0].fits >= ways[1].fits ? ways[0] : ways[1]
  const turns = (3 - axis - along) as Axis
  // Growing angles move this side of the cube one way along the surface or the other
  const way = AXES[turns].clone().cross(AXES[axis]).multiplyScalar(side).getComponent(along)
  // Sides seen at a slant are short on screen. They should not turn wildly.
  const scale = way / (HALF * long * Math.max(long, 45))
  return {
    axis: turns,
    layer: Math.max(-1, Math.min(1, Math.round(point.getComponent(turns)))) as -1 | 0 | 1,
    perPixel: [x * scale, y * scale],
  }
}

const LETTERS = ['R', 'M', 'L', 'U', 'E', 'D', 'F', 'S', 'B'] as const satisfies readonly Base[]

/** One quarter turn of a layer, in the direction of growing angles or against it */
export function named(axis: Axis, layer: number, grows: boolean): Move {
  const letter = LETTERS.find((b) => TURNS[b].axis === axis && TURNS[b].layers[0] === layer)!
  // Clockwise from the positive end runs against the angle
  return write(letter, grows === (TURNS[letter].sign === 1) ? 3 : 1)
}
