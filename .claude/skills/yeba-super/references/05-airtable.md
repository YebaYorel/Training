# Fiche 05 — Airtable YEBA : carte de la base, automatisations, règles

État relevé le 2026-12-10 avec le MCP Airtable (lecture seule).

## 1. Règles d'usage

1. Toujours commencer par `list_skills(baseId)` (aucun skill de base à ce jour),
   puis `list_tables_for_base`, puis `get_table_schema`.
2. **Lecture** : libre. **Écriture** (enregistrement, champ, table,
   automatisation, interface, formulaire) : seulement après un « oui » explicite
   d'Aurélien, en annonçant exactement ce qui change.
3. **Suppression** : jamais sans accord écrit. Préférer « archiver » (statut ou
   vue) à « supprimer ».
4. Jamais d'ID inventé : les récupérer.
5. Formulaire public ou automatisation qui envoie un e-mail : relire la mention
   RGPD art. 13 avant de publier.

## 2. Bases du compte

| Base | ID | Rôle |
|---|---|---|
| **YEBA FORMATIONS - Centre de formation (Adaptable)** | `appQ2zqc80kkc6MR1` | **base principale, source de vérité** |
| WORKFLOW | `appOhY5W58M0RQP3e` | ancienne, à inventorier avant archivage |
| Centre Formation | `appyeIMsjVu9nikZi` | doublon probable, à archiver après contrôle |
| FORMATION, 2 « Untitled Base » | — | brouillons, à archiver après contrôle |

## 3. Tables de la base principale (35 tables, 765 champs)

**Cœur métier (liées entre elles)**

| Table | ID | Champs |
|---|---|---|
| CATALOGUE FORMATIONS | `tblEYxI7LpLZpBPlo` | 61 |
| SESSIONS | `tblg3KHANR7nq4cH6` | 73 |
| INSCRIPTIONS | `tblUWW5ken5sAUDJk` | 78 |
| APPRENANTS | `tblm9YJud4dK7gD9d` | 41 |
| ENTREPRISES & CLIENTS | `tblVLHyTCywkNtmvr` | 28 |
| FORMATEURS & PRESTATAIRES | `tblgqWIeM7l5qWV8H` | 27 |
| PRESENCES & EMARGEMENTS | `tblUF2NHzUmDECDIW` | 20 |
| EVALUATIONS | `tbllQ4ydL7V62z4kC` | 20 |
| DEVIS & FACTURES | `tbl6oAUGfGVBRy7Jl` | 61 |
| INDICATEURS QUALIOPI | `tblBAwsuKf6Nw8w8Z` | 15 |
| DOCUMENTS OFFICIELS YEBA | `tblSCxGvNSDdH3Blt` | 18 |
| MISSIONS & CONTRATS | `tbl1gThEYdf0xZAaV` | 27 |
| RÉALISATION DE FORMATION | `tblPrqJqluoHMbK5x` | 19 |
| MAILING LOG | `tblZzrwucFi1qQi8C` | 16 |
| ALERTES & TÂCHES | `tbl4Vt26ab6tiPV0J` | 28 |
| RESSOURCES PÉDAGOGIQUES | `tblvmQa6V9tgaHPPF` | 8 |
| STAGES & ALTERNANCES | `tblBkvq4rlptLwjuw` | 19 |
| PASSEPORT FORMATEUR — PIÈCES | `tblhrtWjUlfYaqQBB` | 14 |
| PASSEPORT — AUTORISATIONS DE PARTAGE | `tblmwVUhCtY6FZrEQ` | 9 |

**Tables isolées (aucun lien)**

CONFIG SYSTEME `tblQJDUCikyk9zCjq` · FOURNISSEURS `tblJ6YmFkxByrpyxb` ·
PARTENAIRES & FINANCEURS `tblOtTLB3g98fOJ1D` · CHARGES & ABONNEMENTS
`tblU5DphvZLflSiGg` · STUDIO — OFFRES LOGICIELS `tblzhyPNQ5HB1vjvq` · STUDIO —
LICENCES `tblCr0eK7l3mWZINx` · STUDIO — VEILLE CONCURRENTS `tblg4B6N2NpP9o9uW` ·
STUDIO — FEUILLE DE ROUTE `tbladIf8ESov2LLUA` · MES PROJETS & À FAIRE
`tblFWhLUk40TtlO8s` · BOÎTE DE RÉCEPTION `tblG1ox2Mb9dzOJjT` · DÉCISIONS DU
DIRIGEANT `tbl52XjUBuiTZyS6A` · ÉQUIPE — AGENTS `tbl8QaRxw1H5Xfqcu` · Appels
d'offres `tbl54Xs2eddsynkzU` · Oppositions STOP `tblO5XJLAIJxKEvR7` · JOURNAL DES
PREUVES `tblmdeNVCQhf9NW4T` · PROSPECTION `tblBOsfbP4qaM5brL`

Ces ID sont aussi dans `site/espace/src/donnees.js`, qui lit 10 tables en
lecture seule avec minimisation : ni e-mail, ni téléphone, ni date de
naissance, ni aménagements.

## 4. Interface « Cockpit YEBA » (`pbdskOg93khgspDPE`)

5 pages : Tableau de bord · Audit Qualiopi · Missions & paiements · BPF ·
Catalogue & résultats. Le formulaire « Formulaire Pré-Inscription » est en
brouillon, **non publié**.

## 5. Automatisations (15, toutes dans la section par défaut)

| État | Automatisation |
|---|---|
| ✅ active | A-01 Pack d'accueil stagiaire |
| ✅ active | Ligne confirmée → Google Agenda + rangée |
| ✅ active | Mail transféré → BOÎTE DE RÉCEPTION (IA Airtable hors UE : **RGPD chap. V**) |
| ⏸️ non déployée | A-02 Convocation J-7 (sa propre description dit qu'aucun stagiaire n'a jamais reçu de convocation) |
| ⏸️ | 1️⃣ Pré-inscription reçue |
| ⏸️ | A-03 Attestation de fin (**obligation légale**, L6353-1) |
| ⏸️ | A-04 Devis + convention |
| ⏸️ | A-07 Mallette formateur J-4 |
| ⏸️ | A-08 Veille hebdo lundi 7 h |
| ⏸️ | A-09 Devis relance J-5 |
| ⏸️ | A-10 Facture échue |
| ⏸️ | A-11 Session sans émargements |
| ⏸️ | C-01 Paiement reçu |
| ⏸️ | C-02 Relances J+3/J+5/J+10 → protection juridique (destinataire encore fictif) |
| ⏸️ | C-03 Mission terminée → facture brouillon |

Les actions d'envoi mélangent `gmailSendEmail` et `sendEmail`. Plan gratuit :
**100 exécutions par mois**.

## 6. Problèmes repérés et corrections proposées (à valider une par une)

| # | Problème | Correction | Drapeau |
|---|---|---|---|
| 1 | Convocation J-7 et attestation de fin jamais envoyées automatiquement | activer A-02 et A-03 en premier (Qualiopi ind. 9 et 11, L6353-1), après un test sur une session fictive | RGPD (art. 13 dans le mail) |
| 2 | 15 automatisations en vrac | 4 sections : `1 Avant la session`, `2 Pendant`, `3 Après`, `4 Argent & veille` | aucun |
| 3 | Quota de 100 exécutions par mois | garder dans Airtable seulement A-02, A-03 et A-11 ; passer le reste (relances, veille, mails entrants) sur n8n 🇪🇺 | RGPD (gain de souveraineté) |
| 4 | Mails traités par l'IA d'Airtable | basculer ce tri vers n8n + modèle UE, ou filtrer les mails de stagiaires avant | RGPD + IA Act (risque minimal, transparence) |
| 5 | C-02 « protection juridique » avec destinataire fictif | ne pas activer ; relance juridique = décision humaine | IA Act (contrôle humain) |
| 6 | PROSPECTION sans lien vers ENTREPRISES & CLIENTS | ajouter le lien « Devenu client » pour mesurer la conversion | RGPD (3 ans max sans suite) |
| 7 | PARTENAIRES & FINANCEURS non relié aux INSCRIPTIONS (financement en liste simple) | lien Inscription → Financeur, pour le BPF (cadre C) et les relances OPCO | aucun |
| 8 | 4 tables de tâches (ALERTES & TÂCHES, BOÎTE DE RÉCEPTION, MES PROJETS, DÉCISIONS) | une seule table TÂCHES avec un champ « Type » ; les autres deviennent des vues | aucun |
| 9 | SESSIONS (73 champs) et INSCRIPTIONS (78 champs) trop larges | ne rien supprimer : créer des **vues métier** (Avant / Pendant / Après / Facturation) qui masquent le reste | aucun |
| 10 | MISSIONS & CONTRATS et RÉALISATION DE FORMATION recoupent SESSIONS | documenter la règle : SESSION = action YEBA ; MISSION = prestation pour un donneur d'ordre ; RÉALISATION = suivi réel | aucun |
| 11 | Champs de lien inverse « SESSIONS » et « SESSIONS 2 » dans FORMATEURS | renommer « SESSIONS 2 » selon son rôle réel (ex. « Sessions co-animées ») | aucun |
| 12 | Pré-inscription non publiée | relire la mention RGPD, puis publier et brancher l'automatisation 1️⃣ | RGPD art. 13 |
| 13 | APPRENANTS : date de naissance, adresse | les justifier (financeur ou certificateur) ou les retirer | RGPD art. 5 c |
| 14 | Anciennes bases | inventorier WORKFLOW, puis archiver les doublons | aucun |

## 7. Plan de tri proposé le 13/12/2026 (en attente du « oui » d'Aurélien)

Dossier complet : artifact « Dossier de décision — formations, évaluations, Airtable ».

- **Sections** : `1 Avant` (A-01 enrichie, A-02, 1️⃣ Pré-inscription, Google Agenda) ·
  `2 Pendant` (A-11 ; A-07 devient une tâche YEBA Center) · `3 Après` (A-03, **A-12 à froid J+60**) ·
  `4 Argent & veille` (A-04, A-09 → YEBA Center « À valider » ; A-10, C-01, C-03 → **décision Indy du 14/12/2026 : « seulement un export CSV »** — Airtable reste la source des factures (A-10, C-01, C-03 conservées, elles n'écrivent qu'à Aurélien) ; Indy reçoit un CSV (`livrables-prives/indy/export_factures_indy.py`, « ; », décimales « , ») importé à la main, aucune API, aucun Make ;
  A-08 → n8n ; « Mail transféré » arrêtée puis refaite sur n8n + modèle UE ; C-02 archivée, jamais activée).
- **A-12 à froid** : déclencheur planifié **le lundi** (4-5 exécutions/mois au lieu de 30) qui cherche
  les INSCRIPTIONS dont « Date à froid » (fin + 60 j) est passée et « Froid envoyé » décochée ; texte
  exact d'Aurélien (tutoiement) + lien cliquable + QR PNG en pièce jointe + mention RGPD art. 13/21.
  Un seul canal : désactiver alors la relance à froid de YEBA Center.
- **Inscription** en deux temps (nom + e-mail → formulaire coordonnées ; formulaire validé → pack
  A-01 enrichi : livret, droit à l'image en consentement séparé non pré-coché). Jamais d'envoi du pack
  sur simple saisie du nom (risque d'adresse erronée = violation de données, art. 33).
- **Quota** : ~25 exécutions par session de 8 → le plan gratuit tient ~3 sessions/mois.
