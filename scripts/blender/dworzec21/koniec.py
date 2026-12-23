# KONIEC DWORCA: za ostatnią wieżą (jej przejazdy to wloty tuneli) kondygnacje zawijają się ćwierćkolem i wchodzą w zwykłą ścianę wyrwy.
# Na zawiniętych pokładach są tarasy widokowe z ogrodem zamiast torów. Moduł leży od x = 0 (wieża) w stronę +x; drugi koniec to lustro.
import numpy as np
import sciana as S
from siatka import A, PI, Bufor
from barwy import *
from drobne import *
from wymiary import L, PER, W

K = S.K
DL = (930.0, 860.0, 790.0, 740.0)        # jak daleko wzdłuż kanału sięga zawinięcie: poziomy 1–3 i gzyms
TYL = 1552.0                             # za licem kadłuba (1540)
POL = L / 2
RABATY = [(-POL + 26 + i * L / 8, -POL + 92 + i * L / 8) for i in range(8)]


def zegnij(b, od, dl, g0, zostaw=0.0):
    """Zawija wszystko od wpisu `od`: x ∈ [−L/2, L/2] → ćwiartka elipsy od lica g0 do ściany TYL. Głębokość od lica zostaje w metrach."""
    ag = TYL - g0
    for i in range(od, len(b.p)):
        P, N = b.p[i], b.n[i]; t = np.clip((P[..., 0] + POL) / L, 0, 1) * PI / 2; d = P[..., 1] - g0; sx, sg = dl * np.sin(t), -ag * np.cos(t); ro = np.hypot(sx, sg); f = np.maximum(1 - d / ro, .02)
        Q = np.stack([sx * f, TYL + sg * f, P[..., 2]], -1)
        # normalna: baza styczna do elipsy zamiast osi x i g
        tx, tg = dl * np.cos(t), ag * np.sin(t); q = np.hypot(tx, tg) + 1e-9; tx, tg = tx / q, tg / q; M = np.stack([N[..., 0] * tx - N[..., 1] * tg, N[..., 0] * tg + N[..., 1] * tx, N[..., 2]], -1)
        b.p[i], b.n[i] = Q, M / np.maximum(np.linalg.norm(M, axis=-1, keepdims=True), 1e-9)


def koniec(detal=2):
    b = Bufor(); stary, dz = list(S.ZAKRES), S.DZIEL[0]; S.DZIEL[0] = 24 if detal > 1 else 12
    try:
        od = 0; S.cokol(b, detal); zegnij(b, od, DL[0] + 14, 1132.0)
        for i in range(3):
            g, z = K[i].lico, K[i].z; od = len(b.p); szer = K[i].slupy - g
            S.poklad(b, i, pasy=[('chodnik', g + 2.2, g + szer + 96)], detal=False); S.arkada(b, i, detal); sciana_w_glebi(b, i)
            h = z + PER; q = [(g + 12, h), (g + 12, h + 1.6), (g + 13, h + 1.6), (g + 13, h + 1.2), (g + 40, h + 1.2), (g + 40, h + 1.6), (g + 41, h + 1.6), (g + 41, h)]
            for a, c in RABATY: S.prof(b, q, [KAMIEN_J, KAMIEN_J, KAMIEN_J, ZIELEN_J, KAMIEN_J, KAMIEN_J, KAMIEN_J], a, c)
            zegnij(b, od, DL[i], g)
            if detal:                                                          # drzewa i latarnie po zgięciu, żeby zostały proste
                r = np.random.default_rng(i)
                for a, c in RABATY:
                    for x in np.linspace(a + 8, c - 8, 4): miejsce(b, x, r.uniform(20, 32), DL[i], g, h + 1.2, lambda q, i=i, x=x: b.wstaw(donica(4.2, 12.5, int(x) % 3), [(*q[:2], q[2] - 1.2)]))
                    miejsce(b, (a + c) / 2 + 59, 26, DL[i], g, h, lambda q: b.wstaw(latarnia(13, 4), [tuple(q)]))
        od = len(b.p); S.gzyms(b, 'loggia', detal); S.prof(b, [(W.gzyms.lico - 22, W.gzyms.z1), (1610, W.gzyms.z1)], POSADZKA); zegnij(b, od, DL[3], W.gzyms.lico - 24)
    finally: S.ZAKRES[:] = stary; S.DZIEL[0] = dz
    S.dno(b, 0, L, detal)
    return b


def miejsce(b, x, d, dl, g0, z, f):
    t = (x + POL) / L * PI / 2; ag = TYL - g0; sx, sg = dl * np.sin(t), -ag * np.cos(t); k = 1 - d / np.hypot(sx, sg)
    if k > .1 and TYL + sg * k < 1536: f((sx * k, TYL + sg * k, z))


def sciana_w_glebi(b, i):
    """Za witrażami zawinięcia: płytka, ciepło oświetlona sala, bez hali torów."""
    k = K[i]; g, z, zs = k.slupy + 58, k.z + PER, k.strop; zb = k.z + S.BALKON
    S.prof(b, [(g, z), (g, z + 9)], CIEPLE); S.prof(b, [(g, z + 9), (g - 2, z + 10), (g - 2, z + 13), (g, z + 14), (g, zb)], [KAMIEN_J, GRANAT, KAMIEN_J, KAMIEN]); S.prof(b, [(k.slupy + 14, zb), (g, zb)], POSADZKA); S.prof(b, [(g, zb), (g, zb + 12)], CIEPLE); S.prof(b, [(g, zb + 12), (g, zs)], KAMIEN); S.prof(b, [(g, zs), (k.slupy + 14, zs)], KAMIEN_C); S.prof(b, [(g - 8, zs - .3), (g - 12, zs - .3)], LAMPA)


if __name__ == '__main__':
    for d in (2, 1, 0): print(d, koniec(d).trojkaty())
