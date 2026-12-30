/** Watches the real state of your cube and walks you through a whole solve. */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { next as advise, outline, type Chapter, type Step } from '../cube/coach'
import { seenFrom, stickerIds, toView, YELLOW_UP, type Hold } from '../cube/hold'
import { report, shortcuts } from '../cube/tracker'
import { apply, isSolved, parse, solved, type Cube } from '../cube/moves'
import { level } from '../cube/schedule'
import { scramble } from '../cube/scramble'
import { BY_ID } from '../data/algs'
import { live } from '../store/live'
import { progress } from '../store/progress'
import { useLink } from '../bluetooth/link'
import { usePerform } from '../view/perform'
import { cubeScene } from '../view/scene'
import { Pad } from '../view/Pad'
import { Strip } from '../view/Strip'
import { Now as Card } from '../view/Now'
import { holdText, Session } from '../view/ui'
import { go, leave } from '../route'
import { currentBox, Method } from './Method'
import { useMethodSwitch, useReplan } from './replan'
import { Shortest } from './Shortest'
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
  // Read per plan: choosing another method starts a new one
  if (progress.getState().settings.method === 'shortest') return <Shortest key={now.n} core={now.core} hold={now.hold} onAgain={refresh} />
  return <Advice key={now.n} now={now} onDone={refresh} />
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

function Advice({ now, onDone }: { now: Now; onDone: (hold?: Hold) => void }) {
  const [box] = useState(currentBox)
  const [step] = useState(() => advise(now.core, now.hold, box))
  const moves = useMemo(() => step.parts.flat(), [step])
  const parts = useMemo(() => step.parts.filter((p) => p.length > 0), [step])
  const chapters = useMemo(() => outline(box), [box])
  const at = Math.max(0, chapters.findIndex((c) => c.stages.includes(step.stage)))
  const teaches = step.teaches ? BY_ID.get(step.teaches) : undefined
  const last = step.stage === 'oll' || step.stage === 'pll' || step.stage === 'pairs'

  // What you remember is asked, not told
  const [hidden] = useState(() => {
    const { settings, cards } = progress.getState()
    return settings.blind && teaches !== undefined && level(cards[teaches.id]) >= 2
  })
  const [peeked, setPeeked] = useState(false)
  const again = useCallback(() => onDone(now.hold), [onDone, now])
  const [choosing, toggle] = useMethodSwitch(again)
  const secret = hidden && !peeked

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
    { key: String(now.n), start: seenFrom(now.core, now.hold), paths, holds: [now.hold], mark, arrow: !secret },
    (f) => {
      const round = teaches && roundOf(step, now.hold)
      if (teaches && round) {
        // A real solve is as good as a review. Lining up does not count towards the time.
        const from = f.turns[Math.max(0, f.turns.length - round)]
        progress.getState().record(teaches.id, { ms: f.turns.at(-1)!.time - from.time, slips: f.slips, reading: !hidden, peeked })
      }
      setTimeout(() => onDone(f.hold), step.stage === 'cross' || step.stage === 'daisy' ? 350 : 700)
    },
  )
  const lost = useReplan(perform.undo.length, choosing, again)
  const shown = perform.moves.join() === moves.join() ? parts : [[...perform.moves]]
  return (
    <Session title={chapters[at].name} back="solve" parts={<Chapters list={chapters} at={at} />}
      over={<p className="tally">{holdText(perform.hold ?? now.hold)}</p>}>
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
                <Card parts={shown} perform={perform} />
                <div className="about">
                  <h2>{step.title}</h2>
                  <p>{lost ? LOST : step.why}</p>
                </div>
              </>
            )}
            {lost && <button type="button" className="second" onClick={again}>Plan again now</button>}
            {secret && !lost && <button type="button" className="second" onClick={() => setPeeked(true)}>Show the moves</button>}
            <Pad onPress={perform.press} more={moves.some((m) => /[rMf]/.test(m))} />
          </>
        )}
        <div className="foot quiet">
          {!choosing && !secret && teaches && (
            <button type="button" onClick={() => go(`case-${teaches.id}`)}>{last ? `Practise ${teaches.name}` : 'Practise this one'}</button>
          )}
          {!choosing && step.stage === 'cross' && box.direct && <button type="button" onClick={() => go('cross-plan')}>Practise crosses</button>}
          <button type="button" onClick={toggle}>{choosing ? 'Back to the solve' : 'Change method'}</button>
        </div>
      </div>
    </Session>
  )
}

function Chapters({ list, at }: { list: Chapter[]; at: number }) {
  return (
    <ol className="stages" aria-label={`Part ${at + 1} of ${list.length}: ${list[at].name}`}>
      {list.map((c, i) => <li key={c.name} data-state={i < at ? 'past' : i === at ? 'now' : 'next'} title={c.name} />)}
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
        <Method />
      </div>
    </Session>
  )
}
