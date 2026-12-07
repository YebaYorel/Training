---
name: yeba-formation-express
description: "Fabrique en une seule demande le pack complet d'une formation (PowerPoint animé et accessible, objectifs Bloom, grille critériée, quiz de 10 questions prêt pour YEBA Center et Airtable, activités formateur en PDF, ressource stagiaire illustrée et sourcée, déroulé matin / après-midi en PDF et en texte, vidéo courte si utile). À utiliser dès qu'Aurélien écrit « formation », « module », « support », « journée sur… », « PowerPoint pour… ». Pose d'abord 1 question groupée : YEBA ou sous-traitance ?"
---

# Formation express — un pack complet, en un minimum de mots

Aurélien veut **demander peu et recevoir tout**. Ce skill orchestre la chaîne `yeba-ingenierie-formation`
(Bloom → Bruner → déroulé → vulgarisation → PowerPoint → documents) avec un moteur déjà prêt (`moteur/`).

## 1. Une seule question groupée (AskUserQuestion), seulement pour ce qui manque

1. **Pour qui ?** YEBA FORMATIONS · Sous-traitance (nom du centre si possible). ← TOUJOURS demandée si absente.
2. **Jours, horaires, pauses** (jamais supposés).
3. **Public, nombre, niveau.**
4. **Logiciels / matériel / référentiel imposé** (RC/RE, REAC, programme du centre).

Tout le reste se décide sans question (méthode Bruner, ateliers, quiz, visuels).

## 2. Règle de marque (non négociable)

| | YEBA | Sous-traitance |
|---|---|---|
| Moteur | `Kit("yeba", …)`, `pdfdoc.palette("yeba")` | `Kit("neutre", …)`, `pdfdoc.palette("neutre")` |
| Logo, nom, SIRET, NDA, Qualiopi, IFA | oui | **aucun**, ni dans les métadonnées |
| Diapo finale `K.diapo_formateur()` (photo, expertises, QR LinkedIn, remerciements) | **oui** | **oui** |

La diapositive de présentation d'Aurélien + remerciements est **toujours** la dernière, que le formateur
soit Aurélien ou non. Données dans `moteur/marque.py` (FORMATEUR).

## 3. Livrables (dossier `livrables-prives/<code>/`, ignoré par Git)

1. `<titre>.pptx` — Kit : `couverture`, `menu`, `contenu`, `cartes`, `formules`, `etapes`, `tableau`, `section`,
   `quiz` (cliquable + diapos masquées de rétroaction), `atelier` (minuteur), `pause`, `video`, `bilan`,
   `diapo_formateur`. Vérifier : `python3 .claude/skills/yeba-powerpoint/scripts/verifier_accessibilite.py` → **0 erreur**,
   puis rendu LibreOffice + planche contact relue à l'œil.
2. `1_Deroule_pedagogique_matin_apres-midi.pdf` — une page matin, une page après-midi (+ texte dans la réponse).
3. `2_Grille_criteriee.pdf` — 5 à 6 objectifs, indicateurs observables, 4 niveaux.
4. `3_Quiz_final_stagiaire.pdf` (+ version adaptée 14 pt) et `4_…CORRIGE_formateur.pdf`.
5. `5_Activites_formateur.pdf` — une fiche par atelier (durée, organisation petit / grand groupe, matériel,
   déroulement, vigilance, corrigé) + fiches stagiaires.
6. `6_Ressource_stagiaire_complete.pdf` (+ adaptée) — schémas (`figures.py`), exemples chiffrés, captures, sources.
7. `Quiz_final_YEBA-Center.json`, `Quiz_final.csv`, `Quiz_final_Airtable.txt` — `moteur/quiz_export.py`.
8. Fichiers d'exercice éventuels (Word / Excel / PowerPoint + corrigés) et vidéo courte (`moteur/video.py`, ≤ 2 min,
   sous-titrée, sans son).

Exemple complet et à jour : `livrables-prives/mem-bureautique/src/` (journée TP MEM, marque blanche) —
copier ce dossier, remplacer `contenu.py`, adapter `ppt_*.py`.

## 4. Enregistrements (après le « oui » d'Aurélien, par l'agent principal)

- Airtable `RÉALISATION DE FORMATION` (tblPrqJqluoHMbK5x) : sujet, statut, durée, horaires, « Aux couleurs de YEBA ? »,
  centre, public, objectifs, tableau d'alignement, quiz (champ Notes).
- YEBA Center : `POST /api/pilotage/formations/{id}/questionnaires` avec le JSON exporté.

## 5. Garde-fous

- RGPD : données fictives dans les exercices ; aucune donnée de stagiaire vers une IA ; jamais la nature d'un handicap.
- IA Act : aucune IA ne note les stagiaires (annexe III, 3) ; correction par comparaison.
- Sources officielles citées et datées ; ce qui n'a pas pu être lu est dit.
- Ne jamais annoncer le CPF ni une certification sans habilitation.
