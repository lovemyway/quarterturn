/** Says what a case looks like, read off its state. Held yellow up, the slot at the front right. */
import { FACES, STICKERS, type Cube } from '../cube/moves'

const SIDE: Record<string, string> = { U: 'up', F: 'you', R: 'right', D: 'down' }
const PLACE: Record<number, string> = { 1: 'at the back', 3: 'on the left', 5: 'on the right', 7: 'in front' }
const CORNER: Record<number, string> = { 0: 'back left', 2: 'back right', 6: 'front left', 8: 'front right' }
const faceOf = (index: number) => FACES[Math.floor(index / 9)]
const list = (words: string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`)

/** The pair that belongs in the front right slot, between the `front` and the `right` centre */
export function spotPair(cube: Cube, front = 'green', right = 'orange'): string {
  const white = cube.indexOf(29)
  const edgeAt = cube.indexOf(23)
  const facing = SIDE[faceOf(white)]
  const cornerUp = STICKERS[white].pos[1] === 1
  const edgeUp = STICKERS[edgeAt].pos[1] === 1
  const corner = cornerUp ? `With the corner above its slot, white faces ${facing}.`
    : faceOf(white) === 'D' ? 'The corner is in its slot.' : `The corner is in its slot, but white faces ${facing}.`
  if (!edgeUp) return `${corner} The edge is in its slot${edgeAt === 23 ? '.' : ', the wrong way round.'}`
  const [at, colour] = edgeAt < 9 ? [edgeAt, front] : [cube.indexOf(12), right]
  return cornerUp
    ? `${corner} The edge is then ${PLACE[at]}, ${colour} side up.`
    : `${corner} With the edge ${PLACE[at]}, its ${colour} side is up.`
}

/** What is yellow on top */
export function spotTop(cube: Cube): string {
  const edges = [1, 3, 5, 7].filter((i) => cube[i] < 9)
  const corners = [0, 2, 6, 8].filter((i) => cube[i] < 9)
  const has = (...spots: number[]) => spots.every((i) => edges.includes(i))
  const shape = edges.length === 4 ? 'All edges are yellow.'
    : edges.length === 0 ? 'No edge is yellow, only the centre.'
    : has(3, 5) ? 'The yellow edges form a line from left to right.'
    : has(1, 7) ? 'The yellow edges form a line from front to back.'
    : `The yellow edges form an L: ${list(edges.map((i) => PLACE[i]))}.`
  const rest = corners.length === 4 ? 'All corners are yellow.'
    : corners.length === 0 ? 'No corner is.'
    : `Yellow corners: ${list(corners.map((i) => CORNER[i]))}.`
  return `${shape} ${edges.length === 0 && corners.length === 0 ? 'No corner either.' : rest}`
}
