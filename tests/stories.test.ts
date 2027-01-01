import { describe, expect, it } from 'vitest'
import { stageOf } from '../src/cube/coach'
import { toCore, YELLOW_UP } from '../src/cube/hold'
import { settle } from '../src/cube/cases'
import { apply, isRotation, isSolved, pieceOf, solved, STICKERS, type Cube } from '../src/cube/moves'
import { past, STEPS, type StepId } from '../src/cube/steps'
import { goalOf, storyOf, type Beat } from '../src/data/stories'

const SIDE = ['yellow', 'orange', 'green', 'white', 'red', 'blue']
/** Seen yellow up, the numbers of a solved cube go by position: top, right, front, bottom, left, back */
const colour = (id: number) => SIDE[Math.floor(id / 9)]
const facing = (i: number) => {
  const [x, y, z] = STICKERS[i].normal
  return y ? (y > 0 ? 'up' : 'down') : x ? (x > 0 ? 'right' : 'left') : z > 0 ? 'front' : 'back'
}
/** Where the colours of a piece look, such as { white: 'up', green: 'front' } */
const look = (cube: Cube, piece: number) => Object.fromEntries(pieceOf(piece).map((id) => [colour(id), facing(cube.indexOf(id))]))
/** The cube as the coach knows it: numbered with white up, green in front */
const core = (cube: Cube): Cube => {
  const place = STICKERS.map(({ pos: [x, y, z], normal: [a, b, c] }) =>
    STICKERS.findIndex((s) => s.pos.join() === [-x, -y, z].join() && s.normal.join() === [-a, -b, c].join()))
  return Uint8Array.from(place, (_, i) => place[cube[place[i]]])
}

/** Every beat with the cube before and after it */
function run(id: StepId | 'plan', name: string) {
  let cube = solved()
  const beats = storyOf(id).cases.find((c) => c.name === name)!.beats
  return beats.map((beat: Beat) => {
    const start = beat.start ?? cube
    cube = apply(start, beat.moves ?? [])
    return { ...beat, start, end: cube }
  })
}

describe('stories', () => {
  it('translates to the way the coach sees the cube', () => {
    // then
    expect(core(solved())).toEqual(solved())
    expect(core(apply(solved(), ['R']))).toEqual(apply(solved(), [toCore(YELLOW_UP, 'R')]))
  })

  it('every case starts with its step still to be done and ends with it done', () => {
    for (const id of STEPS) {
      const cases = storyOf(id).cases
      expect(cases.length, id).toBeGreaterThan(1)
      expect(cases[0].name).toBe('The goal')
      for (const { name, beats } of cases.slice(1)) {
        // These only bring a piece out, or show a corner in detail
        if (['Stuck at the bottom'].includes(name)) continue
        const all = run(id, name)
        const last = all.at(-1)!
        expect(beats[0].start, name).toBeDefined()
        // The very end of a case is the picture that was promised. Whole-cube turns do not matter.
        const upright = settle(last.end)
        if (id === 'top-edges' && name === 'Two opposite ones match') {
          for (const spot of [1, 3, 5, 7]) expect(look(upright, spot), name).toEqual(look(solved(), spot))
        } else if (id === 'daisy') expect(stageOf(core(upright)), name).toBe('cross')
        else expect(past(id, core(upright)), `${id}: ${name}`).toBe(true)
        const first = settle(all[0].start)
        if (name !== 'A cross that is wrong') expect(stageOf(core(first)), `${id}: ${name}`).toBe(id)
      }
    }
  })

  it('tells one whole solve in eight steps', () => {
    // when
    const beats = run('plan', 'The solve').filter((b) => b.title.startsWith('Step'))
    // then
    expect(beats).toHaveLength(8)
    expect(beats.flatMap((b) => b.moves!.filter((m) => !isRotation(m))).length).toBeLessThan(110)
    // It goes on from the mixed cube shown before
    let cube = storyOf('plan').cases.find((c) => c.name === 'The plan')!.beats.at(-1)!.start!
    beats.forEach((beat, i) => {
      expect(stageOf(core(settle(cube)))).toBe(STEPS[i])
      cube = apply(cube, beat.moves!)
      expect(past(STEPS[i], core(settle(cube))), beat.title).toBe(true)
    })
    expect(isSolved(cube)).toBe(true)
    // "Three of them were already home"
    const before = settle(beats.slice(0, 3).reduce((c, b) => apply(c, b.moves!), storyOf('plan').cases.find((c) => c.name === 'The plan')!.beats.at(-1)!.start!))
    expect([21, 23, 48, 50].filter((i) => before[i] === i)).toHaveLength(3)
  })

  it('names every piece of the solve while it is brought home', () => {
    let cube = storyOf('plan').cases.find((c) => c.name === 'The plan')!.beats.at(-1)!.start!
    for (const { title, parts, moves } of run('plan', 'The solve').filter((b) => b.parts)) {
      // then
      expect(parts!.reduce((n, p) => n + p.size, 0), title).toBe(moves!.length)
      let from = 0
      for (const { name, size, mark } of parts!) {
        const end = apply(cube, moves!.slice(from, from += size))
        // Marks are whole pieces, and the piece in question does move
        for (const id of mark) expect(pieceOf(id).every((i) => mark.includes(i)), name).toBe(true)
        if (mark.length === 2 || (mark.length === 3 && title.startsWith('Step 3'))) {
          expect(name.match(/white|red|orange|green|blue/g)!.every((c) => mark.some((id) => colour(id) === c)), `${name}: ${mark.map(colour)}`).toBe(true)
          expect(mark.some((id) => cube.indexOf(id) !== end.indexOf(id)), name).toBe(true)
        }
        if (name.startsWith('Corner')) {
          // It was twisted, and at the end its yellow side is up
          const yellow = mark.find((id) => id < 9)!
          expect(facing(cube.indexOf(yellow)), name).not.toBe('up')
          expect(facing(end.indexOf(yellow)), name).toBe('up')
        }
        cube = end
      }
    }
    expect(isSolved(cube)).toBe(true)
  })

  it('says where the colours look, and they do', () => {
    // daisy
    const mid = run('daisy', 'In the middle layer')
    expect(look(mid[0].start, 32)).toEqual({ white: 'front', orange: 'right' })
    expect(look(mid[1].end, 32).white).toBe('up')
    const low = run('daisy', 'At the bottom')
    expect(look(low[0].start, 32)).toEqual({ white: 'down', orange: 'front' })
    const flipped = run('daisy', 'On top, but wrong')
    expect(look(flipped[0].start, 32)).toEqual({ white: 'front', orange: 'up' })
    expect(look(flipped[1].end, 32)).toEqual({ white: 'front', orange: 'right' })
    // cross
    expect(look(run('cross', 'It does not match')[0].start, 32)).toEqual({ white: 'up', orange: 'front' })
    // corners
    const goes = run('corners', 'How it goes in')
    expect(look(goes[0].start, 29)).toEqual({ white: 'right', green: 'front', orange: 'up' })
    expect(look(goes[3].end, 29)).toEqual(look(solved(), 29))
    const up = run('corners', 'White on top')
    expect([up[0].start, up[1].end, up[2].end].map((c) => look(c, 29).white)).toEqual(['up', 'right', 'right'])
    expect(up[1].end.indexOf(29) >= 27 || STICKERS[up[1].end.indexOf(29)].pos[1] === -1).toBe(true)
    expect(look(run('corners', 'Stuck at the bottom')[0].start, 29).white).toBe('front')
    // middle: corner and edge meet as a pair
    for (const [name, edge, corner, other] of [['To the right', 23, 29, 'orange'], ['To the left', 21, 27, 'red']] as const) {
      const beats = run('middle', name)
      expect(look(beats[0].start, edge)).toEqual({ green: 'front', [other]: 'up' })
      const met = beats[2].end
      expect(look(met, edge)).toEqual({ green: 'front', [other]: 'up' })
      expect(look(met, corner)).toMatchObject({ green: 'front', [other]: 'up' })
    }
    expect(look(run('middle', 'It is in, but flipped')[0].start, 23)).toEqual({ orange: 'front', green: 'right' })
    expect(look(run('middle', 'It is in, but flipped')[2].end, 23)).toEqual({ orange: 'up', green: 'front' })
  })

  it('counts the yellow edges and matching sides right', () => {
    const up = (c: Cube) => [1, 3, 5, 7].filter((i) => c[i] < 9)
    expect(up(run('top-cross', 'You see a line')[0].start)).toEqual([3, 5])
    expect(up(run('top-cross', 'You see an L')[0].start)).toEqual([1, 3])
    expect(up(run('top-cross', 'You see an L')[1].end)).toEqual([3, 5])
    const dot = run('top-cross', 'You see only a dot')
    expect(up(dot[0].start)).toEqual([])
    expect(up(dot[2].end)).toEqual([1, 3])
    const fits = (c: Cube) => {
      const s = settle(c)
      return [1, 3, 5, 7].filter((i) => pieceOf(i).every((id) => s[id] === id))
    }
    expect(fits(run('top-edges', 'Two neighbours match')[0].start)).toEqual([1, 5])
    const opposite = run('top-edges', 'Two opposite ones match')
    expect(fits(opposite[0].start)).toEqual([1, 7])
    expect(fits(opposite[1].end)).toHaveLength(2)
    expect(fits(opposite[1].end)).not.toEqual([1, 7])
  })

  it('knows which corners are home, and which way yellow looks', () => {
    const home = (c: Cube) => [0, 2, 6, 8].filter((i) => pieceOf(i).includes(settle(c)[i]))
    expect(home(run('place', 'One is home')[0].start)).toEqual([8])
    const none = run('place', 'None is home')
    expect(home(none[0].start)).toEqual([])
    // Back right, before the whole cube is turned
    expect(home(none[1].end)).toEqual([2])
    expect(home(none[3].end)).toHaveLength(4)
    const two = run('twist', 'Two are twisted')
    expect(home(two[0].start)).toHaveLength(4)
    expect(look(two[0].start, 8).yellow).toBe('right')
    expect(look(two[1].end, 8).yellow).toBe('up')
    expect(STICKERS[two[2].end.indexOf(2)].pos).toEqual([1, 1, 1])
    expect(isSolved(two[4].end)).toBe(true)
  })

  it('shows the finished step as its goal', () => {
    for (const id of STEPS) {
      const { cube } = goalOf(id)
      if (id === 'daisy') expect(stageOf(core(cube))).toBe('cross')
      // The corners may still be twisted, and would not be worth a picture if they were not
      else if (id === 'place') expect(stageOf(core(cube))).toBe('twist')
      else expect(isSolved(cube)).toBe(true)
    }
  })
})
