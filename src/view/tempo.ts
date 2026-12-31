/** How fast things are shown. One turn at normal speed takes long enough to see where every piece goes. */
import { isRotation, type Move } from '../cube/moves'
import { progress } from '../store/progress'
import { cubeScene } from './scene'

/** Milliseconds for a quarter turn */
export const NORMAL = 800
export const SPEEDS = [1, 1.5, 2, 0.5] as const

export const tempoOf = (speed: number) => Math.round(NORMAL / speed)
/** 0.5, 1, 1.3 */
export const speedOf = (tempo: number) => Math.round((NORMAL / tempo) * 10) / 10
export const nextSpeed = (tempo: number): number => SPEEDS[(SPEEDS.findIndex((s) => s === speedOf(tempo)) + 1) % SPEEDS.length]

/** Time to read something before the picture asks for attention */
export const reading = (text: string) => Math.min(6500, Math.max(1800, 1000 + 30 * text.length))

export const tempo = () => progress.getState().settings.tempo
export const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

/**
 * Shows moves one after the other, each announced by its arrow. One at a time, because turns
 * that wait in line are made faster to catch up. Ends early when `alive` says so.
 */
export async function demonstrate(moves: Move[], alive: () => boolean): Promise<boolean> {
  const scene = cubeScene()
  for (const move of moves) {
    scene?.hint(isRotation(move) ? null : move)
    await wait(tempo() * 1.2)
    if (!alive()) return false
    await scene?.turn(move, tempo())
    if (!alive()) return false
  }
  scene?.hint(null)
  await wait(tempo() * 1.2)
  return alive()
}
