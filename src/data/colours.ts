/** How a cube is held, told by its colours */
import { holdAfter, type Hold } from '../cube/hold'
import { invert, type Move } from '../cube/moves'

const FACE: Record<string, string> = { U: 'white', R: 'red', F: 'green', D: 'yellow', L: 'orange', B: 'blue' }
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

export const holdText = (hold: readonly string[]) => `${cap(FACE[hold[0]])} on top, ${FACE[hold[2]]} in front`

/** A whole-cube turn, told by the colours that end up on top and in front */
export function spinText(spin: readonly Move[], after: Hold) {
  const before = holdAfter(after, invert([...spin]))
  return after[0] === before[0] ? `Whole cube: ${FACE[after[2]]} side to the front` : `Whole cube: ${FACE[after[0]]} on top, ${FACE[after[2]]} in front`
}
