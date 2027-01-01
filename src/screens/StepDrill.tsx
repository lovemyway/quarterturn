/** The same step again and again, from another position every time */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { seenFrom, toView, YELLOW_UP } from '../cube/hold'
import type { Cube, Move } from '../cube/moves'
import { stageOf } from '../cube/coach'
import { clockText } from '../cube/splits'
import { detour, setUp, STEPS, type StepId } from '../cube/steps'
import { shortcuts } from '../cube/tracker'
import { useLink } from '../bluetooth/link'
import { alone, inWords, UNAIDED } from '../data/path'
import { STEP } from '../data/steps'
import { goalOf } from '../data/stories'
import { go, leave } from '../route'
import { sound } from '../sound'
import { live } from '../store/live'
import { progress, useProgress } from '../store/progress'
import { findShortest, prepareShortest } from '../store/shortest'
import { cubeScene } from '../view/scene'
import { usePerform } from '../view/perform'
import { Now } from '../view/Now'
import { usePath } from '../view/onward'
import { Pad } from '../view/Pad'
import { Explain, holdText, plural, Session } from '../view/ui'
import { Quiet, type Outcome } from './Quiet'
import { useReplan } from './replan'
import type { Limited } from './Notation'

const helped = ({ help }: Outcome) => Object.values(help).some((h) => h > 0)

export function StepDrill({ id, limit = Infinity, onEnd }: { id: StepId } & Limited) {
  const [round, setRound] = useState(0)
  // A cube that is at this step already needs no setting up, for instance after a look at the examples
  const [ready, setReady] = useState(() => stageOf(live.cube) === id)
  const [score, setScore] = useState({ done: 0, alone: 0 })
  const [last, setLast] = useState<Outcome | null>(null)
  const own = useRef(false)
  const linked = useLink((s) => s.status === 'on')

  const next = useCallback(() => {
    setReady(false)
    setRound((n) => n + 1)
  }, [])
  // Connecting, or a state that arrives without turns. Setting up the cube on screen is one as well.
  useEffect(() => live.onJump(() => { if (!own.current) next() }), [next])
  useEffect(prepareShortest, [])

  // Until it is yours, only the times without help count
  const times = useProgress((s) => alone(s.steps[id]))
  const before = useRef(times)
  const [reached, setReached] = useState(false)
  const tally = times < UNAIDED && !onEnd ? `Without help: ${times} of ${UNAIDED}`
    : score.done === 0 ? 'As often as you like' : `${score.done} done, ${score.alone} without help`
  const finish = (outcome: Outcome) => {
    setLast(outcome)
    setScore((s) => ({ done: s.done + 1, alone: s.alone + (helped(outcome) ? 0 : 1) }))
    const now = alone(progress.getState().steps[id])
    if (score.done + 1 >= limit && onEnd) return onEnd()
    if (!onEnd && before.current < UNAIDED && now >= UNAIDED) setReached(true)
    else next()
    before.current = now
  }
  if (reached) return <Reached id={id} onMore={() => { setReached(false); next() }} />
  const lesson = (
    <div className="foot quiet"><Explain id={id} /><button type="button" onClick={() => go(`lesson-${STEP[id].lesson}`)}>Read the lesson</button></div>
  )
  if (ready) return <Quiet key={round} title={STEP[id].name} back="practice" until={id} tally={tally} onDone={finish} foot={lesson} />
  if (!linked) {
    return <OnScreen key={round} id={id} onReady={() => setReady(true)} jump={(cube) => { own.current = true; live.jump(cube); own.current = false }} />
  }
  return <Lay key={round} id={id} tally={tally} last={last} onReady={() => setReady(true)} />
}

/** Often enough without help */
function Reached({ id, onMore }: { id: StepId; onMore: () => void }) {
  const { spot } = usePath()
  const next = spot?.stop
  useEffect(() => {
    sound.done()
    const { cube, dim } = goalOf(id)
    const scene = cubeScene()
    scene?.colours(YELLOW_UP)
    scene?.show(cube)
    scene?.focus(dim)
    void scene?.turn('y', 900)
  }, [id])
  const at = STEPS.indexOf(id)
  return (
    <Session title={STEP[id].name} back="practice">
      <div className="step">
        <h2>“{STEP[id].name}” is yours</h2>
        <p>{`You did it ${inWords(UNAIDED)} times without help.`} {at < STEPS.length - 1 ? `That is step ${at + 1} of ${STEPS.length}.` : 'That was the last of the eight steps.'}</p>
        <div className="foot">
          {next && <button type="button" className="primary wide" onClick={() => go(next.route, true)}>Next: {next.title}</button>}
          <button type="button" className="second" onClick={onMore}>Once more</button>
          <button type="button" className="second" onClick={() => leave('learn')}>To your path</button>
        </div>
      </div>
    </Session>
  )
}

/** The cube on screen needs nobody to set it up */
function OnScreen({ id, jump, onReady }: { id: StepId; jump: (cube: Cube) => void; onReady: () => void }) {
  useEffect(() => {
    jump(setUp(id, live.cube).target)
    onReady()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- once per round
  return <Session title={STEP[id].name} back="practice"><div className="step" /></Session>
}

interface LayProps {
  id: StepId
  tally: string
  last: Outcome | null
  onReady(): void
}

/** A real cube is brought there by hand */
function Lay({ id, tally, last, onReady }: LayProps) {
  const [target, setTarget] = useState(() => setUp(id, live.cube))
  const [way, setWay] = useState<{ n: number; start: Cube; moves: Move[] } | null>(() => target.moves && { n: 0, start: live.cube, moves: target.moves })

  const search = useCallback(() => {
    setWay(null)
    setTarget((t) => ({ ...t, moves: null }))
  }, [])
  useEffect(() => {
    if (target.moves) return
    cubeScene()?.focus()
    cubeScene()?.show(seenFrom(live.cube, YELLOW_UP))
    let timer: ReturnType<typeof setTimeout> | undefined
    let best: Move[] = []
    let start = live.cube
    let stop = () => {}
    const look = () => {
      start = live.cube
      stop()
      clearTimeout(timer)
      timer = undefined
      stop = findShortest(detour(start, target.target), ({ moves }) => {
        best = moves
        // A little patience makes it one or two turns shorter
        timer ??= setTimeout(() => {
          end()
          if (best.length === 0) return onReady()
          setWay((w) => ({ n: (w?.n ?? 0) + 1, start, moves: best.map((m) => toView(YELLOW_UP, m)) }))
        }, 900)
      })
    }
    // Hands that already go on turning start the search again
    const off = live.onTurn(({ move }) => {
      void cubeScene()?.turn(toView(YELLOW_UP, move), 110)
      look()
    })
    const end = () => {
      stop()
      off()
      clearTimeout(timer)
    }
    look()
    return end
  }, [target]) // eslint-disable-line react-hooks/exhaustive-deps -- one search per target

  return (
    <Session title={STEP[id].name} back="practice" talks over={<p className="tally">{tally}</p>}>
      <div className="step">
        {way ? <Mix key={way.n} start={way.start} moves={way.moves} onReady={onReady} onLost={search} /> : (
          <p role="status">Looking for a short way to set up your cube. The first time takes a moment.</p>
        )}
        <div className="about">
          <h2>{last ? `That took ${clockText(last.ms)} s, ${helped(last) ? 'with help' : 'without help'}` : 'First set it up'}</h2>
          <p>{last ? 'These turns set up the next one.' : `These turns take your cube to this step: ${STEP[id].name}.`} You do not have to understand them.</p>
        </div>
      </div>
    </Session>
  )
}

function Mix({ start, moves, onReady, onLost }: { start: Cube; moves: Move[]; onReady: () => void; onLost: () => void }) {
  const parts = useMemo(() => Array.from({ length: Math.ceil(moves.length / 4) }, (_, i) => moves.slice(i * 4, i * 4 + 4)), [moves])
  const perform = usePerform(
    { key: 'mix', start: seenFrom(start, YELLOW_UP), paths: shortcuts(moves), holds: [YELLOW_UP], arrow: true },
    () => setTimeout(onReady, 500),
  )
  const lost = useReplan(perform.undo.length, false, onLost)
  return (
    <>
      <Now parts={parts} perform={perform} first={holdText(YELLOW_UP)} />
      {lost && <button type="button" className="second" onClick={onLost}>{`Take back ${plural(perform.undo.length, 'turn')}, or go on from here`}</button>}
      <Pad onPress={perform.press} />
    </>
  )
}
