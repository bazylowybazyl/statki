# POCIĄG DALEKOBIEŻNY „RINGOWIEC”: człon czołowy i wagon środkowy. Oś jazdy +x, z = 0 na torowisku, trzy pokłady, lewitacja nad prowadnicą.
import numpy as np
from siatka import A, PI, Bufor
from barwy import *
from wymiary import W

Q = W.pociag
SZ, WY = Q.szerokosc / 2, Q.wysokosc
# przekrój prawej burty od spodu do kalenicy: (g / połowa szerokości, z / wysokość, materiał odcinka do następnego punktu)
PRZEKROJ = [(.30, .085, GRAFIT), (.62, .070, GRAFIT), (.90, .085, GRAFIT), (.965, .135, CYJAN), (.975, .150, GRAFIT), (.990, .205, BIEL), (1.0, .262, SZYBA_P), (1.0, .278, CIEPLE), (1.0, .352, SZYBA_P), (1.0, .368, BIEL),
            (1.0, .440, MOSIADZ), (1.0, .452, GRANAT), (.998, .486, SZYBA_P), (.996, .502, CIEPLE), (.988, .590, SZYBA_P), (.984, .606, GRANAT), (.978, .640, MOSIADZ), (.974, .652, BIEL), (.955, .715, SZYBA_P), (.945, .730, CIEPLE),
            (.905, .795, SZYBA_P), (.890, .808, BIEL), (.800, .888, BIEL), (.620, .955, BIEL), (.360, .990, STAL), (.0, 1.0, STAL)]


def pierscien(sg=1.0, sz=1.0, dz=0.0, kw=1.0):
    p = np.array([(a, z) for a, z, _ in PRZEKROJ]); a = p[:, 0] ** kw; g = np.concatenate([a, -a[-2::-1]]) * SZ * sg; z = np.concatenate([p[:, 1], p[-2::-1, 1]]) * WY * sz + dz
    return np.column_stack([g, z])


def barwy_przekroju():
    m = [q[2] for q in PRZEKROJ[:-1]]; return np.array(m + m[::-1])


def kadlub(b, x, f, m=None, gladko=True):
    """Powłoka z pierścieni: x (n) i f(i) → (g, z)."""
    P = np.stack([np.column_stack([np.full(len(f(i)), x[i]), f(i)]) for i in range(len(x))]); M = np.broadcast_to(barwy_przekroju() if m is None else m, (len(x) - 1, P.shape[1] - 1))
    b.siec(P[:, ::-1], M[:, ::-1], gladko)


def wagon(detal=2):
    b = Bufor(); l = Q.wagon / 2 - .9; r = pierscien(); r2 = pierscien(.93, .965, .35)
    kadlub(b, np.array([-l, -l + 1.2, l - 1.2, l]), lambda i: r2 if i in (0, 3) else r); czola(b, l, r2)
    if detal > 0: osprzet(b, -l, l, detal)
    if detal > 1:                                                              # przejście między wagonami
        q = pierscien(.80, .90, .8); kadlub(b, np.array([l - .2, l + 1.8]), lambda i: q, GRAFIT)
    return b


def czola(b, l, r, ktore=(-1, 1)):
    for s in ktore:
        c = A(s * l, 0, WY * .5); P = np.column_stack([np.full(len(r), s * l), r]); Q2 = np.roll(P, -1, 0)
        t = np.stack([np.broadcast_to(c, P.shape), P, Q2], 1); b.tr(t if s > 0 else t[:, ::-1], GRAFIT)


def osprzet(b, x0, x1, detal):
    """Drzwi, słupki okien, listwa dachowa, klimatyzatory."""
    n = max(1, round((x1 - x0) / 21)); xs = x0 + (np.arange(n) + .5) * (x1 - x0) / n
    for s in (-1, 1):
        for x in xs:                                                           # drzwi dwóch pokładów z obwódką
            for z0, z1, g in ((.150, .395, 1.0), (.470, .632, .996)):
                a, c = sorted((x - 1.9, x + 1.9)); y = s * (SZ * g + .10); q = lambda e, m, d: b.kw([[(a - e, y + s * d, WY * z0 - e), (c + e, y + s * d, WY * z0 - e), (c + e, y + s * d, WY * z1 + e), (a - e, y + s * d, WY * z1 + e)][:: 1 if s < 0 else -1]], m)
                q(.35, MOSIADZ, 0); q(0, BIEL, .05); b.kw([[(x - 1.3, y + s * .1, WY * (z0 + .45 * (z1 - z0))), (x + 1.3, y + s * .1, WY * (z0 + .45 * (z1 - z0))), (x + 1.3, y + s * .1, WY * z1 - .5), (x - 1.3, y + s * .1, WY * z1 - .5)][:: 1 if s < 0 else -1]], CIEPLE)
        if detal > 1:
            k = np.arange(x0 + 2.6, x1 - 1, 5.25)
            for z0, z1, g in ((.262, .368, 1.0), (.486, .606, .993), (.715, .808, .925)):
                y = s * SZ * g; p = np.column_stack([k, 0 * k + y, 0 * k + WY * z0]); e = p.copy(); e[:, 2] = WY * z1; d = 0.0 if g > .95 else -s * SZ * .055; e[:, 1] += d / 2; p[:, 1] -= d / 2; b.prety(p, e, .42, .34, BIEL, gora=(0, 1, 0))
    if detal > 1:
        x = np.linspace(x0 + 8, x1 - 8, 5); b.skrzynie(np.column_stack([x, 0 * x, 0 * x + WY * .985]), (7.5, 4.2, .9), STAL, 'z-'); b.skrzynie(np.column_stack([x, 0 * x, 0 * x + WY * .985 + .9]), (6.6, 3.2, .16), GRAFIT, 'z-')


def czlo(detal=2):
    """Człon czołowy, nos w +x: pokłady opadają w długi dziób z panoramiczną szybą."""
    b = Bufor(); l = Q.czlo; x1 = l / 2; xs = -l / 2; r2 = pierscien(.93, .965, .35); r = pierscien(); nos = 44.0; k = 14 if detal > 1 else 7 if detal else 4
    t = np.linspace(0, 1, k + 1); u = np.sin(t * PI / 2); x = np.concatenate([[xs + .9, xs + 2.1], x1 - nos + nos * u])

    def f(i):
        if i == 0: return r2
        if i == 1: return r
        q = u[i - 2]; sg = max(.02, (1 - q ** 2.6)) ** .55; sz = .20 + .80 * max(0, 1 - q ** 1.9) ** .72; return pierscien(sg, sz, WY * .045 * q)
    m = np.broadcast_to(barwy_przekroju(), (len(x) - 1, 2 * (len(PRZEKROJ) - 1))).copy(); n = len(PRZEKROJ) - 1; z = np.array([q[1] for q in PRZEKROJ[:-1]]); zz = np.concatenate([z, z[::-1]])
    for i in range(2, len(x) - 1):
        q = (u[i - 2] + u[min(i - 1, k)]) / 2
        okno = (zz > .60) if q < .5 else (zz > .48); m[i] = np.where(zz > .15, BIEL, m[i]);
        if .16 < q < .82: m[i] = np.where(okno & (zz < 2), SZYBA_P, m[i])
        m[i] = np.where((zz > .40) & (zz < .478), GRANAT, m[i])
    kadlub(b, x, f, m); czola(b, l / 2 - .9, r2, (-1,)); c = f(len(x) - 1); P = np.column_stack([np.full(len(c), x[-1]), c]); s = P.mean(0); b.tr(np.stack([np.broadcast_to(s, P.shape), P, np.roll(P, -1, 0)], 1), BIEL)
    for s in (-1, 1):                                                          # reflektory: dwie wąskie listwy na nosie
        for q, w in ((.80, .46), (.88, .33)): b.pudlo(x1 - nos + nos * q - 1.6, x1 - nos + nos * q + 1.2, s * SZ * w - 1.3, s * SZ * w + 1.3, WY * .235 - 1.0 * (q > .85), WY * .235 + .75 - 1.0 * (q > .85), BIALE, 'z-')
    if detal > 0: osprzet(b, xs + 1, x1 - nos - 4, detal)
    return b


def sklad(wagonow=None):
    """Miejsca członów składu: [(rodzaj, x, obrót)] dla środka składu w x = 0."""
    n = Q.wagonow if wagonow is None else wagonow; dl = n * Q.wagon; r = [('wagon', (i - (n - 1) / 2) * Q.wagon, 0.0) for i in range(n)]
    return [('czlo', -dl / 2 - Q.czlo / 2, PI), *r, ('czlo', dl / 2 + Q.czlo / 2, 0.0)]


if __name__ == '__main__':
    for d in (2, 1, 0): print(d, 'wagon', wagon(d).trojkaty(), 'człon', czlo(d).trojkaty())
