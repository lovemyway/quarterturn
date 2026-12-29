/** When to practise a case again. A small spaced-repetition scheduler graded by the cube, not by the learner. */
const DAY = 86_400_000

export interface Card {
  /** Time stamp of the next review */
  due: number
  /** Days between reviews; 0 while the case is still being learned */
  gap: number
  ease: number
  reps: number
  slips: number
  /** Milliseconds, most recent last */
  times: number[]
  best: number | null
  /** Which of the case's algorithms is in use */
  alg: number
  /** Was done from memory at least once. A slip later on does not take that away. */
  learned?: boolean
}

export interface Result {
  /** From first to last turn */
  ms: number
  slips: number
  /** Practice with the algorithm in sight. Never counts for or against you. */
  reading: boolean
  /** It should have come from memory, but the learner had to look */
  peeked: boolean
}

export const fresh = (alg = 0): Card => ({ due: 0, gap: 0, ease: 2.3, reps: 0, slips: 0, times: [], best: null, alg })

export const isLearned = (card: Card | undefined) => card !== undefined && (card.learned === true || card.gap >= 1)

export const median = (list: readonly number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0

export function review(card: Card, { ms, slips, reading, peeked }: Result, now = Date.now()): Card {
  const times = slips === 0 ? [...card.times, ms].slice(-20) : card.times
  const learned = isLearned(card) || (!reading && !peeked && slips === 0)
  const base = {
    ...card,
    ...(learned && { learned }),
    times,
    reps: card.reps + 1,
    slips: card.slips + slips,
    best: slips === 0 ? Math.min(card.best ?? Infinity, ms) : card.best,
  }
  if (reading) return card.gap === 0 ? { ...base, due: now } : base
  if (slips > 0 || peeked) {
    return { ...base, gap: 0, ease: Math.max(1.5, card.ease - 0.2), due: now + 60_000 }
  }
  // Repeating a case that is not due yet does not push it further away
  if (card.gap > 0 && now < card.due - DAY / 4) return base
  const quick = card.times.length >= 4 && ms < 0.8 * median(card.times)
  const ease = quick ? Math.min(3, card.ease + 0.1) : card.ease
  const gap = card.gap === 0 ? 1 : card.gap < 3 ? 3 : Math.round(card.gap * ease)
  return { ...base, ease, gap, due: now + gap * DAY }
}

/** 0 not started · 1 learning · 2 fresh in memory · 3 solid · 4 mastered */
export function level(card: Card | undefined): 0 | 1 | 2 | 3 | 4 {
  if (!card || card.reps === 0) return 0
  if (card.gap < 1) return 1
  if (card.gap < 7) return 2
  return card.gap < 21 ? 3 : 4
}

export const LEVELS = ['Not started', 'Learning', 'Remembered', 'Solid', 'Mastered'] as const
