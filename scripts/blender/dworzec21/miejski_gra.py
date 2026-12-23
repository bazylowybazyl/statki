# DWORZEC MIEJSKI W GRZE: części do eksportu z modeli `miejski*.py` i trasa kolejki (src/game/dworzec21/kolejka21.json).
#
# Model powstał w osiach planu miasta (x wzdłuż lotu, g w głąb miasta), a te z wysokością są lewoskrętne. Gra stawia moduły w osiach
# prawoskrętnych, więc każda część jest tu odbita w x. Wiadukt kolejki biegnie nad prawdziwą aleją planu, która lekko skręca: wszystko dalej
# niż 168 m od środka przesuwa się w g za jej osią.   python scripts/blender/dworzec21/miejski_gra.py      zapisuje trasę kolejki
import json
import numpy as np
import miejski as M
import miejski_kolej as K
from miejski_tory import ALEJA, ekspres, os_punkty, tory, wzdluz
from siatka import PI, Bufor, _norm
from barwy import *
from wymiary import REPO

# Oś alei z planu Terra Novy względem przystanku [x, g]; gra sprawdza zgodność w teście `dworzec21Miejski`.
OS_ALEI = np.array([(-1574.9, -135.4), (-1482.2, -129.3), (-1389.5, -123.2), (-1296.9, -117.1), (-1204.5, -111.3), (-1112.1, -106.0), (-1020, -101.2), (-928.1, -97.1), (-836.4, -93.8), (-744.9, -91.3), (-653.8, -89.7), (-563, -88.9), (-472.6, -89.0), (-382.5, -89.7), (-292.8, -91.0), (-203.6, -92.8), (-114.7, -94.9), (-26.4, -97.1), (61.5, -99.3), (148.8, -101.3), (235.7, -102.7), (322, -103.6), (407.8, -103.6), (493, -102.7), (577.7, -100.6), (661.8, -97.3), (745.4, -92.7), (828.3, -86.7), (910.8, -79.3), (992.6, -70.6), (1073.9, -60.6), (1154.6, -49.4), (1234.8, -37.2), (1314.4, -24.2), (1393.6, -10.5), (1472.2, 3.5), (1550.3, 17.7)])
_X = np.arange(-1520, 1521, 2.0); _G = np.interp(_X, *OS_ALEI.T); _j = np.hanning(61); _G = np.convolve(np.pad(_G, 30, 'edge'), _j / _j.sum(), 'valid'); MODULOW = 2; KONIEC = 473.0 + MODULOW * K.MODUL; TOR = (-198.3, 195.7)


def skret(x):
    """Przesunięcie w g za osią alei: zero w hali, pełne od końca łuku."""
    x = np.asarray(x, float); t = np.clip((np.abs(x) - 175) / 230, 0, 1); return (np.interp(x, _X, _G) - ALEJA) * t * t * (3 - 2 * t)


def za_aleja(b):
    """Przesuwa całą bryłę za aleją i poprawia normalne."""
    for i in range(len(b.p)):
        P, N = b.p[i].copy(), b.n[i].copy(); x = P[..., 0]; f = (skret(x + 1) - skret(x - 1)) / 2; P[..., 1] += skret(x); N[..., 0] -= f * N[..., 1]; b.p[i], b.n[i] = P, _norm(N)
    b.drzewa = [(q[0], q[1] + float(skret(q[0])), *q[2:]) for q in b.drzewa]; return b


def linia(styl, detal, strona):
    """Pół linii kolejki: łuk od hali, moduły wiaduktu i rampa z portalem."""
    b = Bufor(); b.wstaw(K.lacznik(strona, detal, styl), [(0, 0, 0)]); w = K.wiadukt(detal, styl); b.wstaw(w, [(strona * (473 + (i + .5) * K.MODUL), ALEJA, 0) for i in range(MODULOW)]); b.wstaw(K.rampa_konca(detal, styl), [(strona * KONIEC, ALEJA, 0, 0 if strona > 0 else PI)]); return za_aleja(b).lustro()


def tor(detal=2):
    """Podtorze ekspresu przez halę: zastępuje odcinki estakady z planu, bo ich podpory stałyby w holu."""
    b = Bufor(); P = np.unique(np.concatenate([np.arange(TOR[0], TOR[1], 14.0), [TOR[1]]])); Q = np.column_stack([P, ekspres(P)]); t = _norm(np.column_stack([np.ones(len(P)), np.gradient(Q[:, 1], P)])); N = np.column_stack([-t[:, 1], t[:, 0]])
    wzdluz(b, Q, N, [(-6, -.05), (-6, -2.7), (6, -2.7), (6, -.05)], [KAMIEN_J, KAMIEN_J, KAMIEN_J, TOROWISKO], zamkniety=True)
    for s in (-1, 1): wzdluz(b, Q, N, [(s * 5.75 - .25, -.05), (s * 5.75 - .25, .9), (s * 5.75 + .25, .9), (s * 5.75 + .25, -.05)][::-1], [KAMIEN_J, MOSIADZ, KAMIEN_J]); wzdluz(b, Q, N, [(s * 2.6 - .22, 0), (s * 2.6 + .22, 0)], CYJAN)
    wzdluz(b, Q, N, [(-1.7, -.05), (-1.3, .7), (1.3, .7), (1.7, -.05)], [STAL, GRAFIT, STAL]); return b.lustro()


def czesci():
    r = {}
    for s in ('tn', 'perla'):
        r['miejski-' + s] = lambda s=s: [M.dworzec(s, d).lustro() for d in (2, 1, 0)]
        for z, n in ((1, 'a'), (-1, 'b')): r[f'miejski-linia-{s}-{n}'] = lambda s=s, z=z: [linia(s, d, z) for d in (2, 1, 0)]
    r['miejski-tor'] = lambda: [tor(), tor()]
    for n in ('czlo', 'srodek'): r['kolejka-' + n] = lambda n=n: [getattr(K, n)(d) for d in (2, 1, 0)]
    return r


def zegary():
    d = json.loads((REPO / 'src/game/dworzec21/miejski.json').read_text(encoding='utf-8'))['zegary']; return {'miejski-' + s: [dict(x=-q['x'], g=q['g'], z=q['z'], r=q['r'], kat=-q['kat']) for q in d[s]] for s in d}


def trasa():
    """Osie obu torów kolejki [x, g, z] w osiach planu, od portalu do portalu, w kierunku jazdy (prawostronnie)."""
    P, N = os_punkty(-KONIEC - 330, KONIEC + 330, 8.0); g = P[:, 1] + skret(P[:, 0]); f = np.gradient(g, P[:, 0]); n = _norm(np.column_stack([-f, np.ones(len(P))])); z = np.array([float(K.rampa_z(max(0, abs(x) - KONIEC))) for x in P[:, 0]]); w = []
    for s in (-1, 1): w.append(np.round(np.column_stack([P[:, 0] + n[:, 0] * s * 2.7, g + n[:, 1] * s * 2.7, z]), 3))
    return [w[0], w[1][::-1]]


if __name__ == '__main__':
    t = trasa(); p = REPO / 'src/game/dworzec21/kolejka21.json'
    p.write_text(json.dumps(dict(opis='Trasa kolejki alejowej przez dworzec miejski: [x, g, z] w osiach planu miasta względem przystanku, w kierunku jazdy. Zapisuje `python scripts/blender/dworzec21/miejski_gra.py`.', os=np.round(OS_ALEI, 1).tolist(), tory=[q.tolist() for q in t]), ensure_ascii=False) + '\n', encoding='utf-8', newline='\n'); print(p.stat().st_size, [len(q) for q in t], t[0][0], t[0][-1])
    for q in t: d = np.linalg.norm(np.diff(q, axis=0), axis=1); print('odcinki', d.min(), d.max())
