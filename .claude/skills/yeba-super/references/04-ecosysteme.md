# Fiche 04 — Écosystème : quel outil pour quoi, et à quel prix RGPD

Inventaire détaillé, sources figées et refus motivés : `SKILLS.md` à la racine.
Garde-fous : `.claude/settings.json`. Cette fiche dit **quoi utiliser**.

Légende : 🇪🇺 hébergé UE · 🏠 local (rien ne sort) · 🌍 hors UE (pas de donnée
personnelle de client ni de stagiaire, transfert signalé, RGPD chap. V).

## 1. Le socle YEBA (architecture « Data OS »)

| Rôle | Outil | Statut |
|---|---|---|
| Source de vérité (formations, sessions, inscriptions, factures, Qualiopi) | **Airtable**, base `appQ2zqc80kkc6MR1` | 🌍 (US, DPA et DPF à vérifier) : voir la fiche 05 |
| Base UE pour clients sensibles ou données de stagiaires | **Baserow** cloud (Pays-Bas) | 🇪🇺, MCP `baserow` (connexion en échec le 2026-12-10 : à relancer) |
| Moteur d'automatisation | **n8n** auto-hébergé sur un VPS OVHcloud (~5 €/mois) | 🇪🇺, recommandé par le Centre névralgique, pas encore en place |
| Cockpit quotidien | **Pilotage** (artifact claude.ai) | voir la fiche 06 |
| Outil local / produit vendu | **Espace YEBA / YEBA Studio** (`site/espace`) | 🏠 |
| Site vitrine | `site/` (React + Vite, pré-rendu) → OVHcloud | 🇪🇺 |
| Signature | Yousign (FR, UE) pour les conventions ; formulaire horodaté pour l'émargement | 🇪🇺 |

Pourquoi n8n plutôt que les automatisations Airtable : le plan gratuit
d'Airtable limite à **100 exécutions par mois**, ce qu'une seule session peut
consommer.

## 2. Connecteurs claude.ai disponibles dans cette session

| Besoin | Connecteur | Statut |
|---|---|---|
| Base de données, interfaces, automatisations | Airtable | 🌍 lecture libre, écriture après accord |
| Pages, cockpits, apps partageables | claude-artifacts | 🌍 privé par défaut |
| Documents vivants | Claude Docs | 🌍 |
| Mails, agenda, fichiers | Gmail, Google Calendar, Google Drive | 🌍 jamais de PJ de stagiaire vers un tiers |
| Droit français et européen | JusticeLibre, Fiscalité ouverte (BENSAID), Pappers France | 🇪🇺 sources officielles : citer l'article |
| Prospection B2B (SIREN, dirigeants) | Pappers France | 🇪🇺 données publiques RNE ; prospection = RGPD (intérêt légitime + opposition) |
| Formations, certifications, métiers | Vocaneo, Coursera | veille concurrentielle |
| Lieux de séminaire (hôtels) | Tripadvisor | 🌍 repérage, puis contact direct |
| SEO / GEO | OpenSEO (crédits), Semrush | 🌍 coût à confirmer au-delà de 2 000 crédits |
| Présentations | Gamma, SlidesGPT, Canva, Figma | 🌍 |
| Sites et apps | Lovable (3 projets d'essai, aucun YEBA), Webflow, Vercel (0 projet YEBA), B12 | 🌍 |
| Vidéo, audio | Descript, Scriptivox | 🌍 jamais d'enregistrement de stagiaire sans consentement |
| Automatisation | Make | 🌍 (UE possible selon l'offre : à vérifier) |
| CRM | HubSpot | 🌍 |
| Signature | Docusign | 🌍 préférer Yousign 🇪🇺 |
| Base Postgres | Supabase | région UE à choisir à la création |

Hors service le 2026-12-10 : `baserow`, `powerpoint`, `perplexity`, `21st`
(proxy). `composio` demande une authentification.

## 3. Serveurs MCP du dépôt (`.mcp.json`)

`baserow` 🇪🇺 · `playwright` 🏠 · `chrome-devtools` 🏠 · `powerpoint` 🏠 ·
`perplexity` 🌍 · `composio` 🌍 (confirmation par action) · `google-ads` et
`meta-ads` (**argent réel : un « oui » explicite avant toute création ou
modification de campagne, d'enchère ou de budget**) · `21st` 🌍.

## 4. Skills : lequel appeler

| Besoin | Skill |
|---|---|
| Formation, PowerPoint, charte, gouvernance | **ce skill** (`yeba-super`) |
| Fichiers Office / PDF | `anthropic-skills:pptx`, `docx`, `xlsx`, `pdf` |
| Étude de marché, idées de formation | `anthropic-skills:etude-de-marche-yeba`, `anthropic-skills:idees-formations-ia-yeba` |
| Tester une idée de business | `founder-plan`, `founder-board`, `founder-offer`, `founder-pricing`, `founder-cfo`, `founder-competitors` |
| Challenger une décision | `llm-council`, `arena` |
| SEO classique | `claude-seo`, `seo-*`, `marketing-skills`, `marketing:seo-audit` |
| GEO (être cité par les IA) | `geo`, `geo-audit`, `geo-citability`, `geo-llmstxt` |
| SEA | skills Ads de `marketing-skills`, `small-business:ad-manager` |
| Réseaux sociaux | `social-media-skills`, `*-sms`, `ig-*`, `linkedin-skills` |
| Blog | `claude-blog` |
| Site web | `ui-ux-pro-max`, `impeccable`, `web-quality-skills`, `frontend-slides`, `claude-site-audit:site-audit` |
| Accessibilité | `design:accessibility-review`, `a11y-debugging` |
| RGPD / contrats | `privacy-legal:*`, `legal:*` |
| Vente / pipeline | `sales:*`, `small-business:proposal-builder`, `small-business:lead-triage` |
| Vidéo | `higgsfield` 🌍, `openmontage`, `video-context` 🏠 |
| Sécurité | `security-sweep`, `security-scanning`, `/security-review` |

À ne pas activer par défaut : `caveman` / `ultracave`, car Aurélien veut un
raisonnement détaillé. Les consignes d'Aurélien passent avant la règle de
`superpowers`, qui impose un skill à chaque message.

LinkedIn : `linkedin-engager-analytics` et `linkedin-thread-monitor` collectent
des données de tiers via Apify. Établir la **base légale RGPD** avant tout usage.

## 5. Implémenter une solution d'IA chez un client : méthode

1. **Cartographier** le processus actuel : temps perdu, erreurs, données touchées.
2. **Classer** : RGPD (données ?) et IA Act (niveau de risque ?), voir la fiche 03.
3. **Choisir** l'outil le plus souverain qui fait le travail : n8n + Baserow +
   modèle hébergé en UE (Mistral via La Plateforme, ou API Claude avec DPA)
   avant les SaaS US.
4. **Construire** avec un contrôle humain à chaque sortie (bouton « Validé pour
   envoi »).
5. **Mesurer** la valeur : heures gagnées par mois × coût horaire. C'est le
   niveau 4 de Kirkpatrick et l'argument de vente.
6. **Documenter** : registre RGPD, registre IA, DPA signés, charte d'usage.
7. **Former** les utilisateurs (IA Act art. 4) : la boucle avec le métier de
   formateur.

## 6. Installer un nouvel outil (règle permanente)

Lire ses hooks, scripts et appels réseau. Vérifier la licence. Figer la version.
**Tester qu'il ne bloque pas la session** : context-mode exigeait Node ≥ 24.15
et a bloqué la session. Puis l'ajouter à `SKILLS.md` et à cette fiche.
