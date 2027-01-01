/** Everything the app remembers. Kept in this browser only. */
import { createStore, useStore } from 'zustand'
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware'
import { fresh, review, type Card, type Result } from '../cube/schedule'
import type { Split } from '../cube/splits'
import { alone } from '../data/path'

export interface Solve {
  id: string
  /** Time stamp */
  at: number
  ms: number
  /** Colours before the first turn, and every turn as "R:0 U:140 …". Absent for hand-timed solves. */
  start?: string
  turns?: string
  splits?: Split[]
  scramble: string
}

export interface Reading {
  right: number
  wrong: number
  /** Running average of the time to react */
  ms: number
}

export interface Day {
  turns: number
  reps: number
}

/** How one step of the beginner's way is going */
export interface StepRecord {
  done: number
  /** Help it took lately: 0 none, 1 what to look for, 2 the moves. A running average. */
  need: number
  /** Times without any help. Missing in older records. */
  alone?: number
  at: number
}

/** The ten minutes of one day: what they consist of, and how much of it is done */
export interface Daily {
  day: string
  plan: string[]
  done: number
}

export type Colours = 'night' | 'day' | 'lilac'

export interface Settings {
  colours: Colours
  sound: boolean
  /** Says the next move, in words to follow with the hands or by its letter */
  voice: 'off' | 'words' | 'letters'
  /** Has turned a layer of the picture with a finger, so nobody has to explain it any more */
  swiped: boolean
  /** Milliseconds per quarter turn when the app shows a move */
  tempo: number
  arrows: boolean
  gyro: boolean
  /** What the coach may use: the beginner steps, what you remember, the sets below, or a computer's answer */
  method: 'beginner' | 'known' | 'sets' | 'shortest'
  sets: string[]
  /** Solve the cross without the daisy */
  direct: boolean
  /** The coach hides moves you remember until you ask */
  blind: boolean
}

interface Data {
  cards: Record<string, Card>
  lessons: Record<string, number>
  reading: Record<string, Reading>
  days: Record<string, Day>
  solves: Solve[]
  steps: Record<string, StepRecord>
  /** Steps whose goal has been explained in a solve */
  met: Record<string, true>
  daily: Daily | null
  memory: number
  /** Turns the crosses in the cross drill need */
  cross: number
  settings: Settings
}

interface Actions {
  record(id: string, result: Result): void
  start(id: string): void
  choose(id: string, alg: number): void
  forget(id: string): void
  finishLesson(id: string): void
  read(move: string, right: boolean, ms: number): void
  remember(length: number): void
  level(cross: number): void
  step(id: string, help: number): void
  meet(id: string): void
  schedule(daily: Daily): void
  addSolve(solve: Solve): void
  removeSolve(id: string): void
  set(settings: Partial<Settings>): void
  countTurn(): void
  load(text: string): boolean
}

const EMPTY: Data = {
  cards: {}, lessons: {}, reading: {}, days: {}, solves: [], steps: {}, met: {}, daily: null, memory: 3, cross: 2,
  settings: {
    colours: 'night', sound: true, voice: 'off', swiped: false, tempo: 800, arrows: true, gyro: true,
    method: 'beginner', sets: ['f2l', 'oll2', 'pll2'], direct: false, blind: true,
  },
}

export const today = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

/** Storage can be missing, full or forbidden. Practice goes on without it. */
const memory = new Map<string, string>()
const safe: StateStorage = {
  getItem(key) {
    try {
      return localStorage.getItem(key)
    } catch {
      return memory.get(key) ?? null
    }
  },
  setItem(key, value) {
    memory.set(key, value)
    try {
      localStorage.setItem(key, value)
    } catch {
      /* kept in memory until the page closes */
    }
  },
  removeItem(key) {
    memory.delete(key)
    try {
      localStorage.removeItem(key)
    } catch {
      /* nothing to remove */
    }
  },
}

/** Turns come in quickly; write them down once things calm down */
let pendingTurns = 0
let timer: ReturnType<typeof setTimeout> | undefined

const data = ({ cards, lessons, reading, days, solves, steps, met, daily, memory: length, cross, settings }: Data): Data => ({
  cards, lessons, reading, days, solves, steps, met, daily, memory: length, cross, settings,
})

export const progress = createStore<Data & Actions>()(
  persist<Data & Actions, [], [], Data>(
    (set, get) => {
      const day = (add: Partial<Day>) => {
        const key = today()
        const now = get().days[key] ?? { turns: 0, reps: 0 }
        return { days: { ...get().days, [key]: { turns: now.turns + (add.turns ?? 0), reps: now.reps + (add.reps ?? 0) } } }
      }
      const card = (id: string, change: (card: Card) => Card) => ({ cards: { ...get().cards, [id]: change(get().cards[id] ?? fresh()) } })
      return {
        ...EMPTY,
        record: (id, result) => set({ ...card(id, (c) => review(c, result)), ...day({ reps: 1 }) }),
        start: (id) => set(card(id, (c) => c)),
        choose: (id, alg) => set(card(id, (c) => (c.alg === alg ? c : { ...fresh(alg) }))),
        forget: (id) => {
          const { [id]: _, ...cards } = get().cards
          set({ cards })
        },
        finishLesson: (id) => set({ lessons: { ...get().lessons, [id]: Date.now() } }),
        read: (move, right, ms) => {
          const r = get().reading[move] ?? { right: 0, wrong: 0, ms }
          set({
            reading: {
              ...get().reading,
              [move]: { right: r.right + (right ? 1 : 0), wrong: r.wrong + (right ? 0 : 1), ms: right ? r.ms * 0.8 + ms * 0.2 : r.ms },
            },
            ...day({ reps: 1 }),
          })
        },
        remember: (length) => set({ memory: length }),
        level: (cross) => set({ cross, ...day({ reps: 1 }) }),
        step: (id, help) => {
          const old = get().steps[id]
          const need = old ? old.need * 0.6 + help * 0.4 : help
          set({ steps: { ...get().steps, [id]: { done: (old?.done ?? 0) + 1, need, alone: alone(old) + (help === 0 ? 1 : 0), at: Date.now() } }, ...day({ reps: 1 }) })
        },
        meet: (id) => set({ met: { ...get().met, [id]: true } }),
        schedule: (daily) => set({ daily }),
        addSolve: (solve) => set({ solves: [...get().solves, solve].slice(-500) }),
        removeSolve: (id) => set({ solves: get().solves.filter((s) => s.id !== id) }),
        set: (settings) => set({ settings: { ...get().settings, ...settings } }),
        countTurn: () => {
          pendingTurns++
          clearTimeout(timer)
          timer = setTimeout(() => {
            set(day({ turns: pendingTurns }))
            pendingTurns = 0
          }, 1500)
        },
        load: (text) => {
          try {
            const saved = JSON.parse(text) as Partial<Data> & { app?: string }
            if (saved.app !== 'quarterturn' || typeof saved.cards !== 'object') return false
            set({ ...EMPTY, ...data({ ...EMPTY, ...saved }), settings: { ...EMPTY.settings, ...saved.settings } })
            return true
          } catch {
            return false
          }
        },
      }
    },
    {
      name: 'quarterturn',
      version: 1,
      storage: createJSONStorage(() => safe),
      partialize: data,
      merge: (saved, now) => {
        const old = (saved ?? {}) as Partial<Data>
        return { ...now, ...old, settings: { ...now.settings, ...old.settings } }
      },
    },
  ),
)

export const useProgress = <T,>(select: (state: Data & Actions) => T): T => useStore(progress, select)

export const backup = () => JSON.stringify({ app: 'quarterturn', ...data(progress.getState()) })
