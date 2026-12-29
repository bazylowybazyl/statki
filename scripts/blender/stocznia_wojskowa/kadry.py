# UJĘCIA i to, co w każdym stoi. Oko i cel w osiach (x, b, z) stoczni.
import numpy as np
from miary import *


def kadr(nr):
    if nr == '1': return dict(plik='1-start', oko=(X_GRACZA - .245, B_GRACZA - .010, .082), cel=(X_GRACZA + .60, B_GRACZA + .012, -.024), fov=50, eksp=1.2)
    if nr == '2': return dict(plik='2-basen', oko=(-5.47, 6.215, .078), cel=(-3.0, 6.36, .055), fov=50, eksp=1.0, lot=(-5.16, 6.205, 0, 0))
    if nr == '3': return dict(plik='3-z-kosmosu', oko=(-7.4, 18.4, 3.9), cel=(.75, 6.9, -.75), fov=52, eksp=1.05)
    if nr == '4': return dict(plik='4-brama-i-kanal', oko=(10.95, -.42, .52), cel=(9.15, 3.4, -.42), fov=52, eksp=1.2, lot=(10.0, 1.16, .04, BRAMA_KAT))
    if nr == '4b': return dict(plik='4b-dolot-do-bramy', oko=(6.02, 5.18, .135), cel=(7.4, 3.80, .06), fov=50, eksp=1.0, lot=(6.27, 4.91, .02, BRAMA_KAT))
    if nr == '4c': return dict(plik='4c-wylot-na-kanal', oko=(8.05, 3.22, .13), cel=(10.4, 2.2, -.12), fov=56, eksp=1.1, lot=(8.32, 2.98, .02, -.60))
    if nr == '5': return dict(plik='5-sprzet-gniazda', oko=(X_GRACZA - .100, B_GRACZA + .104, .046), cel=(X_GRACZA + .015, B_GRACZA - .020, -.004), fov=44, eksp=1.1)
    if nr == 'plan':
        import plan
        sz = plan.X1 - plan.X0; xs, bs = (plan.X0 + plan.X1) / 2, plan.BG - sz * 9 / 32; return dict(plik='_plan', oko=(xs, bs, 30.0), cel=(xs, bs, 0.0), pion=(0, 1, 0), fov=50, orto=sz, eksp=1.0, bloom=0.0)
    raise SystemExit(f'nieznany kadr {nr}')


def zbuduj(s, K, log):
    cz = K.get('czesci') or ['pirs', 'grzbiet', 'basen', 'pochylnia', 'brama', 'kanal', 'zycie']
    for c in cz:
        __import__(c).zbuduj(s, **({'gracz': 'lot' not in K} if c == 'pirs' else {})); log(c)
    if 'lot' in K: s.okret('velox', *K['lot'], silniki=1.0)
