# PALMA NOVA W GRZE · MORZE: dane gruntu, wody, wodospadów i podłóg świetlnych dla gry. Czysty numpy, bez Blendera, ok. minuty (drugi raz 20 s).
#   python scripts/blender/tor21/miasto-b/morze/wypiek.py     → assets/terra-nova/miasto-b/morze.json, morze-mapy.bin, morze-siatki.bin
#                                                               i tests/helpers/miastoBPodlogi.json (próbki barwy podłóg dla testu)
# Uruchom po każdej podmianie plików projektu. Kształty biorą się wprost z uklad.py, palma.py, zapadlisko.py, zycie.py i swiatla.py.
#
# morze-mapy.bin (gzip): warstwy rastra 12 m z `morze.json: mapy.warstwy`, wiersze po g, w wierszu różnice w x; i2 albo u1.
#   grunt [dm]  brzeg [dm od linii wody, + ląd]  piasek [m szerokości plaży]  plac [0…255]  gory [0…255: dżungla i skała]  zaslona [0…255: ile nieba widać]
# morze-siatki.bin (gzip): lustra zatok i siatki podłóg, float32 / uint16 / uint32, zakresy w `morze.json`.
import gzip
import json
import math
import sys
import time
import numpy as np
from wspolne import KR, X0, G0, NX, NY, KORZEN, ROBOCZE, WYNIK, rozmyj, siatka_mapy
import tory_wody as TW
import lustra
import podlogi_dane as PD
import uklad as U
from uklad import gladko

T0 = time.time()
def log(*a): print(f'[morze {time.time() - T0:5.1f} s]', *a, flush=True)


def _pasami(f, X, G, krok=64): return np.concatenate([f(X[a:a + krok], G[a:a + krok]) for a in range(0, len(X), krok)])


def rastry():
    """Warstwy gruntu z rastra projektu (`mapy.py`, to samo oczko i początek), poprawione tam, gdzie gra ma osobne siatki."""
    import mapy, teren
    M = mapy.mapy(); assert (mapy.KR, mapy.X0, mapy.G0) == (KR, X0, G0); x, g = siatka_mapy(); X, G = np.meshgrid(x, g); w = lambda k: M[k][:NY, :NX].astype(float)
    # w palmie `H` niesie piętra liści: grunt gry to samo morze i niskie plaże, resztę daje część „palma”
    L, S, W, H = w('L'), w('S'), w('W'), w('H'); p = np.hypot(X - U.PALMA[0], G - U.PALMA[1]) < 3330; j, i = np.nonzero(p); H[j, i] = np.concatenate([U.wysokosc_gruntu(x[i[a:a + 60000]], g[j[a:a + 60000]]) for a in range(0, len(i), 60000)])
    q, d = U.zapad_q(X, G), U.zapad(X, G) > 0; log('mapy projektu')
    # plaża wychodzi z wody łagodnie zamiast metrowym progiem, dno jest wszędzie pod lustrem
    H = np.where(L > 0, np.where(L < 12, np.minimum(H, U.H_WODY + .15 + .17 * L), H), U.H_WODY)
    # Zapadlisko, lej parku i brzeg przy kanale wycina materiał wzorem (`grunt.js`), więc raster biegnie pod nimi płasko: żaden poziom kafli nie ma tam urwiska
    H = np.where(d | (q < 1), U.H_BULWARU + 4, H); H = np.where(np.hypot(X - U.LEJ['s'][0], G - U.LEJ['s'][1]) < U.LEJ['r'] + 60, U.H_WODY, H)
    for n in PD.NAZWY:                                                             # pod podłogą grunt schodzi niżej, żeby na dalszych poziomach nic jej nie przebiło
        if n in ('lodzik', 'przystan', 'zagiel'): continue
        a, b, c, e = PD.zakres(n); s = (slice(max(0, int((c - G0) / KR)), int((e - G0) / KR) + 2), slice(max(0, int((a - X0) / KR)), int((b - X0) / KR) + 2)); H[s] -= 4 * gladko(13, 27, PD.brzeg(n, X[s], G[s]))
    log('grunt')
    ob = (G > U.G_GROBLI - 40) & (G < 7600); plac = np.zeros(X.shape)
    for a in range(0, NY, 64): z = slice(a, a + 64); plac[z] = teren.plac(X[z], G[z])
    sasiad = np.zeros(X.shape, bool)                                               # brzegi placów z próbek co 4 m, więc krawędź nie ma schodków
    for dj, di in ((0, 1), (1, 0), (1, 1), (1, -1)): r = np.roll(plac, (dj, di), (0, 1)) != plac; sasiad |= r | np.roll(r, (-dj, -di), (0, 1))
    j, i = np.nonzero(sasiad & ob); s = np.zeros(len(j))
    for a in (-4.0, 0.0, 4.0):
        for b in (-4.0, 0.0, 4.0): s += np.concatenate([teren.plac(x[i[k:k + 90000]] + a, g[j[k:k + 90000]] + b) for k in range(0, len(i), 90000)])
    plac[j, i] = s / 9; log('place', len(j))
    gory = gladko(14, 60, W * (L > 120)); z = H; k = np.zeros(X.shape)
    for r, waga in ((5, .30), (18, .35), (60, .35)): k += waga * np.maximum(rozmyj(z, r) - z, 0) / (r * KR * .22)
    ao = np.clip(np.exp(-1.5 * k), .25, 1); log('zasłonięcie nieba')
    return dict(grunt=np.rint(np.clip(H, -3000, 3000) * 10).astype(np.int16), brzeg=np.rint(np.clip(L, -3000, 3000) * 10).astype(np.int16), piasek=np.rint(np.clip(S, 0, 255)).astype(np.uint8), plac=np.rint(plac * 255).astype(np.uint8), gory=np.rint(gory * 255).astype(np.uint8), zaslona=np.rint(ao * 255).astype(np.uint8))


def _r(a, n=2): return np.round(np.asarray(a, float), n).tolist()


def _rzadziej(t):
    """Tor kurtyny: punkty wzdłuż progu co ok. 16 m (zawsze oba końce), bez zmiany kształtu."""
    d = t['dl'] - t['dl'][0]; n = max(2, int(round(d[-1] / 16.0)) + 1); q = np.linspace(0, d[-1], n) if len(d) > n else d; f = lambda a: np.stack([np.interp(q, d, a[:, k]) for k in range(a.shape[1])], 1); N = f(t['N']); N /= np.linalg.norm(N, axis=1, keepdims=True); return f(t['S']), N, q


def kaskada():
    """Trzy liny kaskady w korytach modelu (`zapadlisko/kurtyna.py: niecki`): płasko do krawędzi półki, łukiem przed murem na następną. Tor z projektu
    spadał w połowie półki, przez posadzkę: w grze gzyms wystaje 118 m przed mur. Oś koryta to promień elipsy przy kącie Kurtyny."""
    A0 = U.KURTYNA[0]; o = np.array(U.punkt_zapadu(1.0, A0), float); T = np.array([-U.ZAPAD['a'] * math.sin(A0), U.ZAPAD['b'] * math.cos(A0)]); T /= np.linalg.norm(T); N = np.array([T[1], -T[0]]); N *= np.sign(N @ (o - np.array(U.punkt_zapadu(.5, A0), float)))
    glab = lambda q: float((np.array(U.punkt_zapadu(q, A0), float) - o) @ N); d = np.array(U.punkt_zapadu(.5, A0), float) - o; W = []
    for nr, bok in enumerate((-58.0, 0.0, 58.0)):
        P, w = [], []; p = lambda y, h, sz: (P.append([*(o + d * (y / float(d @ N)) + T * bok + 0 * N), h]), w.append(sz)); y = -121.0
        for i, h in enumerate([q[1] for q in U.PIETRA[:3]]):
            k = glab(U.PIETRA[i + 1][0] - .034) + 3; dol = U.PIETRA[i + 1][1] + (2.2 if i < 2 else 4.4); p(y, h + 2.2, 44); p(k, h + 2.0, 44); p(k - 9, h - 4, 44)
            for a, b in ((20, .05), (31, .22), (39, .55), (45, 1)): p(k - a, h - 4 + (dol - h + 4) * b, 46 + 5 * b)
            y = k - 78
        p(y, U.PIETRA[3][1] + 4.4, 44); W.append(dict(r='kaskada', p=_r(P, 1), w=_r(w, 1), nr=12 + nr, sila=.95))
    return W


def wodospady():
    """Tory wody dla `wodospady.js`: kurtyny (próg, liść, pień) i smugi (Welon, Kurtyna, kaskada, potoki) oraz miejsca mgły."""
    K, S = [], []
    for t in TW.tory(): s, n, q = _rzadziej(t); K.append(dict(r=t['rodzaj'], s=_r(s, 2), n=_r(n, 4), t=_r(t['tor'], 2), d=_r(q, 1)))
    for t in TW.smugi():
        if t['rodzaj'] == 'kaskada': continue
        P, w = t['tor'], t['szer']; k = slice(None, None, 3) if t['rodzaj'] == 'welon' else slice(None); P, w = np.concatenate([P[k], P[-1:]]) if t['rodzaj'] == 'welon' else P, np.concatenate([w[k], w[-1:]]) if t['rodzaj'] == 'welon' else w
        S.append(dict(r=t['rodzaj'], p=_r(P, 1), w=_r(w, 1), nr=t['nr'], sila=t['sila']))
    S += kaskada()
    # porcelanowy wlot tunelu kolejki rozcina Kurtynę (`bryly_kolejki.kolnierz`), a z leja w parku idzie pył
    import kolejka as F
    P, _, _, Up = F.ramka(F.s_zn('kurtyna') - 70); c = np.asarray(P, float).ravel() - 8 * np.asarray(Up, float).ravel(); x, g = U.LEJ['s']; M = [[k, *_r(v, 1)] for k, *v in TW.kule()]
    M += [['lej', *_r([x + 150 * math.cos(f), g + 150 * math.sin(f), 10 - 34 * (i % 3), 44 + 12 * (i % 2)], 1)] for i, f in enumerate(np.linspace(0, 6.1, 15))]
    return dict(kurtyny=K, smugi=S, mgla=M, kolnierz=_r([*c, 74.0], 1))


def main():
    WYNIK.mkdir(parents=True, exist_ok=True); ROBOCZE.mkdir(parents=True, exist_ok=True)
    wody = wodospady(); log(f'{len(wody["kurtyny"])} kurtyn, {len(wody["smugi"])} smug'); B, warstwy, R = b'', [], rastry()
    for n, a in R.items(): r = a.copy(); r[:, 1:] = a[:, 1:] - a[:, :-1]; b = r.tobytes(); warstwy.append(dict(nazwa=n, typ='i2' if a.dtype == np.int16 else 'u1', od=len(B))); B += b
    m = gzip.compress(B, 9, mtime=0); (WYNIK / 'morze-mapy.bin').write_bytes(m); log(f'morze-mapy.bin {len(m) / 1e6:.2f} MB')
    B = b''
    def dopisz(a):
        nonlocal B
        B += b'\0' * (-len(B) % 4); o = len(B); B += a.tobytes(); return [o, int(a.size)]
    V, F = TW.LUSTRA['PN lustra zatok']; W = lustra.sklej(V, F); P = W.reshape(-1, 3); lu = dict(poz=dopisz(P.astype('<f4')), trojkaty=len(W), pole=round(lustra.pole(W)))
    podl = []
    for n in PD.NAZWY: V, T = PD.siatka(n); q = PD.opis(n); q.update(wierzcholki=dopisz(V.astype('<f4')), trojkaty=dopisz(T.astype('<u4'))); podl.append(q)
    b = gzip.compress(B, 9, mtime=0); (WYNIK / 'morze-siatki.bin').write_bytes(b); log(f'morze-siatki.bin {len(b) / 1e6:.2f} MB, lustra {len(W)} tr., podłogi {sum(q["trojkaty"][1] // 3 for q in podl)} tr.')
    z = U.ZAPAD
    d = dict(jednostki='m; x, g, h planu z uklad.py', mapy=dict(plik='morze-mapy.bin', krok=KR, x0=X0, g0=G0, nx=NX, ny=NY, warstwy=warstwy), siatki='morze-siatki.bin', lustra=lu, podlogi=podl, wodospady=wody,
             stale=dict(woda=U.H_WODY, dh=U.DH, lej=[*U.LEJ['s'], U.LEJ['r'] + 4], grobla=[U.G_GROBLI, *U.X_GROBLI], zapad=[z['x'], z['g'], z['a'], z['b']], dnoQ=U.PIETRA[-1][0], palma=[*map(float, U.PALMA), U.R_ZATOKI], takt=PD.W.TAKT, mocNocy=PD.W.MOC_NOCY, mocDnia=PD.W.MOC_DNIA, szczyt=PD.W.MOC_SZCZYTU, fuga=PD.W.FUGA, plyta=PD.W.PLYTA))
    s = json.dumps(d, ensure_ascii=False, separators=(',', ':'), default=float); (WYNIK / 'morze.json').write_text(s, encoding='utf-8', newline='\n'); log(f'morze.json {len(s) // 1024} kB')
    pr = json.dumps(PD.probki(40), separators=(',', ':')); (KORZEN / 'tests/helpers/miastoBPodlogi.json').write_text(pr, encoding='utf-8', newline='\n'); log(f'próbki barwy {len(pr) // 1024} kB')


if __name__ == '__main__': main()
