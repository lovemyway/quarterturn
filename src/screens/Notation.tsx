/** Drills for reading moves, in five different directions. */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { invert, solved, type Move } from '../cube/moves'
import { YELLOW_UP, type Hold } from '../cube/hold'
import { pick, sequence, shuffle } from '../cube/scramble'
import { describe, pretty } from '../data/words'
import { progress, useProgress } from '../store/progress'
import { sound } from '../sound'
import { cubeScene } from '../view/scene'
import { tempo } from '../view/tempo'
import { usePerform, type Finish } from '../view/perform'
import { Pad } from '../view/Pad'
import { Strip } from '../view/Strip'
import { Session } from '../view/ui'

const PLAIN: Move[] = ['R', "R'", 'U', "U'", 'F', "F'", 'L', "L'", 'D', "D'", 'B', "B'"]
const DOUBLE: Move[] = ['R2', 'U2', 'F2', 'L2', 'D2', 'B2']
const WIDE: Move[] = ['r', "r'", 'M', "M'"]

/** Letters unlock as you get the earlier ones right; slow and missed ones come up more often */
function nextMove(last?: Move): Move {
  const { reading } = progress.getState()
  const known = (list: Move[]) => list.every((m) => (reading[m]?.right ?? 0) >= 2)
  const open = [...PLAIN.slice(0, 4)]
  if (known(open)) open.push(...PLAIN.slice(4, 8))
  if (known(open)) open.push(...PLAIN.slice(8))
  if (known(open)) open.push(...DOUBLE)
  if (known(open)) open.push(...WIDE)
  const weighted = open.filter((m) => m !== last).flatMap((m) => {
    const r = reading[m]
    const weight = !r ? 4 : 1 + Math.min(4, (3 * r.wrong) / (r.right + 1)) + Math.min(3, r.ms / 1500)
    return Array.from({ length: Math.round(weight) }, () => m)
  })
  return pick(weighted)
}

/** After an M or a small letter some people keep the new hold, others go back to yellow up. Accept both. */
const holdsFor = (hold: Hold): Hold[] => (hold.join() === YELLOW_UP.join() ? [hold] : [hold, YELLOW_UP])

/** As part of the day's practice a drill ends after so many */
export interface Limited {
  limit?: number
  onEnd?: () => void
}

function Score({ streak }: { streak: number }) {
  return <p className="tally">{streak === 0 ? 'Take your time, speed comes later' : `${streak} in a row`}</p>
}

/** One letter at a time. `mode` decides whether you do it or undo it. */
export function TurnIt({ mode, limit = Infinity, onEnd }: { mode: 'do' | 'undo' } & Limited) {
  const [q, setQ] = useState<{ n: number; move: Move; hold: Hold }>(() => ({ n: 0, move: nextMove(), hold: YELLOW_UP }))
  const [streak, setStreak] = useState(0)
  const [help, setHelp] = useState(false)
  const target = mode === 'do' ? [q.move] : invert([q.move])

  // The undo drill shows the move first, so there is something to undo
  const [ready, setReady] = useState(mode === 'do')
  useEffect(() => {
    if (mode === 'do') return
    setReady(false)
    const scene = cubeScene()
    scene?.hint(null)
    if (!scene) return setReady(true)
    void scene.turn(q.move, tempo()).then(() => setReady(true))
  }, [q, mode])

  const onDone = useCallback((f: Finish) => {
    const right = f.slips === 0 && !help
    progress.getState().read(target[0], right, Math.min(8000, f.look))
    setStreak((s) => (right ? s + 1 : 0))
    setTimeout(() => {
      if (q.n + 1 >= limit) return onEnd?.()
      setHelp(false)
      setQ({ n: q.n + 1, move: nextMove(q.move), hold: f.hold })
    }, f.slips ? 700 : 260)
  }, [q, help, target, limit, onEnd])

  return (
    <Session title={mode === 'do' ? 'Turn what you read' : 'Undo the turn'} back="practice" over={<Score streak={streak} />}>
      <div className="step">
        {ready ? (
          <Single key={q.n} q={q} target={target} mode={mode} help={help} onHelp={() => setHelp(true)} onDone={onDone} />
        ) : <p className="letter">{pretty(q.move)}</p>}
      </div>
    </Session>
  )
}

interface SingleProps {
  q: { n: number; move: Move; hold: Hold }
  target: Move[]
  mode: 'do' | 'undo'
  help: boolean
  onHelp(): void
  onDone(f: Finish): void
}

function Single({ q, target, mode, help, onHelp, onDone }: SingleProps) {
  const perform = usePerform(
    { key: String(q.n), start: q.n === 0 && mode === 'do' ? solved() : undefined, paths: [target], holds: holdsFor(q.hold), arrow: help },
    onDone,
  )
  const slipped = perform.undo.length > 0
  return (
    <>
      <p className="letter" data-done={perform.phase === 'done' || undefined} data-slipped={slipped || undefined}>{pretty(q.move)}</p>
      <p className="say" role="status">
        {slipped ? `That was a different turn. Take back ${perform.undo.map(pretty).join(' ')}`
          : help ? describe(target[0])
          : mode === 'undo' ? 'Now turn it back' : ' '}
      </p>
      <Pad onPress={perform.press} more={/[rM]/.test(target[0])} />
      <div className="foot quiet"><button type="button" onClick={onHelp} disabled={help}>Show me</button></div>
    </>
  )
}

/** The cube turns, you name it */
export function NameIt() {
  const draw = useCallback((last?: Move) => {
    const move = nextMove(last)
    const near = [invert([move])[0], ...shuffle([...PLAIN, ...DOUBLE])].filter((m) => m !== move)
    return { move, options: shuffle([move, ...[...new Set(near)].slice(0, 3)]) }
  }, [])
  const [q, setQ] = useState(() => draw())
  const [chosen, setChosen] = useState<Move | null>(null)
  const [streak, setStreak] = useState(0)
  const [asked, setAsked] = useState(() => performance.now())

  useEffect(() => {
    let alive = true
    const scene = cubeScene()
    scene?.show(solved())
    void (async () => {
      while (alive && scene) {
        await new Promise((r) => setTimeout(r, 350))
        if (!alive) return
        await scene.turn(q.move, tempo())
        await new Promise((r) => setTimeout(r, 1100))
        if (alive) scene.show(solved())
      }
    })()
    return () => {
      alive = false
      scene?.clear()
    }
  }, [q])

  const answer = (m: Move) => {
    if (chosen) return
    const right = m === q.move
    setChosen(m)
    progress.getState().read(q.move, right, Math.min(8000, performance.now() - asked))
    setStreak((s) => (right ? s + 1 : 0))
    if (right) sound.done()
    else sound.slip()
    setTimeout(() => {
      setChosen(null)
      setQ(draw(q.move))
      setAsked(performance.now())
    }, right ? 600 : 1800)
  }

  return (
    <Session title="Name what you see" back="practice" over={<Score streak={streak} />}>
      <div className="step">
        <h2>{chosen ? describe(q.move) : 'Which move is this?'}</h2>
        <div className="options letters">
          {q.options.map((m) => (
            <button key={m} type="button" disabled={!!chosen} onClick={() => answer(m)}
              data-mark={!chosen ? undefined : m === q.move ? 'right' : m === chosen ? 'wrong' : 'off'}>{pretty(m)}</button>
          ))}
        </div>
      </div>
    </Session>
  )
}

const groups = (moves: Move[]) => Array.from({ length: Math.ceil(moves.length / 4) }, (_, i) => moves.slice(i * 4, i * 4 + 4))

/** A new random line every time */
export function ReadLine({ limit = Infinity, onEnd }: Limited) {
  const [q, setQ] = useState(() => ({ n: 0, moves: sequence(8), hold: YELLOW_UP as Hold }))
  const [last, setLast] = useState('')
  const parts = useMemo(() => groups(q.moves), [q])
  const perform = usePerform(
    { key: String(q.n), start: q.n === 0 ? solved() : undefined, paths: [q.moves], holds: holdsFor(q.hold) },
    (f) => {
      setLast(`${(f.ms / 1000 / q.moves.length).toFixed(2)} s per move${f.slips ? '' : ', no slip'}`)
      // Longer lines once a line went well
      const length = Math.min(20, q.moves.length + (f.slips === 0 ? 2 : 0))
      setTimeout(() => (q.n + 1 >= limit ? onEnd?.() : setQ({ n: q.n + 1, moves: sequence(length), hold: f.hold })), 900)
    },
  )
  return (
    <Session title="Read a line" back="practice" over={<p className="tally">{last || 'Lines grow when you make no slip'}</p>}>
      <div className="step">
        <Strip parts={parts} at={perform.at} undo={perform.undo} words />
        <Pad onPress={perform.press} />
        <div className="foot quiet"><button type="button" onClick={() => setQ({ ...q, n: q.n + 1, moves: sequence(q.moves.length) })}>Another line</button></div>
      </div>
    </Session>
  )
}

/** Look, keep it in your head, turn. The skill behind every algorithm. */
export function KeepIt() {
  const best = useProgress((s) => s.memory)
  const [q, setQ] = useState(() => ({ n: 0, moves: sequence(3, ['R', 'U', 'F'], [1, 3]), hold: YELLOW_UP as Hold }))
  const [hidden, setHidden] = useState(false)
  const parts = useMemo(() => groups(q.moves), [q])
  useEffect(() => {
    setHidden(false)
    const timer = setTimeout(() => setHidden(true), 900 + q.moves.length * 650)
    return () => clearTimeout(timer)
  }, [q])
  const perform = usePerform(
    { key: String(q.n), start: q.n === 0 ? solved() : undefined, paths: [q.moves], holds: holdsFor(q.hold) },
    (f) => {
      if (f.slips === 0) progress.getState().remember(Math.max(best, q.moves.length))
      const length = Math.max(2, Math.min(14, q.moves.length + (f.slips === 0 ? 1 : -1)))
      setTimeout(() => setQ({ n: q.n + 1, moves: sequence(length, length < 5 ? ['R', 'U', 'F'] : undefined, length < 7 ? [1, 3] : undefined), hold: f.hold }), 900)
    },
  )
  return (
    <Session title="Keep it in your head" back="practice" over={<p className="tally">Longest so far: {best} moves</p>}>
      <div className="step">
        <h2>{hidden || perform.at > 0 ? 'Now turn it' : 'Remember this'}</h2>
        <Strip parts={parts} at={perform.at} undo={perform.undo} visible={() => (!hidden && perform.at === 0) || perform.phase === 'done'} />
        <Pad onPress={perform.press} />
        <div className="foot quiet"><button type="button" onClick={() => setQ({ ...q, n: q.n + 1 })}>Look again</button></div>
      </div>
    </Session>
  )
}
