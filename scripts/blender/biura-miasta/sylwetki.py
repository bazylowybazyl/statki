# -*- coding: utf-8 -*-
"""PLANSZA SYLWETEK BIUR TERRA NOVY: bryły wstępne (`bryly.py`) obok mieszkaniówki i handlu z generatora, wszystko w jednej skali.

  blender --factory-startup -b -t 2 --python scripts/blender/biura-miasta/sylwetki.py -- <katalog> [pasy=1,2,3,4,miasto] [pory=dzien,noc] [px=4] [probki=24]
  python scripts/blender/biura-miasta/sylwetki_plansza.py <katalog>
"""
import json
import math
import os
import sys
import time
import bpy
import numpy as np
TU = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.abspath(os.path.join(TU, '..', '..', '..'))
sys.path[:0] = [TU, os.path.join(REPO, '.tmp', 'blender', 'generator-budynkow')]
from mathutils import Vector  # noqa: E402
from gb import gra, materialy, scena  # noqa: E402
from gb.siatka import Los, Siatka  # noqa: E402
import bryly  # noqa: E402
import materialy_biur  # noqa: E402
materialy_biur.dodaj()

A = sys.argv[sys.argv.index('--') + 1:]; OUT = os.path.abspath(A[0]); P = dict(a.split('=', 1) for a in A[1:]); os.makedirs(OUT, exist_ok=True)
PX = float(P.get('px', 4)); PORY = P.get('pory', 'dzien,noc').split(','); PROBKI = int(P.get('probki', 24)); PASY = P.get('pasy', '1,2,3,4,miasto').split(','); T0 = time.time()
KAT, EL, ODSTEP = 30.0, 36.0, 11.0          # obrót działek [°], wysokość kamery nad horyzontem [°], odstęp [m]
# sąsiedzi z generatora: klucz -> (styl, L, G, klasa, ziarno, rzut, podpis, strefa)
SASIEDZI = {
    'sz': ('terranova-szereg', 32, None, 'd', 1, (37.2, 23.2), 'szeregowce', 'm'), 'pzn': ('terranova', 32, None, 'n', 3, (37.2, 23.2), 'blok', 'm'),
    'hs': ('terranova-sklepiki', 32, None, 'd', 1, (37.2, 23.2), 'sklepiki', 'h'), 'hp': ('terranova-pawilon', 46.8, 20.8, 'd', 1, (51.7, 25.7), 'pawilon', 'h'),
    'pzw': ('terranova', 44, None, 'w', 1, (49.2, 23.2), 'blok', 'm'), 'kw': ('terranova-kwartal', 72.8, 72.8, 'n', 1, (77.7, 77.7), 'kwartał', 'm'),
    'hz': ('terranova-handel', 44, None, 'n', 1, (49.2, 23.2), 'blok handlowy', 'h'), 'hg': ('terranova-galeria', 98.8, 72.8, 'n', 1, (103.7, 77.7), 'galeria', 'h'),
    'wp': ('terranova-wieza', 46.8, 46.8, 'h', 1, (51.7, 51.7), 'wieża', 'm'), 'zg': ('terranova-zagiel', 44, None, 'h', 1, (49.2, 23.2), 'żagiel', 'm'),
    'hw': ('terranova-wieza-handel', 46.8, 46.8, 'h', 1, (51.7, 51.7), 'wieża z galerią', 'h'), 'hk': ('terranova-wieza-handel-kluby', 46.8, 46.8, 'h', 1, (51.7, 51.7), 'wieża klubów', 'h'),
    'os': ('terranova-osiedle', 98.8, 98.8, 'h', 1, (103.7, 103.7), 'osiedle', 'm'), 'hc': ('terranova-centrum', 98.8, 98.8, 'h', 1, (103.7, 103.7), 'centrum', 'h'),
    'pz2': ('terranova', 60, None, 'w', 2, (65.2, 23.2), 'blok', 'm'), 'pz3': ('terranova-cofniety', 44, None, 'w', 1, (49.2, 23.2), 'blok', 'm'), 'hz2': ('terranova-handel', 60, None, 'w', 1, (65.2, 23.2), 'blok handlowy', 'h'),
    'dw': ('terranova-dwie-wieze', 72.8, 46.8, 'h', 1, (77.7, 51.7), 'dwie wieże', 'm'),
}
PASY_ROWKI = {'1': ['sz', 'pzn', '#pracownie', '#patio', '#pierscien', 'hs', 'hp'], '2': ['pzw', 'kw', '#rama', '#atrium', '#ogrod', '#dziedziniec', 'hz', 'hg'],
              '3': ['zg', 'wp', '#trojka', 'hw', 'hk'], '4': ['os', '#korona', '#brama', 'hc']}
SIATKI = {}


def log(*a): print('BIU %6.1f s |' % (time.time() - T0), *a, flush=True)


def model(k):
    """(siatka Blendera, rzut, wysokość, trójkąty) budowli; '#nazwa' = biuro z `bryly.py`."""
    if k in SIATKI: return SIATKI[k]
    if k.startswith('#'):
        S = Siatka(); los = Los('biura-tn', k)
        if k == '#trojka':
            for n, x in (('soczewka', -52.0), ('petla', 0.0), ('wiazka', 52.0)):
                with S.przesun(x): bryly.BUDUJ[n](S, los.pod(n))
            rz = (155.7, 51.7)
        else: bryly.BUDUJ[k[1:]](S, los); rz = bryly.SPIS[k[1:]][2]
        ob = S.obiekt(k, materialy.daj); V = S.V; tr = S.trojkaty()
    else:
        st, L, G, kl, z, rz, _n, _s = SASIEDZI[k]; ob, el, S, _c = gra.zbuduj('mieszkalne', L, kl, z, styl=st, G=G); V = S.V; tr = S.trojkaty()
    me = ob.data; bpy.data.objects.remove(ob, do_unlink=True); xs, ys, zs = zip(*V)
    SIATKI[k] = (me, rz, max(zs), tr); log('%-14s wys. %5.1f m, %6d trójkątów, zasięg x %.1f…%.1f y %.1f…%.1f' % (k, max(zs), tr, min(xs), max(xs), min(ys), max(ys))); return SIATKI[k]


def postaw(k, x, y, kat=0.0):
    me, rz, h, tr = model(k); ob = bpy.data.objects.new('tmp_' + k, me); bpy.context.scene.collection.objects.link(ob); ob.location = (x, y, 0); ob.rotation_euler = (0, 0, math.radians(kat)); return ob


def usun():
    for o in [o for o in bpy.data.objects if o.name.startswith('tmp_')]: bpy.data.objects.remove(o, do_unlink=True)


def ustaw_tn():
    materialy.ustaw_klatka(3.5); materialy.ustaw_brud(0.3); materialy.ustaw_szklo((0.030, 0.105, 0.115), (0.16, 0.40, 0.40), 0.8)


def rzedy(p):
    """Pas planszy: działki obrócone o KAT na wspólnej linii gruntu; zwraca opis do podpisów."""
    usun(); c, s = math.cos(math.radians(KAT)), math.sin(math.radians(KAT)); x = 0.0; opis = []; pkt = []
    for k in PASY_ROWKI[p]:
        me, (dl, gl), h, tr = model(k); sz = dl * c + gl * s; gb = dl * s + gl * c; cx, cy = x + sz / 2, gb / 2; postaw(k, cx, cy, KAT)
        for sx in (-1, 1):
            for sy in (-1, 1): X = cx + sx * dl / 2 * c - sy * gl / 2 * s; Y = cy + sx * dl / 2 * s + sy * gl / 2 * c; pkt += [(X, Y, 0), (X, Y, h)]
        nazwa, strefa = (bryly.SPIS[k[1:]][1], 'b') if k[1:] in bryly.SPIS and k[0] == '#' else ((k[1:], 'b') if k[0] == '#' else (SASIEDZI[k][6], SASIEDZI[k][7]))
        opis.append(dict(klucz=k, nazwa=nazwa, strefa=strefa, x0=x, x1=x + sz, cx=cx, cy=cy, dl=dl, gl=gl, h=round(h, 1), tr=tr)); x += sz + ODSTEP
    ustaw_tn(); w, hh = scena.kadr_auto(-90.0, EL, pkt, PX, 6.0); e = math.radians(EL)
    # rzut na obraz: x wprost, góra obrazu = y·sin(el) + z·cos(el)
    u = [q[1] * math.sin(e) + q[2] * math.cos(e) for q in pkt]; xs = [q[0] for q in pkt]
    json.dump(dict(px=PX, el=EL, kat=KAT, w=w, h=hh, lewo=min(xs) - 6.0, gora=max(u) + 6.0, budowle=opis), open(os.path.join(OUT, 'pas-%s.json' % p), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


def miasto():
    """Kamera gry z daleka: jedna ulica, trzy strefy obok siebie (mieszkania, biura, handel), front od kamery."""
    usun(); y0 = 0.0; pas = [('m', ['pzw', 'pz2', 'pz3', 'pzw'], ['kw', 'wp', 'dw']), ('b', ['#rama', '#atrium', '#ogrod', '#rama'], ['#trojka']), ('h', ['hz', 'hz2', 'hz', 'hz2'], ['hg', 'hw', 'hk'])]; x = 0.0; opis = []
    for strefa, przod, tyl in pas:
        a = x
        for k in przod: dl, gl = model(k)[1]; postaw(k, x + dl / 2, y0 + gl / 2); x += dl + 0.3
        b = x; szer = sum(model(k)[1][0] for k in tyl); t = a + max(0.0, (b - a - szer) / 2)
        for k in tyl: dl, gl = model(k)[1]; postaw(k, t + dl / 2, y0 + 23.2 + 6 + gl / 2); t += dl + 0.3
        opis.append(dict(strefa=strefa, x0=a, x1=b)); x += 22.0
    for nazwa, (xa, xb, ya, yb, z), kol in (('ulica', (-60, x + 30, -30, -4, 0.02), (0.05, 0.052, 0.056)), ('ulica2', (-60, x + 30, -62, -34, 0.02), (0.05, 0.052, 0.056)), ('pas', (-60, x + 30, -34, -30, 0.05), (0.055, 0.10, 0.030)), ('chodnik', (-60, x + 30, -4, 0.6, 0.06), (0.42, 0.41, 0.39)), ('chodnik2', (-60, x + 30, -80, -62, 0.06), (0.42, 0.41, 0.39)), ('trawa', (-60, x + 30, 0.6, 118, 0.03), (0.055, 0.10, 0.030)),
            ('poprz1', (opis[0]['x1'] + 3, opis[1]['x0'] - 3, -4, 118, 0.08), (0.05, 0.052, 0.056)), ('poprz2', (opis[1]['x1'] + 3, opis[2]['x0'] - 3, -4, 118, 0.08), (0.05, 0.052, 0.056)), ('tylna', (-60, x + 30, 118, 146, 0.02), (0.05, 0.052, 0.056)), ('las', (-60, x + 30, 146, 420, 0.02), (0.045, 0.085, 0.026))):
        me = bpy.data.meshes.new('tmp_' + nazwa); me.from_pydata([(xa, ya, z), (xb, ya, z), (xb, yb, z), (xa, yb, z)], [], [(0, 1, 2, 3)]); m = bpy.data.materials.new('tmp_' + nazwa); m.use_nodes = True
        n = next(q for q in m.node_tree.nodes if q.bl_idname == 'ShaderNodeBsdfPrincipled'); n.inputs['Base Color'].default_value = (*kol, 1); n.inputs['Roughness'].default_value = 0.9; me.materials.append(m); o = bpy.data.objects.new('tmp_' + nazwa, me); bpy.context.scene.collection.objects.link(o)
    ustaw_tn(); px = float(P.get('pxm', 2.6)); szer = x - 22.0; rozdz = (int(szer * px / 2) * 2, int(214 * px / 2) * 2); scena.kadr(-90.0, 50.0, (szer / 2, 62.0, 22.0), px, rozdz); json.dump(dict(px=px, szer=szer, strefy=opis, w=rozdz[0], h=rozdz[1]), open(os.path.join(OUT, 'pas-miasto.json'), 'w', encoding='utf-8'), ensure_ascii=False)


def karty():
    """Każde biuro osobno w kadrze 760 × 640 (skala dobrana do budowli)."""
    for n in P['karty'].split(',') if P.get('karty') else bryly.SPIS:
        usun(); me = model('#' + n)[0]; postaw('#' + n, 0, 0, KAT); c, s = math.cos(math.radians(KAT)), math.sin(math.radians(KAT)); e = math.radians(EL)
        V = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); u = V[:, 0] * c - V[:, 1] * s; v = (V[:, 0] * s + V[:, 1] * c) * math.sin(e) + V[:, 2] * math.cos(e)
        px = min(700 / (u.max() - u.min()), 580 / (v.max() - v.min())); ustaw_tn(); scena.kadr(-90.0, EL, ((u.max() + u.min()) / 2, 0, (v.max() + v.min()) / 2 / math.cos(e)), px, (760, 640))
        for pora in PORY: scena.tryb(pora == 'dzien', materialy.ustaw_noc, studio=True); scena.render(os.path.join(OUT, 'karta-%s-%s.png' % (n, pora)))
        log('karta', n, '%.2f px/m' % px)


sc = scena.przygotuj(PROBKI, grunt=(0.105, 0.11, 0.115)); sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
if 'karty' in PASY: PASY.remove('karty'); karty()
for p in PASY:
    (miasto if p == 'miasto' else lambda: rzedy(p))()
    for pora in PORY:
        scena.tryb(pora == 'dzien', materialy.ustaw_noc, studio=(p != 'miasto')); t = time.time(); scena.render(os.path.join(OUT, 'pas-%s-%s.png' % (p, pora))); log('pas %s %s: %.1f s' % (p, pora, time.time() - t))
if P.get('zapisz'): bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'sylwetki.blend'))
log('KONIEC')
