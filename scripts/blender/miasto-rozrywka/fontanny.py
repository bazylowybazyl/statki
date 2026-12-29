# -*- coding: utf-8 -*-
"""FONTANNY: lustro wody z głębią, strugi po łukach, które ku końcowi rwą się na krople, słupy wody z mgiełką.
Mgiełkę rysuje materiał pary (punkty `M_para_<n>`), więc jest miękka i płynie w górę bez dodatkowych klatek."""
import math
import numpy as np
import klasyka as X
from siatka import A, PI, jedn, odsun, z_wys


def lustro(S, P, z, mat='woda-filtra', pasy=((0.0, 0.0), (1.6, .55), (3.6, 1.0))):
    """Woda w obrysie P: barwa schodzi od brzegu w głąb (u = głębia dla eksportu)."""
    G = [z_wys(odsun(P, -d), z) for d, _ in pasy]; n = len(P); S.plat(G, mat, kier=(0, 0, 1), zj=True, gl=False, uv=np.array([[(g, 0.0)] * (n + 1) for _, g in pasy])); S.lico(G[-1], mat, kier=(0, 0, 1), uv=[(pasy[-1][1], 0.0)] * n)


def struga(S, p0, p1, h, r=.045, dok=2, m='strumien', nr=0, krople=True):
    """Struga wody po paraboli z p0 do p1 (wysokość h nad początkiem). Z bliska cienki strumień, który od połowy drogi rwie się na coraz drobniejsze krople."""
    p0, p1 = A(*p0), A(*p1); f = lambda t: p0 + (p1 - p0) * t + np.array((0, 0, 4 * h * t * (1 - t)))
    if not dok: b = jedn(np.cross(p1 - p0, (0, 0, 1.0))) * r; Q = np.array([f(t) for t in np.linspace(0, 1, 6)]); S.plat([Q - b, Q + b], m, kier=(0, 0, 1), gl=False); return      # z daleka cienka wstążka po tym samym łuku
    if dok < 2: T = np.linspace(0, 1, 11 if krople else 5); S.rura([f(t) for t in T], [r * (.75 + .55 * t) for t in T], m, 3); return
    if not krople: T = np.linspace(0, 1, 5); S.rura([f(t) for t in T], [r * (.60 - .25 * t) for t in T], m, 4); return
    T = np.linspace(0, .64, 11); S.rura([f(t) for t in T], [r * (.52 + .30 * t) * min(1, (.70 - t) / .14) for t in T], m, 4); los = np.random.default_rng(nr + 17); t = .57
    while t < .985:
        d = los.uniform(.010, .026) * (1.2 - .5 * t); q = r * los.uniform(.20, .46); a, e = f(t), f(min(t + d, 1)); kropla(S, a + los.uniform(-1, 1, 3) * (.012 + .30 * (t - .55)) * .55, e - a, q, m); t += los.uniform(.014, .036)


def kropla(S, a, w, q, m):
    """Kropla w locie: wrzeciono z sześciu trójkątów o osi `w` i promieniu `q`."""
    S.rura([a, a + w * .42, a + w], [0, q, 0], m, 3)


def slup(B, S, x, y, z, h, r=.10, dok=2, mgla=True, m='strumien', nr=None):
    """Pionowy słup wody: zwarty rdzeń zwężający się ku górze, dookoła opadające krople; mgiełkę dokłada punkt `M_para`."""
    g = .62 if dok > 1 else 1.0; S.obrotowa(x, y, [(r * 1.3 * g, z - .1, m), (r * g, z + h * .35, m), (r * .7 * g, z + h * .7, m), (r * .25 * g, z + h * .92, m), (0, z + h)], 8 if dok > 1 else 4)
    if dok > 1:
        los = np.random.default_rng(int(abs(x * 13 + y * 7)) + 5)
        for i in range(int(18 + h * 3)): t = los.uniform(.30, 1); q = los.uniform(0, 2 * PI); w = r * 1.2 + .055 * h * (1 - abs(t - .75)) * los.uniform(.25, 1.35); kropla(S, np.array((x + w * math.cos(q), y + w * math.sin(q), z + h * t)), np.array((.03 * math.cos(q), .03 * math.sin(q), -los.uniform(.12, .30))), los.uniform(.010, .021), m)
    if mgla and nr: B.punkt('M_para_%d' % nr, (x, y, z + .1), promien=round(max(.22, h * .050), 2), wysokosc=round(h * 1.12, 1))


def dysza(S, x, y, z, dok=2, m='mosiadz'):
    if dok > 1: X.tocz(S, x, y, [(.10, -.12, m), (.10, .02, m), (.06, .05, m), (.045, .12, m), (.02, .13)], 8, z=z)


def misa(S, x, y, z0, z1, r, m='marmur', dok=2, woda='woda-filtra', noga=.35):
    """Kamienna misa na toczonej nodze; z brzegu spływają strugi."""
    h = z1 - z0; n = 44 if dok > 1 else 20 if dok else 10; X.tocz(S, x, y, [(r * noga * 1.35, 0, m), (r * noga * 1.35, h * .06, m), (r * noga, h * .12, m), (r * noga * .62, h * .34, m), (r * noga * .70, h * .52, m), (r * noga * 1.1, h * .60, m), (r * .62, h * .72, m), (r * .92, h * .86, m), (r, h * .95, m), (r * 1.03, h * .98, m), (r, h * 1.02, m), (r * .93, h * 1.0, m), (r * .88, h * .95)], n, z=z0); a = np.arange(n) * 2 * PI / n; lustro(S, np.stack([x + r * .92 * np.cos(a), y + r * .92 * np.sin(a)], 1), z1 - h * .02, woda, ((0, 0), (r * .5, .8)))
