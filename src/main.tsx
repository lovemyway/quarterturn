import './styles/app.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { reconnectKnown } from './bluetooth/link'
import { dress } from './look'

dress()

createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

void reconnectKnown()

// Offline use, once the app runs at its own https address
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.self === window.top && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {})
}
