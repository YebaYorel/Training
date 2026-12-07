"""Deux identités visuelles, un seul moteur.

- "yeba"   : charte YEBA FORMATIONS (bleu #1B3A6B, or #C9AB4C, noir #121212, blanc ; Montserrat / Inter ; logo officiel).
- "neutre" : marque blanche pour un autre centre (sarcelle / ambre / ardoise ; Atkinson Hyperlegible) :
             AUCUNE trace de YEBA (ni logo, ni nom, ni SIRET, ni NDA, ni Qualiopi, ni métadonnées).

Dans les deux cas, la dernière diapositive présente le formateur et remercie le groupe (principe non négociable
d'Aurélien) : voir FORMATEUR ci-dessous et gabarits.diapo_formateur().
"""
from pathlib import Path

RACINE = Path(__file__).resolve().parents[4]          # racine du dépôt
POLICES = RACINE / "site/scripts/documents-pdf/polices"

MARQUES = {
    "yeba": dict(
        nom="YEBA FORMATIONS",
        prim="1B3A6B", prim_c="9CC3F0", acc="C9AB4C", acc_c="E3C979", fond="121212", fond2="1E2A40",
        blanc="FFFFFF", rouge_f="B3261E", vert_f="1E7A45",
        titre="Montserrat", texte="Inter",
        logo=RACINE / "site/public/media/logo-yeba.png",
        auteur="YEBA FORMATIONS — Aurélien LUMEKA",
        # SVG (illustrations) : personnage et pictogrammes recolorés
        svg=dict(TEAL="#1B3A6B", TEAL_C="#9CC3F0", AMBRE="#C9AB4C", ARD="#121212"),
        pied_pdf="YEBA FORMATIONS — SIRET 814 622 262 00032 — NDA 04973676397 — Qualiopi 25FOR02027.1",
    ),
    "neutre": dict(
        nom="",
        # prim 0B625B : texte blanc dessus = 7,2:1 (AAA)
        prim="0B625B", prim_c="5EEAD4", acc="F2A93B", acc_c="F2A93B", fond="111827", fond2="1F2937",
        blanc="FFFFFF", rouge_f="B3261E", vert_f="1E7A45",
        titre="Atkinson Hyperlegible", texte="Atkinson Hyperlegible",
        logo=None,
        auteur="",
        svg=dict(TEAL="#0F766E", TEAL_C="#5EEAD4", AMBRE="#F2A93B", ARD="#111827"),
        pied_pdf="",
    ),
}

# Présentation du formateur : diapositive finale OBLIGATOIRE, avec ou sans logo, quel que soit l'animateur.
# Données publiques fournies par Aurélien lui-même (photo déjà publiée sur son site, profil LinkedIn public).
FORMATEUR = dict(
    nom="Aurélien LUMEKA",
    titre="Formateur & consultant",
    expertises=["Vente · Management", "Soft skills", "IA · Automatisation", "RGPD · IA Act"],
    certifs=["Google AI Specialist", "SecNumacadémie (ANSSI)", "MOOC RGPD (CNIL)", "Référent handicap"],
    linkedin="https://www.linkedin.com/in/aur%C3%A9lien-lumeka-174353172/",
    photo=RACINE / "site/public/media/aurelien-lumeka.jpg",
)


def charger(nom):
    if nom not in MARQUES:
        raise ValueError(f"marque inconnue : {nom} (yeba | neutre)")
    return dict(MARQUES[nom], cle=nom)
