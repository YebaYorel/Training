// Documents à DONNER, FAIRE LIRE, FAIRE SIGNER ou FAIRE REMPLIR par les stagiaires (ou le client), même en PDF.
//   • Modèles intégrés (fiche de renseignements, recueil des besoins, accusé de lecture du règlement et de
//     l'information RGPD, autorisation de droit à l'image) : formulaire en ligne accessible (grands caractères,
//     lecteur d'écran), sur téléphone.
//   • PDF déposé par le dirigeant :
//       - PDF « remplissable » (champs AcroForm) → les champs deviennent un formulaire en ligne ; le serveur remplit
//         le PDF, l'aplatit et y ajoute la mention de signature (pdf-lib) ;
//       - PDF ordinaire → à lire (accusé de lecture) ou à signer (nom recopié + tracé), mention apposée sur le PDF.
//   • Chaque personne reçoit un lien personnel signé (HMAC, 60 jours), visible aussi dans son espace stagiaire.
//   • Rien n'est envoyé par e-mail sans la validation du dirigeant (file « À valider »).
// RGPD : minimisation (pas de date de naissance, pas de numéro de sécurité sociale) ; aucune donnée de santé :
// les champs libres « sansSante » refusent les mots médicaux (seul le BESOIN d'aménagement est demandé, RGPD art. 9).
import { createHash } from 'node:crypto'
import { PDFDocument, PDFCheckBox, PDFDropdown, PDFRadioGroup, PDFTextField, PDFOptionList, StandardFonts, rgb } from 'pdf-lib'
import { enregistrer, lire, lister, modifier, nouvelId, tracer } from './entrepot.mjs'
import { normaliser, jaroWinkler } from './crm.mjs'
import { texte } from './securite.mjs'
import { winAnsi } from './paraphe.mjs'

const sha = (b) => createHash('sha256').update(b).digest('hex')
export const SANTE = /(maladie|malade|cancer|d[ée]pression|burn.?out|enceinte|grossesse|diab[èe]t|dyslex|autis|tdah|bipolaire|hospitali|m[ée]dical|th[ée]rapie|psychiatr|scl[ée]rose|[ée]pilep|traitement m)/i
export const ACTIONS = { donner: 'À remettre', lire: 'À lire (accusé de lecture)', signer: 'À signer', remplir: 'À remplir' }

export const MODELES = {
  renseignements: {
    titre: 'Fiche de renseignements du stagiaire',
    action: 'remplir',
    rnq: [4],
    champs: [
      { nom: 'nom', libelle: 'Nom et prénom', type: 'texte', requis: true },
      { nom: 'entreprise', libelle: 'Entreprise (si salarié)', type: 'texte' },
      { nom: 'poste', libelle: 'Poste occupé', type: 'texte' },
      { nom: 'email', libelle: 'Adresse e-mail', type: 'texte', requis: true },
      { nom: 'telephone', libelle: 'Téléphone', type: 'texte' },
    ],
  },
  besoins: {
    titre: 'Recueil des besoins et des attentes',
    action: 'remplir',
    rnq: [4, 8],
    champs: [
      { nom: 'attentes', libelle: 'Qu’attendez-vous de cette formation ?', type: 'zone', requis: true },
      { nom: 'niveau', libelle: 'Votre niveau actuel sur le sujet', type: 'choix', options: ['Débutant', 'Intermédiaire', 'Confirmé'], requis: true },
      { nom: 'situation', libelle: 'Une situation de travail concrète que vous aimeriez traiter', type: 'zone' },
      { nom: 'amenagementSouhaite', libelle: 'Souhaitez-vous un aménagement pour suivre la formation (supports agrandis, pauses, accès…) ?', type: 'choix', options: ['Non', 'Oui'], requis: true },
      { nom: 'amenagement', libelle: 'Si oui, quel aménagement ? (le besoin seulement, pas d’information médicale)', type: 'zone', sansSante: true },
    ],
  },
  reglement: {
    titre: 'Accusé de lecture : règlement intérieur et information sur vos données',
    action: 'lire',
    rnq: [9],
    champs: [
      { nom: 'reglement', libelle: 'J’ai lu le règlement intérieur de l’organisme', type: 'case', requis: true },
      { nom: 'rgpd', libelle: 'J’ai lu l’information sur l’utilisation de mes données personnelles', type: 'case', requis: true },
    ],
  },
  image: {
    titre: 'Autorisation de droit à l’image (photos et vidéos)',
    action: 'signer',
    // Consentement (RGPD art. 6-1-a et 7 ; Code civil art. 9) : libre, éclairé, retirable à tout moment.
    // La réponse signée met à jour la fiche de la personne : un refus s'affiche sur l'émargement.
    information:
      'Pendant la formation, des photos et de courtes vidéos peuvent être prises pour garder une trace des activités et, si vous l’acceptez, pour présenter nos formations. ' +
      'Votre réponse est libre : un refus ne change rien à votre formation, à votre évaluation ni à votre attestation. ' +
      'Si vous refusez, vous ne serez ni photographié(e) ni filmé(e), ou vous serez rendu(e) méconnaissable. ' +
      'Votre nom n’est jamais associé à une image publiée sans votre accord écrit séparé. Aucune image n’est utilisée pour entraîner une intelligence artificielle ni modifiée par elle. ' +
      'Accord valable 3 ans ; vous pouvez le retirer à tout moment par simple message (retrait des publications sous 15 jours, quand c’est techniquement possible). ' +
      'Les réseaux sociaux (LinkedIn, Instagram, Facebook) sont exploités par des sociétés qui peuvent traiter les données hors de l’Union européenne.',
    champs: [
      { nom: 'autorisation', libelle: 'Votre choix pour les photos et vidéos où vous apparaissez', type: 'choix', options: ['Je refuse : ni photo ni vidéo de moi', 'J’accepte, pour un usage interne seulement (aucune publication)', 'J’accepte, y compris pour la communication (site, réseaux sociaux, plaquettes)'], requis: true },
      { nom: 'mineur', libelle: 'J’ai moins de 18 ans (l’accord d’un représentant légal est alors nécessaire)', type: 'case' },
    ],
  },
}

/* ---------- Lecture des champs d'un PDF remplissable ---------- */
export async function champsDuPdf(octets) {
  let pdf
  try {
    pdf = await PDFDocument.load(octets, { updateMetadata: false })
  } catch {
    throw Object.assign(new Error('PDF illisible ou protégé par mot de passe.'), { code: 422 })
  }
  const champs = []
  for (const c of pdf.getForm().getFields().slice(0, 80)) {
    const nom = c.getName()
    const libelle = nom.replace(/[_.]+/g, ' ').trim().slice(0, 200)
    if (c instanceof PDFTextField) champs.push({ nom, libelle, type: c.isMultiline() ? 'zone' : 'texte' })
    else if (c instanceof PDFCheckBox) champs.push({ nom, libelle, type: 'case' })
    else if (c instanceof PDFDropdown || c instanceof PDFOptionList || c instanceof PDFRadioGroup) champs.push({ nom, libelle, type: 'choix', options: c.getOptions().slice(0, 40) })
  }
  return { champs, pages: pdf.getPageCount() }
}

/** Création par le dirigeant : depuis un modèle, ou depuis un PDF déposé (fichier déjà stocké). */
export async function creer(f, { modele, titre, action, destinataires, echeance, pdf }) {
  if (!f) throw Object.assign(new Error('Formation introuvable.'), { code: 404 })
  let base
  if (modele) {
    if (!MODELES[modele]) throw Object.assign(new Error('Modèle inconnu.'), { code: 400 })
    base = { ...MODELES[modele], modele }
  } else if (pdf) {
    const { champs, pages } = await champsDuPdf(pdf.octets)
    const act = ACTIONS[action] ? action : champs.length ? 'remplir' : 'lire'
    if (act === 'remplir' && !champs.length) throw Object.assign(new Error('Ce PDF n’a aucun champ à remplir : choisissez « à lire » ou « à signer », ou déposez un PDF remplissable.'), { code: 422 })
    base = { titre: texte(titre, 160) || 'Document', action: act, champs: act === 'remplir' ? champs : [], pdf: { fichier: pdf.fichier, empreinte: sha(pdf.octets), pages } }
  } else throw Object.assign(new Error('Choisissez un modèle ou déposez un PDF.'), { code: 400 })
  const pers = [].concat(destinataires || []).filter((id) => (f.apprenants || []).includes(id))
  if (!pers.length) throw Object.assign(new Error('Choisissez au moins un stagiaire de cette formation.'), { code: 400 })
  const x = enregistrer('formulaire', { id: nouvelId('frm_'), formation: f.id, titre: texte(titre, 160) || base.titre, action: base.action, modele: base.modele || null, rnq: base.rnq || [], information: base.information || null, champs: base.champs, pdf: base.pdf || null, destinataires: pers, echeance: /^\d{4}-\d{2}-\d{2}$/.test(echeance || '') ? echeance : null, statut: 'ouvert', cree: new Date().toISOString() })
  tracer('formulaire.cree', { formulaire: x.id, formation: f.id, action: x.action, destinataires: pers.length }, 'dirigeant')
  return x
}

export const reponseDe = (formId, personId) => lister('remplissage', (r) => r.formulaire === formId && r.personne === personId).pop() || null

/** Validation des valeurs saisies, champ par champ (jamais de champ inconnu). */
function valider(frm, valeurs = {}) {
  const v = {}
  for (const c of frm.champs) {
    const brut = valeurs[c.nom]
    if (c.type === 'case') v[c.nom] = brut === true
    else if (c.type === 'choix') v[c.nom] = c.options.includes(brut) ? brut : ''
    else v[c.nom] = texte(brut, c.type === 'zone' ? 2000 : 300)
    if (c.requis && (v[c.nom] === '' || v[c.nom] === false)) throw Object.assign(new Error(`À compléter : « ${c.libelle} ».`), { code: 400 })
    if (c.sansSante && SANTE.test(v[c.nom])) throw Object.assign(new Error('Indiquez seulement le besoin d’aménagement (par exemple « documents en grands caractères »), sans information médicale.'), { code: 400 })
    if (c.nom === 'email' && v[c.nom] && !/^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[a-z]{2,24}$/i.test(v[c.nom])) throw Object.assign(new Error('Adresse e-mail invalide.'), { code: 400 })
  }
  return v
}

/** Réponse du stagiaire : remplissage, accusé de lecture ou signature. */
export async function repondre(frm, personne, { valeurs, nom, lu, trace }, { ip = '', navigateur = '', lirePdf, stocker } = {}) {
  if (frm.statut !== 'ouvert') throw Object.assign(new Error('Ce document n’est plus ouvert.'), { code: 409 })
  if (!frm.destinataires.includes(personne.id)) throw Object.assign(new Error('Ce document ne vous est pas destiné.'), { code: 403 })
  if (reponseDe(frm.id, personne.id)) throw Object.assign(new Error('Vous avez déjà répondu : merci !'), { code: 409 })
  const v = valider(frm, valeurs)
  if (frm.action !== 'remplir' && lu !== true) throw Object.assign(new Error('Cochez « j’ai lu le document ».'), { code: 400 })
  let signe = null
  if (frm.action === 'signer') {
    const saisi = texte(nom, 120)
    const a = normaliser(saisi)
    const b = normaliser(personne.nom)
    if (!a || (a !== b && jaroWinkler(a, b) < 0.93)) throw Object.assign(new Error('Le nom saisi ne correspond pas au vôtre.'), { code: 400 })
    signe = { nom: saisi, trace: /^data:image\/png;base64,[A-Za-z0-9+/=]{100,200000}$/.test(String(trace || '')) ? trace : null }
  }
  const date = new Date().toISOString()
  let resultat = null
  if (frm.pdf && lirePdf && stocker) {
    const out = await pdfRempli(frm, await lirePdf(frm.pdf.fichier), personne, v, { date, signe, lu: lu === true })
    resultat = { fichier: stocker(out.octets), empreinte: out.empreinte }
  }
  if (frm.modele === 'image') {
    // Le choix signé devient la consigne affichée partout où l'on photographie (émargement, liste des stagiaires).
    // Mineur : tant que le représentant légal n'a pas signé, on applique le refus.
    const choix = v.autorisation || ''
    const image = v.mineur ? 'refus' : choix.startsWith('Je refuse') ? 'refus' : choix.includes('usage interne') ? 'interne' : choix ? 'accord' : null
    if (image) modifier('personne', personne.id, (x) => { x.image = image; x.imageDate = new Date().toISOString().slice(0, 10); x.imageSource = 'signature' })
  }
  const r = enregistrer('remplissage', { id: nouvelId('rem_'), formulaire: frm.id, formation: frm.formation, personne: personne.id, valeurs: v, lu: lu === true, signe, date, ip: sha('ip:' + ip).slice(0, 16), navigateur: sha('ua:' + navigateur).slice(0, 16), resultat })
  tracer(frm.action === 'signer' ? 'formulaire.signe' : frm.action === 'lire' ? 'formulaire.lu' : 'formulaire.rempli', { formulaire: frm.id, formation: frm.formation, personne: personne.id, recus: lister('remplissage', (x) => x.formulaire === frm.id).length, attendus: frm.destinataires.length, empreinte: resultat?.empreinte || null }, 'apprenant')
  return r
}

/** Remplit (et aplatit) le PDF, puis ajoute la mention de lecture / signature en bas de la dernière page. */
async function pdfRempli(frm, octets, personne, v, { date, signe, lu }) {
  const pdf = await PDFDocument.load(octets, { updateMetadata: false })
  const form = pdf.getForm()
  const police = await pdf.embedFont(StandardFonts.Helvetica)
  for (const c of frm.champs) {
    try {
      const champ = form.getField(c.nom)
      if (champ instanceof PDFTextField) champ.setText(winAnsi(v[c.nom]))
      else if (champ instanceof PDFCheckBox) v[c.nom] ? champ.check() : champ.uncheck()
      else if (v[c.nom] && (champ instanceof PDFDropdown || champ instanceof PDFOptionList || champ instanceof PDFRadioGroup)) champ.select(v[c.nom])
    } catch {
      /* champ renommé ou supprimé dans le PDF : la valeur reste dans la réponse en ligne */
    }
  }
  try {
    form.updateFieldAppearances(police)
    form.flatten()
  } catch {
    /* formulaire atypique : on garde les champs remplis, non aplatis */
  }
  const page = pdf.getPages().at(-1)
  const quand = new Date(date).toLocaleString('fr-FR', { timeZone: 'Indian/Reunion' })
  const mention = winAnsi(signe ? `Signé électroniquement par ${signe.nom} le ${quand} (heure de La Réunion)` : lu ? `Lu par ${personne.nom} le ${quand} (heure de La Réunion)` : `Rempli par ${personne.nom} le ${quand} (heure de La Réunion)`)
  page.drawText(mention, { x: 30, y: 22, size: 8, font: police, color: rgb(0.106, 0.227, 0.42) })
  if (signe?.trace) {
    const img = await pdf.embedPng(Buffer.from(signe.trace.split(',')[1], 'base64'))
    const h = 40
    page.drawImage(img, { x: 30, y: 34, width: Math.min(160, (img.width / img.height) * h), height: h })
  }
  const sortie = Buffer.from(await pdf.save())
  return { octets: sortie, empreinte: sha(sortie) }
}

/** Ce que voit le stagiaire (jamais les réponses des autres). */
export function vuePublique(frm, personne) {
  const f = lire('formation', frm.formation)
  const r = reponseDe(frm.id, personne.id)
  return { titre: frm.titre, action: frm.action, actionLibelle: ACTIONS[frm.action], information: frm.information || null, champs: frm.champs, pdf: !!frm.pdf, echeance: frm.echeance, formation: f?.intitule || '', marque: !(f?.marqueBlanche || f?.type === 'sous-traitance'), fait: !!r, faitLe: r?.date || null, nomAttendu: frm.action === 'signer' ? personne.nom : undefined }
}

/** Suivi pour le dirigeant : qui a fait quoi. */
export function suivi(frm) {
  return {
    ...frm,
    reponses: frm.destinataires.map((id) => {
      const r = reponseDe(frm.id, id)
      return { personne: id, nom: lire('personne', id)?.nom || '', fait: !!r, date: r?.date || null, valeurs: r?.valeurs || null, lu: r?.lu || false, signe: r?.signe ? { nom: r.signe.nom } : null, resultat: r?.resultat ? { empreinte: r.resultat.empreinte } : null, remplissage: r?.id || null }
    }),
  }
}

export function cloturer(id) {
  const frm = lire('formulaire', id)
  if (!frm) throw Object.assign(new Error('Document introuvable.'), { code: 404 })
  tracer('formulaire.clos', { formulaire: id }, 'dirigeant')
  return modifier('formulaire', id, (x) => (x.statut = 'clos'))
}
