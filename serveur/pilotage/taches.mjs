// To-do du jour et du lendemain : la super-secrétaire prépare la journée.
// Sources : pièces Qualiopi à échéance, journées de formation (émargement, quiz, évaluations), factures,
// contrats sans statut de paiement, envois qui attendent ton accord, agenda Google (lien iCal privé),
// et tes propres tâches. Tout se coche, se renomme ou se reporte ; cocher une pièce la marque comme faite.
import { enregistrer, lire, lister, modifier, nouvelId, supprimer, tracer } from './entrepot.mjs'
import { aujourdhui, bornes, controler } from './qualiopi.mjs'

const plus = (iso, n) => {
  const d = new Date(iso + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

function automatiques(date, auj) {
  const t = []
  const ajouter = (cle, titre, extra = {}) => t.push({ id: 'auto:' + cle, source: 'auto', titre, date, ...extra })
  for (const f of lister('formation', (x) => x.statut !== 'annulee')) {
    const { debut, fin } = bornes(f)
    // Regroupement par formation dans le tableau de bord : « court » est l'intitulé sans le nom de la formation
    const ajouterF = (cle, court, extra = {}) => ajouter(cle, `${court} — ${f.intitule}`, { court, groupe: { id: f.id, titre: f.intitule }, ...extra })
    for (const l of controler(f, auj).lignes) {
      if (l.fait) continue
      const due = l.echeance === date || (date === auj && l.statut === 'en_retard')
      if (due) ajouterF(`${f.id}:${l.cle}`, `${l.libelle}`, { priorite: l.bloquant ? 'haute' : 'normale', retard: l.statut === 'en_retard', lien: { module: 'formations', id: f.id, piece: l.cle }, base: l.base })
    }
    const jour = (f.jours || []).find((j) => j.date === date)
    if (jour) {
      ajouterF(`${f.id}:jour:${date}:emargement`, `Émargements matin et après-midi (photo)`, { priorite: 'haute', lien: { module: 'formations', id: f.id, onglet: 'emargement' }, horaire: jour.debut && jour.fin ? `${jour.debut}–${jour.fin}` : 'horaires à confirmer' })
      if (f.modalite !== 'presentiel') ajouterF(`${f.id}:jour:${date}:visio`, `Ouvrir le journal de séance à distance`, { lien: { module: 'formations', id: f.id, onglet: 'distanciel' } })
      if (date === fin) {
        ajouterF(`${f.id}:fin:quiz`, `Lancer le quiz final sur les téléphones`, { lien: { module: 'questionnaires', formation: f.id } })
        ajouterF(`${f.id}:fin:chaud`, `Faire l’évaluation à chaud en salle (QR code)`, { priorite: 'haute', lien: { module: 'questionnaires', formation: f.id } })
        ajouterF(`${f.id}:fin:facture`, `Valider et envoyer la facture du jour`, { priorite: 'haute', lien: { module: 'factures', formation: f.id } })
      }
    }
    if (debut && plus(debut, -1) === date) ajouterF(`${f.id}:veille`, `Veille de formation : salle, matériel, mallette, liste des présents`, { lien: { module: 'formations', id: f.id } })
    // Contrat : a-t-il été payé ? (demandé automatiquement, croisé avec les factures)
    if (f.contrat && f.contrat.paye !== true && fin && fin < date) {
      const fact = lister('facture', (x) => x.formation === f.id && x.statut !== 'brouillon')
      const payee = fact.length && fact.every((x) => x.statut === 'payee')
      if (!payee) ajouterF(`${f.id}:contrat-paye`, `Le contrat « ${f.contrat.reference || f.intitule} » a-t-il été payé ? ${fact.length ? `(facture ${fact.map((x) => x.numero).join(', ')} : ${fact.map((x) => x.statut).join(', ')})` : '(aucune facture émise)'}`, { question: 'paiement', lien: { module: 'factures', formation: f.id } })
    }
  }
  for (const fa of lister('facture', (x) => ['emise', 'partielle'].includes(x.statut) && x.echeance && x.echeance < date)) {
    if (date === auj) ajouter(`facture:${fa.id}:relance`, `Facture ${fa.numero} échue (${fa.client?.nom || ''}) : relance à valider`, { priorite: 'haute', lien: { module: 'factures', id: fa.id } })
  }
  // Dossiers OPCO : relance prévue, ou dossier à déposer à moins de 30 jours du début
  for (const pec of lister('priseEnCharge', (p) => !['payee', 'refusee'].includes(p.statut))) {
    const f = lire('formation', pec.formation)
    const lienPec = { module: 'administratif', id: pec.id }
    if (pec.prochaineRelance && (pec.prochaineRelance === date || (date === auj && pec.prochaineRelance < auj))) ajouter(`pec:${pec.id}:relance:${pec.prochaineRelance}`, `Relancer ${pec.opco} — dossier ${pec.numero || 'sans numéro'} (${f?.intitule || ''})`, { priorite: 'haute', lien: lienPec })
    const { debut } = f ? bornes(f) : {}
    if (pec.statut === 'a_deposer' && debut && date === auj && debut <= plus(auj, 30)) ajouter(`pec:${pec.id}:depot`, `Déposer la demande de prise en charge ${pec.opco} — ${f.intitule} (début le ${debut})`, { priorite: 'haute', lien: lienPec })
  }
  if (date === auj) {
    for (const sig of lister('signature', (x) => x.statut === 'a_signer' && x.expire > Date.now() && Date.parse(x.cree || 0) < Date.now() - 7 * 86400000)) ajouter(`signature:${sig.id}:relance`, `Signature en attente depuis plus de 7 jours : ${sig.titre}`, { lien: { module: 'formations', id: sig.formation } })
    const ins = lister('inscription', (x) => x.statut === 'a_traiter').length
    if (ins) ajouter('inscriptions', `${ins} demande(s) d’inscription en ligne à traiter`, { priorite: 'haute', lien: { module: 'inscriptions' } })
    const rec = lister('registre', (x) => x.nature === 'reclamation' && !['traitee', 'close'].includes(x.statut)).length
    if (rec) ajouter('reclamations', `${rec} réclamation(s) à traiter (indicateur 31)`, { priorite: 'haute', lien: { module: 'qualite' } })
  }
  const attente = lister('envoi', (e) => e.statut === 'a_valider').length
  if (attente && date === auj) ajouter('envois', `${attente} envoi(s) attendent ton accord`, { priorite: 'haute', lien: { module: 'validations' } })
  for (const ev of lister('agenda', (e) => e.date === date)) ajouter('agenda:' + ev.id, `${ev.heure ? ev.heure + ' — ' : ''}${ev.titre}`, { agenda: true })
  return t
}

/** Les tâches d'une journée : automatiques (avec leur état mémorisé) + manuelles. */
export function tachesDu(date, auj = aujourdhui()) {
  const etats = Object.fromEntries(lister('etat_tache').map((e) => [e.id, e]))
  const auto = automatiques(date, auj)
    .map((x) => {
      const e = etats[x.id] || {}
      return { ...x, titre: e.titre || x.titre, court: e.titre || x.court, faite: !!e.faite, note: e.note || '', reporteeA: e.reporteeA || null }
    })
    .filter((x) => !x.reporteeA || x.reporteeA === date)
  const reportees = lister('etat_tache', (e) => e.reporteeA === date && e.instantane).map((e) => ({ ...e.instantane, id: e.id, faite: !!e.faite, reporteeA: date, titre: e.titre || e.instantane.titre }))
  const manuelles = lister('tache', (x) => x.date === date || (date === auj && !x.faite && x.date < auj)).map((x) => ({ ...x, source: 'manuel', retard: x.date < auj }))
  const ordre = { haute: 0, normale: 1, basse: 2 }
  return [...auto, ...reportees.filter((r) => !auto.some((a) => a.id === r.id)), ...manuelles].sort((a, b) => (a.faite - b.faite) || ((ordre[a.priorite] ?? 1) - (ordre[b.priorite] ?? 1)))
}

export function ajouterTache({ titre, date, priorite = 'normale', note = '' }) {
  return enregistrer('tache', { id: nouvelId('tch_'), titre, date, priorite, note, faite: false })
}

/** Cocher / décocher, renommer, annoter, reporter. Pour une pièce Qualiopi, cocher la marque comme faite. */
export function majTache(id, maj, auj = aujourdhui()) {
  if (id.startsWith('auto:')) {
    const prec = lire('etat_tache', id) || { id }
    const actuelle = [...tachesDu(auj, auj), ...tachesDu(plus(auj, 1), auj)].find((x) => x.id === id)
    const e = enregistrer('etat_tache', { ...prec, ...maj, ...(maj.reporteeA && actuelle ? { instantane: actuelle } : {}) })
    if (maj.faite !== undefined && actuelle?.lien?.piece) {
      modifier('formation', actuelle.lien.id, (f) => {
        f.pieces ||= {}
        f.pieces[actuelle.lien.piece] = { ...(f.pieces[actuelle.lien.piece] || {}), fait: !!maj.faite, date: maj.faite ? auj : null }
      })
    }
    tracer('tache.maj', { id, ...maj }, 'dirigeant')
    return e
  }
  const t = modifier('tache', id, (x) => Object.assign(x, maj))
  tracer('tache.maj', { id, ...maj }, 'dirigeant')
  return t
}

export const supprimerTacheManuelle = (id) => id.startsWith('tch_') && supprimer('tache', id)
