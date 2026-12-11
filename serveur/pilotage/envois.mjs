// File d'envois : « tant que je n'ai pas donné mon aval, tu ne peux effectuer l'action ».
// Tout ce qui part vers l'extérieur (devis, facture, ressources, évaluation à froid, convocation, relance) est
// d'abord PRÉPARÉ ici, avec le destinataire, le petit mot et les pièces. Le dirigeant relit, corrige, valide.
// Seule la validation déclenche l'envoi (Brevo, société française). Sans Brevo configuré : fichier .eml à ouvrir.
import { enregistrer, lire, lister, modifier, nouvelId, tracer } from './entrepot.mjs'
import { EMAIL, html, texte } from './securite.mjs'

const E = process.env

/**
 * Prépare un envoi. Si l'adresse ou le nom du contact manque, l'envoi est marqué « incomplet » :
 * le logiciel te demande l'adresse et le nom (« Madame / Monsieur » par défaut si le nom reste inconnu).
 */
export function preparer({ type, objet, corps, destinataire = {}, pieces = [], lien = {} }) {
  const manque = []
  if (!EMAIL.test(destinataire.email || '')) manque.push('adresse e-mail du destinataire')
  if (!destinataire.nom) manque.push('nom du contact (sinon « Madame, Monsieur »)')
  const e = enregistrer('envoi', {
    id: nouvelId('env_'),
    type,
    objet: texte(objet, 200),
    corps: texte(corps, 20000),
    destinataire: { email: texte(destinataire.email, 200), nom: texte(destinataire.nom, 120), civilite: texte(destinataire.civilite, 20) },
    pieces: pieces.map((p) => ({ nom: texte(p.nom, 120), type: p.type || 'application/pdf', ref: p.ref })),
    lien,
    statut: 'a_valider',
    manque,
  })
  tracer('envoi.prepare', { envoi: e.id, type }, 'moteur')
  return e
}

export const formuleAppel = (d) => (d?.nom ? `Bonjour ${d.civilite ? d.civilite + ' ' : ''}${d.nom},` : 'Madame, Monsieur,')

export function corriger(id, modifs) {
  return modifier('envoi', id, (e) => {
    if (e.statut !== 'a_valider') throw Object.assign(new Error('Envoi déjà traité.'), { code: 409 })
    if (modifs.objet !== undefined) e.objet = texte(modifs.objet, 200)
    if (modifs.corps !== undefined) e.corps = texte(modifs.corps, 20000)
    if (modifs.destinataire) e.destinataire = { ...e.destinataire, ...Object.fromEntries(Object.entries(modifs.destinataire).map(([k, v]) => [k, texte(v, 200)])) }
    e.manque = [...(!EMAIL.test(e.destinataire.email || '') ? ['adresse e-mail du destinataire'] : []), ...(!e.destinataire.nom ? ['nom du contact (sinon « Madame, Monsieur »)'] : [])]
  })
}

export function refuser(id) {
  const e = modifier('envoi', id, (x) => (x.statut = 'refuse'))
  tracer('envoi.refuse', { envoi: id }, 'dirigeant')
  return e
}

/** Validation par le dirigeant → envoi réel. `piecesJointes` : [{ nom, type, contenu (Buffer) }] fournies par l'appelant. */
export async function valider(id, piecesJointes = []) {
  const e = lire('envoi', id)
  if (!e || e.statut !== 'a_valider') throw Object.assign(new Error('Envoi introuvable ou déjà traité.'), { code: 409 })
  if (!EMAIL.test(e.destinataire.email)) throw Object.assign(new Error('Adresse e-mail du destinataire manquante ou invalide.'), { code: 400 })
  const sansNom = !e.destinataire.nom
  const corps = sansNom && !/^(Madame|Bonjour)/.test(e.corps) ? `Madame, Monsieur,\n\n${e.corps}` : e.corps
  let mode = 'eml'
  let reference = null
  if (E.BREVO_API_KEY && E.EXPEDITEUR_EMAIL) {
    const r = await fetch(E.BREVO_API || 'https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': E.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        sender: { email: E.EXPEDITEUR_EMAIL, name: E.EXPEDITEUR_NOM || 'YEBA FORMATIONS' },
        to: [{ email: e.destinataire.email, ...(e.destinataire.nom ? { name: e.destinataire.nom } : {}) }],
        ...(E.COPIE_CACHEE ? { bcc: [{ email: E.COPIE_CACHEE }] } : {}),
        subject: e.objet,
        htmlContent: versHtml(corps),
        textContent: corps,
        ...(piecesJointes.length ? { attachment: piecesJointes.map((p) => ({ name: p.nom, content: Buffer.from(p.contenu).toString('base64') })) } : {}),
      }),
      signal: AbortSignal.timeout(30000),
    })
    if (!r.ok) throw Object.assign(new Error('Le service d’envoi (Brevo) a refusé le message.'), { code: 502 })
    reference = (await r.json().catch(() => ({}))).messageId || null
    mode = 'brevo'
  }
  const res = modifier('envoi', id, (x) => Object.assign(x, { statut: mode === 'brevo' ? 'envoye' : 'valide', valideLe: new Date().toISOString(), mode, reference, corps }))
  tracer('envoi.valide', { envoi: id, type: e.type, mode, destinataire: e.destinataire.email }, 'dirigeant')
  return { envoi: res, eml: mode === 'eml' ? versEml(res, piecesJointes) : null }
}

const versHtml = (t) => `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.6;color:#121212">${html(t).replace(/\n/g, '<br>')}</div>`

/** Message prêt à ouvrir dans la messagerie (quand Brevo n'est pas branché). */
export function versEml(e, pieces = []) {
  const frontiere = 'yeba' + Date.now().toString(36)
  const enc = (s) => `=?UTF-8?B?${Buffer.from(s).toString('base64')}?=`
  const lignes = [
    `To: ${e.destinataire.nom ? enc(e.destinataire.nom) + ' ' : ''}<${e.destinataire.email}>`,
    `Subject: ${enc(e.objet)}`,
    'X-Unsent: 1',
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${frontiere}"`,
    '',
    `--${frontiere}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(e.corps).toString('base64'),
    ...pieces.flatMap((p) => [`--${frontiere}`, `Content-Type: ${p.type || 'application/octet-stream'}; name="${enc(p.nom)}"`, 'Content-Transfer-Encoding: base64', `Content-Disposition: attachment; filename="${enc(p.nom)}"`, '', Buffer.from(p.contenu).toString('base64')]),
    `--${frontiere}--`,
  ]
  return lignes.join('\r\n')
}

export const aValider = () => lister('envoi', (e) => e.statut === 'a_valider')
