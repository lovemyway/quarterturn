import { Check, ChevronRight } from 'lucide-react'
import { LESSONS, UNITS } from '../data/lessons'
import { useProgress } from '../store/progress'
import { go } from '../route'
import { Page, plural } from '../view/ui'
import { TodayCard } from './Today'
import { CubeView } from '../view/CubeView'
import { useHands } from '../view/hands'
import { Fingers, useSwipeTip } from '../view/Pad'

export function Learn() {
  const done = useProgress((s) => s.lessons)
  const due = useProgress((s) => Object.values(s.cards).filter((c) => c.reps > 0 && c.due <= Date.now()).length)
  const next = LESSONS.find((l) => !done[l.id])
  const started = Object.keys(done).length > 0

  // Your own cube, live, on the first screen. Without one there is something to play with.
  const hands = useHands()
  const tip = useSwipeTip()

  return (
    <Page title="Quarterturn">
      <section className="hero">
        <div className="hero-cube"><CubeView gyro /><Fingers onPress={hands.press} onSpin={hands.spin} />{tip && <p>Swipe a layer to turn it</p>}</div>
        <div>
          <h2>{next ? next.title : 'The course is done'}</h2>
          <p>{next ? next.about : 'Keep your algorithms fresh and time your solves.'}</p>
          <div className="row">
            {next && (
              <button type="button" className="primary" onClick={() => go(`lesson-${next.id}`)}>
                {started ? 'Continue' : 'Start here'}
              </button>
            )}
            {due > 0 && (
              <button type="button" className={next ? 'second' : 'primary'} onClick={() => go('review')}>
                Review {plural(due, 'case')}
              </button>
            )}
            {!next && due === 0 && <button type="button" className="primary" onClick={() => go('timer')}>Time a solve</button>}
          </div>
        </div>
      </section>
      {(started || due > 0) && <TodayCard />}
      {UNITS.map((unit) => (
        <section className="unit" key={unit.id}>
          <h2>{unit.title}</h2>
          <p>{unit.about}</p>
          <ol>
            {unit.lessons.map((l) => (
              <li key={l.id}>
                <button type="button" data-done={!!done[l.id] || undefined} data-next={l === next || undefined} onClick={() => go(`lesson-${l.id}`)}>
                  <i aria-hidden>{done[l.id] ? <Check /> : null}</i>
                  <span><b>{l.title}</b>{l.about}</span>
                  <ChevronRight aria-hidden />
                </button>
              </li>
            ))}
          </ol>
          {unit.id === 'first' && (
            <button type="button" className="wide second" onClick={() => go('guided')}>Guided solve with your own cube</button>
          )}
        </section>
      ))}
    </Page>
  )
}
