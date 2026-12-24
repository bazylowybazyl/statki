# PALMA NOVA W GRZE · MORZE: tory całej spadającej wody wprost z modułów projektu (palma, zapadlisko, zycie), bez Blendera.
# Moduły projektu biegną na atrapach z miasto_numpy.py, a tu podsłuchujemy ich wywołania: `Kurtyny.dodaj`, `wstega` i `mgla`.
# → tory(): lista { rodzaj, S (n × 2: x, g), N (n × 2: dokąd odsuwa się woda), tor (k × 2: odsunięcie, wysokość), dl (n: metry wzdłuż) }
#   smugi(): lista { rodzaj, tor (k × 3: x, g, h), szer (k: pół szerokości), nr, sila };  kule(): [(rodzaj, x, g, h, promień)]
import numpy as np
from wspolne import PROJEKT  # noqa: F401  (ścieżki)
import miasto_numpy as MN

_W = None
LUSTRA = {}                                          # nazwa siatki poziomej wody → wierzchołki (n, 3) w planie i trójkąty


def _zbierz():
    global _W
    if _W is not None: return _W
    MN.atrapy()
    import przyroda as P, palma, zapadlisko, zycie
    T, S, K = [], [], []; etap = ['']; import baza
    siatka = baza.siatka

    def podsluch(nazwa, v, idx, *a, **k):
        if nazwa == 'PN lustra zatok': LUSTRA[nazwa] = (np.stack(P.ze_sceny(np.asarray(v, float)), -1), np.asarray(idx).reshape(-1, 3))
        return siatka(nazwa, v, idx, *a, **k)
    baza.siatka = podsluch
    stare = palma.Kurtyny.dodaj

    def dodaj(self, Sx, N, tor, dl):
        T.append(dict(rodzaj=etap[0], S=np.array(Sx, float), N=np.array(N, float), tor=np.array(tor, float), dl=np.array(dl, float))); return stare(self, Sx, N, tor, dl)

    def wstega(tor, szer, nr, sila=.95, krok=14.0):
        tor = np.array(tor, float); S.append(dict(rodzaj=etap[0], tor=tor, szer=np.broadcast_to(np.asarray(szer, float), (len(tor),)).copy(), nr=int(nr), sila=float(sila))); return np.zeros((1, 3)), np.zeros((1, 3)), np.zeros((0, 3), int)

    def mgla(kule, sila=.42):
        for c, r in kule: x, g, h = P.ze_sceny(np.array([float(q) for q in c])); K.append((etap[0], float(x), float(g), float(h), float(r)))

    palma.Kurtyny.dodaj = dodaj
    for m in (zapadlisko, getattr(zycie, 'Z', zapadlisko)): m.wstega = wstega; m.mgla = mgla; m.woda_spada = lambda *a, **k: None
    for n, f in (('prog', palma.zatoki), ('lisc', lambda: _bez_zatok(palma)), ('pien', palma.pien), ('kurtyna', zapadlisko.kurtyna), ('welon', zycie.wodospady)): etap[0] = n; f()
    # potoki to dalsze numery wstęg z `wodospady`
    for q in S:
        if q['rodzaj'] == 'welon' and q['nr'] >= 20: q['rodzaj'] = 'potok'
        elif q['rodzaj'] == 'kurtyna' and q['nr'] >= 12: q['rodzaj'] = 'kaskada'
    _W = (T, S, K); return _W


def _bez_zatok(palma):
    z = palma.zatoki; palma.zatoki = lambda: None
    try: palma.mury()
    finally: palma.zatoki = z


def tory(): return _zbierz()[0]
def smugi(): return _zbierz()[1]
def kule(): return _zbierz()[2]


if __name__ == '__main__':
    from collections import Counter
    T, S, K = _zbierz()
    for r in ('prog', 'lisc', 'pien'):
        q = [t for t in T if t['rodzaj'] == r]; print(r, len(q), 'torów, punktów', sum(len(t['S']) for t in q), 'długość', round(sum(np.ptp(t['dl']) for t in q)), 'm, profil', Counter(len(t['tor']) for t in q))
    for r in ('kurtyna', 'kaskada', 'welon', 'potok'):
        q = [t for t in S if t['rodzaj'] == r]; print(r, len(q), 'smug, punktów', [len(t['tor']) for t in q][:12], 'h', [(round(t['tor'][0, 2]), round(t['tor'][-1, 2])) for t in q][:4], 'g', [(round(t['tor'][0, 1]), round(t['tor'][-1, 1])) for t in q][:4])
    print('mgła', len(K), Counter(k[0] for k in K), K[:2], K[-2:])
