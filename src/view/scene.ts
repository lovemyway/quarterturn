/**
 * The 3D cube. One WebGL canvas for the whole app: screens borrow it, so moving between
 * them never waits for a new context. It only draws when something moves.
 */
import {
  AmbientLight, CircleGeometry, Color, DirectionalLight, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  PerspectiveCamera, Quaternion, Scene, ShapeGeometry, Shape, SRGBColorSpace, Vector3, WebGLRenderer,
  type BufferGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { amount, base, FACES, solved, STICKERS, turn, TURNS, write, type Cube, type Face, type Move } from '../cube/moves'
import { around, circle, ribbon } from './ribbon'
import { cornerFor, facing, frontSeen, sideFor, STEEP, unwind, type Away, type View } from './sight'
import { grip, named, pull, type Grip } from './swipe'

/** Real colours of the cube, by its own faces */
export const PAINT: Record<Face, string> = {
  U: '#ffffff', R: '#e0202b', F: '#12a84f', D: '#ffd60a', L: '#ff7a00', B: '#1464e6',
}
const BODY = '#17101f'
const DIM = '#868ca0'

const REST = { yaw: 0.56, pitch: 0.5 }
/** For fingers the top and the right side have to be bigger. Seen like this the back layers get half as much room again. */
const REACH_IN = { yaw: 0.7, pitch: 0.62 }
const BELOW = { yaw: 0.56, pitch: -0.62 }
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
  box: Mesh<BufferGeometry, MeshLambertMaterial>
}

/** What to do next, shown by the cube itself: the layer gives a push the right way, everything else steps back */
interface Cue {
  move: Move
  back: boolean
  axis: 0 | 1 | 2
  layers: readonly number[]
  /** Angle of the real turn around the axis, in quarter turns */
  quarters: -2 | -1 | 1
  /** When it came up; 0 while earlier turns are still on their way */
  since: number
  /** Which side the arrow lies on, and whether it is a round one on the front itself */
  at: number
  flat: boolean
  /** Round arrows are flat, so their colour has to be on the side that is seen */
  behind: boolean
}

export interface Look {
  arrow: string
  /** The arrow for taking a wrong turn back */
  back: string
  edge: string
  /** What the body of the resting part fades towards, and what its stickers do */
  veil: string
  mist: string
}

/** Without a real cube the picture takes its place: fingers turn its layers */
export interface Touch {
  turn(move: Move): void
  /** The whole cube was turned around, so another side is the front now. Without this the front stays the front, wherever it is. */
  spin?(move: Move): void
  /** Slices in the middle may be turned as well */
  slices?: boolean
}

/** A layer that follows a finger, or is on its way back */
interface Held {
  axis: 0 | 1 | 2
  layer: -1 | 0 | 1
  perPixel: readonly [number, number]
  angle: number
  /** Where it was in the last moments: [time, angle] */
  trail: [number, number][]
  /** Let go: swings back */
  free: boolean
}

const QUARTER = Math.PI / 2

/** How far a push goes, in radians: once, or twice in a row. Any further and the arrow swings out of sight. */
const PUSH = [0.38, 0.22]
const FADE = { after: 90, over: 240, colour: 0.3, body: 0.66 }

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

/** 0 → 1 (→ 2 for a half turn) → 0, over and over */
function push(t: number, beats: number): number {
  const [rest, go, hold, back] = [340, 600, 340, 480]
  const at = t % (rest + beats * (go + hold) + back + rest)
  let from = rest
  for (let i = 0; i < beats; i++, from += go + hold) {
    if (at < from) return i
    if (at < from + go) return i + ease((at - from) / go)
  }
  return at < from ? beats : beats * (1 - ease(Math.min(1, (at - from) / back)))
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
  /** The same colours for the part of the cube that rests */
  private readonly faint: Record<string, MeshLambertMaterial>
  private readonly arrow = new Group()
  private readonly arrowPaint = new MeshBasicMaterial({ color: '#6a32c9' })
  private readonly backPaint = new MeshBasicMaterial({ color: '#b81f2b' })
  private readonly edgePaint = new MeshBasicMaterial({ color: '#ffffff' })
  private readonly veil = new Color('#1c2540')
  private readonly mist = new Color('#ffffff')
  private cue: Cue | null = null
  /** Where the push has brought the layer, in radians */
  private pushed = 0

  private cube: Cube = solved()
  /** Colour of each home face, seen in the current hold */
  private scheme: readonly Face[] = FACES
  private dim = new Set<number>()
  private marks = new Set<number>()

  private queue: Queued[] = []
  private started = 0
  private frame = 0
  private look: View = { ...REST }
  /** The view that was chosen by hand. It stays until it is reset, the screen changes or the bottom has to be shown. */
  private chosen: View | null = null
  private place = ''
  /** Told when the view is another than the usual one, and when it is back */
  private tell: ((away: Away) => void) | null = null
  private drag: { id: number; x: number; y: number; yaw: number; pitch: number; moved: boolean } | null = null
  private orientation: Quaternion | null = null
  private hands: Touch | null = null
  private forHands = false
  private under = false
  private finger: { id: number; x: number; y: number; at: number; grip: Grip } | null = null
  private held: Held | null = null
  private readonly observer: ResizeObserver
  private last = 0

  constructor() {
    this.renderer = new WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.renderer.outputColorSpace = SRGBColorSpace
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.canvas.setAttribute('role', 'img')
    this.canvas.setAttribute('aria-label', 'Cube')

    const flat = (color: string) => new MeshLambertMaterial({ color })
    const paints = () => ({ ...Object.fromEntries(FACES.map((f) => [f, flat(PAINT[f])])), dim: flat(DIM), body: flat(BODY) })
    this.paint = paints()
    this.faint = paints()

    this.scene.add(new AmbientLight('#ffffff', 2.5))
    const sun = new DirectionalLight('#ffffff', 1.1)
    sun.position.set(2, 7, 5)
    this.scene.add(sun, this.rig)
    this.rig.add(this.body)

    const box = new RoundedBoxGeometry(0.985, 0.985, 0.985, 3, 0.11)
    const byPlace = new Map<string, Group>()
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      if (!x && !y && !z) continue
      const group = new Group()
      const block = new Mesh(box, this.paint.body)
      group.add(block)
      group.position.set(x, y, z)
      this.body.add(group)
      this.cubies.push({ group, home: new Vector3(x, y, z), box: block })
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
    // The next task on the same screen is no reason to look at the cube another way
    if (this.place !== location.hash) this.chosen = null
    this.place = location.hash
    this.look = { ...this.view }
    this.resize()
  }

  unmount(host: HTMLElement) {
    this.below = false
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
    this.forHands = this.hands !== null
    const reach = this.forHands ? 2.65 : 2.8
    const half = Math.tan((this.camera.fov * Math.PI) / 360)
    const distance = reach / half / Math.min(1, this.camera.aspect)
    this.camera.position.set(0, 0, distance)
    this.camera.far = distance + 10
    this.camera.updateProjectionMatrix()
    this.draw()
  }

  // -------------------------------------------------------------- what to show

  /** Who takes the turns that fingers make. Null when nobody does. */
  get touch(): Touch | null {
    return this.hands
  }

  set touch(touch: Touch | null) {
    this.hands = touch
    this.wake()
  }

  /** Look at the bottom for a while */
  set below(below: boolean) {
    if (below !== this.under) this.choose(null)
    this.under = below
    this.wake()
  }

  /** Who wants to know whether the view is another than the usual one */
  set onAway(tell: ((away: Away) => void) | null) {
    this.tell = tell
    tell?.(this.away)
  }

  private get away(): Away {
    return !this.chosen ? 'no' : facing(this.chosen.yaw).quarters === 0 ? 'yes' : 'front'
  }

  private choose(view: View | null) {
    const was = this.away
    this.chosen = view
    if (was !== this.away) this.tell?.(this.away)
  }

  /** Back to the usual view */
  straighten() {
    this.look.yaw = unwind(this.look.yaw, this.rest.yaw)
    this.choose(null)
    this.wake()
  }

  /** Look at the side to the right (1) or to the left (-1) */
  around(way: 1 | -1) {
    if (this.drag) return
    if (this.hands?.spin) {
      // The view stays, the cube turns
      this.finish()
      this.look.yaw -= way * QUARTER
      this.spun(way)
    } else {
      const { yaw, pitch } = this.view
      this.keep({ yaw: yaw + way * QUARTER, pitch })
    }
    this.wake()
  }

  /** What was turned by looking is now turned for real. The picture stays as it is. */
  private spun(quarters: number) {
    const n = ((quarters % 4) + 4) % 4
    if (n === 0) return
    const move = write('y', n)
    this.cube = turn(this.cube, move)
    this.repaint()
    this.hands?.spin?.(move)
  }

  /** Stay with this view. One that is almost the usual one becomes the usual one. */
  private keep({ yaw, pitch }: View) {
    const { rest } = this
    const near = unwind(yaw, rest.yaw)
    this.look.yaw += near - yaw
    this.choose(Math.abs(near - rest.yaw) + Math.abs(pitch - rest.pitch) < 0.1 ? null : { yaw: near, pitch })
  }

  private get view(): View {
    return this.chosen ?? this.rest
  }

  private get rest(): View {
    return this.under ? BELOW : this.hands ? REACH_IN : REST
  }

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

  /** Show turns that are still waiting right away */
  private finish() {
    while (this.queue.length > 0) {
      const { move, done } = this.queue.shift()!
      this.cube = turn(this.cube, move)
      done?.()
    }
    this.started = 0
    this.settle()
    this.repaint()
  }

  /** Drop turns that are still waiting */
  clear() {
    const waiting = this.queue
    this.queue = []
    this.started = 0
    this.held = null
    this.settle()
    if (this.cue) this.cue.since = 0
    waiting.forEach((q) => q.done?.())
  }

  /** All layers straight */
  private settle() {
    this.pushed = 0
    for (const { group, home } of this.cubies) {
      group.position.copy(home)
      group.quaternion.identity()
    }
  }

  private bend(axis: 0 | 1 | 2, layers: readonly number[], angle: number) {
    const q = new Quaternion().setFromAxisAngle(AXES[axis], angle)
    for (const { group, home } of this.cubies) {
      if (!layers.includes(home.getComponent(axis))) continue
      group.quaternion.copy(q)
      group.position.copy(home).applyQuaternion(q)
    }
    return q
  }

  orient(q: Quaternion | null) {
    this.orientation = q
    this.wake()
  }

  dress({ arrow, back, edge, veil, mist }: Look) {
    this.arrowPaint.color.set(arrow)
    this.backPaint.color.set(back)
    this.edgePaint.color.set(edge)
    this.veil.set(veil)
    this.mist.set(mist)
    this.wake()
  }

  /** Point at the turn that comes next, or at the one that has to be taken `back` */
  hint(move: Move | null, back = false) {
    if (move === (this.cue?.move ?? null) && back === (this.cue?.back ?? back)) return
    this.strip()
    this.arrow.visible = false
    if (this.queue.length === 0) this.settle()
    this.cue = null
    if (move) {
      const { axis, layers, sign } = TURNS[base(move)]
      const n = amount(move)
      // Clockwise from the positive end runs against the angle
      this.cue = { move, back, axis, layers, quarters: n === 2 ? (-2 * sign) as -2 : n === 3 ? sign : (-sign as -1), since: 0, at: -1, flat: false, behind: false }
      this.lay(this.cue)
    }
    this.repaint()
    this.wake()
  }

  private strip() {
    this.arrow.traverse((part) => part instanceof Mesh && part.geometry.dispose())
    this.arrow.clear()
  }

  /** The arrow has to be seen, whichever way the cube is looked at */
  private lay(cue: Cue) {
    const eye = new Vector3(0, 0, 1).applyQuaternion(this.turned().invert())
    const flat = cue.axis === 2 && cue.layers.includes(1) && frontSeen(eye, cue.flat)
    const was = Math.max(0, cue.at)
    const at = cue.axis === 2 ? (flat ? 0 : cornerFor(eye, was)) : sideFor(eye, cue.axis, was)
    const behind = cue.axis === 2 && eye.z < 0
    if (at === cue.at && flat === cue.flat && behind === cue.behind) return
    Object.assign(cue, { at, flat, behind })
    this.strip()
    this.arrow.add(this.buildArrow(cue))
  }

  /**
   * The head always lies on a side that faces the viewer. For layers around the sides and
   * the top that is the front, if it can be seen. For the front it is the front itself, in a
   * circle, and for the layers behind it a circle that stands out over two other sides.
   */
  private buildArrow({ axis, layers, quarters, back, at, flat: front, behind }: Cue): Group {
    const wide = layers.length
    const heads = Math.abs(quarters)
    const forward = quarters > 0
    const size = { shaft: [0.15, 0.22, 0.26][wide - 1], head: [0.42, 0.6, 0.7][wide - 1], heads }
    const middle = layers.reduce((a, b) => a + b, 0) / wide

    let path = around
    let ends: [number, number]
    if (axis === 0) ends = [0.12, 2.88]
    else if (axis === 1) ends = [-2.88, -0.12]
    else {
      const radius = front ? 0.98 : 2.28
      path = circle(radius, front ? 1.5 : middle)
      ends = (front ? [-0.18, 1.18] : [-0.08, 0.63]).map((part) => part * Math.PI * radius) as [number, number]
      Object.assign(size, front ? { shaft: 0.14, head: 0.38 } : { shaft: 0.13, head: 0.33 })
    }
    const [from, to] = forward ? ends : [ends[1], ends[0]]

    const holder = new Group()
    const [edge, fill] = behind ? [0.055, 0.035] : [0.035, 0.055]
    holder.add(new Mesh(ribbon(path, { ...size, from, to, grow: 0.075, lift: edge }), this.edgePaint))
    holder.add(new Mesh(ribbon(path, { ...size, from, to, grow: 0, lift: fill }), back ? this.backPaint : this.arrowPaint))
    // Paths are made for the z axis: x → next axis, y → the one after, z → this axis
    if (axis === 0) holder.quaternion.setFromAxisAngle(new Vector3(1, 1, 1).normalize(), (2 * Math.PI) / 3)
    if (axis === 1) holder.quaternion.setFromAxisAngle(new Vector3(1, 1, 1).normalize(), (4 * Math.PI) / 3)
    holder.quaternion.multiply(new Quaternion().setFromAxisAngle(AXES[2], at * QUARTER))
    if (axis !== 2) holder.position.copy(AXES[axis]).multiplyScalar(middle)
    return holder
  }

  private repaint() {
    const { cue } = this
    const rests = (place: number) => cue !== null && cue.since > 0 && !cue.layers.includes(place)
    this.cube.forEach((id, i) => {
      const colour = this.dim.has(id) ? 'dim' : this.scheme[Math.floor(id / 9)]
      this.stickers[i].material = (rests(STICKERS[i].pos[cue?.axis ?? 0]) ? this.faint : this.paint)[colour]
      this.dots[i].visible = this.marks.has(id)
    })
    for (const { box, home } of this.cubies) box.material = (rests(home.getComponent(cue?.axis ?? 0)) ? this.faint : this.paint).body
  }

  private fade(k: number) {
    // The black between the stickers fades most: colours have to stay recognisable
    for (const key in this.faint) this.faint[key].color.copy(this.paint[key].color).lerp(key === 'body' ? this.veil : this.mist, k * (key === 'body' ? FADE.body : FADE.colour))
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

    // One pair of hands may have taken over from another in the meantime. Only the difference matters.
    if (this.forHands !== (this.hands !== null)) this.resize()
    if (!this.drag) {
      const k = 1 - Math.exp(-dt / 110)
      const { view } = this
      const dy = view.yaw - this.look.yaw
      const dp = view.pitch - this.look.pitch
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
    if (this.held && this.queue.length === 0) busy = this.follow(this.held, dt) || busy
    else if (this.cue && this.queue.length === 0 && this.canvas.isConnected) busy = this.point(this.cue, now) || busy
    this.draw()
    if (busy || this.queue.length > 0) this.wake()
    else this.last = 0
  }

  /** The layer goes where the finger is, or back when that let go. Whether it is still moving. */
  private follow(held: Held, dt: number): boolean {
    if (held.free) held.angle *= Math.exp(-dt / 55)
    const q = this.bend(held.axis, [held.layer], held.angle)
    this.pushed = 0
    // The arrow lies on its layer and goes with it
    const { cue } = this
    if (cue) this.arrow.quaternion.copy(cue.axis === held.axis && cue.layers.join() === String(held.layer) ? q : IDENTITY)
    if (held.free && Math.abs(held.angle) < 0.01) {
      this.held = null
      this.settle()
      if (cue) cue.since = 0
      return true
    }
    return held.free
  }

  /** One moment of the cue. Whether it is still moving. */
  private point(cue: Cue, now: number): boolean {
    const calm = still()
    if (!cue.since) {
      cue.since = now
      this.arrow.visible = true
      this.repaint()
    }
    const t = calm ? 1e6 : now - cue.since
    this.fade(ease(Math.min(1, Math.max(0, (t - FADE.after) / FADE.over))))
    const beats = Math.abs(cue.quarters)
    // A slice has neighbours on both sides that soon cover its arrow
    const room = cue.layers.join() === '0' ? 0.55 : 1
    this.pushed = calm ? 0 : Math.sign(cue.quarters) * PUSH[beats - 1] * room * push(t, beats)
    this.arrow.quaternion.copy(this.bend(cue.axis, cue.layers, this.pushed))
    return !calm
  }

  private advance(now: number): boolean {
    const job = this.queue[0]
    if (!job) return false
    const { axis, layers, sign } = TURNS[base(job.move)]
    if (!this.started) {
      this.started = now
      // Go on from where a finger or the push has brought this layer; any other layer snaps back
      const by = this.held && this.held.axis === axis && layers.join() === String(this.held.layer) ? this.held.angle : null
      const same = this.cue?.axis === axis && this.cue.layers.join() === layers.join()
      const from = by ?? (same ? this.pushed : 0)
      // A finger has done most of it
      if (by !== null) job.ms = Math.min(job.ms, 160)
      this.held = null
      this.settle()
      this.pushed = from
      this.arrow.visible = false
      if (this.cue) this.cue.since = 0
      this.repaint()
    }
    // When turns pile up, catch up instead of falling behind
    const waiting = this.queue.length - 1
    const ms = waiting ? Math.min(job.ms, 170) / Math.max(1, waiting) : job.ms
    const t = Math.min(1, (now - this.started) / Math.max(1, ms))
    const quarters = amount(job.move) === 3 ? -1 : amount(job.move)
    const target = (-sign * quarters * Math.PI) / 2
    this.bend(axis, layers, this.pushed + (target - this.pushed) * ease(t))
    if (t < 1) return true
    this.queue.shift()
    this.started = 0
    this.settle()
    this.cube = turn(this.cube, job.move)
    this.repaint()
    job.done?.()
    return true
  }

  /** How the cube stands in the picture */
  private turned(): Quaternion {
    this.rig.rotation.set(this.look.pitch, -this.look.yaw, 0, 'XYZ')
    return this.rig.quaternion.clone().multiply(this.body.quaternion)
  }

  private draw() {
    this.rig.rotation.set(this.look.pitch, -this.look.yaw, 0, 'XYZ')
    if (this.cue) this.lay(this.cue)
    this.renderer.render(this.scene, this.camera)
  }

  // -------------------------------------------------------------- fingers

  /** Where on the cube a pointer is. Null beside it. */
  private gripAt(e: PointerEvent): Grip | null {
    const { left, top, width, height } = this.canvas.getBoundingClientRect()
    if (!width || !height) return null
    this.rig.rotation.set(this.look.pitch, -this.look.yaw, 0, 'XYZ')
    this.scene.updateMatrixWorld(true)
    this.camera.updateMatrixWorld()
    const sight = new Vector3(((e.clientX - left) / width) * 2 - 1, 1 - ((e.clientY - top) / height) * 2, 0.5).unproject(this.camera)
    const eye = this.body.worldToLocal(this.camera.position.clone())
    return grip(eye, this.body.worldToLocal(sight).sub(eye).normalize())
  }

  private readonly onScreen = (p: Vector3): readonly [number, number] => {
    const { x, y } = this.body.localToWorld(p.clone()).project(this.camera)
    return [(x * this.canvas.clientWidth) / 2, (-y * this.canvas.clientHeight) / 2]
  }

  private readonly grab = (e: PointerEvent) => {
    if (this.drag || (this.finger && this.finger.id === e.pointerId)) return
    // Two fingers mean the whole cube, wherever they are
    const second = this.finger !== null
    if (second) {
      this.finger = null
      if (this.held) this.held.free = true
    }
    try {
      this.canvas.setPointerCapture(e.pointerId)
    } catch {
      /* works without, as long as the finger stays on the picture */
    }
    if (this.touch && !second) {
      this.finish()
      const at = this.gripAt(e)
      if (at) {
        this.finger = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, grip: at }
        return
      }
    }
    this.take(e.pointerId, e.clientX, e.clientY)
  }

  /** This finger turns the whole cube from now on. x and y are where it started. */
  take(id: number, x: number, y: number) {
    this.finger = null
    this.drag = { id, x, y, ...this.look, moved: false }
    try {
      this.canvas.setPointerCapture(id)
    } catch {
      /* as above */
    }
  }

  private readonly pull = (e: PointerEvent): void => {
    if (this.finger) return this.swipe(e)
    if (this.drag?.id !== e.pointerId) return
    const { clientWidth, clientHeight } = this.canvas
    const [dx, dy] = [e.clientX - this.drag.x, e.clientY - this.drag.y]
    if (!this.drag.moved && Math.hypot(dx, dy) < 5) return
    this.drag.moved = true
    // The cube goes with the finger, like a ball would
    const size = Math.max(160, Math.min(clientWidth, clientHeight))
    this.look.yaw = this.drag.yaw - (dx / size) * 3.8
    this.look.pitch = Math.max(-STEEP, Math.min(STEEP, this.drag.pitch + (dy / size) * 3.8))
    this.wake()
  }

  private swipe(e: PointerEvent): void {
    const finger = this.finger!
    if (e.pointerId !== finger.id) return
    const by = [e.clientX - finger.x, e.clientY - finger.y] as const
    let { held } = this
    if (!held || held.free) {
      if (Math.hypot(...by) < 7) return
      const pulled = pull(finger.grip, by, this.onScreen)
      if (finger.grip.near && pulled.axis !== 2) {
        // Beside the cube, and not along its back layer: that is about the whole cube
        this.take(finger.id, finger.x, finger.y)
        return this.pull(e)
      }
      this.settle()
      held = this.held = { ...pulled, angle: 0, trail: [[finger.at, 0]], free: false }
    }
    const raw = by[0] * held.perPixel[0] + by[1] * held.perPixel[1]
    // A layer that may not turn gives a little, so that it does not seem broken
    const most = held.layer === 0 && !this.touch?.slices ? 0.12 : QUARTER
    const angle = most === QUARTER ? Math.max(-most, Math.min(most, raw)) : most * Math.tanh(raw / 0.6)
    held.angle = angle
    held.trail = [...held.trail.filter(([t]) => e.timeStamp - t < 110), [e.timeStamp, angle]]
    this.wake()
  }

  private readonly release = (e: PointerEvent) => {
    const { finger, held, drag } = this
    if (finger) {
      if (e.pointerId !== finger.id) return
      this.finger = null
      if (!held) return
      const may = held.layer !== 0 || this.touch?.slices
      // Far enough, or a quick flick in the same direction
      const [first] = held.trail.filter(([t]) => e.timeStamp - t < 110)
      // Touches can arrive in bunches, so no shorter time than this is trusted
      const speed = first ? ((held.angle - first[1]) / Math.max(40, e.timeStamp - first[0])) * Math.sign(held.angle) : 0
      const goes = e.type === 'pointerup' && may && (Math.abs(held.angle) > 0.35 || (speed > 0.0012 && Math.abs(held.angle) > 0.1))
      if (goes) this.touch?.turn(named(held.axis, held.layer, held.angle > 0))
      // Nobody took the turn
      if (this.queue.length === 0) held.free = true
      return this.wake()
    }
    if (drag?.id !== e.pointerId) return
    this.drag = null
    if (drag.moved) {
      if (this.hands?.spin) {
        const { quarters, yaw } = facing(this.look.yaw)
        this.look.yaw = yaw
        this.spun(quarters)
      }
      this.keep(this.look)
    }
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
