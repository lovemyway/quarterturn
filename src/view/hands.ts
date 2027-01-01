/** The picture shows your cube. Without a real one, the picture is your cube. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { felt, rotateHold, seenFrom, toCore, toView, YELLOW_UP, type Hold } from '../cube/hold'
import { apply, isRotation, type Move } from '../cube/moves'
import { scramble } from '../cube/scramble'
import { report } from '../cube/tracker'
import { useLink } from '../bluetooth/link'
import { ui } from '../store/ui'
import { live } from '../store/live'
import { cubeScene } from './scene'

export interface Hands {
  /** How it is held now */
  hold: Hold
  /** How it was held when the picture was set up: sticker numbers in the picture go by this */
  base: Hold
  /** Any move, seen the way the cube is held, whole-cube turns included */
  press(move: Move): void
  /** The picture has turned around already */
  spin(move: Move): void
}

/** A turn made by tapping, in milliseconds: slow enough to see which layer it was */
export const TAPPED = 360

/** `active` while the picture is not needed for anything else. It starts over when `start` changes. */
export function useHands(start: Hold = YELLOW_UP, active = true, ms = 110): Hands {
  const key = start.join('')
  const [hold, setHold] = useState(start)
  const [base, setBase] = useState(start)
  const now = useRef(start)
  const own = useRef(false)

  useEffect(() => {
    if (!active) return
    const scene = cubeScene()
    const begin = (from: Hold) => {
      now.current = from
      setHold(from)
      setBase(from)
      scene?.colours(from)
      scene?.show(seenFrom(live.cube, from))
    }
    begin(start)
    const stops = [
      live.onTurn(({ move }) => void (own.current || scene?.turn(toView(now.current, move), ms))),
      // Another state is no reason to turn the cube on screen around
      live.onJump(() => begin(useLink.getState().status === 'on' ? start : now.current)),
    ]
    return () => {
      stops.forEach((stop) => stop())
      scene?.colours(YELLOW_UP)
    }
  }, [key, active, ms]) // eslint-disable-line react-hooks/exhaustive-deps -- a hold is what its faces are

  const spin = useCallback((move: Move) => {
    now.current = rotateHold(now.current, move)
    setHold(now.current)
  }, [])

  const press = useCallback((move: Move) => {
    void cubeScene()?.turn(move, isRotation(move) ? 600 : Math.max(ms, TAPPED))
    const held = now.current
    const { rotation } = felt(move)
    // A slice is one turn to look at, two for the outer faces, and the centres go with it
    if (rotation) spin(rotation)
    own.current = true
    report(held, move).forEach((m) => live.turn(m))
    own.current = false
  }, [spin, ms])

  return useMemo(() => ({ hold, base, press, spin }), [hold, base, press, spin])
}

let mixing = false

/** Mixes the cube on screen, quickly but visibly */
export async function mixOnScreen(moves: Move[] = scramble(), hold: Hold = YELLOW_UP): Promise<void> {
  if (mixing) return
  mixing = true
  ui.setState({ own: false })
  const scene = cubeScene()
  const target = apply(live.cube, moves.map((m) => toCore(hold, m)))
  if (scene) {
    scene.hint(null)
    scene.colours(hold)
    scene.show(seenFrom(live.cube, hold))
    moves.forEach((m) => void scene.turn(m, 52))
    await scene.idle()
  }
  mixing = false
  live.jump(target)
}
