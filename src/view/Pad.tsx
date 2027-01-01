import { useEffect } from 'react'
import type { Move } from '../cube/moves'
import { useLink } from '../bluetooth/link'
import { progress, useProgress } from '../store/progress'
import { pretty } from '../data/words'
import { cubeScene } from './scene'

const ROWS: Move[][] = [
  ['U', 'R', 'F', 'L', 'D', 'B'],
  ["U'", "R'", "F'", "L'", "D'", "B'"],
]
const MORE: Move[] = ['r', "r'", 'M', "M'", 'f', "f'"]

interface Props {
  onPress(move: Move): void
  /** Slices and small letters are needed here */
  more?: boolean
  /** There is a real cube, though it is not connected: no letters, just the picture */
  bare?: boolean
  /** The whole cube may be turned around as well. The picture has done it already. */
  onSpin?(move: Move): void
}

/** Puts the picture into the hands of whoever has no cube connected */
export function Fingers({ onPress, more = false, onSpin }: Props) {
  const linked = useLink((s) => s.status === 'on')
  useEffect(() => {
    const scene = cubeScene()
    if (linked || !scene) return
    const touch = {
      turn: (move: Move) => {
        if (!progress.getState().settings.swiped) progress.getState().set({ swiped: true })
        onPress(move)
      },
      spin: onSpin,
      slices: more || onSpin !== undefined,
    }
    scene.touch = touch
    return () => {
      // The next screen may have put its hands on it already
      if (scene.touch === touch) scene.touch = null
    }
  }, [linked, onPress, onSpin, more])
  return null
}

/** What stands in for a cube: letters to press, and a picture to put your fingers on. Gone as soon as a real one is connected. */
export function Pad({ onPress, more = false, bare = false, onSpin }: Props) {
  const linked = useLink((s) => s.status === 'on')

  useEffect(() => {
    if (linked) return
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input, textarea')) return
      const letter = e.key.toUpperCase()
      if (!/^[URFDLBM]$/.test(letter) && !(onSpin && letter === 'Y')) return
      const name = letter === 'Y' ? 'y' : letter
      onPress(e.shiftKey ? `${name}'` : name)
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [linked, onPress, onSpin])

  if (linked) return null
  if (bare) return <Fingers onPress={onPress} more={more} onSpin={onSpin} />
  return (
    <div className="pad" aria-label="On-screen cube controls">
      <Fingers onPress={onPress} more={more} onSpin={onSpin} />
      {[...ROWS, ...(more ? [MORE] : [])].map((row, i) => (
        <div key={i}>
          {row.map((m) => (
            <button key={m} type="button" onPointerDown={(e) => { e.preventDefault(); onPress(m) }}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPress(m) } }}>
              {pretty(m)}
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}

/** Said once, until the first layer has been turned with a finger */
export function useSwipeTip(): string | undefined {
  const linked = useLink((s) => s.status === 'on')
  const known = useProgress((s) => s.settings.swiped)
  return linked || known || !cubeScene() ? undefined : 'Swipe the layer on the cube, or tap here'
}
