// Salles en direct (quiz piloté par le formateur, évaluations en salle) — Server-Sent Events, sans dépendance.
//
// Évaluation en salle (mode « libre ») : salle d'attente → intro du logo → questionnaire complet → fin.
//
// Quiz = JEU (mode « pilote ») :
//   1. Salle d'attente : chaque stagiaire scanne le QR, choisit un nom de joueur (25 caractères au plus)
//      puis un avatar parmi 30, avec un chrono de 1 min 30 : passé ce délai, un avatar libre lui est
//      attribué d'office. Un avatar choisi est définitif. Le formateur peut couper ce chrono (réglage gardé).
//      Le formateur voit qui est connecté, qui a choisi, et choisit le mode : simple, bonus ou mort subite.
//   2. Lancement : compte à rebours 5, 4, 3, 2, 1, LET'S GO sur l'écran projeté et sur les téléphones.
//   3. Questions minutées (20 s par défaut) : correction automatique à la fin du temps ou quand tout le
//      monde a répondu. Points selon la rapidité, les séries et le mode. Classement en direct.
//   4. Fin : podium (3e, 2e, 1er) projeté, classement complet enregistré (exportable) dans YEBA Center.
//
// Sécurité : code de salle de 6 caractères (31^6 ≈ 887 millions), jeton participant aléatoire de 128 bits,
// la bonne réponse n'est JAMAIS envoyée aux téléphones avant la phase de correction ; les points sont
// calculés par le serveur, jamais par le téléphone.
// RGPD : le nom de joueur peut être un pseudonyme ; le classement enregistré ne contient que ce nom,
// l'avatar et les points (minimisation, art. 5.1.c).
import { randomBytes, randomInt } from 'node:crypto'
import { enregistrer, lire, reglage, regler, tracer } from './entrepot.mjs'
import { enregistrerReponse, validerReponses } from './questionnaires.mjs'

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const salles = new Map()
const DUREE = 6 * 3600000
const MAX_SALLES = 30
const MAX_PARTICIPANTS = 80

export const NB_AVATARS = 30
export const NOM_MAX = 25
export const CHRONO_AVATAR = 90000 // 1 min 30
export const COMPTE_A_REBOURS = 6000 // 5, 4, 3, 2, 1, LET'S GO : une seconde chacun
export const DUREE_QUESTION = 20 // secondes, si la question n'en précise pas
export const MODES = {
  simple: { nom: 'Simple', regle: 'Bonne réponse : de 500 à 1 000 points selon la rapidité.' },
  bonus: { nom: 'Bonus', regle: 'Comme le mode simple, plus une prime de série (+100 par bonne réponse d’affilée, jusqu’à +500) et +200 pour une réponse éclair.' },
  mortsubite: { nom: 'Mort subite', regle: 'Points doublés et grosse prime de série (+200 par bonne réponse d’affilée, jusqu’à +1 000). Une mauvaise réponse retire 250 points.' },
}

const err = (code, message) => Object.assign(new Error(message), { code })

/** Points d'une réponse : calcul unique, côté serveur. t = temps de réponse (ms), T = temps accordé (ms). */
export function points(mode, juste, t, T, serie) {
  if (!juste) return mode === 'mortsubite' ? -250 : 0
  const base = Math.round(1000 * (1 - 0.5 * Math.min(Math.max(t, 0), T) / T))
  if (mode === 'bonus') return base + Math.min(100 * (serie - 1), 500) + (t <= T / 4 ? 200 : 0)
  if (mode === 'mortsubite') return 2 * base + Math.min(200 * (serie - 1), 1000)
  return base
}

export function creerSalle(questionnaireId, mode = 'pilote') {
  const qst = lire('questionnaire', questionnaireId)
  if (!qst) throw err(404, 'Questionnaire introuvable.')
  if (salles.size >= MAX_SALLES) nettoyer(true)
  let code
  do code = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
  while (salles.has(code))
  // Marque blanche (formation pour un autre centre) : aucun logo YEBA sur les téléphones
  const marque = !lire('formation', qst.formation)?.marqueBlanche
  const m = qst.type === 'quiz' ? mode : 'libre'
  const s = {
    code, questionnaire: qst.id, formation: qst.formation, titre: qst.titre, type: qst.type, marque, mode: m,
    jeu: m === 'pilote', modeJeu: 'simple', chronoAvatar: reglage('jeu.chronoAvatar', true) !== false,
    etat: 'attente', index: -1, participants: new Map(), apprenants: new Map(), formateurs: new Set(), corriges: new Set(), cree: Date.now(),
  }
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

const dureeQuestion = (x) => Math.min(Math.max(Number(x?.duree) || DUREE_QUESTION, 5), 120)

function questionPublique(qst, i) {
  const x = qst.questions[i]
  if (!x) return null
  const { bonne, explication, ...pub } = x // jamais la bonne réponse avant la correction
  return { ...pub, numero: i + 1, total: qst.questions.length, duree: dureeQuestion(x) }
}

function repartition(s, qst, i) {
  const x = qst.questions[i]
  const vals = [...s.participants.values()].map((p) => p.reponses[x.id]).filter((v) => v !== undefined)
  return { repondants: vals.length, options: (x.options || []).map((_, k) => vals.filter((v) => v === k).length) }
}

/** Classement : points, puis bonnes réponses, puis rapidité cumulée. */
export function classement(s) {
  return [...s.participants.values()]
    .sort((a, b) => b.score - a.score || b.bonnes - a.bonnes || a.tempsTotal - b.tempsTotal || a.rejoint - b.rejoint)
    .map((p, i) => ({ rang: i + 1, pseudo: p.pseudo, avatar: p.avatar, score: p.score, bonnes: p.bonnes, serieMax: p.serieMax }))
}
const rangDe = (s, p) => classement(s).findIndex((c) => c.pseudo === p.pseudo && c.avatar === p.avatar) + 1

function etatPublic(s, p = null) {
  const qst = lire('questionnaire', s.questionnaire)
  const base = { etat: s.etat, titre: s.titre, mode: s.mode, type: s.type, marque: s.marque, participants: s.participants.size, maintenant: Date.now() }
  if (s.jeu) {
    Object.assign(base, { jeu: true, modeJeu: s.modeJeu, regle: MODES[s.modeJeu].regle, chronoAvatar: s.chronoAvatar })
    if (p) base.moi = { pseudo: p.pseudo, avatar: p.avatar, limiteAvatar: s.chronoAvatar ? p.limiteAvatar : null, score: p.score, serie: p.serie, rang: rangDe(s, p), dernier: p.dernier }
    if (s.etat === 'attente') base.avatarsPris = [...s.participants.values()].map((x) => x.avatar).filter((a) => a !== null)
    if (s.etat === 'compte') base.compteA = s.compteA
    if (s.etat === 'fin') base.podium = classement(s).slice(0, 3)
  }
  if (s.mode === 'libre' && s.etat === 'question') return { ...base, questionnaire: { questions: qst.questions.map((_, i) => questionPublique(qst, i)) } }
  if (s.etat === 'question') return { ...base, question: questionPublique(qst, s.index), ouverteA: s.ouverteA, dejaRepondu: p ? p.reponses[qst.questions[s.index].id] !== undefined : false }
  if (s.etat === 'correction') {
    const x = qst.questions[s.index]
    return { ...base, question: questionPublique(qst, s.index), correction: { bonne: x.bonne ?? null, explication: x.explication || '' }, repartition: repartition(s, qst, s.index), maReponse: p ? p.reponses[x.id] ?? null : null }
  }
  return base
}

function resume(s) {
  const c = s.jeu ? classement(s) : []
  return {
    code: s.code, titre: s.titre, type: s.type, mode: s.mode, etat: s.etat, index: s.index,
    jeu: s.jeu, modeJeu: s.modeJeu, chronoAvatar: s.chronoAvatar, compteA: s.compteA || null, ouverteA: s.ouverteA || null, maintenant: Date.now(),
    participants: [...s.participants.values()].map((p) => ({
      pseudo: p.pseudo, avatar: p.avatar, connecte: p.flux > 0, limiteAvatar: s.chronoAvatar && p.avatar === null ? p.limiteAvatar : null,
      repondu: Object.keys(p.reponses).length, termine: !!p.termine, score: p.score,
    })),
    classement: c,
  }
}

function diffuser(s) {
  for (const [r, jeton] of s.apprenants) r.write(`event: etat\ndata: ${JSON.stringify(etatPublic(s, s.participants.get(jeton)))}\n\n`)
  // Flux formateur (session authentifiée) : question complète avec la bonne réponse, pour la projection
  const qst = lire('questionnaire', s.questionnaire)
  const enCours = s.mode === 'pilote' && (s.etat === 'question' || s.etat === 'correction')
  const x = enCours ? qst.questions[s.index] : null
  const priv = `event: salle\ndata: ${JSON.stringify({ ...resume(s), total: qst.questions.length, question: x ? { ...x, numero: s.index + 1, duree: dureeQuestion(x) } : null, detail: enCours ? repartition(s, qst, s.index) : null })}\n\n`
  for (const r of s.formateurs) r.write(priv)
}

/* ---------- Avatars ---------- */
function attribuerDefaut(s, p) {
  if (p.avatar !== null) return
  const pris = new Set([...s.participants.values()].map((x) => x.avatar).filter((a) => a !== null))
  const libres = Array.from({ length: NB_AVATARS }, (_, i) => i).filter((i) => !pris.has(i))
  p.avatar = libres.length ? libres[randomInt(libres.length)] : randomInt(NB_AVATARS)
  p.avatarParDefaut = true
}

function armerChrono(s, jeton, p) {
  clearTimeout(p.minuteurAvatar)
  p.limiteAvatar = Date.now() + CHRONO_AVATAR
  p.minuteurAvatar = setTimeout(() => {
    if (!s.chronoAvatar || p.avatar !== null || !s.participants.has(jeton)) return
    attribuerDefaut(s, p)
    diffuser(s)
  }, CHRONO_AVATAR + 250)
  p.minuteurAvatar.unref?.()
}

export function choisirAvatar(code, jeton, n) {
  const s = salle(code)
  const p = s?.participants.get(jeton)
  if (!p) throw err(403, 'Participant inconnu.')
  if (!s.jeu) throw err(409, 'Pas d’avatar pour cette activité.')
  if (p.avatar !== null) throw err(409, 'Votre avatar est déjà choisi : il ne peut plus être changé.')
  if (s.chronoAvatar && Date.now() > p.limiteAvatar) {
    attribuerDefaut(s, p)
    diffuser(s)
    throw err(409, 'Temps écoulé : un avatar vous a été attribué.')
  }
  const v = Number(n)
  if (!Number.isInteger(v) || v < 0 || v >= NB_AVATARS) throw err(400, 'Avatar invalide.')
  const pris = [...s.participants.values()].filter((x) => x !== p).map((x) => x.avatar)
  if (pris.includes(v) && pris.filter((a) => a !== null).length < NB_AVATARS) throw err(409, 'Cet avatar vient d’être pris : choisissez-en un autre.')
  p.avatar = v
  clearTimeout(p.minuteurAvatar)
  diffuser(s)
  return { ok: true, avatar: v }
}

/* ---------- Côté apprenant ---------- */
export function rejoindre(code, pseudo) {
  const s = salle(code)
  if (!s || s.etat === 'fin') throw err(404, 'Cette salle n’existe pas ou est fermée.')
  if (s.participants.size >= MAX_PARTICIPANTS) throw err(409, 'Salle complète.')
  const nom = String(pseudo || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim()
  if (nom.length < 2) throw err(400, s.jeu ? 'Indiquez votre nom de joueur (2 caractères au moins).' : 'Indiquez votre prénom (et l’initiale de votre nom).')
  if (s.jeu && [...nom].length > NOM_MAX) throw err(400, `Nom de joueur : ${NOM_MAX} caractères au plus.`)
  const final = [...nom].slice(0, s.jeu ? NOM_MAX : 40).join('')
  if (s.jeu && [...s.participants.values()].some((x) => x.pseudo.toLowerCase() === final.toLowerCase())) throw err(409, 'Ce nom de joueur est déjà pris dans la salle.')
  const jeton = randomBytes(16).toString('base64url')
  const p = { pseudo: final, avatar: null, reponses: {}, temps: {}, score: 0, serie: 0, serieMax: 0, bonnes: 0, tempsTotal: 0, dernier: null, flux: 0, rejoint: Date.now() }
  s.participants.set(jeton, p)
  if (s.jeu) {
    if (s.etat !== 'attente') attribuerDefaut(s, p) // arrivé en cours de partie : pas de temps à perdre
    else if (s.chronoAvatar) armerChrono(s, jeton, p)
  }
  diffuser(s)
  return { jeton, etat: etatPublic(s, p) }
}

export function ecouter(code, jeton, res, formateur = false) {
  const s = salle(code)
  if (!s) return false
  const p = formateur ? null : s.participants.get(jeton)
  if (!formateur && !p) return false
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no', 'X-Content-Type-Options': 'nosniff' })
  res.write('retry: 2000\n\n')
  if (formateur) s.formateurs.add(res)
  else {
    s.apprenants.set(res, jeton)
    p.flux++
  }
  const battement = setInterval(() => res.write(': ok\n\n'), 20000)
  res.on('close', () => {
    clearInterval(battement)
    if (formateur) s.formateurs.delete(res)
    else {
      s.apprenants.delete(res)
      p.flux = Math.max(0, p.flux - 1)
      if (salles.has(s.code)) diffuser(s) // présence à jour sur l'écran du formateur
    }
  })
  diffuser(s)
  return true
}

export function repondre(code, jeton, reponse) {
  const s = salle(code)
  const p = s?.participants.get(jeton)
  if (!p) throw err(403, 'Participant inconnu.')
  const qst = lire('questionnaire', s.questionnaire)
  if (s.mode === 'libre') {
    if (s.etat !== 'question' || p.termine) throw err(409, 'Le questionnaire n’est pas ouvert.')
    const v = validerReponses(qst, reponse)
    if (v.erreur) throw err(400, v.erreur)
    p.reponses = v.reponses
    p.termine = true
  } else {
    if (s.etat !== 'question') throw err(409, 'Attendez la question suivante.')
    const x = qst.questions[s.index]
    if (p.reponses[x.id] !== undefined) throw err(409, 'Réponse déjà enregistrée.')
    if (s.jeu && Date.now() > s.ouverteA + dureeQuestion(x) * 1000 + 500) throw err(409, 'Temps écoulé !')
    const n = Number(reponse)
    if (x.type === 'choix' && (!Number.isInteger(n) || n < 0 || n >= x.options.length)) throw err(400, 'Choix invalide.')
    p.reponses[x.id] = x.type === 'choix' ? n : String(reponse).slice(0, 500)
    p.temps[x.id] = Date.now()
    // Tout le monde a répondu : correction sans attendre la fin du chrono
    if (s.jeu && [...s.participants.values()].every((y) => y.reponses[x.id] !== undefined)) {
      clearTimeout(s.minuteur)
      const i = s.index
      s.minuteur = setTimeout(() => s.etat === 'question' && s.index === i && corriger(s), 900)
      s.minuteur.unref?.()
    }
  }
  diffuser(s)
  return { ok: true }
}

/* ---------- Déroulé du jeu ---------- */
function ouvrirQuestion(s, i) {
  const qst = lire('questionnaire', s.questionnaire)
  s.etat = 'question'
  s.index = i
  s.ouverteA = Date.now()
  clearTimeout(s.minuteur)
  if (s.jeu) {
    const T = dureeQuestion(qst.questions[i]) * 1000
    s.minuteur = setTimeout(() => s.etat === 'question' && s.index === i && corriger(s), T + 600)
    s.minuteur.unref?.()
  }
  diffuser(s)
}

function corriger(s) {
  if (s.etat !== 'question') return
  clearTimeout(s.minuteur)
  s.etat = 'correction'
  if (s.jeu && !s.corriges.has(s.index)) {
    s.corriges.add(s.index)
    const x = lire('questionnaire', s.questionnaire).questions[s.index]
    const T = dureeQuestion(x) * 1000
    for (const p of s.participants.values()) {
      const r = p.reponses[x.id]
      if (x.bonne === undefined || x.bonne === null) { p.dernier = null; continue }
      if (r === undefined) { p.serie = 0; p.dernier = { repondu: false, juste: false, gain: 0, serie: 0 }; continue }
      const t = Math.min(Math.max((p.temps[x.id] || s.ouverteA) - s.ouverteA, 0), T)
      const juste = r === x.bonne
      p.serie = juste ? p.serie + 1 : 0
      const gain = points(s.modeJeu, juste, t, T, p.serie)
      const avant = p.score
      p.score = Math.max(0, p.score + gain)
      if (juste) p.bonnes++
      p.serieMax = Math.max(p.serieMax, p.serie)
      p.tempsTotal += t
      p.dernier = { repondu: true, juste, gain: p.score - avant, serie: p.serie, eclair: juste && t <= T / 4 }
    }
  }
  diffuser(s)
}

/* ---------- Côté formateur ---------- */
export function commander(code, action, valeur) {
  const s = salle(code)
  if (!s) throw err(404, 'Salle introuvable.')
  const qst = lire('questionnaire', s.questionnaire)
  const derniere = s.index >= qst.questions.length - 1
  switch (action) {
    case 'mode':
      if (!s.jeu || s.etat !== 'attente') throw err(409, 'Le mode se choisit avant le lancement.')
      if (!MODES[valeur]) throw err(400, 'Mode inconnu.')
      s.modeJeu = valeur
      break
    case 'chrono': {
      if (!s.jeu || s.etat !== 'attente') throw err(409, 'Le chrono se règle avant le lancement.')
      s.chronoAvatar = valeur !== false
      regler('jeu.chronoAvatar', s.chronoAvatar) // gardé pour les prochaines parties
      if (s.chronoAvatar) for (const [j, p] of s.participants) if (p.avatar === null) armerChrono(s, j, p)
      break
    }
    case 'lancer':
      if (s.etat !== 'attente') break
      if (s.jeu) {
        for (const p of s.participants.values()) { attribuerDefaut(s, p); clearTimeout(p.minuteurAvatar) }
        s.etat = 'compte'
        s.compteA = Date.now()
        tracer('jeu.lance', { code, mode: s.modeJeu, joueurs: s.participants.size }, 'dirigeant')
        setTimeout(() => s.etat === 'compte' && ouvrirQuestion(s, 0), COMPTE_A_REBOURS).unref?.()
      } else {
        s.etat = 'intro' // intro animée sur tous les téléphones (≈ 6 s), puis le questionnaire
        setTimeout(() => {
          if (s.etat !== 'intro') return
          s.etat = 'question'
          s.index = -1
          s.ouverteA = Date.now()
          diffuser(s)
        }, 6500)
      }
      break
    case 'corriger':
      if (s.mode !== 'pilote' || s.etat !== 'question') break
      corriger(s)
      return resume(s)
    case 'suivante':
      if (s.mode !== 'pilote' || s.etat !== 'correction') break
      if (derniere) return commander(code, 'terminer')
      ouvrirQuestion(s, s.index + 1)
      return resume(s)
    case 'terminer': {
      if (s.etat === 'fin') return resume(s)
      clearTimeout(s.minuteur)
      s.etat = 'fin'
      for (const p of s.participants.values()) if (Object.keys(p.reponses).length) enregistrerReponse(qst, p.pseudo, p.reponses)
      if (s.jeu && s.participants.size) {
        const c = classement(s)
        s.partie = enregistrer('partie', { ...(qst.test === true ? { test: true } : {}), questionnaire: qst.id, formation: qst.formation, titre: qst.titre, mode: s.modeJeu, questions: qst.questions.length, date: new Date().toISOString(), classement: c }).id
      }
      tracer('salle.terminee', { code, questionnaire: qst.id, participants: s.participants.size, partie: s.partie || null }, 'dirigeant')
      diffuser(s)
      setTimeout(() => fermerFlux(s), 180000).unref?.() // 3 min : le podium reste affiché sur les téléphones
      return { ...resume(s), partie: s.partie || null }
    }
    default:
      throw err(400, 'Commande inconnue.')
  }
  diffuser(s)
  return resume(s)
}

export const resumeSalle = (code) => (salle(code) ? resume(salle(code)) : null)

function fermerFlux(s) {
  clearTimeout(s.minuteur)
  for (const p of s.participants.values()) clearTimeout(p.minuteurAvatar)
  for (const r of [...s.apprenants.keys(), ...s.formateurs]) r.end()
  salles.delete(s.code)
}
function nettoyer(force = false) {
  const t = Date.now()
  for (const s of salles.values()) if (t - s.cree > DUREE || (force && s.etat === 'fin')) fermerFlux(s)
}
setInterval(nettoyer, 600000).unref()
