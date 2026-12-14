// Questionnaires : positionnement (avant), quiz (pendant, piloté en direct), évaluation à chaud (fin), à froid (J+60, deux mois après).
// Les réponses sont traitées comme un sondage : moyennes, répartitions, taux, NPS, verbatims, points à retravailler.
// RGPD : minimisation — l'apprenant donne un prénom + initiale (ou rien pour les évaluations anonymes) ;
// la question handicap ne demande JAMAIS la nature du handicap (donnée de santé, RGPD art. 9) : oui / non seulement.
import { enregistrer, lire, lister, nouvelId } from './entrepot.mjs'

const ECHELLE5 = ['Pas du tout', 'Peu', 'Moyennement', 'Bien', 'Très bien']
const q = (id, type, libelle, extra = {}) => ({ id, type, libelle, ...extra })

/* ---------- Modèles ---------- */
export function modelePositionnement(f) {
  const obj = f.objectifs?.length ? f.objectifs : ['Objectif 1 (à préciser dans la formation)']
  return [
    q('poste', 'texte', 'Quel est votre poste actuel ?', { court: true }),
    q('experience', 'choix', 'Votre expérience du sujet de la formation', { options: ['Aucune', 'Moins d’un an', '1 à 3 ans', 'Plus de 3 ans'] }),
    ...obj.map((o, i) => q('auto_' + i, 'echelle', `Où en êtes-vous aujourd’hui ? — ${o}`, { options: ['Je ne connais pas', 'J’en ai entendu parler', 'Je le fais avec de l’aide', 'Je le fais seul(e)', 'Je pourrais l’expliquer à un collègue'], objectif: i })),
    q('situations', 'texte', 'Quelles situations concrètes de votre travail voulez-vous mieux maîtriser ?'),
    q('attentes', 'texte', 'Qu’attendez-vous de cette formation ? Qu’est-ce qui la rendrait réussie pour vous ?'),
    q('craintes', 'texte', 'Y a-t-il quelque chose qui vous inquiète ou que vous souhaitez éviter ?', { facultatif: true }),
    q('amenagement', 'oui_non', 'Avez-vous besoin d’un aménagement pour suivre la formation ? (sans préciser pourquoi : le référent handicap vous contactera en toute confidentialité)'),
    ...(f.questionsPositionnement || []).map((x, i) => q('connaissance_' + i, 'choix', x.libelle, { options: x.options, bonne: x.bonne, connaissance: true })),
  ]
}

/**
 * Évaluation à chaud — volontairement courte (9 questions, ≈ 2 minutes), sur téléphone via le QR du dernier jour.
 * Couvre ce que demandent Qualiopi (RNQ 2 : satisfaction publiée ; 11 : perception de l'atteinte des objectifs ;
 * 26 : accessibilité ; 30 : appréciations) et le contrôle de la DEETS, sans question superflue.
 * L'atteinte réelle des objectifs reste mesurée par la grille critériée et le quiz, pas par ce questionnaire.
 */
export function modeleChaud(f) {
  const obj = f.objectifs?.length ? f.objectifs : []
  return [
    q('global', 'echelle', 'Globalement, êtes-vous satisfait(e) de la formation ?', { options: ECHELLE5, indicateur: 'satisfaction' }),
    q('objectifs', 'echelle', 'Les objectifs annoncés au début de la formation sont-ils atteints pour vous ?', { options: ECHELLE5, objectif: 'ensemble', indicateur: 'objectifs' }),
    ...(obj.length ? [q('retravailler', 'multi', 'Un objectif que vous aimeriez retravailler ? (facultatif)', { options: [...obj, 'Aucun, tout est clair'], facultatif: true })] : []),
    q('animation', 'echelle', 'Animation et supports (clarté, exemples, PowerPoint, ressource remise)', { options: ECHELLE5 }),
    q('rythme', 'choix', 'Le rythme était…', { options: ['Trop lent', 'Adapté', 'Trop rapide'] }),
    q('organisation', 'echelle', 'Organisation, lieu, accueil et accessibilité', { options: ECHELLE5 }),
    q('utilite', 'echelle', 'Pourrez-vous l’appliquer dans votre travail ?', { options: ECHELLE5 }),
    q('nps', 'nps', 'Recommanderiez-vous cette formation à un collègue ? (0 = jamais, 10 = sans hésiter)', { indicateur: 'recommandation' }),
    q('ameliorer', 'texte', 'Une chose à améliorer ?', { facultatif: true }),
    q('temoignage', 'texte', 'Un mot pour les futurs stagiaires', { facultatif: true }),
    q('publication', 'oui_non', 'J’accepte que ce mot soit publié sur le site, signé de mon prénom et de l’initiale de mon nom (retrait possible à tout moment).', { consentement: true }),
  ]
}

export function modeleFroid(f) {
  const obj = f.objectifs?.length ? f.objectifs : []
  return [
    q('pratique', 'choix', 'Depuis la formation, avez-vous mis en pratique ce que vous avez appris ?', { options: ['Pas encore', 'Parfois', 'Souvent', 'Tous les jours'], indicateur: 'mise_en_pratique' }),
    ...obj.map((o, i) => q('maitrise_' + i, 'echelle', `Aujourd’hui, vous maîtrisez… — ${o}`, { options: ECHELLE5, objectif: i, indicateur: 'objectifs' })),
    q('concret', 'texte', 'Qu’est-ce que la formation vous a permis de faire concrètement ? (un exemple)'),
    q('obstacles', 'multi', 'Qu’est-ce qui vous a freiné(e) ?', { options: ['Le temps', 'Les outils', 'L’organisation de mon service', 'Besoin d’approfondir', 'Rien, tout va bien'] }),
    q('impact', 'echelle', 'Impact sur la qualité ou la rapidité de votre travail', { options: ECHELLE5, indicateur: 'impact' }),
    q('confiance', 'echelle', 'Comment vous sentez-vous aujourd’hui face à ce sujet ?', { options: ['Perdu(e)', 'Hésitant(e)', 'Correct', 'À l’aise', 'Très à l’aise'] }),
    q('complement', 'texte', 'Avez-vous besoin d’un complément ? Lequel ?', { facultatif: true }),
    q('nps', 'nps', 'Recommanderiez-vous cette formation à un collègue ?', { indicateur: 'recommandation' }),
    q('temoignage', 'texte', 'Votre témoignage, deux mois après', { facultatif: true }),
    q('publication', 'oui_non', 'J’accepte que ce témoignage soit publié sur le site, signé de mon prénom et de l’initiale de mon nom (retrait possible à tout moment).', { consentement: true }),
  ]
}

/** Indicateur 30 : appréciation de l'ENTREPRISE (employeur, commanditaire) — pas seulement des stagiaires. */
export function modeleEntreprise(f) {
  return [
    q('global', 'echelle', 'Globalement, êtes-vous satisfait(e) de la formation achetée ?', { options: ECHELLE5, indicateur: 'satisfaction' }),
    q('besoin', 'echelle', 'La formation a-t-elle répondu au besoin exprimé au départ ?', { options: ECHELLE5, indicateur: 'objectifs' }),
    q('organisation', 'echelle', 'Organisation : documents reçus à temps, convocation, échanges', { options: ECHELLE5 }),
    q('changements', 'echelle', 'Constatez-vous des changements dans le travail des personnes formées ?', { options: ['Aucun', 'Peu', 'Quelques-uns', 'Nets', 'Très nets'], indicateur: 'impact' }),
    q('exemple', 'texte', 'Un exemple concret de changement observé', { facultatif: true }),
    q('ameliorer', 'texte', 'Ce que nous devrions améliorer', { facultatif: true }),
    q('nouveau', 'texte', 'Un autre besoin de formation dans votre équipe ?', { facultatif: true }),
    q('nps', 'nps', 'Recommanderiez-vous l’organisme à une autre entreprise ?', { indicateur: 'recommandation' }),
  ]
}

/** Indicateur 30 : appréciation du FINANCEUR (OPCO, collectivité, France Travail…). Questions factuelles, sans donnée personnelle. */
export function modeleFinanceur(f) {
  return [
    q('global', 'echelle', 'Globalement, êtes-vous satisfait(e) de la collaboration avec l’organisme ?', { options: ECHELLE5, indicateur: 'satisfaction' }),
    q('pieces', 'echelle', 'Les pièces (convention, programme, émargements, certificat de réalisation) étaient-elles complètes et à temps ?', { options: ECHELLE5 }),
    q('facturation', 'echelle', 'La facturation était-elle claire et conforme ?', { options: ECHELLE5 }),
    q('reactivite', 'echelle', 'Réactivité de l’organisme à vos demandes', { options: ECHELLE5 }),
    q('ameliorer', 'texte', 'Ce que nous devrions améliorer', { facultatif: true }),
  ]
}

/** Quiz : questions fournies (ou issues du séquençage), chacune avec la bonne réponse et l'explication. */
export function normaliserQuiz(questions = []) {
  return questions.slice(0, 40).map((x, i) => ({
    id: 'q' + i,
    type: x.options?.length ? 'choix' : 'texte',
    libelle: String(x.libelle || x.question || '').slice(0, 400),
    options: (x.options || []).slice(0, 6).map((o) => String(o).slice(0, 200)),
    bonne: Number.isInteger(x.bonne) ? x.bonne : null,
    explication: String(x.explication || '').slice(0, 600),
    duree: Math.min(120, Math.max(10, Number(x.duree) || 30)),
  }))
}

export const TITRES = { positionnement: 'Questionnaire de positionnement', quiz: 'Quiz', chaud: 'Évaluation à chaud', froid: 'Évaluation à froid (J+60)', entreprise: 'Appréciation de l’entreprise', financeur: 'Appréciation du financeur' }
const MODELES = { positionnement: modelePositionnement, chaud: modeleChaud, froid: modeleFroid, entreprise: modeleEntreprise, financeur: modeleFinanceur }

export function creerQuestionnaire(formation, type, questions) {
  const qs = MODELES[type] ? MODELES[type](formation) : normaliserQuiz(questions)
  return enregistrer('questionnaire', {
    id: nouvelId('qst_'),
    ...(formation.test === true ? { test: true } : {}),
    formation: formation.id,
    type,
    titre: `${TITRES[type]} — ${formation.intitule}`,
    questions: qs,
    ouvert: true,
  })
}

/* ---------- Réponses ---------- */
export function validerReponses(questionnaire, brut) {
  const r = {}
  for (const x of questionnaire.questions) {
    const v = brut?.[x.id]
    if (v === undefined || v === null || v === '') {
      if (!x.facultatif && x.type !== 'texte') return { erreur: `Réponse manquante : « ${x.libelle.slice(0, 60)}… »` }
      continue
    }
    if (x.type === 'texte') r[x.id] = String(v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 2000)
    else if (x.type === 'oui_non') r[x.id] = v === true || v === 'oui'
    else if (x.type === 'nps') r[x.id] = Math.max(0, Math.min(10, Math.round(Number(v))))
    else if (x.type === 'multi') r[x.id] = [...new Set([].concat(v).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < x.options.length))]
    else {
      const n = Number(v)
      if (!Number.isInteger(n) || n < 0 || n >= x.options.length) return { erreur: 'Réponse hors des choix proposés.' }
      r[x.id] = n
    }
  }
  return { reponses: r }
}

export function enregistrerReponse(questionnaire, participant, reponses) {
  return enregistrer('reponse', { ...(questionnaire.test === true ? { test: true } : {}), questionnaire: questionnaire.id, formation: questionnaire.formation, type: questionnaire.type, participant: String(participant || 'Anonyme').slice(0, 60), reponses })
}

/* ---------- Analyse (façon sondage) ---------- */
const moyenne = (t) => (t.length ? t.reduce((a, b) => a + b, 0) / t.length : null)
const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : null)

export function analyser(questionnaireId) {
  const qst = lire('questionnaire', questionnaireId)
  const reps = lister('reponse', (r) => r.questionnaire === questionnaireId, { test: true })
  const n = reps.length
  const questions = qst.questions.map((x) => {
    const vals = reps.map((r) => r.reponses[x.id]).filter((v) => v !== undefined)
    const base = { id: x.id, libelle: x.libelle, type: x.type, repondants: vals.length }
    if (x.type === 'texte') return { ...base, verbatims: vals.filter(Boolean) }
    if (x.type === 'oui_non') return { ...base, oui: vals.filter(Boolean).length, tauxOui: pct(vals.filter(Boolean).length, vals.length) }
    if (x.type === 'nps') {
      const promo = vals.filter((v) => v >= 9).length
      const detra = vals.filter((v) => v <= 6).length
      return { ...base, moyenne: moyenne(vals), nps: vals.length ? Math.round(pct(promo, vals.length) - pct(detra, vals.length)) : null, tauxRecommandation: pct(vals.filter((v) => v >= 7).length, vals.length) }
    }
    const repartition = x.options.map((o, i) => ({ option: o, n: vals.flat().filter((v) => v === i).length }))
    if (x.type === 'echelle') {
      const notes = vals.map((v) => v + 1) // 1 à 5
      return { ...base, repartition, moyenne: moyenne(notes), tauxSatisfaits: pct(notes.filter((v) => v >= 4).length, notes.length), objectif: x.objectif ?? null }
    }
    if (x.bonne !== undefined && x.bonne !== null) return { ...base, repartition, tauxBonnes: pct(vals.filter((v) => v === x.bonne).length, vals.length) }
    return { ...base, repartition }
  })

  // Indicateurs publiables (le dirigeant choisit dans les réglages lesquels apparaissent sur le site)
  const parId = Object.fromEntries(questions.map((x) => [x.id, x]))
  const objectifs = questions.filter((x) => x.objectif !== null && x.objectif !== undefined && x.type === 'echelle')
  const indicateurs = {
    repondants: n,
    satisfaction: parId.global?.tauxSatisfaits ?? null,
    recommandation: parId.nps?.tauxRecommandation ?? null,
    nps: parId.nps?.nps ?? null,
    objectifsAtteints: objectifs.length ? Math.round(moyenne(objectifs.map((o) => o.tauxSatisfaits ?? 0))) : null,
    miseEnPratique: parId.pratique ? pct(reps.filter((r) => r.reponses.pratique >= 2).length, parId.pratique.repondants) : null,
  }
  if (qst.type === 'quiz') {
    const notees = qst.questions.filter((x) => Number.isInteger(x.bonne))
    const scores = reps.map((r) => notees.filter((x) => r.reponses[x.id] === x.bonne).length / (notees.length || 1))
    indicateurs.reussite = pct(scores.filter((s) => s >= 0.7).length, scores.length)
    indicateurs.scoreMoyen = scores.length ? Math.round(moyenne(scores) * 100) : null
  }

  // « Ce qui n'a pas été » : tout ce qui est sous 80 % de satisfaits, du plus faible au moins faible
  const aTravailler = questions
    .filter((x) => (x.tauxSatisfaits ?? x.tauxBonnes ?? 101) < 80)
    .sort((a, b) => (a.tauxSatisfaits ?? a.tauxBonnes) - (b.tauxSatisfaits ?? b.tauxBonnes))
    .map((x) => ({ libelle: x.libelle, taux: x.tauxSatisfaits ?? x.tauxBonnes }))
  if (parId.rythme?.repartition) {
    const [lent, , rapide] = parId.rythme.repartition
    if (rapide.n > n / 3) aTravailler.push({ libelle: 'Rythme jugé trop rapide par plus d’un tiers du groupe', taux: pct(rapide.n, n) })
    if (lent.n > n / 3) aTravailler.push({ libelle: 'Rythme jugé trop lent par plus d’un tiers du groupe', taux: pct(lent.n, n) })
  }

  // Témoignages publiables : seulement avec consentement explicite (RGPD art. 6.1.a et 7)
  const temoignages = reps
    .filter((r) => r.reponses.publication === true && r.reponses.temoignage)
    .map((r) => ({ texte: r.reponses.temoignage, auteur: signature(r.participant), date: r.cree.slice(0, 10), formation: qst.formation }))

  return { questionnaire: { id: qst.id, titre: qst.titre, type: qst.type, formation: qst.formation }, repondants: n, questions, indicateurs, aTravailler, temoignages }
}

/** « Kévin Goujon » → « Kévin G. » (jamais le nom complet en public). */
export function signature(nom) {
  const [p, ...r] = String(nom || '').trim().split(/\s+/)
  return p ? `${p}${r.length ? ' ' + r[r.length - 1][0].toUpperCase() + '.' : ''}` : 'Stagiaire'
}

/** Positionnement → tableau « besoins → objectifs pédagogiques » : priorité aux objectifs les moins maîtrisés. */
export function besoinsVersObjectifs(questionnaireId, formation) {
  const a = analyser(questionnaireId)
  const objectifs = (formation.objectifs || []).map((o, i) => {
    const x = a.questions.find((y) => y.id === 'auto_' + i)
    const m = x?.moyenne ?? null
    return {
      objectif: o,
      niveauMoyen: m === null ? null : Math.round(m * 10) / 10,
      enDessousDe3: x ? x.repartition.slice(0, 2).reduce((s, r) => s + r.n, 0) : 0,
      priorite: m === null ? 'à mesurer' : m < 2.5 ? 'haute' : m < 3.5 ? 'moyenne' : 'consolidation',
      adaptation: m === null ? '' : m < 2.5 ? 'Partir du concret (démonstration, cas guidé) avant toute théorie ; temps doublé.' : m < 3.5 ? 'Exercice guidé puis autonome ; vérification par quiz.' : 'Mise en situation complexe ; faire expliquer par les plus avancés (tutorat).',
    }
  })
  const amenagements = a.questions.find((x) => x.id === 'amenagement')?.oui || 0
  return {
    repondants: a.repondants,
    objectifs: objectifs.sort((x, y) => (x.niveauMoyen ?? 9) - (y.niveauMoyen ?? 9)),
    attentes: a.questions.find((x) => x.id === 'attentes')?.verbatims || [],
    situations: a.questions.find((x) => x.id === 'situations')?.verbatims || [],
    craintes: a.questions.find((x) => x.id === 'craintes')?.verbatims || [],
    amenagements,
    alerte: amenagements ? `${amenagements} personne(s) demandent un aménagement : contactez-les avant la formation (RNQ indicateur 26).` : null,
  }
}
