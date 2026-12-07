"""Petites vidéos pédagogiques animées (MP4 1280×720, 25 i/s, sans son, sous-titres incrustés).

Une vidéo = une liste de plans. Chaque plan : durée, fond (couleur ou photo), Teo (pose, entrée), lignes de texte
qui apparaissent l'une après l'autre, compteur éventuel, sous-titre. Rendu image par image (PIL) puis ffmpeg.

    from video import Plan, rendre
    rendre([Plan(6, titre="...", lignes=[...], teo="explique", st="sous-titre"), ...], "sortie.mp4", marque="neutre",
           illus=..., photos=...)
"""
import subprocess
import tempfile
from dataclasses import dataclass, field
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

from marque import POLICES, charger

W, H, FPS = 1280, 720, 25


def _rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def _font(gras, taille):
    return ImageFont.truetype(str(POLICES / ("Atkinson-Bold.ttf" if gras else "Atkinson-Regular.ttf")), taille)


def ease(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


@dataclass
class Plan:
    duree: float
    titre: str = ""
    lignes: list = field(default_factory=list)     # str ou (str, "acc"|"blanc"|"barre"|"ok"|"ko")
    teo: str = None                                 # pose
    teo_cote: str = "droite"
    photo: str = None
    picto: str = None
    st: str = ""                                    # sous-titre (lecture du commentaire)
    grand: str = None                               # grand texte central (chiffre, slogan)
    kicker: str = ""


def _wrap(d, txt, fnt, largeur):
    mots, lignes, cur = txt.split(" "), [], ""          # split(" ") : les espaces insécables (\xa0) ne coupent pas
    for m in mots:
        t = (cur + " " + m).strip()
        if d.textlength(t, font=fnt) <= largeur:
            cur = t
        else:
            lignes.append(cur)
            cur = m
    lignes.append(cur)
    return lignes


def rendre(plans, sortie, marque="neutre", illus=".", photos=".", affiche_t=None):
    M = charger(marque)
    P, PC, A, F, F2, B = (_rgb(M[k]) for k in ("prim", "prim_c", "acc", "fond", "fond2", "blanc"))
    IL, PH = Path(illus), Path(photos)
    cache = {}

    def img(chemin, h):
        k = (str(chemin), h)
        if k not in cache:
            im = Image.open(chemin).convert("RGBA")
            cache[k] = im.resize((int(im.width * h / im.height), h), Image.LANCZOS)
        return cache[k]

    def fond(pl):
        k = ("fond", pl.photo)
        if k not in cache:
            if pl.photo:
                im = Image.open(PH / pl.photo).convert("RGB").resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(3))
                im = Image.blend(im, Image.new("RGB", (W, H), F), 0.72)
            else:
                im = Image.new("RGB", (W, H), F)
                d = ImageDraw.Draw(im)
                for x in range(0, W, 40):        # trame de points discrète
                    for y in range(0, H, 40):
                        d.ellipse((x, y, x + 3, y + 3), fill=F2)
            cache[k] = im
        return cache[k]

    def frame(pl, t):
        im = fond(pl).copy().convert("RGBA")
        d = ImageDraw.Draw(im, "RGBA")
        if pl.kicker:
            d.text((60, 36), pl.kicker, font=_font(True, 28), fill=A)
        if pl.titre:
            p = ease(t / 0.6)
            d.text((60 - 40 * (1 - p), 74), pl.titre, font=_font(True, 54), fill=B + (int(255 * p),))
        zone = 760 if pl.teo else 1160
        y = 180
        for i, l in enumerate(pl.lignes):
            txt, style = (l, "blanc") if isinstance(l, str) else l
            t0 = 0.7 + i * 0.9
            p = ease((t - t0) / 0.45)
            if p <= 0:
                continue
            fnt = _font(True, 38)
            rows = _wrap(d, txt, fnt, zone - 70)
            hh = 52 * len(rows) + 26
            coul = {"acc": A, "ok": _rgb(M["vert_f"]), "ko": _rgb(M["rouge_f"])}.get(style, F2 if style != "barre" else F2)
            x = 60 + 60 * (1 - p)
            d.rounded_rectangle((x, y, x + zone, y + hh), 18, fill=coul + (int(235 * p),), outline=A + (int(255 * p),), width=3)
            for k, r in enumerate(rows):
                c = F if style == "acc" else B
                d.text((x + 28, y + 14 + 52 * k), r, font=fnt, fill=c + (int(255 * p),))
                if style == "barre":
                    w = d.textlength(r, font=fnt)
                    pb = ease((t - t0 - 0.6) / 0.4)
                    d.line((x + 24, y + 38 + 52 * k, x + 28 + w * pb, y + 38 + 52 * k), fill=_rgb(M["rouge_f"]) + (255,), width=6)
            y += hh + 18
        if pl.grand:
            p = ease((t - 0.3) / 0.6)
            taille = int(64 + 24 * p)
            rows = _wrap(d, pl.grand, _font(True, taille), zone - 40)
            fnt = _font(True, taille)
            cx = (zone + 60) / 2 if pl.teo else W / 2
            y0 = 340 - len(rows) * taille * 0.6
            for k, r in enumerate(rows):
                w = d.textlength(r, font=fnt)
                d.text((cx - w / 2, y0 + k * taille * 1.2), r, font=fnt, fill=A + (int(255 * p),))
        if pl.picto:
            p = ease((t - 0.4) / 0.5)
            pi = img(IL / f"p_{pl.picto}.png", int(150 * max(p, 0.01)))
            im.alpha_composite(pi, (W - 210 if not pl.teo else 640, 120))
        if pl.teo:
            p = ease(t / 0.8)
            ti = img(IL / f"teo_{pl.teo}.png", 470)
            x = (W - ti.width - 40) + int(300 * (1 - p)) if pl.teo_cote == "droite" else 40 - int(300 * (1 - p))
            bob = int(6 * __import__("math").sin(t * 3))
            im.alpha_composite(ti, (x, H - ti.height - 70 + bob))
        if pl.st:
            fnt = _font(True, 30)
            rows = _wrap(d, pl.st, fnt, W - 160)
            hh = 40 * len(rows) + 20
            d.rectangle((0, H - hh - 8, W, H), fill=(0, 0, 0, 200))
            for k, r in enumerate(rows):
                w = d.textlength(r, font=fnt)
                d.text(((W - w) / 2, H - hh + 2 + 40 * k), r, font=fnt, fill=(255, 255, 255, 255))
        return im.convert("RGB")

    sortie = Path(sortie)
    with tempfile.TemporaryDirectory() as tmp:
        n = 0
        for pl in plans:
            for f in range(int(pl.duree * FPS)):
                frame(pl, f / FPS).save(f"{tmp}/f{n:05d}.jpg", quality=90)
                n += 1
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(FPS), "-i", f"{tmp}/f%05d.jpg",
                        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-crf", "22", str(sortie)],
                       check=True)
    # affiche (image avant lecture)
    t_aff = affiche_t if affiche_t is not None else min(plans[0].duree - 0.1, 3.0)
    frame(plans[0], t_aff).save(sortie.with_name(sortie.stem + "_affiche.png"))
    return sortie, sum(p.duree for p in plans)
