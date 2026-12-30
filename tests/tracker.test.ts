import { describe, expect, it } from 'vitest'
import { apply, equal, parse, solved, type Move } from '../src/cube/moves'
import { ALL_HOLDS, felt, holdAfter, rotateHold, seenFrom, spins, toCore, toCoreCube, WHITE_UP, YELLOW_UP, type Hold } from '../src/cube/hold'
import { Paths, report, shortcuts, Tracker } from '../src/cube/tracker'

/** What a smart cube reports while someone performs `alg` in `hold` */
function perform(alg: string, hold: Hold): Move[] {
  return parse(alg).flatMap((move) => {
    const turns = report(hold, move)
    const { rotation } = felt(move)
    if (rotation) hold = rotateHold(hold, rotation)
    return turns
  })
}

const PERMS = [
  "R U R' U' R' F R2 U' R' U' R U R' F'",
  "M2 U M2 U2 M2 U M2",
  "M' U M2 U M2 U M' U2 M2",
  "x R' U R' D2 R U' R' D2 R2 x'",
  "R' U R' U' y R' F' R2 U' R' U R' F R F",
  "r U R' U' M2 U R U' R' U' M'",
  "R' U L' U2 R U' R' U2 R L",
]

describe('hold', () => {
  it('has 24 distinct holds and yellow-up has orange on the right', () => {
    expect(new Set(ALL_HOLDS.map((h) => h.join(''))).size).toBe(24)
    expect(YELLOW_UP.join('')).toBe('DLFURB')
  })

  it('sees a turn the same way in every hold', () => {
    for (const hold of ALL_HOLDS) {
      // given
      const alg = parse("R U2 F' L D B'")
      // when
      const core = apply(solved(), alg.map((m) => toCore(hold, m)))
      // then
      expect(equal(seenFrom(core, hold), apply(solved(), alg))).toBe(true)
      expect(equal(toCoreCube(seenFrom(core, hold), hold), core)).toBe(true)
    }
  })
})

describe('tracker', () => {
  it.each(PERMS)('follows %s from any side', (alg) => {
    for (const hold of spins(YELLOW_UP)) {
      // given
      const tracker = new Tracker(parse(alg), spins(YELLOW_UP))
      // when
      const outcomes = perform(alg, hold).map((m) => tracker.feed(m))
      // then
      expect(outcomes).not.toContain('slip')
      expect(tracker.done).toBe(true)
      expect(equal(apply(solved(), tracker.shown), apply(solved(), parse(alg)))).toBe(true)
    }
  })

  it('accepts U2 as two counter-clockwise turns and slices in either order', () => {
    // given
    const tracker = new Tracker(parse("M' U2 M"), [WHITE_UP])
    // when
    const kinds = ['L', "R'"].map((m) => tracker.feed(m))
    const hold = tracker.hold
    kinds.push(...["U'", "U'"].map((m) => tracker.feed(toCore(hold, m))))
    // then
    expect(kinds).toEqual(['half', 'step', 'half', 'step'])
    expect(hold.join('')).toBe(holdAfter(WHITE_UP, ['x']).join(''))
  })

  it('works out how to undo a slip', () => {
    // given
    const tracker = new Tracker(parse("R U R' U'"), [YELLOW_UP])
    tracker.feed(toCore(YELLOW_UP, 'R'))
    // when
    const slip = tracker.feed(toCore(YELLOW_UP, 'F'))
    tracker.feed(toCore(YELLOW_UP, 'U'))
    // then
    expect(slip).toBe('slip')
    expect(tracker.undo).toEqual(["U'", "F'"])
    expect(tracker.feed(toCore(YELLOW_UP, "U'"))).toBe('undoing')
    expect(tracker.feed(toCore(YELLOW_UP, "F'"))).toBe('back')
    expect(tracker.at).toBe(1)
    expect(tracker.shown).toEqual(['R', 'F', 'U', "U'", "F'"])
  })

  it('notices a turn in the wrong direction', () => {
    const tracker = new Tracker(parse('R'), [WHITE_UP])
    expect(tracker.feed("R'")).toBe('slip')
    expect(tracker.undo).toEqual(['R'])
  })

  it('turns screen presses into what a cube would report', () => {
    for (const alg of PERMS) {
      const tracker = new Tracker(parse(alg), [YELLOW_UP])
      for (const move of parse(alg)) for (const m of tracker.press(move)) expect(tracker.feed(m)).not.toBe('slip')
      expect(tracker.done).toBe(true)
    }
  })

  it('stays consistent when a slip interrupts a slice', () => {
    // given
    const alg = parse("U M' U'")
    const tracker = new Tracker(alg, [WHITE_UP])
    // when
    const outcomes = ['U', 'L', 'F', "F'", "R'"].map((m) => tracker.feed(m))
    const hold = tracker.hold
    outcomes.push(tracker.feed(toCore(hold, "U'")))
    // then
    expect(outcomes).toEqual(['step', 'half', 'slip', 'back', 'step', 'step'])
    expect(equal(apply(solved(), tracker.shown), apply(solved(), alg))).toBe(true)
  })

  it('accepts U2 U’ as written and as a single U', () => {
    for (const done of ["U2 U' R", 'U R', "U' U' U' R"]) {
      // given
      const race = new Paths(shortcuts(parse("U2 U' R")), [WHITE_UP])
      // when
      perform(done, WHITE_UP).forEach((m) => race.feed(m))
      // then
      expect([race.best.done, race.slips], done).toEqual([true, 0])
    }
  })

  it('does not assume a rotation before anything was turned', () => {
    // given
    const race = new Paths(["U' R U R' U'", "y R U R' U'"].map(parse), spins(YELLOW_UP))
    // when
    const before = [...race.best.shown]
    race.feed(toCore(YELLOW_UP, "U'"))
    // then
    expect(before).toEqual([])
    expect(race.best.shown).toEqual(["U'"])
  })

  it('follows whichever of several paths is taken', () => {
    // given
    const paths = ["U' R U R' U'", "y R U R' U'"].map(parse)
    const holds = spins(YELLOW_UP)
    const direct = new Paths(paths, holds)
    const adjusted = new Paths(paths, holds)
    // when
    perform("R U R' U'", holds[2]).forEach((m) => direct.feed(m))
    perform("U' R U R' U'", holds[1]).forEach((m) => adjusted.feed(m))
    // then
    expect([direct.best.done, direct.slips, direct.best.shown[0]]).toEqual([true, 0, 'y'])
    expect([adjusted.best.done, adjusted.slips, adjusted.best.shown[0]]).toEqual([true, 0, "U'"])
  })
})

describe('what to do now', () => {
  const track = (alg: string) => new Tracker(parse(alg), [YELLOW_UP])
  const feed = (tracker: Tracker, done: string) => perform(done, YELLOW_UP).forEach((m) => tracker.feed(m))

  it('asks for the second half of a half turn, in the direction it was begun', () => {
    for (const [begun, rest] of [['U', 'U'], ["U'", "U'"]]) {
      // given
      const tracker = track('U2 R')
      // when
      feed(tracker, begun)
      // then
      expect([tracker.at, tracker.next], begun).toEqual([0, rest])
    }
  })

  it('knows what is left when opposite sides are turned in another order', () => {
    // given
    const tracker = track('R2 L U')
    // when
    feed(tracker, 'L R')
    // then
    expect([tracker.at, tracker.next]).toEqual([0, 'R'])
    feed(tracker, 'R')
    expect([tracker.at, tracker.next]).toEqual([2, 'U'])
  })

  it('keeps slices whole', () => {
    // given
    const tracker = track("M2 U")
    // when
    tracker.feed(perform('M2', YELLOW_UP)[0])
    // then
    expect(tracker.next).toBe('M2')
  })

  it('names whole-cube turns only until something is turned', () => {
    // given
    const tracker = track("U y2 R U")
    // then
    expect(tracker.spin).toEqual([])
    feed(tracker, 'U')
    expect([tracker.spin, tracker.next]).toEqual([['y2'], 'R'])
    // when: a slip and back
    tracker.feed(toCore(tracker.hold, 'F'))
    expect([tracker.spin, tracker.next]).toEqual([[], "F'"])
    tracker.feed(toCore(tracker.hold, "F'"))
    // then
    expect([tracker.spin, tracker.next]).toEqual([[], 'R'])
  })
})
