/**
 * The why behind the solve, told with moving pictures: one story about the whole plan and
 * one with typical cases for every step. Held yellow up, green in front, like everything
 * else: orange is right, red is left, blue is behind, white is below.
 */
import { apply, invert, isRotation, parse, pieceOf, solved, STICKERS, turn, type Cube, type Move } from '../cube/moves'
import { before } from '../cube/cases'
import { next, stageOf } from '../cube/coach'
import { rotateHold, stickerIds, toCore, YELLOW_UP } from '../cube/hold'
import { STEPS, type StepId } from '../cube/steps'
import { STEP } from './steps'

export interface Beat {
  title: string
  text: string
  /** Where it begins. Otherwise where the last one ended. */
  start?: Cube
  moves?: Move[]
  /** The moves are not the point: play them without announcing each one, and do not spell them out */
  fast?: boolean
  /** What the moves are about, piece by piece */
  parts?: Part[]
  dim?: number[]
  mark?: number[]
  /** Pictures that follow each other instead of moves: what is greyed out in each */
  frames?: number[][]
  /** The bottom cannot be seen from above */
  below?: boolean
}

export interface Part {
  name: string
  /** Number of moves */
  size: number
  /** The piece to keep an eye on */
  mark: number[]
}

export interface Case {
  name: string
  beats: Beat[]
}

export interface Story {
  title: string
  cases: Case[]
}

// ------------------------------------------------------------------ what to grey out

const ids = (test: (pos: readonly number[], normal: readonly number[]) => boolean) =>
  STICKERS.flatMap((s, i) => (test(s.pos, s.normal) ? [i] : []))
const size = (pos: readonly number[]) => pos.filter((v) => v !== 0).length
const centres = ids((p) => size(p) === 1)
const all = STICKERS.map((_, i) => i)
const without = (...keep: number[][]) => all.filter((i) => !keep.flat().includes(i))

const whiteEdges = [28, 30, 32, 34].flatMap(pieceOf)
const whiteCorners = [27, 29, 33, 35].flatMap(pieceOf)
const middleEdges = [21, 23, 48, 50].flatMap(pieceOf)
const topEdges = [1, 3, 5, 7]

/** What matters up to each step. The rest is grey, because it does not have to be right yet. */
const VIEW: Record<StepId, number[]> = {
  daisy: without(centres, whiteEdges),
  cross: without(centres, whiteEdges),
  corners: without(centres, whiteEdges, whiteCorners),
  middle: without(centres, whiteEdges, whiteCorners, middleEdges),
  'top-cross': without(centres, whiteEdges, whiteCorners, middleEdges, topEdges),
  'top-edges': without(centres, whiteEdges, whiteCorners, middleEdges, topEdges.flatMap(pieceOf)),
  place: [],
  twist: [],
}

const m = parse
const at = (alg: string): Cube => before(m(alg))
const rounds = (alg: string, n: number) => Array.from({ length: n }, () => alg).join(' ')

const TRIGGER = "R U R' U'"
const TO_RIGHT = "U R U' R' U' F' U F"
const TO_LEFT = "U' L' U L U F U' F'"
const LINE = "F R U R' U' F'"
const SUNE = "R U R' U R U2 R'"
const CYCLE = "U R U' L' U R' U' L"
const TWIST = "R' D' R D"

const daisy = apply(solved(), m('F2 R2 B2 L2'))
/** The top corners at home, every other one turned the other way */
const twisted = solved()
for (const [n, [a, b, c]] of [[8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11]].entries()) {
  const from = n % 2 ? [b, c, a] : [c, a, b]
  ;[a, b, c].forEach((to, k) => { twisted[to] = from[k] })
}
const petals = (alg: string): Cube => apply(daisy, invert(m(alg)))

/** The same greys and marks for all beats of a case */
const scene = (name: string, look: Pick<Beat, 'dim' | 'mark'>, beats: (Omit<Beat, 'moves'> & { moves?: string })[]): Case => ({
  name,
  beats: beats.map(({ moves, ...beat }) => ({ ...look, ...beat, moves: moves ? m(moves) : undefined })),
})

// ------------------------------------------------------------------ the whole plan

/** All four petals go up one by one and come down one by one, and every later step is needed, but rarely twice */
const EXAMPLE = m("B L F D2 F2 B2 L' F2 L' F2")

/** One real solve by the coach, cut into the eight steps */
function chapters(): Record<StepId, { moves: Move[]; parts: Part[] }> {
  const all = Object.fromEntries(STEPS.map((id) => [id, { moves: [], parts: [] }])) as unknown as Record<StepId, { moves: Move[]; parts: Part[] }>
  const from = stickerIds(YELLOW_UP)
  let picture = apply(solved(), EXAMPLE)
  let core = apply(solved(), EXAMPLE.map((move) => toCore(YELLOW_UP, move)))
  let hold = YELLOW_UP
  while (stageOf(core) !== 'done') {
    const step = next(core, hold)
    const { moves, parts } = all[step.stage as StepId]
    if (step.stage === 'twist') parts.push(...corners(step.parts, picture))
    else parts.push({ name: step.title, size: step.parts.flat().length, mark: step.piece.map((id) => from.indexOf(id)) })
    for (const move of step.parts.flat()) {
      moves.push(move)
      picture = turn(picture, move)
      if (isRotation(move)) hold = rotateHold(hold, move)
      else core = turn(core, toCore(hold, move))
    }
  }
  return all
}

/** The last step is one long line of turns. It is easier to follow corner by corner. */
function corners(rounds: Move[][], cube: Cube): Part[] {
  const parts: Part[] = []
  let size = 0
  let round = 0
  for (const moves of rounds) {
    const { length } = moves
    size += length
    if (length === 4) {
      // The corner at the front right
      const mark = pieceOf(8).map((spot) => cube[spot])
      if (round++ === 0) parts.push({ name: `Corner ${parts.length + 1}: repeat until yellow is up`, size: 0, mark })
      parts.at(-1)!.size += size
      size = 0
    } else round = 0
    cube = apply(cube, moves)
  }
  if (size > 0) parts.push({ name: 'Turn the top back', size, mark: [] })
  return parts
}

function plan(): Story {
  const solve = chapters()
  const step = (id: StepId, title: string, text: string): Beat => ({ title, text, ...solve[id], fast: true, dim: VIEW[id] })
  return {
    title: 'How it works',
    cases: [
      {
        name: 'The goal',
        beats: [
          { title: 'This is where you want to go', text: 'Every side has just one colour. That is the whole goal.', start: solved(), moves: m('y y y y'), dim: [] },
          { title: 'Every turn moves a whole layer', text: 'You can never move one piece alone: its neighbours come along. That is what makes the cube a puzzle.', start: solved(), moves: m("R U F'"), dim: [] },
          { title: 'The six centres stay where they are', text: 'So they show you where to go: the side with the green centre becomes green. White always sits opposite yellow, green opposite blue, orange opposite red.', start: apply(solved(), EXAMPLE), moves: m("R U R' U'"), dim: without(centres) },
          { title: 'Every other piece has one home', text: 'This corner is white, green and orange. It can only belong where those three sides meet. Bring all 20 pieces home and the cube is solved.', start: at(TRIGGER), moves: m(TRIGGER), dim: without(centres, pieceOf(29)), mark: pieceOf(29) },
        ],
      },
      {
        name: 'The plan',
        beats: [
          { title: 'Not side by side, but layer by layer', text: 'One finished side does not help you: its edges would not fit the sides around it. So you build from the bottom up. First the white layer, then the middle, then the top.', start: solved(), frames: [VIEW.corners, VIEW.middle, []] },
          { title: 'What is finished stays finished', text: 'To bring a piece in, you have to take a finished part apart for a moment. Fixed series of turns, called algorithms, always put it back together at the end. Watch the white layer.', start: at(TO_RIGHT), moves: m(TO_RIGHT), dim: VIEW.middle, mark: pieceOf(23) },
          { title: 'Here is a mixed cube', text: 'We solve it in eight small steps. Grey pieces are not important yet. They get their colour when it is their turn.', start: apply(solved(), EXAMPLE), frames: [[], VIEW.daisy] },
        ],
      },
      {
        name: 'The solve',
        beats: [
          step('daisy', 'Step 1: the daisy', 'The four white edges gather around the yellow centre. Up here there is plenty of room, so they do not get in each other’s way.'),
          step('cross', 'Step 2: the white cross', 'Every petal has a second colour. Above the centre of that colour, half a turn sends it down to white.'),
          { title: 'Now look from below', text: 'White has its cross, and every arm matches the side next to it. This is the skeleton of the first layer.', below: true, dim: VIEW.cross },
          step('corners', 'Step 3: white corners', 'Four corners fill the gaps between the arms. The same four turns, over and over, bring in every one of them. The first layer is done.'),
          step('middle', 'Step 4: the middle layer', 'Four edges without yellow go from the top into the middle. In this solve three of them were already home. Two of three layers are done.'),
          step('top-cross', 'Step 5: the yellow cross', 'From here on everything below only comes apart for a moment. First the four top edges turn yellow side up.'),
          step('top-edges', 'Step 6: yellow edges', 'Then they swap places until each one matches the centre below it.'),
          step('place', 'Step 7: place the corners', 'The last four corners travel to their own places. They may still be twisted.'),
          step('twist', 'Step 8: twist the corners', 'One corner after the other turns yellow side up. The layers below look broken meanwhile. With the last corner everything falls into place.'),
        ],
      },
      {
        name: 'What now',
        beats: [
          { title: 'Eight small steps, seven short algorithms', text: 'You do not have to remember any of this now. You learn one step at a time, and the app shows you every turn until you do not need it any more.', start: solved(), moves: m('y y y y'), dim: [] },
        ],
      },
    ],
  }
}

// ------------------------------------------------------------------ typical cases

const corner = pieceOf(29)
const right = pieceOf(23)
const left = pieceOf(21)

const STEP_STORIES: Record<StepId, () => Case[]> = {
  daisy: () => [
    scene('The goal', { dim: VIEW.daisy }, [
      { title: 'Four white petals', text: 'The four white edges sit around the yellow centre, white side up. What the grey pieces do does not matter.', start: daisy, frames: [[], VIEW.daisy] },
      { title: 'Why not straight down to white?', text: 'Up here you can see all four, and you can turn the top as often as you like without losing one.', moves: "U U U U" },
    ]),
    scene('In the middle layer', { dim: VIEW.daisy, mark: pieceOf(32) }, [
      { title: 'Find a white edge', text: 'This one sits in the middle layer, on the right. Its white side looks at you.', start: petals('R') },
      { title: 'Turn the side it sits on', text: 'The right side goes up and carries the edge to the top. White now looks up. That is a petal.', moves: 'R' },
    ]),
    scene('At the bottom', { dim: VIEW.daisy, mark: pieceOf(32) }, [
      { title: 'White looks down', text: 'You can see only the orange side of this edge. White is underneath. And orange does not belong under green.', start: apply(daisy, m('U F2')) },
      { title: 'Turn that side twice', text: 'After one turn it is in the middle layer, after two it is on top.', moves: 'F2' },
    ]),
    scene('On top, but wrong', { dim: VIEW.daisy, mark: pieceOf(32) }, [
      { title: 'White looks at you, not up', text: 'It is in the right place but the wrong way round. Turning the top does not change that.', start: petals("F U' R") },
      { title: 'Send it to the middle layer', text: 'One turn of the front, and you have the easy case from before.', moves: 'F' },
      { title: 'Make room on the right', text: 'There is a petal on the right already. Turn the top until the gap is there.', moves: "U'" },
      { title: 'Bring it up', text: 'The right side goes up, and white looks up.', moves: 'R' },
    ]),
  ],

  cross: () => [
    scene('The goal', { dim: VIEW.cross }, [
      { title: 'A white cross at the bottom', text: 'You see it here from below. It is the skeleton of the first layer.', start: solved(), below: true },
      { title: 'And every arm matches its side', text: 'The green arm meets the green centre, the orange arm the orange one. Without that the next steps do not work.' },
    ]),
    scene('It matches', { dim: VIEW.cross, mark: pieceOf(28) }, [
      { title: 'Look at the second colour', text: 'This petal is green on its side. The centre below it is green, too.', start: at('F2') },
      { title: 'Turn that side twice', text: 'The petal goes straight down and is home.', moves: 'F2' },
    ]),
    scene('It does not match', { dim: VIEW.cross, mark: pieceOf(32) }, [
      { title: 'Orange above green', text: 'If you sent it down here, it would end up at the wrong side.', start: at("U' R2") },
      { title: 'Turn the top first', text: 'Turn until orange is above orange.', moves: "U'" },
      { title: 'Now send it down', text: 'Turn the orange side twice.', moves: 'R2' },
    ]),
    scene('A cross that is wrong', { dim: VIEW.cross }, [
      { title: 'It looks fine from below', text: 'There is a white cross.', start: apply(solved(), m('D')), below: true },
      { title: 'But not from the side', text: 'No arm meets the centre of its own colour. A white cross alone is not enough.' },
      { title: 'Here one turn is enough', text: 'All four are off by the same amount. Usually just some are wrong: then bring those back up and send them down again above the right centre.', moves: "D'" },
    ]),
  ],

  corners: () => [
    scene('The goal', { dim: VIEW.corners }, [
      { title: 'The first layer is complete', text: 'White fills the bottom, and the bottom row of every side has the colour of its centre.', start: solved(), below: true },
      { title: 'Four corners are missing for that', text: 'Every corner with white on it belongs down there. Look for them on top first.', frames: [VIEW.cross, VIEW.corners] },
    ]),
    scene('How it goes in', { dim: VIEW.corners, mark: corner }, [
      { title: 'Hold it above its place', text: 'This corner is white, green and orange. So it belongs between green and orange, at the front right. White looks to the right.', start: at(TRIGGER) },
      { title: 'Open', text: 'The right side comes up and brings the place with it. Our corner moves to the back.', moves: 'R' },
      { title: 'Bring the corner over', text: 'The top turns, and the corner lands exactly there.', moves: 'U' },
      { title: 'Close', text: 'The right side goes back down and takes the corner along. White looks down: it is home.', moves: "R'" },
      { title: 'And the top goes back', text: 'Nothing changes below. But now the four turns are a habit you can repeat.', moves: "U'" },
    ]),
    scene('White on top', { dim: VIEW.corners, mark: corner }, [
      { title: 'White looks up', text: 'Same place, but the corner is twisted. The same four turns still do it, only more often.', start: at(rounds(TRIGGER, 3)) },
      { title: 'First round', text: 'The corner is in its place, but twisted. Do not stop here.', moves: TRIGGER },
      { title: 'Second round', text: 'It comes out again. Now white looks to the right, and that is the easy case.', moves: TRIGGER },
      { title: 'Third round', text: 'Home. If white looks at you in the beginning, it takes five rounds. You do not have to count: repeat until it is right.', moves: TRIGGER },
    ]),
    scene('Stuck at the bottom', { dim: VIEW.corners, mark: corner }, [
      { title: 'Down there, but wrong', text: 'White looks at you, so this corner is twisted. You cannot turn it on the spot.', start: apply(solved(), m(rounds(TRIGGER, 2))) },
      { title: 'Take it out', text: 'One round brings it to the top. From there you put it in like any other.', moves: TRIGGER },
    ]),
  ],

  middle: () => [
    scene('The goal', { dim: VIEW.middle }, [
      { title: 'Two of three layers', text: 'Four edges fill the middle layer. After that only the top is left.', start: solved(), frames: [VIEW.corners, VIEW.middle] },
      { title: 'Look for edges without yellow', text: 'An edge with yellow belongs to the top. All the others on top belong in the middle.', start: at(TO_RIGHT), mark: right },
    ]),
    scene('To the right', { dim: VIEW.middle, mark: [...right, ...corner] }, [
      { title: 'Green meets green', text: 'Turn the top until the side of the edge matches the centre below it. Its other colour, on top, is orange. Orange is on the right, so that is where it goes.', start: at(TO_RIGHT), mark: right },
      { title: 'First away from there', text: 'The edge steps to the left to make room.', moves: 'U' },
      { title: 'Fetch the corner', text: 'The white corner comes up, and the edge joins it. Look: they now sit side by side, green next to green, orange next to orange. They are a pair.', moves: "R U' R'" },
      { title: 'Open the place', text: 'The pair steps back, and the front turns to open the place.', moves: "U' F'" },
      { title: 'Both go home together', text: 'The pair moves over it, and the front takes both down.', moves: 'U F' },
    ]),
    scene('To the left', { dim: VIEW.middle, mark: [...left, ...pieceOf(27)] }, [
      { title: 'Red is on the left', text: 'Green matches again, but the colour on top is red. This is the same in a mirror.', start: at(TO_LEFT), mark: left },
      { title: 'Away from there', text: 'This time to the right.', moves: "U'" },
      { title: 'Fetch the corner', text: 'Corner and edge become a pair.', moves: "L' U L" },
      { title: 'Open, and both go home', text: 'The front opens the place on the left and brings the pair down.', moves: "U F U' F'" },
    ]),
    scene('It is in, but flipped', { dim: VIEW.middle, mark: right }, [
      { title: 'Right place, wrong way round', text: 'Orange is on the green side and green on the orange one.', start: at(`${TO_RIGHT} U2 ${TO_RIGHT}`) },
      { title: 'Push it out', text: 'Do the algorithm once, with any edge. Something goes in, and this one comes out.', moves: TO_RIGHT },
      { title: 'Turn the top', text: 'Now it is on top. Turn until green meets green.', moves: 'U2' },
      { title: 'And put it in again', text: 'This time the right way round.', moves: TO_RIGHT },
    ]),
  ],

  'top-cross': () => [
    scene('The goal', { dim: VIEW['top-cross'] }, [
      { title: 'A yellow cross on top', text: 'The four top edges show yellow. Their sides do not have to match yet, and the corners do not count at all.', start: solved() },
      { title: 'The two layers below are safe', text: 'The algorithm takes them apart and puts them back. That is why you always finish it, even if it looks bad in between.', start: at(LINE), moves: LINE },
    ]),
    scene('You see a line', { dim: VIEW['top-cross'] }, [
      { title: 'Two edges are up, opposite each other', text: 'Hold the line so that it lies from left to right.', start: at(LINE) },
      { title: 'The front goes first', text: 'It moves the front edge out of the top.', moves: 'F' },
      { title: 'Four turns you know', text: 'The same ones that brought in the white corners.', moves: TRIGGER },
      { title: 'The front goes back', text: 'And the cross is there.', moves: "F'" },
    ]),
    scene('You see an L', { dim: VIEW['top-cross'] }, [
      { title: 'Two edges are up, next to each other', text: 'Hold them so that one points to the back and one to the left, like a clock at nine.', start: at(`${LINE} ${LINE}`) },
      { title: 'Once', text: 'The L becomes a line, and it already lies from left to right.', moves: LINE },
      { title: 'And once more', text: 'The line becomes the cross.', moves: LINE },
    ]),
    scene('You see only a dot', { dim: VIEW['top-cross'] }, [
      { title: 'Only the centre is yellow', text: 'All four edges are the wrong way round. It does not matter how you hold the cube.', start: at(`${LINE} y2 ${LINE} ${LINE}`) },
      { title: 'Once from anywhere', text: 'You get an L.', moves: LINE },
      { title: 'Hold it right', text: 'One arm to the back, one to the left.', moves: 'y2' },
      { title: 'Twice more', text: 'First the line, then the cross.', moves: `${LINE} ${LINE}` },
    ]),
  ],

  'top-edges': () => [
    scene('The goal', { dim: VIEW['top-edges'] }, [
      { title: 'The cross fits its sides', text: 'Every top edge has two colours: yellow, and that of its side. Now the second one matters, too.', start: solved() },
      { title: 'Turn the top and look', text: 'There is always a position in which two of them match. Find that one first.', start: apply(at(`${SUNE} U`), m('U')), moves: "U'", mark: [1, 46, 5, 10] },
    ]),
    scene('Two neighbours match', { dim: VIEW['top-edges'], mark: [1, 46, 5, 10] }, [
      { title: 'Blue and orange are right', text: 'Hold the two that match at the back and on the right. The one in front of you and the one on the left have to swap.', start: at(`${SUNE} U`) },
      { title: 'The Sune', text: 'The right side goes up and down while the top keeps turning the same way.', moves: SUNE },
      { title: 'One more turn of the top', text: 'All four match.', moves: 'U' },
    ]),
    scene('Two opposite ones match', { dim: VIEW['top-edges'] }, [
      { title: 'Front and back are right', text: 'Left and right are swapped. No single algorithm of yours does that at once.', start: at(`U' ${SUNE} U' ${SUNE} U`), mark: [1, 46, 7, 19] },
      { title: 'Do it once from any side', text: 'It looks worse, but now two neighbours match.', moves: SUNE },
      { title: 'Hold those at the back and on the right', text: 'Turn the whole cube until they are there.', moves: "y'" },
      { title: 'And do it again', text: 'With the last turn of the top all four match.', moves: `${SUNE} U` },
    ]),
  ],

  place: () => [
    scene('The goal', {}, [
      { title: 'Every corner in its own place', text: 'A corner is home when it has the three colours of the sides around it. It may still be twisted, that comes last.', start: at(rounds(TWIST, 2) + ' U ' + rounds(TWIST, 4) + " U'"), mark: [...pieceOf(8), ...pieceOf(2)] },
    ]),
    scene('One is home', { mark: pieceOf(8) }, [
      { title: 'Compare the three colours', text: 'Yellow, green and orange, between green and orange: this one is home. Hold it at the front right.', start: at(CYCLE) },
      { title: 'The other three travel in a circle', text: 'Right and left take turns, the top moves to and fro. In the end your corner is back where it was.', moves: CYCLE },
      { title: 'Not all home yet?', text: 'Then do it once more with the same corner in front. Three corners need one or two rounds.', start: at(rounds(CYCLE, 2)), moves: rounds(CYCLE, 2) },
    ]),
    scene('None is home', {}, [
      { title: 'Check all four', text: 'No corner has the colours of the sides around it.', start: at(`${CYCLE} y ${CYCLE}`) },
      { title: 'Once from anywhere', text: 'After that one of them is home: here the one at the back right.', moves: CYCLE },
      { title: 'Turn the cube', text: 'Until that corner is at the front right.', moves: 'y' },
      { title: 'And again', text: 'Now the other three go home.', moves: CYCLE },
    ]),
  ],

  twist: () => [
    scene('The goal', {}, [
      { title: 'The last corners turn yellow up', text: 'Everything is in its place. Two corners are only twisted.', start: at(rounds(TWIST, 2) + ' U ' + rounds(TWIST, 4) + " U'"), mark: [...pieceOf(8), ...pieceOf(2)] },
      { title: 'Why this works', text: 'Do these four turns six times, and the cube is as it was. Twisted corners always need six, or twelve, in total. So the layers below come back by themselves with the last corner.', start: solved(), moves: rounds(TWIST, 6), fast: true, parts: [1, 2, 3, 4, 5, 6].map((n) => ({ name: `Round ${n} of 6`, size: 4, mark: [] })) },
    ]),
    scene('Two are twisted', {}, [
      { title: 'Hold a twisted corner at the front right', text: 'Its yellow side looks to the right.', start: at(rounds(TWIST, 2) + ' U ' + rounds(TWIST, 4) + " U'"), mark: pieceOf(8) },
      { title: 'Repeat until yellow is up', text: 'Here it takes two rounds. Below it looks broken now. That is normal.', moves: rounds(TWIST, 2), mark: pieceOf(8) },
      { title: 'Turn only the top', text: 'The next twisted corner comes to the same spot. Never turn the whole cube here, or the layers below cannot come back.', moves: 'U', mark: pieceOf(2) },
      { title: 'The same again', text: 'This one takes four rounds. With the last turn everything below is whole again.', moves: rounds(TWIST, 4), mark: pieceOf(2) },
      { title: 'Turn the top back', text: 'Solved.', moves: "U'" },
    ]),
  ],
}

export type StoryId = 'plan' | StepId

export const storyOf = (id: StoryId): Story => (id === 'plan' ? plan() : { title: STEP[id].name, cases: STEP_STORIES[id]() })

/** What a step looks like when it is done */
export const goalOf = (id: StepId): { cube: Cube; dim: number[] } => ({ cube: id === 'daisy' ? daisy : id === 'place' ? twisted : solved(), dim: VIEW[id] })
