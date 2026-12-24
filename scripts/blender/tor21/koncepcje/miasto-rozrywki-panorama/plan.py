# RYSUNKI PROJEKTU: plan z góry w skali (z tych samych rastrów co bryła) i trzy przekroje w poprzek. Zwykły Python, numpy + PIL:
#   python scripts/blender/tor21/koncepcje/miasto-rozrywki-panorama/plan.py
# Wynik: .tmp/miasto-rozrywki/panorama/{plan.png, przekroj.png}
import json
import math
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, str(Path(__file__).parent))
import uklad as U

REPO = next(p for p in Path(__file__).resolve().parents if (p / '.git').exists()); WY = REPO / '.tmp/miasto-rozrywki/panorama'; DANE = REPO / '.tmp/blender/tor21/baza/miejsca/centrum'
TLO, PAPIER, ATR, SZARY, AKC = (14, 20, 28), (236, 232, 222), (30, 38, 48), (120, 130, 140), (232, 104, 62)


def cz(r, gruba=False): return ImageFont.truetype('C:/Windows/Fonts/' + ('segoeuib.ttf' if gruba else 'segoeui.ttf'), r)


def napis(d, p, t, f, kol=PAPIER, tlo=None, kotw='lm', zapas=7):
    if tlo is not None: b = d.textbbox(p, t, font=f, anchor=kotw); d.rounded_rectangle((b[0] - zapas, b[1] - zapas + 1, b[2] + zapas, b[3] + zapas - 1), 6, fill=tlo)
    d.text(p, t, font=f, fill=kol, anchor=kotw)


def numer(d, p, n, r=20, kol=AKC):
    d.ellipse((p[0] - r, p[1] - r, p[0] + r, p[1] + r), fill=kol, outline=(255, 255, 255), width=3); d.text((p[0], p[1] - 1), str(n), font=cz(int(r * 1.15), True), fill=(255, 255, 255), anchor='mm')


# ═══ Plan ═══
def plan():
    m = np.load(WY / 'mapa/mapa.npz'); w = np.asarray(Image.open(WY / 'mapa/woda.png')).copy(); k = m['kod']; c = (np.clip(m['kol'].astype(float) / 255, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8); w[k > 0] = c[k > 0]
    ny, nx = k.shape; X, T = np.meshgrid(U.X0 + (np.arange(nx) + .5) * U.D, (np.arange(ny) + .5) * U.D); g = m['grzbiet'][None]
    loze = (X > U.LOZE[0]) & (X < U.LOZE[1]) & (T > 8450) & (T < 12600); w[loze] = np.where((((T[loze] - 8450) / 230) % 1 < .32)[:, None], (238, 230, 214), np.where((U.szum(X[loze] / 120, T[loze] / 160, 3) > .62)[:, None], (96, 190, 196), np.where((U.szum(X[loze] / 90, T[loze] / 160, 4) > .45)[:, None], (104, 138, 74), (200, 186, 160))))
    kon = np.where((X > U.LOZE[0]) & (X < 14000), 12600, g + 430 + 500 * U.gl(15000, 18000, X) * (1 - U.gl(26500, 30500, X))); stare = (T > kon) & (T > g); zi = U.szum(X / 60, T / 60, 7) * .5 + U.szum(X / 300, T / 260, 9) * .5; w[stare] = (np.array([70, 64, 60]) + (zi[stare][:, None] - .5) * 46).clip(0, 255).astype(np.uint8)
    noc = stare & (X < 15200) & (T > 12600); w[noc] = (w[noc] * .55 + np.array([26, 10, 40])).astype(np.uint8); prz = (T < U.T_PROMENADY); w[prz] = (150, 132, 100)
    W, M_ = 3000, 62; S0, S1 = -12000.0, 61700.0; sk = (W - 2 * M_) / (S1 - S0); hp = int(U.SZER * sk); H = 2240; im = Image.new('RGB', (W, H), TLO); d = ImageDraw.Draw(im)
    napis(d, (M_, 58), 'Miasto rozrywki „Wielka Fala”', cz(58, True)); napis(d, (M_, 118), 'Plan rozwinięty: taras pokazany na płasko, razem z łukiem i ścianą. Skala 1 : 1 w obu osiach, 1 px = 26 m. Lot w prawo, planeta u góry, kanał u dołu.', cz(27), (190, 198, 206))
    y0 = 178 + hp; px = lambda x, t: (M_ + (x - S0) * sk, y0 - t * sk)
    im.paste(Image.fromarray(w[::-1]).resize((W - 2 * M_, hp), Image.LANCZOS), (M_, y0 - hp))
    kan = int(3080 * sk); d.rectangle((M_, y0, W - M_, y0 + int(620 * sk)), fill=(196, 178, 142)); d.rectangle((M_, y0 + int(620 * sk), W - M_, y0 + int(620 * sk) + kan), fill=(44, 50, 60)); d.rectangle((M_, y0 + int(620 * sk) + kan, W - M_, y0 + int(620 * sk) + kan + 150), fill=(122, 104, 72))
    yk = y0 + int(620 * sk) + kan / 2; d.line((M_, yk, W - M_, yk), fill=(120, 210, 220), width=2); napis(d, (px(-11500, 0)[0], y0 + int(620 * sk) + kan + 74), 'Strona kosmosu: doki (te same bryły, gościnne malowanie i nabrzeża liniowców)', cz(24), (30, 26, 20))
    for t, op in ((U.ZALOM, 'początek łuku, t = 8800 m'), (U.ZALOM + U.LUK, 'początek ściany, t = 12 570 m')):
        for x in np.arange(S0, S1, 900): d.line((*px(x, t), *px(x + 450, t)), fill=(255, 255, 255), width=1)
        napis(d, (px(61200, t)[0], px(0, t)[1] - 17), op, cz(20), (255, 255, 255), kotw='rm')
    # obrysy budowli
    for x, t, r in U.ZETONY: a, b = px(x, t); q = r * .8 * sk; d.ellipse((a - q, b - q, a + q, b + q), fill=(244, 236, 220), outline=AKC, width=2)
    p = U.wstega(400); d.line([px(*q[:2]) for q in np.concatenate([p, p[:1]])], fill=(120, 240, 250), width=4)
    Z = U.ZNAKI; bud = lambda x, t, a, b, kat=0, kol=(250, 240, 226): d.polygon([px(*q) for q in U.elipsa(x, t, a, b, kat)], fill=kol, outline=(60, 50, 40))
    bud(*Z['wachlarz'][:2], 480, 330, math.radians(58)); bud(*Z['opera'][:2], 560, 330, 0, (240, 190, 186)); bud(Z['terminal'][0], Z['terminal'][1] - 60, 1050, 230); bud(*Z['wulkan'][:2], 1000, 860, 0, (222, 196, 150)); bud(*Z['wulkan'][:2], 210, 180, 0, (70, 200, 205)); bud(*Z['latarnia'][:2], 170, 170, 0, AKC); bud(Z['trybuny'][0], Z['trybuny'][1] - 260, 1500, 190); bud(*Z['marina'][:2], 210, 210)
    x, t = Z['kolo'][:2]; a, b = px(x, t); d.line((a, b - 760 * sk, a, b + 760 * sk), fill=(255, 255, 255), width=8); d.line((a, b - 760 * sk, a, b + 760 * sk), fill=AKC, width=3); x, t = Z['ksiezyc'][:2]; a, b = px(x, t); d.line((a, b - 600 * sk, a, b + 600 * sk), fill=(255, 250, 236), width=11)
    for i in range(4):
        q = Z['terminal'][0] - 750 + 500 * i; d.line((*px(q, 900), *px(q, 1780)), fill=(250, 240, 226), width=2)
    rng = np.random.default_rng(3)                                       # hotele z zestawu: pierzeja za wodą, sierp, grzywa piany
    for x in np.arange(-10600, 13200, 640): a, b = px(x, float(U.grzbiet(x)) + 330); r = rng.uniform(4, 8); d.ellipse((a - r * 1.5, b - r, a + r * 1.5, b + r), fill=(250, 244, 232))
    for x in np.arange(14700, 31200, 610): a, b = px(x, min(U.SZER - 200, float(U.grzbiet(x)) + 420)); r = rng.uniform(4, 8); d.ellipse((a - r * 1.4, b - r, a + r * 1.4, b + r), fill=(250, 244, 232))
    for p, _ in U.sierp():
        for q in p[4:-4:5]: a, b = px(*q); d.ellipse((a - 4, b - 4, a + 4, b + 4), fill=(255, 250, 240))
    for t0, x0, x1 in ((13350, -9300, 12600), (14650, -8200, 11800), (15350, -5200, 9900), (17250, -9000, 12300)):
        x = np.arange(x0, x1, 200.0); d.line([px(a, b) for a, b in zip(x, t0 + 150 * np.sin(x / 1900 + t0))], fill=(232, 70, 190), width=4)
    for x0 in (10050, 10420, 10680): d.line((*px(x0, 18000), *px(x0, 8600)), fill=(220, 236, 244), width=3)
    a, b = px(7250, 0)[0], px(9150, 0)[0]; d.rectangle((a, y0 + int(420 * sk), b, y0 + int(700 * sk)), fill=(150, 30, 160), outline=(255, 120, 230), width=3)
    # szlaki promów i jachtów
    def szlak(P, kol, w_=3):
        P = np.array(P, float); s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))]); u = np.arange(0, s[-1], 260); q = np.stack([np.interp(u, s, P[:, i]) for i in (0, 1)], 1)
        for i in range(0, len(q) - 1, 2): d.line((*px(*q[i]), *px(*q[i + 1])), fill=kol, width=w_)
    szlak([(4200, -1700), (6000, 300), (8000, 2600), (11000, 2500), (12700, 1900), (15500, 2900), (18800, 3000), (20300, 1300), (22200, 1300), (25000, 4300), (29000, 2600), (33500, 1300), (44000, 1500), (61500, 1500)], (255, 226, 120)); szlak([(32300, 4700), (28500, 6200), (26300, 8200), (25900, 12200), (22100, 14950)], (255, 255, 255)); szlak([(33800, 3900), (35200, 6600), (37000, 9000)], (255, 255, 255))
    # numery
    pkt = [('wachlarz', 1), ('opera', 3), ('terminal', 4), ('kolo', 5), ('ksiezyc', 6), ('wulkan', 9), ('latarnia', 10), ('marina', 11), ('trybuny', 13)]
    for n, i in pkt: a, b = px(*Z[n][:2]); numer(d, (a, b - (0 if n not in ('kolo', 'ksiezyc') else 30)), i)
    for (x, t), i in (((5250, 3500), 2), ((21000, 10300), 7), ((22600, 16350), 8), ((38600, 9800), 14), ((41700, 9300), 12), ((52000, 17900), 15), ((-4000, 10500), 16), ((-4000, 7300), 17), ((-2600, 15900), 18), ((10400, 14200), 19), ((8200, -420), 20), ((45500, 1000), 21)): numer(d, px(x, t), i)
    # podziałka i odcinki lotu
    yy = y0 + int(620 * sk) + kan + 172
    for x in range(-10000, 61000, 5000):
        a = px(x, 0)[0]; d.line((a, yy, a, yy + 14), fill=PAPIER, width=3); napis(d, (a, yy + 32), f'{x // 1000} km' if x else 'Korona 13', cz(23), PAPIER, kotw='mm'); d.line((a, y0 + int(620 * sk), a, y0 + int(620 * sk) + 12), fill=(120, 130, 140), width=2)
    d.line((px(-12000, 0)[0], yy, px(61700, 0)[0], yy), fill=PAPIER, width=3); a, b = px(0, 0)[0], yy + 76
    for x0, x1, t, kol in ((-12000, 0, 'rampa z tunelu', (90, 100, 112)), (0, 14000, 'I. Zatoka Kasyn: 28 s', (170, 74, 50)), (14000, 31000, 'II. Wielka Fala: 34 s', (20, 122, 140)), (31000, 44500, 'III. Morze regat: 27 s', (44, 92, 160)), (44500, 61700, 'IV. Morze Otwarte (odcinki powtarzalne)', (70, 84, 110))): d.rectangle((px(x0, 0)[0] + 2, b, px(x1, 0)[0] - 2, b + 42), fill=kol); napis(d, ((px(x0, 0)[0] + px(x1, 0)[0]) / 2, b + 20), t, cz(23, True), (255, 255, 255), kotw='mm')
    napis(d, (px(-12000, 0)[0] + 10, b + 62), 'Czas przelotu przy 500 m/s. Gracz przejmuje stery na km 0.', cz(23), (190, 198, 206))
    # legenda
    L = ['Kasyno „Wachlarz”, 1434 m', 'Wyspy-żetony: cztery kasyna', 'Opera „Perła”, muszla 790 m', 'Terminal promów „Żagle”, 2,1 km', 'Koło „Oko Fali”, ø 1,52 km', 'Hotel „Półksiężyc”, 1080 m', 'Palma na fali: 17 liści, 9 × 13 km', 'Grzywa piany: hotele na brzegu fali', 'Aquapark „Wulkan”, 1080 m', 'Latarnia, 1740 m', 'Marina „Rozgwiazda”, ø 3 km',
         'Wstęga: tor regat, 42 km', 'Trybuny Wstęgi, 3 km', '„Naszyjnik”: prywatne wyspy kartelu', 'Krawędź: morze kończy się nad Ziemią', 'Loże: amfiteatr hoteli, 26,7 km', 'Ogrody Kasyn i pierzeja za wodą', 'Pod Grzywą: dzielnica wiecznej nocy', 'Welon: wodospad 8 km', 'Dolne Nabrzeże: wejście do półświatka', 'Przylądek (odcinek powtarzalny)']
    yl = b + 118; kolumna = (W - 2 * M_) / 4
    for i, t in enumerate(L): x, y = M_ + (i // 6) * kolumna, yl + (i % 6) * 50; numer(d, (x + 20, y), i + 1, 19); napis(d, (x + 52, y), t, cz(27))
    x = M_ + 3 * kolumna; y = yl + 3 * 50
    for kol, t in (((255, 226, 120), 'szlak promów'), ((255, 255, 255), 'szlak jachtów'), ((232, 70, 190), 'wstęgi ekranów')): d.line((x + 2, y, x + 42, y), fill=kol, width=5); napis(d, (x + 52, y), t, cz(25), (210, 216, 222)); y += 42
    # pas przeglądowy 277 km
    y = 1860; napis(d, (M_, y - 40), 'Całe miasto między czołem „Klif” a centrum: 277 km. Kształt tarasu dany przez ring, w nawiasach liczba powtarzalnych odcinków po 6,1 km', cz(27, True)); km0, km1 = 1623.3, 1961.8; q = lambda km: M_ + (km - km0) / (km1 - km0) * (W - 2 * M_); h = 150
    n = 1400; kk = np.linspace(km0, km1, n); s = kk * 1000; Zs = 146162.90145; odc = np.rint(s / Zs); xx = np.abs(s - odc * Zs); par = {11: (12511, 36980), 12: (10896, 35154), 13: (9281, 33328)}; f = np.array([1 - float(U.gl(par[int(o)][0], par[int(o)][0] + par[int(o)][1], v)) for o, v in zip(odc, xx)]); wys = f * h * .92 + 14; pod = y + h + 34
    d.polygon([(q(km0), pod)] + [(q(a), pod - v) for a, v in zip(kk, wys)] + [(q(km1), pod)], fill=(28, 122, 142)); d.line([(q(a), pod - v) for a, v in zip(kk, wys)], fill=(236, 244, 244), width=6)
    for a, c_, t in ((1623.3, 1657.3, 'A. Zatoka Klifu (5)'), (1657.3, 1708, 'B. Morze Zachodnie (8)'), (1708, 1800, 'C. Zielona Fala, Korona 12 (15)'), (1800, 1857.5, 'D. Morze Wschodnie (9)'), (1857.5, 1886.3, 'E. Podejście (4)'), (1886.3, 1961.8, 'F. Wielka Fala, centrum (plan wyżej)')): d.line((q(c_), pod - h - 12, q(c_), pod + 46), fill=(190, 198, 206), width=2); napis(d, ((q(a) + q(c_)) / 2, pod + 25), t, cz(23, True), PAPIER, kotw='mm')
    for a, t in ((1623.3, 'Klif'), (1753.95, 'Korona 12'), (1900.1, 'Korona 13')): napis(d, (q(a) + (8 if a < 1630 else 0), pod - h - 28), t, cz(24, True), AKC, kotw='lm' if a < 1630 else 'mm')
    for a in range(1640, 1962, 20): d.line((q(a), pod, q(a), pod + 7), fill=PAPIER, width=2); napis(d, (q(a), pod + 62), f'{a} km', cz(19), SZARY, kotw='mm')
    im.save(WY / 'plan.png'); print('plan', im.size)


# ═══ Przekroje ═══
def kadlub(x0):
    o = json.loads((DANE / 'opis.json').read_text(encoding='utf-8')); b = np.memmap(DANE / 'dane.bin', np.uint8, 'r'); a = o['siatki']['Kadlub']; t = lambda q, typ: np.frombuffer(b[q['od']:q['od'] + 4 * q['ile']].tobytes(), typ)
    Pp = t(a['poz'], '<f4').reshape(-1, 3).astype(float); I = t(a['idx'], '<u4').reshape(-1, 3); q = Pp[I]; q = q[(q[:, :, 0].min(1) < x0) & (q[:, :, 0].max(1) > x0)]; w = []
    for t_ in q:
        r = []
        for i in range(3):
            A, B = t_[i], t_[(i + 1) % 3]; da, db = A[0] - x0, B[0] - x0
            if da * db < 0: u = da / (da - db); C = A + (B - A) * u; r.append((C[1] + x0 ** 2 / 12050000, C[2]))
        if len(r) == 2: w.append(r)
    return w


def przekroj():
    W = 3000; sk = .0755; PAN = ((8900, 0), (7600, 0), (2600, 0)); wysok = [int((a + 5900) * sk) + 70 for a, _ in PAN]; gora = [150, 150 + wysok[0], 150 + wysok[0] + wysok[1]]; im = Image.new('RGB', (W, 150 + sum(wysok) + 20), (240, 237, 229)); d = ImageDraw.Draw(im); napis(d, (60, 56), 'Przekroje przez taras i kadłub', cz(54, True), ATR); napis(d, (60, 112), 'Planeta po lewej, kosmos po prawej, widok w kierunku lotu. Ta sama skala w obu osiach, podziałka co 1 km. Kadłub i taras z danych gry.', cz(27), (80, 88, 98))
    xk = 1980
    for nr, (x0, tyt) in enumerate(((3900., 'A. Zatoka Kasyn, km 3,9'), (21000., 'B. Palma na fali, km 21'), (45500., 'C. Morze Otwarte, km 45,5'))):
        oy = gora[nr] + 50 + PAN[nr][0] * sk; px = lambda y, z: (xk + y * sk, oy - z * sk); f = float(U.zgiecie(x0)); napis(d, (60, gora[nr] + 40), tyt, cz(38, True), ATR); d.line((60, gora[nr] + wysok[nr] - 4, W - 60, gora[nr] + wysok[nr] - 4), fill=(200, 196, 186), width=2)
        def F(t, h=0.):
            t, h = np.broadcast_arrays(np.asarray(t, float), np.asarray(h, float)); k = max(f, 1e-6) * np.pi / 2 / U.LUK; m = np.maximum(t - U.ZALOM, 0); dl = np.minimum(m, U.LUK); c, s = np.cos(dl * k), np.sin(dl * k); g = np.where(m > 0, U.ZALOM + s / k + (m - dl) * c - h * s, t); z = np.where(m > 0, (1 - c) / k + (m - dl) * s, 0) + h * c; return [px(-U.BRZEG - a, U.POZIOM + b) for a, b in zip(np.atleast_1d(g), np.atleast_1d(z))]
        for a, b in kadlub(x0): d.line((*px(*a), *px(*b)), fill=(92, 100, 112), width=3)
        d.rectangle((*px(-19500, -1000), *px(-3300, -2350)), fill=(226, 218, 230)); d.rectangle((*px(-19500, -2430), *px(-6200, -3950)), fill=(214, 212, 222))
        t = np.linspace(0, U.SZER, 300); d.line(F(t), fill=(70, 60, 50), width=6)
        b0, g0 = float(U.brzeg(x0)), min(U.SZER, float(U.grzbiet(x0))); tw = np.linspace(b0, g0, 200); d.polygon(F(tw, 26) + F(tw[::-1], -230), fill=(40, 150, 172)); d.line(F(tw, 30), fill=(150, 226, 226), width=4); d.line(F(tw, -230), fill=(24, 88, 110), width=4)
        d.line(F(np.linspace(330, b0, 20), 26), fill=(226, 196, 132), width=9)
        if f > .43:
            g, z = F([U.SZER])[0]; ok = 3030 * ((f - .43) / .57) ** 2; k = f * np.pi / 2 / U.LUK; ys = -U.BRZEG - U.ZALOM - math.sin(f * np.pi / 2) / k - (U.SZER - 12570) * math.cos(f * np.pi / 2); zs = U.POZIOM + (1 - math.cos(f * np.pi / 2)) / k + (U.SZER - 12570) * math.sin(f * np.pi / 2); da = 844 * (.14 + .86 * f); d.polygon([px(ys, zs), px(ys - 190 + .95 * ok, zs + da * .35), px(ys - 190 + .95 * ok, zs + da), px(-21900, zs + da), px(-21900, zs + da - 260), px(ys - 500, zs + da - 300)], fill=(206, 176, 120), outline=(90, 80, 60)); ok_y, ok_z = ys - 190 + .95 * ok, zs + da
        else: ok_y = None
        def bryla(t_, sz, h, kol=(236, 228, 214)): q = F([t_ - sz, t_ + sz], 20); r = F([t_ + sz * .6, t_ - sz * .6], h); d.polygon(q + r, fill=kol, outline=(70, 60, 50))
        # okręt i kamera
        d.ellipse((*px(-297, 180), *px(297, -190)), fill=(60, 70, 84)); napis(d, (px(0, 0)[0], px(0, -520)[1]), 'Atlas w kanale', cz(20), ATR, kotw='mm')
        for y in (-1550, 0, 1550): a, b = px(y, -3600); d.rounded_rectangle((a - 20, b - 9, a + 20, b + 9), 5, fill=AKC)
        cz_op = cz(22); op = []
        if nr == 0:
            for i in range(18):
                R_ = 2 * U.LUK / np.pi; z = R_ * i / 18; z2 = R_ * (i + 1) / 18; g = 8800 + R_ * math.sin(math.acos(1 - z / R_)); d.rectangle((*px(-U.BRZEG - g - 20, U.POZIOM + z2), *px(-U.BRZEG - g + 250, U.POZIOM + z)), fill=(240, 232, 216), outline=(96, 86, 70))
            bryla(2350, 300, 330, (246, 214, 150)); bryla(6550, 120, 680); bryla(7450, 160, 380); d.line([(px(ok_y + 60, 0)[0], px(0, ok_z - 300)[1]), (px(ok_y + 260, 0)[0], px(0, U.POZIOM + 60)[1])], fill=(130, 190, 220), width=5)
            for t_ in (13350, 14650, 15350, 17250): a, b = F([t_], 215)[0]; d.line((a, b - 6, a, b + 6), fill=(230, 60, 190), width=9)
            for y in (0,): a = px(ok_y + 130, ok_z - 690); d.polygon([(a[0] - 7, a[1]), (a[0] + 7, a[1]), (a[0] + 5, a[1] + 40), (a[0], a[1] + 50), (a[0] - 5, a[1] + 40)], fill=(180, 170, 200), outline=ATR)
            op = [(px(-6900, 6900), 'Pod Grzywą: dzielnica nocna na ścianie, wstęgi ekranów', px(-13050, 5900)), (px(-6900, 8900), 'Hotele-krople pod okapem', (px(ok_y + 200, ok_z - 900))), (px(-6900, 4300), 'Welon: wodospad z okapu do ogrodów (km 10)', px(ok_y + 160, 4300)), (px(-6900, 2500), 'Loże: 18 kondygnacji tarasów, 2,4 km w górę', px(-12750, 900)), (px(-4100, 900), 'Wyspa-żeton', px(-4500, -60)), (px(-6900, 1500), 'Ogrody i pierzeja hoteli', px(-8650, 200))]
            d.rectangle((*px(-2900, -790), *px(-1600, -2290)), fill=(120, 40, 150), outline=(240, 100, 220), width=4); op += [(px(2600, -1500), 'Dolne Nabrzeże: otwarta burta kanału', px(-1650, -1500))]
        elif nr == 1:
            for t_ in np.linspace(7750, 13900, 12): bryla(t_, 70, 120)
            bryla(14800, 150, 420); bryla(16300, 260, 330); bryla(1950, 330, 1080, (250, 236, 206)); op = [(px(-6000, 5600), 'Grzywa piany: hotele na górnym brzegu', px(-15300, 5150)), (px(-6000, 4300), 'Sierp falochronu', px(-14600, 4000)), (px(-6000, 3000), 'Liście palmy leżą na łuku, twarzą do kanału', px(-13500, 1650)), (px(2600, 1100), 'Hotel „Półksiężyc” u nasady palmy', px(-3950, 600)), (px(-9900, 1500), 'Dno morza ze świetlikami nad Tonią', px(-8600, -640))]
        else:
            bryla(6900, 300, 90, (120, 160, 90)); bryla(950, 260, 560); a, b = F([U.SZER], 40)[0]; d.line((a, b - 26, a, b + 14), fill=(90, 230, 240), width=8); op = [(px(-19300, 1700), 'Krawędź: morze kończy się szklaną listwą nad Ziemią', px(-20560, -300)), (px(-9300, 1500), 'Prywatne wyspy', px(-9060, -230)), (px(2600, 1100), 'Przylądek z hotelami, plaże po obu stronach', px(-3100, 200))]
        op += [(px(-16500, -1650), 'TOŃ: handel, kluby, magazyny, kliniki (−1,0 do −2,35 km)', None), (px(-16500, -3150), 'Zaplecze: energia, uzdatnianie morza, kolej (−2,4 do −3,95 km)', None), (px(2600, -3600), 'Tunel toru: pas główny i dwa boczne', px(1750, -3600))]
        for p, t_, cel in op:
            if cel: d.line((*p, *cel), fill=(150, 60, 40), width=2); d.ellipse((cel[0] - 5, cel[1] - 5, cel[0] + 5, cel[1] + 5), fill=(150, 60, 40))
            napis(d, (p[0] + (8 if cel and cel[0] < p[0] else 0), p[1]), t_, cz_op, ATR, tlo=(250, 248, 242) if cel else None, kotw='lm')
        a = (W - 60 - 6000 * sk, gora[nr] + 36)
        for i in range(6): d.rectangle((a[0] + i * 1000 * sk, a[1], a[0] + (i + 1) * 1000 * sk, a[1] + 9), fill=ATR if i % 2 == 0 else (200, 196, 186))
        napis(d, (a[0], a[1] + 28), '0', cz(20), ATR, kotw='mm'); napis(d, (a[0] + 6000 * sk, a[1] + 28), '6 km', cz(20), ATR, kotw='mm')
    im.save(WY / 'przekroj.png'); print('przekrój', im.size)


if __name__ == '__main__': sys.stdout.reconfigure(encoding='utf-8'); plan(); przekroj()
