import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './index.css'

// Ask the browser to keep BrickVault's data even under storage pressure.
if (navigator.storage?.persist) {
  void navigator.storage.persisted().then((persisted) => {
    if (!persisted) void navigator.storage.persist().catch(() => {})
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
