/** Finds the cube, keeps it connected and feeds its turns into the app. */
import { create } from 'zustand'
import { live } from '../store/live'
import { solved } from '../cube/moves'
import { Cipher, isMac, PROTOCOLS, type CubeEvent, type Protocol, type Request } from './gan'

type Status = 'off' | 'searching' | 'connecting' | 'on' | 'lost'

interface LinkState {
  status: Status
  name: string
  battery: number | null
  model: string
  protocol: string
  mac: string
  error: string
  /** Set while the app waits for the cube's address to be typed in */
  ask: { name: string; wrong: string | null; answer(mac: string | null): void } | null
}

export const useLink = create<LinkState>(() => ({
  status: 'off', name: '', battery: null, model: '', protocol: '', mac: '', error: '', ask: null,
}))
const set = useLink.setState

// ---------------------------------------------------------------- what this browser can do

export type Support = 'ready' | 'framed' | 'insecure' | 'ios' | 'missing'

export function support(): Support {
  if (typeof navigator === 'undefined') return 'missing'
  let framed = false
  try {
    framed = window.self !== window.top
  } catch {
    framed = true
  }
  const allowed = (document as { featurePolicy?: { allowsFeature(name: string): boolean } }).featurePolicy?.allowsFeature('bluetooth') ?? true
  if (framed && !allowed) return 'framed'
  if ('bluetooth' in navigator) return 'ready'
  if (!window.isSecureContext) return 'insecure'
  if (framed) return 'framed'
  const { userAgent, maxTouchPoints } = navigator as Navigator
  return /iPhone|iPad|iPod/.test(userAgent) || (/Mac/.test(userAgent) && maxTouchPoints > 1) ? 'ios' : 'missing'
}

// ---------------------------------------------------------------- packet log

export interface LogLine {
  at: number
  way: 'in' | 'out' | 'note'
  text: string
}
export const log: LogLine[] = []
const began = performance.now()
const note = (way: LogLine['way'], text: string) => {
  log.push({ at: Math.round(performance.now() - began), way, text })
  if (log.length > 400) log.splice(0, 100)
}
const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')

// ---------------------------------------------------------------- the cube's address

const KEY = 'quarterturn:address:'
const saved = (name: string) => {
  try {
    const mac = localStorage.getItem(KEY + name)
    return mac && isMac(mac) ? mac : null
  } catch {
    return null
  }
}
const save = (name: string, mac: string) => {
  try {
    localStorage.setItem(KEY + name, mac)
  } catch {
    /* asked again next time */
  }
}

/** GAN cubes broadcast their address under company ids 0x0001, 0x0101 … 0xFF01 */
const COMPANIES = Array.from({ length: 256 }, (_, i) => (i << 8) | 0x01)

function fromAdvert(data: BluetoothManufacturerData | DataView): string | null {
  let view: DataView | undefined
  // Bluefy on iOS hands over the bare bytes, company id included
  if (data instanceof DataView) view = new DataView(data.buffer, data.byteOffset + 2, Math.min(9, data.byteLength - 2))
  else {
    const id = COMPANIES.find((c) => data.has(c))
    const found = id === undefined ? undefined : data.get(id)
    if (found) view = new DataView(found.buffer, found.byteOffset, Math.min(9, found.byteLength))
  }
  if (!view || view.byteLength < 6) return null
  const bytes = Array.from({ length: 6 }, (_, i) => view.getUint8(view.byteLength - 1 - i))
  return bytes.map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(':')
}

/** Only possible with Chrome's experimental web platform features switched on */
function listen(device: BluetoothDevice, wait = 5000): Promise<string | null> {
  if (typeof device.watchAdvertisements !== 'function') return Promise.resolve(null)
  return new Promise((resolve) => {
    const stop = new AbortController()
    const finish = (mac: string | null) => {
      clearTimeout(timer)
      device.removeEventListener('advertisementreceived', heard)
      stop.abort()
      resolve(mac)
    }
    const heard = (event: Event) => {
      // The first packets are often empty
      const mac = fromAdvert((event as BluetoothAdvertisingEvent).manufacturerData)
      if (mac) finish(mac)
    }
    const timer = setTimeout(() => finish(null), wait)
    device.addEventListener('advertisementreceived', heard)
    device.watchAdvertisements({ signal: stop.signal }).catch(() => finish(null))
  })
}

/** "GANi4_A26E" ends with the last two bytes of the address */
export const tailOf = (name: string) => /_([0-9A-F]{2})([0-9A-F]{2})$/i.exec(name)?.slice(1).join(':').toUpperCase() ?? ''

const typed = (name: string, wrong: string | null) =>
  new Promise<string | null>((resolve) => {
    set({ ask: { name, wrong, answer: (mac) => (set({ ask: null }), resolve(mac)) } })
  })

// ---------------------------------------------------------------- connection

type Gyro = Extract<CubeEvent, { type: 'gyro' }>
const gyros = new Set<(q: Gyro) => void>()
let tilt: Gyro | null = null
/** How the cube was held last. Null without a cube, or with one that does not say. */
export const tiltNow = () => tilt
export const onGyro = (listener: (q: Gyro) => void) => {
  gyros.add(listener)
  return () => void gyros.delete(listener)
}

interface Session {
  device: BluetoothDevice
  send(what: Request): Promise<void>
  close(): void
}
let session: Session | null = null
let leaving = false
let awake: WakeLockSentinel | null = null

/** Hands are on the cube, not on the screen: keep the phone from going dark */
async function stayAwake() {
  try {
    if (document.visibilityState === 'visible' && session) awake = await navigator.wakeLock.request('screen')
  } catch {
    /* not available, or battery saver is on */
  }
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => void stayAwake())

const plain = (error: unknown) => (error instanceof Error ? error.message : String(error))

async function open(device: BluetoothDevice, mac: string): Promise<'ok' | 'silent'> {
  const name = device.name ?? 'GAN cube'
  const cipher = new Cipher(mac)
  const server = await device.gatt!.connect()
  let protocol: Protocol | undefined
  let service: BluetoothRemoteGATTService | undefined
  try {
    for (const p of PROTOCOLS) {
      service = await server.getPrimaryService(p.service).catch(() => undefined)
      if (service) {
        protocol = p
        break
      }
    }
    if (!protocol || !service) throw new Error(`${name} does not offer a protocol this app knows.`)
    const command = await service.getCharacteristic(protocol.command)
    const notify = await service.getCharacteristic(protocol.notify)
    const reader = protocol.open()

    // Bluetooth allows one operation at a time
    let queue = Promise.resolve()
    const write = (message: Uint8Array) => {
      queue = queue
        .then(() => {
          note('out', hex(message))
          const data = cipher.encrypt(message) as Uint8Array<ArrayBuffer>
          return command.properties.write ? command.writeValueWithResponse(data) : command.writeValueWithoutResponse(data)
        })
        .catch((error) => note('note', `write failed: ${plain(error)}`))
      return queue
    }

    let heard = false
    let first: () => void = () => {}
    const proof = new Promise<boolean>((resolve) => {
      first = () => resolve(true)
      setTimeout(() => resolve(false), 4000)
    })

    const receive = () => {
      const value = notify.value
      if (!value || value.byteLength < 16) return
      const packet = cipher.decrypt(new Uint8Array(value.buffer, value.byteOffset, value.byteLength))
      const { events, ask } = reader.read(packet)
      ask.forEach(write)
      if (events[0]?.type !== 'gyro') note('in', `${hex(packet)} ${events.map((e) => (e.type === 'move' ? e.move : e.type)).join(' ') || '?'}`)
      for (const event of events) {
        switch (event.type) {
          case 'state':
            // Only a correct key turns noise into a possible cube
            if (!heard) live.jump(event.cube)
            else if (live.check(event.cube)) reader.sync()
            heard = true
            first()
            break
          case 'move':
            if (heard) live.turn(event.move, event.clock)
            break
          case 'gyro':
            if (!heard) break
            tilt = event
            gyros.forEach((g) => g(event))
            break
          case 'battery':
            if (heard) set({ battery: event.level })
            break
          case 'info':
            if (heard) set({ model: `${event.model ?? ''} firmware ${event.firmware ?? '?'}`.trim() })
            break
          case 'bye':
            server.disconnect()
        }
      }
    }

    let poll: ReturnType<typeof setInterval> | undefined
    const gone = () => {
      clearInterval(poll)
      notify.removeEventListener('characteristicvaluechanged', receive)
      device.removeEventListener('gattserverdisconnected', gone)
      session = null
      tilt = null
      void awake?.release().catch(() => {})
      awake = null
      note('note', 'disconnected')
      if (heard && !leaving) void again(device, mac)
    }

    notify.addEventListener('characteristicvaluechanged', receive)
    device.addEventListener('gattserverdisconnected', gone)
    await notify.startNotifications()
    session = {
      device,
      send: (what) => write(protocol!.request(what)),
      close: () => server.disconnect(),
    }
    void session.send('state')
    if (!(await proof)) {
      note('note', 'no readable state: wrong address, or the cube is asleep')
      device.removeEventListener('gattserverdisconnected', gone)
      gone()
      server.disconnect()
      return 'silent'
    }
    void session?.send('info')
    void session?.send('battery')
    poll = setInterval(() => void session?.send('battery'), 60_000)
    set({ status: 'on', name, protocol: protocol.name, mac, error: '' })
    note('note', `connected to ${name}, ${protocol.name}`)
    void stayAwake()
    return 'ok'
  } catch (error) {
    server.disconnect()
    throw error
  }
}

/** Cubes nap after a while and phones wander off: try to get back without asking */
async function again(device: BluetoothDevice, mac: string) {
  set({ status: 'lost' })
  for (const pause of [600, 1500, 3000, 6000, 12_000]) {
    await new Promise((r) => setTimeout(r, pause))
    if (useLink.getState().status !== 'lost') return
    try {
      if ((await open(device, mac)) === 'ok') return
    } catch (error) {
      note('note', `reconnect failed: ${plain(error)}`)
    }
  }
  if (useLink.getState().status === 'lost') set({ status: 'off', error: 'The cube went to sleep. Turn a face and connect again.' })
}

async function join(device: BluetoothDevice) {
  const name = device.name ?? 'GAN cube'
  set({ status: 'connecting', name, error: '', battery: null })
  const remembered = saved(name)
  let mac = remembered ?? (await listen(device))
  note('note', mac ? `address ${remembered ? 'remembered' : 'read from the broadcast'}` : 'address not available from the browser')
  let wrong: string | null = null
  for (;;) {
    mac ??= await typed(name, wrong)
    if (!mac) {
      set({ status: 'off' })
      return
    }
    if ((await open(device, mac)) === 'ok') {
      save(name, mac)
      return
    }
    wrong = mac
    mac = null
  }
}

export async function connect() {
  leaving = false
  set({ status: 'searching', error: '' })
  try {
    const device = await navigator.bluetooth.requestDevice({
      filters: [{ namePrefix: 'GAN' }, { namePrefix: 'MG' }],
      optionalServices: PROTOCOLS.map((p) => p.service),
      optionalManufacturerData: COMPANIES,
    })
    await join(device)
  } catch (error) {
    note('note', plain(error))
    const cancelled = error instanceof DOMException && error.name === 'NotFoundError'
    set({
      status: 'off',
      ask: null,
      error: cancelled ? '' : `Could not connect: ${plain(error)}. Close other cube apps, turn a face to wake the cube and try again.`,
    })
  }
}

/** Some browsers remember which devices a site may use. Then no picker is needed. */
export async function reconnectKnown() {
  if (support() !== 'ready' || typeof navigator.bluetooth.getDevices !== 'function') return
  try {
    const device = (await navigator.bluetooth.getDevices()).find((d) => d.name && saved(d.name))
    if (!device || useLink.getState().status !== 'off') return
    leaving = false
    set({ status: 'connecting', name: device.name! })
    if ((await open(device, saved(device.name!)!)) !== 'ok') set({ status: 'off' })
  } catch {
    set({ status: 'off' })
  }
}

export function disconnect() {
  leaving = true
  set({ status: 'off', battery: null })
  session?.close()
}

/** Tell the cube that it is solved right now */
export async function markSolved() {
  live.jump(solved())
  await session?.send('reset')
  await session?.send('state')
}
