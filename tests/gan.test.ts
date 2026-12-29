import { describe, expect, it } from 'vitest'
import recording from './fixtures/gan-i4.json'
import { Aes } from '../src/bluetooth/aes'
import { Cipher, PROTOCOLS, tidyMac, type CubeEvent } from '../src/bluetooth/gan'
import { apply, equal, solved, toFacelets } from '../src/cube/moves'

const hex = (text: string) => Uint8Array.from(text.match(/../g)!, (h) => parseInt(h, 16))
const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase()
const gen4 = PROTOCOLS[0]
const cipher = new Cipher(recording.mac)
const plain = recording.packets.map(([, data]) => cipher.decrypt(hex(data as string)))

function replay(packets: Uint8Array[], answer?: (ask: Uint8Array) => Uint8Array[]) {
  const session = gen4.open()
  const events: CubeEvent[] = []
  const handle = (packet: Uint8Array) => {
    const reply = session.read(packet)
    events.push(...reply.events)
    for (const ask of reply.ask) answer?.(ask).forEach(handle)
  }
  packets.forEach(handle)
  return events
}

const moves = (events: CubeEvent[]) => events.flatMap((e) => (e.type === 'move' ? [e.move] : []))

describe('aes', () => {
  it('matches the FIPS-197 example', () => {
    // given
    const aes = new Aes(hex('000102030405060708090a0b0c0d0e0f'))
    const text = hex('00112233445566778899aabbccddeeff')
    // when
    const cipherText = aes.encrypt(text)
    // then
    expect(toHex(cipherText)).toBe('69C4E0D86A7B0430D8CDB78070B4C55A')
    expect(aes.decrypt(cipherText)).toEqual(text)
  })
})

describe('a real GAN i4', () => {
  it('is read correctly, turn by turn', () => {
    // when
    const events = replay(plain)
    // then
    expect(moves(events)).toEqual(recording.moves)
    expect(events.flatMap((e) => (e.type === 'state' ? [toFacelets(e.cube)] : [])).slice(1)).toEqual(recording.facelets)
    expect(events.find((e) => e.type === 'battery')).toEqual({ type: 'battery', level: 37 })
    expect(events.find((e) => e.type === 'info')).toEqual({
      type: 'info', model: 'GANi4', firmware: '1.12', hardware: '1.0', made: '2025-12-11',
    })
    expect(events.filter((e) => e.type === 'gyro').length).toBe(111)
  })

  it('agrees with our own move engine', () => {
    // given
    let cube = solved()
    let checked = 0
    // when
    const events = replay(plain)
    // then
    for (const e of events) {
      if (e.type === 'move') cube = apply(cube, [e.move])
      if (e.type === 'state') {
        expect(equal(cube, e.cube)).toBe(true)
        checked++
      }
    }
    expect(checked).toBe(12)
  })

  it('is asked in the exact bytes the recording used', () => {
    const sent = (['state', 'battery', 'info'] as const).map((r) => toHex(cipher.encrypt(gen4.request(r))))
    expect(sent).toEqual(recording.writes.slice(0, 3))
  })

  it('gets lost turns back from the history, in order', () => {
    // given
    const turns = plain.filter((p) => p[0] === 0x01)
    const lost = new Set([5, 6, 7, 20])
    const bySerial = new Map(turns.map((p) => [p[6], p]))
    const nibble = [1, 5, 3, 0, 4, 2]
    const history = (ask: Uint8Array) => {
      const [, , serial, , count] = ask
      const out = new Uint8Array(20)
      out.set([0xd1, 1 + count / 2, serial])
      for (let i = 0; i < count; i++) {
        const p = bySerial.get((serial - i) & 0xff)
        if (!p) continue
        const face = [2, 32, 8, 1, 16, 4].indexOf(p[8] & 0x3f)
        const value = (nibble[face] << 1) | (p[8] >> 6)
        out[3 + (i >> 1)] |= i % 2 === 0 ? value << 4 : value
      }
      return [out]
    }
    // when
    const events = replay(turns.filter((_, i) => !lost.has(i)), history)
    // then
    expect(moves(events)).toEqual(recording.moves)
  })

  it('cannot be read with the wrong address', () => {
    const wrong = new Cipher('0C:3D:5E:BD:A2:6F')
    const events = replay(recording.packets.map(([, data]) => wrong.decrypt(hex(data as string))))
    expect(events.some((e) => e.type === 'state')).toBe(false)
  })
})

it('tidies addresses', () => {
  expect(tidyMac(' 0c-3d-5e-bd-a2-6e ')).toBe('0C:3D:5E:BD:A2:6E')
  expect(tidyMac('0C:3D')).toBeNull()
})
