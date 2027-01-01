/** A coach that says nothing until asked. It watches the cube and helps in three steps: where you are, what to look for, the moves. */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { headway, next as advise, outline, stageOf, type Step } from '../cube/coach'
import { between, seenFrom, stickerIds, toView, YELLOW_UP, type Hold } from '../cube/hold'
import { invert, isSolved, simplify, type Cube, type Move } from '../cube/moves'
import { isStep, past, seated, stepOf, type StepId } from '../cube/steps'
import { BEGINNER } from '../cube/toolbox'
import { shortcuts } from '../cube/tracker'
import { about } from '../data/steps'
import { live } from '../store/live'
import { progress } from '../store/progress'
import { sound } from '../sound'
import { useLink } from '../bluetooth/link'
import { useHands } from '../view/hands'
import { cubeScene } from '../view/scene'
import { usePerform } from '../view/perform'
import { Now } from '../view/Now'
import { Pad } from '../view/Pad'
import { Explain, holdText, plural, Session } from '../view/ui'
import { currentBox } from './Method'
import { Chapters, useReplan } from './replan'

export interface Outcome {
  /** From the first turn to the last */
  ms: number
  /** Quarter turns it took */
  turns: number
  /** The help each step took: 1 what to look for, 2 the moves */
  help: Partial<Record<StepId, number>>
}

/** What a hint is about. It stays with one piece, also when the top is turned while thinking. */
interface Plan {
  n: number
  core: Cube
  /** The hold in which the step is told */
  hold: Hold
  step: Step
  /** Turns of the top since then, to take back first */
  back: Move[]
}

/** Nothing asked · where am I · what do I look for · the moves */
type Level = 0 | 1 | 2 | 3
const ASK = ['Which step is this?', 'What do I look for?', 'Show the moves']

/** Algorithms take things apart and put them back. Only when the hands rest it may be a mistake. */
const REST = 3500

interface Props {
  title: string
  back: string
  /** Only this step. Otherwise the whole cube. */
  until?: StepId
  tally?: string
  onDone(outcome: Outcome): void
  foot?: ReactNode
}

export function Quiet({ title, back, until, tally, onDone, foot }: Props) {
  const [box] = useState(() => (until ? BEGINNER : currentBox()))
  const least: Level = until ? 1 : 0
  const linked = useLink((s) => s.status === 'on')
  /** How the cube is held, as far as anyone can tell */
  const [view, setView] = useState<Hold>(YELLOW_UP)
  const [level, setLevel] = useState<Level>(least)
  const [plan, setPlan] = useState<Plan | null>(null)
  const [stage, setStage] = useState(() => stageOf(live.cube))
  /** Turns that lead back to where everything was fine */
  const [lost, setLost] = useState<Move[]>([])
  const [returning, setReturning] = useState<{ core: Cube; moves: Move[] } | null>(null)
  const [over, setOver] = useState(false)
  const mode = returning ? 'back' : level === 3 && plan ? 'moves' : 'watch'

  const good = useRef({ core: live.cube, score: headway(live.cube, box), since: [] as Move[] })
  const thought = useRef<Move[]>([])
  const help = useRef<Outcome['help']>({})
  const now = useRef({ mode, onDone, over })
  now.current = { mode, onDone, over }

  /** A new situation: whatever was asked before has been answered */
  const settle = useCallback((hold?: Hold) => {
    good.current = { core: live.cube, score: headway(live.cube, box), since: [] }
    thought.current = []
    if (hold) setView(hold)
    setStage(stageOf(live.cube))
    setPlan(null)
    setLost([])
    setReturning(null)
    setLevel(least)
  }, [box, least])

  useEffect(() => {
    let rest: ReturnType<typeof setTimeout>
    let began: number | null = null
    let turns = 0
    let ended = false
    // Practising one step, all help counts for that one
    const book = (id: StepId) => progress.getState().step(id, until ? Math.max(0, ...Object.values(help.current)) : help.current[id] ?? 0)

    const stop = live.onTurn(({ move, time }) => {
      if (ended) return
      began ??= time
      turns++
      const g = good.current
      const { mode: doing } = now.current
      const cube = live.cube
      const score = headway(cube, box)
      thought.current.push(move)
      clearTimeout(rest)
      setLost([])

      if (until ? past(until, cube) : isSolved(cube)) {
        ended = true
        book(until ?? stepOf(g.core))
        // Following the moves has a sound of its own
        if (doing !== 'moves') sound.done()
        setOver(true)
        const outcome = { ms: time - began, turns, help: help.current }
        setTimeout(() => now.current.onDone(outcome), doing === 'moves' ? 700 : 500)
        return
      }
      if (score < g.score) {
        g.since.push(move)
        rest = setTimeout(() => now.current.mode === 'watch' && setLost(simplify(invert(g.since))), REST)
        return
      }
      if (score > g.score) {
        if (stepOf(cube) !== stepOf(g.core)) book(stepOf(g.core))
        if (doing === 'watch') {
          sound.done()
          return settle()
        }
      }
      good.current = { core: cube, score, since: [] }
    })
    return () => {
      stop()
      clearTimeout(rest)
    }
  }, [box, until, settle])

  // The picture is your cube, for as long as nobody has to follow anything
  const hands = useHands(view, mode === 'watch', 90)
  const pointed = level === 2 && plan ? plan.step.piece : NONE
  useEffect(() => {
    if (mode === 'watch') cubeScene()?.focus([], pointed.map((id) => stickerIds(hands.base).indexOf(id)))
  }, [mode, pointed, hands.base])

  const makePlan = useCallback((afresh = false): Plan => {
    const moved = plan && simplify(thought.current).map((m) => toView(plan.hold, m))
    if (!afresh && plan && moved!.every((m) => m[0] === 'U')) return { ...plan, n: plan.n + 1, core: live.cube, back: invert(moved!) }
    thought.current = []
    // Every step is explained with yellow on top
    const hold = hands.hold[0] === YELLOW_UP[0] ? hands.hold : YELLOW_UP
    return { n: (plan?.n ?? 0) + 1, core: live.cube, hold, step: advise(live.cube, hold, box), back: [] }
  }, [plan, hands, box])

  const ask = () => {
    // In the middle of an algorithm there is no next step to talk about
    if (good.current.since.length > 0) return setLost(simplify(invert(good.current.since)))
    if (level === 0) return setLevel(1)
    const id = stepOf(live.cube)
    help.current[id] = Math.max(help.current[id] ?? 0, level)
    const made = makePlan()
    const show = () => {
      setPlan(made)
      setLevel((level + 1) as Level)
    }
    // The cube on screen turns to where the moves are told from. Real hands read how to hold it.
    const around = level === 2 && !linked ? between(hands.hold, seated(made.step, made.hold, made.back).hold) : []
    if (around.length === 0) return show()
    around.forEach(hands.press)
    void (cubeScene()?.idle() ?? Promise.resolve()).then(show)
  }

  const chapters = useMemo(() => outline(box), [box])
  const at = Math.max(0, chapters.findIndex((c) => c.stages.includes(stage)))
  const [name, goal] = about(level >= 2 && plan ? plan.step.stage : stage)
  const seat = mode === 'moves' ? seated(plan!.step, plan!.hold, plan!.back) : null

  return (
    <Session title={level === 0 ? title : name} back={back} gyro={mode === 'watch'} talks={mode !== 'watch'}
      parts={until ? undefined : <Chapters list={chapters} at={at} />}
      over={<p className="tally">{seat ? holdText(seat.hold) : returning ? holdText(view) : tally}</p>}>
      {mode === 'moves' && (
        <Moves key={plan!.n} plan={plan!} hold={seat!.hold} parts={seat!.parts} also={seat!.also}
          // After the last move of all this stays until the next screen is there
          onDone={(hold) => { if (!now.current.over) settle(hold) }}
          onAgain={() => setPlan(makePlan(true))} />
      )}
      {returning && <Back way={returning} hold={view} onDone={() => setReturning(null)} />}
      {mode === 'watch' && (
        <div className="step">
          {lost.length > 0 ? (
            <>
              <h2>Something finished has come apart</h2>
              <p>
                {stepOf(good.current.core) === 'twist'
                  ? 'With this step that is normal until the very end. If you know where you are, just go on.'
                  : 'In the middle of an algorithm that is normal. If you know where you are, just go on.'}
              </p>
              <div className="foot">
                <button type="button" className="primary wide" onClick={() => { setView(hands.hold); setReturning({ core: live.cube, moves: lost }); setLost([]) }}>
                  Take back {plural(lost.length, 'turn')}
                </button>
                <button type="button" className="second wide" onClick={() => { settle(); setLevel(1) }}>Help me from here</button>
              </div>
            </>
          ) : (
            <>
              <h2>{over ? 'Done' : level === 0 ? 'Your turn' : level === 1 ? name : plan?.step.title}</h2>
              <p>
                {level === 0 ? 'The coach only watches. You hear a sound when something is finished. Ask when you get stuck.'
                  : level === 1 ? goal
                  : <>{plan?.step.why}{pointed.length > 0 && ' The dots in the picture mark it.'}</>}
              </p>
              <button type="button" className="second" disabled={over} onClick={ask}>{ASK[level]}</button>
            </>
          )}
          <Pad onPress={over ? ignore : hands.press} onSpin={hands.spin} />
          {foot ?? (level > 0 && lost.length === 0 && isStep(stage) && <div className="foot quiet"><Explain id={stage} /></div>)}
        </div>
      )}
    </Session>
  )
}
const NONE: number[] = []
const ignore = () => {}

interface MovesProps {
  plan: Plan
  hold: Hold
  parts: Move[][]
  also: Move[][]
  onDone(hold: Hold): void
  onAgain(): void
}

function Moves({ plan, hold, parts, also, onDone, onAgain }: MovesProps) {
  const moves = useMemo(() => parts.flat(), [plan]) // eslint-disable-line react-hooks/exhaustive-deps -- one run per plan
  const paths = useMemo(() => [moves, ...also].flatMap(shortcuts), [moves]) // eslint-disable-line react-hooks/exhaustive-deps
  const mark = useMemo(() => plan.step.piece.map((id) => stickerIds(hold).indexOf(id)), [plan]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    cubeScene()?.colours(hold)
    return () => cubeScene()?.colours(YELLOW_UP)
  }, [plan]) // eslint-disable-line react-hooks/exhaustive-deps
  const perform = usePerform(
    { key: String(plan.n), start: seenFrom(plan.core, hold), paths, holds: [hold], mark, arrow: true },
    (f) => setTimeout(() => onDone(f.hold), 600),
  )
  const lost = useReplan(perform.undo.length, false, onAgain)
  const shown = perform.moves.join() === moves.join() ? parts : [[...perform.moves]]
  return (
    <div className="step">
      <Now parts={shown} perform={perform} first={holdText(hold)} />
      <div className="about">
        <h2>{plan.step.title}</h2>
        <p>{lost ? 'That is a different way. Take the turns back, or rest for a moment and the coach plans again from here.' : plan.step.why}</p>
      </div>
      <Pad onPress={perform.press} more={moves.some((m) => /[rMf]/.test(m))} />
    </div>
  )
}

/** The turns since everything was fine, in reverse */
function Back({ way, hold, onDone }: { way: { core: Cube; moves: Move[] }; hold: Hold; onDone: () => void }) {
  const moves = useMemo(() => way.moves.map((m) => toView(hold, m)), [way, hold])
  const parts = useMemo(() => Array.from({ length: Math.ceil(moves.length / 4) }, (_, i) => moves.slice(i * 4, i * 4 + 4)), [moves])
  useEffect(() => {
    cubeScene()?.colours(hold)
    return () => cubeScene()?.colours(YELLOW_UP)
  }, [hold])
  const perform = usePerform(
    { key: 'back', start: seenFrom(way.core, hold), paths: shortcuts(moves), holds: [hold], arrow: true },
    () => setTimeout(onDone, 500),
  )
  return (
    <div className="step">
      <Now parts={parts} perform={perform} first={holdText(hold)} />
      <div className="about">
        <h2>Back to where it was fine</h2>
        <p>These are your last turns in reverse. After that, go on by yourself.</p>
      </div>
      <Pad onPress={perform.press} />
    </div>
  )
}
