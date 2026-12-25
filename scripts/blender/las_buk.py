# Buki gestego lasu Planety 21 (`dema/planeta-seamless/gestyLas.js`): ok. 3000 galazek po niecalym metrze zamiast 110 duzych kartek.
#   blender -b --factory-startup --python scripts/blender/las_buk.py -- galazki model    (Blender 5.0, bez okna, ok. 2 min)
#   galazki — atlas 16 galazek z liscmi w prawdziwej skali (assets/las/liscie.png) i kora
#   model   — trzy odmiany: rury galezi i polozenia kartek (.tmp/las21/buk/*.bin). Poziomy i grupy trojkatow robi scripts/las-grupy.mjs
#   obrazki — widoki drzewa z daleka (assets/las/obrazki.png i normalne)
# Zrodlem ksztaltu jest dodatek Easy Tree (GPL-3.0, zainstalowany w Blenderze 5.2). Do repo ida wyniki; tekstury dodatku sa CC0.
import bpy, bmesh, math, os, sys, json
import numpy as np
from mathutils import Vector, Matrix, kdtree

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
WYJ = os.path.join(REPO, 'assets', 'las'); TMP = os.path.join(REPO, '.tmp', 'las21', 'buk')
os.makedirs(WYJ, exist_ok=True); os.makedirs(TMP, exist_ok=True)
ET_KAT = os.path.join(os.environ['APPDATA'], r'Blender Foundation\Blender\5.2\extensions\blender_org\easy_tree')
WEJSCIA = {'trunk': 'Socket_40', 'treetop': 'Socket_26', 'numLevels': 'Socket_27', 'bLength': 'Socket_28', 'rAngle': 'Socket_29',
           'thickness': 'Socket_32', 'seed': 'Socket_16', 'addLeaves': 'Socket_19', 'season': 'Socket_17'}
BUK = dict(trunk=2, treetop=2, numLevels=6, bLength=8, rAngle=0.488, thickness=2.9)
ODMIANY = [1, 3, 5]          # ziarna, te same trzy pokroje co w dzisiejszym lesie
KARTEK = 1750                # galazek na drzewo
KAFEL, RZAD = 256, 4         # atlas 4 x 4 galazki po 256 px
PIEN = dict(trojkaty=3600, rmin=0.012, krok=0.8)
KLATKA, AZYMUTY, ELEWACJE = 128, 8, [20, 50, 80]     # obrazki z daleka, uklad jak w `drzewa-liscie`

# ------------------------------------------------------------------------------------------------ Easy Tree

def czysc():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)

def drzewo(ziarno, liscie=True):
    nazwa = 'Simple Tree Generator'
    if nazwa not in bpy.data.node_groups:
        with bpy.data.libraries.load(os.path.join(ET_KAT, 'assets', 'assets.blend'), link=False) as (src, dst): dst.node_groups.append(nazwa)
    me = bpy.data.meshes.new('et'); me.from_pydata([(0, 0, 0), (1, 0, 0), (0, 1, 0)], [], [(0, 1, 2)])
    ob = bpy.data.objects.new('ET', me); bpy.context.scene.collection.objects.link(ob)
    mod = ob.modifiers.new(name='Tree', type='NODES'); mod.node_group = bpy.data.node_groups[nazwa]
    for k, v in {**BUK, 'addLeaves': liscie, 'season': 0.5, 'seed': ziarno}.items(): mod[WEJSCIA[k]] = v
    ob.update_tag()
    return ob

def zrealizuj(ob):
    g = bpy.data.node_groups.get('Realize') or bpy.data.node_groups.new('Realize', 'GeometryNodeTree')
    if not g.nodes:
        g.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
        g.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
        i, o, r = g.nodes.new('NodeGroupInput'), g.nodes.new('NodeGroupOutput'), g.nodes.new('GeometryNodeRealizeInstances')
        g.links.new(i.outputs[0], r.inputs[0]); g.links.new(r.outputs[0], o.inputs[0])
    ob.modifiers.new('realize', 'NODES').node_group = g
    dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    nob = bpy.data.objects.new('drzewo', me); bpy.context.scene.collection.objects.link(nob)
    bpy.data.objects.remove(ob, do_unlink=True)
    return nob

def tab(kol, pole, typ, n):
    a = np.empty(len(kol) * n, typ); kol.foreach_get(pole, a)
    return a.reshape(-1, n) if n > 1 else a

def liscie_drzewa(ob):
    """Srodki calych lisci i numer liscia kazdego wielokata (-1 kora). Lisc to spojny kawalek siatki."""
    me = ob.data; nazwy = [m.name if m else '' for m in me.materials]; mi = tab(me.polygons, 'material_index', np.int32, 1)
    lisc = mi == nazwy.index('Beech Leaves'); st = tab(me.polygons, 'loop_start', np.int32, 1); ile = tab(me.polygons, 'loop_total', np.int32, 1)
    lv = tab(me.loops, 'vertex_index', np.int32, 1); fl = np.repeat(np.arange(len(st)), ile); et = np.arange(len(me.vertices))
    while True:                                    # najmniejszy numer wierzcholka rozchodzi sie po wielokatach
        fm = np.minimum.reduceat(et[lv], st); nowe = et.copy(); np.minimum.at(nowe, lv, fm[fl])
        if (nowe == et).all(): break
        et = nowe
    _, nr = np.unique(fm[lisc], return_inverse=True); nr = nr.reshape(-1); fc = tab(me.polygons, 'center', np.float32, 3)[lisc].astype(np.float64)
    X = np.zeros((nr.max() + 1, 3)); np.add.at(X, nr, fc); X /= np.bincount(nr)[:, None]; wsz = np.full(len(st), -1); wsz[lisc] = nr
    return X, nazwy, wsz

def szkielet(ziarno):
    """Lancuchy galezi miedzy rozwidleniami: srodki pierscieni z atrybutu `basePos`, promien, rodzic."""
    ob = drzewo(ziarno, False); dg = bpy.context.evaluated_depsgraph_get(); dg.update(); ev = ob.evaluated_get(dg); me = ev.to_mesh()
    bp = tab(me.attributes['basePos'].data, 'vector', np.float32, 3); co = tab(me.vertices, 'co', np.float32, 3)
    _, wg = np.unique(np.round(bp, 4), axis=0, return_inverse=True); wg = wg.reshape(-1); n = wg.max() + 1; ile = np.bincount(wg, minlength=n)
    P = np.zeros((n, 3)); np.add.at(P, wg, bp); P /= ile[:, None]
    r = np.zeros(n); np.add.at(r, wg, np.linalg.norm(co - bp, axis=1)); r /= ile
    S = [set() for _ in range(n)]
    for a, b in wg[tab(me.edges, 'vertices', np.int64, 2)]:
        if a != b: S[a].add(int(b)); S[b].add(int(a))
    ev.to_mesh_clear(); bpy.data.objects.remove(ob, do_unlink=True)
    korzen = int(np.argmin(P[:, 2])); byly = {korzen}; L = []; stos = [(korzen, None, -1)]
    while stos:
        cur, poprz, rodzic = stos.pop(); pts = [poprz] if poprz is not None else []
        while True:
            pts.append(cur); byly.add(cur); dalej = [s for s in S[cur] if s not in byly]
            if len(dalej) == 1: cur = dalej[0]; continue
            L.append((pts, rodzic)); byly.update(dalej)
            stos += [(s, cur, len(L) - 1) for s in dalej]
            break
    return P, r, L

def grupy_lisci(X, k, rng, obiegi=7):
    """k-srednie z drzewem KD: srodki i numer grupy kazdego liscia."""
    C = X[rng.choice(len(X), k, replace=False)].copy()
    for o in range(obiegi + 1):
        kd = kdtree.KDTree(k)
        for i, c in enumerate(C): kd.insert(c, i)
        kd.balance(); lab = np.fromiter((kd.find(x)[1] for x in X), np.int64, len(X))
        if o == obiegi: return C, lab
        ile = np.bincount(lab, minlength=k); S = np.zeros((k, 3)); np.add.at(S, lab, X); m = ile > 0; C[m] = S[m] / ile[m, None]

def korona(X):
    c = X.mean(0); return c, np.percentile(np.abs(X - c), 97, axis=0)

def ciemnosc(p, c, R):
    """1 na brzegu korony, mniej w glebi i od spodu."""
    q = (p - c) / R; s = np.clip((np.linalg.norm(q, axis=-1) - 0.15) / 0.85, 0, 1); s = s * s * (3 - 2 * s)
    return (0.28 + 0.72 * s) * (0.72 + 0.28 * np.clip((q[..., 2] + 1) / 2, 0, 1))

def norm(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

def plaszczyzna(X, na_zewnatrz, rng):
    """Normalna galazki: najcienszy kierunek chmury lisci, odwrocony na zewnatrz korony i lekko ku gorze."""
    if len(X) >= 4:
        w, V = np.linalg.eigh(np.cov((X - X.mean(0)).T)); n = V[:, 0]; n = n * np.sign(n @ na_zewnatrz or 1)
    else: n = na_zewnatrz
    return norm(n * 0.55 + na_zewnatrz * 0.5 + np.array([0, 0, 0.32]) + rng.normal(0, 0.2, 3))

# ------------------------------------------------------------------------------------------------ obrazy

def cycles(px, probki, surowy=False):
    sc = bpy.context.scene; r = sc.render; r.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = probki
    r.threads_mode = 'FIXED'; r.threads = 4; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 0; sc.cycles.transparent_max_bounces = 64
    r.film_transparent = True; r.filter_size = 1.2; r.resolution_x = r.resolution_y = px; r.resolution_percentage = 100
    r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.image_settings.color_depth = '8'
    sc.view_settings.view_transform = 'Raw' if surowy else 'Standard'; sc.view_settings.look = 'None'
    if sc.world is None: sc.world = bpy.data.worlds.new('w')
    sc.world.color = (0, 0, 0)
    cd = bpy.data.cameras.new('kam'); cd.type = 'ORTHO'; co = bpy.data.objects.new('kam', cd); sc.collection.objects.link(co); sc.camera = co
    return co

def kadr(co, cel, kier, bok, obrot=0.0):
    f = -kier.normalized(); g = Vector((0, 0, 1)) if abs(f.z) < 0.999 else Vector((0, 1, 0))
    r = f.cross(g).normalized(); u = r.cross(f).normalized(); c, s = math.cos(obrot), math.sin(obrot); r, u = r * c + u * s, u * c - r * s
    co.matrix_world = Matrix.Translation(cel - f * 60) @ Matrix((r, u, -f)).transposed().to_4x4()
    co.data.ortho_scale = bok; co.data.clip_start = 0.1; co.data.clip_end = 200
    return np.array(r), np.array(u)

def render(plik):
    bpy.context.scene.render.filepath = plik; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(plik, check_existing=False); im.colorspace_settings.name = 'Non-Color'; w, h = im.size
    a = tab([0] * (w * h), None, np.float32, 4) if False else np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im)
    return a.reshape(h, w, 4)[::-1].copy()        # wiersz 0 = gora obrazu

def zapisz(plik, a):
    h, w = a.shape[:2]; im = bpy.data.images.new('z', w, h, alpha=True); im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.ascontiguousarray(a[::-1], np.float32).ravel()); im.filepath_raw = plik; im.file_format = 'PNG'; im.save(); bpy.data.images.remove(im)

def rozlej(a, prog=0.02):
    """Barwa lisci rozlana pod przezroczyste piksele, zeby mipmapy nie dawaly ciemnej obwodki. Alfa bez zmian."""
    w = (a[..., 3] > prog).astype(np.float32); poziomy = [(a[..., :3] * w[..., None], w)]
    while poziomy[-1][1].shape[0] > 1:
        c, m = poziomy[-1]; h, k = m.shape[0] // 2, m.shape[1] // 2
        poziomy.append((c.reshape(h, 2, k, 2, 3).sum((1, 3)), m.reshape(h, 2, k, 2).sum((1, 3))))
    c, m = poziomy[-1]; g = c / np.maximum(m, 1e-6)[..., None]
    for c, m in reversed(poziomy[:-1]): g = np.where((m > 0)[..., None], c / np.maximum(m, 1e-6)[..., None], np.repeat(np.repeat(g, 2, 0), 2, 1))
    o = a.copy(); o[..., :3][w < 0.5] = g[w < 0.5]
    return o

def emisja(zrodlo, ao):
    """Material dodatku bez swiatla: surowa tekstura liscia z drobna odmiana x zaciemnienie zakamarkow, alfa bez zmian."""
    m = zrodlo.copy(); nt = m.node_tree; L = nt.links; nowy = nt.nodes.new
    pr = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output)
    we = lambda n: pr.inputs[n].links[0].from_socket if pr.inputs[n].is_linked else None
    kol, al = we('Base Color'), we('Alpha')
    tex = next((n for n in nt.nodes if n.type == 'TEX_IMAGE' and n.image and n.image.filepath.endswith('_Color.jpg') and 'Leaf' in n.image.filepath), None)
    if tex:
        sz = nowy('ShaderNodeTexNoise'); sz.inputs['Scale'].default_value = 6.5; hs = nowy('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value = 1.1
        for wej, a, b in (('Hue', 0.485, 0.515), ('Value', 0.72, 1.16)):
            mr = nowy('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 0.3; mr.inputs['From Max'].default_value = 0.7
            mr.inputs['To Min'].default_value = a; mr.inputs['To Max'].default_value = b; L.new(sz.outputs['Fac'], mr.inputs['Value']); L.new(mr.outputs['Result'], hs.inputs[wej])
        L.new(tex.outputs['Color'], hs.inputs['Color']); kol = hs.outputs['Color']
    an = nowy('ShaderNodeAmbientOcclusion'); an.inputs['Distance'].default_value = ao; an.only_local = True; an.samples = 16
    mr = nowy('ShaderNodeMapRange'); mr.inputs['To Min'].default_value = 0.4; L.new(an.outputs['AO'], mr.inputs['Value'])
    mx = nowy('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1; L.new(mr.outputs['Result'], mx.inputs['B'])
    if kol: L.new(kol, mx.inputs['A'])
    else: mx.inputs['A'].default_value = pr.inputs['Base Color'].default_value
    em, tr, ms = nowy('ShaderNodeEmission'), nowy('ShaderNodeBsdfTransparent'), nowy('ShaderNodeMixShader'); L.new(mx.outputs['Result'], em.inputs['Color'])
    if al: L.new(al, ms.inputs['Fac'])
    else: ms.inputs['Fac'].default_value = 1
    L.new(tr.outputs[0], ms.inputs[1]); L.new(em.outputs[0], ms.inputs[2]); L.new(ms.outputs[0], out.inputs['Surface'])
    if out.inputs['Displacement'].is_linked: L.remove(out.inputs['Displacement'].links[0])
    return m

# ------------------------------------------------------------------------------------------------ galazki

def galazki():
    czysc(); ob = zrealizuj(drzewo(2)); X, nazwy, nrL = liscie_drzewa(ob); c, R = korona(X); rng = np.random.default_rng(11)
    print('lisci w drzewie', len(X), 'korona', c.round(2), R.round(2))
    C, lab = grupy_lisci(X, KARTEK, rng, 4); ile = np.bincount(lab, minlength=KARTEK)
    dobre = np.where((ile >= np.percentile(ile, 55)) & (np.linalg.norm((C - c) / R, axis=1) > 0.62))[0]
    wyb = [int(dobre[0])]
    while len(wyb) < RZAD * RZAD:                  # rozne strony korony i rozne liczby lisci
        d = np.min([np.linalg.norm((C[dobre] - C[w]) / R, axis=1) + 0.6 * np.abs(np.log(ile[dobre] / ile[w])) for w in wyb], 0); wyb.append(int(dobre[int(np.argmax(d))]))
    ml, mk = emisja(bpy.data.materials['Beech Leaves'], 0.16), emisja(bpy.data.materials['Bark'], 0.16)
    me = ob.data; fc = tab(me.polygons, 'center', np.float32, 3); mi = tab(me.polygons, 'material_index', np.int32, 1); lisc = nrL >= 0; fc[lisc] = X[nrL[lisc]]           # lisc wchodzi caly albo wcale
    promien = np.zeros(len(fc)); co_v = tab(me.vertices, 'co', np.float32, 3)
    for i, f in enumerate(me.polygons):
        if not lisc[i]: promien[i] = max(np.linalg.norm(co_v[v] - fc[i]) for v in f.vertices)
    kam = cycles(KAFEL * 2, 48); atlas = np.zeros((KAFEL * RZAD, KAFEL * RZAD, 4), np.float32); boki = []; ob.hide_render = True
    for k, w in enumerate(wyb):
        p, wl = C[w], X[lab == w]; n = plaszczyzna(wl, norm((p - c) / (R * R)), rng); d = fc - p; wz = d @ n; bok_ = np.linalg.norm(d - wz[:, None] * n, axis=1)
        fi = np.arctan2(d @ np.cross(n, [0.3, 0.2, 0.9]), d @ np.cross(n, np.cross(n, [0.3, 0.2, 0.9]))); fz = rng.random(3) * 6.28
        rr = 0.46 * (1 + 0.17 * np.sin(3 * fi + fz[0]) + 0.11 * np.sin(5 * fi + fz[1]) + 0.07 * np.sin(8 * fi + fz[2]))
        zost = (bok_ < rr * np.where(np.abs(wz) > 0.45, 0.8, 1)) & (wz > -0.95) & (wz < 0.6) & (lisc | (promien < 0.045))
        bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if not zost[f.index]], context='FACES')
        nm = bpy.data.meshes.new('g'); bm.to_mesh(nm); bm.free()
        for x in nazwy: nm.materials.append(ml if x == 'Beech Leaves' else mk)
        g = bpy.data.objects.new('g', nm); bpy.context.scene.collection.objects.link(g)
        q = fc[zost & lisc]; n3 = Vector(n); obrot = float(rng.random() * 6.28); r_, u_ = kadr(kam, Vector(p), n3, 1.2, obrot); q2 = np.stack([(q - p) @ r_, (q - p) @ u_], 1)
        sr = (q2.min(0) + q2.max(0)) / 2; bok = float(np.abs(q2 - sr).max() * 2 + 0.2); kadr(kam, Vector(p + r_ * sr[0] + u_ * sr[1]), n3, bok, obrot)
        t = render(os.path.join(TMP, 'galazka.png')).reshape(KAFEL, 2, KAFEL, 2, 4); al = t[..., 3].mean((1, 3)); rgb = (t[..., :3] * t[..., 3:]).sum((1, 3)) / np.maximum(t[..., 3:].sum((1, 3)), 1e-6)
        # dwa piksele wolnego brzegu, zeby sasiedni kafel nie wchodzil w mipmapy
        al[:2] = al[-2:] = 0; al[:, :2] = al[:, -2:] = 0
        y, x = k // RZAD * KAFEL, k % RZAD * KAFEL; atlas[y:y + KAFEL, x:x + KAFEL] = np.concatenate([rgb, al[..., None]], 2); boki.append(round(bok, 3))
        bpy.data.objects.remove(g, do_unlink=True); print('galazka', k, 'lisci', len(np.unique(nrL[zost & lisc])), 'bok', boki[-1], 'pokrycie', round(float((al > 0.5).mean()), 2))
    # Pod kazda galazka druga, obrocona i ciemniejsza: kafel jest pelniejszy, wiec drzewu wystarczy mniej kartek.
    pod = atlas.copy()
    for k in range(RZAD * RZAD):
        z = (k * 5 + 3) % (RZAD * RZAD); wyt = lambda n: (slice(n // RZAD * KAFEL, (n // RZAD + 1) * KAFEL), slice(n % RZAD * KAFEL, (n % RZAD + 1) * KAFEL))
        g, d = pod[wyt(k)], np.rot90(pod[wyt(z)], 1 + k % 3); al = g[..., 3:]; wyn = al + d[..., 3:] * (1 - al)
        atlas[wyt(k)] = np.concatenate([(g[..., :3] * al + d[..., :3] * 0.8 * d[..., 3:] * (1 - al)) / np.maximum(wyn, 1e-6), wyn], 2); boki[k] = round((boki[k] + boki[z]) / 2, 3)
    a = rozlej(atlas); zapisz(os.path.join(WYJ, 'liscie.png'), a); krycie = [float((atlas[k // RZAD * KAFEL:(k // RZAD + 1) * KAFEL, k % RZAD * KAFEL:(k % RZAD + 1) * KAFEL, 3] > 0.5).mean()) for k in range(RZAD ** 2)]
    m = atlas[..., 3] > 0.5; lin = np.where(a[..., :3] <= 0.04045, a[..., :3] / 12.92, ((a[..., :3] + 0.055) / 1.055) ** 2.4)
    json.dump({'boki': boki, 'pokrycie': [round(k, 3) for k in krycie], 'srednia': lin[m].mean(0).round(4).tolist()}, open(os.path.join(TMP, 'galazki.json'), 'w')); print('srednia barwa liniowo', lin[m].mean(0).round(3))

# ------------------------------------------------------------------------------------------------ model

def rury(P, r, L, c, R):
    """Galezie od najgrubszej, az do budzetu trojkatow. Wierzcholek: polozenie, normalna, uv, [ciemnosc, wiatr]."""
    V, I = [], []; dzieci = [False] * len(L)
    for _, rodzic in L:
        if rodzic >= 0: dzieci[rodzic] = True
    kol = sorted(((float(r[w[1] if len(w) > 1 else w[0]]), i) for i, (w, _) in enumerate(L) if len(w) >= 2), reverse=True)
    for rr, i in kol:
        if rr < PIEN['rmin']: break
        w = L[i][0]; pts, rs = P[w], r[w]; krok = PIEN['krok'] * (1 if rr > 0.12 else 1.6 if rr > 0.05 else 3); sel, dl = [0], 0.0
        for j in range(1, len(pts) - 1):
            dl += np.linalg.norm(pts[j] - pts[j - 1])
            if dl >= krok: sel.append(j); dl = 0.0
        sel.append(len(pts) - 1); boki = 12 if rr > 0.24 else 7 if rr > 0.12 else 4 if rr > 0.055 else 3
        if len(I) + (len(sel) - 1) * boki * 2 > PIEN['trojkaty']: continue
        v0 = len(V); vd = 0.0
        for jj, j in enumerate(sel):
            t = norm(pts[sel[min(jj + 1, len(sel) - 1)]] - pts[sel[max(jj - 1, 0)]]); a = norm(np.cross(t, [0, 0, 1.0] if abs(t[2]) < 0.95 else [1.0, 0, 0])); b = np.cross(t, a)
            if jj: vd += float(np.linalg.norm(pts[j] - pts[sel[jj - 1]]))
            rj = float(rs[j]) * ((0.7 if dzieci[i] else 0.15) if jj == len(sel) - 1 else 1.0); p = pts[j]
            if p[2] < 1.1: rj *= 1 + 0.45 * (1 - max(0, p[2]) / 1.1) ** 2            # nabiegi korzeniowe
            wiatr = min(1.0, (math.hypot(p[0], p[1]) / max(R[0], R[1])) ** 1.4) * 0.8; ciem = 1.0 if p[2] < c[2] - R[2] else 0.5 + 0.5 * float(ciemnosc(p, c, R))
            for k in range(boki + 1):
                fi = 2 * math.pi * k / boki; n = a * math.cos(fi) + b * math.sin(fi)
                V.append((*(p + n * rj), *n, k / boki * max(1, round(2 * math.pi * rr / 0.5)), vd / 1.6, ciem, wiatr))
        for jj in range(len(sel) - 1):
            for k in range(boki):
                q = v0 + jj * (boki + 1) + k; I += [(q, q + 1, q + boki + 2), (q, q + boki + 2, q + boki + 1)]
    return np.array(V, np.float32), np.array(I, np.uint32)

def model():
    g = json.load(open(os.path.join(TMP, 'galazki.json'))); boki = np.array(g['boki']); opis = []
    for nr, ziarno in enumerate(ODMIANY):
        czysc(); rng = np.random.default_rng(1000 + ziarno); ob = zrealizuj(drzewo(ziarno)); X, _, _ = liscie_drzewa(ob); bpy.data.objects.remove(ob, do_unlink=True)
        c, R = korona(X); C, lab = grupy_lisci(X, KARTEK, rng); K = []
        for j in range(KARTEK):
            wl = X[lab == j]
            if len(wl) < 3: continue
            zew = norm((C[j] - c) / (R * R)); n = plaszczyzna(wl, zew, rng); kaf = int(rng.integers(RZAD * RZAD)); t = norm(np.cross(n, [0, 0, 1.0] if abs(n[2]) < 0.97 else [1.0, 0, 0])); b = np.cross(n, t); fi = rng.random() * 6.283
            t, b = t * math.cos(fi) + b * math.sin(fi), b * math.cos(fi) - t * math.sin(fi); h = boki[kaf] / 2 * (0.94 + 0.2 * rng.random()) * min(1.15, 0.86 + len(wl) / len(X) * KARTEK * 0.14)
            K.append((*C[j], h, *t, kaf, *b, float(ciemnosc(C[j], c, R)), *norm(zew * 0.8 + n * 0.3), float(rng.random())))
        K = np.array(K, np.float32); V, I = rury(*szkielet(ziarno), c, R); naz = 'buk-%d' % (nr + 1)
        K.tofile(os.path.join(TMP, naz + '-kartki.bin')); V.tofile(os.path.join(TMP, naz + '-kora.bin')); I.tofile(os.path.join(TMP, naz + '-kora-indeks.bin'))
        opis.append({'nazwa': naz, 'ziarno': ziarno, 'kartek': len(K), 'wierzcholkiKory': len(V), 'trojkatyKory': len(I), 'srodekKorony': c.round(3).tolist(), 'promienKorony': R.round(3).tolist(), 'lisci': len(X)})
        print(opis[-1])
    json.dump({'odmiany': opis, **g}, open(os.path.join(TMP, 'model.json'), 'w'), indent=1)

# ------------------------------------------------------------------------------------------------ obrazki

def material(plik, tryb, lisc):
    m = bpy.data.materials.new('m'); m.use_nodes = True; nt = m.node_tree; L = nt.links; nt.nodes.clear(); nowy = nt.nodes.new
    out, em, tx, at = nowy('ShaderNodeOutputMaterial'), nowy('ShaderNodeEmission'), nowy('ShaderNodeTexImage'), nowy('ShaderNodeAttribute')
    tx.image = bpy.data.images.load(plik, check_existing=True); tx.extension = 'CLIP' if lisc else 'REPEAT'; at.attribute_name = 'kol' if tryb == 'barwa' else 'nrm'
    if tryb == 'barwa':
        mx = nowy('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1
        L.new(tx.outputs['Color'], mx.inputs['A']); L.new(at.outputs['Color'], mx.inputs['B']); L.new(mx.outputs['Result'], em.inputs['Color'])
    else: L.new(at.outputs['Color'], em.inputs['Color'])
    if lisc:
        tr, ms, gt = nowy('ShaderNodeBsdfTransparent'), nowy('ShaderNodeMixShader'), nowy('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = 0.45
        L.new(tx.outputs['Alpha'], gt.inputs[0]); L.new(gt.outputs[0], ms.inputs['Fac']); L.new(tr.outputs[0], ms.inputs[1]); L.new(em.outputs[0], ms.inputs[2]); L.new(ms.outputs[0], out.inputs['Surface'])
    else: L.new(em.outputs[0], out.inputs['Surface'])
    return m

def siatka(naz):
    """Pelne drzewo z kartek i kory z wypieku, z barwa zaciemnienia i normalna w atrybutach."""
    K = np.fromfile(os.path.join(TMP, naz + '-kartki.bin'), np.float32).reshape(-1, 16); V = np.fromfile(os.path.join(TMP, naz + '-kora.bin'), np.float32).reshape(-1, 10)
    I = np.fromfile(os.path.join(TMP, naz + '-kora-indeks.bin'), np.uint32).reshape(-1, 3); rog = np.array([(-1, -1), (1, -1), (1, 1), (-1, 1)], np.float32); n = len(K)
    P = (K[:, None, 0:3] + (K[:, None, 4:7] * rog[None, :, :1] + K[:, None, 8:11] * rog[None, :, 1:]) * K[:, None, 3:4]).reshape(-1, 3)
    N = norm(K[:, None, 12:15] + (K[:, None, 4:7] * rog[None, :, :1] + K[:, None, 8:11] * rog[None, :, 1:]) * 0.3).reshape(-1, 3)
    kaf = K[:, 7].astype(int); UV = ((np.stack([kaf % RZAD, RZAD - 1 - kaf // RZAD], 1)[:, None] + rog[None] * 0.5 + 0.5) / RZAD).reshape(-1, 2)
    C = np.repeat(0.38 + 0.62 * K[:, 11], 4); me = bpy.data.meshes.new(naz)
    me.from_pydata(np.concatenate([P, V[:, :3]]).tolist(), [], [tuple(range(4 * k, 4 * k + 4)) for k in range(n)] + (I + 4 * n).tolist())
    uv = np.concatenate([UV, V[:, 6:8]]); kol = np.concatenate([C, V[:, 8]]); nrm = np.concatenate([N, V[:, 3:6]]) * 0.5 + 0.5
    u = me.uv_layers.new(name='UVMap'); u.data.foreach_set('uv', uv[tab(me.loops, 'vertex_index', np.int32, 1)].astype(np.float32).ravel())
    for nazwa, w in (('kol', np.repeat(kol[:, None], 3, 1)), ('nrm', nrm)):
        me.color_attributes.new(nazwa, 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.concatenate([w, np.ones((len(w), 1))], 1).astype(np.float32).ravel())
    me.polygons.foreach_set('material_index', np.r_[np.zeros(n, np.int32), np.ones(len(I), np.int32)])
    return me, np.concatenate([P, V[:, :3]])

def obrazki():
    czysc(); opis = json.load(open(os.path.join(TMP, 'model.json')))['odmiany']; kora = os.path.join(REPO, 'dema', 'budynki-miasta', 'drzewa-liscie', 'kora.png'); kam = cycles(KLATKA * 2, 20); wpisy = []
    atlasy = {t: np.zeros((KLATKA * len(ELEWACJE) * len(opis), KLATKA * AZYMUTY, 4), np.float32) for t in ('barwa', 'normalna')}
    mats = {t: [material(os.path.join(WYJ, 'liscie.png'), t, True), material(kora, t, False)] for t in atlasy}
    for vi, o in enumerate(opis):
        me, P = siatka(o['nazwa']); ob = bpy.data.objects.new('d', me); bpy.context.scene.collection.objects.link(ob); sr = (P.min(0) + P.max(0)) / 2; bok = float(np.linalg.norm(P - sr, axis=1).max() * 2.02)
        wpisy.append({'nazwa': o['nazwa'], 'srodek': sr.round(3).tolist(), 'bok': round(bok, 3)})
        for t, atlas in atlasy.items():
            bpy.context.scene.view_settings.view_transform = 'Raw' if t == 'normalna' else 'Standard'; me.materials.clear()
            mi = np.r_[np.zeros(len(me.polygons) - o['trojkatyKory'], np.int32), np.ones(o['trojkatyKory'], np.int32)]
            for m in mats[t]: me.materials.append(m)
            me.polygons.foreach_set('material_index', mi); me.update()
            for ej, el in enumerate(ELEWACJE):
                for ak in range(AZYMUTY):
                    az, e = 2 * math.pi * ak / AZYMUTY, math.radians(el); kadr(kam, Vector(sr), Vector((math.cos(az) * math.cos(e), math.sin(az) * math.cos(e), math.sin(e))), bok)
                    a = render(os.path.join(TMP, 'obrazek.png')).reshape(KLATKA, 2, KLATKA, 2, 4); al = a[..., 3].mean((1, 3)); rgb = (a[..., :3] * a[..., 3:]).sum((1, 3)) / np.maximum(a[..., 3:].sum((1, 3)), 1e-6)
                    y = (vi * len(ELEWACJE) + ej) * KLATKA; atlas[y:y + KLATKA, ak * KLATKA:(ak + 1) * KLATKA] = np.concatenate([rgb, al[..., None]], 2)
        bpy.data.objects.remove(ob, do_unlink=True); print('obrazki', o['nazwa'], round(bok, 2))
    n = atlasy['normalna']; n[..., 3] = atlasy['barwa'][..., 3]; a = rozlej2(atlasy['barwa']); zapisz(os.path.join(WYJ, 'obrazki.png'), a); n = rozlej2(n); n[..., 3] = 1; zapisz(os.path.join(WYJ, 'obrazki-n.png'), n)
    m = atlasy['barwa'][..., 3] > 0.5; lin = np.where(a[..., :3] <= 0.04045, a[..., :3] / 12.92, ((a[..., :3] + 0.055) / 1.055) ** 2.4)
    json.dump({'klatka': KLATKA, 'azymuty': AZYMUTY, 'elewacje': ELEWACJE, 'odmiany': wpisy, 'srednia': lin[m].mean(0).round(4).tolist()}, open(os.path.join(TMP, 'obrazki.json'), 'w'))

def rozlej2(a):
    """`rozlej` osobno dla kazdej klatki (potega dwojki), zeby barwy nie przechodzily miedzy widokami."""
    o = a.copy()
    for y in range(0, a.shape[0], KLATKA):
        for x in range(0, a.shape[1], KLATKA): o[y:y + KLATKA, x:x + KLATKA] = rozlej(a[y:y + KLATKA, x:x + KLATKA])
    return o

ETAPY = {'galazki': galazki, 'model': model, 'obrazki': obrazki}
for e in sys.argv[sys.argv.index('--') + 1:]: ETAPY[e]()
print('KONIEC')
