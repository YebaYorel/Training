"""Gabarits de diapositives accessibles et animées (16:9), communs à toutes les formations.

    from gabarits import Kit
    K = Kit("neutre", illus=..., photos=..., sequences=[("08:00", "Accueil"), ...], titre_doc="...")
    s = K.contenu("cle", 2, "SURTITRE", "Titre", "photo.jpg", "explique", "Bulle de Teo", "notes")
    K.cartes(s, [("Mot", "détail"), ...])
    ...
    K.diapo_formateur()          # OBLIGATOIRE, toujours en dernier
    K.finir("sortie.pptx")

Règles tenues par construction : titres ≥ 40 pt, texte ≥ 24 pt, mots-clés, aucun mot coupé (ajuste()),
images avec texte alternatif, contraste AA, transitions Morph sur les objets « !! », notes du formateur partout.
"""
from pathlib import Path

from pptx.enum.shapes import MSO_SHAPE

from deck import Deck
from marque import FORMATEUR

ICI = Path(__file__).parent


def ajuste(texte, largeur_in, taille, mini=24, marge_in=0.4):
    """Taille maximale (≤ taille) pour qu'aucun mot ne soit coupé (règle du vérificateur : 0,62 em/caractère)."""
    dispo = largeur_in * 72 - 14 - marge_in * 72
    long = max((len(m) for m in str(texte).split()), default=1)
    return max(mini, min(taille, int(dispo / (long * 0.62))))


class Kit:
    def __init__(self, marque, illus, photos, sequences, titre_doc="", sujet=""):
        self.D = Deck(marque)
        self.M = self.D.M
        self.IL, self.PH = Path(illus), Path(photos)
        self.seq = sequences                       # [(heure, libellé court ≤ 18 car.)]
        self.D.titre_doc, self.D.sujet = titre_doc, sujet
        m = self.M
        self.P, self.PC, self.A, self.F, self.F2, self.B = m["prim"], m["prim_c"], m["acc"], m["fond"], m["fond2"], m["blanc"]
        self.TT = m["titre"]
        self._suite = None
        self.cles_seq = {}

    # ───────────────────────── socle ─────────────────────────
    def slide(self, key, photo=None, voile=0.78, transition="morph", cache=False):
        s = self.D.slide(key, (self.PH / photo) if photo else None, voile=voile, transition=transition, cache=cache)
        if not cache and self._suite:
            self.D.keys[self._suite] = s
            self._suite = None
        return s

    def notes(self, s, t):
        self.D.notes(s, t)

    def bande(self, s, n):
        """Barre de navigation : une pastille cliquable par séquence, Teo marche sur la séquence en cours (Morph)."""
        D = self.D
        D.rect(s, 0, 6.78, 13.333, 0.72, self.F, alpha=0.92, name="!!bande")
        pas = min(0.7, 6.6 / max(1, len(self.seq)))
        for k in range(1, len(self.seq) + 1):
            x = 0.25 + (k - 1) * pas
            if k == n:
                D.pic(s, self.IL / "teo_marche.png", x + 0.08, 6.8, h=0.68, name="!!mini", alt_txt=f"Teo sur la séquence {k}")
                continue
            b = D.text(s, x, 6.88, 0.54, 0.54, str(k), size=24, bold=True, color=self.F if k < n else self.B,
                       fill=self.A if k < n else self.P, forme=MSO_SHAPE.OVAL, align="c", anchor="m", marge=0, name=f"!!pt{k}")
            if k in self.cles_seq:
                D.links.append((b, self.cles_seq[k]))
        x0 = 0.35 + len(self.seq) * pas
        if n:
            lib = self.seq[n - 1][1]
            D.text(s, x0, 6.86, 9.6 - x0, 0.56, lib, size=24, bold=True, color=self.A, anchor="m", name="!!lib")
        if self.M["logo"]:
            D.rect(s, 9.75, 6.84, 1.45, 0.6, self.B, forme=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.25, name="!!logo_fond")
            D.pic(s, self.M["logo"], 10.2, 6.86, h=0.56, name="!!logo", alt_txt=f"Logo {self.M['nom']}")
        D.bouton(s, 11.4, 6.88, 1.7, 0.52, "☰ Menu", "menu", size=24, name="!!menu")

    def teo(self, s, pose, bulle=None, x=10.95, y=3.55, h=3.15, bx=9.9, by=1.25, bw=3.2, bh=1.95):
        D = self.D
        t = D.pic(s, self.IL / f"teo_{pose}.png", x, y, h=h, name="!!teo", alt_txt=f"Teo, le personnage fil rouge ({pose})")
        if bulle:
            b = D.text(s, bx, by, bw, bh, bulle, size=ajuste(bulle, bw, 26, 24, 0.3), bold=True, color=self.F, fill=self.B,
                       line=self.A, forme=MSO_SHAPE.ROUNDED_RECTANGULAR_CALLOUT, align="c", anchor="m", marge=0.15,
                       name="!!bulle")
            b.adjustments[0], b.adjustments[1] = 0.25, 0.75
            D.anim(s, b, "zoom", "after", dur=450, delay=200)
        return t

    def entete(self, s, kick, titre, w=9.2):
        self.D.text(s, 0.45, 0.1, 12.4, 0.55, kick, size=ajuste(kick, 12.4, 28, 24), bold=True, color=self.A)
        self.D.text(s, 0.45, 0.62, w, 0.95, titre, size=40, bold=True, color=self.B, font=self.TT, anchor="m", name="!!titre")

    def contenu(self, key, n, kick, titre, photo, pose, bulle, notes, transition="morph", voile=0.8, w_titre=9.2):
        s = self.slide(key, photo, voile=voile, transition=transition)
        self.entete(s, kick, titre, w=w_titre)
        if pose:
            self.teo(s, pose, bulle)
        self.bande(s, n)
        self.notes(s, notes)
        return s

    # ───────────────────────── blocs ─────────────────────────
    def carte(self, s, x, y, w, h, titre, texte=None, fill=None, size=28, tsize=30, align="l", picto=None):
        fill = fill or self.P
        para = [[(titre, dict(bold=True, size=ajuste(titre, w - (1.1 if picto else 0), tsize, 24), color=self.B))]]
        if texte:
            para += [[(l, dict(size=ajuste(l, w - (1.1 if picto else 0), size, 24), color="F0FDFA"))] for l in texte.split("\n")]
        c = self.D.text(s, x, y, w, h, para, fill=fill, line=self.A, forme=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.1,
                        anchor="m", marge=0.18, align=align)
        if picto:
            c.text_frame.margin_left = 1000000
            self.D.pic(s, self.IL / f"p_{picto}.png", x + 0.14, y + h / 2 - 0.4, w=0.8, alt_txt=titre)
        return c

    def cartes(self, s, items, cols=2, x0=0.45, y0=1.65, w_tot=9.35, h_tot=5.0, gap=0.16, anim="monte", size=28,
               tsize=30, fills=None):
        """items : (titre, texte) ou (titre, texte, picto)."""
        rows = (len(items) + cols - 1) // cols
        w = (w_tot - gap * (cols - 1)) / cols
        hh = (h_tot - gap * (rows - 1)) / rows
        out = []
        for k, it in enumerate(items):
            t, txt, pic = (list(it) + [None, None])[:3] if isinstance(it, tuple) else (it, None, None)
            c = self.carte(s, x0 + (k % cols) * (w + gap), y0 + (k // cols) * (hh + gap), w, hh, t, txt, size=size,
                           tsize=tsize, picto=pic, fill=(fills or {}).get(k))
            self.D.anim(s, c, anim, "click", dur=350)
            out.append(c)
        return out

    def formules(self, s, items, x0=0.45, y0=1.65, w=9.35, h_tot=5.0, lw=3.1, size=28):
        n = len(items)
        hh = (h_tot - 0.1 * (n - 1)) / n
        for k, (lab, f) in enumerate(items):
            y = y0 + k * (hh + 0.1)
            a = self.D.text(s, x0, y, lw, hh, lab, size=ajuste(lab, lw, size, 24, 0.3), bold=True, color=self.A,
                            fill=self.F2, line=self.A, forme=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.2, anchor="m", marge=0.15)
            b = self.D.text(s, x0 + lw + 0.1, y, w - lw - 0.1, hh, f, size=ajuste(f, w - lw - 0.1, size, 24, 0.36),
                            color=self.B, fill=self.P, forme=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.2, anchor="m", marge=0.18)
            self.D.anim(s, a, "vole_g", "click", dur=350)
            self.D.anim(s, b, "balaye", "with", dur=450)

    def etapes(self, s, items, x0=0.45, y0=1.8, w_tot=9.35, h=1.6, rows=1, size=28):
        long = max(len(m) for t in items for m in t.split())
        while True:                       # ajoute des rangées tant qu'un mot ne tient pas à 24 pt
            per = (len(items) + rows - 1) // rows
            w = (w_tot - 0.12 * (per - 1)) / per
            if long * 0.62 * 24 / 72 + 0.45 <= w or per == 1:
                break
            rows += 1
        h = min(h, (4.9 - 0.3 * (rows - 1)) / rows)
        for k, t in enumerate(items):
            r, c = divmod(k, per)
            b = self.D.text(s, x0 + c * (w + 0.12), y0 + r * (h + 0.3), w, h,
                            [[(f"{k + 1}", dict(bold=True, color=self.A, size=28))], [t]],
                            size=ajuste(t, w, size, 24, 0.2), bold=True, color=self.B, fill=self.F2, line=self.A,
                            forme=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.15, align="c", anchor="m", marge=0.08)
            self.D.anim(s, b, "vole_g", "click" if k == 0 else "after", dur=300)

    def tableau(self, s, entetes, lignes, largeurs, x0=0.45, y0=1.65, rh=0.5, size=24, hl=()):
        D = self.D
        for i, row in enumerate([entetes] + lignes):
            x = x0
            for j, (v, w) in enumerate(zip(row, largeurs)):
                f = self.P if i == 0 else (("3B2A06" if i in hl else (self.F2 if i % 2 else "273449")))
                col = self.B if i == 0 else (self.A if (j and i in hl) else self.B)
                D.text(s, x, y0 + i * rh, w - 0.04, rh - 0.04, v, size=min(size, ajuste(v, w, size, 24, 0.16)),
                       bold=(i == 0 or j == 0), color=col, fill=f, anchor="m", align="l" if j == 0 else "c", marge=0.08)
                x += w
            if i and i in hl:
                fr = D.rect(s, x0 - 0.05, y0 + i * rh - 0.03, sum(largeurs) + 0.06, rh, None, line=self.A, lw=4,
                            forme=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.2)
                D.anim(s, fr, "zoom", "click", dur=300)

    def minuteur(self, s, minutes, y=5.75):
        D = self.D
        D.rect(s, 0.5, y, 12.3, 0.34, self.F, alpha=0.5, forme=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.5)
        b = D.rect(s, 0.5, y, 12.3, 0.34, self.A, forme=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.5, name="minuteur")
        m = D.pic(s, self.IL / "teo_marche.png", 0.25, y - 1.0, h=0.95, name="teo minuteur",
                  alt_txt="Teo avance pendant le temps de l'activité")
        D.anim(s, b, "sortie_balaye", "after", dur=minutes * 60000)
        D.anim(s, m, "trajet", "with", dur=minutes * 60000, dx=0.88, dy=0)
        D.text(s, 9.6, y - 0.7, 3.2, 0.6, f"⏱ {minutes} min", size=28, bold=True, color=self.B, align="r")

    # ───────────────────────── diapos types ─────────────────────────
    def couverture(self, kick, titre, sous, photo, bulle, horaires, notes):
        D = self.D
        s = self.slide("couv", photo, voile=0.55, transition="fondu")
        if self.M["logo"]:
            D.rect(s, 0.6, 0.45, 2.0, 1.7, self.B, forme=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.1)
            D.pic(s, self.M["logo"], 0.75, 0.55, h=1.5, alt_txt=f"Logo {self.M['nom']}")
            y0 = 2.35
        else:
            y0 = 0.55
        D.text(s, 0.6, y0, 12.2, 0.6, kick, size=24, bold=True, color=self.A)
        t = D.text(s, 0.6, y0 + 0.65, 9.4, 2.0, titre, size=ajuste(titre, 9.4, 60, 40), bold=True, color=self.B, font=self.TT,
                   name="!!titre")
        D.anim(s, t, "balaye", "after", dur=900)
        st = D.text(s, 0.6, y0 + 2.7, 9, 0.9, sous, size=32, bold=True, color=self.PC)
        D.anim(s, st, "fade", "after")
        D.text(s, 0.6, 6.55, 9, 0.6, horaires, size=24, bold=True, color=self.B)
        tt = self.teo(s, "salue", bulle, x=10.3, y=3.1, h=3.6, bx=7.4, by=3.7, bw=3.0, bh=1.6)
        D.anim(s, tt, "vole_g", "with", dur=1600)
        self.notes(s, notes)
        return s

    def menu(self, tuiles, titre="Menu : choisissez une étape", photo=None):
        """tuiles : [(libellé, clé cible)]"""
        D = self.D
        s = self.slide("menu", photo, voile=0.2, transition="fondu")
        D.text(s, 0.45, 0.15, 12, 0.9, titre, size=40, bold=True, color=self.B, font=self.TT)
        for k, (lib, cle) in enumerate(tuiles):
            x, y = 0.45 + (k % 4) * 3.12, 1.25 + (k // 4) * 1.4
            b = D.text(s, x, y, 3.0, 1.22, lib, size=ajuste(lib, 3.0, 26, 24, 0.3), bold=True, color=self.B, fill=self.F,
                       line=self.A, forme=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.15, align="c", anchor="m")
            D.links.append((b, cle))
            D.anim(s, b, "zoom", "after", dur=150)
        self.notes(s, "Menu cliquable en mode Diaporama (F5). La barre du bas permet aussi de sauter d'une séquence à l'autre.")
        return s

    def section(self, key, n, titre, sous, photo, notes):
        D = self.D
        self.cles_seq[n] = key
        s = self.slide(key, photo, voile=0.55, transition="prisme")
        D.text(s, 0.6, 0.6, 3.0, 2.6, str(n), size=160, bold=True, color=self.A, font=self.TT, name="!!grand_num")
        t = D.text(s, 0.6, 3.0, 9.6, 1.9, titre, size=ajuste(titre, 9.6, 54, 40), bold=True, color=self.B, font=self.TT,
                   name="!!titre")
        D.anim(s, t, "balaye", "after", dur=800)
        so = D.text(s, 0.6, 4.95, 9.6, 1.5, sous, size=30, bold=True, color=self.PC)
        D.anim(s, so, "fade", "after")
        tt = self.teo(s, "marche", None, x=10.4, y=2.6, h=4.0)
        D.anim(s, tt, "trajet", "after", dur=1500, dx=0.06, dy=0)
        self.bande(s, n)
        self.notes(s, notes)
        return s

    def quiz(self, key, n, q, choix, bonne, expl, notes, photo=None):
        """Question cliquable : bonne réponse -> diapo masquée « Bravo », mauvaise -> « Pas tout à fait » + réessayer."""
        D = self.D
        s = self.slide(key, photo, voile=0.82)
        D.text(s, 0.45, 0.12, 12.4, 0.55, "QUIZ ÉCLAIR · CLIQUEZ SUR UNE RÉPONSE", size=24, bold=True, color=self.A)
        D.text(s, 0.45, 0.62, 9.2, 1.5, q, size=ajuste(q, 9.2, 34, 28), bold=True, color=self.B, font=self.TT, anchor="m")
        self.teo(s, "reflechit")
        for k, ch in enumerate(choix):
            cible = f"{key}_ok" if k == bonne else f"{key}_ko{k}"
            lib = f"{'ABCD'[k]} · {ch}"
            b = D.bouton(s, 0.45, 2.3 + k * 1.05, 9.3, 0.92, lib, cible, size=ajuste(lib, 9.3, 26, 24, 0.3))
            D.anim(s, b, "vole_g", "click" if k == 0 else "after", dur=350)
        self.bande(s, n)
        self.notes(s, notes + f" Bonne réponse : {'ABCD'[bonne]}. {expl}")
        ok = self.slide(f"{key}_ok", photo, voile=0.85, transition="fondu", cache=True)
        self.teo(ok, "saute", x=0.6, y=1.4, h=4.6)
        D.text(ok, 4.4, 0.9, 8.5, 1.0, "Bonne réponse !", size=54, bold=True, color=self.A, font=self.TT)
        D.text(ok, 4.4, 2.1, 8.5, 3.0, expl, size=ajuste(expl, 8.5, 30, 26), color=self.B)
        D.bouton(ok, 4.4, 5.4, 4.6, 0.95, "Continuer ▶", f"{key}_suite", fill=self.A, color=self.F, line=self.B, size=28)
        self.notes(ok, "Diapo masquée : elle s'affiche seulement après un clic sur la bonne réponse. " + expl)
        for k in range(len(choix)):
            if k == bonne:
                continue
            f = self.slide(f"{key}_ko{k}", photo, voile=0.88, transition="fondu", cache=True)
            self.teo(f, "stresse", x=0.6, y=1.4, h=4.6)
            D.text(f, 4.4, 0.9, 8.5, 1.0, "Pas tout à fait…", size=54, bold=True, color=self.B, font=self.TT)
            D.text(f, 4.4, 2.2, 8.5, 2.4, "Relisez la question : un mot clé fait la différence.", size=32, color=self.B)
            D.bouton(f, 4.4, 5.0, 4.6, 0.95, "↺ Réessayer", key, fill=self.A, color=self.F, line=self.B, size=28)
            self.notes(f, "Diapo masquée (rétroaction) : elle s'affiche après un clic sur une mauvaise réponse.")
        self._suite = f"{key}_suite"
        return s

    def atelier(self, key, n, titre, consigne, livrable, minutes, notes, photo=None, pictos=()):
        D = self.D
        s = self.slide(key, photo, voile=0.85, transition="prisme")
        D.text(s, 0.45, 0.12, 12.4, 0.55, f"ATELIER · {minutes} MIN", size=24, bold=True, color=self.A)
        D.text(s, 0.45, 0.62, 9.2, 0.95, titre, size=ajuste(titre, 9.2, 40, 32), bold=True, color=self.B, font=self.TT)
        lignes = consigne if isinstance(consigne, list) else [consigne]
        for k, l in enumerate(lignes):
            c = self.carte(s, 0.45, 1.7 + k * 0.92, 9.35, 0.82, l, size=24, tsize=26, fill=self.F2)
            D.anim(s, c, "vole_g", "click" if k == 0 else "after", dur=300)
        y = 1.7 + len(lignes) * 0.92
        lv = D.text(s, 0.45, y, 9.35, 0.7, "Livrable : " + livrable, size=ajuste(livrable, 7.6, 26, 24), bold=True,
                    color=self.F, fill=self.A, forme=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.2, anchor="m", marge=0.18)
        D.anim(s, lv, "zoom", "after", dur=350)
        for k, pc in enumerate(pictos):
            D.pic(s, self.IL / f"p_{pc}.png", 10.2 + (k % 2) * 1.4, 1.7 + (k // 2) * 1.4, w=1.2, alt_txt=pc)
        self.minuteur(s, minutes, y=6.2)
        self.notes(s, f"ATELIER ({minutes} min). " + notes + " Le minuteur se vide tout seul. Données fictives uniquement "
                      "(RGPD). Binôme possible ; consigne aussi remise sur papier (version adaptée en 14 pt).")
        return s

    def pause(self, key, n, reprise, photo=None):
        D = self.D
        s = self.slide(key, photo, voile=0.55, transition="fondu")
        self.teo(s, "saute", x=0.9, y=1.0, h=5.0)
        D.text(s, 5.0, 1.4, 7.8, 1.5, "Pause", size=96, bold=True, color=self.A, font=self.TT)
        D.text(s, 5.0, 3.1, 7.8, 0.9, f"15 minutes · reprise à {reprise}", size=36, bold=True, color=self.B)
        D.text(s, 5.0, 4.1, 7.8, 0.9, "On se lève · on s'hydrate", size=30, color=self.B)
        b = D.rect(s, 0.5, 6.1, 12.3, 0.3, self.A, forme=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.5, name="minuteur")
        D.anim(s, b, "sortie_balaye", "after", dur=15 * 60000)
        self.bande(s, n)
        self.notes(s, f"Pause de 15 minutes, reprise à {reprise}. Proposer une pause supplémentaire à qui en a besoin, sans justification.")
        return s

    def video(self, key, n, titre, mp4, affiche, notes, alt_txt):
        D = self.D
        s = self.slide(key, None, voile=0)
        D.text(s, 0.45, 0.15, 12.4, 0.9, "▶ " + titre, size=40, bold=True, color=self.B, font=self.TT)
        D.video(s, mp4, affiche, 1.69, 1.08, 9.96, 5.6, name="video", alt_txt=alt_txt)   # 16:9 exact
        self.bande(s, n)
        self.notes(s, "VIDÉO (cliquer sur l'image pour lancer ; sous-titrée, sans son : la commenter à voix haute). " + notes)
        return s

    def bilan(self, key, n, points, notes, photo=None):
        D = self.D
        s = self.slide(key, photo, voile=0.85)
        self.entete(s, "BILAN DE LA JOURNÉE", "Vous savez maintenant…")
        pas = min(0.95, 4.9 / len(points))
        for i, p in enumerate(points):
            c = self.carte(s, 0.45, 1.65 + i * pas, 9.35, pas - 0.1, f"✓ {p}", tsize=26, fill=self.F2)
            D.anim(s, c, "vole_g", "click" if i == 0 else "after", dur=300)
        self.teo(s, "diplome")
        self.bande(s, n)
        self.notes(s, notes)
        return s

    # ───────────────────────── diapo finale OBLIGATOIRE ─────────────────────────
    def diapo_formateur(self, n=None, merci="Merci pour votre énergie\net votre confiance !", photo=None):
        """Présentation d'Aurélien + remerciements : TOUJOURS présente, avec ou sans logo (principe d'Aurélien)."""
        D, F = self.D, FORMATEUR
        portrait, qr = _portrait(self.IL, self.A), _qr(self.IL, F["linkedin"])
        s = self.slide("formateur", photo, voile=0.86 if photo else 0, transition="prisme")
        D.text(s, 0.45, 0.25, 12.4, 0.55, "VOTRE FORMATEUR", size=28, bold=True, color=self.A)
        p = D.pic(s, portrait, 0.55, 1.0, w=3.3, name="!!portrait", alt_txt=f"Photo de {F['nom']}, formateur")
        D.anim(s, p, "zoom", "after", dur=600)
        nm = D.text(s, 4.2, 0.85, 6.6, 0.95, F["nom"], size=48, bold=True, color=self.B, font=self.TT, name="!!nom")
        D.anim(s, nm, "balaye", "after", dur=600)
        D.text(s, 4.2, 1.8, 6.6, 0.6, F["titre"], size=30, bold=True, color=self.PC)
        for k, e in enumerate(F["expertises"]):
            c = D.text(s, 4.2, 2.45 + k * 0.6, 6.2, 0.52, e, size=24, bold=True, color=self.F, fill=self.A,
                       forme=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.4, align="c", anchor="m", marge=0.06)
            D.anim(s, c, "zoom", "after", dur=250)
        D.rect(s, 11.0, 0.9, 2.05, 2.05, self.B, forme=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.08)
        D.pic(s, qr, 11.08, 0.98, w=1.89, alt_txt="QR code vers le profil LinkedIn d'Aurélien LUMEKA")
        D.text(s, 10.7, 3.0, 2.65, 0.55, "LinkedIn", size=28, bold=True, color=self.B, align="c")
        m = D.text(s, 0.55, 5.0, 12.3, 1.6, merci, size=40, bold=True, color=self.A, font=self.TT, name="!!merci")
        D.anim(s, m, "monte", "after", dur=700)
        if self.M["logo"]:
            D.rect(s, 0.55, 6.3, 1.6, 0.85, self.B, forme=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.2)
            D.pic(s, self.M["logo"], 0.85, 6.35, h=0.75, alt_txt=f"Logo {self.M['nom']}")
        if n:
            self.bande(s, n)
        self.notes(s, f"Diapositive de clôture (obligatoire). Remercier chaleureusement le groupe et l'équipe du centre. "
                      f"Se présenter en 30 secondes : {F['titre']} ; {', '.join(F['expertises'])}. "
                      f"Certifications : {', '.join(F['certifs'])}. Inviter à scanner le QR code pour garder le contact "
                      f"(profil public, aucune donnée collectée).")
        return s

    def finir(self, sortie):
        self.D.finaliser(sortie)


# ───────────────────────── images de la diapo formateur ─────────────────────────
def _portrait(dossier, anneau):
    from PIL import Image, ImageDraw, ImageOps
    out = Path(dossier) / "_portrait_formateur.png"
    im = Image.open(FORMATEUR["photo"]).convert("RGB")
    im = ImageOps.fit(im, (900, 900), centering=(0.5, 0.35))
    m = Image.new("L", (900, 900), 0)
    ImageDraw.Draw(m).ellipse((10, 10, 890, 890), fill=255)
    res = Image.new("RGBA", (900, 900), (0, 0, 0, 0))
    res.paste(im, (0, 0), m)
    ImageDraw.Draw(res).ellipse((6, 6, 894, 894), outline="#" + anneau, width=22)
    res.save(out)
    return out


def _qr(dossier, url):
    import qrcode
    out = Path(dossier) / "_qr_linkedin.png"
    q = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=20, border=2)
    q.add_data(url)
    q.make(fit=True)
    q.make_image(fill_color="#111111", back_color="white").save(out)
    return out
