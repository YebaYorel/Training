// Espace Test : une session fictive pour essayer soi-même l'émargement, les évaluations et le quiz, comme un stagiaire.
// Tout ce qu'elle produit porte `test: true` : exclu des listes, des statistiques, du BPF, de Qualiopi et des avis
// (voir entrepot.lister). Aucun e-mail n'est préparé pour elle. Un bouton remet tout à zéro.
// Horaires : saisis par le dirigeant à chaque création, jamais supposés par le code.
import { enregistrer, lire, lister, supprimer, tracer } from './entrepot.mjs'
import { creerQuestionnaire } from './questionnaires.mjs'
import { aujourdhui } from './qualiopi.mjs'

export const ID_FORMATION = 'for_test'
export const ID_STAGIAIRE = 'per_test'
const HHMM = /^\d{2}:\d{2}$/
const PAUSES = /^(\d{2}:\d{2}-\d{2}:\d{2})(,\d{2}:\d{2}-\d{2}:\d{2})*$/

/** Quelques questions d'exemple, utilisées seulement si aucun quiz réel n'est choisi pour l'essai. */
const QUIZ_EXEMPLE = [
  { libelle: 'Exemple — Combien de temps dure l’évaluation à chaud ?', options: ['Environ 2 minutes', 'Environ 20 minutes', 'Une demi-journée'], bonne: 0, explication: '9 questions courtes, sur téléphone.' },
  { libelle: 'Exemple — Quand part l’évaluation à froid ?', options: ['Le soir même', 'À J+60, deux mois après', 'Un an après'], bonne: 1, explication: 'Deux mois après la fin, par e-mail avec un lien et un QR code.' },
  { libelle: 'Exemple — Où le stagiaire émarge-t-il ?', options: ['Sur son téléphone, dans son espace', 'Uniquement sur papier', 'Par e-mail'], bonne: 0, explication: 'Dans son espace personnel ; la feuille papier reste possible.' },
]

export function etat() {
  const f = lire('formation', ID_FORMATION)
  if (!f) return { active: false }
  const qs = lister('questionnaire', (q) => q.formation === f.id, { test: true })
  return {
    active: true,
    id: f.id,
    date: f.debut,
    jour: f.jours?.[0] || null,
    questionnaires: qs.map((q) => ({ id: q.id, type: q.type, titre: q.titre, reponses: lister('reponse', (r) => r.questionnaire === q.id, { test: true }).length })),
    emargements: lister('emargementE', (e) => e.formation === f.id, { test: true }).map(({ date, demi, heure }) => ({ date, demi, heure })),
  }
}

/** Vide l'espace Test (session, stagiaire fictif, questionnaires, réponses, émargements, parties, accès). */
export function vider() {
  let n = 0
  for (const type of ['questionnaire', 'reponse', 'emargementE', 'partie', 'acces', 'fichier', 'signature', 'formulaire']) {
    for (const o of lister(type, (x) => x.formation === ID_FORMATION, { test: true })) n += supprimer(type, o.id) ? 1 : 0
  }
  n += supprimer('formation', ID_FORMATION) ? 1 : 0
  n += supprimer('personne', ID_STAGIAIRE) ? 1 : 0
  if (n) tracer('test.vide', { objets: n }, 'dirigeant')
  return { supprimes: n }
}

/**
 * Crée (ou recrée) la session de test du jour.
 * @param {{debut:string, fin:string, pauses?:string, objectifs?:string[], quizDe?:string}} b
 */
export function creer(b = {}) {
  if (!HHMM.test(b.debut || '') || !HHMM.test(b.fin || '') || b.fin <= b.debut) throw Object.assign(new Error('Saisis l’heure de début et de fin (ex. 08:00 et 16:00) : je ne les devine jamais.'), { code: 400 })
  const pauses = String(b.pauses || '').replace(/\s/g, '')
  if (pauses && !PAUSES.test(pauses)) throw Object.assign(new Error('Pauses au format 10:00-10:15,12:00-13:00.'), { code: 400 })
  vider()
  const date = aujourdhui()
  const objectifs = [].concat(b.objectifs || []).map((o) => String(o).trim().slice(0, 400)).filter(Boolean).slice(0, 8)
  enregistrer('personne', { id: ID_STAGIAIRE, test: true, nom: 'Stagiaire Test', email: '', entreprise: 'Session fictive' })
  const f = enregistrer('formation', {
    id: ID_FORMATION, test: true, intitule: 'SESSION TEST — fictive, ne compte nulle part', type: 'intra', modalite: 'presentiel', statut: 'prevue',
    debut: date, fin: date, jours: [{ date, debut: b.debut, fin: b.fin, pauses }], apprenants: [ID_STAGIAIRE], pieces: {},
    objectifs: objectifs.length ? objectifs : ['Essayer l’émargement électronique', 'Essayer les évaluations à chaud et à froid', 'Essayer le quiz en direct'],
  })
  // Quiz : celui d'une vraie formation (copie des questions, l'original n'est pas touché) ou l'exemple.
  const source = b.quizDe ? lire('questionnaire', String(b.quizDe)) : null
  const questionsQuiz = source?.type === 'quiz' ? source.questions.map(({ libelle, options, bonne, explication, duree }) => ({ libelle, options, bonne, explication, duree })) : QUIZ_EXEMPLE
  for (const type of ['positionnement', 'chaud', 'froid']) creerQuestionnaire(f, type)
  creerQuestionnaire(f, 'quiz', questionsQuiz)
  tracer('test.cree', { date, quiz: source?.id || 'exemple' }, 'dirigeant')
  return etat()
}

/** Quiz réels disponibles pour un essai (titre et nombre de questions). */
export const quizDisponibles = () => lister('questionnaire', (q) => q.type === 'quiz').map((q) => ({ id: q.id, titre: q.titre, questions: q.questions.length }))
