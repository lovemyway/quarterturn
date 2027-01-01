import { useMemo } from 'react'
import { BY_ID, SETS } from '../data/algs'
import { STEPS } from '../cube/steps'
import { useLink } from '../bluetooth/link'
import { STEP } from '../data/steps'
import { useProgress, type StepRecord } from '../store/progress'
import { ui, useUi } from '../store/ui'
import { usePath } from '../view/onward'
import { Page, plural } from '../view/ui'
import { go } from '../route'
import { Method } from './Method'
import { poolCases } from './Trainer'

const NOTATION = [
  ['turn-it', 'Turn what you read', 'A letter appears, you turn it'],
  ['name-it', 'Name what you see', 'The cube turns, you pick the letter'],
  ['undo-it', 'Undo the turn', 'See a move, do the opposite'],
  ['read-line', 'Read a line', 'Random lines that grow with you'],
  ['keep-it', 'Keep it in your head', 'Look, remember, then turn'],
] as const

const ALGS = [
  ['drill-recall', 'From memory', 'A case from a random side, no moves shown'],
  ['drill-read', 'Read and turn', 'The moves stay visible, build the flow'],
  ['drill-finish', 'Finish it', 'Starts in the middle, you end it'],
  ['which-alg', 'Which algorithm?', 'See the case, pick what solves it'],
] as const

export function Practice() {
  const cards = useProgress((s) => s.cards)
  const reading = useProgress((s) => s.reading)
  const steps = useProgress((s) => s.steps)
  const pool = useUi((s) => s.pool)
  const started = useMemo(() => Object.entries(cards).filter(([id, c]) => BY_ID.has(id) && c.reps > 0), [cards])
  const due = started.filter(([, c]) => c.due <= Date.now())
  const soon = started.map(([, c]) => c.due).filter((d) => d > Date.now()).sort((a, b) => a - b)[0]
  const shaky = Object.entries(reading).filter(([, r]) => r.wrong > 0 && r.wrong / (r.right + r.wrong) > 0.15).map(([m]) => m)
  const size = poolCases(pool).length

  // Until the eight steps are learned, the path is the better place to begin
  const { spot } = usePath()
  const early = due.length === 0 && spot !== null && spot.stage < 2

  const toggle = (id: string) => ui.setState({ pool: pool.includes(id) ? pool.filter((x) => x !== id) : [...pool, id] })

  return (
    <Page title="Practice">
      <section className="due" data-empty={due.length === 0 || undefined}>
        <div>
          <h2>{early ? 'More of one thing' : due.length > 0 ? `${plural(due.length, 'case')} to review` : 'Nothing to review'}</h2>
          <p>
            {early ? 'Your path opens each of these at the right moment. Come here when you want to repeat one.'
              : due.length > 0 ? 'Do these first. They are the ones you are about to forget.'
              : soon ? `The next one is due ${when(soon)}.` : 'Cases you learn come back here at the right moment.'}
          </p>
        </div>
        {due.length > 0
          ? <button type="button" className="primary" onClick={() => go('review')}>Start</button>
          : early ? <button type="button" className="primary" onClick={() => go('learn')}>To your path</button>
          : <button type="button" className="primary" onClick={() => go('algorithms')}>Learn a case</button>}
      </section>

      <section className="drills">
        <h2>One step</h2>
        <p>A few turns set your cube up, then only this step is next. Again and again, from other positions.</p>
        <ul>
          {STEPS.map((id) => <li key={id}><button type="button" onClick={() => go(`step-${id}`)}><b>{STEP[id].name}</b>{howStep(steps[id])}</button></li>)}
        </ul>
      </section>

      <section className="drills">
        <h2>Notation</h2>
        <p>{shaky.length > 0 ? `You mix up ${shaky.slice(0, 4).join(', ').replaceAll("'", '’')} most. They will come up more often.` : 'Starts with R and U. More letters join as you get them right.'}</p>
        <ul>{NOTATION.map(([id, name, about]) => <li key={id}><button type="button" onClick={() => go(id)}><b>{name}</b>{about}</button></li>)}</ul>
      </section>

      <section className="drills">
        <h2>Algorithms</h2>
        <div className="chips" role="group" aria-label="Which cases">
          <button type="button" aria-pressed={pool.length === 0} onClick={() => ui.setState({ pool: [] })}>What I have started</button>
          {SETS.map((s) => <button key={s.id} type="button" aria-pressed={pool.includes(s.id)} onClick={() => toggle(s.id)}>{s.name}</button>)}
        </div>
        <p>{pool.length === 0 && started.length === 0 ? 'You have not started any case yet, so this uses the triggers.' : `${plural(size, 'case')} in the mix. Shaky ones come up more often.`}</p>
        <ul>{ALGS.map(([id, name, about]) => <li key={id}><button type="button" onClick={() => go(id)}><b>{name}</b>{about}</button></li>)}</ul>
      </section>
    </Page>
  )
}

function howStep(r: StepRecord | undefined) {
  if (!r) return 'Not practised yet'
  return `Done ${r.done === 1 ? 'once' : `${r.done} times`}, ${r.need < 0.3 ? 'lately without help' : r.need < 1.2 ? 'sometimes with help' : 'mostly with the moves shown'}`
}

function when(time: number) {
  const days = Math.round((new Date(time).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000)
  if (days <= 0) return 'later today'
  return days === 1 ? 'tomorrow' : `in ${days} days`
}

export function SolveHub() {
  const cross = useProgress((s) => s.cross)
  const linked = useLink((s) => s.status === 'on')
  const solves = useProgress((s) => s.solves)
  return (
    <Page title="Solve">
      <section className="solve-hub">
        <button type="button" className="big first" onClick={() => go('guided')}>
          <b>Guided solve</b>
          The coach reads your cube, names the step you are on and shows the moves, with the algorithms you want to use.
        </button>
        {!linked && (
          <button type="button" className="big" onClick={() => go('photo')}>
            <b>Photo of your cube</b>
            Take two photos of your own cube. The app reads the colours and shows your next move.
          </button>
        )}
        <button type="button" className="big" onClick={() => go('own')}>
          <b>On your own</b>
          The coach only watches. When you are stuck it tells you the step, then what to look for, then the moves.
        </button>
        <button type="button" className="big" onClick={() => go('timer')}>
          <b>Timed solve</b>
          Follow a scramble, then solve. The clock runs by itself and shows where the time went.
        </button>
        {!linked && (
          <button type="button" className="big" onClick={() => go('play')}>
            <b>Play on screen</b>
            No cube at hand? Swipe the layers of the one in here. Lessons, drills and solves work the same way.
          </button>
        )}
        <button type="button" className="big" onClick={() => go('cross-plan')}>
          <b>Plan the cross</b>
          Find the white cross in as few turns as you can and compare with the shortest way. It starts {plural(cross, 'turn')} away and gets harder as you improve.
        </button>
      </section>
      <section><Method /></section>
      {solves.length > 0 && <p className="fine">{plural(solves.length, 'solve')} so far. <button type="button" className="link" onClick={() => go('progress')}>See your times</button></p>}
    </Page>
  )
}
