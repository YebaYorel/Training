// Veille réglementaire et métiers automatique — PROPOSE, ne modifie JAMAIS rien seule.
// Indicateurs (RNQ, décret n° 2026-728) : 23 = veille légale et réglementaire ; 24 = compétences, métiers, emplois ;
// 25 = innovations pédagogiques et technologiques. (La veille « réglementaire » relève du 23, pas du 24.)
//
// Fonctionnement :
//   • toutes les 24 h (et sur clic), lecture des sources officielles (flux RSS/Atom) + Légifrance (API PISTE, si
//     des identifiants sont fournis) ;
//   • tri par mots-clés pondérés → catégorie (légale / métiers / pédagogique / technologique / handicap), indicateur,
//     documents YEBA probablement concernés (ex. CGV, règlement intérieur, DOC-25) ;
//   • chaque nouveauté devient une PROPOSITION « à examiner » : le dirigeant l'ACCEPTE (→ fiche au registre de
//     veille, avec impact et action, et éventuellement une action d'amélioration) ou l'ÉCARTE (motif). Les deux
//     sont tracées : une veille écartée est aussi une preuve que la veille est faite.
// Sécurité : HTTPS seulement, liste blanche d'hôtes (anti-SSRF), 1 Mo max par flux, 15 s max, aucun script exécuté.
// RGPD : aucune donnée personnelle (flux publics).
import { createHash } from 'node:crypto'
import { enregistrer, lire, lister, modifier, nouvelId, reglage, regler, tracer } from './entrepot.mjs'
import { ajouter } from './qualite.mjs'
import { texte } from './securite.mjs'

const E = process.env
const sha = (x) => createHash('sha256').update(x).digest('hex')
const HOTES = [/(^|\.)gouv\.fr$/, /(^|\.)francecompetences\.fr$/, /(^|\.)legifrance\.gouv\.fr$/, /(^|\.)piste\.gouv\.fr$/, /(^|\.)cnil\.fr$/, /(^|\.)europa\.eu$/, /(^|\.)centre-inffo\.fr$/, /(^|\.)agefiph\.fr$/, /(^|\.)regionreunion\.com$/, /(^|\.)caissedesdepots\.fr$/, /(^|\.)moncompteformation\.gouv\.fr$/]
// Sources vérifiées le 06/12/2026 depuis le serveur (réponse 200, flux RSS valide). Les autres s'ajoutent dans Réglages.
export const SOURCES_DEFAUT = [
  { nom: 'Ministère du Travail', url: 'https://travail-emploi.gouv.fr/rss.xml' },
  { nom: 'France compétences', url: 'https://www.francecompetences.fr/feed/' },
]
export const sources = () => reglage('sourcesVeille', SOURCES_DEFAUT)
export function definirSources(liste) {
  const demandees = [].concat(liste || []).slice(0, 20).map((s) => ({ nom: texte(s.nom, 80), url: String(s.url || '') }))
  const refusees = demandees.filter((s) => {
    try {
      const u = new URL(s.url)
      return !(u.protocol === 'https:' && HOTES.some((re) => re.test(u.hostname)))
    } catch {
      return true
    }
  })
  // Refus explicite plutôt que filtrage silencieux : le dirigeant doit savoir qu'une source n'est pas lue
  if (refusees.length) throw Object.assign(new Error(`Source(s) refusée(s) — sites publics officiels en HTTPS seulement (gouv.fr, France compétences, CNIL, Europa, Centre Inffo, Agefiph, Région Réunion…) : ${refusees.map((s) => s.url).join(', ')}`), { code: 400 })
  const ok = demandees
  regler('sourcesVeille', ok)
  tracer('veille.sources', { n: ok.length }, 'dirigeant')
  return ok
}

/* ---------- Pertinence ---------- */
const REGLES = [
  { re: /qualiopi|r[ée]f[ée]rentiel national qualit|certification qualit|organisme certificateur/i, poids: 5, categorie: 'legale', docs: ['DOC-32', 'DOC-25'] },
  { re: /formation professionnelle|organisme[s]? de formation|prestataire[s]? de formation|L\.?\s?63\d\d|D\.?\s?63\d\d|R\.?\s?63\d\d/i, poids: 4, categorie: 'legale', docs: ['CGV', 'Règlement intérieur'] },
  { re: /compte personnel de formation|\bCPF\b|mon compte formation|reste [àa] charge/i, poids: 4, categorie: 'legale', docs: ['CGV', 'Contrat particulier'] },
  { re: /\bOPCO\b|plan de d[ée]veloppement des comp[ée]tences|prise en charge|niveaux? de prise en charge|\bNPEC\b/i, poids: 4, categorie: 'legale', docs: ['Convention', 'Tarifs'] },
  { re: /apprentissage|alternance|contrat de professionnalisation|\bCFA\b|aide [àa] l.embauche/i, poids: 3, categorie: 'legale', docs: ['DOC-31'] },
  { re: /\bBPF\b|bilan p[ée]dagogique et financier|d[ée]claration d.activit[ée]|num[ée]ro de d[ée]claration/i, poids: 4, categorie: 'legale', docs: ['Administratif'] },
  { re: /facturation [ée]lectronique|facture [ée]lectronique|plateforme agr[ée][ée]e|Chorus/i, poids: 3, categorie: 'legale', docs: ['Facturation'] },
  { re: /RNCP|r[ée]pertoire sp[ée]cifique|titre[s]? professionnel|certification professionnelle|France comp[ée]tences/i, poids: 3, categorie: 'metiers', docs: ['Catalogue'] },
  { re: /handicap|accessibilit[ée]|am[ée]nagement des [ée]preuves|Agefiph|RQTH/i, poids: 3, categorie: 'handicap', docs: ['DOC-28', 'Livret d’accueil'] },
  { re: /RGPD|donn[ée]es personnelles|CNIL|cybers[ée]curit[ée]/i, poids: 3, categorie: 'legale', docs: ['DOC-16'] },
  { re: /intelligence artificielle|\bIA\b|r[èe]glement (europ[ée]en )?sur l.IA|AI Act|IA Act/i, poids: 3, categorie: 'technologique', docs: ['DOC-11 (charte IA)'] },
  { re: /m[ée]tiers? en tension|comp[ée]tences|emploi|recrutement|transition (num[ée]rique|[ée]cologique)/i, poids: 1, categorie: 'metiers', docs: [] },
  { re: /p[ée]dagogi|e-learning|distanciel|formation [àa] distance|neuro/i, poids: 2, categorie: 'pedagogique', docs: [] },
  { re: /La R[ée]union|outre-mer|\bDROM\b|\bDOM\b/i, poids: 2, categorie: null, docs: [] },
]
const INDICATEUR = { legale: 23, metiers: 24, pedagogique: 25, technologique: 25, handicap: 26 }
export function classer(titre, resume = '') {
  const t = `${titre} ${resume}`
  let score = 0
  const parCat = {}
  const docs = new Set()
  for (const r of REGLES) {
    if (!r.re.test(t)) continue
    score += r.poids
    if (r.categorie) parCat[r.categorie] = (parCat[r.categorie] || 0) + r.poids
    for (const d of r.docs) docs.add(d)
  }
  const categorie = Object.entries(parCat).sort((a, b) => b[1] - a[1])[0]?.[0] || 'metiers'
  return { score, categorie, indicateur: INDICATEUR[categorie], documents: [...docs] }
}

/* ---------- Lecture des flux (RSS 2.0 et Atom, sans dépendance) ---------- */
const entites = (s) => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
const balise = (bloc, nom) => entites((new RegExp(`<${nom}[^>]*>([\\s\\S]*?)</${nom}>`, 'i').exec(bloc) || [])[1])
export function lireFlux(xml) {
  const items = []
  for (const m of String(xml).matchAll(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi)) {
    const b = m[0]
    const lien = balise(b, 'link') || (/<link[^>]*href="([^"]+)"/i.exec(b) || [])[1] || ''
    const date = balise(b, 'pubDate') || balise(b, 'updated') || balise(b, 'published') || balise(b, 'dc:date')
    const d = Date.parse(date)
    items.push({ titre: balise(b, 'title').slice(0, 300), lien: /^https:\/\//.test(lien) ? lien.slice(0, 500) : '', resume: (balise(b, 'description') || balise(b, 'summary')).slice(0, 800), date: Number.isNaN(d) ? null : new Date(d).toISOString().slice(0, 10) })
  }
  return items.filter((x) => x.titre)
}

async function telecharger(url) {
  const u = new URL(url)
  if (u.protocol !== 'https:' || !HOTES.some((re) => re.test(u.hostname))) throw new Error('Source hors liste blanche.')
  const r = await fetch(u, { headers: { Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' }, redirect: 'error', signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  const buf = Buffer.from(await r.arrayBuffer())
  if (buf.length > 1024 * 1024) throw new Error('Flux trop volumineux.')
  return buf.toString('utf8')
}

/* ---------- Légifrance (API officielle via PISTE) : seulement si PISTE_CLIENT_ID et PISTE_CLIENT_SECRET ----------
   Compte gratuit sur piste.gouv.fr, application avec l'API « Légifrance » (CGU acceptées). NON testé faute
   d'identifiants : vérifier au premier lancement (bouton « Lancer la veille »), l'erreur éventuelle s'affiche. */
async function legifrance() {
  if (!E.PISTE_CLIENT_ID || !E.PISTE_CLIENT_SECRET) return { items: [], note: 'Légifrance : non branché (identifiants PISTE absents).' }
  const t = await fetch('https://oauth.piste.gouv.fr/api/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'client_credentials', client_id: E.PISTE_CLIENT_ID, client_secret: E.PISTE_CLIENT_SECRET, scope: 'openid' }), signal: AbortSignal.timeout(15000) })
  if (!t.ok) throw new Error(`PISTE : authentification refusée (HTTP ${t.status}).`)
  const { access_token: jeton } = await t.json()
  const items = []
  for (const mots of ['formation professionnelle', 'Qualiopi', 'compte personnel de formation', 'apprentissage']) {
    const r = await fetch('https://api.piste.gouv.fr/dila/legifrance/lf-engine-app/search', {
      method: 'POST',
      headers: { Authorization: `Bearer ${jeton}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ fond: 'JORF', recherche: { champs: [{ typeChamp: 'TITLE', criteres: [{ typeRecherche: 'TOUS_LES_MOTS_DANS_UN_CHAMP', valeur: mots, operateur: 'ET' }], operateur: 'ET' }], pageNumber: 1, pageSize: 10, sort: 'PUBLICATION_DATE_DESC', typePagination: 'DEFAUT', operateur: 'ET' } }),
      signal: AbortSignal.timeout(20000),
    })
    if (!r.ok) throw new Error(`Légifrance : recherche refusée (HTTP ${r.status}).`)
    const j = await r.json()
    for (const x of j.results || []) {
      const titre = entites((x.titles || [])[0]?.title || x.title || '')
      const id = (x.titles || [])[0]?.id || x.id || ''
      if (titre) items.push({ titre: titre.slice(0, 300), lien: /^JORFTEXT\d+$/.test(id) ? `https://www.legifrance.gouv.fr/jorf/id/${id}` : '', resume: '', date: (x.datePublication || x.date || '').slice(0, 10) || null, source: 'Légifrance (JORF)' })
    }
  }
  return { items }
}

/* ---------- Collecte ---------- */
export async function collecter({ seuil = 3 } = {}) {
  const bilan = { lues: 0, nouvelles: 0, erreurs: [], date: new Date().toISOString() }
  const vues = new Set(lister('propositionVeille').map((p) => p.cle))
  const lots = []
  for (const s of sources()) {
    try {
      lots.push(...lireFlux(await telecharger(s.url)).map((x) => ({ ...x, source: s.nom })))
    } catch (e) {
      bilan.erreurs.push(`${s.nom} : ${e.message}`)
    }
  }
  try {
    const l = await legifrance()
    lots.push(...l.items)
    if (l.note) bilan.note = l.note
  } catch (e) {
    bilan.erreurs.push(e.message)
  }
  for (const x of lots) {
    bilan.lues++
    const cle = sha(x.lien || x.titre).slice(0, 24)
    if (vues.has(cle)) continue
    vues.add(cle)
    const c = classer(x.titre, x.resume)
    if (c.score < seuil) continue
    enregistrer('propositionVeille', { id: nouvelId('pve_'), cle, ...x, ...c, statut: 'a_examiner', trouvee: bilan.date })
    bilan.nouvelles++
  }
  regler('derniereVeille', bilan)
  tracer('veille.collecte', { lues: bilan.lues, nouvelles: bilan.nouvelles, erreurs: bilan.erreurs.length })
  if (bilan.nouvelles) tracer('veille.propositions', { n: bilan.nouvelles })
  return bilan
}

export const propositions = (statut = 'a_examiner') => lister('propositionVeille', (p) => !statut || p.statut === statut).sort((a, b) => b.score - a.score || String(b.date).localeCompare(String(a.date)))

/** Le dirigeant accepte : fiche de veille (impact, action) ; option : action d'amélioration. Rien d'autre ne change. */
export function accepter(id, { impact, action, categorie, amelioration = false, echeance } = {}) {
  const p = lire('propositionVeille', id)
  if (!p || p.statut !== 'a_examiner') throw Object.assign(new Error('Proposition introuvable ou déjà examinée.'), { code: 409 })
  const fiche = ajouter('veille', { categorie: categorie || (p.categorie === 'handicap' ? 'handicap' : p.categorie), titre: p.titre, source: p.lien || p.source, resume: `${p.source}${p.date ? ` — ${p.date}` : ''}${p.resume ? ` — ${p.resume}` : ''}`, impact: texte(impact, 1000) || 'À analyser', action: texte(action, 1000) || (p.documents.length ? `Vérifier : ${p.documents.join(', ')}` : '') })
  let am = null
  if (amelioration) am = ajouter('amelioration', { source: 'veille', sourceRef: fiche.id, constat: `Veille : ${p.titre}`.slice(0, 1500), action: texte(action, 1500) || 'Mettre à jour les documents concernés', echeance })
  modifier('propositionVeille', id, (x) => Object.assign(x, { statut: 'acceptee', fiche: fiche.id, amelioration: am?.id || null, examinee: new Date().toISOString() }))
  tracer('veille.acceptee', { proposition: id, fiche: fiche.id, indicateur: p.indicateur }, 'dirigeant')
  return { fiche, amelioration: am }
}
export function ecarter(id, motif) {
  const p = lire('propositionVeille', id)
  if (!p || p.statut !== 'a_examiner') throw Object.assign(new Error('Proposition introuvable ou déjà examinée.'), { code: 409 })
  modifier('propositionVeille', id, (x) => Object.assign(x, { statut: 'ecartee', motif: texte(motif, 300) || 'Sans impact pour YEBA', examinee: new Date().toISOString() }))
  tracer('veille.ecartee', { proposition: id }, 'dirigeant')
  return { ok: true }
}
