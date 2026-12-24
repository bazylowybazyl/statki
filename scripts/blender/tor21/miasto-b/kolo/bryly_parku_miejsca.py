# Miejsca pawilonów i odcinków promenady parku: ten sam los i te same odstępy co w projekcie (bryly_parku.miejsca_pawilonow, atrakcje.park_stale),
# których nie da się wczytać bez Blendera.
import math
import re
import numpy as np
from kolo_narzedzia import PROJEKT, PI
import uklad as U
import park as K


def pawilony(ile=26):
    zr = (PROJEKT / 'bryly_parku.py').read_text(encoding='utf-8'); m = re.search(r'^def miejsca_pawilonow\(.*?(?=^\S)', zr, re.S | re.M); q = dict(np=np, math=math, U=U, K=K, PI=PI, _r=lambda *a: np.random.default_rng([abs(int(v)) for v in a])); exec(m.group(0), q); W = q['miejsca_pawilonow'](ile)
    return [(x, g, float(U.wysokosc(np.array([x]), np.array([g]))[0]) + .3, math.degrees(k) + 180, 1.0, i) for i, (x, g, k) in enumerate(W)]              # w projekcie bryła ma lico ku kanałowi i jest odbita; tu lico to +Y (w głąb)


def promenada():
    """Odcinki po obu stronach alei: x, g, obrót tak, żeby +Y modelu patrzył ku alei."""
    M = np.array([q[:2] for q in pawilony()]); kk = np.arange(-180, 180, 4.7); W = []; w = K.LILIOWIEC
    for r in (K.R0 - 40, K.R0 + 40):
        for k in kk:
            x, g = map(float, U.biegun_parku(r, k)); d = lambda q: math.hypot(x - q[0], g - q[1])
            if float(U.park_lad(np.array([x]), np.array([g]))[0]) < 44 or np.hypot(M[:, 0] - x, M[:, 1] - g).min() < 44 or d((w['x'], w['g'])) < 165 or d(K.MUSZLA_B) < 205 or d((K.UKWIAL['x'], K.UKWIAL['g'])) < 95 or d((K.KOLYSKA['x'], K.KOLYSKA['g'])) < 80 or min(d((a, c)) - p for a, c, p in K.PERLY) < 36 or d((K.X_BRAMY, K.G_BRAMY)) < 130: continue
            W.append((x, g, float(U.wysokosc(np.array([x]), np.array([g]))[0]) + .3, k - 90 + (0 if r < K.R0 else 180), 1.0, len(W)))
    return W
