import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { useLink } from '../bluetooth/link'
import { holdAfter, type Hold } from '../cube/hold'
import { invert, type Move } from '../cube/moves'
import { leave } from '../route'
import { CubeView } from './CubeView'
import { ui } from '../store/ui'

export function CubeButton({ short = false }: { short?: boolean }) {
  const { status, battery } = useLink()
  const text = {
    off: short ? 'Connect' : 'Connect cube', searching: 'Looking…', connecting: 'Connecting…', lost: 'Reconnecting…',
    on: battery === null ? 'Cube on' : short ? `${battery}%` : `Cube ${battery}%`,
  }[status]
  return (
    <button type="button" className="cube-button" data-status={status} aria-label={status === 'on' ? `Cube ${battery ?? ''}%` : undefined} onClick={() => ui.setState({ sheet: true })}>
      <i aria-hidden />
      {text}
    </button>
  )
}

interface SessionProps {
  title: string
  /** 0 to 1 */
  progress?: number
  /** Progress in parts, instead */
  parts?: ReactNode
  back: string
  over?: ReactNode
  gyro?: boolean
  children: ReactNode
}

/** Full-screen practice: cube on top, instructions within reach of the thumb */
export function Session({ title, progress, parts, back, over, gyro, children }: SessionProps) {
  return (
    <main className="session">
      <header>
        <button type="button" className="icon" aria-label="Close" onClick={() => leave(back)}><X /></button>
        <h1>{title}</h1>
        <CubeButton short />
        {progress !== undefined && (
          <div className="meter" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-label="Progress">
            <i style={{ transform: `scaleX(${progress})` }} />
          </div>
        )}
        {parts}
      </header>
      <section className="stage">
        <CubeView gyro={gyro} />
        {over}
      </section>
      <section className="panel">{children}</section>
    </main>
  )
}

export function Page({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <main className="page">
      <header className="top">
        <h1>{title}</h1>
        <CubeButton />
      </header>
      {aside}
      {children}
    </main>
  )
}

const FACE: Record<string, string> = { U: 'white', R: 'red', F: 'green', D: 'yellow', L: 'orange', B: 'blue' }
export const holdText = (hold: readonly string[]) => `${cap(FACE[hold[0]])} on top, ${FACE[hold[2]]} in front`
/** A whole-cube turn, told by the colours that end up on top and in front */
export function spinText(spin: readonly Move[], after: Hold) {
  const before = holdAfter(after, invert([...spin]))
  return after[0] === before[0] ? `Whole cube: ${FACE[after[2]]} side to the front` : `Whole cube: ${FACE[after[0]]} on top, ${FACE[after[2]]} in front`
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
