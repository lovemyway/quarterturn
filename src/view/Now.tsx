/** The one thing to do now, big enough to read from the corner of the eye, and the line it belongs to. */
import { Check } from 'lucide-react'
import { isRotation, type Move } from '../cube/moves'
import { describe, pretty } from '../data/words'
import { useLink } from '../bluetooth/link'
import { useSwipeTip } from './Pad'
import type { Performance } from './perform'
import { Strip } from './Strip'
import { spinText } from './ui'

interface Card {
  tile: Move | null
  text: string
  note?: string
  kind?: 'whole' | 'back' | 'done'
}

function card({ at, moves, next, spin, undo, to, phase }: Performance): Card {
  if (phase === 'done' || !next) return { tile: null, text: 'Done', kind: 'done' }
  if (undo.length > 0) {
    return { tile: undo[0], text: describe(undo[0]), kind: 'back', note: undo.length === 1 ? 'Take that turn back' : `Take ${undo.length} turns back` }
  }
  if (spin.length > 0) {
    return { tile: spin[0], text: to ? spinText(spin, to) : spin.map(describe).join(', then '), kind: 'whole', note: `Then ${pretty(next)}, ${lower(describe(next))}` }
  }
  const written = moves[at]
  if (next !== written) return { tile: written, text: describe(next), note: 'Once more' }
  return { tile: written, text: describe(written), note: written.endsWith('2') && !isRotation(written) ? 'Either way round' : undefined }
}

const lower = (s: string) => s[0].toLowerCase() + s.slice(1)

interface Props {
  parts: Move[][]
  perform: Performance
  visible?: (index: number, part: number) => boolean
  /** Said below the first move, before anything is turned */
  first?: string
  /** Every move is made on a real cube first, one that is not connected */
  own?: boolean
}

export function Now({ parts, perform, visible, first, own }: Props) {
  const { tile, text, note, kind } = card(perform)
  const linked = useLink((s) => s.status === 'on')
  const tip = useSwipeTip()
  const fresh = perform.phase === 'ready' && kind === undefined
  const below = fresh && first ? first : note ?? (fresh && !own ? tip : undefined)
  return (
    <div className="now-box">
      <div className="now" data-kind={kind}>
        {tile && !linked && perform.next
          ? <button type="button" aria-label={`Do ${pretty(tile)}`} onClick={() => (own ? perform.confirm() : perform.press(perform.next!))}>{pretty(tile)}</button>
          : <b aria-hidden>{tile ? pretty(tile) : <Check />}</b>}
        <p role="status">
          <strong>{text}</strong>
          {below && <span>{below}</span>}
        </p>
      </div>
      {own && kind !== 'done' && <button type="button" className="primary" onClick={perform.confirm}>{kind === 'whole' ? 'I turned it' : 'I did it'}</button>}
      {parts.flat().length > 1 && <Strip small parts={parts} at={perform.at} spin={perform.spin.length} slipped={perform.undo.length > 0} visible={visible} />}
    </div>
  )
}
