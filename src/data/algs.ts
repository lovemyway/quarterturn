/**
 * Every case the app teaches. Held yellow up, green in front.
 * The first algorithm is the one taught; the rest are alternatives you can switch to.
 * tests/algs.test.ts proves each one by running it.
 */
export type Kind = 'free' | 'f2l' | 'oll' | 'pll'

export interface Case {
  id: string
  name: string
  kind: Kind
  group: string
  algs: string[]
  /** How to recognise it, or what it is for */
  hint?: string
}

const make = (kind: Kind, prefix: string) => (group: string, rows: [string, string, string[], string?][]): Case[] =>
  rows.map(([id, name, algs, hint]) => ({ id: `${prefix}-${id}`, name, kind, group, algs, hint }))

const trigger = make('free', 'tr')
const layer = make('free', 'lbl')
const f2l = make('f2l', 'f2l')
const oll = make('oll', 'oll')
const pll = make('pll', 'pll')

const TRIGGERS: Case[] = [
  ...trigger('Triggers', [
    ['right', 'Right trigger', ["(R U R' U')"], 'The most used four moves in cubing. Six in a row bring the cube back to where it was.'],
    ['left', 'Left trigger', ["(L' U' L U)"], 'The right trigger in a mirror, done with the left hand.'],
    ['right-back', 'Right trigger, undone', ["(U R U' R')"], 'The right trigger backwards. Many longer algorithms contain it.'],
    ['sledge', 'Sledgehammer', ["(R' F R F')"], 'Flips an edge while it moves a corner. Hold the front layer with your thumb.'],
    ['hedge', 'Hedgeslammer', ["(F R' F' R)"], 'The sledgehammer backwards.'],
    ['sexy-wide', 'Wide trigger', ["(r U R' U')"], 'The right trigger that starts with two layers.'],
  ]),
]

const LAYERS: Case[] = [
  ...layer('First two layers', [
    ['corner', 'Drop in a corner', ["(R U R' U')"], 'The corner sits above its slot at the front right. Repeat until it is in with white facing down: 1, 3 or 5 times.'],
    ['edge-right', 'Middle edge to the right', ["(U R U' R') (U' F' U F)"], 'The edge matches the front centre and belongs in the slot on the right.'],
    ['edge-left', 'Middle edge to the left', ["(U' L' U L) (U F U' F')"], 'The edge matches the front centre and belongs in the slot on the left.'],
  ]),
  ...layer('Last layer', [
    ['cross', 'Yellow cross', ["F (R U R' U') F'"], 'Dot: do it three times. L in the back left: twice. Line lying flat: once.'],
    ['edges', 'Match the yellow edges', ["(R U R' U) (R U2 R') U"], 'Hold two matching edges at the back and on the right.'],
    ['place', 'Place the yellow corners', ["(U R U' L') (U R' U' L)"], 'Keep a corner that is already in the right place at the front right.'],
    ['twist', 'Twist the yellow corners', ["(R' D' R D) (R' D' R D)"], 'Repeat until yellow is up at the front right, then turn only the top layer to bring the next corner.'],
  ]),
]

const LOOK: Case[] = [
  ...oll('Yellow cross', [
    ['line', 'Line', ["F (R U R' U') F'"], 'Two yellow edges in a line, held from left to right.'],
    ['hook', 'L shape', ["f (R U R' U') f'", "F (U R U' R') F'"], 'Two yellow edges that touch, held in front and on the right.'],
    ['dot', 'Dot', ["F (R U R' U') F' f (R U R' U') f'"], 'No yellow edge is up. It is the line algorithm followed by the L shape one.'],
  ]),
]

const F2L: Case[] = [
  ...f2l('Easy pairs', [
    ['1', 'F2L 1', ["U (R U' R')", "R' F R F'"]],
    ['2', 'F2L 2', ["U' (F' U F)", "F R' F' R"]],
    ['3', 'F2L 3', ["(F' U' F)"]],
    ['4', 'F2L 4', ["(R U R')"]],
  ]),
  ...f2l('White on the side, split', [
    ['5', 'F2L 5', ["U' (R U R') U2 (R U' R')"]],
    ['6', 'F2L 6', ["U (F' U' F) U2 (F' U F)"]],
    ['7', 'F2L 7', ["U' (R U2 R') U2 (R U' R')"]],
    ['8', 'F2L 8', ["U (F' U2 F) U2 (F' U F)"]],
    ['9', 'F2L 9', ["U (F' U' F) U' (F' U' F)", "U' (R U' R') U (F' U' F)"]],
    ['10', 'F2L 10', ["U' (R U R') U (R U R')"]],
  ]),
  ...f2l('White on the side, together', [
    ['11', 'F2L 11', ["U' (R U2 R') U (F' U' F)"]],
    ['12', 'F2L 12', ["(R' U2 R2) (U R2 U R)", "U (F' U2 F) U' (R U R')"]],
    ['13', 'F2L 13', ["U (F' U F) U' (F' U' F)"]],
    ['14', 'F2L 14', ["U' (R U' R') U (R U R')"]],
    ['15', 'F2L 15', ["(F' U F) U2 (R U R')"]],
    ['16', 'F2L 16', ["(R U' R') U2 (F' U' F)"]],
  ]),
  ...f2l('White on top', [
    ['17', 'F2L 17', ["(R U2 R') U' (R U R')"]],
    ['18', 'F2L 18', ["(F' U2 F) U (F' U' F)"]],
    ['19', 'F2L 19', ["U (R U2 R') U (R U' R')"]],
    ['20', 'F2L 20', ["U' (F' U2 F) U' (F' U F)"]],
    ['21', 'F2L 21', ["U2 (R U R') U (R U' R')", "(R U' R') U2 (R U R')"]],
    ['22', 'F2L 22', ["U2 (F' U' F) U' (F' U F)", "(F' U F) U2 (F' U' F)"]],
    ['23', 'F2L 23', ["U (R U' R') U' (R U' R') U (R U' R')"]],
    ['24', 'F2L 24', ["U' (F' U F) U (F' U F) U' (F' U F)"]],
  ]),
  ...f2l('Corner already in the slot', [
    ['25', 'F2L 25', ["U' (R' F R F') (R U R')", "U' (F' U F) U (R U' R')"]],
    ['26', 'F2L 26', ["U (R U' R') U' (F' U F)", "U (R U' R') (F R' F' R)"]],
    ['27', 'F2L 27', ["(R U' R') U (R U' R')"]],
    ['28', 'F2L 28', ["(F' U F) U' (F' U F)", "(R U R' U') (F R' F' R)"]],
    ['29', 'F2L 29', ["(F' U' F) U (F' U' F)", "(R' F R F') U (R U' R')"]],
    ['30', 'F2L 30', ["(R U R') U' (R U R')"]],
  ]),
  ...f2l('Edge already in the slot', [
    ['31', 'F2L 31', ["U' (R' F R F') (R U' R')", "(R U' R') U (F' U F)"]],
    ['32', 'F2L 32', ["(U R U' R') (U R U' R') (U R U' R')"]],
    ['33', 'F2L 33', ["U' (R U' R') U2 (R U' R')"]],
    ['34', 'F2L 34', ["U (F' U F) U2 (F' U F)", "U (R U R') U2 (R U R')"]],
    ['35', 'F2L 35', ["U' (R U R') U (F' U' F)"]],
    ['36', 'F2L 36', ["U (F' U' F) U' (R U R')"]],
  ]),
  ...f2l('Both in the slot, wrong', [
    ['37', 'F2L 37', ["(R2 U2) (F R2 F') (U2 R' U R')"]],
    ['38', 'F2L 38', ["(R U' R') U' (R U R') U2 (R U' R')"]],
    ['39', 'F2L 39', ["(R U' R') U (R U2 R') U (R U' R')"]],
    ['40', 'F2L 40', ["(r U' r') U2 (r U r') (R U R')"]],
    ['41', 'F2L 41', ["(R U' R') (r U' r') U2 (r U r')"]],
  ]),
]

const OLL: Case[] = [
  ...oll('Edges done', [
    ['27', 'Sune', ["(R U R' U) (R U2 R')"], 'One corner is up. Hold it at the front left; yellow faces you at the front right.'],
    ['26', 'Antisune', ["(R U2 R') (U' R U' R')", "(R' U' R U') (R' U2 R)"], 'One corner is up. Hold it at the back right; yellow faces you at the front left.'],
    ['21', 'H', ["(R U2 R') (U' R U R') (U' R U' R')", "F (R U R' U') (R U R' U') (R U R' U') F'"], 'No corner is up. Two pairs of headlights, one facing you and one at the back.'],
    ['22', 'Pi', ["(R U2 R2) (U' R2 U' R2) (U2 R)"], 'No corner is up. One pair of headlights, held on the left.'],
    ['23', 'Headlights', ["(R2 D' R U2) (R' D R U2 R)", "(R2 D R' U2) (R D' R' U2 R')"], 'Two corners are up, held in front. The other two show headlights at the back.'],
    ['24', 'T', ["(r U R' U') (r' F R F')"], 'Two corners are up, held on the right. The other two face the front and the back.'],
    ['25', 'Bowtie', ["F' (r U R' U') (r' F R)"], 'The two corners that are up sit diagonally.'],
  ]),
  ...oll('Corners done', [
    ['28', 'Stealth', ["(r U R' U') M (U R U' R')", "(r U R' U') (r' R U) (R U' R')"]],
    ['57', 'Mummy', ["(R U R' U') M' (U R U' r')"]],
  ]),
  ...oll('T shapes', [
    ['33', 'Shoelaces', ["(R U R' U') (R' F R F')"]],
    ['45', 'Suit up', ["F (R U R' U') F'"]],
  ]),
  ...oll('Squares', [
    ['5', 'Left square', ["(r' U2 R) (U R' U r)"]],
    ['6', 'Right square', ["(r U2 R') (U' R U' r')"]],
  ]),
  ...oll('Small lightning', [
    ['7', 'Lightning', ["(r U R' U) (R U2 r')"]],
    ['8', 'Reverse lightning', ["(r' U' R U') (R' U2 r)"]],
    ['11', 'Downstairs', ["r' (R2 U R' U) (R U2 R') U M'"]],
    ['12', 'Upstairs', ["M' (R' U' R U') (R' U2 R) U' M", "F (R U R' U') F' U F (R U R' U') F'"]],
  ]),
  ...oll('Big lightning', [
    ['39', 'Left bolt', ["(L F' L') (U' L U F) (U' L')"]],
    ['40', 'Right bolt', ["(R' F R) (U R' U' F') (U R)"]],
  ]),
  ...oll('Fish', [
    ['9', 'Kite', ["(R U R' U') (R' F R2) (U R' U' F')"]],
    ['10', 'Anti-kite', ["(R U R' U) (R' F R F') (R U2 R')"]],
    ['35', 'Fish salad', ["(R U2 R2) (F R F') (R U2 R')"]],
    ['37', 'Mounted fish', ["F (R U' R' U') (R U R' F')"]],
  ]),
  ...oll('Knights', [
    ['13', 'Gun', ["F (U R U' R2) (F' R U) (R U' R')"]],
    ['14', 'Anti-gun', ["(R' F R) (U R' F' R) (F U' F')"]],
    ['15', 'Squeegee', ["(r' U' r) (R' U' R U) (r' U r)"]],
    ['16', 'Anti-squeegee', ["(r U r') (R U R' U') (r U' r')"]],
  ]),
  ...oll('Awkward shapes', [
    ['29', 'Spotted chameleon', ["(R U R' U') (R U' R') (F' U' F) (R U R')"]],
    ['30', 'Anti-spotted chameleon', ["F (R' F R2) (U' R' U' R) (U R' F2)"]],
    ['41', 'Awkward fish', ["(R U R' U) (R U2 R') F (R U R' U') F'"]],
    ['42', 'Lefty awkward fish', ["(R' U' R U') (R' U2 R) F (R U R' U') F'"]],
  ]),
  ...oll('P shapes', [
    ['31', 'Couch', ["(R' U' F) (U R U' R') (F' R)"]],
    ['32', 'Anti-couch', ["(L U F') (U' L' U L) (F L')"]],
    ['43', 'Anti-P', ["f' (L' U' L U) f", "(R' U' F') (U F R)"]],
    ['44', 'P', ["f (R U R' U') f'", "F (U R U' R') F'"]],
  ]),
  ...oll('C shapes', [
    ['34', 'City', ["(R U R2 U') (R' F R U) (R U' F')"]],
    ['46', 'Seein’ headlights', ["R' U' (R' F R F') U R"]],
  ]),
  ...oll('W shapes', [
    ['36', 'Wario', ["(L' U' L U') (L' U L U) (L F' L' F)"]],
    ['38', 'Mario', ["(R U R' U) (R U' R' U') (R' F R F')"]],
  ]),
  ...oll('L shapes', [
    ['47', 'Anti-breakneck', ["F' (L' U' L U) (L' U' L U) F"]],
    ['48', 'Breakneck', ["F (R U R' U') (R U R' U') F'"]],
    ['49', 'Back squeezy', ["(r U' r2) (U r2 U r2) (U' r)"]],
    ['50', 'Front squeezy', ["(r' U r2) (U' r2 U' r2) (U r')"]],
    ['53', 'Frying pan', ["(r' U' R U') (R' U R U') (R' U2 r)"]],
    ['54', 'Anti-frying pan', ["(r U R' U) (R U' R' U) (R U2 r')"]],
  ]),
  ...oll('Lines', [
    ['51', 'Bottlecap', ["f (R U R' U') (R U R' U') f'"]],
    ['52', 'Rice cooker', ["(R U R' U) (R U' B U') (B' R')", "(R' F' U' F U') (R U R' U R)"]],
    ['55', 'Highway', ["(R U2 R2) (U' R U' R' U2) (F R F')"]],
    ['56', 'Streetlights', ["(r U r') (U R U' R') (U R U' R') (r U' r')"]],
  ]),
  ...oll('Dots', [
    ['1', 'Blank', ["(R U2 R2) (F R F') U2 (R' F R F')"]],
    ['2', 'Zamboni', ["F (R U R' U') F' f (R U R' U') f'"]],
    ['3', 'Right dot', ["f (R U R' U') f' U' F (R U R' U') F'"]],
    ['4', 'Left dot', ["f (R U R' U') f' U F (R U R' U') F'"]],
    ['17', 'Slash', ["(R U R' U) (R' F R F') U2 (R' F R F')"]],
    ['18', 'Crown', ["(r U R' U) (R U2 r2) (U' R U' R') (U2 r)"]],
    ['19', 'Bunny', ["M U (R U R' U') M' (R' F R F')"]],
    ['20', 'Checkers', ["M U (R U R' U') M2 (U R U' r')"]],
  ]),
]

const PLL: Case[] = [
  ...pll('Edges only', [
    ['ua', 'Ua', ["(M2 U M) (U2 M' U M2)", "(R U' R U) (R U R U') (R' U' R2)"], 'One finished bar, held at the back. The front edge belongs on the right.'],
    ['ub', 'Ub', ["(M2 U' M) (U2 M' U' M2)", "(R2 U R U) (R' U' R' U') (R' U R')"], 'One finished bar, held at the back. The front edge belongs on the left.'],
    ['h', 'H', ["(M2 U M2) U2 (M2 U M2)"], 'Headlights on all four sides, with the opposite colour between them.'],
    ['z', 'Z', ["(M' U M2) (U M2 U M') (U2 M2)", "(M2 U M2 U) (M' U2 M2) (U2 M')"], 'Headlights on all four sides, with a neighbouring colour between them.'],
  ]),
  ...pll('Corners only', [
    ['aa', 'Aa', ["x (R' U R') D2 (R U' R') D2 R2 x'"], 'Headlights at the back. Two pairs meet at the front left.'],
    ['ab', 'Ab', ["x R2 D2 (R U R') D2 (R U' R) x'"], 'Headlights on the right. Two pairs meet at the front left.'],
    ['e', 'E', ["x' (R U' R' D) (R U R' D') (R U R' D) (R U' R' D') x"], 'No pair and no headlights anywhere; every edge is right.'],
  ]),
  ...pll('Two next to each other', [
    ['t', 'T', ["(R U R' U') (R' F R2) (U' R' U' R) (U R' F')"], 'Headlights on the left. A pair in front and a pair at the back, both at the left end.'],
    ['f', 'F', ["(R' U' F') (R U R' U') (R' F R2) (U' R' U' R) (U R' U R)"], 'One full bar, held on the left. Nothing else matches.'],
    ['ja', 'Ja', ["(R' U L' U2) (R U' R' U2) (R L)", "x R2 (F R F') (R U2 r') (U r U2) x'"], 'One full bar, held in front, and a pair on every other side.'],
    ['jb', 'Jb', ["(R U R' F') (R U R' U') (R' F R2) (U' R')"], 'One full bar, held on the left, and a pair on every other side.'],
    ['ra', 'Ra', ["(R U' R' U') (R U R D) (R' U' R D') (R' U2 R')"], 'Headlights on the left and a pair in front.'],
    ['rb', 'Rb', ["(R2 F R U) (R U' R' F') (R U2 R' U2 R)"], 'Headlights on the left and a pair at the back.'],
  ]),
  ...pll('Opposite corners', [
    ['y', 'Y', ["F (R U' R' U') (R U R' F') (R U R' U') (R' F R F')"], 'A pair in front and a pair on the right that do not meet. No headlights.'],
    ['v', 'V', ["(R' U R' U') (R D' R' D) (R' U D' R2) (U' R2 D R2)", "(R' U R' U') y (R' F' R2 U') (R' U R' F) (R F)"], 'Two pairs that meet at the front left. No headlights.'],
    ['na', 'Na', ["(R U R' U) (R U R' F') (R U R' U') (R' F R2 U') (R' U2 R U' R')"], 'A pair on every side, no bar and no headlights.'],
    ['nb', 'Nb', ["(R' U R U') (R' F' U' F) (R U R' F) (R' F' R U' R)"], 'A pair on every side, the mirror of Na.'],
  ]),
  ...pll('Two circles (G)', [
    ['ga', 'Ga', ["(R2 U R' U R' U') (R U' R2) (U' D) (R' U R D')"], 'Headlights on the left, a pair in front.'],
    ['gb', 'Gb', ["(R' U' R) (U D') (R2 U R' U) (R U' R U') (R2 D)"], 'Headlights on the left, a pair on the right at the back end.'],
    ['gc', 'Gc', ["(R2 U' R U' R U) (R' U R2) (U D') (R U' R' D)"], 'Headlights on the left, a pair at the back.'],
    ['gd', 'Gd', ["(R U R') (U' D) (R2 U' R U') (R' U R' U) (R2 D')"], 'Headlights on the left, a pair on the right at the front end.'],
  ]),
]

export const CASES: Case[] = [...TRIGGERS, ...LAYERS, ...LOOK, ...F2L, ...OLL, ...PLL]
export const BY_ID = new Map(CASES.map((c) => [c.id, c]))

export interface AlgSet {
  id: string
  name: string
  about: string
  cases: string[]
}

const ids = (list: Case[]) => list.map((c) => c.id)

export const SETS: AlgSet[] = [
  { id: 'triggers', name: 'Triggers', about: 'Four-move building blocks. Everything longer is made of these.', cases: ids(TRIGGERS) },
  { id: 'layers', name: 'First solve', about: 'The seven algorithms that solve the whole cube, layer by layer.', cases: ids(LAYERS) },
  {
    id: 'oll2', name: 'Two-look OLL', about: 'Make the top yellow in two steps.',
    cases: [...ids(LOOK), 'oll-27', 'oll-26', 'oll-21', 'oll-22', 'oll-23', 'oll-24', 'oll-25'],
  },
  {
    id: 'pll2', name: 'Two-look PLL', about: 'Finish the last layer in two steps.',
    cases: ['pll-t', 'pll-y', 'pll-ua', 'pll-ub', 'pll-h', 'pll-z'],
  },
  { id: 'f2l', name: 'F2L', about: 'Solve a corner and its edge together.', cases: ids(F2L) },
  { id: 'oll', name: 'Full OLL', about: 'Make the top yellow with one algorithm.', cases: ids(OLL) },
  { id: 'pll', name: 'Full PLL', about: 'Finish the last layer with one algorithm.', cases: ids(PLL) },
]
