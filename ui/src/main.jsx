import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import './i18n/config'   // initialises i18next (reads persisted language)

// Apply persisted accessibility settings to <body> before first render
// so there is no flash of wrong text-size or motion.
;(function applyStoredSettings() {
  try {
    const raw = localStorage.getItem('fitnet-settings')
    if (!raw) return
    const { state } = JSON.parse(raw)
    // Text size — set CSS variable on root (avoids flash of default size)
    const size = typeof state?.textSize === 'number' ? state.textSize : 16
    document.documentElement.style.setProperty('--font-size', `${size}px`)
    document.documentElement.style.setProperty('--slider-pct', `${((size - 12) / 10) * 100}%`)
    if (state?.reduceMotion !== undefined)
      document.body.setAttribute('data-reduce-motion', state.reduceMotion ? 'true' : 'false')
    if (state?.colorBlindMode !== undefined)
      document.body.setAttribute('data-colorblind', state.colorBlindMode ? 'true' : 'false')
    if (state?.tunnelVision !== undefined)
      document.body.setAttribute('data-tunnel-vision', state.tunnelVision ? 'true' : 'false')
  } catch { /* localStorage blocked — ignore */ }
})()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
