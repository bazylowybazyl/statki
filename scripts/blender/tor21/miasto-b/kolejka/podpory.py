# WIELKA KOLEJKA · podpory: maszt i para masztów (żebro liścia), wspornik ze ściany Zapadliska, palec pętli. Miejsca z projektu (`projekt.podpory`).
# Trzon jest osobny dla każdej podpory, stopa i głowica to wspólne modele stawiane w wielu miejscach.
import math
import numpy as np
import projekt as J
from ksztalty import *

F = J.F
WEZEL = 13.0                                         # środek węzła głowicy pod stępką belki [m]
KOL_G = dict(porc=(PORC, ZLOTO, MOSIADZ, CIEPLE), rdza=(RDZA, RDZA2, MOSIADZ, ciemniej(POMAR, .9)))


# ── Stopa: kielich morskiej lilii na kesonie, promień trzonu 10 m (egzemplarz ma skalę r / 10) ──
def stopa(woda=True, poziom=0):
    b = Zbior(); sw = TURKUS if woda else CIEPLE; n = (28, 12, 6)[poziom]
    if poziom == 0:
        b.toczona([(25.5, -12, BETON), (25.5, -.5, PORC), (25.9, .2, PORC), (25.9, 2.0, sw), (25.9, 4.2, PORC), (25.4, 5.4, PORC), (24.6, 5.9, POSADZKA), (17.4, 6.1, PORC), (17.0, 9.4, ZLOTO), (16.4, 10.6, PORC), (13.4, 16.0, PORC), (11.6, 24.0, PORC), (10.7, 35.0, PORC), (10.4, 44.0, ZLOTO), (11.2, 44.6, ZLOTO), (11.2, 48.6, ZLOTO), (9.2, 49.6, PORC)], n=n)
        for i in range(8):                                                       # żebra kielicha: przenoszą trzon na keson
            a = 2 * PI * (i + .5) / 8; e = np.array([math.cos(a), math.sin(a), 0]); q = lambda r, z: e * r + np.array([0, 0, z]); b.zebro([q(23.6, 5.9), q(23.2, 7.6), q(17.6, 11.6), q(13.4, 21.0), q(11.4, 36.0), q(9.9, 38.0), q(10.5, 20.0), q(15.0, 5.9)], 1.5, PORC)
        for i in range(8): a = 2 * PI * i / 8; b.pudlo((23.7 * math.cos(a), 23.7 * math.sin(a), 6.9), (1.0, 1.0, 2.0), ZLOTO)      # polery na skraju pokładu
        for a in (.0, PI): e = np.array([math.cos(a), math.sin(a), 0]); t = np.array([-e[1], e[0], 0]); c = e * 16.95; b.czworokaty([[c - t * 1.3 + (0, 0, 6.2), c + t * 1.3 + (0, 0, 6.2), c * .992 + t * 1.3 + (0, 0, 8.9), c * .992 - t * 1.3 + (0, 0, 8.9)]], KABINA, N=np.broadcast_to(e, (1, 4, 3)))
    elif poziom == 1: k = szerzej(n); b.toczona([(25.7 * k, -12, BETON), (25.9 * k, 0, sw), (25.9 * k, 4.4, PORC), (24.6 * k, 5.9, tuple(np.array(POSADZKA) * .7 + np.array(PORC) * .3)), (18.2 * k, 8.6, PORC), (13.6 * k, 21.0, PORC), (11.0 * k, 46.0, ZLOTO), (11.0 * k, 49.0, ZLOTO)], n=n)
    else: k = szerzej(n); b.toczona([(25.7 * k, -12, BETON), (25.9 * k, 0, sw), (25.9 * k, 5.2, PORC), (13.4 * k, 20.0, PORC), (11.0 * k, 49.0, PORC)], n=n)
    return b


# ── Głowica: zero pod stępką belki (36 m pod osią toru), x wzdłuż toru, z ku belce ──
def _glowica_ramie(b, z, P, r, kol, n):
    b.rura(np.array(P), r, kol, n, (False, True), b=1.55, gora=(0, 1., 0), wykl=.72)


def glowica(ostra=False, styl='porc', poziom=0):
    """Węzeł z dwoma ramionami. Zwykła obejmuje skrzynię belki od spodu po listwę światła, `ostra` ściska głęboką stępkę sierpa."""
    b = Zbior(); c1, c2, mos, _ = KOL_G[styl]; W = -WEZEL; y1, z1 = (4.0, 13.0) if ostra else (8.9, 9.2); dl = 15.0 if ostra else 13.0
    if poziom:                                                                   # dalej: ta sama wiązka z mniejszej liczby boków
        n = (6, 4)[poziom - 1]; b.toczona([(1.5, W - 8, c1), (7.8 * szerzej(n), W - 2.5, mos if poziom == 1 else c1), (7.8 * szerzej(n), W + 2.0, c1), (3.0, W + 8, c1)], n=n, faza=PI / n)
        for z in (-1, 1):
            S = bezier3((0, z * 3.0, W + 1.5), (0, z * (y1 + 4.6), W + 5.0), (0, z * (y1 + 4.2), -1.5), (0, z * (y1 + 1.5), z1 - 1.2), 5 if poziom == 1 else 3); b.rura(S, np.linspace(3.9, 2.0, len(S)) * szerzej(4), c1, 4, (False, True), b=1.5, gora=(0, 1., 0), faza=PI / 4)
            if poziom == 1: b.pudlo((0, z * (y1 + 1.2), z1 - 3.4 if not ostra else z1 - 5.0), (dl, 2.0, 6.6 if not ostra else 9.5), mos)
        b.pudlo((0, 0, -1.6), (dl + 2, 6.8, 3.6), mos if poziom == 1 else ciemniej(mos, 1.0)); return b
    n = 12; f = np.linspace(-PI / 2, PI / 2, 6); prof = [(8.0 * max(math.cos(q), .02), W + 8.2 * math.sin(q), c1) for q in f]
    prof.insert(3, (8.7, W + 1.3, mos)); prof[2] = (8.7, W - 1.3, mos); prof.insert(2, (7.98, W - 1.32, mos)); prof.insert(5, (7.98, W + 1.32, c1))
    b.toczona(prof, n=n, wiek=False)
    for z in (-1, 1):
        S = bezier3((0, z * 3.0, W + 1.5), (0, z * (y1 + 4.6), W + 5.0), (0, z * (y1 + 4.2), -1.5), (0, z * (y1 + 1.5), z1 - 1.2), 9); _glowica_ramie(b, z, S, np.linspace(3.9, 2.0, 9), c1, 8)
        b.pudlo((0, z * (y1 + .95), z1 - 3.4 if not ostra else z1 - 5.0), (dl, 1.5, 6.6 if not ostra else 9.5), mos, sciecie=.0)                       # szczęka przy skrzyni
        b.pudlo((0, z * (y1 + 1.95), z1 - 3.4 if not ostra else z1 - 5.0), (dl * .62, .8, 3.4), c2)
        for x in (-1, 1): b.zebro([(x * 3.1, z * 5.2, W + 5.6), (x * 3.1, z * (y1 + 2.6), W + 11.5), (x * 5.6, z * (y1 + 1.6), z1 - 4.0), (x * 5.6, z * (y1 + .4), z1 - 6.4), (x * 3.4, z * 2.6, -1.4), (x * 3.0, z * 1.6, W + 7.2)], .8, c1)           # węzłówki między ramieniem a siodłem
    b.pudlo((0, 0, -.75), (dl + 2, 6.4 if ostra else 7.4, 1.9), mos, sciecie=.8); b.pudlo((0, 0, -3.4), (8.0, 4.4, 4.2), c1); [b.czworokaty([[(x * dl / 2 + 1.1 * x, y - .5, -1.3), (x * dl / 2 + 1.1 * x, y + .5, -1.3), (x * dl / 2 + 1.1 * x, y + .5, -.4), (x * dl / 2 + 1.1 * x, y - .5, -.4)]], CIEPLE, N=np.broadcast_to((x, 0, 0.), (1, 4, 3))) for x in (-1, 1) for y in (-2, 0, 2)]
    return b


# ── Trzon ──
def _listwa(b, S, rr, o, kol, w, wys=1.1, lip=ZLOTO, scian=0):
    """Linia światła na zewnętrznej krawędzi trzonu: wypukła szyna z trzema świecącymi ściankami, więc widać ją także z boku i z daleka; przy trzonie mosiężny brzeg. `scian` — trzon o tylu bokach ma krawędź na osi listwy, więc brzeg schodzi niżej niż na kole."""
    T = jedn(np.gradient(S, axis=0)); O = jedn(o[None] - (T @ o)[:, None] * T); V = np.cross(T, O); w = np.broadcast_to(np.asarray(w, float), (len(S),))[:, None]; r = rr[:, None]; q = lambda y, h: S + O * (r + h) + V * y; pas = lambda A, C, k, N0, N1: b.czworokaty(np.stack([A[:-1], A[1:], C[1:], C[:-1]], 1), k, N=np.stack([N0[:-1], N0[1:], N1[1:], N1[:-1]], 1)); wy = wys + .10 * w
    pas(q(-w * .7, wy), q(w * .7, wy), kol, O, O); D = -(1 - np.sqrt(np.clip(1 - (w / np.maximum(r, w)) ** 2, 0, 1))) * r * .9; D = np.minimum(D, -w * math.tan(PI / scian) - .1) if scian else D
    for z in (-1, 1): pas(q(z * w * .7, wy), q(z * w, D), kol, jedn(O + z * V), jedn(O * .3 + z * V))
    if lip is not None and len(lip):
        for z in (-1, 1): pas(q(z * w, D + .35), q(z * (w + .9), D - .9), lip, jedn(O + z * V), jedn(O + z * V))


def _obejma(b, S, rr, t, wys, wyst, kol, o, n, bb):
    """Pierścień na trzonie w ułamku drogi t: walec z fazami."""
    d = np.concatenate([[0], np.linalg.norm(np.diff(S, axis=0), axis=1).cumsum()]); s = t * d[-1] + np.array([-.5, -.5, -.36, .36, .5, .5]) * wys; P = np.stack([np.interp(s, d, S[:, k]) for k in range(3)], 1); r = np.interp(s, d, rr) + np.array([-.3, .4 * wyst, wyst, wyst, .4 * wyst, -.3]); P[0] = P[1]; P[-1] = P[-2]; T = jedn(P[3] - P[2]); O = jedn(o - (o @ T) * T); V = np.cross(T, O); f = np.linspace(0, 2 * PI, n, endpoint=False) + PI / n; K = np.cos(f)[:, None] * O + bb * np.sin(f)[:, None] * V; Q = P[:, None] + r[:, None, None] * K[None]; b.plat(Q, kol, v=True, zn=P, ostre_u=(1, 2, 3, 4))


def os_trzonu(q):
    """Oś masztu od stopy do węzła głowicy: u dołu prawie pion, u góry wygięcie ku belce (jak w projekcie)."""
    g = float(F.sierp(np.array([q['s']]))[0]); gl = q['gl'] - q['gora'] * g; st = q['st']; d = max(gl[2] - st[2], 1); w = gl - q['gora'] * WEZEL; sr = np.array([*(st[:2] + (gl[:2] - st[:2]) * .10), st[2] + d * .62]); return gl, w, bezier(st, sr, w - q['gora'] * min(7 + .017 * d, .3 * d), 40), g


def trzon(q, poziom=0):
    """Trzon w układzie stopy (zero w `st`, osie planu)."""
    gl, w, S, g = os_trzonu(q); S = np.vstack([S, w]); d = np.concatenate([[0], np.linalg.norm(np.diff(S, axis=0), axis=1).cumsum()]); st = q['st']; H = d[-1]; r0 = q['r']; r1 = min(max(4.4, r0 * .42), 7.0); start = min(3.4 * r0, .30 * H); b = Zbior(); ns, np_ = ((14, 7, 4)[poziom], (15, 6, 3)[poziom])
    s = np.linspace(start / H, 1, np_ + 1) * H; s = s if poziom else np.concatenate([s[:-1] - 0, [H - r1 * .9, H]]); P = np.stack([np.interp(s, d, S[:, k]) for k in range(3)], 1) - st; u = s / H; r = (r0 + (r1 - r0) * u ** .85); o = np.array([st[0] - gl[0], st[1] - gl[1], 0.]); o = jedn(o) if np.linalg.norm(o) > 1 else np.array([1., 0, 0]); bb = 1 - .14 * np.sin(PI * u)
    b.rura(P, r * (szerzej(ns) if poziom else 1), PORC, ns, (True, True), b=bb, gora=o, faza=0 if poziom else PI / ns)
    if H < 90 and poziom == 0: _obejma(b, P, r, .62, 5.0, .7, ZLOTO, o, ns, .9); return b
    if poziom == 0:
        _obejma(b, P, r, .70, .055 * H + 8, .9, ZLOTO, o, ns, .9)
        if H > 200: _obejma(b, P, r, .30, 4.0, .8, MOSIADZ, o, ns, .9); _obejma(b, P, r, .50, 3.4, .7, MOSIADZ, o, ns, .9)
        k = np.linspace(.06, .60, 9); Q = np.stack([np.interp(k, u, P[:, i]) for i in range(3)], 1); _listwa(b, Q, np.interp(k, u, r), o, CIEPLE, 1.0 + .055 * r0)
        if H > 200: k = np.linspace(.78, .955, 5); Q = np.stack([np.interp(k, u, P[:, i]) for i in range(3)], 1); _listwa(b, Q, np.interp(k, u, r), o, CIEPLE, .9 + .03 * r0)
    else:
        k = np.linspace(.70 - .04, .70 + .05, 2); Q = np.stack([np.interp(k, u, P[:, i]) for i in range(3)], 1); b.rura(Q, np.interp(k, u, r) * szerzej(ns) + (.8 if poziom == 1 else 1.0), ZLOTO, ns, (True, True), gora=o, b=.9)
        k = np.linspace(.06, .94, 7 if poziom == 1 else 3); Q = np.stack([np.interp(k, u, P[:, i]) for i in range(3)], 1); _listwa(b, Q, np.interp(k, u, r) * szerzej(ns) + .1, o, ciemniej(CIEPLE, .9), (1.4 if poziom == 1 else 2.0) + .055 * r0, 1.5, lip=None, scian=ns)
    return b


# ── Wspornik ze ściany Zapadliska: liść o dwóch pasach i żyłkach, płyta kotwiąca z węzłówkami ──
def wspornik(q, poziom=0):
    """Układ punktu `st` na ścianie, osie planu. Dolny pas niesie belkę, górny odciąga go do ściany, między nimi żyłki co kilkadziesiąt metrów."""
    st, gora = q['st'], q['gora']; nisko = q['gl'][2] < -500; c1, c2, mos, sw = KOL_G['rdza' if nisko else 'porc']; c2 = ciemniej(c1, .78); w = q['gl'] - gora * WEZEL - st; k = np.array([w[0], w[1], 0.]); L = np.linalg.norm(k); k /= L; e0 = min(118.0, L - 75); w = w - k * e0; L -= e0;      # moduły „Podszewka” i gzyms wystają ze ściany ok. 115 m: kotwa siedzi na ich licu
    z = np.array([0, 0, 1.]); bok = np.cross(k, z); H = w[2]; b = Zbior(); n = (22, 12, 5)[poziom]; m = (12, 6, 4)[poziom]
    dol = bezier3((0, 0, 0), k * L * .30 - z * 16, w - gora * (.42 * H + 30) - k * L * .16, w - gora * 6.5, n); D = min(92.0, .30 * L + 34); t = np.linspace(0, 1, n); gr = bezier3(z * D, k * L * .26 + z * (D - 4 + .03 * H), w - gora * (.30 * H + 8) - k * L * .24, dol[int(.90 * (n - 1))] + gora * 2.0, n); r = 15.5 - 9.2 * t ** .9; rg = 8.6 - 5.0 * t
    b.rura(np.vstack([dol, w]) if poziom == 0 else dol, np.append(r, 5.6) if poziom == 0 else r * szerzej(m), c1, m, (True, True), b=.72, gora=bok); b.rura(gr, rg * (szerzej(max(3, m - 4)) if poziom else 1), c1, max(3, m - 4), (True, True), b=.8, gora=bok)
    zyl = (.10, .22, .34, .46, .58, .70) if poziom < 2 else (.14, .40, .64)
    for i, a in enumerate(zyl):                                                      # żyłki pochylone ku belce, w węzłach mosiężne obejmy
        j, e = min(n - 1, int(round((a + .10) * (n - 1)))), int(round(a * (n - 1))); A, C = dol[j], gr[e]; s = bezier(A, (A + C) / 2 + k * 7, C, 5 if poziom == 0 else 2); b.rura(s, np.interp(np.linspace(0, 1, len(s)), (0, .5, 1), (4.2, 2.7, 3.4)) * (1.21 if poziom else 1), c1, 6 if poziom == 0 else 3, (False, False))
        if poziom == 0:
            _obejma(b, dol, r, j / (n - 1), 7.0, .9, mos, bok, m, .72); _obejma(b, gr, rg, e / (n - 1), 5.0, .7, mos, bok, 8, .8)
            G = [A + z * r[j] * .5 - k * 1, A + (C - A) * .42 + k * 4, A + jedn(dol[min(n - 1, j + 1)] - dol[j]) * 26 + z * r[j] * .45]; b.zebro(G, 2.0, c1)
    if poziom < 2: _listwa(b, dol[1:-1], r[1:-1] * .72, -z, sw, 1.5 if poziom == 0 else 2.2, lip=mos if poziom == 0 else None)
    # płyta kotwiąca: na ścianie, z kołnierzami obu pasów, śrubami i węzłówkami
    if poziom == 0:
        ob = np.array([(-34, -30), (34, -30), (42, -20), (42, D + 16), (30, D + 30), (-30, D + 30), (-42, D + 16), (-42, -20)], float); pl = lambda e, sk=1.0: np.stack([bok * x * sk + z * ((y - D / 2) * sk + D / 2) + k * e for x, y in ob])
        b.plat(np.stack([pl(-14), pl(3), pl(6, .94)]), c2, v=True, gladko=False, zn=z * D / 2 - k * 6); b.denko(pl(6, .94), c1, k); b.denko(pl(-14), c2, -k); b.plat(np.stack([pl(6.1, .90), pl(6.1, .87)]), sw, v=True, gladko=False, zn=z * D / 2 - k * 40)
        for c0, rr in ((np.zeros(3), 15.5), (z * D, 8.6)): P = np.stack([c0 + k * e for e in (4, 9, 9.2, 24)]); R = np.array([rr * 1.75, rr * 1.68, rr * 1.42, rr * 1.01]); f = np.linspace(0, 2 * PI, 16, endpoint=False); Q = P[:, None] + R[:, None, None] * (np.cos(f)[:, None] * bok * 1.0 + np.sin(f)[:, None] * z * .86)[None]; b.plat(Q, np.array([[mos] * 16, [mos] * 16, [c1] * 16], float), v=True, zn=P, ostre_u=(1, 2))
        for x in (-1, 1):
            for c0, rr, dl in ((np.zeros(3), 15.5, 46), (z * D, 8.6, 30)): b.zebro([c0 + bok * x * rr * .7 + k * 5, c0 + bok * x * rr * 2.35 + k * 5, c0 + bok * x * rr * 2.1 + k * 8, c0 + bok * x * rr * 1.0 + k * dl], 2.4, c1)
            b.zebro([z * 14 + bok * x * 5 + k * 5, z * (D - 9) + bok * x * 5 + k * 5, z * (D - 9) + bok * x * 5 + k * 16, z * D / 2 + bok * x * 5 + k * 9, z * 15 + bok * x * 5 + k * 26], 2.0, c1)
        sr = Zbior(); sr.toczona([(3.6, 0, mos), (3.6, 2.6, mos), (2.2, 3.8, mos)], n=6); M = np.stack([bok, np.cross(k, bok), k], 1)
        for x in (-31, 31):
            for y in (-19, D * .30, D * .70, D + 19): b.wstaw(sr, M, bok * x + z * y + k * 5.6)
    else: ob = ((-1, -28), (1, -28), (1, D + 28), (-1, D + 28)); b.plat(np.stack([np.stack([bok * x * 40 + z * y + k * e for x, y in ob]) for e in (-14, 6)]), c2, v=True, gladko=False, zn=z * D / 2 - k * 4); b.denko([bok * x * 40 + z * y + k * 6 for x, y in ob], c1, k); b.denko([bok * x * 40 + z * y - k * 14 for x, y in ob], c2, -k)
    return Zbior().wstaw(b, None, k * e0)


# ── Palec pętli: gruby u dołu, wygięty na zewnątrz jej płaszczyzny, trzy ramiona jak konary z błoną w pachwinie ──
def palec(q, poziom=0):
    """Układ stopy. Konar wychodzi z trzonu po jego stycznej i dochodzi do stępki prosto od spodu belki, więc nigdzie nie ma kolanka. → (zbiór, głowice)."""
    st = q['st']; z = np.array([0, 0, 1.]); b = Zbior(); n = (28, 9, 4)[poziom]; m = (16, 8, 4)[poziom]; cele = []
    lu = np.arange(F.s_zn('lej') + 100, F.s_zn('petla1') - 40, 2.0); P, Tt, R, U_ = F.ramka(lu); gg = F.sierp(lu)
    for r in q['ramiona']: j = int(np.argmin(np.linalg.norm(P - U_ * (32 + gg)[:, None] - r, axis=1))); cele.append((float(lu[j]), P[j] - U_[j] * (36 + gg[j]) - st, U_[j], Tt[j], float(gg[j])))
    w = cele[-1][1] - cele[-1][2] * WEZEL; H = w[2]; sred = np.mean([c[2] for c in cele], 0); zew = jedn(-np.array([sred[0], sred[1], 0.])); U1 = cele[-1][2]      # `zew`: od środka pętli
    S = bezier3((0, 0, 0), z * H * .46 + zew * 30, w - U1 * 62 - z * H * .20, w, n + 3); d = np.concatenate([[0], np.linalg.norm(np.diff(S, axis=0), axis=1).cumsum()]); u = d / d[-1]; r = 17.0 - 10.8 * u ** 1.05; a0 = .075; k = u > a0
    S1 = np.vstack([[np.interp(a0, u, S[:, i]) for i in range(3)], S[k]]); r1 = np.append(np.interp(a0, u, r), r[k]); b.rura(S1, r1 * (szerzej(m) if poziom else 1), PORC, m, (True, True), b=.86, gora=zew, faza=0 if poziom else PI / m); na1 = lambda t: (t - a0) / (1 - a0)
    if poziom < 2: e = np.linspace(.09, .86, 16 if poziom == 0 else 6); Q = np.stack([np.interp(e, u, S[:, i]) for i in range(3)], 1); _listwa(b, Q, np.interp(e, u, r), zew, CIEPLE, 1.7 if poziom == 0 else 2.4, lip=ZLOTO if poziom == 0 else None)
    if poziom == 0: [_obejma(b, S1, r1, na1(t), wys, 1.1, MOSIADZ, zew, m, .86) for t, wys in ((.13, 7.0), (.27, 5.0))]
    for _, cel, U1, T1, g in cele[:-1]:
        hub = cel - U1 * WEZEL; j = int(np.argmin(np.abs(S[:, 2] - (hub[2] - 74)))); A, Ta = S[j], jedn(np.gradient(S, axis=0)[j]); rr = r[j]; dl = np.linalg.norm(hub - A); K = bezier3(A - Ta * 4, A + Ta * dl * .42, hub - U1 * dl * .46, hub, (14, 6, 3)[poziom]); t = np.linspace(0, 1, len(K)); rk = rr * .74 * (1 - t) ** 1.4 + 5.0 * (1 - (1 - t) ** 1.4)
        b.rura(K, rk * (szerzej((12, 6, 3)[poziom]) if poziom else 1), PORC, (12, 6, 3)[poziom], (True, True), b=.86, gora=zew)
        if poziom: continue
        _obejma(b, S1, r1, na1(u[j]), 13.0, 1.3, ZLOTO, zew, m, .86); _obejma(b, K, rk, .62, 6.0, .8, ZLOTO, zew, 12, .86)
        kd = np.concatenate([[0], np.linalg.norm(np.diff(K, axis=0), axis=1).cumsum()]); f = lambda q_, D_, X: np.stack([np.interp(q_, D_, X[:, c]) for c in range(3)], 1); l1, l2 = f(np.linspace(.22, .58, 5) * kd[-1], kd, K), f(np.linspace(12, .58 * kd[-1], 5), d - d[j], S); b.zebro([*l1, *bezier(l1[-1], (l1[-1] + l2[-1]) / 2 - z * 12, l2[-1], 5)[1:-1], *l2[::-1]], 2.6, PORC)      # błona w pachwinie konara
    return b, cele


if __name__ == '__main__':
    import sys
    sys.stdout.reconfigure(encoding='utf-8'); W = J.podpory()
    print('stopa', [stopa(True, p).ile for p in range(3)], 'głowica', [glowica(o, 'porc', p).ile for o in (0, 1) for p in range(3)])
    for r in ('maszt', 'para'): L = [q for q in W if q['rodzaj'] == r]; print(r, len(L), [(min(v), max(v), sum(v)) for v in ([trzon(q, p).ile for q in L] for p in range(3))])
    print('wspornik', [wspornik(q, p).ile for q in W if q['rodzaj'] == 'wspornik' for p in range(3)], 'palec', [palec(q, p)[0].ile for q in W if q['rodzaj'] == 'palec' for p in range(3)])
