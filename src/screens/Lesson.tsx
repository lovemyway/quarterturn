import { ArrowLeft } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { lessonById, LESSONS, type Lesson as LessonData, type Step } from '../data/lessons'
import { solved } from '../cube/moves'
import { YELLOW_UP } from '../cube/hold'
import { shuffle } from '../cube/scramble'
import { STEPS, type StepId } from '../cube/steps'
import { STEP } from '../data/steps'
import { live } from '../store/live'
import { progress } from '../store/progress'
import { sound } from '../sound'
import { useLink } from '../bluetooth/link'
import { cubeScene } from '../view/scene'
import { usePerform } from '../view/perform'
import { demonstrate, wait } from '../view/tempo'
import { Pad } from '../view/Pad'
import { Now } from '../view/Now'
import { Explain, holdText, Session } from '../view/ui'
import { go, leave } from '../route'

/** Lessons are strict about the hold: with any side in front, every side turn would pass as F */
const HELD = [YELLOW_UP]

/** How a line of moves is grouped on screen */
const inFours = (moves: string[], size = 4) =>
  moves.length <= 8 && moves.length !== 8 ? [moves] : Array.from({ length: Math.ceil(moves.length / size) }, (_, i) => moves.slice(i * size, i * size + size))

export function Lesson({ id, onEnd }: { id: string; onEnd?: () => void }) {
  const lesson = lessonById.get(id) ?? LESSONS[0]
  const [at, setAt] = useState(0)
  const step = lesson.steps[at]
  const last = at === lesson.steps.length

  const forward = useCallback(() => setAt((i) => i + 1), [])

  useEffect(() => {
    if (!last) return
    progress.getState().finishLesson(lesson.id)
    lesson.adds?.forEach((c) => progress.getState().start(c))
  }, [last, lesson])

  return (
    <Session title={lesson.title} progress={at / lesson.steps.length} back="learn" talks={step?.type === 'do'}
      over={!last && <p className="tally">{holdText(YELLOW_UP)}</p>}>
      {last ? <End lesson={lesson} onEnd={onEnd} /> : (
        <>
          {step.type === 'read' && <Read key={at} step={step} onNext={forward} story={at === 0 ? STEPS.find((s) => STEP[s].lesson === lesson.id) : undefined} />}
          {step.type === 'do' && <Do key={at} step={step} onNext={forward} />}
          {step.type === 'pick' && <Pick key={at} step={step} onNext={forward} />}
          {at > 0 && (
            <button type="button" className="icon back" aria-label="Previous step" onClick={() => setAt(at - 1)}><ArrowLeft /></button>
          )}
        </>
      )}
    </Session>
  )
}

/** Puts a step's picture on stage and keeps its loop running */
function useStage(view: Step['view']) {
  useEffect(() => {
    const scene = cubeScene()
    if (!scene) return
    const start = view?.start ?? solved()
    scene.show(start)
    scene.focus(view?.dim, view?.mark)
    if (!view?.loop) return
    let alive = true
    void (async () => {
      await wait(1500)
      while (alive && await demonstrate(view.loop!, () => alive)) {
        await wait(1200)
        if (alive) scene.show(start)
      }
    })()
    return () => {
      alive = false
      scene.hint(null)
      scene.clear()
    }
  }, [view])
}

/** A full circle of any face goes on, so the cube never has to be put down */
function useCircle(action: () => void) {
  useEffect(() => live.onCircle(action), [action])
}

function Next({ onNext, label = 'Next' }: { onNext: () => void; label?: string }) {
  const linked = useLink((s) => s.status === 'on')
  useCircle(onNext)
  return (
    <div className="foot">
      <button type="button" className="primary" onClick={onNext}>{label}</button>
      {linked && <small>or turn any face a full circle</small>}
    </div>
  )
}

function Read({ step, onNext, story }: { step: Extract<Step, { type: 'read' }>; onNext: () => void; story?: StepId }) {
  useStage(step.view)
  return (
    <div className="step">
      <h2>{step.title}</h2>
      <p>{step.text}</p>
      <Next onNext={onNext} />
      {story && <div className="foot quiet"><Explain id={story} /></div>}
    </div>
  )
}

function Do({ step, onNext }: { step: Extract<Step, { type: 'do' }>; onNext: () => void }) {
  const [round, setRound] = useState(0)
  const rounds = step.times ?? 1
  const parts = useMemo(() => inFours(step.moves), [step])
  const perform = usePerform(
    {
      key: String(round), paths: [step.moves], holds: HELD, arrow: true,
      start: step.view?.start ?? solved(), dim: step.view?.dim, mark: step.view?.mark,
    },
    () => setTimeout(() => (round + 1 < rounds ? setRound(round + 1) : onNext()), 750),
  )
  // While it is shown nothing is asked for
  const [showing, setShowing] = useState(false)
  const { redraw } = perform
  useEffect(() => {
    if (!showing) return
    let alive = true
    const scene = cubeScene()
    scene?.show(step.view?.start ?? solved())
    void demonstrate(step.moves, () => alive).then((done) => done && setShowing(false))
    // A turn of the own cube is a try, and it counts
    const stop = live.onTurn(() => setShowing(false))
    return () => {
      alive = false
      stop()
      redraw()
    }
  }, [showing, step, redraw])
  return (
    <div className="step">
      <h2>{step.title}</h2>
      {step.text && <p>{step.text}</p>}
      <Now parts={parts} perform={perform} />
      {rounds > 1 && <Rounds of={rounds} done={round + (perform.phase === 'done' ? 1 : 0)} />}
      <Pad onPress={perform.press} more={step.moves.some((m) => /[rMf]/.test(m))} />
      <div className="foot quiet">
        <button type="button" onClick={() => setShowing(!showing)}>{showing ? 'Stop' : 'Show me'}</button>
        <button type="button" onClick={onNext}>Skip</button>
      </div>
    </div>
  )
}

export function Rounds({ of, done }: { of: number; done: number }) {
  return (
    <div className="rounds" aria-label={`${done} of ${of} done`}>
      {Array.from({ length: of }, (_, i) => <i key={i} data-on={i < done || undefined} />)}
    </div>
  )
}

function Pick({ step, onNext }: { step: Extract<Step, { type: 'pick' }>; onNext: () => void }) {
  useStage(step.view)
  const [chosen, setChosen] = useState<string | null>(null)
  const options = useMemo(() => shuffle(step.options), [step])
  const right = step.options[step.answer]
  return (
    <div className="step">
      <h2>{step.title}</h2>
      <div className="options">
        {options.map((o) => (
          <button key={o} type="button" disabled={chosen !== null}
            data-mark={chosen === null ? undefined : o === right ? 'right' : o === chosen ? 'wrong' : 'off'}
            onClick={() => { setChosen(o); if (o === right) sound.done(); else sound.slip() }}>
            {o}
          </button>
        ))}
      </div>
      {chosen !== null && (
        <>
          <p>{step.why}</p>
          <Next onNext={onNext} />
        </>
      )}
    </div>
  )
}

function End({ lesson, onEnd }: { lesson: LessonData; onEnd?: () => void }) {
  const next = LESSONS[LESSONS.indexOf(lesson) + 1]
  const onward = useCallback(() => onEnd ? onEnd() : (next ? go(`lesson-${next.id}`, true) : leave('learn')), [next, onEnd])
  useEffect(() => {
    const scene = cubeScene()
    scene?.focus()
    scene?.show(solved())
    void scene?.turn('y', 900)
    sound.done()
  }, [])
  return (
    <div className="step">
      <h2>Lesson done</h2>
      <p>
        {lesson.adds
          ? 'Its algorithm is now in your reviews. It comes back just before you would forget it.'
          : next ? `Next: ${next.title}.` : 'That was the last one.'}
      </p>
      <Next onNext={onward} label={onEnd ? 'Go on' : next ? `Go on to ${next.title}` : 'Back to the course'} />
      {!onEnd && <div className="foot quiet"><button type="button" onClick={() => leave('learn')}>Back to the course</button></div>}
    </div>
  )
}
