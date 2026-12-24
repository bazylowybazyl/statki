# „WIELKI PRĄD” i park „Wielka Rafa” · plan z góry i profil z prędkością i przeciążeniami. Zwykły Python (numpy, Pillow), bez Blendera.
#   python rysunki.py [plan] [profil] [park]      → .tmp/miasto-rozrywki/atrakcje/kolejka-c/plan.png, profil.png, park.png
import math
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

TU = Path(__file__).resolve().parent; sys.dont_write_bytecode = True; sys.path[:0] = [str(TU), str(TU.parent / 'miasto-rozrywki'), str(TU.parents[1] / 'wspolne')]; sys.stdout.reconfigure(encoding='utf-8')
import kolejka as K                                                          # noqa: E402
import park as PK                                                            # noqa: E402
import uklad as U                                                            # noqa: E402
WY = TU.parents[4] / '.tmp/miasto-rozrywki/atrakcje/kolejka-c'; WY.mkdir(parents=True, exist_ok=True)
F = lambda n, b=False: ImageFont.truetype('C:/Windows/Fonts/' + ('seguisb.ttf' if b else 'segoeui.ttf'), n)
TLO, JASNY, SZARY, ZLOTY, TURKUS, ROZ = (12, 17, 27), (244, 240, 230), (150, 162, 178), (255, 196, 104), (96, 222, 232), (255, 92, 158)
# Miejsca na trasie do podpisów: (punkt kontrolny, nazwa)
ZNAKI = [((19000, 2242, 46), 'stacja „Prąd”'), ((12509, 1674, 600), 'skok z Kurtyną'), ((10050, 1760, -860), 'przez Koło Fortuny'), ((6565, 952, 80), 'wyjście z Zapadliska'), ((3050, 1100, 700), 'półpętla „Bałwan”'), ((13300, 6500, 200), 'wyciąg po wieńcu palmy'), ((18500, 6950, 710), 'szczyt palmy'), ((18850, 3550, 900), 'Wielki Grzbiet'), ((18900, 1600, 790), 'Wielka Pętla'), ((20020, 240, 420), 'garb nad „Bukszprytem”'), ((25950, 1100, 460), 'wieniec „Wachlarza”'), ((22000, 2880, 36), 'ślizg po morzu')]


def tekst(d, xy, t, kol=JASNY, f=None, kotw='la', obw=3): d.text(xy, t, kol, f or F(26), anchor=kotw, stroke_width=obw, stroke_fill=TLO)


def barwa_v(v, vmax=190.0):
    t = np.clip(np.asarray(v) / vmax, 0, 1)[..., None]; a, b, c = np.array((90, 200, 255.)), np.array((255, 230, 120.)), np.array((255, 70, 90.)); return np.where(t < .5, a + (b - a) * t * 2, b + (c - b) * (t * 2 - 1)).astype(int)


def _znak_s(T, p): return int(np.argmin(np.linalg.norm(T['P'] - np.asarray(p, float), axis=1)))


def plan(skala=2):
    import plan as PL, mapy
    C = PL.barwy_planu(); x = np.arange(mapy.X0, mapy.X1, mapy.KR); g = np.arange(mapy.G0, mapy.G1, mapy.KR); X, G = np.meshgrid(x, g); L = PK.lad(X, G); C[(L > 0)] = (226, 214, 180); C[(L > 26) & (np.hypot(X - PK.S[0], G - PK.S[1]) < PK.R_SR + 60)] = (88, 140, 72); C[(L > 0) & (L < 14)] = (244, 226, 180)
    im = Image.fromarray(C).resize((C.shape[1] * skala, C.shape[0] * skala), Image.LANCZOS); mx, my = 80, 230; pl = Image.new('RGB', (im.width + 2 * mx, im.height + my + 620), TLO); pl.paste(im, (mx, my)); d = ImageDraw.Draw(pl); px = lambda x_, g_: (mx + (x_ - mapy.X0) / mapy.KR * skala, my + (g_ - mapy.G0) / mapy.KR * skala)
    T = K.tor(); P = T['P']; tekst(d, (mx, 30), 'WIELKI PRĄD · kolejka przez całą Palma Novę i park „Wielka Rafa”', f=F(62, True)); tekst(d, (mx, 112), f'Plan z góry, lot w prawo, kanał u góry. Jedna zamknięta pętla {T["dl"] / 1000:.1f} km, okrążenie {T["czas"] / 60:.1f} min, do {T["v"].max():.0f} m/s. Barwa linii = prędkość; grubsza biała obwódka = silnik liniowy; kropki = podpory.', SZARY, F(30))
    # kolejki parku i atrakcje
    for q in PK.kolejki(): d.line([px(a, b) for a, b, _ in q['P']] + ([px(*q['P'][0, :2])] if q.get('zamknieta', True) else []), (255, 255, 255) if q['rodzaj'] == 'kratownica' else (255, 150, 200) if q['rodzaj'] == 'podwieszana' else (255, 120, 60) if q['rodzaj'] == 'katapulta' else (120, 240, 255), 3)
    for a in PK.atrakcje():
        if a['rodzaj'] in ('wieza_spadku', 'karuzela', 'kolyska', 'perly'): c = px(a['x'], a['g']); r = max(5, a['promien'] / mapy.KR * skala * .5); d.ellipse((c[0] - r, c[1] - r, c[0] + r, c[1] + r), outline=ZLOTY, width=3)
    d.line([px(*MQ) for MQ in PK.MOST], (236, 226, 196), 6)
    for (a, b), ra, rb in U.REDY: c = px(a, b); d.ellipse((c[0] - ra / mapy.KR * skala, c[1] - rb / mapy.KR * skala, c[0] + ra / mapy.KR * skala, c[1] + rb / mapy.KR * skala), outline=(230, 240, 255), width=2); tekst(d, c, 'REDA · wolna', (230, 240, 255), F(24), 'mm')
    c0, c1 = px(K.SZYB['x'][0], max(K.SZYB['g'][0], -620)), px(K.SZYB['x'][1], K.SZYB['g'][1]); d.rectangle((*c0, *c1), outline=(255, 120, 120), width=3); tekst(d, ((c0[0] + c1[0]) / 2, (c0[1] + c1[1]) / 2 - 30), 'szyb okrętów · wolny', (255, 150, 150), F(24), 'mm')
    # tor: obwódka napędu, potem barwa prędkości
    Q = np.array([px(a, b) for a, b, _ in P]); n = len(Q); nap = T['naped'] == 1; kol = barwa_v(T['v'])
    for i in range(0, n, 2):
        j = (i + 2) % n
        if nap[i]: d.line((*Q[i], *Q[j]), (255, 255, 255), 13)
    for i in range(0, n, 2): j = (i + 2) % n; d.line((*Q[i], *Q[j]), (10, 14, 22), 9)
    for i in range(0, n, 2): j = (i + 2) % n; d.line((*Q[i], *Q[j]), tuple(kol[i]), 5)
    for q in K.podpory(): c = px(*q['glowa'][:2]); d.ellipse((c[0] - 4, c[1] - 4, c[0] + 4, c[1] + 4), (255, 255, 255) if q['rodzaj'] == 'maszt' else ROZ)
    s0, PP, _, _ = K.sklady(120.0)
    for w in PP: d.line([px(a, b) for a, b, _ in w], (255, 255, 255), 9); d.line([px(a, b) for a, b, _ in w], (255, 60, 60), 5)
    czysty = pl.copy()
    for nr, naz in ZNAKI: i = _znak_s(T, nr); c = Q[i]; tekst(d, (c[0] + 14, c[1] - 34), f'{naz} · {T["v"][i]:.0f} m/s · h {P[i, 2]:.0f}', JASNY, F(25, True))
    for a in range(0, 38, 2): c = px(a * 1000, mapy.G1); d.line((c[0], c[1], c[0], c[1] + 14), SZARY, 2); tekst(d, (c[0], c[1] + 18), f'{a} km', SZARY, F(24), 'ma')
    # legenda i liczby
    y = my + im.height + 80; tekst(d, (mx, y), 'Prędkość:', SZARY, F(28));
    for i in range(400): d.line((mx + 150 + i, y + 4, mx + 150 + i, y + 30), tuple(barwa_v(i / 400 * 190)))
    for v_ in (0, 50, 100, 150, 190): tekst(d, (mx + 150 + v_ / 190 * 400, y + 36), f'{v_}', SZARY, F(22), 'ma')
    tekst(d, (mx + 640, y), 'czerwone odcinki = składy w chwili t = 120 s (14 składów po 288 m)   ·   różowe kropki = wsporniki ze ścian Zapadliska', SZARY, F(28))
    W = K.kontrola(); gz, gy = W['gz min / max'], W['|gy| max']; y += 90
    L1 = [f'długość {T["dl"] / 1000:.2f} km · czas jazdy {T["czas"]:.0f} s + postój {K.POSTOJ:.0f} s · średnio {T["dl"] / T["czas"]:.0f} m/s · najszybciej {T["v"].max():.0f} m/s ({T["v"].max() * 3.6:.0f} km/h)',
          f'przeciążenia: pion {gz[0]:+.2f} … {gz[1]:+.2f} g (granica −1,2 … +5) · bok do {gy:.2f} g (granica 1,5) · wzdłuż {W["gx min / max"][0]:+.2f} … {W["gx min / max"][1]:+.2f} g',
          f'tor: h od {P[:, 2].min():.0f} do {P[:, 2].max():.0f} m · belka {K.SZER_BELKI:.0f} × {K.WYS_BELKI:.0f} m · skład {K.DL_SKLADU:.0f} m, {K.N_WAGONOW} wagonów · podpór {len(K.podpory())} (średnio co {T["dl"] / len(K.podpory()):.0f} m)',
          'park „Wielka Rafa”: ' + ' · '.join(f'„{q["nazwa"]}” {q["rodzaj"]} {q["dl"] / 1000:.1f} km / {q["wys"]:.0f} m' for q in PK.kolejki()) + ' · ' + ' · '.join(f'„{a["nazwa"]}” {a["wys"]:.0f} m' for a in PK.atrakcje() if a['rodzaj'] in ('wieza_spadku', 'karuzela', 'kolyska', 'perly'))]
    for t in L1: tekst(d, (mx, y), t, JASNY, F(30)); y += 48
    pl.save(WY / 'plan.png'); print('plan', pl.size)
    # zbliżenie parku
    b = (*px(PK.S[0] - 1750, PK.S[1] - 1350), *px(PK.S[0] + 1750, PK.S[1] + 1550)); z = czysty.crop(tuple(int(q) for q in b)).resize((2100, 1740), Image.LANCZOS); d = ImageDraw.Draw(z); k = 2100 / 3500; pz = lambda x_, g_: ((x_ - PK.S[0] + 1750) * k, (g_ - PK.S[1] + 1350) * k)
    for a in PK.atrakcje(): tekst(d, pz(a['x'], a['g'] - a['promien'] * .5 - 40), f'„{a["nazwa"]}” {a["wys"]:.0f} m', ZLOTY, F(24, True), 'ms')
    for q, kat in zip(PK.kolejki(), (12, 215, 200, -30)): i = len(q['P']) // 3; tekst(d, pz(*q['P'][i, :2]), f'„{q["nazwa"]}” · {q["rodzaj"]}', JASNY, F(24, True), 'ms')
    for n_, a0, a1, _, _ in PK.WYSPY: tekst(d, pz(*PK.biegun(PK.R_SR + 215, (a0 + a1) / 2)), f'wyspa „{n_}”', TURKUS, F(26, True), 'mm')
    tekst(d, (24, 18), 'Park „Wielka Rafa” · pięć rzeczy z morza wokół własnej laguny, Wielka Pętla w środku', f=F(40, True)); z.save(WY / 'park-plan.png'); print('park', z.size)


def profil():
    T = K.tor(); P = T['P']; s = T['s']; n = len(s); W, H = 3600, 2000; mx = 150; im = Image.new('RGB', (W, H), TLO); d = ImageDraw.Draw(im); X = lambda q: mx + q / T['dl'] * (W - 2 * mx)
    tekst(d, (mx, 24), 'WIELKI PRĄD · profil: wysokość, prędkość z energii ze stratami, przeciążenia pasażera', f=F(52, True)); gr = K.grunt(P[:, 0], P[:, 1])
    def pas(y0, y1, lo, hi, tyt, linie, jedn=''):
        Y = lambda v: y1 - (np.asarray(v) - lo) / (hi - lo) * (y1 - y0); d.rectangle((mx, y0, W - mx, y1), outline=(50, 60, 76)); tekst(d, (mx + 12, y0 + 8), tyt, SZARY, F(28, True))
        for v in linie: d.line((mx, Y(v), W - mx, Y(v)), (40, 50, 64), 1); tekst(d, (mx - 10, Y(v)), f'{v:g}{jedn}', SZARY, F(22), 'rm')
        return Y
    Y = pas(110, 720, -2300, 1000, 'wysokość toru h [m] (szare: grunt i woda pod torem, turkus: silnik liniowy, czerwień: hamulec)', (-2000, -1500, -1000, -500, 0, 500, 1000)); pts = [(X(a), Y(b)) for a, b in zip(s[::3], np.clip(gr[::3], -2300, 1000))]; d.polygon(pts + [(X(T['dl']), Y(-2300)), (X(0), Y(-2300))], (34, 42, 54)); d.line([(X(a), Y(b)) for a, b in zip(s[::2], P[::2, 2])], JASNY, 4)
    for i in range(0, n - 2, 2):
        if T['naped'][i]: d.line((X(s[i]), Y(P[i, 2]), X(s[i + 2]), Y(P[i + 2, 2])), TURKUS if T['naped'][i] > 0 else (255, 90, 90), 6)
    for q in K.podpory(): d.line((X(q['s']), Y(q['glowa'][2]), X(q['s']), Y(max(q['stopa'][2], -2300)) if q['rodzaj'] == 'maszt' else Y(q['glowa'][2]) + 10), (120, 130, 146), 1)
    for nr, naz in ZNAKI: i = _znak_s(T, nr); tekst(d, (X(s[i]), Y(P[i, 2]) - 14), naz, ZLOTY, F(22, True), 'ms')
    Y = pas(760, 1120, 0, 200, 'prędkość [m/s]', (0, 50, 100, 150, 200)); d.line([(X(a), Y(b)) for a, b in zip(s[::2], T['v'][::2])], (255, 230, 120), 3)
    Y = pas(1160, 1560, -2, 6, 'przeciążenie w pionie składu [g] (granice −1,2 i +5)', (-1.2, 0, 1, 2, 3, 4, 5)); d.line((mx, Y(5), W - mx, Y(5)), (255, 90, 90), 2); d.line((mx, Y(-1.2), W - mx, Y(-1.2)), (255, 90, 90), 2); d.line([(X(a), Y(b)) for a, b in zip(s, np.clip(T['gz'], -2, 6))], (120, 230, 140), 2)
    Y = pas(1600, 1860, -2, 2, 'przeciążenie w bok [g] (granica ±1,5) i wzdłuż (szare)', (-1.5, -1, 0, 1, 1.5)); d.line((mx, Y(1.5), W - mx, Y(1.5)), (255, 90, 90), 2); d.line((mx, Y(-1.5), W - mx, Y(-1.5)), (255, 90, 90), 2); d.line([(X(a), Y(b)) for a, b in zip(s, np.clip(T['gx'], -2, 2))], (110, 118, 130), 1); d.line([(X(a), Y(b)) for a, b in zip(s, np.clip(T['gy'], -2, 2))], (255, 150, 200), 2)
    for a in range(0, int(T['dl'] / 1000) + 1, 2): tekst(d, (X(a * 1000), 1870), f'{a} km', SZARY, F(22), 'ma')
    tt = np.interp(np.arange(0, T['czas'], 60), T['t'], s)
    for i, a in enumerate(tt): d.line((X(a), 1900, X(a), 1916), TURKUS, 2); tekst(d, (X(a), 1920), f'{i} min', TURKUS, F(22), 'ma')
    tekst(d, (W - mx, 1960), f'{T["dl"] / 1000:.2f} km · {T["czas"]:.0f} s · v max {T["v"].max():.0f} m/s · pion {T["gz"].min():+.2f} … {T["gz"].max():+.2f} g · bok do {np.abs(T["gy"]).max():.2f} g · przechylanie do {np.degrees(np.abs(T["obrot"]).max()):.0f}°/s', JASNY, F(28), 'ra')
    im.save(WY / 'profil.png'); print('profil', im.size)


if __name__ == '__main__':
    a = sys.argv[1:] or ['plan', 'profil']
    if 'plan' in a: plan()
    if 'profil' in a: profil()
