import { describe, expect, it } from 'vitest'
import { apply, FACES, isSolved, pieceOf, solved, write, type Cube, type Move } from '../src/cube/moves'
import { felt, rotateHold, seenFrom, stickerIds, toCore, YELLOW_UP, type Hold } from '../src/cube/hold'
import { settle } from '../src/cube/cases'
import { next, STAGES, stageOf, type Step } from '../src/cube/coach'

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
  const start = perform(core, hold, step.parts[0])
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
  if (step.stage === 'corners' && step.title.startsWith('Drop')) {
    const white = [8, 9, 20].findIndex((i) => c[i] >= 27 && c[i] < 36)
    const said = step.why.includes('faces up') ? 0 : step.why.includes('faces the front') ? 2 : 1
    expect(white).toBe(said)
  }
}

describe('coach', () => {
  it('solves 400 scrambled cubes and never goes back a stage', () => {
    const order = [...STAGES.map((s) => s.id), 'align', 'done']
    let most = 0
    let total = 0
    for (let i = 0; i < 400; i++) {
      // given
      let state = { core: scramble(), hold: YELLOW_UP as Hold }
      let steps = 0
      let turns = 0
      let reached = 0
      // when
      while (!isSolved(state.core)) {
        const step = next(state.core, state.hold)
        const at = order.indexOf(step.stage)
        expect(at).toBeGreaterThanOrEqual(reached)
        reached = at
        const moves = step.parts.flat()
        expect(moves.length).toBeGreaterThan(0)
        checkClaims(step, state.core, state.hold)
        for (const id of step.piece) expect(pieceOf(step.piece[0])).toContain(id)
        state = perform(state.core, state.hold, moves)
        turns += moves.length
        expect(++steps).toBeLessThan(45)
      }
      most = Math.max(most, steps)
      total += turns
      // then
      expect(stageOf(state.core, state.hold)).toBe('done')
    }
    console.info(`average ${Math.round(total / 400)} moves, at most ${most} steps`)
  })
})
