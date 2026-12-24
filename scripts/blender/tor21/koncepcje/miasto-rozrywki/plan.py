# MIASTO ROZRYWKI · plan z góry, przekroje i tabele do kontraktu z tych samych funkcji co bryła. Zwykły Python z numpy i Pillow.
#   python plan.py            → .tmp/miasto-rozrywki/projekt/plan.png, przekroj.png
#   python plan.py json       → uklad.json dla kodu gry (stałe, miejsca, liście, linia brzegowa co 100 m)
#   python plan.py tabele     → tabele w Markdown (linia brzegowa, miejsca budowli, palma) na wyjście
import math
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
sys.stdout.reconfigure(encoding='utf-8'); sys.dont_write_bytecode = True; sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path(__file__).resolve().parents[2] / 'wspolne')]
import mapy
import przyroda as P
import trasa
import uklad as U
KAT = mapy.KAT; S0 = trasa.KM_KORONY * 1000
F = lambda n, b=False: ImageFont.truetype('C:/Windows/Fonts/' + ('seguisb.ttf' if b else 'segoeui.ttf'), n)
TLO, JASNY, SZARY, ZLOTY, TURKUS, ROZ, ZIEL = (12, 17, 27), (244, 240, 230), (150, 162, 178), (255, 196, 104), (96, 222, 232), (255, 92, 158), (132, 200, 110)
ZESP = dict(wachlarz=ROZ, lodzik=ROZ, wir=ROZ, perla=ZLOTY, zagiel=ZLOTY, manta=TURKUS, bukszpryt=TURKUS, meduza=TURKUS, grzywacz=TURKUS, cien=ROZ, stepka=ROZ)


def tekst(d, xy, t, kol=JASNY, f=None, kotw='la', obw=3): d.text(xy, t, kol, f or F(26), anchor=kotw, stroke_width=obw, stroke_fill=TLO)


# ═══ Plan ═══
def barwy_planu():
    m = mapy.mapy(); x = np.arange(mapy.X0, mapy.X1, mapy.KR); g = np.arange(mapy.G0, mapy.G1, mapy.KR); X, G = np.meshgrid(x, g); H, L, S, W, ob = (m[k].astype(float) for k in ('H', 'L', 'S', 'W', 'ob')); ob = ob > .5; C = np.zeros((*X.shape, 3)); poz = np.zeros(X.shape, int); bl = U.w_palmie(X, G) > -100; poz[bl] = U.poziom(*U.w_osi(X[bl], G[bl])); pal = poz > 0; z = U.zapad(X, G) > 0
    mia = np.array((58, 54, 50)) + 14 * (((X // 60).astype(int) + (G // 48).astype(int)) % 2)[..., None] - 20 * ((np.abs(X % 900 - 450) < 14) | (np.abs(G % 720 - 360) < 14))[..., None]; C[:] = mia; n = U.fbm(X / 260, G / 260, 3, 4)[..., None]; traw = np.array((66, 112, 56)) * (.78 + .44 * n); C = np.where((ob & (L > 0))[..., None], traw, C)
    d = np.clip(-L, 0, 2000); w = lambda a, b: np.clip((d - a) / (b - a), 0, 1)[..., None]; wo = np.array((164, 226, 208)) * (1 - w(0, 60)) + np.array((56, 190, 196)) * w(0, 60); wo = wo * (1 - w(60, 320)) + np.array((22, 122, 166)) * w(60, 320); wo = wo * (1 - w(300, 1100)) + np.array((14, 74, 124)) * w(300, 1100); wo = np.where(pal[..., None], np.array((112, 216, 214)) * (.86 + .018 * poz)[..., None], wo); C = np.where((ob & (L <= 0) & ~z)[..., None], wo, C); C = np.where((ob & (L > 0) & (L < S) & ~z)[..., None], np.array((240, 216, 168)), C)
    lisc = U.palma_lad(X, G); C = np.where(((lisc > 0) & (L > 0))[..., None], np.array((240, 222, 180)), C); C = np.where(((lisc > 46) & (L > 0))[..., None], np.array((112, 158, 84)) * (.85 + .3 * n), C); gor = ob & (W > 25) & (L > 100); sw = np.clip(1 + (np.roll(H, -2, 1) - np.roll(H, 2, 1)) / 90 + (np.roll(H, 2, 0) - np.roll(H, -2, 0)) / 90, .55, 1.6)[..., None]; C = np.where(gor[..., None], np.array((58, 104, 50)) * sw, C)
    q = U.zapad_q(X, G); 
    for (q0, h1), c in zip(U.PIETRA, ((196, 158, 100), (146, 92, 56), (96, 48, 56), (18, 26, 38))): C = np.where((z & (q < q0))[..., None], np.array(c) * (.88 + .24 * n), C)
    for q0, c in ((1.0, (120, 240, 250)), (.83, (255, 190, 90)), (.67, (255, 140, 60)), (.505, (255, 80, 150))): C = np.where((z & (np.abs(q - q0 + .006) < .0055))[..., None], np.array(c), C)
    k0 = (G < 0) & ~z; C = np.where(k0[..., None], np.array((150, 138, 112)), C); C = np.where((k0 & (np.abs(X % 1892) < 20))[..., None], np.array((190, 172, 132)), C); C = np.where(((G < -620) & ~z)[..., None], np.array((44, 52, 64)), C); f = P.zgiecie(S0 + x); mur = ~ob & (G > 8800) & (np.minimum(P.poklad(np.broadcast_to(f, X.shape), np.maximum(G, 0)), 9000) > 2200); C = np.where(mur[..., None], np.array((34, 33, 34)), C); return np.clip(C, 0, 255).astype(np.uint8)


def plan():
    C = barwy_planu(); SK = 1.0; mx, my = 90, 250; W, HM = C.shape[1] + 2 * mx, C.shape[0]; gd = 250; H = 3060; im = Image.new('RGB', (W, H), TLO); d = ImageDraw.Draw(im); px = lambda x, g: (mx + (x - mapy.X0) / mapy.KR, my + gd + (g - mapy.G0) / mapy.KR)
    d.rectangle((mx, my, mx + C.shape[1], my + gd), (44, 52, 64)); d.rectangle((mx, my, mx + C.shape[1], my + 26), (112, 92, 52)); im.paste(Image.fromarray(C), (mx, my + gd)); d.rectangle((mx, my, mx + C.shape[1], my + gd + HM), outline=(70, 82, 100), width=2)
    tekst(d, (mx, 40), 'PALMA NOVA · miasto rozrywki przy Koronie 13', f=F(66, True)); tekst(d, (mx, 128), 'Plan z góry. Lot w prawo, kosmos u góry, planeta u dołu. 1 piksel = 12 m. x = 0: tu tor szybkiego ruchu oddaje stery.', SZARY, F(32)); tekst(d, (mx, 176), 'Jedna woda schodzi z dachu miasta na samo dno: Welon → wzgórza → osiem progów palmy → laguna → Kurtyna → Zapadlisko.', TURKUS, F(32))
    for q in range(0, 38, 2): a, b = px(q * 1000, 0); d.line((a, my + gd + HM, a, my + gd + HM + 12), SZARY, 2); tekst(d, (a, my + gd + HM + 16), f'{q} km', SZARY, F(24), 'ma', 0)
    # Atlas i kadry gry
    a, b = px(0, -2160); d.line((mx + 10, b, a - 80, b), TURKUS, 4); d.polygon([(a - 71, b - 24), (a + 40, b - 24), (a + 71, b), (a + 40, b + 24), (a - 71, b + 24)], TURKUS); tekst(d, (a + 90, b - 18), 'Atlas po wyjściu z rampy, 500 m/s', TURKUS, F(28)); 
    for x0, t in ((1500, '1'), (7500, '2')):
        o = px(x0 - 3250, -2160)
        for s in (-1, 1): k = math.radians(39.5 * s); q = px(x0 - 3250 + 9000 * math.cos(k), -2160 + 9000 * math.sin(k)); (d.line((*o, *q), (200, 206, 214), 1) if s > 0 else None)
        tekst(d, (px(x0 - 3250 + 1500, 0)[0], px(0, -2160 + 1500 * math.tan(math.radians(39.5)))[1] - 34), f'krawędź kadru {t}', (200, 206, 214), F(20))
    # osie i trasy
    A, B_ = U.osiowo(-2773, 0, U.KOLO['s']), U.osiowo(2600, 0); d.line((*px(*A), *px(*B_)), (255, 236, 190), 3)
    import kolejka as KO, park as PK, swiatla as SW
    for n in SW.PODLOGI:                                                                    # podłogi świetlne w swoich barwach
        K_ = SW.komorki(n); kb = (1 - np.exp(-SW.barwy(K_, 3.0).reshape(-1, 4, 3).mean(1) * 1.4)) ** (1 / 2.2) * 255; [d.polygon([px(*q) for q in Q[:, :2]], tuple(c)) for Q, c in zip(K_['Q'], kb.astype(int))]
    T_ = KO.tor(); a0, a1 = KO.tunel(); ku = [px(*q[:2]) for q in T_.P[::10]]; tn = [(a0 < s < a1) for s in T_.s[::10]]
    for i in range(len(ku) - 1): d.line((*ku[i], *ku[i + 1]), (20, 24, 34), 13) if not tn[i] else None
    for i in range(len(ku) - 1): d.line((*ku[i], *ku[i + 1]), (255, 250, 236), 6) if not tn[i] else (d.line((*ku[i], *ku[i + 1]), ROZ, 4) if i % 5 < 3 else None)
    for P_, c in ((PK.sztorm().P[::6], (232, 150, 70)), (PK.ryba().P[::6], (170, 110, 255)), (PK.harpun()['P'][::10], (60, 150, 255))): d.line([px(*q[:2]) for q in P_], c, 3)
    k = U.KOLO; e = [px(*U.osiowo(0, s * k['r'], k['s'])) for s in (-1, 1)]; d.line((*e[0], *e[1]), ZLOTY, 16); d.line((*e[0], *e[1]), (255, 240, 210), 5); a, b = px(*U.PRZYSTAN); d.ellipse((a - 35, b - 35, a + 35, b + 35), (232, 224, 204), ZLOTY, 5)
    def trasa_(pk, c, wz=(16, 12), gr=4):
        P_ = [np.array(px(*q)) for q in pk]
        for u, v in zip(P_, P_[1:]):
            n = np.linalg.norm(v - u); t = 0
            while t < n: s, z = u + (v - u) * t / n, u + (v - u) * min(n, t + wz[0]) / n; d.line((*s, *z), c, gr); t += sum(wz)
    trasa_([(-1300, -1900), (900, -1700), (2700, -900), (3350, 150)], JASNY)
    for n, Q, _, _ in U.trasy(): trasa_([tuple(q[:2]) for q in Q[::30]] + [tuple(Q[-1][:2])], TURKUS if n.startswith('jachty') else JASNY)
    trasa_([(8600, -1700), (8700, -500), (10300, 200), (10900, 980), tuple(U.osiowo(1500, 0, k['s']))], ROZ, (10, 10), 5)
    for (c, a_, b_), t in zip(U.REDY, ('REDA ZACHODNIA', 'REDA WSCHODNIA')): p0, p1 = px(c[0] - a_, c[1] - b_), px(c[0] + a_, c[1] + b_); d.ellipse((*p0, *p1), outline=JASNY, width=3); tekst(d, px(*c), t, JASNY, F(26, True), 'mm'); a, b = px(*c); tekst(d, (a, b + 30), 'lądowanie na wodzie', JASNY, F(22), 'mm')
    # Numery
    N = [('manta', '1', 'Terminal „Manta”: promy i liniowce, początek przewozu pasażerów'), ('lodzik', '2', 'Kasyno „Łodzik”: stoi w wodzie, łodzie wpływają do środka'), ('perla', '3', 'Hotel „Perła” na własnej wyspie'), ('wir', '7', 'Pałac gier „Wir” z areną'), ('cien', '8', 'Wieża „Cień”: boss, jej korzeń tkwi w zaporze'), ('zagiel', '10', 'Hotel „Grot i Fok” w najwyższym basenie, 654 m nad laguną'), ('meduza', '11', 'Aquapark „Meduza” i plaża kanałowa'), ('bukszpryt', '12', 'Marina Zero: klub „Bukszpryt”, 36 stanowisk po 437 m'), ('wachlarz', '13', 'Kasyno „Wachlarz”, 1500 m: najwyższy budynek miasta'), ('grzywacz', '14', 'Opera „Grzywacz”'), ('stepka', 'C', 'Klub „Stępka” na dolnej półce')]
    M = [(tuple(k['s']), '4', 'Koło Fortuny: Ø 3,6 km, 32 gondole; góra nad plażami, dół w porcie', ZLOTY), (tuple(U.PRZYSTAN), '5', 'Przystań Zero: przesiadka z promu na Most Złudzeń', ZLOTY), (tuple(U.punkt_zapadu(1.03, U.KURTYNA[0])), '6', 'Kurtyna: laguna przelewa się 580 m w dół, dalej kaskadą na dno', TURKUS), (tuple(U.osiowo(-900, 0)), '9', 'Palma: 16 osobnych liści, wodospady od liścia do liścia, falochron z czterech wysp', ZLOTY), ((float(U.PARK['s'][0]), float(U.PARK['s'][1]) + 330), '19', 'Park „Wielka Rafa”: pętla wielkiej kolejki, cztery inne kolejki, wieża 900 m', ROZ), ((3250., 1720.), '20', 'Dworzec „Muszla”: start kolejki „Golfsztrom”, 81 km przez cały ośrodek', ROZ), ((7000., 9300.), '15', 'Wzgórza: dżungla, hotele „Kaskada”, potoki', ZIEL), ((float(U.SZCZYT[0]) + 700, 10300.), '16', 'Welon: wodospad 6 km z dachu miasta', TURKUS), ((31000., 6900.), '17', 'Złoty Brzeg: plaże, „Fale” i „Wydmy”', ZIEL), ((9900., -560.), 'A', 'Targ Zero pod sieciami, wrak „Fortuna”', ROZ), (tuple(U.punkt_zapadu(.53, math.radians(57))), 'B', 'Brama Drugiego Dna: 1500 × 480 m, port karteli pod palmą', ROZ), (tuple(U.punkt_zapadu(.97, math.radians(66))), 'D', 'Zapora ze szkła: 470 m morza od spodu', TURKUS), ((3000., 5600.), '18', 'Atole z domkami „Krople”', ZIEL)]
    poz = {n: (x, g) for n, x, g, _, _ in U.JEDYNE}; L = [(poz[n], nr, t, ZESP[n]) for n, nr, t in N] + M
    for (x, g), nr, t, c in L: a, b = px(x, g); r = 24; d.ellipse((a - r, b - r, a + r, b + r), TLO, c, 4); d.text((a, b), nr, c, F(26, True), anchor='mm')
    for t, x, g, c in (('doki po stronie kosmosu: kilka przęseł jako nabrzeże liniowców', 33000, -3900, (226, 206, 160)), ('kanał, 3080 m między ścianami', 33000, -2500, SZARY), ('LAGUNA', 5700, 4650, (214, 246, 246)), ('MORZE', 21900, 3700, (214, 246, 246))): tekst(d, px(x, g), t, c, F(34 if t.isupper() else 30, t.isupper()), 'mm')
    y = my + gd + HM + 70; kolj = sorted([q for q in L if q[1].isdigit()], key=lambda q: int(q[1])) + sorted([q for q in L if not q[1].isdigit()], key=lambda q: q[1]); ile = math.ceil(len(kolj) / 3)
    for i, (_, nr, t, c) in enumerate(kolj): a, b = mx + (i // ile) * (W - 2 * mx) / 3, y + (i % ile) * 46; d.ellipse((a, b, a + 38, b + 38), TLO, c, 3); d.text((a + 19, b + 18), nr, c, F(21, True), anchor='mm'); d.text((a + 52, b + 2), t, JASNY, F(26))
    y += ile * 46 + 16; X_ = mx
    for t, c in (('promy i liniowce', JASNY), ('jachty', TURKUS), ('droga przemytu', ROZ), ('wielka kolejka', (255, 250, 236)), ('kasyna i półświatek', ROZ), ('hotele i widoki', ZLOTY), ('nabrzeże i woda', TURKUS), ('zieleń', ZIEL)): (d.line((X_, y + 18, X_ + 50, y + 18), c, 5) if t in ('promy i liniowce', 'jachty', 'droga przemytu', 'wielka kolejka') else d.ellipse((X_ + 10, y + 4, X_ + 38, y + 32), TLO, c, 4)); d.text((X_ + 62, y), t, SZARY, F(26)); X_ += 100 + d.textlength(t, F(26))
    # Pas od Klifu do centrum
    y += 74; tekst(d, (mx, y), 'Od Klifu do centrum: 277 km wybrzeża nad tunelem toru', f=F(46, True)); tekst(d, (mx, y + 58), '37 odcinków po 7,4 km, dziewięć rodzajów, każdy także w odbiciu. Kolejność dyktuje zgięcie tarasu: gdzie ściana się kładzie, morze sięga krawędzi nad planetą; gdzie stoi, są góry, fiordy i las.', SZARY, F(28))
    y += 160; w = W - 2 * mx; x = np.linspace(U.KLIF_X, 0, w, endpoint=False); f = P.zgiecie(S0 + x); hh = 300; g = np.linspace(0, 18400, hh); r = np.minimum(((x - U.KLIF_X) // U.ODCINEK).astype(int), len(U.CIAG)); Q = np.zeros((hh, w, 3))
    for i in range(len(U.CIAG) + 1):
        m = r == i; xx = (x[m] - U.KLIF_X) - i * U.ODCINEK; xx = U.ODCINEK - xx if i % 2 else xx; rodz = (U.CIAG + 'P')[i]; X, G = np.meshgrid(xx, g); wo, las = U.odcinek(rodz, X, G, i); q = np.zeros((*X.shape, 3)); q[:] = (74, 72, 66); q += 12 * U.szum(X / 90, G / 160, 2)[..., None]; q = np.where((las > .3)[..., None], np.array((60, 106, 52)) * (.8 + .4 * U.szum(X / 200, G / 200, 5))[..., None], q); q = np.where((wo > -110)[..., None], np.array((238, 214, 166)), q); t = np.clip(wo / 700, 0, 1)[..., None]; q = np.where((wo > 0)[..., None], np.array((96, 204, 206)) * (1 - t) + np.array((16, 84, 136)) * t, q); st = np.minimum(P.poklad(np.broadcast_to(f[m], X.shape), G), 9000); q = np.where((st > 1500)[..., None], np.array((36, 35, 36)) if rodz not in 'GF' else np.array((40, 58, 40)), q); Q[:, m] = q
    im.paste(Image.fromarray(np.clip(Q, 0, 255).astype(np.uint8)), (mx, y)); d.rectangle((mx, y, mx + w, y + hh), outline=(70, 82, 100), width=2)
    for i in range(len(U.CIAG) + 1): a = mx + i * U.ODCINEK / -U.KLIF_X * w; d.line((a, y, a, y + hh), TLO, 2); (d.text((a + U.ODCINEK / -U.KLIF_X * w / 2, y + hh + 6), U.CIAG[i], JASNY, F(28, True), anchor='ma') if i < len(U.CIAG) else None)
    for i, t in U.ZNAKI.items(): a = mx + (i + .5) * U.ODCINEK / -U.KLIF_X * w; d.polygon([(a, y - 2), (a - 11, y - 20), (a + 11, y - 20)], ZLOTY); (tekst(d, (a if i else mx, y - 26), t, ZLOTY, F(23), 'md' if i else 'ld') )
    y += hh + 48
    for t, a, b in U.STREFY: p0, p1 = (mx + q * U.ODCINEK / -U.KLIF_X * w for q in (a, b)); d.line((p0 + 6, y, p1 - 6, y), TURKUS, 4); d.text(((p0 + p1) / 2, y + 8), t, TURKUS, F(26, True), anchor='ma')
    p = [(mx + i, y + 130 - 74 * f[i]) for i in range(0, w, 6)]; d.line(p, (196, 178, 140), 4); d.text((mx, y + 140), 'zgięcie tarasu: górą pełna ściana 8,6 km, dołem płaski taras', SZARY, F(22)); d.text((mx + w, y + 140), 'KLIF po lewej, centrum po prawej', SZARY, F(22), anchor='ra'); y += 180; X_ = mx
    for kk, t in U.RODZAJE.items(): d.text((X_, y), kk, JASNY, F(26, True)); d.text((X_ + 30, y), t, SZARY, F(26)); X_ += 74 + d.textlength(t, F(26))
    im = im.crop((0, 0, W, int(y + 70))); im.save(KAT / 'plan.png'); print('plan.png', im.size)


# ═══ Przekroje ═══
def _panel(W, H, tytul, opis):
    im = Image.new('RGB', (W, H), TLO); d = ImageDraw.Draw(im); tekst(d, (90, 14), tytul, f=F(40, True)); tekst(d, (90, 66), opis, SZARY, F(28)); return im, d


def _znak(d, p, t, q, c=JASNY, n=28):
    """Punkt p na rysunku, linia do q i podpis; podpis stoi po tej stronie, w którą idzie linia."""
    d.line((*p, *q), c, 2); d.ellipse((p[0] - 7, p[1] - 7, p[0] + 7, p[1] + 7), c); l = q[0] >= p[0]; tekst(d, (q[0] + (8 if l else -8), q[1]), t, c, F(n), 'lm' if l else 'rm')


GRUNT, GRUNT2, WODA, CERAM, SZKLO_ = (50, 56, 67), (66, 73, 85), (54, 178, 192), (226, 216, 194), (110, 214, 226)


def panel_poprzek(W):
    H = 1960; im, d = _panel(W, H, '1. W poprzek ringu', 'Zapadlisko w przekroju x = 10,3 km, palma zrzutowana z x = 13–18 km. Skala jednakowa w obu osiach. Widok w kierunku lotu, planeta po prawej.'); s = (W - 180) / 22600.0; p = lambda g, h: (90 + (g + 9900) * s, H - 40 - (h + 5300) * s); lin = lambda g, h: [p(float(a), float(b)) for a, b in zip(g, h)]
    f = float(P.zgiecie(np.array([S0 + 14000.0]))[0]); t = np.linspace(8800, 18432, 300); gg, hh = P.przekroj(1.0, t)
    d.polygon([p(-9900, 300), p(-3700, 260), p(-3700, -2281), p(-620, -2281), p(-620, -3931), p(-9900, -3700)], GRUNT); d.polygon([p(-620, -3931), p(0, -3931), p(2840, -5121), p(12600, -5121), p(12600, 9000), p(float(gg[-1]) - 2600, 9000), p(float(gg[-1]) - 2600, 8240), p(float(gg[-1]), 8240), *lin(gg[::-1], hh[::-1]), p(0, 0), p(0, -420), p(-620, -420)], GRUNT); d.line([*lin(gg, hh), p(float(gg[-1]), 8240), p(float(gg[-1]) - 2600, 8240), p(float(gg[-1]) - 2600, 9000), p(12600, 9000)], (170, 158, 134), 4)
    G = np.linspace(-619, 10900, 2600); X = np.where(G < 3300, 10300.0, 10300 + (G - 3300) * 1.53); h = U.wysokosc(X, G); pk = np.minimum(P.poklad(np.ones(len(G)), np.maximum(G, 0)), 9000); z = U.zapad(X, G) > 0; w = (U.lad(X, G) <= 0) & ~z; h = np.where(G > 9000, np.maximum(h, pk), h); d.polygon([p(-619, -2300), *lin(G, h), p(10900, -2300)], GRUNT2); d.polygon([p(-619, 26), *lin(G[z], h[z]), p(float(G[z][-1]), 26)], (17, 21, 31)); wz = (h > 60) & ~w & (G > 3400) & (U.w_palmie(X, G) <= 0) & (h > pk + 4)
    for i in range(len(G) - 1):
        a, b = p(float(G[i]), float(h[i])), p(float(G[i + 1]), float(h[i + 1]))
        if w[i] and w[i + 1]: d.line((a[0], a[1], b[0] + 1, a[1]), WODA, 7)
        elif wz[i]: d.line((*a, *b), (104, 172, 84), 7)
    k = U.KOLO; q = np.linspace(0, 2 * math.pi, 120); d.line(lin(k['s'][1] + k['r'] * np.cos(q) * U.V[1], k['h'] + k['r'] * np.sin(q)), (242, 232, 210), 11); d.line((*p(-150, 70), *p(2500, 70)), (150, 192, 210), 8); d.polygon([p(-300, -2175), p(-220, -300), p(-560, 20), p(260, 20), p(-80, -300), p(0, -2175)], (214, 204, 182)); d.line((*p(3190, -30), *p(3190, -500)), TURKUS, 9)
    d.rectangle((*p(-2457, 795), *p(-1863, 419)), TURKUS); wx = 10450.0; d.line((*p(wx, 7150), *p(wx - 60, 1150)), (206, 236, 244), 13); d.polygon([p(wx - 120, 7230), p(float(gg[-1]), 7230), p(float(gg[-1]), 7000), p(wx - 120, 7160)], CERAM); d.line((*p(wx + 300, 7080), *p(float(gg[-1]), 6300)), CERAM, 5); d.rectangle((*p(-5060, -2331), *p(740, -3881)), outline=(96, 134, 166), width=3); [d.ellipse((p(g_, 0)[0] - 9, p(0, -3181)[1] - 9, p(g_, 0)[0] + 9, p(0, -3181)[1] + 9), (96, 134, 166)) for g_ in (-3710, -2160, -610)]; d.rectangle((*p(1500, -1695), *p(5200, -2175)), (70, 26, 46), ROZ, 4); a = p(7700, 654); d.polygon([a, p(7660, 1824), p(7900, 654)], CERAM)
    Z = lambda pp, t, qq, c=JASNY: _znak(d, p(*pp), t, p(*qq), c)
    Z((-2160, 795), 'Atlas, 594 × 376 m', (-3300, 2500), TURKUS); Z((1400, 2280), 'Koło Fortuny Ø 3,6 km', (300, 4300), ZLOTY); Z((5300, 250), 'palma: liście i woda opadają od pnia do morza', (3400, 5600), TURKUS); Z((7690, 1700), '„Grot i Fok” w najwyższym basenie', (5300, 6700), ZLOTY); Z((wx, 6300), 'Welon: 6 km spadku', (6900, 7900), (206, 236, 244)); Z((9300, 900), 'wzgórza podpierają palmę', (8000, 3700), ZIEL); Z((-7200, 280), 'doki', (-8300, 1500), SZARY); Z((-3710, -3181), 'tunel toru szybkiego ruchu, bez zmian', (-6300, -4350), SZARY); Z((3700, -1900), 'Drugie Dno: port karteli pod palmą', (6100, -3100), ROZ); Z((3190, -260), 'zapora ze szkła', (5300, -1000), TURKUS); Z((600, -1950), 'Zapadlisko, 2,2 km do dna kanału', (-4300, -1100), ROZ); Z((11200, 5200), 'ściana i dach miasta', (9900, 5200), SZARY)
    d.line((*p(-9600, -4900), *p(-4600, -4900)), JASNY, 6); tekst(d, p(-7100, -4760), '5 km', f=F(26), kotw='md'); return im


def panel_osi(W):
    H = 1780; im, d = _panel(W, H, '2. Wzdłuż osi miasta: droga wody i droga pasażera', 'Oś biegnie 34° od kierunku lotu: Przystań Zero, Most Złudzeń, środek Koła, pień palmy, „Grot i Fok”. Wysokości powiększone 1,5 ×.'); s = (W - 180) / 14300.0; p = lambda u, h: (90 + (u + 3300) * s, H - 40 - (h + 2300) * s * 1.5); k = U.KOLO; u = np.linspace(-3300, 11000, 2400); X, G = U.osiowo(u, 0 * u, k['s']); h = np.where(G > -950, U.wysokosc(X, G), U.H_DNA); h = np.where(np.abs(u) < 190, U.H_DNA, h); d.polygon([p(-3300, -2300), *[p(float(a), float(b)) for a, b in zip(u, h)], p(11000, -2300)], GRUNT)
    up = u - 6900; pn = (up > -4700) & (up < 1500); hz = U.h_grzbietu(up[pn]); d.polygon([*[p(float(a), float(b)) for a, b in zip(u[pn], hz)], *[p(float(a), float(b) - 46) for a, b in zip(u[pn][::-1], hz[::-1])]], (206, 196, 168))
    d.line((*p(2240, 14), *p(6900 - 2300, 14)), WODA, 10); zv = U.poziom(up, 0 * up + 190.0); hv = U.h_basenu(zv)                     # lustra zatok tuż obok pnia i Wodne Schody
    for a, b_ in zip(np.nonzero(np.diff(np.concatenate([[-1], zv])))[0], np.append(np.nonzero(np.diff(np.concatenate([[-1], zv])))[0][1:], len(zv))):
        if zv[a] > 0 and -2300 < up[a] < 2480: d.line((*p(float(u[a]), float(hv[a])), *p(float(u[b_ - 1]), float(hv[a]))), WODA, 10)
    for k_ in range(1, 9): q = 6900 + U.poczatek_pnia(k_); d.line((*p(q, float(U.h_pietra(k_))), *p(q - 14, float(U.h_pietra(k_ - 1)) if k_ > 1 else 28)), (222, 242, 248), 8)
    d.polygon([p(9790, 560), p(9790, 662), p(10000, 662), p(10000, 560)], CERAM); d.polygon([p(9330, 662), p(9480, 1824), p(9560, 662)], CERAM); d.polygon([p(9180, 730), p(9430, 1470), p(9420, 700)], (206, 194, 168)); tekst(d, p(10480, 900), 'wzgórza', ZIEL, F(26), 'mm'); a, b = p(0, k['h'] + k['r'] + 112), p(0, k['h'] - k['r'] - 112); d.rectangle((a[0] - 25, a[1], a[0] + 25, b[1]), (238, 228, 206)); d.rectangle((*p(-2360, 152), *p(2060, 20)), (92, 142, 164)); [d.line((*p(q, 20), *p(q + 190, -40 - 200 * (1 - (q / 2300) ** 2))), (92, 142, 164), 2) for q in range(-2200, 2000, 200)]; d.polygon([p(-2850, -2175), p(-2820, -300), p(-3190, 20), p(-2350, 20), p(-2720, -300), p(-2690, -2175)], (214, 204, 182)); d.polygon([p(-3000, 38), p(-2773, 330), p(-2540, 38)], (240, 214, 160)); d.line((*p(1880, -30), *p(1880, -500)), TURKUS, 12); d.line((*p(1862, 10), *p(1850, -556)), (222, 242, 248), 6)
    for (qq, h1), t, c, uu in zip(U.PIETRA, ('Złoty Sierp', 'środek', 'dół', 'dno: Targ Zero'), ((250, 214, 150), (240, 164, 104), (240, 120, 130), ROZ), (1500, 1100, 720, -300)): tekst(d, p(uu, h1 + 34), f'{t}, {h1:.0f} m'.replace('-', '−'), c, F(26, True), 'rb')
    Z = lambda pp, t, qq, c=JASNY: _znak(d, p(*pp), t, p(*qq), c)
    Z((-2773, 280), 'Przystań Zero, tu schodzi się z promu', (-2690, 1500), ZLOTY); Z((-1200, 130), 'Most Złudzeń', (-1120, 760), TURKUS); Z((60, 1900), 'Koło Fortuny Ø 3,6 km', (420, 2200), ZLOTY); Z((3300, 30), 'pień: wieże „Fala”', (2900, 1000), ZLOTY); Z((5150, 150), 'liść: tarasowe lico hotelu, ku czubkowi schodzi do morza', (4300, 1500), JASNY); Z((7300, 480), 'Wodne Schody: osiem progów po 80 m', (6300, 1950), TURKUS); Z((9490, 1750), '„Grot i Fok”, 1170 m', (8900, 2250), ZLOTY); Z((1880, -260), 'zapora ze szkła, Kurtyna', (3000, -900), TURKUS); d.line((*p(9000, -2000), *p(10000, -2000)), JASNY, 6); tekst(d, p(9500, -1950), '1 km', f=F(26), kotw='md'); return im


def panel_zblizen(W):
    H = 1130; im, d = _panel(W, H, '3. Trzy zbliżenia', 'Od lewej: krawędź laguny przy kanale, zapora ze szkła, jeden liść palmy. Pierwsze i trzecie w skali 2 px na metr, środkowe 1 px na metr.')
    s = 2.0; r = lambda a, h: (100 + a * s, 560 - h * s); d.polygon([r(0, -230), r(0, -5), r(440, -9), r(440, -230)], GRUNT); d.polygon([r(62, 14), r(440, 14), r(440, -9), r(62, -5)], WODA); d.rectangle((*r(0, 23), *r(62, -5)), CERAM); d.line((*r(0, 17), *r(0, 21)), (255, 190, 100), 9); [d.line((*r(a, 23), *r(a, 34)), (110, 84, 54), 4) or d.ellipse((r(a, 0)[0] - 13, r(0, 44)[1], r(a, 0)[0] + 13, r(0, 32)[1]), (92, 160, 74)) for a in (9, 27, 44)]
    Z = lambda pp, t, qq, c=JASNY, r=r: _znak(d, r(*pp), t, r(*qq), c); Z((30, 26), 'grobla 62 m: palmy, promenada, ekspres pod szkłem', (52, 160)); Z((230, 8), 'laguna 5–25 m', (262, 110), TURKUS); Z((2, -110), 'ściana kanału bez zmian', (60, -190), SZARY)
    s2 = 1.0; o = 1120; r2 = lambda a, h: (o + a * s2, 330 - h * s2); d.polygon([r2(0, 26), r2(270, 26), r2(270, -560), r2(760, -560), r2(760, -640), r2(0, -640)], GRUNT); d.polygon([r2(-110, 14), r2(0, 14), r2(0, -12), r2(-110, -10)], WODA); d.polygon([r2(-110, -10), r2(0, -12), r2(0, -640), r2(-110, -640)], GRUNT); d.polygon([r2(40, -30), r2(236, -30), r2(236, -500), r2(120, -500)], (30, 128, 158)); d.line((*r2(236, -30), *r2(236, -500)), SZKLO_, 8); d.rectangle((*r2(236, 26), *r2(270, -30)), CERAM); d.rectangle((*r2(236, -500), *r2(300, -560)), CERAM); d.line((*r2(258, -8), *r2(258, -556)), (222, 242, 248), 5)
    for a, w, hh in ((420, 80, 96), (610, 90, 138)): d.rectangle((*r2(a, -560 + hh), *r2(a + w, -560)), CERAM); [d.line((*r2(a, -560 + q), *r2(a + w, -560 + q)), (255, 190, 100), 2) for q in range(30, hh, 34)]
    Z((130, 26), 'korona zapory 270 m: promenada i „Cień”', (20, 130), ZLOTY, r2); Z((236, -230), 'szkło 470 m, podpory co 430 m', (330, -190), TURKUS, r2); Z((150, -330), 'morze od spodu, lewiatany', (330, -290), TURKUS, r2); Z((560, -560), 'Złoty Sierp', (620, -612), (250, 214, 150), r2)
    o3 = 2130; r3 = lambda a, h: (o3 + a * s, 560 - h * s); d.polygon([r3(0, -110), r3(0, -4), r3(150, -4), r3(150, 72), r3(440, 72), r3(440, -110)], GRUNT); d.polygon([r3(0, 14), r3(136, 14), r3(136, -4), r3(0, -4)], WODA); d.polygon([r3(284, 94), r3(440, 94), r3(440, 72), r3(284, 72)], WODA)
    for i in range(3): a = 146 + i * 11; d.rectangle((*r3(a, 17 + 28 * i + 16), *r3(262, 17 + 28 * i)), (74, 84, 96)); d.rectangle((*r3(a - 6, 17 + 28 * i + 28), *r3(262, 17 + 28 * i + 17)), CERAM); d.line((*r3(a - 4, 17 + 28 * i + 15), *r3(262, 17 + 28 * i + 15)), (255, 190, 100), 3); d.ellipse((r3(a - 2, 0)[0], r3(0, 17 + 28 * i + 34)[1], r3(a + 12, 0)[0], r3(0, 17 + 28 * i + 27)[1]), (92, 160, 74))
    d.polygon([r3(262, 102), r3(290, 90), r3(262, 72)], (240, 216, 168)); [d.rectangle((*r3(a, 119), *r3(a + 34, 102)), (246, 240, 228)) for a in (178, 222)]; d.line((*r3(143, 98), *r3(136, 16)), (222, 242, 248), 7); Z((150, 60), 'trzy kondygnacje hotelu z ogrodami', (30, 196), JASNY, r3); Z((195, 119), 'wille „Liść” w dwóch rzędach', (170, 165), ZLOTY, r3); Z((360, 90), 'następny basen, 80 m wyżej', (330, 140), TURKUS, r3) if False else tekst(d, r3(362, 122), 'następny basen,', TURKUS, F(28), 'mm'); tekst(d, r3(362, 106), '80 m wyżej', TURKUS, F(28), 'mm'); a = r3(20, -80); d.line((*a, a[0] + 100 * s, a[1]), JASNY, 6); tekst(d, (a[0] + 50 * s, a[1] - 8), '100 m', f=F(26), kotw='md'); return im


def przekroj():
    W = 3200; L = [panel_poprzek(W), panel_osi(W), panel_zblizen(W)]; H = 150 + sum(q.height + 30 for q in L); im = Image.new('RGB', (W, H), TLO); d = ImageDraw.Draw(im); tekst(d, (90, 40), 'PALMA NOVA · przekroje', f=F(62, True)); y = 140
    for q in L: im.paste(q, (0, y)); y += q.height + 30
    im.save(KAT / 'przekroj.png'); print('przekroj.png', im.size)


def tabele():
    m = mapy.mapy(); L, ob = m['L'], m['ob']; x = np.arange(mapy.X0, mapy.X1, mapy.KR); g = np.arange(mapy.G0, mapy.G1, mapy.KR); print('| x | g od kanału | g w głębi |\n|---|---|---|')
    for q in np.arange(-500, 37001, 1250):
        j = int((q - mapy.X0) / mapy.KR); mo = U.morze(np.full(len(g), float(q)), g) > 0; mo &= (g > U.G_GROBLI) & (g > (0 if q > 6200 else -441))
        if mo.any(): i = np.nonzero(mo)[0]; print(f'| {q:.0f} | {g[i[0]]:.0f} | {g[i[-1]]:.0f} |')
    print('\n| Budowla | x | g | obrót ° |\n|---|---|---|---|'); [print(f'| {n} | {a:.0f} | {b:.0f} | {k:.0f} |') for n, a, b, k, _ in U.JEDYNE]; [print('LIŚĆ', i, 'z pnia w u =', U.U_PNIA[i], 'kąt czubka', U.KAT_LISCIA[i], 'długość', round(U.dlugosc(i))) for i in range(U.N_LISCI)]; print('\nPALMA', U.PALMA.round(), 'SZCZYT', U.SZCZYT.round(), 'CZOŁO PNIA', U.CZOLO_PNIA.round(), 'PRZYSTAŃ', U.PRZYSTAN.round(), 'KURTYNA', np.round(U.punkt_zapadu(1, U.KURTYNA[0])))
    X, G = np.meshgrid(x, g); wo = (L <= 0) & ob & (U.zapad(X, G) <= 0); a = mapy.KR ** 2 / 1e6; print('woda km²', round(wo.sum() * a, 1), 'baseny km²', round((wo & (U.poziom(*U.w_osi(X, G)) > 0)).sum() * a, 1), 'ląd km²', round(((L > 0) & ob).sum() * a, 1), 'wzgórza km²', round(((m['W'] > 25) & ob & (L > 100)).sum() * a, 1), 'plaża km²', round(((L > 0) & (L < m['S']) & ob).sum() * a, 2), 'zapadlisko km²', round((U.zapad(X, G) > 0).sum() * a, 1))


def zapisz_json():
    """Układ dla kodu gry: stałe, miejsca budowli, osie liści, półki Zapadliska i linia brzegowa co 100 m (pierwsza i ostatnia woda w poprzek tarasu, bez wysp i palmy)."""
    import json
    g = np.arange(-441, 9000, 6.0); br = []
    for q in np.arange(-500, 37001, 100.0):
        mo = (U.morze(np.full(len(g), q), g) > 0) & (g > (0 if q > U.X_GROBLI[1] else U.G_GROBLI))
        if mo.any(): i = np.nonzero(mo)[0]; br.append([float(q), float(g[i[0]]), float(g[i[-1]])])
    d = dict(jednostki='m; x od Korony zespołu 13 w kierunku lotu, g od krawędzi tarasu przy kanale, h nad płaską częścią tarasu', woda=U.H_WODY, bulwar=U.H_BULWARU, dno=U.H_DNA, os=U.OS, kolo=dict(s=U.KOLO['s'].tolist(), h=U.KOLO['h'], r=U.KOLO['r']), przystan=U.PRZYSTAN.tolist(), zapadlisko=dict(**U.ZAPAD, zapora=U.ZAPORA, pietra=U.PIETRA, szyba=U.SZYBA, kurtyna=U.KURTYNA), palma=dict(srodek=U.PALMA.tolist(), r=U.R_FALOCHRONU, pol_falochronu=U.SZER_FALOCHRONU, wyspy_falochronu=U.WYSPY_FALOCHRONU, r_zatoki=U.R_ZATOKI, dh=U.DH, z_pnia=U.U_PNIA, katy=U.KAT_LISCIA, r_czubka=U.R_CZUBKA, spad=U.SPAD, wygiecie=U.WYGIECIE, h_plazy=U.H_PLAZY, progi=[np.round(U.progi(i + 1), 4).tolist() for i in range(U.N_LISCI)], progi_pnia=[U.poczatek_pnia(k) for k in range(1, U.N_LISCI + 1)], liscie=[dict(nr=i, strona=s, punkty=np.round(U.lisc(i, s)[0], 1).tolist(), pol_szerokosci=np.round(U.lisc(i, s)[1], 1).tolist()) for i, s in U.LISCIE], szczyt=U.SZCZYT.tolist()), atole=U.ATOLE, marina=dict(**U.MARINA, pomosty=U.POMOSTY), redy=U.REDY, park=dict(srodek=U.PARK['s'].tolist(), r=U.PARK['r'], pol=U.PARK['pol'], h=U.PARK['h'], wyspy=U.WYSPY_PARKU, most=U.MOST_PARKU), lej=dict(s=U.LEJ['s'], r=U.LEJ['r']), trasy=[dict(nazwa=n, punkty=np.round(Q[::25], 1).tolist() + [np.round(Q[-1], 1).tolist()], pol_szerokosci=sz, pol_wysokosci=wy) for n, Q, sz, wy in U.trasy()], atrakcje='kolejka.json', grobla=dict(g=U.G_GROBLI, x=U.X_GROBLI), jedyne=[dict(id=n, x=round(a, 1), g=round(b, 1), obrot=k) for n, a, b, k, _ in U.JEDYNE], odcinki=dict(dlugosc=U.ODCINEK, poczatek=U.KLIF_X, ciag=U.CIAG, znaki=U.ZNAKI), brzeg=br)
    (KAT / 'uklad.json').write_text(json.dumps(d, ensure_ascii=False), encoding='utf-8'); print('uklad.json', len(br), 'punktów brzegu')


if __name__ == '__main__':
    {'tabele': tabele, 'json': zapisz_json}.get((sys.argv[1:] or [''])[0], lambda: (plan(), przekroj()))()
