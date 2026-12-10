# Fiche 03 — Gouvernance : RGPD, IA Act, Qualiopi, BPF, fiscalité de l'OF

Cette fiche sert à conseiller les clients d'Aurélien **et** à appliquer les mêmes
règles à ses propres projets. Toujours citer l'article. Vérifier la version en
vigueur sur Légifrance ou EUR-Lex (connecteurs JusticeLibre et Fiscalité
ouverte) avant de l'écrire dans un livrable client.

## 1. Le drapeau systématique

Chaque information donnée à Aurélien porte l'un de ces drapeaux :

| Drapeau | Quand |
|---|---|
| `RGPD` | des données sur des personnes physiques sont collectées, stockées, envoyées ou affichées |
| `IA Act` | un système d'IA est conçu, déployé, vendu ou utilisé |
| `RGPD + IA Act` | une IA traite des données personnelles, cas le plus fréquent |
| `aucun` | à dire aussi, pour montrer que la question a été posée |

## 2. RGPD : les articles utilisés au quotidien

| Sujet | Article | Réflexe |
|---|---|---|
| Principes (finalité, minimisation, durée, exactitude, sécurité) | 5 | une colonne Airtable = une finalité écrite |
| Bases légales | 6 | contrat (inscription), obligation légale (émargement, facture), intérêt légitime (prospection B2B), consentement (droit à l'image, newsletter B2C) |
| Données sensibles (santé, handicap) | 9 | aménagement oui/non + nature, jamais le diagnostic ni un certificat médical |
| Information des personnes | 13-14 | mention sur chaque formulaire : finalité, base, durée, destinataires, droits, contact |
| Sous-traitant (outil SaaS, prestataire) | 28 | contrat / DPA signé avec chaque outil (Airtable, n8n Cloud, Yousign…) |
| Registre des traitements | 30 | obligatoire en pratique, même pour un petit OF |
| Sécurité | 32 | 2FA, jetons à portée minimale, chiffrement, sauvegardes |
| Violation | 33-34 | notification CNIL sous 72 h |
| Analyse d'impact (AIPD) | 35 | profilage, données sensibles à grande échelle, scoring |
| Transferts hors UE | chap. V (44-49) | décision d'adéquation (Data Privacy Framework UE–États-Unis, 10/07/2023) seulement si le fournisseur est certifié ; sinon clauses types |

Prospection : 3 ans après le dernier contact (référentiel CNIL « gestion
commerciale »). Pièces comptables : 10 ans (Code de commerce, L123-22).
Prospection B2B par e-mail : intérêt légitime, avec un lien de désinscription.
La table Airtable « Oppositions STOP » sert à respecter les oppositions.

Sécurité : formation SecNumacadémie (ANSSI) d'Aurélien. Hameçonnage, mots de
passe et 2FA sont des modules faciles à vendre.

## 3. IA Act (règlement (UE) 2024/1689)

Calendrier (vérifier toute modification récente, comme le projet « omnibus
numérique » de 2025 qui propose de reporter le haut risque) :

| Date | Ce qui s'applique |
|---|---|
| 01/08/2024 | entrée en vigueur |
| 02/02/2025 | pratiques interdites (art. 5) et **maîtrise de l'IA, art. 4** |
| 02/08/2025 | modèles d'IA à usage général (GPAI), gouvernance, sanctions |
| 02/08/2026 | haut risque de l'annexe III, transparence de l'art. 50 (sous réserve de report) |
| 02/08/2027 | haut risque de l'annexe I (produits réglementés) |

**Article 4, l'argument commercial n°1 d'Aurélien** : tout fournisseur ou
déployeur d'IA doit assurer un niveau suffisant de **maîtrise de l'IA** à son
personnel. Une TPE qui donne ChatGPT à ses salariés est concernée. La formation
YEBA en est la preuve.

| Niveau de risque | Exemples PME | Obligations principales |
|---|---|---|
| Interdit (art. 5) | notation sociale, reconnaissance des émotions au travail ou à l'école | ne pas faire |
| Haut risque (annexe III) | tri de CV, évaluation de salariés, **évaluation d'apprenants (point 3)**, scoring crédit | déployeur (art. 26) : usage conforme, contrôle humain, journaux, information des personnes ; AIPD RGPD |
| Transparence (art. 50) | chatbot, contenu généré (image, voix, texte publié) | dire que c'est une IA, marquer le contenu généré |
| Minimal | correcteur, tri de mails, résumé interne | maîtrise de l'IA (art. 4) seulement |

Règle YEBA : aucune décision sur une personne (note, refus, sélection, relance
juridique) n'est 100 % automatique. Un humain valide, et c'est tracé.

## 4. Qualiopi et droit de la formation

| Sujet | Texte |
|---|---|
| Certification obligatoire pour les fonds publics et mutualisés | Code du travail L6316-1 ; décret 2019-564 (référentiel national qualité) |
| Déclaration d'activité (NDA) | L6351-1 |
| Règlement intérieur | L6352-3 |
| Convention (entreprise) / contrat (personne physique) | L6353-1 / L6353-3 |
| Attestation de fin de formation remise au stagiaire | L6353-1 |
| BPF, à déposer **avant le 31 mai** sur Mon Activité Formation | L6352-11 |

Certification YEBA : n° 25FOR02027.1, certificateur Qualitia (COFRAC), validité
jusqu'au 16/02/2027 d'après le Pilotage. **Audit de renouvellement** dans la
fenêtre 2027 relevée dans le Pilotage : à confirmer avec Qualitia. Les 7 critères
et 32 indicateurs historiques font foi. Le Pilotage cite un « V10 » avec un
indicateur 33 (apprentissage) : vérifier sur le texte officiel avant de
l'écrire chez un client.

En sous-traitance pour un CFA ou un autre OF, certains indicateurs relèvent du
donneur d'ordre : Aurélien lui **fournit les preuves**.

## 5. Fiscalité et facturation de l'OF

| Sujet | Règle | À vérifier |
|---|---|---|
| Franchise en base de TVA | art. 293 B du CGI, mention « TVA non applicable, art. 293 B du CGI » | seuils de l'année |
| Exonération des actions de formation continue | art. 261-4-4° a du CGI, sur attestation (formulaire **3511**) déposée auprès de la DREETS | **à étudier avant le passage à la TVA** prévu au 01/02/2027 dans le Pilotage : elle pourrait éviter d'appliquer 8,5 % |
| Taux normal à La Réunion | 8,5 % (art. 296 du CGI) | |
| Retard de paiement | 3 fois le taux légal + 40 € forfaitaires (Code de commerce L441-10, D441-5) | |
| Signature électronique | eIDAS (règlement 910/2014) : simple ou avancée suffit pour convention et émargement | |

Ce n'est pas un avis fiscal : valider avec l'expert-comptable.

## 6. Offre « Gouvernance » vendable aux TPE-PME

| Prestation | Contenu | Drapeau |
|---|---|---|
| Diagnostic flash (½ journée) | inventaire des outils et des IA utilisés, données traitées, transferts hors UE, 10 risques prioritaires | RGPD + IA Act |
| Registre des traitements + registre des IA | Airtable ou Baserow (UE), modèle CNIL | RGPD + IA Act |
| Formation « maîtrise de l'IA » (art. 4) | intra, attestation nominative, preuve pour l'entreprise | IA Act |
| Charte d'usage de l'IA en entreprise | outils autorisés, données interdites, validation humaine | RGPD + IA Act |
| Mise en conformité d'un workflow | minimisation, DPA, journalisation, contrôle humain | RGPD + IA Act |

Outils de rédaction juridique : `privacy-legal:pia-generation`,
`privacy-legal:dpa-review`, `privacy-legal:use-case-triage`,
`legal:review-contract`. Leurs sorties sont toujours relues par Aurélien.
Pour un contentieux réel : avocat.

## 7. Appliquer à YEBA elle-même (points ouverts connus au 2026-12-10)

- Automatisation Airtable « Mail transféré → BOÎTE DE RÉCEPTION » : utilise l'IA
  d'Airtable (hors UE) sur des e-mails entrants. **RGPD chap. V** : vérifier le
  DPA Airtable et ne pas y faire passer d'e-mails de stagiaires.
- La dictée de « Facture à la voix » du Pilotage passe par la plateforme Claude.
  La règle affichée dans l'outil est la bonne : ne dicter que client, site,
  date et heures.
- Le Pilotage charge des bibliothèques depuis jsDelivr (CDN hors UE, avec
  contrôle d'intégrité) : l'IP d'Aurélien est transmise. Risque faible mais réel.
  Option : embarquer les bibliothèques.
- Table APPRENANTS : le handicap est **déjà minimisé** (« Besoin d'aménagement
  (oui/non) » + « Aménagements nécessaires », vérifié le 2026-12-10). Le Centre
  névralgique (09/2026) parlait encore de « Type de handicap / RQTH » : il est
  périmé sur ce point. Reste à justifier « Date de naissance » et « Adresse »
  (art. 5 c, minimisation) : si aucun financeur ni certificateur ne les exige,
  les retirer.
