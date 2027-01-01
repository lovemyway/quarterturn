/**
 * The course. All of it is held yellow up, green in front, so nothing has to be
 * relearned later. Right is then orange, left is red, the back is blue.
 */
import { apply, parse, pieceOf, solved, STICKERS, type Cube, type Move } from '../cube/moves'
import { before } from '../cube/cases'

export interface View {
  /** State before anything moves. Solved when absent. */
  start?: Cube
  /** Stickers to grey out and to mark, by position on a solved cube */
  dim?: number[]
  mark?: number[]
  /** Moves played over and over */
  loop?: Move[]
}

export type Step =
  | { type: 'read'; title: string; text: string; view?: View }
  | { type: 'do'; title: string; text: string; moves: Move[]; times?: number; view?: View }
  | { type: 'pick'; title: string; options: string[]; answer: number; why: string; view?: View }

export interface Lesson {
  id: string
  title: string
  about: string
  steps: Step[]
  /** Cases that join your reviews once the lesson is done */
  adds?: string[]
}

export interface Unit {
  id: string
  title: string
  about: string
  lessons: Lesson[]
}

const kind = (n: number) => STICKERS.flatMap((s, i) => (s.pos.filter((v) => v !== 0).length === n ? [i] : []))
const centres = kind(1)
const edges = kind(2)
const corners = kind(3)
const without = (...groups: number[][]) => STICKERS.map((_, i) => i).filter((i) => !groups.flat().includes(i))

const m = parse
const at = (alg: string): Cube => before(m(alg))
const times = (alg: string, n: number) => Array.from({ length: n }, () => alg).join(' ')

// In this hold white is down: 27 to 35
const whiteEdges = [28, 30, 32, 34].flatMap(pieceOf)
const whiteCorners = [27, 29, 33, 35].flatMap(pieceOf)
const middleEdges = [21, 23, 48, 50].flatMap(pieceOf)
const crossView = without(whiteEdges, centres)
const firstLayer = without(whiteEdges, whiteCorners, centres)
const twoLayers = without(whiteEdges, whiteCorners, middleEdges, centres)
const daisy = apply(solved(), m('F2 R2 B2 L2'))
const undoOn = (cube: Cube, alg: string): Cube => apply(cube, [...m(alg)].reverse().map((x) => (x.endsWith('2') ? x : x.endsWith("'") ? x[0] : `${x}'`)))

const read = (title: string, text: string, view?: View): Step => ({ type: 'read', title, text, view })
const act = (title: string, moves: string, text = '', view?: View, repeat?: number): Step => ({ type: 'do', title, text, moves: m(moves), view, times: repeat })
const pick = (title: string, options: string[], answer: number, why: string, view?: View): Step => ({ type: 'pick', title, options, answer, why, view })

export const UNITS: Unit[] = [
  {
    id: 'read',
    title: 'Read the cube',
    about: 'Pieces, the hold, and the letters every algorithm is written in.',
    lessons: [
      {
        id: 'pieces',
        title: 'Three kinds of pieces',
        about: 'Centres, edges and corners: what a cube is made of.',
        steps: [
          read('Centres never move', 'Six pieces with one colour. Turn any face: its centre only spins. So the centre tells you which colour the whole side will have.', { dim: without(centres), loop: m('R U F') }),
          read('Edges have two colours', 'Twelve of them, each between two centres. The orange and green edge can only belong between the orange and the green centre.', { dim: without(edges, centres) }),
          read('Corners have three colours', 'Eight of them. A corner always stays a corner, an edge always stays an edge. You solve pieces, not stickers.', { dim: without(corners, centres) }),
          pick('A piece shows white, red and blue. What is it?', ['A corner', 'An edge', 'A centre'], 0, 'Three colours: a corner. Its place is where the white, red and blue sides meet.'),
          pick('The centre is green. Which colour will that side be when the cube is solved?', ['Green', 'Whatever I solve there', 'Blue'], 0, 'Centres do not travel, so the side with the green centre becomes green.', { dim: without([22]) }),
        ],
      },
      {
        id: 'right-top',
        title: 'The letters R and U',
        about: 'Every turn has a letter. These are the two you need most.',
        steps: [
          read('One hold for everything', 'Hold the cube with the yellow centre on top and the green centre facing you. This whole course uses this hold. Letters describe sides as you see them, not colours.', { dim: without(centres) }),
          act('R turns the right side up', 'R', 'R is a quarter turn clockwise, as if you looked straight at the right side.'),
          act('R’ turns it back down', "R'", 'The little mark is read “prime” and means counter-clockwise.'),
          act('U turns the top', 'U', 'Clockwise seen from above: the front edge of the top layer goes left.'),
          act('U’ turns it back', "U'"),
          act('Now by yourself', "R U R' U'", 'Four moves. They are so common that they have a name: the right trigger.'),
          act('The right trigger, six times', times("R U R' U'", 6), 'Your cube returns to exactly where it was. Let your hands learn it.', undefined),
        ],
        adds: ['tr-right'],
      },
      {
        id: 'four-more',
        title: 'The letters F, L, D and B',
        about: 'The other four sides.',
        steps: [
          act('F turns the front', 'F', 'Clockwise, as you see it.'),
          act('F’ turns it back', "F'"),
          act('L turns the left side down', 'L', 'Clockwise if you looked straight at the left side. From where you sit it goes down, the opposite of R.'),
          act('L’ turns it up', "L'"),
          pick('Which one moves the left side up?', ['L’', 'L', 'R’'], 0, 'L goes down, L’ goes up. On the right it is the other way round.', { loop: m("L'") }),
          act('D turns the bottom', 'D', 'Clockwise seen from below: the front goes to the right.'),
          act('D’ turns it back', "D'"),
          act('B turns the back', 'B', 'Clockwise seen from behind. Its top edge goes to the left.'),
          act('B’ turns it back', "B'"),
          act('A new trigger', "R' F R F'", 'The sledgehammer. Start with the right side going down.', undefined, 3),
        ],
        adds: ['tr-sledge'],
      },
      {
        id: 'doubles',
        title: 'A 2 behind the letter',
        about: 'It means: turn twice. Then you can read every move of a first solve.',
        steps: [
          act('U2 is two quarter turns', 'U2', 'Both directions end in the same place, so turn whichever way is easier.'),
          act('R2', 'R2'),
          act('Mix them', "R U2 R' U2"),
          act('A longer one', "R U R' U R U2 R'", 'This is the Sune. You will use it to finish the cube.', undefined, 3),
          pick('What undoes R2?', ['R2', 'R', 'R’'], 0, 'Half a turn and another half make a full turn.'),
          pick('What undoes U R?', ['R’ U’', 'U’ R’', 'R U'], 0, 'Undo in reverse order: the last move first, each in the other direction.'),
        ],
      },
      {
        id: 'more-letters',
        title: 'Small letters and slices',
        about: 'r, M, x, y, z',
        steps: [
          act('r turns two layers', 'r', 'A small letter takes the layer next to the face along.'),
          act('r’ turns them back', "r'"),
          act('M is the middle slice', "M'", 'It goes the way L goes. M’ goes up.'),
          act('M2', 'M2', 'Two quarter turns of the slice.'),
          act('Back again', "M'"),
          read('x, y and z turn the whole cube', 'x follows R, y follows U, z follows F. No layer moves, you only hold the cube differently. The cube cannot feel this, so the app takes them as done. Watch it here.', { loop: m("y y'") }),
          act('A rotation inside an algorithm', "R U R' y R U' R'", 'After y a different side is in front of you.'),
        ],
        adds: ['tr-sexy-wide'],
      },
      {
        id: 'reading-test',
        title: 'Read a full line',
        about: 'Ten moves without a break',
        steps: [
          act('Ten moves', "R U2 F' L D R' U B' L' F2"),
          act('Another ten', "F R' U' L2 D' B U R2 F' L"),
          read('You can read any algorithm now', 'Speed comes from repetition. The notation drills under Practice pick the letters that take you longest.'),
        ],
      },
    ],
  },
  {
    id: 'first',
    title: 'Solve it',
    about: 'Layer by layer, from white at the bottom to yellow on top.',
    lessons: [
      {
        id: 'daisy',
        title: 'The daisy',
        about: 'Four white edges around yellow',
        steps: [
          read('Start with a flower', 'Bring the four white edges to the top, around the yellow centre, white side up. What the rest looks like does not matter.', { start: daisy, dim: without(whiteEdges, centres) }),
          act('From the middle layer', 'R', 'The white side faces you at the right. Turn the right side up and it lands on top.', { start: undoOn(daisy, 'R'), dim: crossView }),
          act('From the bottom', 'F2', 'White faces down. Turn that side twice.', { start: apply(daisy, m('U F2')), dim: crossView }),
          act('On top, but the wrong way round', "F U' R", 'First move it to the middle layer. Turn the top so the empty spot is on the right. Then bring the edge up.', { start: undoOn(daisy, "F U' R"), dim: crossView }),
          pick('A petal is already where your next edge would land. What do you do?', ['Turn the top until that spot is empty', 'Turn anyway', 'Start over'], 0, 'Turning the top moves the petals around but never breaks them.', { start: daisy, dim: crossView }),
        ],
      },
      {
        id: 'cross',
        title: 'The white cross',
        about: 'From flower to cross',
        steps: [
          read('Every petal has a second colour', 'It has to match the centre of the side it goes down on. That is the whole trick.', { start: at('F2'), dim: crossView, mark: pieceOf(28) }),
          act('It matches: turn twice', 'F2', 'Green petal, green centre. Two quarter turns send it down.', { start: at('F2'), dim: crossView, mark: pieceOf(28) }),
          act('It does not match: turn the top first', 'U R2', 'Move the petal until its side matches the centre below it.', { start: at('U R2'), dim: crossView, mark: pieceOf(32) }),
          pick('When is the cross right?', ['White at the bottom, and all four sides match their centres', 'As soon as there is a white cross'], 0, 'An edge next to the wrong centre is not solved, even if the cross looks fine from below.', { dim: crossView }),
        ],
      },
      {
        id: 'corners',
        title: 'White corners',
        about: 'One trigger does it all',
        steps: [
          read('Find a white corner on top', 'Look at its other two colours. Turn the top until the corner sits above the slot between those two centres, and hold it at the front right.', { start: at("R U R' U'"), dim: firstLayer, mark: pieceOf(29) }),
          act('White faces right: once', "R U R' U'", '', { start: at("R U R' U'"), dim: firstLayer, mark: pieceOf(29) }),
          act('White faces up: three times', times("R U R' U'", 3), '', { start: at(times("R U R' U'", 3)), dim: firstLayer, mark: pieceOf(29) }),
          act('White faces you: five times', times("R U R' U'", 5), 'You never need to think about which. Repeat the trigger until the corner is in.', { start: at(times("R U R' U'", 5)), dim: firstLayer, mark: pieceOf(29) }),
          read('A corner is down but wrong?', 'Hold it at the front right and do the trigger once. It comes up and you can place it like the others.', { start: apply(solved(), m("R U R' U' R U R' U'")), dim: firstLayer, mark: pieceOf(29), loop: m("R U R' U'") }),
        ],
        adds: ['lbl-corner'],
      },
      {
        id: 'middle',
        title: 'The middle layer',
        about: 'Two algorithms, left and right',
        steps: [
          read('Look for an edge without yellow', 'Find one on top. Turn the top until its side matches the centre under it. The colour on top then tells you whether it goes right or left.', { start: at("U R U' R' U' F' U F"), dim: twoLayers, mark: pieceOf(23) }),
          act('It goes to the right', "U R U' R' U' F' U F", 'Turn the top away from the slot, bring the corner up, and put both back together.', { start: at("U R U' R' U' F' U F"), dim: twoLayers, mark: pieceOf(23) }, 2),
          act('It goes to the left', "U' L' U L U F U' F'", 'The same in a mirror.', { start: at("U' L' U L U F U' F'"), dim: twoLayers, mark: pieceOf(21) }, 2),
          read('Only yellow edges on top?', 'Then an edge is in the wrong slot. Hold that slot at the front right and do the right-hand algorithm once. It comes out.', { dim: twoLayers }),
        ],
        adds: ['lbl-edge-right', 'lbl-edge-left'],
      },
      {
        id: 'yellow-cross',
        title: 'The yellow cross',
        about: 'One algorithm, three pictures',
        steps: [
          read('Look at the four top edges only', 'You see a dot, an L or a line. Corners do not count yet.', { start: at("F R U R' U' F'"), dim: STICKERS.flatMap((s, i) => (s.pos[1] === 1 && s.normal[1] !== 1 ? [i] : [])) }),
          act('The line lies flat: once', "F R U R' U' F'", 'It is F, the right trigger, and F back.', { start: at("F R U R' U' F'") }, 2),
          act('The L at the back left: twice', "F R U R' U' F' F R U R' U' F'", 'First you get a line. Here it already lies flat, so do it again.', { start: at("F R U R' U' F' F R U R' U' F'") }),
          pick('Only the yellow centre is up. How often?', ['Three times, with a look at the hold in between', 'Once'], 0, 'Dot, then L, then line, then cross.', { start: at("F R U R' U' F' f R U R' U' f'") }),
        ],
        adds: ['lbl-cross'],
      },
      {
        id: 'yellow-edges',
        title: 'Match the yellow edges',
        about: 'The Sune at work',
        steps: [
          read('Turn the top and count', 'Somewhere two edges match their side centres. If they are next to each other, hold them at the back and on the right.', { start: at("R U R' U R U2 R' U"), mark: [1, 46, 5, 10] }),
          act('Swap the other two', "R U R' U R U2 R' U", 'This is the Sune and one more turn of the top.', { start: at("R U R' U R U2 R' U") }, 3),
          read('The two are opposite each other?', 'Do it once from any side. After that you will find two neighbours.'),
        ],
        adds: ['lbl-edges'],
      },
      {
        id: 'place-corners',
        title: 'Place the last corners',
        about: 'Right place first, twist later',
        steps: [
          read('Find a corner that is already home', 'It has the three colours of the sides around it, even if it is twisted. Hold it at the front right.', { start: at("U R U' L' U R' U' L"), mark: pieceOf(8) }),
          act('The other three travel in a circle', "U R U' L' U R' U' L", 'Right and left take turns. If they are not home yet, do it again with the same corner in front.', { start: at("U R U' L' U R' U' L"), mark: pieceOf(8) }, 3),
          read('No corner is home?', 'Do it once from anywhere. Then one will be.'),
        ],
        adds: ['lbl-place'],
      },
      {
        id: 'twist-corners',
        title: 'Twist the last corners',
        about: 'The cube looks broken, then it is solved',
        steps: [
          read('The rule', 'Hold a twisted corner at the front right. Repeat R’ D’ R D until yellow is on top there. Then turn only the top to bring the next twisted corner to the same spot.', { start: at("R' D' R D R' D' R D U R' D' R D R' D' R D R' D' R D R' D' R D U'") }),
          act('Two corners, start to finish', "R' D' R D R' D' R D U R' D' R D R' D' R D R' D' R D R' D' R D U'", 'The lower layers look wrong in the middle. That is normal: never stop halfway through the four moves, and never turn the whole cube.', { start: at("R' D' R D R' D' R D U R' D' R D R' D' R D R' D' R D R' D' R D U'") }),
          pick('Yellow is up on this corner. What now?', ['Turn the top until the next twisted corner is at the front right', 'Turn the whole cube'], 0, 'If you turn the whole cube you lose the layers you still have to put back.'),
          read('Now solve your own', 'Open Guided solve. It watches your cube, says which step you are on and shows the next moves, as often as you like.'),
        ],
        adds: ['lbl-twist'],
      },
    ],
  },
  {
    id: 'faster',
    title: 'Get faster',
    about: 'The method most speedcubers use: cross, pairs, two short looks at the last layer.',
    lessons: [
      {
        id: 'pairs',
        title: 'Pairs instead of pieces',
        about: 'F2L, the biggest saving',
        steps: [
          read('A corner and its edge go in together', 'After the cross you bring a white corner and the edge that belongs above it together on top, then drop them in as one.', { start: at("R U R'"), dim: STICKERS.flatMap((s, i) => (s.pos[1] === 1 && i !== 4 ? [i] : [])), mark: [...pieceOf(29), ...pieceOf(23)] }),
          act('A pair that is ready, from the right', "U R U' R'", 'Move the pair out of the way, open the slot, bring it back, close the slot.', { start: at("U R U' R'"), mark: [...pieceOf(29), ...pieceOf(23)] }, 3),
          act('The other ready pair', "R U R'", 'Corner and edge are apart and meet on the way.', { start: at("R U R'"), mark: [...pieceOf(29), ...pieceOf(23)] }, 3),
          act('Not ready: separate, then join', "R U2 R' U' R U R'", 'Hide the corner, turn the edge away, and you are back at the easy case.', { start: at("R U2 R' U' R U R'"), mark: [...pieceOf(29), ...pieceOf(23)] }, 2),
        ],
        adds: ['f2l-1', 'f2l-2', 'f2l-3', 'f2l-4'],
      },
      {
        id: 'two-look-oll',
        title: 'Yellow top in two looks',
        about: 'Ten algorithms, three you know',
        steps: [
          read('First the cross, then the corners', 'You already have the cross. With all edges up there are only seven pictures left. Each has its own algorithm.', { start: at("R U R' U R U2 R'"), dim: STICKERS.flatMap((s, i) => (s.pos[1] === 1 && s.normal[1] !== 1 ? [i] : [])) }),
          act('Sune', "R U R' U R U2 R'", 'One corner is up, at the front left. Yellow faces you at the front right.', { start: at("R U R' U R U2 R'") }, 2),
          act('Antisune', "R U2 R' U' R U' R'", 'The Sune backwards. One corner is up, at the back right.', { start: at("R U2 R' U' R U' R'") }, 2),
          read('Take the rest one at a time', 'Open the set Two-look OLL, pick a picture and learn it. New cases join your daily review.'),
        ],
        adds: ['oll-27', 'oll-26'],
      },
      {
        id: 'two-look-pll',
        title: 'Finish in two looks',
        about: 'Corners, then edges',
        steps: [
          read('Look for headlights', 'Two corners of the same colour on one side. If you see them, hold them on the left and do the T. If no side has them, do the Y.', { start: at("R U R' U' R' F R2 U' R' U' R U R' F'") }),
          act('T swaps two corners', "R U R' U' R' F R2 U' R' U' R U R' F'", 'The right trigger, then a start that looks like the sledgehammer.', { start: at("R U R' U' R' F R2 U' R' U' R U R' F'") }, 2),
          act('Ua sends three edges round', "M2 U M U2 M' U M2", 'Hold the finished side at the back. Here the front edge belongs on the right.', { start: at("M2 U M U2 M' U M2") }, 2),
          read('Use them in your own solves', 'In Guided solve, change the method to What I know. The coach then uses every algorithm you have learned, and beginner steps for the rest.'),
          read('After that: every case in one look', '21 algorithms for the last step, 57 for the yellow top. There is no hurry: a few a week is a good pace.'),
        ],
        adds: ['pll-t', 'pll-ua'],
      },
    ],
  },
]

export const LESSONS = UNITS.flatMap((u) => u.lessons)
export const lessonById = new Map(LESSONS.map((l) => [l.id, l]))
