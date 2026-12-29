/** Watches the real state of your cube and walks you through a whole solve. */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { next as advise, STAGES, type Step } from '../cube/coach'
import { seenFrom, stickerIds, toView, YELLOW_UP, type Hold } from '../cube/hold'
import { shortcuts } from '../cube/tracker'
import { apply, isSolved, solved, type Cube } from '../cube/moves'
import { scramble } from '../cube/scramble'
import { BY_ID } from '../data/algs'
import { live } from '../store/live'
import { useLink } from '../bluetooth/link'
import { usePerform } from '../view/perform'
import { cubeScene } from '../view/scene'
import { Pad } from '../view/Pad'
import { Strip } from '../view/Strip'
import { holdText, Session } from '../view/ui'
import { go, leave } from '../route'
import { sound } from '../sound'

interface Now {
  n: number
  core: Cube
  hold: Hold
}

export function Guided() {
  const linked = useLink((s) => s.status === 'on')
  const [now, setNow] = useState<Now>(() => ({ n: 0, core: live.cube, hold: YELLOW_UP }))
  const refresh = useCallback((hold?: Hold) => setNow((old) => ({ n: old.n + 1, core: live.cube, hold: hold ?? old.hold })), [])

  // Connecting, or a state that arrives without turns
  useEffect(() => live.onJump(() => refresh()), [refresh])

  if (isSolved(now.core)) return <Finished linked={linked} started={now.n > 0} onScramble={() => refresh(YELLOW_UP)} />
  return <Advice key={now.n} now={now} onDone={refresh} />
}

function Advice({ now, onDone }: { now: Now; onDone: (hold?: Hold) => void }) {
  const step: Step = useMemo(() => advise(now.core, now.hold), [now])
  const moves = useMemo(() => step.parts.flat(), [step])
  const parts = useMemo(() => step.parts.flatMap((p) => (p.length > 6 ? [p.slice(0, 4), p.slice(4)] : p.length ? [p] : [])), [step])
  const at = STAGES.findIndex((s) => s.id === (step.stage === 'align' ? 'twist' : step.stage))

  useEffect(() => {
    cubeScene()?.colours(now.hold)
    return () => cubeScene()?.colours(YELLOW_UP)
  }, [now])

  // The picture numbers stickers the way they are seen in this hold
  const mark = useMemo(() => step.piece.map((id) => stickerIds(now.hold).indexOf(id)), [now, step])

  const perform = usePerform(
    { key: String(now.n), start: seenFrom(now.core, now.hold), paths: shortcuts(moves), holds: [now.hold], mark, arrow: true },
    (f) => setTimeout(() => onDone(f.hold), step.stage === 'cross' || step.stage === 'daisy' ? 350 : 700),
  )
  const teaches = step.teaches ? BY_ID.get(step.teaches) : undefined
  const off = perform.undo.length
  const lost = off > 3

  // Far off and hands resting: whatever happened, continue from the cube as it is now
  useEffect(() => {
    if (!lost) return
    const timer = setTimeout(() => onDone(now.hold), 3500)
    return () => clearTimeout(timer)
  }, [lost, off, perform.undo, now, onDone])

  return (
    <Session title={STAGES[at].name} back="solve" over={<Stages at={at} />}>
      <div className="step">
        <h2>{step.title}</h2>
        <p>{lost ? 'That is a different way. Take the turns back, or rest for a moment and the coach plans again from here.' : step.why}</p>
        <Strip parts={perform.moves.length === moves.length ? parts : [[...perform.moves]]} at={perform.at} undo={perform.undo} words />
        {lost && <button type="button" className="second" onClick={() => onDone(now.hold)}>Plan again now</button>}
        <Pad onPress={perform.press} />
        <div className="foot quiet">
          <span>{holdText(now.hold)}</span>
          {teaches && <button type="button" onClick={() => go(`case-${teaches.id}`)}>Practise this one</button>}
        </div>
      </div>
    </Session>
  )
}

function Stages({ at }: { at: number }) {
  return (
    <ol className="stages" aria-label={`Stage ${at + 1} of ${STAGES.length}`}>
      {STAGES.map((s, i) => <li key={s.id} data-state={i < at ? 'past' : i === at ? 'now' : 'next'} title={s.name} />)}
    </ol>
  )
}

function Finished({ linked, started, onScramble }: { linked: boolean; started: boolean; onScramble: () => void }) {
  useEffect(() => {
    const scene = cubeScene()
    scene?.colours(YELLOW_UP)
    scene?.show(solved())
    scene?.focus()
    if (started) {
      sound.done()
      void scene?.turn('y', 700)
    }
    if (!linked) return
    let timer: ReturnType<typeof setTimeout>
    const stop = live.onTurn(({ move }) => {
      void scene?.turn(toView(YELLOW_UP, move), 110)
      clearTimeout(timer)
      timer = setTimeout(() => !isSolved(live.cube) && onScramble(), 1500)
    })
    return () => {
      stop()
      clearTimeout(timer)
    }
  }, [linked, started, onScramble])

  return (
    <Session title="Guided solve" back="solve">
      <div className="step">
        <h2>{started ? 'You solved it' : 'Your cube is solved'}</h2>
        <p>
          {linked
            ? 'Mix it up with a few turns, then hold it yellow on top and green in front. The coach starts when you stop turning.'
            : 'No cube is connected, so this runs on the cube on screen. Mix it up and follow along.'}
        </p>
        <div className="foot">
          {!linked && (
            <button type="button" className="primary" onClick={() => { live.jump(apply(solved(), scramble())); onScramble() }}>Mix it up</button>
          )}
          <button type="button" className="second" onClick={() => leave('solve')}>{started ? 'Done' : 'Back'}</button>
        </div>
      </div>
    </Session>
  )
}
