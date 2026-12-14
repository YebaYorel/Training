// Routes HTTP du moteur Pilotage.
//   /api/pilotage/*  : réservé au dirigeant (session + double authentification + en-tête anti-CSRF)
//   /p/*             : pages publiques des apprenants (liens et QR codes signés, aucun compte)
//   /                : l'application (fichiers statiques de dist-pilotage/)
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { extname, join, normalize, resolve } from 'node:path'
import QRCode from 'qrcode'
import * as db from './entrepot.mjs'
import * as S from './securite.mjs'
import * as Q from './qualiopi.mjs'
import * as QS from './questionnaires.mjs'
import * as D from './direct.mjs'
import * as T from './taches.mjs'
import * as F from './facturation.mjs'
import * as CRM from './crm.mjs'
import * as IA from './ia.mjs'
import * as ENV from './envois.mjs'
import * as CO from './connecteurs.mjs'
import * as DOC from './documents.mjs'
import * as AUD from './audits.mjs'
import * as SD from './session-docs.mjs'
import * as SIG from './signature.mjs'
import * as QUA from './qualite.mjs'
import * as ADM from './administratif.mjs'
import * as DIA from './diagnostic.mjs'
import * as AT from './airtable.mjs'
import * as EV from './evenements.mjs'
import * as PA from './paraphe.mjs'
import * as FO from './formulaires.mjs'
import * as PR from './presence.mjs'
import * as PC from './parcours.mjs'
import * as AL from './alertes.mjs'
import * as RV from './revue.mjs'
import * as VE from './veille.mjs'
import * as TEST from './bac-a-sable.mjs'

const E = process.env
const RACINE_APPLI = resolve(E.PILOTAGE_APPLI || 'dist-pilotage')
const FICHIERS = () => resolve(E.PILOTAGE_FICHIERS || 'donnees-pilotage/fichiers')
const URL_PUBLIQUE = () => (E.PILOTAGE_URL || 'http://127.0.0.1:8788').replace(/\/$/, '')

const ENTETES = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=()',
  ...(E.PILOTAGE_DEV === '1' ? {} : { 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' }),
}
const CSP_APPLI = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
const CSP_DOCUMENT = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'self'; sandbox allow-modals"

function envoyer(res, code, corps, type = 'application/json; charset=utf-8', extra = {}) {
  res.writeHead(code, { ...ENTETES, 'Cache-Control': 'no-store', 'Content-Type': type, ...extra, ...(type.startsWith('application/json') ? { 'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'" } : {}) })
  res.end(type.startsWith('application/json') ? JSON.stringify(corps) : corps)
}
const json = (res, corps, code = 200) => envoyer(res, code, corps)
const erreur = (code, message) => Object.assign(new Error(message), { code })

async function lireCorps(req, max) {
  const morceaux = []
  let taille = 0
  for await (const m of req) {
    taille += m.length
    if (taille > max) throw erreur(413, 'Fichier ou requête trop volumineux.')
    morceaux.push(m)
  }
  return Buffer.concat(morceaux)
}
async function lireJson(req, max = 256 * 1024) {
  if (!String(req.headers['content-type'] || '').startsWith('application/json')) throw erreur(415, 'JSON attendu.')
  try {
    return JSON.parse((await lireCorps(req, max)).toString('utf8') || '{}')
  } catch (e) {
    if (e.code === 413) throw e
    throw erreur(400, 'JSON invalide.')
  }
}

/* ---------- Images : contrôle par signature binaire, suppression des métadonnées de localisation ---------- */
function typeImage(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp'
  if (b.toString('latin1', 0, 4) === '%PDF') return 'application/pdf'
  return null
}
/** Retire les segments EXIF/XMP d'un JPEG (coordonnées GPS du téléphone) : RGPD, minimisation. */
export function sansExif(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return b
  const morceaux = [b.subarray(0, 2)]
  let p = 2
  while (p + 4 <= b.length && b[p] === 0xff) {
    const marqueur = b[p + 1]
    if (marqueur === 0xda) break // début des données d'image
    const l = b.readUInt16BE(p + 2)
    if (marqueur !== 0xe1) morceaux.push(b.subarray(p, p + 2 + l))
    p += 2 + l
  }
  morceaux.push(b.subarray(p))
  return Buffer.concat(morceaux)
}

function stockerFichier(octets, type, meta, acteur = 'dirigeant') {
  const id = db.nouvelId('fic_')
  mkdirSync(FICHIERS(), { recursive: true, mode: 0o700 })
  writeFileSync(join(FICHIERS(), id), octets, { mode: 0o600 })
  const empreinte = createHash('sha256').update(octets).digest('hex')
  db.enregistrer('fichier', { id, type, taille: octets.length, empreinte, ...meta })
  db.tracer('fichier.depose', { fichier: id, empreinte, ...meta }, acteur)
  return { id, empreinte }
}

/* ---------- Accès dirigeant ---------- */
function exigerDirigeant(req) {
  if (!S.sessionValide(req)) throw erreur(401, 'Session expirée : reconnectez-vous.')
  if (!['GET', 'HEAD'].includes(req.method)) {
    if (req.headers['x-pilotage'] !== '1') throw erreur(403, 'Requête refusée (protection CSRF).')
    const o = req.headers.origin
    if (o && o !== URL_PUBLIQUE() && !(E.PILOTAGE_DEV === '1' && /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(o))) throw erreur(403, 'Origine refusée.')
  }
}

async function connexion(req, res, ip) {
  if (!S.limite('cnx:' + ip, 5, 15 * 60000) || !S.limite('cnx:tous', 30, 15 * 60000)) throw erreur(429, 'Trop de tentatives : patientez 15 minutes.')
  if (!E.PILOTAGE_MOT_DE_PASSE_HASH) throw erreur(503, 'Moteur non initialisé : lancez « npm run pilotage -- init ».')
  const b = await lireJson(req, 4096)
  const okMdp = await S.verifierMotDePasse(String(b.motDePasse || ''), E.PILOTAGE_MOT_DE_PASSE_HASH)
  if (!E.PILOTAGE_TOTP_SECRET && E.PILOTAGE_DEV !== '1') throw erreur(503, 'Double authentification non configurée : lancez « npm run pilotage -- init ».')
  // Le code 2FA n'est vérifié (et donc consommé, anti-rejeu) qu'après une phrase de passe correcte
  const okCode = okMdp && (E.PILOTAGE_TOTP_SECRET ? S.verifierTotp(E.PILOTAGE_TOTP_SECRET, String(b.code || '')) : true)
  if (!okMdp || !okCode) {
    db.tracer('connexion.echec', { ip: createHash('sha256').update(ip).digest('hex').slice(0, 12) }, 'inconnu')
    throw erreur(401, 'Identifiants incorrects.')
  }
  const jeton = S.ouvrirSession()
  db.tracer('connexion', {}, 'dirigeant')
  envoyer(res, 200, JSON.stringify({ ok: true }), 'application/json; charset=utf-8', { 'Set-Cookie': S.cookieSession(jeton) })
}

/* ---------- Tableau de bord ---------- */
function tableau() {
  const auj = Q.aujourdhui()
  const demain = new Date(Date.parse(auj + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10)
  const formations = db.lister('formation', (f) => f.statut !== 'annulee')
  const enrichies = formations.map((f) => {
    const c = Q.controler(f, auj)
    const { debut, fin } = Q.bornes(f)
    return { id: f.id, intitule: f.intitule, type: f.type, modalite: f.modalite, debut, fin, lieu: f.lieu, client: f.client?.nom || f.centre?.nom || '', apprenants: (f.apprenants || []).length, score: c.score, retards: c.retards.length, bloquants: c.bloquants.length, marqueBlanche: !!f.marqueBlanche }
  })
  const factures = db.lister('facture')
  const annee = auj.slice(0, 4)
  const emises = factures.filter((x) => x.statut !== 'brouillon' && x.date?.startsWith(annee))
  const reponses = db.lister('reponse', (r) => r.type === 'chaud')
  const notes = reponses.map((r) => r.reponses.global).filter((v) => v !== undefined)
  return {
    aujourdhui: auj,
    demain,
    taches: { aujourdhui: T.tachesDu(auj, auj), demain: T.tachesDu(demain, auj) },
    formations: {
      enCours: enrichies.filter((f) => f.debut && f.debut <= auj && f.fin >= auj),
      aVenir: enrichies.filter((f) => f.debut > auj).sort((a, b) => a.debut.localeCompare(b.debut)).slice(0, 8),
      aSolder: enrichies.filter((f) => f.fin && f.fin < auj && (f.retards || f.bloquants)).slice(0, 8),
    },
    chiffres: {
      caEmis: Math.round(emises.reduce((s, x) => s + x.ht, 0)),
      encaisse: Math.round(emises.reduce((s, x) => s + (x.encaisse || 0), 0)),
      resteDu: Math.round(emises.filter((x) => x.statut !== 'payee').reduce((s, x) => s + (x.reste ?? x.ttc), 0)),
      brouillons: factures.filter((x) => x.statut === 'brouillon').length,
      satisfaction: notes.length ? Math.round((notes.filter((v) => v >= 3).length / notes.length) * 100) : null,
      formationsAnnee: enrichies.filter((f) => f.debut?.startsWith(annee)).length,
      stagiairesAnnee: enrichies.filter((f) => f.debut?.startsWith(annee)).reduce((s, f) => s + f.apprenants, 0),
      conformiteMoyenne: enrichies.length ? Math.round(enrichies.reduce((s, f) => s + f.score, 0) / enrichies.length) : 100,
    },
    envoisAValider: ENV.aValider().length,
    voyants: AL.voyants(auj),
    evenementsNonLus: EV.nonLus(),
    synchro: db.reglage('derniereSynchro'),
  }
}

/* ---------- Formations ---------- */
function nettoyerFormation(b, existante = {}) {
  const f = { ...existante }
  if (b.intitule !== undefined) f.intitule = S.texte(b.intitule, 200)
  if (b.type !== undefined) f.type = Q.TYPES[b.type] ? b.type : 'continue'
  if (b.financement !== undefined) f.financement = Q.FINANCEMENTS[b.financement] ? b.financement : 'entreprise'
  if (b.modalite !== undefined) f.modalite = Q.MODALITES[b.modalite] ? b.modalite : 'presentiel'
  for (const k of ['lieu', 'horaires', 'lienVisio', 'notes', 'materiel', 'modalitesEvaluation']) if (b[k] !== undefined) f[k] = S.texte(b[k], 600)
  for (const k of ['contenu', 'moyens', 'prerequis']) if (b[k] !== undefined) f[k] = S.texte(b[k], 4000)
  if (b.tauxDistanciel !== undefined) f.tauxDistanciel = b.tauxDistanciel === null || b.tauxDistanciel === '' ? null : S.nombre(b.tauxDistanciel, 0, 100)
  if (b.effectif !== undefined) f.effectif = S.nombre(b.effectif, 0, 500)
  if (b.airtableSession !== undefined) f.airtableSession = AT.REC.test(b.airtableSession || '') ? b.airtableSession : null // lien SESSIONS Airtable
  if (b.inscription !== undefined) f.inscription = { ouverte: !!b.inscription?.ouverte, places: S.nombre(b.inscription?.places, 0, 500) }
  if (b.lienVisio && !/^https:\/\/meet\.google\.com\/[a-z-]+$/.test(f.lienVisio)) f.lienVisio = ''
  for (const k of ['debut', 'fin']) if (b[k] !== undefined) f[k] = S.DATE.test(b[k]) ? b[k] : null
  if (b.statut !== undefined) f.statut = ['prevue', 'en_cours', 'terminee', 'annulee'].includes(b.statut) ? b.statut : 'prevue'
  if (b.marqueBlanche !== undefined) f.marqueBlanche = !!b.marqueBlanche
  if (b.heures !== undefined) f.heures = S.nombre(b.heures, 0, 2000)
  if (b.objectifs !== undefined) f.objectifs = [].concat(b.objectifs).map((o) => S.texte(o, 400)).filter(Boolean).slice(0, 12)
  if (b.tarif !== undefined) f.tarif = { unite: ['heure', 'jour', 'forfait', 'stagiaire'].includes(b.tarif.unite) ? b.tarif.unite : 'heure', montant: S.nombre(b.tarif.montant, 0, 1e6) }
  for (const k of ['client', 'centre']) if (b[k] !== undefined) f[k] = b[k] ? Object.fromEntries(['nom', 'contact', 'email', 'telephone', 'adresse', 'siret'].map((x) => [x, S.texte(b[k][x], 200)])) : null
  // Client public (mairie, collectivité) : facture déposée sur Chorus Pro (SIRET de l'entité, code service, n° d'engagement)
  if (f.client && b.client) {
    f.client.public = !!b.client.public
    if (b.client.chorus) f.client.chorus = { siret: S.texte(b.client.chorus.siret, 20).replace(/\D/g, '').slice(0, 14), codeService: S.texte(b.client.chorus.codeService, 100), engagement: S.texte(b.client.chorus.engagement, 50) }
  }
  if (b.contrat !== undefined) f.contrat = { reference: S.texte(b.contrat?.reference, 120), paye: b.contrat?.paye === true ? true : b.contrat?.paye === false ? false : null }
  if (b.jours !== undefined) f.jours = [].concat(b.jours).slice(0, 260).filter((j) => S.DATE.test(j.date)).map((j) => ({ date: j.date, debut: /^\d{2}:\d{2}$/.test(j.debut) ? j.debut : '', fin: /^\d{2}:\d{2}$/.test(j.fin) ? j.fin : '', pauses: /^(\d{2}:\d{2}-\d{2}:\d{2})(,\d{2}:\d{2}-\d{2}:\d{2})*$/.test(String(j.pauses || '').replace(/\s/g, '')) ? String(j.pauses).replace(/\s/g, '') : '', ...(j.absente ? { absente: true } : {}) }))
  if (b.referentiel !== undefined) f.referentiel = b.referentiel ? { type: S.texte(b.referentiel.type, 20), code: S.texte(b.referentiel.code, 40) } : null
  return f
}

function detailFormation(f) {
  const personnes = (f.apprenants || []).map((id) => db.lire('personne', id)).filter(Boolean).map((p) => ({ id: p.id, nom: p.nom, email: p.email, entreprise: p.entreprise, image: p.image || null }))
  return {
    ...f,
    personnes,
    controle: Q.controler(f),
    // Émargements électroniques des stagiaires (depuis leur téléphone), en plus des photos de feuilles papier
    emargementsE: db.lister('emargementE', (e) => e.formation === f.id, { test: true }).map(({ date, demi, personne, nom, heure }) => ({ date, demi, personne, nom, heure })),
    questionnaires: db.lister('questionnaire', (x) => x.formation === f.id, { test: true }).map((x) => ({ id: x.id, type: x.type, titre: x.titre, reponses: db.lister('reponse', (r) => r.questionnaire === x.id, { test: true }).length, lien: `${URL_PUBLIQUE()}/p/?q=${S.signer('q', x.id, x.type === 'froid' ? 180 : 30)}` })),
    porte: { lien: lienPorteFormation(f), id: f.porte || null, cible: f.porte ? db.lire('questionnaire', f.porte)?.titre || null : null, salle: D.salleOuverte(f.id)?.code || null },
    emargements: db.lister('fichier', (x) => x.formation === f.id && x.categorie === 'emargement').map(({ id, date, demi, empreinte, cree, presents }) => ({ id, date, demi, empreinte, cree, presents: presents || null })),
    seances: db.lister('seance', (x) => x.formation === f.id),
    factures: db.lister('facture', (x) => x.formation === f.id).map(({ id, numero, statut, ht, echeance, reste }) => ({ id, numero, statut, ht, echeance, reste })),
    documents: documentsFormation(f),
    signatures: db.lister('signature', (x) => x.formation === f.id && x.statut !== 'remplacee').map(({ html, ...x }) => ({ ...x, signe: x.signe ? { nom: x.signe.nom, date: x.signe.date } : null })),
    priseEnCharge: ADM.dossierDe(f.id),
  }
}

/** Documents de session : lesquels s'appliquent, et ce qui manque pour chacun (par stagiaire si besoin). */
function documentsFormation(f) {
  const personnes = (f.apprenants || []).map((id) => db.lire('personne', id)).filter(Boolean)
  return SD.documentsApplicables(f).map((type) => {
    const d = SD.DOCUMENTS[type]
    return {
      type,
      titre: d.titre,
      parPersonne: d.parPersonne,
      signable: !!d.signable,
      manques: d.parPersonne ? (personnes.length ? [] : ['Aucun stagiaire inscrit']) : SD.manques(type, avecDossier(f)),
      personnes: d.parPersonne ? personnes.map((p) => ({ id: p.id, nom: p.nom, manques: SD.manques(type, avecDossier(f), p) })) : [],
    }
  })
}
const avecDossier = (f) => ({ ...f, priseEnCharge: ADM.dossierDe(f.id) })

/* ---------- Accès signés (espace stagiaire / client, signature) ---------- */
function lienAcces(f, personneId) {
  const existant = db.lister('acces', (a) => a.formation === f.id && (a.personne || null) === (personneId || null) && !a.revoque).pop()
  const a = existant || db.enregistrer('acces', { id: db.nouvelId('acc_'), formation: f.id, personne: personneId || null })
  return `${URL_PUBLIQUE()}/p/?e=${S.signer('e', a.id, 180)}`
}
function accesDepuis(jeton) {
  const id = S.verifierJeton(jeton, 'e')
  const a = id && db.lire('acces', id)
  const f = a && !a.revoque && db.lire('formation', a.formation)
  if (!f || f.statut === 'annulee') throw erreur(404, 'Ce lien n’est plus actif.')
  if (a.personne && !(f.apprenants || []).includes(a.personne)) throw erreur(404, 'Ce lien n’est plus actif.')
  return { a, f, p: a.personne ? db.lire('personne', a.personne) : null }
}
/** Documents visibles depuis l'espace : uniquement ceux qui sont complets ; attestation et certificat après la fin. */
function documentsEspace(f, p) {
  const types = SD.documentsApplicables(f).filter((t) => (p ? t !== 'convention' : !['contrat', 'convocation', 'attestation', 'certificat'].includes(t)))
  return types.filter((t) => !SD.manques(t, avecDossier(f), SD.DOCUMENTS[t].parPersonne ? p : null).length).map((t) => ({ type: t, titre: SD.DOCUMENTS[t].titre }))
}
function servirDocument(res, url, contenu, nom) {
  if (url.searchParams.get('format') === 'texte') return envoyer(res, 200, SD.enTexte(contenu), 'text/plain; charset=utf-8')
  if (url.searchParams.get('format') === 'pdf') {
    return DOC.versPdf(contenu).then((pdf) => (pdf ? envoyer(res, 200, pdf, 'application/pdf', { 'Content-Disposition': `attachment; filename="${nom}.pdf"` }) : envoyer(res, 200, contenu, 'text/html; charset=utf-8', { 'Content-Security-Policy': CSP_DOCUMENT, 'X-Frame-Options': 'SAMEORIGIN' })))
  }
  return envoyer(res, 200, contenu, 'text/html; charset=utf-8', { 'Content-Security-Policy': CSP_DOCUMENT, 'X-Frame-Options': 'SAMEORIGIN' })
}
const nomFichier = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'document'

/* ---------- Inscriptions en ligne (sessions inter) ---------- */
function sessionsOuvertes() {
  const auj = Q.aujourdhui()
  return db
    .lister('formation', (f) => f.type === 'inter' && f.inscription?.ouverte && !f.marqueBlanche && f.statut !== 'annulee')
    .map((f) => ({ f, ...Q.bornes(f) }))
    .filter((x) => x.debut && x.debut > auj)
    .map(({ f, debut, fin }) => {
      const enAttente = db.lister('inscription', (i) => i.formation === f.id && i.statut === 'a_traiter').length
      const restantes = Math.max(0, (f.inscription.places || 0) - (f.apprenants || []).length)
      return { id: f.id, intitule: f.intitule, debut, fin, lieu: f.modalite === 'distanciel' ? 'À distance' : f.lieu || '', modalite: Q.MODALITES[f.modalite] || '', heures: F.heuresRealisees(f), objectifs: f.objectifs || [], tarif: f.tarif?.montant ? f.tarif : null, placesRestantes: restantes, listeAttente: restantes === 0, demandesEnCours: enAttente }
    })
    .sort((a, b) => a.debut.localeCompare(b.debut))
}

/* ---------- QR permanents (« portes ») ----------
   Un QR qui ne change jamais, à coller dans le PowerPoint : il ouvre ce que le formateur a ouvert À CET INSTANT
   (salle en direct en priorité, sinon le questionnaire désigné), et sinon une page d'attente qui se met à jour seule.
   • portée « f » : QR d'UNE formation (respecte la marque blanche) ;
   • portée « g » : QR GÉNÉRAL de l'organisme, réutilisable dans tous les supports YEBA (révocable : version). */
const DUREE_PORTE = 730 // jours
const versionPorte = () => db.reglage('porteVersion', 1)
const lienPorte = (portee, id) => `${URL_PUBLIQUE()}/p/?${portee === 'g' ? 'g' : 'f'}=${S.signer(portee, id, DUREE_PORTE)}`
// Le lien est figé une fois créé : le même QR peut être collé dans tous les supports (valable 2 ans, renouvelable).
function lienPorteGenerale() {
  const v = versionPorte()
  const memo = db.reglage('porteLien', null)
  if (memo?.version === v && memo.expire > Date.now() + 30 * 86400000) return memo.lien
  const lien = lienPorte('g', 'salle-v' + v)
  db.regler('porteLien', { version: v, lien, expire: Date.now() + DUREE_PORTE * 86400000 })
  return lien
}
function lienPorteFormation(f) {
  if (f.porteLien?.expire > Date.now() + 30 * 86400000) return f.porteLien.lien
  const lien = lienPorte('f', f.id)
  db.modifier('formation', f.id, (x) => { x.porteLien = { lien, expire: Date.now() + DUREE_PORTE * 86400000 } })
  return lien
}

function ouvrirPorte(jeton) {
  let formation = null
  let qid = null
  const idF = S.verifierJeton(jeton, 'f')
  if (idF) {
    formation = db.lire('formation', idF)
    if (!formation || formation.statut === 'annulee') throw erreur(404, 'Ce QR code n’est plus actif.')
    qid = formation.porte || null
  } else {
    const idG = S.verifierJeton(jeton, 'g')
    if (!idG || idG !== 'salle-v' + versionPorte()) throw erreur(404, 'Ce QR code n’est plus actif.')
    qid = db.reglage('porteGenerale', null)
  }
  const s = D.salleOuverte(formation?.id || null)
  if (s) return { salle: s.code, cle: 'salle:' + s.code, titre: s.titre, marque: s.marque }
  const qst = qid && db.lire('questionnaire', qid)
  if (qst?.ouvert) {
    const fq = db.lire('formation', qst.formation)
    return { q: S.signer('q', qst.id, qst.type === 'froid' ? 180 : 30), cle: 'q:' + qst.id, titre: qst.titre, marque: !fq?.marqueBlanche }
  }
  // Page d'attente : marque YEBA seulement si l'on sait que ce n'est pas une formation en marque blanche
  return { attente: true, titre: formation ? formation.intitule : null, marque: formation ? !formation.marqueBlanche : false }
}

const OPTIONS_QR = { margin: 2, errorCorrectionLevel: 'M', color: { dark: '#1B3A6B', light: '#FFFFFF' } }

/* ---------- Routeur ---------- */
export async function routerPilotage(req, res, url, ip) {
  const p = url.pathname
  const m = (re) => re.exec(p)
  const methode = req.method
  let r

  /* ===== Public : apprenants ===== */
  if (p.startsWith('/p/') && p !== '/p/') {
    // Une salle de formation partage souvent UNE adresse IP (Wi-Fi) : limites calibrées pour 30 stagiaires.
    const porte = /^\/p\/api\/porte\//.test(p)
    if (!S.limite((porte ? 'porte:' : 'pub:') + ip, porte ? 30000 : 4000, 3600000)) throw erreur(429, 'Trop de requêtes.')
    if ((r = m(/^\/p\/api\/porte\/([^/]+)$/)) && methode === 'GET') return json(res, ouvrirPorte(decodeURIComponent(r[1])))
    if ((r = m(/^\/p\/api\/q\/([^/]+)$/))) {
      const id = S.verifierJeton(decodeURIComponent(r[1]), 'q')
      const qst = id && db.lire('questionnaire', id)
      if (!qst || !qst.ouvert) throw erreur(404, 'Ce questionnaire n’est plus disponible.')
      const f = db.lire('formation', qst.formation)
      if (methode === 'GET') EV.vu('questionnaire', { formation: qst.formation, detail: qst.titre }, ip)
      if (methode === 'GET') return json(res, { titre: qst.titre, type: qst.type, marque: !f?.marqueBlanche, formation: f?.intitule, questions: qst.questions.map(({ bonne, explication, ...x }) => x) })
      if (methode === 'POST') {
        if (!S.limite('rep:' + ip + ':' + id, 5, 3600000)) throw erreur(429, 'Vous avez déjà répondu plusieurs fois.')
        const b = await lireJson(req, 64 * 1024)
        const v = QS.validerReponses(qst, b.reponses)
        if (v.erreur) throw erreur(400, v.erreur)
        QS.enregistrerReponse(qst, S.texte(b.participant, 60) || 'Anonyme', v.reponses)
        const cle = Q.piecePourQuestionnaire[qst.type]
        if (cle) db.modifier('formation', qst.formation, (x) => ((x.pieces ||= {})[cle] = { ...(x.pieces[cle] || {}), recu: (x.pieces[cle]?.recu || 0) + 1 }))
        db.tracer('questionnaire.reponse', { questionnaire: qst.id, formation: qst.formation, titre: qst.titre, recus: db.lister('reponse', (x) => x.questionnaire === qst.id, { test: true }).length, attendus: ['entreprise', 'financeur'].includes(qst.type) ? 0 : (f?.apprenants || []).length }, 'apprenant')
        return json(res, { ok: true, merci: 'Merci ! Vos réponses sont enregistrées.' })
      }
    }
    if ((r = m(/^\/p\/api\/salle\/([A-Za-z0-9]{6})\/rejoindre$/)) && methode === 'POST') {
      if (!S.limite('join:' + ip, 150, 600000)) throw erreur(429, 'Trop de tentatives.') // 887 millions de codes : 150 essais / 10 min ne permettent pas de deviner une salle
      const b = await lireJson(req, 2048)
      return json(res, D.rejoindre(r[1], b.pseudo))
    }
    if ((r = m(/^\/p\/api\/salle\/([A-Za-z0-9]{6})\/flux$/)) && methode === 'GET') {
      if (!D.ecouter(r[1], url.searchParams.get('p'), res)) throw erreur(404, 'Salle introuvable.')
      return
    }
    if ((r = m(/^\/p\/api\/salle\/([A-Za-z0-9]{6})\/avatar$/)) && methode === 'POST') {
      const b = await lireJson(req, 1024)
      return json(res, D.choisirAvatar(r[1], String(b.p || ''), b.avatar))
    }
    if ((r = m(/^\/p\/api\/salle\/([A-Za-z0-9]{6})\/repondre$/)) && methode === 'POST') {
      const b = await lireJson(req, 32 * 1024)
      return json(res, D.repondre(r[1], String(b.p || ''), b.reponse))
    }
    if (p === '/p/api/site' && methode === 'GET') return json(res, publicationSite())

    // Signature électronique : lecture du document figé, puis signature
    if ((r = m(/^\/p\/(?:api\/signature|doc\/s)\/([^/]+)$/))) {
      const id = S.verifierJeton(decodeURIComponent(r[1]), 's')
      const sig = id && db.lire('signature', id)
      if (!sig || sig.statut === 'remplacee' || sig.statut === 'annulee') throw erreur(404, 'Ce lien de signature n’est plus valable.')
      if (methode === 'GET') EV.vu(p.startsWith('/p/doc/') ? 'document-a-signer' : 'signature', { formation: sig.formation, personne: sig.personne, qui: sig.personne ? 'apprenant' : 'client', detail: sig.titre }, ip)
      if (p.startsWith('/p/doc/') && methode === 'GET') return servirDocument(res, url, SIG.documentSigne(sig), nomFichier(sig.titre))
      if (methode === 'GET') return json(res, SIG.vuePublique(sig))
      if (methode === 'POST') {
        if (!S.limite('sig:' + ip, 10, 3600000) || !S.limite('sig:' + id, 10, 3600000)) throw erreur(429, 'Trop de tentatives : réessayez dans une heure.')
        const b = await lireJson(req, 220 * 1024)
        SIG.signer(sig, b, { ip, navigateur: req.headers['user-agent'] || '' })
        return json(res, { ok: true, ...SIG.vuePublique(db.lire('signature', id)) })
      }
    }
    // Espace stagiaire / client : dates, lieu, documents, signatures en attente
    if ((r = m(/^\/p\/api\/espace\/([^/]+)$/)) && methode === 'GET') {
      const { f, p: pers } = accesDepuis(decodeURIComponent(r[1]))
      EV.vu('espace', { formation: f.id, personne: pers?.id || null, qui: pers ? 'apprenant' : 'client' }, ip)
      const o = SD.organisme()
      const blanche = SD.sousTraitance(f) || !!f.marqueBlanche
      const sigs = db.lister('signature', (x) => x.formation === f.id && x.statut === 'a_signer' && x.expire > Date.now() && (pers ? x.personne === pers.id : !x.personne)).map((x) => ({ titre: x.titre, lien: `/p/?s=${S.signer('s', x.id, Math.max(1, Math.ceil((x.expire - Date.now()) / 86400000)))}` }))
      return json(res, {
        marque: !blanche,
        organisme: blanche ? f.centre?.nom || '' : o.nom,
        bonjour: pers ? pers.nom : f.client?.contact || f.client?.nom || '',
        formation: { intitule: f.intitule, ...Q.bornes(f), jours: (f.jours || []).filter((j) => !j.absente).map(({ date, debut, fin, pauses }) => ({ date, debut, fin, pauses })), lieu: f.modalite === 'distanciel' ? 'À distance' : f.lieu || '', lienVisio: f.modalite !== 'presentiel' ? f.lienVisio || '' : '', objectifs: f.objectifs || [] },
        contact: blanche ? null : { nom: o.representant || '', email: o.email || '', telephone: o.telephone || '', referentHandicap: o.referentHandicap || '', referentContact: o.referentContact || '' },
        documents: documentsEspace(f, pers).map((d) => ({ ...d, lien: `/p/doc/e/${encodeURIComponent(r[1])}/${d.type}` })),
        signatures: sigs,
        aFaire: pers ? db.lister('formulaire', (x) => x.formation === f.id && x.statut === 'ouvert' && x.destinataires.includes(pers.id)).map((x) => ({ id: x.id, titre: x.titre, action: x.action, actionLibelle: FO.ACTIONS[x.action], echeance: x.echeance, fait: !!FO.reponseDe(x.id, pers.id) })) : [],
        emargement: pers ? PR.etatDuJour(f, pers.id) : [],
      })
    }
    // Émargement électronique du stagiaire (demi-journée en cours, plage horaire saisie par le dirigeant)
    if ((r = m(/^\/p\/api\/espace\/([^/]+)\/emarger$/)) && methode === 'POST') {
      const { f, p: pers } = accesDepuis(decodeURIComponent(r[1]))
      if (!pers) throw erreur(403, 'Lien personnel du stagiaire requis.')
      if (!S.limite('emg:' + pers.id, 10, 3600000)) throw erreur(429, 'Trop de tentatives.')
      const b = await lireJson(req, 220 * 1024)
      const e = PR.emarger(f, pers, b, { ip })
      return json(res, { ok: true, signes: e.signes, attendus: e.attendus, emargement: PR.etatDuJour(db.lire('formation', f.id), pers.id) }, 201)
    }
    // Documents à lire, signer, remplir (formulaire en ligne ou PDF remplissable)
    if ((r = m(/^\/p\/api\/espace\/([^/]+)\/formulaire\/(frm_[A-Za-z0-9_-]+)$/))) {
      const { f, p: pers } = accesDepuis(decodeURIComponent(r[1]))
      const frm = db.lire('formulaire', r[2])
      if (!pers || !frm || frm.formation !== f.id || !frm.destinataires.includes(pers.id)) throw erreur(404, 'Document indisponible.')
      if (methode === 'GET') {
        EV.vu('formulaire', { formation: f.id, personne: pers.id, detail: frm.titre }, ip)
        return json(res, FO.vuePublique(frm, pers))
      }
      if (methode === 'POST') {
        if (!S.limite('frm:' + pers.id, 20, 3600000)) throw erreur(429, 'Trop de tentatives.')
        const b = await lireJson(req, 300 * 1024)
        await FO.repondre(frm, pers, b, { ip, navigateur: req.headers['user-agent'] || '', lirePdf: (id) => readFileSync(join(FICHIERS(), db.lire('fichier', id).id)), stocker: (o) => stockerFichier(o, 'application/pdf', { formation: f.id, categorie: 'formulaire', formulaire: frm.id, personne: pers.id }, 'apprenant').id })
        return json(res, { ok: true, ...FO.vuePublique(db.lire('formulaire', frm.id), pers) }, 201)
      }
    }
    if ((r = m(/^\/p\/doc\/e\/([^/]+)\/fo\/(frm_[A-Za-z0-9_-]+)$/)) && methode === 'GET') {
      const { f, p: pers } = accesDepuis(decodeURIComponent(r[1]))
      const frm = db.lire('formulaire', r[2])
      if (!pers || !frm?.pdf || frm.formation !== f.id || !frm.destinataires.includes(pers.id)) throw erreur(404, 'Document indisponible.')
      EV.vu('document', { formation: f.id, personne: pers.id, detail: frm.titre }, ip)
      return envoyer(res, 200, readFileSync(join(FICHIERS(), frm.pdf.fichier)), 'application/pdf', { 'Content-Security-Policy': "default-src 'none'; sandbox", 'Content-Disposition': `inline; filename="${nomFichier(frm.titre)}.pdf"` })
    }
    if ((r = m(/^\/p\/doc\/e\/([^/]+)\/([a-z]{4,20})$/)) && methode === 'GET') {
      const { f, p: pers } = accesDepuis(decodeURIComponent(r[1]))
      if (!documentsEspace(f, pers).some((d) => d.type === r[2])) throw erreur(404, 'Document indisponible.')
      EV.vu('document', { formation: f.id, personne: pers?.id || null, qui: pers ? 'apprenant' : 'client', detail: SD.DOCUMENTS[r[2]].titre }, ip)
      if (r[2] === 'convention' || r[2] === 'contrat') {
        const sig = db.lister('signature', (x) => x.formation === f.id && x.document === r[2] && x.statut === 'signee' && (pers ? x.personne === pers.id : !x.personne)).pop()
        if (sig) return servirDocument(res, url, SIG.documentSigne(sig), nomFichier(sig.titre))
      }
      const contenu = SD.produire(r[2], avecDossier(f), SD.DOCUMENTS[r[2]].parPersonne ? pers : null, { gros: url.searchParams.get('gros') === '1' })
      return servirDocument(res, url, contenu, nomFichier(`${SD.DOCUMENTS[r[2]].titre}-${f.intitule}`))
    }
    // Inscription en ligne aux sessions inter-entreprises : la demande attend ta validation, rien n'est automatique
    if (p === '/p/api/sessions' && methode === 'GET') return json(res, sessionsOuvertes())
    if (p === '/p/api/inscription' && methode === 'POST') {
      if (!S.limite('insc:' + ip, 5, 3600000) || !S.limite('insc:tous', 200, 86400000)) throw erreur(429, 'Trop de demandes : réessayez plus tard ou téléphonez-nous.')
      const b = await lireJson(req, 8192)
      if (b.site) return json(res, { ok: true, message: 'Demande reçue.' }) // champ piège pour robots
      const session = sessionsOuvertes().find((x) => x.id === b.formation)
      if (!session) throw erreur(404, 'Cette session n’est plus ouverte aux inscriptions.')
      const nom = S.texte(b.nom, 120)
      const email = S.texte(b.email, 200)
      if (nom.length < 3 || !S.EMAIL.test(email)) throw erreur(400, 'Nom et adresse e-mail valides requis.')
      if (b.consentement !== true) throw erreur(400, 'Merci d’accepter l’utilisation de vos données pour traiter votre demande.')
      const demande = db.enregistrer('inscription', { id: db.nouvelId('ins_'), formation: session.id, nom, email, telephone: S.texte(b.telephone, 30), entreprise: S.texte(b.entreprise, 160), financement: ['entreprise', 'opco', 'particulier', 'france-travail', 'autre'].includes(b.financement) ? b.financement : 'autre', amenagement: b.amenagement === true, message: S.texte(b.message, 800), statut: 'a_traiter', listeAttente: session.listeAttente, consentement: { date: new Date().toISOString(), texte: 'Données utilisées pour traiter la demande d’inscription ; supprimées 3 mois après un refus.' } })
      db.tracer('inscription.demandee', { id: demande.id, formation: session.id }, 'public')
      return json(res, { ok: true, message: session.listeAttente ? 'Merci ! La session est complète : vous êtes sur liste d’attente, nous vous recontactons.' : 'Merci ! Votre demande est enregistrée : nous vous recontactons pour confirmer votre inscription.' }, 201)
    }
    throw erreur(404, 'Introuvable.')
  }

  /* ===== Dirigeant ===== */
  if (!p.startsWith('/api/pilotage/')) return false
  const route = p.slice('/api/pilotage'.length)
  if (route === '/connexion' && methode === 'POST') return connexion(req, res, ip)
  if (route === '/etat' && methode === 'GET') {
    return json(res, { connecte: S.sessionValide(req), deuxFacteurs: !!E.PILOTAGE_TOTP_SECRET, services: { ia: IA.iaDisponible(), fournisseurIa: IA.fournisseur(), transcription: IA.transcriptionDisponible(), brevo: !!(E.BREVO_API_KEY && E.EXPEDITEUR_EMAIL), agenda: !!E.AGENDA_ICS_URL, revolut: !!E.REVOLUT_API_KEY, airtable: !!E.AIRTABLE_TOKEN, airtableEcriture: !!E.AIRTABLE_TOKEN_ECRITURE }, types: Q.TYPES, financements: Q.FINANCEMENTS, modalites: Q.MODALITES })
  }
  exigerDirigeant(req)
  if (route === '/deconnexion' && methode === 'POST') {
    S.fermerSession(req)
    return envoyer(res, 200, JSON.stringify({ ok: true }), 'application/json; charset=utf-8', { 'Set-Cookie': S.cookieSession('', true) })
  }
  if (route === '/tableau' && methode === 'GET') return json(res, tableau())

  // Tâches
  if (route === '/taches' && methode === 'GET') return json(res, T.tachesDu(S.DATE.test(url.searchParams.get('date')) ? url.searchParams.get('date') : Q.aujourdhui()))
  if (route === '/taches' && methode === 'POST') {
    const b = await lireJson(req)
    if (!S.DATE.test(b.date) || !S.texte(b.titre)) throw erreur(400, 'Titre et date requis.')
    return json(res, T.ajouterTache({ titre: S.texte(b.titre, 300), date: b.date, priorite: ['haute', 'normale', 'basse'].includes(b.priorite) ? b.priorite : 'normale', note: S.texte(b.note, 1000) }))
  }
  if ((r = m(/^\/api\/pilotage\/taches\/((?:auto:[^/]{3,200})|tch_[A-Za-z0-9_-]+)$/))) {
    const id = decodeURIComponent(r[1])
    if (methode === 'PATCH') {
      const b = await lireJson(req)
      const maj = {}
      if (b.faite !== undefined) maj.faite = !!b.faite
      if (b.titre !== undefined) maj.titre = S.texte(b.titre, 300)
      if (b.note !== undefined) maj.note = S.texte(b.note, 1000)
      if (b.reporteeA !== undefined) maj.reporteeA = S.DATE.test(b.reporteeA) ? b.reporteeA : null
      if (b.date !== undefined && S.DATE.test(b.date) && id.startsWith('tch_')) maj.date = b.date
      return json(res, T.majTache(id, maj))
    }
    if (methode === 'DELETE') return json(res, { ok: T.supprimerTacheManuelle(id) })
  }

  // Espace Test : session fictive pour essayer émargement, évaluations et quiz (exclue de toutes les statistiques)
  if (route === '/test' && methode === 'GET') return json(res, { ...TEST.etat(), quiz: TEST.quizDisponibles() })
  if (route === '/test/session' && methode === 'POST') {
    const b = await lireJson(req)
    return json(res, TEST.creer({ debut: S.texte(b.debut, 5), fin: S.texte(b.fin, 5), pauses: S.texte(b.pauses, 120), objectifs: [].concat(b.objectifs || []).map((o) => S.texte(o, 400)), quizDe: b.quizDe ? S.texte(b.quizDe, 40) : null }), 201)
  }
  if (route === '/test/session' && methode === 'DELETE') return json(res, TEST.vider())
  if (route === '/test/espace' && methode === 'POST') {
    const f = db.lire('formation', TEST.ID_FORMATION)
    if (!f) throw erreur(404, 'Crée d’abord la session de test.')
    const lien = lienAcces(f, TEST.ID_STAGIAIRE)
    return json(res, { lien, qr: await QRCode.toString(lien, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#1B3A6B', light: '#FFFFFF' } }) })
  }
  // Droit à l'image : accord, refus ou non recueilli (le refus est signalé partout où l'on prend des photos)
  if ((r = m(/^\/api\/pilotage\/personnes\/([A-Za-z0-9_-]{3,40})\/image$/)) && methode === 'POST') {
    const b = await lireJson(req, 1024)
    const v = ['accord', 'interne', 'refus'].includes(b.image) ? b.image : null
    const p = db.modifier('personne', r[1], (x) => { x.image = v; x.imageDate = v ? new Date().toISOString().slice(0, 10) : null })
    if (!p) throw erreur(404, 'Personne introuvable.')
    db.tracer('personne.droit-image', { personne: p.id, image: v || 'non recueilli' }, 'dirigeant')
    return json(res, { image: p.image })
  }

  // Formations
  if (route === '/formations' && methode === 'GET') return json(res, db.lister('formation').map((f) => ({ ...f, controle: Q.controler(f) })))
  if (route === '/formations' && methode === 'POST') {
    const f = nettoyerFormation(await lireJson(req), { statut: 'prevue', pieces: {}, apprenants: [], jours: [] })
    if (!f.intitule) throw erreur(400, 'Intitulé requis.')
    if (!f.jours.length && f.debut) f.jours = CO.joursOuvres(f.debut, f.fin, f.horaires)
    const res2 = db.enregistrer('formation', { ...f, id: db.nouvelId('for_') })
    db.tracer('formation.creee', { formation: res2.id, intitule: res2.intitule }, 'dirigeant')
    return json(res, detailFormation(res2), 201)
  }
  if ((r = m(/^\/api\/pilotage\/formations\/([A-Za-z0-9_-]{3,40})$/))) {
    const f = db.lire('formation', r[1])
    if (!f) throw erreur(404, 'Formation introuvable.')
    if (methode === 'GET') return json(res, detailFormation(f))
    if (methode === 'PATCH') {
      const maj = nettoyerFormation(await lireJson(req), f)
      db.tracer('formation.modifiee', { formation: f.id }, 'dirigeant')
      return json(res, detailFormation(db.enregistrer('formation', maj)))
    }
  }
  if ((r = m(/^\/api\/pilotage\/formations\/([A-Za-z0-9_-]{3,40})\/pieces\/([a-z_]{3,40})$/)) && methode === 'POST') {
    const b = await lireJson(req)
    if (!Q.PIECES.some((x) => x.cle === r[2])) throw erreur(400, 'Pièce inconnue.')
    const f = db.modifier('formation', r[1], (x) => ((x.pieces ||= {})[r[2]] = { fait: !!b.fait, date: b.fait ? Q.aujourdhui() : null, note: S.texte(b.note, 500) }))
    if (!f) throw erreur(404, 'Formation introuvable.')
    db.tracer('piece.maj', { formation: r[1], piece: r[2], fait: !!b.fait }, 'dirigeant')
    return json(res, detailFormation(f))
  }
  if ((r = m(/^\/api\/pilotage\/formations\/([A-Za-z0-9_-]{3,40})\/apprenants$/)) && methode === 'POST') {
    const b = await lireJson(req)
    const infos = { nom: S.texte(b.nom, 120), email: S.EMAIL.test(b.email || '') ? b.email : '', telephone: S.texte(b.telephone, 30), entreprise: S.texte(b.entreprise, 160), fonction: S.texte(b.fonction, 120) }
    if (!b.personneId && infos.nom.length < 3) throw erreur(400, 'Nom et prénom requis.')
    return json(res, CRM.inscrire(r[1], { ...infos, personneId: S.ID.test(b.personneId || '') ? b.personneId : undefined, nouvelle: b.nouvelle === true }))
  }
  if ((r = m(/^\/api\/pilotage\/formations\/([A-Za-z0-9_-]{3,40})\/apprenants\/([A-Za-z0-9_-]{3,40})$/)) && methode === 'DELETE') {
    CRM.desinscrire(r[1], r[2])
    return json(res, { ok: true })
  }
  // Émargement : photo, scan ou capture d'écran (8 Mo max), par demi-journée
  if ((r = m(/^\/api\/pilotage\/formations\/([A-Za-z0-9_-]{3,40})\/emargements$/)) && methode === 'POST') {
    const f = db.lire('formation', r[1])
    if (!f) throw erreur(404, 'Formation introuvable.')
    const date = url.searchParams.get('date')
    const demi = url.searchParams.get('demi')
    if (!S.DATE.test(date) || !['matin', 'apres-midi', 'journee'].includes(demi)) throw erreur(400, 'Date et demi-journée requises.')
    let octets = await lireCorps(req, 8 * 1024 * 1024)
    const type = typeImage(octets)
    if (!type) throw erreur(415, 'Formats acceptés : photo JPEG, PNG, WebP ou PDF.')
    if (type === 'image/jpeg') octets = sansExif(octets)
    // Pointage facultatif (?presents=id1,id2) : qui est présent sur cette demi-journée, transmis ensuite à Airtable.
    const presents = url.searchParams.has('presents') ? url.searchParams.get('presents').split(',').filter((id) => (f.apprenants || []).includes(id)) : undefined
    const fic = stockerFichier(octets, type, { formation: f.id, categorie: 'emargement', date, demi, ...(presents ? { presents } : {}) })
    const toutes = PR.toutCouvert(db.lire('formation', f.id))
    if (toutes) db.modifier('formation', f.id, (x) => ((x.pieces ||= {}).emargement = { fait: true, date: Q.aujourdhui(), note: 'Toutes les journées ont leur émargement' }))
    return json(res, { ...fic, completes: toutes }, 201)
  }
  if ((r = m(/^\/api\/pilotage\/fichiers\/(fic_[A-Za-z0-9_-]+)$/)) && methode === 'GET') {
    const fic = db.lire('fichier', r[1])
    if (!fic) throw erreur(404, 'Fichier introuvable.')
    return envoyer(res, 200, readFileSync(join(FICHIERS(), fic.id)), fic.type, { 'Content-Security-Policy': "default-src 'none'; sandbox", 'Content-Disposition': `inline; filename="${fic.categorie}-${fic.date || ''}-${fic.demi || ''}${fic.type === 'application/pdf' ? '.pdf' : ''}"` })
  }
  // Séance à distance (journal Qualiopi)
  if ((r = m(/^\/api\/pilotage\/formations\/([A-Za-z0-9_-]{3,40})\/seances$/)) && methode === 'POST') {
    const f = db.lire('formation', r[1])
    if (!f) throw erreur(404, 'Formation introuvable.')
    const b = await lireJson(req, 600 * 1024)
    if (!S.DATE.test(b.date)) throw erreur(400, 'Date requise.')
    const s = {
      formation: f.id,
      date: b.date,
      debut: S.texte(b.debut, 5),
      fin: S.texte(b.fin, 5),
      outil: 'Google Meet',
      lien: f.lienVisio || '',
      participants: [].concat(b.participants || []).map((x) => ({ nom: S.texte(x.nom, 80), arrivee: S.texte(x.arrivee, 5), depart: S.texte(x.depart, 5) })).slice(0, 60),
      deroule: [].concat(b.deroule || []).map((x) => ({ heure: S.texte(x.heure, 5), sujet: S.texte(x.sujet, 400) })).slice(0, 80),
      transcription: S.texte(b.transcription, 500000),
      consentementEnregistrement: b.transcription ? b.consentement === true : null,
    }
    if (b.transcription && b.consentement !== true) throw erreur(400, 'Transcription : l’accord des participants est obligatoire.')
    if (b.synthetiser && s.transcription && IA.iaDisponible()) {
      // Les noms des stagiaires ne partent pas chez le fournisseur d'IA (minimisation ; transfert hors UE si Claude)
      const noms = [...new Set([...s.participants.map((x) => x.nom), ...(f.apprenants || []).map((id) => db.lire('personne', id)?.nom)].filter((n) => n && n.length > 2))]
      const parties = noms.flatMap((n) => [n, ...n.split(/\s+/).filter((m) => m.length > 2)])
      let texte = s.transcription
      parties.sort((a, b2) => b2.length - a.length).forEach((n) => { texte = texte.split(n).join('[stagiaire]') })
      s.synthese = await IA.synthetiserSeance(texte, `${f.intitule}, ${b.date} ${s.debut}-${s.fin}`)
    }
    const res2 = db.enregistrer('seance', s)
    db.tracer('seance.distance', { formation: f.id, date: b.date, participants: s.participants.length }, 'dirigeant')
    return json(res, res2, 201)
  }

  // Questionnaires
  if ((r = m(/^\/api\/pilotage\/formations\/([A-Za-z0-9_-]{3,40})\/questionnaires$/)) && methode === 'POST') {
    const f = db.lire('formation', r[1])
    if (!f) throw erreur(404, 'Formation introuvable.')
    const b = await lireJson(req)
    if (!QS.TITRES[b.type]) throw erreur(400, 'Type de questionnaire inconnu.')
    if (b.type === 'quiz' && !(b.questions?.length)) throw erreur(400, 'Le quiz demande des questions (séquençage ou saisie).')
    const qst = QS.creerQuestionnaire(f, b.type, b.questions)
    const lien = `${URL_PUBLIQUE()}/p/?q=${S.signer('q', qst.id, b.type === 'froid' ? 180 : 30)}`
    return json(res, { ...qst, lien, qr: await QRCode.toString(lien, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#1B3A6B', light: '#FFFFFF' } }) }, 201)
  }
  if ((r = m(/^\/api\/pilotage\/questionnaires\/(qst_[A-Za-z0-9_-]+)\/(analyse|rapport|besoins)$/)) && methode === 'GET') {
    const qst = db.lire('questionnaire', r[1])
    if (!qst) throw erreur(404, 'Questionnaire introuvable.')
    const f = db.lire('formation', qst.formation)
    if (r[2] === 'analyse') return json(res, QS.analyser(qst.id))
    if (r[2] === 'besoins') return json(res, QS.besoinsVersObjectifs(qst.id, f))
    const page = DOC.rapport(QS.analyser(qst.id), f)
    if (url.searchParams.get('format') === 'pdf') {
      const pdf = await DOC.versPdf(page)
      if (pdf) return envoyer(res, 200, pdf, 'application/pdf', { 'Content-Disposition': `attachment; filename="rapport-${qst.type}.pdf"` })
    }
    return envoyer(res, 200, page, 'text/html; charset=utf-8', { 'Content-Security-Policy': CSP_DOCUMENT, 'X-Frame-Options': 'SAMEORIGIN' })
  }
  if ((r = m(/^\/api\/pilotage\/questionnaires\/(qst_[A-Za-z0-9_-]+)\/envoyer$/)) && methode === 'POST') {
    // Prépare un envoi par apprenant (évaluation à froid, positionnement) : chacun reste à valider.
    const qst = db.lire('questionnaire', r[1])
    const f = qst && db.lire('formation', qst.formation)
    if (!f) throw erreur(404, 'Questionnaire introuvable.')
    if (f.test) throw erreur(400, 'Session de test : aucun e-mail n’est préparé. Ouvre le lien toi-même pour essayer.')
    // Un seul canal pour l'évaluation à froid : Airtable (automatisation A-12, chaque lundi, J+60). Jamais de doublon.
    if (qst.type === 'froid') throw erreur(409, 'L’e-mail à froid part tout seul d’Airtable à J+60 (automatisation A-12). Copie le lien et télécharge le QR code, puis dépose-les dans la fiche SESSION d’Airtable.')
    const lien = `${URL_PUBLIQUE()}/p/?q=${S.signer('q', qst.id, qst.type === 'froid' ? 180 : 30)}`
    const signatureEnvoi = f.marqueBlanche || SD.sousTraitance(f) ? 'L’équipe pédagogique' : `${SD.organisme().representant || 'Aurélien LUMEKA'} — ${SD.organisme().nom}`
    if (qst.type === 'entreprise' || qst.type === 'financeur') {
      // Un seul destinataire : le responsable du client, ou le financeur (adresse à compléter dans « À valider » si inconnue)
      const pec = ADM.dossierDe(f.id)
      const courriel = (pec?.contact || '').match(/[^\s<>()]+@[^\s<>()]+\.[a-z]{2,}/i)?.[0] || ''
      const dest = qst.type === 'entreprise' ? { email: f.client?.email || '', nom: f.client?.contact || '' } : { email: courriel, nom: pec?.opco || '' }
      const e = ENV.preparer({
        type: 'questionnaire-' + qst.type,
        objet: `${QS.TITRES[qst.type]} — ${f.intitule}`,
        corps: `${ENV.formuleAppel(dest)}\n\n${qst.type === 'entreprise' ? `La formation « ${f.intitule} » s’est achevée il y a quelques semaines. Votre regard de responsable nous est précieux : le besoin de départ est-il couvert, quels effets observez-vous dans le travail ? (5 minutes)` : `Vous avez financé la formation « ${f.intitule} »${f.client?.nom ? ` suivie par ${f.client.nom}` : ''}. Merci de nous dire en 3 minutes comment s’est passée notre collaboration (dossier, délais, facturation).`}\n\nRépondre : ${lien}\n\nMerci,\n${signatureEnvoi}`,
        destinataire: dest,
        lien: { module: 'questionnaires', id: qst.id },
      })
      return json(res, { prepares: 1, incomplets: e.manque.length ? 1 : 0 })
    }
    const envois = (f.apprenants || []).map((id) => db.lire('personne', id)).filter(Boolean).map((pe) =>
      ENV.preparer({
        type: 'questionnaire-' + qst.type,
        objet: `${QS.TITRES[qst.type]} — ${f.intitule}`,
        corps: `${ENV.formuleAppel({ nom: pe.nom.split(' ')[0] })}\n\n${qst.type === 'froid' ? 'Il y a deux mois, vous suiviez la formation « ' + f.intitule + ' ». Comment cela se passe-t-il depuis ? Vos réponses (5 minutes) nous aident à améliorer nos formations.' : 'Afin de préparer au mieux la formation « ' + f.intitule + ' » et de l’adapter à vos besoins, merci de répondre à ce court questionnaire.'}\n\nRépondre : ${lien}\n\nMerci et à bientôt,\n${signatureEnvoi}`,
        destinataire: { email: pe.email, nom: pe.nom },
        lien: { module: 'questionnaires', id: qst.id },
      }),
    )
    return json(res, { prepares: envois.length, incomplets: envois.filter((e) => e.manque.length).length })
  }
  if ((r = m(/^\/api\/pilotage\/formations\/([A-Za-z0-9_-]{3,40})\/porte$/)) && methode === 'POST') {
    const b = await lireJson(req, 2048)
    const qid = b.questionnaire ? S.texte(b.questionnaire, 40) : null
    if (qid && db.lire('questionnaire', qid)?.formation !== r[1]) throw erreur(400, 'Ce questionnaire n’appartient pas à cette formation.')
    const f = db.modifier('formation', r[1], (x) => { x.porte = qid })
    if (!f) throw erreur(404, 'Formation introuvable.')
    db.regler('porteGenerale', qid) // le QR général suit le dernier choix
    db.tracer('porte.cible', { formation: r[1], questionnaire: qid }, 'dirigeant')
    return json(res, { ok: true })
  }
  if (route === '/porte' && methode === 'GET') return json(res, { lien: lienPorteGenerale(), version: versionPorte(), cible: db.lire('questionnaire', db.reglage('porteGenerale', null) || '')?.titre || null, salle: D.salleOuverte()?.code || null })
  if (route === '/porte/renouveler' && methode === 'POST') {
    db.regler('porteVersion', versionPorte() + 1)
    db.tracer('porte.renouvelee', { version: versionPorte() }, 'dirigeant')
    return json(res, { lien: lienPorteGenerale(), version: versionPorte() })
  }
  if (route === '/qr.png' && methode === 'GET') {
    // Image haute définition pour PowerPoint (1 200 px) : bleu YEBA sur blanc, contraste 11,4:1
    const t = S.texte(url.searchParams.get('t'), 600)
    if (!t.startsWith(URL_PUBLIQUE() + '/p/')) throw erreur(400, 'QR code limité aux liens de cette application.')
    const nom = /^[a-z0-9-]{1,40}$/.test(url.searchParams.get('nom') || '') ? url.searchParams.get('nom') : 'qr'
    return envoyer(res, 200, await QRCode.toBuffer(t, { ...OPTIONS_QR, type: 'png', width: 1200 }), 'image/png', { 'Content-Disposition': `attachment; filename="${nom}.png"` })
  }
  if (route === '/qr' && methode === 'GET') {
    const t = S.texte(url.searchParams.get('t'), 600)
    if (!t.startsWith(URL_PUBLIQUE() + '/p/')) throw erreur(400, 'QR code limité aux liens de cette application.')
    return envoyer(res, 200, await QRCode.toString(t, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#1B3A6B', light: '#FFFFFF' } }), 'image/svg+xml', { 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" })
  }

  // Salles en direct
  if (route === '/salles' && methode === 'POST') {
    const b = await lireJson(req)
    const s = D.creerSalle(S.texte(b.questionnaire, 40), b.mode === 'libre' ? 'libre' : 'pilote')
    const lien = `${URL_PUBLIQUE()}/p/?salle=${s.code}`
    return json(res, { ...s, lien, qr: await QRCode.toString(lien, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#1B3A6B', light: '#FFFFFF' } }) }, 201)
  }
  if ((r = m(/^\/api\/pilotage\/salles\/([A-Z0-9]{6})\/flux$/)) && methode === 'GET') {
    if (!D.ecouter(r[1], null, res, true)) throw erreur(404, 'Salle introuvable.')
    return
  }
  if ((r = m(/^\/api\/pilotage\/salles\/([A-Z0-9]{6})\/commande$/)) && methode === 'POST') {
    const b = await lireJson(req)
    return json(res, D.commander(r[1], String(b.action || ''), b.valeur))
  }
  // Classements des parties de quiz (jeu) : liste, et export CSV pour impression ou archivage
  if (route === '/parties' && methode === 'GET') {
    const f = url.searchParams.get('formation')
    return json(res, db.lister('partie', (x) => !f || x.formation === f).reverse().slice(0, 100))
  }
  if ((r = m(/^\/api\/pilotage\/parties\/(par_[A-Za-z0-9_-]{6,30})\.csv$/)) && methode === 'GET') {
    const pa = db.lire('partie', r[1])
    if (!pa) throw erreur(404, 'Partie introuvable.')
    const cel = (v) => { const t = String(v ?? ''); return /^[=+\-@\t\r]/.test(t) ? "'" + t : t } // pas de formule exécutée à l'ouverture dans un tableur
    const lignes = [['Rang', 'Joueur', 'Points', 'Bonnes réponses', 'Meilleure série'], ...pa.classement.map((c) => [c.rang, cel(c.pseudo), c.score, `${c.bonnes}/${pa.questions}`, c.serieMax])]
    const csv = '\ufeff' + lignes.map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\r\n')
    return envoyer(res, 200, csv, 'text/csv; charset=utf-8', { 'Content-Disposition': `attachment; filename="classement-${pa.date.slice(0, 10)}.csv"` })
  }

  // Factures
  if (route === '/factures' && methode === 'GET') return json(res, db.lister('facture').reverse())
  if ((r = m(/^\/api\/pilotage\/formations\/([A-Za-z0-9_-]{3,40})\/facture$/)) && methode === 'POST') return json(res, F.creerBrouillon(r[1]), 201)
  if ((r = m(/^\/api\/pilotage\/factures\/(fac_[A-Za-z0-9_-]+)(?:\/(emettre|paiement|document|envoyer|statut-contrat))?$/))) {
    const [, id, action] = r
    if (!action && methode === 'PATCH') {
      const b = await lireJson(req)
      return json(res, db.modifier('facture', id, (x) => {
        if (x.statut !== 'brouillon') throw erreur(409, 'Facture émise : non modifiable (faire un avoir).')
        if (b.lignes) x.lignes = b.lignes.slice(0, 30).map((l) => ({ designation: S.texte(l.designation, 300), quantite: S.nombre(l.quantite, 0, 1e5), unite: S.texte(l.unite, 30), prixUnitaire: S.nombre(l.prixUnitaire, 0, 1e6) }))
        if (b.client) x.client = { ...x.client, ...Object.fromEntries(Object.entries(b.client).map(([k, v]) => [k, S.texte(v, 200)])) }
        Object.assign(x, F.totaux(x.lignes))
      }))
    }
    if (action === 'emettre' && methode === 'POST') return json(res, F.emettre(id, await lireJson(req)))
    if (action === 'paiement' && methode === 'POST') {
      const b = await lireJson(req)
      return json(res, F.enregistrerPaiement(id, { montant: S.nombre(b.montant, 0, 1e7), date: S.DATE.test(b.date) ? b.date : undefined, source: b.source === 'banque' ? 'banque (confirmé)' : 'manuel' }))
    }
    if (action === 'document' && methode === 'GET') {
      const fa = db.lire('facture', id)
      if (!fa) throw erreur(404, 'Facture introuvable.')
      const page = DOC.facture({ ...fa, vendeur: fa.vendeur || { ...F.VENDEUR_DEFAUT, ...db.reglage('vendeur', {}) }, mentions: fa.mentions || F.mentions(db.reglage('delaiPaiementJours', 30)) })
      if (url.searchParams.get('format') === 'pdf') {
        const pdf = await DOC.versPdf(page)
        if (pdf) return envoyer(res, 200, pdf, 'application/pdf', { 'Content-Disposition': `attachment; filename="${fa.numero || 'facture-brouillon'}.pdf"` })
      }
      return envoyer(res, 200, page, 'text/html; charset=utf-8', { 'Content-Security-Policy': CSP_DOCUMENT, 'X-Frame-Options': 'SAMEORIGIN' })
    }
    if (action === 'envoyer' && methode === 'POST') {
      const fa = db.lire('facture', id)
      if (!fa || fa.statut === 'brouillon') throw erreur(409, 'Émettez d’abord la facture.')
      const b = await lireJson(req)
      const dest = { email: b.email || fa.client?.email || '', nom: b.nom || fa.client?.contact || '' }
      return json(res, ENV.preparer({ type: 'facture', objet: `Facture ${fa.numero} — ${fa.lignes[0]?.designation?.split(' — ')[0] || ''}`, corps: `${ENV.formuleAppel(dest)}\n\nVeuillez trouver ci-joint la facture ${fa.numero} d’un montant de ${fa.ttc.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}, à régler avant le ${new Date(fa.echeance + 'T12:00:00Z').toLocaleDateString('fr-FR', { timeZone: 'UTC' })}.\n\nMerci pour votre confiance.\n\nBien cordialement,\nAurélien LUMEKA\nYEBA FORMATIONS`, destinataire: dest, pieces: [{ nom: fa.numero + '.pdf', ref: { facture: id } }], lien: { module: 'factures', id } }), 201)
    }
  }
  if (route === '/banque/rapprochement' && methode === 'GET') return json(res, F.rapprocher(await CO.transactionsRevolut()))

  // Envois (validation du dirigeant)
  if (route === '/envois' && methode === 'GET') return json(res, db.lister('envoi').reverse().slice(0, 200))
  if ((r = m(/^\/api\/pilotage\/envois\/(env_[A-Za-z0-9_-]+)(?:\/(valider|refuser))?$/))) {
    if (!r[2] && methode === 'PATCH') return json(res, ENV.corriger(r[1], await lireJson(req)))
    if (r[2] === 'refuser' && methode === 'POST') return json(res, ENV.refuser(r[1]))
    if (r[2] === 'valider' && methode === 'POST') {
      const e = db.lire('envoi', r[1])
      const pj = []
      for (const piece of e?.pieces || []) {
        const d = piece.ref?.document
        const fd = d && db.lire('formation', d.formation)
        const page = piece.ref?.facture ? DOC.facture(db.lire('facture', piece.ref.facture)) : piece.ref?.audit ? DOC.devis(db.lire('audit', piece.ref.audit).devis) : fd ? SD.produire(d.type, avecDossier(fd), d.personne ? db.lire('personne', d.personne) : null) : null
        if (!page) continue
        const pdf = await DOC.versPdf(page)
        pj.push(pdf ? { nom: piece.nom, type: 'application/pdf', contenu: pdf } : { nom: piece.nom.replace(/\.pdf$/, '.html'), type: 'text/html', contenu: Buffer.from(page) })
      }
      const out = await ENV.valider(r[1], pj)
      if (out.eml) return envoyer(res, 200, out.eml, 'message/rfc822', { 'Content-Disposition': `attachment; filename="envoi-${r[1]}.eml"` })
      return json(res, out.envoi)
    }
  }

  // Audits terrain → devis
  if (route === '/audits' && methode === 'GET') return json(res, db.lister('audit').reverse().map(({ segments, ...a }) => ({ ...a, segments: segments.length, minutes: segments.length * 10 })))
  if (route === '/audits' && methode === 'POST') return json(res, AUD.nouvelAudit(await lireJson(req)), 201)
  if ((r = m(/^\/api\/pilotage\/audits\/(aud_[A-Za-z0-9_-]+)(?:\/(segments|analyser|devis|valider|retranscrire|document))?$/))) {
    const [, id, action] = r
    if (!action && methode === 'GET') return json(res, db.lire('audit', id) || {})
    if (action === 'segments' && methode === 'POST') {
      const n = Math.floor(S.nombre(url.searchParams.get('n'), 0, 999))
      return json(res, await AUD.ajouterSegment(id, n, await lireCorps(req, 30 * 1024 * 1024), String(req.headers['content-type'] || '')))
    }
    if (action === 'retranscrire' && methode === 'POST') return json(res, await AUD.retranscrire(id))
    if (action === 'analyser' && methode === 'POST') return json(res, await AUD.analyser(id, S.texte((await lireJson(req)).notes, 20000)))
    if (action === 'devis' && methode === 'PATCH') return json(res, AUD.corrigerDevis(id, await lireJson(req)))
    if (action === 'valider' && methode === 'POST') {
      const b = await lireJson(req)
      return json(res, AUD.validerDevis(id, { email: S.EMAIL.test(b.email || '') ? b.email : '', nom: S.texte(b.nom, 120), civilite: S.texte(b.civilite, 20) }))
    }
    if (action === 'document' && methode === 'GET') {
      const a = db.lire('audit', id)
      if (!a?.devis) throw erreur(404, 'Pas encore de devis.')
      return envoyer(res, 200, DOC.devis(a.devis), 'text/html; charset=utf-8', { 'Content-Security-Policy': CSP_DOCUMENT, 'X-Frame-Options': 'SAMEORIGIN' })
    }
  }

  // Séquençage pédagogique
  if (route === '/extraire' && methode === 'POST') {
    const nom = S.texte(url.searchParams.get('nom'), 200)
    const texte = await AUD.extraireTexte(await lireCorps(req, 25 * 1024 * 1024), nom)
    return json(res, { texte: texte.slice(0, 200000), caracteres: texte.length })
  }
  if (route === '/sequencages' && methode === 'GET') return json(res, db.lister('sequencage').reverse().map(({ source, ...s }) => s))
  if (route === '/sequencages' && methode === 'POST') {
    const b = await lireJson(req, 1024 * 1024)
    const texteRef = S.texte(b.texte, 200000)
    if (texteRef.length < 300) throw erreur(400, 'Déposez ou collez le référentiel (au moins quelques paragraphes).')
    if (!S.limite('seq:jour:' + Q.aujourdhui(), 40, 86400000)) throw erreur(429, 'Quota du jour atteint.')
    const f = b.formation ? db.lire('formation', b.formation) : null
    const besoins = b.positionnement ? JSON.stringify(QS.besoinsVersObjectifs(b.positionnement, f || {}).objectifs) : ''
    const resultat = await IA.sequencer({ texteReferentiel: texteRef, intitule: S.texte(b.intitule || f?.intitule, 200), public: S.texte(b.public, 300), heures: b.heures || f?.heures, jours: b.jours || f?.jours?.length, horaires: S.texte(b.horaires, 100), pauses: S.texte(b.pauses, 200), niveau: S.texte(b.niveau, 100), besoins })
    const s = db.enregistrer('sequencage', { formation: f?.id || null, intitule: S.texte(b.intitule || f?.intitule, 200), source: texteRef.slice(0, 50000), resultat })
    db.tracer('sequencage.cree', { sequencage: s.id, formation: f?.id }, 'dirigeant')
    return json(res, s, 201)
  }
  if ((r = m(/^\/api\/pilotage\/sequencages\/(seq_[A-Za-z0-9_-]+)(?:\/(document|appliquer))?$/))) {
    const s = db.lire('sequencage', r[1])
    if (!s) throw erreur(404, 'Séquençage introuvable.')
    if (!r[2] && methode === 'GET') return json(res, s)
    if (r[2] === 'document' && methode === 'GET') return envoyer(res, 200, DOC.dossierPedagogique(s, s.formation ? db.lire('formation', s.formation) : null), 'text/html; charset=utf-8', { 'Content-Security-Policy': CSP_DOCUMENT, 'X-Frame-Options': 'SAMEORIGIN' })
    if (r[2] === 'appliquer' && methode === 'POST') {
      // Ton accord : les objectifs passent dans la formation, le quiz et le positionnement sont créés.
      if (!s.formation) throw erreur(400, 'Associez d’abord ce séquençage à une formation.')
      const f = db.modifier('formation', s.formation, (x) => {
        x.objectifs = s.resultat.objectifs.map((o) => o.libelle)
        x.questionsPositionnement = s.resultat.positionnement
      })
      const quiz = s.resultat.quiz.length ? QS.creerQuestionnaire(f, 'quiz', s.resultat.quiz) : null
      const pos = QS.creerQuestionnaire(f, 'positionnement')
      db.tracer('sequencage.applique', { sequencage: s.id, formation: f.id }, 'dirigeant')
      return json(res, { formation: detailFormation(f), quiz: quiz?.id, positionnement: pos.id })
    }
  }

  // CRM
  if (route === '/personnes' && methode === 'GET') return json(res, db.lister('personne', (p) => !p.fusionneeDans).map((p) => ({ ...p, formations: CRM.formationsDe(p.id).map((f) => ({ id: f.id, intitule: f.intitule })) })))
  if (route === '/doublons' && methode === 'GET') return json(res, CRM.doublonsExistants())
  if (route === '/fusion' && methode === 'POST') {
    const b = await lireJson(req)
    if (b.confirme !== true) throw erreur(400, 'Confirmation requise.')
    return json(res, CRM.fusionner(b.garder, b.fondre))
  }
  if (route === '/catalogue' && methode === 'GET') return json(res, db.lister('catalogue'))

  // Connecteurs
  if (route === '/synchro/airtable' && methode === 'POST') return json(res, await CO.synchroniserAirtable())
  // Écriture vers Airtable : aperçu (aucun appel réseau), puis envoi sur clic du dirigeant, et liste des sessions à relier.
  if (route === '/synchro/airtable/apercu' && methode === 'GET') return json(res, { ...AT.apercu(), derniere: db.reglage('derniereSynchroEcriture') })
  if (route === '/synchro/airtable/envoyer' && methode === 'POST') return json(res, await AT.executer())
  if (route === '/synchro/airtable/sessions' && methode === 'GET') return json(res, await AT.sessionsAirtable())
  if (route === '/synchro/agenda' && methode === 'POST') return json(res, await CO.synchroniserAgenda())

  // Documents de session
  if ((r = m(/^\/api\/pilotage\/formations\/([A-Za-z0-9_-]{3,40})\/documents\/([a-z]{4,20})(\/envoyer)?$/))) {
    const f = db.lire('formation', r[1])
    if (!f) throw erreur(404, 'Formation introuvable.')
    const type = r[2]
    if (!SD.DOCUMENTS[type]) throw erreur(404, 'Document inconnu.')
    if (!r[3] && methode === 'GET') {
      const pers = SD.personneDe(f, url.searchParams.get('personne'))
      let contenu = SD.produire(type, avecDossier(f), pers, { gros: url.searchParams.get('gros') === '1' })
      // Signature + tampon du dirigeant : seulement s'il le demande (?paraphe=1), document complet seulement
      if (url.searchParams.get('paraphe') === '1') {
        const manquent = SD.manques(type, avecDossier(f), pers)
        if (manquent.length) throw erreur(409, 'Document incomplet, signature refusée : ' + manquent.join(' ; '))
        contenu = PA.apposerHtml(contenu, { titre: `${SD.DOCUMENTS[type].titre} — ${f.intitule}${pers ? ' — ' + pers.id : ''}` })
      }
      return servirDocument(res, url, contenu, nomFichier(`${SD.DOCUMENTS[type].titre}-${f.intitule}${pers ? '-' + pers.nom : ''}`))
    }
    if (r[3] && methode === 'POST') {
      const b = await lireJson(req)
      const pers = SD.personneDe(f, b.personne)
      const manquent = SD.manques(type, avecDossier(f), pers)
      if (manquent.length) throw erreur(409, 'Document incomplet : ' + manquent.join(' ; '))
      const dest = pers ? { email: pers.email, nom: pers.nom } : { email: f.client?.email || '', nom: f.client?.contact || '' }
      const blanche = SD.sousTraitance(f) || !!f.marqueBlanche
      const lien = lienAcces(f, pers?.id || null)
      const pieces = [{ nom: nomFichier(`${SD.DOCUMENTS[type].titre}-${f.intitule}`) + '.pdf', ref: { document: { formation: f.id, type, personne: pers?.id || null } } }]
      if (type === 'convocation' && SD.documentsApplicables(f).includes('livret') && !SD.manques('livret', f).length) pieces.push({ nom: nomFichier(`Livret-accueil-${f.intitule}`) + '.pdf', ref: { document: { formation: f.id, type: 'livret', personne: null } } })
      return json(res, ENV.preparer({ type: 'document:' + type, objet: `${SD.DOCUMENTS[type].titre} — ${f.intitule}`, corps: `${ENV.formuleAppel(dest)}\n\nVeuillez trouver ci-joint : ${pieces.map((x) => x.nom.replace(/\.pdf$/, '').replace(/-/g, ' ')).join(', ')}.\n\nVotre espace personnel (dates, lieu, documents, en grands caractères et en version audio) : ${lien}\n\nBien cordialement,\n${blanche ? f.centre?.nom || '' : `${SD.organisme().representant || 'Aurélien LUMEKA'}\n${SD.organisme().nom}`}`, destinataire: dest, pieces, lien: { module: 'formations', id: f.id } }), 201)
    }
  }
  if ((r = m(/^\/api\/pilotage\/formations\/([A-Za-z0-9_-]{3,40})\/suivi\/([A-Za-z0-9_-]{3,40})$/)) && methode === 'PATCH') {
    const f = db.lire('formation', r[1])
    if (!f || !(f.apprenants || []).includes(r[2])) throw erreur(404, 'Stagiaire introuvable dans cette formation.')
    const b = await lireJson(req)
    const x = db.modifier('formation', r[1], (y) => {
      y.suivi ||= {}
      const s0 = y.suivi[r[2]] || {}
      if (b.absenceHeures !== undefined) s0.absenceHeures = S.nombre(b.absenceHeures, 0, 2000)
      if (b.resultat !== undefined) s0.resultat = ['acquis', 'partiel', 'non_acquis'].includes(b.resultat) ? b.resultat : null
      if (b.commentaire !== undefined) s0.commentaire = S.texte(b.commentaire, 600)
      y.suivi[r[2]] = s0
    })
    db.tracer('formation.suivi', { formation: r[1], personne: r[2] }, 'dirigeant')
    return json(res, x.suivi[r[2]])
  }
  if ((r = m(/^\/api\/pilotage\/formations\/([A-Za-z0-9_-]{3,40})\/espace$/)) && methode === 'POST') {
    const f = db.lire('formation', r[1])
    if (!f) throw erreur(404, 'Formation introuvable.')
    const b = await lireJson(req)
    const pers = b.personne ? SD.personneDe(f, b.personne) : null
    return json(res, { lien: lienAcces(f, pers?.id || null) })
  }

  // Signature électronique
  if ((r = m(/^\/api\/pilotage\/formations\/([A-Za-z0-9_-]{3,40})\/signatures$/)) && methode === 'POST') {
    const f = db.lire('formation', r[1])
    if (!f) throw erreur(404, 'Formation introuvable.')
    const b = await lireJson(req)
    const pers = b.personne ? SD.personneDe(f, b.personne) : null
    const signataire = { nom: S.texte(b.signataire?.nom || (pers ? pers.nom : f.client?.contact), 120), email: S.texte(b.signataire?.email || (pers ? pers.email : f.client?.email), 200) }
    const sig = SIG.demander(avecDossier(f), { document: S.texte(b.document, 20), personne: pers, signataire, paraphe: b.paraphe === true })
    const lien = `${URL_PUBLIQUE()}/p/?s=${S.signer('s', sig.id, SIG.DUREE_LIEN)}`
    const blanche = SD.sousTraitance(f) || !!f.marqueBlanche
    const envoi = ENV.preparer({ type: 'signature', objet: `À signer : ${sig.titre}`, corps: `${ENV.formuleAppel(signataire)}\n\nVoici ${sig.document === 'contrat' ? 'votre contrat' : 'la convention'} de formation « ${f.intitule} », à lire et signer en ligne (2 minutes, depuis un téléphone ou un ordinateur) :\n${lien}\n\nLe lien est personnel et valable ${SIG.DUREE_LIEN} jours. Le document peut être lu en grands caractères ou écouté.${sig.document === 'contrat' ? '\n\nVous disposerez de 10 jours après la signature pour vous rétracter (art. L.6353-5 du code du travail).' : ''}\n\nBien cordialement,\n${blanche ? '' : SD.organisme().representant || ''}`, destinataire: signataire, lien: { module: 'formations', id: f.id } })
    return json(res, { signature: { ...sig, html: undefined }, envoi }, 201)
  }
  if ((r = m(/^\/api\/pilotage\/signatures\/(sig_[A-Za-z0-9_-]+)(?:\/(document|annuler))$/))) {
    const sig = db.lire('signature', r[1])
    if (!sig) throw erreur(404, 'Signature introuvable.')
    if (r[2] === 'document' && methode === 'GET') return servirDocument(res, url, SIG.documentSigne(sig), nomFichier(sig.titre))
    if (r[2] === 'annuler' && methode === 'POST') {
      if (sig.statut !== 'a_signer') throw erreur(409, 'Seule une demande en attente s’annule.')
      db.modifier('signature', sig.id, (x) => (x.statut = 'annulee'))
      db.tracer('signature.annulee', { signature: sig.id }, 'dirigeant')
      return json(res, { ok: true })
    }
  }

  // Inscriptions en ligne
  if (route === '/inscriptions' && methode === 'GET') {
    const limite = Date.now() - 90 * 86400000
    for (const i of db.lister('inscription', (x) => x.statut === 'refusee' && Date.parse(x.traiteeLe || 0) < limite)) db.supprimer('inscription', i.id) // RGPD : 3 mois après un refus
    return json(res, db.lister('inscription').reverse().map((i) => ({ ...i, intitule: db.lire('formation', i.formation)?.intitule || '' })))
  }
  if ((r = m(/^\/api\/pilotage\/inscriptions\/(ins_[A-Za-z0-9_-]+)\/(accepter|refuser)$/)) && methode === 'POST') {
    const i = db.lire('inscription', r[1])
    if (!i || i.statut !== 'a_traiter') throw erreur(409, 'Demande déjà traitée.')
    const b = await lireJson(req)
    if (r[2] === 'refuser') {
      db.modifier('inscription', i.id, (x) => Object.assign(x, { statut: 'refusee', traiteeLe: new Date().toISOString() }))
      return json(res, { ok: true })
    }
    const out = CRM.inscrire(i.formation, { personneId: b.personneId, nouvelle: !!b.nouvelle, nom: i.nom, email: i.email, telephone: i.telephone, entreprise: i.entreprise })
    if (out.aConfirmer) return json(res, out)
    db.modifier('inscription', i.id, (x) => Object.assign(x, { statut: 'acceptee', personne: out.personne.id, traiteeLe: new Date().toISOString() }))
    return json(res, out)
  }

  // Qualité : registres (ind. 12, 23-26, 31, 32), suggestions d'amélioration
  if (route === '/qualite' && methode === 'GET') return json(res, { synthese: QUA.synthese(), natures: Object.fromEntries(Object.entries(QUA.NATURES).map(([k, v]) => [k, { titre: v.titre, indicateurs: v.indicateurs, supprimable: v.supprimable }])), suggestions: QUA.suggestions() })
  if ((r = m(/^\/api\/pilotage\/registres\/([a-z]{4,20})$/))) {
    if (!QUA.NATURES[r[1]]) throw erreur(404, 'Registre inconnu.')
    if (methode === 'GET') return json(res, QUA.lister_(r[1]))
    if (methode === 'POST') return json(res, QUA.ajouter(r[1], await lireJson(req, 32 * 1024)), 201)
  }
  if ((r = m(/^\/api\/pilotage\/registres\/([a-z]{4,20})\/document$/)) && methode === 'GET') {
    const n = QUA.NATURES[r[1]]
    if (!n) throw erreur(404, 'Registre inconnu.')
    const lignes = QUA.lister_(r[1])
    const cles = Object.keys(n.champs).filter((k) => k !== 'consentement')
    const corps = `<h1>${S.html(n.titre)}</h1><p>Indicateur(s) Qualiopi : ${n.indicateurs.join(', ')} — ${lignes.length} entrée(s), édité le ${new Date().toLocaleDateString('fr-FR')}.</p><table><thead><tr>${cles.map((k) => `<th scope="col">${S.html(k)}</th>`).join('')}</tr></thead><tbody>${lignes.map((l) => `<tr>${cles.map((k) => `<td>${S.html(k === 'formation' ? db.lire('formation', l[k])?.intitule || '' : k === 'personne' ? db.lire('personne', l[k])?.nom || '' : l[k] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table>`
    return servirDocument(res, url, DOC.page(n.titre, corps, { pied: 'Registre tenu dans le Pilotage — journal de preuves chaîné' }), nomFichier(n.titre))
  }
  if ((r = m(/^\/api\/pilotage\/registres\/(reg_[A-Za-z0-9_-]+)(?:\/(amelioration))?$/))) {
    if (!r[2] && methode === 'PATCH') return json(res, QUA.majRegistre(r[1], await lireJson(req, 32 * 1024)))
    if (!r[2] && methode === 'DELETE') return json(res, QUA.supprimerRegistre(r[1]))
    if (r[2] === 'amelioration' && methode === 'POST') return json(res, QUA.versAmelioration(r[1]), 201)
  }

  // Administratif : BPF, facture électronique, prises en charge OPCO
  if (route === '/bpf' && methode === 'GET') {
    const annee = Q.aujourdhui().slice(0, 4) - 1
    const b = ADM.bpf({ debut: url.searchParams.get('debut') || `${annee}-01-01`, fin: url.searchParams.get('fin') || `${annee}-12-31` })
    if (url.searchParams.get('format') === 'csv') return envoyer(res, 200, ADM.bpfCsv(b), 'text/csv; charset=utf-8', { 'Content-Disposition': `attachment; filename="bpf-${b.periode.debut}-${b.periode.fin}.csv"` })
    return json(res, b)
  }
  if ((r = m(/^\/api\/pilotage\/factures\/(fac_[A-Za-z0-9_-]+)\/cii$/)) && methode === 'GET') {
    const fa = db.lire('facture', r[1])
    if (!fa) throw erreur(404, 'Facture introuvable.')
    const f = fa.formation ? db.lire('formation', fa.formation) : null
    const complete = { ...fa, client: { ...(f?.client || {}), ...(fa.client || {}) } }
    const pb = ADM.controleFacturX(complete)
    if (url.searchParams.get('controle') === '1') return json(res, { problemes: pb })
    if (pb.length) throw erreur(409, pb.join(' '))
    return envoyer(res, 200, ADM.versCII(complete), 'application/xml; charset=utf-8', { 'Content-Disposition': `attachment; filename="${fa.numero}-cii.xml"` })
  }
  if (route === '/prises-en-charge' && methode === 'GET') return json(res, { dossiers: ADM.listePec(), opco: ADM.OPCO, statuts: ADM.STATUTS_PEC })
  if (route === '/prises-en-charge' && methode === 'POST') return json(res, ADM.creerPec(await lireJson(req)), 201)
  if ((r = m(/^\/api\/pilotage\/prises-en-charge\/(pec_[A-Za-z0-9_-]+)$/)) && methode === 'PATCH') return json(res, ADM.majPec(r[1], await lireJson(req)))

  // Diagnostic « organisme de formation à part entière », équipe d'agents
  if (route === '/diagnostic' && methode === 'GET') return json(res, DIA.verifications())
  if ((r = m(/^\/api\/pilotage\/diagnostic\/([a-z_]{2,40})(\/tache)?$/)) && methode === 'POST') {
    const b = await lireJson(req)
    if (!r[2]) return json(res, DIA.cocher(r[1], b.ok, b.note))
    const v = DIA.verifications().find((x) => x.cle === r[1])
    if (!v) throw erreur(404, 'Vérification inconnue.')
    return json(res, T.ajouterTache({ titre: `Diagnostic : ${v.titre}`, date: S.DATE.test(b.date) ? b.date : Q.aujourdhui(), priorite: 'normale', note: `${v.pourquoi} (${v.base})` }), 201)
  }
  if (route === '/agents' && methode === 'GET') return json(res, DIA.agents())

  // Notifications en temps réel, abonnements push
  if (route === '/evenements' && methode === 'GET') return json(res, { evenements: EV.recents(Number(url.searchParams.get('n')) || 50), nonLus: EV.nonLus() })
  if (route === '/evenements/flux' && methode === 'GET') return EV.flux(res)
  if (route === '/evenements/lus' && methode === 'POST') return json(res, EV.marquerLus())
  if (route === '/push' && methode === 'GET') return json(res, { configure: EV.pushConfigure(), cle: EV.clePublique(), abonnements: EV.abonnements() })
  if (route === '/push' && methode === 'POST') return json(res, EV.abonner(await lireJson(req, 8192)), 201)
  if ((r = m(/^\/api\/pilotage\/push\/(push_[a-f0-9]{24})$/)) && methode === 'DELETE') return json(res, EV.desabonner(r[1]))

  // Journal « qui a vu quoi »
  if (route === '/consultations' && methode === 'GET') {
    const formation = url.searchParams.get('formation')
    const personne = url.searchParams.get('personne')
    return json(res, { lignes: EV.acces({ formation: S.ID.test(formation || '') ? formation : null, personne: S.ID.test(personne || '') ? personne : null }), integrite: EV.verifierAcces() })
  }

  // Alertes, voyants, quota Airtable
  if (route === '/alertes' && methode === 'GET') return json(res, { alertes: AL.alertes(), voyants: AL.voyants(), quota: AL.quota(), recopie: AT.apercuAlertes(AL.alertes()) })
  if (route === '/alertes/airtable' && methode === 'POST') return json(res, await AT.recopierAlertes(AL.alertes()))
  if (route === '/quota' && methode === 'GET') return json(res, AL.quota())

  // À signer par le dirigeant : documents officiels (Airtable), signature + tampon, PDF libre
  if (route === '/a-signer' && methode === 'GET') return json(res, { officiels: AL.documentsAValider(), paraphe: PA.etat(), enAttente: db.lister('signature', (x) => x.statut === 'a_signer' && x.expire > Date.now()).map((x) => ({ id: x.id, titre: x.titre, signataire: x.signataire.nom, depuis: x.cree, formation: x.formation })) })
  if (route === '/a-signer/officiels' && methode === 'POST') return json(res, await AT.documentsOfficiels({ forcer: true }))
  if ((r = m(/^\/api\/pilotage\/a-signer\/officiels\/(rec[A-Za-z0-9]{14})\/valider$/)) && methode === 'POST') return json(res, await AT.validerDocumentOfficiel(r[1]))
  if (route === '/signer-pdf' && methode === 'POST') {
    const octets = await lireCorps(req, 20 * 1024 * 1024)
    const titre = S.texte(url.searchParams.get('titre'), 160) || 'Document'
    const out = await PA.apposerPdf(octets, { titre, page: url.searchParams.get('page') === 'premiere' ? 'premiere' : 'derniere' })
    const original = stockerFichier(octets, 'application/pdf', { categorie: 'a_signer', titre })
    const signe = stockerFichier(out.octets, 'application/pdf', { categorie: 'signe_dirigeant', titre, original: original.id })
    return json(res, { original: original.id, signe: signe.id, empreinteOriginal: out.original, empreinteSigne: out.signe }, 201)
  }
  if ((r = m(/^\/api\/pilotage\/paraphe\/(signature|tampon)$/))) {
    if (methode === 'POST') return json(res, PA.deposer(r[1], await lireCorps(req, 400 * 1024)), 201)
    if (methode === 'DELETE') return json(res, PA.retirer(r[1]))
    if (methode === 'GET') {
      const i = PA.apercu(r[1])
      if (!i) throw erreur(404, 'Aucune image déposée.')
      return envoyer(res, 200, i.octets, i.type, { 'Content-Security-Policy': "default-src 'none'; sandbox" })
    }
  }

  // Parcours documentaire, formulaires, émargement électronique
  if ((r = m(/^\/api\/pilotage\/formations\/([A-Za-z0-9_-]{3,40})\/parcours$/)) && methode === 'GET') {
    const f = db.lire('formation', r[1])
    if (!f) throw erreur(404, 'Formation introuvable.')
    return json(res, PC.parcours(f, Q.aujourdhui()))
  }
  if ((r = m(/^\/api\/pilotage\/formations\/([A-Za-z0-9_-]{3,40})\/formulaires(\/pdf)?$/))) {
    const f = db.lire('formation', r[1])
    if (!f) throw erreur(404, 'Formation introuvable.')
    if (!r[2] && methode === 'GET') return json(res, { modeles: Object.fromEntries(Object.entries(FO.MODELES).map(([k, v]) => [k, { titre: v.titre, action: v.action }])), formulaires: db.lister('formulaire', (x) => x.formation === f.id).map(FO.suivi) })
    if (!r[2] && methode === 'POST') {
      const b = await lireJson(req)
      return json(res, await FO.creer(f, { modele: b.modele, titre: b.titre, destinataires: b.destinataires, echeance: b.echeance }), 201)
    }
    if (r[2] && methode === 'POST') {
      const octets = await lireCorps(req, 20 * 1024 * 1024)
      if (typeImage(octets) !== 'application/pdf') throw erreur(415, 'PDF attendu.')
      const fic = stockerFichier(octets, 'application/pdf', { formation: f.id, categorie: 'modele_formulaire' })
      return json(res, await FO.creer(f, { titre: url.searchParams.get('titre'), action: url.searchParams.get('action'), destinataires: (url.searchParams.get('destinataires') || '').split(','), echeance: url.searchParams.get('echeance'), pdf: { fichier: fic.id, octets } }), 201)
    }
  }
  if ((r = m(/^\/api\/pilotage\/formulaires\/(frm_[A-Za-z0-9_-]+)\/(envoyer|clore)$/)) && methode === 'POST') {
    const frm = db.lire('formulaire', r[1])
    if (!frm) throw erreur(404, 'Document introuvable.')
    if (r[2] === 'clore') return json(res, FO.cloturer(frm.id))
    const f = db.lire('formation', frm.formation)
    const blanche = SD.sousTraitance(f) || !!f.marqueBlanche
    // Une demande par personne, dans la file « À valider » : rien ne part sans le dirigeant
    const envois = frm.destinataires.filter((id) => !FO.reponseDe(frm.id, id)).map((id) => {
      const pers = db.lire('personne', id)
      const dest = { email: pers?.email || '', nom: pers?.nom || '' }
      return ENV.preparer({ type: 'formulaire', objet: `${FO.ACTIONS[frm.action]} : ${frm.titre}`, corps: `${ENV.formuleAppel(dest)}\n\nDans le cadre de la formation « ${f.intitule} », merci de bien vouloir ${{ donner: 'consulter', lire: 'lire', signer: 'lire et signer', remplir: 'compléter' }[frm.action]} le document « ${frm.titre} »${frm.echeance ? ` avant le ${frm.echeance}` : ''} :\n${lienAcces(f, id)}&fo=${frm.id}\n\nCela prend quelques minutes, depuis un téléphone ou un ordinateur (lecture en grands caractères possible).\n\nBien cordialement,\n${blanche ? f.centre?.nom || '' : SD.organisme().representant || ''}`, destinataire: dest, lien: { module: 'formations', id: f.id } })
    })
    return json(res, { envois: envois.length }, 201)
  }
  if ((r = m(/^\/api\/pilotage\/remplissages\/(rem_[A-Za-z0-9_-]+)\/document$/)) && methode === 'GET') {
    const rem = db.lire('remplissage', r[1])
    if (!rem) throw erreur(404, 'Réponse introuvable.')
    if (rem.resultat?.fichier) return envoyer(res, 200, readFileSync(join(FICHIERS(), rem.resultat.fichier)), 'application/pdf', { 'Content-Security-Policy': "default-src 'none'; sandbox", 'Content-Disposition': 'inline; filename="reponse.pdf"' })
    const frm = db.lire('formulaire', rem.formulaire)
    const pers = db.lire('personne', rem.personne)
    const corps = `<h1>${S.html(frm.titre)}</h1><p>${S.html(pers?.nom || '')} — ${S.html(new Date(rem.date).toLocaleString('fr-FR', { timeZone: 'Indian/Reunion' }))} (heure de La Réunion)${rem.signe ? ` — signé par <b>${S.html(rem.signe.nom)}</b>` : rem.lu ? ' — lu' : ''}</p><dl>${frm.champs.map((c) => `<dt>${S.html(c.libelle)}</dt><dd>${S.html(c.type === 'case' ? (rem.valeurs[c.nom] ? 'Oui' : 'Non') : rem.valeurs[c.nom] || '—')}</dd>`).join('')}</dl>${rem.signe?.trace ? `<img alt="Signature de ${S.html(rem.signe.nom)}" src="${rem.signe.trace}" style="max-height:80px">` : ''}`
    return servirDocument(res, url, DOC.page(frm.titre, corps, { pied: 'Réponse enregistrée dans YEBA Center — journal de preuves chaîné' }), nomFichier(frm.titre))
  }
  if ((r = m(/^\/api\/pilotage\/formations\/([A-Za-z0-9_-]{3,40})\/feuille-emargement$/)) && methode === 'GET') {
    const f = db.lire('formation', r[1])
    const date = url.searchParams.get('date')
    if (!f || !S.DATE.test(date || '')) throw erreur(400, 'Formation et date requises.')
    let contenu = DOC.page(`Feuille d’émargement ${date}`, PR.feuille(f, date, S.html), { pied: 'Émargement électronique — YEBA Center' })
    if (url.searchParams.get('paraphe') === '1') contenu = PA.apposerHtml(contenu, { titre: `Feuille d’émargement ${date} — ${f.intitule}` })
    return servirDocument(res, url, contenu, nomFichier(`Emargement-${date}-${f.intitule}`))
  }

  // Revue trimestrielle (ind. 32) et registre des risques (DOC-25)
  if (route === '/risques' && methode === 'GET') return json(res, RV.risques())
  if (route === '/risques' && methode === 'POST') return json(res, RV.importerRisques((await lireJson(req, 512 * 1024)).risques), 201)
  if (route === '/revues' && methode === 'GET') return json(res, db.lister('revue').reverse().map(({ html, mesures, risques, ...x }) => ({ ...x, risques: risques.length })))
  if (route === '/revues' && methode === 'POST') {
    const b = await lireJson(req)
    return json(res, RV.generer(b.trimestre || RV.trimestreDe(Q.aujourdhui()), { participants: b.participants ? S.texte(b.participants, 400) : undefined }), 201)
  }
  if ((r = m(/^\/api\/pilotage\/revues\/(rev_[A-Za-z0-9_-]+)(?:\/(valider|document))?$/))) {
    if (!r[2] && methode === 'GET') return json(res, db.lire('revue', r[1]) || (() => { throw erreur(404, 'Revue introuvable.') })())
    if (!r[2] && methode === 'PATCH') return json(res, RV.completer(r[1], await lireJson(req, 128 * 1024)))
    const rv = db.lire('revue', r[1])
    if (!rv) throw erreur(404, 'Revue introuvable.')
    const page = () => DOC.page(`Revue trimestrielle ${rv.trimestre}`, RV.compteRendu(db.lire('revue', r[1]), S.html, SD.organisme()), { pied: 'Revue trimestrielle — YEBA-DOC-25 — RNQ indicateur 32' })
    if (r[2] === 'document' && methode === 'GET') return servirDocument(res, url, rv.statut === 'validee' ? rv.html : page(), nomFichier(`Revue-${rv.trimestre}`))
    if (r[2] === 'valider' && methode === 'POST') {
      const brouillon = db.lire('revue', r[1])
      const html = DOC.page(`Revue trimestrielle ${brouillon.trimestre}`, RV.compteRendu({ ...brouillon, statut: 'validee', valideeLe: new Date().toISOString(), html: null }, S.html, SD.organisme()), { pied: 'Revue trimestrielle validée — YEBA-DOC-25 — RNQ indicateur 32' })
      const v = RV.valider(r[1], html)
      return json(res, { ...v, html: undefined })
    }
  }

  // Veille réglementaire automatique (ind. 23, 24, 25) : propositions, jamais de modification seule
  if (route === '/veille' && methode === 'GET') return json(res, { propositions: VE.propositions(url.searchParams.get('statut') ?? 'a_examiner'), derniere: db.reglage('derniereVeille'), sources: VE.sources() })
  if (route === '/veille/collecter' && methode === 'POST') return json(res, await VE.collecter())
  if (route === '/veille/sources' && methode === 'PUT') return json(res, VE.definirSources((await lireJson(req)).sources))
  if ((r = m(/^\/api\/pilotage\/veille\/(pve_[A-Za-z0-9_-]+)\/(accepter|ecarter)$/)) && methode === 'POST') {
    const b = await lireJson(req)
    return json(res, r[2] === 'accepter' ? VE.accepter(r[1], { impact: b.impact, action: b.action, categorie: ['legale', 'metiers', 'pedagogique', 'technologique', 'handicap'].includes(b.categorie) ? b.categorie : undefined, amelioration: b.amelioration === true, echeance: S.DATE.test(b.echeance || '') ? b.echeance : null }) : VE.ecarter(r[1], b.motif))
  }
  if (route === '/certificat' && methode === 'PATCH') {
    const b = await lireJson(req)
    if (!S.DATE.test(b.fin || '')) throw erreur(400, 'Date de fin du certificat requise (AAAA-MM-JJ).')
    db.regler('certificatQualiopi', { numero: S.texte(b.numero, 40), fin: b.fin, aConfirmer: false })
    db.tracer('certificat.maj', { numero: S.texte(b.numero, 40), fin: b.fin }, 'dirigeant')
    return json(res, { ok: true })
  }

  // Avis ajoutés à la main (oral, courriel, Google, courrier) : affichés sur le site SEULEMENT avec un consentement
  // écrit daté (RGPD art. 6.1.a et 7 : preuve du consentement) et toujours signés « Prénom I. » (minimisation).
  if (route === '/avis' && methode === 'GET') {
    return json(res, { avis: db.lister('avis').reverse(), formations: db.lister('formation', (f) => !f.marqueBlanche).map((f) => ({ id: f.id, intitule: f.intitule })) })
  }
  if (route === '/avis' && methode === 'POST') {
    const b = await lireJson(req)
    const avis = lireAvis(b)
    const o = db.enregistrer('avis', { ...avis, publie: !!b.publie && !!avis.consentement })
    db.tracer('avis.ajout', { id: o.id, source: o.source, publie: o.publie }, 'dirigeant')
    return json(res, o)
  }
  const rAvis = route.match(/^\/avis\/(avi_[A-Za-z0-9_-]{4,40})$/)
  if (rAvis && methode === 'PATCH') {
    const b = await lireJson(req)
    const o = db.modifier('avis', rAvis[1], (a) => {
      if (b.texte !== undefined || b.auteur !== undefined || b.formation !== undefined || b.source !== undefined || b.note !== undefined || b.consentement !== undefined) Object.assign(a, lireAvis({ ...a, ...b }))
      if (b.publie !== undefined) {
        if (b.publie && !a.consentement) throw erreur(400, 'Sans consentement écrit daté, cet avis ne peut pas être publié.')
        a.publie = !!b.publie
      }
    })
    if (!o) throw erreur(404, 'Avis introuvable.')
    db.tracer('avis.maj', { id: o.id, publie: o.publie }, 'dirigeant')
    return json(res, o)
  }
  if (rAvis && methode === 'DELETE') {
    const ok = db.supprimer('avis', rAvis[1])
    db.tracer('avis.suppression', { id: rAvis[1] }, 'dirigeant')
    return json(res, { ok })
  }

  // Réglages, journal
  if (route === '/reglages' && methode === 'GET') return json(res, { vendeur: { ...F.VENDEUR_DEFAUT, ...db.reglage('vendeur', {}) }, delaiPaiementJours: db.reglage('delaiPaiementJours', 30), publication: db.reglage('publication', PUBLICATION_DEFAUT) })
  if (route === '/reglages' && methode === 'PATCH') {
    const b = await lireJson(req)
    if (b.vendeur) {
      const longs = { titresFormateur: 1500, conditionsAbandon: 2000, reglementInterieur: 20000 }
      const cles = ['nom', 'adresse', 'email', 'iban', 'siret', 'nda', 'qualiopi', 'representant', 'qualite', 'telephone', 'ville', 'referentHandicap', 'referentContact', 'mediateur', 'plateformeAgreee', ...Object.keys(longs)]
      if (b.vendeur.email && !S.EMAIL.test(b.vendeur.email)) throw erreur(400, 'Adresse e-mail invalide.')
      db.regler('vendeur', { ...db.reglage('vendeur', {}), ...Object.fromEntries(cles.filter((k) => b.vendeur[k] !== undefined).map((k) => [k, S.texte(b.vendeur[k], longs[k] || 200)])) })
    }
    if (b.delaiPaiementJours !== undefined) db.regler('delaiPaiementJours', S.nombre(b.delaiPaiementJours, 0, 60))
    if (b.publication) db.regler('publication', { indicateurs: Object.fromEntries(Object.keys(PUBLICATION_DEFAUT.indicateurs).map((k) => [k, !!b.publication.indicateurs?.[k]])), temoignages: !!b.publication.temoignages, masques: [].concat(b.publication.masques || []).map(String).slice(0, 500) })
    db.tracer('reglages.maj', Object.keys(b), 'dirigeant')
    return json(res, { ok: true })
  }
  if (route === '/journal' && methode === 'GET') return json(res, { lignes: db.lireJournal(300), integrite: db.verifierJournal() })

  throw erreur(404, 'Introuvable.')
}

/* ---------- Avis saisis à la main ---------- */
const SOURCES_AVIS = ['oral', 'courriel', 'google', 'courrier', 'questionnaire', 'autre']
function lireAvis(b) {
  const texte = S.texte(b.texte, 400)
  const auteur = S.texte(b.auteur, 80)
  if (texte.length < 12) throw erreur(400, 'L’avis doit faire au moins 12 caractères.')
  if (!/^[\p{L}' -]{1,60}$/u.test(auteur)) throw erreur(400, 'Indiquez le prénom et le nom de la personne (lettres seulement).')
  const formation = b.formation ? db.lire('formation', String(b.formation)) : null
  if (formation?.marqueBlanche) throw erreur(400, 'Formation en marque blanche : aucun avis ne peut être publié au nom de YEBA.')
  const c = b.consentement
  const consentement = c && S.DATE.test(c.date) && ['ecrit', 'courriel', 'formulaire'].includes(c.mode) ? { date: c.date, mode: c.mode, preuve: S.texte(c.preuve, 200) } : null
  const note = b.note == null || b.note === '' ? null : S.nombre(b.note, 1, 5)
  return { texte, auteur, formation: formation?.id || null, formationLibre: formation ? '' : S.texte(b.formationLibre, 120), source: SOURCES_AVIS.includes(b.source) ? b.source : 'autre', note, consentement }
}

/* ---------- Publication sur le site (indicateurs choisis + témoignages consentis) ---------- */
const PUBLICATION_DEFAUT = { indicateurs: { satisfaction: true, recommandation: true, objectifsAtteints: true, reussite: false, miseEnPratique: false, stagiaires: true }, temoignages: true, masques: [] }

export function publicationSite() {
  const reglages = db.reglage('publication', PUBLICATION_DEFAUT)
  const chaud = db.lister('questionnaire', (q) => ['chaud', 'froid', 'quiz'].includes(q.type))
  const analyses = chaud.map((q) => QS.analyser(q.id)).filter((a) => a.repondants > 0)
  const moyenne = (k, type) => {
    const v = analyses.filter((a) => !type || a.questionnaire.type === type).map((a) => [a.indicateurs[k], a.repondants]).filter(([x]) => x != null)
    const n = v.reduce((s, [, r]) => s + r, 0)
    return n ? { valeur: Math.round(v.reduce((s, [x, r]) => s + x * r, 0) / n), repondants: n } : null
  }
  const ind = {
    satisfaction: moyenne('satisfaction', 'chaud'),
    recommandation: moyenne('recommandation'),
    objectifsAtteints: moyenne('objectifsAtteints', 'chaud'),
    reussite: moyenne('reussite', 'quiz'),
    miseEnPratique: moyenne('miseEnPratique', 'froid'),
    stagiaires: { valeur: db.lister('formation', (f) => !f.marqueBlanche).reduce((s, f) => s + (f.apprenants || []).length, 0) },
  }
  const masques = new Set(reglages.masques || [])
  return {
    maj: new Date().toISOString(),
    indicateurs: Object.fromEntries(Object.entries(ind).filter(([k, v]) => reglages.indicateurs?.[k] && v)),
    // Marque blanche : jamais de témoignage d'une formation réalisée pour un autre centre
    temoignages: reglages.temoignages
      ? analyses
          .flatMap((a) => a.temoignages)
          .filter((t) => !db.lire('formation', t.formation)?.marqueBlanche)
          .map((t) => ({ ...t, formation: db.lire('formation', t.formation)?.intitule || '', id: createHash('sha256').update(t.texte + t.auteur).digest('hex').slice(0, 12) }))
          .concat(
            // Avis saisis à la main : publiés seulement si cochés ET consentement daté
            db.lister('avis', (a) => a.publie && a.consentement && !db.lire('formation', a.formation)?.marqueBlanche).map((a) => ({
              texte: a.texte,
              auteur: QS.signature(a.auteur),
              formation: db.lire('formation', a.formation)?.intitule || a.formationLibre || '',
              date: a.cree.slice(0, 10),
              id: createHash('sha256').update('avis:' + a.id).digest('hex').slice(0, 12),
            })),
          )
          .filter((t) => !masques.has(t.id))
          .slice(-40)
      : [],
  }
}

/* ---------- Fichiers statiques de l'application ---------- */
const TYPES_MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon' }
export function servirAppli(req, res, url) {
  if (!['GET', 'HEAD'].includes(req.method)) return false
  let chemin = decodeURIComponent(url.pathname)
  if (chemin === '/' || chemin === '/p/' || !extname(chemin)) chemin = '/index.html'
  const fichier = normalize(join(RACINE_APPLI, chemin))
  if (!fichier.startsWith(RACINE_APPLI) || !existsSync(fichier) || !statSync(fichier).isFile()) return false
  const ext = extname(fichier)
  res.writeHead(200, { ...ENTETES, 'Content-Type': TYPES_MIME[ext] || 'application/octet-stream', 'Content-Security-Policy': CSP_APPLI, 'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable' })
  res.end(req.method === 'HEAD' ? undefined : readFileSync(fichier))
  return true
}
