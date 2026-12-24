# BUDYNKI MIASTA B · ściany odwrócone tyłem. W grze rysuje się jedna strona trójkąta, więc ściana zwrócona do środka zostawia dziurę.
# Trójkąt widziany z zewnątrz prawie tylko od tyłu dostaje odwrotny zwrot, a taki, który naprawdę widać z obu stron (arkusz bez grubości,
# wnętrze otwartej sali), drugą ścianę licem w przeciwną stronę.
import numpy as np
import widok

SZKLA = (.4699, .4751)                               # kody prawdziwych szyb: rysowane z obu stron osobnym materiałem


def _odwroc(S, i):
    p, n, k = (S[q].reshape(-1, 3, S[q].shape[1]) for q in ('poz', 'nor', 'kol')); p[i], n[i], k[i] = p[i][:, ::-1], -n[i][:, ::-1], k[i][:, ::-1]


def _zla(T, dol, krok, ile):
    F, B, m = widok.widocznosc(T, krok, ile, dol); n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    od = ((widok.kierunki(ile, dol) @ n.T) < -.10).sum(0); return F, B, B / np.maximum(m * od, 1)      # część powierzchni widziana od tyłu, średnio po kierunkach, z których tył w ogóle może być widać


def krok_dla(T, punktow=600000):
    """Gęstość punktów: drobna dla małych budynków, dla dominant tyle, żeby liczenie trwało sekundy."""
    return float(np.clip(np.sqrt(2.2 * np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1).sum() / 2 / punktow), .8, 6))


def napraw(S, dol=.03, krok=None, ile=40, prog=.10):
    """Zmienia S w miejscu. → dict(odwrocone, podwojone)."""
    krok = krok or krok_dla(S['poz'].reshape(-1, 3, 3).astype(float))
    a = S['kol'][::3, 3]; bryla = np.nonzero(~((a > SZKLA[0]) & (a < SZKLA[1])))[0]; S.update({q: S[q].copy() for q in ('poz', 'nor', 'kol')}); odw = 0
    for _ in range(3):
        F, B, u = _zla(S['poz'].reshape(-1, 3, 3)[bryla].astype(float), dol, krok, ile); i = bryla[(u > prog * .6) & (B >= 4) & (B > 2 * F)]
        if not len(i): break
        _odwroc(S, i); odw += len(i)
    F, B, u = _zla(S['poz'].reshape(-1, 3, 3)[bryla].astype(float), dol, krok, ile); i = bryla[(u > prog) & (B >= 4)]
    for q, zn in (('poz', 1), ('nor', -1), ('kol', 1)): S[q] = np.concatenate([S[q], zn * S[q].reshape(-1, 3, S[q].shape[1])[i][:, ::-1].reshape(-1, S[q].shape[1])]).astype('f4')
    return dict(odwrocone=int(odw), podwojone=len(i))
