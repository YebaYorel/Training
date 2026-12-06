// La « super-secrétaire » : pour chaque action de formation, la liste exacte des pièces à réunir,
// selon le TYPE d'action, le FINANCEMENT et la MODALITÉ, avec l'échéance et la base de l'exigence.
// Indicateurs : Référentiel national qualité (synthèse dans site/src/rnq.json, décret n° 2026-728 — Légifrance fait foi).
// Articles : code du travail (c. trav.). Une pièce sans base certaine porte « bonne pratique », jamais un article inventé.

export const TYPES = {
  continue: { libelle: 'Formation continue', aide: 'Salariés, dirigeants, demandeurs d’emploi : action de formation (art. L.6313-1 c. trav.).' },
  intra: { libelle: 'Formation intra-entreprise', aide: 'Groupe d’une même entreprise, dans ses locaux ou un lieu loué.' },
  inter: { libelle: 'Formation inter-entreprises', aide: 'Stagiaires de plusieurs entreprises, session publique.' },
  apprentissage: { libelle: 'Alternance — apprentissage', aide: 'Contrat d’apprentissage : indicateurs alternance et CFA.' },
  professionnalisation: { libelle: 'Alternance — professionnalisation', aide: 'Contrat de professionnalisation : coordination entreprise / organisme.' },
  certifiante: { libelle: 'Formation certifiante (RNCP / RS)', aide: 'Conduit à une certification enregistrée : indicateurs 3, 7 et 16.' },
  coaching: { libelle: 'Coaching / accompagnement', aide: 'À vérifier : n’est une action de formation que s’il a un objectif professionnel, un programme et une évaluation (art. L.6313-1).' },
  bilan: { libelle: 'Bilan de compétences', aide: 'Phases et document de synthèse : art. R.6313-4 c. trav.' },
  vae: { libelle: 'Accompagnement VAE', aide: 'Accompagnement à la validation des acquis de l’expérience.' },
  'sous-traitance': { libelle: 'Sous-traitance pour un autre organisme', aide: 'Vous intervenez pour un centre donneur d’ordre : marque blanche selon le contrat (indicateur 27 côté donneur d’ordre).' },
}

export const FINANCEMENTS = {
  entreprise: 'Entreprise (plan de développement des compétences)',
  opco: 'OPCO',
  cpf: 'CPF (Mon Compte Formation)',
  'france-travail': 'France Travail',
  region: 'Région / collectivité',
  particulier: 'Particulier (paiement personnel)',
  'donneur-ordre': 'Centre donneur d’ordre (sous-traitance)',
}

export const MODALITES = { presentiel: 'Présentiel', distanciel: 'Distanciel', mixte: 'Mixte (présentiel + distanciel)' }

const alternance = (f) => ['apprentissage', 'professionnalisation'].includes(f.type)
const sousTraitance = (f) => f.type === 'sous-traitance' || f.financement === 'donneur-ordre'
const distance = (f) => ['distanciel', 'mixte'].includes(f.modalite)
const financeurPublic = (f) => ['opco', 'cpf', 'france-travail', 'region'].includes(f.financement)

/**
 * Chaque pièce : quand (référence de date : debut / fin), decalage (jours), si (condition), rnq (indicateurs), base, bloquant.
 * « bloquant » : sans cette pièce, risque de non-paiement par le financeur ou de non-conformité relevée en audit.
 */
export const PIECES = [
  { cle: 'besoin', libelle: 'Analyse du besoin (entreprise et/ou stagiaire)', ref: 'debut', decalage: -21, rnq: [4], base: 'RNQ indicateur 4', bloquant: true },
  { cle: 'contrat_mission', libelle: 'Lettre de mission / contrat de sous-traitance signé', ref: 'debut', decalage: -14, si: sousTraitance, base: 'Contrat avec le centre donneur d’ordre ; RNQ indicateur 27 (côté donneur d’ordre)', bloquant: true },
  { cle: 'convention', libelle: 'Convention de formation signée', ref: 'debut', decalage: -14, si: (f) => !sousTraitance(f) && !['particulier', 'cpf'].includes(f.financement) && !alternance(f), base: 'Art. L.6353-1 et D.6353-1 c. trav. (contenu obligatoire si financement OPCO, État, Région…)', bloquant: true },
  { cle: 'contrat_individuel', libelle: 'Contrat de formation individuel signé (délai de rétractation de 10 jours)', ref: 'debut', decalage: -14, si: (f) => f.financement === 'particulier', base: 'Art. L.6353-3 à L.6353-5 c. trav.', bloquant: true },
  { cle: 'contrat_alternance', libelle: 'Contrat d’alternance enregistré (cerfa) et convention avec l’employeur', ref: 'debut', decalage: -14, si: alternance, rnq: [13], base: 'Contrat d’apprentissage / de professionnalisation ; RNQ indicateur 13', bloquant: true },
  { cle: 'programme', libelle: 'Programme remis (objectifs, contenus, durée, évaluation)', ref: 'debut', decalage: -14, rnq: [5, 6, 9], base: 'Art. L.6353-8 c. trav. ; RNQ indicateurs 5, 6, 9', bloquant: true },
  { cle: 'reglement', libelle: 'Règlement intérieur remis', ref: 'debut', decalage: -14, si: (f) => !sousTraitance(f), rnq: [9], base: 'Art. L.6352-3 et L.6353-8 c. trav.', bloquant: true },
  { cle: 'rgpd', libelle: 'Information RGPD remise aux stagiaires', ref: 'debut', decalage: -14, base: 'RGPD art. 13', bloquant: false },
  { cle: 'handicap', libelle: 'Questionnaire de besoins d’aménagement (handicap)', ref: 'debut', decalage: -14, rnq: [26], base: 'RNQ indicateur 26', bloquant: false },
  { cle: 'positionnement', libelle: 'Questionnaire de positionnement envoyé et analysé', ref: 'debut', decalage: -14, rnq: [8, 10], base: 'RNQ indicateurs 8 et 10', bloquant: true },
  { cle: 'certification_info', libelle: 'Information sur les conditions de présentation à la certification', ref: 'debut', decalage: -14, si: (f) => f.type === 'certifiante' || !!f.referentiel?.code, rnq: [3, 16], base: 'RNQ indicateurs 3 et 16', bloquant: false },
  { cle: 'convocation', libelle: 'Convocation envoyée (dates, horaires, lieu ou lien, contact, référent handicap)', ref: 'debut', decalage: -7, rnq: [9], base: 'RNQ indicateur 9', bloquant: true },
  { cle: 'distanciel_modalites', libelle: 'Distanciel : assistance technique et pédagogique, durée estimée des activités, suivi', ref: 'debut', decalage: -7, si: distance, rnq: [9, 17], base: 'Art. D.6313-3-1 c. trav. (formation à distance) ; RNQ indicateurs 9 et 17', bloquant: true },
  { cle: 'mallette', libelle: 'Mallette formateur prête (supports, quiz, grille, déroulé)', ref: 'debut', decalage: -4, rnq: [19], base: 'RNQ indicateur 19', bloquant: false },
  { cle: 'emargement', libelle: 'Émargements par demi-journée (signés ou photographiés)', ref: 'fin', decalage: 1, rnq: [11, 12], base: 'Preuve de réalisation exigée par les financeurs ; RNQ indicateurs 11 et 12', bloquant: true },
  { cle: 'journal_distanciel', libelle: 'Journal des séances à distance (participants, horaires, déroulé)', ref: 'fin', decalage: 1, si: distance, rnq: [11, 12], base: 'Preuve de réalisation à distance ; RNQ indicateurs 11 et 12', bloquant: true },
  { cle: 'evaluation_acquis', libelle: 'Évaluation des acquis (quiz, grille critériée)', ref: 'fin', decalage: 0, rnq: [11], base: 'RNQ indicateur 11 ; attestation (art. L.6353-1)', bloquant: true },
  { cle: 'eval_chaud', libelle: 'Évaluation à chaud (satisfaction de fin de formation)', ref: 'fin', decalage: 0, rnq: [30], base: 'RNQ indicateur 30', bloquant: true },
  { cle: 'attestation', libelle: 'Attestation de fin de formation remise', ref: 'fin', decalage: 2, si: (f) => !sousTraitance(f), base: 'Usage et exigence des financeurs ; RNQ indicateur 11. L’obligation légale (ancien art. L.6353-1, version 2016) n’est plus au code depuis le 1er janvier 2019', bloquant: true },
  { cle: 'certificat_realisation', libelle: 'Certificat de réalisation (modèle ministériel)', ref: 'fin', decalage: 2, si: financeurPublic, base: 'Exigé par les OPCO, la CDC (CPF) et France Travail pour payer', bloquant: true },
  { cle: 'facture', libelle: 'Facture émise', ref: 'fin', decalage: 0, base: 'Code de commerce art. L.441-9 ; CGI art. 289', bloquant: true },
  { cle: 'visite_tuteur', libelle: 'Liaison avec le tuteur / maître d’apprentissage (compte rendu)', ref: 'fin', decalage: 7, si: alternance, rnq: [13], base: 'RNQ indicateur 13', bloquant: false },
  { cle: 'eval_entreprise', libelle: 'Appréciation de l’entreprise commanditaire recueillie', ref: 'fin', decalage: 30, si: (f) => !sousTraitance(f) && ['entreprise', 'opco'].includes(f.financement), rnq: [30], base: 'RNQ indicateur 30 (appréciations des entreprises)', bloquant: false },
  { cle: 'eval_financeur', libelle: 'Appréciation du financeur recueillie', ref: 'fin', decalage: 45, si: (f) => !sousTraitance(f) && ['opco', 'france-travail', 'region'].includes(f.financement), rnq: [30], base: 'RNQ indicateur 30 (appréciations des financeurs)', bloquant: false },
  { cle: 'eval_froid', libelle: 'Évaluation à froid (J+30)', ref: 'fin', decalage: 30, rnq: [11, 30], base: 'RNQ indicateurs 11 et 30 ; charte qualité YEBA-DOC-10', bloquant: false },
  { cle: 'eval_contenus_apprentis', libelle: 'Apprentis : évaluation des contenus et des enseignements (distincte de la satisfaction), résultats partagés avec l’équipe pédagogique', ref: 'fin', decalage: 7, si: (f) => f.type === 'apprentissage' && !sousTraitance(f), rnq: [33], base: 'RNQ indicateur 33 (décret n° 2026-728 du 1er août 2026, en vigueur le 1er novembre 2026) ; en sous-traitance, l’obligation est celle du CFA donneur d’ordre', bloquant: false },
  { cle: 'coaching_qualification', libelle: 'Coaching : objectif professionnel, programme et évaluation formalisés', ref: 'debut', decalage: -14, si: (f) => f.type === 'coaching', base: 'Art. L.6313-1 c. trav. (définition de l’action de formation)', bloquant: true },
]

const ajouterJours = (iso, n) => {
  const d = new Date(iso + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
export const aujourdhui = (fuseau = process.env.FUSEAU || 'Indian/Reunion') => new Intl.DateTimeFormat('en-CA', { timeZone: fuseau }).format(new Date())

export function bornes(f) {
  const dates = (f.jours || []).map((j) => j.date).filter(Boolean).sort()
  return { debut: f.debut || dates[0] || null, fin: f.fin || dates[dates.length - 1] || f.debut || null }
}

/** Contrôle complet d'une action de formation : pièces applicables, faites / en retard / à venir. */
export function controler(f, auj = aujourdhui()) {
  const { debut, fin } = bornes(f)
  const lignes = PIECES.filter((p) => !p.si || p.si(f)).map((p) => {
    const base = p.ref === 'debut' ? debut : fin
    const echeance = base ? ajouterJours(base, p.decalage) : null
    const etat = f.pieces?.[p.cle] || {}
    const fait = !!etat.fait
    const statut = fait ? 'fait' : !echeance ? 'a_dater' : echeance < auj ? 'en_retard' : echeance === auj ? 'aujourdhui' : 'a_venir'
    return { cle: p.cle, libelle: p.libelle, echeance, statut, fait, date: etat.date || null, note: etat.note || '', bloquant: p.bloquant, rnq: p.rnq || [], base: p.base }
  })
  const applicables = lignes.length
  const faites = lignes.filter((l) => l.fait).length
  return {
    lignes,
    score: applicables ? Math.round((faites / applicables) * 100) : 100,
    retards: lignes.filter((l) => l.statut === 'en_retard'),
    bloquants: lignes.filter((l) => !l.fait && l.bloquant && ['en_retard', 'aujourdhui'].includes(l.statut)),
    alertes: [
      ...(f.type === 'coaching' ? ['Coaching : vérifiez qu’il relève bien de l’action de formation (art. L.6313-1), sinon pas de prise en charge OPCO ni de BPF.'] : []),
      ...(sousTraitance(f) && f.marqueBlanche !== false ? ['Marque blanche : aucun document remis aux stagiaires ne doit porter le nom YEBA FORMATIONS.'] : []),
      ...(!debut ? ['Dates manquantes : ajoutez les journées pour calculer les échéances.'] : []),
      ...((f.jours || []).some((j) => !j.absente && !j.heures && (!j.debut || !j.fin)) ? ['Horaires ou pauses non confirmés pour certaines journées : à renseigner (ils ne sont jamais supposés).'] : []),
    ],
  }
}

export const piecePourQuestionnaire = { positionnement: 'positionnement', quiz: 'evaluation_acquis', chaud: 'eval_chaud', froid: 'eval_froid', entreprise: 'eval_entreprise', financeur: 'eval_financeur' }
