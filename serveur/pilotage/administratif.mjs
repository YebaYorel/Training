// Administration d'un organisme de formation :
//   • assistant BPF (bilan pédagogique et financier, art. L.6352-11 c. trav. ; sans BPF, ou avec un BPF sans
//     activité, la déclaration d'activité devient caduque : art. L.6351-6) — calculé depuis les factures et les sessions ;
//   • facture électronique : export XML CII (norme EN 16931, syntaxe UN/CEFACT) pour la plateforme agréée,
//     champs Chorus Pro (SIRET de l'entité publique, code service, n° d'engagement) ;
//   • suivi des demandes de prise en charge OPCO (dépôt, accord, montant, subrogation, relances).
// ⚠ Les libellés des lignes du BPF suivent le cerfa n° 10443 dans ses grandes rubriques ; reportez-les à la main sur
//   Mon Activité Formation après vérification de la notice de l'année. Le XML est à faire valider par la plateforme
//   agréée choisie avant le premier envoi réel.
import { enregistrer, lire, lister, modifier, nouvelId, tracer } from './entrepot.mjs'
import { texte, nombre, DATE } from './securite.mjs'
import { bornes } from './qualiopi.mjs'
import { heuresRealisees } from './facturation.mjs'
import { heuresSuivies } from './session-docs.mjs'

/* ---------- BPF ---------- */
export const PRODUITS_BPF = {
  entreprises: 'Entreprises, pour la formation de leurs salariés',
  opco_apprentissage: 'OPCO — contrats d’apprentissage',
  opco_professionnalisation: 'OPCO — contrats de professionnalisation',
  opco_plan: 'OPCO — plan de développement des compétences et autres dispositifs',
  cpf: 'Compte personnel de formation (Caisse des dépôts)',
  pouvoirs_publics_ft: 'Pouvoirs publics — France Travail',
  pouvoirs_publics_region: 'Pouvoirs publics — Région et autres collectivités',
  particuliers: 'Particuliers, à titre individuel et à leurs frais',
  autres_of: 'Autres organismes de formation (sous-traitance)',
  autres: 'Autres produits (factures sans formation rattachée)',
}
export const STAGIAIRES_BPF = {
  salaries: 'Salariés d’employeurs privés',
  apprentis: 'Apprentis',
  demandeurs_emploi: 'Personnes en recherche d’emploi',
  particuliers: 'Particuliers à leurs propres frais',
  autres: 'Autres stagiaires',
}

function categorieProduit(f) {
  if (!f) return 'autres'
  if (f.type === 'sous-traitance' || f.financement === 'donneur-ordre') return 'autres_of'
  if (f.financement === 'opco') return f.type === 'apprentissage' ? 'opco_apprentissage' : f.type === 'professionnalisation' ? 'opco_professionnalisation' : 'opco_plan'
  return { entreprise: 'entreprises', cpf: 'cpf', 'france-travail': 'pouvoirs_publics_ft', region: 'pouvoirs_publics_region', particulier: 'particuliers' }[f.financement] || 'entreprises'
}
function categorieStagiaire(f) {
  if (f.type === 'apprentissage') return 'apprentis'
  if (f.financement === 'france-travail') return 'demandeurs_emploi'
  if (f.financement === 'particulier') return 'particuliers'
  if (['entreprise', 'opco'].includes(f.financement)) return 'salaries'
  return 'autres'
}

/** BPF d'un exercice [debut, fin] (par défaut l'année civile). */
export function bpf({ debut, fin }) {
  if (!DATE.test(debut) || !DATE.test(fin) || debut > fin) throw Object.assign(new Error('Période invalide.'), { code: 400 })
  const produits = Object.fromEntries(Object.keys(PRODUITS_BPF).map((k) => [k, 0]))
  const detailFactures = []
  for (const fa of lister('facture', (x) => x.statut !== 'brouillon' && x.date >= debut && x.date <= fin)) {
    const f = fa.formation ? lire('formation', fa.formation) : null
    const c = categorieProduit(f)
    produits[c] += fa.ht || 0
    detailFactures.push({ numero: fa.numero, date: fa.date, ht: fa.ht, categorie: c })
  }
  const stagiaires = Object.fromEntries(Object.keys(STAGIAIRES_BPF).map((k) => [k, { personnes: 0, heures: 0 }]))
  const sousTraitees = { personnes: 0, heures: 0 }
  const alertes = []
  const detailSessions = []
  for (const f of lister('formation', (x) => x.statut !== 'annulee')) {
    const jours = (f.jours || []).filter((j) => !j.absente)
    const dans = jours.filter((j) => j.date >= debut && j.date <= fin)
    if (!dans.length) continue
    const total = heuresRealisees(f) || 0
    const part = jours.length ? dans.length / jours.length : 1
    const personnes = (f.apprenants || []).map((id) => lire('personne', id)).filter(Boolean)
    const heures = personnes.reduce((s, p) => s + heuresSuivies(f, p) * part, 0)
    if (!personnes.length) alertes.push(`« ${f.intitule} » : aucun stagiaire inscrit, heures non comptées.`)
    if (f.type === 'coaching') alertes.push(`« ${f.intitule} » : coaching — ne figure au BPF que s'il s'agit d'une action de formation (art. L.6313-1).`)
    if (f.type === 'sous-traitance' || f.financement === 'donneur-ordre') {
      sousTraitees.personnes += personnes.length
      sousTraitees.heures += heures
    } else {
      const c = categorieStagiaire(f)
      stagiaires[c].personnes += personnes.length
      stagiaires[c].heures += heures
    }
    detailSessions.push({ id: f.id, intitule: f.intitule, stagiaires: personnes.length, heuresStagiaires: Math.round(heures * 100) / 100, totalHeures: total })
  }
  const arr = (n) => Math.round(n * 100) / 100
  for (const k in produits) produits[k] = arr(produits[k])
  for (const k in stagiaires) stagiaires[k].heures = arr(stagiaires[k].heures)
  sousTraitees.heures = arr(sousTraitees.heures)
  const totalProduits = arr(Object.values(produits).reduce((s, x) => s + x, 0))
  if (!totalProduits && !detailSessions.length) alertes.push('Aucune activité sur la période : un BPF sans activité rend la déclaration d’activité caduque (art. L.6351-6).')
  return {
    periode: { debut, fin },
    produits,
    libellesProduits: PRODUITS_BPF,
    totalProduits,
    stagiaires,
    libellesStagiaires: STAGIAIRES_BPF,
    sousTraitees,
    totalStagiaires: Object.values(stagiaires).reduce((s, x) => s + x.personnes, 0),
    totalHeures: arr(Object.values(stagiaires).reduce((s, x) => s + x.heures, 0)),
    detailFactures,
    detailSessions,
    alertes: [
      ...alertes,
      'Vérifiez les rubriques dans la notice du cerfa n° 10443 de l’année avant de saisir sur Mon Activité Formation : ce tableau prépare la saisie, il ne la remplace pas.',
      'Formations réalisées en sous-traitance : vérifiez dans la notice qui déclare les stagiaires et les heures (l’organisme donneur d’ordre ou vous).',
    ],
  }
}

export function bpfCsv(b) {
  const l = [['Rubrique', 'Libellé', 'Valeur']]
  for (const [k, v] of Object.entries(b.produits)) l.push(['Produits (€ HT)', PRODUITS_BPF[k], v.toFixed(2).replace('.', ',')])
  for (const [k, v] of Object.entries(b.stagiaires)) {
    l.push(['Stagiaires (nombre)', STAGIAIRES_BPF[k], v.personnes])
    l.push(['Heures-stagiaires', STAGIAIRES_BPF[k], String(v.heures).replace('.', ',')])
  }
  l.push(['Sous-traitance reçue', 'Stagiaires', b.sousTraitees.personnes], ['Sous-traitance reçue', 'Heures-stagiaires', String(b.sousTraitees.heures).replace('.', ',')])
  return '﻿' + l.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n')
}

/* ---------- Facture électronique : XML CII (EN 16931) ---------- */
const x = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c])
const montant = (n) => (Math.round((Number(n) || 0) * 100) / 100).toFixed(2)
const d102 = (iso) => String(iso || '').replace(/-/g, '')
const UNITES = { heure: 'HUR', jour: 'DAY', forfait: 'C62', stagiaire: 'C62' }
const siren = (s) => String(s || '').replace(/\D/g, '').slice(0, 9)
const siret = (s) => String(s || '').replace(/\D/g, '').slice(0, 14)
function adresse(a) {
  const t = String(a || '')
  const m = /(\d{5})\s+([^,\n]+)/.exec(t)
  const ligne = m ? t.slice(0, m.index).replace(/[,\s]+$/, '') : t
  return `<ram:PostalTradeAddress>${m ? `<ram:PostcodeCode>${x(m[1])}</ram:PostcodeCode>` : ''}${ligne ? `<ram:LineOne>${x(ligne)}</ram:LineOne>` : ''}${m ? `<ram:CityName>${x(m[2].trim())}</ram:CityName>` : ''}<ram:CountryID>FR</ram:CountryID></ram:PostalTradeAddress>`
}

/** Contrôles avant export : ce que la plateforme agréée refusera. */
export function controleFacturX(fa) {
  const m = []
  if (fa.statut === 'brouillon' || !fa.numero) m.push('La facture doit être émise (numéro attribué).')
  if (siret(fa.vendeur?.siret).length !== 14) m.push('SIRET du vendeur invalide (Réglages).')
  if (!fa.vendeur?.adresse || String(fa.vendeur.adresse).startsWith('[')) m.push('Adresse du vendeur à compléter (Réglages).')
  if (!fa.client?.nom) m.push('Nom du client manquant.')
  if (fa.client?.public) {
    if (siret(fa.client?.chorus?.siret || fa.client?.siret).length !== 14) m.push('Client public : SIRET de l’entité publique requis (Chorus Pro).')
    if (!fa.client?.chorus?.codeService) m.push('Client public : vérifiez sur l’annuaire Chorus Pro si un code service est obligatoire.')
  }
  return m
}

export function versCII(fa) {
  const v = fa.vendeur || {}
  const c = fa.client || {}
  const ch = c.chorus || {}
  const idAcheteur = siret(ch.siret || c.siret)
  const lignes = (fa.lignes || [])
    .map((l, i) => `<ram:IncludedSupplyChainTradeLineItem><ram:AssociatedDocumentLineDocument><ram:LineID>${i + 1}</ram:LineID></ram:AssociatedDocumentLineDocument><ram:SpecifiedTradeProduct><ram:Name>${x(l.designation)}</ram:Name></ram:SpecifiedTradeProduct><ram:SpecifiedLineTradeAgreement><ram:NetPriceProductTradePrice><ram:ChargeAmount>${montant(l.prixUnitaire)}</ram:ChargeAmount></ram:NetPriceProductTradePrice></ram:SpecifiedLineTradeAgreement><ram:SpecifiedLineTradeDelivery><ram:BilledQuantity unitCode="${UNITES[l.unite] || 'C62'}">${Number(l.quantite) || 0}</ram:BilledQuantity></ram:SpecifiedLineTradeDelivery><ram:SpecifiedLineTradeSettlement><ram:ApplicableTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>E</ram:CategoryCode><ram:RateApplicablePercent>0</ram:RateApplicablePercent></ram:ApplicableTradeTax><ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>${montant(l.quantite * l.prixUnitaire)}</ram:LineTotalAmount></ram:SpecifiedTradeSettlementLineMonetarySummation></ram:SpecifiedLineTradeSettlement></ram:IncludedSupplyChainTradeLineItem>`)
    .join('')
  // Notes : codes de sujet attendus en France (AAB escompte, PMD pénalités, PMT indemnité forfaitaire) — à confirmer par la plateforme agréée
  const note = (t, code) => `<ram:IncludedNote><ram:Content>${x(t)}</ram:Content>${code ? `<ram:SubjectCode>${code}</ram:SubjectCode>` : ''}</ram:IncludedNote>`
  const notes = [
    ...(fa.mentions || []).map((t) => note(t)),
    note('Pas d’escompte pour paiement anticipé.', 'AAB'),
    note('Pénalités de retard : trois fois le taux d’intérêt légal (art. L.441-10 c. com.).', 'PMD'),
    note('Indemnité forfaitaire pour frais de recouvrement en cas de retard de paiement : 40 € (art. D.441-5 c. com.).', 'PMT'),
  ].join('')
  return `<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100" xmlns:qdt="urn:un:unece:uncefact:data:standard:QualifiedDataType:100">
<rsm:ExchangedDocumentContext><ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>urn:cen.eu:en16931:2017</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter></rsm:ExchangedDocumentContext>
<rsm:ExchangedDocument><ram:ID>${x(fa.numero)}</ram:ID><ram:TypeCode>380</ram:TypeCode><ram:IssueDateTime><udt:DateTimeString format="102">${d102(fa.date)}</udt:DateTimeString></ram:IssueDateTime>${notes}</rsm:ExchangedDocument>
<rsm:SupplyChainTradeTransaction>${lignes}
<ram:ApplicableHeaderTradeAgreement>${ch.codeService ? `<ram:BuyerReference>${x(ch.codeService)}</ram:BuyerReference>` : ''}<ram:SellerTradeParty><ram:Name>${x(v.nom)}</ram:Name><ram:SpecifiedLegalOrganization><ram:ID schemeID="0002">${siren(v.siret)}</ram:ID></ram:SpecifiedLegalOrganization>${adresse(v.adresse)}</ram:SellerTradeParty><ram:BuyerTradeParty><ram:Name>${x(c.nom)}</ram:Name>${idAcheteur.length === 14 ? `<ram:SpecifiedLegalOrganization><ram:ID schemeID="0009">${idAcheteur}</ram:ID></ram:SpecifiedLegalOrganization>` : ''}${adresse(c.adresse)}</ram:BuyerTradeParty>${ch.engagement || fa.referenceClient ? `<ram:BuyerOrderReferencedDocument><ram:IssuerAssignedID>${x(ch.engagement || fa.referenceClient)}</ram:IssuerAssignedID></ram:BuyerOrderReferencedDocument>` : ''}</ram:ApplicableHeaderTradeAgreement>
<ram:ApplicableHeaderTradeDelivery/>
<ram:ApplicableHeaderTradeSettlement><ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>${v.iban ? `<ram:SpecifiedTradeSettlementPaymentMeans><ram:TypeCode>58</ram:TypeCode><ram:PayeePartyCreditorFinancialAccount><ram:IBANID>${x(String(v.iban).replace(/\s/g, ''))}</ram:IBANID></ram:PayeePartyCreditorFinancialAccount></ram:SpecifiedTradeSettlementPaymentMeans>` : ''}<ram:ApplicableTradeTax><ram:CalculatedAmount>0.00</ram:CalculatedAmount><ram:TypeCode>VAT</ram:TypeCode><ram:ExemptionReason>${x(v.tva || 'TVA non applicable, art. 293 B du CGI')}</ram:ExemptionReason><ram:BasisAmount>${montant(fa.ht)}</ram:BasisAmount><ram:CategoryCode>E</ram:CategoryCode><ram:RateApplicablePercent>0</ram:RateApplicablePercent></ram:ApplicableTradeTax>${fa.echeance ? `<ram:SpecifiedTradePaymentTerms><ram:DueDateDateTime><udt:DateTimeString format="102">${d102(fa.echeance)}</udt:DateTimeString></ram:DueDateDateTime></ram:SpecifiedTradePaymentTerms>` : ''}<ram:SpecifiedTradeSettlementHeaderMonetarySummation><ram:LineTotalAmount>${montant(fa.ht)}</ram:LineTotalAmount><ram:TaxBasisTotalAmount>${montant(fa.ht)}</ram:TaxBasisTotalAmount><ram:TaxTotalAmount currencyID="EUR">0.00</ram:TaxTotalAmount><ram:GrandTotalAmount>${montant(fa.ttc)}</ram:GrandTotalAmount><ram:DuePayableAmount>${montant(fa.reste ?? fa.ttc)}</ram:DuePayableAmount></ram:SpecifiedTradeSettlementHeaderMonetarySummation></ram:ApplicableHeaderTradeSettlement>
</rsm:SupplyChainTradeTransaction>
</rsm:CrossIndustryInvoice>
`
}

/* ---------- Prises en charge OPCO ---------- */
export const OPCO = ['AFDAS', 'AKTO', 'ATLAS', 'Constructys', 'OCAPIAT', 'OPCO 2i', 'OPCO Cohésion sociale (Uniformation)', 'OPCO EP', 'OPCO Mobilités', 'OPCO Santé', 'L’Opcommerce', 'Autre']
export const STATUTS_PEC = { a_deposer: 'À déposer', deposee: 'Déposée', accordee: 'Accordée', partielle: 'Accord partiel', refusee: 'Refusée', payee: 'Payée' }

function nettoyerPec(b, e = {}) {
  const p = { ...e }
  if (b.formation !== undefined) p.formation = b.formation && lire('formation', b.formation) ? b.formation : null
  if (b.opco !== undefined) p.opco = OPCO.includes(b.opco) ? b.opco : 'Autre'
  for (const k of ['numero', 'contact']) if (b[k] !== undefined) p[k] = texte(b[k], 120)
  if (b.note !== undefined) p.note = texte(b.note, 1000)
  for (const k of ['dateDepot', 'dateAccord', 'prochaineRelance']) if (b[k] !== undefined) p[k] = DATE.test(b[k] || '') ? b[k] : null
  for (const k of ['montantDemande', 'montantAccorde', 'montantPaye']) if (b[k] !== undefined) p[k] = nombre(b[k], 0, 1e7)
  if (b.subrogation !== undefined) p.subrogation = !!b.subrogation
  if (b.statut !== undefined) p.statut = STATUTS_PEC[b.statut] ? b.statut : 'a_deposer'
  if (!p.formation) throw Object.assign(new Error('Formation requise.'), { code: 400 })
  p.statut ||= 'a_deposer'
  return p
}

export function creerPec(b) {
  const p = enregistrer('priseEnCharge', { id: nouvelId('pec_'), ...nettoyerPec(b) })
  tracer('pec.creee', { id: p.id, formation: p.formation }, 'dirigeant')
  return p
}
export function majPec(id, b) {
  if (!lire('priseEnCharge', id)) throw Object.assign(new Error('Dossier introuvable.'), { code: 404 })
  const p = modifier('priseEnCharge', id, (y) => Object.assign(y, nettoyerPec(b, y)))
  tracer('pec.maj', { id, statut: p.statut }, 'dirigeant')
  return p
}
export const dossierDe = (formationId) => lister('priseEnCharge', (p) => p.formation === formationId).pop() || null

export function listePec() {
  return lister('priseEnCharge').map((p) => {
    const f = lire('formation', p.formation)
    const { debut } = f ? bornes(f) : {}
    return { ...p, intitule: f?.intitule || '(formation supprimée)', client: f?.client?.nom || '', debut: debut || null, resteACharge: p.montantAccorde != null && p.montantDemande != null ? Math.max(0, p.montantDemande - p.montantAccorde) : null }
  })
}
