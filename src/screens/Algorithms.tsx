import { ChevronLeft, ChevronRight, Pause, Play, StepBack, StepForward } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BY_ID, SETS, type AlgSet } from '../data/algs'
import { before, focus } from '../cube/cases'
import { apply, chunks, parse } from '../cube/moves'
import { level, LEVELS } from '../cube/schedule'
import { clockText } from '../cube/splits'
import { progress, useProgress } from '../store/progress'
import { cubeScene } from '../view/scene'
import { CaseArt } from '../view/CaseArt'
import { usePath } from '../view/onward'
import { Strip } from '../view/Strip'
import { Page, plural, Session } from '../view/ui'
import { spotPair, spotTop } from '../data/spot'
import { pretty } from '../data/words'
import { go, leave } from '../route'

export function Algorithms() {
  const { spot } = usePath()
  const cards = useProgress((s) => s.cards)
  return (
    <Page title="Algorithms">
      {spot && spot.stage < 3 && (
        <aside className="later">
          <p>You do not need this page yet. The few algorithms a first solve takes are taught on your path, each in its step.</p>
          <button type="button" onClick={() => go('learn')}>To your path</button>
        </aside>
      )}
      <ul className="sets">
        {SETS.map((set) => (
          <li key={set.id}>
            <button type="button" onClick={() => go(`set-${set.id}`)}>
              <CaseArt item={cover(set)} />
              <span>
                <b>{set.name}</b>
                {set.about}
                <Mastery set={set} cards={cards} />
              </span>
              <ChevronRight aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </Page>
  )
}

const cover = (set: AlgSet) => ({ triggers: 'tr-right', layers: 'lbl-edge-right', oll2: 'oll-27', pll2: 'pll-t', f2l: 'f2l-1', oll: 'oll-33', pll: 'pll-ua' })[set.id] ?? set.cases[0]

/** How far a set has come: one segment per level, filled from the best known down */
export function Mastery({ set, cards }: { set: AlgSet; cards: ReturnType<typeof progress.getState>['cards'] }) {
  const counts = [4, 3, 2, 1].map((l) => set.cases.filter((id) => level(cards[id]) === l).length)
  const known = counts[0] + counts[1] + counts[2]
  return (
    <span className="mastery">
      <span aria-hidden>{counts.map((n, i) => n > 0 && <i key={i} data-level={4 - i} style={{ flexGrow: n }} />)}<i style={{ flexGrow: set.cases.length - known - counts[3] }} /></span>
      <small>{known} of {set.cases.length} remembered</small>
    </span>
  )
}

export function SetPage({ id }: { id: string }) {
  const set = SETS.find((s) => s.id === id) ?? SETS[0]
  const cards = useProgress((s) => s.cards)
  const groups = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const c of set.cases) {
      // Two-look sets borrow cases from the full ones, so their groups follow the two looks
      const g = set.id === 'pll2' ? (['pll-t', 'pll-y'].includes(c) ? 'First look: corners' : 'Second look: edges')
        : set.id === 'oll2' ? (c.startsWith('oll-2') ? 'Second look: corners' : 'First look: yellow cross') : BY_ID.get(c)!.group
      map.set(g, [...(map.get(g) ?? []), c])
    }
    return [...map]
  }, [set])
  const next = set.cases.find((c) => !cards[c]?.reps)

  return (
    <main className="page">
      <header className="top">
        <button type="button" className="icon" aria-label="Back" onClick={() => leave('algorithms')}><ChevronLeft /></button>
        <h1>{set.name}</h1>
      </header>
      <p className="lead">{set.about}</p>
      {next && <button type="button" className="primary wide" onClick={() => go(`train-${next}`)}>Learn {BY_ID.get(next)!.name}</button>}
      {groups.map(([name, ids]) => (
        <section key={name} className="cases">
          <h2>{name}</h2>
          <ul>
            {ids.map((c) => {
              const l = level(cards[c])
              return (
                <li key={c}>
                  <button type="button" onClick={() => go(`case-${c}`)}>
                    <CaseArt item={c} alg={cards[c]?.alg ?? 0} />
                    <b>{BY_ID.get(c)!.name}</b>
                    {l > 0 && <small data-level={l}>{LEVELS[l]}</small>}
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </main>
  )
}

export function CasePage({ id }: { id: string }) {
  const c = BY_ID.get(id) ?? BY_ID.get('tr-right')!
  const card = useProgress((s) => s.cards[c.id])
  const tempo = useProgress((s) => s.settings.tempo)
  const [alg, setAlg] = useState(card?.alg ?? 0)
  const text = c.algs[alg] ?? c.algs[0]
  const parts = useMemo(() => chunks(text), [text])
  const moves = useMemo(() => parts.flat(), [parts])
  const start = useMemo(() => before(parse(text)), [text])
  // Hints are written for the first algorithm; the others may start from another side
  const spot = c.hint && alg === 0 ? c.hint : c.kind === 'f2l' ? spotPair(start) : c.kind === 'oll' ? spotTop(start) : ''
  const [at, setAt] = useState(0)
  const [playing, setPlaying] = useState(false)
  const run = useRef(0)

  const jump = useCallback((to: number) => {
    run.current++
    setPlaying(false)
    cubeScene()?.show(apply(start, moves.slice(0, to)))
    setAt(to)
  }, [start, moves])

  useEffect(() => {
    cubeScene()?.focus(focus(c.kind).flatMap((p, i) => (p === 'dim' ? [i] : [])))
    jump(0)
    const counter = run
    return () => void counter.current++
  }, [c, jump])

  useEffect(() => {
    cubeScene()?.hint(!playing && progress.getState().settings.arrows ? moves[at] ?? null : null)
  }, [at, playing, moves])

  const play = async () => {
    if (playing) return jump(at)
    const mine = ++run.current
    const scene = cubeScene()
    let i = at >= moves.length ? 0 : at
    if (i === 0) {
      scene?.show(start)
      setAt(0)
    }
    setPlaying(true)
    for (; i < moves.length; i++) {
      await scene?.turn(moves[i], tempo)
      await new Promise((r) => setTimeout(r, tempo * 0.35))
      if (run.current !== mine) return
      setAt(i + 1)
    }
    setPlaying(false)
  }
  const forward = () => {
    if (at >= moves.length) return
    run.current++
    setPlaying(false)
    void cubeScene()?.turn(moves[at], Math.min(500, tempo))
    setAt(at + 1)
  }

  const l = level(card)
  return (
    <Session title={c.name} back="algorithms">
      <div className="step">
        {spot && <p>{spot}</p>}
        <Strip parts={parts} at={at} words onPick={jump} />
        <div className="player">
          <button type="button" className="icon" aria-label="One move back" disabled={at === 0} onClick={() => jump(at - 1)}><StepBack /></button>
          <button type="button" className="icon play" aria-label={playing ? 'Pause' : 'Play'} onClick={() => void play()}>{playing ? <Pause /> : <Play />}</button>
          <button type="button" className="icon" aria-label="One move on" disabled={at >= moves.length} onClick={forward}><StepForward /></button>
          <label>
            <span>Slow</span>
            <input type="range" id="pace" aria-label="Speed" min={-1600} max={-160} step={20} value={-tempo} onChange={(e) => progress.getState().set({ tempo: -Number(e.target.value) })} />
            <span>Fast</span>
          </label>
        </div>
        <div className="foot">
          <button type="button" className="primary" onClick={() => go(`train-${c.id}`)}>{l === 0 ? 'Learn it' : 'Go through it again'}</button>
          <button type="button" className="second" onClick={() => go(`reps-${c.id}`)}>Repeat it</button>
        </div>
        {card && card.reps > 0 && (
          <p className="fine">
            {LEVELS[l]}. {plural(card.reps, 'try', 'tries')}{card.best ? `, best ${clockText(card.best)} s` : ''}.
            {' '}<button type="button" className="link" onClick={() => progress.getState().forget(c.id)}>Remove from my reviews</button>
          </p>
        )}
        {c.algs.length > 1 && (
          <fieldset className="algs">
            <legend>Which one do you want to learn?</legend>
            {c.algs.map((a, i) => (
              <label key={a}>
                <input type="radio" name="alg" checked={i === alg} onChange={() => { setAlg(i); progress.getState().choose(c.id, i) }} />
                {pretty(a)}
              </label>
            ))}
          </fieldset>
        )}
      </div>
    </Session>
  )
}
