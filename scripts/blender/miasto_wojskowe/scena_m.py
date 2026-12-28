# SKŁADANIE MIASTA WOJSKOWEGO z układu (`src/game/ringSzeroki/miastoWojsko.js`) i prawdziwych modeli budynków, na terenie z gry.
import json
import time
import numpy as np
import bpy
import warsztat_m as WM
from warsztat_m import DANE, MIEJSCE, baza, scena
import bryly
from bryly import Bufor
import budowle as BU
import pirsy as PI_
import tworzywa_m as T

T0 = time.time()
def log(*a): print(f'[miasto {time.time() - T0:6.1f} s]', *a, flush=True)


def siatka(nazwa, P, I, mats, M=None, uv=None, barwy=None, wek=None, gladko=False, N=None):
    """Trójkąty → mesh. uv: { nazwa: n × 2 }, barwy: { nazwa: n × 4 }, wek: { nazwa: n × 3 } na wierzchołek."""
    me = bpy.data.meshes.new(nazwa); n, t = len(P), len(I); me.vertices.add(n); me.vertices.foreach_set('co', np.asarray(P, 'f4').ravel()); me.loops.add(3 * t); me.loops.foreach_set('vertex_index', np.asarray(I, 'i4').ravel()); me.polygons.add(t); me.polygons.foreach_set('loop_start', np.arange(0, 3 * t, 3, dtype='i4'))
    if M is not None: me.polygons.foreach_set('material_index', np.asarray(M, 'i4'))
    I = np.asarray(I).ravel()
    for k, v in (uv or {}).items(): me.uv_layers.new(name=k).data.foreach_set('uv', np.asarray(v, 'f4')[I].ravel())
    for k, v in (barwy or {}).items(): me.attributes.new(k, 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.asarray(v, 'f4').ravel())
    for k, v in (wek or {}).items(): me.attributes.new(k, 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', np.asarray(v, 'f4').ravel())
    for m in mats: me.materials.append(m)
    me.update(calc_edges=False)
    if gladko: me.polygons.foreach_set('use_smooth', np.ones(t, bool))
    if N is not None: me.polygons.foreach_set('use_smooth', np.ones(t, bool)); me.normals_split_custom_set_from_vertices(np.asarray(N, float).tolist())
    return me


class Miasto:
    def __init__(self, oko, cel, fov, prop, kol, progi=(2600.0, 30000.0), blisko=5200.0):
        self.M = WM.miasto(); self.oko, self.cel, self.kol = np.asarray(oko, float), np.asarray(cel, float), kol; self.progi, self.blisko = progi, blisko; self.O = scena(self.oko); f = scena(self.cel) - self.O; self.f = f / np.linalg.norm(f); g = np.array([0, -1.0, 0]); self.r = np.cross(self.f, g); self.r /= np.linalg.norm(self.r); self.g = np.cross(self.r, self.f); self.tv, self.th = np.tan(np.radians(fov) / 2), np.tan(np.radians(fov) / 2) * prop
        self.modele, self.partie, self.ile = {}, {}, {}; self.wys = self._wysokosci(); self.mb = [T.budynek(), T.szyba(), T.budynek('uv', 'budynek z kratką okien'), T.budynek('miejsce', 'budynek z oknami')]; self.mw = BU.tworzywa()

    # ── widoczność ──
    def widac(self, P, r):
        """P — punkty w osiach miasta [m], r — promień [m]. → (w kadrze, odległość [m])"""
        q = scena(P) - self.O; z = q @ self.f; x, y = q @ self.r, q @ self.g; r = np.asarray(r) * .001; return (z > -r) & (np.abs(x) - r * np.hypot(1, self.th) < np.maximum(z, 0) * self.th) & (np.abs(y) - r * np.hypot(1, self.tv) < np.maximum(z, 0) * self.tv), np.linalg.norm(q, axis=-1) * 1000

    # ── teren ──
    def _okno(self, l):
        o = next(q for q in json.loads((DANE / 'teren.bin.json').read_text()) if q['l'] == l); n = o['nx'] * o['ny']; b = np.fromfile(DANE / 'teren.bin', np.uint8, n * 11, offset=o['od']); return o, np.frombuffer(b[:4 * n].tobytes(), 'f4').reshape(o['ny'], o['nx']), b[4 * n:7 * n].reshape(o['ny'], o['nx'], 3), b[7 * n:].reshape(o['ny'], o['nx'], 4)
    def _wysokosci(self):
        o, h, _, _ = self._okno(7); x0, y0, k = o['x0'] - self.M['s0'], o['d0'] - 75000, o['oczko']
        def f(x, y):
            i, j = np.clip((np.asarray(x, float) - x0) / k, 0, o['nx'] - 1.001), np.clip((np.asarray(y, float) - y0) / k, 0, o['ny'] - 1.001); a, b = i.astype(int), j.astype(int); u, v = i - a, j - b; return (h[b, a] * (1 - u) + h[b, a + 1] * u) * (1 - v) + (h[b + 1, a] * (1 - u) + h[b + 1, a + 1] * u) * v
        return f
    def maska(self, x, y):
        """Grunt miasta: między skrajami i krawędziami, z miękkim brzegiem 300 m."""
        o = self.M['osie']; z = y - 75000; L, P = np.array(o['skrajL']), np.array(o['skrajP']); a, b = np.interp(-z, -L[:, 1], L[:, 0]), np.interp(-z, -P[:, 1], P[:, 0]); return np.clip(np.minimum(np.minimum(x - a, b - x), np.minimum(-4330 - z, z + 146500) + 400) / 300 + .5, 0, 1)
    def teren(self):
        mat = T.teren(); wyk = np.array(self.M['wykop'], float)
        for l, wn in ((7, None), (8, 7), (10, 8)):
            o, h, c, _ = self._okno(l); k = o['oczko']; nx, ny = o['nx'], o['ny']; x, y = o['x0'] - self.M['s0'] + np.arange(nx) * k, o['d0'] - 75000 + np.arange(ny) * k; X, Y = np.meshgrid(x, y); gora = 145670 - 75000; Y = np.minimum(Y, gora); H = h.copy(); H[(Y > gora - 700) | (H < -5000)] = 420; P = scena(np.stack([X, Y, H - (3 if l > 7 else 0)], -1)); i = np.arange(nx * ny).reshape(ny, nx); q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1); ok = np.ones(q.shape[:2], bool) & (h[:-1, :-1] > -5000)
            if wn is not None:
                w = self._okno(wn)[0]; wx0, wx1 = w['x0'] - self.M['s0'] + w['oczko'] * 3, w['x0'] - self.M['s0'] + (w['nx'] - 4) * w['oczko']; ok &= ~((X[:-1, :-1] > wx0) & (X[:-1, 1:] < wx1))
            q = q[ok]; I = np.vstack([q[:, :3], q[:, [0, 2, 3]]]); uz = np.unique(I); od = np.zeros(nx * ny, int); od[uz] = np.arange(len(uz)); ax = np.abs(X); pol = np.where(ax < 25000, 0, np.interp(ax, wyk[:, 0], wyk[:, 1])); wm = np.clip((pol + 120 - np.abs(Y)) / 200, 0, 1) * (ax < 72000); m = self.maska(X, Y) * (1 - wm) if l == 7 else 0 * X
            me = siatka(f'teren {l}', P.reshape(-1, 3)[uz], od[I], [mat], uv={'U': np.stack([X, Y], -1).reshape(-1, 2)[uz] * .001}, barwy={'C': np.concatenate([(c / 255.0) ** 2, H[..., None] * .001], -1).reshape(-1, 4)[uz]}, wek={'m': np.stack([m, wm * (l == 7) * np.clip((62000 - ax) / 4000, 0, 1), 0 * X], -1).reshape(-1, 3)[uz]}, gladko=True); self.dodaj(me)
        log('teren')
    def dodaj(self, me): o = bpy.data.objects.new(me.name, me); self.kol.objects.link(o); return o
    def bufor(self, nazwa, B, kat=32.0, gn=True):
        """Bufor w kilometrach osi miasta → obiekt sceny zgięty po obręczy."""
        if B.n: o = bryly.obiekt(nazwa, B.przesun(lambda P: scena(P * 1000)), self.mw, kat); self.kol.objects.link(o); return o

    # ── modele ──
    def model(self, nazwa, poziom):
        """Obiekt wzorcowy poza sceną. Poziom 2 to skrzynka o średniej barwie i średnim świetle modelu."""
        k = (nazwa, poziom)
        if k in self.modele: return self.modele[k]
        if nazwa.startswith('mw-'):
            f = BU.MW.get(nazwa) or PI_.PIRSY.get(nazwa) or getattr(self, 'wlasne', {}).get(nazwa); o = bryly.obiekt(nazwa, f(), self.mw); w = (o, 0.0); self.modele[k] = w; return w
        plik = lambda p: DANE / 'modele' / f'{nazwa}.{p}.json'; p = poziom
        while p > 0 and not plik(p).exists(): p -= 1
        if poziom == 2: w = self._skrzynka(nazwa, p)
        else:
            q, P, N, C, E, U, I, S = self._surowe(nazwa, p); me = siatka(f'{nazwa} {p}', P * .001, I, self.mb, S, {'U': U}, {'C': C}, {'E': E}, N=N); w = (bpy.data.objects.new(me.name, me), q['front'])
        self.modele[k] = w; return w
    def _surowe(self, nazwa, p):
        q = json.loads((DANE / 'modele' / f'{nazwa}.{p}.json').read_text()); b = (DANE / 'modele' / f'{nazwa}.{p}.bin').read_bytes(); n, t = q['n'], q['t']; F = np.frombuffer(b, '<f4', 15 * n); a = np.cumsum([0, 3, 3, 4, 3, 2]) * n; return q, F[a[0]:a[1]].reshape(-1, 3), F[a[1]:a[2]].reshape(-1, 3), F[a[2]:a[3]].reshape(-1, 4), F[a[3]:a[4]].reshape(-1, 3), F[a[4]:a[5]].reshape(-1, 2), np.frombuffer(b, '<u4', 3 * t, 60 * n).reshape(-1, 3), np.frombuffer(b, 'u1', t, 60 * n + 12 * t)
    def _skrzynka(self, nazwa, p):
        q, P, N, C, E, U, I, S = self._surowe(nazwa, p); a, b, c = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]; w = np.cross(b - a, c - a); pole = np.linalg.norm(w, axis=1) * .5; nz = w[:, 2] / np.maximum(pole * 2, 1e-9); zew = (np.abs(((a + b + c) / 3)[:, :2]) > np.array([max(abs(q['lo'][k]), q['hi'][k]) * .55 for k in (0, 1)])).any(1); wyn = []
        for sel in (nz > .6, (np.abs(nz) < .5) & zew):
            s = pole * sel + 1e-9; k = (C[I[:, 0], :3] * s[:, None]).sum(0) / s.sum(); e = (E[I[:, 0]] * s[:, None]).sum(0) / s.sum(); ok = (S == 2) | (S == 3); u = (s * ok).sum() / s.sum(); wyn.append((k * (1 - u * .8), e + np.array([1, .66, .38]) * u * .06))
        (kd, ed), (ks, es) = wyn; x0, y0, _ = q['lo']; x1, y1, z1 = q['hi']; ob = np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)]); s = (ob + ob.mean(0) * 0) * 1.0; V, F, KC, KE = [], [], [], []; zs = z1 * .94
        for i in range(4): A, B_ = s[i], s[(i + 1) % 4]; j = len(V); V += [(*A, 0), (*B_, 0), (*B_, zs), (*A, zs)]; F += [(j, j + 1, j + 2), (j, j + 2, j + 3)]; KC += [(*ks, .5)] * 4; KE += [tuple(es)] * 4
        j = len(V); V += [(*A, zs) for A in s]; F += [(j, j + 1, j + 2), (j, j + 2, j + 3)]; KC += [(*kd, .7)] * 4; KE += [tuple(ed)] * 4; me = siatka(f'{nazwa} skrzynka', np.array(V) * .001, np.array(F), self.mb[:1], None, None, {'C': np.array(KC)}, {'E': np.array(KE)}); return bpy.data.objects.new(me.name, me), q['front']

    def wstaw(self, nazwa, poziom, P, kat, skala=None):
        """Egzemplarze: P w osiach miasta [m], kat — kierunek frontu."""
        if len(P): self.partie.setdefault((nazwa, poziom), []).append((np.asarray(P, float), np.asarray(kat, float), np.ones(len(P)) if skala is None else np.asarray(skala, float)))
    def rozstaw(self):
        """Wszystkie partie → chmury punktów z węzłem „Instance on Points”."""
        ng = _wezly(); suma = tro = 0
        for (nazwa, poz), l in sorted(self.partie.items()):
            wz, front = self.model(nazwa, poz); P = scena(np.vstack([q[0] for q in l])); k = np.concatenate([q[1] for q in l]) - front; s = np.concatenate([q[2] for q in l]); n = len(P); me = bpy.data.meshes.new(f'{nazwa}×{n}'); me.vertices.add(n); me.vertices.foreach_set('co', P.astype('f4').ravel()); me.attributes.new('obrot', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', np.column_stack([np.full(n, np.pi / 2), -k, 0 * k]).astype('f4').ravel()); me.attributes.new('skala', 'FLOAT', 'POINT').data.foreach_set('value', s.astype('f4'))
            o = self.dodaj(me); m = o.modifiers.new('egzemplarze', 'NODES'); m.node_group = ng; m[ng.interface.items_tree['Wzór'].identifier] = wz; t = len(wz.data.polygons); self.ile[f'{nazwa}.{poz}'] = [t, n]; suma += n; tro += n * t
        log('egzemplarzy', suma, 'trójkątów', f'{tro / 1e6:.0f} mln'); self.partie = {}

    # ── kwartały ──
    def kwartaly(self):
        K = self.M['kwartaly']; Q = np.fromfile(DANE / 'domy.bin', 'f4').reshape(-1, 5).astype(float); Z = np.fromfile(DANE / 'zielen.bin', 'f4').reshape(-1, 4).astype(float); sciany, B2 = Bufor(), {}; dachy = {}; los = np.random.default_rng(3); self.bliskie = []; lud, tow = 0, 0; D = []
        for k in K:
            c = np.array([k['c'][0], k['c'][1] + 75000, k['baza'] + 200.0]); w, d = self.widac(c, 2600.0)
            if not w: continue
            d = max(0, d - 1500); tech = self.M['rodzaje'][k['rodzaj']]['grupa'] in ('towar', 'doki') and k['rodzaj'] != 'terminal'; ziel = k['rodzaj'] in ('park', 'jezioro', 'pola', 'cwiczenia'); st = k['stopnie']; off = los.uniform(0, 9000)
            if k['rodzaj'] == 'pola': continue
            if d < self.blisko: self.bliskie.append(k)
            for i, s in enumerate(st):
                p = np.array(s['p']) + (0, 75000); h0, h1 = k['baza'] + s['h0'], k['baza'] + s['h1']; L = BU.lp(p); dol = h0 - (90 if i == 0 else 0)
                if s['h1'] < 20 or tech or ziel: BU.pas(sciany, L, [(0, dol), (0, h1)], BU.TECHNIKA if tech and s['h1'] > 20 else BU.BETON, h0, off)
                elif d < self.blisko: b = Bufor(); BU.warstwy(b, L, h0, h1, h0, off, 3.0, ogrod=.34, los=los); BU.pas(b, L, [(-4.4, dol), (-4.4, h0 + .1)], BU.BETON); self.bufor('taras', b)
                else: BU.pas(sciany, L, [(0, dol), (0, h1)], BU.FASADA, h0, off)
                if not ziel and s['h1'] > 20 and not tech: BU.pas(sciany, L, [(3.4, h1 - 1.6), (3.4, h1 - .2)], BU.CIEPLA)
                ost = i == len(st) - 1; rod = 'woda' if False else 'zielen' if ziel else 'towar' if tech else 'ludzie' if self.M['rodzaje'][k['rodzaj']]['grupa'] == 'ludzie' else 'os'; self._dach(dachy.setdefault(rod if ost or ziel else 'taras', []), p, h1, k['ulice'] if ost else None)
            if k['rodzaj'] == 'jezioro': c2 = np.array(k['c']) + (0, 75000); r = np.array(st[0]['p']) + (0, 75000); f = np.arctan2(*(r - c2).T[::-1]); self._dach(dachy.setdefault('woda', []), c2 + (r - c2) * (.62 + .10 * np.sin(f * 3 + off) + .06 * np.sin(f * 5 + off * 2))[:, None], st[0]['h1'] + 1.5, None)
            a, n = k['domy']; D.append(Q[a:a + n]); g = Z[k['zielen'][0]:sum(k['zielen'])]
            if d < 9000 and len(g): self.wstaw('mw-drzewa', 0, g[:, [0, 1, 2]] + (0, 75000, 0), los.uniform(0, 6.28, len(g)), g[:, 3] / 14.0)
        self.bufor('ściany', sciany); mats = {'os': T.dach_ulic('dach osi'), 'taras': T.dach_ulic('tarasy', trawa=.62), 'ludzie': T.dach_ulic('grunt osiedli', (.30, .295, .28), .62), 'towar': T.dach_ulic('grunt zakładów', (.20, .20, .205), .05, 1.25), 'zielen': T.zielen(), 'woda': T.woda()}
        for r, l in dachy.items():
            od = np.cumsum([0] + [len(q[0]) for q in l]); P = np.vstack([q[0] for q in l]); I = np.vstack([q[1] + o for q, o in zip(l, od)]); self.dodaj(siatka('dachy ' + r, scena(P), I, [mats[r]], uv={'ulice': np.vstack([q[2] for q in l])}, wek={'co': np.vstack([q[3] for q in l])}))
        D = np.vstack(D) if D else np.zeros((0, 5)); P = D[:, 1:4] + (0, 75000, 0); w, d = self.widac(P + (0, 0, 80), 420.0); lod = np.where(d < self.progi[0], 0, np.where(d < self.progi[1], 1, 2))
        for i, m in enumerate(self.M['modele']):
            for p in range(3):
                s = w & (D[:, 0] == i) & (lod == p)
                if s.any(): self.wstaw(m[0], 0 if m[0].startswith('mw-') else 1 if p == 2 and 'terra' in m[0] else p, P[s], D[s, 4])      # osiedla z kilku wież nie dają się zamienić na skrzynkę
        self.domy_widac = int(w.sum()); log('kwartały', len(self.bliskie), 'bliskich, domów w kadrze', self.domy_widac)
    def _dach(self, l, p, h, ulice):
        from mathutils import Vector
        from mathutils.geometry import tessellate_polygon
        I = np.array(tessellate_polygon([[Vector((*q, 0)) for q in p]]), int).reshape(-1, 3); a = p[I]; zle = (a[:, 1, 0] - a[:, 0, 0]) * (a[:, 2, 1] - a[:, 0, 1]) - (a[:, 1, 1] - a[:, 0, 1]) * (a[:, 2, 0] - a[:, 0, 0]) < 0; I[zle] = I[zle][:, ::-1]
        if ulice: q = p - (ulice['x'], ulice['z'] + 75000); c, s = np.cos(ulice['kat']), np.sin(ulice['kat']); uv = np.column_stack([q[:, 0] * c + q[:, 1] * s, q[:, 1] * c - q[:, 0] * s]) / 26.0; co = ulice['co']
        else: uv = p / 26.0 + 400000.5 % 1 + 3e5; co = 1e7
        l.append((np.column_stack([p, np.full(len(p), h)]), I, uv if ulice else (p - p.mean(0)) / 26.0 + 5000.0, np.tile([co, 0, 0], (len(p), 1))))

    # ── wieże ──
    def wieze(self):
        n = 0
        for i, w in enumerate(self.M['wieze']):
            P = np.array([w['x'], w['z'] + 75000, w['g']]); wid, d = self.widac(P + (0, 0, w['h'] / 2), w['h'] * .6 + w['r'] * 2)
            if not wid: continue
            k = self.M['kwartaly'][w['kwartal']] if w['kwartal'] >= 0 else None; h = k['baza'] + k['stopnie'][-1]['h1'] if k else w['g'] - 20; blisko = d < (15000 if w['rodzaj'] in ('korona', 'brama') else 9000); H = w['h'] - (k['stopnie'][-1]['h1'] if k else 0)
            o = bryly.obiekt(f"wieża {w['rodzaj']}", BU.wieza(w['rodzaj'], H, w['r'], blisko, 100 + i), self.mw); M = np.eye(4); M[:3, :3] = baza(P[0], w['kat'], 1.0); M[:3, 3] = scena(np.array([P[0], P[1], h])); from mathutils import Matrix; o.matrix_world = Matrix(M.tolist()); self.kol.objects.link(o); n += 1; self.ile[f"wieża {w['rodzaj']} {i}"] = [len(o.data.polygons), 1]
        log('wieże', n)

    # ── drogi i kolej ──
    def wstega(self, p, pol, mat, nad=5.0, n_bok=24, krok=400.0, nazwa='wstęga', pomin=None):
        p = np.asarray(p, float); d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; s = np.linspace(0, d[-1], int(d[-1] / krok) + 2); q = np.stack([np.interp(s, d, p[:, k]) for k in (0, 1)], -1); t = np.gradient(q, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); n = np.stack([-t[:, 1], t[:, 0]], -1); b = np.linspace(-pol, pol, n_bok + 1); X = q[:, None] + n[:, None] * b[None, :, None]; H = self.wys(X[..., 0], X[..., 1]) + nad; i = np.arange(len(s) * (n_bok + 1)).reshape(len(s), -1); f = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)[:, ::-1]
        if pomin is not None: sr = X[:-1, :-1].reshape(-1, 2); f = f[~pomin(sr)]
        U = np.stack(np.broadcast_arrays(s[:, None], b[None]), -1).reshape(-1, 2); self.dodaj(siatka(nazwa, scena(np.concatenate([X, H[..., None]], -1)).reshape(-1, 3), np.vstack([f[:, :3], f[:, [0, 2, 3]]]), [mat], uv={'km': U * .001}, gladko=True)); return s, q, n
    def drogi(self):
        al, ul = aleja(1540.0), aleja(500.0, True); plac = lambda q: np.hypot(q[:, 0], q[:, 1]) < 2150; D = {d['id']: np.array(d['p']) + (0, 75000) for d in self.M['drogi']}; self.osie = D
        for k in ('dokiGorne', 'dokiDolne'): self.wstega(D[k], 1540.0, al, 4.0, nazwa=k)
        self.wstega(D['glowna'], 1540.0, al, 6.0, nazwa='aleja główna', pomin=plac)
        for k in ('gorna', 'dolna', 'towarowa', 'cywilna', 'nadTunelem', 'nadTunelem2', 'obwodowa'): self.wstega(D[k], 500.0, ul, 8.0, 10, nazwa=k, pomin=lambda q: np.abs(q[:, 1]) * (np.abs(q[:, 0]) > 24500) + 1e9 * (np.abs(q[:, 0]) <= 24500) < 3500)
        # kolej towarowa i cywilna: wiadukt nad środkiem ulicy, na nim składy
        for kl in self.M['kolej'][:2]:
            p = np.array(kl['p']) + (0, 75000); s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; q = np.linspace(0, s[-1], 420); c = np.stack([np.interp(q, s, p[:, 0]), np.interp(q, s, p[:, 1])], -1); h = self.wys(c[:, 0], c[:, 1]); h = np.convolve(np.pad(h, 12, 'edge'), np.ones(25) / 25, 'valid') + 96; t = np.gradient(c, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); C = np.column_stack([c, h]) * .001; U = np.column_stack([t[:, 1], -t[:, 0], 0 * h]); V = np.tile([0, 0, 1.0], (len(h), 1)); B = Bufor(); B.ksztalt(C, U, V, np.array([(-34, 0), (-30, 7), (30, 7), (34, 0), (22, -12), (-22, -12)]) * .001, [BU.BIEL, BU.GRAFIT, BU.BIEL, BU.BIEL, BU.STAL, BU.BIEL], odwroc=False)
            for x in (-31, 31): B.ksztalt(C + (0, 0, .009) + U * x * .001, U, V, np.array([(-1.6, 0), (-1.6, 2.4), (1.6, 2.4), (1.6, 0)]) * .001, BU.ZLOTO if kl['id'] == 'towarowa' else BU.TURKUS)
            for a in np.arange(4000, s[-1] - 9000, 11500 if kl['id'] == 'towarowa' else 7000):
                m = (q > a) & (q < a + (3400 if kl['id'] == 'towarowa' else 1500)); x = 12 if (a // 100) % 2 else -12
                if m.sum() > 2: B.ksztalt(C[m] + (0, 0, .021) + U[m] * x * .001, U[m], V[m], np.array([(-8, -11), (-8, 9), (-5, 13), (5, 13), (8, 9), (8, -11)]) * .001, [BU.MIOD if kl['id'] == 'towarowa' else BU.CIEPLA, BU.STAL, BU.BIEL, BU.STAL, BU.PETROL if kl['id'] == 'towarowa' else BU.CIEPLA, BU.GRAFIT], (BU.STAL, BU.STAL))
            self.bufor('kolej ' + kl['id'], B); f = np.arange(3, len(q) - 3, 1); self.wstaw('mw-filar', 0, np.column_stack([c[f], h[f]]), np.arctan2(t[f, 1], t[f, 0]))
        self._szybka(); log('drogi i kolej')
    def _szybka(self):
        t = np.array(self.M['tor'], float); B = Bufor()
        for zn in (-1, 1):
            m = (t[:, 0] * zn >= 25000); q = t[m] if zn > 0 else t[m][::-1]; X = np.interp(np.linspace(0, len(q) - 1, 700), np.arange(len(q)), q[:, 0]); H = np.interp(np.linspace(0, len(q) - 1, 700), np.arange(len(q)), q[:, 1]); P = lambda y, h: np.column_stack([X, np.full(700, float(y)), H + h])
            for y0, y1, g, k in ((-520, -300, 0, BU.BIEL), (-300, -160, 25, BU.STAL), (-160, -12, -40, BU.GRAFIT), (-12, 12, -20, BU.CIEPLA), (12, 160, -40, BU.GRAFIT), (160, 300, 25, BU.STAL), (300, 520, 0, BU.BIEL)): s = np.stack([P(y0, g), P(y1, g)], 1) * .001; B.siec(s if zn > 0 else s[:, ::-1], k)
            for y in (-540, 540): B.rura(P(y, 40) * .001, .012, BU.ROBOCZA, 4)
            k = np.linspace(-.12, np.pi + .12, 40); h0 = np.interp(25000, np.abs(t[t[:, 0] * zn > 0][:, 0])[::zn], t[t[:, 0] * zn > 0][:, 1][::zn])
            for dx, r in ((0, 1340), (420, 1420), (900, 1520)): L = np.column_stack([np.full(40, zn * (25000 + dx)), np.cos(k) * r, np.sin(k) * r + h0 - 60]); B.rura(L * .001, .062, BU.BIEL, 10); B.rura((L + (zn * 66, 0, 0)) * .001, .014, BU.ZLOTO, 5)
        self.bufor('szybka kolej', B)

    # ── plac ──
    def plac(self):
        h = float(self.wys(0, 0)) + 34; k = np.linspace(0, 2 * np.pi, 145)[:-1]; B = Bufor(); kr = lambda r, z: np.column_stack([np.cos(k) * r, np.sin(k) * r, np.full(144, h + z)]); pier = lambda r0, r1, z, m: B.siec(np.stack([np.vstack([kr(r1, z), kr(r1, z)[:1]]), np.vstack([kr(r0, z), kr(r0, z)[:1]])], 1) * .001, m)
        for r0, r1, z, m in ((300, 520, 0, BU.POSADZKA), (520, 610, -5, BU.SZKLO), (610, 900, 0, BU.OGROD), (900, 940, 1, BU.ZLOTO), (940, 1290, 0, BU.POSADZKA), (1290, 1400, -5, BU.SZKLO), (1400, 1640, 0, BU.OGROD), (1640, 1672, 1, BU.ZLOTO), (1672, 1960, 0, BU.POSADZKA), (1960, 1975, 1, BU.TURKUS), (1975, 2170, 0, BU.BETON)): pier(r0, r1, z, m)
        # szklana kopuła dworca głównego i osiem zejść pod szklanymi daszkami
        t = np.linspace(0, np.pi / 2, 13); B.toczenie((0, 0, h * .001), (0, 0, 1), np.column_stack([np.cos(t) * 296, np.sin(t) * 168]) * .001, BU.BRAMA, 72)
        for a in np.linspace(0, np.pi, 13)[:-1]: x = np.linspace(-1, 1, 25) * np.pi / 2; B.rura(np.column_stack([np.sin(x) * 300 * np.cos(a), np.sin(x) * 300 * np.sin(a), np.cos(x) * 172 + h]) * .001, .0042, BU.BIEL, 6)
        for z, r in ((60, 280), (118, 214)): B.rura(np.vstack([kr(r, z), kr(r, z)[:1]]) * .001, .0036, BU.BIEL, 6)
        B.rura(np.vstack([kr(306, 6), kr(306, 6)[:1]]) * .001, .012, BU.BIEL, 8)
        for i in range(16):
            a = i * np.pi / 8 + np.pi / 16; e, n = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)]); L = lambda r, s, z: np.array([*(e * r + n * s), h + z])
            B.siec(np.array([[L(r, s, 1.6) for r in (300, 1960)] for s in (-26, 26)]) * .001, BU.BETON)
            if i % 2 == 0: x = np.linspace(-1, 1, 11); B.siec(np.array([[L(r, s * 58, 46 - 30 * s * s) for s in x] for r in (1090, 1250)]) * .001, BU.BIEL); B.siec(np.array([[L(r, s * 54, 1.8) for s in (-1, 1)] for r in (1095, 1245)]) * .001, BU.BRAMA)
        self.bufor('plac', B); los = np.random.default_rng(6)
        for r0, r1, n in ((625, 890, 560), (1410, 1630, 900), (2010, 2150, 520)):
            r, a = np.sqrt(los.uniform(r0 ** 2, r1 ** 2, n)), los.uniform(0, 6.28, n); ok = np.abs((a - np.pi / 16) % (np.pi / 8) - np.pi / 16) < np.pi / 16 - 40 / r; self.wstaw('mw-drzewa', 0, np.column_stack([np.cos(a) * r, np.sin(a) * r, np.full(n, h)])[ok], a[ok], los.uniform(.7, 1.15, n)[ok])
        for r in (1120, 1840): a = np.linspace(0, 2 * np.pi, 97)[:-1]; self.wstaw('mw-latarnia', 0, np.column_stack([np.cos(a) * r, np.sin(a) * r, np.full(96, h)]), a)
        self.h_placu = h; log('plac')

    # ── doki ──
    def doki(self):
        los = np.random.default_rng(12); FR = 'm03'
        for p in self.M['pirsy']:
            y0, zn = p['z'] + 75000, p['ku']; w, d = self.widac(np.array([p['x'], y0, 500.0]), p['dl'] * .6)
            if not w: continue
            g = self.wys(np.full(9, p['x']), np.clip(y0 + np.linspace(-.5, .5, 9) * p['dl'], -71500, 70000)); h = float(np.clip(g.max() + 25, 300, 690)); n = int(p['dl'] // PI_.ODC); y = y0 + (np.arange(n) - (n - 1) / 2) * PI_.ODC; rod = p['rodzaj']; self.wstaw('mw-pirs-' + rod, 0, np.column_stack([np.full(n, p['x']), y, np.full(n, h)]), np.zeros(n) + (0 if zn > 0 else np.pi)); self.wstaw('mw-pirs-glowka', 0, [[p['x'], y0 + zn * (n * PI_.ODC / 2 + 185), h]], [0.0])
            for bok in (-1, 1):
                t = -p['dl'] / 2 + 500
                while t < p['dl'] / 2 - 500:
                    if rod == 'przeladunek': stat, dl, odst, wys = (FR, 912, 475 + 14 + 95, 60) if los.random() < .8 else ('statek-220', 220, 475 + 80, 40)
                    elif rod == 'okrety': r = los.random(); stat, dl, odst, wys = ('aquila', 1755, 700 + 360, 60) if r < .20 and t < p['dl'] / 2 - 1900 else ('pancernik', 711, 700 + 165, 70) if r < .55 else ('niszczyciel', 325, 700 + 74, 80) if r < .88 else ('velox', 167, 700 + 34, 90)
                    else: stat, dl, odst, wys = ('statek-220', 220, 830 + 60, 34) if los.random() < .6 else ('statek-150', 150, 830 + 58, 36)
                    if los.random() < .82: self.wstaw(stat, 0, [[p['x'] + bok * odst, y0 + zn * (t + dl / 2), h + wys]], [zn * np.pi / 2 if los.random() < .75 else -zn * np.pi / 2])
                    t += dl + los.uniform(120, 420)
        log('doki')

    # ── ruch: małe statki przy ścianach, okręty środkiem alei, lekkie jednostki w zaułkach ──
    def ruch(self, zasieg=60000.0):
        los = np.random.default_rng(21); male = ('statek-38', 'statek-62', 'statek-96', 'statek-150', 'statek-220')
        for k, p in self.osie.items():
            pol = 1540 if k in ('glowna', 'dokiGorne', 'dokiDolne') else 500; d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; t0 = np.gradient(p, axis=0)
            for zn in (-1, 1):
                for pas_, h in ((.86, 210), (.80, 330), (.90, 450), (.72, 270)) if pol > 1000 else ((.62, 170), (.48, 260)):
                    s = np.cumsum(los.uniform(260, 1500, int(d[-1] / 600))); s = s[s < d[-1]]; q = np.stack([np.interp(s, d, p[:, i]) for i in (0, 1)], -1); t = np.stack([np.interp(s, d, t0[:, i]) for i in (0, 1)], -1); t /= np.linalg.norm(t, axis=1, keepdims=True); n = np.stack([t[:, 1], -t[:, 0]], -1); X = q + n * zn * pol * pas_ + n * los.uniform(-25, 25, (len(s), 1)); P = np.column_stack([X, self.wys(X[:, 0], X[:, 1]).clip(60) + h + los.uniform(-30, 30, len(s))]); w, od = self.widac(P, 400.0); ok = w & (od < zasieg) & (np.hypot(P[:, 0], P[:, 1]) > (0 if pol < 1000 else 2200)); kat = np.arctan2(t[:, 1], t[:, 0]) + (0 if zn > 0 else np.pi); r = los.choice(5, len(s), p=(.24, .28, .24, .15, .09))
                    for i, m in enumerate(male): self.wstaw(m, 0, P[ok & (r == i)], kat[ok & (r == i)])
                    self.wstaw('mw-ogon', 0, P[ok], kat[ok], np.array([38, 62, 96, 150, 220])[r[ok]] / 100.0)
        n = 0
        for kw in self.M['kwartaly']:
            c = np.array([kw['c'][0], kw['c'][1] + 75000, kw['baza'] + 120]); w, od = self.widac(c, 2500.0)
            if not w or od > zasieg * .6: continue
            p, m_, u = BU.lp(np.array(kw['stopnie'][0]['p']) + (0, 75000)); s = np.cumsum(los.uniform(500, 2600, 9)); s = s[s < u[-1]]; i = np.searchsorted(u, s) - 1; q = np.stack([np.interp(s, u, p[:, j]) for j in (0, 1)], -1) + m_[i] * 105; t = p[i + 1] - p[i]; P = np.column_stack([q, np.full(len(s), kw['baza']) + los.uniform(70, 190, len(s))]); kat = np.arctan2(t[:, 1], t[:, 0]); r = los.integers(0, 3, len(s))
            for i, m in enumerate(male[:3]): self.wstaw(m, 0, P[r == i], kat[r == i])
            self.wstaw('mw-ogon', 0, P, kat, np.array([38, 62, 96])[r] / 100.0); n += len(s)
        log('ruch', n)


def _wezly():
    """Grupa węzłów: punkty → egzemplarze wskazanego obiektu, obrót i skala z atrybutów."""
    g = bpy.data.node_groups.get('Egzemplarze')
    if g: return g
    g = bpy.data.node_groups.new('Egzemplarze', 'GeometryNodeTree'); g.interface.new_socket('Geometria', in_out='INPUT', socket_type='NodeSocketGeometry'); g.interface.new_socket('Wzór', in_out='INPUT', socket_type='NodeSocketObject'); g.interface.new_socket('Geometria', in_out='OUTPUT', socket_type='NodeSocketGeometry'); N, L = g.nodes, g.links.new; a, z = N.new('NodeGroupInput'), N.new('NodeGroupOutput'); i = N.new('GeometryNodeInstanceOnPoints'); o = N.new('GeometryNodeObjectInfo'); o.inputs['As Instance'].default_value = True; r = N.new('GeometryNodeInputNamedAttribute'); r.data_type = 'FLOAT_VECTOR'; r.inputs[0].default_value = 'obrot'; s = N.new('GeometryNodeInputNamedAttribute'); s.data_type = 'FLOAT'; s.inputs[0].default_value = 'skala'; e = N.new('FunctionNodeEulerToRotation')
    L(a.outputs[0], i.inputs['Points']); L(a.outputs['Wzór'], o.inputs[0]); L(o.outputs['Geometry'], i.inputs['Instance']); L(r.outputs[0], e.inputs[0]); L(e.outputs[0], i.inputs['Rotation']); L(s.outputs[0], i.inputs['Scale']); L(i.outputs[0], z.inputs[0]); return g


def aleja(pol, ulica=False):
    """Nawierzchnia alei i ulicy z UV (droga, bok): złota linia dla okrętów, park z kanałem, jezdnie z autami, turkusowe pasy ruchu cywilnego."""
    from wezly import W
    m, g = T.nowy('ulica' if ulica else 'aleja'); uv = T._uv(g); u, v = uv.x, uv.y; a = g.abs(v); k_ = .33 if ulica else 1.0; pas = lambda x0, x1: g.step(x0 * k_, a) * g.step(a, x1 * k_); q = g.vec(u, v, 0.0); s1, s2 = g.szum(q, .006, 4.0), g.szum(q, .06, 3.0); s, t = T._plyty(g, u, v, 26.0, 13.0, .8); bruk = g.vec(.26, .255, .245) * ((1 + (t - .5) * .3) * (1 - s * .35))
    park = g.max(pas(120, 400), pas(590, 840)); wody = pas(420, 570) * (0.0 if ulica else 1.0); jez = pas(870, 1170); sc = g.smooth(.018, .010, g.abs(g.szum(q, .0045, 2.0) - .5)); ziel = g.mix((.040, .085, .026), (.015, .034, .013), g.smooth(.45, .56, s1 * .5 + s2 * .5)); k = g.mix(bruk, g.mix(ziel, (.36, .33, .28), sc), park); k = g.mix(k, (.008, .035, .045), wody); pr = 1 - g.step(.10, g.fract((a - 870 * k_) / (25.0 * k_))); k = g.mix(k, g.mix((.045, .047, .052), (.40, .39, .36), pr * g.step(.5, g.fract(u / 24.0))), jez)
    zl = g.step(a, 15 * k_ + 3); tu = pas(1185, 1206); pasmo = g.floor((a - 870 * k_) / (25.0 * k_)); aut = jez * g.step(.80, g.hash(g.floor(u / 13.0), pasmo, g.step(0.0, v))) * g.step(g.abs(g.fract((a - 870 * k_) / (25.0 * k_)) - .5), .13) * g.step(g.abs(g.fract(u / 13.0) - .5), .22); lat = g.pas(u, 52.0, 3.0) * g.max(g.max(pas(846, 854), pas(1174, 1182)), g.max(pas(100, 106), pas(1500, 1506)))
    em = g.vec(1.0, .60, .20) * (zl * 1.9) + g.vec(.10, .74, .86) * (tu * 1.5) + g.mix((1.0, .86, .66), (1.0, .10, .04), g.step(0.0, v)) * (aut * 1.6) + g.vec(1.0, .74, .46) * (lat * 6.0) + k * T.CIEPLE * (jez * 1.7 + (1 - jez) * (1 - park) * (1 - wody) * .75 + park * (.06 + sc * 1.2)); w = T.bsdf(m, g, k, g.mix(.75, .06, wody), 0.0, g.mix(.3, .7, wody), em); return T.koniec(m, w)


def drzewa():
    """Kępa trzech drzew: pnie i korony z poszarpanych brył."""
    B = Bufor(); los = np.random.default_rng(2)
    for x, y, h, r in ((-6, -3, 15, 6.0), (6, 2, 18, 7.0), (-1, 8, 12, 5.0)):
        B.rura(np.array([(x, y, 0), (x, y, h * .55)]) * .001, .0006, BU.MINIA, 5)
        for i in range(4):
            a = los.uniform(0, 6.28); c = np.array([x + np.cos(a) * r * .38, y + np.sin(a) * r * .38, h * (.52 + .14 * i)]); R = r * los.uniform(.62, .86); t, f = np.linspace(-np.pi / 2, np.pi / 2, 7), np.linspace(0, 2 * np.pi, 10); N = np.stack([np.cos(t)[None] * np.cos(f)[:, None], np.cos(t)[None] * np.sin(f)[:, None], np.sin(t)[None] * np.ones((10, 1))], -1); P = c + N * R * (1 + .22 * np.sin(N[..., :1] * 7 + i) * np.cos(N[..., 1:2] * 9 + x) * np.sin(N[..., 2:] * 6 + y)); P[-1] = P[0]; B.siec(P * .001, BU.OGROD)
    return B


def latarnia(): B = Bufor(); BU._bel(B, (0, 0, 0), (0, 0, 22), 1.0, BU.BIEL, 6); BU._pud(B, -5, 5, -1.2, 1.2, 21.4, 22.6, BU.BIEL); BU._pud(B, -4.4, 4.4, -.9, .9, 20.8, 21.4, BU.ROBOCZA); return B
def filar(): B = Bufor(); B.toczenie((0, 0, 0), (0, 0, -1), np.array([(26, 12), (13, 26), (8, 60), (9, 190)]) * .001, BU.BIEL_C, 12); return B
def ogon():
    """Ślad napędu małego statku: smukły stożek światła za rufą (skala 1 = statek 100 m)."""
    B = Bufor(); B.rura(np.array([(-46, 0, 0), (-60, 0, 0), (-120, 0, 0), (-230, 0, 0)]) * .001, np.array([5.0, 6.0, 3.2, .3]) * .001, BU.ROBOCZA, 6); return B


WLASNE = {'mw-drzewa': drzewa, 'mw-latarnia': latarnia, 'mw-filar': filar, 'mw-ogon': ogon}
