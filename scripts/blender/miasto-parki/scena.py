# PARKI — podgląd w Blenderze: składa park z danych gry (`.tmp/modele-parki/uklad.json`, zapisuje je `uklad.mjs` obok), propów, drzew i modeli.
# Ocena wyglądu końcowego tylko w grze: tam są prawdziwe światła i materiał. Tu ocenia się kształt, skalę i układ.
#   blender -b --factory-startup -t 2 --python scripts/blender/miasto-parki/scena.py -- <zadanie> [nazwa=wartość…]
import bpy, json, math, sys, struct, time
from pathlib import Path
import numpy as np
from mathutils import Matrix, Vector
TU = Path(__file__).resolve().parent; sys.path.insert(0, str(TU)); REPO = TU.parents[2]; OUT = REPO / '.tmp/modele-parki'; TN2 = REPO / 'dema/budynki-miasta/tn2'
import siatka as SI, czesci as CZ, lunapark as LU, tor as TO, zielen as ZI
LU.RUCHOME = False
TYL = 'tyl=1' in sys.argv
def _drzewko(rodzaj, wys, barwa='swieza'):
    def f(lod): s = SI.Siatka(lod); ZI.drzewko(s, 0, 0, wys, rodzaj=rodzaj, barwa=barwa); return s
    return f
WSZYSTKIE = {**{'d-kuliste': _drzewko('kuliste', 4.5), 'd-smukle': _drzewko('smukle', 5.5, 'ciemna'), 'd-parasol': _drzewko('parasol', 5.0, 'oliwka'), 'd-male': _drzewko('kuliste', 3.0)}, **CZ.MODELE, **ZI.MODELE, **{'l-' + k: v for k, v in {**LU.STOJA, **LU.RUCH}.items()}}

CT = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def glb(p):
    b = open(p, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; return json.loads(b[20:20 + n]), b[28 + n:]
def acc(j, B, i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = CT[a['componentType']]; c = NC[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); s = v.get('byteStride'); n = a['count']
    if s and s != c * t().itemsize: q = np.lib.stride_tricks.as_strided(np.frombuffer(B, t, offset=o, count=1), (n, c), (s, t().itemsize)).copy()
    else: q = np.frombuffer(B, t, n * c, o).reshape(-1, c)
    return q / (65535 if t is np.uint16 else 255) if a.get('normalized') else q
zY = lambda P: np.column_stack([P[:, 0], -P[:, 2], P[:, 1]])


def material():
    """Jeden materiał: barwa, (szorstkość, metal, przezroczystość) i świecenie z atrybutów narożników."""
    m = bpy.data.materials.get('park')
    if m: return m
    m = bpy.data.materials.new('park'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; b = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    def at(n): a = N.new('ShaderNodeAttribute'); a.attribute_name = n; return a
    k, w, e = at('kolor'), at('wl'), at('em'); s = N.new('ShaderNodeSeparateXYZ'); L.new(k.outputs['Color'], b.inputs['Base Color']); L.new(w.outputs['Vector'], s.inputs[0]); L.new(s.outputs[0], b.inputs['Roughness']); L.new(s.outputs[1], b.inputs['Metallic']); L.new(e.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1
    if TYL:      # `tyl=1`: lewe strony trójkątów na różowo — gra ich nie rysuje, więc taka plama to dziura albo ściana na lewą stronę
        g, x, r = N.new('ShaderNodeNewGeometry'), N.new('ShaderNodeMixShader'), N.new('ShaderNodeEmission'); r.inputs[0].default_value = (1, 0, .6, 1); r.inputs[1].default_value = 3; o = next(n for n in N if n.type == 'OUTPUT_MATERIAL'); L.new(g.outputs['Backfacing'], x.inputs[0]); L.new(b.outputs[0], x.inputs[1]); L.new(r.outputs[0], x.inputs[2]); L.new(x.outputs[0], o.inputs[0])
    return m


def mesh(nazwa, P, F, kolor, wl=None, em=None, N=None):
    """P (n, 3), F (m, 3), kolor na wierzchołek (n, 3)."""
    me = bpy.data.meshes.new(nazwa); n, m = len(P), len(F); me.vertices.add(n); me.vertices.foreach_set('co', np.asarray(P, np.float32).ravel()); me.loops.add(m * 3); me.loops.foreach_set('vertex_index', np.asarray(F, np.int32).ravel()); me.polygons.add(m); me.polygons.foreach_set('loop_start', np.arange(0, m * 3, 3, dtype=np.int32)); me.polygons.foreach_set('loop_total', np.full(m, 3, np.int32)); me.update()
    c = me.color_attributes.new('kolor', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', np.column_stack([np.broadcast_to(kolor, (n, 3)), np.ones(n)]).astype(np.float32).ravel())
    a = me.attributes.new('wl', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', np.broadcast_to((.6, 0, 0) if wl is None else wl, (n, 3)).astype(np.float32).ravel())
    c = me.color_attributes.new('em', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', np.column_stack([np.broadcast_to((0, 0, 0) if em is None else em, (n, 3)), np.ones(n)]).astype(np.float32).ravel())
    if N is not None: me.polygons.foreach_set('use_smooth', np.ones(m, bool)); me.normals_split_custom_set_from_vertices([tuple(v) for v in np.asarray(N, float)])
    me.materials.append(material()); return me


def z_ról(D, noc):
    """Dane umowy tn-1 → barwa, własności, świecenie (przybliżenie `materialTn`)."""
    r = np.round(D[:, 13]).astype(int) % 32; k = D[:, 10:13].copy(); w = np.tile((.62, 0., 0.), (len(D), 1)); e = np.zeros((len(D), 3)); q = lambda n: r == SI.R[n]
    w[q('okladzina')] = (.38, 0, 0); w[q('zloto')] = (.34, .6, 0); w[q('grafit')] = (.42, .3, 0); w[q('szklo')] = (.06, 0, 0); w[q('urzadzenia')] = (.45, .5, 0)
    for n in ('okno', 'okno-biuro', 'drzwi', 'witryna'): k[q(n)] = (.03, .105, .115); w[q(n)] = (.08, 0, 0); e[q(n)] = A3(1, .72, .42) * (1.5 if noc else .04)
    k[q('szklo-hali')] = (.30, .50, .55); w[q('szklo-hali')] = (.10, 0, 0); e[q('szklo-hali')] = A3(1, .62, .30) * (1.0 if noc else 0)
    s = q('swiatlo'); e[s] = D[s][:, 10:13] * D[s][:, 15:16] * 5 * (1 if noc else D[s][:, 16:17]); z = q('zloto'); e[z] = A3(1, .66, .26) * (.35 if noc else 0)
    return k, w, e
A3 = lambda *a: np.array(a, float)


def z_siatki(nazwa, s, noc=False):
    D = s.tablica(); _, i, od = np.unique(np.round(D[:, :16], 3), axis=0, return_index=True, return_inverse=True); V = D[i]; k, w, e = z_ról(V, noc); return mesh(nazwa, V[:, :3], od.reshape(-1, 3), k, w, e, V[:, 3:6])


def budowla_tn(plik, noc=False, lod=1):
    j, B = glb(plik); g = next(m for m in j['meshes'] if m['name'] == 'lod%d' % lod) if any(m['name'] == 'lod0' for m in j['meshes']) else j['meshes'][lod]; p = g['primitives'][0]; a = {n: acc(j, B, i) for n, i in p['attributes'].items()}; n = len(a['POSITION'])
    D = np.zeros((n, 19)); D[:, :3], D[:, 3:6], D[:, 10:13], D[:, 13:15], D[:, 15:18] = zY(a['POSITION']), zY(a['NORMAL']), a['COLOR_0'][:, :3] * 2, a['_ROLA'], a['_PAR']; k, w, e = z_ról(D, noc); return mesh(Path(plik).stem, D[:, :3], acc(j, B, p['indices']).reshape(-1, 3), k, w, e, D[:, 3:6])


def zestaw(plik, noc=False):
    """Propy i drzewa: węzeł → siatka; barwa z tabeli materiałów manifestu (COLOR_0: ton, id / 15, światło / 8)."""
    j, B = glb(str(plik) + '.glb'); man = json.load(open(str(plik) + '.json', encoding='utf-8')); M = man['materialy']; T = {}
    lista = M if isinstance(M, list) else [dict(v, id=v.get('id', int(k) if str(k).isdigit() else i)) for i, (k, v) in enumerate(M.items())]
    for i, m in enumerate(lista): T[m.get('id', i)] = m
    kol = lambda m: np.array(m.get('barwa') or m.get('kolor') or m.get('albedo') or (.5, .5, .5), float)[:3]; out = {}
    def wezel(i, M0):
        n = j['nodes'][i]; M1 = M0 @ (np.array(n['matrix'], float).reshape(4, 4).T if 'matrix' in n else macierz(n))
        if 'mesh' in n:
            p = j['meshes'][n['mesh']]['primitives'][0]; a = {k: acc(j, B, v) for k, v in p['attributes'].items()}; P = np.column_stack([a['POSITION'], np.ones(len(a['POSITION']))]) @ M1.T; Nn = a['NORMAL'] @ np.linalg.inv(M1[:3, :3]); C = a['COLOR_0']; ident = np.round(C[:, 1] * 15).astype(int); K = np.array([kol(T.get(q, {})) for q in range(max(max(T) + 1, 16))])[ident]; ton = (C[:, 0] - .5) * 2; sw = np.round(C[:, 2] * 8).astype(int) if 'propy' in man else np.zeros(len(C), int)
            K = np.clip(K * (1 + .5 * ton[:, None]), 0, 1); e = np.zeros_like(K); bar = {2: (1, .72, .42), 3: (.9, .95, 1), 4: (1, .1, .05), 5: (.2, .9, 1), 6: (1, .3, .8), 7: (1, .4, .1), 1: (1, .8, .5)}
            for q, b in bar.items(): m = sw == q; e[m] = A3(*b) * (3.0 if noc else .12); K[m] = A3(.8, .8, .78)
            out[n['name']] = mesh(n['name'], zY(P[:, :3]), acc(j, B, p['indices']).reshape(-1, 3), K, (.7, 0, 0), e, SI.norm(zY(Nn)))
        for c in n.get('children', []): wezel(c, M1)
    for i in j['scenes'][0]['nodes']: wezel(i, np.eye(4))
    return out, man


def macierz(n):
    x, y, z, w = n.get('rotation', (0, 0, 0, 1)); R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(n.get('scale', (1, 1, 1))); M = np.eye(4); M[:3, :3] = R; M[:3, 3] = n.get('translation', (0, 0, 0)); return M


def postaw(me, x=0, y=0, z=0, kat=0.0, skala=1.0, nazwa=None):
    o = bpy.data.objects.new(nazwa or me.name, me); o.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Rotation(kat, 4, 'Z') @ Matrix.Scale(skala, 4); bpy.context.scene.collection.objects.link(o); return o


# rodzaje gruntu z `przekroje.js`: numer → barwa z `gruntMiasta3D.js`
GRUNT = {24: (.062, .108, .046), 25: (.37, .36, .34), 26: (.03, .10, .10), 27: (.47, .44, .40), 28: (.028, .055, .13), 29: (.05, .075, .03), 14: (.45, .38, .28)}
MOTYW = (((.75, .06, .55), (.32, .1, .75)), ((.1, .62, .75), (.8, .85, .86)), ((.85, .62, .05), (.85, .3, .04)), ((.75, .05, .06), (.85, .35, .5)))


def material_drzew(noc=False):
    """Drzewa z gry: atlas liści z wyciętą alfą, kora i barwa lasu Planety 21 (ten sam wzór co `las21` w `drzewaLiscie3D.js`)."""
    m = bpy.data.materials.new('drzewa'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; b = next(n for n in N if n.type == 'BSDF_PRINCIPLED'); wy = next(n for n in N if n.type == 'OUTPUT_MATERIAL'); K = REPO / 'dema/budynki-miasta/drzewa-liscie'
    def tex(p): t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(str(K / p)); return t
    def mix(f, x, y): q = N.new('ShaderNodeMix'); q.data_type = 'RGBA'; [L.new(v, q.inputs[i]) if hasattr(v, 'links') else setattr(q.inputs[i], 'default_value', v) for i, v in ((0, f), (6, x), (7, y))]; return q.outputs[2]
    def razy(x, y): q = N.new('ShaderNodeMix'); q.data_type = 'RGBA'; q.blend_type = 'MULTIPLY'; q.inputs[0].default_value = 1; q.clamp_result = False; [L.new(v, q.inputs[i]) if hasattr(v, 'links') else setattr(q.inputs[i], 'default_value', v) for i, v in ((6, x), (7, y))]; return q.outputs[2]
    def rach(op, x, y): q = N.new('ShaderNodeMath'); q.operation = op; [L.new(v, q.inputs[i]) if hasattr(v, 'links') else setattr(q.inputs[i], 'default_value', v) for i, v in ((0, x), (1, y))]; return q.outputs[0]
    a = N.new('ShaderNodeAttribute'); a.attribute_name = 'lisc'; s = N.new('ShaderNodeSeparateXYZ'); L.new(a.outputs['Vector'], s.inputs[0]); los = N.new('ShaderNodeObjectInfo').outputs['Random']; atl, kora = tex('miasto-liscie.png'), tex('kora.png')
    SR = (.117, .217, .024); wz = lambda c, k=1.0: tuple(k * q / r for q, r in zip(c, SR)) + (1,); los2 = rach('FRACT', rach('MULTIPLY', los, 71.93), 0)
    lisc = razy(razy(wz((.11, .199, .027), 1.5), mix(los2, (.24, .37, .55, 1), (.66, .63, .47, 1))), mix(rach('MULTIPLY_ADD', los, .5), (.72, .84, 1, 1), (1.2, 1.1, .86, 1))); bor = mix(los, wz((.034, .078, .02)), wz((.05, .092, .021)))
    barwa = razy(atl.outputs['Color'], mix(s.outputs[2], lisc, bor)); ciemno = rach('MULTIPLY_ADD', s.outputs[0], .55); N[ciemno.node.name].inputs[2].default_value = .45; L.new(razy(mix(s.outputs[1], kora.outputs['Color'], barwa), ciemno), b.inputs['Base Color']); b.inputs['Roughness'].default_value = .8
    pr, mx = N.new('ShaderNodeBsdfTransparent'), N.new('ShaderNodeMixShader'); L.new(rach('MAXIMUM', rach('GREATER_THAN', atl.outputs['Alpha'], .42), rach('SUBTRACT', 1.0, s.outputs[1])), mx.inputs[0]); L.new(pr.outputs[0], mx.inputs[1]); L.new(b.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], wy.inputs[0]); return m


# gatunek z układu → kształt z zestawu miasta (`KSZTALT_GATUNKU` w `drzewaLiscie3D.js`)
KSZTALT = dict(dab='buk', buk='buk', brzoza='buk', topola='topola', swierk='swierk', sosna='sosna', krzew='krzew', podszyt='krzew')


def drzewa_miasta(lod=0):
    """Zestaw `miasto` z gry: kształt → lista (siatka, wysokość [m])."""
    K = REPO / 'dema/budynki-miasta/drzewa-liscie'; man = json.load(open(K / 'miasto.json', encoding='utf-8')); j, B = glb(K / 'miasto.glb'); mat = material_drzew(); out = {}; siatki = {n['name']: j['meshes'][n['mesh']]['primitives'][0] for n in j['nodes'] if 'mesh' in n}
    for od in man['odmiany']:
        p = siatki[od['lod'][lod]['wezel']]; a = {k: acc(j, B, v) for k, v in p['attributes'].items()}; F = acc(j, B, p['indices']).reshape(-1, 3); C = a['COLOR_0']; me = mesh(od['nazwa'], zY(a['POSITION']), F, (1, 1, 1), N=SI.norm(zY(a['NORMAL']))); me.materials.clear(); me.materials.append(mat)
        q = me.attributes.new('lisc', 'FLOAT_VECTOR', 'POINT'); q.data.foreach_set('vector', np.column_stack([C[:, 0], C[:, 1], np.full(len(C), od['gatunek'] in ('swierk', 'sosna'))]).astype(np.float32).ravel())
        u = me.uv_layers.new(name='uv'); T = a['TEXCOORD_0'][F.ravel()]; u.data.foreach_set('uv', np.column_stack([T[:, 0], 1 - T[:, 1]]).astype(np.float32).ravel()); out.setdefault(od['gatunek'], []).append((me, od['wysokosc']))
    return out


class Park:
    """Wspólne siatki (propy, drzewa, części) i stawianie parków w scenie."""
    def __init__(s, noc=False): s.noc = noc; s.U = json.load(open(OUT / 'uklad.json', encoding='utf-8')); s.pr, _ = zestaw(REPO / 'dema/propy-miasta/modele/propy-neon', noc); s.dr = drzewa_miasta(); s.dman = {w['nazwa']: w for w in json.load(open(REPO / 'dema/propy-miasta/modele/drzewa-neon.json', encoding='utf-8'))['drzewa']}; s.cz = {}; s.brak = set()
    def czesc(s, m):
        if m not in s.cz: s.cz[m] = z_siatki(m, WSZYSTKIE[m](0), s.noc)
        return s.cz[m]
    def drzewo(s, g, w):
        t = s.dr.get(KSZTALT.get(g, '')); stary = s.dman.get(f'{g}-{w}')
        return (*t[(w - 1) % len(t)], stary['wysokosc'] if stary else 0) if t else None
    def postaw(s, klucz, x0=0, y0=0, drzewa=True, h=lambda x, y: 0.0):
        U = s.U[klucz]
        for k in U['kawalki']:
            P = np.array(k['p']).reshape(-1, 3) + (k['ox'], k['oy'], 0); W = np.array(k['w']).reshape(-1, 4); F = np.array(k['i']).reshape(-1, 3); r = np.round(W[:, 0]).astype(int); K = np.array([GRUNT.get(q, (.5, .5, .5)) for q in range(32)])[r]; e = np.zeros_like(K); L = np.random.default_rng(1); e[r == 14] = A3(1.25, .82, .44) * (2 if s.noc else .05)
            m = r == 29; t = np.clip(np.round((W[m, 3] * 10 % 1) * 10).astype(int), 0, 3); a = np.array(MOTYW)[t]; K[m] = np.where(L.uniform(size=(m.sum(), 1)) < .55, a[:, 0], a[:, 1]) * .55 + A3(.05, .08, .03) * .45
            if not U.get('polozone'): P[:, 2] += np.array([h(a, b) for a, b in P[:, :2]])
            postaw(mesh('grunt', P, F, K, (.85, 0, 0), e), x0, y0)
        for q in U['propy']:
            z = q['z'] + h(q['x'], q['y'])
            if q['rodzina'] == 'las':
                if drzewa and (d := s.drzewo(q['gatunek'], q['wariant'])): postaw(d[0], x0 + q['x'], y0 + q['y'], z, q['kat'], q['skala'] * (d[2] or d[1]) / d[1])
                continue
            me = s.pr.get(f"prop__{q['rodzina']}-{q['wariant'] or 1}") or s.pr.get(f"prop__{q['rodzina']}")
            if me: postaw(me, x0 + q['x'], y0 + q['y'], z, q['kat'], q['skala'])
            else: s.brak.add(q['rodzina'])
        for q in U['czesci']: postaw(s.czesc(q['model'][11:] if q['model'].startswith('tn-bo-park-') else 'l-' + q['model'][15:]), x0 + q['x'], y0 + q['y'], h(q['x'], q['y']), q['obrot'])


def lunapark(noc, x0=0, y0=0, t=30.0, lod=0, uklad=None):
    """Części ruchome wesołego miasteczka w chwili t [s]; miejsca urządzeń z układu `uklad` (lista `czesci`)."""
    me = {n: z_siatki('l-' + n, f(lod), noc) for n, f in LU.RUCH.items()}; K, C, L, B = LU.KOLO, LU.KARUZELA, LU.LANCUCH, LU.AUTODROM; T0 = 2 * math.pi; P = lambda n, x, y, z=0, k=0: postaw(me[n], x0 + x, y0 + y, z, k)
    for q in uklad['czesci']:
        n, x, y, k0 = q['model'][15:] if q['model'].startswith('tn-bo-lunapark-') else '', q['x'], q['y'], q['obrot']
        if n == 'karuzela': P('karuzela-tarcza', x, y, 0, k0 + t * T0 / C['okres'])
        elif n == 'lancuch': P('lancuch-korona', x, y, 0, k0 + t * T0 / L['okres'])
        elif n == 'autodrom': P('autka-0', x, y, 0, k0 + t * T0 / B['okres'][0]); P('autka-1', x, y, 0, k0 - t * T0 / B['okres'][1])
        elif n == 'kolo':
            f0 = t * T0 / K['okres']; o = P('kolo-obrecz', x, y); o.matrix_world = Matrix.Translation((x0 + x, y0 + y, K['h'])) @ Matrix.Rotation(k0, 4, 'Z') @ Matrix.Rotation(-f0, 4, 'Y')
            for i in range(K['gondol']): f = T0 * i / K['gondol'] + f0; P('gondola-%d' % (i % 4), x + K['r'] * math.cos(f) * math.cos(k0), y + K['r'] * math.cos(f) * math.sin(k0), K['h'] + K['r'] * math.sin(f), k0)
        elif n == 'tor':
            T = LU.tor(); J = TO.przejazd(T); d = TO.SKLAD['wagon'] + TO.SKLAD['przerwa']
            for nr in range(2):
                s0 = J['s'][int(((t / J['obieg'] + nr / 2) % 1) * J['N'])]
                for w in range(TO.SKLAD['wagonow']):
                    p, k, r, u = (v[0] for v in TO.rama(T, np.array([s0 - w * d]))); p = p - u * TO.NIZEJ; o = postaw(me[('czolo-%d' if w == 0 else 'wagon-%d') % nr]); o.matrix_world = Matrix(((k[0], -r[0], u[0], x0 + p[0]), (k[1], -r[1], u[1], y0 + p[1]), (k[2], -r[2], u[2], p[2]), (0, 0, 0, 1)))


def cytadela(noc):
    """Iglica z gry (poziom uproszczony): barwa z materiału pliku."""
    j, B = glb(REPO / 'dema/budynki-miasta/cytadela/cytadela-iglica-lod1.glb'); P, F, K, W, n0 = [], [], [], [], 0
    def wezel(i, M0):
        nonlocal n0
        n = j['nodes'][i]; M1 = M0 @ (np.array(n['matrix'], float).reshape(4, 4).T if 'matrix' in n else macierz(n))
        for p in j['meshes'][n['mesh']]['primitives'] if 'mesh' in n else ():
            q = acc(j, B, p['attributes']['POSITION']); q = (np.column_stack([q, np.ones(len(q))]) @ M1.T)[:, :3]; m = j['materials'][p['material']].get('pbrMetallicRoughness', {}); P.append(zY(q)); F.append(acc(j, B, p['indices']).reshape(-1, 3).astype(int) + n0); n0 += len(q); K.append(np.tile(m.get('baseColorFactor', (.7, .7, .7, 1))[:3], (len(q), 1))); W.append(np.tile((m.get('roughnessFactor', .6), m.get('metallicFactor', 0) * .5, 0), (len(q), 1)))
        for c in n.get('children', []): wezel(c, M1)
    for i in j['scenes'][0]['nodes']: wezel(i, np.eye(4))
    return mesh('cytadela', np.concatenate(P), np.concatenate(F), np.concatenate(K), np.concatenate(W))


def podpisy(plik, L, tytul=''):
    """Podpisy pod rzeczami: [(tekst, x, y)] w metrach sceny."""
    from bpy_extras.object_utils import world_to_camera_view as wk
    sc = bpy.context.scene; bpy.context.view_layer.update(); W, H = sc.render.resolution_x, sc.render.resolution_y; json.dump(dict(tytul=tytul, napisy=[(t, wk(sc, sc.camera, Vector((x, y, 0))).x * W, (1 - wk(sc, sc.camera, Vector((x, y, 0))).y) * H) for t, x, y in L]), open(OUT / (plik + '.json'), 'w', encoding='utf-8'), ensure_ascii=False)


def wysokosc_z(G):
    """Wysokość ziemi z siatki `grunt` układu na stoku: funkcja (x, y) i siatka terenu do narysowania."""
    m, k, n = G['m'], G['krok'], G['n']; W = np.array(G['w']).reshape(n, n)
    def h(x, y): a, b = min(max((x + m) / k, 0), n - 1.001), min(max((y + m) / k, 0), n - 1.001); i, j = int(a), int(b); f, g = a - i, b - j; return float((W[j, i] * (1 - f) + W[j, i + 1] * f) * (1 - g) + (W[j + 1, i] * (1 - f) + W[j + 1, i + 1] * f) * g)
    X, Y = np.meshgrid(-m + np.arange(n) * k, -m + np.arange(n) * k); P = np.stack([X.ravel(), Y.ravel(), W.ravel() - .09], 1); i = (np.arange(n - 1)[None] + n * np.arange(n - 1)[:, None]).ravel(); F = np.concatenate([np.stack([i, i + 1, i + n + 1], 1), np.stack([i, i + n + 1, i + n], 1)]); return h, (P, F)


def otoczenie(noc, W=1600, H=1000, probki=24):
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = probki; sc.render.resolution_x, sc.render.resolution_y = W, H; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .25 if not noc else .9
    w = bpy.data.worlds.new('niebo'); sc.world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = (.42, .56, .80, 1) if not noc else (.05, .075, .14, 1); b.inputs[1].default_value = .85 if not noc else .35
    l = bpy.data.lights.new('slonce', 'SUN'); l.energy = 4.2 if not noc else .22; l.color = (1, .94, .84) if not noc else (.6, .72, 1); l.angle = .01; o = bpy.data.objects.new('slonce', l); o.rotation_euler = (math.radians(46), 0, math.radians(-128)); sc.collection.objects.link(o)
    l.shadow_maximum_resolution = .02 if hasattr(l, 'shadow_maximum_resolution') else 0


def kamera(cel, odl, kat_od_pionu=50, kurs=0.0, fov=28):
    """`kurs` 0 — patrzy na północ (+y), obraz z góry od strony frontu."""
    c = bpy.data.cameras.new('k'); c.angle = math.radians(fov); c.clip_end = 20000; c.clip_start = .5; o = bpy.data.objects.new('k', c); p = math.radians(kat_od_pionu); k = math.radians(kurs); d = Vector((math.sin(p) * math.sin(k), -math.sin(p) * math.cos(k), math.cos(p))); o.location = Vector(cel) + d * odl; o.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); bpy.context.scene.collection.objects.link(o); bpy.context.scene.camera = o; return o


def render(plik): bpy.context.scene.render.filepath = str(OUT / plik); bpy.context.scene.render.image_settings.file_format = 'PNG'; t = time.time(); bpy.ops.render.render(write_still=True); print('RENDER', plik, round(time.time() - t, 1), 's', flush=True)
def teren(r, kolor=(.075, .10, .05), z=-.02): P = [(-r, -r, z), (r, -r, z), (r, r, z), (-r, r, z)]; return postaw(mesh('teren', P, [(0, 1, 2), (0, 2, 3)], kolor, (.95, 0, 0)))
def ulica(x0, x1, y, w=13): P = [(x0, y - w, .02), (x1, y - w, .02), (x1, y, .02), (x0, y, .02)]; postaw(mesh('ulica', P, [(0, 1, 2), (0, 2, 3)], (.05, .053, .058))); postaw(mesh('chodnik', [(x0, y - 3, .15), (x1, y - 3, .15), (x1, y, .15), (x0, y, .15)], [(0, 1, 2), (0, 2, 3)], (.27, .265, .25)))


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]; zad = a[0]; o = dict(q.split('=', 1) for q in a[1:]); noc = o.get('noc') == '1'; bpy.ops.wm.read_factory_settings(use_empty=True); t0 = time.time()
    if zad == 'park':
        P = Park(noc); k = o.get('co', 'park-sredni-bo0'); G = P.U[k].get('grunt'); h, siatka = wysokosc_z(G) if G else (lambda x, y: 0.0, None); P.postaw(k, h=h); hy = P.U[k]['gl'] / 2; lunapark(noc, t=float(o.get('t', 30)), uklad=P.U[k]) if k.startswith('wesole') else None
        if G: postaw(mesh('zbocze', *siatka, (.075, .10, .05), (.95, 0, 0), None, np.tile((0, 0, 1.), (len(siatka[0]), 1)) * 0 + (0, 0, 1))); X = np.arange(-G['m'], G['m'] + 1, 4.0); [postaw(mesh('ulica', [p for x in X for p in ((x, a, h(x, a) + z), (x, b, h(x, b) + z))], [t for i in range(len(X) - 1) for t in ((2 * i, 2 * i + 2, 2 * i + 3), (2 * i, 2 * i + 3, 2 * i + 1))], c)) for a, b, z, c in ((-hy - 13.5, -hy - 3.5, .02, (.05, .053, .058)), (-hy - 3.5, -hy - .5, .15, (.27, .265, .25)))]
        else: teren(400); ulica(-300, 300, -hy - .5)
        otoczenie(noc, int(o.get('w', 1600)), int(o.get('h', 1000))); d = float(o.get('d', hy * 5.2)); kamera((float(o.get('x', 0)), float(o.get('y', 0)), float(o.get('z', 2))), d, float(o.get('p', 45)), float(o.get('k', 0)), float(o.get('fov', 28))); print('scena', round(time.time() - t0, 1), 's, brak propów', P.brak, flush=True); render(o.get('plik', f'{k}{"-noc" if noc else ""}.png'))
    elif zad == 'skwery':
        P = Park(noc); [P.postaw('park-maly-bo%d' % i, i * 34) for i in range(3)]; teren(300); ulica(-60, 130, -13.5, 13); otoczenie(noc, int(o.get('w', 1600)), int(o.get('h', 700))); kamera((34, 0, 1.5), float(o.get('d', 170)), float(o.get('p', 48)), 0, 34); render(o.get('plik', 'skwery.png'))
    elif zad == 'plansza':
        P = Park(noc); teren(3000); L = []; x = -330.0; y1, y2 = -250.0, 0.0
        for n, k in (('tn-pz-44-n-z1', 0), ('tn-pz-44-n-z2', 52)): postaw(budowla_tn(TN2 / (n + '.glb'), noc, 0), x + 24, y1 - 25 + k * .75)
        for q in range(4): postaw(P.pr['prop__czlowiek-%d' % (q + 1)], x + 10 + q * 3, y1 - 45, 0, q)
        L.append(('blok, 49 m', x + 24, y1 - 46)); x += 49 + 34
        for k in range(3): P.postaw('park-maly-bo%d' % k, x + 13 + k * 40, y1 - 26)
        L.append(('SKWER  26 × 26 m, trzy układy', x + 53, y1 - 46)); x += 106 + 42
        for k in range(3): P.postaw('park-sredni-bo%d' % k, x + 39 + k * 96, y1)
        L.append(('PARK  78 × 78 m, trzy układy', x + 135, y1 - 46))
        P.postaw('park-duzy-bo0', -290, y2 + 78 - 78); L.append(('DUŻY PARK  156 × 156 m', -290, y2 - 88))
        P.postaw('wesole-miasteczko-bo0', -70, y2 + 26); lunapark(noc, -70, y2 + 26, 31.0, uklad=P.U['wesole-miasteczko-bo0']); L.append(('WESOŁE MIASTECZKO  208 × 208 m', -70, y2 - 88))
        postaw(cytadela(noc), 220, y2 + 70); L.append(('cytadela, 292 m wysokości', 220, y2 - 88))
        otoczenie(noc, 2000, 1130, 32); kamera((-15, 5, 40), 1790, 57, 0, 30); podpisy('plansza.png', L); render('plansza.png')
    elif zad == 'budowla':                                           # gotowy plik gry innej sesji: z=<ścieżka.glb>, lod=0|1
        postaw(budowla_tn(REPO / o['glb'], noc, int(o.get('lod', 0)))); teren(600, (.30, .32, .33)); otoczenie(noc, int(o.get('w', 1600)), int(o.get('h', 900))); kamera((float(o.get('x', 0)), float(o.get('y', 0)), float(o.get('z', 2))), float(o.get('d', 130)), float(o.get('p', 45)), float(o.get('k', 0)), 28); render(o.get('plik', 'budowla.png'))
    elif zad == 'czesci':
        LU.RUCHOME = o.get('ruchome', '1') == '1'                     # ruchome=0: samo to, co stoi
        lista = o['co'].split(',') if o.get('co') else list(WSZYSTKIE); x = 0.0; lod = int(o.get('lod', 0)); X = []
        for n in lista: me = z_siatki(n, WSZYSTKIE[n](lod), noc); v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); w = float(o.get('odstep', 2.5)); x += w - v[:, 0].min(); postaw(me, x, -v[:, 1].min() * 0); X.append((n, x)); x += v[:, 0].max()
        teren(600, (.30, .32, .33)); otoczenie(noc, int(o.get('w', 1600)), int(o.get('h', 900))); kamera((x / 2 + 1, float(o.get('y', 0)), float(o.get('z', 2))), float(o.get('d', x * 1.9 + 8)), float(o.get('p', 58)), float(o.get('k', 20)), 28); render(o.get('plik', 'czesci.png'))
