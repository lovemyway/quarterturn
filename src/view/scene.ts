/**
 * The 3D cube. One WebGL canvas for the whole app: screens borrow it, so moving between
 * them never waits for a new context. It only draws when something moves.
 */
import {
  AmbientLight, CircleGeometry, Color, ConeGeometry, DirectionalLight, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  PerspectiveCamera, Quaternion, Scene, ShapeGeometry, Shape, SRGBColorSpace, TorusGeometry, Vector3, WebGLRenderer,
  type BufferGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { amount, base, FACES, solved, STICKERS, turn, TURNS, type Cube, type Face, type Move } from '../cube/moves'

/** Real colours of the cube, by its own faces */
export const PAINT: Record<Face, string> = {
  U: '#ffffff', R: '#e0202b', F: '#12a84f', D: '#ffd60a', L: '#ff7a00', B: '#1464e6',
}
const BODY = '#17101f'
const DIM = '#8b83a1'

const REST = { yaw: 0.56, pitch: 0.5 }
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)

interface Queued {
  move: Move
  ms: number
  done?: () => void
}

interface Cubie {
  group: Group
  home: Vector3
}

function tile(size: number, radius: number): ShapeGeometry {
  const h = size / 2
  const s = new Shape()
  s.moveTo(-h + radius, -h)
  s.lineTo(h - radius, -h).quadraticCurveTo(h, -h, h, -h + radius)
  s.lineTo(h, h - radius).quadraticCurveTo(h, h, h - radius, h)
  s.lineTo(-h + radius, h).quadraticCurveTo(-h, h, -h, h - radius)
  s.lineTo(-h, -h + radius).quadraticCurveTo(-h, -h, -h + radius, -h)
  return new ShapeGeometry(s, 6)
}

const AXES = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)] as const

export class CubeScene {
  readonly canvas = document.createElement('canvas')
  private readonly renderer: WebGLRenderer
  private readonly scene = new Scene()
  private readonly camera = new PerspectiveCamera(26, 1, 1, 40)
  /** Drag offset, then gyroscope, then the cube */
  private readonly rig = new Group()
  private readonly body = new Group()
  private readonly cubies: Cubie[] = []
  private readonly stickers: Mesh<BufferGeometry, MeshLambertMaterial>[] = []
  private readonly dots: Mesh<BufferGeometry, MeshBasicMaterial>[] = []
  private readonly paint: Record<string, MeshLambertMaterial>
  private readonly arrow = new Group()
  private arrowMove: Move | null = null
  private readonly arrowPaint = new MeshBasicMaterial({ color: '#26123a' })

  private cube: Cube = solved()
  /** Colour of each home face, seen in the current hold */
  private scheme: readonly Face[] = FACES
  private dim = new Set<number>()
  private marks = new Set<number>()

  private queue: Queued[] = []
  private started = 0
  private frame = 0
  private look = { ...REST }
  private drag: { x: number; y: number; yaw: number; pitch: number } | null = null
  private orientation: Quaternion | null = null
  private readonly observer: ResizeObserver
  private last = 0

  constructor() {
    this.renderer = new WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.renderer.outputColorSpace = SRGBColorSpace
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.canvas.setAttribute('role', 'img')
    this.canvas.setAttribute('aria-label', 'Cube')

    const flat = (color: string) => new MeshLambertMaterial({ color })
    this.paint = { ...Object.fromEntries(FACES.map((f) => [f, flat(PAINT[f])])), dim: flat(DIM) }

    this.scene.add(new AmbientLight('#ffffff', 2.1))
    const sun = new DirectionalLight('#ffffff', 1.5)
    sun.position.set(2, 7, 5)
    this.scene.add(sun, this.rig)
    this.rig.add(this.body)

    const box = new RoundedBoxGeometry(0.985, 0.985, 0.985, 3, 0.11)
    const black = flat(BODY)
    const byPlace = new Map<string, Group>()
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      if (!x && !y && !z) continue
      const group = new Group()
      group.add(new Mesh(box, black))
      group.position.set(x, y, z)
      this.body.add(group)
      this.cubies.push({ group, home: new Vector3(x, y, z) })
      byPlace.set(`${[x, y, z]}`, group)
    }

    const face = tile(0.86, 0.15)
    const dot = new CircleGeometry(0.15, 24)
    const ink = new MeshBasicMaterial({ color: BODY })
    const forward = new Vector3(0, 0, 1)
    STICKERS.forEach(({ pos, normal }) => {
      const n = new Vector3(...normal)
      const place = (mesh: Mesh, lift: number) => {
        mesh.position.copy(n).multiplyScalar(lift)
        mesh.quaternion.setFromUnitVectors(forward, n)
        byPlace.get(`${pos}`)!.add(mesh)
      }
      const sticker = new Mesh(face, this.paint.U)
      place(sticker, 0.4965)
      this.stickers.push(sticker)
      const mark = new Mesh(dot, ink)
      place(mark, 0.5)
      mark.visible = false
      this.dots.push(mark)
    })

    this.body.add(this.arrow)
    this.arrow.visible = false

    this.observer = new ResizeObserver(() => this.resize())
    this.canvas.addEventListener('pointerdown', this.grab)
    this.canvas.addEventListener('pointermove', this.pull)
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) this.canvas.addEventListener(end, this.release)
    this.repaint()
  }

  // -------------------------------------------------------------- mounting

  mount(host: HTMLElement) {
    host.append(this.canvas)
    this.observer.observe(host)
    this.orientation = null
    this.body.quaternion.identity()
    this.look = { ...REST }
    this.resize()
  }

  unmount(host: HTMLElement) {
    this.observer.unobserve(host)
    if (this.canvas.parentElement === host) this.canvas.remove()
    this.clear()
    this.hint(null)
    this.focus()
  }

  private resize() {
    const host = this.canvas.parentElement
    if (!host) return
    const { clientWidth: w, clientHeight: h } = host
    if (!w || !h) return
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    // Fit the cube, with room for the arrow, into the shorter side
    const reach = 2.75
    const half = Math.tan((this.camera.fov * Math.PI) / 360)
    const distance = reach / half / Math.min(1, this.camera.aspect)
    this.camera.position.set(0, 0, distance)
    this.camera.far = distance + 10
    this.camera.updateProjectionMatrix()
    this.draw()
  }

  // -------------------------------------------------------------- what to show

  get state(): Cube {
    return this.cube
  }

  show(cube: Cube) {
    this.clear()
    this.cube = cube
    this.repaint()
    this.wake()
  }

  colours(scheme: readonly Face[]) {
    this.scheme = scheme
    this.repaint()
    this.wake()
  }

  /** Grey out stickers, put a dot on others. Both by sticker id, so they travel with the pieces. */
  focus(dim: Iterable<number> = [], marks: Iterable<number> = []) {
    this.dim = new Set(dim)
    this.marks = new Set(marks)
    this.repaint()
    this.wake()
  }

  turn(move: Move, ms = 120): Promise<void> {
    return new Promise((done) => {
      this.queue.push({ move, ms: still() ? 1 : ms * (amount(move) === 2 ? 1.5 : 1), done })
      this.wake()
    })
  }

  /** Resolves once every waiting turn has been shown */
  idle(): Promise<void> {
    const last = this.queue.at(-1)
    if (!last) return Promise.resolve()
    return new Promise((resolve) => {
      const then = last.done
      last.done = () => (then?.(), resolve())
    })
  }

  /** Drop turns that are still waiting */
  clear() {
    const waiting = this.queue
    this.queue = []
    this.started = 0
    for (const { group, home } of this.cubies) {
      group.position.copy(home)
      group.quaternion.identity()
    }
    waiting.forEach((q) => q.done?.())
  }

  orient(q: Quaternion | null) {
    this.orientation = q
    this.wake()
  }

  ink(color: string) {
    this.arrowPaint.color = new Color(color)
    this.wake()
  }

  /** An arrow around the layer that turns next */
  hint(move: Move | null) {
    if (move === this.arrowMove) return
    this.arrowMove = move
    this.arrow.traverse((part) => part instanceof Mesh && part.geometry.dispose())
    this.arrow.clear()
    this.arrow.visible = move !== null
    if (move) this.arrow.add(this.buildArrow(move))
    this.wake()
  }

  private buildArrow(move: Move): Group {
    const { axis, layers, sign } = TURNS[base(move)]
    const n = amount(move)
    const clockwise = n === 3 ? -sign : sign
    const whole = layers.length === 3
    const radius = whole ? 2.55 : 2.2
    const along = layers.reduce((a, b) => a + b, 0) / layers.length
    // The middle of the arc faces the viewer
    const eye = new Vector3(0, 0, 1).applyAxisAngle(AXES[0], -REST.pitch).applyAxisAngle(AXES[1], REST.yaw)
    const [u, v] = [AXES[(axis + 1) % 3], AXES[(axis + 2) % 3]]
    const middle = Math.atan2(eye.dot(v), eye.dot(u))
    const half = n === 2 ? 1.05 : 0.62
    const holder = new Group()
    // Local frame: x → u, y → v, z → axis
    const q = new Quaternion()
    if (axis === 0) q.setFromAxisAngle(new Vector3(1, 1, 1).normalize(), (2 * Math.PI) / 3)
    if (axis === 1) q.setFromAxisAngle(new Vector3(1, 1, 1).normalize(), (4 * Math.PI) / 3)

    const arc = new Mesh(new TorusGeometry(radius, 0.075, 10, 48, half * 2), this.arrowPaint)
    arc.rotation.z = middle - half
    const heads = n === 2 ? [half, half - 0.32] : [half]
    // Clockwise from the positive end runs against the angle
    const direction = clockwise > 0 ? -1 : 1
    holder.add(arc)
    for (const at of heads) {
      const angle = middle + direction * at
      const cone = new Mesh(new ConeGeometry(0.24, 0.5, 20), this.arrowPaint)
      cone.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0)
      cone.rotation.z = angle + (direction > 0 ? 0 : Math.PI)
      holder.add(cone)
    }
    holder.quaternion.copy(q)
    holder.position.copy(AXES[axis]).multiplyScalar(along)
    const pivot = new Group()
    pivot.add(holder)
    pivot.userData = { axis, direction }
    return pivot
  }

  private repaint() {
    this.cube.forEach((id, i) => {
      const colour = this.scheme[Math.floor(id / 9)]
      this.stickers[i].material = this.dim.has(id) ? this.paint.dim : this.paint[colour]
      this.dots[i].visible = this.marks.has(id)
    })
  }

  // -------------------------------------------------------------- drawing

  private wake() {
    if (!this.frame) this.frame = requestAnimationFrame(this.tick)
  }

  private readonly tick = (now: number) => {
    this.frame = 0
    const dt = Math.min(50, now - (this.last || now))
    this.last = now
    let busy = this.advance(now)

    if (!this.drag) {
      const k = 1 - Math.exp(-dt / 110)
      const dy = REST.yaw - this.look.yaw
      const dp = REST.pitch - this.look.pitch
      if (Math.abs(dy) + Math.abs(dp) > 0.002) {
        this.look.yaw += dy * k
        this.look.pitch += dp * k
        busy = true
      }
    }
    const target = this.orientation ?? IDENTITY
    if (this.body.quaternion.angleTo(target) > 0.002) {
      this.body.quaternion.slerp(target, 1 - Math.exp(-dt / 45))
      busy = true
    }
    if (this.arrow.visible && this.canvas.isConnected && !still()) {
      const pivot = this.arrow.children[0]
      const { axis, direction } = pivot.userData as { axis: 0 | 1 | 2; direction: number }
      const t = (now % 1300) / 1300
      pivot.quaternion.setFromAxisAngle(AXES[axis], direction * (ease(Math.min(1, t * 1.5)) * 0.5 - 0.25))
      busy = true
    }
    this.draw()
    if (busy || this.queue.length > 0) this.wake()
    else this.last = 0
  }

  private advance(now: number): boolean {
    const job = this.queue[0]
    if (!job) return false
    if (!this.started) this.started = now
    // When turns pile up, catch up instead of falling behind
    const t = Math.min(1, (now - this.started) / Math.max(1, job.ms / Math.max(1, this.queue.length * 0.8)))
    const { axis, layers, sign } = TURNS[base(job.move)]
    const quarters = amount(job.move) === 3 ? -1 : amount(job.move)
    const q = new Quaternion().setFromAxisAngle(AXES[axis], (-sign * quarters * Math.PI * ease(t)) / 2)
    for (const { group, home } of this.cubies) {
      if (!layers.includes(home.getComponent(axis))) continue
      group.quaternion.copy(q)
      group.position.copy(home).applyQuaternion(q)
    }
    if (t < 1) return true
    this.queue.shift()
    this.started = 0
    for (const { group, home } of this.cubies) {
      group.position.copy(home)
      group.quaternion.identity()
    }
    this.cube = turn(this.cube, job.move)
    this.repaint()
    job.done?.()
    return true
  }

  private draw() {
    this.rig.rotation.set(this.look.pitch, -this.look.yaw, 0, 'XYZ')
    this.renderer.render(this.scene, this.camera)
  }

  // -------------------------------------------------------------- looking around

  private readonly grab = (e: PointerEvent) => {
    this.canvas.setPointerCapture(e.pointerId)
    this.drag = { x: e.clientX, y: e.clientY, yaw: this.look.yaw, pitch: this.look.pitch }
  }

  private readonly pull = (e: PointerEvent) => {
    if (!this.drag) return
    const size = Math.max(200, this.canvas.clientHeight)
    this.look.yaw = this.drag.yaw - ((e.clientX - this.drag.x) / size) * 3.6
    this.look.pitch = Math.max(-1.45, Math.min(1.45, this.drag.pitch + ((e.clientY - this.drag.y) / size) * 3.6))
    this.wake()
  }

  private readonly release = () => {
    this.drag = null
    this.wake()
  }
}

const IDENTITY = new Quaternion()

let shared: CubeScene | null | undefined
/** Null when this browser cannot draw 3D. The app stays usable with text and diagrams. */
export function cubeScene(): CubeScene | null {
  if (shared === undefined) {
    try {
      shared = new CubeScene()
    } catch {
      shared = null
    }
  }
  return shared
}
