import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Quaternion } from 'three'
import { cubeScene } from './scene'
import type { Away } from './sight'
import { toScene } from './tilt'
import { YELLOW_UP } from '../cube/hold'
import { onGyro, useLink } from '../bluetooth/link'
import { useProgress } from '../store/progress'

/** Space for the shared 3D cube. Drag to look around. The view stays the way it is left. */
export function CubeView({ gyro = false }: { gyro?: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const wanted = useProgress((s) => s.settings.gyro)
  const colours = useProgress((s) => s.settings.colours)
  const linked = useLink((s) => s.status === 'on')
  const [away, setAway] = useState<Away>('no')

  useEffect(() => {
    const scene = cubeScene()
    const el = host.current
    if (!scene || !el) return
    scene.colours(YELLOW_UP)
    scene.mount(el)
    scene.onAway = setAway
    return () => {
      scene.onAway = null
      scene.unmount(el)
    }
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
      {cubeScene() && (
        <>
          <Side way={-1} />
          <Side way={1} />
          {/* The words next to the picture are about the front, so it should be easy to get back to */}
          {away !== 'no' && (
            <button type="button" className="straight" data-far={away === 'front' || undefined} onClick={() => cubeScene()?.straighten()}>
              {away === 'front' ? 'To the front' : 'Reset view'}
            </button>
          )}
        </>
      )}
      {!cubeScene() && <p>This browser cannot draw the 3D cube. Turn on hardware acceleration in its settings, or use another browser.</p>}
    </div>
  )
}

/** One tap for the next side. These corners are also where a thumb starts to drag, so that works from here too. */
function Side({ way }: { way: 1 | -1 }) {
  const from = useRef<{ x: number; y: number } | null>(null)
  const dragged = useRef(false)
  return (
    <button type="button" className="side" data-way={way} aria-label={way === 1 ? 'See the right side' : 'See the left side'}
      onPointerDown={(e) => {
        from.current = { x: e.clientX, y: e.clientY }
        dragged.current = false
      }}
      onPointerMove={(e) => {
        const start = from.current
        if (!start || Math.hypot(e.clientX - start.x, e.clientY - start.y) < 8) return
        from.current = null
        dragged.current = true
        cubeScene()?.take(e.pointerId, start.x, start.y)
      }}
      onPointerUp={() => (from.current = null)}
      onPointerCancel={() => (from.current = null)}
      onClick={(e) => {
        // A drag that ends here is not a tap. Keys have no detail.
        if (dragged.current && e.detail > 0) return
        cubeScene()?.around(way)
      }}>
      {way === 1 ? <ChevronRight aria-hidden /> : <ChevronLeft aria-hidden />}
    </button>
  )
}

/** The way the cube is held now is "yellow up, green in front" */
export const alignGyro = () => dispatchEvent(new Event('quarterturn:align'))
