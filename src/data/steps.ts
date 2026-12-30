import type { Progress, Stage } from '../cube/coach'
import type { StepId } from '../cube/steps'

export interface StepInfo {
  name: string
  /** What is true when it is done */
  goal: string
  /** Where it is taught */
  lesson: string
}

export const STEP: Record<StepId, StepInfo> = {
  daisy: { name: 'Daisy', lesson: 'daisy', goal: 'Bring the four white edges to the top, around the yellow centre, white side up.' },
  cross: { name: 'White cross', lesson: 'cross', goal: 'Line the side of each white edge up with its centre, then turn that face twice.' },
  corners: { name: 'White corners', lesson: 'corners', goal: 'Put the four white corners in at the bottom, each between the two sides that match its colours.' },
  middle: { name: 'Middle layer', lesson: 'middle', goal: 'Send the four edges without yellow from the top into the middle layer.' },
  'top-cross': { name: 'Yellow cross', lesson: 'yellow-cross', goal: 'Get the four top edges yellow side up. The corners do not count yet.' },
  'top-edges': { name: 'Yellow edges', lesson: 'yellow-edges', goal: 'Swap the top edges until each one matches the centre below it.' },
  place: { name: 'Place corners', lesson: 'place-corners', goal: 'Bring every top corner to the spot with its three colours. It may still be twisted.' },
  twist: { name: 'Twist corners', lesson: 'twist-corners', goal: 'Turn the last corners yellow side up, one after the other.' },
}

/** Parts of a solve that only exist with other algorithms, and the very last turn */
const OTHER: Record<Exclude<Stage, StepId>, [string, string]> = {
  pairs: ['First two layers', 'Put a white corner and the edge that belongs above it in together.'],
  oll: ['Yellow top', 'Make the whole top yellow.'],
  pll: ['Finish', 'The top is yellow. Move its last pieces to their places.'],
  align: ['Last turn', 'Only the top is off. Turn it until every side is one colour.'],
  done: ['Solved', ''],
}

export function about(stage: Stage | Progress): [name: string, goal: string] {
  const own = STEP[stage as StepId]
  return own ? [own.name, own.goal] : OTHER[stage as keyof typeof OTHER]
}
