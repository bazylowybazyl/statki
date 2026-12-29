# MODEL STOCZNI DO GRY: ta sama scena co w renderach, uproszczona do trzech poziomów, podzielona na strefy i z wypieczonym światłem lamp.
#   blender -b -t 6 --factory-startup --python-exit-code 1 --python scripts/blender/stocznia_wojskowa/gra.py -- etap=siatki      (bryły, poziomy, lampy → .tmp/stocznia-wojskowa/gra/)
#   … -- etap=wypiek [probki=256]                                                                                               (światło w wierzchołkach)
# Potem `node scripts/stocznia-w-gry.mjs` pakuje plik gry i pole zderzeń. Osie wyniku: metry od początku stoczni (x wzdłuż obwodu, b ku kosmosowi, z w górę), dla obrazu zgięte po obręczy.
# Poziomy: 0 — do kilku kilometrów, 1 — z sąsiedniego miejsca portu, 2 — sylwetka. Sprzęt gniazda gracza (uchwyty, ramiona, przewód) nie wchodzi: w grze rusza się i ma go dok (`src/3d/dok/`).
import json
import sys
import time
from pathlib import Path

T0 = time.time(); sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np
import bpy
import warsztat
from warsztat import Blokada, MiejsceBudowy, WY
from miary import *
from scena import Scena
import tworzywa_w as T
import okrety

arg = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:]); CEL = WY / 'gra'; CEL.mkdir(parents=True, exist_ok=True)
def log(*a): print(f'[gra {time.time() - T0:6.1f} s]', *a, flush=True)


class Miejsce(MiejsceBudowy):
    def _pamiec(self): super()._pamiec(fiz=2.8, razem=6.5)


# ── Paleta: tworzywo projektu → [rodzaj wzoru, barwa, chropowatość, metal, świecenie RGB, podział płyt w metrach] ──
GLADKIE, PORCELANA, GRANAT_, POSADZKA_, SCIANA_, STEROWNIA_, PASY, OKRET = range(8)
BIEL, CIEN, GR, GF, ST = (.66, .625, .56), (.44, .415, .37), (.050, .082, .150), (.050, .058, .074), (.20, .215, .235)
def _e(barwa, moc): return tuple(c * moc for c in barwa)
PALETA = {
    T.PORC: (PORCELANA, (.655, .595, .505), .42, 0, None, 1000), T.PORC_C: (PORCELANA, (.47, .425, .36), .5, 0, None, 1000), T.GRANAT: (GRANAT_, (.060, .095, .165), .4, .3, None, 1000), T.GRAFIT: (GRANAT_, (.052, .061, .078), .45, .3, None, 1000), T.PORC_G: (PORCELANA, (.735, .685, .600), .34, 0, None, 1000), T.STAL: (GRANAT_, ST, .36, .7, None, 1000),
    T.ZLOTO: (GLADKIE, (.80, .56, .25), .42, .8, None, 0), T.RURA: (GRANAT_, (.185, .150, .115), .36, .6, None, 90), T.CHLODNICA: (GRANAT_, (.08, .095, .12), .42, .4, None, 60), T.POKLAD: (POSADZKA_, (.30, .275, .235), .5, 0, None, 900), T.MIEDZ: (GLADKIE, (.62, .30, .15), .4, .8, None, 0), T.TECH: (SCIANA_, (.13, .138, .155), .46, .4, None, 300),
    T.CIEPLA: (GLADKIE, (0, 0, 0), .5, 0, _e((1.0, .66, .32), 2.6), 0), T.CICHA: (GLADKIE, (0, 0, 0), .5, 0, _e((1.0, .60, .26), .9), 0), T.TURKUS: (GLADKIE, (0, 0, 0), .5, 0, _e((.10, .74, .86), 1.6), 0), T.LAMPA: (GLADKIE, (0, 0, 0), .5, 0, _e((1.0, .72, .42), 6.0), 0),
    T.PANC: (PORCELANA, BIEL, .42, 0, None, 220), T.PANC_C: (PORCELANA, CIEN, .5, 0, None, 220), T.PANC_S: (PORCELANA, BIEL, .4, 0, None, 48), T.PANC_CS: (PORCELANA, CIEN, .5, 0, None, 48), T.PANC_M: (PORCELANA, BIEL, .4, 0, None, 7),
    T.GRANAT_D: (GRANAT_, GR, .38, .3, None, 220), T.GRANAT_S: (GRANAT_, GR, .38, .3, None, 48), T.GRANAT_M: (GRANAT_, GR, .38, .3, None, 7), T.GRAFIT_D: (GRANAT_, GF, .45, .3, None, 220), T.GRAFIT_S: (GRANAT_, GF, .45, .3, None, 48), T.GRAFIT_M: (GRANAT_, GF, .45, .3, None, 7),
    T.STAL_D: (GRANAT_, ST, .34, .7, None, 160), T.STAL_S: (GRANAT_, ST, .34, .7, None, 36), T.STAL_M: (GRANAT_, (.27, .285, .305), .32, .8, None, 6), T.ZLOTO_S: (GLADKIE, (.80, .56, .25), .40, .8, None, 0),
    T.POSADZKA: (POSADZKA_, (.16, .165, .175), .48, .3, None, 300), T.POSADZKA_S: (POSADZKA_, (.135, .145, .165), .48, .3, None, 24), T.MINIA: (GRANAT_, (.33, .125, .062), .55, .1, None, 80), T.ZOLTY: (GRANAT_, (.78, .40, .045), .42, .1, None, 160), T.ZOLTY_M: (PASY, (.78, .42, .05), .45, .1, None, 1.2),
    T.ROBOCZA: (GLADKIE, (0, 0, 0), .5, 0, _e((.92, .95, 1.0), 9.0), 0), T.LUK: (GLADKIE, (0, 0, 0), .5, 0, _e((.55, .78, 1.0), 40.0), 0), T.CZERWONA: (GLADKIE, (0, 0, 0), .5, 0, _e((1.0, .10, .05), 3.0), 0), T.ZIELONA: (GLADKIE, (0, 0, 0), .5, 0, _e((.10, 1.0, .35), 2.0), 0), T.BIALA_SLABA: (GLADKIE, (0, 0, 0), .5, 0, _e((1.0, .90, .74), 2.2), 0),
    T.STEROWNIA: (STEROWNIA_, (.03, .04, .055), .18, .3, _e((1.0, .68, .38), .6), 55), T.STEROWNIA_S: (STEROWNIA_, (.03, .04, .055), .18, .3, _e((1.0, .68, .38), .6), 12), T.GUMA: (GLADKIE, (.018, .020, .024), .55, 0, None, 0), T.ZLOTA_LINIA: (GLADKIE, (0, 0, 0), .5, 0, _e((1.0, .58, .17), 3.0), 0), T.TURKUS_LINIA: (GLADKIE, (0, 0, 0), .5, 0, _e((.10, .74, .86), 1.8), 0),
    T.SCIANA: (SCIANA_, (.115, .125, .145), .48, .4, None, 220), T.MIEDZ_S: (GLADKIE, (.62, .29, .145), .36, .85, None, 0), T.SZKLO: (GLADKIE, (.010, .018, .028), .08, .2, None, 0)}

# ── Co zostaje na poziomach 0, 1, 2. Liczba do 1: ułamek trójkątów. 2–45: kąt [°], poniżej którego sąsiednie ścianki zlewają się w jedną (bryły projektu nie tracą wtedy kształtu, a zwykłe
# upraszczanie rozrywało żebra i wręgi). Większa: liczba trójkątów. Zero: nie ma go tam. ──
UDZIAL = {'augusta': (38000, 10000, 2200), 'aquila': (43000, 11000, 2400), 'pancernik': (19000, 5000, 900), 'niszczyciel': (8000, 2000, 300), 'velox': (7000, 1800, 260), 'tnGlowna': (.065, .022, .005), 'tnBateria': (.060, .018, 0), 'tnDzialko': (.22, .05, 0), 'mysliwiec': (.20, 0, 0),
    'szpon': (9, .08, .020), 'kula-wielka': (.28, .07, .035), 'baszta-rog': (.34, .07, .035), 'jarzmo-wielkie': (.5, .12, .02), 'statek': (.40, .10, .012), 'palec': (2, .2, 0), 'wręgi Augusty': (28, .06, .014), 'konstrukcja Augusty': (9, .13, .02), 'gniazdo N1': (1.4, .20, .02), 'gniazdo N': (10, .14, .02), 'łuki spawalnicze': (1, .5, 0), 'dok21': (.5, .1, 0), 'posadzka basenu': (4, 4, 4)}
RESZTA = (5, .13, .045)
OKRETY_Z_GRY = ('augusta', 'aquila', 'pancernik', 'niszczyciel', 'velox')
#: na poziomach 1 i 2 znikają osobne kawałki mniejsze niż tyle [m]
DROBNE = (0, 13.0, 80.0)
POMIJANE = ('rama', 'pas-szeroki', 'koryto kanału', 'ściany kanału', 'port za stocznią')
GNIAZDO = ((-6.63, -5.83), (5.93, 6.47), (-.26, .34))
KRESY_X, KRES_B = (-5.83, -1.90, 2.15), 4.62


def udzial(nazwa):
    for k, w in UDZIAL.items():
        if nazwa == k: return w
    for k, w in UDZIAL.items():
        if nazwa.startswith(k): return w
    return RESZTA


class Spis:
    """Tworzywa z projektu dostają swój numer, farby okrętów i barwy wierzchołków modeli z gry łączą się w najbliższe z dotychczasowych."""
    def __init__(self, zestaw):
        self.w, self.nr = [], {}
        for k, p in PALETA.items(): self.nr[zestaw[k].name] = self._nowy(p)
    def _nowy(self, p): self.w.append(p); return len(self.w) - 1
    def farba(self, rodzaj, barwa, szorst, metal, em):
        e = em if em is not None and max(em) > .02 else None; klucz = np.array([*np.sqrt(np.maximum(barwa, 0)), szorst * .4, metal * .5]); naj, d0 = None, .055
        for i, p in enumerate(self.w):
            if p[0] != rodzaj or (p[4] is None) != (e is None): continue
            d = np.linalg.norm(klucz - [*np.sqrt(np.maximum(p[1], 0)), p[2] * .4, p[3] * .5]) if e is None else np.linalg.norm(np.sqrt(e) - np.sqrt(p[4]))
            if d < d0: naj, d0 = i, d
        if naj is None: naj = self._nowy((rodzaj, tuple(barwa), szorst, metal, None if e is None else tuple(e), 0))
        if len(self.w) > 255: raise SystemExit('paleta: za dużo tworzyw')
        return naj
    def materialu(self, m):
        if m.name in self.nr: return self.nr[m.name]
        if 'modele gry' in m.name: raise SystemExit('model z gry bez barw: ' + m.name)
        b = m.node_tree.nodes.get('Principled BSDF'); w = lambda n: b.inputs[n].default_value; moc = float(w('Emission Strength')); e = [c * moc for c in w('Emission Color')[:3]]; self.nr[m.name] = self.farba(OKRET, tuple(w('Base Color')[:3]), float(w('Roughness')), float(w('Metallic')), e if moc > .02 else None); return self.nr[m.name]


def zabarwiona(me, spis):
    """Modele ringu z gry mają barwę i kod powierzchni w wierzchołkach (umowa ringu). Przed uproszczeniem każda ściana dostaje za to tworzywo z palety, bo upraszczanie gubi barwy wierzchołków."""
    if not any(m and 'modele gry' in m.name for m in me.materials): return me
    a = me.attributes['Color']; assert a.domain == 'POINT', me.name; C = np.empty(4 * len(a.data), 'f4'); a.data.foreach_get('color', C); C = C.reshape(-1, 4); v = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', v); od, ile = np.empty(len(me.polygons), int), np.empty(len(me.polygons), int); me.polygons.foreach_get('loop_start', od); me.polygons.foreach_get('loop_total', ile)
    C = np.add.reduceat(C[v], od, axis=0) / ile[:, None]; C = np.round(C * [24, 24, 24, 100]) / [24, 24, 24, 100]; uz, gdzie = np.unique(C, axis=0, return_inverse=True); nr = []
    for r, g, b, kod in uz:
        if kod >= .55: moc = (.64 if kod < .77 else 1.9) + (1.0 if kod > .98 else 0); nr.append(spis.farba(GLADKIE, (0, 0, 0), .5, 0, (r * moc, g * moc, b * moc)))
        elif abs(kod - .26) < .012: nr.append(spis.nr[T_STEROWNIA])
        else: mos = abs(kod - .17) < .03; nr.append(spis.farba(OKRET, (r, g, b), .30 if mos else .48, .85 if mos else 0, None))
    nr = np.array(nr)[gdzie.ravel()]; q = me.copy(); q.materials.clear(); uzyte = np.unique(nr)
    for k in uzyte: n = f'farba-{k}'; m = bpy.data.materials.get(n) or bpy.data.materials.new(n); spis.nr[m.name] = int(k); q.materials.append(m)
    q.polygons.foreach_set('material_index', np.searchsorted(uzyte, nr).astype('i4')); return q


def bez_wnetrza(me):
    """Okręty z gry mają pod poszyciem całe wnętrze. Zostaje to, do czego dochodzi światło z zewnątrz (zasłanianie otoczenia policzone na karcie)."""
    sc = bpy.context.scene; ukryte = [(o, o.hide_render) for o in sc.collection.all_objects]; [setattr(o, 'hide_render', True) for o, _ in ukryte]; o = bpy.data.objects.new('_ao', me.copy()); sc.collection.objects.link(o); o.scale = (100, 100, 100) if max(o.dimensions) < 50 else (1, 1, 1); bpy.context.view_layer.update(); w = sc.world or bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = max(o.dimensions) * 2
    q = o.data; a = q.attributes.new('ao', 'FLOAT_COLOR', 'POINT'); q.attributes.active_color = a; [p.select_set(False) for p in bpy.context.selected_objects]; o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type='AO', target='VERTEX_COLORS'); k = np.empty(4 * len(q.vertices), 'f4'); a.data.foreach_get('color', k); k = k[::4]
    import bmesh
    b = bmesh.new(); b.from_mesh(q); b.faces.ensure_lookup_table(); zle = [f for f in b.faces if max(k[v.index] for v in f.verts) < .035]; n = len(b.faces); bmesh.ops.delete(b, geom=zle, context='FACES'); b.to_mesh(q); b.free(); q.attributes.remove(q.attributes['ao']); bpy.data.objects.remove(o); [setattr(p, 'hide_render', h) for p, h in ukryte]; log(me.name, 'trójkątów', n, 'widocznych z zewnątrz', len(q.polygons)); return q


def bez_drobnych(P, bok):
    """Maska trójkątów, które należą do kawałka większego niż `bok`."""
    n = len(P); _, nr = np.unique(np.round(P.reshape(-1, 3) * 2e3).astype(np.int64), axis=0, return_inverse=True); T_ = nr.reshape(n, 3); r = np.arange(nr.max() + 1)
    while True:                                                                                                                    # zlewanie numerów do najmniejszego w kawałku
        m = r[T_].min(1); s_ = r.copy(); [np.minimum.at(s_, T_[:, i], m) for i in range(3)]; s_ = s_[s_]
        if (s_ == r).all(): break
        r = s_
    k = r[T_[:, 0]]; lo, hi = np.full((len(r), 3), 1e9), np.full((len(r), 3), -1e9); np.minimum.at(lo, k, P.min(1)); np.maximum.at(hi, k, P.max(1)); return (np.linalg.norm(hi - lo, axis=1) > bok)[k]


def poziom(me, ile, spis):
    """Siatka Blendera → (P [n, 3, 3], N [n, 3, 3], tworzywo [n]) po uproszczeniu do ułamka `ile` trójkątów."""
    if ile <= 0: return None
    tylko = me; pelne = len(me.polygons); zlej = ile if 1 < ile <= 45 else 0; ile = min(1.0, ile / pelne) if ile > 45 else 1.0 if zlej else ile
    if ile < 1 or zlej:
        o = bpy.data.objects.new('_u', me); bpy.context.scene.collection.objects.link(o); r = max(np.ptp(np.array(o.bound_box), 0).max(), 1e-6); s = o.modifiers.new('s', 'WELD'); s.merge_threshold = r * 2e-6; d = o.modifiers.new('d', 'DECIMATE'); d.ratio = ile; d.use_collapse_triangulate = True
        if zlej: d.decimate_type = 'DISSOLVE'; d.angle_limit = np.radians(zlej); d.delimit = {'MATERIAL', 'SHARP'}
        dg = bpy.context.evaluated_depsgraph_get(); dg.update(); tylko = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg); bpy.data.objects.remove(o)
        if 'custom_normal' in tylko.attributes: tylko.attributes.remove(tylko.attributes['custom_normal'])
        tylko.polygons.foreach_set('use_smooth', np.ones(len(tylko.polygons), bool)); tylko.set_sharp_from_angle(angle=np.radians(38))
    tylko.calc_loop_triangles(); n = len(tylko.loop_triangles)
    if not n: return None
    v, l, m = np.empty(3 * n, int), np.empty(3 * n, int), np.empty(n, int); tylko.loop_triangles.foreach_get('vertices', v); tylko.loop_triangles.foreach_get('loops', l); tylko.loop_triangles.foreach_get('material_index', m)
    P = np.empty(3 * len(tylko.vertices), 'f4'); tylko.vertices.foreach_get('co', P); N = np.empty(3 * len(tylko.loops), 'f4'); tylko.corner_normals.foreach_get('vector', N); P, N = P.reshape(-1, 3)[v].reshape(n, 3, 3).astype(float), N.reshape(-1, 3)[l].reshape(n, 3, 3).astype(float)
    nr = np.array([spis.materialu(x) for x in tylko.materials])[np.clip(m, 0, len(tylko.materials) - 1)]
    if tylko is not me: bpy.data.meshes.remove(tylko)
    return P, N, nr


def strefa(S, nazwa):
    """Numer strefy ze środków trójkątów [km]: 0 — gniazdo gracza z bliska, dalej cztery pasy wzdłuż ringu, każdy z grzbietem (parzyste) i basenem."""
    x, b, z = S.T; k = 1 + 2 * np.digitize(x, KRESY_X) + (b > KRES_B)
    if nazwa.startswith(('gniazdo N1', 'palec', 'niszczyciel', 'N1', 'GNIAZDO', 'kaptur')): k[(x > GNIAZDO[0][0]) & (x < GNIAZDO[0][1]) & (b > GNIAZDO[1][0]) & (b < GNIAZDO[1][1]) & (z > GNIAZDO[2][0]) & (z < GNIAZDO[2][1])] = 0
    return k


def scena():
    """Stocznia bez portu, kanału i ruchu: to wszystko jest już w grze."""
    import pirs, grzbiet, basen, pochylnia, brama, kanal, zycie
    from bryly import Bufor
    s = Scena((0.0, 0.0, 0.0)); s.stoi = None
    for m in (pirs, grzbiet, basen, pochylnia, brama): m.zbuduj(s, **({'gracz': False} if m is pirs else {})); log(m.__name__, len(s.kol.objects))
    B = Bufor(); kanal.przystan(B, s); s.dodaj('przystań', B); B = Bufor(); kanal.zaplecze(B, s); s.dodaj('zaplecze', B); zycie.nabrzeze(s); log('pokład'); return s


def siatki():
    global T_STEROWNIA
    import wypiek; wypiek.cycles(24)
    s = scena(); T_STEROWNIA = s.mat[T.STEROWNIA_S].name; spis = Spis(s.mat); grupy = {}; dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    for o in s.kol.objects:
        n = o.data.name if o.type == 'MESH' else ''
        if n and not n.startswith(POMIJANE): grupy.setdefault(o.data, []).append(np.array(o.matrix_world))
    ile = {k: [] for k in (0, 1, 2)}; opis = []
    for me, Ms in list(grupy.items()):
        u = udzial(me.name); wiersz = [me.name, len(Ms)]; zr = bez_wnetrza(me) if me.name.split('.')[0] in OKRETY_Z_GRY else zabarwiona(me, spis); skala = np.linalg.norm(Ms[0][:3, 0]) * 1000
        for k in ile:
            w = poziom(zr, u[k], spis)
            if w is not None and k: ok = bez_drobnych(w[0], DROBNE[k] / skala); w = tuple(q[ok] for q in w) if ok.any() else None
            wiersz.append(0 if w is None else len(w[2]))
            if w is None: continue
            for M in Ms:
                P = w[0] @ M[:3, :3].T + M[:3, 3]; R = M[:3, :3] / np.linalg.norm(M[:3, :3], axis=0); N = w[1] @ R.T; f = np.linalg.det(M[:3, :3]) < 0; P, N = (P[:, ::-1], N[:, ::-1]) if f else (P, N); ile[k].append((P, N, w[2], strefa(P.mean(1), me.name)))
        opis.append(wiersz)
    for w in sorted(opis, key=lambda q: -q[1] * q[2])[:40]: log(f'{w[0]:28s} ×{w[1]:3d}', [w[1] * q for q in w[2:]])
    wy = {}
    for k, L in ile.items():
        P, N, M, S = (np.concatenate(q) for q in zip(*L)); P = P * 1000.0; pole = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1); ok = pole > (1e-4, .5, 20)[k]; P, N, M, S = P[ok], N[ok], M[ok], S[ok]; N /= np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-9)
        wy[f'P{k}'], wy[f'N{k}'], wy[f'M{k}'], wy[f'S{k}'] = P.astype('f4'), N.astype('f4'), M.astype('u1'), S.astype('u1'); log('poziom', k, 'trójkątów', len(M), np.bincount(S).tolist())
    np.savez(CEL / 'siatki.npz', **wy)
    lampy = []
    for o in s.kol.objects:
        if o.type != 'LIGHT': continue
        l = o.data; lampy.append(dict(rodzaj=l.type, M=np.array(o.matrix_world).tolist(), moc=l.energy, barwa=list(l.color), a=getattr(l, 'size', 0), b=getattr(l, 'size_y', 0), kat=getattr(l, 'spread', 0), r=l.shadow_soft_size if l.type == 'POINT' else 0))
    (CEL / 'opis.json').write_text(json.dumps(dict(paleta=[dict(rodzaj=p[0], barwa=list(p[1]), szorst=p[2], metal=p[3], em=None if p[4] is None else list(p[4]), plyta=p[5]) for p in spis.w], lampy=lampy, slonce=list(SLONCE), bryly=opis), ensure_ascii=False), encoding='utf-8'); log('paleta', len(spis.w), 'lamp', len(lampy), 'Słońce', SLONCE)


if __name__ == '__main__':
    with Miejsce(ile=1, log=log):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        if arg.get('etap', 'siatki') == 'siatki': siatki()
        else: import wypiek; wypiek.wypiek(CEL, arg, log)
