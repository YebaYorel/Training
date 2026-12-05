"""Insère des diapositives « QR code » (quiz, évaluation, positionnement…) dans un .pptx.

Le QR vient du Pilotage : Formations → la formation → onglet Questionnaires → « QR permanent de la
formation » → Image pour PowerPoint (PNG). Ce QR ne change jamais : la page du stagiaire attend et s'ouvre
toute seule sur l'activité que le formateur lance (salle en direct, évaluation à chaud…).

  python inserer_qr.py entree.pptx sortie.pptx --qr qr-formation.png \
      --diapo 1:"Scannez pour nous rejoindre" --diapo 9:"Quiz : à vous de jouer" --diapo 22:"Votre avis compte" \
      [--lien https://pilotage.exemple.re/p/?f=...] [--blanc]

  --diapo N:TITRE   insère une diapositive QR APRÈS la diapositive N (0 = en tête). Répétable.
  --lien            affiché en clair sous le QR (pour qui ne peut pas scanner : lecteur d'écran, vieux téléphone).
  --blanc           marque blanche (formation pour un autre centre) : aucune couleur ni mention YEBA.

Accessibilité : titre ≥ 40 pt, consigne ≥ 32 pt, lien ≥ 28 pt, QR de 11 cm (lisible du fond d'une salle de 10 m),
texte alternatif renseigné, contraste ≥ 11:1, aucune animation sur la diapositive QR.
"""
import argparse
import os
import sys

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.util import Cm, Pt

BLEU, OR, NOIR, BLANC = RGBColor(0x1B, 0x3A, 0x6B), RGBColor(0xC9, 0xAB, 0x4C), RGBColor(0x12, 0x12, 0x12), RGBColor(0xFF, 0xFF, 0xFF)


def mise_en_page_vierge(prs):
    for disposition in prs.slide_layouts:
        if disposition.name.lower() in ("blank", "vide"):
            return disposition
    return min(prs.slide_layouts, key=lambda d: len(d.placeholders))


def deplacer(prs, diapo, position):
    """python-pptx ajoute en fin : on replace la diapositive à la bonne position."""
    liste = prs.slides._sldIdLst
    elements = list(liste)
    element = elements[-1]
    liste.remove(element)
    liste.insert(position, element)


def texte(diapo, x, y, l, h, contenu, taille, couleur, gras=False, police="Montserrat", nom=None):
    zone = diapo.shapes.add_textbox(x, y, l, h)
    if nom:
        zone.name = nom
    cadre = zone.text_frame
    cadre.word_wrap = True
    p = cadre.paragraphs[0]
    p.alignment = 2  # centré
    run = p.add_run()
    run.text = contenu
    run.font.size = Pt(taille)
    run.font.bold = gras
    run.font.name = police
    run.font.color.rgb = couleur
    return zone


def diapo_qr(prs, titre, image, lien, blanc):
    d = prs.slides.add_slide(mise_en_page_vierge(prs))
    L, H = prs.slide_width, prs.slide_height
    fond = d.background.fill
    fond.solid()
    fond.fore_color.rgb = BLANC if blanc else BLEU
    couleur_titre = NOIR if blanc else BLANC
    texte(d, Cm(1), Cm(0.8), L - Cm(2), Cm(2.4), titre, 40, couleur_titre, gras=True, nom="!!titre")
    cote = min(Cm(11), H - Cm(7.5))
    # Cadre blanc autour du QR : la zone de silence est indispensable à la lecture sur fond bleu
    cadre = d.shapes.add_shape(1, (L - cote) // 2 - Cm(0.6), Cm(3.6) - Cm(0.6), cote + Cm(1.2), cote + Cm(1.2))
    cadre.fill.solid()
    cadre.fill.fore_color.rgb = BLANC
    cadre.line.color.rgb = NOIR if blanc else OR
    cadre.line.width = Pt(3)
    cadre.name = "!!cadre-qr"
    qr = d.shapes.add_picture(image, (L - cote) // 2, Cm(3.6), cote, cote)
    qr.name = "!!qr"
    # Texte alternatif (lecteurs d'écran) : python-pptx n'a pas d'API, on renseigne descr
    qr._element.nvPicPr.cNvPr.set("descr", f"QR code : {titre}. Lien : {lien}" if lien else f"QR code : {titre}")
    y = Cm(3.6) + cote + Cm(0.9)
    texte(d, Cm(1), y, L - Cm(2), Cm(1.4), "Scannez → touchez le lien", 32, couleur_titre, gras=True, police="Inter")
    if lien:
        texte(d, Cm(1), y + Cm(1.7), L - Cm(2), Cm(1.3), lien, 28, couleur_titre, police="Inter")
    d.notes_slide.notes_text_frame.text = (
        "Laisser le QR affiché 60 secondes. Les stagiaires gardent la page ouverte : elle passe seule au quiz "
        "ou à l'évaluation dès que vous lancez l'activité dans le Pilotage (salle en direct, ou bouton « Via le QR »). "
        "Personne sans smartphone : lui prêter une tablette ou lire les questions à voix haute (Qualiopi, indicateur 26)."
    )
    return d


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("entree")
    a.add_argument("sortie")
    a.add_argument("--qr", required=True, help="PNG téléchargé depuis le Pilotage")
    a.add_argument("--diapo", action="append", required=True, help="N:Titre (insère après la diapo N)")
    a.add_argument("--lien", default="")
    a.add_argument("--blanc", action="store_true")
    o = a.parse_args()
    if not os.path.isfile(o.qr):
        sys.exit(f"Image QR introuvable : {o.qr}")
    prs = Presentation(o.entree)
    demandes = []
    for x in o.diapo:
        n, _, titre = x.partition(":")
        if not n.isdigit() or not titre.strip():
            sys.exit(f"--diapo attendu sous la forme N:Titre (reçu : {x})")
        demandes.append((int(n), titre.strip()))
    # Insérer de la fin vers le début pour que les numéros donnés restent ceux du fichier d'origine
    for n, titre in sorted(demandes, reverse=True):
        if n > len(prs.slides):
            sys.exit(f"La présentation n'a que {len(prs.slides)} diapositives (demandé : après {n}).")
        diapo_qr(prs, titre, o.qr, o.lien, o.blanc)
        deplacer(prs, None, n)
    prs.save(o.sortie)
    print(f"{len(demandes)} diapositive(s) QR insérée(s) → {o.sortie}")


if __name__ == "__main__":
    main()
