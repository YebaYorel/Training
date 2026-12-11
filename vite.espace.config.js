import { defineConfig, loadEnv } from 'vite'
import { writeFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { resolve } from 'node:path'

// YEBA Studio — logiciel vendu aux organismes de formation (démo, essai, espace client chiffré).
//   npm run studio:dev      → http://127.0.0.1:5180 (données fictives)
//   npm run espace:apercu   → un fichier HTML autonome de DÉMONSTRATION (données fictives uniquement)
// L'ancien mode interne « Espace YEBA » (lecture d'Airtable par un proxy local) est abandonné le 2026-12-06 :
// le centre de contrôle d'Aurélien est l'artifact « Pilotage ». Aucun jeton Airtable n'est plus lu ici.
const ENTETES = {
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '') // variables SANS préfixe VITE_ : jamais injectées dans le code client
  const publiee = mode === 'studio' || mode === 'apercu'
  return {
    root: 'site/espace',
    base: './',
    envPrefix: 'VITE_STUDIO_', // seules VITE_STUDIO_API / VITE_STUDIO_* (non secrètes) sont exposées au navigateur
    plugins: [
      react(),
      {
        name: 'csp-api',
        // Autorise le serveur YEBA Studio (paiement, IA) dans la politique de sécurité, s'il est configuré
        transformIndexHtml: (html) => (env.VITE_STUDIO_API ? html.replace("connect-src 'self'", `connect-src 'self' ${new URL(env.VITE_STUDIO_API).origin}`) : html),
      },
      {
        // En ligne (dist/studio/), le .htaccess du site imposerait connect-src 'self' et bloquerait le serveur
        // YEBA Studio (paiement, licences, IA). Ce dossier reçoit donc sa propre politique : identique, plus la
        // seule origine du serveur YEBA Studio si elle est configurée.
        name: 'htaccess-studio',
        apply: 'build',
        closeBundle() {
          if (mode !== 'studio') return
          const api = env.VITE_STUDIO_API ? ' ' + new URL(env.VITE_STUDIO_API).origin : ''
          const csp = `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'${api}; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'; upgrade-insecure-requests`
          writeFileSync(
            resolve(__dirname, 'dist/studio/.htaccess'),
            `# Généré par vite.espace.config.js : politique de sécurité propre au logiciel YEBA Studio\n<IfModule mod_headers.c>\n  Header always set Content-Security-Policy "${csp}"\n  Header always set Referrer-Policy "no-referrer"\n  Header always set Cache-Control "no-store"\n</IfModule>\n`,
          )
        },
      },
      ...(mode === 'apercu' ? [viteSingleFile()] : [])],
    // Versions PUBLIQUES (démo, essai) : les modèles du Pack Qualiopi sont remplacés par leur seul sommaire,
    // car tout code envoyé au navigateur est lisible. Le texte complet n'est que dans la version client.
    resolve: publiee ? { alias: [{ find: /^\.\/modeles-qualiopi\.js$/, replacement: resolve(__dirname, 'site/espace/src/modeles-qualiopi-demo.js') }] } : undefined,
    server: {
      host: '127.0.0.1',
      port: 5180,
      strictPort: true,
      cors: false,
      headers: ENTETES,
    },
    build: {
      outDir: resolve(__dirname, mode === 'apercu' ? 'apercu-espace' : mode === 'studio' ? 'dist/studio' : mode === 'client' ? 'dist-client' : 'dist-espace'),
      emptyOutDir: true,
      chunkSizeWarningLimit: 700,
    },
  }
})
