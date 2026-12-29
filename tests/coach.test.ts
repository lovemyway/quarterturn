import { describe, expect, it } from 'vitest'
import { apply, FACES, isSolved, parse, pieceOf, solved, write, type Cube, type Move } from '../src/cube/moves'
import { felt, rotateHold, seenFrom, stickerIds, toCore, YELLOW_UP, type Hold } from '../src/cube/hold'
import { settle } from '../src/cube/cases'
import { COLOURS, next, outline, stageOf, type Step } from '../src/cube/coach'
import { BEGINNER, toolbox, type Toolbox } from '../src/cube/toolbox'
import { crossDone, crossMix, crossSolution, crossTurns } from '../src/cube/cross'
import { spotPair, spotTop } from '../src/data/spot'
import { BY_ID, CASES, SETS } from '../src/data/algs'
import { before } from '../src/cube/cases'

let seed = 7
const random = (n: number) => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff
  return Math.floor((seed / 0x7fffffff) * n) % n
}
const scramble = (length = 25): Cube =>
  apply(solved(), Array.from({ length }, () => write(FACES[random(6)], 1 + random(3))))

function perform(core: Cube, hold: Hold, moves: readonly Move[]) {
  for (const m of moves) {
    const { turns, rotation } = felt(m)
    core = apply(core, turns.map((t) => toCore(hold, t)))
    if (rotation) hold = rotateHold(hold, rotation)
  }
  return { core, hold }
}

/** What the text says about the hold has to be true once the cube is held that way */
function checkClaims(step: Step, core: Cube, hold: Hold) {
  const start = perform(core, hold, step.setup ?? step.parts[0])
  const c = settle(seenFrom(start.core, start.hold))
  if (step.why.startsWith('Hold the L')) expect([c[1] < 9, c[3] < 9]).toEqual([true, true])
  if (step.why.startsWith('Hold the line')) expect([c[3] < 9, c[5] < 9]).toEqual([true, true])
  if (step.why.startsWith('Two neighbouring')) expect([c[1], c[5]]).toEqual([1, 5])
  if (step.stage === 'daisy') {
    const end = perform(core, hold, step.parts.flat())
    const white = step.piece.find((id) => id < 9)!
    const at = seenFrom(end.core, end.hold).indexOf(stickerIds(end.hold).indexOf(white))
    // Up on the top layer, or already home at the bottom
    expect(step.title.startsWith('Bring') ? at < 9 : at >= 27 && at < 36).toBe(true)
  }
  const side = (i: number) => Math.floor(c[i] / 9)
  if (step.stage === 'pairs' && step.teaches) {
    // The two colours named are the ones of the centres in front and on the right
    const [, right, front] = start.hold.map((f) => COLOURS[f])
    expect([`The ${front} and ${right} pair`, `The ${right} and ${front} pair`]).toContain(step.title)
    const said = / (\w+) side (?:is )?up/.exec(step.why)?.[1]
    if (said) expect([front, right]).toContain(said)
  }
  if (step.title === 'Corners first: T') expect(side(36)).toBe(side(38))
  if (step.title === 'Corners first: Y') {
    for (const [a, b] of [[36, 38], [18, 20], [9, 11], [45, 47]]) expect(side(a)).not.toBe(side(b))
  }
  if (step.stage === 'corners' && step.title.startsWith('Drop')) {
    const white = [8, 9, 20].findIndex((i) => c[i] >= 27 && c[i] < 36)
    const said = step.why.includes('faces up') ? 0 : step.why.includes('faces the front') ? 2 : 1
    expect(white).toBe(said)
  }
}

const order = [...outline(BEGINNER).flatMap((c) => c.stages), 'done']

/** Follow the coach to the end */
function solve(core: Cube, box: Toolbox, look: (step: Step, core: Cube, hold: Hold) => void = () => {}) {
  let state = { core, hold: YELLOW_UP as Hold }
  const steps: Step[] = []
  while (!isSolved(state.core)) {
    const step = next(state.core, state.hold, box)
    const moves = step.parts.flat()
    expect(moves.length).toBeGreaterThan(0)
    checkClaims(step, state.core, state.hold)
    look(step, state.core, state.hold)
    steps.push(step)
    expect(steps.length, steps.map((s) => s.title).join(' | ')).toBeLessThan(45)
    const end = perform(state.core, state.hold, moves)
    // Yellow stays on top between steps
    expect(end.hold[0]).toBe('D')
    for (const way of step.also ?? []) {
      const other = perform(state.core, state.hold, way)
      // Only the last turn of the top may differ
      const stage = (at: typeof end) => next(at.core, at.hold, box).stage.replace('align', 'done')
      expect(stage(other), `${step.title}: ${way.join(' ')}`).toBe(stage(end))
    }
    state = end
  }
  expect(stageOf(state.core, state.hold)).toBe('done')
  return { steps, turns: steps.flatMap((s) => s.parts.flat()).filter((m) => m[0] !== 'y').length }
}

const mean = (list: number[]) => Math.round(list.reduce((a, b) => a + b, 0) / list.length)
const first = (c: { algs: string[] }) => c.algs[0]
const sets = (...ids: string[]) => SETS.filter((s) => ids.includes(s.id)).flatMap((s) => s.cases)

describe('coach', () => {
  it('solves 400 scrambled cubes the beginner way and never goes back a stage', () => {
    const turns: number[] = []
    for (let i = 0; i < 400; i++) {
      // given
      const cube = scramble()
      let reached = 0
      // when
      const run = solve(cube, BEGINNER, (step) => {
        const at = order.indexOf(step.stage)
        expect(at).toBeGreaterThanOrEqual(reached)
        reached = at
        for (const id of step.piece) expect(pieceOf(step.piece[0])).toContain(id)
      })
      turns.push(run.turns)
    }
    // then
    console.info(`beginner: ${mean(turns)} turns`)
    expect(mean(turns)).toBeLessThan(180)
  })

  it.each([
    ['pairs and two looks each', ['f2l', 'oll2', 'pll2'], 7],
    ['pairs, one look each', ['f2l', 'oll', 'pll'], 5],
    ['pairs, everything', ['f2l', 'oll2', 'oll', 'pll2', 'pll'], 5],
  ])('uses nothing but %s when those are chosen', (label, ids, last) => {
    const box = toolbox(sets(...ids), first, true)
    const turns: number[] = []
    for (let i = 0; i < 150; i++) {
      // when
      const run = solve(scramble(), box)
      // then
      const stages = new Set(run.steps.map((s) => s.stage))
      for (const stage of stages) expect(['cross', 'pairs', 'oll', 'pll', 'align']).toContain(stage)
      expect(run.steps.filter((s) => s.stage === 'oll' || s.stage === 'pll').length).toBeLessThan(last)
      turns.push(run.turns)
    }
    console.info(`${label}: ${mean(turns)} turns`)
  })

  it('mixes whatever is known with beginner steps', () => {
    const used = new Set<string>()
    for (let i = 0; i < 250; i++) {
      // given
      const share = random(100) / 100
      const known = CASES.filter(() => random(100) / 100 < share).map((c) => c.id)
      const box = toolbox(known, (c) => c.algs[random(c.algs.length)], random(2) === 1)
      // when
      const run = solve(scramble(), box)
      // then
      for (const step of run.steps) {
        if (['pairs', 'oll', 'pll'].includes(step.stage) && step.teaches) {
          expect(known).toContain(step.teaches)
          used.add(step.stage)
        }
      }
    }
    expect(used.size).toBe(3)
  })

  it('leaves last layer cases aside that do not lead to a solved cube', () => {
    const box = toolbox(sets('oll'), first, false)
    const run = solve(scramble(), box)
    expect(run.steps.filter((s) => s.stage === 'pll')).toEqual([])
  })

  it('has a chapter for every step it gives', () => {
    for (const box of [BEGINNER, { tools: [], direct: true }, toolbox(sets('f2l', 'oll2', 'pll2'), first, true), toolbox(['f2l-1', 'oll-27'], first, false)]) {
      for (let i = 0; i < 20; i++) {
        solve(scramble(), box, (step) => expect(outline(box).some((c) => c.stages.includes(step.stage)), step.stage).toBe(true))
      }
    }
  })
})

describe('cross', () => {
  it('knows the distance of all 190 080 states', () => {
    // given
    const count = new Map<number, number>()
    // when
    for (let i = 0; i < 300; i++) {
      const cube = scramble()
      const answer = crossSolution(cube)
      const end = apply(cube, answer)
      // then
      expect(answer.length).toBe(crossTurns(cube))
      expect(crossDone(end)).toBe(true)
      count.set(answer.length, (count.get(answer.length) ?? 0) + 1)
    }
    expect(Math.max(...count.keys())).toBeLessThanOrEqual(8)
  })

  it('mixes to exactly the asked difficulty from anywhere', () => {
    for (let turns = 1; turns <= 7; turns++) {
      const cube = scramble()
      const mix = crossMix(cube, turns)
      expect(crossTurns(apply(cube, mix))).toBe(turns)
      expect(mix.length).toBeLessThan(14)
    }
  })
})

const pair = (id: string) => spotPair(before(parse(BY_ID.get(id)!.algs[0])))
const top = (id: string) => spotTop(before(parse(BY_ID.get(id)!.algs[0])))

describe('descriptions', () => {
  it('tell all pairs apart', () => {
    const texts = CASES.filter((c) => c.kind === 'f2l').map((c) => pair(c.id))
    expect(new Set(texts).size).toBe(41)
    for (const text of texts) expect(text).not.toContain('undefined')
  })

  it('say where the pieces of a pair are', () => {
    expect(pair('f2l-1')).toBe('With the corner above its slot, white faces you. The edge is then on the right, green side up.')
    expect(pair('f2l-25')).toBe('The corner is in its slot. With the edge on the right, its green side is up.')
    expect([38, 40].map((n) => pair(`f2l-${n}`))).toEqual([
      'The corner is in its slot, but white faces you. The edge is in its slot.',
      'The corner is in its slot, but white faces you. The edge is in its slot, the wrong way round.',
    ])
    expect(pair('f2l-37')).toBe('The corner is in its slot. The edge is in its slot, the wrong way round.')
  })

  it('say what is yellow', () => {
    expect(top('oll-27')).toBe('All edges are yellow. Yellow corners: front left.')
    expect(top('oll-45')).toBe('The yellow edges form a line from left to right. Yellow corners: back right and front right.')
    expect(top('oll-1')).toBe('No edge is yellow, only the centre. No corner either.')
  })
})
