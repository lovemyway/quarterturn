/** Says the next move, so that the eyes can stay on the cube. Uses the voices of the device. */
import type { Hold } from './cube/hold'
import { amount, base, isRotation, type Move } from './cube/moves'
import { describe } from './data/words'
import { progress, type Settings } from './store/progress'
import { spinText } from './data/colours'

export const canSpeak = typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined'

export interface Line {
  move: Move
  /** Turns of the whole cube that come first */
  spin: readonly Move[]
  /** How the cube is held after them, if that is known */
  to: Hold | null
  /** A wrong turn to take back */
  back: boolean
  /** The second half of a half turn */
  half: boolean
}

/** Letters the way they are said: R, R prime, R two. Small ones and slices have names of their own. */
function letter(move: Move): string {
  const b = base(move)
  const name = b === b.toUpperCase() || isRotation(move) ? b.toUpperCase() : `small ${b.toUpperCase()}`
  return name + ['', '', ' two', ' prime'][amount(move)]
}

export function wording({ move, spin, to, back, half }: Line, voice: Settings['voice']): string {
  if (half) return 'Once more'
  const name = (m: Move) => (voice === 'letters' ? letter(m) : describe(m))
  if (back) return `Back: ${name(move)}`
  if (spin.length > 0) return to ? spinText(spin, to) : spin.map(name).join(', then ')
  return name(move)
}

let timer: ReturnType<typeof setTimeout> | undefined
/** Some browsers go silent when nobody holds on to what is being said */
let current: SpeechSynthesisUtterance | null = null

export function hush() {
  clearTimeout(timer)
  if (canSpeak && current) speechSynthesis.cancel()
  current = null
}

function say(text: string) {
  const line = new SpeechSynthesisUtterance(text.replaceAll('’', ' prime'))
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'))
  line.lang = 'en-US'
  // One that lives on the device answers faster than one from the network
  line.voice = voices.find((v) => v.localService && v.default) ?? voices.find((v) => v.localService) ?? voices[0] ?? null
  line.rate = 1.15
  line.onend = () => current === line && (current = null)
  current = line
  speechSynthesis.speak(line)
}

/** A longer text, read as a whole */
export function tell(text: string) {
  hush()
  if (canSpeak && progress.getState().settings.voice !== 'off') timer = setTimeout(() => say(text), 200)
}

/** Fast hands do not wait for words: only what is still due a moment later is said */
export function instruct(line: Line) {
  hush()
  const { voice } = progress.getState().settings
  if (!canSpeak || voice === 'off') return
  timer = setTimeout(() => say(wording(line, voice)), 140)
}

let last: Exclude<Settings['voice'], 'off'> = 'words'

export function toggleVoice() {
  const { voice } = progress.getState().settings
  if (voice !== 'off') last = voice
  progress.getState().set({ voice: voice === 'off' ? last : 'off' })
  if (voice !== 'off') hush()
}

/** What the chosen way sounds like */
export const sample = () => instruct({ move: 'R', spin: [], to: null, back: false, half: false })
