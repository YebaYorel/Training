# Pilotage YEBA FORMATIONS

L'application de gestion d'un organisme de formation tenu par une seule personne : tableau de bord et to-do,
formations et pièces Qualiopi, stagiaires (CRM sans mélange entre formations), émargement photo, questionnaires
et quiz en direct sur les téléphones (QR code, gravure du logo au chalumeau), factures, audits enregistrés →
devis, séquençage d'un référentiel, journal de preuves.

**Principe directeur : le logiciel prépare, Aurélien décide.** Aucun e-mail, devis, facture ou ressource ne part
sans passer par l'écran « À valider ».

## Architecture

| Élément | Rôle | Où |
|---|---|---|
| Moteur (Node 22, sans framework) | API, base SQLite, journal chaîné, salles en direct | `serveur/pilotage/` |
| Interface dirigeant (React) | Tout l'écran d'Aurélien | `site/pilotage/src/` |
| Appli stagiaire (même build, chargée à part) | Quiz, évaluations, positionnement sur téléphone | `site/pilotage/src/apprenant/` |
| Site public | Lit les résultats et avis publiés, au moment du build | `site/scripts/pilotage-sync.mjs` |

Le Pilotage est **séparé** du serveur de licences YEBA Studio : il contient des données personnelles, l'autre non.

## Installation sur un serveur (une fois)

Hébergement **dans l'UE** obligatoire (données de stagiaires) : VPS OVHcloud (Roubaix / Gravelines) ou Scaleway
(Paris). Un VPS d'entrée de gamme suffit. Node 22 ou plus récent.

1. Préparer le code et l'interface :
   ```bash
   npm ci
   npm run build:pilotage
   ```
2. Générer les secrets (rien n'est écrit sur disque : les valeurs s'affichent pour être copiées dans `.env`) :
   ```bash
   npm run pilotage -- init
   ```
   Ajouter la ligne `otpauth://…` dans une application d'authentification (Aegis, 2FAS…). **Le code à 6 chiffres
   est obligatoire** à chaque connexion.
3. Compléter `.env` (modèle : `.env.example`, section Pilotage) : `PILOTAGE_URL=https://pilotage.votre-domaine`,
   `PROXY_DE_CONFIANCE=1`, `PILOTAGE_APPLI=dist-pilotage`, puis les connecteurs voulus (Claude via `ANTHROPIC_API_KEY`, transcription
   `WHISPER_URL`, Brevo, agenda, Airtable ; Revolut reste hors du système pour l'instant). Un connecteur absent ne bloque rien : la fonction passe en mode manuel.
4. Mettre un proxy HTTPS devant (exemple Caddy, certificat automatique) :
   ```
   pilotage.votre-domaine {
     reverse_proxy 127.0.0.1:8788 {
       flush_interval -1
     }
   }
   ```
   `flush_interval -1` est indispensable aux salles en direct (flux SSE).
5. Lancer en service (systemd) avec `npm run pilotage`. Le serveur n'écoute que sur 127.0.0.1.

## Sauvegardes

- Automatique : une sauvegarde de la base au démarrage puis toutes les 24 h, les 14 dernières conservées
  (`PILOTAGE_SAUVEGARDES`, par défaut `donnees-pilotage/sauvegardes`).
- À la demande : `npm run pilotage -- sauvegarde [dossier]`.
- **À faire en plus** : copier chaque nuit les sauvegardes **et** le dossier `PILOTAGE_FICHIERS` (photos
  d'émargement, documents) hors du serveur, chez un stockage UE (OVH Object Storage, Scaleway), chiffré.
  Une sauvegarde qui reste sur le même disque ne protège ni d'une panne ni d'un rançongiciel.
- Tester une restauration une fois par trimestre (copier une sauvegarde à la place de la base, redémarrer).

## QR codes des questionnaires (ce qui est en place)

| QR | Où le trouver | Ce qu'il ouvre |
|---|---|---|
| **QR permanent de la formation** | Formations → la formation → Questionnaires (en haut) → « Image pour PowerPoint » | La salle en direct ouverte pour cette formation, sinon le questionnaire marqué « Via le QR », sinon une page d'attente qui s'ouvre seule. Valable 2 ans, ne change jamais. |
| **QR général de la salle** | Réglages → « QR général de la salle » | Pareil, toutes formations confondues (modèle PowerPoint YEBA unique). Renouvelable s'il a fuité. |
| QR d'un questionnaire | Questionnaires → bouton « QR » | Ce questionnaire seul (lien signé 30 j, 90 j pour l'évaluation à froid). |
| QR d'une salle en direct | « En direct » → écran de projection | Cette salle seulement (code à 6 caractères). |

Insertion dans les supports : `.claude/skills/yeba-powerpoint/scripts/inserer_qr.py` (voir le skill yeba-powerpoint).

## Au quotidien

| Moment | Ce que fait le Pilotage | Ce que fait Aurélien |
|---|---|---|
| Chaque matin | To-do du jour et du lendemain, regroupée par formation | Cocher, renommer, reporter |
| Avant la formation | Pièces Qualiopi manquantes, positionnement à envoyer, besoins → objectifs | Valider les envois |
| Chaque demi-journée | Rappel d'émargement | Photo ou capture de la feuille |
| Dernier jour | Quiz en direct, évaluation à chaud (QR code), facture brouillon | Projeter, valider la facture |
| J+30 | Évaluation à froid préparée par e-mail | Valider l'envoi |
| Après un audit client | Transcription, besoins cités mot pour mot, devis aux prix du catalogue | Corriger, valider, envoyer |

## Sécurité (ce qui a été attaqué et comment c'est fermé)

| Menace | Protection | Vérifié par |
|---|---|---|
| Vol de mot de passe | Phrase de passe hachée (scrypt) + code TOTP obligatoire ; code vérifié seulement après une phrase correcte (pas de déni de service par rejeu) ; limitation des tentatives | test « connexion » |
| Vol de session | Cookie `__Host-`, HttpOnly, Secure, SameSite=Strict | test « déconnexion » |
| CSRF | En-tête `X-Pilotage` + contrôle de l'origine | test « CSRF » |
| Lien de questionnaire deviné ou modifié | Jetons signés HMAC, durée limitée (30 j, 90 j à froid) | test « jeton falsifié » |
| Triche au quiz | Les bonnes réponses ne partent vers les téléphones qu'à la correction ; le flux formateur est authentifié | test « salle en direct » |
| Balayage des codes de salle | Limitation par adresse (429 après une vingtaine d'essais) | sonde manuelle |
| Fichier piégé à l'émargement | Contrôle de la signature binaire (JPEG, PNG, WebP, PDF), EXIF/GPS retiré, empreinte au journal ; fichiers servis en `sandbox` | test « faux fichier → 415 » |
| Injection dans les documents générés | Échappement systématique, CSP `default-src 'none'` + `sandbox` sur les documents | revue de code |
| XSS sur l'interface | CSP stricte sans script externe, React (échappement), QR en image et non en HTML | en-têtes vérifiés |
| Remontée de dossier | Chemins normalisés et confinés | test « /%2e%2e/ » |
| Corps de requête énorme | Limites par route (413) | sonde manuelle |
| Modification des preuves | Journal chaîné SHA-256 : toute modification se voit | test « journal intègre » |
| Facture modifiée après émission | Facture émise immuable (avoir obligatoire) | test « facturation » |
| Fuite de données vers le site | Le site ne reçoit que des agrégats et des avis consentis « Prénom I. », revalidés au build | `pilotage-sync.mjs` |
| Perte de données | Sauvegardes quotidiennes avec rotation | test « sauvegarde » |
| HTTPS rétrogradé | HSTS en production | en-têtes |
| Dépendances vulnérables | `npm audit` : 0 vulnérabilité ; versions figées | `npm audit` |

**Risques résiduels assumés (à connaître)** : un poste d'Aurélien compromis (virus, navigateur piraté) donne
accès à tout ce qu'il voit — mises à jour, antivirus, navigateur à jour. Le serveur doit être tenu à jour (mises à
jour de sécurité automatiques du système). Un attaquant qui multiplie les mauvaises connexions depuis de
nombreuses adresses peut bloquer la connexion 15 minutes (limite globale, choisie pour freiner un essai massif) :
un redémarrage du service la remet à zéro. La sécurité « totale » n'existe pas : elle se maintient.

## RGPD et IA Act

- **RGPD** : données de stagiaires, de clients et de prospects. Hébergement UE, minimisation (aucun champ de
  santé : seulement le besoin d'aménagement), avis publiés seulement avec accord et signés « Prénom I. »,
  enregistrements audio supprimés après transcription, consentement obligatoire avant toute transcription.
  À compléter par Aurélien : durées de conservation et registre des traitements.
- **IA : Claude (Anthropic, États-Unis)** — transfert hors UE encadré par les clauses contractuelles types du DPA
  d'Anthropic (RGPD, chapitre V) : à inscrire au registre des traitements et dans l'information des stagiaires et
  clients. Avant chaque envoi, le Pilotage retire e-mails, téléphones et noms des stagiaires ; aucune note de quiz,
  aucune donnée de santé ne part. Mistral (Paris) reste possible à la place (`MISTRAL_API_KEY` sans clé Claude).
- **Transcription** : whisper.cpp sur le serveur (`WHISPER_URL`, lancer `whisper-server --convert -l fr`) : l'audio
  ne quitte pas le serveur. Sans service de transcription, l'enregistrement est refusé (pas d'audio qui dort sur le
  disque) et l'audit se fait à partir de la transcription ou des notes collées.
- **IA Act** : l'IA propose — séquençage, transcription, synthèse — et Aurélien
  valide. **Les notes de quiz sont calculées sans IA** (comparaison à la bonne réponse) : l'évaluation des acquis
  n'utilise donc pas de système d'IA au sens du règlement (annexe III, point 3, viserait l'évaluation par IA).
  Obligation de maîtrise de l'IA (art. 4) : Aurélien est formé ; mentionner l'usage de l'IA aux stagiaires.

## Tests

```bash
npm run test:pilotage
```
