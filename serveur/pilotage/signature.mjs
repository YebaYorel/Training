// Signature électronique des conventions et contrats, sans prestataire extérieur.
// Niveau : signature électronique « simple » au sens du règlement eIDAS (UE n° 910/2014, art. 3 et 25) :
// elle a valeur juridique et ne peut être écartée au seul motif qu'elle est électronique ; en cas de contestation,
// c'est la qualité des preuves qui compte (code civil, art. 1366 et 1367). D'où :
//   • le document est FIGÉ au moment où tu le fais signer (copie HTML + empreinte SHA-256) ;
//   • l'organisme signe le premier, depuis ta session authentifiée à deux facteurs ;
//   • le signataire reçoit un lien personnel signé (HMAC), valable 30 jours, envoyé seulement après ton accord ;
//   • il lit le document, coche « j'ai lu », recopie son nom (comparé au nom attendu), peut tracer sa signature ;
//   • la preuve (date, empreinte, IP et navigateur hachés) entre dans le journal chaîné du Pilotage.
// Pour une signature « avancée » (Yousign, société française, ou Docusign), il faudra un compte et un PDF : voir README.
// RGPD : IP et navigateur ne sont conservés que sous forme d'empreinte tronquée (minimisation) ; base : exécution du contrat.
import { createHash } from 'node:crypto'
import { enregistrer, lire, lister, modifier, nouvelId, tracer } from './entrepot.mjs'
import { normaliser, jaroWinkler } from './crm.mjs'
import { DOCUMENTS, finRetractation, manques, organisme, produire } from './session-docs.mjs'
import { aujourdhui } from './qualiopi.mjs'
import { disponible as parapheDisponible, imagesHtml } from './paraphe.mjs'

const empreinte = (x) => createHash('sha256').update(x).digest('hex')
const JOURS = 30

/** Crée la demande de signature (l'organisme signe d'abord). Refusée si le document est incomplet. */
export function demander(f, { document, personne = null, signataire, paraphe = false }) {
  if (!DOCUMENTS[document]?.signable) throw Object.assign(new Error('Seules la convention et le contrat se signent ici.'), { code: 400 })
  const m = manques(document, f, personne)
  if (m.length) throw Object.assign(new Error('Document incomplet : ' + m.join(' ; ')), { code: 409, manques: m })
  if (!signataire?.nom) throw Object.assign(new Error('Nom du signataire requis.'), { code: 400 })
  const deja = lister('signature', (s) => s.formation === f.id && s.document === document && (s.personne || null) === (personne?.id || null) && s.statut === 'a_signer')
  for (const s of deja) modifier('signature', s.id, (x) => Object.assign(x, { statut: 'remplacee' }))
  const o = organisme()
  const organismeSigne = { nom: o.representant, date: new Date().toISOString(), mode: 'session dirigeant + 2FA' }
  // Signature manuscrite et tampon : seulement si le dirigeant le demande (option proposée, jamais imposée).
  if (paraphe) {
    if (!parapheDisponible()) throw Object.assign(new Error('Déposez d’abord votre signature et/ou votre tampon dans Réglages.'), { code: 409 })
    organismeSigne.images = imagesHtml()
  }
  const contenu = produire(document, f, personne, { signature: { organisme: organismeSigne } })
  const s = enregistrer('signature', {
    id: nouvelId('sig_'),
    formation: f.id,
    document,
    personne: personne?.id || null,
    titre: `${DOCUMENTS[document].titre} — ${f.intitule}`,
    signataire: { nom: signataire.nom, email: signataire.email || '' },
    organisme: organismeSigne,
    html: contenu,
    empreinte: empreinte(contenu),
    statut: 'a_signer',
    expire: Date.now() + JOURS * 86400000,
  })
  tracer('signature.demandee', { signature: s.id, formation: f.id, document, empreinte: s.empreinte }, 'dirigeant')
  return s
}
export const DUREE_LIEN = JOURS

/** Ce que voit le signataire (jamais l'e-mail ni la preuve des autres). */
export function vuePublique(s) {
  const f = lire('formation', s.formation)
  return {
    titre: s.titre,
    statut: s.statut === 'a_signer' && s.expire < Date.now() ? 'expiree' : s.statut,
    signataire: s.signataire.nom,
    document: s.document,
    marque: !(f?.marqueBlanche || f?.type === 'sous-traitance'),
    empreinte: s.empreinte,
    signeLe: s.signe?.date || null,
    retractation: s.document === 'contrat' ? 'Vous disposez de 10 jours après la signature pour vous rétracter par lettre recommandée avec avis de réception (art. L.6353-5 du code du travail).' : null,
  }
}

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
function traceValide(t) {
  if (!t) return null
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]{100,200000})$/.exec(String(t))
  if (!m) return null
  const b = Buffer.from(m[1], 'base64')
  return b.subarray(0, 8).equals(PNG) && b.length < 150000 ? 'data:image/png;base64,' + b.toString('base64') : null
}

/** Signature par le signataire. Le nom saisi doit correspondre au nom attendu (tolère accents et casse). */
export function signer(s, { nom, lu, accepte, trace }, { ip = '', navigateur = '' } = {}) {
  if (s.statut !== 'a_signer') throw Object.assign(new Error(s.statut === 'signee' ? 'Ce document est déjà signé.' : 'Ce lien de signature n’est plus valable.'), { code: 409 })
  if (s.expire < Date.now()) throw Object.assign(new Error('Ce lien a expiré : demandez-en un nouveau.'), { code: 410 })
  if (lu !== true || accepte !== true) throw Object.assign(new Error('Cochez « j’ai lu le document » et « j’accepte de le signer ».'), { code: 400 })
  const saisi = String(nom || '').trim().slice(0, 120)
  const a = normaliser(saisi)
  const b = normaliser(s.signataire.nom)
  if (!a || (a !== b && jaroWinkler(a, b) < 0.93)) throw Object.assign(new Error('Le nom saisi ne correspond pas au signataire prévu.'), { code: 400 })
  const date = new Date().toISOString()
  const signe = { nom: saisi, date, trace: traceValide(trace), ip: empreinte('ip:' + ip).slice(0, 16), navigateur: empreinte('ua:' + navigateur).slice(0, 16), empreinteDocument: s.empreinte }
  const res = modifier('signature', s.id, (x) => Object.assign(x, { statut: 'signee', signe, ...(x.document === 'contrat' ? { retractationJusquau: finRetractation(date) } : {}) }))
  const piece = DOCUMENTS[s.document].piece
  modifier('formation', s.formation, (f) => {
    f.pieces ||= {}
    f.pieces[piece] = { fait: true, date: aujourdhui(), note: `Signé électroniquement par ${saisi} (${s.id})` }
  })
  tracer('signature.signee', { signature: s.id, formation: s.formation, document: s.document, empreinte: s.empreinte, ip: signe.ip }, 'signataire')
  return res
}

/** Document signé : copie figée + annexe de preuve. */
export function documentSigne(s) {
  const preuve = `<section class="signature" style="page-break-before:always" aria-label="Preuve de signature"><h2>Preuve de signature électronique</h2>
<p>Référence : ${s.id}<br>Empreinte SHA-256 du document signé : <code style="word-break:break-all">${s.empreinte}</code><br>
Organisme : signé par ${esc(s.organisme?.nom)} le ${esc(new Date(s.organisme?.date).toLocaleString('fr-FR', { timeZone: 'Indian/Reunion' }))} (${esc(s.organisme?.mode)}).<br>
${s.signe ? `Signataire : ${esc(s.signe.nom)} le ${esc(new Date(s.signe.date).toLocaleString('fr-FR', { timeZone: 'Indian/Reunion' }))} (heure de La Réunion) ; lecture et acceptation cochées ; empreinte réseau ${esc(s.signe.ip)} ; empreinte navigateur ${esc(s.signe.navigateur)}.${s.signe.trace ? `<br><img alt="Signature tracée par ${esc(s.signe.nom)}" src="${s.signe.trace}" style="max-height:90px">` : ''}` : 'En attente de la signature du signataire.'}
${s.retractationJusquau ? `<br>Délai de rétractation : jusqu’au ${esc(s.retractationJusquau)} inclus.` : ''}</p>
<p>Signature électronique simple (règlement eIDAS, art. 25 ; code civil, art. 1366-1367). Preuve inscrite au journal chaîné du Pilotage.</p></section>`
  const visible = s.signe ? s.html.replace('<br>Date, signature (et cachet pour une entreprise) :<br><br><br>', `<br>Signé électroniquement par <b>${esc(s.signe.nom)}</b> : voir la preuve de signature.`) : s.html
  return visible.replace('</main>', preuve + '</main>')
}
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
