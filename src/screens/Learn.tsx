import { Check, ChevronRight } from 'lucide-react'
import { STEPS } from '../cube/steps'
import { LESSONS, UNITS } from '../data/lessons'
import { STEP } from '../data/steps'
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
  // Before anything else: what all of this is for
  const plan = !done.plan

  // Your own cube, live, on the first screen. Without one there is something to play with.
  const hands = useHands()
  const tip = useSwipeTip()

  return (
    <Page title="Quarterturn">
      <section className="hero">
        <div className="hero-cube"><CubeView gyro /><Fingers onPress={hands.press} onSpin={hands.spin} />{tip && <p>Swipe a layer to turn it</p>}</div>
        <div>
          <h2>{plan ? 'How a solve works' : next ? next.title : 'The course is done'}</h2>
          <p>{plan ? 'The goal and the plan, in moving pictures. Nothing to learn yet, just watch.' : next ? next.about : 'Keep your algorithms fresh and time your solves.'}</p>
          <div className="row">
            {plan && <button type="button" className="primary" onClick={() => go('story-plan')}>Watch</button>}
            {next && (
              <button type="button" className={plan ? 'second' : 'primary'} onClick={() => go(`lesson-${next.id}`)}>
                {started ? 'Continue' : plan ? 'Skip to the lessons' : 'Start here'}
              </button>
            )}
            {due > 0 && !plan && (
              <button type="button" className={next ? 'second' : 'primary'} onClick={() => go('review')}>
                Review {plural(due, 'case')}
              </button>
            )}
            {!next && !plan && due === 0 && <button type="button" className="primary" onClick={() => go('timer')}>Time a solve</button>}
          </div>
        </div>
      </section>
      {(started || due > 0) && <TodayCard />}
      <section className="unit">
        <h2>Understand it</h2>
        <p>What every step is for and why its moves work, in moving pictures.</p>
        <ol>
          <li>
            <button type="button" data-done={!!done.plan || undefined} data-next={plan || undefined} onClick={() => go('story-plan')}>
              <i aria-hidden>{done.plan ? <Check /> : null}</i>
              <span><b>How a solve works</b>The goal, the plan and one whole solve</span>
              <ChevronRight aria-hidden />
            </button>
          </li>
        </ol>
        <div className="chips wrap">
          {STEPS.map((id) => <button key={id} type="button" onClick={() => go(`story-${id}`)}>{STEP[id].name}</button>)}
        </div>
      </section>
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
