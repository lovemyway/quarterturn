/** The fewest turns a computer finds, to follow from start to finish. */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Answer } from '../cube/explore'
import { seenFrom, toView, YELLOW_UP, type Hold } from '../cube/hold'
import type { Cube, Move } from '../cube/moves'
import { live } from '../store/live'
import { findShortest } from '../store/shortest'
import { usePerform } from '../view/perform'
import { cubeScene } from '../view/scene'
import { Pad } from '../view/Pad'
import { Now } from '../view/Now'
import { useOwn } from '../view/own'
import { holdText, plural, Session } from '../view/ui'
import { Method } from './Method'
import { useMethodSwitch, useReplan } from './replan'

interface Props {
  core: Cube
  hold: Hold
  onAgain(hold?: Hold): void
}

export function Shortest({ core, hold, onAgain }: Props) {
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [started, setStarted] = useState(false)
  const again = useCallback(() => onAgain(hold), [onAgain, hold])
  const [choosing, toggle] = useMethodSwitch(again)

  useEffect(() => {
    cubeScene()?.colours(hold)
    return () => cubeScene()?.colours(YELLOW_UP)
  }, [hold])

  // A better answer is welcome until the first turn. From then on the plan stays as it is.
  useEffect(() => {
    let known = false
    let timer: ReturnType<typeof setTimeout>
    const stop = findShortest(core, (a) => {
      known = true
      setAnswer(a)
    })
    const off = live.onTurn(() => {
      stop()
      if (known) return setStarted(true)
      // Turned before there was a plan: start over once the hands rest
      clearTimeout(timer)
      timer = setTimeout(again, 1200)
    })
    return () => {
      stop()
      off()
      clearTimeout(timer)
    }
  }, [core, again])

  return (
    <Session title="Fewest turns" back="solve" talks over={<p className="tally">{holdText(hold)}</p>}>
      <div className="step">
        {choosing && <Method />}
        {/* Only out of sight: the plan has to keep up with turns made in the meantime */}
        <div className="step" hidden={choosing}>
          {answer ? (
            <Follow key={answer.moves.join(' ')} answer={answer} started={started} paused={choosing} core={core} hold={hold} onAgain={onAgain} />
          ) : (
            <Wait core={core} hold={hold} />
          )}
        </div>
        <div className="foot quiet"><button type="button" onClick={toggle}>{choosing ? 'Back to the solve' : 'Change method'}</button></div>
      </div>
    </Session>
  )
}

function Wait({ core, hold }: { core: Cube; hold: Hold }) {
  useEffect(() => {
    const scene = cubeScene()
    scene?.focus()
    scene?.show(seenFrom(core, hold))
  }, [core, hold])
  return (
    <>
      <h2>Looking for a short way</h2>
      <p role="status">The first time takes a few seconds, because the app prepares its tables.</p>
    </>
  )
}

function Follow({ answer, started, paused, core, hold, onAgain }: Props & { answer: Answer; started: boolean; paused: boolean }) {
  const moves = useMemo<Move[]>(() => answer.moves.map((m) => toView(hold, m)), [answer, hold])
  const own = useOwn()
  const parts = useMemo(() => Array.from({ length: Math.ceil(moves.length / 4) }, (_, i) => moves.slice(i * 4, i * 4 + 4)), [moves])
  const perform = usePerform(
    { key: moves.join(' '), start: seenFrom(core, hold), paths: [moves], holds: [hold], arrow: true, own },
    (f) => setTimeout(() => onAgain(f.hold), 700),
  )
  const again = useCallback(() => onAgain(hold), [onAgain, hold])
  const lost = useReplan(perform.undo.length, paused, again)
  const left = moves.length - perform.at

  return (
    <>
      <Now parts={parts} perform={perform} own={own} />
      <div className="about">
        <h2>{started ? `${plural(left, 'turn')} left` : `Solved in ${plural(moves.length, 'turn')}`}</h2>
        <p role="status">
          {lost ? 'That is a different way. Take the turns back, or rest for a moment and the app looks for a new one from here.'
            : started ? 'Just follow along. It looks like chaos until the last few turns.'
            : answer.proven ? 'This is the fewest possible. A half turn counts as one.'
            : answer.final ? 'The shortest way found in four seconds, usually within a turn or two of the best possible. A half turn counts as one.'
            : 'Still looking for a shorter way. Start whenever you like.'}
        </p>
      </div>
      {lost && <button type="button" className="second" onClick={again}>Look again now</button>}
      <Pad onPress={perform.press} bare={own} />
    </>
  )
}
