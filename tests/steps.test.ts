import { describe, expect, it } from 'vitest'
import { headway, next, ORDER, stageOf } from '../src/cube/coach'
import { seenFrom, spins, toCore, toView, YELLOW_UP } from '../src/cube/hold'
import { apply, equal, invert, isSolved, simplify, solved, turn, type Cube, type Move } from '../src/cube/moves'
import { scramble } from '../src/cube/scramble'
import { Search } from '../src/cube/shortest'
import { detour, past, seated, setUp, STEPS, stepOf } from '../src/cube/steps'
import { BEGINNER, toolbox } from '../src/cube/toolbox'
import { Tracker } from '../src/cube/tracker'
import { SETS } from '../src/data/algs'

const turns = (moves: readonly Move[]) => moves.length
/** Does the moves the way hands do them and reports the cube afterwards */
function follow(core: Cube, hold: typeof YELLOW_UP, moves: Move[]): Cube {
  const tracker = new Tracker(moves, [hold])
  return apply(core, tracker.press === undefined ? [] : moves.flatMap(() => {
    const move = tracker.done ? undefined : tracker.moves[tracker.at]
    if (!move) return []
    const felt = tracker.press(move)
    felt.forEach((m) => tracker.feed(m))
    return felt
  }))
}

describe('setting a cube up for one step', () => {
  for (const step of STEPS) {
    it(`${step}: again right after it was done, in few turns`, () => {
      // given
      let cube = solved()
      const seen = new Set<string>()
      let total = 0
      for (let i = 0; i < 60; i++) {
        // when
        const { target, moves } = setUp(step, cube)
        // then
        expect(moves, step).not.toBeNull()
        expect(equal(apply(cube, moves!.map((m) => toCore(YELLOW_UP, m))), target)).toBe(true)
        expect(stepOf(target)).toBe(step)
        expect(past(step, target)).toBe(false)
        expect(turns(moves!)).toBeLessThanOrEqual(22)
        seen.add(target.join())
        total += turns(moves!)
        cube = solve(target, step)
        expect(past(step, cube)).toBe(true)
      }
      expect(seen.size).toBeGreaterThan(20)
      expect(total / 60).toBeLessThan(16)
    })

    it(`${step}: from a mixed cube, by a way the solver finds`, () => {
      // given
      const cube = apply(solved(), scramble())
      const { target } = setUp(step, step === 'daisy' ? cube : apply(solved(), scramble()))
      // when
      const search = new Search(detour(cube, target))
      search.run(1500)
      // then
      expect(stepOf(target)).toBe(step)
      expect(equal(apply(cube, search.best!), target)).toBe(true)
      expect(turns(search.best!)).toBeLessThanOrEqual(22)
    })
  }

  function solve(core: Cube, step: (typeof STEPS)[number]): Cube {
    for (let i = 0; i < 30 && !past(step, core); i++) {
      const now = seated(next(core), YELLOW_UP)
      core = follow(core, now.hold, now.parts.flat())
    }
    return core
  }
})

describe('help for hands that hold the cube somehow', () => {
  const full = toolbox(['f2l', 'oll', 'pll'].flatMap((id) => SETS.find((s) => s.id === id)!.cases), (c) => c.algs[0], true)

  for (const [name, box] of [['beginner', BEGINNER], ['F2L, OLL and PLL', full]] as const) {
    it(`${name}: starts without turning the whole cube, and solves it`, () => {
      for (let n = 0; n < 100; n++) {
        // given
        let cube = apply(solved(), scramble())
        let hold = spins(YELLOW_UP)[n % 4]
        let best = headway(cube, box)
        for (let i = 0; i < 40 && !isSolved(cube); i++) {
          // when
          const step = next(cube, hold, box)
          const now = seated(step, hold)
          // then
          expect(now.parts.flat()[0][0], step.title).not.toBe('y')
          for (const path of [now.parts.flat(), ...now.also]) {
            const after = follow(cube, now.hold, path)
            expect(headway(after, box), `${step.title}: ${path.join(' ')}`).toBeGreaterThanOrEqual(best)
          }
          cube = follow(cube, now.hold, now.parts.flat())
          best = headway(cube, box)
          hold = now.hold
        }
        expect(isSolved(cube)).toBe(true)
      }
    })
  }

  it('still fits after the top was turned while thinking', () => {
    for (let n = 0; n < 200; n++) {
      // given
      const cube = setUp(STEPS[n % 8], apply(solved(), scramble())).target
      const step = next(cube, YELLOW_UP)
      const plain = seated(step, YELLOW_UP)
      const goal = follow(cube, plain.hold, plain.parts.flat())
      for (const top of ['U', 'U2', "U'"]) {
        // when
        const moved = turn(cube, toCore(YELLOW_UP, top))
        const now = seated(step, YELLOW_UP, invert([top]))
        const after = follow(moved, now.hold, now.parts.flat())
        // then: the same result, except where any side of the top will do
        if (step.parts.length > 1 || !step.teaches) expect(equal(after, goal), step.title).toBe(true)
        else expect(ORDER.indexOf(stageOf(after))).toBeGreaterThanOrEqual(ORDER.indexOf(stageOf(cube)))
      }
    }
  })
})

describe('noticing progress', () => {
  it('grows by whole steps and ends with the solved cube', () => {
    // then
    expect(headway(solved())).toBe(90)
    // given
    const cube = apply(solved(), [toCore(YELLOW_UP, 'U')])
    // then
    expect(headway(cube)).toBe(80)
  })

  it('does not care about the top while the bottom is being built', () => {
    for (let n = 0; n < 100; n++) {
      // given
      const cube = setUp(STEPS[n % 4], apply(solved(), scramble())).target
      // then
      for (const top of ['U', 'U2', "U'"]) expect(headway(turn(cube, toCore(YELLOW_UP, top)))).toBe(headway(cube))
    }
  })

  it('leads back to the last good cube', () => {
    // given
    const cube = setUp('middle', solved()).target
    const wandered = ['R', 'R', 'B', 'U', "U'", "D'"]
    // when
    const back = simplify(invert(wandered))
    // then
    expect(back).toEqual(['D', "B'", 'R2'])
    expect(equal(apply(apply(cube, wandered), back), cube)).toBe(true)
    expect(seenFrom(cube, YELLOW_UP).length).toBe(54)
    expect(toView(YELLOW_UP, 'U')).toBe('D')
  })
})
