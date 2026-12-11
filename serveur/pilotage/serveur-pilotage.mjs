#!/usr/bin/env node
// Serveur Pilotage YEBA FORMATIONS — séparé du serveur de licences YEBA Studio :
// il contient des données personnelles (stagiaires, clients), le serveur Studio n'en contient aucune.
// À héberger dans l'UE (VPS OVH ou Scaleway), derrière un proxy HTTPS (Caddy ou Nginx).
//
//   npm run pilotage -- init     → génère la phrase de passe hachée, le secret 2FA et le secret de signature
//   npm run pilotage             → démarre le serveur (port 8788 par défaut), sauvegarde automatique toutes les 24 h
//   npm run pilotage -- sauvegarde → sauvegarde immédiate de la base (14 dernières conservées)
import { createServer } from 'node:http'
import { createInterface } from 'node:readline/promises'
import { randomBytes, generateKeyPairSync } from 'node:crypto'
import * as db from './entrepot.mjs'
import * as S from './securite.mjs'
import * as EV from './evenements.mjs'
import * as VE from './veille.mjs'
import { routerPilotage, servirAppli } from './routes.mjs'

const E = process.env
const PORT = Number(E.PILOTAGE_PORT || 8788)

function adresseClient(req) {
  if (E.PROXY_DE_CONFIANCE === '1') {
    const chaine = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean)
    if (chaine.length) return chaine[chaine.length - 1]
  }
  return req.socket.remoteAddress || 'inconnu'
}

function erreurJson(res, e) {
  if (res.headersSent) return res.end()
  const code = Number.isInteger(e.code) && e.code >= 400 && e.code < 600 ? e.code : 500
  if (code === 500) console.error('[pilotage]', e)
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'" })
  res.end(JSON.stringify({ erreur: code === 500 ? 'Erreur interne.' : e.message }))
}

export function demarrerPilotage(port = PORT, hote = E.HOTE || '127.0.0.1') {
  if (!E.PILOTAGE_SECRET || E.PILOTAGE_SECRET.length < 32) throw new Error('PILOTAGE_SECRET manquant (32 caractères minimum) : lancez « npm run pilotage -- init ».')
  db.ouvrir()
  EV.brancher() // signatures, émargements, questionnaires → notifications en temps réel (écran + téléphone)
  const serveur = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://local')
      const ip = adresseClient(req)
      if (url.pathname.startsWith('/api/pilotage/') || url.pathname.startsWith('/p/api/') || url.pathname.startsWith('/p/doc/')) {
        if ((await routerPilotage(req, res, url, ip)) === false) erreurJson(res, { code: 404, message: 'Introuvable.' })
        return
      }
      if (servirAppli(req, res, url)) return
      erreurJson(res, { code: 404, message: 'Introuvable.' })
    } catch (e) {
      erreurJson(res, e)
    }
  })
  serveur.headersTimeout = 10000
  serveur.requestTimeout = 0 // flux en direct (SSE) et segments audio : délais gérés route par route
  serveur.timeout = 0
  // Sauvegarde quotidienne (et une au démarrage) : un centre d'une personne ne peut pas perdre ses preuves Qualiopi
  if (E.PILOTAGE_BASE !== ':memory:' && E.PILOTAGE_SAUVEGARDE_AUTO !== '0') {
    const sauver = () => {
      try {
        db.sauvegarder()
      } catch (e) {
        console.error('[pilotage] sauvegarde impossible :', e.message)
      }
    }
    sauver()
    const minuterie = setInterval(sauver, 24 * 3600 * 1000)
    minuterie.unref()
    serveur.on('close', () => clearInterval(minuterie))
  }
  // Tâches quotidiennes : sceau du journal des consultations (preuve RGPD/Qualiopi) et veille réglementaire.
  // La veille ne fait que PROPOSER : rien n'entre au registre sans l'acceptation du dirigeant.
  if (E.PILOTAGE_BASE !== ':memory:') {
    const quotidien = async () => {
      try {
        EV.sceller()
      } catch (e) {
        console.error('[pilotage] sceau des consultations :', e.message)
      }
      if (E.PILOTAGE_VEILLE_AUTO === '0') return
      try {
        await VE.collecter()
      } catch (e) {
        console.error('[pilotage] veille :', e.message)
      }
    }
    const premier = setTimeout(quotidien, 60 * 1000)
    const minuterie = setInterval(quotidien, 24 * 3600 * 1000)
    premier.unref()
    minuterie.unref()
    serveur.on('close', () => (clearTimeout(premier), clearInterval(minuterie)))
  }
  serveur.on('close', () => EV.debrancher())
  return new Promise((ok) => serveur.listen(port, hote, () => ok(serveur)))
}

/** Assistant d'initialisation : rien n'est écrit sur disque, les valeurs s'affichent pour être copiées dans .env. */
async function initialiser() {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  console.log('\nInitialisation du Pilotage — les valeurs ci-dessous vont dans le fichier .env du serveur (jamais dans Git).\n')
  let mdp = ''
  while (mdp.length < 12) mdp = await rl.question('Phrase de passe du dirigeant (12 caractères minimum) : ')
  rl.close()
  const secretTotp = S.nouveauSecretTotp()
  const libelle = encodeURIComponent('YEBA Pilotage')
  console.log(`\nPILOTAGE_MOT_DE_PASSE_HASH=${await S.hacherMotDePasse(mdp)}`)
  console.log(`PILOTAGE_TOTP_SECRET=${secretTotp}`)
  console.log(`PILOTAGE_SECRET=${randomBytes(32).toString('base64url')}`)
  console.log(`\nDans votre application d'authentification (Aegis, 2FAS, Google Authenticator…), ajoutez :`)
  console.log(`otpauth://totp/${libelle}?secret=${secretTotp}&issuer=${libelle}&digits=6&period=30\n`)
  // Clés VAPID (notifications sur téléphone, sans contenu : aucun nom ne transite par Google/Apple/Mozilla)
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const jwk = publicKey.export({ format: 'jwk' })
  const brut = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')])
  console.log(`PILOTAGE_VAPID_PUBLIC=${brut.toString('base64url')}`)
  console.log(`PILOTAGE_VAPID_PRIVE=${privateKey.export({ format: 'jwk' }).d}`)
  console.log(`PILOTAGE_VAPID_CONTACT=mailto:votre-adresse-de-contact (à compléter)\n`)
}

if (process.argv[1]?.endsWith('serveur-pilotage.mjs')) {
  if (process.argv[2] === 'init') await initialiser()
  else if (process.argv[2] === 'sauvegarde') {
    db.ouvrir()
    console.log('Sauvegarde : ' + db.sauvegarder(process.argv[3]))
    db.fermer()
  }
  else
    demarrerPilotage().then(() =>
      console.log(`Pilotage YEBA sur le port ${PORT} — IA ${E.MISTRAL_API_KEY ? 'active' : 'non configurée'}, e-mails ${E.BREVO_API_KEY ? 'Brevo' : 'fichiers .eml'}, agenda ${E.AGENDA_ICS_URL ? 'branché' : 'non branché'}.`),
    )
}
