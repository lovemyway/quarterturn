/** Only the white cross: look, plan everything, turn, and compare with the shortest way. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { crossDone, crossMix, crossSolution } from '../cube/cross'
import { seenFrom, toCore, toView, YELLOW_UP, type Hold } from '../cube/hold'
import { apply, invert, pieceOf, simplify, type Cube, type Move } from '../cube/moves'
import { shortcuts } from '../cube/tracker'
import { live } from '../store/live'
import { progress, useProgress } from '../store/progress'
import { sound } from '../sound'
import { useLink } from '../bluetooth/link'
import { usePerform } from '../view/perform'
import { cubeScene } from '../view/scene'
import { tempo } from '../view/tempo'
import { Pad } from '../view/Pad'
import { Now } from '../view/Now'
import { Strip } from '../view/Strip'
import { useHands } from '../view/hands'
import { holdText, plural, Session } from '../view/ui'
import { Mixing } from './Timer'

const WHITE_EDGES = [28, 30, 32, 34].flatMap(pieceOf)
const CENTRES = [4, 13, 22, 31, 40, 49]
const OTHERS = Array.from({ length: 54 }, (_, i) => i).filter((i) => !WHITE_EDGES.includes(i) && !CENTRES.includes(i))
const fours = (moves: Move[]) => Array.from({ length: Math.ceil(moves.length / 4) }, (_, i) => moves.slice(i * 4, i * 4 + 4))
const seen = () => seenFrom(live.cube, YELLOW_UP)

type Phase =
  | { name: 'mix'; moves: Move[]; text: string }
  | { name: 'plan' }
  | { name: 'done'; mine: Move[]; helped: boolean }

export function CrossPlan() {
  const goal = useProgress((s) => s.cross)
  const linked = useLink((s) => s.status === 'on')
  const [n, setN] = useState(0)
  const [phase, setPhase] = useState<Phase>(() => fresh())
  const [start, setStart] = useState<Cube | null>(null)
  const [held, setHeld] = useState<Hold>(YELLOW_UP)

  const mix = useCallback(() => {
    setN((x) => x + 1)
    setPhase(fresh())
  }, [])

  return (
    <Session title="Plan the cross" back="solve" talks={phase.name === 'mix'} over={<p className="tally">{holdText(phase.name === 'plan' ? held : YELLOW_UP)}</p>}>
      {phase.name === 'mix' && !linked && <Mixing key={n} moves={phase.moves} onReady={() => { setStart(seen()); setPhase({ name: 'plan' }) }} />}
      {phase.name === 'mix' && linked && (
        <Mix key={n} moves={phase.moves} text={phase.text} onReady={() => { setStart(seen()); setPhase({ name: 'plan' }) }} />
      )}
      {phase.name === 'plan' && start && (
        <Plan key={n} start={start} onHold={setHeld} onSkip={mix} onDone={(mine, helped) => {
          const best = crossSolution(start).length
          // One step up after a good one, one step down after a hard one
          const step = !helped && mine.length <= best + 1 ? 1 : helped || mine.length > best + 4 ? -1 : 0
          progress.getState().level(Math.max(2, Math.min(7, goal + step)))
          setPhase({ name: 'done', mine, helped })
        }} />
      )}
      {phase.name === 'done' && start && (
        <Compare start={start} mine={phase.mine} helped={phase.helped} onNext={mix} onRetry={() => {
          setN((x) => x + 1)
          setPhase({ name: 'mix', moves: simplify(invert(phase.mine)), text: 'Take your turns back, then try the same cross again.' })
        }} />
      )}
    </Session>
  )
}

const fresh = (): Phase => {
  const { cross } = progress.getState()
  return { name: 'mix', moves: crossMix(seen(), cross), text: `Mix with these moves. After that the cross is ${plural(cross, 'turn')} away.` }
}

function Mix({ moves, text, onReady }: { moves: Move[]; text: string; onReady: () => void }) {
  const parts = useMemo(() => fours(moves), [moves])
  const perform = usePerform(
    { key: 'mix', start: seen(), paths: shortcuts(moves), holds: [YELLOW_UP], dim: OTHERS, arrow: true },
    () => setTimeout(onReady, 400),
  )
  return (
    <div className="step">
      <p>{text}</p>
      <Now parts={parts} perform={perform} />
      <Pad onPress={perform.press} />
    </div>
  )
}

function Plan({ start, onHold, onDone, onSkip }: { start: Cube; onHold: (hold: Hold) => void; onDone: (mine: Move[], helped: boolean) => void; onSkip: () => void }) {
  const best = useMemo(() => crossSolution(start), [start])
  const hands = useHands()
  useEffect(() => onHold(hands.hold), [onHold, hands.hold])
  const [mine, setMine] = useState<Move[]>([])
  const [help, setHelp] = useState<Move[] | null>(null)
  const helped = useRef(false)

  useEffect(() => {
    cubeScene()?.focus(OTHERS)
    let turns: Move[] = []
    const stops = [
      live.onTurn(({ move }) => {
        const turn = toView(YELLOW_UP, move)
        // Two quarter turns of one face are one turn
        turns = simplify([...turns, turn])
        setMine(turns)
        if (helped.current) setHelp(crossSolution(seen()))
        if (!crossDone(seen())) return sound.step()
        sound.done()
        setTimeout(() => onDone(turns, helped.current), 600)
      }),
      live.onJump(onSkip),
    ]
    return () => stops.forEach((stop) => stop())
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one run per cross
  }, [])

  // Told for the way the cube is held now
  const way = useMemo(() => help?.map((m) => toView(hands.hold, toCore(YELLOW_UP, m))), [help, hands.hold])
  useEffect(() => {
    cubeScene()?.hint(way?.[0] ?? null)
    return () => cubeScene()?.hint(null)
  }, [way])

  return (
    <div className="step">
      <h2>{mine.length === 0 ? `${plural(best.length, 'turn')} away` : `${plural(mine.length, 'turn')} so far`}</h2>
      {way ? (
        <Strip parts={[way]} at={0} words />
      ) : (
        <p>Bring the four white edges to the bottom, each next to its own centre. Find all of them first and decide every turn before you start.</p>
      )}
      <Pad onPress={hands.press} onSpin={hands.spin} />
      <div className="foot quiet">
        {!help && <button type="button" onClick={() => { helped.current = true; setHelp(crossSolution(seen())) }}>Show the way from here</button>}
        <button type="button" onClick={onSkip}>Another cross</button>
      </div>
    </div>
  )
}

interface CompareProps {
  start: Cube
  mine: Move[]
  helped: boolean
  onNext(): void
  onRetry(): void
}

function Compare({ start, mine, helped, onNext, onRetry }: CompareProps) {
  const best = useMemo(() => crossSolution(start), [start])
  const linked = useLink((s) => s.status === 'on')
  const [at, setAt] = useState(-1)
  useEffect(() => live.onCircle(onNext), [onNext])
  useEffect(() => {
    if (at < 0 || at >= best.length) return
    let alive = true
    void (async () => {
      await new Promise((r) => setTimeout(r, at === 0 ? 1000 : tempo() * 0.4))
      if (!alive) return
      await cubeScene()?.turn(best[at], tempo())
      if (alive) setAt(at + 1)
    })()
    return () => {
      alive = false
    }
  }, [at, best])

  const watch = () => {
    const scene = cubeScene()
    scene?.show(apply(start, []))
    scene?.focus(OTHERS)
    setAt(0)
  }
  const extra = mine.length - best.length
  return (
    <div className="step">
      <h2>{helped ? 'Cross done, with help' : extra <= 0 ? `${plural(mine.length, 'turn')}, the shortest there is` : `You took ${mine.length}, the shortest way takes ${best.length}`}</h2>
      {at >= 0 && <Strip parts={[best]} at={at} words />}
      <div className="foot">
        <button type="button" className="primary" onClick={onNext}>Next cross</button>
        {(extra > 0 || helped) && <button type="button" className="second" onClick={onRetry}>Same one again</button>}
      </div>
      {linked && <small className="center">or turn any face a full circle for the next one</small>}
      <div className="foot quiet"><button type="button" onClick={watch}>Watch the shortest way</button></div>
    </div>
  )
}
