import { useMemo, useState } from 'react'
import { SETS } from '../data/algs'
import { average, clockText } from '../cube/splits'
import { backup, progress, today, useProgress, type Solve } from '../store/progress'
import { pretty } from '../data/words'
import { Page, plural } from '../view/ui'
import { Mastery } from './Algorithms'
import { go } from '../route'

export function Progress() {
  const { cards, solves, days, reading } = useProgress((s) => s)
  const week = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - 6 + i)
    return { key: today(d), name: d.toLocaleDateString('en', { weekday: 'short' }), ...(days[today(d)] ?? { turns: 0, reps: 0 }) }
  }), [days])
  const busiest = Math.max(1, ...week.map((d) => d.reps))

  return (
    <Page title="Progress">
      <section>
        <h2>This week</h2>
        <div className="week" role="img" aria-label={week.map((d) => `${d.name}: ${d.reps} exercises`).join(', ')}>
          {week.map((d) => (
            <div key={d.key} title={`${plural(d.reps, 'exercise')}, ${plural(d.turns, 'turn')}`}>
              <small>{d.reps || ''}</small>
              <span><i style={{ height: `${(d.reps / busiest) * 100}%` }} /></span>
              <b>{d.name}</b>
            </div>
          ))}
        </div>
        <p className="fine">Exercises per day. Your cube turned {plural(week.reduce((n, d) => n + d.turns, 0), 'time')} this week.</p>
      </section>

      <section>
        <h2>Algorithms</h2>
        <ul className="sets slim">
          {SETS.map((set) => (
            <li key={set.id}><button type="button" onClick={() => go(`set-${set.id}`)}><span><b>{set.name}</b><Mastery set={set} cards={cards} /></span></button></li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Solves</h2>
        {solves.length === 0 ? (
          <p>No solve on the clock yet. <button type="button" className="link" onClick={() => go('timer')}>Time your first one</button></p>
        ) : <Solves list={solves} />}
      </section>

      {Object.keys(reading).length > 0 && (
        <section>
          <h2>Letters</h2>
          <p>How quickly you react, slowest first.</p>
          <ul className="letters-list">
            {Object.entries(reading).filter(([, r]) => r.right > 0).sort((a, b) => b[1].ms - a[1].ms).map(([m, r]) => (
              <li key={m}><b>{pretty(m)}</b>{(r.ms / 1000).toFixed(1)} s{r.wrong > 0 && <small>{r.wrong} wrong</small>}</li>
            ))}
          </ul>
        </section>
      )}

      <Backup />
    </Page>
  )
}

function Solves({ list }: { list: Solve[] }) {
  const times = list.map((s) => s.ms)
  const five = average(times, 5)
  const twelve = average(times, 12)
  const recent = [...list].reverse()
  const [all, setAll] = useState(false)
  return (
    <>
      <dl className="figures">
        <div><dt>Best</dt><dd>{clockText(Math.min(...times))}</dd></div>
        <div><dt>Last 5</dt><dd>{five === null ? 'after 5' : clockText(five)}</dd></div>
        <div><dt>Last 12</dt><dd>{twelve === null ? 'after 12' : clockText(twelve)}</dd></div>
      </dl>
      {list.length > 2 && <TimesChart list={list.slice(-60)} />}
      <ul className="solves">
        {recent.slice(0, all ? undefined : 8).map((s) => (
          <li key={s.id}>
            <button type="button" disabled={!s.turns} onClick={() => go(`replay-${s.id}`)}>
              <b>{clockText(s.ms)}</b>
              <span>{new Date(s.at).toLocaleDateString('en', { day: 'numeric', month: 'short' })}</span>
              <small>{s.turns ? 'Watch' : 'Timed by hand'}</small>
            </button>
          </li>
        ))}
      </ul>
      {!all && list.length > 8 && <button type="button" className="second wide" onClick={() => setAll(true)}>Show all {list.length}</button>}
    </>
  )
}

/** Every solve as a dot; the line is the average of five up to there */
function TimesChart({ list }: { list: Solve[] }) {
  const [picked, setPicked] = useState<number | null>(null)
  const [w, h, left, bottom, top] = [340, 150, 34, 18, 12]
  const times = list.map((s) => s.ms / 1000)
  const max = Math.max(...times)
  const min = Math.min(...times)
  const step = [1, 2, 5, 10, 20, 30, 60, 120, 300].find((x) => (max - min) / x <= 4) ?? 600
  const low = Math.max(0, Math.floor(min / step) * step)
  const high = Math.ceil(max / step) * step || 1
  const x = (i: number) => left + 8 + (i / Math.max(1, list.length - 1)) * (w - left - 18)
  const y = (t: number) => top + (1 - (t - low) / Math.max(0.001, high - low)) * (h - top - bottom)
  const ticks = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => low + i * step)
  const line = list.flatMap((_, i) => {
    const a = average(times.slice(0, i + 1), 5)
    return a === null ? [] : [`${x(i).toFixed(1)},${y(a).toFixed(1)}`]
  })
  const p = picked === null ? null : list[picked]
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Your last ${list.length} solves, from ${clockText(times[0] * 1000)} to ${clockText(times.at(-1)! * 1000)}`}
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect()
          const at = ((e.clientX - box.left) / box.width) * w
          setPicked(Math.max(0, Math.min(list.length - 1, Math.round(((at - left - 8) / (w - left - 18)) * (list.length - 1)))))
        }}
        onPointerLeave={() => setPicked(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={left} x2={w - 4} y1={y(t)} y2={y(t)} />
            <text x={left - 6} y={y(t) + 4} textAnchor="end">{step >= 60 ? `${t / 60}m` : t}</text>
          </g>
        ))}
        {times.map((t, i) => <circle key={list[i].id} cx={x(i)} cy={y(t)} r={i === picked ? 5.5 : 4} />)}
        {line.length > 1 && <polyline points={line.join(' ')} />}
      </svg>
      <figcaption>
        {p ? `${clockText(p.ms)} s on ${new Date(p.at).toLocaleDateString('en', { day: 'numeric', month: 'long' })}`
          : line.length > 1 ? 'Seconds. Dots are solves, the line is the average of five.' : 'Seconds per solve, oldest on the left.'}
      </figcaption>
    </figure>
  )
}

function Backup() {
  const [note, setNote] = useState('')
  const [text, setText] = useState('')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(backup())
      setNote('Copied. Paste it somewhere safe.')
    } catch {
      setText(backup())
      setNote('Copy the text below.')
    }
  }
  const load = () => {
    if (progress.getState().load(text)) {
      setText('')
      setNote('Loaded.')
    } else setNote('This is not a Quarterturn backup.')
  }
  return (
    <details className="backup">
      <summary>Move to another device</summary>
      <p>Everything is stored in this browser only. Copy it here and paste it there.</p>
      <button type="button" className="second" onClick={() => void copy()}>Copy my progress</button>
      <label htmlFor="backup">Paste a copy</label>
      <textarea id="backup" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
      <button type="button" className="second" disabled={!text.trim()} onClick={load}>Replace what is here</button>
      <p role="status">{note}</p>
    </details>
  )
}
