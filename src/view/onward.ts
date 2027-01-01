import { useMemo } from 'react'
import { nextOn, pathOf, type Spot, type Stage } from '../data/path'
import { useProgress } from '../store/progress'

/** Where you are on the path, and what comes next */
export function usePath(): { path: Stage[]; spot: Spot | null } {
  const lessons = useProgress((s) => s.lessons)
  const steps = useProgress((s) => s.steps)
  const solves = useProgress((s) => s.solves)
  const met = useProgress((s) => s.met)
  return useMemo(() => {
    const path = pathOf({ lessons, steps, solves, met })
    return { path, spot: nextOn(path) }
  }, [lessons, steps, solves, met])
}
