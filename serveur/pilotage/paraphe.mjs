// Signature manuscrite et tampon du dirigeant, apposés sur les documents qu'il CHOISIT (jamais automatiquement).
//   • Les deux images (PNG ou JPEG, 300 Ko max.) sont déposées une fois dans Réglages et restent sur le serveur (UE).
//   • HTML (convention, attestation, certificat…) : bloc « Pour l'organisme » avec signature + tampon.
//   • PDF (DOC-14, DOC-25… ou tout PDF) : signature + tampon + mention datée sur la dernière page (pdf-lib),
//     empreintes SHA-256 de l'original et du résultat inscrites au journal chaîné (preuve d'intégrité).
// Valeur juridique : image de signature = signature électronique « simple » (eIDAS art. 25) ; elle engage
// l'organisme parce qu'elle n'est apposée que depuis la session du dirigeant (mot de passe + 2FA) et tracée.
// Sécurité : quiconque obtient ces images pourrait les copier → ne jamais les mettre dans Airtable ni dans Git.
import { createHash } from 'node:crypto'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { reglage, regler, tracer } from './entrepot.mjs'
import { organisme } from './session-docs.mjs'

const sha = (b) => createHash('sha256').update(b).digest('hex')
const KINDS = ['signature', 'tampon']

function typeImage(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  return null
}

/** Dépôt (ou remplacement) de l'image de signature ou du tampon. */
export function deposer(sorte, octets) {
  if (!KINDS.includes(sorte)) throw Object.assign(new Error('Image attendue : « signature » ou « tampon ».'), { code: 400 })
  const type = typeImage(octets)
  if (!type) throw Object.assign(new Error('Formats acceptés : PNG (fond transparent conseillé) ou JPEG.'), { code: 415 })
  if (octets.length > 300 * 1024) throw Object.assign(new Error('Image trop lourde (300 Ko maximum).'), { code: 413 })
  const p = reglage('paraphe', {})
  p[sorte] = { type, donnees: octets.toString('base64'), empreinte: sha(octets).slice(0, 16), date: new Date().toISOString() }
  regler('paraphe', p)
  tracer('paraphe.depose', { sorte, empreinte: p[sorte].empreinte }, 'dirigeant')
  return etat()
}
export function retirer(sorte) {
  const p = reglage('paraphe', {})
  delete p[sorte]
  regler('paraphe', p)
  tracer('paraphe.retire', { sorte }, 'dirigeant')
  return etat()
}
/** Ce que voit l'interface : présence et date, jamais l'image elle-même dans les listes. */
export const etat = () => Object.fromEntries(KINDS.map((k) => [k, reglage('paraphe', {})[k] ? { date: reglage('paraphe', {})[k].date, empreinte: reglage('paraphe', {})[k].empreinte } : null]))
export const disponible = () => KINDS.some((k) => reglage('paraphe', {})[k])
export function apercu(sorte) {
  const i = reglage('paraphe', {})[sorte]
  return i ? { type: i.type, octets: Buffer.from(i.donnees, 'base64') } : null
}

/** Images HTML (data:) pour le bloc « Pour l'organisme ». Vide si rien n'est déposé. */
export function imagesHtml() {
  const p = reglage('paraphe', {})
  const o = organisme()
  return KINDS.filter((k) => p[k]).map((k) => `<img alt="${k === 'tampon' ? `Tampon de ${esc(o.nom)}` : `Signature de ${esc(o.representant)}`}" src="data:${p[k].type};base64,${p[k].donnees}" style="max-height:${k === 'tampon' ? 110 : 80}px;max-width:220px;margin:6px 12px 0 0;vertical-align:middle">`).join('')
}

/** Appose signature + tampon sur un document HTML choisi (attestation, certificat, convocation…). */
export function apposerHtml(html, { titre = 'document' } = {}) {
  if (!disponible()) throw Object.assign(new Error('Déposez d’abord votre signature et/ou votre tampon dans Réglages.'), { code: 409 })
  const o = organisme()
  const date = new Date().toLocaleString('fr-FR', { timeZone: 'Indian/Reunion' })
  const bloc = `<section class="signature" aria-label="Signature de l’organisme"><p><b>Pour ${esc(o.nom)}</b>, ${esc(o.representant || '')}${o.qualite ? `, ${esc(o.qualite)}` : ''} — signé le ${esc(date)} (heure de La Réunion).</p><p>${imagesHtml()}</p></section>`
  tracer('paraphe.appose', { support: 'html', titre: String(titre).slice(0, 160), empreinte: sha(html).slice(0, 16) }, 'dirigeant')
  return html.includes('</main>') ? html.replace('</main>', bloc + '</main>') : html + bloc
}

/** Appose signature + tampon + mention sur la dernière page d'un PDF. Renvoie le PDF signé et les empreintes. */
export async function apposerPdf(octets, { titre = 'document', page = 'derniere' } = {}) {
  if (!disponible()) throw Object.assign(new Error('Déposez d’abord votre signature et/ou votre tampon dans Réglages.'), { code: 409 })
  if (octets.toString('latin1', 0, 4) !== '%PDF') throw Object.assign(new Error('PDF attendu.'), { code: 415 })
  let pdf
  try {
    pdf = await PDFDocument.load(octets, { updateMetadata: false })
  } catch {
    throw Object.assign(new Error('PDF illisible ou protégé par mot de passe.'), { code: 422 })
  }
  const pages = pdf.getPages()
  const cible = page === 'premiere' ? pages[0] : pages[pages.length - 1]
  const { width } = cible.getSize()
  const p = reglage('paraphe', {})
  const o = organisme()
  let x = width - 40
  const y = 40
  for (const k of ['tampon', 'signature']) {
    if (!p[k]) continue
    const b = Buffer.from(p[k].donnees, 'base64')
    const img = p[k].type === 'image/png' ? await pdf.embedPng(b) : await pdf.embedJpg(b)
    const h = k === 'tampon' ? 80 : 55
    const w = Math.min(160, (img.width / img.height) * h)
    x -= w
    cible.drawImage(img, { x, y: y + 12, width: w, height: h })
    x -= 12
  }
  const police = await pdf.embedFont(StandardFonts.Helvetica)
  const date = new Date().toLocaleString('fr-FR', { timeZone: 'Indian/Reunion' })
  const mention = winAnsi(`Signé pour ${o.nom || 'l’organisme'} par ${o.representant || 'le dirigeant'} le ${date} (heure de La Réunion)`)
  cible.drawText(mention, { x: Math.max(30, width - 40 - police.widthOfTextAtSize(mention, 8)), y: y, size: 8, font: police, color: rgb(0.106, 0.227, 0.42) })
  pdf.setModificationDate(new Date())
  const sortie = Buffer.from(await pdf.save())
  const preuve = { titre: String(titre).slice(0, 160), original: sha(octets), signe: sha(sortie) }
  tracer('paraphe.appose', { support: 'pdf', ...preuve }, 'dirigeant')
  return { octets: sortie, ...preuve }
}

/** Les polices standard des PDF ne connaissent que WinAnsi : on remplace le reste (émojis, etc.). */
export const winAnsi = (t) => String(t ?? '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[  ]/g, ' ').replace(/[^\x20-\x7e -ÿ€]/g, '?')
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
