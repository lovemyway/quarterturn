/** The chosen colours, on the page and on the bar the phone draws above it */
import { progress } from './store/progress'

function wear() {
  const root = document.documentElement
  root.dataset.colours = progress.getState().settings.colours
  const bar = getComputedStyle(root).getPropertyValue('--veil').trim()
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bar)
}

export function dress() {
  wear()
  progress.subscribe((now, old) => now.settings.colours !== old.settings.colours && wear())
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', wear)
}
