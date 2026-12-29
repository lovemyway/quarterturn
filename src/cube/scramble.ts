import { FACES, write, type Face, type Move } from './moves'

const AXIS: Record<Face, number> = { U: 0, D: 0, R: 1, L: 1, F: 2, B: 2 }
export const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]

/** Random face turns, never two on the same axis in a row */
export function sequence(length: number, faces: readonly Face[] = FACES, amounts: readonly number[] = [1, 2, 3]): Move[] {
  const out: Move[] = []
  let axis = -1
  while (out.length < length) {
    const choices = faces.filter((f) => AXIS[f] !== axis)
    const face = pick(choices.length > 0 ? choices : faces)
    axis = AXIS[face]
    out.push(write(face, pick(amounts)))
  }
  return out
}

export const scramble = () => sequence(22)

export function shuffle<T>(list: readonly T[]): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
