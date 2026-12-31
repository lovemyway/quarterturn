/** A cube to play with. Nothing to learn, nothing to finish. */
import { RotateCcw, Shuffle, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { invert, isRotation, isSolved, solved, type Move } from '../cube/moves'
import { clockText } from '../cube/splits'
import { toView, YELLOW_UP } from '../cube/hold'
import { useLink } from '../bluetooth/link'
import { describe, pretty } from '../data/words'
import { go } from '../route'
import { sound } from '../sound'
import { live } from '../store/live'
import { mixOnScreen, useHands } from '../view/hands'
import { Pad } from '../view/Pad'
import { plural, Session } from '../view/ui'

export function Play() {
  const linked = useLink((s) => s.status === 'on')
  const hands = useHands()
  /** Moves the way they were seen, turns of the whole cube included */
  const done = useRef<Move[]>([])
  const [state, setState] = useState({ turns: 0, solved: isSolved(live.cube), busy: false })
  /** What was turned last, so that playing teaches the letters */
  const [last, setLast] = useState<Move | null>(null)
  const [won, setWon] = useState<{ ms: number; turns: number } | null>(null)
  /** Since the last time it was mixed */
  const run = useRef<{ from: number; turns: number } | null>(null)

  useEffect(() => {
    const stops = [
      live.onTurn(({ move, time }) => {
        if (useLink.getState().status === 'on') setLast(toView(YELLOW_UP, move))
        const r = run.current
        if (r) {
          if (r.turns === 0) r.from = time
          r.turns++
        }
        const good = isSolved(live.cube)
        setState((s) => ({ ...s, turns: s.turns + 1, solved: good }))
        if (!good) return setWon(null)
        if (r && r.turns > 4) {
          sound.done()
          setWon({ ms: time - r.from, turns: r.turns })
        }
        run.current = null
      }),
      live.onJump(() => {
        done.current = []
        setLast(null)
        setWon(null)
        setState((s) => ({ ...s, turns: 0, solved: isSolved(live.cube) }))
      }),
    ]
    return () => stops.forEach((stop) => stop())
  }, [])

  const { press, spin } = hands
  const act = useCallback((move: Move) => {
    done.current.push(move)
    setLast(move)
    press(move)
  }, [press])
  const around = useCallback((move: Move) => {
    done.current.push(move)
    setLast(move)
    spin(move)
  }, [spin])

  const undo = () => {
    // Turning the cube around is not worth a step of its own
    while (done.current.length > 0) {
      const move = done.current.pop()!
      const back = invert([move])[0]
      setLast(back)
      press(back)
      if (!isRotation(move)) break
    }
  }
  const mix = async () => {
    setState((s) => ({ ...s, busy: true }))
    await mixOnScreen(undefined, hands.hold)
    run.current = { from: 0, turns: 0 }
    setState((s) => ({ ...s, busy: false }))
  }

  return (
    <Session title="Play" back="solve" gyro={linked}
      over={<p className="tally">{linked ? 'Yellow on top, green in front' : ''}</p>}>
      <div className="step">
        {last && !won && !state.solved ? (
          <div className="now">
            <b aria-hidden>{pretty(last)}</b>
            <p role="status"><strong>{describe(last)}</strong><span>{plural(state.turns, 'quarter turn')} so far</span></p>
          </div>
        ) : (
          <>
            <h2>{won ? 'You solved it' : linked ? 'This is your cube' : state.solved ? 'All yours' : 'Go on'}</h2>
            <p>
              {won ? `${clockText(won.ms)} ${won.ms < 60_000 ? 'seconds' : 'minutes'}, ${plural(won.turns, 'quarter turn')}.`
                : linked ? 'Turn it, and see what every turn is called.'
                : 'Swipe a layer to turn it, and see what the turn is called. Drag beside the cube, or anywhere with two fingers, to turn the whole cube. It stays the way you leave it.'}
            </p>
          </>
        )}
        {!linked && (
          <div className="tools">
            <button type="button" className="second" disabled={state.busy} onClick={() => void mix()}><Shuffle aria-hidden />Mix</button>
            <button type="button" className="second" disabled={state.busy || state.turns === 0} onClick={undo}><Undo2 aria-hidden />Undo</button>
            <button type="button" className="second" disabled={state.busy || state.solved} onClick={() => { run.current = null; live.jump(solved()) }}><RotateCcw aria-hidden />Reset</button>
          </div>
        )}
        <Pad onPress={act} onSpin={around} />
        <div className="foot quiet">
          <button type="button" disabled={state.solved || state.busy} onClick={() => go('own')}>Solve it with hints</button>
        </div>
      </div>
    </Session>
  )
}
