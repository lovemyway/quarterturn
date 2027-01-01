import { BookOpen, ChartNoAxesColumn, Dumbbell, LayoutGrid, Timer as Clock } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { BY_ID } from './data/algs'
import { isStep } from './cube/steps'
import { go, useRoute } from './route'
import { Algorithms, CasePage, SetPage } from './screens/Algorithms'
import { CrossPlan } from './screens/CrossPlan'
import { CubeSheet } from './screens/CubeSheet'
import { Guided } from './screens/Guided'
import { Own } from './screens/Own'
import { Photo } from './screens/Photo'
import { Play } from './screens/Play'
import { StepDrill } from './screens/StepDrill'
import { Story } from './screens/Story'
import { Today } from './screens/Today'
import { Learn } from './screens/Learn'
import { Lesson } from './screens/Lesson'
import { KeepIt, NameIt, ReadLine, TurnIt } from './screens/Notation'
import { Practice, SolveHub } from './screens/Practice'
import { Progress } from './screens/Progress'
import { Replay, Timer } from './screens/Timer'
import { Drill, LearnCase, Review, WhichAlg } from './screens/Trainer'

const TABS = [
  ['learn', 'Learn', BookOpen],
  ['algorithms', 'Algorithms', LayoutGrid],
  ['practice', 'Practice', Dumbbell],
  ['solve', 'Solve', Clock],
  ['progress', 'Progress', ChartNoAxesColumn],
] as const

/** Screens without parameters */
const PLAIN: Record<string, () => ReactNode> = {
  learn: () => <Learn />,
  algorithms: () => <Algorithms />,
  practice: () => <Practice />,
  solve: () => <SolveHub />,
  progress: () => <Progress />,
  review: () => <Review />,
  guided: () => <Guided />,
  own: () => <Own />,
  photo: () => <Photo />,
  play: () => <Play />,
  today: () => <Today />,
  timer: () => <Timer />,
  'cross-plan': () => <CrossPlan />,
  'turn-it': () => <TurnIt mode="do" />,
  'undo-it': () => <TurnIt mode="undo" />,
  'name-it': () => <NameIt />,
  'read-line': () => <ReadLine />,
  'keep-it': () => <KeepIt />,
  'drill-recall': () => <Drill scenario="recall" />,
  'drill-read': () => <Drill scenario="read" />,
  'drill-finish': () => <Drill scenario="finish" />,
  'which-alg': () => <WhichAlg />,
}

function screen(route: string): ReactNode {
  if (PLAIN[route]) return PLAIN[route]()
  const cut = route.indexOf('-')
  const [kind, id] = [route.slice(0, cut), route.slice(cut + 1)]
  if (kind === 'lesson') return <Lesson id={id} />
  if (kind === 'set') return <SetPage id={id} />
  if (kind === 'story' && (id === 'plan' || isStep(id))) return <Story id={id} />
  if (kind === 'step' && isStep(id)) return <StepDrill id={id} />
  if (kind === 'replay') return <Replay id={id} />
  if (BY_ID.has(id)) {
    if (kind === 'case') return <CasePage id={id} />
    if (kind === 'train') return <LearnCase id={id} />
    if (kind === 'reps') return <Drill scenario="recall" only={id} />
  }
  return <Learn />
}

const tabOf = (route: string) => TABS.find(([id]) => id === route)?.[0] ?? (route.startsWith('set-') ? 'algorithms' : null)

export function App() {
  const route = useRoute()
  const tab = tabOf(route)

  useEffect(() => {
    scrollTo(0, 0)
  }, [route])

  return (
    <div className="app" data-tab={tab ?? undefined}>
      <div className="view" key={route}>{screen(route)}</div>
      {tab && (
        <nav aria-label="Main">
          {TABS.map(([id, name, Icon]) => (
            <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}>
              <Icon aria-hidden />
              {name}
            </button>
          ))}
        </nav>
      )}
      <CubeSheet />
    </div>
  )
}
