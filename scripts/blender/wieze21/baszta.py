# BASZTY MURU: wielka na rogach i przy bramach, wieża na murze, wieża na molu bramy. X = Y = 0 na osi, z bezwzględne, czoło ku +Y (kosmos).
# Cała wieża z obiema koronami: górna połowa jest budowana, dolna to jej odbicie w płaszczyźnie `zs`. Kule, jarzma i działka są osobnymi modelami,
# tu są tylko ich gniazda. Zarys z umowy (`RODZAJE`) to także bryła kolizji: poza oprawą kuli w ścianie nic nie wystaje ponad 5 m.
import numpy as np
from pomoc import *

RODZAJE = {
    'rog': dict(r=700, rk=770, pod=-610, zk=(-900, -1130), zs=-2371, R=450, h=280, kol=1.16, sciana=(230, 780), dzialka=(90, 655, (-100, 100)), n=42, oprawa=3, a=285, szyb=4, pas=560, okien=50, wsp=21, lod=(32, 10)),
    'mur': dict(r=380, rk=426, pod=-680, zk=(-860, -1040), zs=-2371, R=250, h=155, kol=1.13, sciana=(130, 425), dzialka=(60, 350, (-95, 95)), n=30, oprawa=2.5, a=163, szyb=3, pas=560, okien=35, wsp=15, lod=(20, 9)),
    'molo': dict(r=210, rk=236, pod=-640, zk=(-700, -760), zs=-930, R=130, h=80, kol=1.16, sciana=None, dzialka=None, n=20, oprawa=0, a=0, szyb=0, pas=0, okien=20, wsp=8, lod=(14, 6)),
}


def petle(b, P, m, gladko=False):
    """Kolejne pętle punktów (k, n, 3) z zewnątrz do środka, licem ku +Y; m na każdy pas."""
    P = np.asarray(P, float); Q = P.transpose(1, 0, 2); c = np.cross(Q[1, 0] - Q[0, 0], Q[0, 1] - Q[0, 0]); b.siec(Q if gladko is None or c[1] > 0 else Q[::-1], np.asarray(m, int)[None].repeat(P.shape[1], 0), False, zwin_u=True)


def osmiokat(a, n, fz=.42):
    """Ośmiokąt o połowie boku a, n punktów co równy kąt od środka."""
    t = (np.arange(n) + .5) * 2 * PI / n; c, s = np.cos(t), np.sin(t); r = np.minimum(np.minimum(a / np.maximum(np.abs(c), 1e-9), a / np.maximum(np.abs(s), 1e-9)), a * (2 - fz) / (np.abs(c) + np.abs(s))); return np.column_stack([r * c, r * s])


def prostokat(a, c, n):
    """Prostokąt 2a × 2c w tych samych kierunkach co `osmiokat`; najbliższe próbki są dociągnięte dokładnie do rogów."""
    t = (np.arange(n) + .5) * 2 * PI / n; q, s = np.cos(t), np.sin(t); r = np.minimum(a / np.maximum(np.abs(q), 1e-9), c / np.maximum(np.abs(s), 1e-9)); P = np.column_stack([r * q, r * s])
    for x, z in ((a, c), (-a, c), (-a, -c), (a, -c)): P[np.argmin(np.hypot(P[:, 0] - x, P[:, 1] - z))] = x, z
    return P


def podzialki(T, z0, z1, szyb=True, oprawa=None):
    """Kąty środków żłobków: bez szybu; z tyłu, gdzie stoi kadłub, dwa razy rzadziej. oprawa: None — bez miejsca na oprawę kuli, gdy na nią zachodzi,
    True — tylko to miejsce. → [(α, szerokość)]"""
    n = T['n']; d = 360 / n; w = []; i = 0; poc = .5 if (2 * T['oprawa']) % 2 == 0 else 0.0; kula = T['oprawa'] and z1 > T['zs'] - T['a'] - 1 and z0 < T['zs'] + T['a'] + 1      # parzysta liczba żłobków pod oprawą: jej środek wypada między nimi
    while i < n:
        a = ((i + poc) * d + 180) % 360 - 180; pod = T['oprawa'] and abs(a) < T['oprawa'] * d - .01; i += 1
        if oprawa and not pod or not oprawa and pod and kula: continue
        if szyb and T['szyb'] and abs(abs(a) - (T['szyb'] + poc) * d) < .01: continue
        if abs(a) > 112 and i < n and abs(((i + poc) * d + 180) % 360 - 180) > 112: w.append((a + d / 2, 2 * d)); i += 1; continue
        w.append((a, d))
    return w


def zlobki(b, T, z0, z1, gl, m=PORCELANA, dno=PORCELANA_C, konce=True, oprawa=None):
    """Żłobiony trzon: szerokie grzbiety na promieniu r, między nimi rowki."""
    r = T['r']
    for a, d in podzialki(T, z0, z1, oprawa=oprawa):
        g = d * .19; a0, a1 = a - d / 2, a + d / 2                                  # rowek w środku podziałki
        P = lambda al, rr, z: (*okrag(al, rr), z); F = lambda p, q, rp, rq: [P(q, rq, z0), P(p, rp, z0), P(p, rp, z1), P(q, rq, z1)]
        b.kw([F(a0, a - g, r, r), F(a + g, a1, r, r)], m); b.kw([F(a - g, a - g * .55, r, r - gl), F(a - g * .55, a + g * .55, r - gl, r - gl), F(a + g * .55, a + g, r - gl, r)], [m, dno, m])
        if konce:
            for z, s in ((z0, 1), (z1, -1)): q = [P(a - g, r, z), P(a + g, r, z), P(a + g * .55, r - gl, z), P(a - g * .55, r - gl, z)]; b.kw([q if s < 0 else q[::-1]], m)


def szyb(b, T, z0, z1, det):
    """Szyb windy w wycięciu trzonu, po obu stronach czoła: prowadnice, szczeble, lampy, kabiny."""
    d = 360 / T['n']; poc = .5 if (2 * T['oprawa']) % 2 == 0 else 0.0; al = (T['szyb'] + poc) * d; r = T['r']; gl = 20 if r > 500 else 12; h = d / 2
    for s in (-1, 1):
        a = s * al; P = lambda q, rr, z: (*okrag(q, rr), z); F = lambda p, q, rp, rq: [P(q, rq, z0), P(p, rp, z0), P(p, rp, z1), P(q, rq, z1)]; t = h * .74
        if det < 2: b.kw([F(a - h, a - t, r, r), F(a - t, a + t, r, r), F(a + t, a + h, r, r)], [PORCELANA_J, MASZYNA, PORCELANA_J]); continue
        b.kw([F(a - h, a - t, r, r), F(a - t, a - t + .1, r, r - gl), F(a - t + .1, a + t - .1, r - gl, r - gl), F(a + t - .1, a + t, r - gl, r), F(a + t, a + h, r, r)], [PORCELANA_J, MOSIADZ, MASZYNA, MOSIADZ, PORCELANA_J])
        q = Bufor(); w = r * np.radians(t); L = z1 - z0; n = max(1, round(L / (78 if r > 500 else 62))); y = gl * .30
        for x in (-w * .44, w * .44): q.kw([[(x + w * .06, y, z0), (x - w * .06, y, z0), (x - w * .06, y, z1), (x + w * .06, y, z1)]], MOSIADZ)
        zz = z0 + (np.arange(n) + .5) * L / n; pole_ = lambda x, dx, y, dz: np.stack([np.stack([np.full(n, x + e * dx), np.full(n, y), zz + f * dz], 1) for e, f in ((1, -1), (-1, -1), (-1, 1), (1, 1))], 1); q.kw(pole_(0, w * .85, y * .6, 1.8), MASZYNA_J)
        for x in ((-w * .76, w * .76) if r > 500 else (s * w * .76,)): q.kw(pole_(x, w * .07, .8, 5), LAMPA)
        if L > 300:
            for f in ((.22, .71) if s > 0 else (.48,)):                         # kabina z oknem
                z = z0 + L * f; q.pudlo(-w * .56, w * .56, 0, gl * .9, z, z + w * .95, PORCELANA_J, 'g-'); q.kw([[(w * .40, gl * .9 + .5, z + w * .34), (-w * .40, gl * .9 + .5, z + w * .34), (-w * .40, gl * .9 + .5, z + w * .70), (w * .40, gl * .9 + .5, z + w * .70)]], OKNO_W)
        b.wstaw(q, [na_baszcie(a, r - gl, 0)])


def oprawa(b, T, det):
    """Oprawa kuli w ścianie: pancerna płyta na czole trzonu, głęboka nisza, mosiężny kołnierz z lampkami, cztery bloki zamków."""
    R, od = T['sciana']; r, zs, a = T['r'], T['zs'], T['a']; d = 360 / T['n'] * T['oprawa']; n = (28 if r > 500 else 18) if det > 1 else 16; yf = od - .165 * R; k = R / 230
    na_walec = lambda p, dr=0.0: np.column_stack([p[:, 0], np.sqrt(np.maximum((r + dr) ** 2 - p[:, 0] ** 2, 0)), zs + p[:, 1]]); q = lambda p, y: np.column_stack([p[:, 0], np.full(len(p), y), zs + p[:, 1]]); t = (np.arange(n) + .5) * 2 * PI / n; kolo = lambda f: np.column_stack([np.cos(t), np.sin(t)]) * R * f
    o = osmiokat(a, n); L = [na_walec(prostokat(r * np.sin(d * G), a + 1, n), -.5), na_walec(o * 1.0), q(o, yf - 9 * k), q(o * .955, yf), q(kolo(1.245), yf), q(kolo(1.235), yf + 7 * k), q(kolo(1.165), yf + 7 * k), q(kolo(1.135), yf - 10 * k), q(kolo(1.13), od - 1.22 * R)] if det > 1 else [na_walec(prostokat(r * np.sin(d * G), a + 1, n), -.5), na_walec(o), q(o * .97, yf), q(kolo(1.2), yf), q(kolo(1.13), od - 1.2 * R)]
    petle(b, L, [PORCELANA, MASZYNA, PORCELANA_J, PORCELANA_J, MOSIADZ, MOSIADZ, GRAFIT, GRAFIT] if det > 1 else [PORCELANA, PORCELANA_J, PORCELANA_J, GRAFIT]); D = L[-1]; b.wielokat(D if np.cross(D[1] - D[0], D[2] - D[1])[1] > 0 else D[::-1], ZEBRO_C)
    if det < 2: return
    for i in range(12):                                                        # lampki kołnierza
        e = (i + .5) * PI / 6; c, h, y = A(np.cos(e), np.sin(e)), A(-np.sin(e), np.cos(e)), yf + 7.6 * k; b.kw([[(*(c * R * u + h * v)[:1], y, zs + (c * R * u + h * v)[1]) for u, v in ((1.18, -11 * k), (1.18, 11 * k), (1.222, 11 * k), (1.222, -11 * k))]], LAMPA)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * a * .735, zs + sz * a * .735; w = a * .115; u = [(-w, -w), (w, -w), (w, w), (-w, w)]; tarcza(b, [(x + p, z + s) for p, s in u], yf - 2, yf + 15 * k, PORCELANA_J, faza=5 * k); listwa(b, x - w * .5, x + w * .5, yf + 15.6 * k, z, w * .30, BURSZTYN)
        x = sx * a * .80; b.wstaw(wlaz(a * .20, a * .42, 4 * k, MASZYNA_J, zawias=False), [(x, yf, zs, 0)])
    for sz in (-1, 1): z = zs + sz * a * .835; b.pudlo(-a * .30, a * .30, yf - 2, yf + 9 * k, z - a * .045, z + a * .045, MASZYNA, 'g-'); listwa(b, -a * .25, a * .25, yf + 9.6 * k, z, 6 * k, LAMPA)


@bufor
def _lampka(b, w, h, gl, m=MOSIADZ, sw=LAMPA):
    """Świecące pole w ramce na ścianie (lico +Y)."""
    b.pudlo(-w / 2 - 1, w / 2 + 1, 0, gl, -h / 2 - 1, h / 2 + 1, m, 'g- g+'); y = gl; o = [(w / 2 + 1, h / 2 + 1), (w / 2 + 1, -h / 2 - 1), (-w / 2 - 1, -h / 2 - 1), (-w / 2 - 1, h / 2 + 1)]; i = [(w / 2, h / 2), (w / 2, -h / 2), (-w / 2, -h / 2), (-w / 2, h / 2)]
    petle(b, [[(x, y, z) for x, z in o], [(x, y, z) for x, z in i]], [m]); b.kw([[(w / 2, y, -h / 2), (-w / 2, y, -h / 2), (-w / 2, y, h / 2), (w / 2, y, h / 2)]], sw)


def korona(b, T, det):
    """Głowica: podłoga ze studnią kuli i kołnierzem, opaska z oknami, granatowy stożek ze wspornikami."""
    r, rk, p, (z1, z2), R = T['r'], T['rk'], T['pod'], T['zk'], T['R']; H = p - z1; k = R / 450; mala = not T['oprawa']; n = T['n'] if det > 1 else T['lod'][0]; W = .94 * R; K0, K1 = 1.04 * R, T['kol'] * R; f = lambda q: p - H * q
    par = min(5.0, .013 * rk + 1.4); s = 26 * k + 4; o0, o1 = f(.64), f(.32); g = 9 * k + 3; rr = rk - g if det > 1 else rk; zs_, wz = (o0 + o1) / 2, (o1 - o0); ster = 0 if mala else 26 if r > 500 else 30
    dno = p - (.55 if det > 1 else .2) * R; b.toczenie((0, 0, 0), [(W, dno), (.05, dno)], GRAFIT, n // 2, gladko=False)
    if det > 1:
        obrecz(b, [(W, p - .02 * R), (W, p - .55 * R)], ZEBRO_C, n // 2); obrecz(b, [(K1, p), (K1 - .012 * R, p + .050 * R), (K1 - .045 * R, p + .053 * R), (K0, p + .050 * R), (W, p - .02 * R)], [MASZYNA, MOSIADZ, MASZYNA_J, GRAFIT], n)
        m = T['n']      # lampka na każdej ścianie kołnierza
        for i in range(m): q = 90 - 360 / m * (i + .5); u = .30 * 360 / m; za, zb = p + .016 * R, p + .038 * R; e = np.cos(PI / m) / np.cos(u * G); ra, rb = (K1 - .0038 * R) * e + .9, (K1 - .0091 * R) * e + .9; b.kw([[(*okrag(q + u, ra), za), (*okrag(q - u, ra), za), (*okrag(q - u, rb), zb), (*okrag(q + u, rb), zb)]], LAMPA)
        obrecz(b, [(rk, f(.10)), (rk, f(.10) + 6 * k), (rk, p + par), (rk - s * .42, p + par), (rk - s * .42 - 2, p), (K1 + .085 * R, p), (K1, p)] if r > 500 else [(rk, f(.10)), (rk, f(.10) + 6 * k), (rk, p + par), (rk - s * .42, p + par), (rk - s * .42 - 2, p), (K1, p)], [MOSIADZ, PORCELANA_J, PORCELANA_J, MOSIADZ, PLYTA] + ([TECH_C] if r > 500 else []), n)
        obrecz(b, [(rk, z1), (rk, o0 - 7 * k), (rk + 3, o0 - 1), (rr, o0), (rr, o1), (rk + 3, o1 + 1), (rk, o1 + 7 * k), (rk, f(.10))] if r > 500 else [(rk, z1), (rk + 2, o0 - 3), (rr, o0), (rr, o1), (rk + 2, o1 + 3), (rk, f(.10))], [PORCELANA_J, MOSIADZ, MOSIADZ, MASZYNA, MOSIADZ, MOSIADZ, PORCELANA_J] if r > 500 else [PORCELANA_J, MOSIADZ, MASZYNA, MOSIADZ, PORCELANA_J], n)
        m = T['okien']
        for i in range(m):                                                     # po trzy okna między pilastrami
            a = (360 / m * (i + .5) + 180) % 360 - 180; u = 180 / m; P = lambda q, z, d=0: (*okrag(q, rr + d), z); L = 1 / np.cos(PI / n)
            if abs(a) < ster + 1: continue
            if i % 5 == 4: pudlo_luk(b, a - u * .62, a + u * .62, rr, rk - 1, o0, o1, PORCELANA_J, 1, 'z- z+'); continue
            q, v = u * .60, wz * (.27 if i % 5 in (1, 2) else .19)
            for c, e, mm in ((1.26, .7, MOSIADZ_C), (1.0, 1.4, OKNO_W)): d = v + (3 * k if c > 1 else 0); b.kw([[P(a + q * c, zs_ - d, e), P(a - q * c, zs_ - d, e), P(a - q * c, zs_ + d, e), P(a + q * c, zs_ + d, e)]], mm)
        if ster: luk(b, -ster, ster, [(rr + 1, o0), (rr + 5, zs_), (rr + 1, o1)], STEROWNIA, 10); [pudlo_luk(b, e * (ster + 1.3) - 1.5, e * (ster + 1.3) + 1.5, rr, rk + 2, o0, o1, PORCELANA_J, 1, 'z- z+') for e in (-1, 1)]
    else:
        obrecz(b, [(K1, p), (K1 - .012 * R, p + .05 * R), (K0, p + .046 * R), (W, dno)] if not mala else [(K1, p), (W, dno)], [MASZYNA, MOSIADZ, GRAFIT] if not mala else GRAFIT, n); obrecz(b, [(rk, o1), (rk, p + 2), (K1, p)], [PORCELANA_J, PLYTA], n); obrecz(b, [(rk, z1), (rk, o0)], [PORCELANA_J], n)
        for i in range(n):
            a = (360 / n * (i + .5) + 180) % 360 - 180; u = 180 / n; P = lambda q, z: (*okrag(q, rk), z); h = [o0, zs_ - wz * .24, zs_ + wz * .24, o1] if not mala else [o0, o1]; b.kw([[P(a + u, x), P(a - u, x), P(a - u, y), P(a + u, y)] for x, y in zip(h[:-1], h[1:])], [MOSIADZ_C, STEROWNIA if abs(a) < ster else OPASKA_D, MOSIADZ_C] if not mala else OPASKA_D)
    # stożek: granat, wsporniki od pierścienia do trzonu, lampa w co drugim polu
    dz, dr = z1 - z2, rk - r
    if det > 1:
        obrecz(b, [(r, z2), (rk - 10 * k, z1), (rk, z1)], [MASZYNA, MOSIADZ], n); m = T['wsp']
        for i in range(m):
            a = 360 / m * (i + .5); w = 7 * k + 2; q = Bufor(); L = lambda x: [(x, r + 1, z2 - 3), (x, rk - 1, z1 - dz * .07), (x, rk - 1, z1 + 1)]; I = lambda x: [(x, r - 2, z2), (x, rk - 12 * k, z1 - dz * .05), (x, rk - 12 * k, z1 + 1)]
            q.siec(np.stack([I(w), L(w), L(-w), I(-w)], 0), PORCELANA_J); b.wstaw(q, [na_baszcie(a, 0)])
            if i % 2 or not mala: q = Bufor(); y0, za = r + (rk - 10 * k - r) * .40 + 1.2, z2 + dz * .40; y1, zb = r + (rk - 10 * k - r) * .56 + 1.2, z2 + dz * .56; u = 13 * k + 2; q.kw([[(u, y0, za), (-u, y0, za), (-u, y1, zb), (u, y1, zb)]], LAMPA); b.wstaw(q, [na_baszcie(360 / m * i, 0)])
        if T['dzialka']: wyposazenie(b, T)
    else:
        obrecz(b, [(r, z2), (rk, z1)], [MASZYNA], n); m = T['wsp']; F = lambda a, u, h0, h1, d: [(*okrag(a + s_ * u, r + dr * h + d), z2 + dz * h) for s_, h in ((1, h0), (-1, h0), (-1, h1), (1, h1))]
        if not mala: b.kw([F(360 / m * (i + .5), np.degrees((8 * k + 3) / r), 0, 1, 2.5) for i in range(m)], PORCELANA_J); b.kw([F(360 / m * i, np.degrees((13 * k + 3) / r), .38, .56, 2.5) for i in range(0, m, 2)], LAMPA)


def wyposazenie(b, T):
    """Podłoga korony: gniazda działek, włazy, czerpnie, lampy krawędzi, korytka kabli. Wszystko niskie: nad podłogą na 12 m przechodzi wiązka."""
    R, rk, p = T['R'], T['rk'], T['pod']; k = R / 450; Rd, od, katy = T['dzialka']; K1 = T['kol'] * R + 2 * k; zew = rk - 15 * k - 2; sr = (K1 + zew) / 2; szer = zew - K1; wolne = lambda a, z=0: all(abs((a - q + 180) % 360 - 180) > np.degrees(1.2 * Rd / od) + z for q in katy)
    for q in katy:
        c = (*okrag(q, od), 0); b.toczenie(c, [(1.02 * Rd, p + .3), (.02, p + .3)], ZEBRO_C, 12, gladko=False); [b.toczenie(c, prof, m, 14 if k > .8 else 12) for prof, m in (([(1.13 * Rd, p), (1.10 * Rd, p + .10 * Rd)], PORCELANA_J), ([(1.10 * Rd, p + .10 * Rd), (1.02 * Rd, p + .10 * Rd)], MOSIADZ), ([(1.02 * Rd, p + .10 * Rd), (1.01 * Rd, p)], GRAFIT))]
    n = 24 if k > .8 else 14
    for i in range(n):                                                         # spoiny płyt i lampy krawędzi
        a = 360 / n * (i + .5); P = lambda q, r: (*okrag(q, r), p + .5); e = np.degrees(1.2 / sr)
        if wolne(a): b.kw([[P(a - e, zew), P(a - e, K1), P(a + e, K1), P(a + e, zew)]], SPOINA)
        q = Bufor(); w = 3.4 * k + 1.4; h = 5 * k + 4; q.skrzynie([(0, 0, p)], (w, w, h * .5), PORCELANA_J, 'z- z+ x- x+'); q.skrzynie([(0, 0, p + h * .5)], (w, w, h * .5), LAMPA, 'z-'); b.wstaw(q, [na_baszcie(360 / n * i, rk - 21 * k - 3)])
    for i in range(12 if k > .8 else 8):                                       # wyposażenie na zmianę: właz, czerpnia, korytko z zaworem
        a = 15 + 30 * i if k > .8 else 22.5 + 45 * i
        if not wolne(a, 5): continue
        q = Bufor(); w, h = szer * .22, szer * .30
        if i % 3 == 0: q.pudlo(-w, w, -h, h, p, p + 4 * k, MOSIADZ, 'z-'); q.pudlo(-w * .84, w * .84, -h * .84, h * .84, p + 4 * k, p + 8 * k, PORCELANA_J, 'z-'); q.skrzynie([(0, -h * .62, p + 8 * k)], (w * .5, 5 * k, 2.5 * k), GRAFIT, 'z-')
        elif i % 3 == 1:
            q.pudlo(-w * 1.15, w * 1.15, -h, h, p, p + 10 * k, MASZYNA_J, 'z-', 3 * k); j = np.arange(5); q.kw(np.stack([np.stack([0 * j + e * w, h * (-.72 + .36 * j + u * .10), 0 * j + p + 10 * k + .6], 1) for e, u in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 1), GRAFIT)
        else:
            for x in (-w * .5, w * .5): q.prety([(x, -szer * .48, p + 4 * k)], [(x, szer * .46, p + 4 * k)], 7 * k, 7 * k, MOSIADZ)
            q.pudlo(-w * .95, w * .95, -h * .26, h * .26, p, p + 9 * k, PORCELANA_J, 'z-')
        b.wstaw(q, [na_baszcie(a, sr)])
    for a in (180, 0):                                                         # głowica szybu z oświetlonymi drzwiami
        q = Bufor(); w, h = 22 * k + 6, 15 * k + 4; q.pudlo(-w, w, -h, h, p, p + 12 * k + 1, PORCELANA_J, 'z-', 3 * k); q.kw([[(w * .55, h + .4, p + 1), (-w * .55, h + .4, p + 1), (-w * .55, h + .4, p + 9 * k), (w * .55, h + .4, p + 9 * k)]], OKNO_W); b.wstaw(q, [na_baszcie(a, sr + szer * .10)])


def pas(b, T, z, det):
    """Pas ciepłego światła w cofnięciu trzonu: jasna linia, przygaszone pola, szprosy i mosiężne krawędzie."""
    r = T['r']; h = 20 if r > 500 else 15; n = T['n'] if det > 1 else T['lod'][0]
    if det > 1:
        obrecz(b, [(r, z - h - 7), (r + 4, z - h), (r - 5, z - 5.5), (r - 5, z + 5.5), (r + 4, z + h), (r, z + h + 7)], [MOSIADZ, PAS_CIEPLY, PAS_SWIATLA, PAS_CIEPLY, MOSIADZ], n)
        for i in range(0, T['n'], 2): a = 360 / T['n'] * i; s = np.degrees(2.2 / r); P = lambda q, zz: (*okrag(q, r + 1), zz); b.kw([[P(a + s, z - h), P(a - s, z - h), P(a - s, z + h), P(a + s, z + h)]], MOSIADZ_C)
    else: obrecz(b, [(r + 1, z - h - 7), (r + 1, z + h + 7)], PAS_SWIATLA, n)


def loggia(b, T, z0, z1, gl):
    """Galeria obsługi w cofnięciu trzonu: podłoga, oświetlony sufit, drzwi, słupy i balustrada. Daje skalę: piętro ma kilkanaście metrów."""
    r = T['r']; n = T['n']; obrecz(b, [(r, z0), (r - gl, z0), (r - gl, z1), (r - (gl * .45 if r > 500 else 0), z1)], [PLYTA_S, TECH_C, LAMPA_S], n); m = n // 2
    if r > 500: obrecz(b, [(r - gl * .45, z1), (r, z1)], PORCELANA_J, n); obrecz(b, [(r - 1, z0), (r - 1, z0 + (z1 - z0) * .22)], MOSIADZ_C, n)
    for i in range(m):
        if abs((360 / m * (i + .5) + 180) % 360 - 180) > 125: continue          # tył trzonu stoi przy kadłubie
        a = 360 / m * (i + .5); s = np.degrees(4.6 / r); pudlo_luk(b, a - s, a + s, r - gl * .5, r + .5, z0, z1, PORCELANA_J, 1, 'z- z+')
        a = 360 / m * i; s = np.degrees(6.5 / r); P = lambda q, zz: (*okrag(q, r - gl + .8), zz); b.kw([[P(a + s, z0), P(a - s, z0), P(a - s, z0 + (z1 - z0) * .62), P(a + s, z0 + (z1 - z0) * .62)]], OKNO_W)


def polowa(b, T, det):
    """Górna połowa wieży: od płaszczyzny odbicia po koronę."""
    r, zs, z2 = T['r'], T['zs'], T['zk'][1]; korona(b, T, det); mal = not T['oprawa']
    if mal:                                                                    # molo: krótki trzon, jedna linia światła w połowie
        if det > 1: obrecz(b, [(r, z2 - 10), (r + 4, z2 - 3), (r, z2)], MOSIADZ, T['n']); zlobki(b, T, zs + 26, z2 - 10, 6); obrecz(b, [(r - 4, zs), (r - 4, zs + 13), (r + 4, zs + 13), (r, zs + 26)], [PAS_SWIATLA, MOSIADZ, MOSIADZ], T['n'])
        else: obrecz(b, [(r, zs + 13), (r, z2)], TRZON_D, 14); obrecz(b, [(r + 1, zs), (r + 1, zs + 13)], PAS_SWIATLA, 14)
        return
    zp, a = zs + T['pas'], T['a']; hp = (20 if r > 500 else 15) + 7; pas(b, T, zp, det); n = T['n']; d = 360 / n; do = d * T['oprawa']
    if det > 1:
        H = 34 if r > 500 else 26; g0 = z2 - 14; g1 = g0 - H - 10; gl = 15 if r > 500 else 9; obrecz(b, [(r, g0), (r + 4, g0 + 3), (r, z2)], [MOSIADZ, MOSIADZ], n); loggia(b, T, g0 - H, g0, 30 if r > 500 else 20); obrecz(b, [(r, g1), (r + 4, g0 - H), (r, g0 - H)], [MOSIADZ, PORCELANA_J], n)
        zlobki(b, T, zp + hp, g1, gl); zlobki(b, T, zs + 26, zp - hp, gl); zlobki(b, T, zs + a + 1, zp - hp, gl, oprawa=True)
        for z0, z1 in ((zp + hp, g1), (zs + 26, zp - hp)): szyb(b, T, z0, z1, det)
        for prof, m in (([(r - 6, zs), (r - 6, zs + 7)], PAS_SWIATLA), ([(r - 6, zs + 7), (r + 3, zs + 7), (r, zs + 26)], MOSIADZ)): luk(b, do, 360 - do, prof, m, n - round(2 * T['oprawa']))      # środkowa opaska między bokami oprawy
        for al, z in ((60, .30), (-67.5, .62), (82.5, .70), (15, .55)) if r > 500 else ((60, .30), (-60, .62)): w = r * d * G * .60; b.wstaw(wlaz(w * .62, w * .86, 4, zawias=False), [na_baszcie(al + d / 2, r - 1, zp + hp + (g1 - zp - hp) * z)])
    else:
        for z0, z1, op in ((zp + hp, z2, None), (zs, zp - hp, None), (zs + a + 1, zp - hp, True)):
            for a_, dd in podzialki(T, z0, z1, True, op):
                g = d * .19; P = lambda q, z: (*okrag(q, r), z); F = lambda p, q: [P(q, z0), P(p, z0), P(p, z1), P(q, z1)]; b.kw([F(a_ - dd / 2, a_ - g), F(a_ - g, a_ + g), F(a_ + g, a_ + dd / 2)] if dd == d else [F(a_ - dd / 2, a_ + dd / 2)], [PORCELANA, ZLOBEK_D, PORCELANA] if dd == d else PORCELANA_S)
        for z0, z1 in ((zp + hp, z2), (zs, zp - hp)): szyb(b, T, z0, z1, 1)


def wspornik(b, det):
    """Wielka wieża: stopa, która domyka szczelinę między trzonem a cofającym się dnem kadłuba."""
    for s in ((-1, 1) if det else (0,)):
        x0, x1 = (sorted((s * 120, s * 400))) if s else (-400, 400); q = [(-560, -3480), (-560, -3560), (-860, -3872), (-1240, -3872), (-1240, -3560), (-900, -3300)]
        plyta_yz(b, q, x0, x1, MASZYNA, MASZYNA_J, faza=14 if det > 1 else 0)
        if det > 1: b.prety([((x0 + x1) / 2, -640, -3646)], [((x0 + x1) / 2, -1000, -3886)], 60, 24, MOSIADZ, gora=(1, 0, 0)); b.pudlo(x0 + 60, x1 - 60, -1180, -900, -3886, -3868, MOSIADZ, 'z+', 6); listwa(b, x0 + 80, x1 - 80, -1040, -3887, 14, LAMPA, 'y-')
    if det > 1: plyta_yz(b, [(-600, -3500), (-600, -3600), (-860, -3820), (-1200, -3820), (-1200, -3560)], -120, 120, TECH_C)


def siodlo(b, det):
    """Wieża na molu: obejma, która chwyta róg mola od tyłu, z galerią obsługi i dwoma zastrzałami."""
    n = 12 if det > 1 else 8 if det else 3; a0, a1 = 62, 298; z0, z1 = -962, -838
    luk(b, a0, a1, [(206, z0 + 8), (292, z0), (330, z0 + 40), (330, z1 - 10), (322, z1), (206, z1)] if det else [(206, z0 + 20), (330, z0 + 20), (330, z1), (206, z1)], [MASZYNA, MASZYNA, PORCELANA_J, MOSIADZ, PLYTA_S] if det else [MASZYNA, PORCELANA_J, PLYTA_S], n, konce=bool(det))
    if det < 2: return
    luk(b, a0, a1, [(331, -914), (331, -900)], MOSIADZ, n); luk(b, a0, a1, [(325, z1), (325, z1 + 7)], MOSIADZ_C, n); luk(b, a0, a1, [(324, z1 + 7), (324, z1)], MOSIADZ_C, n)
    for i in range(8): q = Bufor(); listwa(q, -8, 8, 1, 0, 7, LAMPA); b.wstaw(q, [na_baszcie(a0 + (a1 - a0) * (i + .5) / 8, 330 * np.cos((a1 - a0) / 24 * G) + (.6 if i else .6), -872)])
    for a in (112, 180, 248): q = Bufor(); plyta_yz(q, [(200, -1120), (212, -1120), (322, -958), (322, -940), (200, -940)], -13, 13, PORCELANA_J); b.wstaw(q, [na_baszcie(a, 0)])


def daleka(b, T):
    """Poziom daleki: sylwetka, pas światła i opaska okien. Tył trzonu stoi w kadłubie, więc go nie ma."""
    r, rk, p, (z1, z2), zs = T['r'], T['rk'], T['pod'], T['zk'], T['zs']; mal = not T['oprawa']; n = T['lod'][1]; f = PI / n; q = np.sqrt(2 * f / np.sin(2 * f)); r, rk = r * q, rk * q      # wielokąt o polu koła: środki ścian nie wchodzą w walec, z którego gra liczy cień
    if mal: obrecz(b, [(r, zs), (r, z2), (rk, p)], [TRZON_D, KORONA_T], n, faza=f)
    else:
        H = p - z1; o0, o1 = p - H * .62, p - H * .34; obrecz(b, [(r, z2), (rk, z1), (rk, o0), (rk, o1), (rk, p)] if r > 500 else [(r, z2), (rk, z1), (rk, p)], [MASZYNA, PORCELANA_J, OPASKA_D, PORCELANA_J] if r > 500 else [MASZYNA, KORONA_T], n, faza=f)
        k = 128; m = round(n * k / 180); zp = zs + T['pas']; luk(b, -k, k, [(r, zs), (r, z2)], TRZON_D, m, gladko=True); luk(b, -k, k, [(r + 4, zp - 14), (r + 4, zp + 14)], PAS_SWIATLA, m)
    a = f + np.arange(n) * 2 * PI / n; b.wielokat(np.column_stack([rk * np.cos(a), rk * np.sin(a), np.full(n, p)]), PLYTA)


def baszta(rodzaj, det):
    b = Bufor(); T = RODZAJE[rodzaj]
    if det == 0: daleka(b, T)
    else: polowa(b, T, det)
    odbij_z(b, T['zs'])
    if T['sciana'] and det: oprawa(b, T, det)
    elif T['sciana']: R, od = T['sciana']; a = T['a']; y = od - .165 * R; b.pudlo(-a * .78, a * .78, T['r'] * .8, y, T['zs'] - a * .78, T['zs'] + a * .78, PORCELANA_J, 'g- z-')
    if rodzaj == 'rog': wspornik(b, det)
    if rodzaj == 'molo': siodlo(b, det)
    return b


def konsola(rodzaj, det):
    """Wsporniki do kadłuba. `mur`: oś 1330 m od krawędzi pokładu, u góry pomost z koroną; `port`: 2200…2750 m, pod licem portu; `c03`: wielka wieża, 2750 m."""
    b = Bufor(); mur = rodzaj == 'mur'; r = 700 if rodzaj == 'c03' else 380; k = 1.45 if rodzaj == 'c03' else 1.0
    # dolna para belek: od trzonu ukosem pod kadłub
    if mur: q = [(-r + 60, -3330), (-r + 60, -3560), (-r - 330, -3842), (-1720, -3842), (-1720, -3640), (-1150, -3420)]
    elif rodzaj == 'port': q = [(-r + 60, -3400), (-r + 60, -3600), (-r - 260, -3850), (-2720, -3850), (-2720, -3560), (-2200, -3440)]
    else: q = [(-r + 60, -3170), (-r + 60, -3520), (-r - 330, -3846), (-2860, -3846), (-2860, -3520), (-2300, -3250)]
    y1 = q[3][0]; s0, s1 = 92 * k, 218 * k
    for s in ((-1, 1) if det else (0,)):
        x0, x1 = sorted((s * s0, s * s1)) if s else (-s1, s1); plyta_yz(b, q, x0, x1, MASZYNA_J if det else MASZYNA_D, MASZYNA if det else MASZYNA_D, faza=12 if det > 1 else 0)
        if det > 1:
            xm = (x0 + x1) / 2; y0 = q[2][0]; b.pudlo(xm - 26 * k, xm + 26 * k, y1 + 40, y0 - 30, q[2][1] - 11, q[2][1] + 4, MASZYNA, 'z+', 4); listwa(b, xm - 7, xm + 7, (y0 + y1) / 2, q[2][1] - 11.6, abs(y1 - y0) - 160, LAMPA, 'y-'); b.prety([(xm, -r - 10, q[1][1] - 26)], [(xm, y0 + 14, q[2][1] - 6)], 34 * k, 16, MOSIADZ, gora=(1, 0, 0))
    if det > 1:                                                                # wzdłuż belek: obejmy, lampy na bokach i włazy, żeby z dołu było widać, jak są duże
        zz, y0 = q[2][1], q[2][0]; n = 2 if mur else 4; gz = lambda y: np.interp(-y, [-p_[0] for p_ in (q[0], q[5], q[4])], [p_[1] for p_ in (q[0], q[5], q[4])])
        for s in (-1, 1):
            x0, x1 = sorted((s * s0, s * s1)); yy = y0 + (y1 - y0) * (np.arange(n) + .5) / n * .80
            for y in yy: h = gz(y); b.pudlo(x0 - 8, x1 + 8, y - 17, y + 17, zz - 8, h + 8, MASZYNA_J if s > 0 else MASZYNA_J, '', 0); b.pudlo(x0 - 11, x1 + 11, y - 5, y + 5, zz - 11, zz + 30, MOSIADZ, 'z+')
            xs = s * (s1 + 1.5)
            for i in range(n):
                y = y0 + (y1 - y0) * (i + 1) / n * .80; h = (zz + gz(y)) / 2; F = lambda dy, dz, d=0: [(xs + s * d, y - dy, h - dz), (xs + s * d, y + dy, h - dz), (xs + s * d, y + dy, h + dz), (xs + s * d, y - dy, h + dz)][::1 if s > 0 else -1]; b.kw([F(46, 13, .6)], MOSIADZ); b.kw([F(38, 6, 1.4)], LAMPA)
    if det:
        zz = q[2][1]; y0 = q[2][0]; m = 3 if det > 1 else 1
        for i in range(m):                                                     # przewiązki między belkami i rury
            y = y0 + (y1 - y0) * (i + .5) / m * .72; b.pudlo(-s0, s0, y - 34, y + 34, zz + 60, zz + 170, MASZYNA_J, 'x- x+')
        if det > 1:
            for x in (-34, 34): b.rura([(x, -r + 40, zz + 250), (x, y0 - 40, zz + 60), (x, y1 + 30, zz + 40)], 20, MOSIADZ, 6)
    if mur:                                                                    # pomost z pokładu do korony: tędy idą załoga i kable
        w = 62; zt = -842; plyta_yz(b, [(-420, zt - 66), (-420, zt), (-1336, zt), (-1336, zt - 14), (-1120, zt - 90)], -w, w, PORCELANA_J if det else PORCELANA_S, PORCELANA_S, faza=5 if det > 1 else 0)
        if det > 1:
            for s in (-1, 1): b.skrzynie([(s * (w - 4), -878, zt)], (3, 912, 6), MOSIADZ_C, 'z-'); y = np.linspace(-1300, -450, 9); b.skrzynie(np.column_stack([0 * y + s * (w - 9), y, 0 * y + zt]), (4, 4, 10), PORCELANA_J, 'z- z+'); b.skrzynie(np.column_stack([0 * y + s * (w - 9), y, 0 * y + zt + 10]), (4.6, 4.6, 3), LAMPA, 'z-')
            b.pudlo(-30, 30, -452, -404, zt, zt + 44, PORCELANA_J, 'z- g+', 5); b.kw([[(-16, -453, zt + 2), (16, -453, zt + 2), (16, -453, zt + 32), (-16, -453, zt + 32)]], OKNO_W); y = np.linspace(-1080, -620, 4); b.skrzynie(np.column_stack([0 * y, y, 0 * y + zt - 150]), (70, 40, 90), MASZYNA_J)
    return b


if __name__ == '__main__':
    for r in RODZAJE: print(r, [baszta(r, d).trojkaty() for d in (2, 1, 0)])
    for r in ('mur', 'port', 'c03'): print('konsola', r, [konsola(r, d).trojkaty() for d in (2, 1, 0)])
