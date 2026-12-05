// CRM apprenants : une personne = une fiche, rattachée UNIQUEMENT aux formations où elle est inscrite.
// Kévin Goujon inscrit en « Formateur professionnel d'adultes » n'apparaît pas dans « Manager d'unité marchande »,
// sauf si tu l'y inscris toi-même. Si une fiche qui lui ressemble existe déjà, le logiciel te DEMANDE s'il s'agit
// de la même personne avant de rattacher (aucune fusion automatique).
import { enregistrer, lire, lister, modifier, nouvelId, tracer } from './entrepot.mjs'

export const normaliser = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9@.\s-]/g, ' ')
    .replace(/[-\s]+/g, ' ')
    .trim()

const cleNom = (nom) => normaliser(nom).split(' ').filter(Boolean).sort().join(' ')

/** Similarité de Jaro-Winkler (0 à 1). */
export function jaroWinkler(a, b) {
  if (a === b) return 1
  const m = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1)
  const fa = Array(a.length).fill(false)
  const fb = Array(b.length).fill(false)
  let c = 0
  for (let i = 0; i < a.length; i++)
    for (let j = Math.max(0, i - m); j < Math.min(b.length, i + m + 1); j++)
      if (!fb[j] && a[i] === b[j]) {
        fa[i] = fb[j] = true
        c++
        break
      }
  if (!c) return 0
  let t = 0
  for (let i = 0, k = 0; i < a.length; i++)
    if (fa[i]) {
      while (!fb[k]) k++
      if (a[i] !== b[k]) t++
      k++
    }
  const j = (c / a.length + c / b.length + (c - t / 2) / c) / 3
  let p = 0
  while (p < 4 && a[p] && a[p] === b[p]) p++
  return j + p * 0.1 * (1 - j)
}

/** Fiches existantes qui pourraient être la même personne, avec la raison. */
export function ressemblances({ nom, email, telephone, entreprise }) {
  const n = cleNom(nom)
  const e = normaliser(email)
  const tel = String(telephone || '').replace(/\D/g, '').slice(-9)
  return lister('personne', (p) => !p.fusionneeDans)
    .map((p) => {
      const raisons = []
      if (e && normaliser(p.email) === e) raisons.push('même adresse e-mail')
      if (tel.length === 9 && String(p.telephone || '').replace(/\D/g, '').slice(-9) === tel) raisons.push('même téléphone')
      const sim = jaroWinkler(n, cleNom(p.nom))
      if (sim >= 0.93) raisons.push(sim === 1 ? 'même nom' : `nom très proche (${Math.round(sim * 100)} %)`)
      if (raisons.length && entreprise && normaliser(p.entreprise) === normaliser(entreprise)) raisons.push('même entreprise')
      const certitude = raisons.includes('même adresse e-mail') || raisons.includes('même téléphone') ? 'forte' : raisons.length ? 'possible' : null
      return certitude ? { personne: { id: p.id, nom: p.nom, entreprise: p.entreprise, formations: formationsDe(p.id).map((f) => f.intitule) }, raisons, certitude } : null
    })
    .filter(Boolean)
}

export const formationsDe = (personneId) => lister('formation', (f) => (f.apprenants || []).includes(personneId))

/**
 * Inscrire un apprenant dans une formation.
 *  • sans `personneId` : si une ressemblance existe → { aConfirmer: [...] } et RIEN n'est créé ;
 *  • `personneId` fourni (tu as confirmé « c'est la même personne ») → rattachement de la fiche existante ;
 *  • `nouvelle: true` (tu as répondu « ce n'est pas la même personne ») → nouvelle fiche.
 */
export function inscrire(formationId, { personneId, nouvelle, ...infos }) {
  const f = lire('formation', formationId)
  if (!f) throw Object.assign(new Error('Formation introuvable.'), { code: 404 })
  let p
  if (personneId) {
    p = lire('personne', personneId)
    if (!p) throw Object.assign(new Error('Fiche introuvable.'), { code: 404 })
  } else {
    if (!nouvelle) {
      const r = ressemblances(infos)
      if (r.length) return { aConfirmer: r, message: 'Une fiche ressemble à cette personne. Est-ce la même ?' }
    }
    p = enregistrer('personne', {
      id: nouvelId('per_'),
      nom: infos.nom,
      email: infos.email || '',
      telephone: infos.telephone || '',
      entreprise: infos.entreprise || '',
      fonction: infos.fonction || '',
      rgpd: { finalite: 'Gestion administrative et pédagogique de la formation', base: 'Contrat / obligation légale (c. trav.)', conservation: 'Durée de la formation + 5 ans (preuves Qualiopi et financeurs) — à confirmer par le dirigeant' },
    })
  }
  if ((f.apprenants || []).includes(p.id)) return { personne: p, deja: true }
  modifier('formation', f.id, (x) => (x.apprenants = [...(x.apprenants || []), p.id]))
  tracer('formation.inscription', { formation: f.id, personne: p.id }, 'dirigeant')
  return { personne: p }
}

export function desinscrire(formationId, personneId) {
  modifier('formation', formationId, (x) => (x.apprenants = (x.apprenants || []).filter((id) => id !== personneId)))
  tracer('formation.desinscription', { formation: formationId, personne: personneId }, 'dirigeant')
}

/** Doublons déjà présents dans la base (à faire trancher par le dirigeant, jamais fusionnés seuls). */
export function doublonsExistants() {
  const ps = lister('personne', (p) => !p.fusionneeDans)
  const paires = []
  for (let i = 0; i < ps.length; i++)
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i]
      const b = ps[j]
      const memeMail = a.email && normaliser(a.email) === normaliser(b.email)
      const sim = jaroWinkler(cleNom(a.nom), cleNom(b.nom))
      if (memeMail || sim >= 0.95) paires.push({ a: { id: a.id, nom: a.nom, entreprise: a.entreprise }, b: { id: b.id, nom: b.nom, entreprise: b.entreprise }, raison: memeMail ? 'même e-mail' : `noms proches (${Math.round(sim * 100)} %)` })
    }
  return paires
}

/** Fusion décidée par le dirigeant : b est fondu dans a, les inscriptions suivent. */
export function fusionner(aId, bId) {
  const a = lire('personne', aId)
  const b = lire('personne', bId)
  if (!a || !b || aId === bId) throw Object.assign(new Error('Fiches invalides.'), { code: 400 })
  for (const f of formationsDe(bId)) modifier('formation', f.id, (x) => (x.apprenants = [...new Set(x.apprenants.map((id) => (id === bId ? aId : id)))]))
  modifier('personne', aId, (x) => {
    for (const k of ['email', 'telephone', 'entreprise', 'fonction']) x[k] ||= b[k]
  })
  enregistrer('personne', { ...b, fusionneeDans: aId, nom: b.nom + ' (fusionnée)', email: '', telephone: '' })
  tracer('crm.fusion', { garde: aId, fondue: bId }, 'dirigeant')
  return lire('personne', aId)
}
