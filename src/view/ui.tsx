import { Lightbulb, Volume2, VolumeX, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { useLink } from '../bluetooth/link'
import type { StepId } from '../cube/steps'
import { go, leave } from '../route'
import { CubeView } from './CubeView'
import { ui } from '../store/ui'
import { useProgress } from '../store/progress'
import { canSpeak, toggleVoice } from '../voice'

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

/** Next to the moves, because that is where it is missed */
function VoiceButton() {
  const on = useProgress((s) => s.settings.voice !== 'off')
  return (
    <button type="button" className="icon" aria-label="Read moves aloud" aria-pressed={on} onClick={toggleVoice}>
      {on ? <Volume2 /> : <VolumeX />}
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
  /** There are moves to follow, which can also be read aloud */
  talks?: boolean
  /** Instead of the cube */
  picture?: ReactNode
  children: ReactNode
}

/** Full-screen practice: cube on top, instructions within reach of the thumb */
export function Session({ title, progress, parts, back, over, gyro, talks, picture, children }: SessionProps) {
  return (
    <main className="session">
      <header>
        <button type="button" className="icon" aria-label="Close" onClick={() => leave(back)}><X /></button>
        <h1>{title}</h1>
        {talks && canSpeak && <VoiceButton />}
        <CubeButton short />
        {progress !== undefined && (
          <div className="meter" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-label="Progress">
            <i style={{ transform: `scaleX(${progress})` }} />
          </div>
        )}
        {parts}
      </header>
      <section className="stage">
        {picture ?? <CubeView gyro={gyro} />}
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

export { holdText, spinText } from '../data/colours'

export { plural } from './plural'

/** Moving pictures of what a step is for, one tap away wherever that step is done */
export const Explain = ({ id }: { id: StepId }) => (
  <button type="button" onClick={() => go(`story-${id}`)}><Lightbulb aria-hidden />Explain this step</button>
)
