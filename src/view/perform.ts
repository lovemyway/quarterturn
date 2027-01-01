/** Connects one task ("do these moves from this state") with the live cube, the picture and the sounds. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Kind } from '../data/algs'
import { reached } from '../cube/cases'
import { holdAfter, spins, YELLOW_UP, type Hold } from '../cube/hold'
import { apply, invert, isRotation, solved, type Cube, type Move } from '../cube/moves'
import { Paths, type Tracker } from '../cube/tracker'
import { live, type LiveTurn } from '../store/live'
import { progress, useProgress } from '../store/progress'
import { sound } from '../sound'
import { hush, instruct } from '../voice'
import { onGyro, tiltNow, useLink } from '../bluetooth/link'
import { cubeScene } from './scene'
import { TAPPED } from './hands'
import { hasSpun } from './tilt'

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
  /** Every move is made on a real cube as well, so the picture waits for it */
  own?: boolean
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
  /** What to do now: the way back after a slip, else what is left of the move at `at` */
  next: Move | undefined
  /** Turn the whole cube like this first. Empty once that has been noticed. */
  spin: Move[]
  /** How the cube on screen is held, when there is only one possibility */
  hold: Hold | null
  /** The same once `spin` has been done */
  to: Hold | null
  press(move: Move): void
  /** Done on a cube that is not connected: show it, and go on */
  confirm(): void
  restart(): void
  /** The picture was used for something else: show how far it is */
  redraw(): void
}

type Shown = Omit<Performance, 'press' | 'confirm' | 'restart' | 'redraw'>

/** The picture waits for the hands to turn the whole cube, but not for ever. Cubes that do not say how they are held get a short look. */
const WAIT = { feeling: 4500, blind: 1500 }

/** The side that was in front last time is the best guess for the next time */
let usual: Hold = YELLOW_UP

export function usePerform(task: Task, onDone: (finish: Finish) => void): Performance {
  const [round, setRound] = useState(0)
  const [state, setState] = useState<Shown>({
    at: 0, moves: task.paths[0], undo: [], phase: 'ready', next: task.paths[0][0], spin: [], hold: null, to: null,
  })
  const current = useRef<Tracker | null>(null)
  const done = useRef(onDone)
  done.current = onDone
  const arrow = useRef(task.arrow)
  arrow.current = task.arrow
  const own = useRef(task.own)
  own.current = task.own

  /** Only then the colours that come to the front can be named */
  const known = useRef(false)
  known.current = task.holds?.length === 1

  /** Moves of the tracker that are not in the picture yet, because the hands have to follow first */
  const behind = useRef<Move[]>([])

  const said = useRef('')
  const finished = useRef(false)
  const repaint = useRef(() => {})
  /** Turns the whole cube around, once that has been done by hand */
  const around = useRef<(() => void) | null>(null)

  const point = useCallback((tracker: Tracker) => {
    const next = behind.current[0] ?? tracker.next
    const wanted = tracker.slipped || arrow.current
    cubeScene()?.hint(wanted && progress.getState().settings.arrows && next ? next : null, tracker.slipped)

    // Aloud only what is there to be read, and only once
    if (!arrow.current || !next) return
    const line = { move: next, spin: behind.current, to: known.current ? tracker.hold : null, back: tracker.slipped, half: !tracker.slipped && next !== tracker.moves[tracker.at] && behind.current.length === 0 }
    const key = [tracker.at, next, tracker.undo.length, behind.current.length].join()
    if (key === said.current) return
    said.current = key
    instruct(line)
  }, [])

  useEffect(() => {
    const scene = cubeScene()
    const holds = task.holds ?? spins(usual)
    const paths = new Paths(task.paths, holds)
    const start = task.start ?? scene?.state ?? solved()
    const appeared = performance.now()
    const turns: LiveTurn[] = []
    let displayed: Move[] = []
    let over = false
    let unwatch = () => {}

    const snapshot = (best: Tracker): Shown => ({
      at: best.at, moves: best.moves, undo: over ? [] : best.undo, phase: over ? 'done' : turns.length ? 'going' : 'ready',
      next: best.next, spin: over ? [] : best.spin,
      hold: holds.length === 1 ? holdAfter(best.hold, invert(behind.current)) : null,
      to: holds.length === 1 ? best.hold : null,
    })

    /** Bring the picture up to date. Whole-cube turns that come next are asked for before they are shown. */
    const draw = (best: Tracker, ms: number) => {
      unwatch()
      const { shown, spin } = best
      const asks = spin.length > 0 && !over && arrow.current ? spin : []
      const now = shown.slice(0, shown.length - asks.length)
      if (displayed.every((m, i) => now[i] === m)) now.slice(displayed.length).forEach((m) => void scene?.turn(m, isRotation(m) ? 420 : ms))
      else scene?.show(apply(start, now))
      displayed = now
      behind.current = [...asks]
      if (asks.length > 0) unwatch = watch(best, asks)
    }

    const watch = (best: Tracker, spin: Move[]) => {
      if (useLink.getState().status !== 'on' && own.current) {
        around.current = () => {
          around.current = null
          spin.forEach((m) => void scene?.turn(m, 700))
          displayed = [...displayed, ...spin]
          behind.current = []
          sound.step()
          setState((old) => ({ ...old, spin: [], hold: old.to }))
          point(best)
        }
        return () => void (around.current = null)
      }
      if (useLink.getState().status !== 'on') {
        // The cube on screen turns around by itself. The words stay just long enough to be read.
        spin.forEach((m) => void scene?.turn(m, 900))
        displayed = [...displayed, ...spin]
        behind.current = []
        const timer = setTimeout(() => setState((old) => ({ ...old, spin: [] })), 1700)
        return () => clearTimeout(timer)
      }
      const before = tiltNow()
      const hold = holdAfter(best.hold, invert(spin))
      const follow = (noticed: boolean) => {
        stopWatching()
        spin.forEach((m) => void scene?.turn(m, noticed ? 320 : 640))
        displayed = [...displayed, ...spin]
        behind.current = []
        if (noticed) sound.step()
        setState((old) => ({ ...old, spin: noticed ? [] : old.spin, hold: old.to }))
        point(best)
      }
      const timer = setTimeout(() => follow(false), before ? WAIT.feeling : WAIT.blind)
      const deaf = before ? onGyro((tilt) => hasSpun(hold, spin, before, tilt) && follow(true)) : () => {}
      const stopWatching = () => {
        clearTimeout(timer)
        deaf()
      }
      return stopWatching
    }

    repaint.current = () => {
      scene?.clear()
      scene?.hint(null)
      scene?.show(apply(start, displayed))
      said.current = ''
      if (!over) point(paths.best)
    }
    current.current = paths.best
    finished.current = false
    said.current = ''
    if (task.start) scene?.show(start)
    scene?.focus(task.dim, task.mark)
    draw(paths.best, 260)
    setState(snapshot(paths.best))
    point(paths.best)

    const stop = live.onTurn((turn) => {
      if (over) return
      turns.push(turn)
      const outcome = paths.feed(turn.move)
      const best = paths.best
      current.current = best

      // Someone may know another algorithm for this case. Fine, as long as it gets there.
      over = finished.current = best.done || (task.goal !== undefined && reached(task.goal, apply(start, best.shown)))
      // A real cube has turned already. On screen it has to be seen first.
      draw(best, useLink.getState().status === 'on' ? 110 : TAPPED)
      if (outcome === 'slip') sound.slip()
      else if (!over && (outcome === 'step' || outcome === 'back')) sound.step()

      setState(snapshot(best))
      if (over) {
        hush()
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
      unwatch()
      hush()
      behind.current = []
      scene?.hint(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a task is identified by its key
  }, [task.key, round, point])

  const voice = useProgress((s) => s.settings.voice)
  useEffect(() => {
    // Switching the voice on is answered with the move that is due
    said.current = ''
    if (current.current && !current.current.done) point(current.current)
  }, [task.arrow, voice, point])

  const press = useCallback((move: Move) => {
    // What is done is done: the next task starts from there
    if (move && current.current && !finished.current) for (const m of current.current.press(move)) live.turn(m)
  }, [])
  const confirm = useCallback(() => {
    if (around.current) around.current()
    else if (current.current?.next) press(current.current.next)
  }, [press])
  const restart = useCallback(() => setRound((r) => r + 1), [])

  const redraw = useCallback(() => repaint.current(), [])

  return useMemo(() => ({ ...state, press, confirm, restart, redraw }), [state, press, confirm, restart, redraw])
}
