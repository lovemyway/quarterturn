# Quarterturn

Learn to solve the cube, driven by a GAN smart cube over Web Bluetooth. Made for a GAN i4 and a phone on the table next to it.

- **Learn**: one path from the first look to solving alone, in four stages, with always one next thing to do. *See it*: the goal and the plan in moving pictures, the letters, and a first solve where the app shows every move. *Learn it*: the eight steps one after the other, each one watched, learned and practised until it worked three times without help. *Solve it*: a whole solve with hints, then without. *Get faster*: pairs and short looks at the last layer. Every screen ends with the next thing on the path, and anything can be skipped or repeated. Below it about ten minutes a day to repeat what you know: reviews, letters, one step and a solve.
- **Algorithms**: F2L (41), OLL (57), PLL (21), the two-look sets, the beginner method and the triggers. Each case goes from reading along, to filling gaps, to memory, to a random side. After that spaced repetition brings it back.
- **Practice**: any of the eight beginner steps over and over, each time set up with a few turns, five notation drills and four algorithm drills. What you get wrong comes up more often.
- **Solve**: a coach that reads your cube and explains the next step, with beginner steps, with what you have learned, with the sets you choose, or in the fewest turns a computer finds. Or a quiet one that only watches, helps in three stages when asked, and finds the way back when something has come apart. A cross drill that compares you with the shortest way. A timer that runs by itself, with splits, replay and the last-layer cases that came up.
- **Photo of your cube**: two photos of opposite corners, and the app shows the next move for a cube that is not connected. The photos never leave the phone.

Moves can be read aloud, in words or by letter. Everything works without a connected cube as well: swipe the layers of the one on screen, drag beside it (or anywhere with two fingers) to turn it around, or tap the big tile. The view stays the way it is left. Everything is held yellow up, green in front. Progress stays in the browser.

## Run

```sh
npm install
npm run dev            # http://localhost:5173, Bluetooth works on localhost
npm test               # engine, algorithms, lessons, coach, GAN protocol
npm run build          # dist/, any static host, installable and offline
npm run build:single   # dist-single/index.html, everything in one file
```

Web Bluetooth needs Chrome or Edge (Android, Windows, macOS, Linux, ChromeOS) and an `https:` address, `localhost` or a local file. On iOS only the Bluefy browser has it.

### On an Android phone while developing

```sh
adb reverse tcp:5173 tcp:5173   # then open http://localhost:5173 on the phone
```

### Hosting

`.github/workflows/pages.yml` tests, builds and publishes to GitHub Pages on every push to `main`. In the repository choose *Settings, Pages, Source: GitHub Actions* once.

## The cube's address

GAN cubes encrypt their packets with a key salted with their Bluetooth address, and Chrome hides that address. Either

- switch on `chrome://flags/#enable-experimental-web-platform-features`, then the app reads it from the broadcast, or
- copy it once from `chrome://bluetooth-internals/#devices`. The last four characters of the cube's name are the end of the address.

## Layout

| Path | What it holds |
| --- | --- |
| `src/cube/moves.ts` | Moves as permutations of 54 stickers, generated from geometry |
| `src/cube/hold.ts` | What the cube reports ↔ what you see in a given hold |
| `src/cube/tracker.ts` | Follows an algorithm through double turns, slices, any front side and mistakes |
| `src/cube/coach.ts` | One explained step at a time, from any state |
| `src/cube/toolbox.ts` | Pairs and last layer with a given set of algorithms |
| `src/cube/shortest.ts`, `explore.ts` | Kociemba's two-phase search from six sides, run in a worker for four seconds |
| `src/cube/steps.ts` | One beginner step at a time: setting a cube up for it, and hints for any hold |
| `src/cube/cross.ts` | Shortest white cross, and mixes of a given difficulty |
| `src/cube/cases.ts`, `schedule.ts`, `splits.ts` | Case recognition, spaced repetition, solve analysis |
| `src/bluetooth/gan.ts` | GAN protocol generations 2 to 4, no Bluetooth calls, testable |
| `src/bluetooth/link.ts` | Connecting, address, reconnecting, packet log |
| `src/data/` | Algorithms, lessons, the explained cases (`stories.ts`) and the order of it all (`path.ts`) |
| `src/photo/` | Finds the cube in a photo (`find.ts`), reads its colours in any light (`read.ts`) and corrects them, because every piece exists once (`pieces.ts`) |
| `src/view/` | 3D scene (three.js), fingers on it (`swipe.ts`, `hands.ts`), where it is looked at from (`sight.ts`), move strip, diagrams |
| `src/screens/` | The screens |
| `e2e/` | A simulated GAN i4 and a browser run through the whole app |

## End-to-end run

```sh
npm run build && npm run preview -- --port 4173 &
npx rolldown e2e/fake-cube.ts --format iife -o /tmp/fake.js
FAKE=/tmp/fake.js SHOTS=/tmp python3 e2e/run.py    # needs playwright for Python and Chrome
SHOTS=/tmp python3 e2e/touch.py                    # the same without a cube, by touch
npx rolldown e2e/photos.ts --platform node -o /tmp/photos.mjs && node /tmp/photos.mjs /tmp/photos
PHOTOS=/tmp/photos SHOTS=/tmp python3 e2e/photo.py # two photos, with a simulated camera and from files
```

## How many turns the coach takes

Averages over random scrambles, cube rotations not counted: beginner 155, F2L with two-look OLL and PLL 73, F2L with full OLL and PLL 63. The fewest-turns search averaged 18.6 on 60 scrambles, at most 20. `npx vitest run tests/coach.test.ts --reporter=verbose` prints the first three.

## What has and has not been tested

The driver reads a recording of a real GAN i4 (firmware 1.12) correctly: all 30 turns and all 12 states. Generations 2 and 3 are written from the published protocol and have not been run against recordings.

## Credits

Packet layouts: [gan-web-bluetooth](https://github.com/afedotov/gan-web-bluetooth) by Andy Fedotov and [smartcube-web-bluetooth](https://github.com/poliva/smartcube-web-bluetooth) by Pau Oliva, both MIT. The recording in `tests/fixtures/gan-i4.json` comes from the latter; `tests/fixtures/numbering.json` checks case numbers against [cubedex](https://github.com/poliva/cubedex) (MIT, Pau Oliva). Typeface: Rubik (OFL).
