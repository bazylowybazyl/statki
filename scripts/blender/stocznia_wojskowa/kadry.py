# UJĘCIA i to, co w każdym stoi. Oko i cel w osiach (x, b, z) stoczni.
import numpy as np
from miary import *


def kadr(nr):
    if nr == '1': return dict(plik='1-start', oko=(X_GRACZA - .245, B_GRACZA - .010, .082), cel=(X_GRACZA + .60, B_GRACZA + .012, -.024), fov=50, eksp=1.2)
    if nr == '2': return dict(plik='2-basen', oko=(-5.62, 6.19, .20), cel=(-2.9, 6.33, .02), fov=50, eksp=1.15, lot=(-5.05, 6.20, 0, 0))
    if nr == '2b': return dict(plik='2b-nad-basenem', oko=(-5.08, 6.32, .66), cel=(-2.5, 6.44, .0), fov=56, eksp=1.15, lot=(-3.75, 6.2, 0, 0))
    if nr == '3': return dict(plik='3-z-kosmosu', oko=(-9.0, 18.4, 3.6), cel=(-.95, 6.9, -1.25), fov=52, eksp=1.1)
    if nr == '4': return dict(plik='4-brama-i-kanal', oko=(3.75, 6.75, 1.22), cel=(7.6, 3.75, -.28), fov=54, eksp=1.6, lot=(5.12, 4.58, .02, BRAMA_KAT))
    if nr == '4d': return dict(plik='4d-z-kanalu', oko=(9.48, -.52, .50), cel=(7.85, 3.2, -.42), fov=52, eksp=1.3, lot=(8.92, .80, .02, BRAMA_KAT + .10))
    if nr == '4b': return dict(plik='4b-dolot-do-bramy', oko=(4.52, 5.18, .135), cel=(5.9, 3.80, .06), fov=50, eksp=1.0, lot=(4.77, 4.91, .02, BRAMA_KAT))
    if nr == '4c': return dict(plik='4c-wylot-na-kanal', oko=(6.55, 3.22, .13), cel=(8.9, 2.2, -.12), fov=56, eksp=1.1, lot=(6.82, 2.98, .02, -.60))
    if nr == '5': return dict(plik='5-sprzet-gniazda', oko=(X_GRACZA - .066, B_GRACZA + .1235, .0345), cel=(X_GRACZA + .004, B_GRACZA - .004, -.004), fov=48, eksp=1.3, blisko=.0005)
    if nr == 'plan':
        x0, x1, bg = PLAN; sz = x1 - x0; xs, bs = (x0 + x1) / 2, bg - sz * 9 / 32; return dict(plik='_plan', oko=(xs, bs, 30.0), cel=(xs, bs, 0.0), pion=(0, 1, 0), fov=50, orto=sz, eksp=1.0, bloom=0.0)
    raise SystemExit(f'nieznany kadr {nr}')


def zbuduj(s, K, log):
    cz = K.get('czesci') or ['pirs', 'grzbiet', 'basen', 'pochylnia', 'brama', 'kanal', 'zycie']
    for c in cz:
        __import__(c).zbuduj(s, **({'gracz': 'lot' not in K} if c == 'pirs' else {})); log(c)
    if 'lot' in K: s.okret('velox', *K['lot'], silniki=1.0)
