# Kontrola modeli części „Koło”: python kontrola.py [id …]     kod wyjścia 1 przy błędzie, ok. pół minuty, bez Blendera
#   budżet poziomu 0 i rozsądne poziomy 1, 2; liczby skończone, normalne jednostkowe i zgodne z nawinięciem; brak trójkątów zdegenerowanych;
#   ściany tyłem i dziury (piksele, w których najbliższa ściana patrzy od widza); obraz poziomu 1 i 2 z odległości, w której zastępuje poprzedni:
#   pokrycie i barwa na piksel ekranu 1080 wierszy; ekrany: jeden arkusz z UV w metrach, przed modelem; rozstawienie: miejsca z układu.
import json
import subprocess
import sys
import time
import numpy as np
import zestaw as Z
from kolo_narzedzia import *

KODY = (0, .06, .11, .17, .23, .35, .471, .472, .473, .474, .52, .61, .81, .85)
KAT = TU.parents[4] / '.tmp/miasto-b/kolo/kontrola'


def wnetrzem(T):
    """Udział trójkątów w bryłach wywróconych na lewą stronę: objętość kawałka połączonego wspólnymi punktami, liczona od jego środka."""
    _, v = np.unique(np.rint(T.reshape(-1, 3) / .004).astype(np.int64), axis=0, return_inverse=True); v = v.reshape(-1, 3); e = np.arange(v.max() + 1)
    while True:                                                                           # najmniejszy numer w kawałku, ze skracaniem drogi
        m = e[v].min(1); p = e.copy()
        for i in range(3): np.minimum.at(e, v[:, i], m)
        e = e[e]
        if (e == p).all(): break
    k = e[v[:, 0]]; _, k = np.unique(k, return_inverse=True); kr = np.sort(np.concatenate([v[:, [0, 1]], v[:, [1, 2]], v[:, [2, 0]]]), 1); _, nk, ik = np.unique(kr[:, 0].astype(np.int64) << 32 | kr[:, 1], return_inverse=True, return_counts=True); otwarta = np.bincount(np.tile(k, 3), ik[nk.reshape(-1)] % 2 == 1) > 0; ile = np.bincount(k); c = np.stack([np.bincount(k, T.mean(1)[:, i]) / ile for i in range(3)], 1); Q = T - c[k][:, None]; o = np.bincount(k, np.einsum('ij,ij->i', Q[:, 0], np.cross(Q[:, 1], Q[:, 2]))); pole = np.bincount(k, np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1)); return float(ile[(o < -1e-3 * pole ** 1.5) & ~otwarta].sum()) / len(T)


def raster(C, wybor):
    """Trójkąty modeli do pliku i pomiar w Node (kontrola.mjs)."""
    KAT.mkdir(parents=True, exist_ok=True); L, B, od = [], [], 0
    for k, c in C.items():
        if wybor and k not in wybor: continue
        p = c['poziomy'][0]['poz']; lo, hi = p.min(0), p.max(0); s = (lo + hi) / 2; r = float(np.linalg.norm(p - s, axis=1).max()); P = []
        for q in c['poziomy']: A = np.concatenate([q['poz'], q['nor'], q['kol']], 1).astype('<f4'); P.append([od, len(A) // 3]); od += len(A); B.append(A.tobytes())
        L.append(dict(id=k, srodek=s.tolist(), r=r, poziomy=P, progi=progi(c, r)))
    (KAT / 'kontrola.bin').write_bytes(b''.join(B)); (KAT / 'kontrola.json').write_text(json.dumps(L)); subprocess.run(['node', str(TU / 'kontrola.mjs'), str(KAT)], check=True); (KAT / 'kontrola.bin').unlink(); return {q['id']: q for q in L}, json.loads((KAT / 'wynik.json').read_text())


def przeswity(C, R):
    """Odstęp brył części od skrajni „Golfsztromu” (42 × 54 m w ramie toru) i od korytarzy statków z uklad.trasy(). → [opis naruszenia]"""
    import kolejka as F
    import uklad as U
    import kolo_ruch as RU
    s = np.arange(0, F.tor().L, 12.0); P, T, B, H = F.ramka(s); W = []; naj = {}
    for k, c in C.items():
        t = c['poziomy'][0]['poz'].reshape(-1, 3, 3).astype(float); m = np.maximum(np.linalg.norm(t[:, 1] - t[:, 0], axis=1), np.linalg.norm(t[:, 2] - t[:, 0], axis=1)); q = [t.reshape(-1, 3), t.mean(1)] + [t[m > 30][:, i] * .5 + t[m > 30][:, j] * .5 for i, j in ((0, 1), (1, 2), (2, 0))]; q = np.unique(np.round(np.concatenate(q)), axis=0)
        r = RU.w_chwili(k, 12.0); E = r if r is not None else [np.concatenate([(obrot_z(math.radians(e[3])) * e[4]).ravel(), e[:3]]) for e in R.get(k, [])]
        for e in E:
            p = q @ e[:9].reshape(3, 3).T + e[9:]; lo, hi = p.min(0) - 90, p.max(0) + 90
            for i in np.nonzero(((P > lo) & (P < hi)).all(1))[0]:
                d = p - P[i]; a, b, h = d @ T[i], d @ B[i], d @ H[i]; w = np.abs(a) < 9
                if w.any(): od = float(np.maximum(np.abs(b[w]) - 21, np.maximum(-h[w] - 40, h[w] - 14)).min()); naj[k] = min(naj.get(k, 1e9), od)
            for n, L, ps, pw in U.trasy():
                for z0 in L[((L > lo - 60) & (L < hi + 60)).all(1)][::3]:
                    d = np.abs(p - z0); w = (np.hypot(d[:, 0], d[:, 1]) < ps) & (d[:, 2] < pw)
                    if w.any() and math.hypot(z0[0] - U.PRZYSTAN[0], z0[1] - U.PRZYSTAN[1]) > 700:                    # przy tarczy prom dopiero startuje; w projekcie idzie tu 30 m nad sklepieniem mostu
                        W.append(f'{k}: w korytarzu „{n}” przy {z0.round().tolist()}'); break
    print('Najbliżej skrajni Golfsztromu:', ', '.join(f'{k} {v:.0f} m' for k, v in sorted(naj.items(), key=lambda q: q[1])[:6])); return W + [f'{k}: {v:.0f} m od skrajni Golfsztromu' for k, v in naj.items() if v < 8]


def progi(c, r): return list((c['opis'].get('progi') or (900 + r * 2, 2400 + r * 5))[:2])


def main():
    t0 = time.time(); wybor = sys.argv[1:]; R = Z.rozstaw(); C = Z.czesci(); zle = []; razem = 0; OP, POM = raster(C, wybor)
    print(f'{"id":20s} {"p0":>6s} {"p1":>6s} {"p2":>5s} szt.   tyłem %   poziom 1: pokrycie barwa jasność   poziom 2: pokrycie barwa jasność')
    for k, c in C.items():
        if wybor and k not in wybor: continue
        b = c['opis'].get('budzet', 12000); n = [len(q['poz']) // 3 for q in c['poziomy']]; f = lambda s: zle.append(f'{k}: {s}'); razem += n[0] * max(1, len(R.get(k, []))); pr, ty, p = OP[k]['progi'], [100 * v for v in POM[k]['tyl']], POM[k]['roz']
        if n[0] > b: f(f'poziom 0 ma {n[0]} trójkątów, budżet {b}')
        if n[1] > max(.36 * n[0], 1200) or n[2] > max(.12 * n[0], 60): f(f'poziomy {n} za gęste')
        for i, q in enumerate(c['poziomy'] + ([c['szklo']] if c['szklo'] else []) + [e['siatka'] for e in c['ekrany']]):
            T = q['poz'].reshape(-1, 3, 3).astype(float); F = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); l = np.linalg.norm(F, axis=1); nr = q['nor'].reshape(-1, 3, 3); s = np.einsum('ij,ij->i', F / np.maximum(l, 1e-12)[:, None], nr.mean(1))
            if not (np.isfinite(q['poz']).all() and np.isfinite(q['nor']).all() and np.isfinite(q['kol']).all()): f(f'siatka {i}: liczby nieskończone')
            if (l < 1e-5).any(): f(f'siatka {i}: {int((l < 1e-5).sum())} trójkątów zdegenerowanych')
            if (s < .3).mean() > .002: f(f'siatka {i}: {100 * (s < .3).mean():.2f}% trójkątów ma normalną niezgodną z nawinięciem')
            if np.abs(np.linalg.norm(q['nor'], axis=1) - 1).max() > .02: f(f'siatka {i}: normalne niejednostkowe')
            obce = [v for v in np.unique(np.round(q['kol'][:, 3], 3)) if min(abs(v - u) for u in KODY) > .002]
            if obce: f(f'siatka {i}: nieznane kody powierzchni {obce}')
            if i < 3 and (w := wnetrzem(T)) > .002: f(f'siatka {i}: {100 * w:.1f}% trójkątów w bryłach wywróconych')
        if ty[0] > 1.0 or max(ty) > 2.5: f(f'ściany tyłem do widza: {ty[0]:.1f} / {ty[1]:.1f} / {ty[2]:.1f}% pikseli')
        for i, (gp, gb) in enumerate(((.21, .33), (.37, .50)) if not c['opis'].get('drobne') else ((.30, .40), (.45, .65))):
            if not .72 < p[i][2] < 1.30: f(f'poziom {i + 1}: jasność {p[i][2]:.2f} poziomu poprzedniego')
            if p[i][0] > gp or p[i][1] > gb: f(f'poziom {i + 1} z {pr[i]:.0f} m: pokrycie różni się o {100 * p[i][0]:.0f}%, barwa o {100 * p[i][1]:.0f}%')
        for e in c['ekrany']:
            q = e['siatka']; T = q['poz'].reshape(-1, 3, 3).astype(float); u = q['uv'].reshape(-1, 3, 2).astype(float); d = np.linalg.norm(T[:, 1] - T[:, 0], axis=1); du = np.abs(u[:, 1, 0] - u[:, 0, 0]); poz = np.abs(u[:, 1, 1] - u[:, 0, 1]) < 1e-6; st = d[poz & (du > .01)] / du[poz & (du > .01)]
            if not e['nazwa'].startswith('Ekran') or u[..., 1].min() < -.001 or u[..., 1].max() > 1.001: f(f'{e["nazwa"]}: nazwa albo V poza 0 … 1')
            if len(st) and (np.median(st) < .8 or np.median(st) > 1.25): f(f'{e["nazwa"]}: U nie jest w metrach ({np.median(st):.2f} m na jednostkę)')
        if k not in R: f('brak miejsca w rozstaw()')
        elif not np.isfinite(R[k]).all() or np.abs(R[k][:, 0]).max() > 40000: f('złe miejsca w rozstaw()')
        print(f'{k:20s} {n[0]:6d} {n[1]:6d} {n[2]:5d} {len(R.get(k, [])):3d}   {ty[0]:4.1f} {ty[1]:4.1f} {ty[2]:4.1f}   {pr[0]:6.0f} m {100 * p[0][0]:4.0f}% {100 * p[0][1]:4.0f}% {p[0][2]:4.2f}   {pr[1]:6.0f} m {100 * p[1][0]:4.0f}% {100 * p[1][1]:4.0f}% {p[1][2]:4.2f}')
    for k in R:
        if k not in C: zle.append(f'{k}: miejsca bez modelu')
    print(f'{len(C)} modeli, {sum(map(len, R.values()))} sztuk, {razem / 1e3:.0f} tys. trójkątów poziomu 0 razem ze wszystkimi sztukami, {time.time() - t0:.0f} s')
    if not wybor: zle += przeswity(C, R)
    for q in zle: print('BŁĄD', q)
    print('wynik:', 'BŁĘDY ' + str(len(zle)) if zle else 'bez zastrzeżeń'); return 1 if zle else 0


if __name__ == '__main__': sys.stdout.reconfigure(encoding='utf-8'); sys.exit(main())
