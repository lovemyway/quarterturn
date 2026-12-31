/**
 * Solves the cube one explainable step at a time. The cube is held yellow up. Given any
 * state, `next` says what to do now and why: with the algorithms in the toolbox where they
 * fit, and otherwise the way a beginner is taught.
 */
import { apply, base, FACES, parse, pieceOf, solved, turn, write, type Cube, type Face, type Move } from './moves'
import { rotateHold, seenFrom, stickerIds, YELLOW_UP, type Hold } from './hold'
import { settle, topYellow } from './cases'
import { crossSolution } from './cross'
import { lineUp } from './rep'
import { allPairs, BEGINNER, has, lastLayer, lift, pair, type Play, type Toolbox } from './toolbox'
import { spotPair, spotTop } from '../data/spot'

export type Progress = 'daisy' | 'cross' | 'corners' | 'middle' | 'top-cross' | 'top-edges' | 'place' | 'twist' | 'align' | 'done'
export type Stage = Progress | 'pairs' | 'oll' | 'pll'

export interface Step {
  stage: Stage
  title: string
  why: string
  /** Set-up first, then the algorithm, once per round */
  parts: Move[][]
  /** Case that teaches the algorithm used */
  teaches?: string
  /** What stands before the algorithm: where the case can be seen */
  setup?: Move[]
  /** Other ways to do the same, such as walking around the cube instead of turning the top */
  also?: Move[][]
  /** Stickers (cube's own ids) of the piece this step is about */
  piece: number[]
}

export interface Chapter {
  name: string
  stages: Stage[]
}

const LAYERS: Chapter[] = [
  { name: 'White corners', stages: ['corners'] },
  { name: 'Middle layer', stages: ['middle'] },
  { name: 'Yellow cross', stages: ['top-cross'] },
  { name: 'Yellow edges', stages: ['top-edges'] },
  { name: 'Place corners', stages: ['place'] },
  { name: 'Twist corners', stages: ['twist', 'align'] },
]

/** The parts of a solve, for showing how far it is */
export function outline(box: Toolbox): Chapter[] {
  if (box.tools.length === 0) {
    return box.direct
      ? [{ name: 'White cross', stages: ['daisy', 'cross'] }, ...LAYERS]
      : [{ name: 'Daisy', stages: ['daisy'] }, { name: 'White cross', stages: ['cross'] }, ...LAYERS]
  }
  return [
    { name: 'Cross', stages: ['daisy', 'cross'] },
    { name: 'First two layers', stages: ['corners', 'middle', 'pairs'] },
    { name: 'Yellow top', stages: ['top-cross', 'oll'] },
    { name: 'Finish', stages: ['top-edges', 'place', 'twist', 'pll', 'align', 'done'] },
  ]
}

export const COLOURS: Record<Face, string> = { U: 'white', R: 'red', F: 'green', D: 'yellow', L: 'orange', B: 'blue' }

// Positions below are in the yellow-up view: U yellow, D white.
const CROSS = [28, 30, 32, 34] // white stickers of the four white edges
const PETALS = [7, 3, 5, 1] // top positions above them, same order
const DROP: Face[] = ['F', 'L', 'R', 'B']
const CORNERS = [29, 27, 33, 35] // white stickers of the white corners
const MIDDLE = [23, 21, 50, 48] // front/back stickers of the middle edges
const TOP_EDGES = [1, 3, 5, 7]
const TOP_CORNERS = [0, 2, 6, 8]

const SPIN = ['', 'y', 'y2', "y'"]
const AUF = ['', 'U', 'U2', "U'"]
const path = (...parts: string[]) => parts.filter(Boolean)
const act = (cube: Cube, moves: readonly Move[]) => settle(apply(cube, moves))
const count = (cube: Cube, spots: number[]) => spots.filter((i) => cube[i] === i).length
const all = (cube: Cube, spots: number[]) => count(cube, spots) === spots.length
const topCross = (c: Cube) => TOP_EDGES.every((i) => c[i] < 9)
const placed = (cube: Cube, i: number) => {
  const here = pieceOf(i)
  return here.includes(cube[i])
}

export function stageOf(core: Cube, hold: Hold = YELLOW_UP): Progress {
  const c = settle(seenFrom(core, hold))
  if (!all(c, CROSS)) return CROSS.every((id) => PETALS.some((p) => c[p] === id) || c[id] === id) ? 'cross' : 'daisy'
  if (!all(c, CORNERS)) return 'corners'
  if (!all(c, MIDDLE)) return 'middle'
  if (!topCross(c)) return 'top-cross'
  if (!AUF.some((u) => all(act(c, path(u)), TOP_EDGES))) return 'top-edges'
  const lined = AUF.map((u) => act(c, path(u))).find((t) => all(t, TOP_EDGES))!
  if (!TOP_CORNERS.every((i) => placed(lined, i))) return 'place'
  if (!all(lined, TOP_CORNERS)) return 'twist'
  return all(c, TOP_EDGES) ? 'done' : 'align'
}

export const ORDER: readonly Progress[] = ['daisy', 'cross', 'corners', 'middle', 'top-cross', 'top-edges', 'place', 'twist', 'align', 'done']

/**
 * How far a solve is, as a number that grows with every piece that is finished: ten for every
 * stage. With F2L pairs count instead of pieces. With OLL the top gets yellow first, and which side its
 * pieces are on does not count until then.
 */
export function headway(core: Cube, box: Toolbox = BEGINNER): number {
  const c = settle(seenFrom(core, YELLOW_UP))
  const stage = stageOf(core)
  const pieces: Partial<Record<Progress, () => number>> = {
    daisy: () => CROSS.filter((id) => c[id] === id || PETALS.some((p) => c[p] === id)).length,
    cross: () => count(c, CROSS),
    corners: () => count(c, CORNERS),
    middle: () => count(c, MIDDLE),
  }
  if (has(box, 'f2l') && (stage === 'corners' || stage === 'middle')) {
    // A corner without its edge may have to come out again
    return 20 + CORNERS.filter((id, k) => c[id] === id && c[MIDDLE[k]] === MIDDLE[k]).length
  }
  if (has(box, 'oll') && ['top-edges', 'place', 'twist'].includes(stage)) return topYellow(c) ? 75 : 50
  return ORDER.indexOf(stage) * 10 + (pieces[stage]?.() ?? 0)
}

const cheapest = <T extends { cost: number }>(options: T[]): T | undefined => options.sort((a, b) => a.cost - b.cost)[0]

const RIGHT = parse("R U R' U'")
const EDGE_RIGHT = parse("U R U' R' U' F' U F")
const EDGE_LEFT = parse("U' L' U L U F U' F'")
const LINE = parse("F R U R' U' F'")
const SUNE = parse("R U R' U R U2 R'")
const CYCLE = parse("U R U' L' U R' U' L")
const TWIST = parse("R' D' R D")

/** Shortest way to one more white edge on top, without losing the ones that are fine */
function petal(c: Cube): { moves: Move[]; id: number } {
  const start = CROSS.map((id) => c.indexOf(id))
  const fine = (spots: number[], k: number) => PETALS.includes(spots[k]) || spots[k] === CROSS[k]
  const before = CROSS.filter((_, k) => fine(start, k)).length
  const step = PETAL_STEPS
  let level: { spots: number[]; moves: Move[] }[] = [{ spots: start, moves: [] }]
  const seen = new Set([start.join()])
  while (level.length > 0) {
    const next: typeof level = []
    for (const node of level) {
      for (const [move, to] of step) {
        if (node.moves.length > 0 && base(node.moves.at(-1)!) === base(move)) continue
        const spots = node.spots.map((s) => to[s])
        const k = spots.join()
        if (seen.has(k)) continue
        seen.add(k)
        const moves = [...node.moves, move]
        if (CROSS.filter((_, i) => fine(spots, i)).length > before) {
          return { moves, id: CROSS.find((_, i) => fine(spots, i) && !fine(start, i))! }
        }
        next.push({ spots, moves })
      }
    }
    level = next
  }
  throw new Error('No way to place a white edge')
}

const PETAL_STEPS: [Move, Uint8Array][] = FACES.flatMap((f) =>
  [1, 3, 2].map((n) => {
    const move = write(f, n)
    // Where does the sticker at each position go?
    const to = new Uint8Array(54)
    turn(solved(), move).forEach((from, i) => (to[from] = i))
    return [move, to] as [Move, Uint8Array]
  }),
)

/** Cheapest way to turn the top and walk around the cube until it is held as `ready` wants */
function setUp(c: Cube, ready: (c: Cube) => boolean, turnTop = false): Move[] | null {
  const options = (turnTop ? AUF : ['']).flatMap((u, j) => SPIN.flatMap((y, k) => {
    const moves = path(u, y)
    return ready(act(c, moves)) ? [{ moves, cost: (j ? 1 : 0) + (k ? 1 : 0) }] : []
  }))
  return cheapest(options)?.moves ?? null
}

export function next(core: Cube, hold: Hold = YELLOW_UP, box: Toolbox = BEGINNER): Step {
  const c = settle(seenFrom(core, hold))
  const stage = stageOf(core, hold)
  /** View stickers in the cube's own ids */
  const ids = (viewIds: number[]) => viewIds.map((v) => stickerIds(hold)[v])
  const colours = (piece: number[]) => piece.map((id) => COLOURS[FACES[Math.floor(id / 9)]])
  const named = (piece: number[]) => colours(piece).filter((n) => n !== 'white' && n !== 'yellow').join(' and ')

  if (box.direct && (stage === 'daisy' || stage === 'cross')) {
    const moves = crossSolution(c)
    return {
      stage: 'cross', parts: [moves], piece: ids(CROSS.filter((id) => c[id] !== id).flatMap(pieceOf)),
      title: moves.length === 1 ? 'The cross needs one turn' : `The cross takes ${moves.length} turns`,
      why: 'Straight to the bottom, no daisy. This is the shortest way. Pick one white edge and follow it with your eyes through every turn.',
    }
  }
  if ((stage === 'corners' || stage === 'middle') && has(box, 'f2l')) {
    const play = pair(c, box)
    if (play) return pairStep(c, play, hold, ids, named)
    const up = allPairs(box) && lift(c, box)
    if (up) {
      const held = act(c, up.setup)
      const back = heldIds(up.setup)
      const useful = (spot: number) => {
        const here = pieceOf(held[spot])
        return here.length === 3 ? here.some((id) => id >= 27 && id < 36) : here.every((id) => id >= 9)
      }
      const stuck = [29, 23].filter(useful)
      return {
        stage: 'pairs', parts: [up.setup, up.moves], setup: up.setup,
        piece: ids(stuck.flatMap((spot) => pieceOf(back[held[spot]]))),
        title: 'Free a stuck piece',
        why: 'No pair can go in yet, because a piece you need sits in the wrong slot. Hold that slot at the front right. These three moves bring it to the top.',
      }
    }
  }
  if (stage === 'top-cross' || stage === 'top-edges' || stage === 'place' || stage === 'twist') {
    const plays = lastLayer(c, box)
    if (plays && plays.length > 0) return lastStep(c, plays)
  }

  switch (stage) {
    case 'daisy': {
      const { moves, id } = petal(c)
      const piece = ids(pieceOf(id))
      if (act(c, moves)[id] === id) {
        return {
          stage, parts: [moves], piece,
          title: `The white and ${named(piece)} edge can go straight in`,
          why: `This puts it at the bottom next to the ${named(piece)} centre, where it belongs in the end. No need to take it to the top first.`,
        }
      }
      return {
        stage, parts: [moves], piece,
        title: `Bring the white and ${named(piece)} edge up`,
        why: 'Its white side has to point up, next to the yellow centre. The other petals stay where they are, or come back.',
      }
    }
    case 'cross': {
      const options = CROSS.flatMap((id, k) => {
        if (c[id] === id) return []
        return AUF.flatMap((u, j) => {
          const t = act(c, path(u))
          return t[PETALS[k]] === id ? [{ moves: path(u, `${DROP[k]}2`), cost: (j ? 1 : 0) + (DROP[k] === 'B' ? 0.5 : 0), id }] : []
        })
      })
      const best = cheapest(options)!
      const piece = ids(pieceOf(best.id))
      return {
        stage, parts: [best.moves], piece,
        title: `Send the ${named(piece)} petal down`,
        why: `Line its ${named(piece)} side up with the ${named(piece)} centre, then turn that face twice.`,
      }
    }
    case 'corners': {
      const have = count(c, CORNERS)
      const options = SPIN.flatMap((y, k) => AUF.flatMap((u, j) => [1, 3, 5].flatMap((n) => {
        const parts = [path(u, y), ...Array.from({ length: n }, () => RIGHT)]
        const t = act(c, parts.flat())
        return all(t, CROSS) && count(t, CORNERS) > have ? [{ parts, cost: n * 4 + (j ? 1 : 0) + (k ? 1 : 0), n }] : []
      })))
      const best = cheapest(options)
      if (best) {
        const t = act(c, best.parts.flat())
        const target = relabelled(c, best.parts.flat(), t, CORNERS)
        const piece = ids(pieceOf(target))
        return {
          stage, parts: best.parts, piece, teaches: 'lbl-corner',
          title: `Drop in the white, ${named(piece)} corner`,
          why: `Hold it at the front right, above the slot between the ${named(piece)} centres. ${best.n === 1 ? 'Once is enough here.' : `White faces ${best.n === 3 ? 'up' : 'the front'}, so it takes ${best.n} rounds.`}`,
        }
      }
      const k = SPIN.findIndex((y) => {
        const t = act(c, path(y))
        return t[29] !== 29 && pieceOf(29).some((p) => CORNERS.includes(t[p]))
      })
      return {
        stage, parts: [path(SPIN[k]), RIGHT], teaches: 'lbl-corner',
        piece: ids(pieceOf(cornerAt(c, SPIN[k], 29))),
        title: 'Take a wrong corner out',
        why: 'This white corner is down but in the wrong place or twisted. One round brings it to the top.',
      }
    }
    case 'middle': {
      const have = count(c, MIDDLE)
      const options = SPIN.flatMap((y, k) => AUF.flatMap((u, j) => [EDGE_RIGHT, EDGE_LEFT].flatMap((alg) => {
        const parts = [path(u, y), alg]
        const t = act(c, parts.flat())
        return all(t, CORNERS) && count(t, MIDDLE) > have ? [{ parts, cost: (j ? 1 : 0) + (k ? 1 : 0), alg }] : []
      })))
      const best = cheapest(options)
      if (best) {
        const t = act(c, best.parts.flat())
        const piece = ids(pieceOf(relabelled(c, best.parts.flat(), t, MIDDLE)))
        const side = best.alg === EDGE_RIGHT ? 'right' : 'left'
        return {
          stage, parts: best.parts, piece, teaches: `lbl-edge-${side}`,
          title: `Send the ${named(piece)} edge to the ${side}`,
          why: `Its side matches the front centre. The slot it belongs in is on the ${side}.`,
        }
      }
      const k = SPIN.findIndex((y) => {
        const t = act(c, path(y))
        return t[23] !== 23 && [t[23], t[12]].every((id) => id >= 9)
      })
      return {
        stage, parts: [path(SPIN[k]), EDGE_RIGHT], teaches: 'lbl-edge-right',
        piece: ids(pieceOf(cornerAt(c, SPIN[k], 23))),
        title: 'Take a wrong edge out',
        why: 'No edge on top can go in, so push any edge into this slot. The wrong one comes up.',
      }
    }
    case 'top-cross': {
      const up = TOP_EDGES.filter((i) => c[i] < 9).length
      const line = up === 2 && ((c[1] < 9 && c[7] < 9) || (c[3] < 9 && c[5] < 9))
      const yellow = (...spots: number[]) => (t: Cube) => spots.every((i) => t[i] < 9)
      const hands = setUp(c, up === 0 ? () => true : line ? yellow(3, 5) : yellow(1, 3))!
      return {
        stage, parts: [hands, LINE], piece: [], teaches: 'lbl-cross',
        title: up === 0 ? 'Only the centre is yellow' : line ? 'You have a yellow line' : 'You have a yellow L',
        why: up === 0
          ? 'Any side can be in front. This turns the dot into an L or a line.'
          : line
            ? 'Hold the line from left to right. Once finishes the cross.'
            : 'Hold the L so its two arms point to the back and to the left. This leads to a line.',
      }
    }
    case 'top-edges': {
      const pair = setUp(c, (t) => t[1] === 1 && t[5] === 5, true)
      return {
        stage, parts: pair ? [pair, [...SUNE, 'U']] : [SUNE], piece: [], teaches: 'lbl-edges',
        title: pair ? 'Swap the two edges that are wrong' : 'Only opposite edges match',
        why: pair
          ? 'Two neighbouring edges match their centres. Hold them at the back and on the right; the other two swap.'
          : 'Do this once from any side. After that two neighbours will match.',
      }
    }
    case 'place': {
      const u = AUF.find((v) => all(act(c, path(v)), TOP_EDGES))!
      if (u) return { stage, parts: [[u]], piece: [], title: 'Line up the top edges', why: 'Turn the top until every edge matches its centre.' }
      const right = TOP_CORNERS.filter((i) => placed(c, i))
      const hands = right.length === 1 ? setUp(c, (t) => placed(t, 8))! : []
      return {
        stage, parts: [hands, CYCLE], teaches: 'lbl-place',
        piece: right.length === 1 ? ids(pieceOf(right[0])) : [],
        title: right.length === 1 ? 'Move the other three corners' : 'No corner is in place yet',
        why: right.length === 1
          ? 'One corner has the right three colours for its spot. Hold it at the front right; the other three travel in a circle.'
          : 'Do this once from any side. After that one corner will be in place.',
      }
    }
    case 'twist': {
      const u = AUF.find((v) => all(act(c, path(v)), TOP_EDGES))!
      if (u) return { stage, parts: [[u]], piece: [], title: 'Line up the top edges', why: 'Turn the top until every edge matches its centre.' }
      const k = SPIN.findIndex((y) => act(c, path(y))[8] !== 8)
      const parts: Move[][] = [path(SPIN[k])]
      let t = act(c, parts[0])
      let top = 0
      for (let corner = 0; corner < 4; corner++) {
        if (t[8] >= 9 && top) parts.push([write('U', top)])
        if (t[8] >= 9) top = 0
        for (let n = 0; t[8] >= 9 && n < 6; n++) {
          parts.push(TWIST)
          t = apply(t, TWIST)
        }
        t = turn(t, 'U')
        top++
      }
      if (top % 4) parts.push([write('U', top)])
      return {
        stage, parts, piece: [], teaches: 'lbl-twist',
        title: 'Twist the corners until yellow is up',
        why: 'The cube looks broken in between. Keep going: finish each corner completely, and move on only by turning the top.',
      }
    }
    case 'align': {
      const u = AUF.find((v) => all(act(c, path(v)), TOP_EDGES))!
      return { stage, parts: [[u]], piece: [], title: 'Last turn', why: 'Turn the top until every side is one colour.' }
    }
    case 'done':
      return { stage, parts: [], piece: [], title: 'Solved', why: '' }
  }
}

/** Names from before the cube was turned around, for each name after it */
const heldIds = (setup: readonly Move[]) => apply(solved(), setup.filter((m) => m[0] === 'y'))

function pairStep(c: Cube, { tool, setup }: Play, hold: Hold, ids: (v: number[]) => number[], named: (p: number[]) => string): Step {
  const back = heldIds(setup)
  const corner = ids(pieceOf(29).map((i) => back[i]))
  const edge = ids(pieceOf(23).map((i) => back[i]))
  const [, right, front] = setup.filter((m) => m[0] === 'y').reduce(rotateHold, hold)
  return {
    stage: 'pairs', parts: lineUp(setup, tool.alg).parts, piece: [...corner, ...edge], teaches: tool.case.id, setup,
    title: `The ${named(edge)} pair`,
    why: `Hold its slot at the front right. ${spotPair(act(c, setup), COLOURS[front], COLOURS[right])}`,
    also: [[...setup, ...tool.moves]],
  }
}

/** The first of the algorithms that finish the cube */
function lastStep(c: Cube, [play, ...rest]: Play[]): Step {
  const { tool, setup } = play
  const { id, name, hint, algs, kind } = tool.case
  const held = act(c, setup)
  const taught = tool.alg === algs[0]
  // Turning the top or walking around the cube the same way shows the same picture
  const walk = setup.map((m) => m.replace('U', 'y'))
  const step = {
    parts: lineUp(setup, tool.alg).parts, setup, piece: [], teaches: id,
    also: [[...setup, ...tool.moves], [...walk, ...tool.moves]],
  }
  if (kind === 'oll') {
    const cross = ['oll-line', 'oll-hook', 'oll-dot'].includes(id)
    return {
      ...step, stage: 'oll',
      title: cross ? `Yellow cross: ${name}` : `Yellow top: ${name}`,
      why: cross ? spotTop(held).split('. ')[0].replace(/\.?$/, '. The corners do not count yet.') : (taught && hint) || spotTop(held),
    }
  }
  if (rest.length > 0) {
    return {
      ...step, stage: 'pll', title: `Corners first: ${name}`,
      why: id === 'pll-t'
        ? 'Look for two corners of the same colour on one side, the headlights. Hold them on the left. The edges come next.'
        : 'No side has two corners of the same colour. Any side can be in front. The edges come next.',
    }
  }
  return {
    ...step, stage: 'pll', title: `Finish: ${name}`,
    why: (taught && hint) || 'One algorithm puts the last pieces in place.',
  }
}

/** Which of `spots` became solved by `moves`, named in the numbering used before the cube was turned around */
function relabelled(before: Cube, moves: Move[], after: Cube, spots: number[]): number {
  const spin = moves.find((m) => m[0] === 'y')
  const map = apply(solved(), spin ? [spin] : [])
  return spots.map((s) => [s, map[s]] as const).find(([s, old]) => after[s] === s && before[old] !== old)![1]
}

function cornerAt(c: Cube, spin: string, spot: number): number {
  const map = apply(solved(), path(spin))
  return c[map[spot]]
}
