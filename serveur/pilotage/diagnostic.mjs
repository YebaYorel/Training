// Diagnostic « organisme de formation à part entière » : chaque question qu'un contrôleur, un auditeur Qualiopi,
// un OPCO ou un client poserait est transformée en vérification, puis en action (tâche) si elle n'est pas remplie.
// Une vérification est automatique quand le Pilotage connaît la réponse ; sinon c'est toi qui la coches.
// Sources : code du travail et code de la consommation (Légifrance, vérifiés les 5 et 6 déc. 2026 via JusticeLibre),
// référentiel national qualité à 33 indicateurs (décret n° 2026-728 du 1er août 2026, en vigueur le 1er novembre 2026),
// RGPD, règlement IA (UE 2024/1689), service-public.gouv.fr. « Bonne pratique » quand rien ne l'impose.
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { lister, reglage, regler, tracer } from './entrepot.mjs'
import { organisme } from './session-docs.mjs'
import { synthese } from './qualite.mjs'
import { aujourdhui } from './qualiopi.mjs'

const rempli = (v) => !!v && !String(v).trim().startsWith('[')
const ilYa = (iso, jours) => iso && Date.parse(iso + 'T12:00:00Z') > Date.now() - jours * 86400000

export function verifications() {
  const o = organisme()
  const q = synthese()
  const formations = lister('formation', (f) => f.statut !== 'annulee')
  const particuliers = formations.some((f) => f.financement === 'particulier')
  const certifiantes = formations.some((f) => f.type === 'certifiante')
  const apprentissageEnPropre = formations.some((f) => f.type === 'apprentissage' && f.financement !== 'donneur-ordre')
  const sousTraitances = formations.filter((f) => f.type === 'sous-traitance' || f.financement === 'donneur-ordre')
  const annee = Number(aujourdhui().slice(0, 4))
  const auto = (cond) => (cond ? 'ok' : 'a_faire')
  return [
    { cle: 'nda', theme: 'Existence légale', titre: `BPF ${annee - 1} transmis (avant le 30 avril ${annee}, sauf report annoncé par l’administration)`, pourquoi: 'Sans bilan pédagogique et financier, ou avec un bilan sans activité, la déclaration d’activité devient caduque : vous ne pouvez plus vous présenter comme organisme de formation.', base: 'Art. L.6352-11, R.6352-23 et L.6351-6 c. trav.', manuel: true, module: 'administratif' },
    { cle: 'mentions', theme: 'Existence légale', titre: 'Mention « Cet enregistrement ne vaut pas agrément de l’État » sur les documents publics', pourquoi: 'Formule imposée à chaque mention du numéro de déclaration.', base: 'Art. L.6352-12 c. trav.', statut: 'ok', detail: 'Présente sur les factures, devis, conventions, livret et e-mails générés par le Pilotage.' },
    { cle: 'identite', theme: 'Existence légale', titre: 'Adresse du siège et représentant légal renseignés', pourquoi: 'Ils figurent obligatoirement sur la convention, le contrat, l’attestation et le certificat de réalisation.', base: 'Art. D.6353-1 et L.6353-4 c. trav.', statut: auto(rempli(o.adresse) && rempli(o.representant)), module: 'reglages' },
    { cle: 'contact', theme: 'Existence légale', titre: 'Une adresse e-mail de contact qui fonctionne', pourquoi: 'contact@yebaformations.re n’est pas actif : clients, stagiaires et OPCO doivent pouvoir vous écrire (réclamations, droits RGPD).', base: 'RNQ ind. 31 ; RGPD art. 12', statut: auto(rempli(o.email)), module: 'reglages' },
    { cle: 'site', theme: 'Existence légale', titre: 'Site en ligne avec mentions légales, politique de confidentialité et résultats publiés', pourquoi: 'L’information du public sur les prestations, délais d’accès et résultats est vérifiée à l’audit ; le site n’est pas actif aujourd’hui.', base: 'RNQ ind. 1 et 2 ; loi n° 2004-575 (LCEN) art. 6', manuel: true },
    { cle: 'qualiopi', theme: 'Certification', titre: 'Date de l’audit de surveillance Qualiopi notée dans l’agenda', pourquoi: 'La certification est obligatoire pour être financé par un OPCO, l’État, la Région, la Caisse des dépôts ou France Travail ; un audit de surveillance a lieu en cours de cycle (date sur votre certificat).', base: 'Art. L.6316-1 c. trav.', manuel: true },
    { cle: 'reglement', theme: 'Certification', titre: 'Règlement intérieur rédigé et remis aux stagiaires', pourquoi: 'Obligatoire pour tout organisme : santé, sécurité, discipline, représentation des stagiaires. Le Pilotage le joint au livret d’accueil.', base: 'Art. L.6352-3 c. trav.', statut: auto(rempli(o.reglementInterieur)), module: 'reglages' },
    { cle: 'formateur', theme: 'Certification', titre: 'Titres et qualités du formateur justifiés (CV, certifications)', pourquoi: 'L’organisme doit justifier des titres de toute personne qui forme, et du lien avec les formations réalisées.', base: 'Art. L.6352-1 c. trav. ; RNQ ind. 21', statut: auto(rempli(o.titresFormateur)), module: 'reglages' },
    { cle: 'handicap', theme: 'Certification', titre: 'Référent handicap désigné et joignable', pourquoi: 'Indiqué dans chaque convocation et livret ; demandes d’aménagement tracées.', base: 'RNQ ind. 26', statut: auto(rempli(o.referentHandicap)), module: 'reglages' },
    { cle: 'reclamations', theme: 'Certification', titre: 'Réclamations traitées (aucune ouverte depuis plus de 30 jours)', pourquoi: 'L’auditeur demande la preuve du recueil, du traitement et des suites données.', base: 'RNQ ind. 31', statut: auto(q.reclamationsOuvertes === 0), detail: `${q.reclamationsOuvertes} réclamation(s) ouverte(s)`, module: 'qualite' },
    { cle: 'amelioration', theme: 'Certification', titre: 'Plan d’amélioration à jour (aucune action en retard)', pourquoi: 'Les appréciations et réclamations doivent déboucher sur des actions mesurées.', base: 'RNQ ind. 32', statut: auto(q.actionsEnRetard === 0), detail: `${q.actionsEnRetard} action(s) en retard`, module: 'qualite' },
    { cle: 'violences', theme: 'Certification', titre: 'Prévention et traitement des violences, violences sexistes et sexuelles, harcèlement et discriminations : procédure écrite, contact identifié, stagiaires informés', pourquoi: 'Nouveau contenu de l’indicateur 12 depuis le 1er novembre 2026 : l’auditeur demandera la procédure et la preuve que les stagiaires la connaissent (livret, règlement intérieur).', base: 'RNQ ind. 12 (décret n° 2026-728 du 1er août 2026)', manuel: true, module: 'qualite' },
    { cle: 'analyse_risques', theme: 'Certification', titre: 'Analyse des risques sur la qualité des formations délivrées, revue au moins une fois par an', pourquoi: 'L’indicateur 32 demande désormais, en plus du plan d’amélioration, une analyse des risques (formateur absent, salle inaccessible, panne, financement refusé…) et ses parades.', base: 'RNQ ind. 32 (décret n° 2026-728 du 1er août 2026)', manuel: true, module: 'qualite' },
    { cle: 'apprentis_contenus', theme: 'Certification', titre: 'Apprentissage : évaluation des contenus et des enseignements par les apprentis, distincte de la satisfaction', pourquoi: 'Indicateur 33, créé au 1er novembre 2026, propre aux actions par apprentissage. En sous-traitance pour un CFA, c’est le CFA qui en répond.', base: 'RNQ ind. 33 (décret n° 2026-728 du 1er août 2026)', statut: apprentissageEnPropre ? 'a_faire' : 'non_concerne', module: 'formations' },
    { cle: 'veille', theme: 'Certification', titre: 'Veille tenue sur les 6 derniers mois (légale, métiers, pédagogique et technologique)', pourquoi: 'Trois indicateurs portent sur la veille et son exploitation.', base: 'RNQ ind. 23, 24 et 25', statut: auto(['legale', 'metiers', 'pedagogique'].every((c) => ilYa(q.veille[c], 183)) && ilYa(q.veille.technologique, 183)), detail: Object.entries(q.veille).map(([k, v]) => `${k} : ${v || 'jamais'}`).join(' · '), module: 'qualite' },
    { cle: 'appreciations', theme: 'Certification', titre: 'Appréciations recueillies auprès des entreprises et des financeurs, pas seulement des stagiaires', pourquoi: 'Le Pilotage propose désormais les questionnaires « entreprise » et « financeur ».', base: 'RNQ ind. 30', statut: auto(lister('questionnaire', (x) => ['entreprise', 'financeur'].includes(x.type)).length > 0), module: 'formations' },
    { cle: 'mediateur', theme: 'Contrats', titre: 'Médiateur de la consommation désigné (formations payées par des particuliers)', pourquoi: 'Un particulier doit pouvoir recourir gratuitement à un médiateur ; son nom figure au contrat.', base: 'Art. L.612-1 c. consommation', statut: particuliers ? auto(rempli(o.mediateur)) : rempli(o.mediateur) ? 'ok' : 'non_concerne', module: 'reglages' },
    { cle: 'abandon', theme: 'Contrats', titre: 'Conditions financières en cas d’abandon écrites', pourquoi: 'Mention obligatoire du contrat avec une personne physique, à peine de nullité.', base: 'Art. L.6353-4, 5° c. trav.', statut: particuliers ? auto(rempli(o.conditionsAbandon)) : rempli(o.conditionsAbandon) ? 'ok' : 'non_concerne', module: 'reglages' },
    { cle: 'cgv', theme: 'Contrats', titre: 'Conditions générales de vente rédigées et communiquées sur demande', pourquoi: 'Si vous en établissez, tout acheteur professionnel peut les demander ; elles cadrent annulation, report et paiement.', base: 'Art. L.441-1 c. commerce', manuel: true },
    { cle: 'marque_blanche', theme: 'Contrats', titre: 'Contrats de sous-traitance (marque blanche) signés avant chaque mission', pourquoi: 'Ils fixent qui émet les documents et interdisent toute trace de YEBA chez le centre donneur d’ordre.', base: 'Contrat ; RNQ ind. 27 (côté donneur d’ordre)', statut: sousTraitances.length ? auto(sousTraitances.every((f) => f.pieces?.contrat_mission?.fait)) : 'non_concerne', module: 'formations' },
    { cle: 'facture_electronique', theme: 'Argent', titre: 'Plateforme agréée de facturation électronique choisie', pourquoi: 'Réception obligatoire depuis le 1er septembre 2026 ; émission obligatoire pour les TPE-PME au 1er septembre 2027.', base: 'service-public.gouv.fr A18953', statut: auto(rempli(o.plateformeAgreee)), module: 'reglages' },
    { cle: 'tva', theme: 'Argent', titre: 'Régime de TVA confirmé avec l’expert-comptable', pourquoi: 'Franchise en base (art. 293 B du CGI, choisie le 22/09/2026) ou exonération des formations professionnelles (art. 261-4-4° a du CGI, sur attestation) : à revoir si le chiffre d’affaires approche le seuil de la franchise.', base: 'CGI art. 293 B et 261-4-4° a — à confirmer par l’expert-comptable', manuel: true },
    { cle: 'opco', theme: 'Argent', titre: 'Chaque dossier OPCO suivi jusqu’au paiement', pourquoi: 'Enveloppes limitées : un dossier oublié, c’est une facture impayée.', base: 'Bonne pratique', statut: auto(!lister('priseEnCharge', (p) => p.statut === 'deposee' && p.dateDepot && !ilYa(p.dateDepot, 45)).length), module: 'administratif' },
    { cle: 'rgpd', theme: 'Données et IA', titre: 'Registre des traitements RGPD tenu (stagiaires, prospects, Pilotage)', pourquoi: 'Le traitement des stagiaires n’est pas occasionnel : le registre est dû même sous 250 salariés.', base: 'RGPD art. 30.5', manuel: true },
    { cle: 'ia_act', theme: 'Données et IA', titre: 'Maîtrise de l’IA documentée (vous et vos clients)', pourquoi: 'Depuis le 2 février 2025, fournisseurs et déployeurs d’IA veillent au niveau de maîtrise de l’IA de leur personnel ; le Pilotage utilise de l’IA (Claude) pour le séquençage et l’analyse des audits.', base: 'Règlement (UE) 2024/1689, art. 4', manuel: true },
    { cle: 'email_domaine', theme: 'Données et IA', titre: 'Domaine d’envoi authentifié (SPF, DKIM, DMARC) pour les campagnes', pourquoi: 'Envoyer depuis une adresse gmail.com via Brevo fait échouer DMARC : les e-mails finissent en spam.', base: 'Bonne pratique (exigences Google et Yahoo pour les expéditeurs)', manuel: true },
    { cle: 'rc_pro', theme: 'Risques', titre: 'Assurance responsabilité civile professionnelle', pourquoi: 'Pas d’obligation générale pour un organisme de formation, mais souvent exigée par les clients et donneurs d’ordre.', base: 'Bonne pratique — vérifier les exigences de vos contrats', manuel: true },
    { cle: 'lieux', theme: 'Risques', titre: 'Lieux loués accessibles (attestation d’accessibilité demandée à l’hôtel ou à la salle)', pourquoi: 'Une personne en fauteuil doit pouvoir suivre une session inter.', base: 'RNQ ind. 26 ; réglementation des ERP', manuel: true },
    { cle: 'carif', theme: 'Développement', titre: 'Offre référencée auprès du Carif-Oref de La Réunion', pourquoi: 'Visibilité auprès des prescripteurs (France Travail, missions locales, Cap emploi).', base: 'Bonne pratique', manuel: true },
    { cle: 'edof', theme: 'Développement', titre: 'EDOF (Mon Compte Formation)', pourquoi: 'Seules sont éligibles au CPF les formations certifiantes (RNCP, RS, blocs de compétences), les bilans de compétences et la VAE.', base: 'Art. L.6323-6 c. trav. (version du 27 juin 2026)', statut: certifiantes || formations.some((f) => ['bilan', 'vae'].includes(f.type)) ? 'a_faire' : 'non_concerne' },
  ].map((v) => {
    if (!v.manuel) return v
    const etat = reglage('diagnostic', {})[v.cle]
    return { ...v, statut: etat?.ok ? 'ok' : 'a_faire', coche: etat || null }
  })
}

export function cocher(cle, ok, note = '') {
  const v = verifications().find((x) => x.cle === cle)
  if (!v?.manuel) throw Object.assign(new Error('Cette vérification est automatique.'), { code: 400 })
  const d = reglage('diagnostic', {})
  d[cle] = { ok: !!ok, date: aujourdhui(), note: String(note).slice(0, 300) }
  regler('diagnostic', d)
  tracer('diagnostic.coche', { cle, ok: !!ok }, 'dirigeant')
  return d[cle]
}

/* ---------- Équipe d'agents (dossier .claude/agents) : lecture seule ---------- */
const DOSSIER_AGENTS = () => resolve(process.env.PILOTAGE_AGENTS || '.claude/agents')

export function agents() {
  const dossier = DOSSIER_AGENTS()
  if (!existsSync(dossier)) return []
  return readdirSync(dossier)
    .filter((n) => /^yeba-[a-z0-9-]+\.md$/.test(n))
    .sort()
    .map((n) => {
      const brut = readFileSync(join(dossier, n), 'utf8').slice(0, 60000)
      const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(brut)
      const entete = Object.fromEntries((m?.[1] || '').split('\n').map((l) => /^([a-z_-]+):\s*(.*)$/i.exec(l)).filter(Boolean).map((x) => [x[1], x[2].trim()]))
      return { id: n.replace(/\.md$/, ''), nom: entete.name || n, description: entete.description || '', outils: entete.tools || '', consignes: (m?.[2] || brut).trim() }
    })
}
