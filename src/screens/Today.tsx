/** Ten minutes a day of what you know already, without having to decide what to practise */
import { Check } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { YELLOW_UP } from '../cube/hold'
import { solved } from '../cube/moves'
import { isStep } from '../cube/steps'
import { useLink } from '../bluetooth/link'
import { go, leave } from '../route'
import { sound } from '../sound'
import { dueCases, LETTERS, LINES, makePlan, partOf, REPEATS, REVIEWS } from '../store/daily'
import { live } from '../store/live'
import { progress, today, useProgress, type Daily } from '../store/progress'
import { cubeScene } from '../view/scene'
import { Session } from '../view/ui'
import { Guided } from './Guided'
import { ReadLine, TurnIt } from './Notation'
import { Own } from './Own'
import { StepDrill } from './StepDrill'
import { Review } from './Trainer'

/** The plan stays the same for the whole day, also after a reload */
function useDaily(): Daily {
  const saved = useProgress((s) => s.daily)
  const day = today()
  // Older plans had lessons in them, which are on the path now
  return useMemo(() => (saved?.day === day && !saved.plan.some((id) => id.startsWith('lesson-')) ? saved : makePlan(progress.getState(), day)), [saved, day])
}

const minutes = (plan: string[]) => plan.reduce((n, id) => n + partOf(id).minutes, 0)
const list = (words: string[]) => (words.length < 2 ? words.join() : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`)

export function TodayCard() {
  const daily = useDaily()
  const due = useProgress((s) => dueCases(s.cards, Date.now()).length)
  const left = daily.plan.slice(daily.done)
  const text = list(left.map((id) => partOf(id, due).short))
  return (
    <section className="today">
      <h2>{left.length === 0 ? 'Repeated for today' : 'Repeat what you know'}</h2>
      <p>{left.length === 0 ? 'See you tomorrow, or go another round.' : `About ${minutes(left)} minutes a day keep it in your fingers: ${text}.`}</p>
      <button type="button" className="second" onClick={() => go('today')}>
        {left.length === 0 ? 'Another round' : daily.done > 0 ? 'Go on' : 'Start'}
      </button>
    </section>
  )
}

export function Today() {
  const daily = useDaily()
  const [running, setRunning] = useState(false)
  const id = daily.plan[daily.done]
  const next = useCallback(() => {
    progress.getState().schedule({ ...daily, done: daily.done + 1 })
    setRunning(false)
  }, [daily])
  const start = useCallback(() => {
    // From here on it is the plan of this day
    progress.getState().schedule(daily)
    setRunning(true)
  }, [daily])

  if (running && id) return <Activity id={id} onEnd={next} />
  return <Overview daily={daily} onStart={start} />
}

function Activity({ id, onEnd }: { id: string; onEnd: () => void }): ReactNode {
  const key = id.slice(id.indexOf('-') + 1)
  if (id === 'review') return <Review limit={REVIEWS} onEnd={onEnd} />
  if (id === 'turn-it') return <TurnIt mode="do" limit={LETTERS} onEnd={onEnd} />
  if (id === 'read-line') return <ReadLine limit={LINES} onEnd={onEnd} />
  if (id === 'guided') return <Guided onEnd={onEnd} />
  if (id.startsWith('step-') && isStep(key)) return <StepDrill id={key} limit={REPEATS} onEnd={onEnd} />
  return <Own onEnd={onEnd} />
}

function Overview({ daily, onStart }: { daily: Daily; onStart: () => void }) {
  const linked = useLink((s) => s.status === 'on')
  const due = useProgress((s) => dueCases(s.cards, Date.now()).length)
  const { plan, done } = daily
  const over = done >= plan.length
  const again = useCallback(() => {
    progress.getState().schedule(makePlan(progress.getState(), today()))
  }, [])

  useEffect(() => {
    const scene = cubeScene()
    scene?.colours(YELLOW_UP)
    scene?.focus()
    scene?.show(solved())
    if (!over) return
    sound.done()
    void scene?.turn('y', 900)
  }, [over])
  useEffect(() => live.onCircle(() => !over && onStart()), [over, onStart])

  return (
    <Session title="Today" progress={plan.length ? done / plan.length : 1} back="learn">
      <div className="step">
        <h2>{over ? 'That is it for today' : done === 0 ? `About ${minutes(plan)} minutes` : `About ${minutes(plan.slice(done))} minutes left`}</h2>
        <ol className="parts">
          {plan.map((id, i) => {
            const part = partOf(id, due)
            return (
              <li key={i} data-state={i < done ? 'done' : i === done ? 'now' : undefined}>
                <i aria-hidden>{i < done && <Check />}</i>
                <span><b>{part.name}</b>{part.about}</span>
                <small>{i < done ? 'done' : `${part.minutes} min`}</small>
              </li>
            )
          })}
        </ol>
        <div className="foot">
          {over ? (
            <>
              <button type="button" className="primary" onClick={() => leave('learn')}>Done</button>
              <button type="button" className="second" onClick={again}>Another round</button>
            </>
          ) : (
            <button type="button" className="primary" onClick={onStart}>{done === 0 ? 'Start' : `Go on with “${partOf(plan[done]).name}”`}</button>
          )}
        </div>
        {linked && !over && <small className="center">or turn any face a full circle</small>}
      </div>
    </Session>
  )
}
