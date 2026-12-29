import { progress } from './store/progress'

let context: AudioContext | null = null
/** Browsers only allow sound after a tap */
if (typeof addEventListener === 'function') {
  addEventListener('pointerdown', () => {
    try {
      context ??= new AudioContext()
      void context.resume()
    } catch {
      /* no sound then */
    }
  }, { passive: true })
}

function tone(from: number, to: number, length: number, volume: number, delay = 0) {
  if (!context || context.state !== 'running' || !progress.getState().settings.sound) return
  const t = context.currentTime + delay
  const osc = context.createOscillator()
  const gain = context.createGain()
  osc.type = 'triangle'
  osc.frequency.setValueAtTime(from, t)
  osc.frequency.exponentialRampToValueAtTime(to, t + length)
  gain.gain.setValueAtTime(volume, t)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
  osc.connect(gain).connect(context.destination)
  osc.start(t)
  osc.stop(t + length)
}

/** You look at your hands more than at the screen, so every turn answers with a sound */
export const sound = {
  step: () => tone(900, 1100, 0.05, 0.12),
  slip: () => tone(220, 130, 0.22, 0.3),
  done: () => {
    tone(660, 680, 0.12, 0.2)
    tone(990, 1010, 0.2, 0.2, 0.09)
  },
}
