"""Mise en page PDF (marque YEBA ou blanche : palette(marque)) — documents sobres, texte justifié.
Police : Atkinson Hyperlegible (conçue pour les lecteurs malvoyants). Version « adaptée » : 14 pt, aligné à gauche,
interligne 1,5.
"""
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (BaseDocTemplate, Frame, Image, KeepTogether, PageTemplate, Paragraph, Spacer, Table,
                                TableStyle)

from marque import POLICES as POL, charger  # noqa: E402
for nom, f in [("A", "Atkinson-Regular"), ("A-B", "Atkinson-Bold"), ("A-I", "Atkinson-Italic"), ("A-BI", "Atkinson-BoldItalic")]:
    pdfmetrics.registerFont(TTFont(nom, str(POL / f"{f}.ttf")))
pdfmetrics.registerFont(TTFont("DJ", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"))
pdfmetrics.registerFont(TTFont("DJ-B", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"))
pdfmetrics.registerFontFamily("A", normal="A", bold="A-B", italic="A-I", boldItalic="A-BI")

ICI = Path(__file__).parent
IL, PH = ICI / "illus", ICI / "photos169"   # à redéfinir par le projet : pdfdoc.IL = ...
NOIR = colors.HexColor("#111111")
GRIS = colors.HexColor("#555555")
GRIS_C = colors.HexColor("#DDDDDD")
FOND = colors.HexColor("#F2F2F2")
TEAL = colors.HexColor("#0F766E")
TEAL_F = colors.HexColor("#E6F4F1")
AMBRE_F = colors.HexColor("#FDF3E1")
AMBRE = colors.HexColor("#B7791F")
W, H = A4
M = 16 * mm

MARQUE = charger("neutre")


def palette(marque="neutre"):
    """yeba : bleu / or foncé (l'or clair n'est jamais du texte sur blanc) ; neutre : sarcelle / ambre foncé."""
    global TEAL, TEAL_F, AMBRE, AMBRE_F, MARQUE
    MARQUE = charger(marque)
    if marque == "yeba":
        TEAL, TEAL_F = colors.HexColor("#1B3A6B"), colors.HexColor("#E8EEF7")
        AMBRE, AMBRE_F = colors.HexColor("#7A5F14"), colors.HexColor("#F7F0DC")
    else:
        TEAL, TEAL_F = colors.HexColor("#0F766E"), colors.HexColor("#E6F4F1")
        AMBRE, AMBRE_F = colors.HexColor("#B7791F"), colors.HexColor("#FDF3E1")


SYMS = "→↔≠≥≤✔✖☐▼►⚠✓Σ×−≈÷"


def _g(t):
    return "".join(f'<font name="DJ">{c}</font>' if c in SYMS else c for c in str(t))


class Styles:
    def __init__(self, adapte=False):
        b = 14 if adapte else 10.8
        al = TA_LEFT if adapte else TA_JUSTIFY
        ld = 1.55 if adapte else 1.38
        self.base, self.adapte = b, adapte
        st = lambda n, **k: ParagraphStyle(n, **k)
        self.s = {
            "p": st("p", fontName="A", fontSize=b, leading=b * ld, alignment=al, spaceAfter=4, textColor=NOIR),
            "pc": st("pc", fontName="A", fontSize=b, leading=b * ld, alignment=TA_CENTER, textColor=NOIR),
            "petit": st("petit", fontName="A", fontSize=b * 0.86, leading=b * 1.2, alignment=al, textColor=GRIS),
            "puce": st("puce", fontName="A", fontSize=b, leading=b * ld, alignment=al, leftIndent=13, bulletIndent=2,
                       spaceAfter=2, textColor=NOIR),
            "h0": st("h0", fontName="A-B", fontSize=b * 2.0, leading=b * 2.4, alignment=TA_CENTER, textColor=NOIR, spaceAfter=6),
            "h1": st("h1", fontName="A-B", fontSize=b * 1.5, leading=b * 1.8, textColor=NOIR, spaceBefore=8, spaceAfter=4),
            "h2": st("h2", fontName="A-B", fontSize=b * 1.18, leading=b * 1.45, textColor=NOIR, spaceBefore=7, spaceAfter=3),
            "h3": st("h3", fontName="A-B", fontSize=b, leading=b * 1.3, textColor=NOIR, spaceBefore=4, spaceAfter=2),
            "cel": st("cel", fontName="A", fontSize=b * 0.92, leading=b * 1.18, textColor=NOIR),
            "celb": st("celb", fontName="A-B", fontSize=b * 0.92, leading=b * 1.18, textColor=NOIR),
            "celc": st("celc", fontName="A", fontSize=b * 0.92, leading=b * 1.18, alignment=TA_CENTER, textColor=NOIR),
            "celr": st("celr", fontName="A", fontSize=b * 0.92, leading=b * 1.18, alignment=TA_RIGHT, textColor=NOIR),
            "tete": st("tete", fontName="A-B", fontSize=b * 0.9, leading=b * 1.12, textColor=colors.white),
            "q": st("q", fontName="A", fontSize=b, leading=b * ld, alignment=al, textColor=NOIR, spaceBefore=3, spaceAfter=2),
        }

    def P(self, t, st="p"):
        return Paragraph(_g(t), self.s[st])

    def puces(self, items):
        return [Paragraph(_g(i), self.s["puce"], bulletText="•") for i in items]


class Doc(BaseDocTemplate):
    def __init__(self, chemin, titre, pied, paysage=False, sobre=True, **kw):
        ps = landscape(A4) if paysage else A4
        self.PW, self.PH = ps
        super().__init__(str(chemin), pagesize=ps, leftMargin=M, rightMargin=M, topMargin=20 * mm, bottomMargin=15 * mm,
                         title=titre, author=MARQUE["auteur"], subject=titre, creator="", **kw)
        self.titre_doc, self.pied, self.sobre = titre, pied, sobre
        self.L = self.PW - 2 * M
        fr = Frame(M, 15 * mm, self.L, self.PH - 35 * mm, leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
        self.addPageTemplates([PageTemplate("p", [fr], onPage=self.decor)])

    def decor(self, c, doc):
        c.saveState()
        c.setStrokeColor(NOIR if self.sobre else TEAL)
        c.setLineWidth(1.2)
        c.line(M, self.PH - 13 * mm, self.PW - M, self.PH - 13 * mm)
        c.setFont("A-B", 10)
        c.setFillColor(NOIR)
        c.drawString(M, self.PH - 11 * mm, self.titre_doc)
        c.setFont("A", 8.5)
        c.setFillColor(GRIS)
        c.drawString(M, 9 * mm, self.pied)
        c.setFont("A-B", 9)
        c.drawRightString(self.PW - M, 9 * mm, f"Page {doc.page}")
        c.restoreState()


def tableau(S, L, entetes, lignes, largeurs, aligns=None, sup=None, zebra=True, tete_fond=NOIR, hauteur=None):
    tot = sum(largeurs)

    def cell(v, j, e=False):
        if hasattr(v, "wrap"):
            return v
        if e:
            return S.P(v, "tete")
        st = {"r": "celr", "c": "celc"}.get(aligns[j] if aligns else "l", "cel")
        return S.P(v, st)
    data = ([[cell(h, j, True) for j, h in enumerate(entetes)]] if entetes else []) + \
        [[cell(v, j) for j, v in enumerate(l)] for l in lignes]
    t = Table(data, colWidths=[L * x / tot for x in largeurs], repeatRows=1 if entetes else 0)
    st = [("GRID", (0, 0), (-1, -1), 0.5, GRIS), ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
          ("LEFTPADDING", (0, 0), (-1, -1), 4), ("RIGHTPADDING", (0, 0), (-1, -1), 4),
          ("TOPPADDING", (0, 0), (-1, -1), 3.5), ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5)]
    if entetes:
        st.append(("BACKGROUND", (0, 0), (-1, 0), tete_fond))
    if zebra:
        st += [("BACKGROUND", (0, i), (-1, i), FOND) for i in range(2 if entetes else 1, len(data), 2)]
    if hauteur:  # hauteur MINIMALE : la ligne s'agrandit si le texte est long
        pad = max(3.5, (hauteur - S.base * 0.92 * 1.18) / 2)
        r0 = 1 if entetes else 0
        st += [("TOPPADDING", (0, r0), (-1, -1), pad), ("BOTTOMPADDING", (0, r0), (-1, -1), pad)]
    if sup:
        st += sup
    t.setStyle(TableStyle(st))
    return t


def encadre(S, L, contenu, fond=FOND, bord=NOIR, largeur=None):
    items = contenu if isinstance(contenu, list) else ([contenu] if hasattr(contenu, "wrap") else [S.P(contenu)])
    t = Table([[items]], colWidths=[largeur or L])
    t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), fond), ("BOX", (0, 0), (-1, -1), 0.9, bord),
                           ("LEFTPADDING", (0, 0), (-1, -1), 8), ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                           ("TOPPADDING", (0, 0), (-1, -1), 6), ("BOTTOMPADDING", (0, 0), (-1, -1), 7)]))
    return t


def lignes(S, L, n, label=None, h=None):
    h = h or (10 * mm if S.adapte else 8 * mm)
    data = ([[S.P(label, "celb")]] if label else []) + [[""] for _ in range(n)]
    t = Table(data, colWidths=[L], rowHeights=([None] if label else []) + [h] * n)
    t.setStyle(TableStyle([("LINEBELOW", (0, 1 if label else 0), (-1, -1), 0.6, GRIS), ("LEFTPADDING", (0, 0), (-1, -1), 1)]))
    return t


def cadre_vide(S, L, titre, hauteur):
    t = Table([[S.P(titre, "celb")], [""]], colWidths=[L], rowHeights=[None, hauteur])
    t.setStyle(TableStyle([("BOX", (0, 0), (-1, -1), 0.9, NOIR), ("LINEBELOW", (0, 0), (-1, 0), 0.5, NOIR),
                           ("BACKGROUND", (0, 0), (-1, 0), FOND)]))
    return t


def candidat(S, L):
    t = Table([[S.P("<b>Nom</b>", "cel"), "", S.P("<b>Prénom</b>", "cel"), ""], [S.P("<b>Date</b>", "cel"), "", S.P("<b>Note</b>", "cel"), "     / 20"]],
              colWidths=[L * .12, L * .38, L * .14, L * .36], rowHeights=[11 * mm, 11 * mm])
    t.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.7, NOIR), ("BACKGROUND", (0, 0), (0, -1), FOND),
                           ("BACKGROUND", (2, 0), (2, -1), FOND), ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                           ("FONTNAME", (3, 1), (3, 1), "A-B"), ("ALIGN", (3, 1), (3, 1), "RIGHT")]))
    return t


def image(nom, largeur=None, hauteur=None, gris=False, dossier=IL):
    from PIL import Image as PI
    p = dossier / nom
    if gris:
        g = IL / f"_gris_{nom}"
        im = PI.open(p).convert("LA")
        im.save(g)
        p = g
    w, h = PI.open(p).size
    if largeur and not hauteur:
        hauteur = largeur * h / w
    elif hauteur and not largeur:
        largeur = hauteur * w / h
    return Image(str(p), width=largeur, height=hauteur)


def case(texte):
    return f'<font name="DJ">☐</font> {texte}'
