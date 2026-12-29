# UJĘCIA i to, co w każdym stoi. Oko i cel w osiach (x, b, z) stoczni.
import numpy as np
from miary import *


def kadr(nr):
    if nr == '1': return dict(plik='1-start', oko=(X_GRACZA - .255, B_GRACZA - .006, .066), cel=(X_GRACZA + .60, B_GRACZA + .01, .010), fov=50, eksp=1.1)
    if nr == '2': return dict(plik='2-basen', oko=(-5.47, 6.215, .078), cel=(-3.0, 6.36, .055), fov=50, eksp=1.0, lot=(-5.16, 6.205, 0, 0))
    if nr == '3': return dict(plik='3-z-kosmosu', oko=(-10.8, 18.6, 4.9), cel=(.6, 6.6, -.9), fov=48, eksp=1.05)
    if nr == '4': return dict(plik='4-brama-i-kanal', oko=(5.35, 6.02, .62), cel=(8.9, 1.9, -.22), fov=54, eksp=1.0, lot=(6.05, 5.15, .02, BRAMA_KAT))
    if nr == '5': return dict(plik='5-sprzet-gniazda', oko=(X_GRACZA - .100, B_GRACZA + .104, .046), cel=(X_GRACZA + .015, B_GRACZA - .020, -.004), fov=44, eksp=1.1)
    if nr == 'plan':
        import plan
        sz = plan.X1 - plan.X0; xs, bs = (plan.X0 + plan.X1) / 2, plan.BG - sz * 9 / 32; return dict(plik='_plan', oko=(xs, bs, 30.0), cel=(xs, bs, 0.0), pion=(0, 1, 0), fov=50, orto=sz, eksp=1.0, bloom=0.0)
    raise SystemExit(f'nieznany kadr {nr}')


def zbuduj(s, K, log):
    cz = K.get('czesci') or ['pirs', 'grzbiet', 'basen', 'pochylnia', 'brama', 'kanal']
    for c in cz:
        __import__(c).zbuduj(s, **({'gracz': 'lot' not in K} if c == 'pirs' else {})); log(c)
    if 'lot' in K: s.okret('velox', *K['lot'], silniki=1.0)
