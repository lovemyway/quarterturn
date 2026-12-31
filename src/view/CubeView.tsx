import { useEffect, useRef } from 'react'
import type { Quaternion } from 'three'
import { cubeScene } from './scene'
import { toScene } from './tilt'
import { YELLOW_UP } from '../cube/hold'
import { onGyro, useLink } from '../bluetooth/link'
import { useProgress } from '../store/progress'

/** Space for the shared 3D cube. Drag to look around; it swings back when you let go. */
export function CubeView({ gyro = false }: { gyro?: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const wanted = useProgress((s) => s.settings.gyro)
  const colours = useProgress((s) => s.settings.colours)
  const linked = useLink((s) => s.status === 'on')

  useEffect(() => {
    const scene = cubeScene()
    const el = host.current
    if (!scene || !el) return
    scene.colours(YELLOW_UP)
    scene.mount(el)
    return () => scene.unmount(el)
  }, [])

  useEffect(() => {
    const scene = cubeScene()
    if (!scene || !host.current) return
    const style = getComputedStyle(host.current)
    const colour = (name: string) => style.getPropertyValue(name).trim()
    scene.dress({ arrow: colour('--arrow'), back: colour('--arrow-back'), edge: colour('--arrow-edge'), veil: colour('--veil'), mist: colour('--mist') })
  }, [colours])

  useEffect(() => {
    const scene = cubeScene()
    if (!scene || !gyro || !wanted || !linked) return
    let zero: Quaternion | null = null
    const align = () => (zero = null)
    addEventListener('quarterturn:align', align)
    const stop = onGyro((tilt) => {
      const q = toScene(tilt)
      zero ??= q.clone().conjugate()
      scene.orient(q.premultiply(zero))
    })
    return () => {
      stop()
      removeEventListener('quarterturn:align', align)
      scene.orient(null)
    }
  }, [gyro, wanted, linked])

  return (
    <div className="cube" ref={host}>
      {!cubeScene() && <p>This browser cannot draw the 3D cube. Turn on hardware acceleration in its settings, or use another browser.</p>}
    </div>
  )
}

/** The way the cube is held now is "yellow up, green in front" */
export const alignGyro = () => dispatchEvent(new Event('quarterturn:align'))
