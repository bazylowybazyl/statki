# CZOŁO HALI (120 m, bok 4050…5350, do z −100): brama stacji. Lico patrzy w +x, za nim (−x) zaczyna się hala. Trzy łuki jeden w drugim: turkusowy
# pierścień prowadzący statki do hali, granatowe pole z mosiężnymi strunami i wysunięty porcelanowy okap, który stoi na dwóch pylonach. W kalenicy iglica z lampą.
import numpy as np
import stacja_hala as SH
from klocki import *
from siatka import _norm

G = SH.G


def os_(a, h, zs, wyk, n, z_noga):
    p, q = SH.luk(SH.podzial(n, a, h, zs, wyk), a, h, zs, wyk)
    return np.r_[[[G - a, z_noga]], p, [[G + a, z_noga]]], np.r_[[[-1, 0]], q, [[1, 0]]]


def czolo(detal=2, odmiana=0):
    if detal == 0:
        import daleko; return daleko.hala_czolo()
    b = Bufor(); n = 32 if detal > 1 else 16; V = A(1, 0, 0); gl = 'wzdluz'
    # 1. pierścień wewnętrzny: gruby łuk w linii żeber hali, na licu szeroki turkusowy pas
    p, q = os_(SH.A_ - 6, SH.H_ - 6, SH.ZS, SH.WYK, n, Z0 + 40); C, U = SH.w3(0, p), SH.n3(q)
    powloka(b, C, U, V, [(-34, -34), (-34, 30), (14, 30), (14, 17), (17, 17), (17, -9), (22, -9), (22, -34), (16, -40), (-28, -40)], [KAMIEN_J, KAMIEN_C, MOSIADZ, KAMIEN_J, TURKUS_L, KAMIEN_J, KAMIEN_J, MOSIADZ, KAMIEN_J, MOSIADZ], gl)
    if detal > 1: powloka(b, C, U, V, [(-6, -40.2), (6, -40.2), (6, -41.5), (-6, -41.5)], LAMPA, gl)
    # 2. pole między łukami: granatowa emalia, na niej promienie ze struny (mosiężne żebra), co drugi z lampą
    a1, h1, zs1 = 596.0, 474.0, -640.0; p1, q1 = os_(a1, h1, zs1, 2.1, n, Z0 + 40); w, z = p + q * 28, p1 - q1 * 23
    plaszcz(b, np.stack([SH.w3(-6, w), SH.w3(2, z)], 1), GRANAT, A(-200, G, -500), False); plaszcz(b, np.stack([SH.w3(-24, w), SH.w3(-24, z)], 1), KAMIEN_C, A(200, G, -500), False)
    m = 44 if detal > 1 else 22; k = np.linspace(.03, .97, m); s = np.linspace(0, 1, len(p)); f = lambda X, u: np.column_stack([np.interp(u, s, X[:, i]) for i in (0, 1)]); e0, e1 = f(w, k), f(z, k)
    co = np.arange(m) % 2 == 0; b.prety(SH.w3(3, e0), SH.w3(9, e1), 4.2, 7, MOSIADZ, gora=(1, 0, 0))
    if detal > 1: b.prety(SH.w3(4.2, e0 + (e1 - e0) * .12)[co] + A(4, 0, 0), SH.w3(9, e0 + (e1 - e0) * .86)[co] + A(3, 0, 0), 1.6, 1.2, KLOSZ, gora=(1, 0, 0))
    if detal:                                                                  # plecy czoła, widoczne nad szklanym dachem hali: te same promienie i listwa, która je oświetla
        k3 = np.linspace(.05, .95, 24 if detal > 1 else 12); e0, e1 = f(w, k3), f(z, k3); b.prety(SH.w3(-25.4, e0), SH.w3(-25.4, e1), 6, 3.4, KAMIEN_J, gora=(1, 0, 0)); b.prety(SH.w3(-27.4, e0), SH.w3(-27.4, e1), 1.8, 1.2, MOSIADZ, gora=(1, 0, 0)) if detal > 1 else None
        q0 = SH.w3(-33.5, p + q * 31.2); q1 = SH.w3(-27, p + q * 31.2); plaszcz(b, np.stack([q0, q1], 1)[1:-1], LAMPA, SH.w3(-30, p - q * 60)[1:-1], False)
    # 3. okap: łuk o trójkątnym przekroju, wychylony do przodu, przy stopach szerszy
    p, q = os_(a1, h1, zs1, 2.1, n, Z0 + 86); t = np.clip((p[:, 1] - Z0) / (zs1 + h1 - Z0), 0, 1)[:, None]; C, U = SH.w3(0, p), SH.n3(q); o = np.ones_like(t); sz = 30 - 4 * t; x1 = 40 + 18 * t ** 1.5
    fs = lambda *a: np.stack([np.hstack([v * o, u * o]) for v, u in a], 1)
    if detal > 1: powloka(b, C, U, V, fs((-24, -sz), (-24, sz * .74), (-19, sz * .92), (-6, sz), (2, sz), (2, sz - 4), (16, sz - 5), (16, sz * .96), (x1 * .64, sz * .86), (x1 - 3, sz * .30), (x1, sz * .16), (x1, -sz * .10), (x1 - 4, -sz * .24), (x1 * .5, -sz * .8), (4, -sz)),
                          [KAMIEN_J, MOSIADZ, KAMIEN_J, KAMIEN_J, MOSIADZ, GRANAT, MOSIADZ, KAMIEN_J, KAMIEN_J, MOSIADZ, TURKUS_L, MOSIADZ, KAMIEN_J, KAMIEN_J, KAMIEN_J], gl)
    else: powloka(b, C, U, V, fs((-24, -sz), (-24, sz * .8), (2, sz), (16, sz * .97), (x1 * .64, sz * .86), (x1 - 3, sz * .30), (x1, sz * .16), (x1, -sz * .10), (x1 * .5, -sz * .8), (4, -sz)), [KAMIEN_J, KAMIEN_J, GRANAT, KAMIEN_J, KAMIEN_J, MOSIADZ, TURKUS_L, KAMIEN_J, KAMIEN_J, KAMIEN_J], gl)
    # linia światła w grzbiecie: z kanału widać czoło także od góry i od tyłu
    P = np.stack([(C + V * v + U * (sz - (3.6 if detal > 1 else -1.2)))[1:-1] for v in (7, 11)], 1); plaszcz(b, P, TURKUS_L, C[1:-1] - U[1:-1] * 40, False)
    if detal > 1: powloka(b, C, U, V, fs((x1 * .62, -sz * .74), (x1 * .80, -sz * .54), (x1 * .80 - 1, -sz * .54 - 2), (x1 * .62 - 1, -sz * .74 - 2)), LAMPA, gl)      # listwa oświetlająca pole
    if detal > 1:
        # spoiny okapu: mosiężne opaski co ósmą część łuku; kasetony podniebienia; rozety w polu między strunami
        for i in range(3, n, 2):
            sek = fs((-24, sz * .74), (-19, sz * .92), (-6, sz), (1, sz), (17, sz * .96), (x1 * .64, sz * .86), (x1 - 3, sz * .30))[i] * A(1.0, 1.02); q_ = C[i] + sek[:, :1] * V + sek[:, 1:] * U[i] + U[i] * .7; g_ = _norm(q_ - C[i]); b.lamana(q_[:4], 3.4, 1.8, MOSIADZ, gora=g_[:4]); b.lamana(q_[4:], 3.4, 1.8, MOSIADZ, gora=g_[4:])
        P_, N_ = os_(SH.A_ - 6, SH.H_ - 6, SH.ZS, SH.WYK, 40, Z0 + 40); u0, u1 = SH.w3(-26, P_ - N_ * 41), SH.w3(14, P_ - N_ * 41); b.prety(u0[1:-1], u1[1:-1], 5, 3, MOSIADZ_C, gora=SH.n3(N_)[1:-1])
        k2 = np.linspace(.09, .91, 11); r0, r1 = f(w, k2), f(z, k2); m2 = r0 + (r1 - r0) * .5
        for (g, zz) in m2: b.toczenie((8, g, zz), [(12, 0), (12, 3), (8.5, 4.5), (8.5, 3.6)], [KAMIEN_J, MOSIADZ, MOSIADZ], 8, 'x', gladko=False); b.toczenie((11.6, g, zz), [(8, 0), (0, 2)], KLOSZ, 8, 'x')
    # stopy pierścienia: mosiężne buty na cokole
    for sg in (-1, 1):
        g = G + sg * (SH.A_ - 6); r = lambda x0, x1, d: [(x0, g - d), (x1, g - d), (x1, g + d), (x0, g + d)]; b.slup([(r(-46, 36, 52), Z0), (r(-46, 36, 52), Z0 + 12), (r(-43, 33, 47), Z0 + 17)], [KAMIEN, KAMIEN_J], dol=False); b.slup([(r(-41, 30, 45), Z0 + 17), (r(-39, 28, 42), Z0 + 40), (r(-36, 25, 38), Z0 + 48)], [MOSIADZ, MOSIADZ_C], dol=False)
        if detal > 1: b.pudlo(29, 34, g - 34, g + 34, Z0 + 17, Z0 + 21, LAMPA, 'x- z-')
    # pylony: cokół, mosiężny but, wejście na perony od zewnątrz
    for sg in (-1, 1):
        g = G + sg * a1; r = lambda dx0, dx1, d0, d1: [(dx0, g - d0), (dx1, g - d0), (dx1, g + d1), (dx0, g + d1)]; d = (54, 54) if sg < 0 else (54, 54)
        b.slup([(r(-40, 60, *d), Z0), (r(-40, 60, *d), Z0 + 16), (r(-36, 55, 49, 49), Z0 + 22)], [KAMIEN, KAMIEN_J], dol=False); b.slup([(r(-32, 50, 44, 44), Z0 + 22), (r(-30, 47, 41, 41), Z0 + 60), (r(-27, 42, 35, 35), Z0 + 74), (r(-25, 41, 32, 32), Z0 + 92)], [MOSIADZ, MOSIADZ_C, MOSIADZ], dol=False)
        if detal > 1:
            for u in (-34, -17, 17, 34): b.pudlo(47, 50.5, g + u - 3, g + u + 3, Z0 + 28, Z0 + 58, MOSIADZ_C, 'x- z-')
            for u in (-30, 0, 30):
                for sx in (-1, 1): b.pudlo(u - 3, u + 3, *sorted((g + sx * 40, g + sx * 45)), Z0 + 26, Z0 + 58, MOSIADZ_C, 'z-')
            for u in (-26, 0, 26): b.pudlo(50, 57, g + u - 8, g + u + 8, Z0 + 22, Z0 + 28, LAMPA, 'z-')
            b.pudlo(47, 49.6, g - 15, g + 15, Z0 + 26, Z0 + 56, GRANAT, 'x- z-'); b.kw([[(49.8, g - 11, Z0 + 27), (49.8, g + 11, Z0 + 27), (49.8, g + 11, Z0 + 50), (49.8, g - 11, Z0 + 50)]], CIEPLE)
        a_, c_ = sorted((G + sg * (SH.A_ + 26), g - sg * 40)); b.pudlo(-26, 16, a_, c_, Z0, Z0 + 150, KAMIEN_J, 'z-', 4); b.pudlo(16, 17.5, a_ + 6, c_ - 6, Z0 + 8, Z0 + 118, GRANAT, 'x- z-'); b.kw([[(17.8, a_ + 10, Z0 + 10), (17.8, c_ - 10, Z0 + 10), (17.8, c_ - 10, Z0 + 104), (17.8, a_ + 10, Z0 + 104)]], witryna(18, 23.5, (Z0 + 10) % 23.5))
        b.pudlo(16, 30, a_ + 2, c_ - 2, Z0 + 118, Z0 + 124, KAMIEN_J); b.pudlo(29.8, 31, a_ + 2, c_ - 2, Z0 + 119, Z0 + 122, LAMPA)
    # czoło peronów: ściana z oknem poczekalni i schodami ruchomymi za szkłem, na niej balustrada; domyka koniec hali
    q = Bufor(); w0, w1 = SH.TA + 4, G - SH.KR + 3; c = (w0 + w1) / 2; hw = (w1 - w0) / 2; zp = SH.PERON
    q.sciana_z_lukami(-hw, hw, Z0, zp, 0, 22, [(0, 74, Z0 + 118, 74)], KAMIEN_J, KAMIEN_C, n=16 if detal > 1 else 8); t = np.linspace(0, PI, 17 if detal > 1 else 9); q.wielokat(np.r_[[(74, 21, Z0)], np.column_stack([74 * np.cos(t), 0 * t + 21, Z0 + 118 + 74 * np.sin(t)]), [(-74, 21, Z0)]], CIEPLE)
    if detal > 1:
        q.archiwolta(0, 74, Z0 + 118, 74, 0, MOSIADZ, 6, 4, 16, Z0); q.archiwolta(0, 80, Z0 + 118, 80, 0, KAMIEN_J, 9, 8, 16, Z0); q.witraz(0, 74, Z0 + 118, 74, Z0, 19, SZYBA_P, MOSIADZ, 5, (Z0 + 40, Z0 + 80), 2.6, 3, 7, (.55,), 16, False)
        for u in (-44, 0, 44): q.lamana([(u + 40, 16, Z0 + 2.2), (u + 24, 16, Z0 + 2.2), (u - 26, 16, Z0 + 44), (u - 34, 16, Z0 + 44)], 9, 3.4, KAMIEN_J); q.lamana([(u + 36, 12.4, Z0 + 7), (u + 24, 12.4, Z0 + 7), (u - 26, 12.4, Z0 + 50)], 1.0, 1.4, KLOSZ)      # trzy biegi schodów ruchomych, wszystkie w tę samą stronę
        q.pudlo(-73, 73, 12, 20.6, Z0 + 42, Z0 + 47, KAMIEN_J); q.pudlo(-73, 73, 11.2, 12, Z0 + 43, Z0 + 45, LAMPA, 'g+')      # antresola
        for u in (-104, 104): q.pudlo(u - 5, u + 5, -7, 0, Z0 + 70, Z0 + 128, MOSIADZ, 'g+', 2); q.pudlo(u - 3, u + 3, -9, -6.5, Z0 + 76, Z0 + 122, LAMPA, 'g+')
    q.pudlo(-hw, hw, -10, 26, zp - 12, zp - 2, KAMIEN_J); q.pudlo(-hw, hw, -11.4, -10, zp - 9.5, zp - 4.5, TURKUS_L, 'g+'); q.pudlo(-hw, hw, -8, -5, zp - 2, zp + 9, SZKLO_M, 'z-'); q.pudlo(-hw, hw, -9, -4, zp + 9, zp + 11, MOSIADZ)
    b.wstaw(q, [(24, c, 0, PI / 2), (24, 2 * G - c, 0, PI / 2)])
    for s in (-1, 1): F = [(-2, G - s * SH.KR + s * 3, Z0), (24, G - s * SH.KR + s * 3, Z0), (24, G - s * SH.KR + s * 3, zp), (-2, G - s * SH.KR + s * 3, zp)]; b.kw([F[::-s]], KAMIEN_J)      # bok ściany od strony toru
    # godło: dwa mosiężne sierpy chwytaka „Struna” obejmują turkusową kulę nad kalenicą okapu
    z = zs1 + h1; gz = z + 24; b.slup([(np.array([(-20, G - 26), (60, G - 20), (60, G + 20), (-20, G + 26)]), z + 8), (np.array([(-12, G - 16), (54, G - 12), (54, G + 12), (-12, G + 16)]), z + 30)], KAMIEN_J, dol=False)
    m = 12 if detal > 1 else 5; t = np.linspace(-.40 * PI, .42 * PI, m)
    for s in (-1, 1):
        C = np.column_stack([0 * t + 24, G + s * (4 + 27 * np.cos(t)), gz + 12 + 27 * np.sin(t)]); w_ = (.8 + 4.2 * np.cos(t) ** .8)[:, None]; o_ = np.ones_like(w_); powloka(b, C, np.column_stack([0 * t, s * np.cos(t), np.sin(t)]), V, np.stack([np.hstack([v * w_ * 1.5, u * w_ * .8]) for v, u in ((-1, -1), (-1, 1), (1, 1), (1, -1))], 1), [MOSIADZ, KAMIEN_J, MOSIADZ, MOSIADZ_C], 'wzdluz', czapki=True)
    r = 13.0; f_ = np.linspace(-PI / 2, PI / 2, 7 if detal > 1 else 4); b.toczenie((24, G, gz + 15), np.column_stack([np.maximum(r * np.cos(f_), .01), r * np.sin(f_)]), TURKUS_L, 12 if detal > 1 else 6)
    return b
