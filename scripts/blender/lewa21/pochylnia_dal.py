# SYLWETKA DOKU Z DALEKA (`Pochylnia-DAL`): dwa wielkie łuki nad pochylnią, dwie belki jezdne, suwnica, koryto i kadłubownia. Wymiary i średnie barwy zmierzone
# na pełnym modelu `Pochylnia` z orbita-21.glb (promień łuku 939 m wokół z −140, belki na |x| 470…700, hala od boku 5830). Obrys jak model: bok 1850…8198.
import numpy as np
from klocki import *


def bryla(detal=0, odmiana=0):
    b = Bufor(); R, zc = 934.0, -140.0
    for g0, g1, r in ((1850, 2400, 690), (4430, 5010, 660)):                   # łuki: lico, plecy, grzbiet i podniebienie ze światłem
        t = np.linspace(0, PI, 9); o = np.r_[[(-R, -842)], np.column_stack([-R * np.cos(t), zc + R * np.sin(t)]), [(R, -842)]]; w = np.r_[[(-r, -842)], np.column_stack([-r * np.cos(t), zc + r * np.sin(t)]), [(r, -842)]]; Q = lambda p, g: np.column_stack([p[:, 0], np.full(len(p), g), p[:, 1]]); S = A(0, (g0 + g1) / 2, -500)
        plaszcz(b, np.stack([Q(o, g0), Q(w, g0)], 1), DOK_LUK, A(0, g1 + 500, -100), False); plaszcz(b, np.stack([Q(o, g1), Q(w, g1)], 1), DOK_LUK, A(0, g0 - 500, -100), False); plaszcz(b, np.stack([Q(o, g0), Q(o, g1)], 1), DOK_LUK, S, False); b.siec(na_zewnatrz(np.stack([Q(w, g0), Q(w, g1)], 1), S)[::-1], DOK_CIEN)
        t = np.linspace(.12 * PI, .88 * PI, 5); p = np.column_stack([-(r + 50) * np.cos(t), zc + (r + 50) * np.sin(t)]); q = np.column_stack([-(r + 62) * np.cos(t), zc + (r + 62) * np.sin(t)]); plaszcz(b, np.stack([Q(p, g0 - 2), Q(q, g0 - 2)], 1), LAMPA, A(0, (g0 + g1) / 2, -100), False)
    for s in (-1, 1): b.pudlo(min(s * 480, s * 700), max(s * 480, s * 700), 2400, 5830, 40, 140, DOK_BELKA, 'g- g+'); b.pudlo(min(s * 690, s * 930), max(s * 690, s * 930), 2400, 5830, -842, -468, DOK_PLYTA, 'z- g- g+')
    pas(b, -690, 690, 1850, 5830, -577, DOK_PLYTA); b.pudlo(-700, 700, 2760, 3080, 140, 420, DOK_SUWNICA, 'z-')
    # kadłubownia: dach schodzi stopniami ku kanałowi i ku kosmosowi, wzdłuż najwyższego stopnia biegnie świetlik
    b.profil([(5830, -842), (5830, 210), (5990, 330), (7700, 330), (7790, 255), (8190, 255), (8190, -842)], -934, 934, [DOK_HALA] * 7); b.profil([(6000, 326), (6150, 510), (7450, 510), (7600, 326)], -790, 790, DOK_HALA)
    b.kw([[(-560, 5828, -570), (560, 5828, -570), (560, 5828, 120), (-560, 5828, 120)]], DOK_WROTA); pas(b, -780, 780, 6785, 6815, 512, LAMPA); return b
