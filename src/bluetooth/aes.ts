/** AES-128 for single 16-byte blocks. WebCrypto is async and insists on padding, so it does not fit here. */
const SBOX = new Uint8Array(256)
const INV = new Uint8Array(256)
{
  let p = 1
  let q = 1
  do {
    p ^= ((p << 1) ^ (p & 0x80 ? 0x11b : 0)) & 0xff
    q ^= q << 1
    q ^= q << 2
    q ^= q << 4
    q &= 0xff
    if (q & 0x80) q ^= 0x09
    const x = q ^ ((q << 1) | (q >> 7)) ^ ((q << 2) | (q >> 6)) ^ ((q << 3) | (q >> 5)) ^ ((q << 4) | (q >> 4))
    SBOX[p] = (x ^ 0x63) & 0xff
  } while (p !== 1)
  SBOX[0] = 0x63
  SBOX.forEach((v, i) => (INV[v] = i))
}

const double = (b: number) => ((b << 1) ^ (b & 0x80 ? 0x1b : 0)) & 0xff
const times = (b: number, n: number) => {
  let out = 0
  for (let v = b, k = n; k; k >>= 1, v = double(v)) if (k & 1) out ^= v
  return out
}

function expand(key: Uint8Array): Uint8Array {
  const w = new Uint8Array(176)
  w.set(key)
  let rcon = 1
  for (let i = 16; i < 176; i += 4) {
    let t = [w[i - 4], w[i - 3], w[i - 2], w[i - 1]]
    if (i % 16 === 0) {
      t = [SBOX[t[1]] ^ rcon, SBOX[t[2]], SBOX[t[3]], SBOX[t[0]]]
      rcon = double(rcon)
    }
    for (let j = 0; j < 4; j++) w[i + j] = w[i + j - 16] ^ t[j]
  }
  return w
}

export class Aes {
  private readonly round: Uint8Array

  constructor(key: Uint8Array) {
    this.round = expand(key)
  }

  private addKey(s: Uint8Array, r: number) {
    for (let i = 0; i < 16; i++) s[i] ^= this.round[r * 16 + i]
  }

  encrypt(block: Uint8Array): Uint8Array {
    let s = Uint8Array.from(block)
    this.addKey(s, 0)
    for (let r = 1; r <= 10; r++) {
      const t = new Uint8Array(16)
      for (let i = 0; i < 16; i++) t[i] = SBOX[s[(i + 4 * (i % 4)) % 16]]
      if (r < 10) mix(t, [2, 3, 1, 1])
      s = t
      this.addKey(s, r)
    }
    return s
  }

  decrypt(block: Uint8Array): Uint8Array {
    let s = Uint8Array.from(block)
    this.addKey(s, 10)
    for (let r = 9; r >= 0; r--) {
      const t = new Uint8Array(16)
      for (let i = 0; i < 16; i++) t[(i + 4 * (i % 4)) % 16] = INV[s[i]]
      s = t
      this.addKey(s, r)
      if (r > 0) mix(s, [14, 11, 13, 9])
    }
    return s
  }
}

function mix(s: Uint8Array, m: readonly number[]) {
  for (let c = 0; c < 16; c += 4) {
    const col = s.slice(c, c + 4)
    for (let i = 0; i < 4; i++) {
      s[c + i] = times(col[0], m[(4 - i) % 4]) ^ times(col[1], m[(5 - i) % 4]) ^ times(col[2], m[(6 - i) % 4]) ^ times(col[3], m[(7 - i) % 4])
    }
  }
}
