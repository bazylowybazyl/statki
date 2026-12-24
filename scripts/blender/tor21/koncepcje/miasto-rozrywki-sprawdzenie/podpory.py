# Niezależna kontrola podpór wielkiej kolejki i gruntu pod torem: stopy wobec Red, bram, pasów ruchu, podłóg, brzegów i budynków; belka wobec dokładnego gruntu.
import sys, math
from pathlib import Path
import numpy as np
sys.stdout.reconfigure(encoding='utf-8'); sys.dont_write_bytecode = True
TU = Path(__file__).resolve().parent; MR = TU.parent / 'miasto-rozrywki'; sys.path[:0] = [str(MR), str(TU.parents[1] / 'wspolne')]
import miasto_numpy as M
M.atrapy()
import kolejka as F, uklad as U, swiatla as W, bryly_kolejki as BK, park as PK
from rysunek import trojkaty
T = F.tor(); P = T.P; KL = M.klocki(); si = M.Siec(KL['p']); PODL = {n: W.komorki(n)['Q'][..., :2].mean(1) for n in W.PODLOGI}
def seg(p, Q): a, b = Q[:-1, :2], Q[1:, :2]; e = b - a; t = np.clip(((p - a) * e).sum(1) / np.maximum((e * e).sum(1), 1e-9), 0, 1); d = np.linalg.norm(a + e * t[:, None] - p, axis=1); i = d.argmin(); return d[i], Q[i, 2] + (Q[i + 1, 2] - Q[i, 2]) * t[i]
W_ = F.podpory(); print('podpór', len(W_), {n: sum(q['rodzaj'] == n for q in W_) for n in {q['rodzaj'] for q in W_}}); sm = sorted({round(q['s']) for q in W_}); print('odstęp miejsc podparcia [m]:', 'miejsc', len(sm))
for q in W_:
    x, g, h = q['st']; uw = []; r = q['r'] * 2.5
    for nz, ((a, b), ra, rb) in zip(('Zachodnia', 'Wschodnia'), U.REDY):
        d = (math.hypot((x - a) / ra, (g - b) / rb) - 1) * min(ra, rb)
        if d < r: uw.append(f'REDA {nz} {d:.0f}')
    u, v = U.w_osi(x, g); ro, f = math.hypot(u, v), math.degrees(math.atan2(v, u))
    if abs(ro - U.R_FALOCHRONU) < 500 and any(a_ < f < b_ for a_, b_ in ((-71, -62), (62, 71), (-13, 13))): uw.append(f'BRAMA FALOCHRONU kąt {f:.0f}° r {ro:.0f}')
    for n, Q, sz, wy in U.trasy():
        d, hh = seg(np.array([x, g]), Q)
        if d < sz + r and q['gl'][2] > hh - wy: uw.append(f'pas ruchu „{n}” {d - sz:.0f} m od skraju, maszt do h {q["gl"][2]:.0f}, statek h {hh:.0f}')
        # cały maszt, nie tylko stopa
        for t in np.linspace(.1, 1, 10):
            p = q['st'] + (q['gl'] - q['st']) * t; d, hh = seg(p[:2], Q)
            if d < sz + 5 and abs(p[2] - hh) < wy + 10: uw.append(f'trzon w pasie „{n}”'); break
    for n, c in PODL.items():
        d = np.hypot(c[:, 0] - x, c[:, 1] - g).min()
        if d < 8: uw.append(f'podłoga {n}')
    if U.w_leju(x, g, 20): uw.append('LEJ')
    if q['rodzaj'] != 'wspornik':
        j = si.blisko(np.array([x, g, h + 15]), r + 6); e = KL['p'][j]; m = (np.hypot(e[:, 0] - x, e[:, 1] - g) < r) & (e[:, 2] > h + 3) & (e[:, 2] < h + 40)
        if m.any(): uw.append('stopa w bryle: ' + str({str(KL['nazwy'][k]) for k in np.unique(KL['o'][j][m])}))
        k = np.linspace(0, 2 * math.pi, 13)[:-1]; hs = U.wysokosc(x + r * np.cos(k), g + r * np.sin(k)); 
        if np.ptp(np.append(hs, h)) > 25: uw.append(f'teren pod stopą {hs.min():.0f}…{hs.max():.0f} (stopa {h:.0f})')
        la = float(U.lad(np.array([x]), np.array([g]))[0]); pal = float(U.palma_lad(np.array([x]), np.array([g]))[0])
        if bool(q['woda']) != (la <= 0): uw.append(f'znacznik wody {q["woda"]} a brzeg {la:.0f}')
        if pal > -r and U.falochron(np.array([u]), np.array([v]))[0] < 0: uw.append(f'na liściu / pniu palmy ({pal:.0f})')
    if uw: print(f'  {q["rodzaj"]:9} s {q["s"] / 1000:5.2f} km stopa ({x:.0f}, {g:.0f}, {h:.0f}) r {r:.0f}: ' + '; '.join(uw))
X = M.chmura(trojkaty(BK.maszty())[0], 9.0)[0]; X = X[X[:, 2] > 17]; styk = {}
for a in X[::3]:
    j = si.blisko(a.astype(float), 5.0); j = j[np.linalg.norm(KL['p'][j] - a, axis=1) < 5] if len(j) else j
    for o in np.unique(KL['o'][j]): styk.setdefault(str(KL['nazwy'][o]), []).append(a)
for k, v in styk.items(): v = np.array(v); print('  styk masztu z', k, len(v), 'pkt, środek', v.mean(0).round(), 'zakres h', v[:, 2].min().round(), v[:, 2].max().round())
# grunt dokładny (nie raster 12 m) pod belką
t0, t1 = F.tunel(); s = T.s; dol = -38 - F.sierp(s); w = np.full(len(P), 1e9); ob = (s > t0 - 110) & (s < t1 + 60) | (np.hypot(P[:, 0] - U.LEJ['s'][0], P[:, 1] - U.LEJ['s'][1]) < 230)
for b in (-21, 0, 21): q = P + T.R * b + T.U * dol[:, None]; w = np.minimum(w, q[:, 2] - U.wysokosc(q[:, 0], q[:, 1]))
w[ob] = 1e9; ml = (s > F.s_zn('plusk') - 520) | (s < F.s_zn('odjazd') + 230)
for nz, m in (('poza dworcem i lądowaniem', ~ml), ('lądowanie i dworzec', ml)):
    x = np.where(m, w, 1e9); j = x.argmin(); print(f'skrajnia nad gruntem, {nz}: {x[j]:.1f} m przy s {s[j]:.0f} ({P[j, 0]:.0f}, {P[j, 1]:.0f}, {P[j, 2]:.0f})')
D = np.load(next(M.ROB.glob('drzewa-*.npy'))); D = D[np.isfinite(D).all(1)]; print('drzew:', len(D)); sd = M.Siec(D); naj = (1e9,)
for i in range(0, len(P), 2):
    if ob[i]: continue
    j = sd.blisko(P[i], 150); e = D[j] - P[i]
    if not len(j): continue
    m = np.abs(e @ T.T[i]) < 12; b, c = np.abs(e[m] @ T.R[i]) - 21 - 6, e[m] @ T.U[i]; od = np.maximum(b, np.maximum(dol[i] - c, c - 16)); 
    if len(od) and od.min() < naj[0]: naj = (float(od.min()), round(s[i]), P[i].round(), D[j][m][od.argmin()].round())
print('najbliższy czubek drzewa (korona 6 m):', naj)
