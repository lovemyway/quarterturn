/** Watches the real state of your cube and walks you through a whole solve. */
import { Camera } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { next as advise, outline, stageOf, type Step } from '../cube/coach'
import { seenFrom, stickerIds, YELLOW_UP, type Hold } from '../cube/hold'
import { report, shortcuts } from '../cube/tracker'
import { isSolved, parse, solved, type Cube } from '../cube/moves'
import { level } from '../cube/schedule'
import { isStep, STEPS, type StepId } from '../cube/steps'
import { BY_ID } from '../data/algs'
import { STEP } from '../data/steps'
import { goalOf } from '../data/stories'
import { live } from '../store/live'
import { progress, useProgress } from '../store/progress'
import { useLink } from '../bluetooth/link'
import { usePath } from '../view/onward'
import { usePerform } from '../view/perform'
import { mixOnScreen } from '../view/hands'
import { cubeScene } from '../view/scene'
import { Pad } from '../view/Pad'
import { Strip } from '../view/Strip'
import { Now as Card } from '../view/Now'
import { Explain, holdText, Session } from '../view/ui'
import { useOwn } from '../view/own'
import { go, leave, onPath } from '../route'
import { currentBox, Method } from './Method'
import { Chapters, useMethodSwitch, useMixing, useReplan } from './replan'
import { Shortest } from './Shortest'
import { sound } from '../sound'
import { hush, tell } from '../voice'

interface Now {
  n: number
  core: Cube
  hold: Hold
}

export function Guided({ onEnd }: { onEnd?: () => void }) {
  const linked = useLink((s) => s.status === 'on')
  const [now, setNow] = useState<Now>(() => ({ n: 0, core: live.cube, hold: YELLOW_UP }))
  const refresh = useCallback((hold?: Hold) => setNow((old) => ({ n: old.n + 1, core: live.cube, hold: hold ?? old.hold })), [])

  const met = useProgress((s) => s.met)
  /** How much of this solve was done here. A cube that arrives solved is no solve. */
  const made = useRef(0)
  const onDone = useCallback((hold?: Hold) => {
    made.current++
    refresh(hold)
  }, [refresh])

  // Connecting, or a state that arrives without turns
  useEffect(() => live.onJump(() => refresh()), [refresh])

  if (isSolved(now.core)) return <Finished linked={linked} made={made.current} onScramble={() => { made.current = 0; refresh(YELLOW_UP) }} onEnd={onEnd} />
  // Read per plan: choosing another method starts a new one
  const { method } = progress.getState().settings
  if (method === 'shortest') return <Shortest key={now.n} core={now.core} hold={now.hold} onAgain={onDone} />
  // What a step is for comes before its first moves, once
  const stage = stageOf(now.core)
  if (method === 'beginner' && isStep(stage) && !met[stage]) {
    return <Goal key={stage} id={stage} onNext={() => { progress.getState().meet(stage); refresh() }} />
  }
  return <Advice key={now.n} now={now} onDone={onDone} />
}

/** When the whole step is one round of a case's algorithm: how many quarter turns that round has */
function roundOf(step: Step, hold: Hold): number | null {
  const c = step.teaches ? BY_ID.get(step.teaches) : undefined
  if (!c) return null
  const alg = parse(c.algs[progress.getState().cards[c.id]?.alg ?? 0] ?? c.algs[0])
  const done = step.parts.flat()
  if (c.kind === 'free' && done.slice((step.parts[0] ?? []).length).join() !== alg.join()) return null
  return alg.reduce((n, m) => n + report(hold, m).length, 0)
}

const LOST = 'That is a different way. Take the turns back, or rest for a moment and the coach plans again from here.'

/** The first time a step comes up in a solve: what it should look like in the end, and why */
function Goal({ id, onNext }: { id: StepId; onNext: () => void }) {
  const linked = useLink((s) => s.status === 'on')
  const { name, goal, why } = STEP[id]
  useEffect(() => {
    const scene = cubeScene()
    const { cube, dim } = goalOf(id)
    scene?.show(cube)
    scene?.focus(dim)
    // White is at the bottom
    if (scene) scene.below = id === 'cross' || id === 'corners'
    return () => {
      if (scene) scene.below = false
    }
  }, [id])
  useEffect(() => {
    tell(`${name}. ${goal} ${why}`)
    return hush
  }, [name, goal, why])
  useEffect(() => live.onCircle(onNext), [onNext])
  const at = STEPS.indexOf(id)
  return (
    <Session title={name} back="solve" talks over={<p className="tally">This is what it looks like in the end</p>}
      parts={<ol className="stages" aria-label={`Step ${at + 1} of ${STEPS.length}`}>{STEPS.map((s, i) => <li key={s} data-state={i < at ? 'past' : i === at ? 'now' : undefined} />)}</ol>}>
      <div className="step">
        <h2>Step {at + 1} of {STEPS.length}: {name}</h2>
        <p>{goal}</p>
        <p className="fine">{why}</p>
        <div className="foot">
          <button type="button" className="primary" onClick={onNext}>Go on</button>
          <button type="button" className="second" onClick={() => go(`story-${id}`)}>See examples</button>
        </div>
        {linked && <small className="center">or turn any face a full circle</small>}
      </div>
    </Session>
  )
}

function Advice({ now, onDone }: { now: Now; onDone: (hold?: Hold) => void }) {
  const [box] = useState(currentBox)
  const [step] = useState(() => advise(now.core, now.hold, box))
  const moves = useMemo(() => step.parts.flat(), [step])
  const parts = useMemo(() => step.parts.filter((p) => p.length > 0), [step])
  const chapters = useMemo(() => outline(box), [box])
  const at = Math.max(0, chapters.findIndex((c) => c.stages.includes(step.stage)))
  const teaches = step.teaches ? BY_ID.get(step.teaches) : undefined

  // What you remember is asked, not told
  const [hidden] = useState(() => {
    const { settings, cards } = progress.getState()
    return settings.blind && teaches !== undefined && level(cards[teaches.id]) >= 2
  })
  const [peeked, setPeeked] = useState(false)
  const again = useCallback(() => onDone(now.hold), [onDone, now])
  const [choosing, toggle] = useMethodSwitch(again)
  const secret = hidden && !peeked
  const own = useOwn()

  useEffect(() => {
    cubeScene()?.colours(now.hold)
    return () => cubeScene()?.colours(YELLOW_UP)
  }, [now])

  // The picture numbers stickers the way they are seen in this hold
  const mark = useMemo(() => step.piece.map((id) => stickerIds(now.hold).indexOf(id)), [now, step])
  const paths = useMemo(() => {
    const all = [moves, ...(step.also ?? [])].flatMap(shortcuts)
    return all.filter((p, i) => all.findIndex((q) => q.join() === p.join()) === i)
  }, [moves, step])

  const perform = usePerform(
    { key: String(now.n), start: seenFrom(now.core, now.hold), paths, holds: [now.hold], mark, arrow: !secret, own },
    (f) => {
      const round = teaches && roundOf(step, now.hold)
      const { cards, settings } = progress.getState()
      // Following moves that were never taught is not learning them, so they do not come back as reviews
      if (teaches && round && (cards[teaches.id] || settings.method !== 'beginner')) {
        // A real solve is as good as a review. Lining up does not count towards the time.
        const from = f.turns[Math.max(0, f.turns.length - round)]
        progress.getState().record(teaches.id, { ms: f.turns.at(-1)!.time - from.time, slips: f.slips, reading: !hidden, peeked })
      }
      setTimeout(() => onDone(f.hold), step.stage === 'cross' || step.stage === 'daisy' ? 350 : 700)
    },
  )
  const lost = useReplan(perform.undo.length, choosing, again)
  const shown = perform.moves.join() === moves.join() ? parts : [[...perform.moves]]
  // The examples of the cross come down from the daisy
  const explained = !choosing && isStep(step.stage) && !(step.stage === 'cross' && box.direct) ? step.stage : null
  return (
    <Session title={chapters[at].name} back="solve" parts={<Chapters list={chapters} at={at} />}
      talks over={<p className="tally">{holdText(perform.hold ?? now.hold)}</p>}>
      <div className="step">
        {choosing ? <Method /> : (
          <>
            {secret ? (
              <>
                <h2>{perform.phase === 'done' ? step.title : 'You know this one'}</h2>
                <p>
                  {lost ? LOST : step.stage === 'pairs' ? 'Hold the slot of the marked corner and edge at the front right, then put the pair in from memory.'
                    : 'Look at the cube, line it up and do it from memory.'}
                </p>
                <Strip parts={shown} at={perform.at} spin={perform.spin.length} undo={perform.undo}
                  visible={(i) => perform.phase === 'done' || 'xyz'.includes(perform.moves[i]?.[0])} />
              </>
            ) : (
              <>
                <Card parts={shown} perform={perform} own={own} />
                <div className="about">
                  <h2>{step.title}</h2>
                  <p>{lost ? LOST : step.why}</p>
                </div>
              </>
            )}
            {lost && <button type="button" className="second" onClick={again}>Plan again now</button>}
            {secret && !lost && <button type="button" className="second" onClick={() => setPeeked(true)}>Show the moves</button>}
            <Pad onPress={perform.press} bare={own && !secret} more={moves.some((m) => /[rMf]/.test(m))} />
          </>
        )}
        <div className="foot quiet">
          {explained && <Explain id={explained} />}
          {!choosing && !secret && !explained && teaches && (
            <button type="button" onClick={() => go(`case-${teaches.id}`)}>Practise {teaches.name}</button>
          )}
          {!choosing && step.stage === 'cross' && box.direct && <button type="button" onClick={() => go('cross-plan')}>Practise crosses</button>}
          {own && !choosing && <button type="button" onClick={() => go('photo')}><Camera aria-hidden />New photos</button>}
          <button type="button" onClick={toggle}>{choosing ? 'Back to the solve' : 'Change method'}</button>
        </div>
      </div>
    </Session>
  )
}

/** With fewer pieces of advice it was nearly solved already */
const REAL = 5

function Finished({ linked, made, onScramble, onEnd }: { linked: boolean; made: number; onScramble: () => void; onEnd?: () => void }) {
  const started = made > 0
  useEffect(() => {
    const scene = cubeScene()
    scene?.colours(YELLOW_UP)
    scene?.show(solved())
    scene?.focus()
    if (started) {
      sound.done()
      void scene?.turn('y', 700)
    }
  }, [started])
  useMixing(linked, onScramble)
  const [path] = useState(onPath)
  const { spot } = usePath()
  const next = started && path && !onEnd && spot?.stop.route !== 'guided' ? spot?.stop : undefined
  useEffect(() => {
    if (made >= REAL) progress.getState().finishLesson('guided')
  }, [made])

  return (
    <Session title="Guided solve" back="solve">
      <div className="step">
        <h2>{started ? 'You solved it' : 'Your cube is solved'}</h2>
        <p>
          {next && spot?.stage === 1 ? 'The app showed you every move. From here on you learn to do it without, one step at a time.'
            : linked
              ? 'Mix it up with a few turns, then hold it yellow on top and green in front. The coach starts when you stop turning.'
              : 'No cube is connected, so this runs on the cube on screen. Mix it up and follow along, or take photos of your own cube.'}
        </p>
        <div className="foot">
          {next && <button type="button" className="primary wide" onClick={() => go(next.route, true)}>Next: {next.title}</button>}
          {!linked && !(onEnd && started) && (
            <button type="button" className={next ? 'second' : 'primary'} onClick={() => void mixOnScreen()}>Mix it up</button>
          )}
          {!linked && !started && <button type="button" className="second" onClick={() => go('photo')}>Use photos</button>}
          {onEnd && started
            ? <button type="button" className="primary" onClick={onEnd}>Go on</button>
            : <button type="button" className="second" onClick={() => leave('solve')}>{next ? 'To your path' : started ? 'Done' : 'Back'}</button>}
        </div>
        {!next && <Method />}
      </div>
    </Session>
  )
}
