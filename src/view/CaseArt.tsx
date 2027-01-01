/** Small flat pictures of cases, drawn from the computed state */
import { memo } from 'react'
import { BY_ID, type Case } from '../data/algs'
import { arrows, before, focus, settle } from '../cube/cases'
import { YELLOW_UP } from '../cube/hold'
import { apply, parse, type Cube, type Move } from '../cube/moves'
import { PAINT } from './scene'

const GREY = 'var(--art-dim)'
const colour = (id: number) => PAINT[YELLOW_UP[Math.floor(id / 9)]]

/** Top face with the upper edge of each side folded out */
function Top({ cube, kind }: { cube: Cube; kind: 'oll' | 'pll' }) {
  const seen = focus(kind)
  const fill = (i: number) => (kind === 'oll' && cube[i] >= 9 ? GREY : seen[cube[i]] === 'dim' ? GREY : colour(cube[i]))
  const cell = 24
  const o = 14
  const centre = (i: number) => [o + (i % 3) * cell + cell / 2, o + Math.floor(i / 3) * cell + cell / 2]
  const rim: [number, number, number, number, number][] = [
    ...[47, 46, 45].map((i, k): [number, number, number, number, number] => [i, o + k * cell + 2, 4, cell - 4, 7]),
    ...[18, 19, 20].map((i, k): [number, number, number, number, number] => [i, o + k * cell + 2, 89, cell - 4, 7]),
    ...[36, 37, 38].map((i, k): [number, number, number, number, number] => [i, 4, o + k * cell + 2, 7, cell - 4]),
    ...[11, 10, 9].map((i, k): [number, number, number, number, number] => [i, 89, o + k * cell + 2, 7, cell - 4]),
  ]
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      <rect x={o - 1} y={o - 1} width={74} height={74} rx={7} fill="var(--art-body)" />
      {Array.from({ length: 9 }, (_, i) => (
        <rect key={i} x={o + (i % 3) * cell + 1.5} y={o + Math.floor(i / 3) * cell + 1.5} width={cell - 3} height={cell - 3} rx={4.5} fill={fill(i)} />
      ))}
      {rim.map(([i, x, y, w, h]) => (kind === 'oll' && cube[i] >= 9 ? null : <rect key={i} x={x} y={y} width={w} height={h} rx={2.5} fill={colour(cube[i])} stroke="var(--art-line)" strokeWidth={0.8} />))}
      {kind === 'pll' && arrows(cube).map(({ from, to, both }) => {
        const [x1, y1] = centre(from)
        const [x2, y2] = centre(to)
        const d = Math.hypot(x2 - x1, y2 - y1)
        const [ux, uy] = [(x2 - x1) / d, (y2 - y1) / d]
        const head = (x: number, y: number, s: number) =>
          `M${x} ${y}L${x - s * ux * 10 - uy * 5.5} ${y - s * uy * 10 + ux * 5.5}L${x - s * ux * 10 + uy * 5.5} ${y - s * uy * 10 - ux * 5.5}Z`
        const cut = both ? 1 : 3
        const [ax, ay, bx, by] = [x1 + ux * cut, y1 + uy * cut, x2 - ux * cut, y2 - uy * cut]
        return (
          <g key={`${from}-${to}`} fill="#26123a" stroke="#26123a">
            <line x1={ax + (both ? ux * 8 : 0)} y1={ay + (both ? uy * 8 : 0)} x2={bx - ux * 8} y2={by - uy * 8} strokeWidth={3.4} />
            <path d={head(bx, by, 1)} stroke="none" />
            {both && <path d={head(ax, ay, -1)} stroke="none" />}
          </g>
        )
      })}
    </svg>
  )
}

/** Three faces in perspective-free 3D */
export function Corner({ cube, dim }: { cube: Cube; dim: (id: number) => boolean }) {
  const s = 15
  const [cx, cy] = [50, 50]
  const dx = s * 0.9
  const dy = s * 0.5
  const p = (x: number, y: number) => `${x.toFixed(1)},${y.toFixed(1)}`
  // Where column a, row b of each face lands on the picture
  const at = {
    U: (a: number, b: number) => p(cx + (a - b) * dx, cy - 6 * dy + (a + b) * dy),
    F: (a: number, b: number) => p(cx - 3 * dx + a * dx, cy - 3 * dy + a * dy + b * s * 1.05),
    R: (a: number, b: number) => p(cx + a * dx, cy - a * dy + b * s * 1.05),
  }
  const quad = (face: 'U' | 'F' | 'R', r: number, c: number) => {
    const g = 0.07
    return [[c + g, r + g], [c + 1 - g, r + g], [c + 1 - g, r + 1 - g], [c + g, r + 1 - g]].map(([a, b]) => at[face](a, b)).join(' ')
  }
  const body = [p(cx, cy - 6 * dy), p(cx + 3 * dx, cy - 3 * dy), p(cx + 3 * dx, cy - 3 * dy + 3 * s * 1.05), p(cx, cy + 3 * s * 1.05), p(cx - 3 * dx, cy - 3 * dy + 3 * s * 1.05), p(cx - 3 * dx, cy - 3 * dy)].join(' ')
  const cells = [0, 1, 2].flatMap((r) => [0, 1, 2].flatMap((c) => [
    { i: r * 3 + c, points: quad('U', r, c) },
    { i: 18 + r * 3 + c, points: quad('F', r, c) },
    { i: 9 + r * 3 + c, points: quad('R', r, c) },
  ]))
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      <polygon points={body} fill="var(--art-body)" stroke="var(--art-body)" strokeWidth={3} strokeLinejoin="round" />
      {cells.map(({ i, points }) => <polygon key={i} points={points} fill={dim(cube[i]) ? GREY : colour(cube[i])} strokeLinejoin="round" />)}
    </svg>
  )
}

const cache = new Map<string, Cube>()
export function stateOf(alg: string): Cube {
  let cube = cache.get(alg)
  if (!cube) cache.set(alg, (cube = before(parse(alg))))
  return cube
}

export const CaseArt = memo(function CaseArt({ item, alg = 0, spin }: { item: Case | string; alg?: number; spin?: Move }) {
  const c = typeof item === 'string' ? BY_ID.get(item)! : item
  let cube = stateOf(c.algs[alg] ?? c.algs[0])
  if (spin) cube = c.kind === 'f2l' ? apply(cube, [spin]) : settle(apply(cube, [spin]))
  if (c.kind === 'oll' || c.kind === 'pll') return <Top cube={cube} kind={c.kind} />
  const seen = focus(c.kind)
  return <Corner cube={cube} dim={(id) => seen[id] === 'dim'} />
})
