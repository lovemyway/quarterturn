import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const scene = vi.hoisted(() => ({ said: [] as [number, string][], turn: null as unknown as (move: string, ms: number) => Promise<void>, hint: (_: string | null) => {} }))
vi.mock('../src/view/scene', () => ({ cubeScene: () => scene }))

import { parse } from '../src/cube/moves'
import { progress } from '../src/store/progress'
import { demonstrate, nextSpeed, NORMAL, reading, speedOf, SPEEDS, tempoOf } from '../src/view/tempo'

describe('showing moves', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    scene.said = []
    scene.turn = (move, ms) => {
      scene.said.push([Date.now(), move])
      return new Promise((done) => setTimeout(done, ms))
    }
  })
  afterEach(() => void vi.useRealTimers())

  it('makes one turn after the other, and leaves time in between', async () => {
    // given
    progress.getState().set({ tempo: NORMAL })
    // when
    const all = demonstrate(parse("R U R' U'"), () => true)
    await vi.runAllTimersAsync()
    // then
    expect(await all).toBe(true)
    expect(scene.said.map(([, move]) => move)).toEqual(['R', 'U', "R'", "U'"])
    scene.said.slice(1).forEach(([time], i) => expect(time - scene.said[i][0]).toBeGreaterThanOrEqual(1700))
  })

  it('goes at the speed that is set, and stops when it is not wanted any more', async () => {
    // given
    progress.getState().set({ tempo: tempoOf(2) })
    let alive = true
    // when
    const all = demonstrate(parse("R U R' U'"), () => alive)
    await vi.advanceTimersByTimeAsync(1500)
    alive = false
    await vi.runAllTimersAsync()
    // then
    expect(await all).toBe(false)
    expect(scene.said.map(([, move]) => move)).toEqual(['R', 'U'])
    expect(scene.said[1][0] - scene.said[0][0]).toBeLessThan(1000)
  })

  it('knows its speeds by name', () => {
    for (const speed of SPEEDS) expect(speedOf(tempoOf(speed))).toBe(speed)
    const round = [1]
    while (round.length < 5) round.push(nextSpeed(tempoOf(round.at(-1)!)))
    expect(round).toEqual([1, 1.5, 2, 0.5, 1])
    // From anywhere on the slider it finds back
    expect(SPEEDS).toContain(nextSpeed(613))
  })

  it('leaves time to read', () => {
    expect(reading('Short.')).toBe(1800)
    expect(reading('x'.repeat(100))).toBe(4000)
    expect(reading('x'.repeat(1000))).toBe(6500)
  })
})
