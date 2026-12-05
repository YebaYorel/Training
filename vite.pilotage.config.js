import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'

// Pilotage YEBA FORMATIONS — application servie par serveur/pilotage (même origine que l'API).
//   npm run pilotage:dev   → http://127.0.0.1:5190 (le moteur doit tourner : PILOTAGE_DEV=1 npm run pilotage)
//   npm run build:pilotage → dist-pilotage/ (servi par le moteur, jamais publié sur le site public)
// Aucune variable d'environnement n'est injectée dans le code du navigateur (envPrefix inexistant).
export default defineConfig({
  root: 'site/pilotage',
  base: '/',
  envPrefix: 'PILOTAGE_NAVIGATEUR_AUCUNE_',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5190,
    strictPort: true,
    proxy: {
      '/api/pilotage': { target: 'http://127.0.0.1:8788' },
      '/p/api': { target: 'http://127.0.0.1:8788' },
    },
  },
  build: {
    outDir: resolve(__dirname, 'dist-pilotage'),
    emptyOutDir: true,
    chunkSizeWarningLimit: 800,
    assetsInlineLimit: 0, // aucune ressource en data: dans le JS (CSP stricte)
  },
})
