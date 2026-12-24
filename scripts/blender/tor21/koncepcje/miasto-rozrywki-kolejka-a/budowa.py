# KOLEJKA „PASAT” i PARK „RAFA” · bryły do obrazów z Blendera. Kształty biorą się z kolejka.py i park.py (czysty numpy); tu tylko siatki.
# Zbieracz brył i paleta są wspólne z miastem (miasto-rozrywki/siatki.py), więc kolejka wygląda na dzieło tego samego architekta.
import math
import numpy as np
import bpy
import kolejka as Q, park as PK
import siatki as SI
from siatki import Bryla, PORC, KREM, PIASK, ZLOTO, MOSIADZ, GRAFIT, STAL, BETON, OKNA, ZIELEN, BASEN, CIEPLE, CIEPLE2, CYJAN, CYJAN2, POMAR, KABINA
U = Q.U
KORAL = (1.0, .20, .12, .81); KORAL2 = (.55, .10, .06, .81); BIALE = (.9, .86, .78, .81); TRAWA = (.075, .16, .04, 0.); WODA_S = (.10, .75, .80, .85)
TKANINY = [(.70, .12, .08, 0.), (.75, .50, .10, 0.), (.10, .45, .50, 0.), (.80, .76, .68, 0.), (.60, .25, .40, 0.)]


def loft(b, R, kolory, zamkn=False):
    """Powłoka z przekrojów R (k × j × 3); barwa osobno dla każdego pasa między punktami przekroju."""
    J = R.shape[1]
    for j in range(J if zamkn else J - 1): j2 = (j + 1) % J; b.czworokaty(np.stack([R[:-1, j], R[1:, j], R[1:, j2], R[:-1, j2]], 1), kolory[j])


def _przekroje(S, L, G_, prof):
    p = np.array([(q[0], q[1]) for q in prof], float); return S[:, None] + p[None, :, :1] * L[:, None] + p[None, :, 1:2] * G_[:, None]


def belka():
    """Belka: płaskie skrzydło 38 m z dwoma torami na grzbiecie i kil jak stępka łodzi. Od spodu turkusowa linia światła, na kantach mosiądz i ciepła
    linia; co 55 m żebro (ość). Na odcinkach napędu magnetycznego między torami świeci stojan."""
    K = Q.kolejka(); bl = K['belka']; o = K['obieg']; b = Bryla(); kr = 2; ix = np.arange(0, len(bl['os']), kr); S, L, G_ = bl['os'][ix], bl['bok'][ix], bl['gora'][ix]; w = Q.BELKA['szer'] / 2; r = Q.ROZSTAW
    prof = [(-w, 0, CIEPLE), (-w + 2.6, 0, ZLOTO), (-w + 3.6, 0, GRAFIT), (-r - 3.4, 0, STAL), (-r - 3.4, 1.3, STAL), (-r + 3.4, 1.3, STAL), (-r + 3.4, 0, GRAFIT), (-2.2, 0, GRAFIT), (-2.2, .5, None), (2.2, .5, GRAFIT), (2.2, 0, GRAFIT), (r - 3.4, 0, STAL), (r - 3.4, 1.3, STAL), (r + 3.4, 1.3, STAL), (r + 3.4, 0, GRAFIT), (w - 3.6, 0, ZLOTO), (w - 2.6, 0, CIEPLE), (w, 0, CIEPLE),
            (w, -1.3, PORC), (8.5, -3.6, PORC), (5.0, -9.2, CYJAN), (3.0, -11.4, CYJAN), (-3.0, -11.4, CYJAN), (-5.0, -9.2, PORC), (-8.5, -3.6, PORC), (-w, -1.3, CIEPLE)]
    R = _przekroje(S, L, G_, prof); n = len(bl['os']); p = o['pocz']; nap = (np.abs(o['naped'][p[1]:p[1] + n]) > .25) | (np.abs(o['naped'][p[3]:p[3] + n - 1][::-1].tolist() + [0]) > .25)[:n]; nap = nap[ix][:-1]
    kol = [q[2] for q in prof]; J = len(prof)
    for j in range(J):
        j2 = (j + 1) % J; Qd = np.stack([R[:-1, j], R[1:, j], R[1:, j2], R[:-1, j2]], 1)
        if kol[j] is None: b.czworokaty(Qd[nap], POMAR); b.czworokaty(Qd[~nap], STAL)
        else: b.czworokaty(Qd, kol[j])
    for i in range(0, len(S), 11):                                                              # ości: żebro od kila do kantu skrzydła
        for z in (-1, 1): q = [S[i] + z * a * L[i] + c * G_[i] for a, c in ((w, -1.1), (8.5, -3.6), (5.0, -9.2), (w * .78, -5.2))]; b.czworokaty([q], PORC); q2 = [v + bl['T'][ix[i]] * 1.6 for v in q]; b.czworokaty([q2[::-1]], PORC); b.czworokaty([[q[0], q[3], q2[3], q2[0]]], ZLOTO)
    b.obiekt('KP belka', plan=True)
    for nr, N in enumerate(K['nawroty']):                                                       # pętle nawrotowe: jeden tor, węższe skrzydło
        b = Bryla(); T = np.gradient(N, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); pz = o['pocz']; sl = slice(pz[2], pz[3]) if nr == 0 else None; Gn = o['gora'][sl] if sl else np.concatenate([o['gora'][pz[4]:], o['gora'][:pz[1]]]); k = min(len(Gn), len(N)); N, T, Gn = N[:k:2], T[:k:2], Gn[:k:2]; Ln = np.cross(T, Gn); w2 = 11.0
        prof2 = [(-w2, 0, CIEPLE), (-w2 + 2.2, 0, GRAFIT), (-3.4, 0, STAL), (-3.4, 1.3, STAL), (3.4, 1.3, STAL), (3.4, 0, GRAFIT), (w2 - 2.2, 0, CIEPLE), (w2, 0, ZLOTO), (w2, -1.0, PORC), (4.2, -6.0, CYJAN), (2.4, -8.0, CYJAN), (-2.4, -8.0, CYJAN), (-4.2, -6.0, PORC), (-w2, -1.0, ZLOTO)]
        loft(b, _przekroje(N, Ln, Gn, prof2), [q[2] for q in prof2], True); b.obiekt(f'KP nawrót {nr}', plan=True)


def _bezier(a, b, c, n=14): t = np.linspace(0, 1, n)[:, None]; return (1 - t) ** 2 * np.asarray(a, float) + 2 * t * (1 - t) * np.asarray(b, float) + t * t * np.asarray(c, float)


def _stopa(b, st, r, woda):
    """Stopa masztu: na wodzie okrągły keson z turkusowym pierścieniem, na lądzie i półce cokół z ciepłą linią."""
    x, g, h = st; b.toczona([(r * 2.6, h - 6, BETON), (r * 2.6, h + 3, WODA_S if woda else CIEPLE2), (r * 2.45, h + 5, PORC), (r * 1.5, h + 16, PORC), (r * 1.05, h + 34, PORC)], (x, g, 0), 28)


def podpory():
    """Maszty: wygięte jak żebro liścia, stopa obok belki, głowa chwyta kil widełkami. Wysokie („ość”) mają dwa ramiona schodzące się pod belką."""
    b = Bryla(); K = Q.kolejka(); bl = K['belka']
    for p in Q.podpory():
        gl = np.asarray(p['glowa'], float); i = int(p['s'] / Q.DS) if p['rodzaj'] != 'kolyska' else 0; L = bl['bok'][i]; G_ = bl['gora'][i]
        if p['rodzaj'] in ('maszt', 'osc'):
            for st in p['stopy']:
                d = gl[2] - st[2]; r0 = 8.5 + .017 * d; sr = np.array([st[0] + (gl[0] - st[0]) * .12, st[1] + (gl[1] - st[1]) * .12, st[2] + d * .62]); szyja = gl - G_ * (18 + .03 * d); S = np.vstack([_bezier(st, sr, szyja, 16), gl[None]]); rr = np.concatenate([np.linspace(r0, max(5.5, r0 * .42), 16), [4.6]])
                b.rura(S, rr, PORC, 10); _stopa(b, st, r0, float(U.lad(np.array([[st[0]]]), np.array([[st[1]]]))[0, 0]) < 0 and st[2] < 30); b.rura(S[11:14], rr[11:14] + .7, ZLOTO, 10); b.rura(S[13:15], rr[13:15] + .9, CIEPLE, 10)
            for z in (-1, 1): b.rura(np.array([gl - G_ * 12, gl - G_ * 3 + z * 9 * L, gl + G_ * 7.4 + z * 8.5 * L]), [4.2, 3.2, 2.4], PORC, 6)      # widełki pod kilem
        elif p['rodzaj'] == 'wspornik':
            dol, gora = p['stopy']; b.rura(np.vstack([_bezier(dol, (dol + gl) / 2 - (0, 0, 60), gl - G_ * 6, 12)]), np.linspace(13, 5, 12), KREM, 8); b.rura(np.array([gora, gl - G_ * 4]), [5.5, 3.4], KREM, 6); b.rura(np.array([dol, gora]), 7.0, BETON, 6); b.rura(np.array([gora + (0, 0, 4), gora + (0, 0, 9)]), 9.0, CYJAN, 8)
        else:
            st = p['stopy'][0]; top = gl; H = top[2] - st[2]; S = _bezier(st, st + (0, 0, H * .55), top, 18); rr = np.linspace(24, 6.5, 18); b.rura(S, rr, PORC, 10); _stopa(b, st, 24, True); b.rura(S[13:15], rr[13:15] + .8, ZLOTO, 10); b.rura(S[15:17], rr[15:17] + .9, CIEPLE, 10)
            for od, do in p['ramiona']: od = S[np.argmin(np.abs(S[:, 2] - od[2]))]; b.rura(np.array([od, (od + do) / 2 + (0, 0, 14), do]), [4.4, 3.4, 2.6], PORC, 6)
    b.obiekt('KP podpory', plan=True)


def _wagon(b, C, T, L, G_, czolo=0, kolor=KORAL):
    """Wagon 22 m: obły kadłub okrakiem na torze, pas okien, linia światła wzdłuż burt; pierwszy i ostatni mają długi dziób."""
    dl = Q.SKLAD['dl_wagonu'] - 1.2; w, h = Q.SKLAD['szer'] / 2, Q.SKLAD['wys']; ob = [(-w * .62, 1.0), (-w, 2.4), (-w, 5.0), (-w * .93, 6.3), (-w * .55, h), (w * .55, h), (w * .93, 6.3), (w, 5.0), (w, 2.4), (w * .62, 1.0)]; kol = [PORC, PORC, kolor, OKNA, PORC, OKNA, kolor, PORC, PORC, GRAFIT]
    st = np.array([-.5, -.42, -.2, .2, .42, .5]); sk = np.ones(6); sk[0], sk[-1] = .82, .82
    if czolo: e = (0, 1) if czolo < 0 else (-1, -2); sk[e[0]], sk[e[1]] = .16, .62
    R = np.stack([np.stack([C + T * (a * dl) + L * (x * s_) + G_ * (1.0 + (z - 1.0) * (s_ if czolo and s_ < .7 else 1)) for x, z in ob]) for a, s_ in zip(st, sk)]); loft(b, R, kol, True)
    for e, s_ in ((0, sk[0]), (-1, sk[-1])): b.denko(R[e] if e else R[e][::-1], CIEPLE if (czolo > 0 and e == -1) else (KORAL if (czolo < 0 and e == 0) else GRAFIT))


def sklady(t, n=Q.N_SKLADOW):
    """Składy w chwili t; za jadącym ciągnie się smuga światła (jak za promami miasta), żeby pęd było widać także na nieruchomym obrazie."""
    st = bpy.data.objects.get('KP składy')
    if st: me = st.data; bpy.data.objects.remove(st); bpy.data.meshes.remove(me)
    b = Bryla(); o = Q.kolejka()['obieg']; m = len(o['s'])
    for s, P, T, G_, v in Q.sklady(t, n):
        C, TT, GG = Q.wagony(s)
        for k in range(len(C)): _wagon(b, C[k], TT[k], np.cross(TT[k], GG[k]), GG[k], 1 if k == 0 else (-1 if k == len(C) - 1 else 0))
        if v > 25: i = (int(s / Q.DS) - int(Q.SKLAD['dl'] / Q.DS) - np.arange(0, int(v * 2.2 / Q.DS), 2)) % m; S = o['os'][i] + o['gora'][i] * 5.5; b.rura(S, np.linspace(3.4, .3, len(S)), KORAL, 5)
    b.obiekt('KP składy', plan=True)


def _skorupa(b, a, c, wys, glebia, kolor=PORC, wnetrze=(.30, .19, .09, .81), n=22, m=7, kant=ZLOTO):
    """Skorupa muszli: łuk od a do c o wysokości wys, wygięty w poprzek na `glebia` metrów; środek cieńszy ku kantowi."""
    a, c = np.asarray(a, float), np.asarray(c, float); d = c - a; nrm = np.array([-d[1], d[0], 0.0]); nrm /= np.linalg.norm(nrm); t = np.linspace(0, 1, n); s = np.linspace(0, 1, m); R = np.zeros((m, n, 3))
    for j, sj in enumerate(s): hh = wys * (1 - .9 * sj ** 1.6); R[j] = a + d * (t[:, None] * (1 - .5 * sj) + .25 * sj) + nrm * (glebia * sj) + np.array([0, 0, 1.0]) * (4 * t * (1 - t) * hh)[:, None]
    loft(b, R.transpose(1, 0, 2), [kolor] * (m - 1)); loft(b, (R - nrm * 2.5).transpose(1, 0, 2)[:, ::-1], [wnetrze] * (m - 1)); b.rura(R[0], max(2.2, wys * .014), kant, 6); b.rura(R[0] + (0, 0, max(2.2, wys * .014) * 1.1), max(1.0, wys * .006), CIEPLE, 5)


def stacje():
    """Trzy stacje: dwie skorupy dachu nad peronami, ciepłe wnętrze. Przy Mancie molo do wyspy terminalu, przy parku most alei."""
    b = Bryla(); K = Q.kolejka(); o = K['obieg']
    for nazwa, i, P in K['stacje'][:3]:
        T = o['T'][i].copy(); T[2] = 0; T /= np.linalg.norm(T); N = np.array([-T[1], T[0], 0.0]); P = o['belka'][i].astype(float) if o['czesc'][i] in (0, 2) else P; A, C = P - T * 190, P + T * 190; A[2] = C[2] = P[2] - 2
        _skorupa(b, A, C, 96, 74); _skorupa(b, C, A, 74, 62); S = np.array([A, C]); b.czworokaty([[A + N * 34, C + N * 34, C - N * 34, A - N * 34]], KREM)
        for z in (-1, 1): b.rura(np.array([A + N * z * 34, C + N * z * 34]) + (0, 0, 1.5), 1.6, CIEPLE, 4)
        for f in (.2, .5, .8): q = A + (C - A) * f; gr = float(U.wysokosc(np.array([[q[0]]]), np.array([[q[1]]]))[0, 0]); b.rura(np.array([(q[0], q[1], gr - 4), (q[0], q[1], q[2] - 3)]), [13, 8], PORC, 10); b.toczona([(26, gr - 4, BETON), (26, gr + 3, WODA_S), (22, gr + 6, PORC)], (q[0], q[1], 0), 24)
    z = K['stacje'][0][2]; b.pudlo((z[0] + 2550) / 2, 760, U.H_BULWARU - 3, 2550 - z[0], 26, 4, KREM, PIASK, math.atan2(590 - 930, 2550 - z[0]))      # molo do Manty
    pk = K['stacje'][1][2]; a = np.array(PK.ALEJA, float)
    for p, q in zip(a[4:-1], a[5:]): k = math.atan2(q[1] - p[1], q[0] - p[0]); b.pudlo((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, PK.H_LADU - 2, math.hypot(*(q - p)), 30, 4, KREM, PIASK, k)
    b.rura(np.array([(a[-1][0], a[-1][1], PK.H_LADU), (a[-1][0], a[-1][1], pk[2] - 4)]), 12, PORC, 10); b.obiekt('KP stacje', plan=True)


def _tor(b, P, szer, kolor=PORC, linia=CIEPLE, podwies=False, krok=3):
    """Belka toru kolejki parku: płaska wstęga z kilem i linią światła."""
    P = P[::krok]; T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); z = np.array([0, 0, 1.0]); L = np.cross(T, z); m = np.linalg.norm(L, axis=1, keepdims=True); L = np.where(m > .2, L / np.maximum(m, 1e-9), np.array([1.0, 0, 0]))
    for i in range(1, len(L)):
        if L[i] @ L[i - 1] < 0 or m[i] <= .2: L[i] = L[i - 1] if m[i] <= .2 else -L[i] if L[i] @ L[i - 1] < 0 else L[i]
    G_ = np.cross(L, T); w = szer / 2; s = -1 if podwies else 1; prof = [(-w, 0, linia), (-w + 2.6, 0, GRAFIT), (w - 2.6, 0, linia), (w, 0, kolor), (w * .3, -s * szer * .34, kolor), (-w * .3, -s * szer * .34, kolor)]; loft(b, _przekroje(P, L, G_, prof), [q[2] for q in prof], True); return P, T, L, G_


def park(t=0.0):
    """Wyspa-atol z bramą, aleją, zielenią i wodą; cztery kolejki i sześć dużych atrakcji."""
    import wzory
    Lr = np.random.default_rng(21); b = Bryla(); kr = 12.0; xx, gg = np.meshgrid(np.arange(15880, 19130, kr), np.arange(480, 1840, kr)); d = PK.brzeg(xx, gg); h = lambda q: U.H_WODY - 3 + np.clip((q + 14) / 46, 0, 1) * (PK.H_LADU - U.H_WODY + 3)
    m = d[:-1, :-1] > -16; i, j = np.nonzero(m); A = np.stack([xx[i, j], gg[i, j], h(d[i, j])], 1); B_ = np.stack([xx[i, j + 1], gg[i, j + 1], h(d[i, j + 1])], 1); C_ = np.stack([xx[i + 1, j + 1], gg[i + 1, j + 1], h(d[i + 1, j + 1])], 1); D_ = np.stack([xx[i + 1, j], gg[i + 1, j], h(d[i + 1, j])], 1); dd = d[i, j]
    sz = U.fbm(xx[i, j] / 260, gg[i, j] / 260, 3, 5); al = (np.abs(xx[i, j] - 17500) < 26) | (np.abs(np.hypot((xx[i, j] - 17500) / 1330, (gg[i, j] - 1150) / 455) - 1) < .035) | (np.hypot(xx[i, j] - 17500, gg[i, j] - 1110) < 150)
    kol = np.where((dd < 34)[:, None], PIASK, np.where(al[:, None], KREM, np.where((sz > .5)[:, None], TRAWA, ZIELEN))); b.czworokaty(np.stack([A, B_, C_, D_], 1), kol); b.obiekt('KP park · wyspa', plan=True)
    # zieleń: palmy w szpalerach alei i kępach, mniej przy torach
    px, pg = Lr.uniform(15900, 19100, 9000), Lr.uniform(500, 1820, 9000); pd = PK.brzeg(px, pg); ok = (pd > 30) & (U.fbm(px / 260, pg / 260, 3, 5) > .42) & (np.abs(px - 17500) > 30); wzory.sadz(px[ok], pg[ok], PK.H_LADU - .4, 16, dict(palma=4, daktylowiec=3, pinia=1, kwitnace=.6), los=Lr)
    f = np.linspace(0, 2 * math.pi, 520); ex, eg = 17500 + 1330 * np.cos(f), 1150 + 455 * np.sin(f)
    for dz in (-17, 17): wzory.sadz(ex * (1 + dz / 1330 * 0) + dz * np.cos(f), eg + dz * np.sin(f), PK.H_LADU, 15, dict(palma=5, daktylowiec=3), los=Lr)
    for dz in (-30, 30): y = np.arange(600, 1750, 14.0); y = y[PK.brzeg(np.full(len(y), 17500.0 + dz), y) > 2]; wzory.sadz(np.full(len(y), 17500.0 + dz), y, PK.H_LADU, 16, dict(palma=1), los=Lr)
    # ludzie i parasole: barwne kropki na alei, placu i promenadzie pierścienia
    b = Bryla(); n = 5200; qx, qg = Lr.uniform(15950, 19050, n), Lr.uniform(520, 1800, n); qa = (np.abs(qx - 17500) < 24) | (np.abs(np.hypot((qx - 17500) / 1330, (qg - 1150) / 455) - 1) < .03) | (np.hypot(qx - 17500, qg - 1110) < 145); ok = qa & (PK.brzeg(qx, qg) > 6); qx, qg = qx[ok], qg[ok]; n = len(qx); par = Lr.random(n) < .16
    b.pudla(np.column_stack([qx, qg, np.full(n, PK.H_LADU + .2)]), np.where(par[:, None], (5.5, 5.5, 3.2), (1.1, 1.1, 1.8)), np.array(TKANINY)[Lr.integers(0, 5, n)]); b.obiekt('KP park · ludzie', plan=True)
    b = Bryla(); O = PK.osie(); zH = PK.H_LADU
    # „Sztorm”: tor na ażurowej ścianie żeber i pasów
    P, T, L, G_ = _tor(b, O['sztorm'], 17, PORC, CIEPLE)
    for i in range(0, len(P), 6):
        if P[i, 2] > zH + 22: b.rura(np.array([(P[i, 0], P[i, 1], zH), P[i] - (0, 0, 5)]), [5.2, 3.6], PORC, 6)
    for pz in np.arange(zH + 55, 330, 55.0):
        m = P[:, 2] > pz + 16; e = np.flatnonzero(np.diff(np.concatenate([[0], m.astype(int), [0]])))
        for a_, c_ in zip(e[::2], e[1::2]):
            if c_ - a_ > 3: S = P[a_:c_].copy(); S[:, 2] = pz; b.rura(S, 2.6, KREM, 5)
    for i in range(0, len(P) - 6, 6):
        if min(P[i, 2], P[i + 6, 2]) > zH + 40: b.rura(np.array([(P[i, 0], P[i, 1], zH + 2), P[i + 6] - (0, 0, 6)]), 1.9, KREM, 4)
    # „Płaszczka”: tor wisi pod łukami
    P, T, L, G_ = _tor(b, O['plaszczka'], 14, PORC, CYJAN, podwies=True)
    for i in range(0, len(P) - 1, 26):
        n_ = L[i]; a_, c_ = P[i] + n_ * 88, P[i] - n_ * 88; ga = max(float(PK.brzeg(a_[0], a_[1]) > 0) * zH, U.H_WODY); gc = max(float(PK.brzeg(c_[0], c_[1]) > 0) * zH, U.H_WODY); a_[2], c_[2] = ga, gc; S = PK._luk(a_, c_, P[i, 2] + 78 - U.H_WODY, 20); b.rura(S, 4.2 + 3.2 * np.abs(np.linspace(-1, 1, 20)), PORC, 8); b.rura(np.array([S[10], P[i] + (0, 0, 4)]), 1.6, ZLOTO, 4)
    # „Harpun”: szpilka z uchem, między nogami maszt z ośćmi
    P, T, L, G_ = _tor(b, O['harpun'], 16, PORC, KORAL); i = int(np.argmax(P[:, 2])); top = P[i]; b.toczona([(30, zH, BETON), (26, zH + 6, PORC), (15, zH + 70, PORC), (9.5, top[2] - 120, PORC), (7, top[2] - 62, ZLOTO), (3, top[2] - 40, CIEPLE), (.6, top[2] + 60, CIEPLE)], (top[0], top[1], 0), 20)
    for q in P[(P[:, 2] > zH + 60) & (np.hypot(P[:, 0] - top[0], P[:, 1] - top[1]) < 110)][::7]: b.rura(np.array([(top[0], top[1], q[2] - 12), q]), 2.0, PORC, 4)
    # „Delta”: wydma z tarasami wody i rynna
    for r_, z0, z1, c_ in ((330, zH, 44, TRAWA), (262, 44, 84, ZIELEN), (196, 84, 124, TRAWA), (128, 124, 160, ZIELEN), (62, 160, 184, TRAWA)): b.toczona([(r_, z0 - 2, c_), (r_ * .93, z1, BASEN), (r_ * .80, z1 + .5, c_)], (18080, 800, 0), 44, 1.0, .46, .12)
    P, T, L, G_ = _tor(b, O['delta'], 15, BASEN, WODA_S); b.toczona([(4, U.H_WODY, BIALE), (38, U.H_WODY + 3, BIALE), (58, U.H_WODY + 26, (.75, .85, .88, 0.)), (30, U.H_WODY + 44, (.8, .9, .92, 0.))], (17900, 930, 0), 18)
    for i in range(0, len(P), 14):
        gr_ = max(zH if PK.brzeg(P[i, 0], P[i, 1]) > 0 else U.H_WODY, 184 - 190 * min(1, math.hypot((P[i, 0] - 18080) / 330, (P[i, 1] - 800) / 152)))
        if P[i, 2] > gr_ + 24: b.rura(np.array([(P[i, 0], P[i, 1], gr_), P[i] - (0, 0, 5)]), [3.6, 2.6], PORC, 6)
    # wieża „Latarnia”
    b.toczona([(52, zH, BETON), (46, zH + 5, PORC), (24, zH + 60, PORC), (15.5, 230, PORC), (13, 560, PORC), (15, 578, ZLOTO), (27, 596, CIEPLE), (27, 618, ZLOTO), (17, 630, PORC), (3, 650, PORC), (.5, 700, CIEPLE)], (17500, 1600, 0), 28); b.toczona([(17, 420, GRAFIT), (50, 418, KORAL), (56, 428, PORC), (50, 440, OKNA), (17, 444, PORC)], (17500, 1600, 0), 32)
    for z_ in np.arange(120, 560, 40.0): b.toczona([(16.6 - (z_ - 120) / 440 * 3, z_, CIEPLE2), (16.6 - (z_ - 120) / 440 * 3, z_ + 3, CIEPLE2)], (17500, 1600, 0), 20)
    # karuzela „Ukwiał”
    s_ = (18020, 1560); b.toczona([(34, zH, BETON), (30, zH + 5, PORC), (12, zH + 50, PORC), (9, 360, PORC), (22, 372, ZLOTO), (74, 384, PORC), (78, 390, CIEPLE), (60, 404, PORC), (14, 420, PORC), (1, 448, CIEPLE)], (s_[0], s_[1], 0), 28)
    for f_ in np.linspace(0, 2 * math.pi, 37)[:-1]: a_ = np.array([s_[0] + 74 * math.cos(f_), s_[1] + 74 * math.sin(f_), 384]); c_ = np.array([s_[0] + 152 * math.cos(f_ + .25), s_[1] + 152 * math.sin(f_ + .25), 322]); b.rura(np.array([a_, c_]), .9, PORC, 3); b.pudlo(c_[0], c_[1], c_[2] - 5, 7, 7, 6, TKANINY[int(f_ * 5) % 5], None, f_)
    # kołyska „Kotwica”
    s_ = np.array([16760.0, 760.0])
    for z_ in (-1, 1):
        for y_ in (-34, 34): b.rura(_bezier((s_[0] + z_ * 150, s_[1] + y_ * 2.2, zH), (s_[0] + z_ * 120, s_[1] + y_, 220), (s_[0], s_[1] + y_, 304), 10), np.linspace(10, 5, 10), PORC, 8)
    b.rura(np.array([(s_[0], s_[1] - 40, 304), (s_[0], s_[1] + 40, 304)]), 8, ZLOTO, 8); k_ = math.radians(52); kon = np.array([s_[0] + 262 * math.sin(k_), s_[1], 304 - 262 * math.cos(k_)]); b.rura(np.array([(s_[0], s_[1], 304), kon]), [6, 4.5], PORC, 8)
    b.toczona([(8, kon[2] + 10, PORC), (46, kon[2] + 2, KORAL), (48, kon[2] - 4, PORC), (30, kon[2] - 12, OKNA), (6, kon[2] - 16, PORC)], (kon[0], kon[1], 0), 28)
    # hala „Muszla”, Brama Fal, „Gejzer”, „Bąble”
    _skorupa(b, (17020, 640, zH), (17290, 660, zH), 98, 118, wnetrze=KREM); _skorupa(b, (17270, 800, zH), (17040, 780, zH), 70, 84, wnetrze=KREM)
    _skorupa(b, (17500 - 185, 560, zH), (17500 - 22, 590, zH), PK.BRAMA['wys'], -86, wnetrze=KREM, n=26); _skorupa(b, (17500 + 22, 590, zH), (17500 + 165, 560, zH), PK.BRAMA['wys'] * .7, -70, wnetrze=KREM, n=26)
    b.pudlo(17500, 452, zH - 3, 44, 250, 4, KREM, PIASK); b.toczona([(150, zH - 3, KREM), (150, zH + 1, CIEPLE2), (146, zH + 1.5, KREM), (62, zH + 1.5, BASEN), (60, zH + 3, BASEN)], (17500, 1110, 0), 48); b.toczona([(9, zH, BIALE), (6, 120, (.78, .9, .95, 0.)), (5, 230, BIALE), (11, 262, (.8, .92, .96, 0.)), (1, 268, BIALE)], (17500, 1110, 0), 12)
    for (x_, g_), r_ in PK.BABLE:
        z0 = U.H_WODY + r_ * .35; fi = np.linspace(-1.2, math.pi / 2, 12); b.toczona([(max(.5, r_ * math.cos(q)), z0 + r_ * math.sin(q), (.10, .30, .34, .35) if k % 3 else PORC) for k, q in enumerate(fi)], (x_, g_, 0), 28); b.toczona([(r_ * .995, z0 - 1.5, WODA_S), (r_ * .995, z0 + 1.5, WODA_S)], (x_, g_, 0), 28)
    f = np.linspace(0, 2 * math.pi, 240)
    for dz in (-9, 9): b.rura(np.column_stack([17500 + (1330 + dz) * np.cos(f), 1150 + (455 + dz) * np.sin(f), np.full(240, zH + 1.2)]), .9, CIEPLE, 3)      # światło promenady pierścienia
    for dz in (-22, 22): b.rura(np.array([(17500 + dz, 590, zH + 1.2), (17500 + dz, 1740, zH + 1.2)]), .9, CIEPLE, 3)
    b.obiekt('KP park · atrakcje', plan=True)
    # składy kolejek parku: po dwa na tor, krótkie
    b = Bryla()
    for nazwa, P in O.items():
        for u in (.13 + t * .01, .62 + t * .01):
            i = int((u % 1) * (len(P) - 40)); T_ = P[i + 4] - P[i]; T_ /= np.linalg.norm(T_); L_ = np.cross(T_, (0, 0, 1.0)); L_ = L_ / max(np.linalg.norm(L_), 1e-6) if np.linalg.norm(L_) > .2 else np.array([1.0, 0, 0]); G2 = np.cross(L_, T_); s_ = -1 if nazwa == 'plaszczka' else 1
            for k in range(5): j = max(0, i - k * 9); b.pudlo(*(P[j] + G2 * (s_ * 5.0) - (0, 0, 3.5)), 15, 11, 7, KORAL if nazwa != 'delta' else BIALE, PORC, math.atan2(T_[1], T_[0]))
    b.obiekt('KP park · składy', plan=True)


def wszystko(t=0.0):
    belka(); podpory(); stacje(); park(t); sklady(t)
