# -*- coding: utf-8 -*-
# CO NA CO WCHODZI w modelach: ławki, słupki świetlne, rowery, ludzie, rabaty, drzewa, baseny. Bez Blendera, ułamek sekundy na model. Udział to część
# rzutu jednej rzeczy zakryta drugą. Uruchom po zmianie przepisu; lampa w ławce i pień w leżaku to najczęstsze błędy.
#   python scripts/blender/biura-miasta/bezblendera/kolizje.py [nazwa…]
import math, sys, time
from wspolne import spis, Siatka, Los, ROLE
import rysik, wnetrza, modele, dom  # noqa: E401
from pietra import Wysoki

Z = []
def rog(S, P, z): return [tuple(S.M @ (x, y, z)) for x, y in P]
def pr(x0, x1, y0, y1): return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
def dodaj(b, co, P, z, h):
    Q = rog(b.S, P, z); Z.append((co, [(q[0], q[1]) for q in Q], Q[0][2], Q[0][2] + h))
def owin(kl, nazwa, zapis):
    st = getattr(kl, nazwa, None)
    if st is None: return
    def f(self, *a, **k):
        if not self.dal: zapis(self, *a, **k)
        return st(self, *a, **k)
    setattr(kl, nazwa, f)
def obr(x, y, kat, a, b): c, s = math.cos(kat), math.sin(kat); return [(x + c * u - s * v, y + s * u + c * v) for u, v in pr(-a, a, -b, b)]
owin(modele.Model, 'lawka', lambda s, x, y, kat=0.0, dl=2.0: dodaj(s, 'ławka', obr(x, y, kat, dl / 2, .24), .14, .46))
owin(modele.Model, 'rowery', lambda s, x, y, n, los, kat=0.0: dodaj(s, 'rowery', [(x + math.cos(kat) * u - math.sin(kat) * v, y + math.sin(kat) * u + math.cos(kat) * v) for u, v in pr(-.2, .62 * (n - 1) + .2, -.8, .8)], .14, 1.0))
owin(wnetrza.Biuro, 'kinkiet', lambda s, x, y, z, h=.8, moc=2.4: dodaj(s, 'słupek', obr(x, y, 0, .09, .09), z, h))
owin(wnetrza.Biuro, 'osoba', lambda s, x, y, z, kat, los, **k: dodaj(s, 'siedzący' if k.get('siedzi') else 'człowiek', obr(x, y, kat, .22, .22), z, 1.7))
owin(modele.Model, 'rabata', lambda s, x0, x1, y0, y1, los, drzew=1, H=6.0, R=1.9, z=.14, kwiat=None: dodaj(s, 'rabata', pr(x0, x1, y0, y1), z, .4))
owin(wnetrza.Biuro, 'donica', lambda s, x, y, z, los, dl=1.7, sz=.6, kat=0.0, h=.5, kwiat=None: dodaj(s, 'donica', obr(x, y, kat, dl / 2, sz / 2), z, h))
owin(rysik.Rysik if hasattr(rysik, 'Rysik') else wnetrza.Biuro, 'drzewo', lambda s, x, y, z, H, R, los, **k: dodaj(s, 'pień', obr(x, y, 0, .16, .16), z, 3.0))
owin(rysik.Rysik if hasattr(rysik, 'Rysik') else wnetrza.Biuro, 'palma', lambda s, x, y, z, H, R, los: dodaj(s, 'pień', obr(x, y, 0, .16, .16), z, 3.0))
for n in ('lezak',): owin(dom.Dom, n, lambda s, x, y, z, kat, k, los, osoba=False: dodaj(s, 'leżak', obr(x, y, kat, .95, .35), z, .5))
owin(dom.Dom, 'cyprys', lambda s, x, y, z, H, los, R=None: dodaj(s, 'cyprys', obr(x, y, 0, .35, .35), z, 3.0))
owin(dom.Dom, 'woda', lambda s, P, z, *a, **k: dodaj(s, 'woda', P, z, .2))
owin(dom.Dom, 'zywoplot', lambda s, x0, x1, y0, y1, z, h, los: dodaj(s, 'żywopłot', pr(x0, x1, y0, y1), z, h))
owin(dom.Dom, 'parasol', lambda s, x, y, z, k, R=1.5: dodaj(s, 'parasol', obr(x, y, 0, .06, .06), z, 2.3))
def w_srodku(P, x, y):
    w = False; j = len(P) - 1
    for i in range(len(P)):
        (xi, yi), (xj, yj) = P[i], P[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi: w = not w
        j = i
    return w
def probki(P, n=5): (a, b, c, d) = P if len(P) == 4 else (P[0], P[len(P) // 4], P[len(P) // 2], P[3 * len(P) // 4]); return [tuple((a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c[k] * u) * v for k in (0, 1)) for u in [i / (n - 1) for i in range(n)] for v in [i / (n - 1) for i in range(n)]]
DOZWOLONE = {frozenset(p) for p in (('siedzący', 'ławka'), ('siedzący', 'leżak'), ('rabata', 'pień'), ('donica', 'pień'), ('siedzący', 'siedzący'), ('siedzący', 'pień'), ('żywopłot', 'żywopłot'), ('siedzący', 'donica'))}
razem = 0
for nazwa in (sys.argv[1:] or list(spis.MODELE)):
    FUN, KW, RZUT, *_ = spis.MODELE[nazwa]; Z.clear(); t = time.time(); S = Siatka(); S.role = ROLE; S.FID = []; S.daleka = False; m = Wysoki(S, Los('biura-tn', nazwa), False); FUN(m, **KW); kom = {}; zle = {}
    for i, (co, P, z0, z1) in enumerate(Z):
        X = [p[0] for p in P]; Y = [p[1] for p in P]
        for a in range(int(min(X) // 3), int(max(X) // 3) + 1):
            for c in range(int(min(Y) // 3), int(max(Y) // 3) + 1): kom.setdefault((a, c), []).append(i)
    pary = {(i, j) for l in kom.values() for i in l for j in l if i < j}
    for i, j in pary:
        A, B = Z[i], Z[j]
        if min(A[3], B[3]) - max(A[2], B[2]) < .05 or frozenset((A[0], B[0])) in DOZWOLONE: continue
        ile = sum(w_srodku(B[1], *p) for p in probki(A[1])) / 25; ile = max(ile, sum(w_srodku(A[1], *p) for p in probki(B[1])) / 25)
        if ile > .06: zle.setdefault(' w '.join(sorted((A[0], B[0]))), []).append((round(sum(p[0] for p in A[1]) / len(A[1]), 1), round(sum(p[1] for p in A[1]) / len(A[1]), 1), round(A[2], 1), round(ile, 2)))
    n = sum(map(len, zle.values())); razem += n; print(f'{nazwa}: rzeczy {len(Z)}, kolizji {n}, {time.time() - t:.1f} s'); [print('   ', k, len(v), v[:5]) for k, v in sorted(zle.items(), key=lambda q: -len(q[1]))]
print('razem kolizji', razem)
