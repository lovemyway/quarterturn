/** Which algorithms the coach may use */
import { useEffect, useMemo } from 'react'
import { BY_ID, SETS, type Case } from '../data/algs'
import { isLearned } from '../cube/schedule'
import { toolbox, type Toolbox } from '../cube/toolbox'
import { progress, useProgress, type Settings } from '../store/progress'
import { prepareShortest } from '../store/shortest'
import { plural } from '../view/ui'

const CHOICES = ['f2l', 'oll2', 'oll', 'pll2', 'pll']
const LOOKS = { oll: ['oll2', 'oll'], pll: ['pll2', 'pll'] }

const algOf = (c: Case) => c.algs[progress.getState().cards[c.id]?.alg ?? 0] ?? c.algs[0]
const learned = () => {
  const { cards } = progress.getState()
  return Object.keys(cards).filter((id) => BY_ID.has(id) && BY_ID.get(id)!.kind !== 'free' && isLearned(cards[id]))
}

/** The toolbox for the method that is chosen right now */
export function currentBox(): Toolbox {
  const { method, sets, direct } = progress.getState().settings
  if (method === 'beginner' || method === 'shortest') return toolbox([], algOf, false)
  const cases = method === 'known' ? learned() : SETS.filter((s) => sets.includes(s.id)).flatMap((s) => s.cases)
  return toolbox(cases, algOf, direct)
}

const OPTIONS: [Settings['method'], string, string][] = [
  ['beginner', 'Beginner', 'Layer by layer with seven algorithms. About 155 turns.'],
  ['known', 'What I know', 'Algorithms you have learned, beginner steps for the rest.'],
  ['sets', 'Chosen sets', 'You pick the algorithms, known or not. About 63 turns with F2L, full OLL and full PLL.'],
  ['shortest', 'Fewest turns', 'A computer solution to follow, usually 18 to 20 turns. Nobody solves like this by hand, so it teaches no method.'],
]

export function Method() {
  const settings = useProgress((s) => s.settings)
  const cards = useProgress((s) => s.cards)
  const { method, sets, direct, blind } = settings
  const set = progress.getState().set
  const known = useMemo(learned, [cards]) // eslint-disable-line react-hooks/exhaustive-deps -- read from the same cards
  const pairs = known.filter((id) => BY_ID.get(id)!.kind === 'f2l').length
  const picked = (ids: string[]) => ids.some((id) => sets.includes(id))
  const half = picked(LOOKS.oll) !== picked(LOOKS.pll)

  useEffect(() => {
    if (method === 'shortest') prepareShortest()
  }, [method])

  return (
    <fieldset className="method">
      <legend>How the coach solves</legend>
      {OPTIONS.map(([id, name, about]) => (
        <label key={id}>
          <input type="radio" name="method" id={`method-${id}`} checked={method === id} onChange={() => set({ method: id })} />
          <span><b>{name}</b>{about}</span>
        </label>
      ))}
      {method === 'known' && (
        <p>
          {known.length === 0
            ? 'You have not learned an F2L, OLL or PLL case from memory yet, so for now this is the beginner way.'
            : `You have learned ${plural(pairs, 'pair case')} and ${plural(known.length - pairs, 'last-layer case')}. Last-layer cases join in when they can finish the cube without beginner steps.`}
        </p>
      )}
      {method === 'sets' && (
        <>
          <div className="chips" role="group" aria-label="Sets the coach uses">
            {CHOICES.map((id) => (
              <button key={id} type="button" aria-pressed={sets.includes(id)}
                onClick={() => set({ sets: sets.includes(id) ? sets.filter((x) => x !== id) : [...sets, id] })}>
                {SETS.find((s) => s.id === id)!.name}
              </button>
            ))}
          </div>
          {half && <p>The last layer needs an OLL and a PLL set together. With only one of them, the coach finishes it with beginner steps.</p>}
        </>
      )}
      {(method === 'known' || method === 'sets') && (
        <label className="switch">
          <span>Solve the cross without the daisy</span>
          <input type="checkbox" id="method-direct" checked={direct} onChange={(e) => set({ direct: e.target.checked })} />
        </label>
      )}
      {method !== 'shortest' && (
        <label className="switch">
          <span>Hide moves I remember until I ask</span>
          <input type="checkbox" id="method-blind" checked={blind} onChange={(e) => set({ blind: e.target.checked })} />
        </label>
      )}
    </fieldset>
  )
}
