// Liaison plateforme visible → Airtable « YEBA FORMATIONS - Centre de formation (Adaptable) ».
// Airtable reste le centre : le Pilotage (artifact d'Aurélien) y lit tout. La plateforme visible n'y ÉCRIT que ce
// qu'elle a recueilli sur le terrain : apprenants inscrits, inscriptions, présences (pointage), résultats de quiz,
// et un résumé anonyme des questionnaires de satisfaction (journal des preuves).
//
// Principes :
//  • Rien ne part sans le clic du dirigeant : apercu() calcule les opérations SANS appel réseau ; executer() les envoie.
//  • Liste blanche : seules les tables et champs ci-dessous peuvent être écrits (jamais de suppression).
//  • Jeton dédié AIRTABLE_TOKEN_ECRITURE (portées data.records:read + data.records:write, CETTE base seulement).
//  • Économie d'appels (plan gratuit : 1 000 / mois) : lots de 10, rien n'est renvoyé si rien n'a changé (empreinte).
//  • RGPD (minimisation, art. 5.1.c) : nom, e-mail, téléphone seulement ; aucune donnée de santé (le besoin
//    d'aménagement n'est PAS transmis) ; les photos d'émargement et signatures restent sur le serveur (UE), Airtable
//    reçoit le pointage et l'empreinte SHA-256 de la feuille. Airtable est hébergé aux États-Unis : transfert hors UE
//    (RGPD chap. V) — encadré par le Data Privacy Framework / les clauses contractuelles types d'Airtable, à inscrire
//    au registre des traitements.
//  • APPRENANTS et INSCRIPTIONS : création seulement (les modifications faites dans Airtable ne sont jamais écrasées).
//    PRÉSENCES : mise à jour des seules cases matin / après-midi et de l'observation technique.
import { createHash } from 'node:crypto'
import { enregistrer, lire, lister, reglage, regler, tracer } from './entrepot.mjs'

const E = process.env
const BASE = () => E.AIRTABLE_BASE_ID || 'appQ2zqc80kkc6MR1'
export const REC = /^rec[A-Za-z0-9]{14}$/

export const TABLES = {
  apprenants: 'tblm9YJud4dK7gD9d',
  sessions: 'tblg3KHANR7nq4cH6',
  inscriptions: 'tblUWW5ken5sAUDJk',
  presences: 'tblUF2NHzUmDECDIW',
  evaluations: 'tbllQ4ydL7V62z4kC',
  preuves: 'tblmdeNVCQhf9NW4T',
  documents: 'tblSCxGvNSDdH3Blt',
  alertes: 'tbl4Vt26ab6tiPV0J',
}
export const CHAMPS = {
  apprenants: { nom: 'fldd30LNm9EjqnjCT', email: 'fldyISG2qSqLAI2Mt', telephone: 'fld3gaUVVB5x5Tkoy', statut: 'fldLCCHJqdugoNiON' },
  sessions: { debut: 'fldZYdDetuJDMTNsF', fin: 'fldaTV5honw4xJqQL', lieu: 'fldOTKtqKr0sQKhLC', horaires: 'fldIfDmUcQEy0Fqg2', statut: 'fldDJgDZEyHxMmw3q' },
  inscriptions: { apprenant: 'fldEGYpvn5SnWJSaP', session: 'fldtHZop33C8Rj2MB', date: 'fldRW2qpWjWYhlh31', financement: 'fldIDdTMRCF7NnTDk', statut: 'fldEN3GdbO3dAiRaG' },
  presences: { apprenant: 'fld5Xxq9Auw9WYe1E', session: 'fldndaO4Bjg8rTulS', inscription: 'fld9ykGR2qHCQOOvP', date: 'fldMJzp6Glvqiw9Nt', matin: 'fldyds0cPXhygrTFr', apresMidi: 'fldEVaWUzNnriqki0', observations: 'fldkmDGX89Ie1luE6' },
  evaluations: { apprenant: 'fld2o8eHsyrBTAJ0r', session: 'fld3Gm7768WQ0fLUC', type: 'fldtAu7sWSrqS7BAh', date: 'fldCaPWDs5Nr28pbL', score: 'fldyzNA1us94QjSAL', max: 'fldqhHjVyykc5cSeO', commentaires: 'fldZcPgiFoAQQJHrV' },
  documents: { ref: 'fldFfYg5S7zrqgROf', titre: 'fldFCGhX6WU0PWlsm', version: 'fldqQiP8xnhi84YJ0', statut: 'fldMOFv8zq7OW4BW1', pdf: 'fldwfKLcTUuRswIDh' },
  alertes: { titre: 'fldrow94W4VW60i73', type: 'fld3V17sT2UkW4wpR', priorite: 'fldnXXHix1UHmclR9', statut: 'fldmrPIywnzH7CErH', date: 'fldkbMCPhWvOXdJoU', description: 'fldp5P1oHa2qmDsjX' },
  preuves: { action: 'fldCIPLhzXU6kfBvj', horodatage: 'fldeLqcuZ2jyeeqEa', section: 'fldO4XG6FVpUGMG9m', type: 'fldmGwcYU9uMCm6AF', detail: 'fldNzPetAKf3QSpZq', element: 'fldB9afb31zLorfx0', volet: 'fldDq6aryHlWcWhyQ' },
}
// Valeurs exactes des listes déroulantes de la base (relevées le 2026-12-06) : aucune option n'est créée.
const FINANCEMENT = { opco: 'OPCO', entreprise: 'Plan PDC', particulier: 'Autofinancement', 'france-travail': 'France Travail', cpf: 'CPF' }
const TYPE_EVAL = { positionnement: 'Positionnement initial', quiz: 'Quizz intermédiaire' }

/* ---------- Compteur d'appels partagé avec connecteurs.mjs ---------- */
export function compterAppelAirtable() {
  const mois = new Date().toISOString().slice(0, 7)
  const c = reglage('appelsAirtable', { mois, n: 0 })
  const etat = c.mois === mois ? c : { mois, n: 0 }
  if (etat.n >= Number(E.AIRTABLE_QUOTA_MOIS || 900)) throw Object.assign(new Error('Réserve mensuelle d’appels Airtable atteinte (plan gratuit : 1 000). Envoi suspendu jusqu’au mois prochain.'), { code: 429 })
  etat.n++
  const jour = new Date().toISOString().slice(0, 10)
  etat.parJour = { ...(etat.parJour || {}), [jour]: ((etat.parJour || {})[jour] || 0) + 1 }
  regler('appelsAirtable', etat)
  // Paliers : une notification à 70 %, 90 % et 100 % de la réserve (une seule fois par palier et par mois).
  const garde = Number(E.AIRTABLE_QUOTA_MOIS || 900)
  for (const p of [0.7, 0.9, 1]) {
    if (etat.n === Math.ceil(garde * p)) tracer('airtable.quota', { n: etat.n, garde })
  }
  return etat.n
}

const jeton = () => {
  if (!E.AIRTABLE_TOKEN_ECRITURE) throw Object.assign(new Error('AIRTABLE_TOKEN_ECRITURE absent : la liaison en écriture vers Airtable n’est pas configurée (voir README).'), { code: 503 })
  return E.AIRTABLE_TOKEN_ECRITURE
}

async function appeler(methode, table, corps) {
  if (!Object.values(TABLES).includes(table)) throw new Error('Table Airtable hors liste blanche.')
  compterAppelAirtable()
  const r = await fetch(`${E.AIRTABLE_API || 'https://api.airtable.com'}/v0/${BASE()}/${table}${corps ? '' : '?returnFieldsByFieldId=true'}`, {
    method: methode,
    headers: { Authorization: `Bearer ${jeton()}`, 'Content-Type': 'application/json' },
    body: corps ? JSON.stringify({ ...corps, returnFieldsByFieldId: true, typecast: false }) : undefined,
    signal: AbortSignal.timeout(20000),
  })
  if (!r.ok) throw Object.assign(new Error(`Airtable a refusé l’opération (HTTP ${r.status}).`), { code: 502 })
  return r.json()
}

/** Sessions Airtable à venir ou en cours, pour relier une formation de la plateforme (1 appel). */
export async function sessionsAirtable() {
  const p = new URLSearchParams({ returnFieldsByFieldId: 'true', pageSize: '100' })
  Object.values(CHAMPS.sessions).forEach((id) => p.append('fields[]', id))
  compterAppelAirtable()
  const r = await fetch(`${E.AIRTABLE_API || 'https://api.airtable.com'}/v0/${BASE()}/${TABLES.sessions}?${p}`, { headers: { Authorization: `Bearer ${jeton()}` }, signal: AbortSignal.timeout(20000) })
  if (!r.ok) throw Object.assign(new Error(`Lecture des sessions Airtable impossible (HTTP ${r.status}).`), { code: 502 })
  const j = await r.json()
  const C = CHAMPS.sessions
  return j.records.map((x) => ({ id: x.id, debut: x.fields[C.debut] || null, fin: x.fields[C.fin] || null, lieu: x.fields[C.lieu] || '', horaires: x.fields[C.horaires] || '', statut: x.fields[C.statut]?.name || x.fields[C.statut] || '' }))
}

/* ---------- Calcul des opérations (sans réseau) ---------- */
const empreinte = (o) => createHash('sha256').update(JSON.stringify(o)).digest('hex').slice(0, 16)
const lien = (cle) => lire('airtable_lien', cle)
const normaliser = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '')

function noteQuiz(qst, rep) {
  const notees = (qst.questions || []).filter((x) => x.bonne !== undefined)
  if (!notees.length) return null
  return { score: notees.filter((x) => rep.reponses?.[x.id] === x.bonne).length, max: notees.length }
}

/**
 * Liste des opérations à faire. Chaque opération : { cle, table, action: 'creer'|'modifier', rec?, champs, resume, attend? }.
 * « attend » = clé d'une autre opération dont l'identifiant Airtable est nécessaire (ex. l'apprenant avant l'inscription).
 */
export function apercu() {
  const ops = []
  const aRelier = []
  const pousser = (op) => {
    const ex = lien(op.cle)
    const h = empreinte(op.champs)
    if (ex && (op.creationSeule || ex.empreinte === h)) return
    ops.push({ ...op, action: ex ? 'modifier' : 'creer', rec: ex?.rec, empreinte: h })
  }
  const recPersonne = (id) => lire('personne', id)?.airtable || lien('apprenant:' + id)?.rec || null

  for (const f of lister('formation', (x) => !x.marqueBlanche)) {
    // Marque blanche exclue : les stagiaires appartiennent au centre donneur d'ordre, pas à la base YEBA.
    if (!REC.test(f.airtableSession || '')) {
      if ((f.apprenants || []).length) aRelier.push({ formation: f.id, intitule: f.intitule })
      continue
    }
    const S = [f.airtableSession]
    const personnes = (f.apprenants || []).map((id) => lire('personne', id)).filter(Boolean)
    for (const pe of personnes) {
      const C = CHAMPS.apprenants
      if (!pe.airtable)
        pousser({ cle: 'apprenant:' + pe.id, table: TABLES.apprenants, creationSeule: true, champs: { [C.nom]: pe.nom, ...(pe.email ? { [C.email]: pe.email } : {}), ...(pe.telephone ? { [C.telephone]: pe.telephone } : {}), [C.statut]: 'Inscrit' }, resume: `Apprenant « ${pe.nom} »` })
      const ins = lister('inscription', (i) => i.formation === f.id && i.personne === pe.id && i.statut === 'acceptee').pop()
      const CI = CHAMPS.inscriptions
      pousser({ cle: `inscription:${f.id}:${pe.id}`, table: TABLES.inscriptions, creationSeule: true, attend: pe.airtable ? null : 'apprenant:' + pe.id, personne: pe.id, champs: { [CI.session]: S, [CI.date]: (ins?.traiteeLe || new Date().toISOString()).slice(0, 10), [CI.financement]: FINANCEMENT[ins?.financement] || 'A définir', [CI.statut]: 'Confirmé' }, resume: `Inscription de « ${pe.nom} » — ${f.intitule}` })
    }
    // Présences : une ligne par apprenant et par journée, d'après le pointage fait à la prise de photo.
    const feuilles = lister('fichier', (x) => x.formation === f.id && x.categorie === 'emargement' && Array.isArray(x.presents))
    const jours = [...new Set(feuilles.map((x) => x.date))].sort()
    for (const date of jours) {
      const duJour = feuilles.filter((x) => x.date === date)
      for (const pe of personnes) {
        const present = (demi) => duJour.some((x) => (x.demi === demi || x.demi === 'journee') && x.presents.includes(pe.id))
        const CP = CHAMPS.presences
        pousser({ cle: `presence:${f.id}:${date}:${pe.id}`, table: TABLES.presences, attend: recPersonne(pe.id) ? null : 'apprenant:' + pe.id, personne: pe.id, inscriptionCle: `inscription:${f.id}:${pe.id}`, champs: { [CP.session]: S, [CP.date]: date, [CP.matin]: present('matin'), [CP.apresMidi]: present('apres-midi'), [CP.observations]: `Pointage plateforme ; feuille photographiée conservée sur le serveur UE (empreinte ${duJour.map((x) => (x.empreinte || '').slice(0, 12)).join(', ')}).` }, resume: `Présence ${date} — ${pe.nom}` })
      }
    }
    // Quiz et positionnement notés : rattachés à l'apprenant si le prénom saisi correspond à un seul stagiaire.
    for (const qst of lister('questionnaire', (x) => x.formation === f.id && TYPE_EVAL[x.type])) {
      for (const rep of lister('reponse', (x) => x.questionnaire === qst.id)) {
        const note = noteQuiz(qst, rep)
        const cibles = personnes.filter((pe) => normaliser(pe.nom).startsWith(normaliser(rep.participant)) && normaliser(rep.participant).length >= 3)
        if (!note || cibles.length !== 1) continue
        const CE = CHAMPS.evaluations
        pousser({ cle: `evaluation:${rep.id}`, table: TABLES.evaluations, creationSeule: true, attend: recPersonne(cibles[0].id) ? null : 'apprenant:' + cibles[0].id, personne: cibles[0].id, champs: { [CE.session]: S, [CE.type]: TYPE_EVAL[qst.type], [CE.date]: String(rep.cree || new Date().toISOString()).slice(0, 10), [CE.score]: note.score, [CE.max]: note.max, [CE.commentaires]: `${qst.titre} — résultat recueilli sur la plateforme.` }, resume: `${TYPE_EVAL[qst.type]} — ${cibles[0].nom} : ${note.score}/${note.max}` })
      }
    }
    // Satisfaction : résumé ANONYME (aucun nom) dans le journal des preuves (ind. 30 et 32).
    for (const qst of lister('questionnaire', (x) => x.formation === f.id && ['chaud', 'froid', 'entreprise', 'financeur'].includes(x.type))) {
      const reps = lister('reponse', (x) => x.questionnaire === qst.id)
      const n = reps.length
      if (!n) continue
      const derniere = reps.map((x) => x.cree || '').sort().pop() || new Date().toISOString()
      const CJ = CHAMPS.preuves
      pousser({ cle: `preuve:${qst.id}`, table: TABLES.preuves, champs: { [CJ.action]: `${qst.titre} : ${n} réponse(s)`, [CJ.horodatage]: derniere, [CJ.section]: 'Réalisation de formation', [CJ.type]: 'Vérification', [CJ.detail]: `Réponses recueillies sur la plateforme visible, analyse détaillée dans la plateforme (taux, moyennes, verbatims anonymes). Preuve pour les indicateurs 30 et 32.`, [CJ.element]: f.intitule, [CJ.volet]: ['Qualiopi'] }, resume: `Journal des preuves — ${qst.titre} (${n})` })
    }
  }
  return { operations: ops, aRelier, appelsEstimes: estimerAppels(ops), appelsCeMois: reglage('appelsAirtable', { n: 0 }).n }
}

function estimerAppels(ops) {
  const groupes = {}
  for (const o of ops) groupes[o.table + o.action] = (groupes[o.table + o.action] || 0) + 1
  return Object.values(groupes).reduce((s, n) => s + Math.ceil(n / 10), 0)
}

/* ---------- Envoi (après clic du dirigeant) ---------- */
export async function executer() {
  jeton() // refus explicite si la liaison n'est pas configurée
  const { operations } = apercu()
  const bilan = { crees: 0, modifies: 0, reportes: 0, erreurs: [] }
  // Ordre : apprenants d'abord (leurs identifiants servent aux autres tables).
  const ordre = [TABLES.apprenants, TABLES.inscriptions, TABLES.presences, TABLES.evaluations, TABLES.preuves]
  for (const table of ordre) {
    for (const action of ['creer', 'modifier']) {
      const lot = operations.filter((o) => o.table === table && o.action === action).map((o) => completer(o)).filter((o) => {
        if (o) return true
        bilan.reportes++
        return false
      })
      for (let i = 0; i < lot.length; i += 10) {
        const tranche = lot.slice(i, i + 10)
        try {
          const j = await appeler(action === 'creer' ? 'POST' : 'PATCH', table, { records: tranche.map((o) => (action === 'creer' ? { fields: o.champs } : { id: o.rec, fields: o.champs })) })
          j.records.forEach((rec, k) => {
            const o = tranche[k]
            enregistrer('airtable_lien', { id: o.cle, rec: rec.id, table, empreinte: o.empreinte, date: new Date().toISOString() })
            if (o.cle.startsWith('apprenant:')) {
              const pe = lire('personne', o.cle.slice(10))
              if (pe) enregistrer('personne', { ...pe, airtable: rec.id })
            }
          })
          bilan[action === 'creer' ? 'crees' : 'modifies'] += tranche.length
        } catch (e) {
          bilan.erreurs.push(`${tranche.length} élément(s) : ${e.message}`)
          if (e.code === 429 || e.code === 503) break
        }
      }
    }
  }
  bilan.date = new Date().toISOString()
  regler('derniereSynchroEcriture', bilan)
  tracer('airtable.ecriture', bilan, 'dirigeant')
  return bilan
}

/** Ajoute le lien vers l'apprenant (connu seulement après sa création) ; null si toujours indisponible. */
function completer(o) {
  if (!o.personne) return o
  const rec = lire('personne', o.personne)?.airtable || lien('apprenant:' + o.personne)?.rec
  if (!rec) return null
  const champ = { [TABLES.inscriptions]: CHAMPS.inscriptions.apprenant, [TABLES.presences]: CHAMPS.presences.apprenant, [TABLES.evaluations]: CHAMPS.evaluations.apprenant }[o.table]
  // Le lien vers l'inscription est ajouté ici (hors empreinte) : sa création ne provoque pas de renvoi des présences.
  const ins = o.inscriptionCle && lien(o.inscriptionCle)?.rec
  return { ...o, champs: { ...o.champs, [champ]: [rec], ...(ins ? { [CHAMPS.presences.inscription]: [ins] } : {}) } }
}

/* ---------- Documents officiels à valider (DOC-14, DOC-25…) : 1 appel, mis en cache 6 h ---------- */
export const STATUT_A_VALIDER = 'À valider par le dirigeant'
export async function documentsOfficiels({ forcer = false } = {}) {
  const cache = reglage('documentsOfficielsCache', { liste: [], date: null })
  if (!forcer && cache.date && Date.now() - Date.parse(cache.date) < 6 * 3600000) return cache
  jeton()
  compterAppelAirtable()
  const C = CHAMPS.documents
  const q = new URLSearchParams([['returnFieldsByFieldId', 'true'], ['pageSize', '100'], ...Object.values(C).map((f) => ['fields[]', f])])
  const r = await fetch(`${E.AIRTABLE_API || 'https://api.airtable.com'}/v0/${BASE()}/${TABLES.documents}?${q}`, { headers: { Authorization: `Bearer ${jeton()}` }, signal: AbortSignal.timeout(20000) })
  if (!r.ok) throw Object.assign(new Error(`Airtable a refusé la lecture (HTTP ${r.status}).`), { code: 502 })
  const j = await r.json()
  const nom = (v) => (typeof v === 'object' && v ? v.name : v)
  const liste = j.records.filter((x) => nom(x.fields[C.statut]) === STATUT_A_VALIDER).map((x) => ({ rec: x.id, ref: x.fields[C.ref] || '', titre: x.fields[C.titre] || '', version: x.fields[C.version] || '', pdf: /^https:\/\/drive\.google\.com\//.test(x.fields[C.pdf] || '') ? x.fields[C.pdf] : null }))
  const out = { liste, date: new Date().toISOString() }
  regler('documentsOfficielsCache', out)
  return out
}
/** Passe un document officiel « En vigueur » dans Airtable — sur clic du dirigeant, après signature. */
export async function validerDocumentOfficiel(rec) {
  if (!REC.test(rec)) throw Object.assign(new Error('Référence Airtable invalide.'), { code: 400 })
  const cache = reglage('documentsOfficielsCache', { liste: [] })
  const doc = cache.liste.find((x) => x.rec === rec)
  if (!doc) throw Object.assign(new Error('Ce document n’est pas dans la liste « à valider ».'), { code: 404 })
  await appeler('PATCH', TABLES.documents, { records: [{ id: rec, fields: { [CHAMPS.documents.statut]: 'En vigueur' } }] })
  regler('documentsOfficielsCache', { ...cache, liste: cache.liste.filter((x) => x.rec !== rec) })
  tracer('document.officiel.valide', { rec, ref: doc.ref, version: doc.version }, 'dirigeant')
  return { ok: true, ref: doc.ref }
}

/* ---------- Recopie des alertes vers ALERTES & TÂCHES : sur clic, sans doublon, sans nom de personne ---------- */
const PRIORITE = { critique: '🔴 Critique', important: '🟠 Haute', info: '🔵 Basse' }
const TYPES_ALERTE = ['Document manquant', 'Paiement impayé', 'Convention expirée', 'Session à confirmer', 'Qualiopi', 'RGPD', 'Suivi apprenant', 'Autre', 'Email à valider', 'Conformité']
export function apercuAlertes(liste) {
  const deja = reglage('alertesAirtable', {})
  const actuelles = new Set(liste.map((a) => a.cle))
  return { creer: liste.filter((a) => a.gravite !== 'info' && !deja[a.cle]), resoudre: Object.entries(deja).filter(([cle]) => !actuelles.has(cle)).map(([cle, rec]) => ({ cle, rec })) }
}
export async function recopierAlertes(liste) {
  jeton()
  const { creer, resoudre } = apercuAlertes(liste)
  const deja = reglage('alertesAirtable', {})
  const C = CHAMPS.alertes
  const auj = new Date().toISOString().slice(0, 10)
  for (let i = 0; i < creer.length; i += 10) {
    const t = creer.slice(i, i + 10)
    const j = await appeler('POST', TABLES.alertes, { records: t.map((a) => ({ fields: { [C.titre]: ('[YEBA Center] ' + (a.exportable === false ? a.titre.split(' : ')[0] : a.titre)).slice(0, 250), [C.type]: TYPES_ALERTE.includes(a.type) ? a.type : 'Autre', [C.priorite]: PRIORITE[a.gravite], [C.statut]: 'Ouverte', [C.date]: auj, [C.description]: a.exportable === false ? 'Détail dans YEBA Center (données personnelles non recopiées).' : a.detail } })) })
    j.records.forEach((r, k) => (deja[t[k].cle] = r.id))
    regler('alertesAirtable', deja)
  }
  for (let i = 0; i < resoudre.length; i += 10) {
    const t = resoudre.slice(i, i + 10)
    await appeler('PATCH', TABLES.alertes, { records: t.map((x) => ({ id: x.rec, fields: { [C.statut]: 'Résolue' } })) })
    for (const x of t) delete deja[x.cle]
    regler('alertesAirtable', deja)
  }
  tracer('airtable.alertes', { creees: creer.length, resolues: resoudre.length }, 'dirigeant')
  return { creees: creer.length, resolues: resoudre.length }
}
