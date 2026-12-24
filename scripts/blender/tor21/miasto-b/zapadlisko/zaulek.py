# ZAPADLISKO · „Zaułek Pod Falą”: sala półświatka w korpusie ringu, 1,1 km, przez którą tor wielkiej kolejki biegnie cztery sekundy.
# Dwa poziomy domów z kontenerów po obu stronach, w dole czarna woda, w górze przecieki i sznury lamp. Ramę toru daje kolejka.py projektu.
import math
import numpy as np
import miejsca as M
from detal import *
from siatka import S, PI, barwa, gladko, jedn, los, mieszaj

ROZ, LAZ = (1.0, .045, .38, .81), (.06, .62, .85, .85)
OBRYS = np.array([(-190, -70), (190, -70), (208, -20), (215, 10), (200, 70), (170, 110), (90, 138), (0, 150), (-90, 138), (-170, 110), (-200, 70), (-215, 10), (-208, -20)], float)
OD, DO = -620.0, 480.0


def zaulek(lod=0):
    import kolejka as F
    s = S(lod); L = los(3, 41); s0 = F.s_zn('zaulek1'); n = (56, 23, 6)[lod]; d = np.linspace(OD, DO, n); P, T, R, G = F.ramka(s0 + d); poz = jedn(np.stack([-T[:, 1], T[:, 0], 0 * d], 1)); up = np.array([0, 0, 1.])
    def W(a, h, i=slice(None)): a, h = np.broadcast_to(a, d.shape)[i], np.broadcast_to(h, d.shape)[i]; return P[i] + poz[i] * a[..., None] + up * h[..., None]
    pas = lambda a, b, k, odw=False: s.plat(np.stack([W(*a), W(*b)]), k, False, odwroc=odw)
    # Skorupa: beton w płytach, dno pod wodą; normalne do wnętrza
    O = np.stack([W(a, h) for a, h in OBRYS], 1); m = len(OBRYS); k = np.empty((n - 1, m, 4)); k[:] = (.060, .052, .050, 0.); k[..., :3] *= L.uniform(.6, 1.5, (n - 1, m, 1)); k[:, 0] = (.010, .020, .028, .52); k[:, [3, 11]] = RDZA2
    if lod == 0:
        for i in range(0, n - 1, 3): k[i, int(L.integers(4, 10))] = barwa((ROZ, POMARANCZ, LAZ)[int(L.integers(0, 3))], .28)
    s.plat(O, k, False, odwroc=True, zamk_v=True)
    for j, z in ((0, 1), (-1, -1)):                                                             # ściany szczytowe z wlotem tunelu Ø 132 m
        q = (48, 24, 13)[lod]; f = np.arange(q) * 2 * PI / q; kr = P[j] + np.outer(66 * np.cos(f), R[j]) + np.outer(66 * np.sin(f), G[j]) - G[j] * 8; v = kr - P[j]; a, h = v @ poz[j], v[:, 2]; ob = np.vstack([OBRYS, OBRYS[:1]]); kt = np.unwrap(np.arctan2(ob[:, 1] - 20, ob[:, 0])); ka = np.arctan2(h - 20, a); ka = kt[0] + (ka - kt[0]) % (2 * PI); B = P[j] + np.outer(np.interp(ka, kt, ob[:, 0]), poz[j]) + np.outer(np.interp(ka, kt, ob[:, 1]), up); o = np.argsort(ka); s.plat(np.stack([kr[o], B[o]]), (.085, .080, .078, 0.), False, odwroc=z < 0, zamk_v=True); s.rura(np.vstack([kr, kr[:1]]), 3.4, (POMARANCZ, LAZ)[j], (6, 4, 3)[lod])
    # Dwa poziomy pomostów
    for z in (-1, 1):
        o = z > 0; ln = ROZ if o else POMARANCZ; l2 = LAZ if o else ROZ
        for a0, a1, h, c, li in ((62, 206, -46, (.13, .105, .085, .06), ln), (146, 206, 60, RDZA2, l2)):
            pas((z * a0, h), (z * a1, h), c, not o); pas((z * a0, h - 5), (z * a0, h), barwa(BETON_J, .8), not o); pas((z * (a0 - .4), h - 3.4), (z * (a0 - .4), h - 1.4), li, not o); pas((z * a1, h - 5), (z * a0, h - 5), SPOD, not o)
            if lod == 0: s.rura(W(z * (a0 + 1.5), h + 1.3), .22, RDZA, 3)
    # Domy: ku torowi patrzą szyldy
    ile = (38, 15, 5)[lod]; lm = []
    for z in (-1, 1):
        for g, (a, h, wys, gl) in enumerate(((122, -46, 98, 46), (178, 60, 44, 30))):
            for q in range(ile):
                i = int((q + .5) * (n - 1) / ile); kat = math.atan2(T[i, 1], T[i, 0]); t = 1100 / ile; h0 = h; cel = h + wys * L.uniform(.35, 1.0)
                while h0 < cel:
                    dh = L.uniform(7, 13) if lod == 0 else (cel - h); e = W(z * (a + L.uniform(-7, 9)), h0)[i]; kontener(s, *e[:2], e[2], t * L.uniform(.62, 1.0), gl * L.uniform(.55, 1), dh, KONTENERY[int(L.integers(0, 7))], kat + L.uniform(-.06, .06), int(L.integers(0, 9999)), .42, (CICHA, SALA, SALA, barwa((ROZ, LAZ)[z > 0], .6)), lod); h0 += dh
                c = (ROZ, POMARANCZ, LAZ, FIOLET)[int(L.integers(0, 4))]; e = W(z * (a - gl * .62), h + 12)[i]; lm.append((*e, *(np.array(c[:3]) * .9), 26))
                if lod == 0 and L.random() < .62: pion = L.random() < .6; r_ = W(z * (a - gl * .56), h + L.uniform(9, 26))[i]; s.pudlo(*r_, 3.6 if pion else 15, 1.3, 17 if pion else 4.6, barwa(c, .95), c, c, kat)
                if lod == 0 and g == 0: e = W(z * 70, h)[i]; s.pudlo(*e, .5, .5, 8, RDZA2, False); s.pudlo(e[0], e[1], e[2] + 8, 2, 2, 1.3, LAMPA, RDZA2, LAMPA)
    if lod < 2:                                                                                 # belki, sznury żarówek, przecieki z laguny
        for j, i in enumerate(range(2, n - 2, (3, 4)[lod])):
            s.rura([W(-148, 62)[i], W(-70, 118)[i], W(0, 128)[i], W(70, 118)[i], W(148, 62)[i]], 2.6, RDZA2, (6, 4)[lod])
            if lod == 0: kabel(s, W(-146, 58)[i], W(146, 58)[i], .07, .3, CIEMNE, 14, (LAMPA, barwa(FIOLET, .9), barwa(ROZ, .9))[j % 3], 11); e = W((-1) ** j * 176, 96)[i]; s.rura([e, e - (0, 0, 60), e - (0, 0, 142)], [.8, 1.6, 3.2], (.40, .70, .78, .88), 5)
        for a, h, r, c in ((-196, 40, 3.2, RDZA), (-199, 30, 2.0, BLACHA), (198, 44, 3.6, RDZA2), (60, 140, 2.6, BLACHA), (-52, 141, 2.0, RDZA)): s.rura(W(a, h), r, c, (6, 4)[lod])
    def tlo(P_, N): return np.array([[.10, .055, .060]]) + .05 * np.array((1.0, .5, .2)) + 0 * N
    return swiec(s, np.array(lm), 4.0 if lod == 0 else 5.0, tlo)
