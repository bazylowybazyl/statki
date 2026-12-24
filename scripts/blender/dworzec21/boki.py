# ZAMKNIĘCIA KOŃCÓW DWORCA na styku ze zwykłym ringiem, wszystkie w x = 0, licem ku +x (drugi koniec to lustro):
#   hala_koniec   — czoło wielkiej hali z wachlarzem, pod nim wloty ośmiu torów do tunelu pod ogrodem, boczna ściana budynku odpraw,
#   taras_koniec  — mur boczny tarasów po stronie miasta z mniejszą arkadą i schodkowym gzymsem.
import numpy as np
import hala as H_
import molo as MO
import taras as TA
from siatka import A, PI, Bufor
from barwy import *
from drobne import *
from sciana import gwiazda
from wymiary import PER, W

H = W.hala
TUNEL = 220.0            # długość bloku wylotowego; skład znika w jego wnętrzu

ZEGARY = [dict(x=11.4, g=H_.GS, z=H.wezglowie + 74, r=46.0, kat=PI / 2)]


def hala_koniec(detal=2):
    b = Bufor(); b.wstaw(H_.czolo_hali(detal).lustro(), [(0, 0, 0)]); z0, z1 = H.z, H.wezglowie - 6; g0, g1 = H.g0 - 18, H.g1 + 18
    # blok wylotowy: kamienne boki, dach-ogród opadający ku końcowi, ciemne wnętrze z oprawami
    for g, s in ((g0, -1), (g1, 1)): P = [(14, g, z0 - 4), (TUNEL, g, z0 - 4), (TUNEL, g, z0 + 16), (14, g, z1)]; b.kw([P if s < 0 else P[::-1]], KAMIEN); P = [(14, g + s * 2, z1 - 6), (TUNEL, g + s * 2, z0 + 10), (TUNEL, g + s * 2, z0 + 16), (14, g + s * 2, z1)]; b.kw([P if s < 0 else P[::-1]], KAMIEN_J)
    b.kw([[(14, g0, z1), (TUNEL, g0, z0 + 16), (TUNEL, g1, z0 + 16), (14, g1, z1)]], ZIELEN_J); b.kw([[(TUNEL, g0, z0 - 4), (TUNEL, g1, z0 - 4), (TUNEL, g1, z0 + 16), (TUNEL, g0, z0 + 16)]], KAMIEN)
    b.kw([[(60, g1, z0), (60, g0, z0), (60, g0, z1), (60, g1, z1)]], GRAFIT); b.kw([[(-2, g1, z1), (-2, g0, z1), (60, g0, z1), (60, g1, z1)]][::1], KAMIEN_C); b.kw([[(0, g0, z0 + .02), (60, g0, z0 + .02), (60, g1, z0 + .02), (0, g1, z0 + .02)]], TOROWISKO)
    for i in range(5):
        g = (H.g0 + 8, *[(H.tory[2 * j + 1] + H.tory[2 * j + 2]) / 2 for j in range(3)], H.g1 - 8)[i]; b.pudlo(-6, 60, g - 10, g + 10, z0, z1, KAMIEN_J, 'z- z+')
    for g in H.tory: b.pudlo(-8, -5, g - 11, g + 11, z1 - 9, z1 - 7, BIALE); b.pudlo(-7, -5, g - 14, g + 14, z1 - 7, z1, GRANAT)
    for g in H.gorneTory:                                                      # portale górnych torów: kamienne bloki przez szklany wachlarz
        zg = H.gorneZ; b.pudlo(-9, 128, g - 19, g + 19, zg - 6, zg + 44, KAMIEN, 'z-', faza=2); b.pudlo(-11, 130, g - 20.5, g + 20.5, zg + 40, zg + 45, KAMIEN_J, faza=1); f = lambda a, c, d, u, x, m: b.kw([[(x, c, d), (x, a, d), (x, a, u), (x, c, u)]], m)
        f(g - 14, g + 14, zg - .5, zg + 31, -9.2, MOSIADZ); f(g - 13, g + 13, zg - .5, zg + 30, -9.4, GRAFIT); f(g - 13, g - 12.2, zg, zg + 30, -9.6, LAMPA); f(g + 12.2, g + 13, zg, zg + 30, -9.6, LAMPA); f(g - 13, g + 13, zg + 29.2, zg + 30, -9.6, LAMPA)
    if detal:
        for x, h in ((70, .78), (120, .52), (170, .30)):
            zz = z0 + 16 + (z1 - z0 - 16) * (1 - (x - 14) / (TUNEL - 14))
            for g in np.linspace(g0 + 40, g1 - 40, 18 if detal > 1 else 7): drzewo(b, x + 9 * np.sin(g), g, zz, 13 + 4 * np.sin(g * 1.7), ('lipa', 'platan', 'kwitnace')[int(g) % 3])
    # bok budynku odpraw za halą
    a, c, zt = MO.G0 - 8, MO.G1, MO.ZP; b.kw([[(0, a, MO.ZB), (0, c, MO.ZB), (0, c, zt), (0, a, zt)]], KAMIEN); q = Bufor()
    q.sciana_z_lukami(a + 14, c - 14, MO.ZB + 40, zt - 40, -6, 6, [((a + c) / 2, 46, MO.ZB + 200, 46)], KAMIEN_J, KAMIEN, n=14); q.kw([[(a + 14, 5, MO.ZB + 40), (c - 14, 5, MO.ZB + 40), (c - 14, 5, zt - 40), (a + 14, 5, zt - 40)]], CIEPLE)
    q.witraz((a + c) / 2, 46, MO.ZB + 200, 46, MO.ZB + 40, 0, GALERIA, MOSIADZ_C, piony=7, poziomy=(MO.ZB + 90, MO.ZB + 140), gr=1.8, gl=2.4, wachlarz=9, pierscienie=(.6,), n=14); q.kw([[(a + 14, -6, zt - 40), (c - 14, -6, zt - 40), (c - 14, 6, zt - 40), (a + 14, 6, zt - 40)]], KAMIEN_J)
    b.wstaw(q, [(0, 0, 0, PI / 2)]); return b


def taras_koniec(detal=2):
    """Mur boczny: obrys schodzi stopniami od poziomu miasta do korony ściany."""
    b = Bufor(); z0 = -846.0; p = [(W.gzyms.lico - 24, TA.Z0 + 2)]
    for i in range(TA.N): g, z = TA.uskok(i); gl = g + TA.BIEG * .34; p += [(gl, z + 2), (gl, z + TA.STOPIEN + 3)]
    p += [(W.taras.g1 + 6, TA.Z1 + 3)]; dol = [(g, z0) for g, _ in p]; x = 5.0
    for (ga, za), (gb, zb) in zip(p, p[1:]):
        if gb - ga > .1: b.kw([[(x, ga, z0), (x, gb, z0), (x, gb, zb), (x, ga, za)]], KAMIEN); b.pudlo(-6, x + 5, ga - 3, gb + 3, zb - 7, zb, KAMIEN_J, 'x-'); b.kw([[(x + 5.2, ga, zb - 5), (x + 5.2, gb, zb - 5), (x + 5.2, gb, zb - 3.6), (x + 5.2, ga, zb - 3.6)]], LAMPA)
        else: b.pudlo(-6, x + 4, ga - 3, ga + 5, za, zb, KAMIEN_J, 'x- z-')
    if detal:                                                                  # ślepe arkady o wysokości zależnej od uskoku, w środku ciepłe wnęki
        q = Bufor(); gs = np.arange(1470, 2140, 67.0)
        for g in gs:
            zt = max(z for a, z in p if a <= g) - 26; h = zt - (-706) - 24
            if h < 40: continue
            q.sciana_z_lukami(g - 30, g + 30, -706, zt, -9, 3, [(g, 22, -706 + h, 22)], KAMIEN_J, KAMIEN_C, n=10 if detal > 1 else 5); q.kw([[(g - 22, 2, -706), (g + 22, 2, -706), (g + 22, 2, -706 + 26), (g - 22, 2, -706 + 26)]], CIEPLE); q.kw([[(g - 22, 2.2, -706), (g + 22, 2.2, -706), (g + 22, 2.2, zt), (g - 22, 2.2, zt)]], GRANAT); q.kw([[(g - 30, -9, zt), (g + 30, -9, zt), (g + 30, 0, zt), (g - 30, 0, zt)]], KAMIEN_J)
            for s in (-1, 1): r = [(g + s * 30, -9, -706), (g + s * 30, 0, -706), (g + s * 30, 0, zt), (g + s * 30, -9, zt)]; q.kw([r if s > 0 else r[::-1]], KAMIEN_J)
        b.wstaw(q, [(5, 0, 0, PI / 2)])
    return b


if __name__ == '__main__':
    from sprawdz import raport
    for d in (2, 1, 0): raport(f'hala_koniec {d}', hala_koniec(d)); raport(f'taras_koniec {d}', taras_koniec(d))
