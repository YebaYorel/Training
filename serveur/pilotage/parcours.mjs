// Parcours documentaire d'une session : TOUT ce qu'il faut donner, faire lire, faire signer et faire remplir,
// à qui, quand, sur quelle base, avec quel outil de YEBA Center — et où on en est (fait / à faire / en retard).
// Source des pièces : qualiopi.mjs (PIECES, règles par type / financement / modalité). Rien n'est inventé ici :
// on ajoute seulement l'ACTION attendue, le DESTINATAIRE et l'OUTIL qui produit la preuve.
import { lister } from './entrepot.mjs'
import { controler } from './qualiopi.mjs'
import { reponseDe } from './formulaires.mjs'

// cle de pièce → action, destinataire, outil
const ACTION = {
  besoin: ['remplir', 'Entreprise et stagiaire', { formulaire: 'besoins' }],
  contrat_mission: ['signer', 'Centre donneur d’ordre', { pdf: true }],
  convention: ['signer', 'Entreprise cliente', { document: 'convention', signature: true }],
  contrat_individuel: ['signer', 'Stagiaire', { document: 'contrat', signature: true }],
  contrat_alternance: ['signer', 'Employeur et apprenti', { pdf: true }],
  programme: ['donner', 'Stagiaire et entreprise', { pdf: true }],
  reglement: ['lire', 'Stagiaire', { formulaire: 'reglement' }],
  rgpd: ['lire', 'Stagiaire', { formulaire: 'reglement' }],
  handicap: ['remplir', 'Stagiaire', { formulaire: 'besoins' }],
  positionnement: ['remplir', 'Stagiaire', { questionnaire: 'positionnement' }],
  certification_info: ['donner', 'Stagiaire', { pdf: true }],
  convocation: ['donner', 'Stagiaire', { document: 'convocation' }],
  distanciel_modalites: ['donner', 'Stagiaire', { document: 'convocation' }],
  mallette: ['interne', 'Dirigeant / formateur', {}],
  emargement: ['signer', 'Stagiaires et formateur (chaque demi-journée)', { emargement: true }],
  journal_distanciel: ['interne', 'Formateur', { seance: true }],
  evaluation_acquis: ['remplir', 'Stagiaire', { questionnaire: 'quiz' }],
  eval_chaud: ['remplir', 'Stagiaire', { questionnaire: 'chaud' }],
  attestation: ['donner', 'Stagiaire', { document: 'attestation', paraphe: true }],
  certificat_realisation: ['donner', 'Financeur (signé et tamponné par l’organisme)', { document: 'certificat', paraphe: true }],
  facture: ['donner', 'Payeur', { facture: true }],
  visite_tuteur: ['interne', 'Tuteur / maître d’apprentissage', {}],
  eval_entreprise: ['remplir', 'Entreprise cliente', { questionnaire: 'entreprise' }],
  eval_financeur: ['remplir', 'Financeur', { questionnaire: 'financeur' }],
  eval_froid: ['remplir', 'Stagiaire', { questionnaire: 'froid' }],
  eval_contenus_apprentis: ['remplir', 'Apprentis', { questionnaire: 'chaud' }],
  coaching_qualification: ['interne', 'Dirigeant', {}],
}
export const LIBELLES = { donner: 'À donner', lire: 'À faire lire', signer: 'À faire signer', remplir: 'À faire remplir', interne: 'Interne' }

export function parcours(f, auj) {
  const c = controler(f, auj)
  const formulaires = lister('formulaire', (x) => x.formation === f.id)
  const signatures = lister('signature', (s) => s.formation === f.id && s.statut !== 'remplacee')
  const lignes = c.lignes.map((l) => {
    const [action, qui, outil] = ACTION[l.cle] || ['interne', '', {}]
    const frm = outil.formulaire ? formulaires.filter((x) => x.modele === outil.formulaire) : []
    const avancement = frm.length ? frm.reduce((s, x) => ({ fait: s.fait + x.destinataires.filter((p) => reponseDe(x.id, p)).length, total: s.total + x.destinataires.length }), { fait: 0, total: 0 }) : null
    const sig = outil.signature ? signatures.filter((s) => s.document === outil.document) : []
    return { ...l, action, actionLibelle: LIBELLES[action], destinataire: qui, outil, avancement, signatures: sig.map((s) => ({ id: s.id, statut: s.statut, signataire: s.signataire?.nom })) }
  })
  // Documents ajoutés par le dirigeant (PDF à lire, signer, remplir) hors liste réglementaire
  const libres = formulaires.filter((x) => !x.modele).map((x) => ({ cle: x.id, libelle: x.titre, action: x.action, actionLibelle: LIBELLES[x.action] || x.action, destinataire: `${x.destinataires.length} stagiaire(s)`, echeance: x.echeance, statut: x.destinataires.every((p) => reponseDe(x.id, p)) ? 'fait' : x.echeance && x.echeance < auj ? 'en_retard' : 'a_venir', avancement: { fait: x.destinataires.filter((p) => reponseDe(x.id, p)).length, total: x.destinataires.length }, outil: { formulaireId: x.id } }))
  const tout = [...lignes, ...libres]
  const par = Object.fromEntries(Object.keys(LIBELLES).map((k) => [k, tout.filter((l) => l.action === k)]))
  return { score: c.score, alertes: c.alertes, par, resume: Object.fromEntries(Object.keys(LIBELLES).map((k) => [k, { total: par[k].length, faits: par[k].filter((l) => l.statut === 'fait' || l.fait).length, retards: par[k].filter((l) => l.statut === 'en_retard').length }])) }
}
