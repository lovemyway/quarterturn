import { expected, find, UNSURE, type Found, type Picture } from './find'

export interface Search {
  id: number
  picture: Picture
  /** The outline on screen was followed */
  guided: boolean
}
export interface Answer {
  id: number
  found: Found
}

export function search(picture: Picture, guided: boolean): Found {
  const near = find(picture, expected(picture.width, picture.height))
  if (guided || near.score >= UNSURE) return near
  const anywhere = find(picture)
  return anywhere.score > near.score ? anywhere : near
}

// The same file is used without a worker where there are none
if (typeof document === 'undefined' && typeof addEventListener === 'function') {
  addEventListener('message', ({ data: { id, picture, guided } }: MessageEvent<Search>) => {
    postMessage({ id, found: search(picture, guided) } satisfies Answer)
  })
}
