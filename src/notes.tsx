import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { SpeakerNotesView } from './components/SpeakerNotesView'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SpeakerNotesView />
  </StrictMode>,
)
