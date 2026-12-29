import { describe, expect, it } from 'vitest'
import { apply, equal, fromFacelets, invert, isSolved, mirror, parse, simplify, solved, toFacelets } from '../src/cube/moves'

const run = (alg: string) => apply(solved(), parse(alg))

describe('moves', () => {
  it('matches a published reference state for F R', () => {
    // given
    const expected = 'UUFUUFLLFUUURRRRRRFFRFFDFFDRRBDDBDDBLLDLLDLLDLBBUBBUBB'
    // when
    const facelets = toFacelets(run('F R'))
    // then
    expect(facelets).toBe(expected)
  })

  it.each([
    ["R U R' U'", 6],
    ["R U R' U R U2 R'", 6],
    ['R U', 105],
    ['M E S', 4],
    ['x y', 3],
  ])('%s has order %i', (alg, order) => {
    // given
    let cube = solved()
    // when
    let count = 0
    do {
      cube = apply(cube, parse(alg))
      count++
    } while (!equal(cube, solved()))
    // then
    expect(count).toBe(order)
  })

  it.each([
    ['r', "x L"],
    ['M', "x' R L'"],
    ['E', "y' U D'"],
    ['S', "z F' B"],
    ['u', 'y D'],
    ['f', 'z B'],
    ['x', "R M' L'"],
    ['y', "U E' D'"],
    ['z', "F S B'"],
  ])('%s equals %s', (left, right) => {
    expect(equal(run(left), run(right))).toBe(true)
  })

  it('inverts, simplifies and mirrors', () => {
    expect(isSolved(run("R U2 F' M x R U2 F' M x"))).toBe(false)
    expect(equal(apply(run("R U2 F' M x"), invert(parse("R U2 F' M x"))), solved())).toBe(true)
    expect(simplify(parse("R L R U U' L'"))).toEqual(['R2'])
    expect(mirror(parse("R U R' U'"))).toEqual(["L'", "U'", 'L', 'U'])
  })

  it('reads colour strings back into pieces', () => {
    // given
    const cube = run("R U2 F' D L2 B U' R2")
    // when
    const read = fromFacelets(toFacelets(cube))
    // then
    expect(read && equal(read, cube)).toBe(true)
    expect(fromFacelets('U'.repeat(54))).toBeNull()
  })
})
