# PARKINGI MAŁYCH STATKÓW (bok 5400…8450): moduły 946 m z łożami w tych miejscach, które podaje układ gry (`SZEREGI_LOZ`, `SZEREGI_DWORCA` w lewa21.js).
# Szeregi biegną łukami jak w marinie, a w przerwach między grupami łóż stoi coś, czego statek na postoju potrzebuje: dystrybutor, stanowisko obsługi, zejście
# pod pokład. Łoże to płytkie zagłębienie z uchwytami, przyłączem paliwa i prądu oraz okręgiem światła (osobna siatka: barwę daje gra ze stanu łoża; cała
# obwódka świeci tylko przy zajętym, przy wolnym zostają krótkie kreski). Drogi kołowania to ta sama porcelana co pokład, o ton ciemniejsza.
import functools
import json
import os
import subprocess
from pathlib import Path
import numpy as np
from klocki import *
import drobne as D

REPO = next(q for q in Path(__file__).resolve().parents if (q / '.git').exists())


def _uklad():
    """Szeregi łóż prosto z układu gry: nikt nie przepisuje liczb. `LEWA21_SZEREGI=<plik.json>` ({ loza, dworzec }) — próba innych liczb bez ruszania gry."""
    if os.environ.get('LEWA21_SZEREGI'): return json.loads(Path(os.environ['LEWA21_SZEREGI']).read_text(encoding='utf-8'))
    k = "import(process.argv[1]).then((m) => console.log(JSON.stringify({ loza: m.SZEREGI_LOZ, dworzec: m.SZEREGI_DWORCA })))"
    return json.loads(subprocess.run(['node', '-e', k, (REPO / 'src/game/ringStocznia/lewa21.js').as_uri()], capture_output=True, text=True, encoding='utf-8', check=True).stdout)


_U = _uklad(); _q = lambda l: [(r['n'], r['co'], r['bok'], r['fala'], r['ku'], r['dl'], r['szer'], r.get('x0', 0.0)) for r in l]
SZEREGI = {'l': _q([r for r in _U['loza'] if r['rzad'] == 1]), 'm': _q([r for r in _U['loza'] if r['rzad'] == 2]), 's': _q([r for r in _U['loza'] if r['rzad'] == 4]), 'dworzec': _q(_U['dworzec'])}
WIERZCH = -838.0                              # tu leży spód statku
FALA = 2 * PI / L


def loza(ktore):
    """Miejsca łóż modułu: (x, bok, kurs [rad], długość, szerokość, numer w module) — ten sam wzór co `loze` w lewa21.js."""
    w, nr = [], 0
    for n, co, bok, fala, ku, dl, szer, x0 in SZEREGI[ktore]:
        for j in range(n): x = x0 + (j - (n - 1) / 2) * co; w.append((x, bok + fala * np.cos(FALA * x), ku * PI / 2 - np.arctan(fala * FALA * np.sin(FALA * x)), dl, szer, nr)); nr += 1
    return w


def przerwy(ktore, najmniej=40.0):
    """Wolne miejsca w szeregach: [(numer rzędu, x środka, szerokość, bok, kurs w poprzek szeregu, długość łoża)]. Szwu modułu dotyczy połowa z każdej strony."""
    w, S = [], SZEREGI[ktore]; rzedy = []
    for q in S:                                                                # szeregi o tym samym boku to jeden rząd
        r = next((r for r in rzedy if abs(r[0][2] - q[2]) < 1), None); r.append(q) if r else rzedy.append([q])
    for nr, r in enumerate(rzedy):
        X = sorted(x0 + (j - (n - 1) / 2) * co for n, co, _, _, _, _, _, x0 in r for j in range(n)); _, _, bok, fala, ku, dl, sz, _ = r[0]
        for a, c in zip([-POL - sz / 2] + X, X + [POL + sz / 2]):
            if c - a - sz >= najmniej - (12 if abs(a) > POL or abs(c) > POL else 0): x = (a + c) / 2; w.append((nr, x, c - a - sz, bok + fala * np.cos(FALA * x), -np.arctan(fala * FALA * np.sin(FALA * x)), dl, abs(a) > POL or abs(c) > POL))
    return w


def wstaw_loza(b, ktore, wzor, detal):
    for x, g, k, dl, sz, nr in loza(ktore): b.wstaw(wzor(detal, nr % 2), [(x, g, WIERZCH, k)]); b.kregi.append((len(b.p) - 1, nr))      # który kawałek bufora należy do którego łoża


def nowy(): b = Bufor(); b.kregi = []; return b


def okrag(b, dl, sz, r, gr, z=.25, n=24):
    """Obwódka łoża z równych odcinków: co czwarty świeci zawsze (wolne łoże to rzadka turkusowa kreska), reszta tylko przy zajętym (ciepły pełny okrąg)."""
    o = oblo(dl / 2, sz / 2, r, 6); o = np.r_[o, o[:1]]; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(o, axis=0), axis=1))]; t = np.linspace(0, s[-1], n + 1)[:-1]; S = np.column_stack([np.interp(t, s, o[:, k]) for k in (0, 1)])
    tasma(b, S, gr, z, np.where(np.arange(n) % 4 == 0, KREG, KREG_Z)[:, None], zamknij=True)


def uchwyt(b, x, s, g, h, gr, detal):
    """Sierpowaty uchwyt burty: porcelanowe ramię na mosiężnej stopie, od wewnątrz poduszka. s — strona burty."""
    n = 7 if detal > 1 else 3; t = np.linspace(-.10 * PI, .46 * PI, n); r = h; C = np.column_stack([0 * t + x, s * (g - r * .25 + r * .62 * np.cos(t)), r * .30 + r * .70 * np.sin(t)]); U = np.column_stack([0 * t, s * np.cos(t), np.sin(t)]); w = np.linspace(1.0, .42, n)[:, None] * gr; o = np.ones_like(w)
    powloka(b, C, U, A(1, 0, 0), np.stack([np.hstack([v * w, u * w * .5]) for v, u in ((-1, -1), (-1, 1), (1, 1), (1, -1))], 1), [MOSIADZ, KAMIEN_J, MOSIADZ, STAL], 'wzdluz', czapki=True)
    b.pudlo(x - gr * 1.5, x + gr * 1.5, *sorted((s * (g + r * .06), s * (g + r * .62))), 0, r * .30, MOSIADZ, 'z-')


@bufor
def loze_s(b, detal=2, odm=0):
    """Łoże 110 × 60 m: owalna płyta z fazą, koryto w mosiężnej obwódce, dwie pary uchwytów, słupek przyłącza przy burcie, numer pola kreskami."""
    k = 4 if detal > 1 else 1; b.slup([(oblo(55, 30, 27, k), -3.9), (oblo(54, 29, 26, k), -.1)], PLYTA, dol=False) if detal > 1 else plaska(b, oblo(55, 30, 28, 2), -.1, PLYTA); plaska(b, oblo(42, 14, 13, 3 if detal > 1 else 1), .05, KORYTO); okrag(b, 102, 52, 24, 1.3, n=24 if detal > 1 else 10)
    s_ = 1 if odm else -1
    if detal > 1:
        for x in (-20, 21): [uchwyt(b, x, s, 15.5, 9, 2.3, 1) for s in (-1, 1)]
        b.slup([(oblo(3.4, 2.2, 1, 1) + A(-34, s_ * 20.5), 0), (oblo(2.8, 1.8, 1, 1) + A(-34, s_ * 20.5), 7.4)], KAMIEN_J, dol=False); b.pudlo(-32.4 + 1, -30.8 + 1, s_ * 20.5 - 1.1, s_ * 20.5 + 1.1, 3, 6.6, TURKUS_L, 'x- z-'); b.lamana([(-34, s_ * 20.5, 7), (-30, s_ * 15, 9.6), (-25, s_ * 9, 7)], .9, .9, STAL)
        pas(b, 44, 49, (-4.2, -.8, 2.6), (-2.6, .8, 4.2), .3, MOSIADZ); pas(b, -38, 38, -.5, .5, .2, MOSIADZ)
    else: b.pudlo(-22, 22, -18, -15, 0, 5, KAMIEN_J, 'z- x- x+'); b.pudlo(-22, 22, 15, 18, 0, 5, KAMIEN_J, 'z- x- x+')


@bufor
def loze_m(b, detal=2, odm=0):
    """Łoże 260 × 140 m: dwa stopnie owalnej płyty, trzy pary uchwytów, dystrybutor z ramieniem i kładka z windą; w drugiej odmianie po przeciwnych burtach."""
    k = 5 if detal > 1 else 1; b.slup([(oblo(129, 68, 60, k), -3.9), (oblo(127.5, 66.5, 59, k), -.1)], PLYTA, dol=False); plaska(b, oblo(100, 34, 30, max(1, k - 1)), .05, KORYTO); okrag(b, 244, 124, 56, 2.0, n=40 if detal > 1 else 16)
    tasma(b, oblo(106, 40, 35, k), 1.3, .15, MOSIADZ, zamknij=True); s_ = -1 if odm else 1
    if detal == 1: [b.pudlo(-64, 72, *sorted((s * 38, s * 46)), 0, 15, KAMIEN_J, 'z-') for s in (-1, 1)]
    if detal > 1:
        for x in (-58, 4, 66): [uchwyt(b, x, s, 36, 22, 4.6, 1) for s in (-1, 1)]
        pas(b, -94, 94, -.7, .7, .25, MOSIADZ); pas(b, (-92, -92, -92), (-85, -85, -85), (-11, -3, 5), (-7, 1, 9), .3, MOSIADZ); q = Bufor()
        q.slup([(oblo(7, 5, 3, 2) + A(-84, 50), 0), (oblo(7, 5, 3, 2) + A(-84, 50), 13), (oblo(5, 3.4, 2, 2) + A(-84, 50), 17)], [KAMIEN_J, MOSIADZ], dol=False); q.pudlo(-78.2, -76.8, 47.4, 52.6, 4, 12, TURKUS_L, 'x- z-'); q.lamana([(-84, 50, 16), (-77, 44, 24), (-64, 34, 22)], 2.2, 2.2, STAL)      # dystrybutor: paliwo, prąd, powietrze
        q.prety(A(-30, -64, 9), A(-30, -34, 13), 9, 2.2, KAMIEN_J); q.kw([[(-34.6, -64, 10.4), (-34.6, -34, 14.4), (-34.6, -34, 21), (-34.6, -64, 17)]], SZKLO_M); q.kw([[(-25.4, -34, 14.4), (-25.4, -64, 10.4), (-25.4, -64, 17), (-25.4, -34, 21)]], SZKLO_M); q.slup([(oblo(8.5, 5, 3, 2) + A(-30, -61), 0), (oblo(8.5, 5, 3, 2) + A(-30, -61), 17), (oblo(6, 3, 2, 2) + A(-30, -61), 20)], KAMIEN_J, dol=False); q.kw([[(-35, -66.4, .5), (-25, -66.4, .5), (-25, -66.4, 13), (-35, -66.4, 13)]], CIEPLE)      # kładka z windą
        if s_ < 0:                                                             # odbicie w poprzek łoża
            P, N, M = q.tablice(); P, N = P.copy(), N.copy(); P[..., 1] *= -1; N[..., 1] *= -1; tr = np.all(P[:, 2] == P[:, 3], axis=1); Q, K = P[:, ::-1].copy(), N[:, ::-1].copy(); Q[tr] = P[tr][:, [1, 0, 2, 2]]; K[tr] = N[tr][:, [1, 0, 2, 2]]; b.p.append(Q); b.n.append(K); b.m.append(M)
        else: b.wstaw(q, [(0, 0, 0)])


@bufor
def loze_l(b, detal=2, odm=0):
    """Łoże 480 × 220 m dla jachtów: owalny próg z oprawami, koryto z rolkami, cztery pary uchwytów, dwa dystrybutory, rękaw z salonem odprawy."""
    k = 7 if detal > 1 else 2; b.slup([(oblo(239, 109, 96, k), -3.9), (oblo(237, 107, 95, k), -.1)], PLYTA, dol=False); plaska(b, oblo(192, 54, 48, k), .05, KORYTO); okrag(b, 460, 200, 90, 2.8, n=56 if detal > 1 else 20); tasma(b, oblo(200, 62, 55, k), 2.0, .2, MOSIADZ, zamknij=True)
    for x in ((-120, -34, 52, 132) if detal > 1 else (-90, 90)): [uchwyt(b, x, s, 58, 40, 7.5, detal) for s in (-1, 1)]
    if detal > 1:
        pas(b, -180, 180, -.9, .9, .25, MOSIADZ); x = np.linspace(-165, 165, 9); b.skrzynie(np.column_stack([x, 0 * x, 0 * x]), (4, 74, 2.2), STAL, 'z-')
        for u in np.linspace(-140, 140, 5): [oprawa(b, u, s * 84, 0, LAMPA, 9, 4, 2.6) for s in (-1, 1)]
        for x in (-150, -60): b.slup([(oblo(10, 7, 4, 2) + A(x, 80), 0), (oblo(10, 7, 4, 2) + A(x, 80), 24), (oblo(7, 5, 3, 2) + A(x, 80), 29)], [KAMIEN_J, MOSIADZ], dol=False); b.lamana([(x, 80, 27), (x + 10, 69, 38), (x + 26, 55, 32)], 3.2, 3.2, STAL); b.pudlo(x + 9.8, x + 11.2, 76.5, 83.5, 8, 20, TURKUS_L, 'x- z-')
        # rękaw: salon odprawy na brzegu łoża i oszklona gondola sięgająca luku jachtu
        o = lambda q, z: (elipsa(30 * q, 15 * q, 16, wyk=2.6) + A(8, -90), z); H = [o(1, 0)]
        for j in range(3): H += [o(1, 1.1 + 5.2 * j), o(.97, 1.2 + 5.2 * j), o(.97, 5.0 + 5.2 * j), o(1, 5.1 + 5.2 * j)]
        b.slup(H + [o(1.12, 16.6), o(1.16, 18.6), o(1.08, 20.6), o(.62, 24.4)], [KAMIEN_J, KAMIEN_J, CIEPLE, KAMIEN_J] * 3 + [KAMIEN_J, KAMIEN_J, MOSIADZ, KAMIEN_J], dol=False)
        powloka(b, [(8, -80, 24), (8, -66, 27), (8, -48, 27)], A(0, 0, 1), A(1, 0, 0), [(-6, 0), (-6.6, 3), (-6, 10), (-4, 13), (4, 13), (6, 10), (6.6, 3), (6, 0)], [KAMIEN_J, CIEPLE, KAMIEN_J, KAMIEN_J, KAMIEN_J, CIEPLE, KAMIEN_J, STAL], czapki=True); b.pudlo(-1.5, 17.5, -52, -47, 25, 42, MOSIADZ); b.pudlo(4, 12, -68, -62, 0, 27, KAMIEN_J, 'z- z+')


# ── Przerwy między grupami łóż: to, po co się tu podjeżdża albo schodzi (osie: x w poprzek przerwy, y wzdłuż łoża, zero na pokładzie) ──
@bufor
def dystrybutor(b, detal=2):
    """Wyspa zaopatrzenia pod wspólnym dachem: dwa zbiorniki dobowe, cztery ramiona, w dachu światło w dół. 40 × 96 m."""
    k = 4 if detal > 1 else 1; o = oblo(17, 47, 16, k); b.slup([(o, 0), (o, 3), (o * .95, 4)], [KAMIEN, KAMIEN_J], dol=False)
    for s in (-1, 1):
        b.toczenie((0, s * 24, 4), [(8, 0), (8, 12), (6, 17), (.1, 19)] if detal > 1 else [(8, 0), (6, 17), (.1, 19)], KAMIEN_J, 12 if detal > 1 else 5); b.toczenie((0, s * 24, 11), [(8.2, 0), (8.2, 1.8)], TURKUS_L, 12 if detal > 1 else 5, gladko=False)
        if detal > 1: [(b.lamana([(e * 9, s * 24, 13), (e * 17, s * 24, 20), (e * 22, s * 24, 11)], 1.8, 1.8, STAL), b.pudlo(*sorted((e * 7, e * 11)), s * 24 - 3, s * 24 + 3, 4, 14, GRANAT, 'z-', .8)) for e in (-1, 1)]
    for s in (-1, 1): b.slup([(oblo(2.6, 5, 2, 1) + A(0, s * 6), 4), (oblo(2.0, 4, 1.6, 1) + A(0, s * 8), 25)], KAMIEN_J, dol=False, gora=False)
    d = oblo(20, 44, 19, k); b.slup([(d * .90, 25), (d, 27), (d, 28.4), (d * .80, 31)], [KAMIEN_J, MOSIADZ, KAMIEN_J], dol=True)
    if detal > 1: q = oblo(13, 36, 12, 4); b.slup([(q, 24.6), (q * .93, 24.6)], LAMPA, dol=False, gora=False)


@bufor
def obsluga(b, detal=2):
    """Stanowisko obsługi: warsztat z podniesioną bramą i suwnicą na wysięgniku, wózek z częściami na placu. 36 × 100 m."""
    b.pudlo(-15, 15, -46, 2, 0, 19, TECH, 'z-', 2.5 if detal > 1 else 0); b.pudlo(-17, 17, -48, 4, 19, 23, KAMIEN_J, faza=1.4 if detal > 1 else 0)
    if detal > 1:
        b.pudlo(-10, 10, 2, 3.4, 0, 14.5, MOSIADZ, 'z- g-'); b.kw([[(9, 3.6, .3), (-9, 3.6, .3), (-9, 3.6, 13), (9, 3.6, 13)]], ROLETA); b.kw([[(9, 3.8, .3), (-9, 3.8, .3), (-9, 3.8, 5), (9, 3.8, 5)]], CIEPLE); b.pudlo(-9, 9, 3.4, 7, 14.6, 15.8, LAMPA, 'g-')
        b.pudlo(-9, 9, -38, -14, 23, 27, TECH_C, 'z-', 1.2); b.toczenie((9, 14, 0), [(4, 0), (4, 3), (2.4, 5), (1.9, 30)], [KAMIEN, MOSIADZ, KAMIEN_J], 8, gladko=False); b.lamana([(9, 14, 29), (6, 24, 35), (-2, 42, 33)], 2.6, 3.2, KAMIEN_J); b.prety(A(-2, 41, 32), A(-2, 41, 16), .6, .6, STAL); b.pudlo(-6, 2, 37, 45, 9, 16, GRANAT, faza=1)
        b.pudlo(-11, 3, 34, 49, 1.4, 4, STAL, 'z-', .6); [oprawa(b, e * 14, y, 0, LAMPA, 5, 3, 2.2, PI / 2) for e in (-1, 1) for y in (16, 48)]
    pas(b, -16, 16, 6, 52, .5, PLYTA_S)


def w_przerwach(b, ktore, detal, co):
    """`co(numer rzędu, x)` → wzór z tej listy albo 'zejscie'; w wąskich przerwach przy szwie modułu stoją same słupy światła."""
    for nr, x, wolne, g, k, dl, szew in przerwy(ktore):
        w = co(nr, x) if wolne > 44 else 'lampa'
        if w == 'zejscie': zejscie(b, x, g, k + (PI if nr % 2 else 0), detal)
        elif w == 'lampa':
            for u in (-.28, .28): lampa_slup(b, np.clip(x, -POL + 8, POL - 8), g + u * dl, Z0, 24, KLOSZ, 1.4) if detal > 1 else None
        elif w: b.wstaw(w(detal), [(x, g, Z0, k + (PI if nr % 2 else 0))])


# ── Aleja drzew pod szkłem ──
SZKL = dict(bok=7125.0, fala=34.0, szer=32.0, wys=36.0)
def os_szklarni(x): return SZKL['bok'] + SZKL['fala'] * np.cos(FALA * np.asarray(x, float))


RABATY = ((-456, 104), (-338, 58), (-262, 132), (-112, 74), (-22, 118), (112, 62), (190, 140), (346, 88), (450, 23))      # (początek, długość): nierówne, między nimi przejścia


def rabaty(b, detal):
    """Zieleń po obu stronach szklarni: osobne rabaty w porcelanowych murkach z mosiężnym brzegiem, każda innej długości, między nimi przejścia do łóż. Rosną w nich
    same niskie krzewy, kępami; drzewa zostają pod szkłem (użytkownik, 25.12: poprawiać kształt, „a nie dodając drzewa”)."""
    GAT = ('krzew', 'paproc', 'krzew', 'zwis')
    for s in (-1, 1):
        for i, (x0, dl) in enumerate(RABATY):
            if s > 0: x0 = -x0 - dl
            sz = (22, 16, 26, 18)[(i * 3 + (s > 0)) % 4]; n = max(2, round(dl / 10)) if detal > 1 else max(1, round(dl / 75)); x = np.linspace(x0, x0 + dl, n + 1); os_ = lambda x, v: np.column_stack([x, os_szklarni(x) + s * (44 + sz / 2 + v * sz / 2)]); m = OLIWKA_J if (i + (s > 0)) % 3 == 0 else OLIWKA
            v = (-1, 0, 1) if detal > 1 else (-1, 1); b.siec(na_zewnatrz(np.stack([np.column_stack([os_(x, k), 0 * x + Z0 + 2.6 + (.7 if k == 0 else 0)]) for k in v], 1), A(x0 + dl / 2, 7125, -2000)), m)
            if detal < 2: continue
            x = np.linspace(x0, x0 + dl, max(1, round(dl / 60)) + 1); krawez(b, np.r_[os_(x, -1), os_(x[::-1], 1)], 2.2, Z0, Z0 + 3.6, KAMIEN_J, zamknij=True)
            for k in range(max(1, int(dl / 30))):                              # kępa: trzy krzewy różnej wysokości obok siebie
                u = x0 + dl * (k + .5 + .24 * np.sin(5 * i + 3 * k + s)) / max(1, int(dl / 30)); w = .45 * np.sin(2.1 * i + 1.7 * k + 2 * s)
                for j, (du, dv, h) in enumerate(((0, 0, 9.0), (7.5, .34, 6.6), (-6.4, -.38, 5.4))): p = os_(np.array([np.clip(u + du, x0 + 3, x0 + dl - 3)]), np.clip(w + dv, -.62, .62))[0]; D.drzewo(b, p[0], p[1], Z0 + 2.8, h * (1 + .16 * np.sin(i + 2 * k + j)), GAT[(i + k + j) % 4], h * .68)


def szklarnia(b, x0, x1, detal=2):
    """Falista szklarnia: cokół z lampą, mosiężne wręgi co 29,6 m, szyby; w środku chodnik między dwoma szeregami drzew. Obok ścieżka i rabaty, już bez lamp:
    nocą wystarcza im światło zza szkła."""
    n = 32 if detal > 1 else 10; x = np.linspace(x0, x1, n + 1); S = np.column_stack([x, os_szklarni(x)]); w, h = SZKL['szer'], SZKL['wys']; z = Z0 + 2; d = np.gradient(S, axis=0); d = d / np.linalg.norm(d, axis=1, keepdims=True); N = np.column_stack([-d[:, 1], d[:, 0]])
    for s in (-1, 1):                                                          # trawnik pod drzewami, po obu stronach chodnika
        k = (6.2, 18, w) if detal > 1 else (6.2, w); b.siec(na_zewnatrz(np.stack([np.column_stack([S + N * s * v, 0 * x + z + (.8 if v == 18 else 0)]) for v in k], 1), A(0, 7125, -2000)), OLIWKA)
    tasma(b, S, 13, z + .5, POSADZKA); [tasma(b, S, 1.2, z + .8, LAMPA, s * 7.4) for s in (-1, 1)]
    for s in (-1, 1): krawez(b, S + N * s * w, 5, Z0, Z0 + 8, KAMIEN_J, KAMIEN_J, faza=1); tasma(b, S, 7, Z0 + .4, PLYTA_S, s * (w + 7))
    rabaty(b, detal)
    m = 10 if detal > 1 else 4; k = np.linspace(0, PI, m + 1); luk = lambda i, e=0.0: np.column_stack([S[i, 0] - N[i, 0] * (w + e) * np.cos(k), S[i, 1] - N[i, 1] * (w + e) * np.cos(k), Z0 + 8 + (h - 8 + e) * np.sin(k) ** .8])
    P = np.stack([luk(i) for i in range(n + 1)], 0); plaszcz(b, P, SZYBA if detal > 1 else OGROD_S, np.column_stack([S, 0 * x + Z0 + 6]))
    if detal > 1:
        for i in range(0, n + 1, 1): c = luk(i, .8); b.lamana(c, 2.0 if i % 4 else 3.6, 1.6 if i % 4 else 3.0, MOSIADZ_C if i % 4 else KAMIEN_J, gora=np.column_stack([-N[i, 0] * np.cos(k), -N[i, 1] * np.cos(k), np.sin(k)]))
        b.lamana(np.column_stack([S, 0 * x + Z0 + h + 1.2]), 3, 1.6, KAMIEN_J)
    j = np.arange(26 if detal > 1 else 8); xx = x0 + (j + .5) * (x1 - x0) / len(j); g = os_szklarni(xx); GAT = ('platan', 'lipa', 'wisnia', 'lipa', 'pinia', 'platan', 'kwitnace')
    for i, (u, v) in enumerate(zip(xx, g)):
        for s in (-1, 1): D.drzewo(b, u + 6 * s, v + s * (17 + 3 * ((i * 5) % 3 - 1)), z, 19 + 4 * ((i * 7 + s) % 4) / 1.5, GAT[(i * 3 + (s > 0)) % 7])


def zejscie(b, x, g, k, detal=2):
    """Zejście do przejścia pod drogami: niska porcelanowa muszla z mosiężną krawędzią, w środku ciepłe światło schodów. Otwarta ku −y."""
    q = Bufor(); n = 8 if detal > 1 else 4; t = np.linspace(0, PI, n + 1); st = [(-20, 11, 12.5, 3.4), (-2, 11.5, 13, 3.4), (13, 10.6, 9, 2.6), (25, 6.4, .5, -.4)]; P = lambda d: np.stack([np.stack([-(w - d) * np.cos(t), 0 * t + u, z + (h - d) * np.sin(t)], 1) for u, w, h, z in st], 1)
    plaszcz(q, P(0), KAMIEN_J, A(0, 0, -20)); q.siec(na_zewnatrz(P(.9), A(0, 0, -20))[::-1], KAMIEN_C); q.lamana(np.column_stack([-10.7 * np.cos(t), 0 * t - 20.3, 3.4 + 12.1 * np.sin(t)]), 1.8, 1.6, MOSIADZ, gora=(0, 1, 0)); [q.pudlo(*sorted((s * 10, s * 12.2)), -21, 13.5, 0, 3.6, KAMIEN_J, 'z-') for s in (-1, 1)]
    pas(q, -10, 10, -20, 10, .4, GRAFIT); q.kw([[(-8.4, 6, .6), (8.4, 6, .6), (8.4, 6, 9), (-8.4, 6, 9)]], CIEPLE); [pas(q, *sorted((s * 8.2, s * 9.4)), -30, 5, .7, LAMPA) for s in (-1, 1)]
    if detal > 1: [q.pudlo(-8, 8, -14 + i * 4, -13 + i * 4, .4, 1.2 + i * .1, PLYTA_S, 'z-') for i in range(5)]
    b.wstaw(q, [(x, g, Z0, k)])


def jezdnia(b, g, fala, szer, detal, x0=-POL, x1=POL):
    """Droga kołowania: porcelana o ton ciemniejsza od pokładu, w mosiężnym obrzeżu; oś z krótkich lamp wpuszczonych w płytę (z daleka jedna cienka linia)."""
    n = 24 if detal > 1 else 8; x = np.linspace(x0, x1, n + 1); y = g + fala * np.cos(FALA * x); nx = fala * FALA * np.sin(FALA * x); nn = np.sqrt(1 + nx * nx); br = lambda d, z: np.column_stack([x + d * nx / nn, y + d / nn, 0 * x + z])      # normalna ze wzoru: na szwie modułu koniec drogi jest prosty
    b.siec(np.stack([br(-szer / 2, Z0 + .3), br(szer / 2, Z0 + .3)], 1), JEZDNIA); w = .9 if detal > 1 else 1.3; [b.siec(np.stack([br(s * szer / 2 - w, Z0 + .6), br(s * szer / 2 + w, Z0 + .6)], 1), MOSIADZ) for s in (-1, 1)]
    m = 48 if detal > 1 else 12; u = (np.arange(m) - (m - 1) / 2) * (x1 - x0) / m; h = (3.6 if detal > 1 else 9); v = g + fala * np.cos(FALA * u); q = -fala * FALA * np.sin(FALA * u) * h; t = .9 if detal > 1 else 1.3; b.kw(np.stack([np.column_stack([u - h, v - q - t, 0 * u + Z0 + .8]), np.column_stack([u + h, v + q - t, 0 * u + Z0 + .8]), np.column_stack([u + h, v + q + t, 0 * u + Z0 + .8]), np.column_stack([u - h, v - q + t, 0 * u + Z0 + .8])], 1), BURSZTYN)


def wjazdy(b, ktore, odstep, w, detal):
    """Turkusowe strzałki na brzegu drogi, po jednej przed dziobem każdego łoża: którędy wjechać."""
    if detal < 2: return
    for x, g, k, dl, sz, nr in loza(ktore):
        c, s = np.cos(k), np.sin(k); os, bok = A(-c, -s, 0), A(s, -c, 0)
        if g + s * (dl / 2 + odstep + w) < 8470 or ktore != 'dworzec': szewron(b, A(x + c * (dl / 2 + odstep), g + s * (dl / 2 + odstep), Z0 + .9), (os, bok), w, w * .62, w * .32, TURKUS_S)


XP = POL - 14.0                               # przejście pod drogami biegnie przy szwie modułu, w przerwie między grupami łóż
def przejscie(b, g0, g1, detal, fala=0.0):
    """Świetlik przejścia podziemnego w posadzce: szklany pas z mosiężnymi brzegami, statki po nim kołują."""
    g = np.linspace(g0, g1, 3); S = np.column_stack([0 * g + XP, g]); tasma(b, S, 6.5, Z0 + .7, SZKLO_M); [tasma(b, S, 1.0, Z0 + .9, LAMPA, s * 4.2) for s in (-1, 1)]
    return S


def droga_przy(ktore):
    """Oś, fala i szerokość drogi przed dziobami szeregu L albo między szeregami M."""
    if ktore == 'l': n, co, bok, fala, ku, dl, sz, x0 = SZEREGI['l'][0]; return bok + dl / 2 + 14 + 62, fala, 124
    (_, _, b0, fala, _, dl, _, _), (_, _, b1, *_) = SZEREGI['m'][0], SZEREGI['m'][-1]; a, c = b0 + dl / 2, b1 - dl / 2; return (a + c) / 2, fala, min(164, c - a - 24)


def parking_l(detal=2, odmiana=0):
    if detal == 0:
        import daleko; return daleko.parking('l')
    b = nowy(); wstaw_loza(b, 'l', loze_l, detal); jezdnia(b, *droga_przy('l'), detal); wjazdy(b, 'l', 26, 22, detal); przejscie(b, 5470, 5900, detal); zejscie(b, XP - 6, 5432, 0, detal)
    if detal > 1:                                                              # między łożami: długie misy z drzewami i słupy światła; w szerszej przerwie przy szwie obsługa
        n, co, bok, fala, ku, dl, sz, x0 = SZEREGI['l'][0]
        for j in range(n - 1):
            x = x0 + (j + 1 - n / 2) * co; g0 = bok + fala * np.cos(FALA * x)
            for u, dl_ in ((-86, 74), (12, 92), (104, 40)):
                o = oblo(6.5, dl_ / 2, 6, 3) + A(x, g0 + u); b.slup([(o, Z0), (o, Z0 + 4.4)], KAMIEN_J, dol=False, gora=False); b.wielokat(np.column_stack([o * [1, 1], np.full(len(o), Z0 + 4.4)]), OLIWKA)
                for i in range(max(2, int(dl_ / 17))): D.drzewo(b, x + (1.5 if i % 2 else -1.5), g0 + u + (i + .5 - max(2, int(dl_ / 17)) / 2) * 16, Z0 + 4.4, 14 + (i * 5 + j) % 5, ('lipa', 'cyprys', 'pinia')[(i + j) % 3])
            for u in (-134, -37, 71): lampa_slup(b, x, g0 + u, Z0, 28, KLOSZ, 1.5)
    w_przerwach(b, 'l', detal, lambda nr, x: 'lampa' if x < 0 else obsluga)
    return b


def parking_m(detal=2, odmiana=0):
    if detal == 0:
        import daleko; return daleko.parking('m')
    g, fala, szer = droga_przy('m'); b = nowy(); wstaw_loza(b, 'm', loze_m, detal); jezdnia(b, g, fala, szer, detal); wjazdy(b, 'm', 9, 14, detal)
    szklarnia(b, -POL, POL, detal); przejscie(b, 6125, 6900, detal); zejscie(b, XP - 6, 6955, PI, detal); w_przerwach(b, 'm', detal, lambda nr, x: (dystrybutor, obsluga)[nr])
    # chodnik od szklarni do szeregów S
    S = np.column_stack([np.linspace(-POL, POL, 25)] * 2); S[:, 1] = 7285 + 40 * np.cos(FALA * S[:, 0]); tasma(b, S, 22, Z0 + .5, PLYTA_S); tasma(b, S, 1.0, Z0 + .8, LAMPA, 12)
    if detal > 1:
        for x in OSIE_L: lampa_slup(b, x, 6946 + 24 * np.cos(FALA * x), Z0, 24, KLOSZ, 1.4)
    return b


OSIE_L = (np.arange(8) - 3.5) * ZEBRO


def _male(ktore, detal, drogi, co):
    b = nowy(); wstaw_loza(b, ktore, loze_s, detal); [jezdnia(b, g, fala, 92, detal) for g, fala in drogi]; w_przerwach(b, ktore, detal, co)
    if detal > 1: wjazdy(b, ktore, 7, 7, detal)
    return b


def parking_s(detal=2, odmiana=0):
    if detal == 0:
        import daleko; return daleko.parking('s')
    b = _male('s', detal, [(7645, 60), (7975, 60), (8305, 60)], lambda nr, x: ('zejscie', dystrybutor, obsluga)[nr])
    S = np.column_stack([np.linspace(-POL, POL, 25)] * 2); S[:, 1] = 7397 + 39 * np.cos(FALA * S[:, 0]); tasma(b, S, 12, Z0 + .5, PLYTA_S)
    return b


def parking_dworzec(detal=2, odmiana=0):
    if detal == 0:
        import daleko; return daleko.parking('dworzec')
    return _male('dworzec', detal, [(8190, 60)], lambda nr, x: (dystrybutor, 'zejscie')[nr])


def parking_koniec(detal=2, odmiana=0):
    """Zakończenie parkingu (160 m; wolny pokład w +x): droga kołowania od drogi z kosmosu do alei, palmiarnia na końcu szklarni, stacja paliw dla małych
    statków i budka odprawy. Środek przy boku 8300 zostaje na wieżę nadzoru: wokół stopy ma pierścienie świateł i linię ku korytarzowi nalotu."""
    if detal == 0:
        import daleko; return daleko.parking_koniec()
    b = nowy(); pas(b, 6, 62, 5420, 8450, Z0 + .3, JEZDNIA); m = 144 if detal > 1 else 48; g = 5430 + (np.arange(m) + .5) * 3010 / m; h = 3.6 if detal > 1 else 9; pas(b, 33.1, 34.9, g - h, g + h, Z0 + .8, BURSZTYN); [pas(b, x - .9, x + .9, 5420, 8450, Z0 + .6, MOSIADZ) for x in (6, 62)]
    if detal > 1: [oprawa(b, x, u, Z0, BURSZTYN, 5, 3, 2.4, PI / 2) for u in np.arange(5510, 8440, 236.5) for x in (1, 67)]
    # drogi szeregów dochodzą tu do drogi zbiorczej; ostatnia wpada na rondo wokół wieży nadzoru
    n = 24 if detal > 1 else 12; t = np.arange(n) * 2 * PI / n; plaska(b, np.column_stack([74 * np.cos(t), 8300 + 74 * np.sin(t)]), Z0 + .35, JEZDNIA)
    for u, sz, x1 in ((droga_przy('l')[0] - droga_przy('l')[1], 124, 6), (droga_przy('m')[0] - droga_przy('m')[1], droga_przy('m')[2], 6), (7585, 92, 6), (7915, 92, 6), (8245, 92, -48)):
        pas(b, -80, x1, u - sz / 2, u + sz / 2, Z0 + .3, JEZDNIA); [pas(b, -80, x1 - (12 if x1 < 0 else 0), u + s * sz / 2 - .9, u + s * sz / 2 + .9, Z0 + .6, MOSIADZ) for s in (-1, 1)]; v = np.arange(-70.1, x1 + 28 if x1 > 0 else x1 - 8, 19.7); pas(b, v - 3.6, v + 3.6, u - .9, u + .9, Z0 + .8, BURSZTYN)
    # niska ściana końcowa z ławą światła
    for a, c in ((5440, 6060), (6140, 6420), (6600, 6960), (7300, 7560), (7740, 7890)): b.pudlo(70, 78, a, c, Z0, Z0 + 11, KAMIEN_J, 'z-', 2 if detal > 1 else 0); b.pudlo(68.4, 70, a + 6, c - 6, Z0 + 1, Z0 + 3.5, LAMPA, 'x+ z-')
    # palmiarnia: kopuła na bębnie w osi szklarni
    gk = SZKL['bok'] + SZKL['fala'] * np.cos(PI); r, n = 46.0, 24 if detal > 1 else 10; x = -30.0
    b.toczenie((x, gk, Z0), [(r + 9, 0), (r + 9, 3), (r + 3, 4), (r + 3, 15), (r, 16)], [KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN_J], n, gladko=False); b.toczenie((x, gk, Z0), [(r + 3.3, 8), (r + 3.3, 11)], LAMPA, n); t = np.linspace(0, PI / 2, 8 if detal > 1 else 4); b.toczenie((x, gk, Z0 + 16), np.column_stack([np.maximum(r * np.cos(t), 5), 44 * np.sin(t)]), SZYBA if detal > 1 else OGROD_S, n)
    b.toczenie((x, gk, Z0 + 58), [(7, 0), (7, 4), (4, 8), (1, 20)], [MOSIADZ, KAMIEN_J, MOSIADZ], 8, gladko=False); k = np.linspace(0, 2 * PI, 17)[:-1]; b.wielokat(np.column_stack([x + (r - 1) * np.cos(k), gk + (r - 1) * np.sin(k), 0 * k + Z0 + 5]), OLIWKA)
    if detal > 1:
        for a in np.arange(12) * PI / 6: b.lamana(np.column_stack([x + (r + .8) * np.cos(t) * np.cos(a), gk + (r + .8) * np.cos(t) * np.sin(a), Z0 + 16 + 44.8 * np.sin(t)])[:-1], 1.8, 1.5, MOSIADZ_C, gora=np.column_stack([np.cos(t) * np.cos(a), np.cos(t) * np.sin(a), np.sin(t)])[:-1])
        for z in (22, 34): kk = np.linspace(0, 2 * PI, 25)[:-1]; h = r * np.cos(np.arcsin(z / 44)); b.lamana(np.column_stack([x + (h + .6) * np.cos(kk), gk + (h + .6) * np.sin(kk), 0 * kk + Z0 + 16 + z]), 1.2, 1.2, MOSIADZ_C, zamknij=True)
    for i in range(9): a = i * 2.4; q = 34 * np.sqrt((i + .3) / 9); D.drzewo(b, x + q * np.cos(a), gk + q * np.sin(a), Z0 + 5, 40 - q * .55, ('palma', 'daktylowiec', 'palma', 'bananowiec')[i % 4])
    # stacja paliw: dwa zbiorniki kuliste w porcelanowych koszach, pompownia, ramię
    for y in (6200, 6262):
        b.toczenie((-36, y, Z0 + 30), np.column_stack([np.maximum(23 * np.cos(np.linspace(-PI / 2, PI / 2, 9 if detal > 1 else 5)), .01), 23 * np.sin(np.linspace(-PI / 2, PI / 2, 9 if detal > 1 else 5))]), KAMIEN_J, 16 if detal > 1 else 8); b.toczenie((-36, y, Z0), [(27, 0), (27, 6), (22, 8), (22, 17)], [KAMIEN, KAMIEN, MOSIADZ], 14 if detal > 1 else 7, gladko=False); b.toczenie((-36, y, Z0 + 28.5), [(23.4, 0), (23.4, 3)], TURKUS_L, 16 if detal > 1 else 8, gladko=False)
        if detal > 1: a = np.arange(6) * PI / 3; b.prety(np.column_stack([-36 + 26 * np.cos(a), y + 26 * np.sin(a), 0 * a + Z0 + 5]), np.column_stack([-36 + 17 * np.cos(a), y + 17 * np.sin(a), 0 * a + Z0 + 48]), 2.6, 2.6, MOSIADZ)
    b.pudlo(-62, -10, 6318, 6362, Z0, Z0 + 22, TECH, 'z-', 2); b.pudlo(-65, -7, 6315, 6365, Z0 + 22, Z0 + 26, KAMIEN_J, faza=1.5)
    if detal > 1: b.prety(A(-36, 6284, Z0 + 14), A(-36, 6320, Z0 + 14), 5, 5, STAL); b.kw([[(-9.6, 6330, Z0 + 1), (-9.6, 6350, Z0 + 1), (-9.6, 6350, Z0 + 16), (-9.6, 6330, Z0 + 16)]], CIEPLE); b.lamana([(-36, 6262, Z0 + 53), (-20, 6262, Z0 + 60), (0, 6262, Z0 + 46), (4, 6262, Z0 + 30)], 3, 3, STAL)
    # odprawa parkingu przy alei
    q = lambda k, z: (elipsa(30 * k, 46 * k, 20 if detal > 1 else 8, wyk=2.8) + A(-36, 5500), Z0 + z); b.slup([q(1, 0), q(1, 3)], GRANAT, dol=False, gora=False); b.slup([q(.96, 3), q(.96, 7), q(.96, 18), q(.96, 22)], [KAMIEN_J, CIEPLE, KAMIEN_J], dol=False, gora=False); b.slup([q(1.16, 22), q(1.20, 25), q(1.14, 28), q(.66, 35)], [KAMIEN_J, MOSIADZ, KAMIEN_J])
    if detal > 1: P = elipsa(30, 46, 14, wyk=2.8) + A(-36, 5500); b.skrzynie(np.column_stack([P, np.full(len(P), Z0 + 3)]), (1.8, 1.8, 19), MOSIADZ, 'z- z+'); b.slup([(elipsa(33.8, 53, 20, wyk=2.8) + A(-36, 5500), Z0 + 23), (elipsa(33.8, 53, 20, wyk=2.8) + A(-36, 5500), Z0 + 24.4)], LAMPA, dol=False, gora=False)
    # pierścienie naprowadzania wokół stopy wieży i linia ku korytarzowi nalotu: statek schodzący z kosmosu widzi, kto prowadzi ruch
    t = np.arange(n) * 2 * PI / n
    for r, w in ((52, 3.0), (66, 1.8)): tasma(b, np.column_stack([r * np.cos(t), 8300 + r * np.sin(t)]), w, Z0 + .9, BURSZTYN, zamknij=True)
    for s in (-1, 1): pas(b, s * 9 - 1.1, s * 9 + 1.1, 8370, 8448, Z0 + .9, BURSZTYN)
    if detal > 1: [szewron(b, A(0, u, Z0 + .95), (A(0, -1, 0), A(1, 0, 0)), 6.0, 4.4, 2.6, BURSZTYN) for u in (8388, 8408, 8428)]
    return b
