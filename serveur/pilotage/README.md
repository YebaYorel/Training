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

## Plateforme de centre de formation (décembre 2026)

| Besoin | Où | Ce que fait le Pilotage | Base |
|---|---|---|---|
| Convention, contrat (particulier), convocation, livret d'accueil, règlement intérieur, attestation, **certificat de réalisation** | Formations → la formation → **Documents** | Rédige chaque document depuis la fiche, liste en rouge ce qui manque (avec le bouton pour le compléter), refuse l'envoi tant qu'il manque une mention. Versions grands caractères, PDF (impression) et **lecture à voix haute** | L.6353-1, L.6353-2, L.6353-3 à 7, R.6352-1, D.6353-1 c. trav. ; arrêté du 21/12/2018 |
| Signature électronique | Documents → « Faire signer » | Signature **simple** eIDAS (art. 25) : document figé + empreinte SHA-256, l'organisme signe d'abord, lien personnel 30 jours envoyé **après validation**, case « j'ai lu », nom recopié, tracé au doigt facultatif, preuve au journal chaîné | eIDAS art. 25 ; c. civ. 1366-1367 |
| Réclamations (ind. 31), amélioration (ind. 32), veille (ind. 23-25), handicap (ind. 26), abandons (ind. 12) | **Qualité** | Registres imprimables ; une réclamation devient une action d'amélioration en un clic | Guide de lecture Qualiopi |
| Appréciations entreprise et financeur (ind. 30) | Formation → Questionnaires | Un seul destinataire : le client, ou le contact OPCO du dossier de prise en charge | Ind. 30 |
| BPF | **Administratif** → BPF | Heures-stagiaires et produits par financeur, alertes, export CSV pour Mon Activité Formation | L.6352-11, R.6352-22, R.6352-23 (avant le 30 avril ; 31 mai en 2026) |
| Prise en charge OPCO | Administratif → OPCO | Suivi déposée / accordée / refusée, montant, subrogation, relance | — |
| Facture électronique | Administratif → Facture électronique | Contrôle des mentions, fichier XML (Factur-X CII) prêt pour une plateforme agréée ; Chorus Pro pour les mairies | CGI 289 bis (CIBS L.216-36 au 1/1/2027), EN 16931 |
| Espace client et stagiaire | Documents → liens d'espace | Page personnelle sans compte : dates, lieu, documents, signatures en attente, référent handicap | RGPD : lien signé, aucune donnée en clair dans l'URL |
| Inscription en ligne (inter) | **Inscriptions** ; lien public `/p/?sessions=1` | Places restantes, formulaire minimal (consentement, besoin d'aménagement sans en demander la nature), acceptation par Aurélien | RGPD art. 5 et 9 |
| « Suis-je un organisme de formation à part entière ? » | **Diagnostic** | Chaque obligation, sa base légale, son état, le module où la corriger, ajout à la to-do | — |
| Agents IA | **Projets** | Les 14 agents de `.claude/agents/`, leurs consignes, l'appel à copier | IA Act art. 50 |

**Accessibilité** (barre en haut de chaque écran, y compris les pages publiques) : taille du texte sur
4 niveaux, contraste fort, vitesse de lecture, bouton « Écouter la page ». La voix est celle de
l'appareil (synthèse locale de préférence : rien n'est envoyé à un service vocal). Lien d'évitement,
onglets au clavier, tableaux transformés en fiches sur téléphone, menu en tiroir, boutons de 44 px.
Contrôle : axe-core (WCAG 2.1 A et AA) sur 10 écrans + 4 pages publiques, ordinateur et téléphone :
0 violation, 0 débordement, 0 erreur JavaScript (5 décembre 2026).

**Signature avancée (Yousign, Docusign)** : non branchée. Il faut un compte, une clé d'API dans `.env`
et un PDF à la place du HTML. Yousign (société française, hébergement UE) est à préférer : Docusign est
américain, donc transfert hors UE (RGPD, chapitre V). La signature simple suffit pour une convention
de formation ; la signature avancée devient utile si un financeur l'exige.

## Trois briques reliées par Airtable (décision du 2026-12-06)

```
  Pilotage (artifact claude.ai)  ── lit / écrit ──►  AIRTABLE « YEBA FORMATIONS - Centre de formation (Adaptable) »
  centre de contrôle, tout voir                      ▲ la référence : sessions, apprenants, Qualiopi, documents
                                                     │ écrit (sur clic) : apprenants, inscriptions, présences,
  YEBA Center (ce serveur, OVH) ─────────────────────┘ quiz, résumé anonyme de satisfaction (journal des preuves)
  stagiaires : émargement, questionnaires, signature, inscription
        ▲
  Site public (OVH) — bouton « Sessions ouvertes et inscription » → /p/?sessions
```

- **Relier une formation** : onglet *Infos* → « Lister les sessions Airtable » → choisir la session (table SESSIONS).
  Les formations en marque blanche ne sont **jamais** envoyées (stagiaires du centre donneur d'ordre).
- **Pointage** : onglet *Émargement* → décocher les absents, puis photographier la feuille.
- **Envoi** : tableau de bord → « Envoyer vers Airtable » → aperçu (aucun appel), puis « Oui, envoyer ».
  Lots de 10, rien n'est renvoyé s'il n'a pas changé ; compteur commun lecture + écriture (`AIRTABLE_QUOTA_MOIS`).
- **Liste blanche** (`airtable.mjs`) : 5 tables, champs nommés, `typecast: false` (aucune option créée), aucune
  suppression. APPRENANTS et INSCRIPTIONS : création seulement, vos modifications dans Airtable ne sont jamais écrasées.
- **RGPD** : nom, e-mail, téléphone ; jamais le besoin d'aménagement (donnée de santé possible) ; photos d'émargement
  et signatures restent sur le serveur (UE), Airtable reçoit le pointage + l'empreinte SHA-256. Airtable est aux
  États-Unis : transfert hors UE (chap. V) à inscrire au registre. **IA Act** : aucun traitement automatisé de
  décision ici (pas de scoring de personnes) ; les résultats de quiz sont des données d'évaluation pédagogique.
- Nom de la plateforme visible : **YEBA Center** (`site/pilotage/src/marque.js`), « Pilotage » étant réservé à l'artifact.

## YEBA Center — signer, faire signer, être averti, prouver (décembre 2026)

| Écran | Ce qu'il fait | Preuve / base |
|---|---|---|
| **Alertes** | Tout ce qui cloche, classé critique / important / info, avec la base légale et le bouton pour agir ; quota Airtable (barre, projection, historique) ; fil « En direct » ; « Qui a vu quoi ». « Envoyer vers Airtable » recopie les alertes dans ALERTES & TÂCHES (sur clic, sans doublon, **sans nom de personne**). | RNQ 23-32 ; RGPD art. 5.2 |
| **À signer** | Documents officiels « À valider par le dirigeant » (DOC-14, 25, 31, 32…) lus dans Airtable (1 appel, cache 6 h) → « Je valide » les passe « En vigueur ». Dépôt de **votre signature et de votre tampon** (PNG/JPEG, serveur UE seulement). Signer et tamponner **n'importe quel PDF** (empreintes avant/après au journal). | eIDAS art. 25 (signature simple) |
| Formation → **À faire faire** | Ce qu'il faut **donner, faire lire, faire signer, faire remplir**, à qui, pour quand, où on en est. Documents pour les stagiaires : modèles (recueil des besoins, fiche de renseignements, accusé de lecture du règlement + RGPD, droit à l'image) ou **votre PDF** — s'il est remplissable (AcroForm), ses champs deviennent un formulaire en ligne et le PDF est rempli puis verrouillé. E-mails toujours via « À valider ». Feuilles d'émargement (avec signature + tampon sur demande). | RNQ 1-12 ; L.6353-1 à 9 ; RGPD art. 9 (santé refusée) |
| Espace stagiaire | « À faire », **émargement électronique** (créneau calculé sur VOS horaires et pauses ; sans horaires → refus, feuille papier), formulaires, PDF. | RNQ 11 |
| Qualité → **Revue trimestrielle** | Un clic : registre des risques DOC-25 relu, indicateurs mesurés sur les vraies données, actions proposées ; vous retenez, recotez, commentez, validez → compte rendu figé + actions au plan d'amélioration. | RNQ 32 |
| Qualité → **Veille automatique** | Lecture quotidienne de sources officielles (liste blanche) ; **propositions** à accepter (fiche de veille) ou écarter (motif). Rien n'est modifié seul. | RNQ 23 (légale), 24, 25, 26 |

**Temps réel** : chaque signature, émargement, formulaire, réponse à un questionnaire arrive à l'écran (flux SSE) et,
si activé, sur le téléphone (Web Push **sans contenu** : Google/Apple/Mozilla ne reçoivent qu'un réveil, le téléphone
lit le détail sur ce serveur). Un second événement annonce « tout le monde a signé / répondu / émargé ».

**Journal « qui a vu quoi »** : ouverture d'espace, de document, de formulaire, de lien de signature ; IP en empreinte ;
chaque journée close est scellée (empreinte au journal chaîné) ; purge à 12 mois.

Variables `.env` ajoutées :

| Variable | Rôle |
|---|---|
| `PILOTAGE_VAPID_PUBLIC`, `PILOTAGE_VAPID_PRIVE`, `PILOTAGE_VAPID_CONTACT` | Notifications téléphone (générées par `npm run pilotage -- init`) |
| `PILOTAGE_VEILLE_AUTO=0` | Désactive la veille quotidienne (le sceau quotidien des consultations reste actif) |
| `PISTE_CLIENT_ID`, `PISTE_CLIENT_SECRET` | Légifrance (API officielle via piste.gouv.fr) — facultatif, non testé sans identifiants |
| `AIRTABLE_QUOTA_MOIS` | Réserve d'appels Airtable (900 par défaut sur 1 000 du plan gratuit) : **premier réglage à revoir** si plan payant |

Registre des risques : importer une fois `livrables-prives/qualiopi/doc25-risques.json` (Qualité → Revue → Importer).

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
