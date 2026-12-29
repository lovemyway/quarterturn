import { describe, expect, it } from 'vitest'
import { apply, parse, solved } from '../src/cube/moves'
import { fresh, isLearned, level, review } from '../src/cube/schedule'
import { average, clockText, faced, splits } from '../src/cube/splits'
import { sequence } from '../src/cube/scramble'

const DAY = 86_400_000
const blind = { reading: false, peeked: false }

describe('schedule', () => {
  it('spreads clean reviews out and brings mistakes back at once', () => {
    // given
    let now = 0
    let card = fresh()
    const gaps: number[] = []
    // when
    for (let i = 0; i < 4; i++) {
      card = review(card, { ms: 2000, slips: 0, ...blind }, now)
      gaps.push(card.gap)
      now = card.due
    }
    const failed = review(card, { ms: 4000, slips: 1, ...blind }, now)
    // then
    expect(gaps).toEqual([1, 3, 7, 16])
    expect([level(card), level(failed), failed.due - now]).toEqual([3, 1, 60_000])
    expect(failed.times.length).toBe(4)
  })

  it('keeps a case learned after a slip, also for progress saved by the first version', () => {
    // given
    const reading = review(fresh(), { ms: 2000, slips: 0, reading: true, peeked: false }, 0)
    const { learned: _, ...saved } = review(fresh(), { ms: 2000, slips: 0, ...blind }, 0)
    // when
    const slipped = review(saved, { ms: 3000, slips: 2, ...blind }, DAY)
    // then
    expect([isLearned(reading), isLearned(saved), isLearned(slipped), level(slipped)]).toEqual([false, true, true, 1])
  })

  it('does not count extra practice as progress', () => {
    const card = review(fresh(), { ms: 2000, slips: 0, ...blind }, 0)
    const again = review(card, { ms: 1500, slips: 0, ...blind }, 1000)
    expect([again.gap, again.due, again.best]).toEqual([1, DAY, 1500])
  })

  it('treats reading along as learning', () => {
    // given
    const reading = { ms: 2000, slips: 2, reading: true, peeked: false }
    const known = review(fresh(), { ms: 2000, slips: 0, ...blind }, 0)
    // when
    const first = review(fresh(), reading, 0)
    const later = review(known, reading, 1000)
    const helped = review(known, { ms: 2000, slips: 0, reading: false, peeked: true }, 1000)
    // then
    expect([level(first), later.gap, helped.gap]).toEqual([1, 1, 0])
  })
})

describe('splits', () => {
  it('divides a solve into its parts', () => {
    // given
    const solution = parse("F2 R U R' R U R' U R U U R' R U R' U' R' F R R U' R' U' R U R' F'")
    const start = apply(solved(), [...solution].reverse().map((m) => (m.endsWith('2') ? m : m.endsWith("'") ? m[0] : `${m}'`)))
    const turns = solution.map((move, i) => ({ move, at: i * 100 + (i >= 1 ? 500 : 0) }))
    // when
    const parts = splits(start, turns)
    // then
    expect(parts.map((p) => p.name)).toEqual(['Cross', 'First two layers', 'Top colour', 'Last pieces'])
    expect(parts.reduce((sum, p) => sum + p.look + p.turn, 0)).toBe(turns.at(-1)!.at)
    expect(parts.reduce((sum, p) => sum + p.turns, 0)).toBe(solution.length)
    expect(parts[1].look).toBe(600)
  })

  it('names the last-layer cases that came up', () => {
    // given
    const undo = (alg: string) => parse(alg).reverse().map((m) => (m.endsWith('2') ? m : m.endsWith("'") ? m[0] : `${m}'`))
    const timed = (alg: string) => parse(alg).map((move, i) => ({ move, at: i * 100 }))
    const sune = "R U R' U R U2 R'"
    const t = "R U R' U' R' F R2 U' R' U' R U R' F'"
    const both = `R U R' ${sune} U ${t}`
    // when
    const cases = faced(apply(solved(), undo(both)), timed(both))
    const skipped = faced(apply(solved(), undo(`R U R' ${sune}`)), timed(`R U R' ${sune}`))
    // then
    expect(cases).toEqual(['oll-27', 'pll-t'])
    expect(skipped).toEqual(['oll-27'])
  })

  it('counts averages the competition way', () => {
    expect(average([10, 20, 30, 40, 100], 5)).toBe(30)
    expect(average([1, 2], 5)).toBeNull()
    expect([clockText(9870), clockText(65_430)]).toEqual(['9.87', '1:05.43'])
  })
})

it('never scrambles one axis twice in a row', () => {
  const axis = (m: string) => 'UDRLFB'.indexOf(m[0]) >> 1
  const moves = sequence(500)
  expect(moves.every((m, i) => i === 0 || axis(m) !== axis(moves[i - 1]))).toBe(true)
})
