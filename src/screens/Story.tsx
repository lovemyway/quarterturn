/** Moving pictures with a sentence or two: what a step is for and why its moves work. Nothing to do but watch. */
import { ArrowLeft, Pause, Play, RotateCcw, StepBack, StepForward } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apply, invert, isRotation, solved, type Cube, type Move } from '../cube/moves'
import { YELLOW_UP } from '../cube/hold'
import { storyOf, type Beat, type StoryId } from '../data/stories'
import { useLink } from '../bluetooth/link'
import { go, leave, onPath } from '../route'
import { live } from '../store/live'
import { progress, useProgress } from '../store/progress'
import { usePath } from '../view/onward'
import { cubeScene } from '../view/scene'
import { Strip } from '../view/Strip'
import { nextSpeed, reading, speedOf, tempoOf, wait } from '../view/tempo'
import { Session } from '../view/ui'
import { hush, tell } from '../voice'

interface Shot extends Beat {
  begin: Cube
  part: number
}

/** Which picture, how many of its moves have been made, and whether one is on its way (1) or being taken back (-1) */
interface Spot {
  at: number
  made: number
  going: 0 | 1 | -1
  /** Counts up whenever the picture has to be set up again */
  set: number
  /** The text has been read already */
  read: boolean
}

const NONE: Move[] = []
/** More than this is shown four at a time */
const LONG = 8

export function Story({ id }: { id: StoryId }) {
  const story = useMemo(() => storyOf(id), [id])
  /** All pictures in a row, each with the cube it begins with */
  const shots = useMemo(() => {
    let cube = solved()
    return story.cases.flatMap((c, part) => c.beats.map((beat): Shot => {
      const begin = beat.start ?? cube
      cube = apply(begin, beat.moves ?? [])
      return { ...beat, begin, part }
    }))
  }, [story])

  const [{ at, made, going, set, read }, setSpot] = useState<Spot>({ at: 0, made: 0, going: 0, set: 0, read: false })
  /** Goes on by itself. Whoever stops it, or takes the turns one by one, keeps it that way. */
  const [auto, setAuto] = useState(true)
  const job = useRef(0)
  const linked = useLink((s) => s.status === 'on')
  const { voice, tempo } = useProgress((s) => s.settings)
  const shot = shots[at]
  const last = at === shots.length - 1

  const { moves = NONE, frames, fast, parts } = shot
  const length = frames ? frames.length - 1 : moves.length
  /** Turning the whole cube around, just to look at it */
  const tour = moves.length > 0 && moves.every(isRotation)
  const over = made === length && going === 0
  /** The move that is being made, or comes next */
  const now = Math.min(going === 1 ? made - 1 : made, length - 1)
  const part = useMemo(() => {
    let from = 0
    for (const p of parts ?? []) {
      if (now < from + p.size) return { ...p, from }
      from += p.size
    }
    return null
  }, [parts, now])

  const place = useCallback((at: number, made = 0, read = false) => {
    job.current++
    setSpot((old) => ({ at, made, going: 0, set: old.set + 1, read }))
  }, [])
  const step = useCallback((way: 1 | -1, ms: number, stay = 0) => {
    const to = made + way
    if (to < 0 || to > length) return
    const mine = ++job.current
    const move = frames ? null : way === 1 ? moves[made] : invert([moves[to]])[0]
    setSpot((old) => ({ ...old, made: to, going: move ? way : 0, read: true }))
    if (!move) return
    void (async () => {
      await (cubeScene()?.turn(move, ms) ?? wait(ms))
      if (stay) await wait(stay)
      if (job.current === mine) setSpot((old) => ({ ...old, going: 0 }))
    })()
  }, [made, length, frames, moves])

  const [path] = useState(onPath)
  const { spot } = usePath()
  const end = useCallback(() => {
    progress.getState().finishLesson(id === 'plan' ? 'plan' : `story-${id}`)
    if (path && spot) go(spot.stop.route, true)
    else leave('learn')
  }, [id, path, spot])
  const next = useCallback(() => (last ? end() : place(at + 1)), [last, end, place, at])
  useEffect(() => {
    if (last) progress.getState().finishLesson(id === 'plan' ? 'plan' : `story-${id}`)
  }, [last, id])

  // The picture
  useEffect(() => {
    const scene = cubeScene()
    if (!scene) return
    scene.colours(YELLOW_UP)
    scene.show(apply(shot.begin, (shot.moves ?? NONE).slice(0, made)))
    scene.below = shot.below === true
    return () => {
      scene.hint(null)
      scene.clear()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- after that it follows by itself
  }, [shot, set])
  useEffect(() => () => {
    const scene = cubeScene()
    if (scene) scene.below = false
  }, [])
  useEffect(() => {
    cubeScene()?.focus(frames ? frames[made] : shot.dim, part?.mark.length ? part.mark : shot.mark)
  }, [shot, set, frames, frames && made, part])

  // What comes next is announced the same way as in a solve, so that it is known there
  useEffect(() => {
    if (going === 1) return
    const coming = going === 0 && !tour && (!fast || !auto) ? moves[made] : undefined
    cubeScene()?.hint(coming && !isRotation(coming) ? coming : null)
  }, [shot, set, made, going, tour, fast, auto, moves])

  // One turn after the other. Then it stays, so that the next picture goes on from there.
  useEffect(() => {
    if (!auto || going !== 0 || made >= length) return
    const [before, turning] = frames ? [3.4, 0]
      : tour ? [0.05, 1.5]
      : fast ? [made === part?.from ? 1.6 : 0.35, 1]
      : length > LONG ? [0.9, 0.85]
      : [1.4, 1]
    const pause = made > 0 ? before * tempo : read ? Math.max(1.4, before) * tempo : reading(shot.title + shot.text)
    // A piece that has arrived gets a moment before the next one
    const arrives = part !== null && made + 1 === part.from + part.size
    const timer = setTimeout(() => step(1, turning * tempo, arrives ? tempo : 0), pause)
    return () => clearTimeout(timer)
  }, [auto, going, made, length, frames, tour, fast, part, read, tempo, shot, set, step])

  useEffect(() => {
    tell(`${shot.title}. ${shot.text}`)
    return hush
  }, [shot, voice])
  useEffect(() => live.onCircle(next), [next])

  const byHand = (way: 1 | -1) => {
    setAuto(false)
    step(way, Math.min(tempo, 700))
  }
  const play = () => {
    if (over) {
      place(at, 0, true)
      setAuto(true)
    } else {
      if (!auto) setSpot((old) => ({ ...old, read: true }))
      setAuto(!auto)
    }
  }
  const window = length > LONG ? Math.max(0, Math.floor(now / 4)) * 4 : 0
  const spelled = length > LONG ? moves.slice(window, window + 4) : moves
  const chapters = story.cases
  return (
    <Session title={story.title} back="learn" talks
      parts={
        <ol className="stages" aria-label={`Picture ${at + 1} of ${shots.length}`}>
          {chapters.map((c, p) => {
            const from = shots.findIndex((s) => s.part === p)
            const share = Math.max(0, Math.min(1, (at + 1 - from) / c.beats.length))
            return <li key={c.name} data-now={p === shot.part || undefined} title={c.name} style={{ flexGrow: c.beats.length }}><i style={{ width: `${share * 100}%` }} /></li>
          })}
        </ol>
      }
      over={<p className="tally">{chapters[shot.part].name}</p>}>
      <div className="step story">
        <div className="telling">
          <h2>{shot.title}</h2>
          <p aria-live="polite">{shot.text}</p>
          {moves.length > 0 && !tour && (
            <div className="turns">
              <button type="button" aria-label="One move back" disabled={made === 0} onClick={() => byHand(-1)}><StepBack /></button>
              <div>
                {fast
                  ? part && <b>{part.name}</b>
                  : <Strip small parts={grouped(spelled)} at={(over ? made : now) - window} onPick={(i) => { setAuto(false); place(at, window + i, true) }} />}
                {(fast || length > LONG) && <small>{made === 0 ? `${length} turns` : `Turn ${made} of ${length}`}</small>}
              </div>
              <button type="button" aria-label="One move on" disabled={made >= length} onClick={() => byHand(1)}><StepForward /></button>
            </div>
          )}
        </div>
        <div className="foot">
          <button type="button" className="second square" aria-label="Previous picture" disabled={at === 0} onClick={() => place(at - 1)}><ArrowLeft /></button>
          <button type="button" className="second square" disabled={length < 1} aria-label={over ? 'Play again' : auto ? 'Pause' : 'Play'} onClick={play}>{over ? <RotateCcw /> : auto ? <Pause /> : <Play />}</button>
          <button type="button" className="second square" aria-label={`Speed ${speedOf(tempo)}`} onClick={() => progress.getState().set({ tempo: tempoOf(nextSpeed(tempo)) })}>{speedOf(tempo)}×</button>
          <button type="button" className="primary" onClick={next}>{!last ? 'Next' : path ? 'Go on' : 'Back'}</button>
        </div>
        {last && path ? (
          <div className="foot quiet">
            {spot && <span>Next: {spot.stop.title}</span>}
            <button type="button" onClick={() => leave('learn')}>To your path</button>
          </div>
        ) : (
          <div className="chips" role="group" aria-label="Go to">
            {chapters.map((c, p) => (
              <button key={c.name} type="button" ref={p === shot.part ? inView : undefined} aria-pressed={p === shot.part} onClick={() => place(shots.findIndex((s) => s.part === p))}>{c.name}</button>
            ))}
          </div>
        )}
        {linked && <small className="center">or turn any face a full circle to go on</small>}
      </div>
    </Session>
  )
}

/** Sideways only: the page itself must not jump */
const inView = (el: HTMLButtonElement | null) => {
  const row = el?.parentElement
  if (el && row) row.scrollTo({ left: el.offsetLeft - row.offsetLeft - (row.clientWidth - el.clientWidth) / 2, behavior: 'smooth' })
}

const grouped = (moves: Move[]) => Array.from({ length: Math.ceil(moves.length / 4) }, (_, i) => moves.slice(i * 4, i * 4 + 4))
