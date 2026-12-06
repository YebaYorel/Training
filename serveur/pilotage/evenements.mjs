// Notifications en temps réel du dirigeant + journal « qui a vu quoi ».
//
// 1. Tout ce qui compte passe déjà par le journal chaîné (tracer). On l'écoute : chaque signature, émargement,
//    formulaire rempli, réponse à un questionnaire, demande d'inscription devient un ÉVÉNEMENT, et quand le
//    dernier attendu arrive (« 12/12 »), un second événement « tous ont signé / répondu » est émis.
// 2. Diffusion : flux SSE vers l'interface ouverte + notification « push » sur le téléphone ou l'ordinateur.
//    Push SANS CONTENU (Web Push, RFC 8030/8292) : le service de Google, Mozilla ou Apple ne reçoit qu'un réveil
//    vide ; le téléphone vient ensuite lire l'événement sur NOTRE serveur avec la session du dirigeant.
//    → Aucun nom de stagiaire ne transite chez ces services (RGPD art. 5.1.c et chap. V : seules des
//    métadonnées techniques — heure du réveil — sortent de l'UE).
// 3. Journal des accès (preuve RGPD art. 5.2 et Qualiopi ind. 9, 11) : chaque ouverture d'espace, de document,
//    de formulaire ou de lien de signature par un stagiaire ou un client. Stocké hors du journal chaîné pour
//    pouvoir être PURGÉ (conservation 12 mois) ; chaque journée est SCELLÉE par une empreinte SHA-256 inscrite
//    au journal chaîné : toute modification ultérieure se voit.
import { createHash, createPrivateKey, sign as signer } from 'node:crypto'
import { enregistrer, lire, lister, nouvelId, reglage, regler, supprimer, surTrace, tracer } from './entrepot.mjs'

const E = process.env
const sha = (x) => createHash('sha256').update(x).digest('hex')

/* ====================== 1. Événements ====================== */
const nomDe = (id) => (id ? lire('personne', id)?.nom || 'Un stagiaire' : 'Le client')
const intitule = (id) => lire('formation', id)?.intitule || 'formation'
const DEMI = { matin: 'matin', 'apres-midi': 'après-midi', journee: 'journée' }

const NOTABLES = {
  'signature.signee': (d) => {
    const s = lire('signature', d.signature)
    return { titre: `Signé : ${s?.titre || 'document'} — par ${s?.signe?.nom || s?.signataire?.nom || ''}`, niveau: 'succes', formation: d.formation }
  },
  'formulaire.signe': (d) => evtFormulaire(d, 'a signé'),
  'formulaire.lu': (d) => evtFormulaire(d, 'a lu'),
  'formulaire.rempli': (d) => evtFormulaire(d, 'a rempli'),
  'emargement.signe': (d) => ({ titre: `${nomDe(d.personne)} a émargé (${d.date}, ${DEMI[d.demi] || d.demi}) — ${d.signes}/${d.attendus} — ${intitule(d.formation)}`, niveau: 'info', formation: d.formation }),
  'questionnaire.reponse': (d) => ({ titre: `Réponse reçue : ${d.titre} — ${d.recus}${d.attendus ? '/' + d.attendus : ''}`, niveau: 'info', formation: d.formation }),
  'inscription.demandee': (d) => ({ titre: `Nouvelle demande d’inscription — ${intitule(d.formation)}`, niveau: 'important', formation: d.formation }),
  'connexion.echec': () => ({ titre: 'Tentative de connexion refusée à YEBA Center', niveau: 'alerte' }),
  'veille.propositions': (d) => ({ titre: `Veille réglementaire : ${d.n} nouvelle(s) proposition(s) à examiner`, niveau: 'important', module: 'qualite' }),
  'airtable.quota': (d) => ({ titre: `Quota Airtable : ${d.n} appels sur ${d.garde} ce mois-ci`, niveau: d.n >= d.garde ? 'alerte' : 'important', module: 'reglages' }),
}
function evtFormulaire(d, verbe) {
  const frm = lire('formulaire', d.formulaire)
  return { titre: `${nomDe(d.personne)} ${verbe} « ${frm?.titre || 'document'} » — ${d.recus}/${d.attendus}`, niveau: 'info', formation: d.formation }
}
/** « Tous ont… » : émis une fois, quand le compte atteint le nombre attendu. */
function jalon(action, d) {
  if (action === 'signature.signee') {
    const restantes = lister('signature', (s) => s.formation === d.formation && s.statut === 'a_signer' && s.expire > Date.now()).length
    if (!restantes) return { titre: `Tous les documents à signer de « ${intitule(d.formation)} » sont signés`, niveau: 'succes', formation: d.formation }
  }
  if (action.startsWith('formulaire.') && d.attendus && d.recus >= d.attendus) return { titre: `Tout le monde a répondu : « ${lire('formulaire', d.formulaire)?.titre || 'document'} » (${d.recus}/${d.attendus})`, niveau: 'succes', formation: d.formation }
  if (action === 'emargement.signe' && d.attendus && d.signes >= d.attendus) return { titre: `Émargement complet : ${d.date}, ${DEMI[d.demi] || d.demi} — ${intitule(d.formation)} (${d.signes}/${d.attendus})`, niveau: 'succes', formation: d.formation }
  if (action === 'questionnaire.reponse' && d.attendus && d.recus === d.attendus) return { titre: `Tous les stagiaires ont répondu : ${d.titre} (${d.recus}/${d.attendus})`, niveau: 'succes', formation: d.formation }
  return null
}

const MAX = 500
export function publier(e) {
  const evt = enregistrer('evenement', { id: nouvelId('evt_'), date: new Date().toISOString(), lu: false, ...e })
  const tous = lister('evenement')
  for (const x of tous.slice(0, Math.max(0, tous.length - MAX))) supprimer('evenement', x.id)
  diffuser(evt)
  pousser().catch((err) => console.error('[pilotage] push :', err.message))
  return evt
}

let arrete = null
export function brancher() {
  if (arrete) return
  arrete = surTrace((l) => {
    const f = NOTABLES[l.action]
    if (!f) return
    const d = l.detail || {}
    publier({ type: l.action, ...f(d) })
    const j = jalon(l.action, d)
    if (j) publier({ type: l.action + '.complet', ...j })
  })
}
export const debrancher = () => (arrete?.(), (arrete = null))

export const recents = (n = 50) => lister('evenement').slice(-n).reverse()
export const nonLus = () => lister('evenement', (e) => !e.lu).length
export function marquerLus() {
  for (const e of lister('evenement', (x) => !x.lu)) enregistrer('evenement', { ...e, lu: true })
  return { ok: true }
}

/* ---------- Flux SSE de l'interface ---------- */
const clients = new Set()
export function flux(res) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Connection: 'keep-alive' })
  res.write(`event: etat\ndata: ${JSON.stringify({ nonLus: nonLus() })}\n\n`)
  clients.add(res)
  const battement = setInterval(() => res.write(': battement\n\n'), 25000)
  battement.unref()
  res.on('close', () => (clearInterval(battement), clients.delete(res)))
}
function diffuser(evt) {
  const msg = `event: evenement\ndata: ${JSON.stringify({ ...evt, nonLus: nonLus() })}\n\n`
  for (const c of clients) c.write(msg)
}

/* ====================== 2. Web Push sans contenu (VAPID, ES256) ====================== */
// Clés : « npm run pilotage -- init » affiche PILOTAGE_VAPID_PUBLIC (point P-256 non compressé, base64url)
// et PILOTAGE_VAPID_PRIVE (scalaire d, base64url), à mettre dans .env.
const HOTES_PUSH = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^[a-z0-9-]+\.push\.services\.mozilla\.com$/, /^web\.push\.apple\.com$/, /^[a-z0-9-]+\.notify\.windows\.com$/]
export const pushConfigure = () => !!(E.PILOTAGE_VAPID_PUBLIC && E.PILOTAGE_VAPID_PRIVE)
export const clePublique = () => E.PILOTAGE_VAPID_PUBLIC || null

export function abonner(b) {
  if (!pushConfigure()) throw Object.assign(new Error('Notifications push non configurées : lancez « npm run pilotage -- init » et ajoutez les clés VAPID au .env.'), { code: 503 })
  let u
  try {
    u = new URL(String(b?.endpoint || ''))
  } catch {
    throw Object.assign(new Error('Abonnement invalide.'), { code: 400 })
  }
  // Anti-SSRF : le serveur n'appellera QUE les services de notification connus, en HTTPS.
  if (u.protocol !== 'https:' || !HOTES_PUSH.some((re) => re.test(u.hostname))) throw Object.assign(new Error('Service de notification non reconnu.'), { code: 400 })
  const id = 'push_' + sha(u.href).slice(0, 24)
  enregistrer('abonnementPush', { id, endpoint: u.href, appareil: String(b.appareil || '').slice(0, 80), date: new Date().toISOString() })
  tracer('push.abonnement', { id, hote: u.hostname }, 'dirigeant')
  return { ok: true, id }
}
export function desabonner(id) {
  supprimer('abonnementPush', id)
  return { ok: true }
}
export const abonnements = () => lister('abonnementPush').map(({ endpoint, ...a }) => ({ ...a, hote: new URL(endpoint).hostname }))

const b64u = (b) => Buffer.from(b).toString('base64url')
export function jetonVapid(audience, maintenant = Math.floor(Date.now() / 1000)) {
  const pub = Buffer.from(E.PILOTAGE_VAPID_PUBLIC, 'base64url')
  const cle = createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: E.PILOTAGE_VAPID_PRIVE, x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) }, format: 'jwk' })
  const entete = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))
  const charge = b64u(JSON.stringify({ aud: audience, exp: maintenant + 12 * 3600, sub: /^mailto:[^@\s]+@[^@\s]+$/.test(E.PILOTAGE_VAPID_CONTACT || '') ? E.PILOTAGE_VAPID_CONTACT : (E.PILOTAGE_URL || '').startsWith('https://') ? E.PILOTAGE_URL : 'mailto:contact@yebaformations.re' }))
  const sig = signer('sha256', Buffer.from(`${entete}.${charge}`), { key: cle, dsaEncoding: 'ieee-p1363' })
  return `${entete}.${charge}.${b64u(sig)}`
}
async function pousser() {
  if (!pushConfigure()) return
  for (const a of lister('abonnementPush')) {
    const u = new URL(a.endpoint)
    const r = await fetch(a.endpoint, { method: 'POST', headers: { TTL: '86400', Urgency: 'high', Authorization: `vapid t=${jetonVapid(u.origin)}, k=${E.PILOTAGE_VAPID_PUBLIC}`, 'Content-Length': '0' }, signal: AbortSignal.timeout(10000) }).catch(() => null)
    if (r && (r.status === 404 || r.status === 410)) supprimer('abonnementPush', a.id) // abonnement expiré
  }
}

/* ====================== 3. Journal « qui a vu quoi » ====================== */
const recentsVus = new Map()
/** Une ouverture = une ligne ; la même personne qui recharge la même page dans les 30 minutes ne crée pas de doublon. */
export function vu(ressource, { formation = null, personne = null, qui = 'apprenant', detail = '' } = {}, ip = '') {
  const cle = `${ressource}|${formation}|${personne}|${qui}`
  const t = Date.now()
  if (recentsVus.get(cle) > t - 30 * 60000) return null
  recentsVus.set(cle, t)
  if (recentsVus.size > 5000) recentsVus.clear()
  return enregistrer('consultation', { id: nouvelId('cns_'), date: new Date().toISOString(), ressource: String(ressource).slice(0, 80), formation, personne, qui, detail: String(detail).slice(0, 160), ip: sha('ip:' + ip).slice(0, 16) })
}

export function acces({ formation, personne, depuis } = {}) {
  return lister('consultation', (a) => (!formation || a.formation === formation) && (!personne || a.personne === personne) && (!depuis || a.date >= depuis))
    .reverse()
    .slice(0, 1000)
    .map((a) => ({ ...a, nom: a.personne ? lire('personne', a.personne)?.nom || '' : a.qui === 'client' ? lire('formation', a.formation)?.client?.contact || 'Client' : '', intitule: a.formation ? intitule(a.formation) : '' }))
}

/** Scelle chaque journée close (empreinte au journal chaîné), purge au-delà de 12 mois. */
export function sceller(auj = new Date().toISOString().slice(0, 10)) {
  const scelles = reglage('accesScelles', {})
  const jours = new Set(lister('consultation').map((a) => a.date.slice(0, 10)).filter((j) => j < auj && !scelles[j]))
  for (const j of [...jours].sort()) {
    const lignes = lister('consultation', (a) => a.date.startsWith(j)).sort((a, b) => a.id.localeCompare(b.id))
    scelles[j] = sha(JSON.stringify(lignes))
    tracer('acces.sceau', { jour: j, lignes: lignes.length, empreinte: scelles[j] })
  }
  const limite = new Date(Date.now() - 365 * 86400000).toISOString()
  let purgees = 0
  for (const a of lister('consultation', (x) => x.date < limite)) supprimer('consultation', a.id), purgees++
  for (const j of Object.keys(scelles)) if (j < limite.slice(0, 10)) delete scelles[j]
  regler('accesScelles', scelles)
  return { scellees: jours.size, purgees }
}
/** Vérifie qu'aucune journée scellée n'a été modifiée depuis. */
export function verifierAcces() {
  const scelles = reglage('accesScelles', {})
  const alterees = Object.entries(scelles).filter(([j, e]) => sha(JSON.stringify(lister('consultation', (a) => a.date.startsWith(j)).sort((a, b) => a.id.localeCompare(b.id)))) !== e).map(([j]) => j)
  return { ok: !alterees.length, alterees, jours: Object.keys(scelles).length }
}
