import { Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { solved, STICKERS, turn } from '../src/cube/moves'
import { grip, named, pull } from '../src/view/swipe'

const AXES = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)]

/** The cube looked at like in the app, turned a little further by `yaw` and `pitch` */
function stage(yaw = 0.7, pitch = 0.62) {
  const camera = new PerspectiveCamera(26, 1, 1, 40)
  camera.position.set(0, 0, 12)
  camera.updateMatrixWorld()
  const cube = new Matrix4().makeRotationX(pitch).multiply(new Matrix4().makeRotationY(-yaw))
  const back = cube.clone().invert()
  const onScreen = (p: Vector3) => {
    const { x, y } = p.clone().applyMatrix4(cube).project(camera)
    return [x * 200, -y * 200] as const
  }
  const touch = (x: number, y: number) => {
    const eye = camera.position.clone().applyMatrix4(back)
    const sight = new Vector3(x / 200, -y / 200, 0.5).unproject(camera).applyMatrix4(back).sub(eye).normalize()
    return grip(eye, sight)
  }
  return { onScreen, touch }
}

describe('turning layers with a finger', () => {
  it('finds the sticker under the finger, and nothing beside the cube', () => {
    // given
    const { onScreen, touch } = stage()
    for (const { pos, normal } of STICKERS) {
      const middle = new Vector3(...pos).addScaledVector(new Vector3(...normal), 0.5)
      // when
      const found = touch(...onScreen(middle))
      // then: only the front, the top and the right can be seen
      const seen = normal[0] + normal[1] + normal[2] > 0
      if (seen) expect(found!.point.distanceTo(middle)).toBeLessThan(1e-6)
      else expect(found!.point.distanceTo(middle)).toBeGreaterThan(0.5)
    }
    expect(touch(190, 190)).toBeNull()
    expect(touch(-185, 0)).toBeNull()
  })

  it('takes the back layer for fingers just behind it, and only that one', () => {
    // given
    const { onScreen, touch } = stage()
    // then: past the far edge of the top and of the right side
    for (const p of [[-1, 1.5, -1.9], [0, 1.5, -1.9], [1, 1.5, -1.9], [1.5, 1, -1.9], [1.5, -1, -1.9]]) {
      const found = touch(...onScreen(new Vector3(...p)))
      expect(found?.point.z, p.join()).toBeCloseTo(-1.5)
      expect([0, 1]).toContain(found?.axis)
      expect(found?.near).toBe(true)
    }
    // Beside the front there is room to take the whole cube
    for (const p of [[-1.9, 0, 1.5], [0, -1.9, 1.5], [1.5, -1.9, 0], [-1.9, 1.5, 0], [0, 1.5, -2.6]]) {
      expect(touch(...onScreen(new Vector3(...p))), p.join()).toBeNull()
    }
  })

  it('turns the layer so that the sticker goes where the finger goes', () => {
    for (const [yaw, pitch] of [[0.7, 0.62], [0.56, 0.5], [0.2, 0.9], [-0.5, 0.3]]) {
      const { onScreen, touch } = stage(yaw, pitch)
      for (let x = -90; x <= 90; x += 15) for (let y = -90; y <= 90; y += 15) for (let a = 0; a < 12; a++) {
        const at = touch(x, y)
        if (!at) continue
        // given
        const drag = [Math.cos((a * Math.PI) / 6) * 12, Math.sin((a * Math.PI) / 6) * 12] as const
        // when
        const p = pull(at, drag, onScreen)
        const angle = drag[0] * p.perPixel[0] + drag[1] * p.perPixel[1]
        if (Math.abs(angle) < 0.03) continue
        const turned = at.point.clone().applyQuaternion(new Quaternion().setFromAxisAngle(AXES[p.axis], angle))
        // Near an edge a sticker also leaves its side. What counts is the way along that side.
        turned.setComponent(at.axis, at.point.getComponent(at.axis))
        // then
        const [from, to] = [onScreen(at.point), onScreen(turned)]
        expect((to[0] - from[0]) * drag[0] + (to[1] - from[1]) * drag[1]).toBeGreaterThan(0)
        expect(Math.abs(at.point.getComponent(p.axis) - p.layer)).toBeLessThanOrEqual(0.5001)
        expect(p.axis).not.toBe(at.axis)
      }
    }
  })

  it('has the right letter for every layer and direction', () => {
    for (const axis of [0, 1, 2] as const) for (const layer of [-1, 0, 1]) for (const grows of [true, false]) {
      // given
      const move = named(axis, layer, grows)
      const after = turn(solved(), move)
      const q = new Quaternion().setFromAxisAngle(AXES[axis], (grows ? 1 : -1) * (Math.PI / 2))
      STICKERS.forEach(({ pos, normal }, id) => {
        // when
        const now = STICKERS[after.indexOf(id)]
        const moves = pos[axis] === layer
        // then
        const there = moves ? new Vector3(...pos).applyQuaternion(q) : new Vector3(...pos)
        const facing = moves ? new Vector3(...normal).applyQuaternion(q) : new Vector3(...normal)
        expect(there.distanceTo(new Vector3(...now.pos)), move).toBeLessThan(1e-6)
        expect(facing.distanceTo(new Vector3(...now.normal)), move).toBeLessThan(1e-6)
      })
    }
  })

  it('reads the simplest swipes on the front the way they are written', () => {
    // given
    const { onScreen, touch } = stage()
    const swipe = (x: number, y: number, drag: readonly [number, number]) => {
      const p = pull(touch(...onScreen(new Vector3(x, y, 1.5)))!, drag, onScreen)
      return named(p.axis, p.layer, drag[0] * p.perPixel[0] + drag[1] * p.perPixel[1] > 0)
    }
    // then
    expect(swipe(1, 0, [0, -20])).toBe('R')
    expect(swipe(1, 0, [0, 20])).toBe("R'")
    expect(swipe(-1, 0, [0, 20])).toBe('L')
    expect(swipe(0, 1, [-20, 0])).toBe('U')
    expect(swipe(0, -1, [20, 0])).toBe('D')
    expect(swipe(0, 0, [0, 20])).toBe('M')
  })
})
