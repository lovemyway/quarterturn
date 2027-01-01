/** The path: where you are, the one thing to do next, and everything before and after it */
import { Check, ChevronDown, ChevronRight } from 'lucide-react'
import { useRef, useState } from 'react'
import type { StepId } from '../cube/steps'
import { nextOn, pathOf, share, skipKey, type Group, type Stage } from '../data/path'
import { goalOf } from '../data/stories'
import { go } from '../route'
import { dueCases, stepsToRepeat } from '../store/daily'
import { progress, useProgress } from '../store/progress'
import { Corner } from '../view/CaseArt'
import { CubeView } from '../view/CubeView'
import { useHands } from '../view/hands'
import { usePath } from '../view/onward'
import { Fingers, useSwipeTip } from '../view/Pad'
import { Page } from '../view/ui'
import { TodayCard } from './Today'

export function Learn() {
  const { path, spot } = usePath()
  const known = useProgress((s) => stepsToRepeat(s).length > 0 || dueCases(s.cards, Date.now()).length > 0)
  const [open, setOpen] = useState(spot?.stage ?? -1)
  const list = useRef<HTMLOListElement>(null)

  // Your own cube, live, on the first screen. Without one there is something to play with.
  const hands = useHands()
  const tip = useSwipeTip()

  const show = (stage: number) => {
    setOpen(stage)
    requestAnimationFrame(() => list.current?.children[stage].scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
  const skip = () => {
    if (!spot) return
    progress.getState().finishLesson(skipKey(spot.id, spot.stop))
    // The list follows, so it stays clear where you are
    const { lessons, steps, solves, met } = progress.getState()
    setOpen(nextOn(pathOf({ lessons, steps, solves, met }))?.stage ?? -1)
  }

  return (
    <Page title="Quarterturn">
      <section className="hero">
        <div className="hero-cube"><CubeView gyro /><Fingers onPress={hands.press} onSpin={hands.spin} />{tip && <p>Swipe a layer to turn it</p>}</div>
        <div>
          <ol className="four">
            {path.map((stage, i) => (
              <li key={stage.name} data-now={i === spot?.stage || undefined}>
                <button type="button" aria-label={`Stage ${i + 1}: ${stage.name}`} onClick={() => show(i)}>
                  <i aria-hidden><i style={{ transform: `scaleX(${share(stage)})` }} /></i>
                  {stage.short}
                </button>
              </li>
            ))}
          </ol>
          {spot ? (
            <>
              <small>Stage {spot.stage + 1} of {path.length}, {spot.stage === 1 ? 'step' : 'part'} {spot.group + 1} of {path[spot.stage].groups.length}</small>
              <h2>{spot.stop.title}</h2>
              <p>{spot.stop.what}</p>
              <div className="row">
                <button type="button" className="primary" onClick={() => go(spot.stop.route)}>{spot.stop.action}</button>
                <button type="button" className="second" onClick={skip}>Skip</button>
              </div>
            </>
          ) : (
            <>
              <h2>You have come all the way</h2>
              <p>Repeat a little every day, and watch your times drop.</p>
              <div className="row"><button type="button" className="primary" onClick={() => go('timer')}>Time a solve</button></div>
            </>
          )}
        </div>
      </section>

      <section className="path">
        <h2>Your path</h2>
        <p>Four stages, in this order. Do the next thing each time, and you need nothing else in the app.</p>
        <ol ref={list}>
          {path.map((stage, i) => (
            <StageOf key={stage.name} stage={stage} n={i + 1} now={i === spot?.stage ? spot.id : undefined} open={open === i} onToggle={() => setOpen(open === i ? -1 : i)} />
          ))}
        </ol>
      </section>
      {known && <TodayCard />}
    </Page>
  )
}

function StageOf({ stage, n, now, open, onToggle }: { stage: Stage; n: number; now?: string; open: boolean; onToggle: () => void }) {
  const done = share(stage) === 1
  // One step at a time, beginning with the one it is the turn of
  const [step, setStep] = useState(now ?? null)
  return (
    <li data-now={now !== undefined || undefined}>
      <h3>
        <button type="button" aria-expanded={open} data-done={done || undefined} onClick={onToggle}>
          <i aria-hidden>{done ? <Check /> : n}</i>
          <span><b>{stage.name}</b>{stage.promise}</span>
          <ChevronDown aria-hidden />
        </button>
      </h3>
      {open && (
        <ol>
          {stage.groups.map((g, i) => (g.step
            ? <StepOf key={g.id} group={g} id={g.step} n={i + 1} now={g.id === now} open={step === g.id} onToggle={() => setStep(step === g.id ? null : g.id)} />
            : (
              <li key={g.id}>
                <button type="button" data-done={g.stops[0].done || undefined} data-next={g.id === now || undefined} onClick={() => go(g.stops[0].route)}>
                  <i aria-hidden>{g.stops[0].done && <Check />}</i>
                  <span><b>{g.name}</b>{g.about}</span>
                  <ChevronRight aria-hidden />
                </button>
              </li>
            )))}
        </ol>
      )}
    </li>
  )
}

/** One of the eight steps, with the cube as it looks afterwards */
function StepOf({ group, id, n, now, open, onToggle }: { group: Group; id: StepId; n: number; now: boolean; open: boolean; onToggle: () => void }) {
  const { cube, dim } = goalOf(id)
  const done = group.stops.every((s) => s.done)
  const parts = group.stops.filter((s) => s.done).length
  return (
    <li className="step-of">
      <button type="button" aria-expanded={open} data-done={done || undefined} data-next={now || undefined} onClick={onToggle}>
        <Corner cube={cube} dim={(s) => dim.includes(s)} />
        <span><b>{n}. {group.name}</b>{done ? 'You can do this' : parts > 0 ? `${parts} of ${group.stops.length} parts done` : 'Watch, learn, practise'}</span>
        {done ? <i aria-hidden><Check /></i> : <ChevronDown aria-hidden />}
      </button>
      {open && (
        <div>
          <p>{group.about}</p>
          <div className="three">
            {group.stops.map((s) => (
              <button key={s.route} type="button" aria-label={s.title} data-done={s.done || undefined} onClick={() => go(s.route)}>
                {s.done ? <Check aria-hidden /> : s.count ? <small>{s.count[0]} of {s.count[1]}</small> : null}{s.action}
              </button>
            ))}
          </div>
        </div>
      )}
    </li>
  )
}
