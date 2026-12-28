# ROBOTY MIASTA — KADRY BRYŁ W BLENDERZE, bez przeglądarki i bez karty (Cycles na procesorze, cztery wątki). Bierze surowe kości po `buduj.py`, więc nie trzeba pakować zestawu.
#   python scripts/blender/roboty-miasta/render_bryly.py zadanie.json      uruchamia Blendera z najniższym priorytetem
# Zadanie: { lakier, dach, probki, ujecia: [{ plik, stoi: [{ robot, ruch, faza, x, y, z, kurs, lakier } albo { zestaw: plik bez rozszerzenia, robot: nazwa, … } dla gotowego modelu pojazdu], czl: [[x, y, kurs], …], x, y, z, d, az, el, fov, w, h }] }; kamera jak w warsztacie (`az`, `el` w stopniach, `fov` pionowy).
import json, os, subprocess, sys
from pathlib import Path
REPO = Path(__file__).resolve().parents[3]; BLENDER = os.environ.get('BLENDER', r'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe')

try: import bpy
except ImportError: sys.exit(subprocess.run([BLENDER, '-b', '--factory-startup', '-t', os.environ.get('WATKI', '4'), '--python-exit-code', '1', '-P', __file__, '--', sys.argv[1]], creationflags=0x40 if os.name == 'nt' else 0).returncode)      # poza Blenderem: uruchom go

import base64
import numpy as np
sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path(__file__).resolve().parents[1] / 'pojazdy-miasta')]
from siatka import MATERIALY, SWIATLA  # noqa: E402

SUR = REPO / '.tmp/roboty-miasta/surowe-kosci'; Z = json.loads(Path(sys.argv[sys.argv.index('--') + 1]).read_text(encoding='utf-8'))
lin = lambda h: [(((h >> q) & 255) / 255) ** 2.2 for q in (16, 8, 0)]
# barwa liniowo, chropowatość, metaliczność; `None` bierze lakier albo barwę płyt
PO = dict(pancerz=('dach', .42, 0), barwny=('lakier', .40, 0), pancerzSzary=((.27, .28, .30), .38, .6), kompozyt=((.040, .043, .049), .56, 0), chrom=((.66, .67, .69), .10, 1), mieszek=((.017, .017, .019), .62, 0), szczotka=((.46, .47, .49), .28, 1), farba=((.055, .060, .068), .50, 0),
          zlotoPol=((1.0, .71, .27), .24, 1), grafit=((.034, .037, .042), .46, .1), guma=((.024, .024, .026), .78, 0), stal=((.52, .54, .57), .42, .62), zloto=((.72, .48, .19), .38, .95), polysk=((.009, .010, .012), .14, 0), czern=((.005, .005, .0055), .85, 0), skora=((.52, .45, .36), .58, 0),
          lakier=('lakier', .35, 0), ceramika=('dach', .5, 0), dach=((.014, .018, .026), .34, 0), szybaPelna=((.018, .040, .060), .06, 0), pas=((.012, .085, .42), .36, 0), tapicerka=((.034, .036, .040), .7, 0), klosz=((.56, .60, .64), .12, 0), kloszTyl=((.30, .008, .007), .14, 0), ekran=((.010, .014, .019), .20, 0), odblask=((.80, .74, .06), .4, 0), szyba=((.007, .021, .036), .05, 0))
SW = dict(znak=((.10, .52, 1.0), 2.5), dzienne=((1, .95, .86), .95), glowne=((1, .95, .86), 1.2), tylne=((1, .035, .022), .6), nawL=((1, .035, .03), 2.4), kierL=((1, .36, .03), 3.0), zar=((1, .36, .07), 4.0))
S = bpy.context.scene; bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; pam = {}


def material(m, s, lak=None):
    lak = Z.get('lakier', 0xe0a012) if lak is None else lak; k = (m, s, lak)
    if k in pam: return pam[k]
    M = bpy.data.materials.new(f'{MATERIALY[m]}-{s}'); M.use_nodes = True; b = M.node_tree.nodes['Principled BSDF']; c, r, me = PO.get(MATERIALY[m], ((.5, .5, .5), .5, 0)); c = lin(lak) if c == 'lakier' else lin(Z.get('dach', 0xd2d5d3)) if c == 'dach' else c
    b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = me
    if s and SWIATLA[s] in SW: e, moc = SW[SWIATLA[s]]; b.inputs['Emission Color'].default_value = (*e, 1); b.inputs['Emission Strength'].default_value = moc
    pam[k] = M; return M


def siatka(nazwa, P, I, N=None, mat=None, ktory=None):
    me = bpy.data.meshes.new(nazwa); me.vertices.add(len(P)); me.vertices.foreach_set('co', P.astype(np.float32).ravel()); n = len(I); me.loops.add(n * 3); me.loops.foreach_set('vertex_index', I.astype(np.int32).ravel()); me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(0, n * 3, 3, dtype=np.int32)); me.polygons.foreach_set('loop_total', np.full(n, 3, np.int32))
    for m in mat or []: me.materials.append(m)
    if ktory is not None: me.polygons.foreach_set('material_index', ktory.astype(np.int32))
    me.update(calc_edges=True); me.validate(clean_customdata=False)
    if N is not None and len(me.vertices) == len(N): me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.normals_split_custom_set_from_vertices(N.astype(np.float32).tolist())
    o = bpy.data.objects.new(nazwa, me); S.collection.objects.link(o); return o


def obrotk(q): x, y, z, w = q; return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


ROBOTY = {}


def wczytaj(r, nr, zestaw=None, lak=None):
    """Egzemplarz `nr` robota `r`: obiekty kości i tabela klatek; drugi egzemplarz dzieli siatki z pierwszym."""
    if (r, nr) in ROBOTY: return ROBOTY[r, nr]
    if zestaw:
        J = json.loads((REPO / f'{zestaw}.json').read_text(encoding='utf-8')); m = next(q for q in J['modele'] if q['nazwa'] == r); p = m['poziomy'][0]; D = np.memmap(REPO / f'{zestaw}.bin', np.uint8, 'r'); n = p['wierzcholki']; P = np.frombuffer(D, np.float32, n * 3, p['poz']).reshape(-1, 3); d = np.frombuffer(D, np.uint8, n * 4, p['dane']).reshape(-1, 4); I = np.frombuffer(D, np.uint32 if p['idx32'] else np.uint16, p['indeksy'], p['idx']).reshape(-1, 3).astype(np.int32)
        N = np.frombuffer(D, np.int8, n * 4, p['norm']).reshape(-1, 4)[:, :3] / 127.0; ms = d[I[:, 0]][:, :2]; spis, kt = np.unique(ms, axis=0, return_inverse=True); o = siatka(r, P, I, N, [material(int(a), int(s), lak) for a, s in spis], kt.reshape(-1)); ROBOTY[r, nr] = ([(o, 0)], dict(ruchy=[['stoi', 1, 1, 0]]), np.array([[[0, 0, 0, 1, 0, 0, 0, 1]]], np.float32)); return ROBOTY[r, nr]
    if nr: W0 = wczytaj(r, 0); L = []; [L.append((S_kopia(o), k)) for o, k in W0[0]]; ROBOTY[r, nr] = (L, *W0[1:]); return ROBOTY[r, nr]
    J = json.loads((SUR / f'{r}.json').read_text(encoding='utf-8')); D = np.memmap(SUR / f'{r}.bin', np.uint8, 'r'); R = json.loads((SUR / f'{r}.ruch').read_text(encoding='utf-8'))[r]; KL = np.frombuffer(base64.b64decode(R['klatki']), np.float32).reshape(-1, len(J['kosci']), 8); L = []; wspolne = {}
    for i, b in enumerate(J['poziomy'][0]['bryly']):
        P = np.frombuffer(D, np.float32, b['wierz'] * 3, b['P']).reshape(-1, 3); N = np.frombuffer(D, np.float32, b['wierz'] * 3, b['N']).reshape(-1, 3); d = np.frombuffer(D, np.uint8, b['wierz'] * 4, b['D']).reshape(-1, 4); I = np.frombuffer(D, np.uint32, b['idx'], b['I']).reshape(-1, 3)
        klucz = (len(P), len(I), float(P[::97].sum())); o = wspolne.get(klucz)      # ta sama kość użyta drugi raz (noga, kontener) dzieli siatkę
        if o is None: ms = d[I[:, 0]][:, :2]; spis, kt = np.unique(ms, axis=0, return_inverse=True); o = wspolne[klucz] = siatka(f'{r}{i}', P, I, N, [material(int(a), int(s)) for a, s in spis], kt.reshape(-1))
        else: o = S_kopia(o)
        L.append((o, b['kosc']))
    ROBOTY[r, nr] = (L, R, KL); return ROBOTY[r, nr]


def S_kopia(o): k = o.copy(); S.collection.objects.link(k); return k


C = json.loads((REPO / '.tmp/roboty/czlowiek.json').read_text()); V = np.array(C['V']).reshape(-1, 3); bar = np.array(C['C']); spis, kt = np.unique(bar, axis=0, return_inverse=True); LM = []
for c in spis: m = bpy.data.materials.new('czl'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = .8; LM.append(m)
LUDZIE = [siatka(f'czl{i}', V, np.arange(len(V)).reshape(-1, 3), None, LM, kt.reshape(-1)) for i in range(4)]
# grunt z kratką co 2 m, Słońce i niebo
g = bpy.data.materials.new('grunt'); g.use_nodes = True; nt = g.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .9; k = nt.nodes.new('ShaderNodeTexBrick'); k.offset = 0; k.squash = 1; t = nt.nodes.new('ShaderNodeNewGeometry'); nt.links.new(t.outputs['Position'], k.inputs['Vector']); nt.links.new(k.outputs['Color'], b.inputs['Base Color'])
for n, v in (('Color1', (.20, .20, .205, 1)), ('Color2', (.20, .20, .205, 1)), ('Mortar', (.135, .135, .14, 1)), ('Scale', 1.0), ('Mortar Size', .012), ('Brick Width', 2.0), ('Row Height', 2.0)): k.inputs[n].default_value = v
siatka('grunt', np.array([[-90, -90, 0], [90, -90, 0], [90, 90, 0], [-90, 90, 0]], float), np.array([[0, 1, 2], [0, 2, 3]]), None, [g])
s = bpy.data.lights.new('s', 'SUN'); s.energy = 4.2; s.angle = .009; s.color = (1, .95, .88); so = bpy.data.objects.new('s', s); so.rotation_euler = (np.radians(Z.get('slonceKat', 42)), 0, np.radians(Z.get('slonceAz', 128))); S.collection.objects.link(so)
W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs['Color'].default_value = (.50, .60, .74, 1); W.node_tree.nodes['Background'].inputs['Strength'].default_value = .62
cam = bpy.data.cameras.new('k'); co = bpy.data.objects.new('k', cam); S.collection.objects.link(co); S.camera = co; cam.sensor_fit = 'VERTICAL'; cam.clip_end = 400
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = Z.get('probki', 48); S.cycles.use_denoising = True; S.cycles.denoiser = 'OPENIMAGEDENOISE'; S.cycles.max_bounces = 5; S.render.threads_mode = 'FIXED'; S.render.threads = int(os.environ.get('WATKI', '4')); S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = .35; S.render.image_settings.file_format = 'PNG'
from mathutils import Matrix, Vector  # noqa: E402
for U in Z['ujecia']:
    for L, *_ in ROBOTY.values():
        for o, _ in L: o.hide_render = True
    ile = {}
    for s_ in U['stoi']:
        nr = ile.get(s_['robot'], 0); ile[s_['robot']] = nr + 1; L, R, KL = wczytaj(s_['robot'], nr, s_.get('zestaw'), s_.get('lakier')); od = sum(q[1] for q in R['ruchy'][:s_.get('ruch', 0)]); n_ = R['ruchy'][s_.get('ruch', 0)][1]; kl = KL[od + min(n_ - 1, int(s_.get('faza', 0) * n_))]; M0 = Matrix.Translation(Vector((s_.get('x', 0), s_.get('y', 0), s_.get('z', 0)))) @ Matrix.Rotation(s_.get('kurs', 0), 4, 'Z')
        for o, i in L: k = kl[i]; o.hide_render = bool(k[3] == 0); Q = Matrix((obrotk(k[4:]) * max(k[3], 1e-6)).tolist()).to_4x4(); Q.translation = Vector(k[:3].tolist()); o.matrix_world = M0 @ Q
    for i, o in enumerate(LUDZIE):
        o.hide_render = i >= len(U.get('czl', []))
        if not o.hide_render: x, y, ku = U['czl'][i]; o.location = (x, y, 0); o.rotation_euler = (0, 0, ku)
    a, e = np.radians([U['az'], U['el']]); cel = Vector((U['x'], U['y'], U['z'])); co.location = cel + Vector((np.cos(e) * np.cos(a), np.cos(e) * np.sin(a), np.sin(e))) * U['d']; co.rotation_euler = (cel - co.location).to_track_quat('-Z', 'Y').to_euler(); cam.angle = np.radians(U['fov']); S.render.resolution_x, S.render.resolution_y = U.get('w', 1250), U.get('h', 825); S.render.resolution_percentage = 100; S.render.filepath = str(REPO / U['plik']); bpy.ops.render.render(write_still=True); print('KADR', U['plik'], flush=True)
