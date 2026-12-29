import { useEffect, useRef } from 'react'
import { isRotation, type Move } from '../cube/moves'
import { describe, pretty } from '../data/words'

interface Props {
  /** Moves in the groups they are memorised in */
  parts: Move[][]
  /** The next move; -1 when nobody is following along */
  at: number
  /** Which moves are readable. Default: all */
  visible?: (index: number, part: number) => boolean
  undo?: Move[]
  /** Say the next move in words */
  words?: boolean
  onPick?: (index: number) => void
}

export function Strip({ parts, at, visible = () => true, undo = [], words = false, onPick }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const moves = parts.flat()
  const slipped = undo.length > 0
  const next = slipped ? undo[0] : moves[at]
  // Whole-cube turns directly before the next move are still news to the hands
  let from = at
  while (from > 0 && isRotation(moves[from - 1])) from--

  useEffect(() => {
    box.current?.querySelector('[data-now]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [at])

  let index = 0
  return (
    <div className="strip-box">
      <div className="strip" ref={box} data-slipped={slipped || undefined} data-long={moves.length > 16 || undefined}>
        {parts.map((part, p) => (
          <span className="chunk" key={p}>
            {part.map((move) => {
              const i = index++
              const now = at >= 0 && i >= from && i <= at && at < moves.length
              const state = i < from ? 'past' : now ? 'now' : 'next'
              const show = i < from || visible(i, p)
              const props = {
                className: `move${isRotation(move) ? ' whole' : ''}`,
                'data-state': state,
                'data-now': now || undefined,
              }
              const label = show ? pretty(move) : ''
              return onPick ? (
                <button key={i} type="button" {...props} title={describe(move)} onClick={() => onPick(i)}>{label}</button>
              ) : (
                <span key={i} {...props} aria-label={show ? undefined : 'hidden move'}>{label}</span>
              )
            })}
          </span>
        ))}
      </div>
      {slipped ? (
        <p className="undo" role="status">
          Take back
          {undo.slice(0, 5).map((m, i) => <b key={i}>{pretty(m)}</b>)}
          {undo.length > 5 && <span>and {undo.length - 5} more</span>}
        </p>
      ) : words ? (
        <p className="say">{next && visible(at, partOf(parts, at)) ? sayNow(moves, from, at) : ' '}</p>
      ) : null}
    </div>
  )
}

function sayNow(moves: Move[], from: number, at: number) {
  const list = moves.slice(from, at + 1).map(describe)
  return list.join(', then: ')
}

function partOf(parts: Move[][], at: number) {
  let seen = 0
  return parts.findIndex((p) => (seen += p.length) > at)
}
