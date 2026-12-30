/**
 * A pretend GAN i4 for tests: same services, same encryption, same packets as the real
 * recording in tests/fixtures. Installs itself as navigator.bluetooth.
 */
import { Cipher, PROTOCOLS } from '../src/bluetooth/gan'
import { apply, FACES, solved, type Cube, type Move } from '../src/cube/moves'

const MAC = '0C:3D:5E:BD:A2:6E'
const gen4 = PROTOCOLS[0]
const cipher = new Cipher(MAC)

const CORNERS = [[8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11], [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51]]
const EDGES = [[5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25], [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14]]

class Notify extends EventTarget {
  value: DataView | null = null
  properties = {}
  async startNotifications() { return this }
  send(packet: Uint8Array) {
    this.value = new DataView(cipher.encrypt(packet).buffer as ArrayBuffer)
    this.dispatchEvent(new Event('characteristicvaluechanged'))
  }
}

class FakeCube extends EventTarget {
  name = 'GANi4_A26E'
  id = 'fake'
  cube: Cube = solved()
  serial = 250
  history: { serial: number; face: number; back: boolean }[] = []
  notify = new Notify()
  connected = false
  /** Serial offsets to lose on the way, counted from now */
  lose = 0
  asked: string[] = []
  resets = 0
  timer = 0

  gatt = {
    connect: async () => {
      this.connected = true
      this.timer = window.setInterval(() => this.connected && this.state(), 1000)
      return {
        getPrimaryService: async (uuid: string) => {
          if (uuid !== gen4.service) throw new DOMException('no such service', 'NotFoundError')
          return {
            getCharacteristic: async (id: string) =>
              id === gen4.notify ? this.notify : { properties: { write: true }, writeValueWithResponse: async (d: Uint8Array) => this.command(cipher.decrypt(d)) },
          }
        },
        disconnect: () => this.drop(),
      }
    },
  }

  drop() {
    if (!this.connected) return
    this.connected = false
    clearInterval(this.timer)
    this.dispatchEvent(new Event('gattserverdisconnected'))
  }

  command(m: Uint8Array) {
    this.asked.push(Array.from(m.slice(0, 5), (b) => b.toString(16)).join(' '))
    if (m[0] === 0xd2) { this.cube = solved(); this.resets++ }
    if (m[0] === 0xdd && m[3] === 0xed) this.state()
    if (m[0] === 0xdd && m[3] === 0xef) this.packet([0xef, 2, 0, 73])
    if (m[0] === 0xdf) {
      this.packet([0xfa, 5, 1, 0xe9, 0x07, 12, 11])
      this.packet([0xfc, 6, 1, ...'GANi4'].map((c) => (typeof c === 'string' ? c.charCodeAt(0) : c)))
      this.packet([0xfd, 2, 1, 0x1c])
      this.packet([0xfe, 2, 1, 0x10])
    }
    if (m[0] === 0xd1) {
      const [, , from, , count] = m
      const out = [0xd1, 1 + count / 2, from]
      for (let i = 0; i < count; i += 2) out.push((this.nibble(from - i) << 4) | this.nibble(from - i - 1))
      setTimeout(() => this.packet(out), 15)
    }
  }

  nibble(serial: number) {
    const t = this.history.find((h) => h.serial === (serial & 0xff))
    return t ? ([1, 5, 3, 0, 4, 2][t.face] << 1) | (t.back ? 1 : 0) : 0
  }

  packet(bytes: number[]) {
    const p = new Uint8Array(20)
    p.set(bytes)
    if (this.connected) this.notify.send(p)
  }

  state() {
    const bits: number[] = []
    const put = (v: number, n: number) => { for (let i = n - 1; i >= 0; i--) bits.push((v >> i) & 1) }
    const read = (spots: number[][]) => spots.map((spot) => {
      const ids = spot.map((i) => this.cube[i])
      const piece = spots.findIndex((s) => s.includes(ids[0]))
      return [piece, ids.indexOf(spots[piece][0])]
    })
    const c = read(CORNERS)
    const e = read(EDGES)
    put(0xed, 8); put(18, 8); put(this.serial & 0xff, 8); put(0, 8)
    c.slice(0, 7).forEach(([p]) => put(p, 3))
    c.slice(0, 7).forEach(([, o]) => put(o, 2))
    put(0, 2)
    e.slice(0, 11).forEach(([p]) => put(p, 4))
    e.slice(0, 11).forEach(([, o]) => put(o, 1))
    while (bits.length % 8) bits.push(0)
    this.packet(Array.from({ length: bits.length / 8 }, (_, i) => parseInt(bits.slice(i * 8, i * 8 + 8).join(''), 2)))
  }

  /** Report how it is held: a unit quaternion, x red, y blue, z white */
  tilt(x: number, y: number, z: number, w: number) {
    const whole = [w, x, y, z].flatMap((v) => {
      const n = Math.round(Math.abs(v) * 0x7fff) | (v < 0 ? 0x8000 : 0)
      return [n >> 8, n & 255]
    })
    this.packet([0xec, 16, ...whole])
  }

  /** Turn a face the way a hand does */
  turn(move: Move) {
    const face = FACES.indexOf(move[0] as 'U')
    const back = move.endsWith("'")
    this.cube = apply(this.cube, [move])
    this.serial = (this.serial + 1) & 0xff
    this.history = [...this.history, { serial: this.serial, face, back }].slice(-40)
    if (this.lose > 0) { this.lose--; return }
    const t = Math.round(performance.now()) + 123456
    this.packet([0x01, 7, t & 255, (t >> 8) & 255, (t >> 16) & 255, (t >> 24) & 255, this.serial, 0, (back ? 0x40 : 0) | [2, 32, 8, 1, 16, 4][face]])
  }
}

const fake = new FakeCube()
Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: { requestDevice: async () => fake } })
Object.assign(window, { fake })
