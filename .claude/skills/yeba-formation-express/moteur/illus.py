"""Illustrations vectorielles (SVG -> PNG) : le personnage Teo (8 poses) + pictogrammes.
Recolorées selon la marque (neutre : sarcelle/ambre/ardoise ; yeba : bleu/or/noir).
python3 illus.py <dossier_sortie> [neutre|yeba]
"""
import sys
from pathlib import Path

import cairosvg

ICI = Path(__file__).parent
OUT = ICI / "illus"

TEAL, TEAL_C, AMBRE, ARD, BLANC = "#0F766E", "#5EEAD4", "#F2A93B", "#111827", "#FFFFFF"
ROUGE, VERT, GRIS, GRIS_F = "#D64545", "#2E9E5B", "#E5E7EB", "#9CA3AF"
PEAU, CHEV, PANT = "#B97A56", "#2B1B12", "#C9B48F"


def svg(nom, w, h, corps, scale=2):
    s = f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">{corps}</svg>'
    cairosvg.svg2png(bytestring=s.encode(), write_to=str(OUT / f"{nom}.png"), output_width=int(w * scale),
                     output_height=int(h * scale))


# ───────────────────────────── Teo ─────────────────────────────
def tete(cx=150, cy=95, regard=0):
    return (f'<circle cx="{cx}" cy="{cy}" r="52" fill="{PEAU}"/>'
            f'<path d="M{cx-52} {cy-6} Q{cx-50} {cy-70} {cx} {cy-62} Q{cx+50} {cy-70} {cx+52} {cy-6} '
            f'Q{cx+30} {cy-40} {cx} {cy-38} Q{cx-30} {cy-40} {cx-52} {cy-6} Z" fill="{CHEV}"/>'
            f'<circle cx="{cx-18+regard}" cy="{cy+2}" r="6" fill="{ARD}"/><circle cx="{cx+18+regard}" cy="{cy+2}" r="6" fill="{ARD}"/>'
            f'<path d="M{cx-16} {cy+26} Q{cx} {cy+38} {cx+16} {cy+26}" stroke="{ARD}" stroke-width="5" fill="none" stroke-linecap="round"/>')


def corps(bras_g, bras_d, jambes, badge=True):
    c = (f'<path d="M100 165 Q150 148 200 165 L212 330 L88 330 Z" fill="{TEAL}"/>'
         f'<path d="M132 160 L150 185 L168 160" stroke="{BLANC}" stroke-width="6" fill="none"/>')
    if badge:
        c += f'<rect x="168" y="200" width="30" height="20" rx="4" fill="{AMBRE}"/>'
    c += bras_g + bras_d + jambes
    return c


def bras(x0, y0, x1, y1, x2, y2):
    return (f'<path d="M{x0} {y0} L{x1} {y1} L{x2} {y2}" stroke="{TEAL}" stroke-width="30" fill="none" '
            f'stroke-linecap="round" stroke-linejoin="round"/><circle cx="{x2}" cy="{y2}" r="16" fill="{PEAU}"/>')


def jambe(x0, y0, x1, y1, x2, y2):
    return (f'<path d="M{x0} {y0} L{x1} {y1} L{x2} {y2}" stroke="{PANT}" stroke-width="34" fill="none" '
            f'stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="{x2 + 12}" cy="{y2 + 14}" rx="28" ry="14" fill="{AMBRE}"/>')


def teo(pose):
    if pose == "marche":
        b = bras(110, 180, 80, 250, 110, 300) + bras(190, 180, 225, 245, 250, 290)
        j = jambe(130, 320, 105, 420, 80, 500) + jambe(170, 320, 200, 420, 225, 500)
        extra = ""
    elif pose == "reflechit":
        b = bras(110, 180, 95, 260, 110, 320) + bras(190, 180, 215, 200, 175, 140)
        j = jambe(130, 320, 128, 420, 120, 505) + jambe(170, 320, 172, 420, 178, 505)
        extra = ""
    elif pose == "idee":
        b = bras(110, 180, 95, 260, 110, 320) + bras(190, 180, 225, 110, 235, 40)
        j = jambe(130, 320, 128, 420, 120, 505) + jambe(170, 320, 172, 420, 178, 505)
        extra = (f'<circle cx="262" cy="-8" r="0" fill="none"/>')
    elif pose == "explique":
        b = bras(110, 180, 95, 260, 110, 320) + bras(190, 180, 255, 175, 300, 150)
        j = jambe(130, 320, 128, 420, 120, 505) + jambe(170, 320, 172, 420, 178, 505)
        extra = ""
    elif pose == "saute":
        b = bras(110, 180, 70, 110, 55, 45) + bras(190, 180, 230, 110, 245, 45)
        j = jambe(130, 320, 100, 390, 120, 450) + jambe(170, 320, 205, 390, 190, 455)
        extra = ""
    elif pose == "diplome":
        b = bras(110, 180, 95, 260, 110, 320) + bras(190, 180, 230, 160, 255, 120)
        j = jambe(130, 320, 128, 420, 120, 505) + jambe(170, 320, 172, 420, 178, 505)
        extra = (f'<g transform="rotate(-20 270 110)"><rect x="240" y="80" width="90" height="34" rx="12" fill="{BLANC}" '
                 f'stroke="{ARD}" stroke-width="4"/><rect x="278" y="76" width="12" height="42" fill="{ROUGE}"/></g>')
    elif pose == "stresse":
        b = bras(110, 180, 75, 130, 105, 70) + bras(190, 180, 225, 130, 195, 70)
        j = jambe(130, 320, 128, 420, 120, 505) + jambe(170, 320, 172, 420, 178, 505)
        extra = (f'<path d="M230 40 q8 18 0 26 q-8 -8 0 -26" fill="{TEAL_C}"/>'
                 f'<path d="M70 50 q8 18 0 26 q-8 -8 0 -26" fill="{TEAL_C}"/>')
    elif pose == "salue":
        b = bras(110, 180, 95, 260, 110, 320) + bras(190, 180, 245, 150, 250, 80)
        j = jambe(130, 320, 128, 420, 120, 505) + jambe(170, 320, 172, 420, 178, 505)
        extra = ""
    else:
        raise ValueError(pose)
    dy = -30 if pose == "saute" else 0
    return f'<g transform="translate(0,{40 + dy})">{corps(b, "", j)}{tete()}{extra}</g>'


def ampoule():
    return (f'<circle cx="60" cy="55" r="40" fill="#FDE68A" stroke="{AMBRE}" stroke-width="6"/>'
            f'<rect x="44" y="92" width="32" height="22" rx="4" fill="{GRIS_F}"/>'
            + "".join(f'<line x1="{60 + 58 * c}" y1="{55 + 58 * s}" x2="{60 + 72 * c}" y2="{55 + 72 * s}" stroke="{AMBRE}" '
                      f'stroke-width="6" stroke-linecap="round"/>' for c, s in [(1, 0), (-1, 0), (0, -1), (.7, -.7), (-.7, -.7)]))


# ───────────────────────────── pictogrammes ─────────────────────────────
def cadre(contenu, fond=BLANC, bord=TEAL):
    return f'<rect x="10" y="10" width="580" height="580" rx="60" fill="{fond}" stroke="{bord}" stroke-width="14"/>{contenu}'


def picto(nom):
    P = {
        "stock": f'<rect x="120" y="330" width="360" height="40" fill="{GRIS_F}"/>' + "".join(
            f'<rect x="{140 + i*110}" y="{210 - (i % 2) * 60}" width="100" height="{120 + (i % 2) * 60}" fill="#C4924F" stroke="#9C6E35" stroke-width="6"/>'
            for i in range(3)) + f'<path d="M120 450 L480 450" stroke="{ROUGE}" stroke-width="10" stroke-dasharray="20 14"/>'
              f'<text x="300" y="520" font-family="Atkinson Hyperlegible, Arial" font-weight="700" font-size="56" fill="{TEAL}" text-anchor="middle">SS</text>',
        "abc": "".join(f'<rect x="{110 + i*130}" y="{470 - h}" width="110" height="{h}" fill="{c}"/>'
                       f'<text x="{165 + i*130}" y="530" font-family="Atkinson Hyperlegible, Arial" font-weight="700" font-size="60" fill="{ARD}" text-anchor="middle">{l}</text>'
                       for i, (h, c, l) in enumerate([(330, TEAL, "A"), (170, AMBRE, "B"), (70, GRIS_F, "C")])),
        "inventaire": f'<rect x="150" y="110" width="300" height="400" rx="20" fill="{BLANC}" stroke="{ARD}" stroke-width="10"/>'
                      f'<rect x="230" y="80" width="140" height="60" rx="14" fill="{TEAL}"/>' + "".join(
            f'<path d="M190 {200 + k*80} l25 25 l45 -50" stroke="{VERT}" stroke-width="14" fill="none"/>'
            f'<rect x="290" y="{200 + k*80}" width="120" height="18" rx="6" fill="{GRIS_F}"/>' for k in range(4)),
        "camion": f'<rect x="60" y="210" width="330" height="190" rx="14" fill="{BLANC}" stroke="{TEAL}" stroke-width="12"/>'
                  f'<path d="M390 260 L480 260 L540 330 L540 400 L390 400 Z" fill="{TEAL}"/>'
                  + "".join(f'<circle cx="{x}" cy="420" r="40" fill="{ARD}"/><circle cx="{x}" cy="420" r="16" fill="{AMBRE}"/>' for x in (140, 320, 480)),
        "recyclage": "".join(f'<g transform="rotate({a} 300 300)"><path d="M300 120 L380 250 L330 250 L330 330 L270 330 L270 250 L220 250 Z" '
                             f'fill="{TEAL if a == 0 else (VERT if a == 120 else AMBRE)}"/></g>' for a in (0, 120, 240)),
        "cadencier": f'<rect x="80" y="110" width="440" height="380" fill="{BLANC}" stroke="{ARD}" stroke-width="8"/>' + "".join(
            f'<line x1="80" y1="{160 + k*55}" x2="520" y2="{160 + k*55}" stroke="{GRIS_F}" stroke-width="4"/>' for k in range(6)) + "".join(
            f'<line x1="{170 + k*70}" y1="110" x2="{170 + k*70}" y2="490" stroke="{GRIS_F}" stroke-width="4"/>' for k in range(5))
            + f'<rect x="80" y="110" width="440" height="50" fill="{TEAL}"/><rect x="450" y="270" width="70" height="55" fill="{AMBRE}"/>',
        "gondole": f'<rect x="90" y="90" width="20" height="440" fill="{ARD}"/><rect x="490" y="90" width="20" height="440" fill="{ARD}"/>'
                   + "".join(f'<rect x="110" y="{150 + k*95}" width="380" height="14" fill="{GRIS_F}"/>' +
                             "".join(f'<rect x="{125 + i*60}" y="{95 + k*95}" width="48" height="55" rx="6" fill="{[TEAL, AMBRE, VERT, ROUGE][(i + k) % 4]}"/>' for i in range(6))
                             for k in range(4))
                   + f'<path d="M520 270 L575 270" stroke="{AMBRE}" stroke-width="12"/><circle cx="548" cy="240" r="18" fill="{ARD}"/>',
        "calcul": f'<rect x="150" y="90" width="300" height="420" rx="30" fill="{ARD}"/><rect x="185" y="125" width="230" height="90" rx="10" fill="{TEAL_C}"/>'
                  + "".join(f'<rect x="{185 + (k % 3)*80}" y="{240 + (k // 3)*80}" width="62" height="62" rx="10" fill="{AMBRE if k == 11 else GRIS}"/>' for k in range(12)),
        "omnicanal": f'<rect x="80" y="160" width="170" height="300" rx="24" fill="{ARD}"/><rect x="95" y="190" width="140" height="230" fill="{TEAL_C}"/>'
                     f'<path d="M300 200 L520 200 L490 360 L330 360 Z" fill="{TEAL}"/><circle cx="350" cy="410" r="28" fill="{ARD}"/><circle cx="470" cy="410" r="28" fill="{ARD}"/>'
                     f'<path d="M250 300 C 280 260 300 260 320 280" stroke="{AMBRE}" stroke-width="12" fill="none"/>',
        "veille": f'<circle cx="260" cy="260" r="140" fill="none" stroke="{TEAL}" stroke-width="36"/><path d="M360 360 L500 500" stroke="{TEAL}" stroke-width="60" stroke-linecap="round"/>'
                  f'<path d="M200 300 L250 240 L290 280 L340 210" stroke="{AMBRE}" stroke-width="16" fill="none"/>',
        "alerte": f'<path d="M300 90 L530 500 L70 500 Z" fill="{AMBRE}" stroke="{ARD}" stroke-width="12" stroke-linejoin="round"/>'
                  f'<rect x="282" y="220" width="36" height="160" rx="12" fill="{ARD}"/><circle cx="300" cy="430" r="24" fill="{ARD}"/>',
        "euro": f'<circle cx="300" cy="300" r="220" fill="{AMBRE}" stroke="{ARD}" stroke-width="12"/>'
                f'<text x="300" y="390" font-family="Atkinson Hyperlegible, Arial" font-weight="700" font-size="260" fill="{ARD}" text-anchor="middle">€</text>',
        "barres": f'<line x1="100" y1="500" x2="520" y2="500" stroke="{ARD}" stroke-width="10"/>' + "".join(
            f'<rect x="{130 + i*95}" y="{500 - h}" width="70" height="{h}" fill="{TEAL if i < 3 else AMBRE}"/>' for i, h in enumerate([150, 230, 200, 330]))
            + f'<path d="M150 330 L250 260 L340 290 L450 150" stroke="{ROUGE}" stroke-width="12" fill="none"/>',
        "jauge": f'<path d="M100 400 A200 200 0 0 1 500 400" stroke="{GRIS}" stroke-width="60" fill="none"/>'
                 f'<path d="M100 400 A200 200 0 0 1 400 227" stroke="{TEAL}" stroke-width="60" fill="none"/>'
                 f'<path d="M300 400 L410 250" stroke="{ARD}" stroke-width="16" stroke-linecap="round"/><circle cx="300" cy="400" r="26" fill="{ARD}"/>',
        "cv": f'<rect x="140" y="80" width="320" height="440" rx="20" fill="{BLANC}" stroke="{ARD}" stroke-width="10"/>'
              f'<circle cx="230" cy="180" r="50" fill="{TEAL_C}"/>' + "".join(
            f'<rect x="{180 if k > 1 else 300}" y="{150 + k*60 if k < 2 else 270 + (k-2)*55}" width="{120 if k < 2 else 240}" height="18" rx="6" fill="{GRIS_F}"/>' for k in range(6)),
        "equipe": "".join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c}"/><path d="M{x - r*1.5} {y + r*3.2} Q{x} {y + r*0.9} {x + r*1.5} {y + r*3.2} Z" fill="{c}"/>'
                          for x, y, r, c in [(180, 230, 50, TEAL), (420, 230, 50, AMBRE), (300, 190, 62, ARD)]),
        "planning": f'<rect x="70" y="110" width="460" height="390" rx="20" fill="{BLANC}" stroke="{ARD}" stroke-width="10"/>'
                    f'<rect x="70" y="110" width="460" height="70" rx="20" fill="{TEAL}"/>' + "".join(
            f'<rect x="{150 + (k*67) % 330}" y="{210 + (k % 5)*55}" width="{90 + (k % 3)*30}" height="34" rx="8" fill="{[TEAL_C, AMBRE, GRIS_F][k % 3]}"/>' for k in range(10)),
        "bouclier": f'<path d="M300 70 L500 140 L480 330 Q440 470 300 530 Q160 470 120 330 L100 140 Z" fill="{TEAL}" stroke="{ARD}" stroke-width="10"/>'
                    f'<path d="M210 300 L280 370 L400 230" stroke="{BLANC}" stroke-width="34" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
        "cible": "".join(f'<circle cx="300" cy="300" r="{r}" fill="{c}"/>' for r, c in [(230, ROUGE), (175, BLANC), (120, ROUGE), (65, BLANC)])
                 + f'<path d="M300 300 L520 120" stroke="{ARD}" stroke-width="14"/><path d="M520 120 l-60 10 l50 -50 Z" fill="{AMBRE}"/>',
        "reunion": f'<ellipse cx="300" cy="360" rx="220" ry="90" fill="#C4924F"/>' + "".join(
            f'<circle cx="{300 + 250*c}" cy="{360 + 120*s - 60}" r="40" fill="{[TEAL, AMBRE, ARD, TEAL_C, VERT, ROUGE][k]}"/>'
            for k, (c, s) in enumerate([(-1, 0), (1, 0), (-.6, -.8), (.6, -.8), (-.6, .9), (.6, .9)])),
        "gantt": f'<line x1="90" y1="100" x2="90" y2="510" stroke="{ARD}" stroke-width="8"/>' + "".join(
            f'<rect x="{110 + a}" y="{130 + k*75}" width="{b}" height="44" rx="10" fill="{[TEAL, AMBRE, TEAL_C, VERT, ROUGE][k]}"/>'
            for k, (a, b) in enumerate([(0, 160), (120, 180), (240, 140), (300, 160), (420, 70)])),
        "texte": f'<rect x="140" y="70" width="320" height="460" rx="18" fill="{BLANC}" stroke="{ARD}" stroke-width="10"/>'
                 f'<rect x="180" y="120" width="240" height="34" rx="8" fill="{TEAL}"/>' + "".join(
            f'<rect x="180" y="{190 + k*48}" width="{240 if k % 3 else 170}" height="18" rx="6" fill="{GRIS_F}"/>' for k in range(6))
                 + f'<rect x="180" y="470" width="120" height="22" rx="6" fill="{AMBRE}"/>',
        "tableur": f'<rect x="80" y="110" width="440" height="380" rx="14" fill="{BLANC}" stroke="{ARD}" stroke-width="10"/>'
                   f'<rect x="80" y="110" width="440" height="60" rx="14" fill="{TEAL}"/>' + "".join(
            f'<line x1="80" y1="{230 + k*65}" x2="520" y2="{230 + k*65}" stroke="{GRIS_F}" stroke-width="5"/>' for k in range(4)) + "".join(
            f'<line x1="{190 + k*110}" y1="170" x2="{190 + k*110}" y2="490" stroke="{GRIS_F}" stroke-width="5"/>' for k in range(3))
                   + f'<text x="135" y="152" font-family="Atkinson Hyperlegible, Arial" font-weight="700" font-size="44" fill="{BLANC}">fx</text>'
                   + f'<rect x="300" y="300" width="110" height="65" fill="{AMBRE}" opacity="0.9"/>',
        "diaporama": f'<rect x="70" y="100" width="460" height="300" rx="14" fill="{BLANC}" stroke="{ARD}" stroke-width="10"/>'
                     f'<path d="M300 400 L300 470 M230 500 L300 470 L370 500" stroke="{ARD}" stroke-width="12" fill="none" stroke-linecap="round"/>'
                     + "".join(f'<rect x="{130 + i*80}" y="{340 - h}" width="55" height="{h}" fill="{c}"/>'
                               for i, (h, c) in enumerate([(90, TEAL), (140, TEAL), (120, TEAL_C), (190, AMBRE)]))
                     + f'<rect x="120" y="135" width="200" height="24" rx="8" fill="{ARD}"/>',
        "imprimante": f'<rect x="170" y="80" width="260" height="150" fill="{BLANC}" stroke="{ARD}" stroke-width="10"/>'
                      f'<rect x="90" y="220" width="420" height="190" rx="24" fill="{TEAL}"/>'
                      f'<rect x="170" y="350" width="260" height="190" fill="{BLANC}" stroke="{ARD}" stroke-width="10"/>'
                      + "".join(f'<rect x="200" y="{395 + k*40}" width="200" height="16" rx="6" fill="{GRIS_F}"/>' for k in range(3))
                      + f'<circle cx="455" cy="270" r="16" fill="{AMBRE}"/>',
        "usb": f'<rect x="210" y="200" width="180" height="320" rx="30" fill="{TEAL}"/>'
               f'<rect x="240" y="90" width="120" height="120" fill="{GRIS}" stroke="{ARD}" stroke-width="8"/>'
               f'<rect x="265" y="120" width="25" height="25" fill="{ARD}"/><rect x="310" y="120" width="25" height="25" fill="{ARD}"/>'
               f'<circle cx="300" cy="420" r="34" fill="{AMBRE}"/>',
        "pdf": f'<path d="M150 70 L380 70 L460 150 L460 530 L150 530 Z" fill="{BLANC}" stroke="{ARD}" stroke-width="10" stroke-linejoin="round"/>'
               f'<path d="M380 70 L380 150 L460 150" fill="{GRIS}" stroke="{ARD}" stroke-width="8"/>'
               f'<rect x="110" y="290" width="300" height="120" rx="16" fill="{ROUGE}"/>'
               f'<text x="260" y="378" font-family="Atkinson Hyperlegible, Arial" font-weight="700" font-size="84" fill="{BLANC}" text-anchor="middle">PDF</text>',
        "dossier": f'<path d="M70 150 L250 150 L290 200 L530 200 L530 490 L70 490 Z" fill="{AMBRE}" stroke="{ARD}" stroke-width="10" stroke-linejoin="round"/>'
                   f'<rect x="120" y="230" width="360" height="230" fill="{BLANC}" stroke="{ARD}" stroke-width="6"/>'
                   + "".join(f'<rect x="150" y="{260 + k*45}" width="{300 if k else 200}" height="18" rx="6" fill="{GRIS_F if k else TEAL}"/>' for k in range(4)),
        "jury": "".join(f'<circle cx="{x}" cy="230" r="48" fill="{c}"/><path d="M{x-70} 380 Q{x} 270 {x+70} 380 Z" fill="{c}"/>'
                        for x, c in ((160, TEAL), (300, ARD), (440, TEAL_C)))
                + f'<rect x="70" y="370" width="460" height="70" rx="12" fill="#C4924F"/>',
        "etoile": f'<path d="M300 70 L365 230 L535 235 L400 340 L450 510 L300 410 L150 510 L200 340 L65 235 L235 230 Z" fill="{AMBRE}" stroke="{ARD}" stroke-width="10" stroke-linejoin="round"/>',
        "cle": f'<circle cx="200" cy="300" r="110" fill="none" stroke="{AMBRE}" stroke-width="44"/><path d="M310 300 L530 300 M470 300 L470 380 M410 300 L410 360" stroke="{AMBRE}" stroke-width="44" stroke-linecap="round"/>',
        "flagrant": f'<circle cx="300" cy="300" r="230" fill="{ROUGE}"/><text x="300" y="400" font-family="Atkinson Hyperlegible, Arial" '
                    f'font-weight="700" font-size="300" fill="{BLANC}" text-anchor="middle">!</text>',
        "carte": f'<rect x="80" y="170" width="440" height="270" rx="30" fill="{TEAL}"/><rect x="80" y="220" width="440" height="50" fill="{ARD}"/>'
                 f'<rect x="120" y="320" width="80" height="60" rx="10" fill="{AMBRE}"/>'
                 + "".join(f'<path d="M{400 + i*30} 300 a{40 + i*25} {40 + i*25} 0 0 1 0 90" stroke="{BLANC}" stroke-width="12" fill="none"/>' for i in range(3)),
        "ishikawa": f'<path d="M80 300 L470 300" stroke="{ARD}" stroke-width="12"/><path d="M470 260 L540 300 L470 340 Z" fill="{ROUGE}"/>'
                    + "".join(f'<path d="M{150 + i*110} {180 if k else 420} L{220 + i*110} 300" stroke="{TEAL}" stroke-width="10"/>' for i in range(3) for k in (0, 1)),
        "smart": "".join(f'<rect x="{40 + i*106}" y="200" width="96" height="200" rx="18" fill="{[TEAL, AMBRE, TEAL, AMBRE, TEAL][i]}"/>'
                         f'<text x="{88 + i*106}" y="340" font-family="Atkinson Hyperlegible, Arial" font-weight="700" font-size="110" fill="{BLANC if i % 2 == 0 else ARD}" text-anchor="middle">{l}</text>'
                         for i, l in enumerate("SMART")),
        "ok": f'<circle cx="300" cy="300" r="270" fill="{VERT}"/><path d="M160 310 L260 410 L450 200" stroke="white" stroke-width="60" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
        "ko": f'<circle cx="300" cy="300" r="270" fill="{ROUGE}"/><path d="M190 190 L410 410 M410 190 L190 410" stroke="white" stroke-width="60" stroke-linecap="round"/>',
        "stop": f'<polygon points="190,40 410,40 560,190 560,410 410,560 190,560 40,410 40,190" fill="{ROUGE}" stroke="white" stroke-width="20"/>'
                f'<text x="300" y="350" font-family="Atkinson Hyperlegible, Arial" font-weight="700" font-size="150" fill="white" text-anchor="middle">STOP</text>',
        "chrono": f'<circle cx="300" cy="330" r="230" fill="{TEAL}" stroke="{AMBRE}" stroke-width="26"/><rect x="250" y="30" width="100" height="60" rx="14" fill="{AMBRE}"/>'
                  f'<path d="M300 330 L300 170" stroke="white" stroke-width="22" stroke-linecap="round"/><path d="M300 330 L400 380" stroke="white" stroke-width="16" stroke-linecap="round"/>',
    }
    return P[nom]


def halo(f):
    from PIL import Image, ImageFilter
    im = Image.open(f).convert("RGBA")
    a = im.split()[3].filter(ImageFilter.MaxFilter(13))
    base = Image.new("RGBA", im.size, (255, 255, 255, 0))
    base.paste(Image.new("RGBA", im.size, (255, 255, 255, 255)), (0, 0), a)
    base.alpha_composite(im)
    base.save(f)


def palette(marque="neutre"):
    """Recolore toutes les illustrations selon la marque (voir marque.py)."""
    from marque import charger
    globals().update(charger(marque)["svg"])


def main(sortie=None, marque="neutre"):
    global OUT
    OUT = Path(sortie) if sortie else OUT
    OUT.mkdir(parents=True, exist_ok=True)
    palette(marque)
    for pose in ("marche", "reflechit", "idee", "explique", "saute", "diplome", "stresse", "salue"):
        svg(f"teo_{pose}", 360, 600, teo(pose))
        halo(OUT / f"teo_{pose}.png")
    svg("ampoule", 120, 130, ampoule())
    for nom in ("stock", "abc", "inventaire", "camion", "recyclage", "cadencier", "gondole", "calcul", "omnicanal", "veille",
                "alerte", "euro", "barres", "jauge", "cv", "equipe", "planning", "bouclier", "cible", "reunion", "gantt",
                "flagrant", "carte", "ishikawa", "smart", "ok", "ko", "stop", "chrono", "texte", "tableur", "diaporama",
                "imprimante", "usb", "pdf", "dossier", "jury", "etoile", "cle"):
        nu = nom in ("ok", "ko", "stop", "recyclage", "euro", "cible", "flagrant", "smart", "etoile", "cle")
        svg(f"p_{nom}", 600, 600, picto(nom) if nu else cadre(picto(nom)))
    print("OK")


if __name__ == "__main__":
    main(*(sys.argv[1:3]))
