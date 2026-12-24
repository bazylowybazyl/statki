# PALMA · obrazy kontrolne w Blenderze: moduły części na wodzie i gruncie z projektu, z willami i drzewami. Tylko do oglądania, gra bierze zestaw.py.
#   "$B" -b --factory-startup --python-exit-code 1 --python widok.py -- kadry=kanal6,taras pora=dzien,noc szer=1920 probki=48 [poziom=1] [zwrot=1] [spad=0: bez spadającej wody] [moj="n:x,g,h:x,g,h:fov"]
# Wynik: .tmp/miasto-b/palma/obrazy/<kadr>-<pora>[-p<poziom>].png
import math
import sys
from pathlib import Path
import numpy as np

TU = Path(__file__).resolve().parent; TOR = TU.parents[1]; sys.dont_write_bytecode = True
for k in (TU, TOR / 'koncepcje/rozrywka-budynki', TOR / 'koncepcje/miasto-rozrywki', TOR / 'wspolne'): sys.path.insert(0, str(k))
import wspolne_studio as S                                                   # noqa: E402  (czyści scenę, czyta argumenty)
import bpy                                                                   # noqa: E402
import baza                                                                  # noqa: E402
import materialy as M                                                        # noqa: E402
import planeta                                                               # noqa: E402
from blokada import MiejsceBudowy                                            # noqa: E402
for k in [q for q in sys.modules if q in ('siatka', 'lico', 'grunt')]: del sys.modules[k]
sys.path.insert(0, str(TU)); import zestaw as Z, ksztalt as K                # noqa: E402
U = K.U; ARG = S.ARG; WY = TU.parents[4] / '.tmp/miasto-b/palma/obrazy'; WZORY = Path('C:/Users/Szymon/Documents/GitHub/statki/.tmp/miasto-rozrywki/projekt/wzory'); X0, G0 = 16000.0, 5000.0
sc = lambda x, g, h: np.column_stack([np.ravel(x) - X0, G0 - np.ravel(g), np.ravel(np.broadcast_to(h, np.shape(x)))])
KADRY = dict(kanal6=((11200, -2160, 1950), (16300, 5000, 330), 34), kanal6s=((11200, -2160, 1950), (16300, 4800, 330), 50), kanal3=((15600, -500, 900), (15900, 4600, 250), 50), oko3=((13200, 500, 700), (16100, 5000, 250), 50), gora=((15400, 2000, 4600), (16100, 5200, 100), 50),
             taras=((14900, 3300, 230), (14600, 4100, 90), 50), taras_blisko=((14420, 3720, 150), (14700, 4060, 70), 50), czolo=((15600, 3080, 180), (15150, 3560, 60), 46), prog=((14950, 3250, 210), (14300, 4550, 90), 40), schody=((13250, 3420, 330), (16000, 5250, 330), 40), ogrod=((15040, 3560, 190), (14700, 3900, 95), 46), szczyt=((17200, 5100, 1100), (18300, 6700, 620), 46), akwedukt=((18900, 5200, 700), (18900, 7400, 420), 50), falochron=((16620, 1960, 150), (16320, 2330, 10), 50), latarnia=((16020, 2060, 90), (16240, 2330, 20), 50), tyl=((19600, 5600, 700), (17600, 6300, 330), 46), bok=((14700, 1500, 1000), (16000, 5200, 200), 50))


def siatka(nazwa, s, mat=None):
    v = s['poz'] * (1, -1, 1); n = s['nor'] * (1, -1, 1); f = np.arange(len(v)).reshape(-1, 3)[:, ::-1].ravel(); me = baza.siatka(nazwa, v, f, [('Color', 'FLOAT_COLOR', s['kol'])], mat or baza.material_kodow(), plaskie=False); me.shade_smooth(); me.normals_split_custom_set(n[f].tolist() if len(n) == len(me.loops) else n.tolist()); return me


def _dodaj(o, kol='Studio'): baza._kolekcja(kol).objects.link(o)


def woda_mat():
    m, g = M.material('PN · spadająca woda')
    if g is None: return m
    noc = g.wezel('ShaderNodeValue'); noc.name = 'Noc'; noc.outputs[0].default_value = 0.0; from wezly import W; a = g.atrybut('m1'); u, s, r = a.x, a.y, a.z; nit = g.szum(g.vec(u * (1 / 9), s * (1 / 160), r), 1.0, 5, .66); kl = g.szum(g.vec(u * (1 / 50), s * (1 / 50), r + 5.0), 1.0, 4, .62); gest = g.clamp((nit - .5) * 3.4 + (kl - .5) * 2.0 + .74); kolor = g.mix((.16, .56, .64), (.92, .96, .97), g.smooth(.34, .60, nit * .6 + kl * .4)); M.zakoncz(m, g, kolor, kolor * (.17, .21, .22) + kolor * (W(g, noc.outputs[0], 'f') * (.62, .84, .92)), .6, 0.0, .2, przezr=1 - gest); return m


def otoczenie():
    kr = 20.0; x, g = np.arange(11000, 21400, kr), np.arange(0, 10800, kr); X, G = np.meshgrid(x, g); L = U.lad(X, G); H = np.array(U.wysokosc_gruntu(X, G)); u, v = U.w_osi(X, G); o = U.opisz(u, v); blisko = np.hypot(u, v) < 3300; wys = blisko & (o['brzeg'] > 0) & (o['wierzch'] > 0) & (u > -2400) | (np.abs(v) < 150) & (u > -4700) & (u < 2500); H = np.where(wys, 6.0, H); H = np.where(L < 0, np.maximum(U.H_WODY + np.minimum(L, 0) * .12, -4), H)
    i = np.arange(X.size).reshape(X.shape); f = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, :-1], i[1:, 1:], i[:-1, 1:]], -1).ravel(); t = lambda a, b, c: np.stack([np.ravel(np.broadcast_to(q, X.shape)) for q in (a, b, c)], 1).astype(np.float32); me = baza.siatka('grunt', sc(X, G, H), f, [('m1', 'FLOAT_VECTOR', t(L, U.piasek(X, G), np.clip((L - 40) / 60, 0, 1))), ('m2', 'FLOAT_VECTOR', t(0, 0, 0))], S.mat_gruntu(), plaskie=False); _dodaj(bpy.data.objects.new('grunt', me))
    d = np.maximum(-L, 0); me = baza.siatka('laguna', sc(X, G, U.H_WODY + 0 * X), f, [('m1', 'FLOAT_VECTOR', t(np.clip(d * .05, .05, 60), d, 0))], S.mat_wody(), plaskie=False); _dodaj(bpy.data.objects.new('laguna', me))
    # Lustra zatok przycięte do progów.
    kr = 13.0; u, v = np.arange(-2300, 3330, kr), np.arange(0, 2560, kr); Xu, V_ = np.meshgrid(u, v); o = U.opisz(Xu, V_); idx = np.arange(Xu.size).reshape(Xu.shape); q = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4); T = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); jt = o['j'].ravel()[T]; ok = (jt.min(1) == jt.max(1)) & (jt.min(1) > 0) & (np.maximum(o['krawedz'], o['grani']).ravel()[T].min(1) < 6); T, jt = T[ok], jt[ok, 0]; W4 = np.stack([Xu.ravel(), V_.ravel(), o['pole'].ravel(), o['brzeg'].ravel()], 1); P, A = [], []
    for nj in range(1, 9):
        w = W4[T[jt == nj]]
        for k in range(1, nj + 1):
            w, _ = K._tnij(w, k); go, _ = K._tnij(w * [1, 1, -1, 1], -(k + 1 if k < 8 else 99) + 1e-6); go = go * [1, 1, -1, 1]
            for s in (1, -1): a, b = U.osiowo(go[..., 0], s * go[..., 1]); P.append(sc(a, b, U.h_basenu(k) + 0.)); d = np.maximum(-go[..., 3], .5); A.append(np.column_stack([np.clip(d * .06, .1, 6).ravel(), d.ravel(), 0 * d.ravel()]))
    P, A = np.concatenate(P), np.concatenate(A).astype(np.float32); f = np.arange(len(P)).reshape(-1, 3); nz = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]])[:, 2]; f[nz < 0] = f[nz < 0][:, ::-1]; me = baza.siatka('lustra', P, f.ravel(), [('m1', 'FLOAT_VECTOR', A)], S.mat_wody(), plaskie=False); _dodaj(bpy.data.objects.new('lustra', me))
    V, F, A, nr = [], [], [], [0]
    def kurtyna(Sx, N, tor, dl):
        tor = np.asarray(tor, float); d = np.concatenate([[0], np.linalg.norm(np.diff(tor, axis=0), axis=1).cumsum()]); q = np.arange(0, d[-1] + 6, 7.0); w = np.stack([np.interp(q, d, tor[:, z]) for z in (0, 1)], 1); n, m = len(q), len(Sx); P = Sx[None] + N[None] * w[:, None, :1]; k = np.arange(n * m).reshape(n, m) + sum(map(len, V)); V.append(sc(P[..., 0], P[..., 1], np.broadcast_to(w[:, 1:], (n, m)))); A.append(np.stack([np.broadcast_to(dl, (n, m)), np.broadcast_to(q[:, None], (n, m)), np.full((n, m), nr[0] * 3.7)], -1).reshape(-1, 3)); nr[0] += 1; F.append(np.stack([k[:-1, :-1], k[:-1, 1:], k[1:, 1:], k[:-1, :-1], k[1:, 1:], k[1:, :-1]], -1).reshape(-1, 3))
    for p in K.progi():
        top, low = K.h_w(p['k']), K.h_w(p['k'] - 1); z1, z2, c = top - 27, top - 54, 5.0 if p['nj'] == 8 else 10.0; tor = [(-6, top + .6), (0, top + 1.8), (3, top - 6), (4, z1 + 2), (2 + c, z1 + 2.4), (5 + c, z1 - 7), (6 + c, z2 + 2), (4 + 2 * c, z2 + 2.4), (7 + 2 * c, z2 - 7), (9 + 2 * c, low + 2.0), (20 + 2 * c, low + 1.0), (40 + 2 * c, low + .6)]; e = np.flatnonzero(np.diff(np.concatenate([[0], p['mok'].astype(int), [0]])))
        for a, b in zip(e[::2], e[1::2]):
            if b - a > 2:
                for s in (1, -1): kurtyna(K.xy(p['l'][a:b], s), K.kier(p['N'][a:b], s), tor, p['q'][a:b])
    for id_, x, g, h, ob, sx, _ in K.lico():
        a = math.radians(ob); n = np.array([math.sin(a), -math.cos(a)]); t = np.array([math.cos(a), math.sin(a)]); p = np.array([x, g])
        if id_ == 'lico_przelew': w = np.linspace(-14, 14, 5) * sx; kurtyna(p + t * w[:, None], np.broadcast_to(n, (5, 2)), [(-7, h + 88.8), (5, h + 88.9), (31, h + 79), (37, h + 48), (44, h + 2), (70, h + .8)], w)
        if id_ == 'lico_czolo': w = np.linspace(-15, 15, 5); kurtyna(p + t * w[:, None], np.broadcast_to(n, (5, 2)), [(-34, h + 89), (4, h + 89.4), (31, h + 79), (37, h + 48), (44, h + 9)], w)
        if id_ == 'wodne_schody': v = np.linspace(-27, 27, 9); q = p - n * (K.GLEB_CZOLA * (1 - np.sqrt(1 - (v / K.PIEN) ** 2)))[:, None] + t * v[:, None]; kurtyna(q, np.broadcast_to(n, (9, 2)), [(-26, h + 89), (-2, h + 89.4), (22, h + 79), (30, h + 48), (40, h + 9)], v)
    me = baza.siatka('woda spada', np.concatenate(V), np.concatenate(F).ravel(), [('m1', 'FLOAT_VECTOR', np.concatenate(A).astype(np.float32))], woda_mat(), plaskie=False); _dodaj(bpy.data.objects.new('woda spada', me))


def modele(poziom, oko=None):
    C, R = Z.czesci(), Z.rozstaw(); D = []
    for id_, c in C.items():
        me = siatka(id_, c['poziomy'][poziom]); dr = c['opis'].get('drzewa')
        for w in R[id_]:
            x, g, h, ob, s = w[:5]; my, mz = (w[6], w[7]) if len(w) > 6 else (1, 1); o = bpy.data.objects.new(id_, me); o.location = (x - X0, G0 - g, h); o.rotation_euler = (0, 0, -math.radians(ob)); o.scale = (s, s * my, s * mz); _dodaj(o, 'Koncepcja')
            if dr is not None: a = math.radians(ob); q = np.array(dr); X, Y = q[:, 0] * s, q[:, 1]; q[:, 0], q[:, 1], q[:, 2] = x + X * math.cos(a) - Y * math.sin(a) - X0, G0 - (g + X * math.sin(a) + Y * math.cos(a)), h + q[:, 2]; D.append(q)
    for nazwa, T, ile in (('lisc', K.wille(), 3), ('posesja', K.posesje(), 3)):
        for i in range(ile):
            f = WZORY / f'{nazwa}{i}.npz'
            if not f.exists(): continue
            z = np.load(f); v = z['v']; me = baza.siatka(nazwa, v, np.arange(len(v)), [('Color', 'FLOAT_COLOR', z['c'])], baza.material_kodow(), plaskie=False)
            for w in T[i::3]: o = bpy.data.objects.new(nazwa, me); o.location = (w[0] - X0, G0 - w[1], w[2]); o.rotation_euler = (0, 0, -math.radians(w[3])); _dodaj(o)
    f = WZORY / 'zagiel.npz'
    if f.exists(): z = np.load(f); me = baza.siatka('zagiel', z['v'], np.arange(len(z['v'])), [('Color', 'FLOAT_COLOR', z['c'])], baza.material_kodow(), plaskie=False); o = bpy.data.objects.new('zagiel', me); o.location = (U.SZCZYT[0] - X0, G0 - U.SZCZYT[1], K.h_g(8)); o.rotation_euler = (0, 0, math.radians(62)); _dodaj(o)
    S.DRZEWA.append(np.concatenate(D)); S.log('modele i', len(S.DRZEWA[-1]), 'drzew')


def main():
    p = int(ARG.get('poziom', 0)); modele(p)
    if ARG.get('tlo') != '0': otoczenie(); planeta.zbuduj(baza.DANE / 'planeta21', baza._kolekcja('Kosmos'), 1900.0) if (baza.DANE / 'planeta21').exists() else None
    S.log('scena gotowa'); S.ustaw_cycles(int(ARG.get('probki', 48)), float(ARG.get('limit', 25))); lista = [(n, *KADRY[n]) for n in ARG.get('kadry', 'kanal6').split(',') if n]
    for z in ARG.get('moj', '').split(';'):
        if z: n, a, b, f = z.split(':'); v = lambda s: tuple(float(q) for q in s.split(',')); lista.append((n, v(a), v(b), float(f)))
    if ARG.get('spad') == '0': bpy.data.objects.remove(bpy.data.objects['woda spada'])
    if ARG.get('zwrot') == '1': bpy.context.view_layer.material_override = S._zwrot()
    for pora in ARG.get('pora', 'dzien').split(','):
        S.ustaw_pore(pora); m = bpy.data.materials.get('PN · spadająca woda')
        if m: m.node_tree.nodes['Noc'].outputs[0].default_value = 1.0 if pora == 'noc' else 0.0
        for n, a, b, f in lista:
            oko, cel = sc(*a)[0], sc(*b)[0]; S.kamera(oko, cel, f); S.obrazki(oko); bpy.context.view_layer.update(); S.renderuj(WY / f'{n}-{pora}{f"-p{p}" if p else ""}{"-zwrot" if ARG.get("zwrot") == "1" else ""}.png')
    S.log('koniec')


with MiejsceBudowy(log=S.log): main()
