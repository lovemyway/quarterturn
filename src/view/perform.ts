/** Connects one task ("do these moves from this state") with the live cube, the picture and the sounds. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Kind } from '../data/algs'
import { reached } from '../cube/cases'
import { spins, YELLOW_UP, type Hold } from '../cube/hold'
import { apply, solved, type Cube, type Move } from '../cube/moves'
import { Paths, type Tracker } from '../cube/tracker'
import { live, type LiveTurn } from '../store/live'
import { progress } from '../store/progress'
import { sound } from '../sound'
import { cubeScene } from './scene'

export interface Task {
  /** A new key starts over */
  key: string
  /** State to begin with, seen yellow up. Without it the picture stays as it is. */
  start?: Cube
  /** Acceptable ways to do it, the taught one first */
  paths: Move[][]
  /** Possible ways the cube may be held. Default: yellow up, any side in front */
  holds?: readonly Hold[]
  /** Also finished when the goal of this kind of case is reached by other moves */
  goal?: Kind
  dim?: readonly number[]
  mark?: readonly number[]
  /** Show an arrow for the next move */
  arrow?: boolean
}

export interface Finish {
  ms: number
  /** From when the task appeared to the first turn */
  look: number
  slips: number
  turns: LiveTurn[]
  hold: Hold
}

export interface Performance {
  at: number
  moves: readonly Move[]
  /** Moves to take back, empty when all is well */
  undo: Move[]
  phase: 'ready' | 'going' | 'done'
  press(move: Move): void
  restart(): void
}

/** The side that was in front last time is the best guess for the next time */
let usual: Hold = YELLOW_UP

export function usePerform(task: Task, onDone: (finish: Finish) => void): Performance {
  const [round, setRound] = useState(0)
  const [state, setState] = useState<Pick<Performance, 'at' | 'moves' | 'undo' | 'phase'>>({
    at: 0, moves: task.paths[0], undo: [], phase: 'ready',
  })
  const current = useRef<Tracker | null>(null)
  const done = useRef(onDone)
  done.current = onDone
  const arrow = useRef(task.arrow)
  arrow.current = task.arrow

  const point = useCallback((tracker: Tracker) => {
    const next = tracker.slipped ? tracker.undo[0] : tracker.moves[tracker.at]
    const wanted = tracker.slipped || arrow.current
    cubeScene()?.hint(wanted && progress.getState().settings.arrows && next ? next : null)
  }, [])

  useEffect(() => {
    const scene = cubeScene()
    const holds = task.holds ?? spins(usual)
    const paths = new Paths(task.paths, holds)
    const start = task.start ?? scene?.state ?? solved()
    const appeared = performance.now()
    const turns: LiveTurn[] = []
    let displayed = [...paths.best.shown]
    let over = false

    current.current = paths.best
    if (task.start) scene?.show(apply(start, displayed))
    else displayed.forEach((m) => void scene?.turn(m, 260))
    scene?.focus(task.dim, task.mark)
    setState({ at: paths.best.at, moves: paths.best.moves, undo: [], phase: 'ready' })
    point(paths.best)

    const stop = live.onTurn((turn) => {
      if (over) return
      turns.push(turn)
      const outcome = paths.feed(turn.move)
      const best = paths.best
      current.current = best

      const shown = best.shown
      if (displayed.every((m, i) => shown[i] === m)) shown.slice(displayed.length).forEach((m) => void scene?.turn(m, 110))
      else scene?.show(apply(start, shown))
      displayed = [...shown]

      // Someone may know another algorithm for this case. Fine, as long as it gets there.
      over = best.done || (task.goal !== undefined && reached(task.goal, apply(start, shown)))
      if (outcome === 'slip') sound.slip()
      else if (!over && (outcome === 'step' || outcome === 'back')) sound.step()

      setState({ at: best.at, moves: best.moves, undo: over ? [] : best.undo, phase: over ? 'done' : 'going' })
      if (over) {
        sound.done()
        scene?.hint(null)
        if (!task.holds) usual = best.started
        done.current({
          ms: turn.time - turns[0].time,
          look: Math.max(0, turns[0].time - appeared),
          slips: paths.slips,
          turns,
          hold: best.hold,
        })
      } else point(best)
    })
    return () => {
      stop()
      scene?.hint(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a task is identified by its key
  }, [task.key, round, point])

  useEffect(() => {
    if (current.current && !current.current.done) point(current.current)
  }, [task.arrow, point])

  const press = useCallback((move: Move) => {
    if (move && current.current) for (const m of current.current.press(move)) live.turn(m)
  }, [])
  const restart = useCallback(() => setRound((r) => r + 1), [])

  return useMemo(() => ({ ...state, press, restart }), [state, press, restart])
}
