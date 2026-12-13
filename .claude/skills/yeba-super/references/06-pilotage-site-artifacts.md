# Fiche 06 — Pilotage, Espace YEBA / YEBA Studio, site et artifacts

## 1. Les artifacts d'Aurélien (claude.ai, privés par défaut)

| Artifact | Lien | Nature |
|---|---|---|
| **Pilotage YEBA FORMATIONS** | https://claude.ai/artifact/G5GzUwhVYpqS1uFmsjvGsF | **cockpit quotidien** (application) |
| **Centre névralgique YEBA** | https://claude.ai/artifact/EQ84rRsYXDxgHynGGdNURr | document de conseil : architecture Data OS, RGPD, signature, n8n (09/2026) |
| Audit YEBA décembre 2026 | https://claude.ai/artifact/MiKfATxCqrxshjZyBLw9in | audit |
| Audit & Conformité YEBA | https://claude.ai/artifact/GFtL8j8nJG1vYmCfxArEP5 | conformité |
| YEBA Studio | https://claude.ai/artifact/3Qd4mU1EqxBSXBLs9Gz6o2 | produit logiciel |
| YEBA IA-Expertise | https://claude.ai/artifact/EBvWBuom7R8Zzg6yFnymVg | offre IA |
| YEBA Formations 974 | https://claude.ai/artifact/BSiupPjiMfiYV4fAcJHC4a | présentation |
| Maquette YEBA FORMATIONS | https://claude.ai/artifact/D2Qzd8fB53Hn3it2fhSuyK | maquette site |
| YEBA FORMATIONS — Formation IA… | https://claude.ai/artifact/VBMgrBm3VBNBYWAkamW9N7 | formation |
| Formanoo YEBA | https://claude.ai/artifact/QRfstdbFCgb9rdY2CmnqDX | — |
| Storyboard YEBA Saison 1 | https://claude.ai/artifact/Rag2uDedxgk4mrXJaLjtFm | vidéo |
| Construire ses formulaires | https://claude.ai/artifact/Rh944XzKTLGJ4risw231zW | tutoriel |

**« YEBA Center »** (corrigé le 2026-12-11) = la **plateforme Pilotage
hébergée** : interface `site/pilotage/` + moteur `serveur/pilotage/` (Node 22,
SQLite, 2FA, journal chaîné), sur la branche **`claude/trusting-hopper-65k7l4`**
(pas encore fusionnée). Nom défini dans `site/pilotage/src/marque.js` ; visible
des stagiaires et clients (signature, émargement, questionnaires), sauf en
marque blanche. L'artifact « Pilotage YEBA FORMATIONS » reste le centre de
contrôle privé d'Aurélien. **Ce n'est pas YEBA Studio** (`site/espace/`,
logiciel vendu aux organismes) ; l'« Espace YEBA interne » a été abandonné.
- Lancer : `npm ci`, `npm run build:pilotage`, `npm run pilotage` (secrets via
  `npm run pilotage -- init`, hébergement UE obligatoire) ; tests :
  `npm run test:pilotage` (23/23 le 2026-12-11).
- Principe : le logiciel prépare, Aurélien décide ; tout envoi passe par
  « À valider ».
- Photos sur données fictives : script hors dépôt (base en mémoire, signature
  simulée) ; ne jamais committer de photos avec de vraies personnes.

### Centre névralgique : points à corriger si on le republie
- Il charge **Google Fonts** : contraire à la charte (RGPD, IP transmise à Google).
- Ses couleurs (vert `#0C6B5B`, ocre) ne sont pas celles de la charte YEBA.
- Plusieurs numéros d'indicateurs Qualiopi sont faux : l'émargement relève de
  l'ind. **11** (pas 4), la convention et le livret de l'ind. **9** (pas 3), la
  satisfaction de l'ind. **30** (pas 7 ou 9).
- Le passage sur « Type de handicap / RQTH » est périmé : la base est déjà
  corrigée.

## 2. Pilotage YEBA FORMATIONS : ce qu'il contient

Application d'un seul fichier HTML : 10 571 lignes, polices et logo intégrés en
base64.

- **Navigation (7 rubriques)** : Aujourd'hui · Formations · Clients · Finances ·
  Conformité · Copilote · Réglages, plus une sous-navigation, une palette
  **Ctrl K** (« Rechercher et agir ») et un bouton de thème clair / sombre.
- **Données** : un « coffre » local (identité, charte, formations, actions,
  écritures, partenaires, relances, trésorerie, Qualiopi, réclamations,
  améliorations, veille, risques) **et** Airtable par le MCP (sessions,
  clients, DEVIS & FACTURES). Les deux sources coexistent : par exemple, les
  heures se calculent soit depuis le coffre, soit depuis Airtable.
- **Fonctions repérées** : documents d'une action générés automatiquement
  (besoin J-21, programme, convention, convocation J-7, émargement, évaluation,
  satisfaction à chaud, attestation, certificat de réalisation, facture,
  questionnaire à froid J+90, bilan, tripartite, évaluation des enseignements) ;
  décorticage de référentiels (REAC, RE/RC, France Compétences) ; suivi réel des
  séances avec recalage du planning ; rapprochement bancaire par canal (OPCO,
  CPF, France Travail, Région, Agefiph…) ; BPF (cadre C) ; « J'accepte une
  mission » (calendrier, signature) ; réponse aux appels d'offres ; analyse de
  contrat en rouge / orange / vert (PDF) ; devis et factures PDF ; Heures &
  URSSAF ; « Facture à la voix » (dictée → brouillon Airtable, après
  validation) ; Copilote (chat avec dictée).
- **Accessibilité** : corps 1,15 rem, contraste respecté, focus visible, or
  jamais en texte sur fond clair, `prefers-reduced-motion`.
- **Bibliothèques** : pdf.js, ExcelJS, JSZip, docx, PptxGenJS, chargées depuis
  jsDelivr avec contrôle d'intégrité (🌍, IP transmise).
- La facture renvoie au skill `yeba-voice-facture`, **absent du dépôt** : à
  recréer ou retirer la mention.

### Propositions pour le rendre plus intuitif (à valider avant toute modification)

| # | Constat | Proposition |
|---|---|---|
| P1 | **Trois cockpits** font le même travail (Pilotage, Espace YEBA local, interface Airtable « Cockpit YEBA ») | Un rôle chacun : **Pilotage = cockpit quotidien d'Aurélien** ; Espace / Studio = **produit vendu** aux autres OF ; interface Airtable = saisie rapide sur téléphone |
| P2 | Deux sources de données (coffre + Airtable) : on ne sait pas où est la vraie valeur | **Airtable = source unique** des sessions, clients et factures. Le coffre ne garde que les secrets (signature, IBAN) et les brouillons hors ligne. Afficher un badge « source : Airtable / coffre » sur chaque chiffre |
| P3 | « Aujourd'hui » doit dire quoi faire, pas seulement montrer | 3 blocs fixes : **① À faire maintenant** (alertes classées par échéance légale et par montant, un bouton d'action par alerte : « Générer la convocation ») · **② Cette semaine** (sessions) · **③ Argent à encaisser** |
| P4 | Les modules ajoutés s'empilent en haut des pages (ex. « Facture à la voix » en tête de Finances) | Un seul bouton **« + Nouveau »** dans la barre : Formation · Mission · Devis · Facture (voix) · Émargement · Note |
| P5 | 7 rubriques + sous-onglets cachés + Ctrl K que personne ne devine | Sous-onglets toujours visibles ; Ctrl K annoncé par une bulle au premier lancement ; fil d'Ariane « Formations › Session X › Documents » |
| P6 | Fichier de 10 571 lignes, lourd à charger et à faire évoluer | Polices en sous-ensemble, chargement différé des modules lourds (appels d'offres, décorticage), ou découpage en artifact multi-fichiers |
| P7 | Vocabulaire mêlé (actions, sessions, missions, réalisations) | Un glossaire unique aligné sur Airtable : **Session** (action YEBA), **Mission** (pour un donneur d'ordre), **Séance** (une demi-journée) |
| P8 | Erreurs de connexion Airtable expliquées dans chaque module | Un voyant unique « Airtable : connecté / à reconnecter » dans la barre |
| P9 | Pas d'état vide guidé | Pour chaque page vide : une phrase + un bouton (« Aucune session cette semaine → Créer une session ») |
| P10 | Bibliothèques depuis jsDelivr | Les embarquer (souveraineté, fonctionnement hors ligne) |

Ces propositions sont tirées de la **lecture du code**, pas d'un test en usage
réel. Demander à Aurélien ses 3 irritants concrets avant de toucher à l'artifact.
Toute republication passe par `edit_version` (petite modification) ou par une
relecture complète (refonte).

## 3. Espace YEBA / YEBA Studio (`site/espace/`, local)

- Lancer : `npm run espace` (http://127.0.0.1:5180) · démo :
  `npm run espace:apercu`.
- Modules : tableau, données, parcours, BPF, coffre, modèles, carburant (IA),
  licences, réglages. En mode interne : tableau, coffre, parcours, BPF.
- 3 modes : **démo** (fictif) ; **local** (chiffré AES-256, PIN de 8 à 12
  chiffres + clé de secours, essai de 14 jours, licences Ed25519) ; **interne**
  (Airtable en lecture seule via un proxy local, jeton dans `.env`, jamais dans
  le navigateur).
- Sécurité : verrouillage après 15 min d'inactivité, un seul onglet, 5 essais
  puis 30 s d'attente.
- Le mode interne se trouve sous l'écran de verrouillage, par un lien discret
  « Espace YEBA interne (Airtable) ». C'est peu intuitif : en faire un choix
  visible au premier écran.
- Studio : `npm run build:studio` (public, aperçu) ; `npm run build:client`
  (complet, remis après paiement, jamais en ligne) ; `npm run licence`.

## 4. Site yebaformations.re (`site/`)

React 19 + Vite + Framer Motion, page d'accueil pré-rendue, une page par
formation, `sitemap.xml`, `llms.txt` (GEO), données structurées.

| Commande | Effet |
|---|---|
| `npm run sync` | catalogue + documents depuis Airtable (jeton `data.records:read`) |
| `npm run build` | site final dans `dist/` |
| `npm run verifier` | contrôle bloquant : mentions légales, contenu payant, secrets |
| `npm run publier` | tout construire et contrôler ; déposer chez OVHcloud seulement si tout est vert |

Règles : marque YEBA obligatoire sur les fiches publiées, **jamais de marque
blanche** (FOR-0005, FOR-0007) ; un document interne n'est jamais publié ;
polices auto-hébergées. Avant la mise en ligne : boîte
`contact@yebaformations.re`, champs `[À …]` des pages légales, programmes à 7 h
par jour dans Airtable.

### Mise à jour du 2026-12-11 (soir)

- YEBA Center est **fusionné dans la branche de travail** `claude/eloquent-wozniak-3lpzc1` (tests 23/23).
- Ajouts de prise en main : menu en 4 familles (Au quotidien, Mes formations, Gestion de l’organisme,
  Outils et réglages), recherche d’écran (Ctrl + K, sans accents), fil d’Ariane avec « à quoi sert cet écran ».
- Sur claude.ai, dossier d’artifacts **« YEBA — mes outils »** : Pilotage, YEBA Studio,
  YEBA Center (démonstration sur données fictives, rien n’est enregistré) et Publicité Brevo.
- La démo est construite avec `vite build --base ./` et un petit script qui rejoue des réponses
  enregistrées sur une base fictive. Elle ne remplace pas l’hébergement réel (VPS en UE).

### Mise à jour du 2026-12-11 (suite)

- **Site** : l’écran d’ouverture se joue à **chaque ouverture et rechargement** (pas en navigation
  interne, pas en « moins d’animations »). `site/src/vitrine.jsx` : une image SVG animée par formation
  (thème choisi par référence, `THEME_REF`), animée au survol, et au clic une **bande-annonce de 13 s**
  (titre, objectifs, programme, pratique, action) qui s’agrandit depuis l’image (`layoutId`), puis la fiche.
  Uniquement sur le site, jamais dans YEBA Center, Pilotage ou Studio (demande d’Aurélien).
- Liens croisés : pied de page du site → YEBA Center (`VITE_PLATEFORME_URL`, sinon
  `https://center.yebaformations.re`, `nofollow`) ; menu de YEBA Center → site (`VITE_SITE_URL`).
- **Avis clients** dans YEBA Center (`/api/pilotage/avis`) : publiés sur le site seulement avec un
  consentement daté et prouvé, signés « Prénom I. ». Les avis restent dans YEBA Center, pas dans Airtable.
- SEO : FAQPage en données structurées, codes `GOOGLE_SITE_VERIFICATION` / `BING_SITE_VERIFICATION`
  lus au build. Pas d’`aggregateRating` (avis auto-promotionnels non affichés par Google).
- **Brevo** : e-mail « 3 piliers » (Former / Mettre en place / Sécuriser), tableaux et styles en ligne,
  aucune image externe, mentions NDA « ne vaut pas agrément de l’État » et Qualiopi « actions de
  formation ». Le modèle d’Anthony SCHERMANN (dossier Drive « Génération 88 ») reste à part, intact.
- Ne jamais inventer de programme : **aucune fiche soft skills** au catalogue (présentées « sur demande ») ;
  FOR-0011 = 2 jours / 14 h, définitif (Aurélien, 13/12/2026) : ne plus reposer la question.
- Horaire classique YEBA = celui de la fiche Airtable : 08h00–12h00 / 13h00–16h00, pauses de 15 min à
  10h00 et 14h30 incluses, déjeuner 12h00–13h00 hors temps de formation, soit 7 h par jour.
- Les programmes PDF publics (`site/scripts/documents-pdf`) lisent un export Airtable local
  (`site/airtable/fiches-*.json`, ignoré par Git) : le régénérer avant toute republication.
- Artifacts ajoutés au dossier « YEBA — mes outils » : aperçu du site (`npm run apercu`, fichier
  unique) et rapport du 11 décembre (comparatif Dendreo / Digiforma / SoWeSign, SEO, IFA).
- IFA répond par mots-clés (aucun modèle d’IA) ; toute évolution vers une IA générative → modèle
  hébergé en UE + transparence IA Act art. 50.
