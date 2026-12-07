"""Boîte à outils PowerPoint « motion design » (marque YEBA ou marque blanche : voir marque.py).

- Morph (objets nommés « !!… »), transitions modernes avec repli fondu ;
- animations d'entrée / d'emphase / de sortie / trajectoires écrites en XML natif
  (PowerPoint 2016+ et Microsoft 365) ;
- liens internes cliquables (navigation « site web »), diapos masquées de rétroaction.
"""
import sys
from pathlib import Path

from lxml import etree
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, MSO_AUTO_SIZE, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Emu, Inches, Pt

from marque import RACINE, charger  # noqa: E402
sys.path.insert(0, str(RACINE / ".claude/skills/yeba-powerpoint/scripts"))
from transitions import construire, inserer, retirer_transitions  # noqa: E402

BLEU, OR, NOIR, BLANC = "1B3A6B", "C9AB4C", "121212", "FFFFFF"
OR_CLAIR, BLEU_CLAIR = "E3C979", "9CC3F0"
ROUGE, VERT = "E05252", "38B26B"           # sur fond sombre : contraste ≥ 4,5:1 avec du blanc ? non → texte blanc gras ≥ 28 pt + icône
ROUGE_F, VERT_F = "B3261E", "1E7A45"       # versions foncées pour porter du texte blanc (≥ 4,5:1)
TITRE, TEXTE = "Montserrat", "Inter"

NS_P = "http://schemas.openxmlformats.org/presentationml/2006/main"


def rgb(h):
    return RGBColor.from_string(h)


class Deck:
    def __init__(self, marque="neutre"):
        self.M = charger(marque)
        self.prs = Presentation()
        self.prs.slide_width, self.prs.slide_height = Inches(13.333), Inches(7.5)
        self.layout = self.prs.slide_layouts[6]
        self.keys = {}          # clé -> slide
        self.anims = {}         # id(slide) -> liste d'animations
        self.trans = {}         # id(slide) -> (effet, durée)
        self.links = []         # (shape, clé cible)
        self.order = []
        self.titre_doc = ""
        self.sujet = ""

    def video(self, s, chemin, affiche, x, y, w, h, name=None, alt_txt=""):
        """Vidéo MP4 intégrée (lecture au clic dans PowerPoint) ; l'affiche s'affiche avant la lecture."""
        mv = s.shapes.add_movie(str(chemin), Inches(x), Inches(y), Inches(w), Inches(h),
                                poster_frame_image=str(affiche), mime_type="video/mp4")
        if name:
            mv.name = name
        alt(mv, alt_txt or "Vidéo de démonstration")
        return mv

    # ------------------------------------------------------------------ diapos
    def slide(self, key, fond_photo=None, voile=0.55, fond=None, transition="morph", duree=None, cache=False):
        s = self.prs.slides.add_slide(self.layout)
        s.background.fill.solid()
        s.background.fill.fore_color.rgb = rgb(fond or self.M["fond"])
        if fond_photo:
            p = s.shapes.add_picture(str(fond_photo), 0, 0, self.prs.slide_width, self.prs.slide_height)
            p.name = f"fond {Path(fond_photo).stem}"
            alt(p, "Image de fond décorative")
            if voile:
                self.rect(s, 0, 0, 13.333, 7.5, self.M["fond"], alpha=voile, name="voile")
        if cache:
            s._element.set("show", "0")
        self.keys[key] = s
        self.anims[id(s)] = []
        self.trans[id(s)] = (transition, duree)
        self.order.append(key)
        return s

    def notes(self, s, texte):
        s.notes_slide.notes_text_frame.text = texte

    # ------------------------------------------------------------------ formes
    def rect(self, s, x, y, w, h, fill, alpha=None, line=None, lw=3, forme=MSO_SHAPE.RECTANGLE, name=None, radius=None):
        sh = s.shapes.add_shape(forme, Inches(x), Inches(y), Inches(w), Inches(h))
        if fill is None:
            sh.fill.background()
        else:
            sh.fill.solid()
            sh.fill.fore_color.rgb = rgb(fill)
            if alpha is not None:
                clr = sh.fill._xPr.find(qn("a:solidFill")).find(qn("a:srgbClr"))
                a = etree.SubElement(clr, qn("a:alpha"))
                a.set("val", str(int(alpha * 100000)))
        if line:
            sh.line.color.rgb = rgb(line)
            sh.line.width = Pt(lw)
        else:
            sh.line.fill.background()
        sh.shadow.inherit = False
        if radius is not None and forme == MSO_SHAPE.ROUNDED_RECTANGLE:
            sh.adjustments[0] = radius
        if name:
            sh.name = name
        sh.text_frame.text = ""
        return sh

    def text(self, s, x, y, w, h, contenu, size=28, color=BLANC, bold=False, font=None, align="l", anchor="t",
             name=None, fill=None, alpha=None, line=None, forme=MSO_SHAPE.RECTANGLE, radius=None, marge=0.08, interligne=1.0):
        """contenu : str (\\n = nouveau paragraphe) ou liste de paragraphes ; un paragraphe = str ou liste de runs
        (texte, {size, color, bold, font})."""
        if fill is not None or line or forme != MSO_SHAPE.RECTANGLE:
            sh = self.rect(s, x, y, w, h, fill, alpha=alpha, line=line, forme=forme, radius=radius)
        else:
            sh = s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
        if name:
            sh.name = name
        tf = sh.text_frame
        tf.word_wrap = True
        tf.auto_size = MSO_AUTO_SIZE.NONE
        for m in ("margin_left", "margin_right"):
            setattr(tf, m, Inches(marge))
        tf.margin_top = tf.margin_bottom = Inches(0.04)
        tf.vertical_anchor = {"t": MSO_ANCHOR.TOP, "m": MSO_ANCHOR.MIDDLE, "b": MSO_ANCHOR.BOTTOM}[anchor]
        paras = contenu.split("\n") if isinstance(contenu, str) else contenu
        for i, para in enumerate(paras):
            p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
            p.alignment = {"l": PP_ALIGN.LEFT, "c": PP_ALIGN.CENTER, "r": PP_ALIGN.RIGHT}[align]
            p.line_spacing = interligne
            runs = [(para, {})] if isinstance(para, str) else [(r, {}) if isinstance(r, str) else r for r in para]
            for t, st in runs:
                r = p.add_run()
                r.text = t
                f = r.font
                f.size = Pt(st.get("size", size))
                f.bold = st.get("bold", bold)
                f.name = st.get("font", font or self.M["texte"])
                f.color.rgb = rgb(st.get("color", color))
            # désactive la césure / coupure
            pPr = p._p.get_or_add_pPr()
            pPr.set("eaLnBrk", "0")
        return sh

    def pic(self, s, path, x, y, w=None, h=None, name=None, alt_txt="", lien=None):
        p = s.shapes.add_picture(str(path), Inches(x), Inches(y), Inches(w) if w else None, Inches(h) if h else None)
        if name:
            p.name = name
        alt(p, alt_txt or name or Path(path).stem)
        if lien:
            self.links.append((p, lien))
        return p

    def bouton(self, s, x, y, w, h, texte, lien, fill=None, color=BLANC, size=28, line=None, name=None):
        fill, line = fill or self.M["prim"], line or self.M["acc"]
        b = self.text(s, x, y, w, h, texte, size=size, color=color, bold=True, font=self.M["titre"], align="c", anchor="m",
                      fill=fill, line=line, forme=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.3, name=name)
        self.links.append((b, lien))
        return b

    # ------------------------------------------------------------ animations
    def anim(self, s, shape, effet="fade", trigger="click", dur=600, delay=0, **kw):
        self.anims[id(s)].append(dict(sp=shape.shape_id, effet=effet, trigger=trigger, dur=dur, delay=delay,
                                      is_sp=shape._element.tag == qn("p:sp"), **kw))

    # ------------------------------------------------------------- finalise
    def finaliser(self, sortie):
        for sh, cle in self.links:
            cible = self.keys[cle]
            sh.click_action.target_slide = cible
        for s in self.prs.slides:
            sld = s._element
            eff, duree = self.trans[id(s)]
            retirer_transitions(sld)
            el = construire(eff, duree)
            if el is not None:
                inserer(sld, el)
            items = self.anims[id(s)]
            if items:
                timing = etree.fromstring(timing_xml(items))
                # ordre : cSld, clrMapOvr, transition, timing, extLst
                ext = sld.find(qn("p:extLst"))
                if ext is not None:
                    ext.addprevious(timing)
                else:
                    sld.append(timing)
        cp = self.prs.core_properties
        cp.author = cp.last_modified_by = self.M["auteur"]   # vide en marque blanche
        cp.title, cp.subject, cp.comments, cp.keywords = self.titre_doc, self.sujet, "", ""
        self.prs.save(sortie)


def alt(shape, texte):
    shape._element.xpath("./*[1]/p:cNvPr")[0].set("descr", texte)


# ════════════════════════════════════════════════════════════════════════
# Animations : génération du <p:timing>
# ════════════════════════════════════════════════════════════════════════
class _Ids:
    def __init__(self):
        self.n = 2

    def __call__(self):
        self.n += 1
        return self.n


def _set_visible(ids, sp, val="visible", delay=0):
    return (f'<p:set><p:cBhvr><p:cTn id="{ids()}" dur="1" fill="hold"><p:stCondLst><p:cond delay="{delay}"/></p:stCondLst></p:cTn>'
            f'<p:tgtEl><p:spTgt spid="{sp}"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst>'
            f'</p:cBhvr><p:to><p:strVal val="{val}"/></p:to></p:set>')


def _anim_prop(ids, sp, attr, v0, v1, dur, extra=""):
    return (f'<p:anim calcmode="lin" valueType="num"><p:cBhvr additive="base"><p:cTn id="{ids()}" dur="{dur}" fill="hold"{extra}/>'
            f'<p:tgtEl><p:spTgt spid="{sp}"/></p:tgtEl><p:attrNameLst><p:attrName>{attr}</p:attrName></p:attrNameLst></p:cBhvr>'
            f'<p:tavLst><p:tav tm="0"><p:val><p:strVal val="{v0}"/></p:val></p:tav>'
            f'<p:tav tm="100000"><p:val><p:strVal val="{v1}"/></p:val></p:tav></p:tavLst></p:anim>')


def _effect(ids, it, node):
    sp, dur, e = it["sp"], it["dur"], it["effet"]
    head = lambda pid, cls, sub=0, extra="": (
        f'<p:par><p:cTn id="{ids()}" presetID="{pid}" presetClass="{cls}" presetSubtype="{sub}" fill="hold" grpId="0" '
        f'nodeType="{node}"{extra}><p:stCondLst><p:cond delay="{it["delay"]}"/></p:stCondLst><p:childTnLst>')
    tail = "</p:childTnLst></p:cTn></p:par>"
    if e == "fade":
        return (head(10, "entr") + _set_visible(ids, sp) +
                f'<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="{ids()}" dur="{dur}"/>'
                f'<p:tgtEl><p:spTgt spid="{sp}"/></p:tgtEl></p:cBhvr></p:animEffect>' + tail)
    if e == "zoom":
        return (head(53, "entr", 16) + _set_visible(ids, sp) +
                _anim_prop(ids, sp, "ppt_w", "0", "#ppt_w", dur) + _anim_prop(ids, sp, "ppt_h", "0", "#ppt_h", dur) +
                f'<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="{ids()}" dur="{dur}"/>'
                f'<p:tgtEl><p:spTgt spid="{sp}"/></p:tgtEl></p:cBhvr></p:animEffect>' + tail)
    if e == "monte":   # apparition en montant (Ascend)
        return (head(42, "entr") + _set_visible(ids, sp) +
                f'<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="{ids()}" dur="{dur}"/>'
                f'<p:tgtEl><p:spTgt spid="{sp}"/></p:tgtEl></p:cBhvr></p:animEffect>' +
                _anim_prop(ids, sp, "ppt_x", "#ppt_x", "#ppt_x", dur) + _anim_prop(ids, sp, "ppt_y", "#ppt_y+.1", "#ppt_y", dur) + tail)
    if e in ("vole_g", "vole_d"):   # vol depuis la gauche / la droite
        v0 = "0-#ppt_w/2" if e == "vole_g" else "1+#ppt_w/2"
        return (head(2, "entr", 8 if e == "vole_g" else 2) + _set_visible(ids, sp) +
                _anim_prop(ids, sp, "ppt_x", v0, "#ppt_x", dur, ' decel="60000"') +
                _anim_prop(ids, sp, "ppt_y", "#ppt_y", "#ppt_y", dur) + tail)
    if e == "balaye":  # wipe depuis la gauche
        return (head(22, "entr", 8) + _set_visible(ids, sp) +
                f'<p:animEffect transition="in" filter="wipe(left)"><p:cBhvr><p:cTn id="{ids()}" dur="{dur}"/>'
                f'<p:tgtEl><p:spTgt spid="{sp}"/></p:tgtEl></p:cBhvr></p:animEffect>' + tail)
    if e == "pulse":   # emphase : grossit / revient, répété
        rep = it.get("repeat", 3) * 1000
        return (head(6, "emph") +
                f'<p:animScale><p:cBhvr><p:cTn id="{ids()}" dur="{dur}" autoRev="1" fill="hold" repeatCount="{rep}"/>'
                f'<p:tgtEl><p:spTgt spid="{sp}"/></p:tgtEl></p:cBhvr><p:by x="{it.get("scale", 115)}000" y="{it.get("scale", 115)}000"/>'
                f'</p:animScale>' + tail)
    if e == "sortie_balaye":  # minuteur : la barre se vide
        return (head(22, "exit", 2) +
                f'<p:animEffect transition="out" filter="wipe(left)"><p:cBhvr><p:cTn id="{ids()}" dur="{dur}"/>'
                f'<p:tgtEl><p:spTgt spid="{sp}"/></p:tgtEl></p:cBhvr></p:animEffect>' +
                _set_visible(ids, sp, "hidden", dur - 1) + tail)
    if e == "sortie_fondu":
        return (head(10, "exit") +
                f'<p:animEffect transition="out" filter="fade"><p:cBhvr><p:cTn id="{ids()}" dur="{dur}"/>'
                f'<p:tgtEl><p:spTgt spid="{sp}"/></p:tgtEl></p:cBhvr></p:animEffect>' +
                _set_visible(ids, sp, "hidden", dur - 1) + tail)
    if e == "trajet":  # trajectoire relative (fractions de la diapo)
        dx, dy = it.get("dx", 0.5), it.get("dy", 0)
        return (head(0, "path", 0, ' accel="30000" decel="30000"') +
                f'<p:animMotion origin="layout" path="M 0 0 L {dx} {dy} E" pathEditMode="relative" rAng="0" ptsTypes="AA">'
                f'<p:cBhvr><p:cTn id="{ids()}" dur="{dur}" fill="hold"/><p:tgtEl><p:spTgt spid="{sp}"/></p:tgtEl>'
                f'<p:attrNameLst><p:attrName>ppt_x</p:attrName><p:attrName>ppt_y</p:attrName></p:attrNameLst></p:cBhvr>'
                f'<p:rCtr x="{int(dx*50000)}" y="{int(dy*50000)}"/></p:animMotion>' + tail)
    raise ValueError(e)


def timing_xml(items):
    ids = _Ids()
    groupes = []   # [ {auto, subs:[ [items...] ]} ]
    for k, it in enumerate(items):
        if it["trigger"] == "click" or not groupes:
            groupes.append(dict(auto=(k == 0 and it["trigger"] != "click"), subs=[[it]]))
        elif it["trigger"] == "with":
            groupes[-1]["subs"][-1].append(it)
        else:  # after
            groupes[-1]["subs"].append([it])
    corps = ""
    for g in groupes:
        cond = '<p:cond delay="indefinite"/>' + ('<p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond>' if g["auto"] else "")
        corps += f'<p:par><p:cTn id="{ids()}" fill="hold"><p:stCondLst>{cond}</p:stCondLst><p:childTnLst>'
        offset = 0
        for i, sub in enumerate(g["subs"]):
            corps += f'<p:par><p:cTn id="{ids()}" fill="hold"><p:stCondLst><p:cond delay="{offset}"/></p:stCondLst><p:childTnLst>'
            for j, it in enumerate(sub):
                if i == 0 and j == 0:
                    node = "afterEffect" if g["auto"] else "clickEffect"
                elif j == 0:
                    node = "afterEffect"
                else:
                    node = "withEffect"
                corps += _effect(ids, it, node)
            corps += "</p:childTnLst></p:cTn></p:par>"
            offset += max(x["dur"] * (x.get("repeat", 1) if x["effet"] == "pulse" else 1) + x["delay"] for x in sub)
        corps += "</p:childTnLst></p:cTn></p:par>"
    bld = "".join(f'<p:bldP spid="{sp}" grpId="0" animBg="1"/>' for sp in
                  dict.fromkeys(it["sp"] for it in items if it["is_sp"] and it["effet"] not in ("trajet", "pulse")))
    return (f'<p:timing xmlns:p="{NS_P}"><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>'
            f'<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>{corps}'
            f'</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>'
            f'<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq>'
            f'</p:childTnLst></p:cTn></p:par></p:tnLst>' + (f'<p:bldLst>{bld}</p:bldLst>' if bld else "") + '</p:timing>')
