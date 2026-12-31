/** Moving pictures with a sentence or two: what a step is for and why its moves work. Nothing to do but watch. */
import { ArrowLeft, Pause, Play } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { apply, isRotation, solved, type Cube, type Move } from '../cube/moves'
import { YELLOW_UP } from '../cube/hold'
import { isStep } from '../cube/steps'
import { storyOf, type Beat, type StoryId } from '../data/stories'
import { STEP } from '../data/steps'
import { useLink } from '../bluetooth/link'
import { go, leave } from '../route'
import { live } from '../store/live'
import { progress, useProgress } from '../store/progress'
import { cubeScene } from '../view/scene'
import { Strip } from '../view/Strip'
import { Session } from '../view/ui'
import { hush, tell } from '../voice'

interface Shot extends Beat {
  begin: Cube
  part: number
}

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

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

  const [at, setAt] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [turned, setTurned] = useState(-1)
  const linked = useLink((s) => s.status === 'on')
  const voice = useProgress((s) => s.settings.voice)
  const shot = shots[at]
  const last = at === shots.length - 1

  const end = useCallback(() => {
    progress.getState().finishLesson(id === 'plan' ? 'plan' : `story-${id}`)
    leave('learn')
  }, [id])
  const next = useCallback(() => (last ? end() : setAt((i) => i + 1)), [last, end])
  useEffect(() => {
    if (last) progress.getState().finishLesson(id === 'plan' ? 'plan' : `story-${id}`)
  }, [last, id])

  // The picture plays over and over until someone goes on
  useEffect(() => {
    const scene = cubeScene()
    let alive = true
    const still = (ms: number) => wait(ms).then(() => alive)
    const { moves = [], fast, frames, begin } = shot
    const set = () => {
      setTurned(-1)
      scene?.hint(null)
      scene?.colours(YELLOW_UP)
      scene?.show(begin)
      scene?.focus(frames ? frames[0] : shot.dim, shot.mark)
    }
    set()
    if (scene) scene.below = shot.below === true

    void (async () => {
      if (!playing) return
      while (await still(fast ? 700 : 900)) {
        if (frames) {
          for (const dim of frames.slice(1)) {
            scene?.focus(dim, shot.mark)
            if (!(await still(1500))) return
          }
          scene?.focus(frames[0], shot.mark)
          if (frames.length < 2) return
          continue
        }
        if (moves.length === 0) return
        for (const [i, move] of moves.entries()) {
          setTurned(i)
          // Announced the same way as in a solve, so that it is known there
          if (!fast && !isRotation(move)) {
            scene?.hint(move)
            if (!(await still(moves.length > 4 ? 620 : 900))) return
          }
          await scene?.turn(move, fast ? (isRotation(move) ? (moves.length === 4 ? 1400 : 420) : 190) : isRotation(move) ? 700 : 420)
          if (!alive) return
          if (!fast && isRotation(move) && !(await still(300))) return
        }
        setTurned(moves.length)
        scene?.hint(null)
        if (!(await still(fast ? 2200 : 1700))) return
        set()
      }
    })()
    return () => {
      alive = false
      scene?.hint(null)
      scene?.clear()
      if (scene) scene.below = false
    }
  }, [shot, playing])

  useEffect(() => {
    tell(`${shot.title}. ${shot.text}`)
    return hush
  }, [shot, voice])
  useEffect(() => live.onCircle(next), [next])

  const chapters = story.cases
  const spelled = !shot.fast && shot.moves && shot.moves.some((m) => !isRotation(m)) ? shot.moves : null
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
          {spelled && <Strip small parts={grouped(spelled)} at={turned < 0 ? 0 : turned} />}
        </div>
        <div className="foot">
          <button type="button" className="second square" aria-label="Previous picture" disabled={at === 0} onClick={() => setAt(at - 1)}><ArrowLeft /></button>
          <button type="button" className="second square" aria-label={playing ? 'Pause' : 'Play'} onClick={() => setPlaying(!playing)}>{playing ? <Pause /> : <Play />}</button>
          <button type="button" className="primary" onClick={next}>{!last ? 'Next' : id === 'plan' ? 'Got it' : 'Done'}</button>
        </div>
        {last && isStep(id) ? (
          <div className="foot quiet">
            <button type="button" onClick={() => go(`step-${id}`, true)}>Practise “{STEP[id].name}”</button>
            <button type="button" onClick={() => go(`lesson-${STEP[id].lesson}`, true)}>To the lesson</button>
          </div>
        ) : (
          <div className="chips" role="group" aria-label="Go to">
            {chapters.map((c, p) => (
              <button key={c.name} type="button" ref={p === shot.part ? inView : undefined} aria-pressed={p === shot.part} onClick={() => setAt(shots.findIndex((s) => s.part === p))}>{c.name}</button>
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
