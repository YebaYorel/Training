# Feuille de route du Pilotage : ce qui manque pour un organisme de formation d'une seule personne

État au 5 décembre 2026. Méthode : chaque besoin réglementaire ou métier d'un organisme de formation (OF)
a été confronté au code (`serveur/pilotage/*.mjs`, `site/pilotage/src/*.jsx`), puis aux logiciels du
marché (Digiforma, Dendreo). Rien n'est construit sans l'accord d'Aurélien.

## Déjà en place (pour mémoire)

Questionnaires et quiz en direct par QR (permanent par formation, général pour la salle), évaluations
à chaud et à froid, positionnement, émargement photo, contrôle des pièces Qualiopi par session
(`qualiopi.mjs` : convention, attestation, certificat de réalisation, règlement intérieur…), CRM par
formation, factures et devis, audit enregistré → devis, séquençage d'un référentiel, journal chaîné,
file « À valider ».

**Construit le 5 décembre 2026** (détail dans `README.md`, section « Plateforme de centre de formation ») :
priorité 1 entière (n° 1 à 7, la signature étant une signature simple interne ; Yousign reste à brancher)
et priorité 2 n° 8 à 12 et 14. La n° 13 (marque blanche) était déjà en place ; le n° 18 est l'écran « Projets ».
Restent : n° 15 à 17, l'émission de factures électroniques via une plateforme agréée (choix de la
plateforme à faire par Aurélien, avant septembre 2027) et la signature avancée Yousign.

## Priorité 1 : ce qui conditionne l'argent ou la certification

| # | Manque | Pourquoi | Source |
|---|---|---|---|
| 1 | **Génération des documents de session** : convention (ou contrat pour un particulier), convocation, attestation de fin de formation, **certificat de réalisation** au modèle de l'OPCO | Sans certificat de réalisation, l'OPCO ne paie pas. Convention : art. L6353-1 et L6353-2 c. trav. ; attestation : art. L6353-1 | [Centre Inffo, arrêté contrôle de service fait](https://www.centre-inffo.fr/site-droit-formation/actualites-droit/controle-de-service-fait-des-operateurs-de-competences-publication-de-larrete) ; [modèle AKTO](https://www.akto.fr/outil/certificat-de-realisation/) |
| 2 | **Signature électronique** des conventions (Yousign, société française) | Une convention non signée bloque la prise en charge ; un seul formateur ne peut pas courir après les papiers | Pièce « bloquante » de `qualiopi.mjs` |
| 3 | **Registre des réclamations** (indicateur 31) et **plan d'amélioration** (indicateur 32) relié aux évaluations | L'auditeur demande la preuve du traitement et des actions qui en découlent | [Guide de lecture Qualiopi V9, AFNOR](https://www.afnor.org/wp-content/uploads/2024/01/Guide_de_lecture_qualiopi_v9_du_8_janvier_2024.pdf) ; [certiforma ind. 32](https://certiforma.fr/indicateur-32-qualiopi/) |
| 4 | **Questionnaires financeurs et entreprises** (indicateur 30 : pas seulement les stagiaires) | Recueil des appréciations « des financeurs, des équipes et des entreprises » | [certiforma ind. 30](https://certiforma.fr/indicateur-30-qualiopi/) |
| 5 | **Assistant BPF** : heures-stagiaires et chiffre d'affaires par type de financeur, calculés depuis les sessions et factures | Déclaration annuelle obligatoire (échéance légale : avant le 30 avril, art. R.6352-23 ; reportée au 31 mai en 2026, sur Mon Activité Formation) | [Centre Inffo, report du BPF](https://www.centre-inffo.fr/site-droit-formation/actualites-droit/transmission-du-bpf-report-au-31-mai-2026) |
| 6 | **Facturation électronique** : réception (obligatoire depuis le 1er septembre 2026), émission par une plateforme agréée (PME et micro : 1er septembre 2027) ; dépôt Chorus Pro pour les mairies | Obligation légale ; une mairie ne paie que via Chorus Pro | [service-public A18953](https://entreprendre.service-public.gouv.fr/actualites/A18953) ; [economie.gouv.fr](https://economie.gouv.fr/actualites/facturation-electronique-entre-entreprises-coup-denvoi-de-la-reforme) |
| 7 | **Suivi de la demande de prise en charge OPCO** (déposée, accordée, montant, subrogation ou non, relance) | Enveloppes OPCO souvent épuisées en cours d'année : savoir où en est chaque dossier | [Centre Inffo ch. 7](https://www.centre-inffo.fr/chapitre/intervention-des-operateurs-de-competences) |

## Priorité 2 : ce qui fait gagner des heures

| # | Manque | Gain |
|---|---|---|
| 8 | **Abandons et absences** (indicateur 12) : motif, relance, preuve | Preuve d'audit sans tableur à part |
| 9 | **Livret d'accueil et règlement intérieur** envoyés avec la convocation | Un envoi au lieu de trois |
| 10 | **Portail client et stagiaire** : documents à télécharger, convocation, attestation | Moins d'e-mails « vous pouvez me renvoyer… » |
| 11 | **Inscription en ligne aux sessions inter** depuis le site (places restantes, liste d'attente) | Remplir les sessions sans téléphone |
| 12 | **Registre de veille** (indicateurs 23 à 25 : légale, métier, innovation pédagogique) alimenté par flux RSS | Preuve d'audit continue |
| 13 | **Sous-traitance / marque blanche** (indicateurs 21-22 côté donneur d'ordre ; contrats des centres pour lesquels Aurélien intervient) : documents sans aucune trace YEBA | Respect des contrats de marque blanche |
| 14 | **Référent handicap** (indicateur 26) : registre des demandes d'aménagement, réseau de partenaires (Agefiph) | Preuve d'audit, et Aurélien est référent certifié |

## Priorité 3 : pour une vraie plateforme

| # | Manque | Remarque |
|---|---|---|
| 15 | **EDOF / Mon Compte Formation** | Seulement si une formation certifiante (RNCP / RS) est proposée : aucune ne l'est au catalogue actuel |
| 16 | **Référencement Carif-Oref Réunion** | Visibilité auprès des prescripteurs |
| 17 | **E-learning / classe virtuelle** (modules entre deux journées) | Digiforma et Dendreo l'intègrent ; à faire avec un outil UE |
| 18 | **Module « Équipe d'agents » dans le Pilotage** (voir plus bas) | Propositions seulement, validation obligatoire |

## Ce que font les concurrents (pour situer)

Digiforma : sessions, conventions, convocations, e-learning, assistant IA ; abonnement de 49 à 699 €/mois
selon les sources. Dendreo (groupe Septeo) : catalogue public, émargement en ligne en visio,
auto-positionnement, IA depuis l'automne 2024 ; mise en place facturée jusqu'à 3 990 € HT. Sources :
[lafabriquedunet](https://www.lafabriquedunet.fr/logiciel/digiforma),
[hackceleration](https://hackceleration.com/fr/labs/meilleur/logiciel-organisme-formation),
[capterra Dendreo](https://www.capterra.fr/software/215145/dendreo),
[plateya](https://www.plateya.fr/blog/detail/logiciels-de-gestion-organisme-de-formation-comparatif-et-classement-2026-platey).
Le Pilotage se distingue par le quiz en direct, l'audit enregistré → devis, le séquençage par IA et le
journal de preuves chaîné ; il est en retard sur la génération des documents (priorité 1).

## Où sont les agents

Les 14 agents sont dans `.claude/agents/yeba-*.md` (dont `yeba-reseaux-sociaux`, ajouté le 5 décembre
2026). Ils travaillent **dans Claude Code** ; l'écran **Projets** du Pilotage les liste avec leurs consignes
et l'appel à copier. Chaque agent produit une **proposition** ; aucun n'envoie.

## À vérifier avant de construire

- **Confirmé le 6 décembre 2026** : le référentiel compte 33 indicateurs depuis le 1er novembre 2026 (décret
  n° 2026-728 du 1er août 2026, annexe du code du travail ; arrêté du 28 octobre 2026 pour l'audit). Le diagnostic
  contrôle désormais les indicateurs 12 (violences, VSS, harcèlement, discriminations), 32 (analyse des risques) et
  33 (apprentissage). Source : Légifrance via JusticeLibre.
- Certificat de réalisation : modèle de l'arrêté du 21 décembre 2018, décliné par chaque OPCO à ses couleurs. Piste
  retenue : importer le modèle officiel de chaque OPCO (PDF à remplir) plutôt que le redessiner. Liste des OPCO à
  donner par Aurélien.
- FOR-0011 « IA générative au travail » : **2 jours / 14 h, tranché par Aurélien le 13/12/2026** ; site,
  déroulé et programme PDF alignés sur la fiche Airtable (08h00–12h00 / 13h00–16h00).
- Durées encore incohérentes, en attente de la réponse d'Aurélien :
  FOR-0014 « Séminaire dirigeants IA » et FOR-0015 « IA souveraine » (fiche 14 h, déroulé 14 h 30, programme 16 h).
