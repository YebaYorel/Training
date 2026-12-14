// Appels au moteur Pilotage (même origine). Le cookie de session est HttpOnly : le code ne le voit jamais.
// L'en-tête X-Pilotage sert de protection anti-CSRF (un autre site ne peut pas l'ajouter sans autorisation CORS).

export class ErreurApi extends Error {
  constructor(message, code) {
    super(message)
    this.code = code
  }
}

let surDeconnexion = () => {}
export const quandDeconnecte = (fn) => (surDeconnexion = fn)

async function appel(chemin, { methode = 'GET', corps, brut, type } = {}) {
  const r = await fetch(chemin, {
    method: methode,
    credentials: 'same-origin',
    headers: {
      'X-Pilotage': '1',
      ...(corps !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(brut && type ? { 'Content-Type': type } : {}),
    },
    body: corps !== undefined ? JSON.stringify(corps) : brut,
  })
  const t = r.headers.get('content-type') || ''
  if (!r.ok) {
    const e = t.includes('json') ? (await r.json()).erreur : `Erreur ${r.status}`
    if (r.status === 401 && !chemin.endsWith('/connexion')) surDeconnexion()
    throw new ErreurApi(e || `Erreur ${r.status}`, r.status)
  }
  if (t.includes('json')) return r.json()
  return { fichier: await r.blob(), nom: /filename="([^"]+)"/.exec(r.headers.get('content-disposition') || '')?.[1] }
}

const P = '/api/pilotage'
export const api = {
  etat: () => appel(`${P}/etat`),
  connexion: (motDePasse, code) => appel(`${P}/connexion`, { methode: 'POST', corps: { motDePasse, code } }),
  deconnexion: () => appel(`${P}/deconnexion`, { methode: 'POST' }),
  tableau: () => appel(`${P}/tableau`),
  avis: () => appel(`${P}/avis`),
  ajouterAvis: (a) => appel(`${P}/avis`, { methode: 'POST', corps: a }),
  majAvis: (id, m) => appel(`${P}/avis/${encodeURIComponent(id)}`, { methode: 'PATCH', corps: m }),
  supprimerAvis: (id) => appel(`${P}/avis/${encodeURIComponent(id)}`, { methode: 'DELETE' }),
  taches: (date) => appel(`${P}/taches?date=${date}`),
  ajouterTache: (t) => appel(`${P}/taches`, { methode: 'POST', corps: t }),
  majTache: (id, m) => appel(`${P}/taches/${encodeURIComponent(id)}`, { methode: 'PATCH', corps: m }),
  supprimerTache: (id) => appel(`${P}/taches/${encodeURIComponent(id)}`, { methode: 'DELETE' }),
  formations: () => appel(`${P}/formations`),
  formation: (id) => appel(`${P}/formations/${id}`),
  creerFormation: (f) => appel(`${P}/formations`, { methode: 'POST', corps: f }),
  majFormation: (id, f) => appel(`${P}/formations/${id}`, { methode: 'PATCH', corps: f }),
  piece: (id, cle, fait, note) => appel(`${P}/formations/${id}/pieces/${cle}`, { methode: 'POST', corps: { fait, note } }),
  inscrire: (id, p) => appel(`${P}/formations/${id}/apprenants`, { methode: 'POST', corps: p }),
  droitImage: (pid, image) => appel(`${P}/personnes/${pid}/image`, { methode: 'POST', corps: { image } }),
  test: () => appel(`${P}/test`),
  creerTest: (b) => appel(`${P}/test/session`, { methode: 'POST', corps: b }),
  viderTest: () => appel(`${P}/test/session`, { methode: 'DELETE' }),
  espaceTest: () => appel(`${P}/test/espace`, { methode: 'POST', corps: {} }),
  desinscrire: (id, pid) => appel(`${P}/formations/${id}/apprenants/${pid}`, { methode: 'DELETE' }),
  emarger: (id, date, demi, fichier, presents) => appel(`${P}/formations/${id}/emargements?date=${date}&demi=${demi}${presents ? '&presents=' + presents.map(encodeURIComponent).join(',') : ''}`, { methode: 'POST', brut: fichier, type: fichier.type || 'application/octet-stream' }),
  seance: (id, s) => appel(`${P}/formations/${id}/seances`, { methode: 'POST', corps: s }),
  questionnaire: (id, type, questions) => appel(`${P}/formations/${id}/questionnaires`, { methode: 'POST', corps: { type, questions } }),
  analyse: (qid) => appel(`${P}/questionnaires/${qid}/analyse`),
  besoins: (qid) => appel(`${P}/questionnaires/${qid}/besoins`),
  envoyerQuestionnaire: (qid) => appel(`${P}/questionnaires/${qid}/envoyer`, { methode: 'POST', corps: {} }),
  porte: (id, questionnaire) => appel(`${P}/formations/${id}/porte`, { methode: 'POST', corps: { questionnaire } }),
  porteGenerale: () => appel(`${P}/porte`),
  renouvelerPorte: () => appel(`${P}/porte/renouveler`, { methode: 'POST', corps: {} }),
  creerSalle: (questionnaire, mode) => appel(`${P}/salles`, { methode: 'POST', corps: { questionnaire, mode } }),
  commande: (code, action, valeur) => appel(`${P}/salles/${code}/commande`, { methode: 'POST', corps: { action, valeur } }),
  parties: (formation) => appel(`${P}/parties${formation ? '?formation=' + encodeURIComponent(formation) : ''}`),
  factures: () => appel(`${P}/factures`),
  brouillonFacture: (fid) => appel(`${P}/formations/${fid}/facture`, { methode: 'POST' }),
  majFacture: (id, m) => appel(`${P}/factures/${id}`, { methode: 'PATCH', corps: m }),
  emettre: (id) => appel(`${P}/factures/${id}/emettre`, { methode: 'POST', corps: {} }),
  paiement: (id, p) => appel(`${P}/factures/${id}/paiement`, { methode: 'POST', corps: p }),
  envoyerFacture: (id, d) => appel(`${P}/factures/${id}/envoyer`, { methode: 'POST', corps: d }),
  rapprochement: () => appel(`${P}/banque/rapprochement`),
  envois: () => appel(`${P}/envois`),
  corrigerEnvoi: (id, m) => appel(`${P}/envois/${id}`, { methode: 'PATCH', corps: m }),
  validerEnvoi: (id) => appel(`${P}/envois/${id}/valider`, { methode: 'POST', corps: {} }),
  refuserEnvoi: (id) => appel(`${P}/envois/${id}/refuser`, { methode: 'POST', corps: {} }),
  audits: () => appel(`${P}/audits`),
  audit: (id) => appel(`${P}/audits/${id}`),
  nouvelAudit: (a) => appel(`${P}/audits`, { methode: 'POST', corps: a }),
  segment: (id, n, blob) => appel(`${P}/audits/${id}/segments?n=${n}`, { methode: 'POST', brut: blob, type: blob.type || 'audio/webm' }),
  retranscrire: (id) => appel(`${P}/audits/${id}/retranscrire`, { methode: 'POST', corps: {} }),
  analyserAudit: (id, notes) => appel(`${P}/audits/${id}/analyser`, { methode: 'POST', corps: { notes } }),
  corrigerDevis: (id, d) => appel(`${P}/audits/${id}/devis`, { methode: 'PATCH', corps: d }),
  validerDevis: (id, d) => appel(`${P}/audits/${id}/valider`, { methode: 'POST', corps: d }),
  extraire: (fichier) => appel(`${P}/extraire?nom=${encodeURIComponent(fichier.name)}`, { methode: 'POST', brut: fichier, type: 'application/octet-stream' }),
  sequencages: () => appel(`${P}/sequencages`),
  sequencage: (id) => appel(`${P}/sequencages/${id}`),
  sequencer: (d) => appel(`${P}/sequencages`, { methode: 'POST', corps: d }),
  appliquer: (id) => appel(`${P}/sequencages/${id}/appliquer`, { methode: 'POST', corps: {} }),
  personnes: () => appel(`${P}/personnes`),
  doublons: () => appel(`${P}/doublons`),
  fusion: (garder, fondre) => appel(`${P}/fusion`, { methode: 'POST', corps: { garder, fondre, confirme: true } }),
  synchroAirtable: () => appel(`${P}/synchro/airtable`, { methode: 'POST', corps: {} }),
  // Écriture vers Airtable : aperçu (aucun envoi), envoi sur clic, sessions Airtable à relier
  airtableApercu: () => appel(`${P}/synchro/airtable/apercu`),
  airtableEnvoyer: () => appel(`${P}/synchro/airtable/envoyer`, { methode: 'POST', corps: {} }),
  airtableSessions: () => appel(`${P}/synchro/airtable/sessions`),
  synchroAgenda: () => appel(`${P}/synchro/agenda`, { methode: 'POST', corps: {} }),
  reglages: () => appel(`${P}/reglages`),
  majReglages: (r) => appel(`${P}/reglages`, { methode: 'PATCH', corps: r }),
  journal: () => appel(`${P}/journal`),
  // Documents de session et signature électronique
  envoyerDocument: (id, type, personne) => appel(`${P}/formations/${id}/documents/${type}/envoyer`, { methode: 'POST', corps: { personne } }),
  suivi: (id, pid, m) => appel(`${P}/formations/${id}/suivi/${pid}`, { methode: 'PATCH', corps: m }),
  espace: (id, personne) => appel(`${P}/formations/${id}/espace`, { methode: 'POST', corps: { personne } }),
  demanderSignature: (id, d) => appel(`${P}/formations/${id}/signatures`, { methode: 'POST', corps: d }),
  annulerSignature: (sid) => appel(`${P}/signatures/${sid}/annuler`, { methode: 'POST', corps: {} }),
  // Inscriptions en ligne
  inscriptions: () => appel(`${P}/inscriptions`),
  accepterInscription: (id, d = {}) => appel(`${P}/inscriptions/${id}/accepter`, { methode: 'POST', corps: d }),
  refuserInscription: (id) => appel(`${P}/inscriptions/${id}/refuser`, { methode: 'POST', corps: {} }),
  // Qualité
  qualite: () => appel(`${P}/qualite`),
  registre: (nature) => appel(`${P}/registres/${nature}`),
  ajouterRegistre: (nature, x) => appel(`${P}/registres/${nature}`, { methode: 'POST', corps: x }),
  majRegistre: (id, x) => appel(`${P}/registres/${id}`, { methode: 'PATCH', corps: x }),
  supprimerRegistre: (id) => appel(`${P}/registres/${id}`, { methode: 'DELETE' }),
  versAmelioration: (id) => appel(`${P}/registres/${id}/amelioration`, { methode: 'POST', corps: {} }),
  // Administratif
  bpf: (debut, fin) => appel(`${P}/bpf?debut=${debut}&fin=${fin}`),
  bpfCsv: (debut, fin) => appel(`${P}/bpf?debut=${debut}&fin=${fin}&format=csv`),
  controleCii: (id) => appel(`${P}/factures/${id}/cii?controle=1`),
  cii: (id) => appel(`${P}/factures/${id}/cii`),
  pec: () => appel(`${P}/prises-en-charge`),
  creerPec: (x) => appel(`${P}/prises-en-charge`, { methode: 'POST', corps: x }),
  majPec: (id, x) => appel(`${P}/prises-en-charge/${id}`, { methode: 'PATCH', corps: x }),
  // Diagnostic et projets
  diagnostic: () => appel(`${P}/diagnostic`),
  cocherDiagnostic: (cle, ok, note) => appel(`${P}/diagnostic/${cle}`, { methode: 'POST', corps: { ok, note } }),
  tacheDiagnostic: (cle, date) => appel(`${P}/diagnostic/${cle}/tache`, { methode: 'POST', corps: { date } }),
  agents: () => appel(`${P}/agents`),
  // YEBA Center : alertes, quota, temps réel, journal des accès
  alertes: () => appel(`${P}/alertes`),
  alertesVersAirtable: () => appel(`${P}/alertes/airtable`, { methode: 'POST', corps: {} }),
  evenements: () => appel(`${P}/evenements`),
  evenementsLus: () => appel(`${P}/evenements/lus`, { methode: 'POST', corps: {} }),
  push: () => appel(`${P}/push`),
  abonnerPush: (abonnement) => appel(`${P}/push`, { methode: 'POST', corps: abonnement }),
  desabonnerPush: (id) => appel(`${P}/push/${id}`, { methode: 'DELETE' }),
  consultations: (formation) => appel(`${P}/consultations${formation ? '?formation=' + encodeURIComponent(formation) : ''}`),
  // Signature et tampon, documents à signer
  aSigner: () => appel(`${P}/a-signer`),
  rafraichirOfficiels: () => appel(`${P}/a-signer/officiels`, { methode: 'POST', corps: {} }),
  validerOfficiel: (rec) => appel(`${P}/a-signer/officiels/${rec}/valider`, { methode: 'POST', corps: {} }),
  deposerParaphe: (sorte, fichier) => appel(`${P}/paraphe/${sorte}`, { methode: 'POST', brut: fichier, type: fichier.type || 'application/octet-stream' }),
  retirerParaphe: (sorte) => appel(`${P}/paraphe/${sorte}`, { methode: 'DELETE' }),
  signerPdf: (fichier, titre, page) => appel(`${P}/signer-pdf?titre=${encodeURIComponent(titre)}&page=${page}`, { methode: 'POST', brut: fichier, type: 'application/pdf' }),
  // Parcours documentaire et formulaires
  parcours: (id) => appel(`${P}/formations/${id}/parcours`),
  formulaires: (id) => appel(`${P}/formations/${id}/formulaires`),
  creerFormulaire: (id, d) => appel(`${P}/formations/${id}/formulaires`, { methode: 'POST', corps: d }),
  deposerFormulairePdf: (id, fichier, { titre, action, destinataires, echeance }) => appel(`${P}/formations/${id}/formulaires/pdf?titre=${encodeURIComponent(titre)}&action=${action}&destinataires=${destinataires.join(',')}${echeance ? '&echeance=' + echeance : ''}`, { methode: 'POST', brut: fichier, type: 'application/pdf' }),
  envoyerFormulaire: (fid) => appel(`${P}/formulaires/${fid}/envoyer`, { methode: 'POST', corps: {} }),
  clore: (fid) => appel(`${P}/formulaires/${fid}/clore`, { methode: 'POST', corps: {} }),
  // Revue trimestrielle et registre des risques
  risques: () => appel(`${P}/risques`),
  importerRisques: (risques) => appel(`${P}/risques`, { methode: 'POST', corps: { risques } }),
  revues: () => appel(`${P}/revues`),
  revue: (id) => appel(`${P}/revues/${id}`),
  genererRevue: (trimestre) => appel(`${P}/revues`, { methode: 'POST', corps: { trimestre } }),
  completerRevue: (id, d) => appel(`${P}/revues/${id}`, { methode: 'PATCH', corps: d }),
  validerRevue: (id) => appel(`${P}/revues/${id}/valider`, { methode: 'POST', corps: {} }),
  // Veille réglementaire
  veille: (statut = 'a_examiner') => appel(`${P}/veille?statut=${statut}`),
  collecterVeille: () => appel(`${P}/veille/collecter`, { methode: 'POST', corps: {} }),
  sourcesVeille: (sources) => appel(`${P}/veille/sources`, { methode: 'PUT', corps: { sources } }),
  accepterVeille: (id, d) => appel(`${P}/veille/${id}/accepter`, { methode: 'POST', corps: d }),
  ecarterVeille: (id, motif) => appel(`${P}/veille/${id}/ecarter`, { methode: 'POST', corps: { motif } }),
  certificat: (d) => appel(`${P}/certificat`, { methode: 'PATCH', corps: d }),
}
export const urlRemplissage = (rid) => `${P}/remplissages/${rid}/document`
export const urlFichier = (fid) => `${P}/fichiers/${fid}`
export const urlRevue = (id) => `${P}/revues/${id}/document`
export const urlFeuille = (id, date, paraphe) => `${P}/formations/${id}/feuille-emargement?date=${date}${paraphe ? '&paraphe=1' : ''}`

/** Adresse d'un document de session (servi isolé). gros : grands caractères ; format : texte (pour l'écoute) ou pdf. */
export const urlDocument = (id, type, { personne, gros, format } = {}) => {
  const q = new URLSearchParams()
  if (personne) q.set('personne', personne)
  if (gros) q.set('gros', '1')
  if (format) q.set('format', format)
  return `${P}/formations/${id}/documents/${type}${q.size ? '?' + q : ''}`
}
export const urlRegistre = (nature) => `${P}/registres/${nature}/document`
export const urlSignature = (sid) => `${P}/signatures/${sid}/document`

/** Récupère un texte brut (document en version « à écouter »). */
export async function texteDe(chemin) {
  const r = await fetch(chemin, { credentials: 'same-origin', headers: { 'X-Pilotage': '1' } })
  if (!r.ok) throw new ErreurApi(`Erreur ${r.status}`, r.status)
  return r.text()
}

/** Ouvre un document (facture, devis, rapport) dans un nouvel onglet : il est servi isolé (CSP sandbox). */
export const ouvrirDocument = (chemin) => window.open(chemin, '_blank', 'noopener')

export function telecharger({ fichier, nom }) {
  const u = URL.createObjectURL(fichier)
  const a = document.createElement('a')
  a.href = u
  a.download = nom || 'document'
  a.click()
  setTimeout(() => URL.revokeObjectURL(u), 5000)
}

/** QR code SVG → image (jamais injecté comme HTML). */
export const qrPng = (lien, nom = 'qr') => `/api/pilotage/qr.png?t=${encodeURIComponent(lien)}&nom=${encodeURIComponent(nom)}`
export const qrSvg = (lien) => `/api/pilotage/qr?t=${encodeURIComponent(lien)}`
export const qrEnImage = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)

export const euros = (n) => (Number(n) || 0).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })
export const dateFr = (iso, opts = { day: 'numeric', month: 'long' }) => (iso ? new Date(iso.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('fr-FR', { timeZone: 'UTC', ...opts }) : '')
export const plusJours = (iso, n) => {
  const d = new Date(iso + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
