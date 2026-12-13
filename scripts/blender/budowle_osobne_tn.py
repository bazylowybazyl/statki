# Budowle OSOBNE city buildera (usługi i media: stacja mediów, magazyn, elektrownia, komisariat, straż, szpital…) z paczki
# modelarza (`oddanie/<nr>-<nazwa>/<nazwa>.glb` + `<nazwa>-lod1.glb` + `<nazwa>.json`, materiały Principled o nazwach ról —
# zlecenie `.tmp/paczka-budynki-tn/CZYTAJ-NAJPIERW.md`) → UMOWA tn-1 strony budowy (`dema/budowa-miasta/budowleTn.js`):
# węzły `lod0` / `lod1`, atrybuty uv (metry), uv1 (moduł 0..1 tafli), COLOR_0 (barwa × 0,5 | AO), `_rola` (rola, id), `_par`.
#
#   blender --factory-startup -b --python scripts/blender/budowle_osobne_tn.py -- <folder oddania> <katalog wyjścia>
#           [ao=1] [probki=32] [tylko=magazyn,szpital]
#
# Wynik: `<katalog>/tn-bo-<nazwa>.glb` + `.json` i spis `spis-osobne.json` (dopisywany — przebieg z `tylko=` zostawia resztę).
# Barwy ról jak w fabrykach i blokach tn-1 (pomiar COLOR_0 w `tn2/`), nie z materiałów paczki — te są dobrane pod render
# EEVEE i w grze odstawałyby od zabudowy stref; odcienie `okladzina-2` / `-3` zostają jako stosunek do `okladzina`.
import bpy, sys, os, re, json, glob, math, time, hashlib
import numpy as np
from mathutils import Vector

A = sys.argv[sys.argv.index('--') + 1:]
ZRODLO = os.path.abspath(A[0]); OUT = os.path.abspath(A[1]); P = dict(a.split('=', 1) for a in A[2:])
AO = int(P.get('ao', 1)); PROBKI = int(P.get('probki', 32)); AO_DYST = float(P.get('aodyst', 2.5))
TYLKO = set(P['tylko'].split(',')) if P.get('tylko') else None
os.makedirs(OUT, exist_ok=True)
T0 = time.time()
def log(*a): print('BO %6.1f s |' % (time.time() - T0), *a, flush=True)

# paleta umowy tn-1 (`PALETA_TN` w `materialTn.js`, kolejność = numer roli)
PALETA = ('okladzina', 'wneka', 'grafit', 'zloto', 'okno', 'okno-klatka', 'dach', 'nawierzchnia', 'urzadzenia', 'meble', 'panel-pv', 'swiatlo',
          'szklo', 'drzwi', 'swietlik', 'zielen', 'ekran', 'szyld', 'neon-cyjan', 'neon-magenta', 'neon-koral', 'neon-zloto', 'witryna',
          'okno-biuro', 'zar', 'para', 'lampa-ostrz', 'tasma', 'szklo-hali', 'plama', 'pasy')
R = {n: i for i, n in enumerate(PALETA)}

# barwy ról (liniowo) — średnie COLOR_0 × 2 fabryk `tn-f*` i bloków `tn-pz` (2026-12-12)
OKL = (0.99, 0.84, 0.66)
GRAFIT = (0.082, 0.088, 0.096)
RAMA_OKNA = (0.071, 0.074, 0.085)
NAW = (0.42, 0.38, 0.32)
J = (1.0, 1.0, 1.0)
# materiał paczki → (rola, barwa, tafla: (krok szprosów [m] albo None) | None, par stały)
# TAFLA: wyspa trójkątów materiału = jedna tafla — uv1 0..1 i (W, H) z rzutu wyspy na jej płaszczyznę (umowa paczki:
# tafla = czworokąt z UV 0..1; rzut daje to samo i nie zależy od UV modelarza), N = W / krok
MAPA = {
    'okladzina':    ('okladzina', OKL, None, (1.0, 1.0, 1.0)),
    'okladzina-2':  ('okladzina', tuple(c * 0.86 for c in OKL), None, (1.0, 1.0, 1.0)),
    'okladzina-3':  ('okladzina', tuple(c * 0.72 for c in OKL), None, (1.0, 1.0, 1.0)),
    'rama':         ('grafit', GRAFIT, None, (1.0, 1.0, 1.0)),
    'metal':        ('urzadzenia', (0.62, 0.65, 0.68), None, (1.0, 0.0, 0.0)),
    'szklo':        ('szklo', (0.04, 0.055, 0.065), None, (1.0, 1.0, 1.0)),
    'zloto':        ('zloto', (0.857, 0.558, 0.13), None, (1.0, 1.0, 1.0)),
    'dach':         ('dach', (0.62, 0.58, 0.51), None, (1.0, 1.0, 1.0)),
    'nawierzchnia': ('nawierzchnia', NAW, None, (1.0, 1.0, 1.0)),
    'beton':        ('wneka', (0.55, 0.52, 0.47), None, (0.0, 0.0, 0.0)),
    # okna budowli usług: światło biura (pomieszczenia pracy, bez zasłon mieszkań)
    'okno':         ('okno-biuro', RAMA_OKNA, 1.1, None),
    'drzwi':        ('drzwi', RAMA_OKNA, 1.2, None),
    'lampa':        ('swiatlo', (0.92, 0.70, 0.42), None, (0.85, 0.32, 0.68)),
    'solar':        ('panel-pv', J, 1e9, None),
    'szklo-hali':   ('szklo-hali', RAMA_OKNA, 1.6, None),
    'zar':          ('zar', J, 1e9, None),
    'pasy':         ('pasy', NAW, 1e9, None),
}
LAMPA_OSTRZ = dict(barwa=(1.0, 0.6, 0.14), r=0.32, h=0.6)

# ------------------------------------------------------------------------------------------------ dane z siatek paczki

def trojkaty_obiektu(o, dg):
    """Trójkąty obiektu w układzie świata: dict tablic na narożnik (pozycja, normalna, uv) i na trójkąt (materiał, wierzchołki źródła)."""
    ev = o.evaluated_get(dg); me = ev.to_mesh()
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    if n == 0: ev.to_mesh_clear(); return None
    lo = np.empty(n * 3, np.int64); me.loop_triangles.foreach_get('loops', lo)
    vi = np.empty(n * 3, np.int64); me.loop_triangles.foreach_get('vertices', vi)
    mi = np.empty(n, np.int64); me.loop_triangles.foreach_get('material_index', mi)
    co = np.empty(len(me.vertices) * 3, np.float64); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    cn = np.empty(len(me.loops) * 3, np.float64); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)
    M = np.array(o.matrix_world, np.float64); Rm = M[:3, :3]; Nm = np.linalg.inv(Rm).T
    pos = co[vi] @ Rm.T + M[:3, 3]
    nor = cn[lo] @ Nm.T; nor /= np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-12)
    # drugi plik (LOD1) w tej samej scenie dostaje nazwy materiałów z przyrostkiem `.001`
    nazwy = [re.sub(r'\.\d{3}$', '', s.material.name) if s.material else '' for s in o.material_slots]
    mat = [nazwy[k] if k < len(nazwy) else '' for k in mi]
    ev.to_mesh_clear()
    return dict(pos=pos, nor=nor, mat=mat, vi=vi.reshape(-1, 3), obiekt=o.name)

def wyspy(vi_tr):
    """Spójne składowe trójkątów (wspólne wierzchołki źródła) — union-find; zwraca etykietę na trójkąt."""
    n = len(vi_tr); rodz = list(range(n)); pierwszy = {}
    def f(a):
        while rodz[a] != a: rodz[a] = rodz[rodz[a]]; a = rodz[a]
        return a
    for t in range(n):
        for v in vi_tr[t]:
            v = int(v)
            if v in pierwszy:
                a, b = f(t), f(pierwszy[v])
                if a != b: rodz[a] = b
            else: pierwszy[v] = t
    return np.array([f(t) for t in range(n)])

def id_z(*liczby):
    h = hashlib.blake2s(('|'.join('%.2f' % x for x in liczby)).encode(), digest_size=4).digest()
    return 1 + int.from_bytes(h, 'little') % ((1 << 20) - 1)

def osie_tafli(n):
    """(t, b) tafli o normalnej n: ściana — t poziomo w prawo patrząc z zewnątrz, b w górę; poziom — t = +x."""
    Z = np.array([0.0, 0.0, 1.0])
    if abs(n[2]) < 0.7:
        t = np.cross(Z, n); t /= np.linalg.norm(t); b = np.cross(n, t); b /= np.linalg.norm(b)
    else:
        t = np.array([1.0, 0.0, 0.0]); t = t - n * np.dot(t, n); t /= np.linalg.norm(t); b = np.cross(n, t)
    return t, b

def uv_metry(pos, nf):
    """UV w metrach: rzut na płaszczyznę osi dominującej normalnej ściany (jak generator) — ściana: (wzdłuż, z)."""
    ax = np.argmax(np.abs(nf), axis=1)
    u = np.where(ax == 0, pos[:, 1], pos[:, 0])
    v = np.where(ax == 2, pos[:, 1], pos[:, 2])
    return np.stack([u, v], 1)

class Zbior:
    """Narożniki trójkątów z danymi umowy (przed scaleniem wierzchołków)."""
    def __init__(self): self.cz = []      # listy tablic: pos3 nor3 uv0 2 uv1 2 barwa3 rola id par3 (19)
    def dodaj(self, pos, nor, uv0, uv1, barwa, rola, ident, par):
        k = len(pos)
        a = np.zeros((k, 19), np.float64)
        a[:, 0:3] = pos; a[:, 3:6] = nor; a[:, 6:8] = uv0; a[:, 8:10] = uv1; a[:, 10:13] = barwa
        a[:, 13] = rola; a[:, 14] = ident; a[:, 15:18] = par
        self.cz.append(a)
    def tablica(self): return np.concatenate(self.cz, 0) if self.cz else np.zeros((0, 19))

def zbierz(obiekty, dg, punkty, daleka):
    Z = Zbior(); nieznane = set(); spody = 0
    for o in obiekty:
        T = trojkaty_obiektu(o, dg)
        if T is None: continue
        pos, nor, vi = T['pos'], T['nor'], T['vi']
        nt = len(vi)
        p3 = pos.reshape(nt, 3, 3)
        fn = np.cross(p3[:, 1] - p3[:, 0], p3[:, 2] - p3[:, 0]); pole = np.linalg.norm(fn, axis=1); fn /= np.maximum(pole[:, None], 1e-12)
        # spody przy gruncie (płyta placu, cokoły) — nie do zobaczenia z kamery nad gruntem
        spod = (fn[:, 2] < -0.65) & (p3[:, :, 2].max(1) < 2.5)
        spody += int(spod.sum())
        mats = np.array(T['mat'])
        for nm in sorted(set(mats.tolist())):
            if nm not in MAPA: nieznane.add(nm); continue
            rola, barwa, krok, par0 = MAPA[nm]
            sel = np.where((mats == nm) & ~spod & (pole > 1e-10))[0]
            if not len(sel): continue
            c_pos = p3[sel].reshape(-1, 3); c_nor = nor.reshape(nt, 3, 3)[sel].reshape(-1, 3)
            c_fn = np.repeat(fn[sel], 3, 0)
            uv0 = uv_metry(c_pos, c_fn)
            if krok is None:
                k = len(c_pos)
                Z.dodaj(c_pos, c_nor, uv0, np.zeros((k, 2)), np.tile(barwa, (k, 1)), R[rola], 0, np.tile(par0, (k, 1)))
                continue
            lab = wyspy(vi[sel])
            for L in np.unique(lab):
                tr = sel[lab == L]
                q = p3[tr].reshape(-1, 3); qn = nor.reshape(nt, 3, 3)[tr].reshape(-1, 3)
                w = pole[tr]; n_ = (fn[tr] * w[:, None]).sum(0); n_ /= max(np.linalg.norm(n_), 1e-12)
                t, b = osie_tafli(n_)
                s = q @ t; r = q @ b
                W = max(s.max() - s.min(), 0.05); H = max(r.max() - r.min(), 0.05)
                uv1 = np.stack([(s - s.min()) / W, (r - r.min()) / H], 1)
                c = q.mean(0)
                if rola == 'pasy': par = (W, H, 0.0 if abs(n_[2]) > 0.7 else 2.0)            # pole na placu: rama + kreskowanie; ściana: pasy
                elif rola == 'zar': par = (1.0, 0.0, 0.0)
                elif rola == 'panel-pv': par = (W, H, 1.0)
                else: par = (W, H, float(max(1, round(W / krok))))
                ident = id_z(c[0], c[1], c[2]) if rola in ('okno-biuro', 'szklo-hali', 'zar', 'drzwi') else 0
                k = len(q)
                Z.dodaj(q, qn, uv_metry(q, np.repeat(fn[tr], 3, 0)), uv1, np.tile(barwa, (k, 1)), R[rola], ident, np.tile(par, (k, 1)))
    # punkty: lampy ostrzegawcze (słupek 6-kąt z czapką) i para nad wylotami (otwarty stożek z czaszą, jak `para` generatora)
    for nr, p in enumerate(pt for pt in punkty if pt['nazwa'].startswith('M_lampa_ostrz')):
        x, y, z = p['pozycja']; L = LAMPA_OSTRZ; n = 6
        ident = id_z(x, y, z, 7.0)
        par = (1.0, 0.0, 2.2 + 0.4 * (nr % 3))
        tri = []
        for i in range(n):
            a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
            A0 = (x + L['r'] * math.cos(a0), y + L['r'] * math.sin(a0)); A1 = (x + L['r'] * math.cos(a1), y + L['r'] * math.sin(a1))
            tri += [((A0[0], A0[1], z), (A1[0], A1[1], z), (A1[0], A1[1], z + L['h'])), ((A0[0], A0[1], z), (A1[0], A1[1], z + L['h']), (A0[0], A0[1], z + L['h']))]
            tri += [((A0[0], A0[1], z + L['h']), (A1[0], A1[1], z + L['h']), (x, y, z + L['h'] + 0.15))]
        dodaj_trojkaty(Z, tri, L['barwa'], R['lampa-ostrz'], ident, par, plaskie=True)
    for p in (pt for pt in punkty if pt['nazwa'].startswith('M_para')):
        x, y, z = p['pozycja']; wl = p.get('wlasciwosci', {})
        rw = float(wl.get('promien', 1.0)); h = float(wl.get('wysokosc', 9.0))
        duza = rw > 3.0
        r0, r1 = (rw * 0.9, rw * 1.3) if duza else (rw * 0.6, rw * 1.8)
        n = (6 if daleka else (10 if duza else 8))
        K = [(0.0, r0), (0.7, r1), (1.0, 0.0)] if daleka else [(0.0, r0), (0.25, r0 + (r1 - r0) * 0.42), (0.5, r0 + (r1 - r0) * 0.78), (0.72, r1), (0.88, r1 * 0.74), (1.0, 0.0)]
        ident = id_z(x, y, z, 25.0); par = (h, r0, 0.9 if duza else 1.0)
        for (va, ra), (vb, rb) in zip(K, K[1:]):
            za = z + h * va; zb = z + h * vb
            for i in range(n):
                a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
                q = lambda a, rr, zz: (x + rr * math.cos(a), y + rr * math.sin(a), zz)
                um = lambda uu, vv: (uu, vv)
                if rb < 1e-4:
                    tri = [(q(a0, ra, za), q(a1, ra, za), (x, y, zb))]; uvs = [(um(i / n, va), um((i + 1) / n, va), um((i + 0.5) / n, vb))]
                else:
                    tri = [(q(a0, ra, za), q(a1, ra, za), q(a1, rb, zb)), (q(a0, ra, za), q(a1, rb, zb), q(a0, rb, zb))]
                    uvs = [(um(i / n, va), um((i + 1) / n, va), um((i + 1) / n, vb)), (um(i / n, va), um((i + 1) / n, vb), um(i / n, vb))]
                dodaj_trojkaty(Z, tri, J, R['para'], ident, par, uv1=uvs, gladka=(x, y))
    if nieznane: raise SystemExit('BO BLAD: materiały spoza umowy paczki: %s' % sorted(nieznane))
    return Z.tablica(), spody

def dodaj_trojkaty(Z, tri, barwa, rola, ident, par, uv1=None, plaskie=False, gladka=None):
    pos = np.array([p for t in tri for p in t], np.float64)
    nor = np.zeros_like(pos)
    for k, t in enumerate(tri):
        a, b, c = (np.array(v) for v in t)
        n = np.cross(b - a, c - a); n /= max(np.linalg.norm(n), 1e-12)
        for j in range(3):
            if gladka is not None:
                d = np.array([t[j][0] - gladka[0], t[j][1] - gladka[1], 0.0]); L = np.linalg.norm(d)
                nn = n if L < 1e-6 else np.array([d[0] / L * 0.8, d[1] / L * 0.8, n[2]]); nor[k * 3 + j] = nn / np.linalg.norm(nn)
            else: nor[k * 3 + j] = n
    fn = np.repeat(np.array([nor[k * 3] for k in range(len(tri))]), 3, 0)
    u1 = np.array([u for t in uv1 for u in t], np.float64) if uv1 else np.zeros((len(pos), 2))
    k = len(pos)
    Z.dodaj(pos, nor, uv_metry(pos, fn), u1, np.tile(barwa, (k, 1)), rola, ident, np.tile(par, (k, 1)))

# ------------------------------------------------------------------------------------------------ siatka wyjściowa

def siatka(nazwa, D):
    """Wierzchołki scalone po komplecie danych (pozycja, normalna, uv, rola, par…), indeks trójkątów → obiekt Blendera."""
    klucz = np.round(D, 4)
    uniq, inv = np.unique(klucz, axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    V = np.zeros((len(uniq), 19)); V[inv] = D          # dokładne wartości (pierwszy z równych po zaokrągleniu)
    F = inv.reshape(-1, 3)
    me = bpy.data.meshes.new(nazwa)
    me.vertices.add(len(V)); me.vertices.foreach_set('co', V[:, 0:3].astype(np.float32).ravel())
    me.loops.add(len(F) * 3); me.loops.foreach_set('vertex_index', F.astype(np.int32).ravel())
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, len(F) * 3, 3, dtype=np.int32)); me.polygons.foreach_set('loop_total', np.full(len(F), 3, np.int32))
    me.update(); me.validate(clean_customdata=False)
    if len(me.polygons) != len(F) or len(me.vertices) != len(V): raise SystemExit('BO BLAD: validate zmienił siatkę %s' % nazwa)
    me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
    me.normals_split_custom_set_from_vertices([tuple(n) for n in V[:, 3:6]])
    lv = F.ravel()
    for nm, sl in (('UV', slice(6, 8)), ('M', slice(8, 10))):
        ul = me.uv_layers.new(name=nm); ul.data.foreach_set('uv', V[lv][:, sl].astype(np.float32).ravel())
    me.uv_layers.active = me.uv_layers['UV']
    a = me.attributes.new('_rola', 'FLOAT2', 'POINT'); a.data.foreach_set('vector', V[:, 13:15].astype(np.float32).ravel())
    a = me.attributes.new('_par', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', V[:, 15:18].astype(np.float32).ravel())
    kol = np.ones((len(V), 4), np.float32); kol[:, :3] = np.clip(V[:, 10:13] * 0.5, 0.0, 1.0)
    c = me.color_attributes.new('kolor', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', kol.ravel()); me.color_attributes.active_color = c
    o = bpy.data.objects.new(nazwa, me); bpy.context.scene.collection.objects.link(o)
    return o, kol, V

def wypiecz_ao(o, kol):
    sc = bpy.context.scene; me = o.data
    gm = bpy.data.materials.get('bo_ao') or bpy.data.materials.new('bo_ao')
    o.data.materials.append(gm)
    ao = me.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = ao
    for x in sc.objects: x.hide_render = not (x == o or x.name == 'bo_grunt')
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bk = sc.render.bake; bk.target = 'VERTEX_COLORS'; bk.use_selected_to_active = False
    bpy.ops.object.bake(type='AO')
    a = np.empty(len(me.vertices) * 4, np.float32); ao.data.foreach_get('color', a); a = a.reshape(-1, 4)
    kol[:, 3] = np.clip(a[:, 0], 0.0, 1.0); me.color_attributes['kolor'].data.foreach_set('color', kol.ravel())
    me.color_attributes.remove(ao); me.color_attributes.active_color = me.color_attributes['kolor']; o.data.materials.clear()
    return float(kol[:, 3].mean())

# ------------------------------------------------------------------------------------------------ budowle

def wczytaj_glb(plik):
    przed = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=plik)
    nowe = [o for o in bpy.data.objects if o not in przed]
    bpy.context.view_layer.update()
    return nowe

def jedna(folder):
    nazwa = os.path.basename(folder).split('-', 1)[1]
    opis = json.load(open(os.path.join(folder, nazwa + '.json'), encoding='utf-8'))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.world = bpy.data.worlds.new('bo_swiat')
    wyn = {}
    for lod, plik in ((0, nazwa + '.glb'), (1, nazwa + '-lod1.glb')):
        nowe = wczytaj_glb(os.path.join(folder, plik))
        siatki = [o for o in nowe if o.type == 'MESH']
        punkty = opis.get('punkty', [])
        dg = bpy.context.evaluated_depsgraph_get()
        D, spody = zbierz(siatki, dg, punkty, daleka=lod == 1)
        for o in nowe: bpy.data.objects.remove(o, do_unlink=True)
        o, kol, V = siatka('lod%d' % lod, D)
        wyn[lod] = dict(obiekt=o, kol=kol, V=V, trojkaty=len(o.data.polygons), wierzcholki=len(o.data.vertices), spody=spody)
        log('%s lod%d: %d trójkątów, %d wierzchołków (spodów %d)' % (nazwa, lod, wyn[lod]['trojkaty'], wyn[lod]['wierzcholki'], spody))
    if AO:
        sc.world.light_settings.distance = AO_DYST
        sc.render.engine = 'CYCLES'; sc.cycles.samples = PROBKI; sc.cycles.device = 'CPU'
        bpy.ops.mesh.primitive_plane_add(size=600.0, location=(0, 0, -0.01)); bpy.context.active_object.name = 'bo_grunt'
        for lod in (0, 1):
            t = time.time(); m = wypiecz_ao(wyn[lod]['obiekt'], wyn[lod]['kol'])
            log('%s AO lod%d: %.1f s, średnio %.3f' % (nazwa, lod, time.time() - t, m))
        bpy.data.objects.remove(bpy.data.objects['bo_grunt'], do_unlink=True)
    wy = 'tn-bo-' + nazwa
    for x in sc.objects: x.select_set(x.name in ('lod0', 'lod1'))
    bpy.context.view_layer.objects.active = wyn[0]['obiekt']
    glb = os.path.join(OUT, wy + '.glb')
    bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_normals=True, export_texcoords=True,
                              export_materials='NONE', export_vertex_color='ACTIVE', export_attributes=True, export_cameras=False, export_lights=False, export_animations=False)
    V = wyn[0]['V']
    zak = {'min': [round(float(V[:, k].min()), 2) for k in range(3)], 'max': [round(float(V[:, k].max()), 2) for k in range(3)]}
    rol = {}
    for r_ in range(len(PALETA)):
        c = int((np.round(V[:, 13]) == r_).sum())
        if c: rol[PALETA[r_]] = c
    bez_pary = V[np.round(V[:, 13]) != R['para']]
    dz = opis['dzialka']
    man = dict(umowa='tn-1', nazwa=wy, typ='bo', klasa='osobna', ziarno=1, styl='terranova-osobne', plik=wy + '.glb', bajty=os.path.getsize(glb),
               budowla=opis.get('budowla'), nr=opis.get('nr'), zrodlo=dict(paczka=os.path.basename(folder), plik=opis.get('plik'), plik_lod1=opis.get('plik_lod1')),
               dzialka=dz, rzut=opis.get('rzut', dz), front=round(-dz[1] / 2, 2), xMin=round(-dz[0] / 2, 2), xMax=round(dz[0] / 2, 2), ciecie=0, luk=False,
               zakres=zak, wysokosc=zak['max'][2], wysokoscBezPary=round(float(bez_pary[:, 2].max()), 2), kondygnacje=1,
               lod0=dict(trojkaty=wyn[0]['trojkaty'], wierzcholki=wyn[0]['wierzcholki']), lod1=dict(trojkaty=wyn[1]['trojkaty'], wierzcholki=wyn[1]['wierzcholki']),
               wierzcholkiWgRoli=rol, paleta=list(PALETA), punkty=opis.get('punkty', []), ruch=[k for k in opis.get('trojkaty_wg_czesci', {}) if k.startswith('ruch_')],
               uklad='Blender: +Z gora, 1 j. = 1 m, poczatek = srodek dzialki na gruncie, front = -Y; plik glTF: +Y gora')
    wyst = max(-dz[0] / 2 - zak['min'][0], zak['max'][0] - dz[0] / 2, -dz[1] / 2 - zak['min'][1], zak['max'][1] - dz[1] / 2)
    man['wystaje'] = round(max(0.0, wyst), 2)
    json.dump(man, open(os.path.join(OUT, wy + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    log('%s → %s: %d B, lod0 %d / lod1 %d trójkątów, wysokość %.1f m, wystaje %.2f m, role %s' % (nazwa, glb, man['bajty'], wyn[0]['trojkaty'], wyn[1]['trojkaty'], man['wysokosc'], man['wystaje'], rol))
    return man

foldery = sorted(f for f in glob.glob(os.path.join(ZRODLO, '[0-9][0-9]-*')) if os.path.isdir(f))
if TYLKO: foldery = [f for f in foldery if os.path.basename(f).split('-', 1)[1] in TYLKO]
spis_p = os.path.join(OUT, 'spis-osobne.json')
spis = json.load(open(spis_p, encoding='utf-8')) if os.path.exists(spis_p) else dict(umowa='tn-1', strefa='osobne', modele=[], opis={})
for f in foldery:
    m = jedna(f)
    if m['nazwa'] not in spis['modele']: spis['modele'].append(m['nazwa'])
    spis['opis'][m['nazwa']] = dict(budowla=m['budowla'], dzialka=m['dzialka'], rzut=m['rzut'], wysokosc=m['wysokosc'], wysokoscBezPary=m['wysokoscBezPary'],
                                    lod0=m['lod0']['trojkaty'], lod1=m['lod1']['trojkaty'], bajty=m['bajty'])
spis['modele'].sort()
json.dump(spis, open(spis_p, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
log('KONIEC: %d budowli, spis %s' % (len(foldery), spis_p))
