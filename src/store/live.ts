/**
 * The cube in your hands, real or on screen. Turns arrive here from Bluetooth or from
 * the on-screen pad and are passed on synchronously; React only hears about the connection.
 */
import { equal, FACES, solved, turn, write, type Cube, type Move } from '../cube/moves'
import { progress } from './progress'

export interface LiveTurn {
  /** Quarter turn in the cube's own notation: U is white, F is green */
  move: Move
  /** Milliseconds. The cube's own clock when it has one, so radio delays do not count */
  time: number
}

type Listener<T> = (value: T) => void

const CIRCLE_MS = 2500

class Live {
  cube: Cube = solved()
  private readonly turns = new Set<Listener<LiveTurn>>()
  private readonly jumps = new Set<Listener<Cube>>()
  private readonly circles: Listener<void>[] = []
  private recent: { move: Move; at: number }[] = []
  private lastAt = 0
  /** Difference between the cube's clock and ours */
  private drift: number | null = null

  onTurn(listener: Listener<LiveTurn>) {
    this.turns.add(listener)
    return () => void this.turns.delete(listener)
  }

  /** The state changed without a turn we saw: connecting, resetting, lost packets */
  onJump(listener: Listener<Cube>) {
    this.jumps.add(listener)
    return () => void this.jumps.delete(listener)
  }

  /**
   * One face turned a full circle. It leaves the cube as it was, so it works as a button
   * for hands that are busy. Only the newest listener hears it.
   */
  onCircle(listener: Listener<void>) {
    this.circles.push(listener)
    return () => void this.circles.splice(this.circles.lastIndexOf(listener), 1)
  }

  turn(move: Move, clock: number | null = null) {
    const now = performance.now()
    if (clock !== null) this.drift = this.drift === null ? now - clock : Math.min(this.drift, now - clock)
    const time = clock === null || this.drift === null ? now : clock + this.drift
    this.cube = turn(this.cube, move)
    this.lastAt = now
    progress.getState().countTurn()
    for (const listener of [...this.turns]) listener({ move, time })

    this.recent = [...this.recent, { move, at: now }].slice(-4)
    if (this.recent.length === 4 && this.recent.every((t) => t.move === move) && now - this.recent[0].at < CIRCLE_MS) {
      this.recent = []
      this.circles.at(-1)?.()
    }
  }

  /** Compare with what the cube says it is and catch up on lost turns. True when something was off. */
  check(cube: Cube): boolean {
    if (equal(cube, this.cube) || performance.now() - this.lastAt < 400) return false
    const lost = explain(this.cube, cube)
    if (lost) lost.forEach((move) => this.turn(move))
    else this.jump(cube)
    return true
  }

  jump(cube: Cube) {
    this.cube = cube
    this.drift = null
    this.recent = []
    for (const listener of [...this.jumps]) listener(cube)
  }
}

const QUARTERS: Move[] = FACES.flatMap((f) => [write(f, 1), write(f, 3)])

/** One or two turns that lead from one state to the other */
function explain(from: Cube, to: Cube): Move[] | null {
  for (const a of QUARTERS) {
    const one = turn(from, a)
    if (equal(one, to)) return [a]
    const b = QUARTERS.find((m) => equal(turn(one, m), to))
    if (b) return [a, b]
  }
  return null
}

export const live = new Live()
