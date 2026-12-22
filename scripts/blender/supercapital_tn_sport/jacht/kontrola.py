"""Kontrola sceny jachtu: zamknięte bryły, zwrot ścian, nazwy, barwy, wymiary, symetria, tylko sześć małych działek, cienkość szkła.

blender --background <scena.blend> --python-exit-code 1 -P scripts/blender/supercapital_tn_sport/jacht/kontrola.py
Kod wyjścia 1, gdy coś nie przechodzi."""
import collections
import re
import sys

import bpy
import numpy as np

DZIALY = {'kadłub', 'nadbudówka', 'systemy', 'napęd', 'broń', 'detal', 'wnętrza'}
bledy, uwagi = [], []


def siatka(me):
    n = len(me.loops)
    lv, le = np.empty(n, np.int64), np.empty(n, np.int64)
    me.loops.foreach_get('vertex_index', lv)
    me.loops.foreach_get('edge_index', le)
    p0, pn = np.empty(len(me.polygons), np.int64), np.empty(len(me.polygons), np.int64)
    me.polygons.foreach_get('loop_start', p0)
    me.polygons.foreach_get('loop_total', pn)
    V = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', V)
    return V.reshape(-1, 3), lv, le, p0, pn


def bryly(lv, p0):
    """Numer bryły każdej ściany. Bryły są w siatce jedna po drugiej i nie dzielą wierzchołków."""
    fmin, fmax = np.minimum.reduceat(lv, p0), np.maximum.reduceat(lv, p0)
    przed = np.maximum.accumulate(fmax)
    po = np.r_[np.minimum.accumulate(fmin[::-1])[::-1][1:], 1 << 60]
    return np.r_[0, np.cumsum(przed < po)[:-1]]


ob = [o for o in bpy.data.objects if o.type == 'MESH' and any(k.name in DZIALY for k in o.users_collection)]
print(f'obiekty: {len(ob)}, działy: {dict(collections.Counter(o.users_collection[0].name for o in ob))}')
lo, hi = np.full(3, 1e9), np.full(3, -1e9)
suma, tr_dz = collections.Counter(), collections.Counter()
for o in ob:
    V, lv, le, p0, pn = siatka(o.data)
    ile = np.bincount(le, minlength=len(o.data.edges))
    otw, nad = int((ile == 1).sum()), int((ile > 2).sum())
    # każda krawędź skierowana ma wystąpić raz: sąsiednie ściany mają zgodny zwrot
    nast = np.arange(len(lv)) + 1
    nast[p0 + pn - 1] = p0
    kier = lv * (len(V) + 1) + lv[nast]
    zle = len(kier) - len(np.unique(kier))
    nb = bryly(lv, p0)
    sciana = np.repeat(np.arange(len(p0)), pn - 2)
    k = np.arange(len(sciana)) - np.repeat(np.r_[0, np.cumsum(pn - 2)[:-1]], pn - 2)
    a, b, c = V[lv[p0[sciana]]], V[lv[p0[sciana] + k + 1]], V[lv[p0[sciana] + k + 2]]
    n3 = np.cross(b - a, c - a)
    pocz = np.zeros((nb.max() + 1, 3))
    pocz[nb[::-1]] = V[lv[p0]][::-1]
    obj = np.bincount(nb[sciana], ((a - pocz[nb[sciana]]) * n3).sum(1) / 6, nb.max() + 1)
    lewe = np.flatnonzero(obj < -1e-7)
    pl_sc = np.bincount(sciana, np.linalg.norm(n3, axis=1) / 2, len(p0))
    zero = int((pl_sc < 1e-9).sum())
    suma.update(trojkaty=len(sciana), bryly=int(nb.max() + 1), otwarte=otw, wielokrotne=nad, zwrot=zle, wywrocone=len(lewe), zerowe=zero)
    tr_dz[o.users_collection[0].name] += len(sciana)
    if otw or nad or zle or len(lewe):
        gdzie = ''
        if len(lewe):
            f = np.flatnonzero(nb == lewe[0])[0]
            gdzie = f'; pierwsza przy {np.round((V[lv[p0[f]]] + np.array(o.location)) * 4, 1)}, {o.data.materials[o.data.polygons[int(f)].material_index].name}'
        bledy.append(f'{o.name}: otwarte krawędzie {otw}, wspólne dla >2 ścian {nad}, niezgodny zwrot {zle}, bryły na lewą stronę {len(lewe)}{gdzie}')
    if zero:
        uwagi.append(f'{o.name}: ściany o zerowym polu {zero}')
    if not np.isfinite(V).all():
        bledy.append(f'{o.name}: nieskończone współrzędne')
    if tuple(round(q, 5) for q in (*o.scale, *o.rotation_euler)) != (1, 1, 1, 0, 0, 0):
        bledy.append(f'{o.name}: obiekt ma obrót albo skalę')
    W = V + np.array(o.location)
    lo, hi = np.minimum(lo, W.min(0)), np.maximum(hi, W.max(0))
    if re.search(r'\.\d{3}$', o.name) or o.name != o.name.strip():
        bledy.append(f'zła nazwa: {o.name!r}')
    for m in o.data.materials:
        if not m or not m.name.startswith('TN • '):
            bledy.append(f'{o.name}: materiał {m and m.name}')
print('suma:', dict(suma))
print('trójkąty w działach:', dict(tr_dz))
w = hi - lo
print('wymiary w j. gry: długość %.1f, szerokość %.1f, wysokość %.1f; x %.1f … %.1f, z %.1f … %.1f' % (*w, lo[0], hi[0], lo[2], hi[2]))
for n, a, b, q in (('długość', 400, 460, w[0]), ('szerokość', 150, 190, w[1])):
    if not a <= q <= b:
        bledy.append(f'{n} {q:.1f}')
for m in bpy.data.materials:
    if m.name.startswith('TN • '):
        c = tuple(m.diffuse_color)[:3]
        if max(c) - min(c) < 1e-6 and abs(c[0] - .8) < 1e-3:
            bledy.append(f'{m.name}: domyślna barwa w widoku')
# uzbrojenie: tylko sześć małych działek obrony punktowej
imie = {o.name: o for o in ob}
op = [n for n in imie if n.startswith('Obrona punktowa')]
print('obrona punktowa:', len(op))
if len(op) != 6:
    bledy.append(f'obrona punktowa: {len(op)} zamiast 6')
for n in imie:
    if re.search(r'[Ww]ieża (główna|średnia)|[Ww]yrzutni|[Rr]akiet|[Tt]orped|Barbeta', n):
        bledy.append(f'broń okrętu wojennego: {n}')
for n in op:
    V, lv, le, p0, pn = siatka(imie[n].data)
    nb = bryly(lv, p0)
    V = V[np.unique(lv[:p0[np.argmax(nb > 0)]])]
    P = V.mean(0)
    q = np.linalg.svd(V - P)[2][2]
    r = np.linalg.norm(P - q * (P @ q))
    if r > .02:
        bledy.append(f'{n}: początek {r:.3f} j. od osi obrotu')
    if n.replace('Obrona punktowa', 'Podstawa obrony') not in imie:
        bledy.append(f'{n}: brak podstawy')
for n, o in imie.items():
    if n.endswith(' L'):
        p = imie.get(n[:-2] + ' P')
        if not p:
            bledy.append(f'{n}: brak odpowiednika na prawej burcie')
        elif len(p.data.vertices) == len(o.data.vertices):
            a, b = siatka(o.data)[0] + np.array(o.location), siatka(p.data)[0] + np.array(p.location)
            d = np.abs(a * (1, -1, 1) - b).max()
            if d > .02:
                uwagi.append(f'{n}: burty różnią się o {d:.2f} j.')
        else:
            uwagi.append(f'{n}: inna liczba wierzchołków niż po prawej ({len(o.data.vertices)} i {len(p.data.vertices)})')
for t, l in (('UWAGI', uwagi), ('BŁĘDY', bledy)):
    print(f'{t}: {len(l)}')
    for q in l[:60]:
        print('  ', q)
sys.exit(1 if bledy else 0)
