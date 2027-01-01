/** One plain word after the #, so the app runs from any static host and inside any page */
import { useSyncExternalStore } from 'react'

const read = () => location.hash.slice(1) || 'learn'
const trail: string[] = []

/** `instead` swaps the current screen, so closing the next one does not lead back here */
export const go = (to: string, instead = false) => {
  const here = read()
  if (to === here) return
  if (instead) return location.replace(`#${to}`)
  trail.push(here)
  location.hash = to
}

/** Close a screen: back to where it was opened from, or to a sensible place after a reload */
export const leave = (fallback: string) => location.replace(`#${trail.pop() ?? fallback}`)

/** Opened from the path, so the next thing on it may follow. Otherwise closing leads back to where it was needed. */
export const onPath = () => (trail.at(-1) ?? 'learn') === 'learn'

// The phone's own back button moves without asking us
if (typeof addEventListener === 'function') {
  addEventListener('popstate', () => {
    if (trail.at(-1) === read()) trail.pop()
  })
}

export const useRoute = () =>
  useSyncExternalStore((changed) => {
    addEventListener('hashchange', changed)
    return () => removeEventListener('hashchange', changed)
  }, read)
