# DRZEWA TORU · wypiek obrazków: każdy gatunek z ośmiu stron i trzech wysokości oka → zestaw `assets/terra-nova/tor21-drzewa/`.
#   B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"
#   "$B" -b --factory-startup --python-exit-code 1 --python scripts/blender/tor21/drzewa/wypiek.py                  # wszystkie, kilka minut, sam procesor
#   … wypiek.py -- tylko=palma,zwis                                                                                   # wybrane, reszta z poprzedniego wypieku
# Wynik: `barwa.webp` — barwa liści razem ze światłem nieba (cień w środku korony i pod kępami jest już w niej), pierwiastek 2,2;
#        `ksztalt.webp` — trzy szare plansze obok siebie: normalna w prawo, normalna w górę, krycie;
#        `drzewa.json` — wymiary komórek. Plansza ma dwie kolumny gatunków, komórka 96 px: 8 stron w wierszu, 3 wysokości oka (0, 30, 65°).
# Strona k: oko w azymucie k · 45° od osi +X ku +Y. Kratka jest ciasna: pół szerokości `a`, środek i pół wysokości (v, b) osobno na wysokość oka.
import json
import math
import sys
from pathlib import Path
import numpy as np
import bpy
import OpenImageIO as oiio

TU = Path(__file__).resolve().parent; sys.dont_write_bytecode = True; sys.path[:0] = [str(TU), str(TU.parent / 'wspolne')]
from blokada import MiejsceBudowy                                            # noqa: E402
import gatunki as G                                                          # noqa: E402

REPO = TU.parents[3]; WY, ROB = REPO / 'assets/terra-nova/tor21-drzewa', REPO / '.tmp/tor21-drzewa'
KOM, STRONY, WYSOKOSCI, KOLUMNY, ZAPAS = 96, 8, (0, 30, 65), 2, 3
ARG = dict(a.split('=', 1) for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []) if '=' in a); TYLKO = [q for q in ARG.get('tylko', '').split(',') if q]; PROBKI = int(ARG.get('probki', 160))


def osie(az, el):
    """(w prawo, w górę kadru, ku oku) dla oka w azymucie `az` i na wysokości `el`."""
    d = np.array((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el))); p = np.array((-math.sin(az), math.cos(az), 0.0)); return p, np.cross(d, p), d


def scena():
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = PROBKI; c.use_adaptive_sampling = False; c.use_denoising = False; c.max_bounces = 5; c.pixel_filter_type = 'BOX'
    sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = KOM - 2 * ZAPAS; sc.render.resolution_percentage = 100; sc.render.use_persistent_data = True; sc.view_settings.view_transform = 'Raw'
    i = sc.render.image_settings
    if hasattr(i, 'media_type'): i.media_type = 'MULTI_LAYER_IMAGE'
    i.file_format = 'OPEN_EXR_MULTILAYER'; i.color_depth = '32'
    a = sc.view_layers[0].aovs.add(); a.name = 'miekka'; a.type = 'COLOR'
    # niebo: jasno z góry, półmrok od spodu, więc wierzch kęp świeci, a środek i spód korony ciemnieją
    s = sc.world = bpy.data.worlds.new('niebo'); s.use_nodes = True; t = s.node_tree; t.nodes.clear(); N = t.nodes.new; o, tlo, r, x, g = N('ShaderNodeOutputWorld'), N('ShaderNodeBackground'), N('ShaderNodeValToRGB'), N('ShaderNodeSeparateXYZ'), N('ShaderNodeTexCoord')
    e = r.color_ramp.elements; e[0].position, e[1].position = .42, .95; e[0].color, e[1].color = (.16,) * 3 + (1,), (1.75,) * 3 + (1,); mp = N('ShaderNodeMapRange'); mp.inputs[1].default_value = -1
    t.links.new(g.outputs['Generated'], x.inputs[0]); t.links.new(x.outputs[2], mp.inputs[0]); t.links.new(mp.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], tlo.inputs[0]); t.links.new(tlo.outputs[0], o.inputs[0])
    m = bpy.data.materials.new('lisc'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); N = t.nodes.new; o, d, p, mx, k, n, av = N('ShaderNodeOutputMaterial'), N('ShaderNodeBsdfDiffuse'), N('ShaderNodeBsdfTranslucent'), N('ShaderNodeMixShader'), N('ShaderNodeAttribute'), N('ShaderNodeAttribute'), N('ShaderNodeOutputAOV')
    k.attribute_name, n.attribute_name = 'barwa', 'miekka'; av.aov_name = 'miekka'; mx.inputs[0].default_value = .3
    for q in (d, p): t.links.new(k.outputs['Color'], q.inputs[0])
    t.links.new(d.outputs[0], mx.inputs[1]); t.links.new(p.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], o.inputs[0]); t.links.new(n.outputs['Color'], av.inputs[0])
    kam = bpy.data.objects.new('oko', bpy.data.cameras.new('oko')); sc.collection.objects.link(kam); sc.camera = kam; kam.data.type = 'ORTHO'; kam.data.clip_end = 20; return sc, m, kam


def siatka(sc, m, D):
    v, f, c, n = D; me = bpy.data.meshes.new('drzewo'); me.vertices.add(len(v)); me.vertices.foreach_set('co', v.astype('f4').ravel()); me.loops.add(4 * len(f)); me.loops.foreach_set('vertex_index', f.astype('i4').ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(len(f), dtype='i4') * 4); me.update()
    for nazwa, q in (('barwa', c), ('miekka', n * .5 + .5)): a = me.attributes.new(nazwa, 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.column_stack([q, np.ones(len(q))]).astype('f4').ravel())
    me.materials.append(m); o = bpy.data.objects.new('drzewo', me); sc.collection.objects.link(o); return o


def zdjecie(sc, kam, az, el, a, v, b, plik):
    """Obrazek komórki. Kratka nie jest kwadratem, a kamera tak: skalę w poziomie robi piksel o innych proporcjach."""
    p, g, d = osie(az, el); M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = p, g, d, g * v + d * 6; from mathutils import Matrix
    kam.matrix_world = Matrix(M.tolist()); r = sc.render; q = a / b; r.pixel_aspect_x, r.pixel_aspect_y = (q, 1) if q >= 1 else (1, 1 / q); kam.data.sensor_fit = 'VERTICAL'; kam.data.ortho_scale = 2 * b
    r.filepath = str(plik); bpy.ops.render.render(write_still=True); w = oiio.ImageInput.open(str(plik)); wyn = {}
    while True:
        s = w.spec(); px = np.asarray(w.read_image('float')).reshape(s.height, s.width, s.nchannels)
        for i, nz in enumerate(s.channelnames): wyn[nz if '.' in nz else f'{s.getattribute("name") or ""}.{nz}'] = px[:, :, i]
        if not w.seek_subimage(w.current_subimage() + 1, 0): break
    w.close(); zn = lambda srodek, kan: next(q for k, q in wyn.items() if srodek in k and k.endswith('.' + kan))
    A = zn('Combined', 'A'); return np.stack([zn('Combined', k) for k in 'RGB'], 2), np.stack([zn('miekka', k) for k in ('R', 'G', 'B')], 2) if any(k.endswith('miekka.R') for k in wyn) else np.stack([zn('miekka', k) for k in 'XYZ'], 2), A


def rozlej(obraz, waga, ile=24):
    """Barwa i normalna wychodzą poza obrys korony, żeby mniejsze poziomy tekstury nie ciemniały na brzegu."""
    c, w = obraz * waga[:, :, None], waga.copy(); wyn, maska = np.where(waga[:, :, None] > .02, obraz, 0), waga > .02
    for _ in range(ile):
        s, t = np.zeros_like(c), np.zeros_like(w); q, m = np.pad(wyn * maska[:, :, None], ((1, 1), (1, 1), (0, 0))), np.pad(maska.astype(float), 1)
        for dy in (0, 1, 2):
            for dx in (0, 1, 2): s += q[dy:dy + c.shape[0], dx:dx + c.shape[1]]; t += m[dy:dy + c.shape[0], dx:dx + c.shape[1]]
        n = ~maska & (t > 0); wyn[n] = s[n] / t[n, None]; maska |= n
    return np.where(maska[:, :, None], wyn, (c.sum((0, 1)) / max(w.sum(), 1e-6)))


def main():
    WY.mkdir(parents=True, exist_ok=True); ROB.mkdir(parents=True, exist_ok=True); sc, m, kam = scena(); opis = dict(wersja=1, komorka=KOM, strony=STRONY, wysokosci=list(WYSOKOSCI), kolumny=KOLUMNY, zapas=ZAPAS, gatunki=[])
    n = len(G.RODZAJE); wierszy = -(-n // KOLUMNY); W, H = KOLUMNY * STRONY * KOM, wierszy * len(WYSOKOSCI) * KOM; barwa, norm, kryc = np.zeros((H, W, 3), 'f4'), np.zeros((H, W, 3), 'f4'), np.zeros((H, W), 'f4')
    for nr, (nazwa, buduj) in enumerate(G.RODZAJE):
        plik = ROB / f'{nazwa}.npz'
        if TYLKO and nazwa not in TYLKO and plik.exists(): q = np.load(plik, allow_pickle=True); B, N, A, wpis = q['B'], q['N'], q['A'], json.loads(str(q['wpis']))
        else:
            D = buduj(); v = D[0]; o = siatka(sc, m, D); B, N, A = np.zeros((3 * KOM, STRONY * KOM, 3), 'f4'), np.zeros((3 * KOM, STRONY * KOM, 3), 'f4'), np.zeros((3 * KOM, STRONY * KOM), 'f4')
            pro = np.hypot(v[:, 0], v[:, 1]); a = float(np.quantile(pro, .9995)) * 1.01; wpis = dict(nazwa=nazwa, promien=round(float(np.quantile(pro[v[:, 2] > .25 * v[:, 2].max()], .97)), 4), a=round(a, 4), kadry=[], trojkatow=len(D[1]) * 2)
            for ie, el in enumerate(WYSOKOSCI):
                w = [v @ osie(k * math.pi / 4, math.radians(el))[1] for k in range(STRONY)]; lo, hi = min(q.min() for q in w), max(q.max() for q in w); sr, b = float(lo + hi) / 2, float(hi - lo) / 2 * 1.01; wpis['kadry'].append([round(sr, 4), round(b, 4)])
                for k in range(STRONY):
                    az = k * math.pi / 4; c, nn, al = zdjecie(sc, kam, az, math.radians(el), a, sr, b, ROB / 'kadr.exr'); p, g, d = osie(az, math.radians(el)); w_ = np.maximum(al, 1e-4)[:, :, None]; c, nn = c / w_, nn / w_ * 2 - 1
                    nn = np.stack([nn @ p, nn @ g, nn @ d], 2); nn /= np.maximum(np.linalg.norm(nn, axis=2, keepdims=True), 1e-4); pole = lambda q: np.pad(q, ((ZAPAS, ZAPAS), (ZAPAS, ZAPAS)) + ((0, 0),) * (q.ndim - 2)); al = pole(al); s = (slice(ie * KOM, (ie + 1) * KOM), slice(k * KOM, (k + 1) * KOM))
                    B[s], N[s], A[s] = rozlej(pole(c), al), rozlej(pole(nn), al), al
            me = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me); np.savez_compressed(plik, B=B, N=N, A=A, wpis=json.dumps(wpis))
        kx, ky = nr % KOLUMNY, nr // KOLUMNY; s = (slice(ky * 3 * KOM, (ky + 1) * 3 * KOM), slice(kx * STRONY * KOM, (kx + 1) * STRONY * KOM)); barwa[s], norm[s], kryc[s] = B, N, A; wp = A[:, :, None]; sr = (B * wp).sum((0, 1)) / wp.sum(); wpis['srednia'] = [round(float(q), 4) for q in sr]; opis['gatunki'].append(wpis); print(f'→ {nazwa}: {wpis}', flush=True)
    def webp(plik, px, jakosc):
        px = (np.clip(px, 0, 1) * 255 + .5).astype('u1'); s = oiio.ImageSpec(px.shape[1], px.shape[0], 3, 'uint8'); s.attribute('Compression', f'webp:{jakosc}'); o = oiio.ImageOutput.create(str(plik)); assert o and o.open(str(plik), s), oiio.geterror(); o.write_image(np.ascontiguousarray(px)); o.close(); print(plik.name, px.shape, plik.stat().st_size // 1024, 'kB')
    trzy = np.concatenate([norm[:, :, 0] * .5 + .5, norm[:, :, 1] * .5 + .5, kryc], 1)
    webp(WY / 'barwa.webp', np.clip(barwa, 0, 1) ** (1 / 2.2), 88); webp(WY / 'ksztalt.webp', np.repeat(trzy[:, :, None], 3, 2), 90)
    tlo = np.array((.10, .12, .15)); pokaz = np.clip(barwa, 0, 1) * kryc[:, :, None] + tlo * (1 - kryc[:, :, None]); s = oiio.ImageSpec(W, H, 3, 'uint8'); o = oiio.ImageOutput.create(str(ROB / 'plansza.png')); o.open(str(ROB / 'plansza.png'), s); o.write_image((np.clip(pokaz * 1.4, 0, 1) ** (1 / 2.2) * 255).astype('u1')); o.close()
    (WY / 'drzewa.json').write_text(json.dumps(opis, ensure_ascii=False) + '\n', encoding='utf-8')


with MiejsceBudowy(): main()
