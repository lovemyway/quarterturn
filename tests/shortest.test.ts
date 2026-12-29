import { describe, expect, it } from 'vitest'
import { apply, equal, FACES, isSolved, solved, toFacelets, write, type Cube } from '../src/cube/moves'
import { explore, type Answer } from '../src/cube/explore'
import { Search } from '../src/cube/shortest'
import { sequence } from '../src/cube/scramble'

const MOVES = FACES.flatMap((f) => [1, 2, 3].map((n) => write(f, n)))
const run = (cube: Cube, ms: number) => {
  const search = new Search(cube)
  const end = performance.now() + ms
  while (!search.done && performance.now() < end) search.run(20)
  return search
}

describe('shortest solution', () => {
  it('solves random cubes in 22 turns or fewer', { timeout: 60_000 }, () => {
    for (let i = 0; i < 25; i++) {
      // given
      const cube = apply(solved(), sequence(30))
      // when
      const { best } = run(cube, 600)
      // then
      expect(isSolved(apply(cube, best!))).toBe(true)
      expect(best!.length).toBeLessThanOrEqual(22)
    }
  })

  it('agrees with a full search close to solved, and proves it', { timeout: 60_000 }, () => {
    // given
    const distance = new Map([[toFacelets(solved()), 0]])
    let level = [solved()]
    for (let n = 1; n <= 4; n++) {
      const next: Cube[] = []
      for (const cube of level) {
        for (const m of MOVES) {
          const c = apply(cube, [m])
          const key = toFacelets(c)
          if (distance.has(key)) continue
          distance.set(key, n)
          next.push(c)
        }
      }
      level = next
    }
    const sample = Array.from({ length: 150 }, (_, i) => apply(solved(), sequence(1 + (i % 4))))
    for (const cube of sample) {
      // when
      const { best, proven } = run(cube, 3000)
      // then
      expect([best!.length, proven]).toEqual([distance.get(toFacelets(cube)), true])
    }
  })

  it('has nothing to do on a solved cube', () => {
    expect(run(solved(), 10)).toMatchObject({ best: [], done: true, proven: true })
  })

  it('only ever reports shorter answers and stops when asked', { timeout: 20_000 }, async () => {
    // given
    const cube = apply(solved(), sequence(30))
    const answers: Answer[] = []
    let calls = 0
    // when
    await explore(cube, (a) => answers.push(a), () => true)
    await explore(cube, () => calls++, () => false)
    // then
    const lengths = answers.map((a) => a.moves.length)
    expect(lengths).toEqual([...lengths].sort((a, b) => b - a))
    expect(answers.at(-1)!.final).toBe(true)
    expect(answers.every((a) => equal(apply(cube, a.moves), solved()))).toBe(true)
    expect(calls).toBe(0)
  })
})
