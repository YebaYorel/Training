// Documents de session : convention, contrat individuel, convocation, livret d'accueil, attestation de fin de
// formation, certificat de réalisation. Rédigés depuis la fiche de la formation ; rien n'est inventé :
// une information absente est affichée en rouge « à compléter » et bloque l'envoi et la signature.
//
// Bases (vérifiées sur Légifrance via JusticeLibre, 5 déc. 2026) :
//   • convention : art. L.6353-1 c. trav. ; contenu obligatoire si financement OPCO, État, Région… : art. D.6353-1
//     (intitulé, objectif, contenu, moyens, durée et période, taux de distanciel, modalités de déroulement, de suivi
//     et de sanction ; prix et modalités de règlement) ;
//   • contrat avec une personne physique : art. L.6353-3 à L.6353-7 (mentions à peine de nullité : L.6353-4 ;
//     rétractation 10 jours : L.6353-5 ; aucun paiement avant, 30 % maximum ensuite : L.6353-6) ;
//   • attestation : l'ancien art. L.6353-1 (version 2016-2018) n'est plus au code depuis 2019 ; elle reste demandée
//     par les financeurs et sert de preuve (RNQ indicateur 11) ;
//   • certificat de réalisation : modèle ministériel diffusé par les DREETS (engagement de conservation 3 ans) ;
//     un OPCO peut imposer le sien.
// Accessibilité : version « grands caractères » (gros=1), structure titrée, tableaux à en-têtes, texte pour lecture
// à voix haute (enTexte). Marque blanche : aucun nom ni logo YEBA ; seuls convocation et livret, au nom du centre.
import { lire, reglage } from './entrepot.mjs'
import { html as h } from './securite.mjs'
import { page } from './documents.mjs'
import { VENDEUR_DEFAUT, heuresRealisees, lignesPour, totaux } from './facturation.mjs'
import { FINANCEMENTS, MODALITES, aujourdhui, bornes } from './qualiopi.mjs'

export const DOCUMENTS = {
  convention: { titre: 'Convention de formation', parPersonne: false, signable: true, piece: 'convention' },
  contrat: { titre: 'Contrat de formation professionnelle', parPersonne: true, signable: true, piece: 'contrat_individuel' },
  convocation: { titre: 'Convocation', parPersonne: true, piece: 'convocation' },
  livret: { titre: 'Livret d’accueil', parPersonne: false },
  attestation: { titre: 'Attestation de fin de formation', parPersonne: true, piece: 'attestation' },
  certificat: { titre: 'Certificat de réalisation', parPersonne: true, piece: 'certificat_realisation' },
}

const vide = (v) => v === undefined || v === null || String(v).trim() === '' || String(v).trim().startsWith('[')
const dfr = (iso) => (iso ? new Date(iso + 'T12:00:00Z').toLocaleDateString('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '')
const dcourt = (iso) => (iso ? new Date(iso + 'T12:00:00Z').toLocaleDateString('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }) : '')
const eur = (n) => (Number(n) || 0).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })
const plus = (iso, n) => {
  const d = new Date(iso + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export const sousTraitance = (f) => f.type === 'sous-traitance' || f.financement === 'donneur-ordre'
export const organisme = () => ({ ...VENDEUR_DEFAUT, ...reglage('vendeur', {}) })

/** Documents utiles pour CETTE formation (marque blanche / sous-traitance : le centre émet les pièces contractuelles). */
export function documentsApplicables(f) {
  if (sousTraitance(f) || f.marqueBlanche) return ['convocation', 'livret']
  const liste = ['convocation', 'livret', 'attestation']
  if (f.financement === 'particulier') liste.unshift('contrat')
  else if (f.financement !== 'cpf') liste.unshift('convention')
  if (['opco', 'cpf', 'france-travail', 'region'].includes(f.financement)) liste.push('certificat')
  return liste
}

/** Nature de l'action au sens de l'art. L.6313-1 c. trav. */
const NATURES = { formation: 'Action de formation', bilan: 'Bilan de compétences', vae: 'Action permettant de faire valider les acquis de l’expérience', apprentissage: 'Action de formation par apprentissage' }
const nature = (f) => (f.type === 'bilan' ? 'bilan' : f.type === 'vae' ? 'vae' : f.type === 'apprentissage' ? 'apprentissage' : 'formation')

function tauxDistanciel(f) {
  if (f.modalite === 'presentiel' || !f.modalite) return 0
  if (f.modalite === 'distanciel') return 100
  return f.tauxDistanciel ?? null
}

/** Ce qui manque pour produire le document sans rien supposer. Liste vide = document complet. */
export function manques(type, f, p = null) {
  const o = organisme()
  const m = []
  const { debut, fin } = bornes(f)
  const ajouter = (cond, txt) => cond && m.push(txt)
  ajouter(vide(f.intitule), 'Intitulé de la formation')
  ajouter(!debut, 'Dates de la formation (journées)')
  const joursSansHoraire = (f.jours || []).filter((j) => !j.absente && !j.heures && (!j.debut || !j.fin))
  if (['convention', 'contrat', 'convocation', 'livret'].includes(type)) ajouter(joursSansHoraire.length > 0, `Horaires de ${joursSansHoraire.length} journée(s) (jamais supposés)`)
  if (type === 'convocation' || type === 'livret') ajouter(f.modalite !== 'distanciel' && vide(f.lieu), 'Lieu de la formation')
  if (type === 'convocation' || type === 'livret') ajouter(f.modalite !== 'presentiel' && vide(f.lienVisio), 'Lien de la classe virtuelle')
  ajouter(vide(o.adresse), 'Adresse de l’organisme (Réglages)')
  if (['convention', 'contrat', 'attestation', 'certificat'].includes(type)) ajouter(vide(o.representant), 'Nom du représentant légal (Réglages)')
  if (['convocation', 'livret', 'contrat'].includes(type)) ajouter(vide(o.email) && vide(o.telephone), 'Moyen de contact de l’organisme : e-mail ou téléphone (Réglages)')
  if (['convocation', 'livret'].includes(type)) ajouter(vide(o.referentHandicap), 'Référent handicap (Réglages)')
  if (type === 'convention' || type === 'contrat') {
    ajouter(!(f.objectifs || []).length, 'Objectifs pédagogiques')
    ajouter(vide(f.contenu), 'Contenu / programme de l’action')
    ajouter(vide(f.moyens), 'Moyens pédagogiques et techniques')
    ajouter(!heuresRealisees(f), 'Durée en heures')
    ajouter(tauxDistanciel(f) === null, 'Part de distanciel (%) pour une formation mixte')
    ajouter(!f.tarif?.montant, 'Prix (tarif)')
  }
  if (type === 'convention') {
    ajouter(vide(f.client?.nom), 'Nom de l’entreprise cliente')
    ajouter(vide(f.client?.adresse), 'Adresse de l’entreprise cliente')
  }
  if (type === 'contrat') {
    ajouter(vide(f.prerequis), 'Niveau de connaissances préalables requis (L.6353-4, 2°)')
    ajouter(vide(o.titresFormateur), 'Diplômes, titres ou références du formateur (Réglages ; L.6353-4, 4°)')
    ajouter(vide(o.conditionsAbandon), 'Conditions financières en cas d’abandon ou de cessation anticipée (Réglages ; L.6353-4, 5°)')
    ajouter(vide(o.mediateur), 'Médiateur de la consommation (Réglages ; art. L.612-1 c. consommation)')
  }
  if (type === 'livret') ajouter(vide(o.reglementInterieur), 'Texte du règlement intérieur (Réglages ; art. L.6352-3)')
  if (DOCUMENTS[type]?.parPersonne) ajouter(!p, 'Stagiaire concerné')
  if (type === 'attestation' || type === 'certificat') {
    ajouter(fin && fin > aujourdhui(), 'La formation n’est pas terminée')
  }
  if (type === 'attestation' && p) ajouter(!f.suivi?.[p.id]?.resultat, `Résultat de l’évaluation des acquis de ${p.nom}`)
  return m
}

const manque = (txt) => `<span class="manque">à compléter : ${h(txt)}</span>`
const val = (v, txt) => (vide(v) ? manque(txt) : h(v))

function tableauJours(f) {
  const jours = (f.jours || []).filter((j) => !j.absente)
  if (!jours.length) return `<p>${manque('journées de formation')}</p>`
  return `<table><thead><tr><th scope="col">Date</th><th scope="col">Horaires</th><th scope="col">Pauses</th></tr></thead><tbody>${jours
    .map((j) => `<tr><td>${h(dfr(j.date))}</td><td>${j.debut && j.fin ? `${h(j.debut)} – ${h(j.fin)}` : j.heures ? `${h(j.heures)} h` : manque('horaires')}</td><td>${j.pauses ? h(j.pauses.replace(/,/g, ', ').replace(/-/g, ' – ')) : 'aucune indiquée'}</td></tr>`)
    .join('')}</tbody></table>`
}

const periode = (f) => {
  const { debut, fin } = bornes(f)
  if (!debut) return manque('dates')
  return debut === fin ? `le ${h(dcourt(debut))}` : `du ${h(dcourt(debut))} au ${h(dcourt(fin))}`
}
const lieu = (f) => (f.modalite === 'distanciel' ? 'À distance (classe virtuelle)' : val(f.lieu, 'lieu') + (f.modalite === 'mixte' ? ' et à distance (classe virtuelle)' : ''))

function identiteOrganisme(o) {
  return `<b>${h(o.nom)}</b><br>${val(o.adresse, 'adresse')}<br>SIRET ${h(o.siret)}<br>Déclaration d’activité n° ${h(o.nda)} auprès du préfet de région de ${h(o.ndaRegion)}${o.qualiopi ? `<br>Certification Qualiopi n° ${h(o.qualiopi)} (actions de formation)` : ''}<br>Représenté par ${val(o.representant, 'représentant légal')}${o.qualite ? `, ${h(o.qualite)}` : ''}`
}

/** Pied de page commun : identité de l'émetteur, ou rien de YEBA en marque blanche. */
function pied(f, o) {
  if (sousTraitance(f) || f.marqueBlanche) return f.centre?.nom ? `Document remis pour le compte de ${h(f.centre.nom)}` : ''
  return `${h(o.nom)} — SIRET ${h(o.siret)} — NDA ${h(o.nda)} (cet enregistrement ne vaut pas agrément de l’État)${o.adresse && !vide(o.adresse) ? ' — ' + h(o.adresse) : ''}`
}
const optionsPage = (f, o, gros) => {
  const blanche = sousTraitance(f) || !!f.marqueBlanche
  return { marque: !blanche, entete: blanche ? f.centre?.nom || 'Votre formation' : '', pied: pied(f, o), gros }
}

function prix(f) {
  const lignes = lignesPour(f)
  const { ht } = totaux(lignes)
  return { lignes, ht }
}

/* ---------- Convention (art. L.6353-1 et D.6353-1) ---------- */
function convention(f, o, signature) {
  const { lignes, ht } = prix(f)
  const taux = tauxDistanciel(f)
  const delai = Number(reglage('delaiPaiementJours', 30))
  return `<h1>Convention de formation professionnelle</h1>
<p>Établie en application des articles L.6353-1 et D.6353-1 du code du travail.</p>
<div class="deux"><div class="carte"><h2 style="margin-top:0">L’organisme de formation</h2>${identiteOrganisme(o)}</div>
<div class="carte"><h2 style="margin-top:0">L’entreprise</h2><b>${val(f.client?.nom, 'raison sociale')}</b><br>${val(f.client?.adresse, 'adresse')}${f.client?.siret ? `<br>SIRET ${h(f.client.siret)}` : ''}<br>Représentée par ${val(f.client?.contact, 'représentant')}</div></div>
<h2>Article 1 — Objet</h2><p>L’organisme de formation organise l’action suivante : <b>${h(f.intitule)}</b>.<br>Nature de l’action (art. L.6313-1 c. trav.) : <b>${NATURES[nature(f)]}</b>.</p>
<h2>Article 2 — Objectifs et contenu</h2><ul>${(f.objectifs || []).map((x) => `<li>${h(x)}</li>`).join('') || `<li>${manque('objectifs')}</li>`}</ul><p><b>Contenu :</b> ${val(f.contenu, 'contenu ou programme')}</p>
<h2>Article 3 — Moyens, durée, période, lieu</h2><p><b>Moyens pédagogiques et techniques :</b> ${val(f.moyens, 'moyens')}<br><b>Durée :</b> ${h(heuresRealisees(f))} heures, ${periode(f)}<br><b>Modalité :</b> ${h(MODALITES[f.modalite] || 'Présentiel')} — part des enseignements à distance : <b>${taux === null ? manque('pourcentage') : taux + ' %'}</b><br><b>Lieu :</b> ${lieu(f)}<br><b>Effectif :</b> ${h((f.apprenants || []).length || f.effectif || '')} stagiaire(s)</p>
${tableauJours(f)}
<h2>Article 4 — Déroulement, suivi et sanction</h2><p><b>Positionnement</b> avant la formation ; <b>suivi</b> par feuilles d’émargement signées par demi-journée${f.modalite !== 'presentiel' ? ' et journal des séances à distance (connexions, durées, activités)' : ''} ; <b>évaluation des acquis</b> par ${h(f.modalitesEvaluation || 'quiz et grille critériée')} ; <b>sanction</b> : attestation de fin de formation mentionnant les objectifs, la nature, la durée et les résultats de l’évaluation des acquis${['opco', 'france-travail', 'region'].includes(f.financement) ? ', et certificat de réalisation' : ''}.</p>
<h2>Article 5 — Prix et modalités de règlement</h2>
<table><thead><tr><th scope="col">Désignation</th><th scope="col" class="n">Quantité</th><th scope="col" class="n">Prix unitaire</th><th scope="col" class="n">Total</th></tr></thead><tbody>${lignes.map((l) => `<tr><td>${h(l.designation)}</td><td class="n">${h(l.quantite)} ${h(l.unite)}</td><td class="n">${eur(l.prixUnitaire)}</td><td class="n">${eur(l.quantite * l.prixUnitaire)}</td></tr>`).join('')}<tr class="total"><td colspan="3">Total net à payer</td><td class="n">${eur(ht)}</td></tr></tbody></table>
<p>${h(o.tva || '')}. Financement : ${h(FINANCEMENTS[f.financement] || '')}. Paiement à ${delai} jours à réception de la facture${f.priseEnCharge?.subrogation ? ', directement par l’OPCO pour la part prise en charge (subrogation de paiement) ; le reste à charge éventuel est réglé par l’entreprise' : ''}.</p>
<h2>Article 6 — Accessibilité</h2><p>Toute personne en situation de handicap peut demander un aménagement, sans avoir à en préciser la nature : référent handicap ${val(o.referentHandicap, 'référent')}${o.referentContact ? ` (${h(o.referentContact)})` : ''}.</p>
<h2>Article 7 — Données personnelles</h2><p>Les données des stagiaires sont traitées par l’organisme pour la gestion administrative et pédagogique de la formation (exécution du contrat et obligations légales), conservées le temps nécessaire aux preuves exigées par les financeurs et la certification, et ne sont jamais vendues. Droits d’accès, de rectification et d’effacement : ${val(o.email, 'e-mail de contact')}.</p>
${blocSignatures(f, o, signature, f.client?.contact ? `${f.client.contact} pour ${f.client.nom || 'l’entreprise'}` : 'Pour l’entreprise')}`
}

/* ---------- Contrat avec une personne physique (L.6353-3 à L.6353-7) ---------- */
function contrat(f, o, p, signature) {
  const { ht } = prix(f)
  return `<h1>Contrat de formation professionnelle</h1>
<p>Conclu en application des articles L.6353-3 à L.6353-7 du code du travail, entre :</p>
<div class="deux"><div class="carte">${identiteOrganisme(o)}</div><div class="carte"><b>${h(p?.nom)}</b><br>ci-après « le stagiaire »</div></div>
<h2>Article 1 — Objet, nature, durée, effectif</h2><p><b>${h(f.intitule)}</b> — ${NATURES[nature(f)]}.<br>Durée : <b>${h(heuresRealisees(f))} heures</b>, ${periode(f)}. Lieu : ${lieu(f)}. Effectif : ${h((f.apprenants || []).length || f.effectif || '')} stagiaire(s).</p>
<p><b>Objectifs :</b></p><ul>${(f.objectifs || []).map((x) => `<li>${h(x)}</li>`).join('')}</ul><p><b>Programme :</b> ${val(f.contenu, 'programme')}</p>
${tableauJours(f)}
<h2>Article 2 — Niveau requis</h2><p>${val(f.prerequis, 'prérequis')}</p>
<h2>Article 3 — Conditions de déroulement</h2><p>Modalité : ${h(MODALITES[f.modalite] || 'Présentiel')}. Moyens pédagogiques et techniques : ${val(f.moyens, 'moyens')}. Contrôle des connaissances : ${h(f.modalitesEvaluation || 'quiz et grille critériée')}. Sanction : attestation de fin de formation.</p>
<h2>Article 4 — Formateur</h2><p>${val(o.titresFormateur, 'diplômes, titres ou références')}</p>
<h2>Article 5 — Délai de rétractation</h2><p>Dans le délai de <b>dix jours</b> à compter de la signature du présent contrat, le stagiaire peut se rétracter par lettre recommandée avec avis de réception (art. L.6353-5).</p>
<h2>Article 6 — Prix et paiement</h2><p>Prix total : <b>${eur(ht)}</b> (${h(o.tva || '')}). Aucune somme ne peut être exigée avant la fin du délai de rétractation ; ensuite, un premier paiement ne peut dépasser 30 % du prix ; le solde est échelonné au fur et à mesure du déroulement de la formation (art. L.6353-6).</p>
<h2>Article 7 — Abandon ou cessation anticipée</h2><p>${val(o.conditionsAbandon, 'conditions financières')}</p>
<h2>Article 8 — Médiation, accessibilité, données personnelles</h2><p>En cas de litige, le stagiaire peut recourir gratuitement au médiateur de la consommation : ${val(o.mediateur, 'médiateur')}. Aménagement possible pour les personnes en situation de handicap : ${val(o.referentHandicap, 'référent handicap')}. Données personnelles : gestion de la formation, droits d’accès et d’effacement auprès de ${val(o.email || o.telephone, 'contact')}.</p>
${blocSignatures(f, o, signature, p?.nom || 'Le stagiaire')}`
}

function blocSignatures(f, o, signature, libelleClient) {
  const org = signature?.organisme
  const cli = signature?.signe
  return `<div class="deux">
<div class="signature"><b>Pour l’organisme de formation</b><br>${h(o.representant || '')}<br>${org ? `Signé électroniquement le ${h(new Date(org.date).toLocaleString('fr-FR', { timeZone: 'Indian/Reunion' }))} (heure de La Réunion), après authentification à deux facteurs.${org.images ? `<br>${org.images}` : ''}` : '<br>Date et signature :<br><br><br>'}</div>
<div class="signature"><b>${h(libelleClient)}</b><br>${cli ? `Signé électroniquement par <b>${h(cli.nom)}</b> le ${h(new Date(cli.date).toLocaleString('fr-FR', { timeZone: 'Indian/Reunion' }))} (heure de La Réunion).${cli.trace ? `<br><img alt="Signature manuscrite de ${h(cli.nom)}" src="${cli.trace}" style="max-height:80px">` : ''}` : '<br>Date, signature (et cachet pour une entreprise) :<br><br><br>'}</div></div>`
}

/* ---------- Convocation ---------- */
function convocation(f, o, p) {
  const blanche = sousTraitance(f) || !!f.marqueBlanche
  return `<h1>Convocation à la formation</h1>
<p>${p ? `Bonjour <b>${h(p.nom)}</b>,` : 'Bonjour,'}</p>
<p>Vous êtes inscrit(e) à la formation <b>${h(f.intitule)}</b>, ${periode(f)}.</p>
<h2>Quand ?</h2>${tableauJours(f)}
<h2>Où ?</h2><p style="font-size:1.15em"><b>${lieu(f)}</b></p>${f.modalite !== 'presentiel' ? `<p>Lien de connexion : ${val(f.lienVisio, 'lien')}<br>Testez votre micro et votre caméra la veille.</p>` : ''}
${f.materiel ? `<h2>À prévoir</h2><p>${h(f.materiel)}</p>` : ''}
<h2>Besoin d’un aménagement ?</h2><p>Si vous avez besoin d’un aménagement (handicap, trouble, contrainte), dites-le simplement, sans avoir à en expliquer la raison${blanche ? ' à votre organisme de formation' : ` : ${val(o.referentHandicap, 'référent handicap')}${o.referentContact ? `, ${h(o.referentContact)}` : ''}`}.</p>
${blanche ? '' : `<h2>Une question ?</h2><p>${h(o.representant || o.nom)} — ${[o.telephone, o.email].filter((x) => !vide(x)).map(h).join(' — ') || manque('contact')}</p>
<p>Le livret d’accueil et le règlement intérieur vous sont remis avec cette convocation.</p>`}
<p>À très bientôt !</p>`
}

/* ---------- Livret d'accueil ---------- */
function livret(f, o) {
  const blanche = sousTraitance(f) || !!f.marqueBlanche
  const ri = String(o.reglementInterieur || '')
  return `<h1>Livret d’accueil</h1><p style="font-size:1.15em">Bienvenue à la formation <b>${h(f.intitule)}</b> !</p>
${blanche ? '' : `<h2>Qui sommes-nous ?</h2><p><b>${h(o.nom)}</b>, organisme de formation déclaré sous le n° ${h(o.nda)} (cet enregistrement ne vaut pas agrément de l’État)${o.qualiopi ? `, certifié Qualiopi n° ${h(o.qualiopi)} au titre des actions de formation` : ''}.</p>`}
<h2>Votre formation</h2><p>${periode(f)} — ${lieu(f)} — ${h(heuresRealisees(f))} heures.</p>${tableauJours(f)}
${(f.objectifs || []).length ? `<h3>À la fin, vous saurez :</h3><ul>${f.objectifs.map((x) => `<li>${h(x)}</li>`).join('')}</ul>` : ''}
<h2>Comment se passe la formation ?</h2><ol><li><b>Avant :</b> un questionnaire de positionnement, pour partir de vos besoins.</li><li><b>Pendant :</b> des exercices concrets, des quiz sur votre téléphone (QR code), une feuille d’émargement par demi-journée.</li><li><b>À la fin :</b> une évaluation des acquis, un questionnaire de satisfaction et une attestation.</li><li><b>Un mois après :</b> un court questionnaire pour savoir ce que vous avez mis en pratique.</li></ol>
${blanche ? '' : `<h2>Vos interlocuteurs</h2><p><b>Responsable et formateur :</b> ${val(o.representant, 'nom')} — ${[o.telephone, o.email].filter((x) => !vide(x)).map(h).join(' — ') || manque('contact')}<br><b>Référent handicap :</b> ${val(o.referentHandicap, 'référent')}${o.referentContact ? ` — ${h(o.referentContact)}` : ''}</p>`}
<h2>Accessibilité</h2><p>Supports en grands caractères sur demande, version audio, pauses adaptées, place réservée : demandez ce qui vous aide, sans avoir à vous justifier. Votre demande reste confidentielle.</p>
<h2>Une réclamation, une suggestion ?</h2><p>Parlez-en au formateur, ou écrivez à ${val(o.email, 'e-mail')}. Chaque réclamation est enregistrée, reçoit une réponse et peut donner lieu à une action d’amélioration.</p>
<h2>Vos données personnelles</h2><p>Elles servent uniquement à gérer votre formation (inscription, émargement, évaluations, attestation) et à répondre aux contrôles des financeurs et de la certification. Vous pouvez y accéder, les corriger ou demander leur effacement${vide(o.email) ? '' : ` en écrivant à ${h(o.email)}`}, et saisir la CNIL (cnil.fr).</p>
${blanche ? '' : `<h2 style="page-break-before:always">Règlement intérieur</h2>${ri.trim() ? ri.split(/\n{2,}/).map((x) => `<p>${h(x).replace(/\n/g, '<br>')}</p>`).join('') : `<p>${manque('texte du règlement intérieur (art. L.6352-3 : santé, sécurité, discipline, représentation des stagiaires)')}</p>`}`}`
}

/* ---------- Attestation de fin de formation ---------- */
const RESULTATS = { acquis: 'Objectifs atteints', partiel: 'Objectifs partiellement atteints', non_acquis: 'Objectifs non atteints à l’issue de la formation' }
export const heuresSuivies = (f, p) => Math.max(0, Math.round((heuresRealisees(f) - Number(f.suivi?.[p?.id]?.absenceHeures || 0)) * 100) / 100)

function attestation(f, o, p) {
  const s = f.suivi?.[p?.id] || {}
  return `<h1>Attestation de fin de formation</h1>
<p>Je soussigné(e) ${val(o.representant, 'représentant')}${o.qualite ? `, ${h(o.qualite)}` : ''} de ${h(o.nom)}, atteste que :</p>
<p style="font-size:1.2em"><b>${h(p?.nom)}</b>${p?.entreprise ? `, ${h(p.entreprise)}` : ''}</p>
<p>a suivi l’action <b>${h(f.intitule)}</b> (${NATURES[nature(f)].toLowerCase()}), ${periode(f)}, pour une durée de <b>${h(heuresSuivies(f, p))} heures</b> sur ${h(heuresRealisees(f))} heures prévues.</p>
<h2>Objectifs de la formation</h2><ul>${(f.objectifs || []).map((x) => `<li>${h(x)}</li>`).join('') || '<li>—</li>'}</ul>
<h2>Résultat de l’évaluation des acquis</h2><p><b>${s.resultat ? h(RESULTATS[s.resultat]) : manque('résultat')}</b>${s.commentaire ? `<br>${h(s.commentaire)}` : ''}</p>
<p>Fait à ${val(o.ville, 'ville')}, le ${h(dcourt(aujourdhui()))}.</p>
<div class="signature"><b>${h(o.representant || '')}</b><br>Signature et cachet :<br><br><br></div>`
}

/* ---------- Certificat de réalisation (modèle ministériel) ---------- */
function certificat(f, o, p) {
  const { debut, fin } = bornes(f)
  const n = nature(f)
  return `<h1>Certificat de réalisation</h1>
<p>Je soussigné(e) <b>${val(o.representant, 'représentant légal')}</b>, représentant légal du dispensateur de l’action concourant au développement des compétences <b>${h(o.nom)}</b>, atteste que :</p>
<p style="font-size:1.2em"><b>${h(p?.nom)}</b>${p?.entreprise ? `, salarié(e) de l’entreprise <b>${h(p.entreprise)}</b>` : ''}</p>
<p>a suivi l’action <b>${h(f.intitule)}</b></p>
<p>Nature de l’action concourant au développement des compétences :</p>
<p class="cases">${Object.entries(NATURES).map(([k, v]) => `<span>${k === n ? '☒' : '☐'} ${h(v)}</span>`).join('<br>')}</p>
<p>qui s’est déroulée du <b>${h(dcourt(debut))}</b> au <b>${h(dcourt(fin))}</b>, pour une durée de <b>${h(heuresRealisees(f))} heures</b>.</p>
<p><b>Assiduité du stagiaire : ${h(heuresSuivies(f, p))} heures réalisées.</b>${f.modalite !== 'presentiel' ? '<br>Pour la partie à distance : réalisation des activités pédagogiques et temps estimé pour les réaliser.' : ''}</p>
<p>Sans préjudice des délais imposés par les règles fiscales, comptables ou commerciales, je m’engage à conserver l’ensemble des pièces justificatives qui ont permis d’établir le présent certificat pendant une durée de 3 ans à compter de la fin de l’année du dernier paiement. En cas de cofinancement des fonds européens, la durée de conservation est étendue conformément aux obligations conventionnelles spécifiques.</p>
<p>Fait à ${val(o.ville, 'ville')}, le ${h(dcourt(aujourdhui()))}.</p>
<div class="signature"><b>Cachet et signature du responsable du dispensateur de formation</b><br>${h(o.representant || '')}<br><br><br></div>`
}

/** Produit le document HTML. `signature` : preuve de signature électronique à faire figurer (convention, contrat). */
export function produire(type, f, p = null, { gros = false, signature = null } = {}) {
  if (!DOCUMENTS[type]) throw Object.assign(new Error('Document inconnu.'), { code: 404 })
  if (!documentsApplicables(f).includes(type)) throw Object.assign(new Error('Ce document ne s’applique pas à cette formation (marque blanche, financement ou sous-traitance).'), { code: 409 })
  const o = organisme()
  const corps = { convention: () => convention(f, o, signature), contrat: () => contrat(f, o, p, signature), convocation: () => convocation(f, o, p), livret: () => livret(f, o), attestation: () => attestation(f, o, p), certificat: () => certificat(f, o, p) }[type]()
  const titre = `${DOCUMENTS[type].titre} — ${f.intitule}${p ? ' — ' + p.nom : ''}`
  return page(titre, corps, optionsPage(f, o, gros))
}

/** Version texte (lecture à voix haute, lecteurs d'écran, SMS). */
export function enTexte(contenu) {
  return String(contenu)
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<title[\s\S]*?<\/title>/gi, '')
    .replace(/<img[^>]*alt="([^"]*)"[^>]*>/gi, ' $1 ')
    .replace(/<(br|\/p|\/h[1-6]|\/li|\/tr|\/div|\/header|\/footer)[^>]*>/gi, '\n')
    .replace(/<\/t[dh]>/gi, ' ; ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[☐]/g, 'case vide :')
    .replace(/[☒]/g, 'case cochée :')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim()
}

/** Personne d'une formation (seulement si elle y est inscrite : pas de document pour un tiers). */
export function personneDe(f, personneId) {
  if (!personneId) return null
  if (!(f.apprenants || []).includes(personneId)) throw Object.assign(new Error('Cette personne n’est pas inscrite à la formation.'), { code: 404 })
  return lire('personne', personneId)
}

export const finRetractation = (dateIso) => plus(dateIso.slice(0, 10), 10)
