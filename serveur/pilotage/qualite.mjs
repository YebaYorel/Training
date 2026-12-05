// Registres qualité, preuves d'audit Qualiopi tenues au fil de l'eau (Référentiel national qualité) :
//   réclamations (ind. 31) → actions d'amélioration (ind. 32) ; veille légale, métiers, pédagogique et
//   technologique (ind. 23, 24, 25) ; demandes d'aménagement handicap (ind. 26) ; abandons et absences (ind. 12).
// RGPD :
//   • handicap : JAMAIS de diagnostic ni de nature du handicap (donnée de santé, RGPD art. 9) ; on note le besoin
//     d'aménagement exprimé et ce qui a été mis en place, sous un pseudonyme, avec le consentement de la personne ;
//   • abandons : motif par catégorie, sans détail de santé ;
//   • réclamations : seulement ce qui est utile pour répondre et s'améliorer.
// Une réclamation ne se supprime pas (preuve d'audit) : elle se clôt.
import { enregistrer, lire, lister, modifier, nouvelId, supprimer, tracer } from './entrepot.mjs'
import { texte, DATE } from './securite.mjs'
import { aujourdhui } from './qualiopi.mjs'
import { analyser } from './questionnaires.mjs'

const choix = (v, liste, defaut) => (liste.includes(v) ? v : defaut)
const date = (v) => (DATE.test(v || '') ? v : null)
const SANTE = /(handicap|maladie|malade|cancer|d[ée]pression|burn.?out|enceinte|grossesse|diab[èe]t|dyslex|autis|tdah|bipolaire|hospitali|op[ée]ration|m[ée]dical|th[ée]rapie|psychiatr|sclérose|epilep|épilep)/i

export const NATURES = {
  reclamation: {
    titre: 'Réclamations',
    indicateurs: [31],
    champs: {
      date: date,
      origine: (v) => choix(v, ['stagiaire', 'entreprise', 'financeur', 'formateur', 'autre'], 'stagiaire'),
      formation: (v) => (v && lire('formation', v) ? v : null),
      objet: (v) => texte(v, 200),
      description: (v) => texte(v, 2000),
      reponse: (v) => texte(v, 2000),
      dateReponse: date,
      statut: (v) => choix(v, ['ouverte', 'en_cours', 'traitee', 'close'], 'ouverte'),
      action: (v) => (v && String(v).startsWith('reg_') ? String(v) : null),
    },
    requis: ['objet'],
    supprimable: false,
  },
  amelioration: {
    titre: 'Plan d’amélioration continue',
    indicateurs: [32],
    champs: {
      date: date,
      source: (v) => choix(v, ['reclamation', 'evaluation', 'audit', 'veille', 'formateur', 'autre'], 'autre'),
      sourceRef: (v) => texte(v, 120),
      constat: (v) => texte(v, 1500),
      action: (v) => texte(v, 1500),
      echeance: date,
      statut: (v) => choix(v, ['prevue', 'en_cours', 'realisee', 'abandonnee'], 'prevue'),
      efficacite: (v) => texte(v, 1000),
    },
    requis: ['constat', 'action'],
    supprimable: false,
  },
  veille: {
    titre: 'Registre de veille',
    indicateurs: [23, 24, 25],
    champs: {
      date: date,
      categorie: (v) => choix(v, ['legale', 'metiers', 'pedagogique', 'technologique', 'handicap'], 'legale'),
      titre: (v) => texte(v, 200),
      source: (v) => (/^https:\/\/[^\s<>"']{4,500}$/.test(String(v || '')) ? String(v) : texte(v, 200)),
      resume: (v) => texte(v, 2000),
      impact: (v) => texte(v, 1000),
      action: (v) => texte(v, 1000),
    },
    requis: ['titre'],
    supprimable: true,
  },
  handicap: {
    titre: 'Demandes d’aménagement (handicap)',
    indicateurs: [26],
    champs: {
      date: date,
      formation: (v) => (v && lire('formation', v) ? v : null),
      reference: (v) => texte(v, 40),
      besoin: (v) => texte(v, 600),
      amenagement: (v) => texte(v, 1000),
      partenaire: (v) => texte(v, 200),
      statut: (v) => choix(v, ['demande', 'en_place', 'non_realisable', 'close'], 'demande'),
      consentement: (v) => v === true,
    },
    requis: ['reference', 'besoin'],
    supprimable: true,
    controle: (x) => {
      if (x.consentement !== true) return 'Consentement de la personne requis avant d’enregistrer sa demande (RGPD art. 9).'
      if (/@|\d{6,}/.test(x.reference)) return 'Référence : un pseudonyme ou des initiales, jamais un e-mail ni un numéro.'
      if (SANTE.test(x.besoin) || SANTE.test(x.amenagement)) return 'Ne notez pas la nature du handicap ni d’information de santé : seulement le besoin d’aménagement (ex. « supports en gros caractères », « pauses plus fréquentes »).'
      return null
    },
  },
  abandon: {
    titre: 'Abandons et absences',
    indicateurs: [12],
    champs: {
      date: date,
      formation: (v) => (v && lire('formation', v) ? v : null),
      personne: (v) => (v && lire('personne', v) ? v : null),
      type: (v) => choix(v, ['absence', 'abandon', 'retard'], 'absence'),
      motif: (v) => choix(v, ['personnel', 'professionnel', 'financement', 'contenu', 'organisation', 'non_communique'], 'non_communique'),
      relance: date,
      issue: (v) => choix(v, ['en_attente', 'reprise', 'report', 'abandon_definitif'], 'en_attente'),
      note: (v) => texte(v, 600),
    },
    requis: ['formation'],
    supprimable: false,
    controle: (x) => (SANTE.test(x.note || '') ? 'Pas d’information de santé dans la note : indiquez seulement la catégorie de motif.' : null),
  },
}

function nettoyer(nature, b, existant = {}) {
  const n = NATURES[nature]
  const x = { ...existant }
  for (const [k, f] of Object.entries(n.champs)) if (b[k] !== undefined) x[k] = f(b[k])
  if (!x.date) x.date = aujourdhui()
  for (const k of n.requis) if (!x[k]) throw Object.assign(new Error(`Champ requis : ${k}.`), { code: 400 })
  const pb = n.controle?.(x)
  if (pb) throw Object.assign(new Error(pb), { code: 400 })
  return x
}

export function lister_(nature) {
  return lister('registre', (r) => r.nature === nature).sort((a, b) => String(b.date).localeCompare(String(a.date)))
}

export function ajouter(nature, b) {
  if (!NATURES[nature]) throw Object.assign(new Error('Registre inconnu.'), { code: 404 })
  const x = enregistrer('registre', { id: nouvelId('reg_'), nature, ...nettoyer(nature, b) })
  tracer('registre.ajout', { nature, id: x.id }, 'dirigeant')
  return x
}

export function majRegistre(id, b) {
  const r = lire('registre', id)
  if (!r) throw Object.assign(new Error('Entrée introuvable.'), { code: 404 })
  const x = modifier('registre', id, (y) => Object.assign(y, nettoyer(r.nature, b, y)))
  tracer('registre.maj', { nature: r.nature, id }, 'dirigeant')
  return x
}

export function supprimerRegistre(id) {
  const r = lire('registre', id)
  if (!r) throw Object.assign(new Error('Entrée introuvable.'), { code: 404 })
  if (!NATURES[r.nature].supprimable) throw Object.assign(new Error('Preuve d’audit : cette entrée se clôt, elle ne se supprime pas.'), { code: 409 })
  supprimer('registre', id)
  tracer('registre.suppression', { nature: r.nature, id }, 'dirigeant')
  return { ok: true }
}

/** Réclamation → action d'amélioration liée (ind. 31 → 32). */
export function versAmelioration(reclamationId) {
  const r = lire('registre', reclamationId)
  if (r?.nature !== 'reclamation') throw Object.assign(new Error('Réclamation introuvable.'), { code: 404 })
  if (r.action) return lire('registre', r.action)
  const a = ajouter('amelioration', { source: 'reclamation', sourceRef: reclamationId, constat: `${r.objet}${r.description ? ' — ' + r.description : ''}`.slice(0, 1500), action: 'À définir' })
  modifier('registre', reclamationId, (x) => Object.assign(x, { action: a.id, statut: x.statut === 'ouverte' ? 'en_cours' : x.statut }))
  return a
}

/** Propositions d'amélioration tirées des évaluations (points < 80 %) et des réclamations sans action. Rien n'est créé sans toi. */
export function suggestions() {
  const deja = new Set(lister_('amelioration').map((a) => a.sourceRef))
  const s = []
  for (const q of lister('questionnaire', (x) => ['chaud', 'froid', 'entreprise', 'financeur'].includes(x.type))) {
    let a
    try {
      a = analyser(q.id)
    } catch {
      continue
    }
    for (const t of a?.aTravailler || []) {
      const ref = `${q.id}:${t.libelle}`.slice(0, 120)
      if (!deja.has(ref)) s.push({ source: 'evaluation', sourceRef: ref, constat: `${q.titre} : « ${t.libelle} » à ${t.taux} % de satisfaction`, action: '' })
    }
  }
  for (const r of lister_('reclamation').filter((x) => !x.action && x.statut !== 'close')) s.push({ source: 'reclamation', sourceRef: r.id, constat: r.objet, action: '' })
  return s.slice(0, 50)
}

/** Synthèse pour le tableau de bord et le diagnostic. */
export function synthese() {
  const auj = aujourdhui()
  const rec = lister_('reclamation')
  const am = lister_('amelioration')
  const veille = lister_('veille')
  const dernier = (c) => veille.filter((v) => v.categorie === c).map((v) => v.date).sort().pop() || null
  return {
    reclamationsOuvertes: rec.filter((r) => !['traitee', 'close'].includes(r.statut)).length,
    actionsEnRetard: am.filter((a) => a.echeance && a.echeance < auj && !['realisee', 'abandonnee'].includes(a.statut)).length,
    veille: { legale: dernier('legale'), metiers: dernier('metiers'), pedagogique: dernier('pedagogique'), technologique: dernier('technologique') },
    handicap: lister_('handicap').length,
    abandons: lister_('abandon').filter((x) => x.type === 'abandon').length,
  }
}
