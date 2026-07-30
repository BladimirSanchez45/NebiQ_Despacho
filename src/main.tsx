import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './nebiq/styles.css'
import App from './nebiq/app'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
