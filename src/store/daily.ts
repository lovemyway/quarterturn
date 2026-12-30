/** About ten minutes of practice for one day: what is due, some letters, one step over and over, and a solve. */
import { BY_ID } from '../data/algs'
import { LESSONS } from '../data/lessons'
import { STEP } from '../data/steps'
import { isStep, STEPS, type StepId } from '../cube/steps'
import { plural } from '../view/plural'
import type { Card } from '../cube/schedule'
import type { Daily, Reading, StepRecord } from './progress'

interface Known {
  cards: Record<string, Card>
  lessons: Record<string, number>
  reading: Record<string, Reading>
  steps: Record<string, StepRecord>
}

export const REVIEWS = 6
export const LETTERS = 15
export const LINES = 3
export const REPEATS = 3

export const dueCases = (cards: Record<string, Card>, now: number) =>
  Object.keys(cards).filter((id) => BY_ID.has(id) && cards[id].reps > 0 && cards[id].due <= now)

/** Steps you have been taught, or have done anyway. What needs help comes first, then what was not touched for longest. */
export function stepsToRepeat({ lessons, steps }: Pick<Known, 'lessons' | 'steps'>): StepId[] {
  const met = STEPS.filter((id) => lessons[STEP[id].lesson] || steps[id])
  const need = (id: StepId) => Math.round((steps[id]?.need ?? 1) * 2)
  return met.sort((a, b) => need(b) - need(a) || (steps[a]?.at ?? 0) - (steps[b]?.at ?? 0))
}

export function makePlan(known: Known, day: string, now = Date.now()): Daily {
  const plan: string[] = []
  if (dueCases(known.cards, now).length > 0) plan.push('review')

  // Single letters until the quarter turns are quick, whole lines after that
  const quick = ['R', "R'", 'U', "U'", 'F', "F'", 'L', "L'"].every((m) => (known.reading[m]?.right ?? 0) >= 3 && known.reading[m].ms < 1600)
  plan.push(quick ? 'read-line' : 'turn-it')

  const lesson = LESSONS.find((l) => !known.lessons[l.id])
  const [step] = stepsToRepeat(known)
  if (step) plan.push(`step-${step}`)
  // Until every step has been taught, the next lesson is worth more than a solve alone
  const taught = STEPS.every((id) => known.lessons[STEP[id].lesson] || known.steps[id])
  if (!taught && lesson) plan.push(`lesson-${lesson.id}`)
  plan.push(taught ? 'own' : 'guided')
  return { day, plan, done: 0 }
}

export interface Part {
  name: string
  about: string
  /** Within a sentence */
  short: string
  minutes: number
}

export function partOf(id: string, due = 0): Part {
  if (id === 'review') return { name: 'Reviews', about: 'Cases you are about to forget', short: due > 0 ? plural(Math.min(due, REVIEWS), 'review') : 'reviews', minutes: 2 }
  if (id === 'turn-it') return { name: 'Letters', about: `Turn ${LETTERS} moves as you read them`, short: 'letters', minutes: 1 }
  if (id === 'read-line') return { name: 'Lines', about: `Read and turn ${LINES} random lines`, short: 'lines to read', minutes: 1 }
  if (id === 'own') return { name: 'A solve on your own', about: 'With hints whenever you want them', short: 'a solve on your own', minutes: 4 }
  if (id === 'guided') return { name: 'A guided solve', about: 'The coach shows every move', short: 'a guided solve', minutes: 5 }
  const key = id.slice(id.indexOf('-') + 1)
  if (id.startsWith('step-') && isStep(key)) {
    return { name: STEP[key].name, about: `The same step ${REPEATS} times, from other positions`, short: `“${STEP[key].name}” ${REPEATS} times`, minutes: 3 }
  }
  const lesson = LESSONS.find((l) => l.id === key)
  return { name: lesson?.title ?? 'A lesson', about: 'The next lesson', short: 'the next lesson', minutes: 3 }
}
