import { describe, expect, it } from 'vitest'
import { ALL_HOLDS, YELLOW_UP, type Hold } from '../src/cube/hold'
import { apply, FACES, parse, solved, write, type Cube } from '../src/cube/moves'
import { expected, find, UNSURE } from '../src/photo/find'
import { middles, onSide, outlineOf, SIDES } from '../src/photo/outline'
import { coloursOf } from '../src/photo/pieces'
import { centres, read, sample, type Seen } from '../src/photo/read'
import camera from './camera.json'
import { paint, random, shown } from './paint'

const opposite = (hold: Hold) => ALL_HOLDS.filter((h) => [h[0], h[1], h[2]].sort().join() === [hold[3], hold[4], hold[5]].sort().join())

/** A photo by someone who followed the outline, more or less */
function photo(cube: Cube, hold: Hold, seed: number, mess = 0.5): { seen: Seen[]; score: number; off: number } {
  const any = random(seed)
  const base = expected(480, 640)
  const some = (a: number) => (any() - 0.5) * 2 * a
  const pose = {
    yaw: base.yaw + some(0.2), pitch: base.pitch + some(0.15), roll: some(0.15), far: 10 + any() * 10,
    x: base.x + some(40), y: base.y + some(40), size: base.size * (1 + some(0.18)),
  }
  const { picture, outline } = paint(shown(cube, hold), pose, { seed, mess, stickers: seed % 3 === 0 })
  const found = find(picture, base)
  const truth = middles(outline)
  const off = Math.max(...middles(found.outline).map((p, i) => Math.hypot(p.x - truth[i].x, p.y - truth[i].y))) / pose.size
  return { seen: sample(picture, found.outline), score: found.score, off }
}

const mixed = (seed: number) => {
  const any = random(seed)
  return apply(solved(), Array.from({ length: 20 }, () => write(FACES[Math.floor(any() * 6)], 1 + Math.floor(any() * 3))))
}

describe('a cube in a photo', () => {
  it('puts the sides where their corners are', () => {
    const outline = outlineOf(expected(400, 500))
    SIDES.forEach((corners, side) => {
      const at = onSide(outline, side)
      ;[[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([u, v], i) => {
        expect(at(u, v).x).toBeCloseTo(outline[corners[i]].x)
        expect(at(u, v).y).toBeCloseTo(outline[corners[i]].y)
      })
    })
    // Top above, front on the left, right on the right
    const [top, right, front] = [4, 13, 22].map((i) => middles(outline)[i])
    expect(top.y).toBeLessThan(Math.min(front.y, right.y))
    expect(front.x).toBeLessThan(right.x)
  })

  it('is read from two photos, whichever corner comes first', { timeout: 120000 }, () => {
    let right = 0
    for (let seed = 1; seed <= 12; seed++) {
      // given
      const cube = mixed(seed)
      const first = seed % 2 ? YELLOW_UP : ALL_HOLDS[(seed * 7) % 24]
      const photos = [photo(cube, first, seed * 2), photo(cube, opposite(first)[seed % 3], seed * 2 + 1)]
      // when
      const result = read(photos[0].seen, photos[1].seen)
      // then
      for (const p of photos) expect(p.off < 0.3 || p.score < UNSURE).toBe(true)
      if ('reading' in result && coloursOf(result.reading.cube).join() === coloursOf(cube).join()) right++
    }
    expect(right).toBeGreaterThanOrEqual(11)
  })

  it('is read when it is almost solved, with few colours on every side', { timeout: 120000 }, () => {
    for (const [moves, seed] of [['', 4], ['R', 5], ["R U R' U R U2 R'", 8], ["R U R' U' R' F R2 U' R' U' R U R' F'", 11]] as const) {
      const cube = apply(solved(), parse(moves))
      const photos = [photo(cube, YELLOW_UP, seed * 2), photo(cube, opposite(YELLOW_UP)[0], seed * 2 + 1)]
      for (const { score } of photos) expect(score).toBeGreaterThan(UNSURE)
      const result = read(photos[0].seen, photos[1].seen)
      expect('reading' in result && coloursOf(result.reading.cube), moves).toEqual(coloursOf(cube))
    }
  })

  it('keeps red and orange apart when the two photos have different colours', () => {
    // given
    const [first, second] = camera.photos.map((photo) => photo.map(([r, g, b, sure]): Seen => ({ light: [r, g, b], sure })))
    // when
    const result = read(first, second)
    // then
    expect('reading' in result && coloursOf(result.reading.cube)).toEqual(camera.colours)
  })

  it('notices the same corner twice, and two photos that do not belong together', { timeout: 120000 }, () => {
    for (const seed of [2, 5]) {
      const cube = mixed(seed)
      const first = photo(cube, YELLOW_UP, seed)
      expect(read(first.seen, photo(cube, YELLOW_UP, seed + 30).seen)).toEqual({ problem: 'same' })
      expect(centres(first.seen)).toEqual([3, 4, 2])
    }
    expect(read(photo(mixed(3), YELLOW_UP, 4).seen, photo(mixed(9), opposite(YELLOW_UP)[1], 7).seen)).not.toHaveProperty('reading.strain', 0)
  })

  it('is found anywhere in a picture, or the app knows that it is not sure', { timeout: 120000 }, () => {
    let found = 0
    for (let seed = 1; seed <= 8; seed++) {
      // given
      const any = random(seed * 31)
      const some = (a: number) => (any() - 0.5) * 2 * a
      const pose = { yaw: 0.55 + any() * 0.5, pitch: 0.4 + any() * 0.4, roll: some(0.7), far: 9 + any() * 12, x: 240 + some(60), y: 320 + some(100), size: 480 * (0.1 + any() * 0.1) }
      const { picture, outline } = paint(shown(mixed(seed), YELLOW_UP), pose, { seed, mess: 0.4 })
      // when
      const { outline: got, score } = find(picture)
      // then: on a corner it may be read another way round, but every sticker is on a sticker
      const off = Math.max(...middles(outline).map((p) => Math.min(...middles(got).map((q) => Math.hypot(p.x - q.x, p.y - q.y))))) / pose.size
      if (off < 0.3) found++
      else expect(score).toBeLessThan(UNSURE)
    }
    expect(found).toBeGreaterThanOrEqual(6)
  })

  it('does not find a cube where there is none', { timeout: 60000 }, () => {
    for (const seed of [1, 2, 3, 4]) {
      const { picture } = paint(shown(solved(), YELLOW_UP), { ...expected(480, 640), x: -900 }, { seed, mess: 1 })
      expect(find(picture, expected(480, 640)).score).toBeLessThan(UNSURE)
    }
  })
})
