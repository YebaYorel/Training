# Fiche 02 — Charte YEBA et PowerPoint accessible

Fusion de : yeba-charte et yeba-powerpoint. Valeurs exactes :
`assets/charte.json` (source unique, à lire avant de produire). Variables CSS :
`assets/yeba-tokens.css`.

## 1. Quand appliquer la charte

- **Par défaut** : toute production pour Aurélien.
- **Jamais** quand il cite un autre centre de formation : ni couleurs, ni logo,
  ni nom, ni pied de page, ni métadonnées « Auteur / Société » du fichier. Le
  contrat l'interdit. Demander la charte de ce centre. Les noms des centres
  donneurs d'ordre ne s'écrivent pas dans ce dépôt public.

## 2. Charte express

| Élément | Règle |
|---|---|
| Bleu `#1B3A6B` | dominante, confiance, RGPD |
| Or `#C9AB4C` | accents. **Jamais en texte sur fond blanc** (2,2:1). Autorisé sur noir (8,4:1) ou sur bleu (5,1:1, titres ≥ 28 pt gras) |
| Noir `#121212` | fonds sombres, avec texte blanc ou or. Pas de bleu sur noir (1,7:1) |
| Blanc `#FFFFFF` | clarté |
| Titres | Montserrat Bold (repli Arial Black) |
| Texte | Inter (repli Arial) |
| Poiret One | décoratif, ≥ 54 pt, couverture d'une présentation d'entreprise uniquement. **Jamais en formation** (trait trop fin) |
| Images | « Cyber-Garage Premium » : fonds sombres, néons bleu et or, réseaux de points, silhouette de La Réunion « 974 » |
| Pictogrammes | trait or fin, coins arrondis (RGPD, IA, cybersécurité, cloud) |
| Logo | fichiers fournis uniquement, jamais redessiné ni généré par IA |

**Logo** : `charte.json` indique `fichiers: null`. Une version PNG est intégrée à
l'artifact Pilotage (variable `window.LOGO_YEBA`). Avant de l'utiliser, demander
à Aurélien si c'est le fichier officiel, et obtenir les versions SVG et
monochromes.

Erreur connue et corrigée : `site/README.md` indiquait `#C9A84C`. La bonne
valeur est **`#C9AB4C`**.

## 3. Par support

- **PowerPoint** : §4 ci-dessous.
- **Site / HTML / artifact** : `assets/yeba-tokens.css`, polices
  **auto-hébergées** (licence OFL). **Jamais Google Fonts** : le navigateur
  enverrait l'IP du visiteur à Google (LG München, 20/01/2022, 3 O 17493/20).
  Drapeau **RGPD**.
- **Word / PDF** : titres en Montserrat Bold bleu, texte en Inter noir sur blanc,
  filets or seulement décoratifs. Incorporer les polices, ou prévoir les replis.

## 4. PowerPoint YEBA : moderne et accessible

### Avant de produire
Organisme (YEBA ou autre centre) · couleurs (`null` dans la charte = demander) ·
sujet, public, handicaps connus · jours, horaires, pauses (donnés par Aurélien).

### Règles non négociables

| Règle | Valeur |
|---|---|
| Titres | ≥ 40 pt, gras |
| Texte | ≥ 28 pt, jamais < 24 pt |
| Contenu | **mots-clés**, pas de phrases : ≤ 6 mots par ligne, ≤ 20 mots par diapo |
| Contraste | ≥ 4,5:1 (WCAG 2.1 AA), viser 7:1 (AAA) |
| Polices | sans empattement, pas d'italique long, pas de MAJUSCULES sur plus de 3 mots |
| Mots | jamais coupés : zone de texte assez large, césure désactivée |
| Lignes / formes | ne traversent **jamais** un texte |
| Images | texte alternatif rempli |
| Couleur | jamais seule porteuse de sens : ajouter une icône ou un mot |
| Format | 16:9, une idée par diapo, ordre de lecture logique |

Un exemple réunionnais par notion clé : gros visuel + 3 mots, le détail dans les
notes du formateur.

### Fabrication

1. Construire le .pptx avec `anthropic-skills:pptx` ou python-pptx, en fixant
   **explicitement** chaque taille de police.
2. Préfixer `!!` les objets récurrents (`!!titre`, `!!logo`) pour que Morph les
   anime.
3. Transitions :
   ```bash
   python .claude/skills/yeba-super/scripts/transitions.py entree.pptx sortie.pptx \
     --defaut morph --diapo 1:vortex --diapo 8:prisme
   python .claude/skills/yeba-super/scripts/transitions.py --liste
   ```
   Morph partout, plus 2 ou 3 effets forts au maximum (ouverture, changement de
   module, conclusion). Éviter `vortex` et `nid-abeille` si le public est
   inconnu (sensibilité au mouvement, épilepsie). Proposer une version sans
   animation.
4. Contrôle (code de sortie 1 s'il reste des erreurs) :
   ```bash
   python .claude/skills/yeba-super/scripts/verifier_accessibilite.py sortie.pptx
   ```
   Corriger toutes les ERREURS, puis les ALERTES pertinentes.
5. Contrôle visuel : `soffice --headless --convert-to pdf sortie.pptx`, puis
   regarder chaque page. LibreOffice affiche Morph en fondu, c'est normal.

Pour une version web très animée (salon, pitch) : `frontend-slides`, avec les
mêmes règles et le respect de `prefers-reduced-motion`. Le .pptx reste le
livrable de référence (Qualiopi : support remis au stagiaire).

Autres outils de présentation, dans l'ordre : `huashu-design`,
`consulting-pptx`, `ppt-agent`, `academic-pptx`, `slide-maker`, `dashi-ppt`,
`bang-motion`, MCP `powerpoint`. Gamma et SlidesGPT (connecteurs) sont des
services hors UE : contenu sans donnée personnelle seulement.

## 5. Drapeaux

- **IA Act art. 50** : visuel ou vidéo généré par IA représentant de façon
  réaliste une personne ou un lieu réel → mention « image générée par IA ».
- **RGPD / droit à l'image** : portrait d'une personne réelle = accord écrit.
- Dépôt public : les .pptx et .pdf clients sont ignorés par `.gitignore`. Ne
  pas contourner.
