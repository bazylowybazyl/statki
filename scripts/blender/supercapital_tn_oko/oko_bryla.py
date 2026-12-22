"""Sama bryła (szare masy) do oceny kształtu, zanim powstanie poszycie."""
import math

import numpy as np
from mathutils import Matrix

import warsztat as W
from naped import beczka
from oko_linie import B, E, EL, I, KACIK_D, KACIK_R, OS, R_TECZ, SILNIKI, Z_POKLAD, dno, krawedz_rufy, powieka
from powierzchnie import Krzywa, Pow, emituj_np, listwa, pas, plyta, podklad
from powierzchnie import _siatka


def plachta(S, u0, u1, v0=0.0, v1=1.0, mat='kosc', nu=120, nv=24, h=0.0):
    """Płachta z krawędziami u zależnymi od v (funkcje albo liczby)."""
    f0 = u0 if callable(u0) else (lambda v: np.full(np.shape(v), float(u0)))
    f1 = u1 if callable(u1) else (lambda v: np.full(np.shape(v), float(u1)))
    s, v = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(v0, v1, nv + 1), indexing='ij')
    u = f0(v) + (f1(v) - f0(v)) * s
    P, N, _, _ = S.ramka(u, v)
    emituj_np(P + N * h, _siatka(nu + 1, nv + 1, S.znak), mat)


def zbuduj():
    def burta():
        W.nowa('Kadłub', 'Powieka')
        plachta(powieka, krawedz_rufy, KACIK_R)
        plachta(powieka, KACIK_R, KACIK_D)
        plachta(powieka, KACIK_D, 897)
        W.nowa('Kadłub', 'Spód')
        plachta(dno, lambda v: krawedz_rufy(1 - v), 897, mat='pas')
        W.nowa('Kadłub', 'Ostrze')
        x = np.linspace(-590, 897, 160)
        S = pas(E, EL, 0, 1, (-590, 897))
        podklad(S, 'okno_c', -1, 160, 1)
        listwa(E(x) + (0, .5, .6), 5, 3, 'zloto', (0, 0, 1))
        W.nowa('Kadłub', 'Ściana oka')
        x = np.linspace(KACIK_R + .5, KACIK_D - .5, 120)
        g = Krzywa(I(x), x)
        d = Krzywa(I(x) * (1, 1, 0) + (0, 4, Z_POKLAD), x)
        podklad(pas(g, d, 0, -1, (x[0], x[-1])), 'grafit_j', 0, 120, 4)
        listwa(g(x) + (0, 2, .5), 4, 3, 'swiatlo', (0, 0, 1))
        for (o, r, L) in SILNIKI[1:]:
            W.nowa('Napęd', f'Dysza {o[1]}', (o[0] - L, o[1], o[2]))
            beczka(o, r, L)
        for x, dy in ((390, 0), (-330, 0)):
            W.nowa('Broń', f'Wieża {x}')
            import uzbrojenie as U
            v = .40
            M = U.gniazdo(powieka, x, v, .7, 10)
            with W.uklad(M):
                U.skala(1.26, U.wieza_glowna)
    W.obie(burta)
    with W.srodek():
        W.nowa('Kadłub', 'Pokład')
        x = np.linspace(KACIK_R, KACIK_D, 80)
        g = I(x) * (1, 1, 0) + (0, 4, Z_POKLAD)
        L, P = Krzywa(g * (1, -1, 1), x), Krzywa(g, x)
        podklad(pas(L, P, 0, 1, (x[0], x[-1])), 'popiel_c', 0, 80, 12)
        # tęczówka: pierścień plazmy, cewki, obręcz
        W.nowa('Systemy', 'Tęczówka')
        R, r, z0, n = 138.0, 40.0, 6.0, 20
        a, b = np.meshgrid(np.linspace(0, math.tau, 121), np.linspace(0, math.tau, 25), indexing='ij')
        for q, m in ((.74, 'rdzen'),):
            V = np.stack([(R + r * q * np.cos(b)) * np.cos(a), (R + r * q * np.cos(b)) * np.sin(a), z0 + r * q * np.sin(b)], -1)
            emituj_np(V, _siatka(121, 25, 1), m)
        for i in range(n):
            t = math.tau * (i + .5) / n
            c, s = math.cos(t), math.sin(t)
            q = np.linspace(0, math.tau, 33)
            P = np.stack([(R + (r + 3) * np.cos(q)) * c, (R + (r + 3) * np.cos(q)) * s, z0 + (r + 3) * np.sin(q)], 1)
            G = np.stack([np.cos(q) * c, np.cos(q) * s, np.sin(q)], 1)
            listwa(P, 13, 9, 'grafit_j', G)
        W.obrot((0, 0, 20), (0, 0, 1), [(0, 192), (14, 194), (14, 209), (0, 211)], 'popiel', 96, zamknij=False)
        W.obrot((0, 0, 33), (0, 0, 1), [(0, 191), (3, 191), (3, 195)], 'zloto', 96, zamknij=False)
        # źrenica: granatowa kopuła i wieża dowodzenia
        W.nowa('Nadbudówka', 'Źrenica')
        W.obrot((0, 0, Z_POKLAD), (0, 0, 1), [(0, 84), (72, 84), (80, 80), (88, 66), (94, 44), (97, 20), (98, 0)], 'pas', 72)
        for (x0, x1, b0, z, h) in ((-62, 58, 34, 60, 34), (-56, 40, 27, 92, 32), (-50, 20, 19, 122, 28)):
            s = np.linspace(0, 1, 40)
            t = np.linspace(0, math.tau, 40, endpoint=False)
            from nadbudowka import KROPLA
            p = [(x0 + (x1 - x0) * q, float(b0 * KROPLA(q))) for q in np.linspace(.02, .98, 18)]
            obr = p + [(x, -y) for x, y in p[::-1]]
            W.gran(obr, z, z + h, 'kosc', 2, None)
        W.nowa('Napęd', 'Dysza osiowa', (SILNIKI[0][0][0] - SILNIKI[0][2], 0, 0))
        beczka(*SILNIKI[0])
