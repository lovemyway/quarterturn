import { describe, expect, it } from 'vitest'
import { apply, FACES, parse, PERMS, solved, write } from '../src/cube/moves'
import { assemble, closest, coloursOf, CORNERS, EDGES, match } from '../src/photo/pieces'
import { random } from './paint'

const mixed = (seed: number) => {
  const any = random(seed)
  return apply(solved(), Array.from({ length: 25 }, () => write(FACES[Math.floor(any() * 6)], 1 + Math.floor(any() * 3))))
}
const swapped = (colours: number[], a: number[], b: number[]) => {
  const to = [...colours]
  a.forEach((p, k) => (to[p] = colours[b[k]]))
  return to
}

describe('from colours to a cube', () => {
  it('knows all pieces, and turns keep corners the same way around', () => {
    expect(EDGES.length).toBe(12)
    expect(CORNERS.length).toBe(8)
    const key = (list: number[]) => [0, 1, 2].map((by) => [...list.slice(by), ...list.slice(0, by)].join()).sort()[0]
    const all = new Set(CORNERS.map(key))
    for (const f of FACES) {
      const perm = PERMS[f]
      const to: number[] = []
      perm.forEach((from, i) => (to[from] = i))
      for (const corner of CORNERS) expect(all.has(key(corner.map((p) => to[p])))).toBe(true)
    }
  })

  it('finds every cube from its colours alone', () => {
    for (let seed = 0; seed < 200; seed++) {
      // given
      const cube = mixed(seed)
      // when
      const found = assemble(coloursOf(cube))
      // then
      expect('cube' in found && [...found.cube]).toEqual([...cube])
    }
  })

  it('says what is wrong', () => {
    const colours = coloursOf(mixed(3))
    const kind = (c: number[]) => {
      const found = assemble(c)
      return 'problem' in found ? found.problem.kind : 'fine'
    }
    const [edge, other] = EDGES
    const [corner, next] = CORNERS
    expect(kind(colours)).toBe('fine')
    expect(kind(colours.map((c, i) => (i === edge[0] ? (c + 1) % 6 : c)))).toBe('count')
    expect(kind(swapped(colours, edge, [edge[1], edge[0]]))).toBe('flip')
    expect(kind(swapped(colours, corner, [corner[1], corner[2], corner[0]]))).toBe('twist')
    expect(kind(swapped(swapped(colours, edge, other), other, edge).map((c, i) => (other.includes(i) ? colours[edge[other.indexOf(i)]] : c)))).toBe('swap')
    expect(kind(swapped(colours, [edge[0], corner[0]], [corner[0], edge[0]]))).toMatch(/piece|fine/)
    expect(next.length).toBe(3)
  })

  it('matches rows and columns as cheaply as possible', () => {
    const any = random(9)
    for (let n = 0; n < 50; n++) {
      // given
      const cost = Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => Math.floor(any() * 20)))
      const all = (rest: number[], row = 0): number => (row === 5 ? 0 : Math.min(...rest.map((c) => cost[row][c] + all(rest.filter((x) => x !== c), row + 1))))
      // when
      const answer = match(cost)
      // then
      expect(new Set(answer).size).toBe(5)
      expect(answer.reduce((s, c, r) => s + cost[r][c], 0)).toBe(all([0, 1, 2, 3, 4]))
    }
  })

  it('corrects colours that were read wrongly', () => {
    let right = 0
    for (let seed = 0; seed < 100; seed++) {
      // given: four stickers look like something else, with the true colour second
      const any = random(seed + 500)
      const cube = mixed(seed)
      const truth = coloursOf(cube)
      const wrong = new Map(Array.from({ length: 4 }, () => [Math.floor(any() * 54), Math.floor(any() * 6)]))
      const cost = (place: number, colour: number) => (wrong.get(place) === colour ? 0 : truth[place] === colour ? (wrong.has(place) ? 4 : 0) : 20)
      // when
      const found = closest(cost)
      // then
      expect('cube' in assemble(coloursOf(found.cube))).toBe(true)
      if (found.cube.join() === cube.join()) right++
    }
    expect(right).toBeGreaterThan(95)
  })

  it('always finds a cube that can be solved', () => {
    for (let seed = 0; seed < 60; seed++) {
      const any = random(seed)
      const noise = Array.from({ length: 54 }, () => Array.from({ length: 6 }, () => any() * 10))
      expect('cube' in assemble(coloursOf(closest((p, c) => noise[p][c]).cube))).toBe(true)
    }
    expect(parse('R U').length).toBe(2)
  })
})
