import { describe, expect, it } from 'vitest'
import numbering from './fixtures/numbering.json'
import { CASES, SETS, BY_ID } from '../src/data/algs'
import { apply, chunks, isSolved, parse } from '../src/cube/moves'
import { before, reached, signature, topYellow, twoLayers } from '../src/cube/cases'

const all = CASES.flatMap((c) => c.algs.map((alg) => ({ c, alg, label: `${c.id}: ${alg}` })))

describe('every algorithm', () => {
  it.each(all)('$label does its job', ({ c, alg }) => {
    // given
    const start = before(parse(alg))
    // when
    const end = apply(start, parse(alg))
    // then
    expect(isSolved(end)).toBe(true)
    expect(reached(c.kind, end)).toBe(true)
    expect(reached(c.kind, start)).toBe(false)
    expect(chunks(alg).flat()).toEqual(parse(alg))
    if (c.kind === 'oll' || c.kind === 'pll') expect(twoLayers(start)).toBe(true)
    if (c.kind === 'pll') expect(topYellow(start)).toBe(true)
  })

  it.each(CASES.filter((c) => c.kind !== 'free' && c.algs.length > 1))('$id: alternatives solve the same case', (c) => {
    const signatures = new Set(c.algs.map((a) => signature(c.kind, before(parse(a)))))
    expect(signatures.size).toBe(1)
  })
})

it('no algorithm reaches its goal halfway', () => {
  for (const { c, alg } of all) {
    const moves = parse(alg)
    const start = before(moves)
    // A final turn of the top may already count as solved
    const last = moves.findLastIndex((m) => m[0] !== 'U' && !'xyz'.includes(m[0]))
    for (let i = 1; i < last; i++) expect(reached(c.kind, apply(start, moves.slice(0, i))), `${c.id} ${alg} at ${i}`).toBe(false)
  }
})

describe('the sets are complete', () => {
  it.each([['f2l', 41], ['oll', 57], ['pll', 21]] as const)('%s has %i different cases', (id, count) => {
    const cases = SETS.find((s) => s.id === id)!.cases.map((c) => BY_ID.get(c)!)
    const signatures = new Set(cases.map((c) => signature(c.kind, before(parse(c.algs[0])))))
    expect(cases.length).toBe(count)
    expect(signatures.size).toBe(count)
  })

  it.each((['f2l', 'oll', 'pll'] as const).flatMap((kind) => Object.entries(numbering[kind]).map(([n, alg]) => ({ kind, n, alg }))))(
    '$kind $n carries the usual number',
    ({ kind, n, alg }) => {
      const ours = BY_ID.get(`${kind}-${n}`)!
      expect(signature(kind, before(parse(ours.algs[0])))).toBe(signature(kind, before(parse(alg))))
    },
  )
})
