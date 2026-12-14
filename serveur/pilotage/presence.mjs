// Émargement électronique par le stagiaire, depuis son espace personnel (lien signé), par demi-journée.
// Complète la photo de la feuille papier (toujours possible) : la demi-journée est « couverte » si une photo existe
// OU si tous les stagiaires inscrits ont émargé.
// Garde-fous : seulement le jour même, une seule fois par demi-journée, dans la plage horaire SAISIE PAR LE DIRIGEANT
// (jamais supposée : si les horaires du jour ne sont pas renseignés, l'émargement électronique est refusé).
// À vérifier avec chaque financeur : la plupart des OPCO acceptent l'émargement électronique horodaté et nominatif ;
// pour le CPF (Caisse des dépôts) et France Travail, suivre leurs conditions générales du moment.
// RGPD : nom, date, heure, empreinte réseau tronquée, tracé facultatif ; base légale : obligation de preuve de
// réalisation envers le financeur (art. 6.1.c / 6.1.b).
import { createHash } from 'node:crypto'
import { enregistrer, lire, lister, modifier, nouvelId, tracer } from './entrepot.mjs'
import { aujourdhui } from './qualiopi.mjs'

const sha = (x) => createHash('sha256').update(x).digest('hex')
const min = (hhmm) => (/^\d{2}:\d{2}$/.test(hhmm || '') ? Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3)) : null)
export const heureLocale = (fuseau = process.env.FUSEAU || 'Indian/Reunion') => new Intl.DateTimeFormat('fr-FR', { timeZone: fuseau, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date())

/** Demi-journées ouvertes à l'émargement pour ce jour (selon les horaires saisis). */
export function demis(f, date) {
  const j = (f.jours || []).find((x) => x.date === date && !x.absente)
  if (!j || min(j.debut) === null || min(j.fin) === null) return []
  const d = min(j.debut)
  const fn = min(j.fin)
  // Coupure matin / après-midi : la plus longue pause saisie par le dirigeant (≥ 45 min), sinon 13 h (repère civil).
  const pauses = String(j.pauses || '').split(',').map((x) => x.split('-').map(min)).filter(([a, b]) => a !== null && b !== null && b > a)
  const longue = pauses.sort((x, y) => y[1] - y[0] - (x[1] - x[0]))[0]
  const [coupe, reprise] = longue && longue[1] - longue[0] >= 45 ? longue : [13 * 60, 13 * 60]
  const out = []
  if (d < coupe) out.push({ demi: 'matin', de: d - 30, a: Math.min(fn, coupe) + 90 })
  if (fn > reprise) out.push({ demi: 'apres-midi', de: Math.max(d, reprise) - 30, a: fn + 60 })
  return out
}

export const signesDe = (formationId, date, demi) => lister('emargementE', (e) => e.formation === formationId && e.date === date && e.demi === demi, { test: true })

/** Ce que voit le stagiaire : la ou les demi-journées du jour et s'il a déjà signé. */
export function etatDuJour(f, personneId, date = aujourdhui(), heure = heureLocale()) {
  const m = min(heure)
  // Session de l'espace Test : ouverte toute la journée, pour pouvoir essayer à n'importe quelle heure.
  return demis(f, date).map((x) => ({ demi: x.demi, ouvert: f.test === true || (m >= x.de && m <= x.a), signe: signesDe(f.id, date, x.demi).some((e) => e.personne === personneId) }))
}

export function emarger(f, personne, { demi, present, trace }, { ip = '', date = aujourdhui(), heure = heureLocale() } = {}) {
  if (!(f.apprenants || []).includes(personne.id)) throw Object.assign(new Error('Vous n’êtes pas inscrit(e) à cette formation.'), { code: 403 })
  const creneau = demis(f, date).find((x) => x.demi === demi)
  if (!creneau) throw Object.assign(new Error('Pas d’émargement électronique pour ce créneau aujourd’hui (horaires non renseignés ou pas de formation) : signez la feuille papier.'), { code: 409 })
  const m = min(heure)
  if (f.test !== true && (m < creneau.de || m > creneau.a)) throw Object.assign(new Error('L’émargement de cette demi-journée n’est pas ouvert à cette heure-ci.'), { code: 409 })
  if (present !== true) throw Object.assign(new Error('Cochez « je certifie être présent(e) ».'), { code: 400 })
  if (signesDe(f.id, date, demi).some((e) => e.personne === personne.id)) throw Object.assign(new Error('Vous avez déjà émargé pour cette demi-journée.'), { code: 409 })
  const t = /^data:image\/png;base64,[A-Za-z0-9+/=]{100,200000}$/.test(String(trace || '')) ? trace : null
  const e = enregistrer('emargementE', { id: nouvelId('eme_'), ...(f.test === true ? { test: true } : {}), formation: f.id, personne: personne.id, nom: personne.nom, date, demi, heure, trace: t, ip: sha('ip:' + ip).slice(0, 16) })
  const attendus = (f.apprenants || []).length
  const signes = signesDe(f.id, date, demi).length
  tracer('emargement.signe', { formation: f.id, personne: personne.id, date, demi, heure, signes, attendus }, 'apprenant')
  if (toutCouvert(lire('formation', f.id))) modifier('formation', f.id, (x) => ((x.pieces ||= {}).emargement = { fait: true, date: aujourdhui(), note: 'Toutes les demi-journées sont émargées (papier ou électronique)' }))
  return { ...e, signes, attendus }
}

/** Une journée est couverte par une photo de feuille, ou si chaque demi-journée est signée par tous les inscrits. */
export function jourCouvert(f, date) {
  if (lister('fichier', (x) => x.formation === f.id && x.categorie === 'emargement' && x.date === date).length) return true
  const ds = demis(f, date)
  const n = (f.apprenants || []).length
  return ds.length > 0 && n > 0 && ds.every((d) => signesDe(f.id, date, d.demi).length >= n)
}
export const toutCouvert = (f) => !!f && (f.jours || []).filter((j) => !j.absente).length > 0 && (f.jours || []).filter((j) => !j.absente).every((j) => jourCouvert(f, j.date))

/** Feuille d'émargement d'un jour (HTML imprimable, preuve pour le financeur). */
export function feuille(f, date, esc) {
  const pers = (f.apprenants || []).map((id) => lire('personne', id)).filter(Boolean)
  const ds = demis(f, date)
  const cellule = (p, d) => {
    const e = signesDe(f.id, date, d.demi).find((x) => x.personne === p.id)
    return e ? `Signé à ${esc(e.heure)}${e.trace ? `<br><img alt="Signature de ${esc(p.nom)}" src="${e.trace}" style="max-height:40px">` : ''}` : '<span style="color:#9b1c1c">Absent(e) ou non signé</span>'
  }
  return `<h1>Feuille d’émargement — ${esc(date)}</h1><p>${esc(f.intitule)}</p>
<table><thead><tr><th scope="col">Stagiaire</th>${ds.map((d) => `<th scope="col">${d.demi === 'matin' ? 'Matin' : 'Après-midi'}</th>`).join('')}</tr></thead>
<tbody>${pers.map((p) => `<tr><th scope="row">${esc(p.nom)}</th>${ds.map((d) => `<td>${cellule(p, d)}</td>`).join('')}</tr>`).join('')}</tbody></table>
<p>Émargement électronique horodaté (heure de La Réunion), depuis le lien personnel de chaque stagiaire ; chaque signature est inscrite au journal de preuves chaîné.</p>`
}
