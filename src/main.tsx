import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/literata/600.css'
import '@fontsource/literata/700.css'
import '@fontsource/manrope/400.css'
import '@fontsource/manrope/600.css'
import '@fontsource/manrope/700.css'
import '@fontsource/ibm-plex-mono/500.css'
import { GameProvider } from './state/GameProvider'
import { App } from './ui/App'
import './ui/styles/index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GameProvider>
      <App />
    </GameProvider>
  </StrictMode>,
)
