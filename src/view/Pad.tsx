import { useEffect } from 'react'
import type { Move } from '../cube/moves'
import { useLink } from '../bluetooth/link'
import { pretty } from '../data/words'

const ROWS: Move[][] = [
  ['U', 'R', 'F', 'L', 'D', 'B'],
  ["U'", "R'", "F'", "L'", "D'", "B'"],
]
const MORE: Move[] = ['r', "r'", 'M', "M'", 'f', "f'"]

/** Buttons that stand in for a cube. Gone as soon as a real one is connected. */
export function Pad({ onPress, more = false }: { onPress: (move: Move) => void; more?: boolean }) {
  const linked = useLink((s) => s.status === 'on')

  useEffect(() => {
    if (linked) return
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input, textarea')) return
      const letter = e.key.toUpperCase()
      if (!/^[URFDLBM]$/.test(letter)) return
      onPress(e.shiftKey ? `${letter}'` : letter)
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [linked, onPress])

  if (linked) return null
  return (
    <div className="pad" aria-label="On-screen cube controls">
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
