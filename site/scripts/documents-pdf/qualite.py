"""Documents du système qualité YEBA FORMATIONS (procédures, registres, dossiers d'audit) aux couleurs YEBA.

Le CONTENU des documents n'est pas dans ce dépôt public (il fait partie du Pack Qualiopi et des procédures internes) :
il est lu depuis un module Python privé, par défaut livrables-prives/qualiopi/contenus.py, qui expose DOCUMENTS,
une liste de dictionnaires :
    {'ref': 'YEBA-DOC-14', 'titre': ..., 'version': '3.0', 'date': '06/12/2026', 'indicateurs': '12',
     'statut': ..., 'diffusion': ..., 'nouveautes': [...], 'blocs': [('h', 'Titre'), ('p', 'Texte'), ('puces', [...]),
     ('tableau', [entêtes], [[cellules]], [largeurs relatives]), ('encart', 'Texte'), ('alerte', 'Texte'),
     ('formulaire', 'Titre', [champs], lignes_par_champ), ('saut',)]}

Usage : python qualite.py [chemin/contenus.py] [YEBA-DOC-14 ...]   → livrables-prives/qualiopi/pdf/*.pdf
Charte : bleu #1B3A6B, or #C9AB4C jamais en texte sur fond blanc, Montserrat (titres), Atkinson Hyperlegible (texte).
"""
import importlib.util
import re
import sys
import unicodedata
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.platypus import (BaseDocTemplate, Frame, KeepTogether, PageBreak, PageTemplate, Paragraph, Spacer,
                                Table, TableStyle)

from charte import BLEU, FILET, FOND, GRIS, LEGAL, LOGO, LOGO_RATIO, NOIR, OR, OR_FOND, esc, styles

RACINE = Path(__file__).resolve().parents[3]
SORTIE = RACINE / 'livrables-prives' / 'qualiopi' / 'pdf'
ST = styles(11)  # corps 11 pt : lisible en audit comme par un stagiaire malvoyant (avec zoom)
LARGEUR = A4[0] - 36 * mm


def md(t):
    """Gras **…** et italique _…_ ; le reste est échappé."""
    t = esc(t)
    # → et ≥ manquent dans Atkinson et Montserrat : on les prend dans DejaVu plutôt que d'afficher un carré vide.
    t = re.sub(r'([→≥])', r'<font name="DJ">\1</font>', t)
    t = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', t)
    return re.sub(r'(?<![A-Za-z0-9])_(.+?)_(?![A-Za-z0-9])', r'<i>\1</i>', t)


def P(t, s='p'):
    return Paragraph(md(t), ST[s])


def mot_le_plus_long(texte, police, corps):
    mots = re.sub(r'\*\*|_', '', str(texte)).split()
    return max((stringWidth(m, police, corps) for m in mots), default=0)


def largeurs_sans_coupure(entetes, lignes, largeurs):
    """Aucune colonne plus étroite que son mot le plus long : jamais de mot coupé en fin de ligne (consigne d'Aurélien)."""
    total = sum(largeurs)
    larg = [LARGEUR * l / total for l in largeurs]
    marge = 14  # rembourrage gauche + droite de la cellule (points)
    mini = []
    for i in range(len(larg)):
        m = mot_le_plus_long(entetes[i], ST['tete'].fontName, ST['tete'].fontSize)
        for l in lignes:
            if i < len(l):
                m = max(m, mot_le_plus_long(l[i], ST['cel'].fontName, ST['cel'].fontSize))
        mini.append(m + marge)
    manque = sum(max(0, mini[i] - larg[i]) for i in range(len(larg)))
    if manque:
        # On prend la place sur les colonnes qui ont du jeu, au prorata de leur surplus.
        surplus = [max(0, larg[i] - mini[i]) for i in range(len(larg))]
        dispo = sum(surplus)
        if dispo < manque:
            raise ValueError(f'Tableau trop large pour éviter les coupures de mots : {entetes}')
        larg = [max(larg[i], mini[i]) - (surplus[i] / dispo * manque if larg[i] > mini[i] else 0) for i in range(len(larg))]
    return larg


def tableau(entetes, lignes, largeurs):
    larg = largeurs_sans_coupure(entetes, lignes, largeurs)
    data = [[Paragraph(md(e), ST['tete']) for e in entetes]] + [[Paragraph(md(str(c)), ST['cel']) for c in l] for l in lignes]
    t = Table(data, colWidths=larg, repeatRows=1)
    t.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), BLEU), ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, FOND]), ('GRID', (0, 0), (-1, -1), 0.4, FILET),
        ('LINEBELOW', (0, 0), (-1, 0), 1.6, OR), ('TOPPADDING', (0, 0), (-1, -1), 4), ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
    ]))
    return t


def encart(texte, fond=FOND, barre=BLEU):
    t = Table([[P(texte, 'encart')]], colWidths=[LARGEUR])
    t.setStyle(TableStyle([('BACKGROUND', (0, 0), (-1, -1), fond), ('LINEBEFORE', (0, 0), (0, -1), 4, barre),
                           ('LEFTPADDING', (0, 0), (-1, -1), 10), ('TOPPADDING', (0, 0), (-1, -1), 7), ('BOTTOMPADDING', (0, 0), (-1, -1), 7)]))
    return t


def formulaire(titre, champs, lignes=1):
    rangs = [[Paragraph(md(titre), ST['tete']), '']]
    for c in champs:
        rangs.append([Paragraph(md(c), ST['celb']), ''])
    t = Table(rangs, colWidths=[LARGEUR * 0.34, LARGEUR * 0.66], rowHeights=[None] + [max(9 * mm, 7 * mm * lignes)] * len(champs))
    t.setStyle(TableStyle([('SPAN', (0, 0), (1, 0)), ('BACKGROUND', (0, 0), (-1, 0), BLEU), ('LINEBELOW', (0, 0), (-1, 0), 1.6, OR),
                           ('GRID', (0, 1), (-1, -1), 0.5, GRIS), ('BACKGROUND', (0, 1), (0, -1), FOND), ('VALIGN', (0, 0), (-1, -1), 'TOP')]))
    return KeepTogether([t, Spacer(1, 4 * mm)])


def fiche_identite(d):
    lignes = [('Référence', d['ref']), ('Version', f"{d['version']} du {d['date']}"), ('Indicateurs Qualiopi', d['indicateurs']),
              ('Statut', d.get('statut', 'Projet — à valider par le dirigeant')), ('Diffusion', d.get('diffusion', 'Interne'))]
    t = Table([[Paragraph(md(k), ST['celbleu']), Paragraph(md(v), ST['cel'])] for k, v in lignes], colWidths=[LARGEUR * 0.28, LARGEUR * 0.72])
    t.setStyle(TableStyle([('LINEBELOW', (0, 0), (-1, -1), 0.4, FILET), ('BACKGROUND', (0, 0), (0, -1), FOND), ('VALIGN', (0, 0), (-1, -1), 'TOP')]))
    return t


def histoire(d):
    h = [Spacer(1, 2 * mm), P(d['titre'], 'h1'), fiche_identite(d), Spacer(1, 4 * mm)]
    if d.get('nouveautes'):
        h.append(encart('**Ce qui change dans cette version** — ' + ' ; '.join(d['nouveautes']), OR_FOND, OR))
        h.append(Spacer(1, 3 * mm))
    for b in d['blocs']:
        k = b[0]
        if k == 'h':
            h.append(P(b[1], 'h2'))
        elif k == 'h3':
            h.append(P(b[1], 'h3'))
        elif k == 'p':
            h.append(P(b[1]))
        elif k == 'puces':
            h += [Paragraph(md(x), ST['puce'], bulletText='•') for x in b[1]]
        elif k == 'tableau':
            h += [tableau(b[1], b[2], b[3]), Spacer(1, 3 * mm)]
        elif k == 'encart':
            h += [encart(b[1]), Spacer(1, 3 * mm)]
        elif k == 'alerte':
            h += [encart(b[1], OR_FOND, OR), Spacer(1, 3 * mm)]
        elif k == 'formulaire':
            h.append(formulaire(b[1], b[2], b[3] if len(b) > 3 else 1))
        elif k == 'saut':
            h.append(PageBreak())
    h += [Spacer(1, 6 * mm), P("Document conçu avec l'assistance d'un système d'IA générative, vérifié et validé par le dirigeant "
                               "(règlement (UE) 2024/1689, art. 50). Seule la version datée et validée fait foi.", 'petit')]
    return h


def construire(d, chemin):
    def page(c, doc):
        c.saveState()
        w, hp = A4
        # En-tête clair : le logo fourni est conçu pour un fond blanc ; filet or sous l'en-tête (or jamais en texte).
        hl = 17 * mm
        c.drawImage(str(LOGO), 16 * mm, hp - 22 * mm, width=hl / LOGO_RATIO, height=hl, mask='auto')
        c.setFillColor(BLEU)
        c.setFont('M-B', 12)
        c.drawRightString(w - 16 * mm, hp - 12 * mm, d['ref'])
        c.setFont('A', 9.5)
        c.setFillColor(NOIR)
        c.drawRightString(w - 16 * mm, hp - 18 * mm, f"Version {d['version']} — {d['date']}")
        c.setFillColor(OR)
        c.rect(16 * mm, hp - 25 * mm, w - 32 * mm, 1.2 * mm, stroke=0, fill=1)
        c.setStrokeColor(FILET)
        c.line(18 * mm, 16 * mm, w - 18 * mm, 16 * mm)
        c.setFillColor(GRIS)
        c.setFont('A', 7.6)
        c.drawString(18 * mm, 11.5 * mm, LEGAL)
        c.setFont('M-B', 8.5)
        c.setFillColor(BLEU)
        c.drawRightString(w - 18 * mm, 6.5 * mm, f'Page {doc.page}')
        c.restoreState()

    doc = BaseDocTemplate(str(chemin), pagesize=A4, title=f"{d['ref']} — {d['titre']}", author='YEBA FORMATIONS',
                          subject=f"Qualiopi — indicateurs {d['indicateurs']}", lang='fr-FR',
                          leftMargin=18 * mm, rightMargin=18 * mm, topMargin=32 * mm, bottomMargin=22 * mm)
    doc.addPageTemplates([PageTemplate(id='p', frames=[Frame(18 * mm, 22 * mm, LARGEUR, A4[1] - 54 * mm, id='f')], onPage=page)])
    doc.build(histoire(d))


def slug(t):
    t = unicodedata.normalize('NFKD', t).encode('ascii', 'ignore').decode()
    return re.sub(r'[^A-Za-z0-9]+', '-', t).strip('-')[:70]


def main(args):
    source = Path(args[0]) if args and args[0].endswith('.py') else RACINE / 'livrables-prives' / 'qualiopi' / 'contenus.py'
    refs = [a for a in args if not a.endswith('.py')]
    spec = importlib.util.spec_from_file_location('contenus', source)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    SORTIE.mkdir(parents=True, exist_ok=True)
    for d in mod.DOCUMENTS:
        if refs and d['ref'] not in refs:
            continue
        chemin = SORTIE / f"{d['ref']}_v{d['version']}_{slug(d['titre'])}.pdf"
        construire(d, chemin)
        print(chemin)


if __name__ == '__main__':
    main(sys.argv[1:])
