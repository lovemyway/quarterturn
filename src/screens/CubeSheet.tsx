/** Connection, the cube's address, and the few settings there are. */
import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { connect, disconnect, log, markSolved, support, tailOf, useLink, type Support } from '../bluetooth/link'
import { tidyMac } from '../bluetooth/gan'
import { progress, useProgress } from '../store/progress'
import { tempoOf } from '../view/tempo'
import { ui, useUi } from '../store/ui'
import { alignGyro } from '../view/CubeView'
import { canSpeak, sample } from '../voice'

const CANNOT: Record<Exclude<Support, 'ready'>, [string, string]> = {
  framed: ['Bluetooth is off in this preview', 'The page that shows this app does not let it use Bluetooth. Open the app at its own address in Chrome. Everything else works here with the cube on screen.'],
  insecure: ['This address is not secure', 'Browsers only allow Bluetooth on https addresses and on localhost.'],
  ios: ['Safari has no Bluetooth for websites', 'On an iPhone or iPad, open this address in the Bluefy browser. On Android and on a computer, use Chrome or Edge.'],
  missing: ['This browser cannot reach the cube', 'Open this address in Chrome or Edge, on Android or on a computer. Everything else works here with the cube on screen.'],
}

export function CubeSheet() {
  const open = useUi((s) => s.sheet)
  const ask = useLink((s) => s.ask)
  const dialog = useRef<HTMLDialogElement>(null)
  const show = open || ask !== null

  useEffect(() => {
    const d = dialog.current
    if (!d) return
    if (show && !d.open) d.showModal()
    if (!show && d.open) d.close()
  }, [show])

  const close = () => {
    ask?.answer(null)
    ui.setState({ sheet: false })
  }
  return (
    <dialog ref={dialog} className="sheet" aria-label="Your cube" onClose={close} onClick={(e) => e.target === e.currentTarget && close()}>
      <div>
        <button type="button" className="icon" aria-label="Close" onClick={close}><X /></button>
        {ask ? <Address key={ask.wrong ?? ''} {...ask} /> : show && <Connection />}
      </div>
    </dialog>
  )
}

function Connection() {
  const { status, name, battery, model, protocol, mac, error } = useLink()
  const can = support()
  const [synced, setSynced] = useState(false)

  if (status === 'on') {
    return (
      <>
        <h2>{name}</h2>
        <p>{[battery !== null && `Battery ${battery}%`, model].filter(Boolean).join(', ')}</p>
        <h3>If the picture shows other colours than your cube</h3>
        <p>Solve the cube, or take it apart and put it back solved. Then press:</p>
        <button type="button" className="second wide" onClick={() => { void markSolved(); setSynced(true) }}>{synced ? 'Set to solved' : 'My cube is solved now'}</button>
        <h3>If the picture is tilted</h3>
        <p>Hold the cube yellow on top and green in front, and press:</p>
        <button type="button" className="second wide" onClick={alignGyro}>Straighten the picture</button>
        <Options />
        <Details lines={[protocol, mac]} />
        <button type="button" className="second wide" onClick={disconnect}>Disconnect</button>
      </>
    )
  }
  if (can !== 'ready') {
    return (
      <>
        <h2>{CANNOT[can][0]}</h2>
        <p>{CANNOT[can][1]}</p>
        <Options />
      </>
    )
  }
  const busy = status !== 'off'
  return (
    <>
      <h2>Connect your GAN cube</h2>
      <ol className="how">
        <li>Turn any face to wake the cube.</li>
        <li>Close other cube apps. The cube talks to one app at a time.</li>
        <li>Press the button and pick the name that starts with GAN.</li>
      </ol>
      {error && <p className="problem" role="alert">{error}</p>}
      <button type="button" className="primary wide" disabled={busy} onClick={() => void connect()}>
        {{ off: 'Find my cube', searching: 'Pick your cube in the list', connecting: `Connecting to ${name}`, lost: `Looking for ${name}`, on: '' }[status]}
      </button>
      <Options />
      {log.length > 0 && <Details lines={[]} />}
    </>
  )
}

function Address({ name, wrong, answer }: { name: string; wrong: string | null; answer(mac: string | null): void }) {
  const tail = tailOf(name)
  const [text, setText] = useState(wrong ?? '')
  const mac = tidyMac(text)
  const off = mac !== null && tail !== '' && !mac.endsWith(tail)
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (mac) answer(mac) }}>
      <h2>One more thing: the cube’s address</h2>
      <p>
        {name} scrambles what it sends with its own Bluetooth address, and Chrome does not pass that address on by itself.
        You need it once; the app remembers it.
      </p>
      {wrong && <p className="problem" role="alert">No readable answer with {wrong}. Turn a face to wake the cube and check the address.</p>}
      <label htmlFor="mac">Address{tail && `, ends in ${tail}`}</label>
      <input id="mac" value={text} onChange={(e) => setText(e.target.value)} placeholder={`AB:12:34:CD:${tail || '56:78'}`} autoCapitalize="characters" autoComplete="off" spellCheck={false} inputMode="text" />
      {off && <p className="problem">The name of your cube says it should end in {tail}.</p>}
      <button type="submit" className="primary wide" disabled={!mac}>Connect</button>
      <h3>Where to find it</h3>
      <ol className="how">
        <li>Open a new tab and go to <Copy text="chrome://bluetooth-internals/#devices" /></li>
        <li>Press Start Scan and turn a face of the cube.</li>
        <li>Find {name} in the list and copy its address.</li>
      </ol>
      <h3>Or never type it</h3>
      <p>Switch on <Copy text="chrome://flags/#enable-experimental-web-platform-features" />, restart Chrome and connect again. The app then reads the address itself.</p>
    </form>
  )
}

function Copy({ text }: { text: string }) {
  const [done, setDone] = useState(false)
  return (
    <button type="button" className="code" onClick={() => void navigator.clipboard?.writeText(text).then(() => setDone(true)).catch(() => {})}>
      <code>{text}</code>{done ? 'Copied' : 'Copy'}
    </button>
  )
}

function Options() {
  const settings = useProgress((s) => s.settings)
  const row = (key: 'sound' | 'arrows' | 'gyro', text: string) => (
    <label className="switch">
      <span>{text}</span>
      <input type="checkbox" id={`set-${key}`} checked={settings[key]} onChange={(e) => progress.getState().set({ [key]: e.target.checked })} />
    </label>
  )
  return (
    <div className="switches">
      <div className="choice" role="group" aria-label="Colours">
        <span>Colours</span>
        <div className="chips">
          {([['night', 'Night'], ['day', 'Day'], ['lilac', 'Lilac']] as const).map(([id, name]) => (
            <button key={id} type="button" aria-pressed={settings.colours === id} onClick={() => progress.getState().set({ colours: id })}>{name}</button>
          ))}
        </div>
      </div>
      <div className="choice" role="group" aria-label="Speed of demonstrations">
        <span>Speed when moves are shown</span>
        <div className="chips">
          {([[0.5, 'Slow'], [1, 'Normal'], [2, 'Fast']] as const).map(([speed, name]) => (
            <button key={speed} type="button" aria-pressed={settings.tempo === tempoOf(speed)} onClick={() => progress.getState().set({ tempo: tempoOf(speed) })}>{name}</button>
          ))}
        </div>
      </div>
      {canSpeak && (
        <div className="choice" role="group" aria-label="Read moves aloud">
          <span>Read moves aloud</span>
          <div className="chips">
            {([['off', 'Off'], ['words', '“Right side up”'], ['letters', '“R”']] as const).map(([id, name]) => (
              <button key={id} type="button" aria-pressed={settings.voice === id}
                onClick={() => { progress.getState().set({ voice: id }); sample() }}>{name}</button>
            ))}
          </div>
        </div>
      )}
      {row('sound', 'A sound for every turn')}
      {row('arrows', 'Arrows on the cube')}
      {row('gyro', 'Picture follows the cube’s tilt')}
    </div>
  )
}

function Details({ lines }: { lines: string[] }) {
  const [text, setText] = useState('')
  return (
    <details className="tech" onToggle={(e) => e.currentTarget.open && setText([...lines, ...log.map((l) => `${String(l.at).padStart(7)} ${{ in: '<', out: '>', note: '#' }[l.way]} ${l.text}`)].filter(Boolean).join('\n'))}>
      <summary>Technical details</summary>
      <pre>{text}</pre>
      <button type="button" className="second" onClick={() => void navigator.clipboard?.writeText(text).catch(() => {})}>Copy the log</button>
    </details>
  )
}
