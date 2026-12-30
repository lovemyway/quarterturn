/** Algorithm practice: learning one case, reviewing what is due, and open-ended drills. */
import { Eye, RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BY_ID, CASES, SETS, type Case } from '../data/algs'
import { before, focus } from '../cube/cases'
import { apply, chunks, parse, write } from '../cube/moves'
import { plan, turnable } from '../cube/rep'
import { pick, shuffle } from '../cube/scramble'
import { clockText } from '../cube/splits'
import { progress, useProgress } from '../store/progress'
import { live } from '../store/live'
import { ui, type Scenario } from '../store/ui'
import { usePerform, type Finish } from '../view/perform'
import { cubeScene } from '../view/scene'
import { Pad } from '../view/Pad'
import { Now } from '../view/Now'
import { Strip } from '../view/Strip'
import { pretty } from '../data/words'
import { plural, Session } from '../view/ui'
import { Rounds } from './Lesson'
import type { Limited } from './Notation'
import { go, leave } from '../route'

export interface Rep {
  key: string
  id: string
  /** How much of the algorithm can be read */
  read: 'all' | 'half' | 'none'
  /** Quarter turns the top layer is off, so the case is seen from another side */
  angle: number
  /** Start after this many moves */
  from: number
}

let serial = 0
const rep = (id: string, read: Rep['read'], angle = 0, from = 0): Rep => ({ key: `${id}/${serial++}`, id, read, angle, from })

const algOf = (c: Case) => c.algs[progress.getState().cards[c.id]?.alg ?? 0] ?? c.algs[0]
const someAngle = (c: Case) => (turnable(c) ? pick([0, 1, 2, 3]) : 0)

const outcome = (f: Finish) => (f.slips === 0 ? `Clean, ${clockText(f.ms)} s` : `${plural(f.slips, 'slip')}, ${clockText(f.ms)} s`)

interface RunnerProps {
  rep: Rep
  /** Recognising the case is part of the exercise, so its name stays hidden until the end */
  guess?: boolean
  onResult(rep: Rep, finish: Finish, shown: boolean): void
}

function Runner({ rep: r, guess = false, onResult }: RunnerProps) {
  const c = BY_ID.get(r.id)!
  const task = useMemo(() => plan(c, algOf(c), r.angle, r.from), [c, r])
  const [peeked, setPeeked] = useState(false)
  const [finish, setFinish] = useState<Finish | null>(null)
  const seen = useRef(false)
  useEffect(() => {
    setPeeked(false)
    setFinish(null)
    seen.current = false
  }, [r])

  const dim = useMemo(() => focus(c.kind).flatMap((p, id) => (p === 'dim' ? [id] : [])), [task])
  const all = r.read === 'all' || peeked
  const perform = usePerform(
    { key: r.key, start: task.start, paths: task.paths, holds: task.holds, goal: r.from ? undefined : c.kind, dim, arrow: all },
    (f) => {
      setFinish(f)
      setTimeout(() => onResult(r, f, seen.current || r.read === 'all'), f.slips ? 1300 : 900)
    },
  )
  useEffect(() => live.onCircle(() => perform.phase !== 'done' && perform.restart()), [perform])

  // Someone took another route: show theirs once it is clear
  const same = perform.moves === task.paths[0] || perform.moves.join() === task.paths[0].join()
  const parts = same ? task.parts : [[...perform.moves]]

  return (
    <div className="step rep">
      <h2>{guess && !all && !finish ? 'You know this one' : c.name}</h2>
      {all ? <Now parts={parts} perform={perform} /> : (
        <Strip parts={parts} at={perform.at} undo={perform.undo} visible={(_, part) => (r.read === 'half' && part % 2 === 0) || !!finish} />
      )}
      <p className="outcome" role="status" data-good={finish?.slips === 0 || undefined}>{finish ? outcome(finish) : ''}</p>
      <Pad onPress={perform.press} more={task.parts.flat().some((m) => /[rMf]/.test(m))} />
      <div className="foot quiet">
        {!finish && <span>Yellow on top, any side in front</span>}
        {!all && <button type="button" onClick={() => { seen.current = true; setPeeked(true) }}><Eye aria-hidden />Show the moves</button>}
        <button type="button" onClick={perform.restart}><RotateCcw aria-hidden />Start over</button>
      </div>
    </div>
  )
}

const store = (r: Rep, f: Finish, shown: boolean) => {
  if (r.from === 0) progress.getState().record(r.id, { ms: f.ms, slips: f.slips, reading: r.read !== 'none', peeked: shown })
}

// ------------------------------------------------------------------ learning one case

/** Read it, read half of it, then do it blind and from other sides */
const LADDER: { read: Rep['read']; turned: boolean; text: string }[] = [
  { read: 'all', turned: false, text: 'Read along' },
  { read: 'all', turned: false, text: 'Read along' },
  { read: 'half', turned: false, text: 'Fill the gaps' },
  { read: 'half', turned: false, text: 'Fill the gaps' },
  { read: 'none', turned: false, text: 'From memory' },
  { read: 'none', turned: false, text: 'From memory' },
  { read: 'none', turned: true, text: 'From another side' },
  { read: 'none', turned: true, text: 'From another side' },
]

export function LearnCase({ id }: { id: string }) {
  const c = BY_ID.get(id)!
  const steps = useMemo(() => LADDER.filter((s) => turnable(c) || !s.turned), [c])
  const build = useCallback((i: number) => rep(id, steps[i].read, steps[i].turned ? pick([1, 2, 3]) : 0), [id, steps])
  const [at, setAt] = useState(0)
  const [current, setCurrent] = useState(() => build(0))
  const over = at >= steps.length

  const onResult = useCallback((r: Rep, f: Finish, shown: boolean) => {
    store(r, f, shown)
    const ok = f.slips === 0 && (r.read === 'all' || !shown)
    // A slip sends you one rung down, not back to the start
    const next = ok ? at + 1 : Math.max(0, at - 1)
    setAt(next)
    if (next < steps.length) setCurrent(build(next))
  }, [at, build, steps])

  return (
    <Session title={over ? 'Learned' : steps[at].text} progress={at / steps.length} back={`case-${id}`} talks={!over && steps[at].read === 'all'}
      over={!over && <Rounds of={steps.length} done={at} />}>
      {over ? <Learned c={c} onAgain={() => { setAt(4); setCurrent(build(4)) }} /> : <Runner rep={current} onResult={onResult} />}
    </Session>
  )
}

function Learned({ c, onAgain }: { c: Case; onAgain: () => void }) {
  const card = useProgress((s) => s.cards[c.id])
  const set = SETS.find((s) => s.cases.includes(c.id) && s.id !== 'triggers') ?? SETS.find((s) => s.cases.includes(c.id))!
  const cards = useProgress((s) => s.cards)
  const next = set.cases.find((id) => id !== c.id && !cards[id]?.reps)
  return (
    <div className="step">
      <h2>{c.name} from memory</h2>
      <p>
        {card?.best ? `Best so far ${clockText(card.best)} s. ` : ''}
        It comes back tomorrow, then after three days, then less and less often.
      </p>
      <div className="foot">
        {next && <button type="button" className="primary" onClick={() => go(`train-${next}`, true)}>Learn {BY_ID.get(next)!.name} next</button>}
        <button type="button" className={next ? 'second' : 'primary'} onClick={() => leave(`case-${c.id}`)}>Done</button>
      </div>
      <div className="foot quiet"><button type="button" onClick={onAgain}>A few more from memory</button></div>
    </div>
  )
}

// ------------------------------------------------------------------ review

export function Review({ limit = Infinity, onEnd }: Limited) {
  const [queue, setQueue] = useState<string[]>(() => {
    const { cards } = progress.getState()
    return shuffle(Object.keys(cards).filter((id) => BY_ID.has(id) && cards[id].reps > 0 && cards[id].due <= Date.now())).slice(0, limit)
  })
  const [total] = useState(queue.length)
  const [solid, setSolid] = useState(0)
  const tries = useRef<Record<string, number>>({})
  const [current, setCurrent] = useState<Rep | null>(() => (queue[0] ? rep(queue[0], 'none', someAngle(BY_ID.get(queue[0])!)) : null))

  const onResult = useCallback((r: Rep, f: Finish, shown: boolean) => {
    store(r, f, shown)
    const ok = f.slips === 0 && !shown
    if (ok) setSolid((n) => n + 1)
    // What went wrong comes back a few cases later in the same session. Not for ever when time is short.
    const rest = queue.slice(1)
    const again = (tries.current[r.id] = (tries.current[r.id] ?? 0) + 1)
    if (!ok && (limit === Infinity || again <= 2)) rest.splice(Math.min(3, rest.length), 0, r.id)
    setQueue(rest)
    setCurrent(rest[0] ? rep(rest[0], 'none', someAngle(BY_ID.get(rest[0])!)) : null)
  }, [queue, limit])

  const over = current === null
  useEffect(() => {
    if (over) onEnd?.()
  }, [over, onEnd])

  return (
    <Session title="Review" progress={total ? solid / total : 1} back="practice">
      {current ? <Runner guess rep={current} onResult={onResult} /> : (
        <div className="step">
          <h2>{total ? 'All reviewed' : 'Nothing is due'}</h2>
          <p>{total ? `${plural(total, 'case')} refreshed. The next ones come up when it is time.` : 'Learn a new case, or run a drill to stay warm.'}</p>
          <div className="foot">
            <button type="button" className="primary" onClick={() => go('algorithms', true)}>Learn a new case</button>
            <button type="button" className="second" onClick={() => leave('practice')}>Done</button>
          </div>
        </div>
      )}
    </Session>
  )
}

// ------------------------------------------------------------------ drills

const TITLES: Record<Scenario, string> = { recall: 'From memory', read: 'Read and turn', finish: 'Finish it' }

/** Cases to draw from: the chosen sets, or everything already started, or the first set */
export function poolCases(pool: readonly string[]): string[] {
  const { cards } = progress.getState()
  const known = Object.keys(cards).filter((id) => BY_ID.has(id))
  if (pool.length > 0) return [...new Set(SETS.filter((s) => pool.includes(s.id)).flatMap((s) => s.cases))]
  return known.length > 0 ? known : SETS[0].cases
}

export function Drill({ scenario, only }: { scenario: Scenario; only?: string }) {
  const cases = useMemo(() => (only ? [only] : poolCases(ui.getState().pool)), [only])
  const draw = useCallback((last?: string) => {
    const { cards } = progress.getState()
    const others = cases.length > 1 ? cases.filter((id) => id !== last) : cases
    // Shaky cases come up more often
    const weighted = others.flatMap((id) => {
      const card = cards[id]
      const weight = !card || card.reps < 3 ? 3 : card.slips / card.reps > 0.25 ? 3 : 1
      return Array.from({ length: weight }, () => id)
    })
    const id = pick(weighted)
    const c = BY_ID.get(id)!
    if (scenario === 'finish') {
      const parts = chunks(algOf(c))
      const cut = parts.length > 1 ? Math.floor(Math.random() * (parts.length - 1)) + 1 : 0
      const moves = parts.slice(0, cut).flat().length
      return rep(id, 'none', 0, moves || Math.floor(parts[0].length / 2))
    }
    return rep(id, scenario === 'read' ? 'all' : 'none', scenario === 'recall' ? someAngle(c) : 0)
  }, [cases, scenario])
  const [current, setCurrent] = useState(() => draw())
  const [count, setCount] = useState({ reps: 0, clean: 0 })

  const onResult = useCallback((r: Rep, f: Finish, shown: boolean) => {
    store(r, f, shown)
    setCount((n) => ({ reps: n.reps + 1, clean: n.clean + (f.slips === 0 ? 1 : 0) }))
    setCurrent(draw(r.id))
  }, [draw])

  return (
    <Session title={only ? BY_ID.get(only)!.name : TITLES[scenario]} back={only ? `case-${only}` : 'practice'} talks={scenario === 'read'}
      over={<p className="tally">{count.reps === 0 ? 'Go on as long as you like' : `${count.clean} of ${count.reps} clean`}</p>}>
      <Runner guess={!only && scenario === 'recall'} rep={current} onResult={onResult} />
      {only && <Times id={only} />}
    </Session>
  )
}

/** Last tries of one case as bars, newest on the right */
function Times({ id }: { id: string }) {
  const times = useProgress((s) => s.cards[id]?.times ?? NONE)
  if (times.length < 2) return null
  const top = Math.max(...times)
  const best = Math.min(...times)
  return (
    <div className="bars" role="img" aria-label={`Best ${clockText(best)} seconds, last ${clockText(times.at(-1)!)} seconds`}>
      <div>{times.map((t, i) => <i key={i} data-best={t === best || undefined} style={{ height: `${Math.max(8, (t / top) * 100)}%` }} />)}</div>
      <p>Best {clockText(best)} s, last {clockText(times.at(-1)!)} s</p>
    </div>
  )
}
const NONE: number[] = []

// ------------------------------------------------------------------ recognition quiz

export function WhichAlg() {
  const pool = useMemo(() => {
    const cases = poolCases(ui.getState().pool).map((id) => BY_ID.get(id)!)
    const usable = cases.filter((c) => c.kind !== 'free')
    return usable.length >= 4 ? usable : SETS.find((s) => s.id === 'oll2')!.cases.map((id) => BY_ID.get(id)!)
  }, [])
  const draw = useCallback((last?: Case) => {
    const c = pick(pool.filter((x) => x !== last))
    // Prefer cases you are learning as wrong answers, then any other of the same kind
    const alike = [pool, CASES].flatMap((list) => shuffle(list.filter((x) => x !== c && x.kind === c.kind)))
      .filter((x, i, all) => all.findIndex((y) => y.algs[0] === x.algs[0]) === i && x.algs[0] !== c.algs[0]).slice(0, 3)
    return { c, options: shuffle([c, ...alike]), angle: pick([0, 1, 2, 3]) }
  }, [pool])
  const [q, setQ] = useState(() => draw())
  const [chosen, setChosen] = useState<Case | null>(null)
  const [score, setScore] = useState({ asked: 0, right: 0 })

  useEffect(() => {
    const scene = cubeScene()
    let state = before(parse(algOf(q.c)))
    if (q.angle && q.c.kind !== 'f2l') state = apply(state, [write('U', q.angle)])
    scene?.show(state)
    scene?.focus(focus(q.c.kind).flatMap((p, id) => (p === 'dim' ? [id] : [])))
  }, [q])

  const answer = (c: Case) => {
    if (chosen) return
    setChosen(c)
    setScore((s) => ({ asked: s.asked + 1, right: s.right + (c === q.c ? 1 : 0) }))
    setTimeout(() => {
      setChosen(null)
      setQ(draw(q.c))
    }, c === q.c ? 900 : 2600)
  }

  return (
    <Session title="Which algorithm?" back="practice"
      over={<p className="tally">{score.asked ? `${score.right} of ${score.asked} right` : 'Drag the cube to look around'}</p>}>
      <div className="step">
        <h2>{chosen ? q.c.name : 'What solves this?'}</h2>
        <div className="options algs">
          {q.options.map((c) => (
            <button key={c.id} type="button" disabled={!!chosen} onClick={() => answer(c)}
              data-mark={!chosen ? undefined : c === q.c ? 'right' : c === chosen ? 'wrong' : 'off'}>
              {pretty(algOf(c))}
            </button>
          ))}
        </div>
      </div>
    </Session>
  )
}
