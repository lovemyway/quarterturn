import { describe, expect, it } from 'vitest'
import { fresh } from '../src/cube/schedule'
import { rotateHold, YELLOW_UP } from '../src/cube/hold'
import { STEPS } from '../src/cube/steps'
import { LESSONS, lessonById } from '../src/data/lessons'
import { STEP } from '../src/data/steps'
import { makePlan, partOf, stepsToRepeat } from '../src/store/daily'
import { wording } from '../src/voice'

const DAY = '2026-12-30'
const lessons = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, 1]))
const taught = lessons(STEPS.map((id) => STEP[id].lesson))
const nothing = { cards: {}, lessons: {}, reading: {}, steps: {} }

describe('ten minutes for today', () => {
  it('teaches first: the next lesson, and a guided solve', () => {
    // when
    const { plan } = makePlan({ ...nothing, lessons: lessons(['pieces']) }, DAY)
    // then
    expect(plan).toEqual(['turn-it', 'lesson-right-top', 'guided'])
  })

  it('repeats a step that was taught, and leaves the solving to you once all of them were', () => {
    // when
    const early = makePlan({ ...nothing, lessons: lessons(['pieces', 'daisy']) }, DAY)
    const later = makePlan({ ...nothing, lessons: taught }, DAY)
    // then
    expect(early.plan).toEqual(['turn-it', 'step-daisy', 'lesson-right-top', 'guided'])
    expect(later.plan).toHaveLength(3)
    expect(later.plan.at(-1)).toBe('own')
  })

  it('starts with reviews when some are due', () => {
    // given
    const cards = { 'lbl-corner': { ...fresh(), reps: 2, due: 5 }, 'pll-t': { ...fresh(), reps: 2, due: 50 }, gone: { ...fresh(), reps: 1, due: 0 } }
    // then
    expect(makePlan({ ...nothing, cards }, DAY, 10).plan[0]).toBe('review')
    expect(makePlan({ ...nothing, cards }, DAY, 4).plan[0]).toBe('turn-it')
  })

  it('picks the step that needed most help, then the one that waited longest', () => {
    // given
    const steps = {
      corners: { done: 3, need: 0, at: 100 },
      middle: { done: 1, need: 2, at: 300 },
      twist: { done: 5, need: 0.1, at: 50 },
    }
    // then
    expect(stepsToRepeat({ lessons: {}, steps })).toEqual(['middle', 'twist', 'corners'])
  })

  it('has a name for every part, and a lesson for every step', () => {
    for (const id of [...STEPS.map((s) => `step-${s}`), ...LESSONS.map((l) => `lesson-${l.id}`), 'review', 'turn-it', 'read-line', 'own', 'guided']) {
      expect(partOf(id).name, id).not.toBe('A lesson')
    }
    for (const id of STEPS) expect(lessonById.has(STEP[id].lesson), id).toBe(true)
  })
})

describe('read aloud', () => {
  const line = { move: 'R', spin: [], to: null, back: false, half: false }

  it('says words or letters', () => {
    // then
    expect(wording(line, 'words')).toBe('Right side up')
    expect(['R', "U'", 'F2', 'r', 'M2', "y'"].map((move) => wording({ ...line, move }, 'letters')))
      .toEqual(['R', 'U prime', 'F two', 'small R', 'M two', 'Y prime'])
  })

  it('names the colour that comes to the front, a wrong turn, and the second half', () => {
    // then
    expect(wording({ ...line, spin: ['y'], to: rotateHold(YELLOW_UP, 'y') }, 'letters')).toBe('Whole cube: orange side to the front')
    expect(wording({ ...line, move: "R'", back: true }, 'words')).toBe('Back: Right side down')
    expect(wording({ ...line, move: 'U', half: true }, 'words')).toBe('Once more')
  })
})
