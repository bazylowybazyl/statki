"""Poszycie i wnęki w skali fregaty. Kształty pochodzą z warsztatu Aquili, tu są tylko rozmiary i układ detalu.

Okna mają ten sam rozmiar co na Aquili (ok. 2,5 x 2 j.), blachy i szwy są cieńsze, włazy i żaluzje mniejsze.
"""
import numpy as np
from mathutils import Matrix

import warsztat as W
from fg_skala import pomniejsz
from galerie import ramy
from powierzchnie import Krzywa, dlugosc_wiersza, listwa, ozdoba, pas, plat, plyta, podklad, rama_na, rowno, stale
from warsztat import los

SZEW = .34
GR = (.34, .68)                                 # grubość blachy nad powierzchnią
K_OZD = .34                                     # skala włazów, żaluzji i nakładek z Aquili


def wolne(P):
    """Czy w tych punktach nie stoi wieża, działko ani wyrzutnia."""
    P = np.atleast_2d(P)
    return not any(((P[:, 0] - x) ** 2 + (np.abs(P[:, 1]) - y) ** 2 < r * r).any() for x, y, r in W.ZAJETE)


def blachy(S, rzedy, u=None, dl=(9, 19), skos=.5, szew=SZEW, h=GR, f=.12, mat='kosc', detal=.3, krok=3.2, brzeg_v=(1, 1), brzeg_u=(1, 1),
           pasy=(), pusty=None, d=.45, gl=.55, spod=True, konce=(0, 0), odcienie=True, k=K_OZD, gdzie=None):
    """Rzędy płyt wzdłuż opływu (jak `poszycie`), z podkładem płytko pod blachą i osprzętem w skali okrętu.

    rzedy: granice v (liczby albo funkcje u), pasy: malowanie [(u0, u1, materiał)], pusty(u, v) -> True: bez płyty.
    k: skala osprzętu, gdzie(u, v) -> True: osprzęt dozwolony."""
    u0, u1 = u or S.u
    if W.POZIOM > 1:
        g = sorted({u0, u1, *(q for p in pasy for q in p[:2] if u0 < q < u1)})
        for a, b in zip(g, g[1:]):
            barwa = [mat] + [m for p0, p1, m in pasy if p0 <= .5 * (a + b) <= p1]
            plat(S, (a, b), (rzedy[0], rzedy[-1]), barwa[-1], .5 * sum(h))
        return
    rz = [stale(r) for r in rzedy]
    if spod:
        q = np.linspace(u0, u1, 9)
        v0, v1 = float(np.min(rz[0](q))), float(np.max(rz[-1](q)))
        L = dlugosc_wiersza(S, .5 * (v0 + v1), u0, u1)[1][-1]
        U, V = np.meshgrid(np.linspace(u0, u1, 5), np.linspace(v0, v1, 40), indexing='ij')
        Lv = np.linalg.norm(np.diff(S.p(U, V), axis=1), axis=-1).sum(1).max()
        podklad(S, 'szew', -gl, max(6, int(L / 2.5)), max(4, int(Lv / 2)), (u0, u1), (v0, v1))
    for r in range(len(rz) - 1):
        vA, vB = rz[r], rz[r + 1]
        vs = lambda x, a=vA, b=vB: .5 * (a(x) + b(x))
        tu, ts = dlugosc_wiersza(S, vs, u0, u1)
        L = ts[-1]
        ciecia = [0.0]
        x = los.uniform(*dl) * los.uniform(.4, 1)
        while x < L - dl[0] * .55:
            ciecia.append(x)
            x += los.uniform(*dl)
        ciecia.append(L)
        ostre = [float(np.interp(q, tu, ts)) for p0, p1, _ in pasy for q in (p0, p1) if u0 < q < u1]
        if ostre:
            ciecia = sorted([c for c in ciecia if c in (0.0, L) or min(abs(c - o) for o in ostre) > dl[0] * .4] + ostre)
        uc = np.interp(ciecia, ts, tu)
        przes = []
        for i, q in enumerate(uc):
            szer = np.linalg.norm(S.p(q, vB(np.array(q))) - S.p(q, vA(np.array(q))))
            e = (u1 - u0) * 1e-3
            tempo = np.linalg.norm(S.p(q + e, vs(np.array(q + e))) - S.p(q - e, vs(np.array(q - e)))) / (2 * e)
            s = 0 if ciecia[i] in ostre else skos
            s = konce[0] if i == 0 else konce[1] if i == len(uc) - 1 else s
            przes.append(s * szer / max(tempo, 1e-6))
        for i in range(len(uc) - 1):
            a, b, pa, pb = uc[i], uc[i + 1], przes[i], przes[i + 1]
            uL = lambda t, a=a, pa=pa: a + pa * (.5 - t)
            uR = lambda t, b=b, pb=pb: b + pb * (.5 - t)
            m, mv = .5 * (a + b), float(vs(np.array(.5 * (a + b))))
            if pusty and pusty(m, mv):
                continue
            barwa = mat
            for p0, p1, pm in pasy:
                if p0 <= m <= p1:
                    barwa = pm
            g = los.uniform(*h)
            w = plyta(S, uL, uR, vA, vB, g, f, d, W.odcien(barwa) if odcienie else barwa, szew, krok,
                      (brzeg_u[0] if i == 0 else 0, brzeg_u[1] if i == len(uc) - 2 else 0,
                       brzeg_v[0] if r == 0 else 0, brzeg_v[1] if r == len(rz) - 2 else 0))
            if w and detal and los.random() < detal and barwa != 'pas' and (gdzie is None or gdzie(m, mv)):
                Lu, Lv, _ = w
                qu, qt = np.meshgrid(np.linspace(.1, .9, 5), np.linspace(.15, .85, 3))
                qu = (a + (b - a) * qu).ravel()
                if wolne(S.p(qu, vA(qu) + (vB(qu) - vA(qu)) * qt.ravel())):
                    osprzet(S.macierz(m, mv, g), Lu * .36, Lv * .30, barwa, k)


def osprzet(M, a, c, mat, k=K_OZD):
    """Właz, żaluzja, nakładka albo rowek z Aquili w skali małego okrętu."""
    with pomniejsz(k, M):
        ozdoba(Matrix.Identity(4), a / k, c / k, mat)


def rzad(S, ciecia, vA, vB, h=.62, d=.8, mat='kosc', ukos=0.0, brzeg=(0, 0, 0, 0), krok=2.2, f=.15, szew=SZEW, barwy=None):
    """Rząd dużych płyt między zaplanowanymi cięciami (od rufy ku dziobowi; x albo funkcja t w poprzek rzędu).

    ukos: o ile j. cięcie jest pochylone na szerokości rzędu; brzeg: krawędzie bryły (tył, przód, vA, vB) bez szczeliny."""
    n = len(ciecia) - 1
    barwy = barwy or [None] * n
    kr = [c if callable(c) else (lambda t, c=c: c + ukos * (.5 - np.asarray(t, float))) for c in ciecia]
    if W.POZIOM > 1:                            # z daleka jedna płyta na barwę
        i = 0
        while i < n:
            j = i
            while j + 1 < n and barwy[j + 1] == barwy[i]:
                j += 1
            plyta(S, kr[i], kr[j + 1], vA, vB, h, 0, .1, barwy[i] or mat, 0, krok, (1, 1, 1, 1))
            i = j + 1
        return
    for i in range(n):
        plyta(S, kr[i], kr[i + 1], vA, vB, h, f, d, barwy[i] or W.odcien(mat), szew, krok,
              (brzeg[0] if i == 0 else 0, brzeg[1] if i == n - 1 else 0, brzeg[2], brzeg[3]))


def okucie(S, kraw, vA, vB, h, w=.55, gr=.34, mat='zloto', n=30):
    """Cienka listwa wzdłuż krawędzi warstwy pancerza x = kraw(t)."""
    t = np.linspace(0, 1, n)
    p, m, _, _ = S.ramka(kraw(t), vA + (vB - vA) * t)
    listwa(p + m * h, w, gr, mat, m, .08)


# ---------------------------------------------------------------- ciemne wnęki z oknami i miedzianymi rurami
def okno(x, y, z0, z1, dx, dy, mat):
    """Okno z dwóch szyb ze słupkiem pośrodku; razem ok. 2,3 x 1,8 j."""
    for s in (-1, 1) if dx > 1.6 else (0,):
        W.pud(x + s * (dx + .16) / 4, y, z0, z1, (dx - .16) / 2 if s else dx, dy, mat, 0)


def przeslo(sz, H, gl, rodzaj, lampy=None):
    """Zawartość jednego przęsła. Układ: x wzdłuż, y w górę, z na zewnątrz, z = 0 to lico pancerza."""
    s = sz - 1.3
    if W.POZIOM > 1:
        W.kwadrat(-sz / 2, 0, -.3, .9, H, 'tytan')
        if rodzaj == 'okna':
            W.kwadrat(0, 0, -.9, s * .86, min(1.4, H * .5), 'okno')
        else:
            W.kwadrat(0, 0, -1.2, s, H * .7, {'rury': 'miedz', 'zebra': 'stal'}.get(rodzaj, 'grafit_j'))
        return
    W.pud(-sz / 2, 0, -gl, -.18, .8, H - .5, 'tytan', .1)
    W.pud(-sz / 2, 0, -.3, .06, .3, H * .7, 'grafit_j', .05)
    if rodzaj == 'okna':
        W.pud(0, 0, -gl, -1.0, s, H - .3, 'grafit', .15)
        ho = min(1.8, H - 1.2)
        rz = max(1, int((H - .6) / 2.9)) if ho > 1.7 else 1
        kol = max(1, int((s + .5) / 3.0))
        for j in range(rz):
            for k in range(kol):
                if los.random() < .72:
                    okno((k + .5) * s / kol - s / 2, (j - (rz - 1) / 2) * 2.7, -1.1, -.84, min(2.3, s / kol - .6), ho,
                         'okno' if los.random() < .82 else 'okno_c')
    elif rodzaj == 'rury':
        n = max(2, min(4, int(H / 1.15)))
        q = min(.52, H / n * .38)
        for j in range(n):
            y = (j - (n - 1) / 2) * (H - .4) / n
            W.walec((-s / 2 - .8, y, -1.1), (s / 2 + .8, y, -1.1), q, ('miedz', 'stal', 'miedz', 'miedz')[j % 4], 8)
            for k in (-.28, .28):
                W.walec((s * k - .22, y, -1.1), (s * k + .22, y, -1.1), q * 1.32, 'tytan', 8)
    elif rodzaj == 'sprzet':
        W.pud(0, 0, -gl, -1.3, s, H - .3, 'grafit', .15, .4)
        W.pud(s * .05, H * .08, -1.4, -.72, s * .68, H * .52, 'grafit_j', .12, .3)
        W.pud(-s * .12, H * .08, -.8, -.52, s * .28, H * .28, 'stal', .08, .2)
        W.pud(0, -H * .34, -1.4, -1.05, s * .64, .35, 'szew', 0)
    else:
        W.pud(0, 0, -gl, -1.6, s, H - .2, 'szew', .1)
        m = max(3, int(s / 1.25))
        for k in range(m):
            W.pud((k + .5) * s / m - s / 2, 0, -1.7, -.6, .46, H - .5, 'stal', .08)
    if lampy:
        for k in range(3):
            W.pud(-s / 2 + .9 + 1.0 * k, -H / 2 + .55, -.75, -.42, .62, .42, lampy, 0)


def wneka(Qg, Qd, u0, u1, zewn=(0, 1, 0), dl=7.6, gl=2.4, cof=.55, typy=('okna', 'rury', 'okna', 'zebra', 'okna', 'sprzet'), lampa=None,
          zap=(.7, .7), hmin=1.7, tyl=None):
    """Ciemna wnęka między krawędziami pancerza Qg (góra) i Qd (dół). zewn: przybliżony kierunek na zewnątrz.
    zap: o ile tylna ściana wchodzi za górną i dolną blachę; tyl: jej gotowe krawędzie (góra, dół) zamiast tego."""
    v = np.linspace(u0, u1, 50)
    mid = Krzywa(.5 * (Qg(v) + Qd(v)), v)
    uu, _, _, k = rowno(mid, dl, u0, u1)
    c, x, y, z, H = ramy(Qg, Qd, uu, zewn)
    cc, xx, yy, zz, HH = ramy(Qg, Qd, v, zewn)
    A = Krzywa(cc + yy * (HH / 2 + zap[0])[:, None] - zz * (gl + cof), v)
    B = Krzywa(cc - yy * (HH / 2 + zap[1])[:, None] - zz * (gl + cof), v)
    if tyl:
        A, B = (Krzywa(k(v), v) for k in tyl)
    S = pas(A, B, 0, 1, (u0, u1))
    _, N, _, _ = S.ramka(np.array(.5 * (u0 + u1)), np.array(.5))
    if np.dot(N, zz[25]) < 0:
        S.znak = -1
    podklad(S, 'grafit' if W.POZIOM == 3 else 'wnetrze', 0, 44, 1)
    if W.POZIOM == 3:
        plat(S, S.u, (.40, .60), 'okno', 1.0)
        return
    for i in range(len(uu)):
        if H[i] < hmin:
            continue
        with W.uklad(rama_na(c[i] - z[i] * cof, x[i], z[i])):
            przeslo(k, H[i], gl, typy[i % len(typy)], lampa if lampa and i % 3 == 1 else None)

