# -*- coding: utf-8 -*-
"""Rendery planszy rezydencji: karty (każda osobno) i ulica na zboczu wśród zwykłych domów Terra Novy.

  blender --factory-startup -b -t 2 --python scripts/blender/rezydencje-tn/rezydencje_render.py -- <katalog> [co=karty,ulica] [kier=willa,palac,tarasy,dyski] [rz=S,M,L] [pory=dzien,noc] [probki=16] [px=6]
  python scripts/blender/rezydencje-tn/rezydencje_sklad.py <katalog>
"""
import json
import math
import os
import sys
import time
import bpy
import numpy as np
TU = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.abspath(os.path.join(TU, '..', '..', '..'))
sys.path[:0] = [TU, os.path.join(TU, '..', 'biura-miasta'), os.path.join(REPO, '.tmp', 'blender', 'generator-budynkow')]
from gb import gra, materialy, scena  # noqa: E402
from gb.siatka import Los, Siatka  # noqa: E402
import materialy_biur  # noqa: E402
import rezydencje as Z  # noqa: E402
materialy_biur.dodaj()

A = sys.argv[sys.argv.index('--') + 1:]; OUT = os.path.abspath(A[0]); P = dict(a.split('=', 1) for a in A[1:]); os.makedirs(OUT, exist_ok=True); T0 = time.time()
CO = P.get('co', 'karty,ulica').split(','); KIER = P.get('kier', 'willa,palac,tarasy,dyski').split(','); RZ = P.get('rz', 'S,M,L').split(','); PORY = P.get('pory', 'dzien,noc').split(','); PROBKI = int(P.get('probki', 16)); PX = float(P.get('px', 6))
STOK = 0.14          # nachylenie zbocza na planszy (grunt rośnie od ulicy)
DOMY = {'sz24': ('terranova-szereg', 24, None, 'd', 2, (29.2, 23.2)), 'sz32': ('terranova-szereg', 32, None, 'd', 1, (37.2, 23.2)), 'sz44': ('terranova-szereg', 44, None, 'd', 1, (49.2, 23.2)), 'pz24': ('terranova', 24, None, 'n', 2, (29.2, 23.2)),
        'pz32': ('terranova', 32, None, 'n', 3, (37.2, 23.2)), 'pz44': ('terranova', 44, None, 'n', 1, (49.2, 23.2)), 'kw': ('terranova-kwartal', 72.8, 72.8, 'n', 1, (77.7, 77.7)), 'kw2': ('terranova-kwartal', 72.8, 72.8, 'n', 2, (77.7, 77.7))}
SIATKI = {}


def log(*a): print('REZ %6.1f s |' % (time.time() - T0), *a, flush=True)


def ustaw_tn(): materialy.ustaw_klatka(3.5); materialy.ustaw_brud(0.3); materialy.ustaw_szklo((0.030, 0.105, 0.115), (0.16, 0.40, 0.40), 0.8)


def siatka(k):
    if k in SIATKI: return SIATKI[k]
    if isinstance(k, tuple): S = Siatka(); Z.buduj(S, *k, Los('rezydencje-tn', *k)); ob = S.obiekt('rez_%s_%s' % k, materialy.daj); rz = Z.RZUTY[k[1]][:2]
    else: st, L, G, kl, z, rz = DOMY[k]; ob, _e, S, _c = gra.zbuduj('mieszkalne', L, kl, z, styl=st, G=G)
    me = ob.data; bpy.data.objects.remove(ob, do_unlink=True); V = np.array(S.V); wys = V[:, 2].max(); SIATKI[k] = (me, rz, float(wys), S.trojkaty())
    g = V[V[:, 2] > -0.01]; log('%-20s wys. %5.1f m, %6d tr., x %.1f…%.1f y %.1f…%.1f' % (k, wys, S.trojkaty(), g[:, 0].min(), g[:, 0].max(), g[:, 1].min(), g[:, 1].max())); return SIATKI[k]


def postaw(k, x, y, z=0.0, kat=0.0): ob = bpy.data.objects.new('tmp_', siatka(k)[0]); bpy.context.scene.collection.objects.link(ob); ob.location = (x, y, z); ob.rotation_euler = (0, 0, math.radians(kat)); return ob


def usun():
    for o in [o for o in bpy.data.objects if o.name.startswith('tmp_')]: bpy.data.objects.remove(o, do_unlink=True)


def material(nazwa, kol, szorst=0.9):
    m = bpy.data.materials.get('t_' + nazwa) or bpy.data.materials.new('t_' + nazwa); m.use_nodes = True; n = next(q for q in m.node_tree.nodes if q.bl_idname == 'ShaderNodeBsdfPrincipled'); n.inputs['Base Color'].default_value = (*kol, 1); n.inputs['Roughness'].default_value = szorst; return m


def pole(nazwa, V, F, kol):
    me = bpy.data.meshes.new('tmp_' + nazwa); me.from_pydata(V, [], F); me.materials.append(material(nazwa, kol)); o = bpy.data.objects.new('tmp_' + nazwa, me); bpy.context.scene.collection.objects.link(o); return o


def teren(x0, x1, y0, y1, rowne, kol=(0.062, 0.115, 0.034), krok=1.0, skarpa=1.3):
    """Zbocze z wciętymi działkami: rowne = [(xa, xb, ya, yb, z)]. Tylko wykop od strony stoku (skarpa 1 : `skarpa`), bez nasypu od ulicy: tam stoi mur modelu."""
    def h(x, y):
        z = STOK * max(0.0, y)
        for a, b, c, d, zz in rowne:
            z = min(z, zz + max(0.0, max(a - x, x - b, c - y, y - d) - 0.3) * skarpa)
        return z
    nx, ny = int((x1 - x0) / krok), int((y1 - y0) / krok); V = [(x0 + i * krok, y0 + j * krok, h(x0 + i * krok, y0 + j * krok)) for j in range(ny + 1) for i in range(nx + 1)]; F = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
    pole('trawa', V, F, kol); return h


def poziom(k, yy, gl):
    """Wysokość podłogi na zboczu: zwykły dom na środku działki (jak w grze), rezydencja S i M przy górnej krawędzi, L na działce wyrównanej."""
    return STOK * yy if not isinstance(k, tuple) or k[1] == 'L' else STOK * (yy + gl / 2)


def renderuj(nazwa, studio):
    for pora in PORY: scena.tryb(pora == 'dzien', materialy.ustaw_noc, studio=studio); t = time.time(); scena.render(os.path.join(OUT, '%s-%s.png' % (nazwa, pora))); log(nazwa, pora, '%.1f s' % (time.time() - t))


def karty(kat=30.0, el=40.0, w=880, h=640):
    """Każda rezydencja osobno, na małym wycinku zbocza (widać własne mury), kamera z ukosa."""
    c, s, e = math.cos(math.radians(kat)), math.sin(math.radians(kat)), math.radians(el); grunt = bpy.data.objects['gb_grunt']; grunt.hide_render = True
    for ki in KIER:
        for r in RZ:
            usun(); me, (dl, gl), wys, _t = siatka((ki, r)); Y = 90.0; z0 = poziom((ki, r), Y, gl); os = bpy.data.objects.new('tmp_os', None); bpy.context.scene.collection.objects.link(os)
            teren(-120, 120, 10, 200, [(-dl / 2, dl / 2, Y - gl / 2, Y + gl / 2, z0 - 0.02)] if r == 'L' else []); postaw((ki, r), 0, Y, z0)
            for o in [o for o in bpy.data.objects if o.name.startswith('tmp_') and o is not os]: o.parent = os
            os.rotation_euler = (0, 0, math.radians(kat)); dol = STOK * (Y - gl / 2) - z0 - 0.6
            pkt = [(x * c - (Y + y) * s, x * s + (Y + y) * c, z0 + z) for x, y in ((-dl / 2, -gl / 2), (dl / 2, -gl / 2), (dl / 2, gl / 2), (-dl / 2, gl / 2)) for z in (dol if y < 0 else 0.0, wys)]
            u = [q[0] for q in pkt]; v = [q[1] * math.sin(e) + q[2] * math.cos(e) for q in pkt]; px = min((w - 70) / (max(u) - min(u)), (h - 60) / (max(v) - min(v))); ustaw_tn()
            scena.kadr(-90.0, el, ((max(u) + min(u)) / 2, 0, (max(v) + min(v)) / 2 / math.cos(e)), px, (w, h)); renderuj('karta-%s-%s' % (ki, r), True); log('karta', ki, r, '%.2f px/m' % px)
    grunt.hide_render = False


def cokol(x, y, z, dl, gl):
    """Zwykły dom na zboczu: kamienny cokół jak w grze (od podłogi do najniższego punktu rzutu)."""
    a, b, d = dl / 2 - 0.35, gl / 2 - 0.35, STOK * (y - gl / 2) - 0.8; V = [(x + sx * a, y + sy * b, q) for q in (d, z + 0.04) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; pole('cokol', V, [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)], (0.41, 0.385, 0.345))


def ulica():
    """Kierunek w dzielnicy: rząd przy ulicy z rezydencjami S i M między zwykłymi domami, za nim L obok zwykłych kwartałów. Zbocze rośnie od ulicy."""
    for ki in KIER:
        usun(); x = 0.0; miejsca = []; y = 11.6; glab = 23.2 + 7.0
        for k in ('sz32', (ki, 'S'), 'pz44', (ki, 'M'), 'sz44', 'sz24', 'pz24'): dl, gl = siatka(k)[1]; miejsca.append((k, x + dl / 2, y, dl, gl)); x += dl + 0.1
        szer = x; L0 = 156.4
        for k, xx in (('kw', 38.9), ('kw2', 117.0), ((ki, 'L'), L0 + 38.9)): dl, gl = siatka(k)[1]; miejsca.append((k, xx, glab + gl / 2, dl, gl))
        for i, k in enumerate(('pz32', 'sz32', 'pz32')): miejsca.append((k, 254.0, glab + 11.6 + i * 27.2, 37.2, 23.2))
        for k, xx, yy, dl, gl in miejsca:
            z = poziom(k, yy, gl); postaw(k, xx, yy, z)
            if not isinstance(k, tuple): cokol(xx, yy, z, dl, gl)
        za = -60.0; zb = szer + 60.0; Lx, Ly = L0 + 38.9, glab + 38.85; teren(za, zb, 0.0, 260.0, [(Lx - 38.85, Lx + 38.85, glab, glab + 77.7, STOK * Ly - 0.02)])
        for nazwa, ya, yb, kol, dz in (('alejka', 24.2, 28.4, (0.33, 0.32, 0.30), 0.06), ('ulica2', 116.0, 130.0, (0.05, 0.052, 0.056), 0.06)): pole(nazwa, [(za, ya, STOK * ya + dz), (zb, ya, STOK * ya + dz), (zb, yb, STOK * yb + dz), (za, yb, STOK * yb + dz)], [(0, 1, 2, 3)], kol)
        for nazwa, ya, yb, kol, z in (('chodnik', -4.5, 0.02, (0.42, 0.41, 0.39), 0.02), ('ulica', -120.0, -4.5, (0.05, 0.052, 0.056), -0.1)): pole(nazwa, [(za, ya, z), (zb, ya, z), (zb, yb, z), (za, yb, z)], [(0, 1, 2, 3)], kol)
        e = math.radians(45.0); bpy.data.objects['gb_grunt'].hide_render = True; gora = max((yy + gl / 2) * math.sin(e) + (poziom(k, yy, gl) + siatka(k)[2]) * math.cos(e) for k, xx, yy, dl, gl in miejsca); dol = -12.0 * math.sin(e)
        w, h = int((szer + 14) * PX / 2) * 2, int((gora - dol + 6) * PX / 2) * 2; ustaw_tn(); scena.kadr(-90.0, 45.0, (szer / 2, 0, (gora + dol + 6) / 2 / math.cos(e)), PX, (w, h)); renderuj('ulica-' + ki, False)
        json.dump(dict(px=PX, w=w, h=h, szer=szer, dol=dol, gora=gora + 6, miejsca=[dict(k=('-'.join(k) if isinstance(k, tuple) else k), x=a, y=b, dl=d, gl=g) for k, a, b, d, g in miejsca]), open(os.path.join(OUT, 'ulica-%s.json' % ki), 'w', encoding='utf-8'))


sc = scena.przygotuj(PROBKI); sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
if 'karty' in CO: karty()
if 'ulica' in CO: ulica()
log('KONIEC')
