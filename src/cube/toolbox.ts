/**
 * Solves with the algorithms someone knows: whole pairs for the first two layers, then the
 * last layer in as few looks as those algorithms allow. When they do not lead to a solved
 * cube, the answer is null and the coach goes on with its beginner steps.
 */
import { BY_ID, type Case } from '../data/algs'
import { names, topYellow, twoLayers } from './cases'
import { apply, isSolved, parse, solved, turn, type Cube, type Move } from './moves'
import { lineUp } from './rep'

export interface Tool {
  case: Case
  alg: string
  moves: Move[]
  /** The whole algorithm as one step: what ends up at position i is called name[cube[from[i]]] */
  from: Uint8Array
  name: Uint8Array
}

export interface Toolbox {
  tools: Tool[]
  /** Solve the cross at the bottom at once instead of building the daisy first */
  direct: boolean
}

export const BEGINNER: Toolbox = { tools: [], direct: false }

const compiled = new Map<string, Pick<Tool, 'moves' | 'from' | 'name'>>()

export function toolbox(cases: Iterable<string>, algOf: (c: Case) => string, direct: boolean): Toolbox {
  const tools = [...new Set(cases)].flatMap((id) => {
    const c = BY_ID.get(id)
    if (!c || c.kind === 'free') return []
    const alg = algOf(c)
    let form = compiled.get(alg)
    if (!form) {
      const moves = parse(alg)
      const from = apply(solved(), moves)
      form = { moves, from, name: names(from) ?? solved() }
      compiled.set(alg, form)
    }
    return [{ case: c, alg, ...form }]
  })
  return { tools, direct }
}

export const has = (box: Toolbox, kind: Case['kind']) => box.tools.some((t) => t.case.kind === kind)

/** One algorithm, lined up */
export interface Play {
  tool: Tool
  setup: Move[]
}

const AUF = ['', 'U', "U'", 'U2']
const SPIN = ['', 'y', "y'", 'y2']
const CROSS = [28, 30, 32, 34]
// Same order: front right, front left, back left, back right
const CORNERS = [29, 27, 33, 35]
const EDGES = [23, 21, 50, 48]
const SLOTS = [0, 1, 2, 3]

const act = (cube: Cube, moves: readonly Move[]): Cube => {
  const c = apply(cube, moves)
  const back = names(c)
  return back ? c.map((id) => back[id]) : c
}
const use = (cube: Cube, { from, name }: Tool): Cube => cube.map((_, i) => name[cube[from[i]]])
const paired = (cube: Cube, slot: number) => cube[CORNERS[slot]] === CORNERS[slot] && cube[EDGES[slot]] === EDGES[slot]

/** Every way to hold the cube and turn the top. Holding comes first, so the turn can merge with the algorithm. */
const views = (cube: Cube) =>
  AUF.flatMap((u, j) => SPIN.map((y, k) => {
    const setup = [y, u].filter(Boolean)
    return { setup, cube: act(cube, setup), cost: (j ? 1 : 0) + (k ? 1.5 : 0) }
  }))

/** Cheapest pair a known algorithm can put in, without breaking what is done */
export function pair(cube: Cube, box: Toolbox): (Play & { cost: number }) | null {
  const tools = box.tools.filter((t) => t.case.kind === 'f2l')
  if (tools.length === 0) return null
  let best: (Play & { cost: number }) | null = null
  for (const view of views(cube)) {
    const c = view.cube
    if (paired(c, 0)) continue
    const keep = [
      ...CROSS,
      ...SLOTS.slice(1).flatMap((s) => (paired(c, s) ? [CORNERS[s], EDGES[s]] : c[CORNERS[s]] === CORNERS[s] ? [CORNERS[s]] : [])),
    ]
    const want = [CORNERS[0], EDGES[0], ...keep]
    for (const tool of tools) {
      if (!want.every((i) => tool.name[c[tool.from[i]]] === i)) continue
      const cost = lineUp(view.setup, tool.alg).path.length + view.cost
      if (!best || cost < best.cost) best = { tool, setup: view.setup, cost }
    }
  }
  return best
}

const F2L_COUNT = [...BY_ID.values()].filter((c) => c.kind === 'f2l').length
/** With every pair case at hand, a stuck piece is the only thing that can be in the way */
export const allPairs = (box: Toolbox) => box.tools.filter((t) => t.case.kind === 'f2l').length === F2L_COUNT

const LIFTS = ["R U R'", "R U' R'", "F' U' F"].map(parse)

/** Bring a piece that sits in the wrong slot to the top, so that a pair case comes up */
export function lift(cube: Cube, box: Toolbox): { setup: Move[]; moves: Move[] } | null {
  interface Node { cube: Cube; first: { setup: Move[]; moves: Move[] } | null; cost: number }
  let level: Node[] = [{ cube, first: null, cost: 0 }]
  for (let depth = 0; depth < 3; depth++) {
    const next: Node[] = []
    for (const node of level) {
      for (const view of views(node.cube)) {
        if (paired(view.cube, 0)) continue
        for (const moves of LIFTS) {
          const c = act(view.cube, moves)
          if (!CROSS.every((i) => c[i] === i) || !SLOTS.every((s) => !paired(view.cube, s) || paired(c, s))) continue
          next.push({ cube: c, first: node.first ?? { setup: view.setup, moves }, cost: node.cost + view.cost + 3 })
        }
      }
    }
    const hits = next.flatMap((n) => {
      // Looking for the pair itself is slow, so only do it where both pieces are within reach
      if (!SLOTS.some((s) => reachable(n.cube, s))) return []
      const play = pair(n.cube, box)
      return play ? [{ first: n.first!, cost: n.cost + play.cost }] : []
    })
    if (hits.length > 0) return hits.sort((a, b) => a.cost - b.cost)[0].first
    level = next.slice(0, 200)
  }
  return null
}

/** Corner and edge are on top or in their own slot */
function reachable(cube: Cube, slot: number): boolean {
  const near = (id: number, own: number[]) => {
    const at = cube.indexOf(id)
    return TOP.has(at) || own.includes(at)
  }
  return !paired(cube, slot) && near(CORNERS[slot], CORNER_SPOTS[slot]) && near(EDGES[slot], EDGE_SPOTS[slot])
}
const TOP = new Set([0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 18, 19, 20, 36, 37, 38, 45, 46, 47])
const CORNER_SPOTS = [[29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51]]
const EDGE_SPOTS = [[23, 12], [21, 41], [50, 39], [48, 14]]

// ---------------------------------------------------------------- last layer

const edgesUp = (c: Cube) => [1, 3, 5, 7].every((i) => c[i] < 9)
const lined = (c: Cube, test: (c: Cube) => boolean) => test(c) || (['U', 'U2', "U'"] as Move[]).some((u) => test(turn(c, u)))
const cornersHome = (c: Cube) => [0, 2, 6, 8].every((i) => c[i] === i)

/** Two-look algorithms for the first look */
const CROSS_CASES = ['oll-line', 'oll-hook', 'oll-dot']
const CORNER_CASES = ['pll-t', 'pll-y']

/** The first way to line each algorithm up that gets where `goal` wants */
function reach(cube: Cube, tools: Tool[], goal: (c: Cube) => boolean): (Play & { cube: Cube })[] {
  return tools.flatMap((tool) => {
    for (const u of AUF) {
      const setup = u ? [u] : []
      const end = use(u ? turn(cube, u) : cube, tool)
      if (twoLayers(end) && goal(end)) return [{ tool, setup, cube: end }]
    }
    return []
  })
}

/** Fewest algorithms, then fewest turns, from here to a solved cube. Null when the known ones do not get there. */
export function lastLayer(cube: Cube, box: Toolbox): Play[] | null {
  const oll = box.tools.filter((t) => t.case.kind === 'oll')
  const pll = box.tools.filter((t) => t.case.kind === 'pll')
  const cost = (plays: Play[]) => plays.length * 100 + plays.reduce((n, p) => n + p.setup.length + p.tool.moves.length, 0)
  const best = (options: Play[][]) => options.sort((a, b) => cost(a) - cost(b))[0] ?? null
  const follow = (steps: (Play & { cube: Cube })[], then: (c: Cube) => Play[] | null) =>
    steps.flatMap(({ cube: c, ...play }) => {
      const rest = then(c)
      return rest ? [[play, ...rest]] : []
    })

  const permute = (c: Cube): Play[] | null => {
    if (lined(c, isSolved)) return []
    const once = follow(reach(c, pll, (e) => lined(e, isSolved)), () => [])
    if (once.length > 0 || lined(c, cornersHome)) return best(once)
    const corners = pll.filter((t) => CORNER_CASES.includes(t.case.id))
    return best(follow(reach(c, corners, (e) => topYellow(e) && lined(e, cornersHome)), permute))
  }
  const orient = (c: Cube): Play[] | null => {
    if (topYellow(c)) return permute(c)
    const once = follow(reach(c, oll, topYellow), permute)
    if (edgesUp(c)) return best(once)
    const cross = oll.filter((t) => CROSS_CASES.includes(t.case.id))
    return best([...once, ...follow(reach(c, cross, (e) => edgesUp(e) && !topYellow(e)), orient)])
  }
  return orient(cube)
}
