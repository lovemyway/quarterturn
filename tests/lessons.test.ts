import { describe, expect, it } from 'vitest'
import { apply, pieceOf, solved } from '../src/cube/moves'
import { before, topYellow, twoLayers } from '../src/cube/cases'
import { LESSONS } from '../src/data/lessons'
import { BY_ID } from '../src/data/algs'
import { parse } from '../src/cube/moves'

const step = (lesson: string, title: string) => {
  const found = LESSONS.find((l) => l.id === lesson)!.steps.find((s) => s.title.startsWith(title))!
  return found as Extract<typeof found, { type: 'do' }>
}
const home = (cube: Uint8Array, piece: number[]) => piece.every((i) => cube[i] === i)
const whiteUp = (cube: Uint8Array) => [1, 3, 5, 7].filter((i) => cube[i] >= 27 && cube[i] < 36).length

describe('lessons', () => {
  it('only point to cases that exist', () => {
    for (const l of LESSONS) for (const id of l.adds ?? []) expect(BY_ID.has(id)).toBe(true)
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length)
  })

  it('always have a valid answer', () => {
    for (const l of LESSONS) for (const s of l.steps) if (s.type === 'pick') expect(s.options[s.answer]).toBeTruthy()
  })

  it('show a daisy that the examples complete', () => {
    for (const title of ['From the middle', 'From the bottom', 'On top, but']) {
      const s = step('daisy', title)
      expect(whiteUp(s.view!.start!)).toBeLessThan(4)
      expect(whiteUp(apply(s.view!.start!, s.moves))).toBe(4)
    }
    expect(step('daisy', 'From the middle').view!.start![23]).toBeGreaterThanOrEqual(27)
  })

  it('put the marked petals and corners in place', () => {
    for (const [lesson, title, spot] of [
      ['cross', 'It matches', 28], ['cross', 'It does not', 32],
      ['corners', 'White faces right', 29], ['corners', 'White faces up', 29], ['corners', 'White faces you', 29],
      ['middle', 'It goes to the right', 23], ['middle', 'It goes to the left', 21],
    ] as const) {
      const s = step(lesson, title)
      expect(home(s.view!.start!, pieceOf(spot))).toBe(false)
      expect(home(apply(s.view!.start!, s.moves), pieceOf(spot))).toBe(true)
    }
  })

  it('say where white faces', () => {
    const white = (title: string) => [8, 9, 20].findIndex((i) => Math.floor(step('corners', title).view!.start![i] / 9) === 3)
    expect([white('White faces up'), white('White faces right'), white('White faces you')]).toEqual([0, 1, 2])
  })

  it('describe the yellow cross correctly', () => {
    const up = (alg: string) => [1, 3, 5, 7].filter((i) => before(parse(alg))[i] < 9)
    expect(up("F R U R' U' F'")).toEqual([3, 5])
    expect(up("F R U R' U' F' F R U R' U' F'")).toEqual([1, 3])
    expect(up("F R U R' U' F' f R U R' U' f'")).toEqual([])
  })

  it('finish with a solved cube where they promise one', () => {
    const s = step('twist-corners', 'Two corners')
    expect(twoLayers(s.view!.start!)).toBe(true)
    expect(topYellow(s.view!.start!)).toBe(false)
    expect(apply(s.view!.start!, s.moves)).toEqual(solved())
  })
})
