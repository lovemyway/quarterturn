/**
 * GAN smart cube protocol, generations 2 to 4. No Bluetooth in here, only bytes in
 * and events out, so recorded packets can be replayed in tests.
 *
 * Packet layouts come from the MIT-licensed work of Andy Fedotov (gan-web-bluetooth)
 * and Pau Oliva (smartcube-web-bluetooth). The GAN i4 speaks generation 4.
 */
import { Aes } from './aes'
import { FACES, fromFacelets, write, type Cube, type Move } from '../cube/moves'

export type CubeEvent =
  /** `clock` is the cube's own millisecond clock; null for turns recovered from its history */
  | { type: 'move'; move: Move; clock: number | null }
  | { type: 'state'; cube: Cube }
  | { type: 'gyro'; x: number; y: number; z: number; w: number }
  | { type: 'battery'; level: number }
  | { type: 'info'; model?: string; firmware?: string; hardware?: string; made?: string }
  | { type: 'bye' }

export interface Reply {
  events: CubeEvent[]
  /** Commands the cube has to be sent in return */
  ask: Uint8Array[]
}

export type Request = 'state' | 'info' | 'battery' | 'reset'

export interface Protocol {
  name: string
  service: string
  command: string
  notify: string
  request(what: Request): Uint8Array
  /** Start of a connection: forget counters and half-received answers */
  open(): Reader
}

export interface Reader {
  read(packet: Uint8Array): Reply
  /** The app caught up from a state packet, so turns that are still missing are already accounted for */
  sync(): void
}

// ---------------------------------------------------------------- encryption

const KEY = [0x01, 0x02, 0x42, 0x28, 0x31, 0x91, 0x16, 0x07, 0x20, 0x05, 0x18, 0x54, 0x42, 0x11, 0x12, 0x53]
const IV = [0x11, 0x03, 0x32, 0x28, 0x21, 0x01, 0x76, 0x27, 0x20, 0x95, 0x78, 0x14, 0x32, 0x12, 0x02, 0x43]

export const isMac = (text: string) => /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(text)

/** "0c3d5ebda26e", "0C-3D-5E…" → "0C:3D:5E:BD:A2:6E"; null when it is not a full address */
export function tidyMac(text: string): string | null {
  const hex = text.toUpperCase().replace(/[^0-9A-F]/g, '')
  return hex.length === 12 ? hex.match(/../g)!.join(':') : null
}

/** Every packet is AES-128-CBC on its first and last 16 bytes, salted with the cube's address */
export class Cipher {
  private readonly aes: Aes
  private readonly iv: Uint8Array

  constructor(mac: string) {
    const salt = mac.split(':').map((h) => parseInt(h, 16)).reverse()
    const salted = (bytes: number[]) => Uint8Array.from(bytes, (b, i) => (i < 6 ? (b + salt[i]) % 0xff : b))
    this.aes = new Aes(salted(KEY))
    this.iv = salted(IV)
  }

  private block(data: Uint8Array, at: number, encrypt: boolean) {
    const part = data.slice(at, at + 16)
    if (encrypt) data.set(this.aes.encrypt(part.map((b, i) => b ^ this.iv[i])), at)
    else data.set(this.aes.decrypt(part).map((b, i) => b ^ this.iv[i]), at)
  }

  encrypt(message: Uint8Array): Uint8Array {
    const data = Uint8Array.from(message)
    this.block(data, 0, true)
    if (data.length > 16) this.block(data, data.length - 16, true)
    return data
  }

  decrypt(message: Uint8Array): Uint8Array {
    const data = Uint8Array.from(message)
    if (data.length > 16) this.block(data, data.length - 16, false)
    this.block(data, 0, false)
    return data
  }
}

// ---------------------------------------------------------------- reading bits

class Bits {
  constructor(private readonly bytes: Uint8Array) {}

  get(start: number, length: number): number {
    let value = 0
    for (let i = start; i < start + length; i++) value = value * 2 + (((this.bytes[i >> 3] ?? 0) >> (7 - (i & 7))) & 1)
    return value
  }

  /** Little-endian number made of whole bytes */
  le(start: number, bytes: number): number {
    let value = 0
    for (let i = bytes - 1; i >= 0; i--) value = value * 256 + this.get(start + i * 8, 8)
    return value
  }

  text(start: number, length: number): string {
    return Array.from({ length }, (_, i) => String.fromCharCode(this.get(start + i * 8, 8))).join('').replace(/\0/g, '').trim()
  }
}

const CORNERS = [[8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11], [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51]]
const EDGES = [[5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25], [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14]]

/** Cubes send 7 corners and 11 edges; the last of each follows from the rest */
function readState(bits: Bits, corners: number, twists: number, edges: number, flips: number): Cube | null {
  const list = (start: number, count: number, size: number) =>
    Array.from({ length: count }, (_, i) => bits.get(start + i * size, size))
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
  const cp = list(corners, 7, 3)
  const co = list(twists, 7, 2)
  const ep = list(edges, 11, 4)
  const eo = list(flips, 11, 1)
  cp.push(28 - sum(cp))
  co.push((3 - (sum(co) % 3)) % 3)
  ep.push(66 - sum(ep))
  eo.push(sum(eo) % 2)
  const valid = (perm: number[]) => new Set(perm).size === perm.length && perm.every((v) => v >= 0 && v < perm.length)
  if (!valid(cp) || !valid(ep) || co.some((v) => v > 2)) return null

  const facelets = Array.from({ length: 54 }, (_, i) => FACES[Math.floor(i / 9)] as string)
  CORNERS.forEach((spot, i) => spot.forEach((_, k) => {
    facelets[spot[(k + co[i]) % 3]] = FACES[Math.floor(CORNERS[cp[i]][k] / 9)]
  }))
  EDGES.forEach((spot, i) => spot.forEach((_, k) => {
    facelets[spot[(k + eo[i]) % 2]] = FACES[Math.floor(EDGES[ep[i]][k] / 9)]
  }))
  return fromFacelets(facelets.join(''))
}

const signed = (v: number) => ((v >> 15 ? -1 : 1) * (v & 0x7fff)) / 0x7fff

const quaternion = (bits: Bits, at: number): CubeEvent => ({
  type: 'gyro',
  w: signed(bits.get(at, 16)),
  x: signed(bits.get(at + 16, 16)),
  y: signed(bits.get(at + 32, 16)),
  z: signed(bits.get(at + 48, 16)),
})

const message = (length: number, ...bytes: number[]) => {
  const m = new Uint8Array(length)
  m.set(bytes)
  return m
}

const RESET = [0x05, 0x39, 0x77, 0x00, 0x00, 0x01, 0x23, 0x45, 0x67, 0x89, 0xab]
const quarter = (face: number, direction: number): Move => write(FACES[face], direction ? 3 : 1)

// ---------------------------------------------------------------- lost turns (gen 3 and 4)

interface Turn {
  serial: number
  move: Move
  clock: number | null
}

/**
 * Turns are numbered 0 to 255. When a number is skipped, a notification got lost: hold back
 * the later turns, ask the cube for its history and release everything in the right order.
 *
 * Counting starts at the first live turn. The counter in state packets is not used, since
 * some of GAN's 4th-series cubes always send 0 there.
 */
class Queue {
  private last: number | null = null
  private waiting: Turn[] = []

  constructor(private readonly history: (serial: number, count: number) => Uint8Array) {}

  live(turn: Turn, reply: Reply) {
    if (this.last === null) this.last = (turn.serial - 1) & 0xff
    // A repeated notification
    if (((turn.serial - this.last) & 0xff) === 0) return
    this.waiting.push(turn)
    this.release(reply)
    if (this.waiting.length === 0) return
    if (this.waiting.length > 12) {
      // The history never came. Give up on it; the next state packet puts the app right.
      for (const t of this.waiting) reply.events.push({ type: 'move', move: t.move, clock: t.clock })
      this.last = this.waiting.at(-1)!.serial
      this.waiting = []
      return
    }
    const head = this.waiting[0].serial
    // History comes in pairs that start at an odd number, and must not wrap below 0
    const from = head % 2 === 0 ? (head - 1) & 0xff : head
    const missing = (head - this.last) & 0xff
    reply.ask.push(this.history(from, Math.min(missing + (missing % 2), from + 1)))
  }

  sync() {
    this.last = null
    this.waiting = []
  }

  recovered(turns: Turn[], reply: Reply) {
    if (this.last === null || this.waiting.length === 0) return
    for (const turn of turns) {
      const gap = (this.waiting[0].serial - this.last) & 0xff
      const place = (turn.serial - this.last) & 0xff
      if (place > 0 && place < gap && turn.serial === ((this.waiting[0].serial - 1) & 0xff)) this.waiting.unshift(turn)
    }
    this.release(reply)
  }

  private release(reply: Reply) {
    while (this.waiting.length > 0 && ((this.waiting[0].serial - this.last!) & 0xff) === 1) {
      const turn = this.waiting.shift()!
      this.last = turn.serial
      reply.events.push({ type: 'move', move: turn.move, clock: turn.clock })
    }
  }
}

const MASK = [2, 32, 8, 1, 16, 4]
const NIBBLE = [1, 5, 3, 0, 4, 2]

function readHistory(bits: Bits, first: number, at: number, count: number): Turn[] {
  const turns: Turn[] = []
  for (let i = 0; i < count; i++) {
    const face = NIBBLE.indexOf(bits.get(at + 4 * i, 3))
    if (face >= 0) turns.push({ serial: (first - i) & 0xff, move: quarter(face, bits.get(at + 3 + 4 * i, 1)), clock: null })
  }
  return turns
}

// ---------------------------------------------------------------- the three generations

const gen2: Protocol = {
  name: 'GAN generation 2',
  service: '6e400001-b5a3-f393-e0a9-e50e24dc4179',
  command: '28be4a4a-cd67-11e9-a32f-2a2ae2dbcce4',
  notify: '28be4cb6-cd67-11e9-a32f-2a2ae2dbcce4',
  request: (what) =>
    what === 'reset' ? message(20, 0x0a, ...RESET) : message(20, { state: 0x04, info: 0x05, battery: 0x09 }[what]),
  open() {
    let last: number | null = null
    let clock = 0
    return {
      sync: () => void (last = null),
      read(packet) {
        const bits = new Bits(packet)
        const events: CubeEvent[] = []
        switch (bits.get(0, 4)) {
          case 0x1:
            events.push(quaternion(bits, 4))
            break
          case 0x2: {
            // Each packet repeats the last seven turns, so lost ones come along for free
            const serial = bits.get(4, 8)
            const fresh = last === null ? 1 : Math.min((serial - last) & 0xff, 7)
            last = serial
            for (let i = fresh - 1; i >= 0; i--) {
              const face = bits.get(12 + 5 * i, 4)
              if (face > 5) continue
              clock += bits.get(47 + 16 * i, 16)
              events.push({ type: 'move', move: quarter(face, bits.get(16 + 5 * i, 1)), clock })
            }
            break
          }
          case 0x4: {
            last ??= bits.get(4, 8)
            const cube = readState(bits, 12, 33, 47, 91)
            if (cube) events.push({ type: 'state', cube })
            break
          }
          case 0x5:
            events.push({
              type: 'info',
              model: bits.text(40, 8),
              hardware: `${bits.get(8, 8)}.${bits.get(16, 8)}`,
              firmware: `${bits.get(24, 8)}.${bits.get(32, 8)}`,
            })
            break
          case 0x9:
            events.push({ type: 'battery', level: Math.min(bits.get(8, 8), 100) })
            break
          case 0xd:
            events.push({ type: 'bye' })
        }
        return { events, ask: [] }
      },
    }
  },
}

const gen3: Protocol = {
  name: 'GAN generation 3',
  service: '8653000a-43e6-47b7-9cb0-5fc21d4ae340',
  command: '8653000c-43e6-47b7-9cb0-5fc21d4ae340',
  notify: '8653000b-43e6-47b7-9cb0-5fc21d4ae340',
  request: (what) =>
    what === 'reset' ? message(16, 0x68, 0x05, ...RESET) : message(16, 0x68, { state: 0x01, info: 0x04, battery: 0x07 }[what]),
  open() {
    const queue = new Queue((serial, count) => message(16, 0x68, 0x03, serial, 0, count, 0))
    return {
      sync: () => queue.sync(),
      read(packet) {
        const bits = new Bits(packet)
        const reply: Reply = { events: [], ask: [] }
        const length = bits.get(16, 8)
        if (bits.get(0, 8) !== 0x55 || length === 0) return reply
        switch (bits.get(8, 8)) {
          case 0x01: {
            const face = MASK.indexOf(bits.get(74, 6))
            if (face >= 0) queue.live({ serial: bits.get(56, 8), move: quarter(face, bits.get(72, 2)), clock: bits.le(24, 4) }, reply)
            break
          }
          case 0x06:
            queue.recovered(readHistory(bits, bits.get(24, 8), 32, (length - 1) * 2), reply)
            break
          case 0x02: {
            const cube = readState(bits, 40, 61, 77, 121)
            if (cube) reply.events.push({ type: 'state', cube })
            break
          }
          case 0x07:
            reply.events.push({
              type: 'info',
              model: bits.text(32, 5),
              firmware: `${bits.get(72, 4)}.${bits.get(76, 4)}`,
              hardware: `${bits.get(80, 4)}.${bits.get(84, 4)}`,
            })
            break
          case 0x10:
            reply.events.push({ type: 'battery', level: Math.min(bits.get(24, 8), 100) })
            break
          case 0x11:
            reply.events.push({ type: 'bye' })
        }
        return reply
      },
    }
  },
}

const gen4: Protocol = {
  name: 'GAN generation 4',
  service: '00000010-0000-fff7-fff6-fff5fff4fff0',
  command: '0000fff5-0000-1000-8000-00805f9b34fb',
  notify: '0000fff6-0000-1000-8000-00805f9b34fb',
  request(what) {
    if (what === 'reset') return message(20, 0xd2, 0x0d, ...RESET)
    if (what === 'info') return message(20, 0xdf, 0x03)
    return message(20, 0xdd, 0x04, 0x00, what === 'state' ? 0xed : 0xef)
  },
  open() {
    const queue = new Queue((serial, count) => message(20, 0xd1, 0x04, serial, 0, count, 0))
    let info: Extract<CubeEvent, { type: 'info' }> = { type: 'info' }
    const learn = (part: Partial<typeof info>, reply: Reply) => {
      info = { ...info, ...part }
      if (info.model && info.firmware && info.hardware && info.made) reply.events.push(info)
    }
    return {
      sync: () => queue.sync(),
      read(packet) {
        const bits = new Bits(packet)
        const reply: Reply = { events: [], ask: [] }
        const length = bits.get(8, 8)
        switch (bits.get(0, 8)) {
          case 0x01:
            // Two quick turns can share one packet
            for (let at = 0; at + 72 <= packet.length * 8 && bits.get(at, 8) === 0x01; at += 72) {
              const face = MASK.indexOf(bits.get(at + 66, 6))
              if (face < 0) break
              queue.live({ serial: bits.get(at + 48, 8), move: quarter(face, bits.get(at + 64, 2)), clock: bits.le(at + 16, 4) }, reply)
            }
            break
          case 0xd1:
            queue.recovered(readHistory(bits, bits.get(16, 8), 24, (length - 1) * 2), reply)
            break
          case 0xed: {
            const cube = readState(bits, 32, 53, 69, 113)
            if (cube) reply.events.push({ type: 'state', cube })
            break
          }
          case 0xec:
            reply.events.push(quaternion(bits, 16))
            break
          case 0xef:
            reply.events.push({ type: 'battery', level: Math.min(bits.get(8 + length * 8, 8), 100) })
            break
          case 0xfa: {
            const two = (n: number) => String(n).padStart(2, '0')
            learn({ made: `${bits.le(24, 2)}-${two(bits.get(40, 8))}-${two(bits.get(48, 8))}` }, reply)
            break
          }
          case 0xfc:
            learn({ model: bits.text(24, length - 1) }, reply)
            break
          case 0xfd:
            learn({ firmware: `${bits.get(24, 4)}.${bits.get(28, 4)}` }, reply)
            break
          case 0xfe:
            learn({ hardware: `${bits.get(24, 4)}.${bits.get(28, 4)}` }, reply)
            break
          case 0xea:
            reply.events.push({ type: 'bye' })
        }
        return reply
      },
    }
  },
}

export const PROTOCOLS: readonly Protocol[] = [gen4, gen3, gen2]
