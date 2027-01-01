/** Two photos of a cube that is not connected, and then its next move. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { ALL_HOLDS, stickerIds, YELLOW_UP } from '../cube/hold'
import { FACES, isSolved, solved, type Cube } from '../cube/moves'
import { useLink } from '../bluetooth/link'
import { expected, UNSURE, type Picture } from '../photo/find'
import { middles, onSide, outlineOf, SIDES, type Outline, type Point } from '../photo/outline'
import { assemble, coloursOf, type Problem } from '../photo/pieces'
import { centres, read, sample, type Seen } from '../photo/read'
import { go, leave } from '../route'
import { locate } from '../store/finder'
import { live } from '../store/live'
import { ui } from '../store/ui'
import { cubeScene, PAINT } from '../view/scene'
import { Session } from '../view/ui'

const NAMES = ['white', 'red', 'green', 'yellow', 'orange', 'blue']
const list = (names: string[]) => names.join(', ').replace(/, ([^,]*)$/, ' and $1')

interface Shot {
  picture: Picture
  url: string
  outline: Outline
  /** Found by itself, and well */
  clear: boolean
  seen: Seen[]
}

/** So clear that nobody has to confirm it */
const CERTAIN = 0.85
/** Longest side of a photo. More does not make the colours any clearer. */
const LONGEST = 960

export function Photo() {
  const linked = useLink((s) => s.status === 'on')
  const [shots, setShots] = useState<Shot[]>([])
  const [now, setNow] = useState<Shot | null>(null)
  const [still, setStill] = useState<string | null>(null)
  const [trouble, setTrouble] = useState('')
  const [cube, setCube] = useState<{ cube: Cube; doubts: number[]; vague: boolean } | null>(null)
  const round = useRef(0)
  const camera = useCamera(!linked && !cube)

  const again = useCallback((all: boolean, why = '') => {
    round.current++
    setNow(null)
    setStill(null)
    setCube(null)
    setTrouble(why)
    if (all) setShots([])
  }, [])

  const take = useCallback(async (canvas: HTMLCanvasElement, guided: boolean) => {
    const mine = ++round.current
    const url = canvas.toDataURL('image/jpeg', 0.85)
    const picture = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
    setTrouble('')
    setStill(url)
    const { width, height, data } = picture
    const { outline: found, score } = await locate({ width, height, data }, guided)
    if (mine !== round.current) return
    // A cube in the middle is easier to drag into place than a wild guess
    const outline = score < UNSURE ? outlineOf(expected(width, height)) : found
    setNow({ picture, url, outline, clear: score >= CERTAIN, seen: sample(picture, outline) })
    if (score < UNSURE) setTrouble('lost')
  }, [])

  const accept = useCallback((shot: Shot) => {
    round.current++
    setNow(null)
    setStill(null)
    setTrouble('')
    if (shots.length === 0) return setShots([shot])
    const result = read(shots[0].seen, shot.seen)
    if ('problem' in result) return setTrouble(result.problem)
    setShots([shots[0], shot])
    setCube({ cube: result.reading.cube, doubts: result.reading.doubts, vague: result.reading.strain > 2 })
  }, [shots])

  // A clear one only has to be seen for a moment
  useEffect(() => {
    if (!now?.clear) return
    const timer = setTimeout(() => accept(now), 1400)
    return () => clearTimeout(timer)
  }, [now, accept])

  if (linked) {
    return (
      <Session title="Photo" back="solve">
        <div className="step">
          <h2>No photo needed</h2>
          <p>Your cube is connected, so the app knows every turn already.</p>
          <button type="button" className="primary" onClick={() => go('guided', true)}>Show my next move</button>
        </div>
      </Session>
    )
  }
  if (cube) return <Check {...cube} onAgain={() => again(true)} />
  if (now) {
    return (
      <Fit key={now.url} shot={now} lost={trouble === 'lost'} number={shots.length + 1}
        onChange={(outline) => setNow({ ...now, outline, clear: false, seen: sample(now.picture, outline) })} onYes={() => accept(now)} onAgain={() => again(false)} />
    )
  }
  if (still) {
    return (
      <Session title={`Photo ${shots.length + 1} of 2`} back="solve" picture={<div className="lens"><img src={still} alt="" /></div>}>
        <div className="step photo"><h2>Looking for the cube</h2><p role="status">This takes a second or two.</p></div>
      </Session>
    )
  }
  return <Aim key={shots.length} camera={camera} number={shots.length + 1} seen={shots[0]?.seen} trouble={trouble} onTake={take} onRestart={() => again(true)} />
}

// ------------------------------------------------------------------ taking them

/** A way to hold the cube that shows these three colours */
const holdOf = (colours: number[]) => ALL_HOLDS.find((h) => colours.every((c) => h.slice(0, 3).includes(FACES[c]))) ?? YELLOW_UP

function Aim({ camera, number, seen, trouble, onTake, onRestart }: {
  camera: MediaStream | 'asking' | 'off'
  number: number
  seen?: Seen[]
  trouble: string
  onTake(canvas: HTMLCanvasElement, guided: boolean): void
  onRestart(): void
}) {
  const video = useRef<HTMLVideoElement>(null)
  const [running, setRunning] = useState(false)
  const lens = useRef<HTMLDivElement>(null)
  const size = useSize(lens, camera)
  const hidden = useMemo(() => {
    const known = seen ? centres(seen) : []
    return seen ? [0, 1, 2, 3, 4, 5].filter((i) => !known.includes(i)) : []
  }, [seen])

  useEffect(() => {
    const v = video.current
    if (!v || typeof camera === 'string') return
    v.srcObject = camera
    void v.play().then(() => setRunning(true), () => {})
  }, [camera])

  // Without a camera in the page, the picture shows what to take a photo of
  useEffect(() => {
    if (camera !== 'off') return
    const scene = cubeScene()
    scene?.colours(seen ? holdOf(hidden) : YELLOW_UP)
    scene?.show(solved())
    scene?.focus()
    return () => scene?.colours(YELLOW_UP)
  }, [camera, seen, hidden])

  const shoot = () => {
    const v = video.current
    if (!v || !size || !v.videoWidth) return
    // What is on screen, not more: that is what the outline is about
    const scale = Math.max(size.width / v.videoWidth, size.height / v.videoHeight)
    const [w, h] = [size.width / scale, size.height / scale]
    const by = Math.min(1, LONGEST / Math.max(w, h))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(w * by)
    canvas.height = Math.round(h * by)
    canvas.getContext('2d')!.drawImage(v, (v.videoWidth - w) / 2, (v.videoHeight - h) / 2, w, h, 0, 0, canvas.width, canvas.height)
    onTake(canvas, true)
  }
  const open = async (file: File | undefined) => {
    if (!file) return
    const canvas = await drawn(file)
    if (canvas) onTake(canvas, false)
  }

  return (
    <Session title={`Photo ${number} of 2`} back="solve" picture={camera === 'off' ? undefined : (
      <div className="lens" ref={lens}>
        <video ref={video} playsInline muted autoPlay />
        {size && running && <Lines {...size} outline={outlineOf(expected(size.width, size.height))} guide />}
      </div>
    )}>
      <div className="step photo">
        <h2>{number === 1 ? 'Show three sides' : 'Now the other three'}</h2>
        {trouble === 'same' && <p role="alert" className="warn">That was the same corner again. Here the other three sides are needed.</p>}
        {trouble === 'torn' && <p role="alert" className="warn">That does not fit the first photo. Was a layer turned in between, or an outline next to the cube?</p>}
        <p>
          {number === 1
            ? 'Point one corner of the cube at the camera, so that you see three sides. Keep your fingers off the stickers.'
            : `Turn the whole cube over to the opposite corner, without turning a layer. Look for the ${list(hidden.map((c) => NAMES[c]))} centres.`}
          {camera !== 'off' && ' Fit it into the outline.'}
        </p>
        {camera === 'off' ? (
          <div className="foot">
            <File label="Take a photo" primary camera onFile={open} />
            <File label="Choose one" onFile={open} />
          </div>
        ) : (
          <div className="foot">
            <button type="button" className="primary" disabled={!running} onClick={shoot}>{running ? 'Take the photo' : 'Starting the camera…'}</button>
            <File label="Choose one" onFile={open} />
          </div>
        )}
        {trouble && <div className="foot quiet"><button type="button" onClick={onRestart}>Start with the first again</button></div>}
      </div>
    </Session>
  )
}

function File({ label, primary, camera, onFile }: { label: string; primary?: boolean; camera?: boolean; onFile(file: File | undefined): void }) {
  return (
    <label className={`file ${primary ? 'primary' : 'second'}`}>
      {label}
      <input type="file" accept="image/*" capture={camera ? 'environment' : undefined} onChange={(e) => {
        onFile(e.target.files?.[0])
        e.target.value = ''
      }} />
    </label>
  )
}

async function drawn(file: File): Promise<HTMLCanvasElement | null> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const by = Math.min(1, LONGEST / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * by))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * by))
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** The camera on the back, on for both photos. Off when there is none, or when it may not be used. */
function useCamera(wanted: boolean): MediaStream | 'asking' | 'off' {
  const [state, setState] = useState<MediaStream | 'asking' | 'off'>('asking')
  useEffect(() => {
    if (!wanted) return
    if (typeof navigator.mediaDevices?.getUserMedia !== 'function') return setState('off')
    let stream: MediaStream | null = null
    let gone = false
    const stop = () => stream?.getTracks().forEach((t) => t.stop())
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 960 } } })
        if (gone) stop()
        else setState(stream)
      } catch {
        if (!gone) setState('off')
      }
    })()
    return () => {
      gone = true
      stop()
      setState('asking')
    }
  }, [wanted])
  return state
}

function useSize(ref: RefObject<HTMLElement | null>, again: unknown) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight })
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [ref, again])
  return size
}

// ------------------------------------------------------------------ the outline

const path = (points: readonly Point[]) => points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('')

function Lines({ width, height, outline, guide = false, children }: { width: number; height: number; outline: Outline; guide?: boolean; children?: ReactNode }) {
  const around = `${path(outline.slice(1))}Z`
  const inside = [1, 3, 5].map((i) => path([outline[0], outline[i]])).join('')
  const grid = SIDES.map((_, side) => {
    const at = onSide(outline, side)
    return [1 / 3, 2 / 3].map((t) => path([at(t, 0), at(t, 1)]) + path([at(0, t), at(1, t)])).join('')
  }).join('')
  return (
    <svg viewBox={`0 0 ${width} ${height}`} data-guide={guide || undefined} aria-hidden>
      {[around + inside, grid].map((d, i) => <path key={i} d={d} className="under" data-thin={i || undefined} vectorEffect="non-scaling-stroke" />)}
      {[around + inside, grid].map((d, i) => <path key={i} d={d} data-thin={i || undefined} vectorEffect="non-scaling-stroke" />)}
      {children}
    </svg>
  )
}

const css = ([r, g, b]: readonly number[]) => `rgb(${[r, g, b].map((v) => Math.round(255 * (v <= 0.0031 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055))).join(' ')})`

function Fit({ shot, lost, number, onChange, onYes, onAgain }: {
  shot: Shot
  lost: boolean
  number: number
  onChange(outline: Outline): void
  onYes(): void
  onAgain(): void
}) {
  const { picture: { width, height }, outline, seen, url, clear } = shot
  const [moved, setMoved] = useState(false)
  const held = useRef<{ corner: number; from: Point; at: Point } | null>(null)
  const unit = Math.max(width, height) / 100

  const place = (e: PointerEvent<HTMLDivElement>): Point | null => {
    const svg = e.currentTarget.querySelector('svg')
    const m = svg?.getScreenCTM()?.inverse()
    return m ? { x: m.a * e.clientX + m.c * e.clientY + m.e, y: m.b * e.clientX + m.d * e.clientY + m.f } : null
  }
  // The nearest corner goes with the finger, which does not have to be on it and hide it
  const grab = (e: PointerEvent<HTMLDivElement>) => {
    const from = place(e)
    if (!from) return
    const far = outline.map((p) => Math.hypot(p.x - from.x, p.y - from.y))
    const corner = far.indexOf(Math.min(...far))
    held.current = { corner, from, at: outline[corner] }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const pull = (e: PointerEvent<HTMLDivElement>) => {
    const now = place(e)
    const h = held.current
    if (!now || !h) return
    setMoved(true)
    onChange(outline.map((p, i) => (i === h.corner ? { x: h.at.x + now.x - h.from.x, y: h.at.y + now.y - h.from.y } : p)))
  }
  const drop = () => (held.current = null)

  return (
    <Session title={`Photo ${number} of 2`} back="solve" picture={(
      <div className="lens" data-fit onPointerDown={grab} onPointerMove={pull} onPointerUp={drop} onPointerCancel={drop}>
        <img src={url} alt="" draggable={false} />
        <Lines width={width} height={height} outline={outline}>
          {middles(outline).map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={unit * 1.3} fill={css(seen[i].light)} />)}
          {!clear && outline.map((p, i) => <circle key={`c${i}`} className="corner" cx={p.x} cy={p.y} r={unit * 2} />)}
        </Lines>
      </div>
    )}>
      <div className="step photo">
        <h2>{clear ? 'Got it' : lost && !moved ? 'Where is the cube?' : 'Does the outline fit?'}</h2>
        <p role="status">
          {clear ? 'All 27 stickers can be read.'
            : lost && !moved ? 'I am not sure. Drag the seven points to the corners of the cube, or take the photo again.'
            : 'Every dot should be on its own sticker. Drag the points if they are off.'}
        </p>
        <div className="foot">
          <button type="button" className="primary" onClick={onYes}>It fits</button>
          <button type="button" className="second" onClick={onAgain}>Take it again</button>
        </div>
      </div>
    </Session>
  )
}

// ------------------------------------------------------------------ the result

/** Places of the unfolded cube, yellow on top and green in front: column and row of each side */
const NET = [[3, 0], [6, 3], [3, 3], [3, 6], [0, 3], [9, 3]]
const WHERE = stickerIds(YELLOW_UP)
/** Which side of the picture has which colour, when it is solved */
const SIDE_OF = NAMES.map((_, colour) => YELLOW_UP.indexOf(FACES[colour]))

function complaint(problem: Problem, colours: number[]): string {
  if (problem.kind === 'count') {
    const counts = NAMES.map((name, c) => ({ name, n: colours.filter((x) => x === c).length }))
    const say = (wrong: typeof counts) => list(wrong.map(({ name, n }) => `${n} ${name}`))
    return `Every colour has to be there nine times. Now there are ${say(counts.filter((c) => c.n > 9))}, but only ${say(counts.filter((c) => c.n < 9))}.`
  }
  if (problem.kind === 'piece') return 'The ringed pieces do not exist like that. Check their colours.'
  if (problem.kind === 'twist') return 'Like this it cannot be solved: one corner is twisted. If all colours are right, twist one corner of your cube by hand and correct it here.'
  return 'Like this it cannot be solved. Look for two stickers that were mixed up.'
}

function Check({ cube, doubts, vague, onAgain }: { cube: Cube; doubts: number[]; vague: boolean; onAgain(): void }) {
  const [colours, setColours] = useState(() => coloursOf(cube))
  const [picked, setPicked] = useState<number | null>(null)
  const [unsure, setUnsure] = useState(() => new Set(doubts.slice(0, 12)))
  const result = useMemo(() => assemble(colours), [colours])
  const problem = 'problem' in result ? result.problem : null
  const wrong = new Set(problem?.places)

  useEffect(() => {
    const scene = cubeScene()
    if (!scene) return
    const used = [0, 0, 0, 0, 0, 0]
    scene.colours(YELLOW_UP)
    scene.focus()
    // Also a cube that cannot exist can be drawn
    scene.show(Uint8Array.from(WHERE, (place) => {
      const side = SIDE_OF[colours[place]]
      return side * 9 + (used[side]++ % 9)
    }))
  }, [colours])

  const paint = (colour: number) => {
    if (picked === null) return
    setColours(colours.map((c, i) => (i === picked ? colour : c)))
    setUnsure(new Set([...unsure].filter((p) => p !== picked)))
    setPicked(null)
  }
  const start = () => {
    if (!('cube' in result)) return
    ui.setState({ own: true })
    live.jump(result.cube)
    go('guided', true)
  }
  const done = 'cube' in result && isSolved(result.cube)

  return (
    <Session title="Is this your cube?" back="solve" over={<p className="tally">Yellow on top, green in front</p>}>
      <div className="step photo-check">
        <div className="net" role="group" aria-label="All stickers">
          {NET.map(([col, row], side) => Array.from({ length: 9 }, (_, i) => {
            const place = WHERE[side * 9 + i]
            const at = { gridColumn: col + (i % 3) + 1, gridRow: row + Math.floor(i / 3) + 1, background: PAINT[FACES[colours[place]]] }
            return i === 4
              ? <i key={`${side}${i}`} style={at} />
              : (
                <button key={`${side}${i}`} type="button" style={at} aria-label={NAMES[colours[place]]} aria-pressed={picked === place}
                  data-ring={wrong.has(place) ? 'wrong' : unsure.has(place) ? 'unsure' : undefined} onClick={() => setPicked(picked === place ? null : place)} />
              )
          }))}
        </div>
        <div className="step">
        {picked !== null ? (
          <>
            <p>What colour is this one?</p>
            <div className="palette" role="group" aria-label="Colour">
              {NAMES.map((name, c) => <button key={name} type="button" aria-label={name} aria-pressed={colours[picked] === c} style={{ background: PAINT[FACES[c]] }} onClick={() => paint(c)} />)}
            </div>
          </>
        ) : (
          <>
            <p role="status">
              {problem ? complaint(problem, colours)
                : done ? 'It is solved already.'
                : vague ? 'The colours were hard to read. Compare carefully, or take the photos again in softer light.'
                : unsure.size ? 'Compare it with your cube. I was not sure about the ringed ones. Tap a square to change its colour.'
                : 'Compare it with your cube, and tap a square if its colour is wrong.'}
            </p>
            <div className="foot">
              <button type="button" className="primary" disabled={problem !== null} onClick={done ? () => leave('solve') : start}>{done ? 'Done' : 'Show my next move'}</button>
              <button type="button" className="second" onClick={onAgain}>Retake</button>
            </div>
          </>
        )}
        </div>
      </div>
    </Session>
  )
}
