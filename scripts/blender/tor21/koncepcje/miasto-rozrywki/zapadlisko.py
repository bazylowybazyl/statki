# MIASTO ROZRYWKI · Zapadlisko i Drugie Dno: trzy półki po 540 m, zapora ze szkła z morzem od spodu, Kurtyna, port przemytników na dnie.
# Zasada: trzy czytelne piętra, kilka dużych brył, jeden jasny punkt na dnie. Bałagan rośnie w dół, światło przechodzi ze złota w neon.
import math
import numpy as np
import baza
import materialy as M
import przyroda as P
import uklad as U
import teren
import woda as Z_
import wzory
from siatki import *

PI = math.pi
def _r(*a): return np.random.default_rng([abs(int(q)) for q in a])
def _lampa(x, g, h, moc, rozm, barwa_, kier=(0, 0, -1)): return baza.swiatlo(x, -2160.0 - g, P.POZIOM + h, moc, rozm, barwa_, kier, na_osi=False)


def _luk(q, a): x, g = U.punkt_zapadu(q, a); tx, tg = -U.ZAPAD['a'] * np.sin(a), U.ZAPAD['b'] * np.cos(a); return x, g, np.arctan2(tg, tx) + PI      # X modelu wzdłuż półki, +Y ku środkowi
def _co(q, skok, a0=-.06, a1=PI + .06):
    """Kąty równych odcinków wzdłuż łuku o promieniu względnym q."""
    a = np.linspace(a0, a1, 4000); x, g = U.punkt_zapadu(q, a); d = np.concatenate([[0], np.hypot(np.diff(x), np.diff(g)).cumsum()]); n = max(1, round(d[-1] / skok)); return np.interp((np.arange(n) + .5) * d[-1] / n, d, a), d[-1] / n
def _wolne(x, g, zapas=330.0): u, v = U.w_osi(x, g, U.KOLO['s']); return ~((np.abs(u) < zapas) & (np.abs(v) < U.KOLO['r'] + 200)) & (g > -930)


def sciany():
    """Mury półek z modułów „Podszewka”: cztery rzędy po 132 m. W górnym murze moduły ustępują szkłu."""
    gora = U.H_BULWARU + 4; n = 0
    for w, (q, h1) in enumerate(U.PIETRA):
        a, dl = _co(q - .013, 236.5); x, g, kat = _luk(q - .013, a); ok = (g > -960) & _wolne(x, g, 205); szk = (a > U.SZYBA[0] - .03) & (a < U.SZYBA[1] + .03) if w == 0 else np.zeros(len(a), bool); H = gora - h1; sk = H / 4 / 132.0
        for r in range(4):
            for o in range(3): m = ok & ~szk & ((np.arange(len(a)) * 2 + r * 5 + w) % 3 == o); n += m.sum(); wz = wzory.wzor(f'podszewka{o}', w < 2 or (w == 2 and r < 2)); instancje(f'PN mur {w}{r}{o}', wz, x[m], g[m], gora - r * H / 4, kat[m], np.tile((dl / 236.5, 1.0, sk), (m.sum(), 1)))
        gora = h1
    b = Bryla(); gora = U.H_BULWARU + 4                                                       # gzymsy na krawędziach półek: ciągła linia światła, która rysuje cały amfiteatr
    for w, (q, h1) in enumerate(U.PIETRA):
        a = np.linspace(-.10, PI + .10, 300); P0, P1 = (np.stack([*U.punkt_zapadu(k, a), np.full(300, gora + 1.0)], 1) for k in (q + .006, q - .034)); ok = P0[:, 1] > -955; m = ok[:-1] & ok[1:]; c = (CIEPLE, CIEPLE, POMAR, ROZ)[w]
        for A, B, c_ in ((P0, P1, (KREM, KREM, RDZA2, BETON)[w]), (P1, P1 - (0, 0, 16), (PORC, PORC, RDZA, RDZA2)[w]), (P1 + (0, 0, -16), P1 - (0, 0, 21), c), (P1 + (0, 0, 2.2), P1, c)): Q = np.stack([A[:-1], A[1:], B[1:], B[:-1]], 1)[m]; b.czworokaty(Q, c_)
        gora = h1
    b.obiekt('PN gzymsy Zapadliska', plan=True); print(f'  Zapadlisko: {n} modułów ścian', flush=True)


def mat_toni():
    """Morze od spodu za szkłem zapory: `m1` = (metry wzdłuż, 0 dół … 1 góra, —). Świeci, bo to ono oświetla górne półki."""
    m, g = M.material('PN · toń za szkłem')
    if g is None: return m
    a = g.atrybut('m1'); s, t = a.x, a.y; k = g.mix((.003, .050, .125), (.010, .235, .360), g.smooth(.05, .55, t)); k = g.mix(k, (.055, .66, .70), g.smooth(.45, .92, t)); k = g.mix(k, (.42, 1.05, .98), g.smooth(.90, 1.0, t))
    smug = g.szum(g.vec(s * (1 / 88) + t * .9, 3.0, 0), 1.0, 3, .6); k = k * (1 + g.smooth(.50, .74, smug) * g.smooth(.05, 1.0, t) * 1.1) * (.85 + g.szum(g.vec(s, t * 470, 0), 1 / 160, 3, .5) * .3)
    rafa = .10 + g.szum(g.vec(s, 0, 0), 1 / 170, 4, .62) * .34 + g.szum(g.vec(s, 9., 0), 1 / 23, 3, .6) * .06; ref = 1 - g.smooth(-.012, .012, t - rafa); raf2 = 1 - g.smooth(-.012, .012, t - rafa + .13 + g.szum(g.vec(s, 5., 0), 1 / 60, 3, .6) * .08); k = g.mix(k, k * .42 + (.004, .045, .055), ref); kor = g.szum(g.vec(s, t * 470, 2.0), 1 / 14, 3, .6); k = g.mix(k, g.mix((.010, .055, .060), g.mix((.36, .10, .12), (.42, .27, .07), g.step(.5, g.hash(g.floor(s / 47.0), 1.0))), g.smooth(.57, .66, kor)), raf2)
    e = g.wezel('ShaderNodeEmission'); g.wloz(e.inputs[0], k * 1.15); m.node_tree.links.new(e.outputs[0], g.wezel('ShaderNodeOutputMaterial').inputs[0]); m.cycles.emission_sampling = 'AUTO'; return m


def szyba():
    """Zapora ze szkła 470 m wysokości: za nią laguna od spodu. Podpory jak palmy: pień i wachlarz żeber."""
    import bpy
    a0, a1, hg, hd = U.SZYBA; n = 170; a = np.linspace(a0, a1, n); hs = np.linspace(hd, hg, 9); x, g = U.punkt_zapadu(.990, a); s = np.concatenate([[0], np.hypot(np.diff(x), np.diff(g)).cumsum()]); V = np.concatenate([np.stack([x, g, np.full(n, h)], 1) for h in hs]); A = np.concatenate([np.stack([s, np.full(n, (h - hd) / (hg - hd)), 0 * s], 1) for h in hs]); i = np.arange(n * 9).reshape(9, n); F = np.concatenate([np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:]], -1).reshape(-1, 3), np.stack([i[:-1, :-1], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 3)])
    kol().objects.link(bpy.data.objects.new('PN toń', baza.siatka('PN toń', P.na_scene(V[:, 0], V[:, 1], V[:, 2]), F.ravel(), [('m1', 'FLOAT_VECTOR', A)], mat_toni(), plaskie=False)))
    b = Bryla(); pk = lambda q, a_, h: np.stack([*U.punkt_zapadu(q, np.asarray(a_, float)), np.broadcast_to(np.asarray(h, float), np.shape(a_))], -1); ile = round(s[-1] / 430); kr = (a1 - a0) / ile
    b.pasmo(pk(.990, a, hd), pk(.968, a, hd), KREM, False); b.pasmo(pk(.968, a, hd), pk(.966, a, U.PIETRA[0][1]), OKNA, False); b.pasmo(pk(.990, a, hg), pk(.978, a, hg + 4), PORC, False); b.pasmo(pk(.978, a, hg + 4), pk(.978, a, U.H_BULWARU - 14), OKNA, False); b.pasmo(pk(.978, a, U.H_BULWARU - 14), pk(.978, a, U.H_BULWARU + 4), PORC, False); b.pasmo(pk(.977, a, hg - 1), pk(.977, a, hg + 5), CYJAN, False); b.pasmo(pk(.967, a, hd - 1), pk(.967, a, hd + 5), CYJAN2, False)
    for h in np.linspace(hd, hg, 5)[1:-1]: b.rura(pk(.987, a, h), 2.4, PORC, 4)
    for j in range(ile + 1):
        c = a0 + j * kr; t = np.linspace(0, 1, 8); hp = hd + 150; b.rura(pk(.980 + .004 * t, np.full(8, c), hd - 20 + (hp - hd + 20) * t), 15 - 5 * t, PORC, 10)
        for i_ in range(9):
            q = (i_ - 4) / 4; t = np.linspace(0, 1, 12); aa = c + q * kr * .5 * t ** 1.12
            if aa[-1] < a0 - .001 or aa[-1] > a1 + .001: continue
            b.rura(pk(.984 - .004 * np.sin(PI * t), aa, hp + (hg - hp) * (1 - (1 - t) ** (1.35 + .5 * (1 - abs(q))))), 6.5 - 3.6 * t, PORC if i_ % 2 == 0 else ZLOTO, 6)
    for f, h, L_, k in ((.16, -170, 300, 1), (.40, -260, 380, -1), (.66, -150, 250, 1), (.86, -300, 330, -1)):                         # lewiatany: ciemne sylwetki w toni
        c = a0 + (a1 - a0) * f; t = np.linspace(-.5, .5, 17); da = t * L_ / 3500 * k; r = 26 * L_ / 300 * np.clip(1 - np.abs(t * 1.75 + .12) ** 2.2, .02, 1) ** .8; S = pk(.9885, c + da, h + 16 * np.sin(t * 5)); b.rura(S, r, (.006, .085, .135, .81), 10); e = S[-1] if k * 1 > 0 else S[-1]; b.trojkaty([[S[-2], pk(.9885, np.array(c + da[-1] * 1.32), h + 46), pk(.9885, np.array(c + da[-1] * 1.32), h - 22)]], (.006, .085, .135, .81)); b.trojkaty([[S[7], S[9], pk(.9880, np.array(c + da[10]), h - 62)]], (.006, .075, .120, .81))
    b.obiekt('PN podpory zapory', plan=True)
    for f in (.2, .5, .8): c = a0 + (a1 - a0) * f; x_, g_ = U.punkt_zapadu(.94, c); _lampa(x_, g_, -180, .35, (900, 260), (.18, .80, .95), (-(x_ - U.ZAPAD['x']) / 3300, (g_ - U.ZAPAD['g']) / 3850, -.55))


def wstega(tor, szer, nr, sila=.95, krok=14.0):
    """Wodospad po torze (x, g, h) o połowie szerokości `szer` (tablica po torze): siatka z `m1` dla `przyroda.material_wodospadu`."""
    tor = np.asarray(tor, float); d = np.concatenate([[0], np.linalg.norm(np.diff(tor, axis=0), axis=1).cumsum()]); s = np.arange(0, d[-1], krok); S = np.stack([np.interp(s, d, tor[:, k]) for k in range(3)], 1); w = np.interp(s, d, np.broadcast_to(np.asarray(szer, float), (len(tor),))); u = np.linspace(-1, 1, 7); T = tor[-1, :2] - tor[0, :2]; T = np.array([-T[1], T[0], 0]) / (np.linalg.norm(T) + 1e-9)
    Q = S[:, None] + u[None, :, None] * w[:, None, None] * T; m = len(s); i = np.arange(m * 7).reshape(m, 7); return Q.reshape(-1, 3), np.stack([np.broadcast_to(u, (m, 7)), np.broadcast_to(s[:, None], (m, 7)), np.full((m, 7), nr * 2 + sila)], -1).reshape(-1, 3), np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[:-1, :-1], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 3)


def woda_spada(nazwa, lista):
    """lista: wyniki `wstega`; jeden obiekt."""
    import bpy
    V, A, F, o = [], [], [], 0
    for v, a, f in lista: V.append(v); A.append(a); F.append(f + o); o += len(v)
    V = np.concatenate(V); me = baza.siatka(nazwa, P.na_scene(V[:, 0], V[:, 1], V[:, 2]), np.concatenate(F).ravel(), [('m1', 'FLOAT_VECTOR', np.concatenate(A))], Z_.mat_spadku(), plaskie=False); kol().objects.link(bpy.data.objects.new(nazwa, me))


def kurtyna():
    """Laguna przelewa się przez koronę zapory: 420 m szerokości i 580 m spadku na pierwszą półkę, stamtąd kaskadą na samo dno."""
    a = U.KURTYNA[0]; W_ = []; L = _r(3); tx = np.array([-U.ZAPAD['a'] * math.sin(a), U.ZAPAD['b'] * math.cos(a)]); tx /= np.linalg.norm(tx); P_ = U.PIETRA
    def tor(r, dx, h0): r = np.asarray(r, float); x, g = U.punkt_zapadu(r[:, 0], a); return np.column_stack([x + tx[0] * dx, g + tx[1] * dx, r[:, 1]])
    for k in range(9): dx = (k - 4) * 47 + L.uniform(-6, 6); W_.append(wstega(tor([(1.012, U.H_WODY + 1), (.997, U.H_WODY + 1.5), (.982, U.H_WODY - 18), (.974 - .003 * (k % 3), U.H_WODY - 90), (.968 - .003 * (k % 3), P_[0][1] + 4)], dx, 0), 34, k, .99))
    for z, dx in enumerate((-60, 0, 58)):
        sc = [(.965, P_[0][1] + 5)]
        for (q, h1), h0 in zip(P_[1:], [p[1] for p in P_]): sc += [(q + .004, h0 + 5), (q - .008, h0 - 20), (q - .020, h1 + 6)]
        sc += [(.44, U.H_DNA + 5)]; W_.append(wstega(tor(sc, dx, 0), [44 + 9 * (i % 3 == 2) for i in range(len(sc))], 12 + z, .97))
    woda_spada('PN Kurtyna', W_); x, g = U.punkt_zapadu(1.05, a); b = Bryla(); f = np.linspace(-1, 1, 25)                                # most promenady nad przelewem
    for w0, w1, c in ((-16, 16, KREM), ): S = np.stack([x + tx[0] * f * 262, g + tx[1] * f * 262, U.H_BULWARU + 5 + 18 * (1 - f ** 2)], 1); n_ = np.array([-tx[1], tx[0], 0]); b.pasmo(S + n_ * w0, S + n_ * w1, c, False); [b.rura(S + n_ * z * 16 + (0, 0, 1), 2.2, CIEPLE, 4) for z in (-1, 1)]; [b.rura(S[::1] * (1, 1, 0) + n_ * z * 14 + np.stack([0 * f, 0 * f, U.H_WODY - 6 + 32 * np.abs(np.cos(f * PI * 2.5))], 1), 3.5, PORC, 5) for z in (-1, 1)]
    b.obiekt('PN most Kurtyny', plan=True); mg = [(P.na_scene(*[float(q) for q in (*np.array(U.punkt_zapadu(.955, a)) + tx * L.uniform(-230, 230), P_[0][1] + L.uniform(20, 90))]), L.uniform(70, 130)) for _ in range(12)]; mg += [(P.na_scene(*[float(q) for q in (*np.array(U.punkt_zapadu(q_, a)) + tx * L.uniform(-80, 80), h_ + 40)]), L.uniform(60, 110)) for q_, h_ in ((.80, P_[1][1]), (.64, P_[2][1]), (.47, P_[3][1]), (.45, P_[3][1])) for _ in range(3)]; mgla(mg)


def mgla(kule, sila=.42):
    """Kłęby pyłu wodnego: miękkie kule, przezroczystość z kąta patrzenia."""
    import bpy
    from wezly import W
    m, g = M.material('PN · mgła')
    if g is not None:
        lw = g.wezel('ShaderNodeLayerWeight'); lw.inputs[0].default_value = .5; sr = 1 - W(g, lw.outputs['Facing'], 'f'); p = g.swiat(); di, em, ad, tr, mx = (g.wezel(n) for n in ('ShaderNodeBsdfDiffuse', 'ShaderNodeEmission', 'ShaderNodeAddShader', 'ShaderNodeBsdfTransparent', 'ShaderNodeMixShader')); g.wloz(di.inputs[0], (.80, .88, .92)); g.wloz(em.inputs[0], (.08, .10, .11)); g.wloz(mx.inputs[0], g.pow(sr, 2.0) * sila * g.smooth(.28, .62, g.szum(p, 1 / 90, 4, .6)))
        l = m.node_tree.links.new; l(di.outputs[0], ad.inputs[0]); l(em.outputs[0], ad.inputs[1]); l(tr.outputs[0], mx.inputs[1]); l(ad.outputs[0], mx.inputs[2]); l(mx.outputs[0], g.wezel('ShaderNodeOutputMaterial').inputs[0])
    b = Bryla(); th = np.linspace(.05, PI - .05, 11)
    for c, r in kule: b.toczona([(r * 1.2 * math.sin(t), -r * .8 * math.cos(t), PORC) for t in th], tuple(c), 20, wiek=False)
    me = b.siatka('PN mgła', material=m); me.shade_smooth(); o = bpy.data.objects.new('PN mgła', me); kol().objects.link(o); o.visible_shadow = False


def _pierzeja(b, w, f0, f1, wys, paleta, ubytek, ziarno):
    """Łukowa zabudowa wzdłuż półki między ułamkami jej szerokości f0 … f1. paleta = (parter, ściany, dach, okap, linia)."""
    q0 = U.PIETRA[w][0]; q1 = U.PIETRA[w + 1][0]; h = U.PIETRA[w][1]; L = _r(ziarno); n = 220; a = np.linspace(-.10, PI + .10, n); lo, hi = (q0 - .03 - (q0 - q1 - .05) * f for f in (f1, f0)); x, g = U.punkt_zapadu((lo + hi) / 2, a); I, O = (np.stack(U.punkt_zapadu(q, a), 1) for q in (lo, hi)); ok = _wolne(x, g, 260) & (np.abs(a - U.KURTYNA[0]) > .035)
    i = 0
    while i < n - 6:
        m = int(L.integers(5, 13)); z = wys * L.uniform(.72, 1.3); s = slice(i, min(n, i + m + 1)); i += m + 1
        if L.random() < ubytek or not ok[s].all(): continue
        A, B = I[s], O[s]; p = np.concatenate([A, B[::-1]]); c = (p[0] + p[len(p) // 2]) / 2; b.slup(p, h - 2, h + 12, paleta[0], KREM)
        for k in range(max(1, round(z / 42))): z0, z1 = h + 12 + k * 42, h + 12 + k * 42 + 36; d = 1 - k * .05; t = (A + B) / 2; pa = np.concatenate([t + (A - t) * d, (t + (B - t) * d)[::-1]]); b.slup(pa, z0, z1, paleta[1], paleta[2]); po = np.concatenate([t + (A - t) * (d + .07), (t + (B - t) * (d + .07))[::-1]]); b.slup(po, z1, z1 + 5, paleta[3], paleta[2]); b.pasmo(np.column_stack([po[:len(A)], np.full(len(A), z1 - 1.5)]), np.column_stack([po[:len(A)], np.full(len(A), z1 + .5)]), paleta[4], False)


def skupisko(i):
    """Dolna półka: kępa domów z kontenerów wspartych jeden na drugim, ok. 110 × 60 m."""
    b = Bryla(); L = _r(9, i); n = 34; gl = ((.21, .19, .16, 0), (.055, .15, .155, 0), (.27, .155, .055, 0), (.25, .095, .055, 0))[i]; pal = (gl, barwa(gl, .55), RDZA2, OKNA, OKNA, SMOLA); x, y = L.uniform(-52, 52, n), L.uniform(-28, 28, n); s = L.uniform(14, 32, n); g = L.uniform(12, 24, n); z = L.uniform(10, 84, n) * (1 - (np.abs(x) / 62) ** 2 * .6)
    for k in range(n):
        a, h = L.choice((0, .06, -.09, .14)), 0.0
        while h < z[k]: w = L.uniform(9, 22); b.pudlo(x[k] + L.uniform(-5, 5), y[k] + L.uniform(-4, 4), h, s[k] * L.uniform(.8, 1.2), g[k] * L.uniform(.8, 1.2), w, pal[L.integers(0, 6)], (.15, .10, .075, 0), a); h += w
    for k in range(3): c = (ROZ, POMAR, ROZ, CYJAN)[i] if k else CIEPLE; w, h = ((L.uniform(4, 8), L.uniform(18, 46)) if k % 2 else (L.uniform(20, 36), L.uniform(5, 9))); b.pudlo(L.uniform(-40, 40), 30 + L.uniform(0, 5), L.uniform(8, 50), w, 1.6, h, barwa(c, L.uniform(.6, 1)), c)
    return b.wzor(f'skupisko {i}')


def polki():
    """Zabudowa trzech półek: Złoty Sierp, środek, dół."""
    b = Bryla(); _pierzeja(b, 0, .16, .34, 96, (KABINA, OKNA, ZIELEN, PORC, CIEPLE2), .10, 1); _pierzeja(b, 0, .60, .78, 138, (KABINA, OKNA, ZIELEN, PORC, CIEPLE2), .16, 2); b.obiekt('PN Złoty Sierp', plan=True)
    b = Bryla(); O1, O2 = (.27, .175, .095, 0), (.10, .16, .155, 0); _pierzeja(b, 1, .10, .30, 100, ((.55, .30, .12, .61), OKNA, BETON, O1, barwa(POMAR, .55)), .30, 3); _pierzeja(b, 1, .56, .76, 120, ((.55, .30, .12, .61), OKNA, BETON, O2, barwa(POMAR, .45)), .34, 4); b.obiekt('PN środkowa półka', plan=True)
    W = [skupisko(i) for i in range(4)]; L = _r(5); q0, q1 = U.PIETRA[2][0], U.PIETRA[3][0]; h = U.PIETRA[2][1]
    for f, skok in ((.26, 150.0), (.70, 165.0)):
        a, _ = _co(q0 - .03 - (q0 - q1 - .05) * f, skok); x, g, kat = _luk(q0 - .03 - (q0 - q1 - .05) * f, a); ok = _wolne(x, g, 300) & (np.abs(a - U.KURTYNA[0]) > .05) & (np.hypot(x - 7900, g - 1250) > 420) & (L.random(len(a)) < .82); w = L.integers(0, 4, len(a))
        for i in range(4): m = ok & (w == i); s = L.uniform(1.15, 1.7, m.sum()); instancje(f'PN skupiska {i} {f}', W[i], x[m], g[m], h - 1, kat[m] + L.normal(0, .06, m.sum()), np.stack([s, s, s * L.uniform(.8, 1.35, m.sum())], 1))
    for q, a, n in ((.74, 1.35, 'siec'), (.75, 1.02, 'siec'), (.74, 1.95, 'siec'), (.75, .30, 'siec'), (.585, .62, 'skrytka'), (.585, 1.02, 'skrytka'), (.585, 2.05, 'skrytka'), (.585, .28, 'skrytka')): x, g, kat = _luk(q, np.array([a])); wzory.stawiaj(n, x, g, U.PIETRA[1 if q > .67 else 2][1], kat, 1.5, nazwa=f'{n} {a}')
    L = _r(19); a = L.uniform(.02, PI - .02, 5200); q = L.uniform(.835, .968, 5200); x, g = U.punkt_zapadu(q, a); m = (g > -900) & (np.abs(U.w_osi(x, g, U.KOLO['s'])[0]) > 230) & (U.szum(x / 150, g / 150, 6) > .5); wzory.sadz(x[m], g[m], U.PIETRA[0][1], 15, dict(palma=3, daktylowiec=2, pinia=1, kwitnace=.7, krzew=2), los=L)
    for a in np.linspace(.35, PI - .35, 6): x, g = U.punkt_zapadu(.90, a); _lampa(x, g, U.PIETRA[0][1] + 330, .22, (700, 380), (1.0, .72, .42)); x, g = U.punkt_zapadu(.74, a); _lampa(x, g, U.PIETRA[1][1] + 330, .26, (640, 340), (1.0, .55, .24)); x, g = U.punkt_zapadu(.575, a); _lampa(x, g, U.PIETRA[2][1] + 330, .24, (560, 300), ((1.0, .16, .42), (1.0, .40, .14))[int(a * 7) % 2])


def port():
    """Dno: czarna woda, pirsy, Targ Zero pod sieciami, wrak „Fortuna”, brama Drugiego Dna."""
    import bpy
    b = Bryla(); h0 = U.H_DNA; L = _r(8); cx = U.ZAPAD['x']; pirsy = [(cx - 1150, 150, 620), (cx + 1020, -40, 700), (cx + 560, 430, 500), (cx - 620, 560, 460)]
    for x, g, dl in pirsy:
        b.pudlo(x, g, h0 - 10, 110, dl, 40, RDZA2, (.20, .15, .11, 0))
        for z in (-1, 1): b.pudlo(x + z * 56, g, h0 + 22, 3, dl, 7, barwa(CIEPLE, .9), CIEPLE)
        for k in range(6):
            q = g - dl / 2 + 50 + k * (dl - 100) / 5; b.pudlo(x + L.uniform(-22, 22), q, h0 + 30, L.uniform(24, 44), L.uniform(24, 60), L.uniform(14, 44), ((.30, .10, .05, 0), (.06, .17, .18, 0), OKNA, (.32, .18, .06, 0))[k % 4], RDZA2)
            if k % 3 == 1: b.pudlo(x, q, h0 + 30, 9, 9, 128, (.42, .24, .03, 0)); b.pudlo(x + 46, q, h0 + 150, 150, 8, 9, (.42, .24, .03, 0)); b.pudlo(x + 112, q, h0 + 146, 6, 6, 5, CZERWONY, CZERWONY)
    tx, tg = cx + 260, -620.0; b.pudlo(tx, tg, h0 - 6, 1580, 500, 30, RDZA2, (.17, .125, .09, 0)); b.pudlo(tx, tg, h0 + 24, 1560, 22, 2.5, CIEPLE, barwa(CIEPLE, .9)); [b.pudlo(tx, tg + z * 251, h0 + 16, 1580, 4, 9, POMAR, POMAR) for z in (-1, 1)]
    X, G = np.meshgrid(np.linspace(-690, 690, 8), (-135, 135)); wzory.stawiaj('siec', tx + X.ravel(), tg + G.ravel(), h0 + 24, L.choice((0, PI / 2, PI), 16), 1.12, nazwa='Targ Zero'); [_lampa(tx + d, tg, h0 + 190, 1.1, (420, 300), (1.0, .55, .22)) for d in (-560, 0, 560)]
    f, r = L.uniform(0, 6.28, 120), np.sqrt(L.random(120)); bx, bg = cx + 1500 * r * np.cos(f), 0 + 1050 * r * np.sin(f); m = (U.zapad_q(bx, bg) < .47) & (bg > -330) & (np.hypot(bx - cx + 100, (bg - 330) * 2) > 900); bx, bg = bx[m], bg[m]; b.pudla(np.stack([bx, bg, np.full(len(bx), h0)], 1), np.stack([L.uniform(40, 110, len(bx)), L.uniform(18, 34, len(bx)), L.uniform(8, 26, len(bx))], 1), np.array([(RDZA, MORSKA, OKNA, (.30, .17, .06, 0))[i % 4] for i in range(len(bx))]), np.array([(RDZA2, BETON, (.45, .20, .06, .61))[i % 3] for i in range(len(bx))]), L.uniform(0, 3.1, len(bx)))
    # Brama Drugiego Dna: łuk 1500 × 480 m w najniższym murze, w głąb pod palmę.
    a = math.radians(57); s = np.array(U.punkt_zapadu(U.PIETRA[3][0] + .02, a)); d = U.D; R = []
    for k in range(9): t = np.linspace(0, PI, 33); sk = 1 - k * .045; o = s + d * (k * 330.0 - 330); R.append(np.stack([o[0] + 750 * sk * np.cos(t) * U.V[0], o[1] + 750 * sk * np.cos(t) * U.V[1], h0 + 4 + 480 * sk * np.sin(t) ** .7], 1))
    for k in range(8): c = np.array([SMOLA, RDZA2, SMOLA, BETON] * 8); c[::5] = barwa((ROZ, POMAR, CIEPLE)[k % 3], .35 + .08 * k); b.pasmo(R[k], R[k + 1], c, False)
    b.rura(R[0] - np.array([d[0], d[1], 0]) * 14, 26, RDZA, 8); b.rura(R[0] - np.array([d[0], d[1], 0]) * 42, 9, ROZ, 6); [b.rura(R[k], 9, barwa((POMAR, ROZ)[k % 2], .8), 5) for k in range(1, 8)]; b.denko(R[-1], (.75, .22, .05, .81)); b.obiekt('PN port przemytników', plan=True)
    for nazwa, lista in (('ruch:frachtowiec-tn-m-1', [(pirsy[0][0] - 105, 150, 1.57), (pirsy[1][0] - 105, -80, 1.57), (pirsy[2][0] + 102, 430, 1.57), (cx - 900, -480, .25)]), ('ruch:frachtowiec-tn-s-1', [(pirsy[0][0] + 100, 260, 1.57), (pirsy[1][0] + 98, 90, 1.57), (pirsy[1][0] + 98, -260, -1.57), (pirsy[3][0] - 95, 560, 1.57), (cx + 1250, -560, 2.2)])): q = np.array(lista); instancje('PN ' + nazwa, baza._wzor(nazwa), q[:, 0], q[:, 1], h0 + 44, q[:, 2])
    from mathutils import Matrix, Vector
    w = bpy.data.objects.new('PN wrak', baza._wzor('ruch:frachtowiec-tn-l-1').data); kol().objects.link(w); w.matrix_world = Matrix.Translation(Vector(P.na_scene(cx - 60, 190.0, h0 + 96))) @ Matrix.Rotation(-.22, 4, 'Z') @ Matrix.Rotation(-.035, 4, 'Y') @ Matrix.Rotation(.30, 4, 'X'); [_lampa(cx - 60 + d_, 190, h0 + 420, .5, (380, 200), (1.0, .34, .30)) for d_ in (-420, 380)]


def mur_ujscia():
    """Domyka półki od strony kanału: przekrój trzech pięter z oknami i liniami ulic."""
    b = Bryla(); x = np.linspace(U.ZAPAD['x'] - U.ZAPAD['a'] + 2, U.ZAPAD['x'] + U.ZAPAD['a'] - 2, 700); h = U.wysokosc(x, np.full_like(x, -970.0)); A = np.stack([x, np.full_like(x, -979.0), np.full_like(x, -2284.0)], 1); B = A.copy(); B[:, 2] = h + 3; b.pasmo(A, B, OKNA, False); b.pasmo(B, B + (0, 14, 0), BETON, False); gora = U.H_BULWARU + 4
    for w, (q, h1) in enumerate(U.PIETRA):
        for r in range(5):
            z = gora - r * (gora - h1) / 4; m = np.abs(x - U.ZAPAD['x']) > U.ZAPAD['a'] * (q - .01)
            for s in (x < U.ZAPAD['x'], x > U.ZAPAD['x']): k = np.nonzero(m & s)[0]; k = k[[0, -1]]; C = np.stack([x[k], np.full(2, -981.0), np.full(2, z)], 1); b.pasmo(C - (0, 0, 9), C, (PORC, PORC, RDZA2, RDZA)[w], False); b.pasmo(C - (0, 2, 12), C - (0, 2, 9), (CIEPLE2, CIEPLE2, barwa(POMAR, .7), barwa(ROZ, .7))[w], False)
        gora = h1
    b.obiekt('PN mur ujścia', plan=True)
