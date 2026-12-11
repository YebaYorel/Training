// Tableau des alertes : tout ce qui cloche dans l'organisme, classé par gravité, avec la base et l'action à faire.
// Calculé à la demande, sans appel réseau (sauf la liste des documents officiels Airtable, en cache 6 h).
// Recopie vers Airtable « ALERTES & TÂCHES » : seulement sur clic du dirigeant (quota du plan gratuit), sans doublon.
import { lire, lister, reglage, regler, verifierJournal } from './entrepot.mjs'
import { aujourdhui, bornes, controler } from './qualiopi.mjs'
import { synthese } from './qualite.mjs'

const E = process.env
const jours = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000)
export const PLAFOND_AIRTABLE = 1000

/** Quota Airtable : compteur du mois, historique par jour, projection de fin de mois. */
export function quota(maintenant = new Date()) {
  const mois = maintenant.toISOString().slice(0, 7)
  const c = reglage('appelsAirtable', { mois, n: 0 })
  const n = c.mois === mois ? c.n : 0
  const garde = Number(E.AIRTABLE_QUOTA_MOIS || 900)
  const jour = maintenant.getUTCDate()
  const dansMois = new Date(Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth() + 1, 0)).getUTCDate()
  const projection = Math.round((n / Math.max(1, jour)) * dansMois)
  return { mois, n, garde, plafond: PLAFOND_AIRTABLE, pourcent: Math.round((n / garde) * 100), projection, restant: Math.max(0, garde - n), parJour: c.mois === mois ? c.parJour || {} : {}, conseil: projection > garde ? 'Au rythme actuel, la réserve sera atteinte avant la fin du mois : regroupez les envois (bouton « Envoyer vers Airtable » une fois par jour) ou passez au plan Team d’Airtable.' : 'Rythme compatible avec le plan gratuit.' }
}

/** Documents officiels « À valider par le dirigeant » (cache alimenté par documentsOfficiels() dans airtable.mjs). */
export const documentsAValider = () => reglage('documentsOfficielsCache', { liste: [], date: null })

const A = (gravite, cle, titre, detail, extra = {}) => ({ gravite, cle, titre, detail, ...extra })

export function alertes(auj = aujourdhui()) {
  const out = []
  // 1. Intégrité et sauvegardes
  const j = verifierJournal()
  if (!j.ok) out.push(A('critique', 'journal', 'Journal de preuves altéré', `La chaîne est rompue à la ligne ${j.rompuA} : restaurez la dernière sauvegarde et cherchez la cause.`, { type: 'Conformité' }))
  if (E.PILOTAGE_BASE !== ':memory:') {
    const s = reglage('derniereSauvegarde')
    if (!s || jours(s.slice(0, 10), auj) > 2) out.push(A('critique', 'sauvegarde', 'Aucune sauvegarde récente', 'La base n’a pas été sauvegardée depuis plus de 2 jours : vos preuves Qualiopi sont en danger.', { type: 'Conformité' }))
  }
  // 2. Quota Airtable
  const q = quota()
  if (q.n >= q.garde) out.push(A('critique', 'quota', `Quota Airtable atteint (${q.n}/${q.garde})`, 'Les envois vers Airtable sont suspendus jusqu’au 1er du mois.', { type: 'Autre', module: 'reglages' }))
  else if (q.pourcent >= 70 || q.projection > q.garde) out.push(A('important', 'quota', `Quota Airtable : ${q.n}/${q.garde} (projection ${q.projection})`, q.conseil, { type: 'Autre', module: 'reglages' }))
  // 3. Documents officiels à signer
  const d = documentsAValider()
  if (d.liste.length) out.push(A('important', 'docs-officiels', `${d.liste.length} document(s) officiel(s) attendent votre signature`, d.liste.map((x) => x.ref).join(', ') + ' — la version précédente reste en vigueur tant que vous n’avez pas validé.', { type: 'Qualiopi', module: 'signer' }))
  // 4. Sessions : pièces bloquantes, signatures, envois
  for (const f of lister('formation', (x) => x.statut !== 'annulee')) {
    const { debut, fin } = bornes(f)
    if (fin && jours(fin, auj) > 120) continue
    const c = controler(f, auj)
    for (const l of c.bloquants) out.push(A('critique', `piece:${f.id}:${l.cle}`, `${l.libelle} — ${f.intitule}`, `Échéance ${l.echeance} dépassée. Base : ${l.base}.`, { type: ['convention', 'contrat_individuel'].includes(l.cle) ? 'Convention expirée' : 'Document manquant', formation: f.id, echeance: l.echeance }))
    for (const l of c.retards.filter((x) => !x.bloquant)) out.push(A('important', `piece:${f.id}:${l.cle}`, `${l.libelle} — ${f.intitule}`, `En retard depuis le ${l.echeance}. Base : ${l.base}.`, { type: 'Document manquant', formation: f.id, echeance: l.echeance }))
    for (const a of c.alertes) out.push(A('important', `controle:${f.id}:${a.slice(0, 30)}`, `${f.intitule}`, a, { type: 'Session à confirmer', formation: f.id }))
    for (const s of lister('signature', (x) => x.formation === f.id && x.statut === 'a_signer')) {
      if (s.expire < Date.now()) out.push(A('critique', `sig-expiree:${s.id}`, `Lien de signature expiré : ${s.titre}`, `${s.signataire.nom} n’a pas signé. Relancez une nouvelle demande.`, { type: 'Convention expirée', formation: f.id, exportable: false }))
      else if (Date.now() - Date.parse(s.cree) > 5 * 86400000) out.push(A('important', `sig-relance:${s.id}`, `Signature en attente depuis plus de 5 jours : ${s.titre}`, `Signataire : ${s.signataire.nom}. Une relance est conseillée${debut ? ` (début le ${debut})` : ''}.`, { type: 'Document manquant', formation: f.id, exportable: false }))
      const env = lister('envoi', (e) => e.statut === 'a_valider' && e.type === 'signature' && e.lien?.id === f.id)
      if (env.length) out.push(A('important', `sig-non-envoyee:${s.id}`, `Demande de signature préparée mais PAS envoyée : ${s.titre}`, 'Elle attend votre validation dans « À valider ».', { type: 'Email à valider', module: 'validations' }))
    }
    for (const frm of lister('formulaire', (x) => x.formation === f.id && x.statut === 'ouvert' && x.echeance && x.echeance < auj)) {
      const manque = frm.destinataires.filter((p) => !lister('remplissage', (r) => r.formulaire === frm.id && r.personne === p).length)
      if (manque.length) out.push(A('important', `frm:${frm.id}`, `« ${frm.titre} » : ${manque.length} réponse(s) manquante(s)`, `Échéance ${frm.echeance} dépassée — ${f.intitule}.`, { type: 'Suivi apprenant', formation: f.id }))
    }
  }
  // 5. Envois en attente
  const vieux = lister('envoi', (e) => e.statut === 'a_valider' && Date.now() - Date.parse(e.cree) > 3 * 86400000)
  if (vieux.length) out.push(A('important', 'envois', `${vieux.length} envoi(s) en attente de validation depuis plus de 3 jours`, 'Convocations, conventions, questionnaires : rien ne part sans vous.', { type: 'Email à valider', module: 'validations' }))
  // 6. Factures en retard
  for (const fa of lister('facture', (x) => ['emise', 'partielle'].includes(x.statut) && x.echeance && x.echeance < auj)) {
    const r = jours(fa.echeance, auj)
    out.push(A(r > 30 ? 'critique' : 'important', `fac:${fa.id}`, `Facture ${fa.numero} impayée depuis ${r} jour(s)`, `Reste dû : ${(fa.reste ?? fa.ttc).toLocaleString('fr-FR')} €. Pénalités et indemnité forfaitaire de 40 € exigibles (art. L.441-10 c. com.).`, { type: 'Paiement impayé', module: 'factures' }))
  }
  // 7. Qualité (ind. 23 à 25, 31, 32)
  const s = synthese()
  if (s.reclamationsOuvertes) out.push(A('important', 'reclamations', `${s.reclamationsOuvertes} réclamation(s) non traitée(s)`, 'Indicateur 31 : chaque réclamation doit recevoir une réponse et, si besoin, une action.', { type: 'Qualiopi', module: 'qualite' }))
  if (s.actionsEnRetard) out.push(A('important', 'actions', `${s.actionsEnRetard} action(s) d’amélioration en retard`, 'Indicateur 32 : une action décidée et non suivie est un écart en audit.', { type: 'Qualiopi', module: 'qualite' }))
  for (const [cat, ind] of [['legale', 23], ['metiers', 24], ['pedagogique', 25], ['technologique', 25]]) {
    const der = s.veille[cat]
    if (!der || jours(der, auj) > 90) out.push(A('important', `veille:${cat}`, `Veille ${cat} : rien d’enregistré depuis ${der ? jours(der, auj) + ' jours' : 'le début'}`, `Indicateur ${ind} : la veille doit être tenue et exploitée (au moins une entrée par trimestre conseillée).`, { type: 'Qualiopi', module: 'qualite' }))
  }
  const propositions = lister('propositionVeille', (p) => p.statut === 'a_examiner').length
  if (propositions) out.push(A('info', 'veille-propositions', `${propositions} proposition(s) de veille à examiner`, 'Acceptez (→ registre de veille, ind. 23 à 26) ou écartez : les deux sont tracés.', { type: 'Qualiopi', module: 'qualite' }))
  const trimestre = `${auj.slice(0, 4)}-T${Math.ceil(Number(auj.slice(5, 7)) / 3)}`
  const precedent = (() => {
    const [a, t] = [Number(auj.slice(0, 4)), Math.ceil(Number(auj.slice(5, 7)) / 3)]
    return t === 1 ? `${a - 1}-T4` : `${a}-T${t - 1}`
  })()
  if (!lister('revue', (r) => r.trimestre === precedent && r.statut === 'validee').length) out.push(A('important', `revue:${precedent}`, `Revue trimestrielle ${precedent} non validée`, 'Indicateur 32 : générez-la en un clic (Qualité → Revue trimestrielle), complétez les décisions, validez.', { type: 'Qualiopi', module: 'qualite' }))
  // 8. Certificat Qualiopi
  const cert = reglage('certificatQualiopi', { numero: '25FOR02027.1', fin: '2027-02-16', aConfirmer: true })
  if (cert.fin) {
    const r = jours(auj, cert.fin)
    if (r < 0) out.push(A('critique', 'certificat', 'Certificat Qualiopi expiré', 'Plus aucun financement public ou mutualisé possible (art. L.6316-1 c. trav.).', { type: 'Qualiopi' }))
    else if (r <= 150) out.push(A(r <= 60 ? 'critique' : 'important', 'certificat', `Certificat Qualiopi ${cert.numero} : fin le ${cert.fin} (dans ${r} jours)`, `L’audit de renouvellement doit avoir lieu AVANT cette date, sans interruption de certification.${cert.aConfirmer ? ' Date à confirmer dans Réglages.' : ''}`, { type: 'Qualiopi' }))
  }
  // 9. Équipement
  if (!reglage('paraphe', {}).signature) out.push(A('info', 'paraphe', 'Signature et tampon non déposés', 'Réglages → Signature et tampon : pour signer attestations et certificats en un clic.', { module: 'reglages' }))
  if (!(E.PILOTAGE_VAPID_PUBLIC && E.PILOTAGE_VAPID_PRIVE)) out.push(A('info', 'push', 'Notifications sur téléphone non activées', 'Lancez « npm run pilotage -- init » et ajoutez les clés VAPID au .env.', { module: 'reglages' }))
  const ordre = { critique: 0, important: 1, info: 2 }
  return out.sort((a, b) => ordre[a.gravite] - ordre[b.gravite])
}

export const voyants = (auj) => {
  const a = alertes(auj)
  return { critique: a.filter((x) => x.gravite === 'critique').length, important: a.filter((x) => x.gravite === 'important').length, info: a.filter((x) => x.gravite === 'info').length, aSigner: documentsAValider().liste.length, signaturesEnAttente: lister('signature', (x) => x.statut === 'a_signer').length, formulairesOuverts: lister('formulaire', (x) => x.statut === 'ouvert').length }
}
