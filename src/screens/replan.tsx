/** What every way of being guided has in common */
import { useEffect, useState } from 'react'
import type { Chapter } from '../cube/coach'
import { toView, YELLOW_UP } from '../cube/hold'
import { isSolved } from '../cube/moves'
import { live } from '../store/live'
import { progress, type Settings } from '../store/progress'
import { cubeScene } from '../view/scene'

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

/** Hands mix a real cube any way they like. It counts as mixed when they rest. */
export function useMixing(active: boolean, onMixed: () => void) {
  useEffect(() => {
    if (!active) return
    let timer: ReturnType<typeof setTimeout>
    const stop = live.onTurn(({ move }) => {
      void cubeScene()?.turn(toView(YELLOW_UP, move), 110)
      clearTimeout(timer)
      timer = setTimeout(() => !isSolved(live.cube) && onMixed(), 1500)
    })
    return () => {
      stop()
      clearTimeout(timer)
    }
  }, [active, onMixed])
}

export function Chapters({ list, at }: { list: Chapter[]; at: number }) {
  return (
    <ol className="stages" aria-label={`Part ${at + 1} of ${list.length}: ${list[at].name}`}>
      {list.map((c, i) => <li key={c.name} data-state={i < at ? 'past' : i === at ? 'now' : 'next'} title={c.name} />)}
    </ol>
  )
}
