# KLAMRA: dwa pasy z porcelany obejmują ring jak bransoleta. Na plecach biegną równolegle, na krawędziach rozstawiają nogi, nad lądem pochylają się
# ku sobie i stykają w zenicie. Jeden gest: dwa łuki podające sobie ręce. Przy górnej krawędzi ta sama linia odchodzi od pleców i przepuszcza port z kanałem.
# Układ lokalny: x wzdłuż ringu od osi klamry, y = b, z.
import numpy as np
from bryly import Bufor, krzywa, norm, styczne, gladko, zaokr, PI
from tworzywa import *

# (z, b lica wewnętrznego, odsunięcie pasa od osi, szerokość, grubość)
TRASA = np.array([
    (-75, 4.05, 5.4, 4.2, 2.3), (-45, 4.05, 5.4, 4.2, 2.3), (-24, 4.6, 5.5, 4.2, 2.4), (-13.5, 8.2, 5.8, 4.1, 2.4), (-6.8, 14.0, 6.3, 3.9, 2.5), (-.6, 16.6, 6.9, 3.6, 2.5), (5.6, 15.2, 7.4, 3.4, 2.5), (9.6, 10.0, 7.9, 3.15, 2.5),
    (10.8, 2.8, 8.2, 3.1, 2.5), (9.4, -5.4, 8.2, 3.05, 2.5), (5.0, -14.2, 7.9, 2.95, 2.45), (-3.2, -23.2, 7.2, 2.8, 2.35), (-15, -31.6, 6.1, 2.55, 2.2), (-31, -39.6, 4.4, 2.25, 2.0), (-52, -46.0, 2.1, 1.85, 1.75),
    (-75, -48.2, .80, 1.6, 1.6),
    (-98, -46.0, 2.1, 1.85, 1.75), (-119, -39.6, 4.4, 2.25, 2.0), (-134.5, -31.4, 6.1, 2.55, 2.2), (-146, -21.8, 7.2, 2.8, 2.35), (-152.4, -11.8, 7.9, 2.95, 2.45), (-154.0, -3.4, 7.9, 3.3, 2.5), (-152.6, 1.6, 7.3, 3.7, 2.5), (-148.6, 4.4, 6.5, 4.0, 2.4), (-138, 4.7, 5.7, 4.2, 2.4), (-112, 4.05, 5.4, 4.2, 2.3)], float)
SZCZYT = 48.2 + 1.6                                # wierzch łuku: b = −49,8, czyli 43,8 km nad zerem lądu

# Przekrój: u −1 na zewnątrz pary, +1 ku drugiemu pasowi; v 0 od środka pętli, 1 na wierzchu. Barwa należy do boku zaczynającego się w punkcie.
PRZEKROJ = [((-1.0, .34), PORC_G), ((-.84, .74), PORC_G), ((-.40, .985), PORC_G), ((.40, .985), PORC_G), ((.84, .74), PORC_G), ((1.0, .40), ZLOTO), ((1.0, .28), PORC_C), ((.90, .10), PORC), ((.66, 0), PORC), ((.50, .0), ZLOTO), ((.46, .03), GRAFIT),
            ((.40, .30), GRAFIT), ((.05, .30), CIEPLA), ((-.05, .30), GRAFIT), ((-.40, .30), GRAFIT), ((-.46, .03), ZLOTO), ((-.50, 0), PORC), ((-.66, 0), PORC), ((-.90, .10), PORC), ((-.955, .185), CIEPLA), ((-.985, .25), ZLOTO)]
R_NAROZA = [.05, .22, .22, .22, .22, .03, .02, .06, .06, .01, .01, .02, 0, 0, .02, .01, .01, .06, .02, .0, .01]


def os_pasa(n):
    P = TRASA; q = krzywa(np.column_stack([P[:, 0], P[:, 1], P[:, 2], P[:, 3] * 2, P[:, 4] * 2]), n, True); return q[:, 0], q[:, 1], q[:, 2], q[:, 3] / 2, q[:, 4] / 2


def ramki(z, b, off, zn):
    C = np.column_stack([zn * off, b, z]); T = styczne(C, True); wn = norm(np.column_stack([np.zeros(len(z)), T[:, 2], -T[:, 1]]))        # normalna w płaszczyźnie pętli
    sr = np.array([0, -20.0, -75.0]); wn = np.where((np.sum(wn * (C - sr), 1) > 0)[:, None], wn, -wn); U = norm(np.cross(T, wn)); U = np.where((U[:, 0] * zn < 0)[:, None], U, -U); return C, T, U, norm(np.cross(U, T) * np.sign(np.sum(np.cross(U, T) * wn, 1))[:, None])


def zbuduj(det=2):
    n = {2: 420, 1: 180, 0: 84}[det]; B = Bufor(); z, b, off, w, h = os_pasa(n + 1); pts = np.array([p for p, _ in PRZEKROJ], float); barwy = np.array([m for _, m in PRZEKROJ])
    if det == 0: wyb = [0, 1, 2, 3, 4, 5, 6, 8, 12, 13, 17, 19, 20]; S, bok = pts[wyb], np.arange(len(wyb)); kol = barwy[wyb].copy(); kol[7] = GRAFIT; kol[9] = GRAFIT; kol[8] = CIEPLA; kol[10] = PORC
    else: S, bok = zaokr(pts, R_NAROZA, 4 if det == 2 else 2); kol = barwy
    os = {}
    for zn in (-1, 1):
        C, T, U, V = ramki(z, b, off, zn); os[zn] = (C, T, U, V); Q = np.stack([S[None, :, 0] * (w / 2)[:, None], S[None, :, 1] * h[:, None]], -1); B.ksztalt(C, U, V, Q, kol[bok])
    # żebra spinające oba pasy: od ściany w górę coraz krótsze, aż pasy się zetkną; na plecach równy rytm
    d = np.concatenate([[0], np.cumsum(np.hypot(np.diff(z), np.diff(b)))]); szczelina = 2 * off - w
    A, D = os[-1], os[1]; krok = 11.0; ost = -7
    for i in range(1, n):
        if d[i] - ost < krok * (1.0 if szczelina[i] > 6 else 1.25): continue
        if szczelina[i] < 2.2: continue
        ost = d[i]; p, q = A[0][i] + A[3][i] * h[i] * .36 + A[2][i] * w[i] * .47, D[0][i] + D[3][i] * h[i] * .36 + D[2][i] * w[i] * .47; m = 9 if det else 3; t = np.linspace(0, 1, m)[:, None]
        nad = b[i] < 3.0 or z[i] > -10; C = p * (1 - t) + q * t + A[3][i] * (4 * t * (1 - t)) * (.055 * szczelina[i] if nad else -.02); Tn = norm(np.cross([1.0, 0, 0], A[3][i])); roz = .5 + .5 * (2 * t[:, 0] - 1) ** 2; gr = .085 + .010 * szczelina[i]; gl = .26 + .030 * szczelina[i]
        k = np.linspace(0, 2 * PI, 12 if det else 6, endpoint=False); e = np.stack([np.sign(np.cos(k)) * np.abs(np.cos(k)) ** .8 * gl, np.sin(k) * gr], -1); B.ksztalt(C, np.repeat(Tn[None], m, 0), np.repeat(A[3][i][None], m, 0), e[None] * (.75 + .9 * (roz - .5)[:, None, None] * 2), PORC)
    # dno między pasami na plecach: granatowa rynna z trzema przewodami
    j = np.where((b < 5.4) & (b > 3.5) & (z < -23) & (z > -142))[0]; j = j[np.argsort(z[j])]; zz = z[j]; bb = np.full(len(zz), 4.12); x = np.array([-3.6, 3.6]); B.siec(np.stack([np.column_stack([np.full(2, 0) + x, np.full(2, y), np.full(2, q)]) for y, q in zip(bb, zz)]), GRAFIT)
    for x0, r in ((-1.7, .42), (0, .62), (1.7, .42)): B.rura(np.column_stack([np.full(12, x0), np.full(12, 4.12 + r * .9), np.linspace(zz[0], zz[-1], 12)]), r, RURA, 14 if det else 6)
    B.siec(np.array([[(-3.1, 4.16, q), (-2.96, 4.16, q)] for q in (zz[0], zz[-1])]), CICHA); B.siec(np.array([[(2.96, 4.16, q), (3.1, 4.16, q)] for q in (zz[0], zz[-1])]), CICHA)
    return B
