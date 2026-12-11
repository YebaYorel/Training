import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/montserrat/700.css'
import '@fontsource/montserrat/800.css'
import '@fontsource/inter/400.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import './pilotage.css'
import { Notifications, Chargement } from './ui.jsx'
import { appliquerPreferences, lirePreferences } from './Accessibilite.jsx'

// Deux applications, un seul code : /p/ = stagiaires (téléphone, sans compte), le reste = dirigeant.
// Le code du dirigeant n'est jamais chargé sur le téléphone d'un stagiaire (découpage en morceaux séparés).
const Apprenant = lazy(() => import('./apprenant/Apprenant.jsx'))
const Application = lazy(() => import('./App.jsx'))
const estApprenant = location.pathname.startsWith('/p/')
appliquerPreferences(lirePreferences()) // taille du texte et contraste choisis sur cet appareil

createRoot(document.getElementById('racine')).render(
  <StrictMode>
    <Notifications>
      <Suspense fallback={<Chargement />}>{estApprenant ? <Apprenant /> : <Application />}</Suspense>
    </Notifications>
  </StrictMode>,
)
