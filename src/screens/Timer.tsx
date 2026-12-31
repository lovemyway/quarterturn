import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apply, fromFacelets, isSolved, solved, toFacelets, type Cube, type Move } from '../cube/moves'
import { seenFrom, toView, YELLOW_UP } from '../cube/hold'
import { scramble } from '../cube/scramble'
import { average, clockText, faced, splits, type Split, type TimedTurn } from '../cube/splits'
import { level, LEVELS } from '../cube/schedule'
import { BY_ID } from '../data/algs'
import { live, type LiveTurn } from '../store/live'
import { progress, useProgress, type Solve } from '../store/progress'
import { alignGyro } from '../view/CubeView'
import { useLink } from '../bluetooth/link'
import { CaseArt } from '../view/CaseArt'
import { mixOnScreen, useHands } from '../view/hands'
import { cubeScene } from '../view/scene'
import { usePerform } from '../view/perform'
import { Pad } from '../view/Pad'
import { Now } from '../view/Now'
import { Strip } from '../view/Strip'
import { holdText, plural, Session } from '../view/ui'
import { go, leave } from '../route'
import { sound } from '../sound'

const fours = (moves: Move[]) => Array.from({ length: Math.ceil(moves.length / 4) }, (_, i) => moves.slice(i * 4, i * 4 + 4))

type Phase = 'mix' | 'look' | 'solve' | 'done'

export function Timer() {
  const linked = useLink((s) => s.status === 'on')
  const [onScreen, setOnScreen] = useState(false)
  return linked || onScreen ? <SmartTimer linked={linked} /> : <HandTimer onScreen={() => setOnScreen(true)} />
}

// ------------------------------------------------------------------ the cube keeps the time

function SmartTimer({ linked }: { linked: boolean }) {
  const [n, setN] = useState(0)
  const [phase, setPhase] = useState<Phase>('mix')
  const [result, setResult] = useState<Solve | null>(null)
  const moves = useMemo(() => scramble(), [n]) // eslint-disable-line react-hooks/exhaustive-deps -- a new one each round

  const again = useCallback(() => {
    setResult(null)
    setPhase('mix')
    setN((x) => x + 1)
  }, [])

  return (
    <Session title={{ mix: 'Mix the cube', look: 'Ready', solve: 'Solving', done: 'Solved' }[phase]} back="solve" gyro={phase !== 'mix'} talks={phase === 'mix'}>
      {phase === 'mix' && (linked ? <Mix key={n} moves={moves} onReady={() => setPhase('look')} /> : <Mixing key={n} moves={moves} onReady={() => setPhase('look')} />)}
      {(phase === 'look' || phase === 'solve') && (
        <Run scramble={moves} linked={linked} onStart={() => setPhase('solve')} onDone={(s) => { setResult(s); setPhase('done') }} onGiveUp={again} />
      )}
      {phase === 'done' && result && <Done solve={result} onAgain={again} />}
    </Session>
  )
}

function Mix({ moves, onReady }: { moves: Move[]; onReady: () => void }) {
  const parts = useMemo(() => fours(moves), [moves])
  const mixed = useMixed()
  const perform = usePerform(
    { key: 'mix', start: seenFrom(live.cube, YELLOW_UP), paths: [moves], holds: [YELLOW_UP], arrow: true },
    () => setTimeout(onReady, 500),
  )
  return (
    <div className="step">
      <Now parts={parts} perform={perform} />
      <p>{holdText(YELLOW_UP)}. It does not have to be solved first.</p>
      <Pad onPress={perform.press} />
      <div className="foot quiet">
        <button type="button" disabled={!mixed} onClick={onReady}>Already mixed, start from here</button>
      </div>
    </div>
  )
}

/** The cube on screen needs no hands for that */
export function Mixing({ moves, onReady }: { moves: Move[]; onReady: () => void }) {
  useEffect(() => {
    let wanted = true
    void mixOnScreen(moves).then(() => wanted && onReady())
    return () => void (wanted = false)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- once
  return <div className="step"><h2>Mixing</h2></div>
}

function useMixed() {
  const [mixed, set] = useState(() => !isSolved(live.cube))
  useEffect(() => {
    const look = () => set(!isSolved(live.cube))
    const stops = [live.onTurn(look), live.onJump(look)]
    return () => stops.forEach((s) => s())
  }, [])
  return mixed
}

interface RunProps {
  scramble: Move[]
  linked: boolean
  onStart(): void
  onDone(solve: Solve): void
  onGiveUp(): void
}

function Run({ scramble: moves, linked, onStart, onDone, onGiveUp }: RunProps) {
  const hands = useHands(YELLOW_UP, true, 90)
  const face = useRef<HTMLParagraphElement>(null)
  const callbacks = useRef({ onStart, onDone })
  callbacks.current = { onStart, onDone }

  useEffect(() => {
    const scene = cubeScene()
    const start: Cube = live.cube
    const turns: LiveTurn[] = []
    let began = 0
    let frame = 0
    scene?.focus()
    alignGyro()

    const run = () => {
      if (face.current) face.current.textContent = clockText(performance.now() - began)
      frame = requestAnimationFrame(run)
    }
    const stop = live.onTurn((turn) => {
      if (turns.length === 0) {
        began = performance.now()
        run()
        callbacks.current.onStart()
      }
      turns.push(turn)
      if (!isSolved(live.cube)) return
      stop()
      cancelAnimationFrame(frame)
      sound.done()
      const timed: TimedTurn[] = turns.map((t) => ({ move: t.move, at: Math.max(0, Math.round(t.time - turns[0].time)) }))
      const solve: Solve = {
        id: Date.now().toString(36), at: Date.now(), ms: timed.at(-1)!.at,
        start: toFacelets(start), turns: timed.map((t) => `${t.move}:${t.at}`).join(' '),
        splits: splits(start, timed), scramble: moves.join(' '),
      }
      progress.getState().addSolve(solve)
      callbacks.current.onDone(solve)
    })
    return () => {
      stop()
      cancelAnimationFrame(frame)
    }
  }, [moves])

  return (
    <div className="step">
      <p className="clock" ref={face}>0.00</p>
      <p>
        Look as long as you want. The clock starts with your first turn and stops when the cube is solved.
        {!linked && ' Swipe the layers, and drag beside the cube to turn it around.'}
      </p>
      <Pad onPress={hands.press} onSpin={hands.spin} />
      <div className="foot quiet"><button type="button" onClick={onGiveUp}>Stop and mix again</button></div>
    </div>
  )
}

function Done({ solve, onAgain }: { solve: Solve; onAgain: () => void }) {
  useEffect(() => live.onCircle(onAgain), [onAgain])
  const linked = useLink((s) => s.status === 'on')
  return (
    <div className="step">
      <Verdict solve={solve} />
      {solve.splits && solve.splits.length > 0 && <Splits list={solve.splits} />}
      <CameUp solve={solve} />
      <div className="foot">
        <button type="button" className="primary" onClick={onAgain}>Next solve</button>
        {solve.turns && <button type="button" className="second" onClick={() => go(`replay-${solve.id}`)}>Watch it again</button>}
      </div>
      {linked && <small className="center">or turn any face a full circle for the next one</small>}
    </div>
  )
}

function Verdict({ solve }: { solve: Solve }) {
  const times = useProgress((s) => s.solves)
  const all = times.map((s) => s.ms)
  const earlier = times.filter((s) => s.id !== solve.id).map((s) => s.ms)
  const best = earlier.length > 0 && solve.ms < Math.min(...earlier)
  const five = average(all, 5)
  return (
    <>
      <p className="clock">{clockText(solve.ms)}</p>
      <p>
        {best ? 'Your best so far. ' : earlier.length === 0 ? 'Your first time on the clock. ' : ''}
        {five !== null && `Average of the last five: ${clockText(five)}.`}
      </p>
    </>
  )
}

/** Looking and turning time of every part, on one scale */
export function Splits({ list }: { list: Split[] }) {
  const longest = Math.max(...list.map((s) => s.look + s.turn))
  const slowest = list.reduce((a, b) => (b.look + b.turn > a.look + a.turn ? b : a))
  return (
    <div className="splits">
      <p className="key"><i className="look" />looking <i className="turn" />turning</p>
      <dl>
        {list.map((s) => (
          <div key={s.name}>
            <dt>{s.name}</dt>
            <dd>
              <span className="bar" title={`${clockText(s.look)} s looking, ${clockText(s.turn)} s turning`}>
                <i className="look" style={{ width: `${(s.look / longest) * 100}%` }} />
                <i className="turn" style={{ width: `${(s.turn / longest) * 100}%` }} />
              </span>
              <b>{clockText(s.look + s.turn)}</b>
              <small>{plural(s.turns, 'turn')}</small>
            </dd>
          </div>
        ))}
      </dl>
      {list.length > 1 && (
        <p>
          {slowest.name === 'Cross'
            ? 'The cross took longest. Plan it before your first turn: looking costs nothing while the clock stands still.'
            : slowest.look > slowest.turn
              ? `Most time went into looking for the first move of “${slowest.name}”. Drill recognising its cases.`
              : `“${slowest.name}” took longest. Drill its algorithms from memory.`}
        </p>
      )}
    </div>
  )
}

/** The last-layer cases of this solve, each with the one algorithm that does it */
function CameUp({ solve }: { solve: Solve }) {
  const cards = useProgress((s) => s.cards)
  const cases = useMemo(() => {
    const start = solve.start && fromFacelets(solve.start)
    return start && solve.turns ? faced(start, readTurns(solve.turns)).map((id) => BY_ID.get(id)!) : []
  }, [solve])
  if (cases.length === 0) return null
  return (
    <div className="came-up">
      <h3>{cases.length === 1 ? 'This case came up' : 'These cases came up'}</h3>
      <ul>
        {cases.map((c) => (
          <li key={c.id}>
            <button type="button" onClick={() => go(`case-${c.id}`)}>
              <CaseArt item={c} alg={cards[c.id]?.alg ?? 0} />
              <span>
                <b>{c.name}</b>
                {c.kind === 'oll' ? 'One algorithm makes this top yellow.' : 'One algorithm finishes the cube from here.'}
                <small>{level(cards[c.id]) === 0 ? 'Learn it' : LEVELS[level(cards[c.id])]}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

// ------------------------------------------------------------------ any cube, timed by hand

function HandTimer({ onScreen }: { onScreen: () => void }) {
  const [moves, setMoves] = useState(scramble)
  const [phase, setPhase] = useState<'mix' | 'solve' | 'done'>('mix')
  const [result, setResult] = useState<Solve | null>(null)
  const face = useRef<HTMLParagraphElement>(null)
  const began = useRef(0)

  useEffect(() => {
    const scene = cubeScene()
    scene?.show(solved())
    moves.forEach((m) => void scene?.turn(m, 160))
  }, [moves])

  useEffect(() => {
    if (phase !== 'solve') return
    let frame = 0
    const run = () => {
      if (face.current) face.current.textContent = clockText(performance.now() - began.current)
      frame = requestAnimationFrame(run)
    }
    run()
    return () => cancelAnimationFrame(frame)
  }, [phase])

  const tap = useCallback(() => {
    if (phase === 'mix') {
      began.current = performance.now()
      setPhase('solve')
    } else if (phase === 'solve') {
      const solve: Solve = { id: Date.now().toString(36), at: Date.now(), ms: Math.round(performance.now() - began.current), scramble: moves.join(' ') }
      progress.getState().addSolve(solve)
      setResult(solve)
      setPhase('done')
    } else {
      setMoves(scramble())
      setPhase('mix')
    }
  }, [phase, moves])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || (e.target as HTMLElement).closest('button')) return
      e.preventDefault()
      tap()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [tap])

  return (
    <Session title={{ mix: 'Mix the cube', solve: 'Solving', done: 'Solved' }[phase]} back="solve">
      <div className="step">
        {phase === 'mix' && (
          <>
            <p>{holdText(YELLOW_UP)}. Start from a solved cube; it should end up like the picture.</p>
            <Strip parts={fours(moves)} at={-1} />
          </>
        )}
        {phase === 'solve' && <p className="clock" ref={face}>0.00</p>}
        {phase === 'done' && result && <Verdict solve={result} />}
        <button type="button" className="primary huge" onClick={tap}>{{ mix: 'Start', solve: 'Stop', done: 'Next solve' }[phase]}</button>
        {phase === 'mix' && (
          <div className="foot quiet">
            <button type="button" onClick={() => setMoves(scramble())}>Another scramble</button>
          </div>
        )}
        {phase === 'mix' && <button type="button" className="second" onClick={onScreen}>No cube at hand? Solve on screen</button>}
      </div>
    </Session>
  )
}

// ------------------------------------------------------------------ replay

const readTurns = (text: string): TimedTurn[] =>
  text.split(' ').filter(Boolean).map((t) => {
    const [move, at] = t.split(':')
    return { move, at: Number(at) }
  })

export function Replay({ id }: { id: string }) {
  const solve = useProgress((s) => s.solves.find((x) => x.id === id))
  const turns = useMemo(() => (solve?.turns ? readTurns(solve.turns) : []), [solve])
  const start = useMemo(() => (solve?.start && fromFacelets(solve.start)) || solved(), [solve])
  const view = useMemo(() => turns.map((t) => toView(YELLOW_UP, t.move)), [turns])
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [slow, setSlow] = useState(false)
  const end = turns.at(-1)?.at ?? 0
  const clock = useRef(0)
  const shown = useRef(-1)

  const seek = useCallback((to: number) => {
    clock.current = to
    shown.current = turns.filter((t) => t.at <= to).length
    cubeScene()?.show(apply(seenFrom(start, YELLOW_UP), view.slice(0, shown.current)))
    setTime(to)
  }, [start, turns, view])

  useEffect(() => seek(-600), [seek])

  useEffect(() => {
    if (!playing) return
    let frame = 0
    let last = performance.now()
    const run = (now: number) => {
      clock.current += (now - last) * (slow ? 0.4 : 1)
      last = now
      while (shown.current < turns.length && turns[shown.current].at <= clock.current) {
        void cubeScene()?.turn(view[shown.current], slow ? 260 : 110)
        shown.current++
      }
      setTime(Math.min(clock.current, end))
      if (clock.current > end + 300) setPlaying(false)
      else frame = requestAnimationFrame(run)
    }
    frame = requestAnimationFrame(run)
    return () => cancelAnimationFrame(frame)
  }, [playing, slow, end, turns, view])

  if (!solve?.turns) return <Session title="Replay" back="progress"><div className="step"><h2>This solve has no recorded turns</h2></div></Session>
  const over = time >= end
  return (
    <Session title="Replay" back="progress">
      <div className="step">
        <p className="clock">{clockText(Math.max(0, time))}</p>
        <input type="range" aria-label="Position in the solve" min={0} max={end} value={Math.max(0, time)} onChange={(e) => { setPlaying(false); seek(Number(e.target.value)) }} />
        <div className="foot">
          <button type="button" className="primary" onClick={() => { if (over) seek(-300); setPlaying(over || !playing) }}>{over ? 'Play again' : playing ? 'Pause' : 'Play'}</button>
          <button type="button" className="second" aria-pressed={slow} onClick={() => setSlow(!slow)}>{slow ? 'Full speed' : 'Slow motion'}</button>
        </div>
        {solve.splits && solve.splits.length > 0 && <Splits list={solve.splits} />}
        <CameUp solve={solve} />
        <p className="fine">{plural(turns.length, 'turn')}, {(turns.length / Math.max(0.001, end / 1000)).toFixed(1)} per second</p>
        <div className="foot quiet">
          <button type="button" onClick={() => { progress.getState().removeSolve(solve.id); leave('progress') }}>Delete this solve</button>
        </div>
      </div>
    </Session>
  )
}
