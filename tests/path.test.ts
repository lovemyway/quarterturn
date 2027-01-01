import { describe, expect, it } from 'vitest'
import { STEPS } from '../src/cube/steps'
import { lessonById, LESSONS } from '../src/data/lessons'
import { alone, nextOn, pathOf, share, skipKey, UNAIDED, type Known } from '../src/data/path'
import { STEP } from '../src/data/steps'

const NOBODY: Known = { lessons: {}, steps: {}, solves: [] }
const KEY: Record<string, string> = { 'story-plan': 'plan' }

/** Does the thing that is next, the way the app would write it down */
function does(known: Known): Known {
  const { id, stop } = nextOn(pathOf(known))!
  if (stop.route.startsWith('step-')) {
    const step = stop.route.slice(5)
    return { ...known, steps: { ...known.steps, [step]: { done: 1, need: 0, at: 1, alone: (known.steps[step]?.alone ?? 0) + 1 } } }
  }
  if (stop.route === 'timer') return { ...known, solves: [{}] }
  const key = id === 'alone' ? 'alone' : KEY[stop.route] ?? stop.route.replace('lesson-', '')
  return { ...known, lessons: { ...known.lessons, [key]: 1 } }
}

/** From nothing to the end, always doing what is next */
function walk() {
  const all: string[] = []
  let known = NOBODY
  for (let spot = nextOn(pathOf(known)); spot && all.length < 200; spot = nextOn(pathOf(known))) {
    all.push(spot.stop.route)
    known = does(known)
  }
  return { all, known }
}

describe('the path', () => {
  it('begins with how a solve works, and a solve where every move is shown', () => {
    // when
    const first = nextOn(pathOf(NOBODY))!
    // then
    expect(first.stop.route).toBe('story-plan')
    expect(walk().all.slice(0, 6)).toEqual(['story-plan', 'lesson-pieces', 'lesson-right-top', 'lesson-four-more', 'lesson-doubles', 'guided'])
  })

  it('leads through every step in the order of a solve: watch, learn, three times without help', () => {
    // when
    const { all } = walk()
    // then
    const steps = STEPS.flatMap((id) => [`story-${id}`, `lesson-${STEP[id].lesson}`, ...Array.from({ length: UNAIDED }, () => `step-${id}`)])
    expect(all.slice(6, 6 + steps.length)).toEqual(steps)
    expect(all.slice(6 + steps.length, 6 + steps.length + 2)).toEqual(['own', 'own'])
  })

  it('has every lesson in it, ends, and is then complete', () => {
    // when
    const { all, known } = walk()
    // then
    for (const { id } of LESSONS) expect(all, id).toContain(`lesson-${id}`)
    expect(all.length).toBeLessThan(100)
    expect(pathOf(known).map(share)).toEqual([1, 1, 1, 1])
    for (const { groups } of pathOf(NOBODY)) for (const { stops } of groups) for (const { route } of stops) if (route.startsWith('lesson-')) expect(lessonById.has(route.slice(7)), route).toBe(true)
  })

  it('does not send anyone back to watch what they can do', () => {
    // given
    const steps = { daisy: { done: 4, need: 0, alone: 3, at: 1 } }
    const letters = Object.fromEntries(['plan', 'pieces', 'right-top', 'four-more', 'doubles', 'guided'].map((id) => [id, 1]))
    // then
    expect(nextOn(pathOf({ ...NOBODY, lessons: letters, steps }))!.stop.route).toBe('story-cross')
    expect(nextOn(pathOf({ ...NOBODY, lessons: { alone: 1 } }))!.stop.route).toBe('timer')
  })

  it('goes on after something was passed over, without calling it done', () => {
    // given
    const { id, stop } = nextOn(pathOf(NOBODY))!
    // when
    const path = pathOf({ ...NOBODY, lessons: { [skipKey(id, stop)]: 1 } })
    // then
    expect(nextOn(path)!.stop.route).toBe('lesson-pieces')
    expect(path[0].groups[0].stops[0].done).toBe(false)
    expect(share(path[0])).toBe(0)
  })

  it('reads older records, which did not count the times without help', () => {
    // then
    expect(alone(undefined)).toBe(0)
    expect(alone({ done: 5, need: 0.1, at: 1 })).toBe(5)
    expect(alone({ done: 5, need: 1.4, at: 1 })).toBe(0)
  })
})
