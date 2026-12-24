# PŁYTA POSTOJOWA PROMÓW za molem (brzeg kosmosu): wypełnia miejsce po zakładach do kolejnego pasa ringu. Lądowiska w dwóch rzędach, drogi
# kołowania ze światłami, pawilony odpraw i pasy zieleni. Pole 946 m, od g = 3480 do 8020, pokład kadłuba na z = −842.
import numpy as np
from siatka import A, PI, Bufor
from barwy import *
from drobne import *
from sciana import P2, gwiazda
from wymiary import L

Z, G0, G1 = -840.0, 3480.0, 8020.0
LADOWISKA = [(x, g, 92.0) for g in (4060.0, 5050.0, 6040.0, 7030.0) for x in (-236.5, 236.5)]      # środek i promień: miejsca dla promów i kurierów


def plyta(detal=2):
    b = Bufor(); q = lambda x0, x1, g0, g1, z, m: b.kw([[(x0, g0, z), (x1, g0, z), (x1, g1, z), (x0, g1, z)]], m)
    q(-P2, P2, G0, G1, Z, TOROWISKO); b.kw([[(-P2, G0, Z - 4), (P2, G0, Z - 4), (P2, G0, Z), (-P2, G0, Z)]], KAMIEN_J)
    n = 22 if detal > 1 else 12 if detal else 8
    for i in range(2 if detal else 1):
        for g in np.linspace(G0, G1, 10)[:-1]: q(-P2 + i * L / 2 + 3, -P2 + (i + 1) * L / 2 - 3 if detal else P2 - 3, g + 3, g + (G1 - G0) / 9 - 3, Z + .4, COKOL if int(g / 500 + i) % 2 else GRAFIT)
    for x, g, r in LADOWISKA:
        b.toczenie((x, g, Z), [(r + 16, .4), (r + 12, 7), (r, 8)], [KAMIEN_C, KAMIEN_J], n); b.toczenie((x, g, Z), [(r, 8), (r - 7, 8), (r - 10, 8), (r * .5, 8), (r * .46, 8), (0, 8)], [CYJAN, KAMIEN_J, GRAFIT, KAMIEN_J, GRAFIT], n)
        if detal > 1:
            gwiazda(b, 0, 0, 0, 1) if False else None; k = np.arange(16) * PI / 8; b.skrzynie(np.column_stack([x + (r + 9) * np.cos(k), g + (r + 9) * np.sin(k), 0 * k + Z + 7]), (3, 3, 5), LAMPA, 'z-')
            b.pudlo(x - 12, x + 12, g + r + 14, g + r + 64, Z + .4, Z + 9, KAMIEN_J, 'z-'); b.pudlo(x - 9, x + 9, g + r + 20, g + r + 60, Z + 9, Z + 20, CIEPLE, 'z- z+'); b.pudlo(x - 14, x + 14, g + r + 14, g + r + 66, Z + 20, Z + 23, GRANAT, faza=1)
    for g in (3560.0, 4555.0, 5545.0, 6535.0, 7560.0):                          # drogi kołowania
        q(-P2, P2, g - 30, g + 30, Z + .8, TOROWISKO)
        for s in (-1, 1): q(-P2, P2, g + s * 30 - 1.2, g + s * 30 + 1.2, Z + 1.2, KAMIEN_J)
        m = 24 if detal > 1 else 10; x = -P2 + (np.arange(m) + .5) * L / m
        if detal: b.kw(np.array([[-1, -.9, 0], [1, -.9, 0], [1, .9, 0], [-1, .9, 0]])[None] * A(L / m * .27, 1, 1) + np.column_stack([x, 0 * x + g, 0 * x + Z + 1.3])[:, None], CYJAN)
        else: q(-P2, P2, g - 1, g + 1, Z + 1.5, CYJAN)
    q(-30, 30, G0 + 110, G1, Z + .9, TOROWISKO)
    for s in (-1, 1): q(s * 30 - 1.2, s * 30 + 1.2, G0 + 110, G1, Z + 1.3, LAMPA)
    if detal:                                                                  # zielone pasy z drzewami na stykach pól i hangary przy końcu
        for s in (-1, 1):
            for g in (4060.0, 5050.0, 6040.0, 7030.0):
                a, c = sorted((s * P2, s * (P2 - 74))); b.pudlo(a, c, g - 330, g + 330, Z + .4, Z + 5, KAMIEN_J, 'z-'); q(a + (3 if s > 0 else 0), c - (3 if s < 0 else 0), g - 326, g + 326, Z + 5.1, ZIELEN_J)
                for u in np.arange(-300, 301, 26 if detal > 1 else 75): drzewo(b, s * (P2 - 22 - 26 * (int(u) % 2)), g + u, Z + 5, 19 + 5 * np.sin(u), ('platan', 'lipa', 'pinia')[int(abs(u)) % 3])
        for x in (-355, -118, 118, 355): b.pudlo(x - 82, x + 82, G1 - 330, G1 - 130, Z + .4, Z + 58, KAMIEN, 'z-', faza=6); b.kw([[(x - 66, G1 - 330.5, Z + 1), (x + 66, G1 - 330.5, Z + 1), (x + 66, G1 - 330.5, Z + 42), (x - 66, G1 - 330.5, Z + 42)]], CIEPLE); b.pudlo(x - 88, x + 88, G1 - 340, G1 - 124, Z + 58, Z + 64, GRANAT, faza=2); b.pudlo(x - 70, x + 70, G1 - 334, G1 - 330, Z + 43, Z + 50, MOSIADZ)
    return b


if __name__ == '__main__':
    from sprawdz import raport
    for d in (2, 1, 0): raport(f'płyta {d}', plyta(d))
