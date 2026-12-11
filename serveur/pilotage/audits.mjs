// Audit / recueil des besoins sur le terrain → devis en sortant du bureau du client.
// 1. Sur le téléphone : enregistrement par segments de 10 minutes (une heure et demie = 9 segments, aucune limite
//    de durée), chaque segment est envoyé dès qu'il est prêt : une coupure réseau ne fait perdre que 10 minutes.
// 2. Transcription par Voxtral (Mistral AI, Paris). 3. Extraction des besoins (citations exactes du client).
// 4. Devis calculé par le CODE avec les prix du catalogue (Airtable/Baserow) — jamais par l'IA.
// 5. Tu relis, modifies, valides : ensuite seulement le devis reçoit son numéro et l'envoi est préparé
//    (adresse et nom du contact demandés s'ils manquent).
// RGPD : enregistrer une conversation suppose d'en informer les personnes et de recueillir leur accord :
// la case « consentement » est obligatoire avant le premier segment. Conservation de l'audio : supprimé après
// transcription (minimisation, art. 5.1.c et 5.1.e).
import { writeFileSync, mkdirSync, rmSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { inflateRawSync } from 'node:zlib'
import { enregistrer, lire, lister, modifier, nouvelId, prochainNumero, tracer } from './entrepot.mjs'
import { analyserAudit, transcrire, transcriptionDisponible } from './ia.mjs'
import { preparer, formuleAppel } from './envois.mjs'
import { aujourdhui } from './qualiopi.mjs'

const DOSSIER = () => join(process.env.PILOTAGE_FICHIERS || 'donnees-pilotage/fichiers', 'audits')
const HEURES_PAR_JOUR = 7

export function nouvelAudit({ client, contact, lieu, consentement }) {
  if (consentement !== true) throw Object.assign(new Error('Cochez la case : les personnes enregistrées ont été informées et ont donné leur accord.'), { code: 400 })
  const a = enregistrer('audit', { id: nouvelId('aud_'), client: String(client || '').slice(0, 160), contact: String(contact || '').slice(0, 160), lieu: String(lieu || '').slice(0, 160), date: aujourdhui(), consentement: { donne: true, le: new Date().toISOString() }, segments: [], statut: 'enregistrement' })
  tracer('audit.ouvert', { audit: a.id, client: a.client }, 'dirigeant')
  return a
}

/** Reçoit un segment audio, le transcrit, puis efface l'audio. */
export async function ajouterSegment(id, numero, octets, type) {
  const a = lire('audit', id)
  if (!a) throw Object.assign(new Error('Audit introuvable.'), { code: 404 })
  if (!/^audio\/(webm|ogg|mp4|mpeg|wav|x-m4a|aac)/.test(type)) throw Object.assign(new Error('Format audio non pris en charge.'), { code: 415 })
  // Sans service de transcription, on ne stocke pas d'enregistrement qui resterait indéfiniment sur le disque (RGPD)
  if (!transcriptionDisponible()) throw Object.assign(new Error('Aucun service de transcription configuré : enregistrement refusé. Collez la transcription à la main.'), { code: 503 })
  const dossier = join(DOSSIER(), id)
  mkdirSync(dossier, { recursive: true, mode: 0o700 })
  const chemin = join(dossier, `seg-${String(numero).padStart(3, '0')}`)
  writeFileSync(chemin, octets, { mode: 0o600 })
  let texte = ''
  let erreur = null
  try {
    texte = await transcrire(octets, type.split(';')[0], `segment-${numero}.${type.includes('mp4') ? 'mp4' : 'webm'}`)
    rmSync(chemin, { force: true })
  } catch (e) {
    erreur = e.message // l'audio est gardé pour relancer la transcription plus tard
  }
  return modifier('audit', id, (x) => {
    x.segments = [...x.segments.filter((s) => s.numero !== numero), { numero, texte, erreur, type, recu: new Date().toISOString(), octets: octets.length }].sort((p, q) => p.numero - q.numero)
  })
}

export async function retranscrire(id) {
  const a = lire('audit', id)
  for (const s of a.segments.filter((x) => x.erreur)) {
    const chemin = join(DOSSIER(), id, `seg-${String(s.numero).padStart(3, '0')}`)
    try {
      await ajouterSegment(id, s.numero, readFileSync(chemin), s.type || 'audio/webm')
    } catch {
      /* reste en erreur */
    }
  }
  return lire('audit', id)
}

export const transcriptionComplete = (a) => a.segments.map((s) => s.texte).join('\n')

/** Analyse IA + devis calculé avec les prix du catalogue. */
export async function analyser(id, notes = '') {
  const a = lire('audit', id)
  const texte = transcriptionComplete(a) + (notes ? `\n\nNotes du directeur :\n${notes}` : '')
  if (texte.trim().length < 200) throw Object.assign(new Error('Transcription trop courte pour en tirer un devis.'), { code: 400 })
  const catalogue = lister('catalogue', (c) => !c.marqueBlanche && !/archiv|inactive/i.test(c.statut))
  const synthese = await analyserAudit(texte, catalogue)
  const lignes = synthese.propositions.map((p) => ligneDevis(p, catalogue))
  return modifier('audit', id, (x) => Object.assign(x, { synthese, statut: 'a_valider', devis: { client: { nom: synthese.entreprise?.nom || x.client, contact: x.contact }, contexte: synthese.contexte, besoins: synthese.besoins, contraintes: synthese.contraintes, lignes, mot: synthese.motAccompagnement, alertes: lignes.filter((l) => !l.prixUnitaire).map((l) => `Prix à saisir : « ${l.designation} » (hors catalogue).`) } }))
}

export function ligneDevis(p, catalogue) {
  const c = catalogue.find((x) => x.ref === p.refCatalogue)
  const heures = Number(p.heuresSouhaitees) || c?.heures || 0
  const jours = Math.max(0.5, Math.round((heures / HEURES_PAR_JOUR) * 2) / 2)
  const intra = p.modalite !== 'inter'
  if (!c) return { designation: p.titreSiHorsCatalogue || 'Action sur mesure', detail: p.pourquoi, quantite: jours, unite: 'jour', prixUnitaire: 0, source: 'à saisir' }
  if (intra) {
    const groupes = Math.max(1, Number(p.groupes) || 1)
    return { designation: `${c.titre} (${c.ref}) — intra, ${heures} h`, detail: p.pourquoi, quantite: jours * groupes, unite: groupes > 1 ? `jour (${groupes} groupes)` : 'jour', prixUnitaire: c.tarifIntraJourGroupe || 0, source: 'catalogue — tarif intra / jour / groupe' }
  }
  const n = Math.max(1, Number(p.stagiaires) || 1)
  return { designation: `${c.titre} (${c.ref}) — inter, ${heures} h`, detail: p.pourquoi, quantite: jours * n, unite: `jour-stagiaire (${n} pers.)`, prixUnitaire: c.tarifInterJourPersonne || 0, source: 'catalogue — tarif inter / jour / personne' }
}

/** Tes corrections (lignes, prix, texte). Le devis reste modifiable tant qu'il n'est pas validé. */
export function corrigerDevis(id, devis) {
  return modifier('audit', id, (x) => {
    if (x.statut === 'valide') throw Object.assign(new Error('Devis déjà validé : créez une nouvelle version.'), { code: 409 })
    x.devis = { ...x.devis, ...devis, lignes: (devis.lignes || x.devis.lignes).map((l) => ({ designation: String(l.designation).slice(0, 300), detail: String(l.detail || '').slice(0, 600), quantite: Number(l.quantite) || 0, unite: String(l.unite || '').slice(0, 40), prixUnitaire: Number(l.prixUnitaire) || 0, source: l.source || 'modifié par le directeur' })) }
    x.devis.alertes = x.devis.lignes.filter((l) => !l.prixUnitaire).map((l) => `Prix à saisir : « ${l.designation} ».`)
  })
}

/** Ton accord : numéro définitif, validité 30 jours, envoi préparé (à valider à son tour). */
export function validerDevis(id, { email, nom, civilite } = {}) {
  const a = lire('audit', id)
  if (!a?.devis?.lignes?.length) throw Object.assign(new Error('Aucun devis à valider.'), { code: 400 })
  if (a.devis.lignes.some((l) => !l.prixUnitaire || !l.quantite)) throw Object.assign(new Error('Chaque ligne doit avoir un prix et une quantité.'), { code: 400 })
  const annee = aujourdhui().slice(0, 4)
  const numero = `DEV-${annee}-${String(prochainNumero('devis-' + annee)).padStart(4, '0')}`
  const date = aujourdhui()
  const validite = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  const res = modifier('audit', id, (x) => Object.assign(x, { statut: 'valide', devis: { ...x.devis, numero, date, validite } }))
  const dest = { email: email || '', nom: nom || a.contact || '', civilite: civilite || '' }
  const envoi = preparer({
    type: 'devis',
    objet: `Proposition de formation ${numero} — ${res.devis.client.nom}`,
    corps: `${formuleAppel(dest)}\n\n${res.devis.mot || 'Merci pour notre échange. Vous trouverez ci-joint notre proposition, construite à partir des besoins que vous avez exprimés.'}\n\nJe reste à votre disposition pour l’ajuster ensemble.\n\nBien cordialement,\nAurélien LUMEKA\nDirecteur — YEBA FORMATIONS`,
    destinataire: dest,
    pieces: [{ nom: `${numero}.pdf`, ref: { audit: id } }],
    lien: { module: 'audits', id },
  })
  tracer('devis.valide', { audit: id, numero }, 'dirigeant')
  return { audit: res, envoi }
}

/* ---------- Extraction de texte des documents déposés (référentiels, contrats, lettres de mission) ---------- */
const executer = promisify(execFile)

/** Lit les entrées d'une archive ZIP (docx, xlsx, pptx) sans dépendance. */
function lireZip(buf, filtre) {
  const fin = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  if (fin < 0) throw Object.assign(new Error('Fichier Office illisible.'), { code: 400 })
  const n = buf.readUInt16LE(fin + 10)
  let p = buf.readUInt32LE(fin + 16)
  const sorties = {}
  let total = 0
  for (let i = 0; i < n && i < 2000; i++) {
    const methode = buf.readUInt16LE(p + 10)
    const taille = buf.readUInt32LE(p + 20)
    const lnom = buf.readUInt16LE(p + 28)
    const lext = buf.readUInt16LE(p + 30)
    const lcom = buf.readUInt16LE(p + 32)
    const local = buf.readUInt32LE(p + 42)
    const nom = buf.toString('utf8', p + 46, p + 46 + lnom)
    p += 46 + lnom + lext + lcom
    if (!filtre(nom)) continue
    const debut = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28)
    const brut = buf.subarray(debut, debut + taille)
    const donnees = methode === 0 ? brut : inflateRawSync(brut, { maxOutputLength: 20 * 1024 * 1024 }) // anti « bombe zip »
    total += donnees.length
    if (total > 40 * 1024 * 1024) throw Object.assign(new Error('Document trop volumineux.'), { code: 413 })
    sorties[nom] = donnees.toString('utf8')
  }
  return sorties
}
const sansBalises = (x) => x.replace(/<w:tab\/>/g, '\t').replace(/<\/w:p>|<\/a:p>|<\/row>/g, '\n').replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/[ \t]+/g, ' ').replace(/\n\s+/g, '\n').trim()

export async function extraireTexte(octets, nom) {
  const ext = String(nom).toLowerCase().split('.').pop()
  const debut = octets.subarray(0, 5).toString('latin1')
  if (ext === 'pdf' || debut === '%PDF-') {
    const tmp = join(process.env.PILOTAGE_FICHIERS || 'donnees-pilotage/fichiers', 'tmp-' + nouvelId())
    mkdirSync(join(tmp, '..'), { recursive: true })
    writeFileSync(tmp, octets, { mode: 0o600 })
    try {
      const { stdout } = await executer('pdftotext', ['-layout', '-enc', 'UTF-8', tmp, '-'], { timeout: 30000, maxBuffer: 20 * 1024 * 1024 })
      return stdout
    } catch {
      throw Object.assign(new Error('PDF illisible ici (outil pdftotext absent ou PDF scanné) : copiez-collez le texte.'), { code: 422 })
    } finally {
      rmSync(tmp, { force: true })
    }
  }
  if (['docx', 'pptx', 'xlsx'].includes(ext)) {
    const z = lireZip(octets, (n) => /^word\/document\.xml$|^ppt\/slides\/slide\d+\.xml$|^xl\/sharedStrings\.xml$|^xl\/worksheets\/sheet\d+\.xml$/.test(n))
    if (ext === 'xlsx') {
      const partages = [...(z['xl/sharedStrings.xml'] || '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => sansBalises(m[1]))
      return Object.entries(z)
        .filter(([k]) => k.startsWith('xl/worksheets/'))
        .map(([, x]) => [...x.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map((r) => [...r[1].matchAll(/<c[^>]*?(t="s")?[^>]*>(?:<v>([^<]*)<\/v>|<is>([\s\S]*?)<\/is>)?<\/c>/g)].map((c) => (c[1] ? partages[Number(c[2])] : c[2] ?? sansBalises(c[3] || ''))).filter(Boolean).join(' | ')).join('\n'))
        .join('\n\n')
    }
    return Object.keys(z).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true })).map((k) => sansBalises(z[k])).join('\n\n')
  }
  if (['txt', 'md', 'csv'].includes(ext)) return octets.toString('utf8')
  throw Object.assign(new Error('Format accepté : PDF, Word (.docx), Excel (.xlsx), PowerPoint (.pptx), texte.'), { code: 415 })
}
