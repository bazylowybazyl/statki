# HALA STACJI (moduł 946 m, bok 4200…5200, pokład −842…−220): osiem porcelanowych żeber w mosiężnych stopach, szkło od peronów po kalenicę, dwa perony
# na wysokości 242 m (tam, gdzie luki statków na platformach), pod nimi parter z bramami technicznymi i wejściami. W środku modułu portal: tu dochodzi łącznik
# pawilonu, tu wchodzi się z parkingu, a nad portalem w dachu świeci oko. Funkcje: wsiadanie, osłona, przejście. Miara: kondygnacje galerii co 19…24 m.
# Skrajnia kolejki: oś 4700 / −410, platformy ±172 m, statek do 201 m nad −560 (liniowiec sięga −359), więc kładka nad torem ma spód na −322.
import numpy as np

from klocki import *
from siatka import _norm
import drobne as D

G, A_, ZS, H_, WYK = 4700.0, 469.0, -640.0, 396.0, 2.25      # środek łuku, półrozpiętość osi żebra, wezgłowie, strzałka, krzywizna barku
PERON, KR = -600.0, 208.0                                     # posadzka peronów i ich krawędź od osi szyny
KLADKA = -304.0
ZG = (np.arange(4) - 2) * 2 * ZEBRO                            # żebra główne; pierwsze stoi na styku modułów, więc każdy moduł ma tylko swoje lewe
ZM = ZG + ZEBRO                                               # pośrednie
OSIE = (np.arange(8) - 3.5) * ZEBRO                           # środki pól między żebrami
TA = 4226.0                                                   # lico pasażu od kanału (lustrzane od parkingu)


def luk(t, a=A_, h=H_, zs=ZS, wyk=WYK, nogi=0):
    """Oś żebra: t od 0 (kanał) do π (kosmos) → punkty (g, z) i normalne na zewnątrz."""
    q = 2 / wyk; c, s = np.cos(t), np.sin(t); g = G - a * np.sign(c) * np.abs(c) ** q; z = zs + h * np.abs(s) ** q
    e = 1e-3; c1, s1 = np.cos(np.clip(t + e, 0, PI)), np.sin(np.clip(t + e, 0, PI)); c0, s0 = np.cos(np.clip(t - e, 0, PI)), np.sin(np.clip(t - e, 0, PI)); f = lambda c, s: np.column_stack([-a * np.sign(c) * np.abs(c) ** q, h * np.abs(s) ** q])
    d = _norm(f(c1, s1) - f(c0, s0)); return np.column_stack([g, z]), np.column_stack([-d[:, 1], d[:, 0]])


def podzial(n, *lk, krzywizna=.62):
    """Podział łuku na n części: po długości i po skręcie, więc na barkach, gdzie łuk zakręca najmocniej, punkty leżą gęściej i nie widać załamań.
    `krzywizna=0` — równo po długości (płatwie). lk — parametry `luk`, gdy to inny łuk niż żebra hali."""
    t = np.linspace(0, PI, 721); p, q = luk(t, *lk); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; a = np.r_[0, np.cumsum(np.arccos(np.clip(np.sum(q[1:] * q[:-1], 1), -1, 1)))]
    w = s / s[-1] * (1 - krzywizna) + a / a[-1] * krzywizna; return np.interp(np.linspace(0, 1, n + 1), w, t)


def krzywa(n, z_noga=None, od=None):
    """Oś żebra z prostymi nogami do `z_noga`: punkty (g, z), normalne, miara wysokości 0 (stopa) … 1 (kalenica). `od` — żebro bez nóg, od tej wysokości."""
    t = podzial(n)
    if od is not None: a = np.arcsin(((od - ZS) / H_) ** (WYK / 2)); t = np.r_[a, t[(t > a + .02) & (t < PI - a - .02)], PI - a]
    p, q = luk(t)
    if od is not None: return p, q, np.clip((p[:, 1] - Z0) / (ZS + H_ - Z0), 0, 1)
    if z_noga is not None: p = np.r_[[[G - A_, z_noga]], p, [[G + A_, z_noga]]]; q = np.r_[[[-1, 0]], q, [[1, 0]]]
    return p, q, np.clip((p[:, 1] - Z0) / (ZS + H_ - Z0), 0, 1)


def w3(x, p): return np.column_stack([np.full(len(p), x), p])
def n3(q): return np.column_stack([0 * q[:, 0], q])


def zebro(b, x, detal=2, glowne=True, od=None):
    """Dźwigar łuku. Główny co 236,5 m: gruba skrzynka zwężana ku kalenicy, mosiężny grzbiet, od spodu szeroka turkusowa linia między policzkami.
    Pośredni, o połowę smuklejszy, bez grzbietu."""
    p, q, k = krzywa((26 if glowne else 20) if detal > 1 else 13 if detal else 8, Z0 + (52 if detal else 0), od); s_ = 1.0 if glowne else .52
    w = ((21 - 7 * k) * s_)[:, None]; d = ((50 - 16 * k) * (1.0 if glowne else .62))[:, None]; C, U = w3(x, p), n3(q); V = A(1, 0, 0); o = np.ones_like(w)
    f = lambda *a: np.stack([np.hstack([v * o if np.isscalar(v) else v, u * o if np.isscalar(u) else u]) for v, u in a], 1); lt = 4.6 if glowne else 2.2
    if detal > 1 and glowne:
        powloka(b, C, U, V, f((-w, -d * .40), (-w, d * .30), (-w * .60, d * .52), (-5, d * .52), (-5, d * .52 + 6), (5, d * .52 + 6), (5, d * .52), (w * .60, d * .52), (w, d * .30), (w, -d * .40), (lt + 3, -d * .56), (lt, -d * .52), (-lt, -d * .52), (-lt - 3, -d * .56)),
                [KAMIEN_J, KAMIEN_J, KAMIEN_J, MOSIADZ, MOSIADZ, MOSIADZ, KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN_J, TURKUS_L, KAMIEN_J, KAMIEN_J], 'wzdluz')
        for s in (-1, 1): q0, q1 = (C + V * s * (w + 1.0) + U * d * k_ for k_ in (.10, -.06)); plaszcz(b, np.stack([q0, q1], 1)[1:-1], MOSIADZ, C[1:-1] - A(s * 50, 0, 0), False)
    elif detal > 1: powloka(b, C, U, V, f((-w, -d * .40), (-w * .7, d * .5), (w * .7, d * .5), (w, -d * .40), (lt + 2, -d * .56), (-lt - 2, -d * .56)), [KAMIEN_J, MOSIADZ, KAMIEN_J, KAMIEN_J, TURKUS_L, KAMIEN_J], 'wzdluz')
    elif detal and glowne: powloka(b, C, U, V, f((-w, -d * .45), (-w * .72, d * .5), (-6, d * .62), (6, d * .62), (w * .72, d * .5), (w, -d * .45), (lt + 1, -d * .55), (-lt - 1, -d * .55)), [KAMIEN_J, KAMIEN_J, MOSIADZ, KAMIEN_J, KAMIEN_J, KAMIEN_J, TURKUS_L, KAMIEN_J], 'wzdluz')
    elif detal: powloka(b, C, U, V, f((-w, -d * .45), (-w * .7, d * .55), (w * .7, d * .55), (w, -d * .45), (lt + 1, -d * .55), (-lt - 1, -d * .55)), [KAMIEN_J, MOSIADZ, KAMIEN_J, KAMIEN_J, TURKUS_L, KAMIEN_J], 'wzdluz')
    if detal and od is None:
        for s in (-1, 1): stopa(b, x, G + s * A_, s, detal, 1.0 if glowne else .58)


def stopa(b, x, g, s, detal, sk=1.0):
    """Stopa żebra: mosiężny but z trzema stopniami na kamiennym cokole, od strony peronu osłonięty kinkiet świecący w górę łuku."""
    w = lambda dx, d0, d1: [(x - dx * sk, g - s * d0), (x + dx * sk, g - s * d0), (x + dx * sk, g + s * d1), (x - dx * sk, g + s * d1)][:: 1 if s > 0 else -1]
    if detal > 1:
        b.slup([(w(33, 36, 21.5), Z0), (w(33, 36, 21.5), Z0 + 12), (w(30, 32, 21), Z0 + 17)], [KAMIEN, KAMIEN_J], dol=False)
        b.slup([(w(27.5, 28, 20), Z0 + 17), (w(26, 26, 20), Z0 + 44), (w(23, 23, 19), Z0 + 56), (w(22, 22, 18), Z0 + 62)], [MOSIADZ, MOSIADZ_C, MOSIADZ], dol=False)
        for u in (-1, 1): b.pudlo(x + u * 14 * sk - 5 * sk, x + u * 14 * sk + 5 * sk, *sorted((g - s * 27.6, g - s * 33)), Z0 + 17, Z0 + 23, LAMPA, 'z-'); b.pudlo(*sorted((x + u * 27.8 * sk, x + u * 32.5 * sk)), *sorted((g + s * 5, g + s * 20.5)), Z0 + 12, Z0 + 18.5, LAMPA, 'z-')      # po bokach świeci na elewację
    else:
        b.slup([(w(32, 34, 21), Z0), (w(27, 27, 20), Z0 + 20), (w(22, 21, 18), Z0 + 62)], [KAMIEN_J, MOSIADZ], dol=False)
        for u in (-1, 1): b.kw([[(x + u * 30.4 * sk, g - 20, Z0 + 12), (x + u * 30.4 * sk, g + 20, Z0 + 12), (x + u * 30.4 * sk, g + 20, Z0 + 18), (x + u * 30.4 * sk, g - 20, Z0 + 18)][:: u]], LAMPA)


OKO_W = (134.0, 92.0)                                          # oko w dachu nad portalem: pół długości wzdłuż ringu i w poprzek


def oko(b, d, r, detal):
    """Oko nad portalem: dwie półsoczewki po obu stronach środkowego żebra, w mosiężnej obręczy. Rozprasza w dzień światło na schody portalu, nocą jest
    najjaśniejszym miejscem dachu, więc każdy moduł hali ma jeden wyraźny środek."""
    n = 9; v = np.linspace(-1, 1, n); g = G + OKO_W[1] * v; i = np.argsort(d[:, 0]); h = np.interp(g, d[i, 0], (d + r * 16.2)[i, 1]) + 1.0; x = 24 + (OKO_W[0] - 24) * np.sqrt(np.clip(1 - v * v, 0, 1)); zew = np.minimum(h, -221.5)
    for s in (-1, 1):
        a, c = np.column_stack([0 * v + s * 24, g, zew]), np.column_stack([s * x, g, zew]); plaszcz(b, np.stack([a, (a + c) / 2 + A(0, 0, .6), c], 1), OKO, A(0, G, -900), True)
        if detal > 1: b.lamana(c + A(0, 0, -.4), 6, 5, MOSIADZ); b.lamana(np.column_stack([s * (24 + (x - 24) * .55), g, zew + 1.0]), 1.6, 1.4, MOSIADZ_C); [b.prety(A(s * 24, G + q * OKO_W[1], np.interp(q, v, zew) + 1.0), A(s * np.interp(q, v, x), G + q * OKO_W[1], np.interp(q, v, zew) + 1.0), 1.6, 1.4, MOSIADZ_C) for q in (-.5, 0, .5)]


def szklo(b, x0, x1, detal=2):
    """Szkło od peronu po barki, smukłe wręgi i płatwie; środek dachu to pełny grzbiet: granatowe kasetony między mosiężnymi krawędziami, pod nim światło."""
    n = 26 if detal > 1 else 12; tt = np.linspace(0, PI, 1441); pp, _ = luk(tt); t0 = tt[np.argmax(pp[:, 1] > PERON + 11)]; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pp, axis=0), axis=1))]; ok = (tt >= t0) & (tt <= PI - t0); p, q = luk(np.interp(np.linspace(s[ok][0], s[ok][-1], n + 1), s, tt)); i0 = np.argmax(p[:, 0] > G - 112); i1 = len(p) - i0; gr = np.r_[x0, sorted([*ZG, *ZM]), x1]; gr = np.unique(np.round(gr, 3))
    for a, c in zip(gr[:-1], gr[1:]):
        for o in (slice(0, i0 + 1), slice(i1 - 1, None)): P = np.stack([w3(a, (p + q * 6)[o]), w3(c, (p + q * 6)[o])], 1); plaszcz(b, P, GALERIA, A((a + c) / 2, G, ZS - 60))
    if detal > 1:                                                              # wręgi w połowie pola
        for x in OSIE:
            for o in (slice(0, i0 + 1), slice(i1 - 1, None)): powloka(b, w3(x, (p + q * 6)[o]), n3(q[o]), A(1, 0, 0), [(-1.7, -1.6), (-1.1, 4.4), (1.1, 4.4), (1.7, -1.6)], [MOSIADZ_C, MOSIADZ, MOSIADZ_C, MOSIADZ_C])
    if detal > 1: d, r = p[i0 - 1:i1 + 1], q[i0 - 1:i1 + 1]
    else: a = tt[np.argmax(pp[:, 0] > G - 150)]; d, r = luk(np.linspace(a, PI - a, 7))      # ten sam grzbiet, mniej punktów
    o = [(g, z) for g, z in d + r * 15]; w = [(g, z) for g, z in (d - r * 2)[::-1]]; no, nw = len(o), len(w)
    b.profil(o + w, x0, x1, [MOSIADZ] + [GRANAT] * (no - 3) + [MOSIADZ] + [KAMIEN_J] + [KAMIEN_J] * (nw - 1) + [KAMIEN_J], czapki=False)
    if detal > 1:
        for x in np.r_[OSIE, OSIE[:-1] + ZEBRO / 2]:
            if min(abs(x - v) for v in (*ZG, *ZM)) > 20: powloka(b, w3(x, d[1:-1] + r[1:-1] * 15), n3(r[1:-1]), A(1, 0, 0), [(-2.2, -1), (-1.6, 3.6), (1.6, 3.6), (2.2, -1)], MOSIADZ_C)
    # kalenica: pas światła przez wszystkie moduły, widać go z kanału ponad pokładem; przerywa go tylko oko nad portalem
    z = ZS + H_; K = [(G - 12, z + 13.6), (G - 8, z + 17.9), (G + 8, z + 17.9), (G + 12, z + 13.6)]
    for a, c in ((x0, -OKO_W[0]), (OKO_W[0], x1)): b.profil(K, a, c, [MOSIADZ, LAMPA, MOSIADZ, MOSIADZ], czapki=False)
    oko(b, d, r, detal)
    # nocne światło sufitu: listwy wzdłuż łuków, po dwie w polu, oświetlają tor i perony
    dd, rr = (d[1:-1], r[1:-1]) if detal > 1 else (d[1:-1], r[1:-1])
    for x in OSIE:
        for u in ((-15, 15) if detal > 1 else (0,)): w_ = 2.6 if detal > 1 else 5.0; plaszcz(b, np.stack([w3(x + u - w_, dd - rr * 2.9), w3(x + u + w_, dd - rr * 2.9)], 1), LAMPA, A(x, G, 900))
    for (g, zz), (ng, nz) in zip(*luk(podzial(9, krzywizna=0)[[1, 2, 7, 8]])):
        c, e = A(g, zz) + A(ng, nz) * 9.4, A(g, zz) + A(ng, nz) * 3; u = A(-nz, ng) * 2.4; b.profil([c - u, c + u, e + u * .5, e - u * .5], x0, x1, MOSIADZ_C, czapki=False)


def lustro_g(b, od=0):
    """Druga strona hali: odbicie w g względem osi toru wszystkiego od wpisu `od`."""
    for i in range(od, len(b.p)):
        P, N = b.p[i].copy(), b.n[i].copy(); P[..., 1] = 2 * G - P[..., 1]; N[..., 1] *= -1; tr = np.all(P[:, 2] == P[:, 3], axis=1); Q, K = P[:, ::-1].copy(), N[:, ::-1].copy()
        if tr.any(): Q[tr] = P[tr][:, [1, 0, 2, 2]]; K[tr] = N[tr][:, [1, 0, 2, 2]]
        b.p.append(Q); b.n.append(K); b.m.append(b.m[i])


W_BR, Z_BR = 34.0, Z0 + 140.0                                   # brama parteru: pół szerokości i wezgłowie łuku
BRAMY = {0: 'roleta', 1: 'wejscie', 2: 'roleta', 5: 'uchylona', 6: 'wejscie', 7: 'roleta'}      # pole między żebrami → co w nim jest; w polach 3 i 4 stoi portal
PORTAL = dict(w=54.0, zw=Z0 + 126.0, h=58.0, zew=88.0, attyka=-560.0, glab=4340.0)
os_bramy = lambda i: OSIE[i] + (-7.5 if i % 2 else 7.5)         # odsunięta od grubszej stopy


def cyfra(b, znak, x, g, z, h, ku, m):
    """Numer peronu malowany na bramie; ku = −1 — czytany od kanału, +1 — od parkingu."""
    P = {1: [(.24, 0, .44, 1), (.06, .74, .24, .92)], 2: [(0, .84, .62, 1), (.44, .5, .62, .84), (0, .42, .62, .58), (0, .16, .18, .42), (0, 0, .62, .16)]}[znak]; s = -ku
    for u0, v0, u1, v1 in P: a, c = sorted((x + s * (u0 - .31) * h, x + s * (u1 - .31) * h)); F = [(a, g, z + v0 * h), (c, g, z + v0 * h), (c, g, z + v1 * h), (a, g, z + v1 * h)]; b.kw([F if ku < 0 else F[::-1]], m)


def wneka(b, x, w, zw, h, g0, g1, m, n=8):
    """Wnętrze za łukiem: ściany boczne, sklepienie, tylna ściana i posadzka, zwrócone do środka."""
    t = np.linspace(0, PI, n + 1); o = np.r_[[(x - w, Z0)], np.column_stack([x - w * np.cos(t), zw + h * np.sin(t)]), [(x + w, Z0)]]; P = np.stack([np.column_stack([o[:, 0], np.full(len(o), g), o[:, 1]]) for g in (g0, g1)], 1); b.siec(na_zewnatrz(P, A(x, (g0 + g1) / 2, Z0 + 20))[::-1], m)
    k = np.column_stack([o[:, 0], np.full(len(o), g1), o[:, 1]]); b.wielokat(k[::-1] if np.cross(k[1] - k[0], k[-1] - k[0])[1] > 0 else k, m); pas(b, x - w, x + w, g0, g1, Z0 + .4, POSADZKA)


def galerie(b, x, w, zw, h, g0, g1, z0, co):
    """Kondygnacje w głębi wejścia: strop, listwa lampy pod krawędzią i szklana balustrada. To one mówią, jak wielka jest brama."""
    z = z0
    while z < zw + h * .80:
        q = w * np.sqrt(max(0, 1 - max(0, (z + co * .5 - zw) / h) ** 2)) - 1; b.pudlo(x - q, x + q, g0, g1, z - 1.8, z, KAMIEN_J, 'x- x+ g+'); b.kw([[(x - q, g0 + 4, z - 2.0), (x + q, g0 + 4, z - 2.0), (x + q, g0 + .6, z - 2.0), (x - q, g0 + .6, z - 2.0)][::-1]], LAMPA); b.kw([[(x - q, g0 - .1, z), (x + q, g0 - .1, z), (x + q, g0 - .1, z + 3.6), (x - q, g0 - .1, z + 3.6)]], SZKLO_M); b.kw([[(x - q * .62, g1 - .6, z + 4), (x + q * .62, g1 - .6, z + 4), (x + q * .62, g1 - .6, z + co * .62), (x - q * .62, g1 - .6, z + co * .62)]], CIEPLE); z += co


def roleta(b, x, gt, od, detal):
    """Brama techniczna: segmentowa roleta od `od` do wezgłowia, nad nią wąska lampa pod daszkiem i krata wentylacji w łuku."""
    w, zw = W_BR, Z_BR; n = 8
    if detal > 1:
        k = np.arange(n) * (zw - Z0) / n + Z0; pr = []
        for a in k[k >= od - 1]: pr += [(gt, a), (gt - 2.8, a + 2.2)]
        pr += [(gt, zw)]; lico(b, pr, x - w, x + w, ([ROLETA_C, ROLETA] * n)[:len(pr) - 1], (gt + 20, (od + zw) / 2)); b.pudlo(x - w, x + w, gt - 4.4, gt - .4, od, od + 4.5, MOSIADZ, 'x- x+ g+')
        b.pudlo(x - w, x + w, gt - 10, gt, zw - 1, zw + 4, MOSIADZ, 'x- x+ g+ z-'); b.kw([[(x - w, gt, zw - 1), (x + w, gt, zw - 1), (x + w, gt - 10, zw - 1), (x - w, gt - 10, zw - 1)][::-1]], LAMPA); b.kw([[(x - w, gt - 10.2, zw + .4), (x + w, gt - 10.2, zw + .4), (x + w, gt - 10.2, zw + 2.6), (x - w, gt - 10.2, zw + 2.6)]], LAMPA)
        t = np.linspace(0, PI, 9); b.wielokat(np.column_stack([x + w * np.cos(t), 0 * t + gt, zw + 4 + (w - 4) * np.sin(t)]), GRAFIT)
        for i in range(5): z = zw + 7 + i * 5.2; q = np.sqrt(max(0, w * w - (z + 3 - zw) ** 2)) - .5; b.kw([[(x - q, gt - 5, z), (x + q, gt - 5, z), (x + q, gt - 1, z + 4), (x - q, gt - 1, z + 4)]], STAL)
    else:
        b.kw([[(x - w, gt, od), (x + w, gt, od), (x + w, gt, zw), (x - w, gt, zw)]], ROLETA); b.kw([[(x - w, gt - 1, zw), (x + w, gt - 1, zw), (x + w, gt - 1, zw + 4), (x - w, gt - 1, zw + 4)]], LAMPA); t = np.linspace(0, PI, 5); b.wielokat(np.column_stack([x + w * np.cos(t), 0 * t + gt, zw + 4 + (w - 4) * np.sin(t)]), GRAFIT)


def portal(b, detal):
    """Portal w środku modułu: wysoki łuk między dwoma pylonami, nad nim attyka, na której stoi środkowe żebro. Jego oś to droga pawilon → perony → parking."""
    Q = PORTAL; w, zw, h, e, zt, g, g1 = Q['w'], Q['zw'], Q['h'], Q['zew'], Q['attyka'], TA, Q['glab']; n = 14 if detal > 1 else 6
    for s in (-1, 1):
        a, c = sorted((s * 58, s * e)); r = lambda d, f: [(a - d, f), (c + d, f), (c + d, g + 3), (a - d, g + 3)]
        if detal > 1:
            b.slup([(r(0, g - 25.5), Z0), (r(0, g - 25.5), Z0 + 14), (r(-2, g - 23), Z0 + 18)], [KAMIEN, KAMIEN_J], dol=False, gora=False); b.slup([(r(-2, g - 23), Z0 + 18), (r(-2.6, g - 22), Z0 + 50), (r(-4, g - 20), Z0 + 56), (r(-4, g - 20), -632)], [MOSIADZ, MOSIADZ, KAMIEN_J], dol=False, gora=False)
            m = s * (58 + e) / 2; b.pudlo(m - 6, m + 6, g - 20.8, g - 20, Z0 + 66, -650, GRANAT, 'g+'); b.pudlo(m - 2, m + 2, g - 21.6, g - 20.8, Z0 + 70, -654, LAMPA, 'g+')      # klinga światła w pylonie
        else: b.pudlo(a, c, g - 22, g + 3, Z0, -632, KAMIEN_J, 'z- z+ g+'); m = s * (58 + e) / 2; b.kw([[(m - 3, g - 22.5, Z0 + 66), (m + 3, g - 22.5, Z0 + 66), (m + 3, g - 22.5, -650), (m - 3, g - 22.5, -650)]], LAMPA)
    # attyka: gzyms z tą samą turkusową linią co hala, płycina z mosiężną ramą, parapet pod żebrem
    b.pudlo(-e, e, g - 24, g + 42, -632, zt, KAMIEN_J, 'z- g+', 3 if detal > 1 else 0); b.kw([[(-e, g - 24.6, -607), (e, g - 24.6, -607), (e, g - 24.6, -600), (-e, g - 24.6, -600)]], TURKUS_L)
    if detal > 1:
        b.pudlo(-e + 8, e - 8, g - 24.9, g - 24, -594, -567, MOSIADZ, 'g+'); b.kw([[(-e + 10, g - 25.1, -592), (e - 10, g - 25.1, -592), (e - 10, g - 25.1, -569), (-e + 10, g - 25.1, -569)]], GRANAT); b.pudlo(-e, e, g - 25.4, g - 24, -631, -627, LAMPA, 'g+ z+')
        t = np.linspace(-.40 * PI, .42 * PI, 7)                                 # znak kolei: dwa sierpy chwytaka i kula, jak na czole hali
        for s in (-1, 1): P = lambda k: np.column_stack([s * (3 + k * np.cos(t)), 0 * t + g - 25.4, -581 + k * np.sin(t)]); O = np.stack([P(8.0), P(10.8)], 1); m_ = np.cross(O[1, 0] - O[0, 0], O[0, 1] - O[0, 0]); b.siec(O if m_[1] < 0 else O[::-1], MOSIADZ)
        k = np.arange(8) * PI / 4; b.wielokat(np.column_stack([3.6 * np.cos(k), 0 * k + g - 25.4, -581 + 3.6 * np.sin(k)]), TURKUS_L)
        b.archiwolta(0, w, zw, h, g, MOSIADZ, 5, 23, n, Z0); b.archiwolta(0, w + 5, zw, h + 5, g, KAMIEN_J, 9, 19, n, Z0)
        wneka(b, 0, w, zw, h, g + 34, g1, KAMIEN_J, 8); galerie(b, 0, w, zw, h, g1 - 26, g1, Z0 + 46, 24.0)
        for s in (-1, 1): b.pudlo(*sorted((s * 27, s * 47)), g1 - 60, g1 - 26, Z0, Z0 + 5, GRANAT, 'z- g+'); b.lamana([(s * 37, g1 - 92, Z0 + 1), (s * 37, g1 - 80, Z0 + 1), (s * 37, g1 - 34, Z0 + 45), (s * 37, g1 - 26, Z0 + 45)], 15, 3.4, KAMIEN_J, gora=(0, 0, 1)); b.lamana([(s * 28.6, g1 - 92, Z0 + 5), (s * 28.6, g1 - 80, Z0 + 5), (s * 28.6, g1 - 34, Z0 + 49)], 1.2, 1.4, KLOSZ, gora=(0, 0, 1))      # dwa biegi schodów na galerię
    else: t = np.linspace(0, PI, n + 1); b.wielokat(np.r_[[(w, g + 34, Z0)], np.column_stack([w * np.cos(t), 0 * t + g + 34, zw + h * np.sin(t)]), [(-w, g + 34, Z0)]], KAMIEN_C); b.kw([[(-w * q, g + 33, Z0 + v), (w * q, g + 33, Z0 + v), (w * q, g + 33, Z0 + v + 20), (-w * q, g + 33, Z0 + v + 20)] for v, q in ((10, .92), (52, .78), (94, .78), (136, .6))], CIEPLO_P)
    pas(b, -w, w, g - 24, g + 34, Z0 + .4, POSADZKA); [pas(b, *sorted((s * 38, s * 42)), g - 24, g + (110 if detal > 1 else 34), Z0 + .7, LAMPA) for s in (-1, 1)]


def pasaz(b, x0, x1, detal=2):
    """Ściana pod peronem (strona kanału; druga to odbicie): bramy techniczne, co trzecia otwarta jako wejście z galeriami w głębi, w środku portal."""
    zd, zg, g, gt = Z0, PERON - 16, TA, TA + 34; w_, zw = W_BR, Z_BR; n = 10 if detal > 1 else 6; Q = PORTAL
    b.sciana_z_lukami(x0, x1, zd, zg, g, gt, [(os_bramy(i), w_, zw, w_) for i in BRAMY] + [(0, Q['w'], Q['zw'], Q['h'])], KAMIEN_J, KAMIEN_C, n=n)
    for i, co_ in BRAMY.items():
        x = os_bramy(i)
        if detal > 1: b.archiwolta(x, w_, zw, w_, g, MOSIADZ, szer=6, wystaje=5, n=n, dol=Z0)
        if co_ == 'wejscie':
            if detal > 1: wneka(b, x, w_, zw, w_, gt, gt + 44, KAMIEN_J, 6); galerie(b, x, w_, zw, w_, gt + 26, gt + 44, Z0 + 28, 19.0); [pas(b, x + s * 24 - 1.5, x + s * 24 + 1.5, g - 8, gt + 26, Z0 + .8, LAMPA) for s in (-1, 1)]
            else: t = np.linspace(0, PI, 5); b.wielokat(np.r_[[(x + w_, gt, Z0)], np.column_stack([x + w_ * np.cos(t), 0 * t + gt, zw + w_ * np.sin(t)]), [(x - w_, gt, Z0)]], KAMIEN_C); b.kw([[(x - w_ * q, gt - 1, Z0 + v), (x + w_ * q, gt - 1, Z0 + v), (x + w_ * q, gt - 1, Z0 + v + 17), (x - w_ * q, gt - 1, Z0 + v + 17)] for v, q in ((8, .9), (46, .8), (84, .8), (122, .8))], CIEPLO_P)
        elif co_ == 'uchylona':                                                # skład: roleta podniesiona, w środku oświetlony ładunek dworca
            roleta(b, x, gt, Z0 + 52.5, detal)
            if detal > 1:
                b.siec(na_zewnatrz(np.array([[(x - w_, gt, Z0 + 56), (x - w_, gt + 44, Z0 + 56)], [(x + w_, gt, Z0 + 56), (x + w_, gt + 44, Z0 + 56)]], float), A(x, gt + 20, Z0))[::-1], KAMIEN_C); b.kw([[(x - w_, gt + 44, Z0), (x + w_, gt + 44, Z0), (x + w_, gt + 44, Z0 + 56), (x - w_, gt + 44, Z0 + 56)]], TECH); pas(b, x - w_, x + w_, gt, gt + 44, Z0 + .4, PLYTA_S)
                for s in (-1, 1): F = [(x + s * w_, gt, Z0), (x + s * w_, gt + 44, Z0), (x + s * w_, gt + 44, Z0 + 56), (x + s * w_, gt, Z0 + 56)]; b.kw([F[::s]], KAMIEN_C)
                b.kw([[(x - 26, gt + 12, Z0 + 55), (x + 26, gt + 12, Z0 + 55), (x + 26, gt + 18, Z0 + 55), (x - 26, gt + 18, Z0 + 55)][::-1]], LAMPA)
                for u, d, h, m in ((-20, 22, 24, GRANAT), (2, 26, 13, KAMIEN), (2.6, 27, 26, ROLETA), (22, 20, 13, MOSIADZ_C)): b.pudlo(x + u - 9, x + u + 9, gt + d - 9, gt + d + 9, Z0 + (13 if h == 26 else 0), Z0 + h, m, 'z- g+')
            else: b.kw([[(x - w_, gt, Z0), (x + w_, gt, Z0), (x + w_, gt, Z0 + 52), (x - w_, gt, Z0 + 52)]], CIEPLO_P)
        else: roleta(b, x, gt, Z0, detal)
        if detal > 1:
            for u in (-w_ - 18, w_ + 18):                                      # klingi światła między bramami
                if min(abs(x + u - v) for v in ZG) > 24 and abs(x + u) > 100: b.pudlo(x + u - 4.5, x + u + 4.5, g - 3, g, Z0 + 62, Z0 + 132, MOSIADZ, 'g+ z-'); b.pudlo(x + u - 1.8, x + u + 1.8, g - 4.6, g - 3, Z0 + 66, Z0 + 128, KLOSZ, 'g+')
    portal(b, detal)
    # podcień z ławą światła: świeci w górę po ścianie na całej długości, poza portalem
    for a, c in ((x0, -Q['zew']), (Q['zew'], x1)): lico(b, [(g - 9, Z0), (g - 9, Z0 + 7), (g - 5, Z0 + 7), (g - 5, Z0 + 5.5), (g - 1, Z0 + 5.5)], a, c, [KAMIEN, KAMIEN_J, KAMIEN_J, LAMPA], (g + 20, Z0 - 20))
    # gzyms na wysokości peronu: turkusowa linia kolei widoczna z kanału i z parkingu
    # spód gzymsu to jedna długa lampa: oświetla ścianę między łukami z góry, a znad kanału jej nie widać
    for a, c in ((x0, -Q['zew']), (Q['zew'], x1)):
        if detal > 1: lico(b, [(g + 6, zg - 8), (g - 1.5, zg - 6), (g - 9, zg - 3), (g - 11, zg - 1), (g - 11, zg + 9), (g - 12.5, zg + 9), (g - 12.5, zg + 16), (g - 11, zg + 16), (g - 14, zg + 19), (g - 14, zg + 26), (g + 14, zg + 26)], a, c, [KAMIEN_J, LAMPA, MOSIADZ, KAMIEN_J, MOSIADZ, TURKUS_L, MOSIADZ, KAMIEN_J, KAMIEN_J, KAMIEN_J], (g + 40, zg))
        else: lico(b, [(g, zg - 6), (g - 12, zg + 8), (g - 12, zg + 16), (g - 14, zg + 26), (g + 14, zg + 26)], a, c, [KAMIEN_J, TURKUS_L, KAMIEN_J, KAMIEN_J], (g + 40, zg))


def peron(b, x0, x1, detal=2):
    """Peron od strony kanału: posadzka, ciepła linia bezpieczeństwa i turkusowa krawędź, lico nad torem z pomostem obsługi."""
    k, g0, z = G - KR, TA + 5, PERON
    pas(b, x0, x1, g0, g0 + 26, z, PLYTA_S); pas(b, x0, x1, g0 + 26, k - 30, z, POSADZKA); pas(b, x0, x1, k - 30, k - 22, z + .1, LAMPA); pas(b, x0, x1, k - 22, k, z, PLYTA_S)
    lico(b, [(k, z), (k + 3, z - 2), (k + 3, z - 9), (k, z - 11), (k, z - 24), (k - 26, z - 36), (k - 26, Z0 + 96), (k - 8, Z0 + 92), (k - 8, Z0 + 86), (k - 26, Z0 + 82), (k - 26, Z0)], x0, x1, [KAMIEN_J, TURKUS_L, KAMIEN_J, KAMIEN_J, KAMIEN_C, TECH_C, STAL, LAMPA, KAMIEN_C, TECH_C], (k - 120, z - 60))
    if detal:                                                                  # filary pod peronem w osiach żeber
        for x in (*ZG, *ZM): b.slup([(np.array(oblo(9, 13, 4, 2)) + A(x, k - 13), Z0), (np.array(oblo(9, 13, 4, 2)) + A(x, k - 13), z - 62), (np.array(oblo(15, 13, 4, 2)) + A(x, k - 13), z - 34)], [KAMIEN, KAMIEN_J], dol=False, gora=False)


def rekaw(b, x, detal=2):
    """Rękaw do luku statku: obrotowa wieżyczka na skraju peronu i oszklona gondola, złożona równolegle do toru (przy statku gra jej nie rusza)."""
    k, z = G - KR - 46, PERON; b.toczenie((x, k, z), [(15, 0), (15, 5), (11, 8), (11, 34), (13, 37), (13, 41), (.1, 45.5)], [KAMIEN_J, KAMIEN_J, SZKLO_M, MOSIADZ, KAMIEN_J, KAMIEN_J], 12 if detal > 1 else 6)
    s = np.array([(-8.5, 0), (-9.5, 3), (-9.5, 15), (-7, 20), (7, 20), (9.5, 15), (9.5, 3), (8.5, 0)]); C = A([[x + 12, k + 4, z + 13], [x + 60, k + 8, z + 13], [x + 98, k + 10, z + 13]])
    powloka(b, C, A(0, 0, 1), A(0, 1, 0), s, [KAMIEN_J, CIEPLE, KAMIEN_J, KAMIEN_J, KAMIEN_J, CIEPLE, KAMIEN_J, STAL], czapki=True); b.pudlo(x + 95, x + 101, k - 2, k + 21, z + 11, z + 35, MOSIADZ); b.pudlo(x + 88, x + 94, k + 4, k + 14, z, z + 13, STAL, 'z- z+')


def wyposazenie(b, detal=2):
    """Na peronie: rzędy drzew w długich misach ze stopniem, trzykondygnacyjne salony odjazdów, smukłe słupy światła; tablice kierunku na wysięgnikach żeber."""
    m, z = (TA + 32 + G - KR - 30) / 2, PERON
    for i, x in enumerate(OSIE):
        if i % 2 == 0:
            o = elipsa(41, 15, 18 if detal > 1 else 8, wyk=3); q = lambda k: o * k + A(x, m); b.slup([(q(1.10), z), (q(1.10), z + 1.6), (q(1), z + 1.6), (q(1), z + 4.6), (q(.93), z + 4.6), (q(.91), z + 3.8)] if detal > 1 else [(q(1), z), (q(1), z + 4.6), (q(.91), z + 3.8)], [KAMIEN_J, PLYTA_S, KAMIEN_J, MOSIADZ, KAMIEN_J] if detal > 1 else KAMIEN_J, dol=False, gora=False); b.wielokat(np.column_stack([q(.91), np.full(len(o), z + 3.8)]), OLIWKA)
            for j in range(6 if detal > 1 else 2): D.drzewo(b, x - 30 + j * (12 if detal > 1 else 60), m + (3.5 if j % 2 else -3.5), z + 3.8, 21 + 5 * ((j * 5 + i) % 3), ('platan', 'palma', 'lipa', 'palma')[(j + i) % 4])
        else:                                                                  # salon odjazdów: trzy szklane kondygnacje po 6 m między cienkimi stropami
            o = oblo(38, 10.5, 9.5, 3 if detal > 1 else 1); q = lambda k: o * k + A(x, m); H = [(q(1), z)]
            for k in range(3): H += [(q(1), z + 1.2 + 6.4 * k), (q(.97), z + 1.3 + 6.4 * k), (q(.97), z + 6.2 + 6.4 * k), (q(1), z + 6.3 + 6.4 * k)]
            if detal > 1: b.slup(H + [(q(1.05), z + 20.6), (q(1.05), z + 21.6), (q(.62), z + 25)], [KAMIEN_J, KAMIEN_J, CIEPLE, KAMIEN_J] * 3 + [KAMIEN_J, MOSIADZ, KAMIEN_J], dol=False)
            else: b.slup([(q(1), z), (q(1), z + 20), (q(1.05), z + 21), (q(.62), z + 25)], [CIEPLE, KAMIEN_J, KAMIEN_J], dol=False)
    if detal:
        for x in (*ZG, *ZM): lampa_slup(b, x, m, z, 46, KLOSZ, 2.2, 4)
        for x in (*ZG, *ZM):                                                   # reflektory na peronie przy stopach żeber, świecą w górę po porcelanie
            for u in (-1, 1): b.pudlo(x + u * 26 - 7, x + u * 26 + 7, TA + 8, TA + 20, z, z + 4, KAMIEN_J, 'z- z+') if detal > 1 else None; pas(b, x + u * 26 - 5.5, x + u * 26 + 5.5, TA + 9.5, TA + 18.5, z + 4, LAMPA)
    if detal > 1:                                                              # tablice kierunku w poprzek peronu, na porcelanowych wysięgnikach od żebra
        for x in ZG[1::2]:
            for zz in (z + 74, z + 106): b.pudlo(x - 5.6, x + 5.6, m - 67, m + 67, zz, zz + 4, KAMIEN_J, faza=1.2)
            for s in (-1, 1): b.pudlo(x - 5.6, x + 5.6, *sorted((m + s * 63.4, m + s * 67)), z + 78, z + 106, KAMIEN_J, 'z- z+'); spoczynek(b, x + s * 1.2, m - 62, m + 62, z + 80, z + 104, s, 1, 2); ekran(b, x + s * 3.8, m - 62, m + 62, z + 80, z + 104, s)
            p, _ = luk(np.linspace(.02, PI / 2, 80)); g0 = np.interp(z + 150, p[:, 1], p[:, 0]) + 24; C = A((x, g0 - 8, z + 150), (x, g0 + 26, z + 158), (x, m - 14, z + 150), (x, m, z + 128), (x, m, z + 109)); b.lamana(C, 6.4, 8.4, KAMIEN_J, gora=(1, 0, 0)); b.pudlo(x - 7, x + 7, m - 8, m + 8, z + 109, z + 114, MOSIADZ, faza=1)


def schody(b, x, detal=2):
    """Zejścia z peronu do pasażu: szklany wiatrołap nad biegiem schodów ruchomych przy ścianie szklanej."""
    g, z = TA + 19, PERON; n = 8 if detal > 1 else 4; t = np.linspace(0, PI, n + 1); P = np.stack([np.stack([0 * t + u, g - 11 * np.cos(t), z + 8 + 9 * np.sin(t)], 1) for u in (x - 34, x + 34)], 1); plaszcz(b, P, SZKLO_M, A(x, g, z)); b.pudlo(x - 34, x + 34, g - 11, g + 11, z + .2, z + .6, GRAFIT, 'z-')
    for s in (-1, 1): b.pudlo(x - 34, x + 34, g + s * 11 - .8, g + s * 11 + .8, z, z + 8, KAMIEN_J, 'z-'); b.kw([[(x + s * 34, g - 10, z + .7), (x + s * 34, g + 10, z + .7), (x + s * 34, g + 10, z + 8), (x + s * 34, g - 10, z + 8)][:: s]], CIEPLE)


def kladka(b, detal=2):
    """Przejście nad torem między peronami: oszklony most pod kalenicą i dwie szklane windy przy barkach."""
    z, h = KLADKA, 258.0; w = 13.0; C = [(0, G - h, z), (0, G, z), (0, G + h, z)]
    powloka(b, C, A(0, 0, 1), A(1, 0, 0), [(-w, -12), (-w - 3, -8), (-w - 3, 0), (-w, 2), (w, 2), (w + 3, 0), (w + 3, -8), (w, -12)], [KAMIEN_J, KAMIEN_J, KAMIEN_J, POSADZKA, KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN_J], czapki=True)
    for s in (-1, 1):
        b.kw([[(s * (w + 3.2), G - h, z - 6), (s * (w + 3.2), G + h, z - 6), (s * (w + 3.2), G + h, z - 3), (s * (w + 3.2), G - h, z - 3)][:: s]], TURKUS_L); b.kw([[(s * w, G - h, z + 2), (s * w, G + h, z + 2), (s * w, G + h, z + 18), (s * w, G - h, z + 18)][:: s]], SZKLO_M); b.pudlo(s * w - 1, s * w + 1, G - h, G + h, z + 18, z + 20, MOSIADZ)
        g = G + s * (h - 4); c = 15 if detal > 1 else 13                       # szyb windy: osiem mosiężnych prowadnic, szkło, kabina
        b.toczenie((0, g, PERON), [(c, 0), (c, 9), (c - 1, 9), (c - 1, z + 14 - PERON), (c + 3, z + 14 - PERON), (c + 3, z + 22 - PERON), (3, z + 28 - PERON)], [KAMIEN_J, KAMIEN_J, SZKLO_M, MOSIADZ, KAMIEN_J, KAMIEN_J], 12 if detal > 1 else 6)
        if detal > 1: k = np.arange(8) * PI / 4; b.skrzynie(np.column_stack([c * np.cos(k), g + c * np.sin(k), 0 * k + PERON + 9]), (2.2, 2.2, z + 5 - PERON), MOSIADZ, 'z- z+'); [b.toczenie((0, g, PERON + v), [(c + .8, 0), (c + .8, 5)], CIEPLE, 12) for v in (70, 190)]


def hala(detal=2, odmiana=0):
    b = Bufor()
    if detal == 0:
        import daleko; return daleko.hala()
    for x in ZG: zebro(b, x, detal, od=PORTAL['attyka'] + 4 if x == 0 else None)
    for x in ZM: zebro(b, x, detal, False)
    szklo(b, -POL, POL, detal); od = len(b.p); pasaz(b, -POL, POL, detal); peron(b, -POL, POL, detal); wyposazenie(b, detal)
    if detal > 1: [rekaw(b, x, detal) for x in (-320, -20, 190)]; [schody(b, x, detal) for x in (-ZEBRO * 2.5, ZEBRO * 2.5)]
    d0 = list(b.drzewa); lustro_g(b, od)
    if detal > 1: [cyfra(b, nr, os_bramy(i), G - ku * (TA + 34 - 3.2 - G) if ku > 0 else TA + 34 - 3.2, Z0 + 62, 36, ku, PLYTA) for i, c in BRAMY.items() if c == 'roleta' for nr, ku in ((1, -1), (2, 1))]
    b.drzewa += [(x, 2 * G - g, *r) for x, g, *r in d0]
    if detal > 1: kladka(b, detal)
    return b


if __name__ == '__main__':
    from kontrola_siatek import raport
    for d in (2, 1): raport(f'hala {d}', hala(d))
