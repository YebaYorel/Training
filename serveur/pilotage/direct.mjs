// Salles en direct (quiz piloté par le formateur, évaluations en salle) — Server-Sent Events, sans dépendance.
// Déroulé : salle d'attente (les apprenants scannent le QR code) → le formateur lance → intro animée du logo
// (gravure au chalumeau puis illumination) → questions une à une (mode « pilote ») ou questionnaire complet
// (mode « libre » : évaluation à chaud) → correction après chaque question → fin, résultats enregistrés.
// Sécurité : code de salle de 6 caractères (31^6 ≈ 887 millions), jeton participant aléatoire de 128 bits,
// la bonne réponse n'est JAMAIS envoyée aux téléphones avant la phase de correction.
import { randomBytes, randomInt } from 'node:crypto'
import { lire } from './entrepot.mjs'
import { enregistrerReponse, validerReponses } from './questionnaires.mjs'
import { tracer } from './entrepot.mjs'

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const salles = new Map()
const DUREE = 6 * 3600000
const MAX_SALLES = 30
const MAX_PARTICIPANTS = 80

export function creerSalle(questionnaireId, mode = 'pilote') {
  const qst = lire('questionnaire', questionnaireId)
  if (!qst) throw Object.assign(new Error('Questionnaire introuvable.'), { code: 404 })
  if (salles.size >= MAX_SALLES) nettoyer(true)
  let code
  do code = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
  while (salles.has(code))
  // Marque blanche (formation pour un autre centre) : aucun logo YEBA sur les téléphones
  const marque = !lire('formation', qst.formation)?.marqueBlanche
  const s = { code, questionnaire: qst.id, formation: qst.formation, titre: qst.titre, type: qst.type, marque, mode: qst.type === 'quiz' ? mode : 'libre', etat: 'attente', index: -1, participants: new Map(), apprenants: new Set(), formateurs: new Set(), cree: Date.now() }
  salles.set(code, s)
  tracer('salle.creee', { code, questionnaire: qst.id, type: qst.type }, 'dirigeant')
  return resume(s)
}

export const salle = (code) => salles.get(String(code || '').toUpperCase())

/** Salle ouverte la plus récente (d'une formation, ou toutes formations) : cible du QR permanent. */
export function salleOuverte(formationId = null) {
  let choix = null
  for (const s of salles.values()) {
    if (s.etat === 'fin' || Date.now() - s.cree > DUREE) continue
    if (formationId && s.formation !== formationId) continue
    if (!choix || s.cree > choix.cree) choix = s
  }
  return choix && { code: choix.code, formation: choix.formation, marque: choix.marque, titre: choix.titre }
}

function questionPublique(qst, i) {
  const x = qst.questions[i]
  if (!x) return null
  const { bonne, explication, ...pub } = x // jamais la bonne réponse avant la correction
  return { ...pub, numero: i + 1, total: qst.questions.length }
}

function repartition(s, qst, i) {
  const x = qst.questions[i]
  const vals = [...s.participants.values()].map((p) => p.reponses[x.id]).filter((v) => v !== undefined)
  return { repondants: vals.length, options: (x.options || []).map((_, k) => vals.filter((v) => v === k).length) }
}

function etatPublic(s) {
  const qst = lire('questionnaire', s.questionnaire)
  const base = { etat: s.etat, titre: s.titre, mode: s.mode, type: s.type, marque: s.marque, participants: s.participants.size }
  if (s.mode === 'libre' && ['question'].includes(s.etat)) return { ...base, questionnaire: { questions: qst.questions.map((_, i) => questionPublique(qst, i)) } }
  if (s.etat === 'question') return { ...base, question: questionPublique(qst, s.index), ouverteA: s.ouverteA }
  if (s.etat === 'correction') {
    const x = qst.questions[s.index]
    return { ...base, question: questionPublique(qst, s.index), correction: { bonne: x.bonne ?? null, explication: x.explication || '' }, repartition: repartition(s, qst, s.index) }
  }
  return base
}

function resume(s) {
  return { code: s.code, titre: s.titre, type: s.type, mode: s.mode, etat: s.etat, index: s.index, participants: [...s.participants.values()].map((p) => ({ pseudo: p.pseudo, repondu: Object.keys(p.reponses).length, termine: !!p.termine })) }
}

function diffuser(s) {
  const pub = `event: etat\ndata: ${JSON.stringify(etatPublic(s))}\n\n`
  for (const r of s.apprenants) r.write(pub)
  // Flux formateur (session authentifiée) : question complète avec la bonne réponse, pour la projection
  const qst = lire('questionnaire', s.questionnaire)
  const enCours = s.mode === 'pilote' && (s.etat === 'question' || s.etat === 'correction')
  const priv = `event: salle\ndata: ${JSON.stringify({ ...resume(s), total: qst.questions.length, question: enCours ? { ...qst.questions[s.index], numero: s.index + 1 } : null, detail: enCours ? repartition(s, qst, s.index) : null })}\n\n`
  for (const r of s.formateurs) r.write(priv)
}

/* ---------- Côté apprenant ---------- */
export function rejoindre(code, pseudo) {
  const s = salle(code)
  if (!s || s.etat === 'fin') throw Object.assign(new Error('Cette salle n’existe pas ou est fermée.'), { code: 404 })
  if (s.participants.size >= MAX_PARTICIPANTS) throw Object.assign(new Error('Salle complète.'), { code: 409 })
  const nom = String(pseudo || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40)
  if (nom.length < 2) throw Object.assign(new Error('Indiquez votre prénom (et l’initiale de votre nom).'), { code: 400 })
  const jeton = randomBytes(16).toString('base64url')
  s.participants.set(jeton, { pseudo: nom, reponses: {}, rejoint: Date.now() })
  diffuser(s)
  return { jeton, etat: etatPublic(s) }
}

export function ecouter(code, jeton, res, formateur = false) {
  const s = salle(code)
  if (!s) return false
  if (!formateur && !s.participants.has(jeton)) return false
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no', 'X-Content-Type-Options': 'nosniff' })
  res.write('retry: 2000\n\n')
  const groupe = formateur ? s.formateurs : s.apprenants
  groupe.add(res)
  const battement = setInterval(() => res.write(': ok\n\n'), 20000)
  res.on('close', () => {
    clearInterval(battement)
    groupe.delete(res)
  })
  diffuser(s)
  return true
}

export function repondre(code, jeton, reponse) {
  const s = salle(code)
  const p = s?.participants.get(jeton)
  if (!p) throw Object.assign(new Error('Participant inconnu.'), { code: 403 })
  const qst = lire('questionnaire', s.questionnaire)
  if (s.mode === 'libre') {
    if (s.etat !== 'question' || p.termine) throw Object.assign(new Error('Le questionnaire n’est pas ouvert.'), { code: 409 })
    const v = validerReponses(qst, reponse)
    if (v.erreur) throw Object.assign(new Error(v.erreur), { code: 400 })
    p.reponses = v.reponses
    p.termine = true
  } else {
    if (s.etat !== 'question') throw Object.assign(new Error('Attendez la question suivante.'), { code: 409 })
    const x = qst.questions[s.index]
    if (p.reponses[x.id] !== undefined) throw Object.assign(new Error('Réponse déjà enregistrée.'), { code: 409 })
    const n = Number(reponse)
    if (x.type === 'choix' && (!Number.isInteger(n) || n < 0 || n >= x.options.length)) throw Object.assign(new Error('Choix invalide.'), { code: 400 })
    p.reponses[x.id] = x.type === 'choix' ? n : String(reponse).slice(0, 500)
  }
  diffuser(s)
  return { ok: true }
}

/* ---------- Côté formateur ---------- */
export function commander(code, action) {
  const s = salle(code)
  if (!s) throw Object.assign(new Error('Salle introuvable.'), { code: 404 })
  const qst = lire('questionnaire', s.questionnaire)
  const derniere = s.index >= qst.questions.length - 1
  switch (action) {
    case 'lancer': // intro animée sur tous les téléphones (≈ 6 s), puis 1re question / questionnaire
      s.etat = 'intro'
      diffuser(s)
      setTimeout(() => {
        if (s.etat !== 'intro') return
        s.etat = 'question'
        s.index = s.mode === 'libre' ? -1 : 0
        s.ouverteA = Date.now()
        diffuser(s)
      }, 6500)
      break
    case 'corriger':
      if (s.mode !== 'pilote' || s.etat !== 'question') break
      s.etat = 'correction'
      break
    case 'suivante':
      if (s.mode !== 'pilote') break
      if (derniere) return commander(code, 'terminer')
      s.etat = 'question'
      s.index++
      s.ouverteA = Date.now()
      break
    case 'terminer':
      s.etat = 'fin'
      for (const p of s.participants.values()) if (Object.keys(p.reponses).length) enregistrerReponse(qst, p.pseudo, p.reponses)
      tracer('salle.terminee', { code, questionnaire: qst.id, participants: s.participants.size }, 'dirigeant')
      diffuser(s)
      setTimeout(() => fermerFlux(s), 30000)
      return resume(s)
    default:
      throw Object.assign(new Error('Commande inconnue.'), { code: 400 })
  }
  diffuser(s)
  return resume(s)
}

export const resumeSalle = (code) => (salle(code) ? resume(salle(code)) : null)

function fermerFlux(s) {
  for (const r of [...s.apprenants, ...s.formateurs]) r.end()
  salles.delete(s.code)
}
function nettoyer(force = false) {
  const t = Date.now()
  for (const s of salles.values()) if (t - s.cree > DUREE || (force && s.etat === 'fin')) fermerFlux(s)
}
setInterval(nettoyer, 600000).unref()
