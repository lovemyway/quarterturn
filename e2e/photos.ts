/** Paints the pictures for photo.py, as plain PPM files, and says what the cube looks like */
import { mkdirSync, writeFileSync } from 'node:fs'
import { ALL_HOLDS, YELLOW_UP, type Hold } from '../src/cube/hold'
import { apply, parse, solved } from '../src/cube/moves'
import { expected } from '../src/photo/find'
import { coloursOf } from '../src/photo/pieces'
import { paint, shown } from '../tests/paint'

const folder = process.argv[2]
mkdirSync(folder, { recursive: true })
const cube = apply(solved(), parse("D2 L B' R2 U F' L2 D R' B U2 F"))
const [width, height] = [720, 960]
const base = expected(width, height)
const back = ALL_HOLDS.find((h) => h[0] === 'U' && h[2] === 'R')!

function save(name: string, hold: Hold, seed: number, away = {}) {
  const { picture: { data } } = paint(shown(cube, hold), { ...base, yaw: 0.72, pitch: 0.62, roll: 0.06, size: base.size * 0.95, ...away }, { seed, width, height, mess: 0.45 })
  const rgb = Buffer.alloc(width * height * 3)
  for (let i = 0; i < width * height; i++) for (let c = 0; c < 3; c++) rgb[i * 3 + c] = data[i * 4 + c]
  writeFileSync(`${folder}/${name}.ppm`, Buffer.concat([Buffer.from(`P6 ${width} ${height} 255\n`), rgb]))
}
save('first', YELLOW_UP, 1)
save('second', back, 2)
save('again', YELLOW_UP, 5, { yaw: 0.85 })
save('none', YELLOW_UP, 3, { x: -2000 })
writeFileSync(`${folder}/cube.json`, JSON.stringify(coloursOf(cube)))
