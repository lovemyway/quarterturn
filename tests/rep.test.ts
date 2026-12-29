import { describe, expect, it } from 'vitest'
import { reached } from '../src/cube/cases'
import { felt, rotateHold, spins, YELLOW_UP, type Hold } from '../src/cube/hold'
import { apply, chunks, type Move } from '../src/cube/moves'
import { plan, turnable } from '../src/cube/rep'
import { Paths, report } from '../src/cube/tracker'
import { CASES } from '../src/data/algs'

function perform(moves: readonly Move[], hold: Hold): Move[] {
  return moves.flatMap((move) => {
    const turns = report(hold, move)
    const { rotation } = felt(move)
    if (rotation) hold = rotateHold(hold, rotation)
    return turns
  })
}

describe('a rep', () => {
  it('can be done from every angle, with every algorithm, on every side', () => {
    for (const c of CASES) for (const alg of c.algs) for (const angle of turnable(c) ? [0, 1, 2, 3] : [0]) {
      // given
      const { start, paths, parts } = plan(c, alg, angle)
      const label = `${c.id} ${alg} turned ${angle}`
      expect(parts.flat(), label).toEqual(paths[0])
      expect(reached(c.kind, start), label).toBe(false)
      for (const [i, path] of paths.entries()) {
        const race = new Paths(paths, spins(YELLOW_UP))
        // when
        perform(path, spins(YELLOW_UP)[i % 4]).forEach((m) => race.feed(m))
        // then
        expect(race.slips, label).toBe(0)
        expect(reached(c.kind, apply(start, race.best.shown)), label).toBe(true)
      }
    }
  })

  it('can start at every group', () => {
    for (const c of CASES) for (const alg of c.algs) {
      const groups = chunks(alg)
      for (let g = 1; g < groups.length; g++) {
        // given
        const { start, paths, parts, holds } = plan(c, alg, 0, groups.slice(0, g).flat().length)
        const race = new Paths(paths, holds!)
        // when
        perform(paths[0], holds![2]).forEach((m) => race.feed(m))
        // then
        expect(parts.flat()).toEqual(paths[0])
        expect(race.best.done && race.slips === 0, `${c.id} ${alg} from group ${g}`).toBe(true)
        expect(reached(c.kind, apply(start, race.best.shown)), c.id).toBe(true)
      }
    }
  })
})
