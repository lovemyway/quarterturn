/** A whole solve without anyone telling you what to do, unless you ask */
import { useCallback, useEffect, useState } from 'react'
import { YELLOW_UP } from '../cube/hold'
import { isSolved, solved } from '../cube/moves'
import { clockText } from '../cube/splits'
import type { StepId } from '../cube/steps'
import { useLink } from '../bluetooth/link'
import { STEP } from '../data/steps'
import { go, leave, onPath } from '../route'
import { live } from '../store/live'
import { progress } from '../store/progress'
import { sound } from '../sound'
import { mixOnScreen } from '../view/hands'
import { usePath } from '../view/onward'
import { cubeScene } from '../view/scene'
import { Session } from '../view/ui'
import { Quiet, type Outcome } from './Quiet'
import { useMixing } from './replan'

export function Own({ onEnd }: { onEnd?: () => void }) {
  const [n, setN] = useState(0)
  const [solving, setSolving] = useState(() => !isSolved(live.cube))
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const start = useCallback(() => {
    setOutcome(null)
    setN((x) => x + 1)
    setSolving(!isSolved(live.cube))
  }, [])
  // Connecting, or a state that arrives without turns
  useEffect(() => live.onJump(start), [start])

  if (solving) return <Quiet key={n} title="On your own" back="solve" onDone={(o) => { setOutcome(o); setSolving(false) }} />
  return <Rest outcome={outcome} onMixed={start} onEnd={onEnd} />
}

/** Taking back a short mix is not a solve yet */
const REAL = 30

const HELP = ['', 'asked what to look for', 'asked for the moves']

function Rest({ outcome, onMixed, onEnd }: { outcome: Outcome | null; onMixed: () => void; onEnd?: () => void }) {
  const linked = useLink((s) => s.status === 'on')
  useEffect(() => {
    const scene = cubeScene()
    scene?.colours(YELLOW_UP)
    scene?.show(solved())
    scene?.focus()
    if (!outcome) return
    sound.done()
    void scene?.turn('y', 700)
  }, [outcome])
  useMixing(linked, onMixed)
  const [path] = useState(onPath)
  const { spot } = usePath()
  const next = path && !onEnd && spot?.stop.route !== 'own' ? spot?.stop : undefined
  const unaided = outcome !== null && Object.values(outcome.help).every((h) => !h)
  // The first time nobody had to help is the moment all of this was for
  const short = outcome !== null && outcome.turns < REAL
  const [first] = useState(() => !progress.getState().lessons.alone)
  useEffect(() => {
    if (!outcome || outcome.turns < REAL) return
    progress.getState().finishLesson('own')
    if (unaided) progress.getState().finishLesson('alone')
  }, [outcome, unaided])

  const helped = Object.entries(outcome?.help ?? {}).filter(([, h]) => h > 0) as [StepId, number][]
  // The first one that needed most
  const weak = helped.reduce<[StepId, number] | null>((a, b) => (a && a[1] >= b[1] ? a : b), null)?.[0]
  const mix = () => void mixOnScreen()
  return (
    <Session title="On your own" back="solve">
      <div className="step">
        {outcome ? (
          <>
            <h2>{helped.length > 0 ? 'You solved it' : first && !short ? 'You can solve the cube' : 'Solved, all by yourself'}</h2>
            <p>
              {clockText(outcome.ms)} {outcome.ms < 60_000 ? 'seconds' : 'minutes'}.{' '}
              {helped.length > 0 ? 'Where you wanted help:' : short && first ? 'That was a short way home. Mix it well, then it counts for your path.' : 'You did not ask for help once.'}
            </p>
            {helped.length > 0 && (
              <ul className="facts">
                {helped.map(([id, h]) => <li key={id}><b>{STEP[id].name}</b>{HELP[h]}</li>)}
              </ul>
            )}
            <div className="foot">
              {onEnd ? <button type="button" className="primary" onClick={onEnd}>Go on</button>
                : next ? <button type="button" className="primary wide" onClick={() => go(next.route, true)}>Next: {next.title}</button>
                : weak ? <button type="button" className="primary" onClick={() => go(`step-${weak}`, true)}>Repeat “{STEP[weak].name}”</button> : null}
              {!linked && !onEnd && <button type="button" className={weak || next ? 'second' : 'primary'} onClick={mix}>Mix it up again</button>}
              {!onEnd && <button type="button" className="second" onClick={() => leave('solve')}>Done</button>}
            </div>
            {linked && !onEnd && <small className="center">or mix the cube, and the next one starts</small>}
          </>
        ) : (
          <>
            <h2>Mix the cube first</h2>
            <p>
              {linked
                ? 'Any turns you like. Then hold it yellow on top and green in front. It starts when you stop turning.'
                : 'No cube is connected, so this runs on the cube on screen.'}
            </p>
            <div className="foot">
              {!linked && <button type="button" className="primary" onClick={mix}>Mix it up</button>}
              <button type="button" className="second" onClick={() => leave('solve')}>Back</button>
            </div>
          </>
        )}
      </div>
    </Session>
  )
}
