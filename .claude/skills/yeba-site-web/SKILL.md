---
name: yeba-site-web
description: Chef d'orchestre pour concevoir, construire, référencer (SEO + GEO) et livrer un site internet client ou le site de YEBA FORMATIONS, de l'idée à la mise en ligne. À utiliser pour toute demande de site, landing page, refonte, audit SEO/GEO, fichier llms.txt, données structurées, fiche Google Business, ou maquette de démonstration pour le portfolio.
---

# Site web : de l'idée à la mise en ligne (YEBA WEB)

Objectif : des sites « limités seulement par l'imagination », mais toujours **trouvables** (SEO), **citables
par les IA** (GEO), **conformes** (RGPD, accessibilité) et **souverains** (hébergement UE par défaut).

## 0. Cadrer (avant tout)
- Pour qui ? YEBA FORMATIONS (appliquer le skill `yeba-charte`) ou un client (sa charte à lui ; **aucune trace
  de YEBA** si Aurélien travaille pour un autre centre de formation).
- Demander, sans rien inventer : activité, villes visées, 3 concurrents, objectif (appels, réservations, ventes),
  contenus et photos disponibles, accès au nom de domaine. Le domaine est **enregistré au nom du client**.
- Chiffrer avec l'onglet Estimation de YEBA WEB (logiciel local d'Aurélien). Les prix ne figurent pas dans ce dépôt public.

## 1. Concevoir (choisir l'outil selon le projet)
| Besoin | Outil |
|---|---|
| Direction artistique, maquette | Figma (MCP `Figma`, skills `figma:*`), `huashu-design`, `ui-ux-pro-max`, `impeccable` |
| Visuels | Unsplash (MCP), `codesign` (IMG.LY), Canva (MCP) ; jamais de logo généré par IA |
| Site rapide sans code | Framer (MCP), Webflow (MCP), B12 (MCP), Lovable (MCP) : **vérifier l'hébergement** (souvent hors UE) |
| Site souverain | HTML/Astro ou WordPress, hébergé chez OVHcloud, o2switch, Scaleway (UE) |
| Démo animée, page de présentation | `frontend-slides`, artefacts Claude (privés par défaut) |

Règles de design : contraste ≥ 4,5:1, taille de texte ≥ 16 px, navigation au clavier, textes alternatifs,
`prefers-reduced-motion` respecté, polices **auto-hébergées** (Google Fonts = transfert d'IP hors UE).

## 2. Construire
- Mobile d'abord ; poids de page minimal (images WebP/AVIF, pas de librairie inutile).
- Formulaires : case de consentement non pré-cochée, finalité et durée de conservation affichées, pas de champ superflu.
- Mesure d'audience sans cookie (Matomo configuré en exemption CNIL, Plausible, Simple Analytics) ou bandeau
  de consentement conforme (tarteaucitron.js).
- Assistant IA sur le site → **IA Act art. 50** : informer l'utilisateur qu'il échange avec une IA.

## 3. Référencer : SEO + GEO
1. SEO technique : `claude-seo`, `seo-*`, Chrome DevTools MCP (`lighthouse_audit`), `debug-optimize-lcp`.
2. Mots-clés et concurrents : Semrush (MCP, skills `Semrush:keyword-research`, `Semrush:serp-analysis`) ou OpenSEO
   (demander l'accord avant un lot de plus de 2 000 crédits).
3. GEO : `geo-audit`, `geo-citability`, `geo-llmstxt`, `geo-schema`, `geo-crawlers`, `seo-geo-consultant`.
   Dans YEBA WEB, l'onglet « SEO + GEO avancé » génère JSON-LD, llms.txt et robots.txt.
4. Local : fiche Google Business Profile complète, mêmes nom, adresse et téléphone partout, avis récents.
5. Déclarer le site dans Google Search Console **et** Bing Webmaster Tools.

## 4. Livrer
- Contrôle : Lighthouse ≥ 90 (performance, accessibilité, SEO), test des résultats enrichis Google, liens, formulaires.
- Mentions légales (LCEN art. 1-1), politique de confidentialité, registre de traitement du client mis à jour.
- Cession des droits d'auteur écrite et précise (CPI art. L131-3).
- Formation du client : **devis et facture séparés** (formation exonérée si attestation, finançable OPCO) ;
  ne jamais inclure le site dans une formation financée.
- Portfolio : uniquement avec l'accord écrit du client ; un concept de démonstration reste étiqueté comme tel.

## Signalements automatiques
- **RGPD** : formulaires, outils d'analyse, hébergement, prospection (intérêt légitime en B2B, opposition respectée,
  y compris l'opposition SIRENE à la prospection, code de commerce art. A123-96).
- **Chapitre V du RGPD** : tout outil hébergé hors UE (Webflow, Framer, Lovable, Vercel, Semrush…) → ne pas y mettre
  de données personnelles de clients ou de stagiaires sans encadrement.
- **IA Act** : chatbot ou contenu généré présenté au public → obligations de transparence (art. 50).
