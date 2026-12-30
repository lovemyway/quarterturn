import { amount, base, isRotation, type Base, type Move } from '../cube/moves'

/** What each letter does, in words you can follow with your hands: [clockwise, counter-clockwise, what turns] */
const WORDS: Record<Base, [string, string, string]> = {
  R: ['Right side up', 'Right side down', 'Right side'],
  L: ['Left side down', 'Left side up', 'Left side'],
  U: ['Top to the left', 'Top to the right', 'Top'],
  D: ['Bottom to the right', 'Bottom to the left', 'Bottom'],
  F: ['Front clockwise', 'Front counter-clockwise', 'Front'],
  B: ['Back, its top to the left', 'Back, its top to the right', 'Back'],
  r: ['Two right layers up', 'Two right layers down', 'Two right layers'],
  l: ['Two left layers down', 'Two left layers up', 'Two left layers'],
  u: ['Two top layers to the left', 'Two top layers to the right', 'Two top layers'],
  d: ['Two bottom layers to the right', 'Two bottom layers to the left', 'Two bottom layers'],
  f: ['Two front layers clockwise', 'Two front layers counter-clockwise', 'Two front layers'],
  b: ['Two back layers, top to the left', 'Two back layers, top to the right', 'Two back layers'],
  M: ['Middle slice down', 'Middle slice up', 'Middle slice'],
  E: ['Belt to the right', 'Belt to the left', 'Belt'],
  S: ['Slice behind the front, clockwise', 'Slice behind the front, counter-clockwise', 'Slice behind the front'],
  x: ['Tip the whole cube up, like R', 'Tip the whole cube down, like R’', 'Whole cube, like R,'],
  y: ['Whole cube to the left, like U', 'Whole cube to the right, like U’', 'Whole cube, like U,'],
  z: ['Tilt the whole cube clockwise, like F', 'Tilt the whole cube counter-clockwise, like F’', 'Whole cube, like F,'],
}

export function describe(move: Move): string {
  const [cw, ccw, what] = WORDS[base(move)]
  const n = amount(move)
  return n === 1 ? cw : n === 3 ? ccw : isRotation(move) ? `${what} half way round` : `${what}, half turn`
}

/** Typographic prime for display */
export const pretty = (text: string) => text.replaceAll("'", '’')
