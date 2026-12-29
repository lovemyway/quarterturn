/**
 * Moves, generated from geometry instead of hand-typed tables.
 *
 * A cube is 54 stickers. Position i holds the id of the sticker that sits there,
 * and a solved cube is simply [0, 1, … 53]. Faces are ordered U R F D L B, nine
 * stickers each, in the usual Kociemba layout.
 */
export type Face = 'U' | 'R' | 'F' | 'D' | 'L' | 'B'
export type Base = Face | 'u' | 'r' | 'f' | 'd' | 'l' | 'b' | 'M' | 'E' | 'S' | 'x' | 'y' | 'z'
/** Quarter turns clockwise: 1 = R, 2 = R2, 3 = R' */
export type Amount = 1 | 2 | 3
/** A move as written: R, R', R2, r, M', x2 … */
export type Move = string
export type Cube = Uint8Array
export type Vec = readonly [number, number, number]

export const FACES: readonly Face[] = ['U', 'R', 'F', 'D', 'L', 'B']

interface Turn {
  axis: 0 | 1 | 2
  /** Which slices along the axis move */
  layers: readonly number[]
  /** +1 when clockwise looking from the positive end of the axis */
  sign: 1 | -1
}

export const TURNS: Record<Base, Turn> = {
  R: { axis: 0, layers: [1], sign: 1 },
  L: { axis: 0, layers: [-1], sign: -1 },
  U: { axis: 1, layers: [1], sign: 1 },
  D: { axis: 1, layers: [-1], sign: -1 },
  F: { axis: 2, layers: [1], sign: 1 },
  B: { axis: 2, layers: [-1], sign: -1 },
  r: { axis: 0, layers: [0, 1], sign: 1 },
  l: { axis: 0, layers: [-1, 0], sign: -1 },
  u: { axis: 1, layers: [0, 1], sign: 1 },
  d: { axis: 1, layers: [-1, 0], sign: -1 },
  f: { axis: 2, layers: [0, 1], sign: 1 },
  b: { axis: 2, layers: [-1, 0], sign: -1 },
  M: { axis: 0, layers: [0], sign: -1 },
  E: { axis: 1, layers: [0], sign: -1 },
  S: { axis: 2, layers: [0], sign: 1 },
  x: { axis: 0, layers: [-1, 0, 1], sign: 1 },
  y: { axis: 1, layers: [-1, 0, 1], sign: 1 },
  z: { axis: 2, layers: [-1, 0, 1], sign: 1 },
}

export interface Sticker {
  pos: Vec
  normal: Vec
}

function stickerAt(index: number): Sticker {
  const face = FACES[Math.floor(index / 9)]
  const row = Math.floor((index % 9) / 3)
  const col = index % 3
  switch (face) {
    case 'U': return { pos: [col - 1, 1, row - 1], normal: [0, 1, 0] }
    case 'R': return { pos: [1, 1 - row, 1 - col], normal: [1, 0, 0] }
    case 'F': return { pos: [col - 1, 1 - row, 1], normal: [0, 0, 1] }
    case 'D': return { pos: [col - 1, -1, 1 - row], normal: [0, -1, 0] }
    case 'L': return { pos: [-1, 1 - row, col - 1], normal: [-1, 0, 0] }
    case 'B': return { pos: [1 - col, 1 - row, -1], normal: [0, 0, -1] }
  }
}

export const STICKERS: readonly Sticker[] = Array.from({ length: 54 }, (_, i) => stickerAt(i))

const key = (pos: Vec, normal: Vec) => `${pos}|${normal}`
const INDEX = new Map(STICKERS.map((s, i) => [key(s.pos, s.normal), i]))

/** One clockwise quarter turn, seen from the positive end of the axis */
function rotate([x, y, z]: Vec, axis: 0 | 1 | 2): Vec {
  // `|| 0` turns -0 into 0 so the vectors can be used as map keys
  if (axis === 0) return [x, z, -y || 0]
  if (axis === 1) return [-z || 0, y, x]
  return [y, -x || 0, z]
}

/** perm[i] = the position whose sticker ends up at i */
function permutation(base: Base, amount: Amount): Uint8Array {
  const { axis, layers, sign } = TURNS[base]
  const quarters = sign === 1 ? amount : 4 - amount
  const perm = new Uint8Array(54)
  STICKERS.forEach(({ pos, normal }, from) => {
    let p = pos
    let n = normal
    if (layers.includes(pos[axis])) {
      for (let i = 0; i < quarters; i++) {
        p = rotate(p, axis)
        n = rotate(n, axis)
      }
    }
    perm[INDEX.get(key(p, n))!] = from
  })
  return perm
}

export const base = (move: Move) => move[0] as Base
export const amount = (move: Move): Amount => (move[1] === '2' ? 2 : move[1] === "'" ? 3 : 1)
export const write = (b: Base, n: number): Move => b + ['', '', '2', "'"][((n % 4) + 4) % 4]

export const PERMS: Record<Move, Uint8Array> = {}
for (const b of Object.keys(TURNS) as Base[]) {
  for (const n of [1, 2, 3] as const) PERMS[write(b, n)] = permutation(b, n)
}

export const isRotation = (move: Move) => 'xyz'.includes(move[0])

export const solved = (): Cube => Uint8Array.from({ length: 54 }, (_, i) => i)

export function turn(cube: Cube, move: Move): Cube {
  const perm = PERMS[move]
  if (!perm) throw new Error(`Unknown move: ${move}`)
  const next = new Uint8Array(54)
  for (let i = 0; i < 54; i++) next[i] = cube[perm[i]]
  return next
}

export const apply = (cube: Cube, moves: readonly Move[]): Cube => moves.reduce(turn, cube)

/** "(R U R' U') M2" → ["R","U","R'","U'","M2"]. Accepts ’ and U2' as well. */
export function parse(text: string): Move[] {
  const found = text.replace(/[’`]/g, "'").match(/[URFDLBurfdlbMESxyz](?:2'?|')?/g) ?? []
  return found.map((m) => (m.endsWith("2'") ? m.slice(0, 2) : m))
}

/** Same, but keeps the bracketed groups people use to memorise an algorithm. */
export function chunks(text: string): Move[][] {
  return text
    .split(/[()]/)
    .map(parse)
    .filter((part) => part.length > 0)
}

export const invert = (moves: readonly Move[]): Move[] =>
  moves.map((m) => write(base(m), 4 - amount(m))).reverse()

const MIRROR: Partial<Record<Base, Base>> = { R: 'L', L: 'R', r: 'l', l: 'r' }

/** Left-hand version of an algorithm */
export const mirror = (moves: readonly Move[]): Move[] =>
  moves.map((m) => {
    const b = base(m)
    const same = b === 'M' || b === 'x'
    return write(MIRROR[b] ?? b, same ? amount(m) : 4 - amount(m))
  })

const OPPOSITE: Record<Face, Face> = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'B', B: 'F' }

/** Merge neighbouring turns of the same face, also across the opposite face: R L R → R2 L */
export function simplify(moves: readonly Move[]): Move[] {
  const out: Move[] = []
  for (const move of moves) {
    const b = base(move)
    let at = out.length - 1
    if (at >= 0 && base(out[at]) === OPPOSITE[b as Face]) at--
    if (at >= 0 && base(out[at]) === b) {
      const total = (amount(out[at]) + amount(move)) % 4
      if (total === 0) out.splice(at, 1)
      else out[at] = write(b, total)
    } else {
      out.push(move)
    }
  }
  return out
}

/** Is every face a single colour? True in any hold. */
export function isSolved(cube: Cube): boolean {
  for (let f = 0; f < 6; f++) {
    const home = Math.floor(cube[f * 9] / 9)
    for (let i = 1; i < 9; i++) if (Math.floor(cube[f * 9 + i] / 9) !== home) return false
  }
  return true
}

export const equal = (a: Cube, b: Cube) => a.every((v, i) => v === b[i])

/** Colour letter (by home face) of each sticker, as cubes report themselves over Bluetooth */
export const toFacelets = (cube: Cube) => Array.from(cube, (id) => FACES[Math.floor(id / 9)]).join('')

// Stickers that belong to the same piece, clockwise order kept by construction below
const PIECES: number[][] = (() => {
  const byPos = new Map<string, number[]>()
  STICKERS.forEach(({ pos }, i) => {
    const k = `${pos}`
    byPos.set(k, [...(byPos.get(k) ?? []), i])
  })
  return [...byPos.values()].filter((p) => p.length > 1)
})()

export const pieceOf = (index: number): number[] => PIECES.find((p) => p.includes(index)) ?? [index]

/** Read a 54-letter colour string into sticker ids; null when it is not a possible set of pieces. */
export function fromFacelets(facelets: string): Cube | null {
  if (facelets.length !== 54) return null
  const cube = solved()
  const homes = new Map(
    PIECES.map((piece) => [piece.map((i) => FACES[Math.floor(i / 9)]).sort().join(''), piece]),
  )
  const used = new Set<number[]>()
  for (const piece of PIECES) {
    const home = homes.get(piece.map((i) => facelets[i]).sort().join(''))
    if (!home || used.has(home)) return null
    used.add(home)
    for (const i of piece) cube[i] = home.find((h) => FACES[Math.floor(h / 9)] === facelets[i])!
  }
  return cube
}
