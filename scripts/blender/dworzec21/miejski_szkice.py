# KADRY DWORCA MIEJSKIEGO dla szkicownika: python scripts/blender/dworzec21/miejski_szkice.py ulica [styl=perla] [detal=1] [szer=1400]
# Aleja, sylwety domów i skład ekspresu są tu tylko tłem dla skali.
import sys
import numpy as np
import miejski
import pociag
import szkic
from barwy import *
from miejski_tory import ALEJA, GRUNT, XH, ekspres
from siatka import Bufor


def tlo(domy=True):
    b = Bufor(); b.kw([[(-1600, -118, GRUNT), (1600, -118, GRUNT), (1600, -72, GRUNT), (-1600, -72, GRUNT)]], GRAFIT); b.kw([[(-1600, a, GRUNT - .1), (1600, a, GRUNT - .1), (1600, c, GRUNT - .1), (-1600, c, GRUNT - .1)] for a, c in ((-700, -118), (-72, 900))], KAMIEN_C)
    for g in (-108, -86): x = np.arange(-1600, 1600, 14.0); b.skrzynie(np.column_stack([x, 0 * x + g, 0 * x + GRUNT]), (5, .3, .06), BIEL, 'z-')
    if domy:
        r = np.random.default_rng(3)
        for g0, zn in ((-122, -1), (-66, 1), (115, 1), (-190, -1), (185, 1)):
            x = -1500.0
            while x < 1500:
                w, d, h = r.uniform(34, 60), r.uniform(34, 50), r.uniform(40, 120)
                if not (g0 < 110 and x + w > -304 and x < 304): b.pudlo(x, x + w, min(g0, g0 + zn * d), max(g0, g0 + zn * d), GRUNT, GRUNT + h, KAMIEN_C, 'z-', faza=2)
                x += w + r.uniform(10, 26)
    n = 12; X = np.linspace(-1500, 1500, 101); q = np.where(np.abs(X) < 320, ekspres(np.clip(X, -313, 306)), np.where(X < 0, 5.9, -7.0)); import miejski_tory as T
    P = np.column_stack([X, q]); N = np.tile([0.0, 1.0], (len(X), 1)); T.wzdluz(b, P, N, [(-6, -2.8), (-6, -1), (6, -1), (6, -2.8)], [KAMIEN_J, TOROWISKO, KAMIEN_J, KAMIEN_J], True); return b


def scena(styl='tn', detal=2, domy=True, sklady=True):
    s = Scena(); s.dodaj(tlo(domy), [(0, 0, 0)]); s.dodaj(miejski.dworzec(styl, detal), [(0, 0, 0)])
    try:
        import miejski_kolej as K
        for z in (-1, 1): s.dodaj(K.lacznik(z, detal, styl), [(0, 0, 0)])
        s.dodaj(K.wiadukt(min(detal, 1), styl), [(z * (473 + 118.25 + 236.5 * i), ALEJA, 0) for z in (-1, 1) for i in range(4)])
        if sklady:
            for nr, x in ((0, 0.0), (1, 385.0), (0, -430.0)):
                for m, p in K.sklad_na_torze(nr, x, detal): s.dodaj(m, [p])
    except ImportError: pass
    if sklady:
        cz, wg = Bufor(), Bufor(); cz.wstaw(pociag.czlo(1), [(0, 0, 0, 0, (.42, .67, .36))]); wg.wstaw(pociag.wagon(1), [(0, 0, 0, 0, (.32, .67, .36))])
        for x in (-31, 0, 31): s.dodaj(wg, [(x, float(ekspres(x)), 0)])
        s.dodaj(cz, [(71, float(ekspres(71)), 0)]); s.dodaj(cz, [(-71, float(ekspres(-71)), 0, np.pi)])
    return s


def scena_rampy(styl='tn', detal=2):
    import miejski_kolej as K
    s = Scena(); s.dodaj(tlo(True), [(0, 0, 0)]); s.dodaj(K.rampa_konca(detal, styl), [(0, ALEJA, 0)]); s.dodaj(K.wiadukt(detal, styl), [(-118.25 - 236.5 * i, ALEJA, 0) for i in range(3)]); k = K.kolejka(detal)
    for n, d, ob in K.sklad(): s.dodaj(k[n], [(-150 + d, ALEJA - 2.7, 0, ob)])
    return s


class Scena(szkic.Scena):
    """Duże ściany przy kamerze dzieli drobniej: szkicownik odrzuca ścianę, której choć jeden róg jest za okiem."""
    oko = None

    def gotowe(self, najdluzszy=70.0):
        P, M = super().gotowe(najdluzszy)
        if self.oko is None: return P, M
        for krok, zas in ((24, 260), (6, 60), (1.6, 16)):
            for _ in range(8):
                e = np.linalg.norm(P - np.roll(P, 1, 1), axis=2).max(1); o = np.asarray(self.oko, np.float32); d = np.linalg.norm(np.maximum(np.maximum(P.min(1) - o, o - P.max(1)), 0), axis=1); w = (e > krok) & (d < zas)
                if not w.any(): break
                q = Scena(); q.p, q.m = [P[w]], [M[w]]; A, B = szkic.Scena.gotowe(q, max(krok, float(e[w].max()) * .55)); P, M = np.concatenate([P[~w], A]), np.concatenate([M[~w], B])
        return P, M


KADRY = {
    'ulica': ((-95, -112, -30.5), (20, -40, 22), 72), 'ulica-dal': ((-420, -84, -20), (60, -50, 40), 40), 'lot': ((-430, -520, 330), (10, 0, 10), 42), 'lot-tyl': ((420, 520, 260), (0, 0, 10), 42), 'peron': ((-118, -33, 3.2), (40, -8, 14), 78),
    'peron-ekspres': ((128, 40, 6.0), (-20, 0, 18), 78), 'hol': ((-34, -52, -29.5), (14, -26, -10), 82), 'skrzyzowanie': ((-30, 30, 4.0), (10, -44, 34), 88), 'wieza': ((330, -150, 20), (180, -40, 60), 60), 'czolo': ((-330, -130, 40), (-160, -10, 15), 50), 'front': ((0, -420, 40), (0, 0, 40), 45),
    'rampa': ((330, -160, 14), (120, -97, -14), 60), 'rampa-ulica': ((205, -108, -30.6), (290, -97, -26), 60), 'pociag': ((-60, -122, 9), (-120, -98, 0), 55), 'wiadukt': ((-20, -116, -31), (-150, -95, -8), 70),
    'zegar': ((120, -330, 120), (180, -48, 120), 40), 'tyl': ((330, 230, 90), (90, 20, 40), 60), 'dach': ((-120, -190, 150), (60, 0, 40), 60),
    '12km': ((-7200, -8400, 4600), (0, 0, 40), 8.0), 'plac': ((-130, 108, -24), (20, 58, 30), 78), 'luk': ((520, -190, 60), (250, -60, -5), 50), 'brama': ((262, -104, 10), (170, -50, 8), 60)}
if __name__ == '__main__':
    q = [a for a in sys.argv[1:] if '=' not in a]; o = dict(a.split('=') for a in sys.argv[1:] if '=' in a); st, d = o.get('styl', 'tn'), int(o.get('detal', 2)); s = scena_rampy(st, d) if q[0].startswith('rampa') else scena(st, d)
    for k in q: oko, cel, fov = KADRY[k]; s.oko = oko; szkic.rysuj(s, oko, cel, fov, int(o.get('szer', 1400)), plik=f'miejski-{"" if st == "tn" else st + "-"}{k}' + ('' if d == 2 else f'-{d}'), szyby=o.get('szyby') == '1', nadprobka=int(o.get('np', 2)))
