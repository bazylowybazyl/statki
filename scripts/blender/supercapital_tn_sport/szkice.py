"""Szkice sylwetek: rzut z góry i profil kilku kierunków w jednej skali. Sam Python (Pillow, numpy), bez Blendera.

python scripts/blender/supercapital_tn_sport/szkice.py  ->  .tmp/blender/supercapital-tn-sport/szkice/*.png
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parents[3] / '.tmp' / 'blender' / 'supercapital-tn-sport' / 'szkice'
OUT.mkdir(parents=True, exist_ok=True)

SS = 3                      # nadpróbkowanie
W, H = 1240, 560            # jeden kafel po zmniejszeniu
PX = .66                    # piksele na jednostkę
KOSC, KOSC2, KOSC3 = (222, 211, 188), (201, 189, 163), (240, 232, 214)
CIEN = (150, 139, 117)
CIEMNY, GRAFIT, STAL = (26, 28, 33), (52, 54, 60), (96, 96, 98)
MIEDZ, NIEB, SZKLO = (176, 98, 58), (92, 168, 255), (18, 30, 44)
TLO = (36, 54, 71)


def krzywa(p, n=26):
    """Splajn Catmulla-Roma (dośrodkowy) przez punkty; punkt powtórzony daje ostry narożnik."""
    p = [np.array(q, float) for q in p]
    seg, akt = [], [p[0]]
    for a, b in zip(p, p[1:]):
        if np.allclose(a, b):
            seg.append(akt)
            akt = [b]
        else:
            akt.append(b)
    seg.append(akt)
    w = []
    for s in seg:
        if len(s) == 1:
            w.append(s[0])
            continue
        if len(s) == 2:
            w += [s[0], s[1]]
            continue
        s = [2 * s[0] - s[1]] + s + [2 * s[-1] - s[-2]]
        for i in range(1, len(s) - 2):
            P0, P1, P2, P3 = s[i - 1:i + 3]
            t = [0]
            for a, b in ((P0, P1), (P1, P2), (P2, P3)):
                t.append(t[-1] + max(np.linalg.norm(b - a), 1e-6) ** .5)
            for q in np.linspace(t[1], t[2], n, endpoint=i == len(s) - 3):
                A1 = P0 * (t[1] - q) / (t[1] - t[0]) + P1 * (q - t[0]) / (t[1] - t[0])
                A2 = P1 * (t[2] - q) / (t[2] - t[1]) + P2 * (q - t[1]) / (t[2] - t[1])
                A3 = P2 * (t[3] - q) / (t[3] - t[2]) + P3 * (q - t[2]) / (t[3] - t[2])
                B1 = A1 * (t[2] - q) / (t[2] - t[0]) + A2 * (q - t[0]) / (t[2] - t[0])
                B2 = A2 * (t[3] - q) / (t[3] - t[1]) + A3 * (q - t[1]) / (t[3] - t[1])
                w.append(B1 * (t[2] - q) / (t[2] - t[1]) + B2 * (q - t[1]) / (t[2] - t[1]))
    return [tuple(q) for q in w]


class Kafel:
    def __init__(self, tytul):
        self.im = Image.new('RGB', (W * SS, H * SS), TLO)
        self.d = ImageDraw.Draw(self.im)
        self.tytul = tytul
        self.oy = 0

    def _p(self, p):
        return [((W / 2 + x * PX) * SS, (self.oy - y * PX) * SS) for x, y in p]

    def pole(self, p, barwa, gladko=True, obrys=None, gr=1.0):
        q = self._p(krzywa(p) if gladko else p)
        self.d.polygon(q, fill=barwa)
        if obrys:
            self.d.line(q + [q[0]], fill=obrys, width=int(gr * SS), joint='curve')

    def lustro(self, p, barwa, gladko=True, **k):
        self.pole(p, barwa, gladko, **k)
        self.pole([(x, -y) for x, y in p], barwa, gladko, **k)

    def obrys(self, p, barwa, gladko=True, **k):
        """Połowa obrysu od dziobu do rufy odbita na drugą burtę."""
        q = krzywa(p) if gladko else p
        self.pole(q + [(x, -y) for x, y in reversed(q)], barwa, False, **k)

    def linia(self, p, barwa=CIEN, gr=1.2, lustro=True, gladko=True):
        for s in ((1, -1) if lustro else (1,)):
            q = self._p([(x, y * s) for x, y in (krzywa(p) if gladko else p)])
            self.d.line(q, fill=barwa, width=max(1, int(gr * SS)), joint='curve')

    def kolo(self, x, y, r, barwa, lustro=True):
        for s in ((1, -1) if lustro and y else (1,)):
            (a, b), = self._p([(x, y * s)])
            r2 = r * PX * SS
            self.d.ellipse((a - r2, b - r2, a + r2, b + r2), fill=barwa)

    def beczka(self, x0, x1, y, r, lustro=True, bok=False):
        for s in ((1, -1) if lustro and y else (1,)):
            v = y * s
            self.pole([(x1, v - r * .86), (x1, v - r * .86), (x1 + (x0 - x1) * .5, v - r), (x0, v - r * .9), (x0, v - r * .9), (x0, v + r * .9),
                       (x0, v + r * .9), (x1 + (x0 - x1) * .5, v + r), (x1, v + r * .86), (x1, v + r * .86)], GRAFIT)
            for t in (.12, .36, .6, .84):
                x = x0 + (x1 - x0) * t
                self.linia([(x, v - r * .97), (x, v + r * .97)], STAL, 2.0, False, False)
            self.linia([(x1, v - r * .7), (x1, v + r * .7)], NIEB, 3.0, False, False)

    def wieza(self, x, y, s, lustro=True):
        for k in ((1, -1) if lustro and y else (1,)):
            v = y * k
            for d in (-.42, .42):
                self.linia([(x, v + d * s), (x + 2.6 * s, v + d * s)], STAL, 1.9, False, False)
            self.pole([(x - s, v - .75 * s), (x - .2 * s, v - s), (x + s, v - .6 * s), (x + s, v + .6 * s), (x - .2 * s, v + s), (x - s, v + .75 * s)],
                      GRAFIT, False)

    def wieza_bok(self, x, z, s):
        self.linia([(x + .5 * s, z + .45 * s), (x + 3.0 * s, z + .5 * s)], STAL, 2.2, False, False)
        self.pole([(x - s, z), (x - .8 * s, z + .8 * s), (x + .2 * s, z + .8 * s), (x + s, z + .3 * s), (x + s, z)], GRAFIT, False)

    def gotowy(self):
        d = ImageDraw.Draw(self.im)
        try:
            f = ImageFont.truetype('arialbd.ttf', 19 * SS)
        except OSError:
            f = None
        d.text((14 * SS, 10 * SS), self.tytul, fill=(235, 235, 235), font=f)
        return self.im.resize((W, H), Image.LANCZOS)


GORA_Y, PROFIL_Y = 262, 478          # pozycje osi w kaflu


# ------------------------------------------------------------------ A: Le Mans longtail
def longtail():
    k = Kafel('A  Le Mans „długi ogon”')
    k.oy = GORA_Y
    k.beczka(-770, -880, 78, 58)
    k.beczka(-770, -880, 205, 52)
    k.obrys([(850, 0), (842, 40), (800, 105), (710, 175), (590, 214), (450, 226), (300, 212), (120, 188), (-40, 192), (-200, 238), (-360, 292),
             (-520, 312), (-680, 298), (-800, 262), (-800, 262), (-800, 0)], KOSC)
    k.lustro([(560, 96), (430, 118), (250, 112), (60, 104), (-60, 116), (-60, 116), (60, 140), (240, 150), (430, 150)], CIEMNY)
    k.linia([(842, 20), (640, 96), (430, 104), (120, 92), (-180, 100), (-480, 92), (-790, 60)])
    k.linia([(780, 118), (600, 188), (420, 196), (160, 166), (-60, 176), (-300, 250), (-560, 276), (-790, 240)])
    k.obrys([(190, 0), (170, 34), (90, 62), (-60, 74), (-240, 66), (-460, 40), (-690, 12), (-700, 0)], KOSC3)
    k.obrys([(182, 0), (164, 28), (100, 50), (30, 58), (10, 40), (10, 0)], SZKLO)
    k.obrys([(-250, 0), (-250, 46), (-430, 34), (-430, 0)], NIEB)
    for x in (-270, -305, -340, -375, -410):
        k.linia([(x, 0), (x - 12, 50)], KOSC2, 5)
    for x, y in ((420, 172), (300, 164), (-250, 200), (-370, 226), (-490, 236)):
        k.wieza(x, y, 17)
    k.wieza(470, 0, 34)
    k.wieza(290, 0, 34)
    k.oy = PROFIL_Y
    k.beczka(-770, -880, 0, 62)
    k.pole([(852, -26), (852, -26), (760, 6), (610, 44), (430, 60), (240, 66), (120, 98), (0, 150), (-120, 176), (-250, 172), (-450, 134), (-660, 98),
            (-800, 84), (-800, 84), (-800, -84), (-800, -84), (-620, -110), (-300, -122), (60, -112), (420, -84), (700, -52), (852, -26)], KOSC)
    k.pole([(560, -22), (200, -26), (-260, -22), (-560, -16), (-560, -16), (-260, -52), (200, -56), (520, -48)], CIEMNY)
    k.pole([(182, 80), (100, 116), (10, 154), (-20, 160), (-20, 132), (60, 100)], SZKLO)
    k.linia([(846, -28), (600, 6), (430, 24), (150, 8), (-100, 18), (-360, 56), (-800, 40)], lustro=False)
    k.wieza_bok(470, 57, 34)
    k.wieza_bok(290, 63, 34)
    k.pole([(-430, 134), (-560, 200), (-640, 206), (-700, 92)], KOSC2, False)
    return k.gotowy()


# ------------------------------------------------------------------ B: SR-71
def kos():
    k = Kafel('B  Blackbird: ostre obrzeża, dwie gondole')
    k.oy = GORA_Y
    for y in (232,):
        k.beczka(-560, -850, y, 74)
    k.beczka(-700, -830, 52, 46)
    k.obrys([(880, 0), (850, 22), (760, 58), (600, 92), (420, 118), (240, 140), (80, 168), (-60, 214), (-200, 292), (-320, 344), (-420, 352), (-420, 352),
             (-660, 306), (-720, 200), (-720, 200), (-700, 0)], KOSC)
    k.lustro([(210, 232), (210, 232), (120, 268), (-60, 292), (-330, 304), (-560, 300), (-560, 300), (-560, 164), (-560, 164), (-330, 158), (-60, 170),
              (120, 200), (210, 232)], KOSC3)
    k.lustro([(268, 232), (190, 246), (150, 262), (150, 202), (190, 218)], CIEMNY)
    k.linia([(880, 0), (600, 46), (300, 72), (0, 88), (-400, 84), (-700, 60)])
    k.obrys([(60, 0), (40, 30), (-60, 56), (-220, 60), (-400, 36), (-420, 0)], KOSC2)
    k.obrys([(54, 0), (36, 24), (-10, 38), (-30, 0)], SZKLO)
    k.wieza(420, 0, 34)
    k.wieza(210, 0, 34)
    k.lustro([(-420, 232), (-420, 232), (-700, 222), (-700, 238)], CIEN)
    for x, y in ((380, 84), (260, 98), (60, 236), (-80, 236), (-220, 236)):
        k.wieza(x, y, 17)
    k.oy = PROFIL_Y
    k.beczka(-560, -850, 0, 74)
    k.pole([(884, -20), (884, -20), (700, 8), (480, 30), (240, 44), (90, 62), (-20, 100), (-140, 116), (-320, 92), (-520, 62), (-720, 50), (-720, 50),
            (-720, -40), (-720, -40), (-400, -72), (0, -84), (400, -66), (700, -40), (884, -20)], KOSC)
    k.pole([(210, 0), (120, 46), (-60, 70), (-330, 80), (-560, 74), (-560, 74), (-560, -76), (-560, -76), (-330, -84), (-60, -70), (120, -40)], KOSC3)
    k.pole([(-420, 70), (-420, 70), (-560, 210), (-560, 210), (-700, 210), (-700, 210), (-690, 60)], KOSC2, False)
    k.wieza_bok(420, 34, 34)
    k.wieza_bok(210, 46, 34)
    return k.gotowy()


# ------------------------------------------------------------------ C: regatowy trimaran
def regata():
    k = Kafel('C  Regatowy trimaran')
    k.oy = GORA_Y
    k.beczka(-760, -870, 46, 44)
    k.beczka(-640, -740, 300, 40)
    k.lustro([(300, 300), (180, 330), (-100, 344), (-420, 342), (-640, 330), (-640, 330), (-640, 266), (-640, 266), (-400, 256), (-100, 262), (180, 280)], KOSC)
    k.lustro([(150, 90), (60, 170), (-20, 270), (-150, 276), (-150, 276), (-120, 160), (-90, 80)], KOSC2)
    k.lustro([(-300, 80), (-360, 170), (-420, 266), (-560, 270), (-560, 270), (-520, 160), (-500, 70)], KOSC2)
    k.obrys([(880, 0), (840, 22), (700, 62), (480, 98), (200, 118), (-100, 122), (-420, 112), (-780, 86), (-780, 86), (-780, 0)], KOSC3)
    k.linia([(870, 8), (600, 40), (200, 62), (-300, 62), (-770, 48)])
    k.obrys([(60, 0), (30, 40), (-80, 66), (-260, 58), (-400, 0)], KOSC2)
    k.obrys([(54, 0), (26, 34), (-20, 46), (-40, 0)], SZKLO)
    k.wieza(440, 0, 32)
    k.wieza(240, 0, 32)
    for x, y in ((60, 306), (-90, 304), (-240, 302), (-390, 300), (560, 40)):
        k.wieza(x, y, 17)
    k.oy = PROFIL_Y
    k.beczka(-760, -870, 10, 46)
    k.pole([(860, 20), (890, -34), (890, -34), (700, -80), (300, -120), (-200, -128), (-600, -100), (-780, -60), (-780, -60), (-780, 66), (-780, 66),
            (-500, 78), (-200, 88), (100, 76), (500, 50), (860, 20)], KOSC3)
    k.pole([(300, -40), (100, -2), (-300, 10), (-640, 4), (-640, 4), (-640, -70), (-640, -70), (-300, -90), (100, -78)], KOSC)
    k.pole([(80, 74), (0, 124), (-90, 164), (-220, 168), (-400, 100), (-440, 82)], KOSC2)
    k.wieza_bok(440, 55, 32)
    k.wieza_bok(240, 68, 32)
    return k.gotowy()


# ------------------------------------------------------------------ D: rekin
def rekin():
    k = Kafel('D  Rekin: jedna gładka bryła, skrzela, płetwa')
    k.oy = GORA_Y
    k.beczka(-740, -860, 70, 62)
    k.beczka(-700, -800, 176, 44)
    k.obrys([(850, 0), (838, 44), (780, 98), (660, 146), (480, 186), (260, 214), (20, 224), (-60, 226), (-150, 300), (-260, 344), (-330, 344), (-330, 344),
             (-380, 260), (-480, 224), (-640, 226), (-740, 214), (-740, 214), (-740, 0)], KOSC)
    for i in range(5):
        k.lustro([(300 - 52 * i, 120), (286 - 52 * i, 196 + 3 * i), (276 - 52 * i, 196 + 3 * i), (284 - 52 * i, 120)], CIEMNY)
    k.linia([(846, 10), (600, 70), (300, 96), (-100, 104), (-500, 90), (-740, 70)])
    k.obrys([(90, 0), (60, 30), (-60, 58), (-260, 52), (-520, 14), (-560, 0)], KOSC3)
    k.obrys([(84, 0), (56, 26), (0, 42), (-20, 0)], SZKLO)
    k.wieza(500, 0, 34)
    k.wieza(300, 0, 34)
    for x, y in ((560, 120), (430, 150), (-20, 180), (-420, 180), (-560, 180)):
        k.wieza(x, y, 17)
    k.oy = PROFIL_Y
    k.beczka(-740, -860, 6, 60)
    k.pole([(852, -10), (820, 24), (680, 62), (480, 84), (240, 92), (80, 104), (-60, 142), (-200, 154), (-330, 146), (-330, 146), (-520, 232),
            (-600, 236), (-560, 130), (-560, 130), (-740, 74), (-740, 74), (-740, -60), (-740, -60), (-500, -110), (-150, -146), (250, -140),
            (600, -92), (820, -44)], KOSC)
    for i in range(5):
        k.pole([(300 - 52 * i, 50), (270 - 52 * i, -40), (260 - 52 * i, -40), (284 - 52 * i, 50)], CIEMNY)
    k.wieza_bok(500, 80, 34)
    k.wieza_bok(300, 88, 34)
    return k.gotowy()


# ------------------------------------------------------------------ E: GT — kropla i szerokie biodra z tunelami
def gt():
    k = Kafel('E  GT: kropla, tunele i szerokie biodra')
    k.oy = GORA_Y
    k.beczka(-690, -870, 258, 74)
    k.beczka(-720, -850, 60, 50)
    # ciemne dno tuneli
    k.obrys([(500, 0), (470, 180), (200, 190), (-60, 180), (-240, 270), (-700, 260), (-700, 0)], CIEMNY)
    # biodra
    k.lustro([(30, 214), (-70, 254), (-200, 312), (-330, 344), (-470, 350), (-620, 336), (-740, 308), (-740, 308), (-700, 200), (-700, 200), (-560, 176),
              (-400, 168), (-260, 176), (-120, 186), (30, 214)], KOSC)
    # przód: dziób z błotnikami
    k.obrys([(860, 0), (852, 26), (800, 84), (700, 148), (570, 200), (440, 218), (310, 212), (180, 196), (60, 184), (-10, 182), (-10, 182), (90, 150),
             (250, 128), (380, 110), (380, 110), (380, 0)], KOSC)
    # przypora z kabiny na biodro
    k.lustro([(40, 74), (-60, 110), (-180, 176), (-300, 214), (-300, 214), (-420, 206), (-300, 150), (-190, 96), (-120, 70)], KOSC2)
    # kropla
    k.obrys([(560, 0), (520, 44), (400, 78), (240, 98), (80, 106), (-80, 102), (-260, 84), (-460, 56), (-690, 22), (-700, 0)], KOSC3)
    k.obrys([(176, 0), (156, 34), (90, 62), (10, 76), (-30, 70), (-20, 0)], SZKLO)
    k.obrys([(-200, 0), (-200, 62), (-390, 44), (-390, 0)], NIEB)
    for x in (-215, -250, -285, -320, -355, -390):
        k.linia([(x, 0), (x - 16, 64)], KOSC3, 6)
    k.linia([(846, 20), (680, 96), (520, 130), (400, 120)])
    k.linia([(60, 206), (-130, 258), (-330, 298), (-560, 296), (-735, 268)])
    k.wieza(470, 0, 36)
    k.wieza(280, 0, 36)
    for x, y in ((600, 150), (490, 172), (370, 172), (250, 164), (-160, 250), (-290, 270), (-420, 276), (-550, 268)):
        k.wieza(x, y, 17)
    k.oy = PROFIL_Y
    k.beczka(-690, -870, 0, 76)
    k.pole([(862, -30), (862, -30), (760, 0), (600, 38), (440, 56), (300, 62), (190, 86), (80, 130), (-40, 166), (-160, 176), (-300, 160), (-480, 128),
            (-690, 96), (-690, 96), (-740, -70), (-740, -70), (-560, -116), (-260, -140), (60, -132), (420, -96), (700, -58)], KOSC3)
    k.pole([(860, -32), (700, 0), (560, 22), (420, 26), (250, 10), (60, -14), (60, -14), (-20, -50), (300, -60), (650, -52)], KOSC)
    k.pole([(30, -20), (-70, 14), (-200, 52), (-340, 72), (-500, 74), (-740, 56), (-740, 56), (-740, -74), (-740, -74), (-500, -92), (-200, -84), (-40, -60)], KOSC)
    k.pole([(70, -18), (24, -20), (-60, -8), (-60, -8), (-60, -54), (-60, -54), (30, -48)], CIEMNY)
    k.pole([(176, 92), (80, 132), (-20, 158), (-50, 160), (-40, 134), (60, 104)], SZKLO)
    k.wieza_bok(470, 52, 36)
    k.wieza_bok(280, 62, 36)
    k.pole([(-400, 142), (-540, 226), (-640, 232), (-690, 96)], KOSC2, False)
    return k.gotowy()


# ------------------------------------------------------------------ F: ślizgacz oceaniczny
def slizgacz():
    k = Kafel('F  Ślizgacz: długi pokład, kadłub V')
    k.oy = GORA_Y
    for y in (62, 186):
        k.beczka(-760, -870, y, 56)
    k.obrys([(890, 0), (840, 40), (720, 100), (560, 154), (360, 196), (140, 222), (-120, 238), (-400, 246), (-640, 244), (-780, 236), (-780, 236), (-780, 0)], KOSC)
    k.linia([(880, 6), (640, 88), (360, 138), (0, 164), (-400, 172), (-780, 166)])
    k.obrys([(0, 0), (-20, 60), (-120, 112), (-320, 128), (-600, 118), (-700, 90), (-700, 0)], KOSC2)
    k.obrys([(-6, 0), (-26, 54), (-90, 92), (-130, 60), (-140, 0)], SZKLO)
    k.wieza(420, 0, 36)
    k.wieza(210, 0, 36)
    for i in range(7):
        k.wieza(420 - 160 * i, 168 + min(i, 3) * 10, 17)
    k.oy = PROFIL_Y
    k.beczka(-760, -870, 0, 56)
    k.pole([(892, 44), (892, 44), (600, 60), (200, 56), (-300, 60), (-780, 70), (-780, 70), (-780, -70), (-780, -70), (-400, -110), (100, -118), (500, -86),
            (760, -20), (892, 44)], KOSC)
    k.pole([(0, 58), (-90, 112), (-220, 136), (-500, 130), (-700, 66)], KOSC2)
    k.pole([(-10, 62), (-90, 108), (-160, 124), (-160, 100)], SZKLO)
    k.wieza_bok(420, 60, 36)
    k.wieza_bok(210, 57, 36)
    return k.gotowy()


if __name__ == '__main__':
    kafle = [f() for f in (longtail, kos, regata, rekin, gt, slizgacz)]
    a = Image.new('RGB', (W * 2 + 12, H * 3 + 24), (15, 20, 26))
    for i, im in enumerate(kafle):
        a.paste(im, ((i % 2) * (W + 12), (i // 2) * (H + 12)))
    a.save(OUT / 'sylwetki-1.png')
    print('zapisane', a.size)
