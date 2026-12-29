/** What every way of being guided has in common */
import { useEffect, useState } from 'react'
import { progress, type Settings } from '../store/progress'

/** Far off the path and hands resting: whatever happened, continue from the cube as it is now */
export function useReplan(off: number, paused: boolean, again: () => void): boolean {
  const lost = off > 3
  useEffect(() => {
    if (!lost || paused) return
    const timer = setTimeout(again, 3500)
    return () => clearTimeout(timer)
  }, [lost, off, paused, again])
  return lost
}

/** Opens the choice of method in the middle of a solve. Another method means another plan. */
export function useMethodSwitch(again: () => void): [open: boolean, toggle: () => void] {
  const [before, setBefore] = useState<Settings | null>(null)
  const toggle = () => {
    const { settings } = progress.getState()
    if (!before) setBefore(settings)
    else if (before !== settings) again()
    else setBefore(null)
  }
  return [before !== null, toggle]
}
