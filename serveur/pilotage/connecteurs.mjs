// Connecteurs : Airtable ou Baserow (catalogue, clients, missions), agenda Google (lien iCal privé), banque Revolut.
// Économie d'appels : Airtable gratuit = 1 000 appels d'API par mois. Une synchronisation complète coûte ~5 appels :
// une par jour (≈ 150 / mois) laisse de la marge. Les identifiants de champs (fld…) résistent aux renommages.
import { enregistrer, lire, lister, reglage, regler, supprimer, tracer } from './entrepot.mjs'

const E = process.env

/* ---------- Airtable ---------- */
const BASE = () => E.AIRTABLE_BASE_ID || 'appQ2zqc80kkc6MR1'
const T = { catalogue: 'tblEYxI7LpLZpBPlo', clients: 'tblVLHyTCywkNtmvr', missions: 'tbl1gThEYdf0xZAaV' }
const C = {
  catalogue: { titre: 'fld6Xp5Zw0J0XQSh5', ref: 'fldWPKxIdTNSNiK6n', statut: 'fldcMSEP0XWMPuUdR', objectifs: 'fldUTrd3hxOnHY53h', public: 'fld7CazsUxGR1OxSF', heures: 'fldgkIZrOJeDAxT2F', inter: 'fldaty410G5hlJmvL', intra: 'fldFqIXtNjUWKoZeq', rncp: 'fld3WJqOymGw8R35b', marque: 'fldpLRGUwDSgGt145', quiz: 'fld76e9AqZfkYupQB', corrige: 'fldshffMKGbWD5hr0' },
  clients: { nom: 'fldnLXDHDfgyR2NoE', siret: 'fldEBXisxKPXJHqDw', contact: 'fldM0W9EHCXn4D69f', fonction: 'fldStQ8Uu8qfx3M7N', email: 'fld62FxSqHrjy7sA8', tel: 'fldnSnQrr5XVWq0OG', adresse: 'flddxN2CrNDhGM7lM', cp: 'fld4Waif18CiMAiZY', ville: 'fld9ceGYfxRTzdvj1', opco: 'fld1VucvwTNXgk2Uk' },
  missions: { intitule: 'fldByIMzBdhUAdYwf', type: 'fldktsTZjRT5vt3zu', statut: 'fldBbEdtx0JjOipIM', client: 'fldEHb93Z9TDqBas7', debut: 'fldyg8M59V44c4Zv9', fin: 'fld2vpapMXxbApdSF', horaires: 'fldXrNQwQAnx0gB5F', heuresJour: 'fldlDrJd9PQfYPAY7', unite: 'fldZVZ6ZQK2h5LMWZ', tarif: 'fldHvmHen7Q7DjclA', syllabus: 'fldWex5OW6x1jCUGa', lieu: 'fldkiUV1FK2qIewtv', marqueBlanche: 'fld8epgWHbhnifKWL', code: 'fldCudJbXWJXXPXBQ' },
}
let appelsDuMois = { mois: '', n: 0 }

async function airtableLister(table, champs) {
  if (!E.AIRTABLE_TOKEN) throw Object.assign(new Error('AIRTABLE_TOKEN absent : connecteur Airtable non configuré.'), { code: 503 })
  const mois = new Date().toISOString().slice(0, 7)
  if (appelsDuMois.mois !== mois) appelsDuMois = reglage('appelsAirtable', { mois, n: 0 }).mois === mois ? reglage('appelsAirtable') : { mois, n: 0 }
  const lignes = []
  let offset
  do {
    if (appelsDuMois.n >= Number(E.AIRTABLE_QUOTA_MOIS || 900)) throw Object.assign(new Error('Réserve mensuelle d’appels Airtable atteinte (plan gratuit : 1 000). Synchronisation suspendue jusqu’au mois prochain.'), { code: 429 })
    const p = new URLSearchParams({ returnFieldsByFieldId: 'true', pageSize: '100' })
    Object.values(champs).forEach((id) => p.append('fields[]', id))
    if (offset) p.set('offset', offset)
    const r = await fetch(`${E.AIRTABLE_API || 'https://api.airtable.com'}/v0/${BASE()}/${table}?${p}`, { headers: { Authorization: `Bearer ${E.AIRTABLE_TOKEN}` }, signal: AbortSignal.timeout(20000) })
    appelsDuMois.n++
    if (!r.ok) throw Object.assign(new Error(`Lecture Airtable impossible (HTTP ${r.status}).`), { code: 502 })
    const j = await r.json()
    for (const rec of j.records) lignes.push({ id: rec.id, ...Object.fromEntries(Object.entries(champs).map(([k, id]) => [k, rec.fields[id]])) })
    offset = j.offset
  } while (offset)
  regler('appelsAirtable', appelsDuMois)
  return lignes
}

const nom = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v.name : v)
const lignesTexte = (t) => String(t || '').split(/\n+/).map((l) => l.replace(/^[-•*\d.)\s]+/, '').trim()).filter((l) => l.length > 3)

/** Lit le catalogue (prix des devis), les clients et les missions, et met à jour les formations à venir. */
export async function synchroniserAirtable() {
  const [cat, cli, mis] = await Promise.all([airtableLister(T.catalogue, C.catalogue), airtableLister(T.clients, C.clients), airtableLister(T.missions, C.missions)])
  for (const c of cat)
    enregistrer('catalogue', {
      id: c.id,
      ref: c.ref || c.id,
      titre: c.titre || '',
      statut: nom(c.statut) || '',
      objectifs: lignesTexte(c.objectifs),
      public: c.public || '',
      heures: Number(c.heures) || null,
      tarifInterJourPersonne: Number(c.inter) || null,
      tarifIntraJourGroupe: Number(c.intra) || null,
      rncp: c.rncp || '',
      marqueBlanche: String(nom(c.marque) || '').toLowerCase().includes('blanche'),
    })
  const clients = Object.fromEntries(cli.map((c) => [c.id, { nom: c.nom || '', siret: c.siret || '', contact: c.contact || '', fonction: c.fonction || '', email: c.email || '', telephone: c.tel || '', adresse: [c.adresse, c.cp, c.ville].filter(Boolean).join(' '), opco: nom(c.opco) || '', airtable: c.id }]))
  for (const c of Object.values(clients)) enregistrer('client', { id: c.airtable, ...c })
  let nouvelles = 0
  for (const m of mis) {
    const id = 'air_' + m.id
    const existante = lire('formation', id)
    const client = clients[(m.client || [])[0]] || null
    const marqueBlanche = !!m.marqueBlanche
    const unite = String(nom(m.unite) || '').toLowerCase()
    const base = {
      id,
      source: 'airtable',
      airtable: m.id,
      intitule: m.syllabus || m.intitule || 'Mission',
      type: marqueBlanche || /sous-trait/i.test(nom(m.type) || '') ? 'sous-traitance' : 'continue',
      financement: marqueBlanche ? 'donneur-ordre' : 'entreprise',
      modalite: 'presentiel',
      debut: m.debut || null,
      fin: m.fin || m.debut || null,
      horaires: m.horaires || '',
      lieu: m.lieu || '',
      marqueBlanche,
      referentiel: m.code ? { type: 'RNCP/RS', code: m.code } : null,
      tarif: { unite: unite.includes('jour') ? 'jour' : unite.includes('forfait') ? 'forfait' : 'heure', montant: Number(m.tarif) || 0 },
      ...(marqueBlanche ? { centre: client } : { client }),
      contrat: { reference: m.intitule || '', paye: null },
    }
    // Les données saisies dans Pilotage (pièces, apprenants, journées détaillées) ne sont jamais écrasées.
    enregistrer('formation', existante ? { ...base, ...existante, debut: base.debut, fin: base.fin, tarif: existante.tarif?.montant ? existante.tarif : base.tarif } : { ...base, statut: 'prevue', pieces: {}, apprenants: [], jours: joursOuvres(base.debut, base.fin, m.horaires, m.heuresJour) })
    if (!existante) nouvelles++
  }
  const bilan = { catalogue: cat.length, clients: cli.length, missions: mis.length, nouvelles, appelsCeMois: appelsDuMois.n, date: new Date().toISOString() }
  regler('derniereSynchro', bilan)
  tracer('synchro.airtable', bilan)
  return bilan
}

/** Journées ouvrées entre deux dates (lundi → vendredi), avec les horaires du contrat. */
export function joursOuvres(debut, fin, horaires = '', heuresJour = null) {
  if (!debut) return []
  const [hd, hf] = (String(horaires).match(/\d{1,2}[h:]\d{0,2}/g) || []).map((h) => h.replace('h', ':').padEnd(5, '0').padStart(5, '0'))
  const jours = []
  for (let d = new Date(debut + 'T12:00:00Z'); d <= new Date((fin || debut) + 'T12:00:00Z') && jours.length < 260; d.setUTCDate(d.getUTCDate() + 1)) {
    const j = d.getUTCDay()
    if (j !== 0 && j !== 6) jours.push({ date: d.toISOString().slice(0, 10), debut: hd || '', fin: hf || '', pauses: '', // jamais supposés : à confirmer par le dirigeant
 ...(heuresJour ? { heures: Number(heuresJour) } : {}) })
  }
  return jours
}

/* ---------- Agenda Google : lien iCal PRIVÉ (Paramètres de l'agenda → « Adresse secrète au format iCal ») ---------- */
export async function synchroniserAgenda() {
  const url = E.AGENDA_ICS_URL
  if (!url || !/^https:\/\/calendar\.google\.com\//.test(url)) throw Object.assign(new Error('AGENDA_ICS_URL absent ou non Google : connecteur agenda non configuré.'), { code: 503 })
  const r = await fetch(url, { signal: AbortSignal.timeout(20000), redirect: 'error' })
  if (!r.ok) throw Object.assign(new Error('Agenda illisible.'), { code: 502 })
  const evts = lireIcs(await r.text())
  const horizon = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  const auj = new Date(Date.now() - 86400000).toISOString().slice(0, 10)
  for (const a of lister('agenda')) supprimer('agenda', a.id)
  let n = 0
  for (const e of evts.filter((x) => x.date >= auj && x.date <= horizon)) {
    enregistrer('agenda', { id: 'ics_' + Buffer.from(e.uid + e.date).toString('base64url').slice(0, 30), ...e })
    n++
  }
  tracer('synchro.agenda', { evenements: n })
  return { evenements: n }
}

export function lireIcs(texte) {
  const deplie = texte.replace(/\r?\n[ \t]/g, '')
  const evts = []
  for (const bloc of deplie.split('BEGIN:VEVENT').slice(1)) {
    const champ = (k) => (bloc.match(new RegExp(`^${k}(?:;[^:\\n]*)?:(.*)$`, 'm')) || [])[1]?.trim() || ''
    const dt = champ('DTSTART')
    const m = dt.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?(Z)?/)
    if (!m) continue
    let date = `${m[1]}-${m[2]}-${m[3]}`
    let heure = m[4] ? `${m[4]}:${m[5]}` : ''
    if (m[6] && m[4]) {
      // UTC → heure de La Réunion
      const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]))
      const loc = new Intl.DateTimeFormat('fr-FR', { timeZone: E.FUSEAU || 'Indian/Reunion', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(d)
      const p = Object.fromEntries(loc.map((x) => [x.type, x.value]))
      date = `${p.year}-${p.month}-${p.day}`
      heure = `${p.hour}:${p.minute}`
    }
    const desc = champ('DESCRIPTION').replace(/\\n/g, '\n').replace(/\\,/g, ',')
    evts.push({ uid: champ('UID'), date, heure, titre: champ('SUMMARY').replace(/\\,/g, ',').slice(0, 200), lieu: champ('LOCATION').replace(/\\,/g, ',').slice(0, 200), visio: (desc.match(/https:\/\/meet\.google\.com\/[a-z-]+/) || [])[0] || null })
  }
  return evts
}

/* ---------- Revolut Business (lecture seule) ----------
 * Revolut recommande désormais l'authentification par clé d'API pour les nouvelles intégrations
 * (developer.revolut.com). Créez une clé en LECTURE SEULE. À vérifier lors du branchement : en-tête exact et
 * nom des champs de la réponse (la correspondance est isolée dans versTransaction pour s'adapter sans risque).
 */
export async function transactionsRevolut(jours = 45) {
  if (!E.REVOLUT_API_KEY) throw Object.assign(new Error('REVOLUT_API_KEY absent : connecteur bancaire non configuré.'), { code: 503 })
  const depuis = new Date(Date.now() - jours * 86400000).toISOString()
  const r = await fetch(`${E.REVOLUT_API || 'https://b2b.revolut.com/api/1.0'}/transactions?from=${encodeURIComponent(depuis)}&count=500`, { headers: { Authorization: `Bearer ${E.REVOLUT_API_KEY}` }, signal: AbortSignal.timeout(20000) })
  if (!r.ok) throw Object.assign(new Error(`Banque illisible (HTTP ${r.status}).`), { code: 502 })
  return (await r.json()).map(versTransaction).filter((t) => t.etat === 'completed')
}
export const versTransaction = (t) => ({
  id: t.id,
  date: String(t.completed_at || t.created_at || '').slice(0, 10),
  etat: t.state,
  montant: (t.legs || []).reduce((s, l) => s + Number(l.amount || 0), 0),
  libelle: [t.reference, ...(t.legs || []).map((l) => l.description)].filter(Boolean).join(' — ').slice(0, 300),
})
