// Facturation : le dernier jour de formation, une facture BROUILLON est prête (intitulé, heures × taux horaire
// du centre ou du client). Rien ne part sans ton accord. Le numéro n'est attribué qu'à l'émission, pour garder
// une numérotation continue et sans trou (CGI, annexe II, art. 242 nonies A).
// Mentions : code de commerce art. L.441-9 (échéance, pénalités, indemnité de 40 € — art. D.441-5),
// TVA : franchise en base — « TVA non applicable, art. 293 B du CGI » (régime validé le 22/09/2026, CONFIG SYSTEME).
// ⚠ Facturation électronique : réception obligatoire pour toutes les entreprises depuis le 1er septembre 2026,
// émission obligatoire pour les TPE-PME au 1er septembre 2027 (via une plateforme agréée). Voir la note du README.
import { enregistrer, lire, lister, modifier, nouvelId, prochainNumero, reglage, tracer } from './entrepot.mjs'
import { aujourdhui, bornes } from './qualiopi.mjs'

export const VENDEUR_DEFAUT = {
  nom: 'YEBA FORMATIONS',
  siret: '814 622 262 00032',
  nda: '04973676397',
  ndaRegion: 'La Réunion',
  qualiopi: '25FOR02027.1',
  adresse: '[Adresse du siège à compléter dans Réglages]',
  email: '', // contact@yebaformations.re n'est pas actif (5 déc. 2026) : à renseigner dans Réglages
  iban: '',
  tva: 'TVA non applicable, art. 293 B du CGI',
}

const plus = (iso, n) => {
  const d = new Date(iso + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const arrondi = (x) => Math.round(x * 100) / 100

/** Heures réalisées : somme des journées (début–fin moins pauses), à défaut la durée prévue. */
export function heuresRealisees(f) {
  const h = (f.jours || []).reduce((s, j) => {
    if (j.absente) return s
    if (j.heures) return s + Number(j.heures)
    const m = (t) => (t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : 0)
    const pauses = String(j.pauses || '').split(',').map((p) => p.split('-')).filter((p) => p.length === 2).reduce((x, [a, b]) => x + (m(b) - m(a)), 0)
    return s + Math.max(0, m(j.fin) - m(j.debut) - pauses) / 60
  }, 0)
  return arrondi(h || Number(f.heures) || 0)
}

export function lignesPour(f) {
  const t = f.tarif || {}
  const heures = heuresRealisees(f)
  const { debut, fin } = bornes(f)
  const periode = debut === fin ? `le ${fr(debut)}` : `du ${fr(debut)} au ${fr(fin)}`
  const intitule = `${f.intitule} — ${periode}${f.lieu ? ' — ' + f.lieu : ''}`
  if (t.unite === 'jour') {
    const jours = (f.jours || []).filter((j) => !j.absente).length
    return [{ designation: intitule, quantite: jours, unite: 'jour', prixUnitaire: Number(t.montant) || 0 }]
  }
  if (t.unite === 'forfait') return [{ designation: intitule, quantite: 1, unite: 'forfait', prixUnitaire: Number(t.montant) || 0 }]
  if (t.unite === 'stagiaire') return [{ designation: intitule, quantite: (f.apprenants || []).length, unite: 'stagiaire', prixUnitaire: Number(t.montant) || 0 }]
  return [{ designation: intitule, quantite: heures, unite: 'heure', prixUnitaire: Number(t.montant) || 0 }]
}
const fr = (iso) => (iso ? new Date(iso + 'T12:00:00Z').toLocaleDateString('fr-FR', { timeZone: 'UTC' }) : '[date]')

export function totaux(lignes) {
  const ht = arrondi(lignes.reduce((s, l) => s + l.quantite * l.prixUnitaire, 0))
  return { ht, tva: 0, ttc: ht }
}

/** Brouillon de facture pour une formation (un seul brouillon actif par formation). */
export function creerBrouillon(formationId) {
  const f = lire('formation', formationId)
  if (!f) throw Object.assign(new Error('Formation introuvable.'), { code: 404 })
  const existant = lister('facture', (x) => x.formation === f.id && x.statut === 'brouillon')[0]
  if (existant) return existant
  const lignes = lignesPour(f)
  const client = f.centre?.nom && (f.type === 'sous-traitance' || f.financement === 'donneur-ordre') ? { ...f.centre } : { ...(f.client || {}) }
  const fa = enregistrer('facture', {
    id: nouvelId('fac_'),
    formation: f.id,
    statut: 'brouillon',
    client,
    lignes,
    ...totaux(lignes),
    referenceClient: f.contrat?.reference || '',
    alertes: [
      ...(lignes.some((l) => !l.prixUnitaire) ? ['Tarif manquant : saisis le taux (par heure, jour ou forfait) dans la formation.'] : []),
      ...(!client.nom ? ['Client à facturer manquant.'] : []),
      ...((f.jours || []).some((j) => !j.absente && !j.heures && (!j.debut || !j.fin)) ? ['Horaires de certaines journées non renseignés : confirme-les (jamais supposés) avant d’émettre.'] : []),
      ...(!client.email ? ['Adresse de facturation manquante : je te la demanderai avant l’envoi.'] : []),
    ],
  })
  tracer('facture.brouillon', { facture: fa.id, formation: f.id, ht: fa.ht }, 'moteur')
  return fa
}

/** Émission : attribue le numéro définitif, fige la date et l'échéance. Irréversible (une facture émise ne se supprime pas : avoir). */
export function emettre(id, modifs = {}) {
  const fa = lire('facture', id)
  if (!fa || fa.statut !== 'brouillon') throw Object.assign(new Error('Seul un brouillon peut être émis.'), { code: 409 })
  const lignes = (modifs.lignes || fa.lignes).map((l) => ({ designation: String(l.designation).slice(0, 300), quantite: Number(l.quantite) || 0, unite: String(l.unite || ''), prixUnitaire: Number(l.prixUnitaire) || 0 }))
  if (!lignes.length || lignes.some((l) => l.quantite <= 0 || l.prixUnitaire <= 0)) throw Object.assign(new Error('Chaque ligne doit avoir une quantité et un prix.'), { code: 400 })
  const client = { ...fa.client, ...(modifs.client || {}) }
  if (!client.nom) throw Object.assign(new Error('Le client est obligatoire.'), { code: 400 })
  const annee = aujourdhui().slice(0, 4)
  const numero = `FAC-${annee}-${String(prochainNumero('facture-' + annee)).padStart(4, '0')}`
  const date = aujourdhui()
  const delai = Number(reglage('delaiPaiementJours', 30))
  const res = modifier('facture', id, (x) => Object.assign(x, { lignes, client, ...totaux(lignes), numero, date, echeance: plus(date, delai), statut: 'emise', vendeur: { ...VENDEUR_DEFAUT, ...reglage('vendeur', {}) }, mentions: mentions(delai), alertes: [] }))
  modifier('formation', fa.formation, (f) => {
    f.pieces ||= {}
    f.pieces.facture = { fait: true, date, note: numero }
  })
  tracer('facture.emise', { facture: id, numero, ht: res.ht }, 'dirigeant')
  return res
}

export function mentions(delai) {
  return [
    VENDEUR_DEFAUT.tva + '.',
    `Paiement à ${delai} jours à compter de la date de facture. Pas d’escompte pour paiement anticipé.`,
    'En cas de retard de paiement : pénalités au taux de trois fois le taux d’intérêt légal (art. L.441-10 c. com.) et, pour les professionnels, indemnité forfaitaire pour frais de recouvrement de 40 € (art. D.441-5 c. com.).',
    `Déclaration d’activité enregistrée sous le n° ${VENDEUR_DEFAUT.nda} auprès du préfet de région de ${VENDEUR_DEFAUT.ndaRegion}. Cet enregistrement ne vaut pas agrément de l’État.`,
  ]
}

/** Paiement : saisi par toi, ou proposé par le rapprochement bancaire puis confirmé par toi. */
export function enregistrerPaiement(id, { montant, date, source = 'manuel' }) {
  const fa = lire('facture', id)
  if (!fa || !['emise', 'partielle'].includes(fa.statut)) throw Object.assign(new Error('Facture non émise ou déjà soldée.'), { code: 409 })
  const paiements = [...(fa.paiements || []), { montant: arrondi(Number(montant) || fa.ttc), date: date || aujourdhui(), source }]
  const encaisse = arrondi(paiements.reduce((s, p) => s + p.montant, 0))
  const statut = encaisse >= fa.ttc ? 'payee' : 'partielle'
  const res = modifier('facture', id, (x) => Object.assign(x, { paiements, encaisse, reste: arrondi(Math.max(0, x.ttc - encaisse)), statut }))
  if (statut === 'payee') modifier('formation', fa.formation, (f) => f.contrat && (f.contrat.paye = true))
  tracer('facture.paiement', { facture: id, numero: fa.numero, montant, source }, 'dirigeant')
  return res
}

/** Rapprochement : propose (sans rien valider) les transactions bancaires qui correspondent à une facture ouverte. */
export function rapprocher(transactions) {
  const ouvertes = lister('facture', (x) => ['emise', 'partielle'].includes(x.statut))
  const propositions = []
  for (const t of transactions.filter((x) => x.montant > 0)) {
    for (const fa of ouvertes) {
      const reste = fa.reste ?? fa.ttc
      const parNumero = fa.numero && String(t.libelle || '').toUpperCase().includes(fa.numero.replace(/^FAC-/, ''))
      const parMontant = Math.abs(t.montant - reste) < 0.01
      const parClient = fa.client?.nom && String(t.libelle || '').toUpperCase().includes(fa.client.nom.toUpperCase().slice(0, 8))
      const score = (parNumero ? 60 : 0) + (parMontant ? 30 : 0) + (parClient ? 10 : 0)
      if (score >= 40) propositions.push({ transaction: t, facture: { id: fa.id, numero: fa.numero, client: fa.client?.nom, reste }, score, raison: [parNumero && 'numéro de facture dans le libellé', parMontant && 'montant identique', parClient && 'nom du client'].filter(Boolean).join(', ') })
    }
  }
  return propositions.sort((a, b) => b.score - a.score)
}
