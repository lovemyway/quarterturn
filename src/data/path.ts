/**
 * The way from the first look to solving alone, and on. One thing at a time, in this order.
 * Everything else in the app is for those who want more of one thing.
 */
import { STEPS, type StepId } from '../cube/steps'
import type { StepRecord } from '../store/progress'
import { LESSONS } from './lessons'
import { STEP } from './steps'

export interface Known {
  lessons: Record<string, number>
  steps: Record<string, StepRecord>
  solves: readonly unknown[]
  /** Steps whose goal has been explained in a guided solve */
  met?: Record<string, true>
}

/** One thing to do */
export interface Stop {
  route: string
  /** On its own, as in “Next: …” */
  title: string
  what: string
  action: string
  done: boolean
  /** Passed over for now. It stays open, but the path goes on. */
  skipped?: boolean
  /** How far it is, when it takes more than once */
  count?: [number, number]
}

/** One line of the path: a single thing, or a step that is watched, learned and practised */
export interface Group {
  id: string
  name: string
  about: string
  step?: StepId
  stops: Stop[]
}

export interface Stage {
  /** For the line at the top */
  short: string
  name: string
  /** What you can do when it is over */
  promise: string
  groups: Group[]
}

/** So often without help, and a step is yours */
export const UNAIDED = 3

export const alone = (r: StepRecord | undefined): number => (r ? r.alone ?? (r.need < 0.3 ? r.done : 0) : 0)

const NUMBER = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']
export const inWords = (n: number) => NUMBER[n] ?? String(n)

/** The key a stop is passed over with. The two solves share a screen, so the group says which. */
export const skipKey = (group: string, stop: Stop) => `skip-${group}-${stop.route}`

export function pathOf({ lessons, steps, solves, met }: Known): Stage[] {
  // Whoever has solved it alone does not have to prove the rest
  const able = !!lessons.alone
  const single = (stop: Omit<Stop, 'done'>, done: boolean): Group => ({
    id: stop.route, name: stop.title, about: stop.what, stops: [{ ...stop, done }],
  })
  const lesson = (id: string, skip = false): Group => {
    const { title, about } = LESSONS.find((l) => l.id === id)!
    return single({ route: `lesson-${id}`, title, what: about, action: 'Start' }, skip || !!lessons[id])
  }
  const step = (id: StepId): Group => {
    const { name, goal, lesson } = STEP[id]
    const times = Math.min(UNAIDED, alone(steps[id]))
    const practised = able || times >= UNAIDED
    const learned = practised || !!lessons[lesson]
    return {
      id, name, about: goal, step: id,
      stops: [
        { route: `story-${id}`, title: `Watch “${name}”`, what: `${goal} First see what that looks like.`, action: 'Watch', done: learned || !!lessons[`story-${id}`] },
        { route: `lesson-${lesson}`, title: `Learn “${name}”`, what: 'The moves for it, one at a time, on your cube.', action: 'Learn', done: learned },
        {
          route: `step-${id}`, title: `Practise “${name}”`, action: 'Practise', done: practised, count: [times, UNAIDED],
          what: `Do only this step, again and again. ${times === 0 ? `After ${inWords(UNAIDED)} times without help it is yours.` : `Without help so far: ${times} of ${UNAIDED} times.`}`,
        },
      ],
    }
  }

  const path: Stage[] = [
    {
      short: 'See it',
      name: 'See how it works',
      promise: 'You know the letters, and have solved the cube once while the app showed every move.',
      groups: [
        single({ route: 'story-plan', title: 'How a solve works', what: 'The goal and the plan in moving pictures. Nothing to learn yet, just watch.', action: 'Watch' }, able || !!lessons.plan),
        ...['pieces', 'right-top', 'four-more', 'doubles'].map((id) => lesson(id, able)),
        single({ route: 'guided', title: 'Your first solve', what: 'The app shows every move and you follow. You do not have to remember anything.', action: 'Start' }, able || !!lessons.guided || !!lessons.own || !!met?.twist),
      ],
    },
    {
      short: 'Learn it',
      name: 'Learn the eight steps',
      promise: 'You can do every step of a solve without help. Each one is watched, learned and practised before the next.',
      groups: STEPS.map(step),
    },
    {
      short: 'Solve it',
      name: 'Solve it yourself',
      promise: 'You solve a mixed cube and nobody tells you how.',
      groups: [
        single({ route: 'own', title: 'A solve with hints', what: 'You decide what to do. When you are stuck, ask.', action: 'Start' }, able || !!lessons.own),
        { ...single({ route: 'own', title: 'A solve without hints', what: 'The same, and this time you do not ask.', action: 'Start' }, able), id: 'alone' },
      ],
    },
    {
      short: 'Faster',
      name: 'Get faster',
      promise: 'Fewer turns and better times. Leave this until solving is easy.',
      groups: [
        single({ route: 'timer', title: 'Your first time', what: 'Solve against the clock and see where the time goes.', action: 'Start' }, solves.length > 0),
        ...['more-letters', 'reading-test', 'pairs', 'two-look-oll', 'two-look-pll'].map((id) => lesson(id)),
      ],
    },
  ]
  for (const { groups } of path) for (const { id, stops } of groups) for (const stop of stops) stop.skipped = !stop.done && !!lessons[skipKey(id, stop)]
  return path
}

/** How much of a stage is done, 0 to 1 */
export function share({ groups }: Stage): number {
  const stops = groups.flatMap((g) => g.stops)
  return stops.filter((s) => s.done).length / stops.length
}

export interface Spot {
  /** 0 to 3 */
  stage: number
  /** Within the stage */
  group: number
  /** Its id */
  id: string
  stop: Stop
}

/** The first thing that is neither done nor passed over */
export function nextOn(path: Stage[]): Spot | null {
  for (const [stage, { groups }] of path.entries()) {
    for (const [group, { id, stops }] of groups.entries()) {
      const stop = stops.find((s) => !s.done && !s.skipped)
      if (stop) return { stage, group, id, stop }
    }
  }
  return null
}
