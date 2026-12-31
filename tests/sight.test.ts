import { Matrix4, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { cornerFor, facing, sideFor, STEEP, unwind } from '../src/view/sight'

const QUARTER = Math.PI / 2
const eyeAt = (yaw: number, pitch: number) =>
  new Vector3(0, 0, 1).applyMatrix4(new Matrix4().makeRotationX(pitch).multiply(new Matrix4().makeRotationY(-yaw)).invert())

describe('looking at the cube from anywhere', () => {
  it('calls the side that faces you the front, and leaves the picture as it is', () => {
    for (let yaw = -9; yaw < 9; yaw += 0.05) {
      // when
      const now = facing(yaw)
      // then
      expect(now.yaw + now.quarters * QUARTER).toBeCloseTo(yaw)
      expect(Math.cos(now.yaw)).toBeGreaterThan(0.45)
      // A second look changes nothing. Once the front has changed, a small movement does not change it back.
      expect(facing(now.yaw).quarters).toBe(0)
      for (const small of [0.2, -0.2]) expect(facing(facing(now.yaw + small).yaw - small).quarters).toBe(0)
    }
  })

  it('keeps the usual view for as long as the front can be seen', () => {
    expect(facing(0.7).quarters).toBe(0)
    expect(facing(0.56).quarters).toBe(0)
    expect(facing(0).quarters).toBe(0)
  })

  it('takes the short way back', () => {
    for (const yaw of [-20, -4, 0, 3, 5, 12]) {
      expect(Math.abs(unwind(yaw, 0.7) - 0.7)).toBeLessThanOrEqual(Math.PI + 1e-9)
      expect(Math.cos(unwind(yaw, 0.7))).toBeCloseTo(Math.cos(yaw))
    }
  })

  it('puts arrows on a side that can be seen, on the front if possible', () => {
    // given
    const sides = { 0: [[0, 0, 1], [0, -1, 0], [0, 0, -1], [0, 1, 0]], 1: [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0]] } as const
    for (const axis of [0, 1] as const) {
      let at = 0
      for (let yaw = 0; yaw < 13; yaw += 0.07) for (const pitch of [-STEEP, -0.6, 0, 0.5, STEEP]) {
        // when
        const eye = eyeAt(yaw, pitch)
        at = sideFor(eye, axis, at)
        // then
        const seen = sides[axis].map((side) => eye.dot(new Vector3(...side)))
        // Straight at the end of the axis there is no good side, only a best one
        expect(seen[at], `${axis} ${yaw} ${pitch}`).toBeGreaterThanOrEqual(Math.min(0.25, Math.max(...seen)))
        if (eye.z > 0.35) expect(at).toBe(0)
      }
    }
  })

  it('lets round arrows stand out where the picture has room', () => {
    expect(cornerFor(eyeAt(0.7, 0.6))).toBe(0)
    expect(cornerFor(eyeAt(-0.7, 0.6))).toBe(1)
    expect(cornerFor(eyeAt(-0.7, -0.6))).toBe(2)
    expect(cornerFor(eyeAt(0.7, -0.6))).toBe(3)
    // Right in the middle it stays where it is
    for (const now of [0, 1, 2, 3]) expect(cornerFor(eyeAt(0, 0), now)).toBe(now)
  })
})
