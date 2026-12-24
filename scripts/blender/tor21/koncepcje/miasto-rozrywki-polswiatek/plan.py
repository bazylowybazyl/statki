# MIASTO ROZRYWKI · plan z góry i przekrój w poprzek, w skali, z tych samych kształtów co bryła (uklad.py). python plan.py
import math
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
sys.dont_write_bytecode = True; sys.path[:0] = [str(Path(__file__).parent), str(Path(__file__).parents[2] / 'wspolne')]
import przyroda as P
import trasa
import uklad as U

KAT = Path(__file__).resolve().parents[5] / '.tmp/miasto-rozrywki/polswiatek'; S0 = trasa.KM_KORONY * 1000
F = lambda r, g=False: ImageFont.truetype('C:/Windows/Fonts/' + ('segoeuib.ttf' if g else 'segoeui.ttf'), r)
TLO, TEKST, CICHY, ZLOTO, ROZ, CYJAN = (15, 19, 27), (236, 233, 224), (150, 158, 170), (240, 184, 92), (255, 86, 158), (92, 214, 232)


def barwy(X, G, L, H, zap, st, las, pia):
    """Raster planu: woda, piasek, zieleń, Zapadlisko, miasto."""
    n1, n2 = U.fbm(X / 700, G / 700, 3, 4)[..., None], U.szum(X / 90, G / 90, 8)[..., None]; w = np.clip(-L / 420, 0, 1)[..., None] ** .7; m = lambda a, b, t: np.array(a) * (1 - t) + np.array(b) * t
    c = m((74, 108, 58), (104, 136, 74), n2 * .6 + n1 * .4); c = np.where((las > .5)[..., None], m((38, 72, 38), (58, 96, 50), n2), c); c = np.where(((L > 0) & (L < pia))[..., None], (238, 218, 172), c); c = np.where((L <= 0)[..., None], m((120, 224, 214), (18, 96, 136), w), c)
    k = np.clip(np.floor(st), 0, 11)[..., None] / 11; z = m((196, 160, 104), (52, 30, 40), k); fr = (st - np.floor(st))[..., None]; z = np.where(fr < .13, m((250, 206, 130), ROZ, np.clip(k * 1.6, 0, 1)), z); z = np.where(st[..., None] >= 10.99, (24, 26, 34), z); return np.where(zap[..., None] > 0, z, c)


class Rys:
    def __init__(s, im): s.im, s.d = im, ImageDraw.Draw(im)
    def t(s, x, y, txt, r=26, k=TEKST, g=False, kotwica='la', obrys=0): s.d.text((x, y), txt, font=F(r, g), fill=k, anchor=kotwica, stroke_width=obrys, stroke_fill=TLO)
    def nr(s, x, y, n, k=ZLOTO, r=19): s.d.ellipse((x - r, y - r, x + r, y + r), fill=TLO, outline=k, width=3); s.t(x, y - 1, str(n), 23 if len(str(n)) < 3 else 19, k, True, 'mm')
    def linia(s, p, k, w=2, kr=None):
        if not kr: s.d.line([tuple(q) for q in p], fill=k, width=w); return
        for a, b in zip(p, p[1:]):
            a, b = np.array(a, float), np.array(b, float); d = np.linalg.norm(b - a); n = max(1, int(d / (2 * kr)))
            for i in range(n): s.d.line([tuple(a + (b - a) * i / n), tuple(a + (b - a) * (i + .5) / n)], fill=k, width=w)


def plan():
    W, HH = 3000, 2760; im = Image.new('RGB', (W, HH), TLO); r = Rys(im); r.t(60, 34, '„DRUGIE DNO” · miasto rozrywki przy Koronie 13', 58, TEKST, True); r.t(60, 108, 'Plan z góry. Lot w prawo, planeta u dołu, kosmos u góry. Metry od Korony (x) i od krawędzi tarasu przy kanale (g).', 28, CICHY)
    x0, x1, g0, g1 = -2600., 28600., -4700., 11600.; sk = (W - 120) / (x1 - x0); px, py, ph = 60, 170, int((g1 - g0) * sk); pw = W - 120; do = lambda x, g: (px + (x - x0) * sk, py + (g - g0) * sk)
    x, g = np.linspace(x0, x1, pw), np.linspace(g0, g1, ph); X, G = np.meshgrid(x, g); L = U.lad(X, G); H = U.wysokosc(X, G); zap = np.where((X > 6600) & (X < 13200) & (G > -980), U.zapad(X, G), -1.); hz = U.wzgorza(X, G); c = barwy(X, G, L, H, zap, U.stopien(X, G), hz > 45, U.piasek(X, G)); gy, gx = np.gradient(H + 0 * hz, 1 / sk); c = c * np.clip(1 - .35 * np.where(zap > 0, 0, gx * .8 + gy * .6), .55, 1.45)[..., None]
    nasz = U.obszar(X, G); pk = P.poklad(np.broadcast_to(P.zgiecie(S0 + x), X.shape), np.maximum(G, 0)); pod = (H < pk + 1) & (G > 7000); dom = U.szum(X / 60, G / 60, 3)[..., None]; ulica = ((np.abs((X % 620) - 310) < 22) | (np.abs((G % 540) - 270) < 20))[..., None]; miasto = np.where(ulica, (70, 66, 62), 96 + 44 * dom * np.array([1, .92, .8])); sciana = miasto * np.clip(1.05 - (pk[..., None]) / 5200, .35, 1)
    c = np.where((~nasz & (G > 0) & (zap <= 0))[..., None], miasto, c); c = np.where((pod | (~nasz & (pk > 60)))[..., None], sciana, c); c = np.where((G > 11200)[..., None], (30, 30, 34), c)
    kn = (G < 0) & (zap <= 0); prom = (G > -620) & kn; c = np.where(kn[..., None], np.where(prom[..., None], (178, 166, 142), np.where((np.abs(G + 2160) < 1540)[..., None], (40, 46, 58), (92, 80, 58))), c); c = np.where(((zap > 0) & (G < -620) & (U.stopien(X, G) < 10.99))[..., None], c * .8, c)
    im.paste(Image.fromarray(np.clip(c, 0, 255).astype('u1')), (px, py)); d = r.d
    # budowle
    kw = lambda x_, g_, a, k, o=None, w=2: d.ellipse((*(np.array(do(x_, g_)) - a * sk), *(np.array(do(x_, g_)) + a * sk)), fill=k, outline=o, width=w)
    r.linia([do(*U.osiowo(u, 0, U.KOLO['s'])) for u in (-2260, 2050)], (245, 238, 220), 9); r.linia([do(*U.osiowo(0, v, U.KOLO['s'])) for v in (-2115, 2115)], TLO, 20); r.linia([do(*U.osiowo(0, v, U.KOLO['s'])) for v in (-2115, 2115)], ZLOTO, 13); q = U.PRZYSTAN; kw(q[0], q[1], 420, (245, 238, 220), ZLOTO, 4); kw(q[0], q[1], 170, ZLOTO)
    for a, b_, _ in U.KIELICHY: kw(a, b_, 235, (245, 238, 220)); kw(a, b_, 190, (70, 190, 196))
    for a, rodz, wys in U.KASYNA: x_, g_ = U.punkt_zapadu(1.052, a * math.pi / 180); kw(x_, g_, 95, (120, 20, 60), ROZ, 3)
    for z in U.HOTELE_ZAGLE: d.polygon([do(z[0] - 110, z[1] + 60), do(z[0] + 110, z[1] + 60), do(z[0], z[1] - 110)], fill=(250, 246, 236))
    for i, s_ in U.LISCIE: Q, _ = U.lisc(i, s_, 30); r.linia([do(*p) for p in Q[2:]], (250, 246, 236), 2, 4); e = do(*Q[-1]); d.rectangle((e[0] - 6, e[1] - 6, e[0] + 6, e[1] + 6), fill=(150, 20, 60))
    a = do(*U.osiowo(2930, -470)), do(*U.osiowo(2930, 470)); r.linia(a, ZLOTO, 12)
    for x_ in U.POMOSTY:
        r.linia([do(x_, 640), do(x_, 2480)], (245, 238, 220), 5)
        for k in range(6):
            for z in (-1, 1): e = do(x_ + z * 262, 830 + k * 268); d.ellipse((e[0] - 20, e[1] - 7, e[0] + 20, e[1] + 7), fill=(250, 250, 250))
    (cx, cg), *_ = U.CYPEL; kw(cx + 1000, cg, 210, (190, 120, 60), (250, 246, 236), 3); kw(cx - 1160, cg - 60, 200, (250, 246, 236)); r.linia([do(13500, 60), do(20800, 60)], CYJAN, 6); x_, g_, _ = U.WACHLARZ; e = do(x_, g_); d.pieslice((e[0] - 44, e[1] - 44, e[0] + 44, e[1] + 44), 180, 360, fill=(250, 246, 236), outline=ROZ, width=3)
    wx = do(U.WELON_X, 9400); r.linia([do(U.WELON_X, 10640), do(U.WELON_X, 11600)], (222, 214, 196), 60); r.linia([do(U.WELON_X, 9000), do(U.WELON_X, 10640)], (225, 244, 250), 26)
    for x_, h_ in ((13200, 3300), (15900, 1900), (17000, 4700), (20600, 2600), (22400, 4200), (25800, 2500)): f = float(P.zgiecie(np.array([S0 + x_]))[0]); g_, hh = P.przekroj(f, np.linspace(9000, 18400, 500)); kw(x_, min(11000, float(g_[np.abs(hh - h_).argmin()]) - 330), 330, (222, 214, 196), (70, 120, 60), 4)
    # osie, ruch, statek
    A = [do(*U.osiowo(u, 0)) for u in (-9300, 7000)]; r.linia(A, ZLOTO, 3, 14); st = do(1500, -2160); d.polygon([(st[0] + 82, st[1]), (st[0] - 74, st[1] - 27), (st[0] - 74, st[1] + 27)], fill=CYJAN); r.t(st[0] - 10, st[1] + 32, 'Atlas po wyjściu z rampy', 24, CYJAN, False, 'ma')
    for p, k in (([(9200, -4550), (8900, -2300), U.PRZYSTAN], (250, 246, 236)), ([(21500, -3000), (20300, -900), (18900, 700)], (250, 246, 236)), ([(10800, -2160), (10300, -1100), (9700, -400), (11300, 1900), (12200, 2750)], ROZ)): r.linia([do(*q) for q in p], k, 5, 10); e, f_ = np.array(do(*p[-1])), np.array(do(*p[-2])); n = (e - f_) / np.linalg.norm(e - f_); m = np.array([-n[1], n[0]]); d.polygon([tuple(e + n * 12), tuple(e - n * 16 + m * 12), tuple(e - n * 16 - m * 12)], fill=k)
    d.arc((*do(12600 - 260, 3300 - 260), *do(12600 + 260, 3300 + 260)), 0, 360, fill=ROZ, width=4)
    MIEJSCA = [('1', (8560, -640)), ('2', (9500, 1150)), ('3', U.KOLO['s'] + np.array([-1260, 860])), ('4', (9300, 3480)), ('5', U.osiowo(-1750, 420)), ('6', U.osiowo(300, 1350)), ('7', U.osiowo(1900, 2450)), ('8', U.osiowo(3260, 420)), ('9', (18500, 330)), ('10', (15300, 720)), ('11', (18900, 2480)), ('12', (21850, 2350)), ('13', (5000, 2950)), ('14', (4300, 8400)), ('15', (U.WELON_X + 900, 9100)), ('16', (600, 4200)), ('17', (16650, 10350)), ('18', (24600, 6200))]
    for n, p in MIEJSCA: r.nr(*do(*p), n, ZLOTO)
    for n, p in (('A', (10650, -520)), ('B', (10150, 420)), ('C', (12100, 2330)), ('D', U.osiowo(900, -3240)), ('E', (13050, 5200)), ('F', (11050, 900)), ('G', (8720, 760))): r.nr(*do(*p), n, ROZ)
    for n, p in (('kanał, 3080 m między ścianami', (24600, -1400)), ('doki po stronie kosmosu', (24600, -4100)), ('dach i ściana miasta, w głąb planety', (24600, 11000)), ('dawne miasto Terra Novy', (25300, 5200))): r.t(*do(*p), n, 26, TEKST, False, 'mm', 3)
    for k in range(-2, 29, 2): a = do(k * 1000, g1); d.line((a[0], a[1], a[0], a[1] + 12), fill=CICHY, width=2); r.t(a[0], a[1] + 14, f'{k} km', 20, CICHY, False, 'ma')
    for k in range(0, 11, 2): a = do(x0, k * 1000); d.line((a[0] - 10, a[1], a[0], a[1]), fill=CICHY, width=2); r.t(a[0] - 14, a[1], f'{k}', 20, CICHY, False, 'rm')
    # legenda
    y = py + ph + 62; kol = ((60, ZLOTO, [('1', 'Przystań Zero: terminal promów i liniowców, tarcza Ø 840 m na trzonie z dna'), ('2', 'Most Złudzeń: 4,3 km pasażu między ścianami ekranów'), ('3', 'Koło Fortuny: Ø 4 km, 40 gondoli-hoteli, 2600 m nad i 1400 m pod miastem'), ('4', 'Korona Zapory: 10 kasyn między morzem a przepaścią'), ('5', 'Pień palmy: 24 hotele, tramwaj, bulwar'), ('6', 'Liście: 14 wysp, ok. 900 willi')]),
        (1010, ZLOTO, [('7', 'Falochron: hotele-fale od środka, mur od gór'), ('8', 'Arka: hotel-brama 960 m na końcu osi'), ('9', 'Marina Zero: 3 pomosty, 36 jachtów po 437 m'), ('10', 'Plaża Kanałowa: żagle, Wstęga (ekran 7,3 km)'), ('11', 'Cypel: Muszla, Serpentyna, Arena'), ('12', 'Złota Mila: Poker 980 m, kasyna, hotele')]),
        (1760, ZLOTO, [('13', 'Zatoka Powitalna: kielichy 540–760 m, atole'), ('14', 'Dżungla pod ścianą, pensjonaty'), ('15', 'Welon: wodospad 7 km z dachu miasta'), ('16', 'Ogrody Wjazdowe'), ('17', 'Półki: rezydencje na ścianie'), ('18', 'Dzielnica załogi (istniejące osiedla)')]),
        (2380, ROZ, [('A', 'Targ Zero'), ('B', 'Wrak „Fortuna”'), ('C', 'Gardło Drugiego Dna'), ('D', 'tajne doki w falochronie'), ('E', 'posesje bossów (czerwone)'), ('F', 'Klatka'), ('G', 'chłodnie karteli')]))
    for x_, k, L_ in kol:
        for i, (n, t) in enumerate(L_): r.nr(x_ + 18, y + 18 + i * 42, n, k, 17); r.t(x_ + 48, y + 1 + i * 42, t, 24)
    y += 318; r.t(60, y, 'jasna linia przerywana: promy i jachty     różowa: droga przemytników     złota: oś widokowa przystań – Koło – palma – Arka', 24, CICHY)
    # 277 km od Klifu
    y += 66; r.t(60, y, 'Od Klifu do centrum: 263 km wybrzeża w odcinkach po 12,3 km', 36, TEKST, True); r.t(60, y + 48, 'Ten sam zestaw brył, inny porządek. Tam, gdzie ściana się kładzie, taras ma 18 km i kończy się nad planetą: tam jest Otwarte Morze. Rysunek w poprzek rozciągnięty 2,5 ×.', 24, CICHY); y += 128
    n = len(U.CIAG); ks = (W - 120) / (n * U.ODCINEK + 14000); h_ = 440; sg = h_ / 19000.; xx = np.arange(int((W - 120))) / ks; gg = np.arange(h_) / sg - 700; X, G = np.meshgrid(xx, gg); f = P.zgiecie(S0 + U.KLIF_X + xx); kon = 11200 + 7200 * (1 - np.clip(f * 1.6, 0, 1)); C = np.zeros((*X.shape, 3))
    for i, q in enumerate(U.CIAG): m = (xx >= i * U.ODCINEK) & (xx < (i + 1) * U.ODCINEK); L, sz, la = U.odcinek(q, X[:, m] - i * U.ODCINEK, G[:, m], i); s_ = np.clip(sz / 1900 * 11, 0, 11); C[:, m] = barwy(X[:, m] * .22, G[:, m] * .22, L, 0, sz, s_, la, 170); mm = (L > 500) & (sz <= 0) & (la < .5); C[:, m] = np.where(mm[..., None], 90 + 40 * U.szum(X[:, m] / 260, G[:, m] / 260)[..., None] * np.array([1, .92, .8]), C[:, m])
    m = xx >= n * U.ODCINEK; C[:, m] = barwy(X[:, m] * .22, G[:, m] * .22, U.lad(X[:, m] - n * U.ODCINEK, G[:, m]), 0, U.zapad(X[:, m] - n * U.ODCINEK, G[:, m]), U.stopien(X[:, m] - n * U.ODCINEK, G[:, m]), G[:, m] > 8000, 60); C = np.where((G < 0)[..., None], (150, 138, 116), C); C = np.where((G > kon[None])[..., None], (54, 48, 44), C); im.paste(Image.fromarray(np.clip(C, 0, 255).astype('u1')), (60, y))
    for i, q in enumerate(U.CIAG):
        a = 60 + i * U.ODCINEK * ks; d.line((a, y, a, y + h_), fill=TLO, width=3); t = U.RODZAJE[q].split(); [r.t(a + U.ODCINEK * ks / 2, y + h_ + 8 + j * 25, w, 21, ROZ if q == 'Z' else CYJAN if q == 'O' else TEKST, False, 'ma') for j, w in enumerate(t)]
    r.t(64, y - 32, 'KLIF', 24, ZLOTO, True); r.t(60 + n * U.ODCINEK * ks + 4, y - 32, 'CENTRUM', 24, ZLOTO, True); r.t(60 + 10.5 * U.ODCINEK * ks, y - 32, 'Korona 12', 24, ZLOTO, True, 'ma'); r.t(60 + 4 * U.ODCINEK * ks, y - 32, 'niżej już planeta', 22, CYJAN, False, 'ma'); a = 60 + n * U.ODCINEK * ks; r.t(a + 70, y + h_ + 8, 'palma', 21, TEKST, False, 'ma')
    im = im.crop((0, 0, W, min(HH, y + h_ + 78))); im.save(KAT / 'plan.png'); print('plan', im.size)


def przekroj():
    W, HH = 3000, 3320; im = Image.new('RGB', (W, HH), TLO); r = Rys(im); d = r.d; r.t(60, 34, 'Przekrój w poprzek ringu, x = 10,3 km', 58, TEKST, True); r.t(60, 108, 'Skala jednakowa w pionie i w poziomie. Koło, most i palma rzutowane na płaszczyznę przekroju. Widok w kierunku lotu, planeta po prawej.', 28, CICHY)
    f = float(P.zgiecie(np.array([S0 + 10300]))[0]); XC = 10300.0
    glowny = im
    def rys(px_, py_, sk, y0, y1, z0, z1, opis):
        im = Image.new('RGB', (int((y1 - y0) * sk), int((z1 - z0) * sk)), (9, 12, 20)); r = Rys(im); d = r.d; ox = oy = 0; do = lambda y, z: ((y1 - y) * sk, (z1 - z) * sk); X = lambda q: [do(*p) for p in q]; g2 = lambda g, h: (-2160 - g, -419 + h)
        g = np.arange(0, 11140, 10.0); h = U.wysokosc(np.full_like(g, XC), g); pk = P.poklad(np.full_like(g, f), g); gr = np.maximum(h, pk); t = np.linspace(0, 18432, 400); gg, hh = P.przekroj(np.full_like(t, f), t)
        gr = np.where(U.zapad(np.full_like(g, XC), g) > 0, h, gr); gz = np.arange(-620, 0, 10.0); zp = [g2(a, b) for a, b in zip(gz, U.wysokosc(np.full_like(gz, XC), gz))]; wn = zp + [g2(a, b) for a, b in zip(g, gr)]; sc = [g2(a, b) for a, b in zip(gg, hh) if b > gr[-1] + 60]
        d.polygon(X([(-10671, 7843), (-10671, 8687), (-22100, 8687), (-22100, -4600), (-20500, -5540), (-5000, -5540), (-3100, -4350), (7020, -4350), (8230, -3900), (10400, -3900), (11800, -2540), (11800, -1360), (11200, -1090), (1950, -842), (1540, -790), (1540, -2110), (1180, -2700), (-1180, -2700), (-1540, -2594)] + wn + sc + [(-13360, 7843)]), fill=(44, 50, 62))
        m = U.lad(np.full_like(g, XC), g) <= 0; m &= U.zapad(np.full_like(g, XC), g) < 0                      # woda i wzgórza
        for a in np.split(np.nonzero(m)[0], np.nonzero(np.diff(np.nonzero(m)[0]) > 1)[0] + 1):
            if len(a) > 2: d.polygon(X([g2(g[a[0]], U.H_WODY), g2(g[a[-1]], U.H_WODY), g2(g[a[-1]] - 40, -46), g2(g[a[0]] + 40, -46)]), fill=(48, 178, 190))
        a = h > pk + 40; a &= g > 7000; d.polygon(X([g2(p, q) for p, q in zip(g[a], h[a])] + [g2(p, q) for p, q in zip(g[a][::-1], pk[a][::-1])]), fill=(52, 92, 48)); r.linia(X(wn), (214, 200, 168), 3); r.linia(X(sc), (150, 140, 120), 5); r.linia(X([(-13360, 7843), (-10671, 7843), (-10671, 8687), (-22100, 8687)]), (214, 200, 168), 5)
        # Drugie Dno pod laguną i tunel toru
        dz = [(-4460, -2594), (-4460, -1900), (-6500, -1900), (-6860, -2200), (-6860, -2594)]; d.polygon(X(dz), fill=(92, 30, 58)); r.linia(X(dz), ROZ, 3); r.linia(X([(-3510, -2594), (-3510, -1930), (-4460, -1930)]), ROZ, 3, 9)
        for y_ in np.arange(-6650, -4600, 420): d.rectangle((*do(y_ + 120, -2300), *do(y_ - 120, -2590)), fill=(150, 70, 40))
        d.polygon(X([(2900, -2900), (2900, -4050), (-2900, -4050), (-2900, -2900)]), fill=(26, 32, 42), outline=CYJAN); [d.ellipse((*do(y_ + 90, -3510), *do(y_ - 90, -3690)), fill=CYJAN) for y_ in (-1550, 1550)]
        d.polygon(X([g2(-620, U.H_DNA), g2(-620, U.H_DNA + 34), g2(1300, U.H_DNA + 34), g2(1300, U.H_DNA)]), fill=(20, 60, 70))
        for k in range(1, 11):                                                                                      # domy na stopniach
            q = 1 - (k + .5) / 11 * .5; gk = -620 + 3850 * math.sqrt(max(0, q * q - (400 / 3300) ** 2)); c = (214, 180, 120) if k < 3 else (120, 96, 72) if k < 7 else (120, 50, 40)
            for j in range(-3, 4): hb = 60 + 60 * ((j * 37 + k * 17) % 7) / 7; a, b = do(*g2(gk + j * 20 - 9, U.h_stopnia(k) + hb)), do(*g2(gk + j * 20 + 9, U.h_stopnia(k))); d.rectangle((*sorted((a[0], b[0])), 0, 0)[:0] or (min(a[0], b[0]), a[1], max(a[0], b[0]), b[1]), fill=c)
            e = do(*g2(gk - 92, U.h_stopnia(k))); d.line((e[0] - 4, e[1], e[0] + 4, e[1]), fill=ZLOTO if k < 4 else ROZ, width=6)
        k = U.KOLO; fi = np.linspace(0, 2 * math.pi, 240); R = [(-2160 - (k['s'][1] + k['r'] * np.cos(a) * U.V[1]), -419 + k['h'] + k['r'] * np.sin(a)) for a in fi]; r.linia(X(R), TLO, max(4, int(300 * sk))); r.linia(X(R), (236, 226, 204), max(3, int(220 * sk))); dol = [p for p in R if p[1] < -419]; r.linia(X(sorted(dol, key=lambda p: p[0])), (150, 66, 44), max(3, int(220 * sk)))
        for a in np.linspace(0, 2 * math.pi, 41)[:-1]: p = do(-2160 - (k['s'][1] + 1742 * math.cos(a) * U.V[1]), -419 + k['h'] + 1742 * math.sin(a) - 30); q = max(2, 62 * sk); d.ellipse((p[0] - q, p[1] - q * .8, p[0] + q, p[1] + q * .8), fill=ZLOTO)
        a, b = U.osiowo(-2260, 0, k['s'])[1], U.osiowo(2050, 0, k['s'])[1]; d.polygon(X([g2(a, 20), g2(b, 20), g2(b, 152), g2(a, 152)]), fill=(70, 150, 170)); gp = U.PRZYSTAN[1]; d.polygon(X([g2(gp - 420, 34), g2(gp + 420, 34), g2(gp + 330, -60), g2(gp + 96, -430), g2(gp + 78, -1250), g2(gp + 190, -2010), g2(gp + 300, U.H_DNA), g2(gp - 300, U.H_DNA), g2(gp - 190, -2010), g2(gp - 78, -1250), g2(gp - 96, -430), g2(gp - 330, -60)]), fill=(226, 216, 194)); d.polygon(X([g2(gp - 170, 82), g2(gp + 170, 82), g2(gp + 100, 194), g2(gp, 330), g2(gp - 100, 194)]), fill=ZLOTO)
        ga = U.osiowo(2930, 0)[1]; tt = np.linspace(-1, 1, 40); r.linia(X([g2(ga + 430 * U.V[1] * np.sign(q) * abs(q) ** .72, 14 + 960 * (1 - abs(q) ** 2.3)) for q in tt]), (240, 232, 214), max(3, int(110 * sk))); r.linia(X([g2(U.PALMA[1] - 2000, 26), g2(U.PALMA[1] + 1900, 26)]), (250, 244, 226), 4)
        for q in range(9): u = -2700 + q * 230; gq = U.osiowo(u, 0)[1]; a, b = do(*g2(gq - 24, 260 - q * 14)), do(*g2(gq + 24, 14)); d.rectangle((min(a[0], b[0]), a[1], max(a[0], b[0]), b[1]), fill=(236, 226, 204))
        r.linia(X([(-10620, 7900), (-10640, 5000), (-10700, 1100)]), (206, 236, 246), max(4, int(160 * sk)))
        d.rectangle((*do(297, 188), *do(-297, -188)), fill=CYJAN); opis(do, g2, r); d.rectangle((0, 0, im.width - 1, im.height - 1), outline=(70, 78, 92), width=2); glowny.paste(im, (int(px_), int(py_)))
    def lab(r, p, q, txt, k=TEKST, kot='lm', r_=25): r.linia([p, q], k, 2); r.d.ellipse((p[0] - 5, p[1] - 5, p[0] + 5, p[1] + 5), fill=k); r.t(q[0] + (8 if kot[0] == 'l' else -8 if kot[0] == 'r' else 0), q[1], txt, r_, k, False, kot, 3)
    def opis1(do, g2, r):
        L = lambda y, z, dy, dz, t, k=TEKST, kot='lm': lab(r, do(y, z), do(y + dy, z + dz), t, k, kot)
        L(0, 190, 1200, 2600, 'Atlas, 1,7 km', CYJAN, 'rm'); L(-3560, 2300, 1300, 1500, 'Koło Fortuny Ø 4 km', ZLOTO, 'rm'); L(-6900, -390, 1700, 4200, 'laguna i palma', CYJAN, 'rm'); L(*g2(U.osiowo(2930, 0)[1], 960), 900, 3500, 'Arka 960 m', ZLOTO, 'rm'); L(-10640, 5600, 1300, 900, 'Welon, wodospad 7 km', TEKST, 'rm'); L(*g2(9600, 480), -4800, 1100, 'dżungla u stóp ściany'); L(-13360, 4300, -3300, 900, 'ściana miasta: rezydencje na półkach'); L(-14500, 8600, -500, -900, 'dach z Koroną 13'); L(-5800, -2300, -5000, -2300, 'Drugie Dno: port pod palmą', ROZ); L(1550, -3600, 1800, -1500, 'pasy toru do Klifu', CYJAN, 'rm'); L(7000, -900, 0, 1800, 'doki', CICHY, 'mb'); L(-3000, -2560, 3600, -2650, 'Zapadlisko', ROZ, 'rm')
        a, b = do(9000, -5700), do(4000, -5700); r.linia([a, b], TEKST, 4); r.t((a[0] + b[0]) / 2, a[1] + 6, '5 km', 24, TEKST, False, 'ma')
    def opis2(do, g2, r):
        L = lambda y, z, dy, dz, t, k=TEKST, kot='lm': lab(r, do(y, z), do(y + dy, z + dz), t, k, kot); gp = U.PRZYSTAN[1]
        def P_(g, h, yk, zk, t, k=TEKST, kot='lm'): lab(r, do(*g2(g, h)), do(yk, zk), t, k, kot)
        P_(gp, 330, 500, 1250, 'Przystań Zero: tu pasażer schodzi z promu', ZLOTO, 'mb'); P_(500, 150, -900, 820, 'Most Złudzeń', CYJAN, 'mb'); P_(2350, 1700, -5300, 1720, 'gondole-hotele, najwyżej 2600 m nad miastem', ZLOTO); P_(3260, 90, -6400, 1330, 'kasyna na koronie zapory: przodem do morza, tyłem do przepaści', ZLOTO)
        P_(5200, 14, -8600, 760, 'laguna, 14 m nad płytą miasta', CYJAN); P_(2930, -250, -6000, -760, 'Złoty Sierp: kamienice, kluby i cichy hazard, do 400 m w dół', ZLOTO); P_(2420, -1000, -6000, -1090, 'środek: czynszówki, warsztaty, targ na linach, 400–1200 m'); P_(1900, -1750, -6000, -1420, 'dół: slumsy, chłodnie karteli, Klatka, 1200–2000 m', ROZ)
        P_(3900, -1800, -7300, -2100, 'Drugie Dno: brama 1500 × 660 m, Atlas wpływa', ROZ); P_(1400, -1330, -3560, -1130, 'gondole towarowe: przemyt jedzie na górę', ROZ, 'mb'); P_(300, U.H_DNA + 34, -300, -2050, 'Targ Zero i wrak „Fortuna”', ROZ, 'rm'); lab(r, do(-1550, -3600), do(-4300, -3600), 'pas boczny toru: droga kartelu pod Klif', CYJAN, 'lm'); lab(r, do(100, -188), do(700, -900), 'Atlas', CYJAN, 'rm'); r.t(*do(-1700, -3050), 'tunel toru szybkiego ruchu', 23, CICHY)
        a, b = do(1350, -4120), do(350, -4120); r.linia([a, b], TEKST, 4); r.t((a[0] + b[0]) / 2, a[1] + 6, '1 km', 24, TEKST, False, 'ma')
    rys(60, 170, 2880 / 34600, -22500, 12100, -6300, 9300, opis1); y = 170 + int(15600 * 2880 / 34600) + 70; r.t(60, y - 50, 'Zbliżenie: co jest pod plażą', 38, TEKST, True); rys(60, y + 10, 2880 / 13200, -11300, 1900, -4300, -4300 + (HH - y - 40) / (2880 / 13200), opis2); im.save(KAT / 'przekroj.png'); print('przekrój', im.size)


if __name__ == '__main__':
    KAT.mkdir(parents=True, exist_ok=True); plan(); przekroj()
