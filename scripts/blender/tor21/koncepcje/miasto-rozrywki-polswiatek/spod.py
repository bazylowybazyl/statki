# MIASTO ROZRYWKI · Zapadlisko i Drugie Dno: osady na stopniach, neony, liny z targiem, port przemytników, Klatka, chłodnie, windy bossów,
# przelewy z laguny i gardło jaskini pod palmą.
import math
import numpy as np
import baza
import przyroda as P
import uklad as U
from siatki import *

PI = math.pi
def _r(*a): return np.random.default_rng([abs(int(q)) for q in a])


def skupisko(i, poziom):
    """Kępa domów z kontenerów, wspartych jeden na drugim: 90–130 m szeroka. poziom 0 — przy złotej krawędzi, 1 — środek, 2 — dół."""
    b = Bryla(); L = _r(9, i, poziom); n = (26, 40, 46)[poziom]; gl = ((.21, .19, .16, 0), (.055, .15, .155, 0), (.27, .155, .055, 0), (.25, .095, .055, 0))[i]; pal = (((.31, .27, .21, 0), (.38, .30, .19, 0), OKNA, OKNA, OKNA, MORSKA), (gl, gl, barwa(gl, .6), OKNA, OKNA, RDZA2), (barwa(gl, .8), barwa(gl, .5), RDZA2, RDZA, OKNA, SMOLA))[poziom]
    x, y = L.uniform(-52, 52, n), L.uniform(-26, 26, n); s = L.uniform(13, 30, n); g = L.uniform(11, 22, n); z = L.uniform(8, (120, 96, 74)[poziom], n) * (1 - (np.abs(x) / 62) ** 2 * .6) * np.where(y < 0, 1.25, .75)
    for k in range(n):
        a, h = L.choice((0, .06, -.09, .14)), 0.0
        while h < z[k]: w = L.uniform(9, 24); c = pal[L.integers(0, len(pal))]; b.pudlo(x[k] + L.uniform(-5, 5), y[k] + L.uniform(-4, 4), h, s[k] * L.uniform(.8, 1.2), g[k] * L.uniform(.8, 1.2), w, c, ((.36, .32, .25, 0), (.17, .15, .13, 0), (.15, .085, .055, 0))[poziom], a); h += w
        if L.random() < .35: b.pudlo(x[k], y[k], h, 1.2, 1.2, L.uniform(10, 26), STAL)
    for k in range((2, 3, 4)[poziom]): c = CIEPLE if poziom == 0 or k == 1 else (ROZ, POMAR, ROZ, CYJAN)[i]; w, h = ((L.uniform(4, 8), L.uniform(18, 46)) if L.random() < .6 else (L.uniform(16, 32), L.uniform(4, 8))); b.pudlo(L.uniform(-48, 48), 27 + L.uniform(0, 6), L.uniform(8, 60), w, 1.6, h, barwa(c, L.uniform(.5, 1)), barwa(c, .6))
    return b.wzor(f'skupisko {poziom}{i}')


def osady():
    """Domy na dziesięciu stopniach; na każdym ulica przy krawędzi i dwa rzędy zabudowy. Rów Koła i windy zostają puste."""
    n = U.ZAPAD['stopni']; L = _r(4); W = {(i, p): skupisko(i, p) for p in range(3) for i in range(4)}; S = {k: [] for k in W}
    polkola()
    for k in range(3, n):
        for rz, (f, skok) in enumerate(((.46, 104.0), (.80, 96.0))):
            q = 1 - (k + f) / n * (1 - U.ZAPAD['dno']); a = np.linspace(-.12, PI + .12, 4000); x, g = U.punkt_zapadu(q, a); d = np.concatenate([[0], np.hypot(np.diff(x), np.diff(g)).cumsum()]); s = np.arange(40, d[-1], skok); s = s + L.uniform(-14, 14, len(s)); a = np.interp(s, d, a); x, g = U.punkt_zapadu(q, a)
            tx, tg = -U.ZAPAD['a'] * np.sin(a), U.ZAPAD['b'] * np.cos(a); kat = np.arctan2(tg, tx) + PI                      # X modelu wzdłuż stopnia, +Y w stronę środka
            u, v = U.w_osi(x, g, U.KOLO['s']); ok = (np.abs(u) > 330) & (g > -940) & (L.random(len(x)) < (.90 if rz else .82))
            for i in np.nonzero(ok)[0]: p = 0 if k <= 3 else 1 if k <= 6 else 2; S[int(L.integers(0, 4)), p].append((x[i], g[i], U.h_stopnia(k) - 1, kat[i] + L.normal(0, .05), L.uniform(.85, 1.2)))
    ile = 0
    for (i, p), q in S.items():
        if not q: continue
        q = np.array(q); ile += len(q); h = np.array([1.35, 1.25, 1.15])[p]; sk = np.stack([q[:, 4], q[:, 4], q[:, 4] * h * L.uniform(.75, 1.25, len(q))], 1); instancje(f'MR osady {p}{i}', W[i, p], q[:, 0], q[:, 1], q[:, 2], q[:, 3], sk)
    print(f'  Zapadlisko: {ile} skupisk domów', flush=True)


def polkola():
    """Dwa najwyższe stopnie: Złoty Sierp. Ciągłe, łukowe pierzeje z arkadą i ogrodem na dachu; porządek, spod którego wystaje bałagan."""
    b = Bryla(); n = U.ZAPAD['stopni']
    for k in (1, 2):
        for f0, f1, wys in ((.34, .56, 104), (.72, .90, 146)):
            a = np.linspace(-.10, PI + .10, 260); x, g = U.punkt_zapadu(1 - (k + (f0 + f1) / 2) / n * .5, a); u, v = U.w_osi(x, g, U.KOLO['s']); dobre = (np.abs(u) > 330) & (g > -950) & (np.arange(260) % 26 > 1)
            q0, q1 = (1 - (k + f) / n * .5 for f in (f1, f0)); I, O = (np.stack(U.punkt_zapadu(q, a), 1) for q in (q0, q1)); h = U.h_stopnia(k)
            for i in np.nonzero(dobre[:-1] & dobre[1:])[0]:
                p = np.array([I[i], I[i + 1], O[i + 1], O[i]]); z = wys * (1 + .16 * math.sin(i * .19 + k)); b.slup(p, h - 2, h + 14, KABINA, KREM); b.slup(p, h + 14, h + z, OKNA, ZIELEN)
                b.pasmo(np.column_stack([p[:2], [h + z - 4] * 2]) , np.column_stack([p[:2] + (p[:2] - p[[3, 2]]) * .05, [h + z + 5] * 2]), PORC, False); b.pasmo(np.column_stack([p[:2] + (p[:2] - p[[3, 2]]) * .03, [h + 13.] * 2]), np.column_stack([p[:2] + (p[:2] - p[[3, 2]]) * .03, [h + 18.] * 2]), CIEPLE, False)
    b.obiekt('MR Złoty Sierp', plan=True)


def liny():
    """Targ na linach: przewieszone między stopniami, z lampionami i podestami straganów."""
    b = Bryla(); L = _r(6); st, sg = U.PRZYSTAN
    for i in range(34):
        k0, k1 = L.integers(2, 7), L.integers(2, 8); a0 = L.uniform(.25, PI - .25); a1 = a0 + L.choice((-1, 1)) * L.uniform(.35, .9); a1 = min(PI - .1, max(.1, a1)); A, B = (np.array([*U.punkt_zapadu(1 - (k + .15) / 11 * .5, a), U.h_stopnia(k) + 20]) for k, a in ((k0, a0), (k1, a1)))
        if i < 12: B = np.array([st, sg, -760.0 - 90 * (i % 4)])                             # połowa lin schodzi się na trzonie Przystani
        t = np.linspace(0, 1, 60)[:, None]; S = A + (B - A) * t; S[:, 2] -= 4 * (t * (1 - t))[:, 0] * (70 + .09 * np.linalg.norm(B - A)); b.rura(S, 1.8, SMOLA, 3); m = np.arange(2, 58, 2 if i % 3 else 3); c = np.array([(CIEPLE, POMAR, CIEPLE, ROZ)[i % 4] for j in m]); b.pudla(S[m] - (0, 0, 11), np.full((len(m), 3), (6.5, 6.5, 9.0)), c, c)
        if i % 3 == 0: j = np.arange(12, 50, 4); b.pudla(S[j] - (0, 0, 26), np.full((len(j), 3), (44., 26., 5.)), RDZA2, BETON); b.pudla(S[j] - (0, 0, 21), np.full((len(j), 3), (30., 16., 10.)), np.array([barwa(EKR[q % 5], 1.3) for q in range(len(j))]), POMAR)
    b.obiekt('MR targ na linach', plan=True)


def port():
    """Dno: czarna woda z przelewów, pirsy, Klatka, chłodnie kartelu, dźwigi, gardło Drugiego Dna."""
    import bpy
    b = Bryla(); h0 = U.H_DNA; L = _r(8); cx, cg = U.ZAPAD['x'], U.ZAPAD['g']
    pirsy = [(cx - 1330, 120, 620, 0), (cx - 1060, 420, 620, 0), (cx + 980, -60, 700, 0), (cx + 1300, 60, 560, 0), (cx + 640, 640, 560, 0), (cx - 560, 900, 420, 0)]
    for x, g, dl, _ in pirsy:
        b.pudlo(x, g, h0 - 10, 110, dl, 40, RDZA2, (.20, .15, .11, 0)); b.pudlo(x, g, h0 + 30, 9, dl * .96, 2, POMAR, POMAR)
        for z in (-1, 1): b.pudlo(x + z * 56, g, h0 + 22, 3, dl, 7, barwa(CIEPLE, .8), CIEPLE)
        for k in range(7):
            q = g - dl / 2 + 50 + k * (dl - 100) / 6; b.pudlo(x + L.uniform(-26, 26), q, h0 + 30, L.uniform(20, 40), L.uniform(20, 60), L.uniform(14, 44), ((.30, .10, .05, 0), (.06, .17, .18, 0), OKNA, (.32, .18, .06, 0))[k % 4], RDZA2)
            if k % 3 == 1: b.pudlo(x, q, h0 + 30, 9, 9, 128, (.42, .24, .03, 0)); b.pudlo(x + 46, q, h0 + 150, 150, 8, 9, (.42, .24, .03, 0)); b.pudlo(x + 112, q, h0 + 146, 6, 6, 5, CZERWONY, CZERWONY)
    # TARG ZERO: pomost 1500 × 420 m przy samym kanale, dach z sześciuset plandek; najjaśniejsza plama dna, widać ją z okrętu.
    tx, tg = cx + 330, -640.0; b.pudlo(tx, tg, h0 - 6, 1560, 470, 30, RDZA2, (.17, .125, .09, 0)); X, G = np.meshgrid(np.arange(-740, 760, 52.0), np.arange(-205, 210, 46.0)); X, G = X.ravel(), G.ravel(); m = (np.abs(G) > 24) & (np.abs(X % 260) > 30); X, G = X[m] + L.uniform(-5, 5, m.sum()), G[m] + L.uniform(-4, 4, m.sum()); w = L.integers(0, 8, len(X)); pl = np.array([(.34, .13, .045, .61), (.26, .035, .075, .61), (.42, .22, .075, .61), (.24, .10, .05, 0), (.06, .15, .16, 0), (.20, .15, .10, 0), (.28, .12, .05, 0), (.10, .10, .10, 0)])[w]
    b.pudla(np.stack([tx + X, tg + G, np.full(len(X), h0 + 24)], 1), np.stack([L.uniform(34, 46, len(X)), L.uniform(30, 40, len(X)), L.uniform(9, 24, len(X))], 1), pl, pl); b.pudlo(tx, tg, h0 + 24, 1540, 26, 2.5, CIEPLE, barwa(CIEPLE, .8))
    for z in (-1, 1): b.pudlo(tx, tg + z * 236, h0 + 18, 1560, 4, 8, POMAR, POMAR)
    # Barki i tratwy domów na czarnej wodzie
    f, r = L.uniform(0, 6.28, 150), np.sqrt(L.random(150)); bx, bg = cx + 1560 * r * np.cos(f), -80 + 1150 * r * np.sin(f); m = (U.stopien(bx, bg) > 11.2) & (bg > -900) & ~((np.abs(bx - tx) < 820) & (np.abs(bg - tg) < 270)); bx, bg = bx[m], bg[m]; b.pudla(np.stack([bx, bg, np.full(len(bx), h0)], 1), np.stack([L.uniform(40, 120, len(bx)), L.uniform(18, 34, len(bx)), L.uniform(8, 30, len(bx))], 1), np.array([(RDZA, MORSKA, OKNA, (.30, .17, .06, 0))[i % 4] for i in range(len(bx))]), np.array([(RDZA2, BETON, (.45, .20, .06, .61))[i % 3] for i in range(len(bx))]), L.uniform(0, 3.1, len(bx)))
    kx, kg = cx + 620, 1130.0                                                                  # KLATKA: kula nielegalnych walk
    b.toczona([(210, h0 - 6, SMOLA), (210, h0 + 26, RDZA2), (150, h0 + 40, CZERWONY), (146, h0 + 41, SMOLA)], (kx, kg, 0), 48)
    for i in range(14): f = PI * i / 14; t = np.linspace(0, PI, 21); b.rura(np.stack([kx + 172 * np.cos(t) * math.cos(f), kg + 172 * np.cos(t) * math.sin(f), h0 + 40 + 210 * np.sin(t)], 1), 3.4, STAL, 4)
    for z in (.25, .55, .82): t = np.linspace(0, 2 * PI, 41); r = 172 * math.sqrt(1 - z * z); b.rura(np.stack([kx + r * np.cos(t), kg + r * np.sin(t), np.full(41, h0 + 40 + 210 * z)], 1), 4 if z > .3 else 6, (ROZ, STAL, CZERWONY)[int(z * 3)], 4)
    for i in range(8): x, g = cx - 1330 + (i % 4) * 150, 640 + (i // 4) * 150; x, g = (x, g) if U.stopien(np.array(x), np.array(g)) > 10.6 else (x + 260, g - 420); b.toczona([(62, h0, (.09, .12, .12, 0)), (62, h0 + 150, STAL), (56, h0 + 168, ZIELONY), (55, h0 + 171, SMOLA), (20, h0 + 180, STAL)], (x, g, 0), 26)       # chłodnie
    # Gardło: łuk 1500 × 700 m w tylnej ścianie, w głąb pod palmę; głębia świeci coraz cieplej.
    s = np.array(U.punkt_zapadu(.60, 1.02)); d = U.D; R = [];
    for k in range(9):
        t = np.linspace(0, PI, 33); sk = 1 - k * .045; o = s + d * (k * 330.0 - 420); R.append(np.stack([o[0] + 760 * sk * np.cos(t) * U.V[0], o[1] + 760 * sk * np.cos(t) * U.V[1], h0 + 4 + 660 * sk * np.sin(t) ** .8], 1))
    for k in range(8): c = np.array([SMOLA, RDZA2, SMOLA, BETON] * 8); c[::5] = barwa((ROZ, POMAR, CIEPLE)[k % 3], .30 + .08 * k); b.pasmo(R[k], R[k + 1], c, False)
    b.rura(R[0] + np.array([-d[0], -d[1], 0]) * 14, 26, RDZA, 8); b.rura(R[0] + np.array([-d[0], -d[1], 0]) * 40, 8, ROZ, 6)
    for k in range(1, 8): b.rura(R[k] * 1.0, 9, barwa((POMAR, ROZ)[k % 2], .8), 5)
    b.denko(R[-1], (.75, .22, .05, .81)); b.obiekt('MR port przemytników', plan=True)
    for nazwa, lista in (('ruch:frachtowiec-tn-m-1', [(pirsy[0][0] - 105, 100, 1.57), (pirsy[1][0] + 105, 420, -1.57), (pirsy[2][0] - 105, -90, 1.57), (pirsy[3][0] + 102, 60, 1.57), (cx - 760, -520, .25)]), ('ruch:frachtowiec-tn-s-1', [(pirsy[0][0] + 100, 260, 1.57), (pirsy[1][0] - 95, 620, 1.57), (pirsy[2][0] + 98, 90, 1.57), (pirsy[2][0] + 98, -260, -1.57), (pirsy[4][0] - 95, 560, 1.57), (pirsy[5][0] + 95, 900, 1.57), (cx - 380, -420, 2.2), (cx - 1100, -640, .1)])):
        q = np.array(lista); instancje('MR ' + nazwa, baza._wzor(nazwa), q[:, 0], q[:, 1], h0 + 44, q[:, 2])
    # WRAK „FORTUNA”: frachtowiec 1,7 km, od którego wszystko się zaczęło; leży na burcie, na grzbiecie obrósł domami.
    from mathutils import Matrix, Vector
    w = bpy.data.objects.new('MR wrak', baza._wzor('ruch:frachtowiec-tn-l-1').data); kol().objects.link(w); p = P.na_scene(cx - 150, 330.0, h0 + 96); w.matrix_world = Matrix.Translation(Vector(p)) @ Matrix.Rotation(-.30, 4, 'Z') @ Matrix.Rotation(-.035, 4, 'Y') @ Matrix.Rotation(.30, 4, 'X'); t = np.linspace(-640, 560, 13)
    for i in range(4): m = np.arange(13) % 4 == i; instancje(f'MR domy na wraku {i}', baza._kolekcja('Wzory').objects[f'MR · skupisko 2{i}'], cx - 150 + t[m] * math.cos(.30), 330 + t[m] * math.sin(.30) - 40, h0 + 236 - np.abs(t[m]) * .02, .30, .8)


def windy():
    """Cztery szklane szyby bossów: z dna prosto na koronę zapory i pod palmę."""
    b = Bryla()
    for a in (.62, .93, 1.95, 2.35):
        x, g = U.punkt_zapadu(.985, a); b.toczona([(17, U.H_DNA, CYJAN2), (17, 40, PORC), (24, 48, CIEPLE), (24, 70, ZLOTO), (4, 96, ZLOTO)], (x - 120 * math.cos(a), g - 150 * math.sin(a), 0), 14)
        for h in range(-1900, 0, 270): b.toczona([(21, h, STAL), (21, h + 14, STAL)], (x - 120 * math.cos(a), g - 150 * math.sin(a), 0), 14)
    b.obiekt('MR windy bossów', plan=True)


def nabrzeze():
    """Mur ujścia: domyka stopnie od strony kanału."""
    b = Bryla(); x = np.linspace(U.ZAPAD['x'] - U.ZAPAD['a'] + 2, U.ZAPAD['x'] + U.ZAPAD['a'] - 2, 480); h = U.wysokosc(x, np.full_like(x, -970.0)); A = np.stack([x, np.full_like(x, -979.0), np.full_like(x, -2284.0)], 1); B = A.copy(); B[:, 2] = h + 3
    b.pasmo(A, B, OKNA, False); b.pasmo(B, B + (0, 14, 0), BETON, False); m = np.arange(480)[h > U.H_DNA + 40]; b.pudla(B[m] - (0, 3, 6), np.full((len(m), 3), (9., 3., 6.)), np.array([(POMAR, ROZ)[(i // 9) % 2] if h[i] < -900 else CIEPLE for i in m]), SMOLA); b.obiekt('MR mur ujścia', plan=True)


def przelewy():
    """Laguna oddaje wodę do Zapadliska: siedem białych smug po stopniach, prosto przez dzielnice."""
    import bpy
    V, F, A, o = [], [], [], 0; n = U.ZAPAD['stopni']
    for nr, (a, sz) in enumerate(((.50, 46), (.80, 70), (1.22, 58), (1.47, 96), (1.78, 60), (2.12, 84), (2.62, 50))):
        S = [(1.03, U.H_WODY + 14)]
        for k in range(n): S += [(1 - (k + .0) / n * .5, U.h_stopnia(k) + 4), (1 - (k + .105) / n * .5 - .0015, U.h_stopnia(k + 1) + 5)]
        S.append((.46, U.H_DNA + 5)); S = np.array(S); x, g = U.punkt_zapadu(S[:, 0], a); P0 = np.stack([x, g, S[:, 1]], 1); dr = np.concatenate([[0], np.linalg.norm(np.diff(P0, axis=0), axis=1).cumsum()]); s = np.arange(0, dr[-1], 22.0); P1 = np.stack([np.interp(s, dr, P0[:, i]) for i in range(3)], 1); t = np.array([-math.sin(a) * U.ZAPAD['a'], math.cos(a) * U.ZAPAD['b'], 0]); t /= np.linalg.norm(t); w = sz * (1 + .9 * s / dr[-1])
        u = np.linspace(-1, 1, 7); Q = P1[:, None] + u[None, :, None] * w[:, None, None] * t; V.append(Q.reshape(-1, 3)); m = len(s); A.append(np.stack([np.broadcast_to(u, (m, 7)), np.broadcast_to(s[:, None], (m, 7)), np.full((m, 7), nr * 2 + .82)], -1).reshape(-1, 3)); i = np.arange(m * 7).reshape(m, 7) + o; o += m * 7
        F.append(np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[:-1, :-1], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 3))
    V = np.concatenate(V); me = baza.siatka('MR przelewy', P.na_scene(V[:, 0], V[:, 1], V[:, 2]), np.concatenate(F).ravel(), [('m1', 'FLOAT_VECTOR', np.concatenate(A))], P.material_wodospadu(False), plaskie=False); kol().objects.link(bpy.data.objects.new('MR przelewy', me))
