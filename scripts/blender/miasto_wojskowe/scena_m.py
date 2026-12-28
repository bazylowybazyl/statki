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
import panele as PA
import tworzywa_m as T

T0 = time.time()
OKRETY = {'aquila', 'augusta', 'pancernik', 'niszczyciel', 'velox', 'm03', 'statek-38', 'statek-62', 'statek-96', 'statek-150', 'statek-220'}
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
        self.modele, self.partie, self.ile, self._okna = {}, {}, {}, {}; self.wys = self._wysokosci(); self.mb = [T.budynek(), T.szyba(), T.budynek('uv', 'budynek z kratką okien'), T.budynek('miejsce', 'budynek z oknami')]; self.ms = [T.budynek(None, 'okręt', False), self.mb[1]]; self.md = [T.budynek(None, 'budynek z daleka', True, True)]; self.mw = BU.tworzywa()

    # ── widoczność ──
    def widac(self, P, r):
        """P — punkty w osiach miasta [m], r — promień [m]. → (w kadrze, odległość [m])"""
        q = scena(P) - self.O; z = q @ self.f; x, y = q @ self.r, q @ self.g; r = np.asarray(r) * .001; return (z > -r) & (np.abs(x) - r * np.hypot(1, self.th) < np.maximum(z, 0) * self.th) & (np.abs(y) - r * np.hypot(1, self.tv) < np.maximum(z, 0) * self.tv), np.linalg.norm(q, axis=-1) * 1000

    # ── teren ──
    def _okno(self, l):
        """Okno terenu z gry. Dzisiejszy wykop kolei jest zasypany (tunel pod całym miastem to etap 2), nowy zaczyna się za portalami, a w dokach grunt schodzi do dna basenów."""
        if l in self._okna: return self._okna[l]
        o = next(q for q in json.loads((DANE / 'teren.bin.json').read_text()) if q['l'] == l); n = o['nx'] * o['ny']; b = np.fromfile(DANE / 'teren.bin', np.uint8, n * 7, offset=o['od']); h, c = np.frombuffer(b[:4 * n].tobytes(), 'f4').reshape(o['ny'], o['nx']).copy(), b[4 * n:7 * n].reshape(o['ny'], o['nx'], 3).copy(); x, y = o['x0'] - self.M['s0'] + np.arange(o['nx']) * o['oczko'], o['d0'] - 75000 + np.arange(o['ny']) * o['oczko']
        j0, j1 = np.searchsorted(y, (-7800, 7800)); i = np.abs(x) < 130000; t = ((y[j0:j1] - y[j0 - 1]) / (y[j1] - y[j0 - 1]))[:, None]; h[j0:j1, i] = h[j0 - 1, i] * (1 - t) + h[j1, i] * t; c[j0:j1, i] = (c[j0 - 1, i] * (1 - t[..., None]) + c[j1, i] * t[..., None]) * (.86 + .28 * np.random.default_rng(1).random((j1 - j0, i.sum(), 1)))
        T_ = np.array(self.M['tor'], float); tor = np.interp(x, T_[:, 0], T_[:, 1]); X, Y = np.meshgrid(x, y); za = (np.abs(X) > self.M['portal']) & (np.abs(X) < 200000); h = np.where(za, np.minimum(h, tor - 1000 + np.maximum(0, np.abs(Y) - 1380) * 1.25), h).astype('f4')
        if l == 7: h = self._baseny(X, Y, h)
        self._okna[l] = (o, h, c); return self._okna[l]
    def _nabrzeza(self):
        """Linie nabrzeży: { górne / dolne: [(x0, x1, odsunięcie od alei przydokowej)] } i wysokości pokładu."""
        o = self.M['osie']; return {g: ([(np.interp(-z, -np.array(o['skrajL'])[:, 1], np.array(o['skrajL'])[:, 0]), np.interp(-z, -np.array(o['towar'])[:, 1], np.array(o['towar'])[:, 0]), 3300.0), (np.interp(-z, -np.array(o['towar'])[:, 1], np.array(o['towar'])[:, 0]), np.interp(-z, -np.array(o['ludzie'])[:, 1], np.array(o['ludzie'])[:, 0]), 3900.0), (np.interp(-z, -np.array(o['ludzie'])[:, 1], np.array(o['ludzie'])[:, 0]), np.interp(-z, -np.array(o['skrajP'])[:, 1], np.array(o['skrajP'])[:, 0]), 5600.0)], h) for g, z, h in ((1, -12000, 150.0), (-1, -138000, 320.0))}
    def _linia_nabrzeza(self, g, x, ods): return np.interp(x, *np.array(self.M['osie']['dokiG' if g > 0 else 'dokiD'], float).T) + 75000 + g * (1540 + ods)
    def _baseny(self, X, Y, h):
        for g, (sek, hp) in self._nabrzeza().items():
            al = np.interp(-(Y - 75000), -np.array(self.M['osie']['aleja'])[:, 1], np.array(self.M['osie']['aleja'])[:, 0]); poza = np.abs(X - al) > 1700
            for x0, x1, ods in sek: w = np.clip(((Y - self._linia_nabrzeza(g, X, ods)) * g + 60) / 160, 0, 1) * (X > x0) * (X < x1) * (np.abs(Y) > 40000); h = h * (1 - w) + np.where(poza, hp - 188.0, hp - 14.0) * w      # wylot alei idzie groblą na wysokości nabrzeży
        return h.astype('f4')
    def _wysokosci(self):
        o, h, _ = self._okno(7); x0, y0, k = o['x0'] - self.M['s0'], o['d0'] - 75000, o['oczko']
        def f(x, y):
            i, j = np.clip((np.asarray(x, float) - x0) / k, 0, o['nx'] - 1.001), np.clip((np.asarray(y, float) - y0) / k, 0, o['ny'] - 1.001); a, b = i.astype(int), j.astype(int); u, v = i - a, j - b; return (h[b, a] * (1 - u) + h[b, a + 1] * u) * (1 - v) + (h[b + 1, a] * (1 - u) + h[b + 1, a + 1] * u) * v
        return f
    def maska(self, x, y):
        """Grunt miasta: między skrajami i krawędziami, z miękkim brzegiem 300 m."""
        o = self.M['osie']; z = y - 75000; L, P = np.array(o['skrajL']), np.array(o['skrajP']); a, b = np.interp(-z, -L[:, 1], L[:, 0]), np.interp(-z, -P[:, 1], P[:, 0]); return np.clip(np.minimum(np.minimum(x - a, b - x), np.minimum(-4330 - z, z + 146500) + 400) / 300 + .5, 0, 1)
    def teren(self):
        """Pod miastem co 322 m, blisko oka co 161 m, dalej rzadziej: siatka zasłonięta domami nie musi być gęsta."""
        mat = T.teren(); gora = 145670 - 75000; D = lambda k, Y, X: np.interp(X, *np.array(self.M['osie'][k], float).T) + 75000
        for l, wn, kr in ((7, None, 2), (8, 7, 2), (10, 8, 1)):
            o, h, c = self._okno(l); k = o['oczko'] * kr; h, c = h[::kr, ::kr], c[::kr, ::kr]; ny, nx = h.shape; x, y = o['x0'] - self.M['s0'] + np.arange(nx) * k, o['d0'] - 75000 + np.arange(ny) * k; X, Y = np.meshgrid(x, y); Y = np.minimum(Y, gora); H = h.copy(); H[H < -5000] = 300; P = scena(np.stack([X, Y, H - (4 if l > 7 else 0)], -1)); i = np.arange(nx * ny).reshape(ny, nx); q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1); ok = h[:-1, :-1] > -5000
            if wn is not None: w = self._okno(wn)[0]; ok = ok & ~((X[:-1, :-1] > w['x0'] - self.M['s0'] + w['oczko'] * 3) & (X[:-1, 1:] < w['x0'] - self.M['s0'] + (w['nx'] - 6) * w['oczko']))
            ok = ok & ~((X[:-1, :-1] > -75300) & (X[:-1, 1:] < 71500) & (Y[1:, 1:] < -71300)); ok = ok & self.widac(np.stack([(X[:-1, :-1] + X[1:, 1:]) / 2, (Y[:-1, :-1] + Y[1:, 1:]) / 2, H[:-1, :-1]], -1), k * 1.5)[0]; q = q[ok]
            if not len(q): continue
            I = np.vstack([q[:, :3], q[:, [0, 2, 3]]]); uz = np.unique(I); od = np.zeros(nx * ny, int); od[uz] = np.arange(len(uz)); m = self.maska(X, Y) if l == 7 else 0 * X; dno = 0 * X
            if l == 7:
                for g, (sek, _) in self._nabrzeza().items():
                    for x0, x1, ods in sek: dno = np.maximum(dno, ((Y - self._linia_nabrzeza(g, X, ods)) * g > -80) * (X > x0) * (X < x1) * (np.abs(Y) > 40000))
            me = siatka(f'teren {l}', P.reshape(-1, 3)[uz], od[I], [mat], uv={'U': np.stack([X, Y], -1).reshape(-1, 2)[uz] * .001}, barwy={'C': np.concatenate([(c / 255.0) ** 2, H[..., None] * .001], -1).reshape(-1, 4)[uz]}, wek={'m': np.stack([m, 0 * X, dno], -1).reshape(-1, 3)[uz]}, gladko=True); self.dodaj(me)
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
            f = BU.MW.get(nazwa) or PI_.PIRSY.get(nazwa) or PA.PANELE.get(nazwa) or getattr(self, 'wlasne', {}).get(nazwa); o = bryly.obiekt(nazwa, f(), self.mw); w = (o, 0.0); self.modele[k] = w; return w
        if nazwa.endswith('!'): self._postoj = True; nazwa = nazwa[:-1]                      # okręt na postoju: napęd wygaszony, światła pokładowe zostają
        else: self._postoj = False
        plik = lambda p: DANE / 'modele' / f'{nazwa}.{p}.json'; p = poziom
        while p > 0 and not plik(p).exists(): p -= 1
        if poziom == 2: w = self._skrzynka(nazwa, p)
        else:
            q, P, N, C, E, U, I, S = self._surowe(nazwa, p); E = E * ~(self._postoj & (E.max(1, keepdims=True) > 2.9)); me = siatka(f'{nazwa} {p}', P * .001, I, self.ms if nazwa in OKRETY else self.mb, S, {'U': U}, {'C': C}, {'E': E}, N=N); w = (bpy.data.objects.new(me.name, me), q['front'])
        self.modele[k] = w; return w
    def _surowe(self, nazwa, p):
        q = json.loads((DANE / 'modele' / f'{nazwa}.{p}.json').read_text()); b = (DANE / 'modele' / f'{nazwa}.{p}.bin').read_bytes(); n, t = q['n'], q['t']; F = np.frombuffer(b, '<f4', 15 * n); a = np.cumsum([0, 3, 3, 4, 3, 2]) * n; return q, F[a[0]:a[1]].reshape(-1, 3), F[a[1]:a[2]].reshape(-1, 3), F[a[2]:a[3]].reshape(-1, 4), F[a[3]:a[4]].reshape(-1, 3), F[a[4]:a[5]].reshape(-1, 2), np.frombuffer(b, '<u4', 3 * t, 60 * n).reshape(-1, 3), np.frombuffer(b, 'u1', t, 60 * n + 12 * t)
    def _skrzynka(self, nazwa, p):
        q, P, N, C, E, U, I, S = self._surowe(nazwa, p); a, b, c = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]; w = np.cross(b - a, c - a); pole = np.linalg.norm(w, axis=1) * .5; nz = w[:, 2] / np.maximum(pole * 2, 1e-9); zew = (np.abs(((a + b + c) / 3)[:, :2]) > np.array([max(abs(q['lo'][k]), q['hi'][k]) * .55 for k in (0, 1)])).any(1); wyn = []
        for sel in (nz > .6, (np.abs(nz) < .5) & zew):
            s = pole * sel + 1e-9; k = (C[I[:, 0], :3] * s[:, None]).sum(0) / s.sum(); e = (E[I[:, 0]] * s[:, None]).sum(0) / s.sum(); ok = (S == 2) | (S == 3); u = (s * ok).sum() / s.sum(); wyn.append((k * (1 - u * .8), e + np.array([1, .66, .38]) * u * .06))
        (kd, ed), (ks, es) = wyn; es = np.maximum(es * 1.2, np.array([.040, .031, .021]) * (.5 if nazwa[:4] in ('tn-f', 'tn-b') and nazwa[3:5] not in ('bn', 'bx', 'bw', 'bs', 'bl', 'ba', 'br', 'bg', 'bd', 'bk') else 1.5)); x0, y0, _ = q['lo']; x1, y1, z1 = q['hi']; ob = np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)]); s = (ob + ob.mean(0) * 0) * 1.0; V, F, KC, KE = [], [], [], []; zs = z1 * .94
        for i in range(4): A, B_ = s[i], s[(i + 1) % 4]; j = len(V); V += [(*A, 0), (*B_, 0), (*B_, zs), (*A, zs)]; F += [(j, j + 1, j + 2), (j, j + 2, j + 3)]; KC += [(*ks, .5)] * 4; KE += [tuple(es)] * 4
        j = len(V); V += [(*A, zs) for A in s]; F += [(j, j + 1, j + 2), (j, j + 2, j + 3)]; KC += [(*kd, .7)] * 4; KE += [tuple(ed)] * 4; me = siatka(f'{nazwa} skrzynka', np.array(V) * .001, np.array(F), self.md, None, None, {'C': np.array(KC)}, {'E': np.array(KE)}); return bpy.data.objects.new(me.name, me), q['front']

    def wstaw(self, nazwa, poziom, P, kat, skala=None, jas=None):
        """Egzemplarze: P w osiach miasta [m], kat — kierunek frontu."""
        if len(P): self.partie.setdefault((nazwa, poziom), []).append((np.asarray(P, float), np.asarray(kat, float), np.ones(len(P)) if skala is None else np.asarray(skala, float), np.ones(len(P)) if jas is None else np.asarray(jas, float)))
    def rozstaw(self):
        """Wszystkie partie → chmury punktów z węzłem „Instance on Points”."""
        ng = _wezly(); suma = tro = 0
        for (nazwa, poz), l in sorted(self.partie.items()):
            wz, front = self.model(nazwa, poz); P = scena(np.vstack([q[0] for q in l])); k = np.concatenate([q[1] for q in l]) - front; s = np.concatenate([q[2] for q in l]); n = len(P); me = bpy.data.meshes.new(f'{nazwa}×{n}'); me.vertices.add(n); me.vertices.foreach_set('co', P.astype('f4').ravel()); me.attributes.new('obrot', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', np.column_stack([np.full(n, np.pi / 2), -k, 0 * k]).astype('f4').ravel()); me.attributes.new('skala', 'FLOAT', 'POINT').data.foreach_set('value', s.astype('f4')); j = np.concatenate([q[3] for q in l]).astype('f4'); me.attributes.new('jas', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', np.column_stack([j, j, j]).ravel())
            o = self.dodaj(me); m = o.modifiers.new('egzemplarze', 'NODES'); m.node_group = ng; m[ng.interface.items_tree['Wzór'].identifier] = wz; t = len(wz.data.polygons); self.ile[f'{nazwa}.{poz}'] = [t, n]; suma += n; tro += n * t
        log('egzemplarzy', suma, 'trójkątów', f'{tro / 1e6:.0f} mln'); self.partie = {}

    # ── ściany tarasów z paneli ──
    def panele(self, L, h0, rzedow, sklad, los, ulica):
        """Mur stopnia: przypory co grupę paneli, w grupie jeden rodzaj ściany. Palą się całe grupy, mniej więcej co czwarta."""
        p, _, u = L; e = np.diff(p, axis=0); kat = np.arctan2(e[:, 1], e[:, 0]); wy = {}
        for r in range(rzedow):
            zestaw = PA.SKLAD[sklad][1 if ulica and r == 0 else 0]; w = np.array([q[1] for q in zestaw]); w = w / w.sum(); t = los.uniform(0, 30)
            while t < u[-1] - 40:
                n, _, a, b = zestaw[los.choice(len(zestaw), p=w)]; ile = int(los.integers(a, b + 1)); jas = los.uniform(.55, 1.0) if los.random() < (.24 if n != 'arkada' else .9) else 0.0; wy.setdefault('przypora', []).append((t, r, 0.0)); t += 6
                for i in range(ile):
                    if t + 32 > u[-1]: break
                    wy.setdefault(n if n != 'mur' else ('mur', 'mur2', 'mur3')[int(los.integers(3))], []).append((t + 16, r, jas * (los.random() < .85))); t += 32
                t += 6
        for n, l in wy.items():
            l = np.array(l); i = np.clip(np.searchsorted(u, l[:, 0], 'right') - 1, 0, len(e) - 1); f = (l[:, 0] - u[i]) / np.maximum(u[i + 1] - u[i], 1e-6); q = p[i] + e[i] * f[:, None]; self.wstaw('mw-p-' + n, 0, np.column_stack([q, h0 + l[:, 1] * 70.0]), kat[i], None, l[:, 2])

    # ── kwartały ──
    def kwartaly(self):
        K = self.M['kwartaly']; Q = np.fromfile(DANE / 'domy.bin', 'f4').reshape(-1, 5).astype(float); Z = np.fromfile(DANE / 'zielen.bin', 'f4').reshape(-1, 4).astype(float); sciany, B2 = Bufor(), {}; dachy = {}; los = np.random.default_rng(3); self.bliskie = []; lud, tow = 0, 0; D = []
        for k in K:
            c = np.array([k['c'][0], k['c'][1] + 75000, k['baza'] + 200.0]); w, d = self.widac(c, 2600.0)
            if not w: continue
            d = max(0, d - 1500); tech = self.M['rodzaje'][k['rodzaj']]['grupa'] in ('towar', 'doki') and k['rodzaj'] != 'terminal'; ziel = k['rodzaj'] in ('park', 'jezioro', 'pola', 'cwiczenia'); st = k['stopnie']; off = los.uniform(0, 9000)
            if k['rodzaj'] == 'pola':      # pole leży na gruncie, bez krawężnika
                p = np.array(k['p']) + (0, 75000); q = np.vstack([p[i] + (p[(i + 1) % len(p)] - p[i]) * t for i in range(len(p)) for t in np.linspace(0, 1, 9)[:-1]]); l = dachy.setdefault('pola', []); self._dach(l, q, 0.0, dict(x=k['c'][0], z=k['c'][1], kat=(k['ziarno'] % 628) / 100, co=1)); l[-1][0][:, 2] = self.wys(q[:, 0], q[:, 1]) + 12; continue
            if d < self.blisko: self.bliskie.append(k)
            L = BU.lp(np.array(st[0]['p']) + (0, 75000)); r_ = np.array([68.0, 37.0, 6.0]); X = L[0][:, None] + L[1][:, None] * r_[None, :, None]; H = self.wys(X[..., 0], X[..., 1]) + 9; sciany.siec(np.concatenate([X, H[..., None]], -1) * .001, BU.JEZDNIA_B if tech else BU.JEZDNIA, np.stack(np.broadcast_arrays((L[2] + off)[:, None], 68 - r_[None]), -1) * .001)
            for i, s in enumerate(st):
                p = np.array(s['p']) + (0, 75000); h0, h1 = k['baza'] + s['h0'], k['baza'] + s['h1']; L = BU.lp(p); dol = h0 - (90 if i == 0 else 0)
                gr = self.M['rodzaje'][k['rodzaj']]['grupa']; sk = 'towar' if tech else 'sklepy' if k['rodzaj'] in ('sklepy', 'terminal') else 'centrum' if k['rodzaj'] in ('centrum', 'dowodztwo') else 'biura' if gr == 'os' else 'mieszkania'
                if s['h1'] < 20 or ziel: BU.pas(sciany, L, [(0, dol), (0, h1)], BU.BETON, h0, off)
                elif d < self.blisko:
                    self.panele(L, h0, round((h1 - h0) / 70), sk, los, i == 0); BU.pas(sciany, L, [(-16.4, dol), (-16.4, h1)], BU.SCIANA_C, h0, off); BU.pas(sciany, L, [(0, dol), (0, h0)], BU.BETON, h0, off)
                    for z in np.arange(h0 + 70, h1 + 1, 70): BU.pas(sciany, L, [(-17, z - 4), (2.2, z - 4), (3.0, z - 3), (3.0, z + .9), (2.0, z + 1.1), (1.6, z - .1), (-17, z - .1)], BU.SCIANA_T, h0, off); BU.ogrody(sciany, L, z, .6, los, .42, 3.4, 2.8)
                else: BU.pas(sciany, L, [(0, dol), (0, h1)], {'towar': BU.TECHNIKA, 'sklepy': BU.FAS_SKLEPY, 'mieszkania': BU.FAS_DOMY}.get(sk, BU.FAS_BIURA), h0, off); BU.pas(sciany, L, [(0, h1 - 4), (2.6, h1 - 3.4), (2.6, h1 + 1), (0, h1 + 1)], BU.SCIANA_T, h0, off)
                ost = i == len(st) - 1; rod = 'woda' if False else 'zielen' if ziel else 'towar' if tech else 'ludzie' if self.M['rodzaje'][k['rodzaj']]['grupa'] == 'ludzie' else 'os'; self._dach(dachy.setdefault(rod if ost or ziel else 'taras', []), p, h1, k['ulice'] if ost else None)
            if k['rodzaj'] == 'jezioro': c2 = np.array(k['c']) + (0, 75000); r = np.array(st[0]['p']) + (0, 75000); f = np.arctan2(*(r - c2).T[::-1]); self._dach(dachy.setdefault('woda', []), c2 + (r - c2) * (.62 + .10 * np.sin(f * 3 + off) + .06 * np.sin(f * 5 + off * 2))[:, None], st[0]['h1'] + 1.5, None)
            a, n = k['domy']; q_ = {'centrum': 1.7, 'dowodztwo': 1.8, 'biura': 1.25, 'sklepy': 1.45, 'mieszkania': 1.0, 'szkoly': .7, 'szpital': 1.1, 'terminal': 1.2, 'koszary': .7}.get(k['rodzaj'], .55) * (.55 + .9 * ((k['ziarno'] >> 7) % 1000) / 1000) * (1 + .8 * np.exp(-(np.hypot(c[0], c[1]) / 11000) ** 2)); D.append(np.column_stack([Q[a:a + n], np.full(n, q_)])); g = Z[k['zielen'][0]:sum(k['zielen'])]
            if d < 9000 and len(g): self.wstaw('mw-drzewa', 0, g[:, [0, 1, 2]] + (0, 75000, 0), los.uniform(0, 6.28, len(g)), g[:, 3] / 14.0)
        self.bufor('ściany', sciany); mats = {'os': T.dach_ulic('dach osi'), 'taras': T.dach_ulic('tarasy', trawa=.62), 'ludzie': T.dach_ulic('grunt osiedli', (.30, .295, .28), .62), 'towar': T.dach_ulic('grunt zakładów', (.20, .20, .205), .05, 1.15, (1.0, .84, .66)), 'pola': T.pola(), 'zielen': T.zielen(), 'woda': T.woda()}
        for r, l in dachy.items():
            od = np.cumsum([0] + [len(q[0]) for q in l]); P = np.vstack([q[0] for q in l]); I = np.vstack([q[1] + o for q, o in zip(l, od)]); self.dodaj(siatka('dachy ' + r, scena(P), I, [mats[r]], uv={'ulice': np.vstack([q[2] for q in l])}, wek={'co': np.vstack([q[3] for q in l])}))
        D = np.vstack(D).astype('f4') if D else np.zeros((0, 6), 'f4'); del Q; P = D[:, 1:4].astype(float) + (0, 75000, 0); w, d = self.widac(P + (0, 0, 80), 420.0); W_ = np.array([m[1] * m[2] for m in self.M['modele']])[D[:, 0].astype(int)]; H_ = np.array([m[3] for m in self.M['modele']])[D[:, 0].astype(int)]; w &= (d < 17000) | (W_ > 5000) | (H_ > 75); w &= (d < 46000) | (W_ > 6000) | (H_ > 90); w &= (d < 90000) | (W_ > 9000) | (H_ > 110); lod = np.where(d < self.progi[0], 0, np.where(d < self.progi[1], 1, 2))
        for i, m in enumerate(self.M['modele']):
            for p in range(3):
                s = w & (D[:, 0] == i) & (lod == p)
                if s.any(): self.wstaw(m[0], 0 if m[0].startswith('mw-') else 1 if p == 2 and 'terra' in m[0] else p, P[s], D[s, 4], None, D[s, 5])      # osiedla z kilku wież nie dają się zamienić na skrzynkę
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
        for k in ('gorna', 'dolna', 'towarowa', 'cywilna', 'nadTunelem', 'nadTunelem2', 'obwodowa'): self.wstega(D[k], 500.0, ul, 8.0, 10, nazwa=k)
        # kolej towarowa i cywilna: wiadukt nad środkiem ulicy, na nim składy
        for kl in self.M['kolej'][:2]:
            p = np.array(kl['p']) + (0, 75000); s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; q = np.linspace(0, s[-1], 420); c = np.stack([np.interp(q, s, p[:, 0]), np.interp(q, s, p[:, 1])], -1); h = self.wys(c[:, 0], c[:, 1]); h = np.convolve(np.pad(h, 12, 'edge'), np.ones(25) / 25, 'valid') + 96; t = np.gradient(c, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); C = np.column_stack([c, h]) * .001; U = np.column_stack([t[:, 1], -t[:, 0], 0 * h]); V = np.tile([0, 0, 1.0], (len(h), 1)); B = Bufor(); B.ksztalt(C, U, V, np.array([(-34, 0), (-30, 7), (30, 7), (34, 0), (22, -12), (-22, -12)]) * .001, [BU.BIEL, BU.GRAFIT, BU.BIEL, BU.BIEL, BU.STAL, BU.BIEL], odwroc=False)
            for x in (-31, 31): B.ksztalt(C + (0, 0, .009) + U * x * .001, U, V, np.array([(-1.6, 0), (-1.6, 2.4), (1.6, 2.4), (1.6, 0)]) * .001, BU.ZLOTO if kl['id'] == 'towarowa' else BU.TURKUS)
            for a in np.arange(4000, s[-1] - 9000, 11500 if kl['id'] == 'towarowa' else 7000):
                m = (q > a) & (q < a + (3400 if kl['id'] == 'towarowa' else 1500)); x = 12 if (a // 100) % 2 else -12
                if m.sum() > 2: B.ksztalt(C[m] + (0, 0, .021) + U[m] * x * .001, U[m], V[m], np.array([(-8, -11), (-8, 9), (-5, 13), (5, 13), (8, 9), (8, -11)]) * .001, [BU.MIOD if kl['id'] == 'towarowa' else BU.CIEPLA, BU.STAL, BU.BIEL, BU.STAL, BU.PETROL if kl['id'] == 'towarowa' else BU.CIEPLA, BU.GRAFIT], (BU.STAL, BU.STAL))
            self.bufor('kolej ' + kl['id'], B); f = np.arange(3, len(q) - 3, 1); self.wstaw('mw-filar', 0, np.column_stack([c[f], h[f]]), np.arctan2(t[f, 1], t[f, 0]))
        self._szybka(); self.aleje_z_bliska(); log('drogi i kolej')
    def aleje_z_bliska(self):
        """Pylony ze światłami toru dla okrętów co 1,5 km i drzewa w ogrodach alei do 3,5 km od oka."""
        los = np.random.default_rng(31)
        for k, pol in (('glowna', 1540), ('dokiGorne', 1540), ('dokiDolne', 1540)):
            p = self.osie[k]; d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; t0 = np.gradient(p, axis=0); f = lambda s: (np.stack([np.interp(s, d, p[:, i]) for i in (0, 1)], -1), np.stack([np.interp(s, d, t0[:, i]) for i in (0, 1)], -1)); s = np.arange(700, d[-1], 1500.0); q, t = f(s); t /= np.linalg.norm(t, axis=1, keepdims=True); n = np.stack([-t[:, 1], t[:, 0]], -1)
            for zn in (-1, 1): X = q + n * zn * 1262; ok = (np.hypot(X[:, 0], X[:, 1]) > 2500) & self.widac(np.column_stack([X, 300 + 0 * s]), 500)[0]; self.wstaw('mw-pylon', 0, np.column_stack([X, self.wys(X[:, 0], X[:, 1]) + 5])[ok], (np.arctan2(-n[:, 1] * zn, -n[:, 0] * zn))[ok])
            s = los.uniform(0, d[-1], 90000); q, t = f(s); blisko = np.hypot(*(q - self.oko[:2]).T) < 5200; s, q, t = s[blisko], q[blisko], t[blisko]; t /= np.linalg.norm(t, axis=1, keepdims=True); n = np.stack([-t[:, 1], t[:, 0]], -1); a = np.where(los.random(len(s)) < .55, los.uniform(125, 398, len(s)), los.uniform(595, 838, len(s))); bul = los.random(len(s)) < .52; a = np.where(bul, np.array([1232, 1256, 1330, 1354, 1500])[los.integers(0, 5, len(s))], a); s = np.where(bul, np.round(s / 14) * 14, s); q, t = f(s); t /= np.linalg.norm(t, axis=1, keepdims=True); n = np.stack([-t[:, 1], t[:, 0]], -1); X = q + n * (a * los.choice((-1, 1), len(s)))[:, None]; P = np.column_stack([X, self.wys(X[:, 0], X[:, 1]) + 5]); fu = np.abs((s / 150) % 1 - .5) * 150; ok = (bul | (fu < 70)) & (np.minimum(np.abs(a - 260), np.abs(a - 715)) > 9) & self.widac(P, 60)[0] & (np.hypot(X[:, 0], X[:, 1]) > 2200); self.wstaw('mw-drzewa', 0, P[ok], los.uniform(0, 6.28, ok.sum()), los.uniform(.7, 1.25, ok.sum()))
            # parter miasta: pawilony, sklepy i przychodnie w pierwszej linii bulwaru, frontem do alei
            s = np.arange(90, d[-1], 104.0); q, t = f(s); t /= np.linalg.norm(t, axis=1, keepdims=True); n = np.stack([-t[:, 1], t[:, 0]], -1); M_ = ('tn-hm-78x52-d-z1', 'tn-bk-52x52-d-z1', 'tn-hm-78x52-d-z1', 'tn-bo-przychodnia', 'tn-kw-78x78-n-z1')
            for zn in (-1, 1):
                X = q + n * zn * 1428; P = np.column_stack([X, self.wys(X[:, 0], X[:, 1]) + 5]); w, od = self.widac(P, 80); w &= (od < 9000) & (np.hypot(X[:, 0], X[:, 1]) > 2400) & (los.random(len(s)) < .86); r = los.integers(0, 5, len(s)); kat = np.arctan2(-n[:, 1] * zn, -n[:, 0] * zn)
                for i, m in enumerate(M_):
                    for p_, a_, b_ in ((0, 0, 2600), (1, 2600, 9e9)): z = w & (r == i) & (od >= a_) & (od < b_); self.wstaw(m, p_, P[z], kat[z])
    def _szybka(self):
        t = np.array(self.M['tor'], float); B = Bufor()
        for zn in (-1, 1):
            m = (t[:, 0] * zn >= self.M['portal']); q = t[m] if zn > 0 else t[m][::-1]; X = np.interp(np.linspace(0, len(q) - 1, 700), np.arange(len(q)), q[:, 0]); H = np.interp(np.linspace(0, len(q) - 1, 700), np.arange(len(q)), q[:, 1]); P = lambda y, h: np.column_stack([X, np.full(700, float(y)), H + h])
            for y0, y1, g, k in ((-520, -300, 0, BU.BIEL), (-300, -160, 25, BU.STAL), (-160, -12, -40, BU.GRAFIT), (-12, 12, -20, BU.CIEPLA), (12, 160, -40, BU.GRAFIT), (160, 300, 25, BU.STAL), (300, 520, 0, BU.BIEL)): s = np.stack([P(y0, g), P(y1, g)], 1) * .001; B.siec(s if zn > 0 else s[:, ::-1], k)
            for y in (-540, 540): B.rura(P(y, 40) * .001, .006, BU.SLAD, 4)
            k = np.linspace(-.12, np.pi + .12, 40); h0 = np.interp(self.M['portal'], np.abs(t[t[:, 0] * zn > 0][:, 0])[::zn], t[t[:, 0] * zn > 0][:, 1][::zn])
            for dx, r in ((0, 1340), (420, 1420), (900, 1520)): L = np.column_stack([np.full(40, zn * (self.M['portal'] + dx)), np.cos(k) * r, np.sin(k) * r + h0 - 60]); B.rura(L * .001, .062, BU.BIEL, 10); B.rura((L + (zn * 66, 0, 0)) * .001, .014, BU.ZLOTO, 5)
        self.bufor('szybka kolej', B)

    # ── plac ──
    def plac(self):
        a_, r_ = np.meshgrid(np.linspace(0, 6.28, 60), np.linspace(0, 2300, 16)); h = float(self.wys(np.cos(a_) * r_, np.sin(a_) * r_).max()) + 8; k = np.linspace(0, 2 * np.pi, 145)[:-1]; B = Bufor(); kr = lambda r, z: np.column_stack([np.cos(k) * r, np.sin(k) * r, np.full(144, h + z)]); pier = lambda r0, r1, z, m: B.siec(np.stack([np.vstack([kr(r1, z), kr(r1, z)[:1]]), np.vstack([kr(r0, z), kr(r0, z)[:1]])], 1) * .001, m)
        for r0, r1, z, m in ((300, 520, 0, BU.KAMIEN), (520, 640, -4, BU.WODA), (640, 652, 1, BU.BIEL), (652, 912, 0, BU.OGROD), (912, 924, 1, BU.ZLOTO), (924, 1250, 0, BU.KAMIEN), (1250, 1262, 1, BU.BIEL), (1262, 1420, -4, BU.WODA), (1420, 1432, 1, BU.BIEL), (1432, 1650, 0, BU.OGROD), (1650, 1662, 1, BU.ZLOTO), (1662, 1962, 0, BU.KAMIEN), (1962, 1970, 1, BU.TURKUS), (1970, 2190, 0, BU.KAMIEN)): pier(r0, r1, z, m)
        # szklana kopuła dworca głównego i osiem zejść pod szklanymi daszkami
        t = np.linspace(0, np.pi / 2, 13); B.toczenie((0, 0, h * .001), (0, 0, 1), np.column_stack([np.cos(t) * 296, np.sin(t) * 168]) * .001, BU.KOPULA, 72)
        for a in np.linspace(0, np.pi, 13)[:-1]: x = np.linspace(-1, 1, 25) * np.pi / 2; B.rura(np.column_stack([np.sin(x) * 300 * np.cos(a), np.sin(x) * 300 * np.sin(a), np.cos(x) * 172 + h]) * .001, .0042, BU.BIEL, 6)
        for z, r in ((60, 280), (118, 214)): B.rura(np.vstack([kr(r, z), kr(r, z)[:1]]) * .001, .0036, BU.BIEL, 6)
        B.rura(np.vstack([kr(306, 6), kr(306, 6)[:1]]) * .001, .012, BU.BIEL, 8)
        for i in range(16):
            a = i * np.pi / 8 + np.pi / 16; e, n = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)]); L = lambda r, s, z: np.array([*(e * r + n * s), h + z])
            B.siec(np.array([[L(r, s, 1.6) for r in (300, 1960)] for s in (-26, 26)]) * .001, BU.KAMIEN)
            if i % 2 == 0: x = np.linspace(-1, 1, 11); B.siec(np.array([[L(r, s * 58, 46 - 30 * s * s) for s in x] for r in (1090, 1250)]) * .001, BU.BIEL); B.siec(np.array([[L(r, s * 54, 1.8) for s in (-1, 1)] for r in (1095, 1245)]) * .001, BU.BRAMA)
        self.bufor('plac', B); los = np.random.default_rng(6)
        for r0, r1, n in ((660, 905, 1500), (1440, 1642, 2400), (2010, 2160, 1300)):
            r, a = np.sqrt(los.uniform(r0 ** 2, r1 ** 2, n)), los.uniform(0, 6.28, n); ok = np.abs((a - np.pi / 16) % (np.pi / 8) - np.pi / 16) < np.pi / 16 - 40 / r; self.wstaw('mw-drzewa', 0, np.column_stack([np.cos(a) * r, np.sin(a) * r, np.full(n, h)])[ok], a[ok], los.uniform(.7, 1.15, n)[ok])
        # stanowiska małych statków na skraju, pawilony między nimi, okręt patrolowy zawraca nad placem
        for i in range(24):
            a = i * np.pi / 12 + .06; x, y = np.cos(a) * 1812, np.sin(a) * 1812
            if i % 3 == 2: self.wstaw('tn-hm-78x52-d-z1', 0, [[x, y, h]], [a + np.pi]); continue
            K = np.linspace(0, 2 * np.pi, 33); B2 = Bufor(); B2.rura(np.column_stack([x + np.cos(K) * 92, y + np.sin(K) * 92, np.full(33, h + 1.5)]) * .001, .0016, BU.TURKUS, 4); self.bufor('stanowisko', B2)
            if los.random() < .8: st = ('statek-96', 'statek-62', 'statek-150', 'velox')[i % 4]; self.wstaw(st, 0, [[x, y, h + 30]], [a + los.choice((0, np.pi))])
        self.wstaw('pancernik', 0, [[1040.0, 560.0, h + 640]], [2.35]); self.wstaw('niszczyciel', 0, [[-760.0, 1010.0, h + 430]], [-1.0]); n = 26
        for r, zn in ((1080, 1), (1180, -1)): a = los.uniform(0, 6.28, n); self.wstaw('statek-38', 0, np.column_stack([np.cos(a) * r, np.sin(a) * r, np.full(n, h + 14)]), a + zn * np.pi / 2)
        for r in (980, 1120, 1700, 1930): a = np.linspace(0, 2 * np.pi, 145)[:-1]; self.wstaw('mw-latarnia', 0, np.column_stack([np.cos(a) * r, np.sin(a) * r, np.full(144, h)]), a)
        self.h_placu = h; log('plac')

    # ── doki ──
    def doki(self):
        """Pirsy z życiem: przy każdym statku stoi sprzęt, który go obsługuje, za nim plac z jego ładunkiem. Co czwarte stanowisko jest puste."""
        los = np.random.default_rng(12); nb = self._nabrzeza(); B = Bufor()
        for g, (sek, hp) in nb.items():                          # nabrzeże: mur nad basenem, za nim droga z koleją łącząca wszystkie pirsy z linią towarową
            for x0, x1, ods in sek:
                x = np.linspace(x0 + 200, x1 - 200, 60); y = self._linia_nabrzeza(g, x, ods); al = np.interp(-(y - 75000), -np.array(self.M['osie']['aleja'])[:, 1], np.array(self.M['osie']['aleja'])[:, 0])
                for m in (x < al - 1600, x > al + 1600):
                    if m.sum() < 3 or not self.widac(np.column_stack([x[m], y[m], 0 * y[m] + hp]), 2500)[0].any(): continue
                    X, Y = x[m], y[m]; F = lambda d, h: np.column_stack([X, Y + g * d, np.full(len(X), h)]); kol = slice(None) if g < 0 else slice(None, None, -1); u = np.r_[0, np.cumsum(np.hypot(np.diff(X), np.diff(Y)))]
                    B.siec(np.stack([F(20, hp - 192), F(20, hp - 6)], 1)[kol] * .001, BU.TECHNIKA, np.stack([np.column_stack([u, 0 * u]), np.column_stack([u, 0 * u + 186])], 1)[kol] * .001); B.siec(np.stack([F(24, hp - 7), F(24, hp + 2), F(8, hp + 2)], 1)[kol] * .001, BU.SCIANA_T)
                    for d0, w in ((-40, 0), (-104, 1)): B.siec(np.stack([F(d0 + 31, hp + 1), F(d0, hp + 1), F(d0 - 31, hp + 1)], 1)[kol] * .001, BU.JEZDNIA_B, np.stack([np.column_stack([u, 0 * u + v]) for v in (0, 31, 62)], 1)[kol] * .001)
                    B.siec(np.stack([F(-9, hp + .6), F(-300, hp + .6)], 1)[kol] * .001, BU.POSADZKA)
        ya, xa = -71440.0, float(np.interp(146440, -np.array(self.M['osie']['aleja'])[:, 1], np.array(self.M['osie']['aleja'])[:, 0])); hp = nb[-1][1]      # próg alei nad krawędzią: biała belka ze złotą linią, wzdłuż grobli mury
        BU._pud(B, xa - 1760, xa + 1760, ya - 60, ya + 20, hp - 190, hp - 4, BU.SCIANA_T); BU._pud(B, xa - 1560, xa + 1560, ya - 66, ya - 60, hp - 34, hp - 26, BU.ZLOTO); BU._pud(B, xa - 1660, xa + 1660, ya - 64, ya - 60, hp - 150, hp - 60, BU.GRAFIT)
        for zn in (-1, 1): BU._pud(B, xa + zn * 1700 - 60, xa + zn * 1700 + 60, ya - 70, ya + 30, hp - 200, hp + 150, BU.SCIANA_T); BU._pud(B, xa + zn * 1700 - 8, xa + zn * 1700 + 8, ya - 74, ya - 70, hp - 160, hp + 130, BU.TURKUS)
        self.bufor('nabrzeża', B)
        for i in range(260):                                     # holowniki i barki między pirsami
            g = -1 if los.random() < .7 else 1; sek, hp = nb[g]; x = los.uniform(sek[0][0] + 800, sek[2][1] - 800); y = self._linia_nabrzeza(g, x, 6000.0) + g * los.uniform(-1500, 5200); P = np.array([[x, y, hp + los.uniform(60, 420)]])
            if min(abs(x - p['x']) - p['sz'] / 2 for p in self.M['pirsy'] if (p['ku'] > 0) == (g > 0)) > 420 and self.widac(P, 200)[0][0]: r = int(los.integers(4)); k = g * np.pi / 2 * (1 if los.random() < .5 else -1); self.wstaw(('statek-38', 'statek-62', 'statek-96', 'statek-220')[r], 0, P, [k]); self.wstaw('mw-ogon', 0, P, [k], [(.38, .62, .96, 2.2)[r]])
        for p in self.M['pirsy']:
            y0, zn, rod = p['z'] + 75000, p['ku'], p['rodzaj']; w, d = self.widac(np.array([p['x'], y0, 300.0]), p['dl'] * .6)
            if not w: continue
            h = nb[1 if p['gora'] else -1][1]; n = int(p['dl'] // PI_.ODC); a = {'przeladunek': 475.0, 'okrety': 550.0, 'dworzec': 750.0}[rod]; y = y0 + (np.arange(n) - (n - 1) / 2) * PI_.ODC; dl = n * PI_.ODC; G = np.column_stack([np.full(n, p['x']), y, np.full(n, h)]); self.wstaw('mw-pirs-' + rod, 0, G, np.zeros(n) + (0 if zn > 0 else np.pi)); self.wstaw('mw-pirs-glowka', 0, [[p['x'], y0 + zn * (dl / 2 + 185), h]], [0.0]); kon = y0 - zn * dl / 2      # nasada pirsu
            na = lambda s, t, x_: [p['x'] + s * (a + x_), kon + zn * t, h]; k_ = lambda s: 0.0 if s > 0 else np.pi
            if rod == 'dworzec':
                for s in (-1, 1):
                    t = 420.0
                    while t < dl - 300:
                        m, l = ('statek-220', 220) if los.random() < .6 else ('statek-150', 150)
                        if los.random() < .72: q = na(s, t, 140); q[2] += 34; self.wstaw(m, 0, [q], [zn * np.pi / 2 * (1 if los.random() < .6 else -1)])
                        t += l + los.uniform(90, 330)
                continue
            m1, m2 = los.random(n) < .65, los.random(n) < .34
            self.wstaw('mw-d-ciezarowki', 0, G[m1], np.zeros(m1.sum()) + np.pi * los.integers(0, 2, m1.sum())); self.wstaw('mw-d-pociag', 0, G[m2], np.zeros(m2.sum()))
            for s in (-1, 1):
                t = 330.0
                while t < dl - 260:
                    r = los.random()
                    if r < .24: self.wstaw('mw-d-stanowisko', 0, [na(s, t + 260, 0)], [k_(s)]); t += 560; continue      # wolne miejsce czeka na statek
                    if rod == 'przeladunek':
                        l = 912.0 if r < .86 else 220.0; m, bok = ('m03', 82) if l > 500 else ('statek-220', 80)
                        if t + l > dl - 60: break
                        q = na(s, t + l / 2, bok); q[2] += -6; self.wstaw(m, 0, [q], [zn * np.pi / 2 * (1 if los.random() < .7 else -1)], None, [2.0]); ile = int(los.integers(2, 5)) if l > 500 else 1; c = np.sort(los.uniform(.16, .86, ile)) * l; c = c + np.arange(ile) * 40 - ile * 20
                        for v in c: self.wstaw('mw-d-suwnica', 0, [na(s, t + v, 0)], [k_(s)])
                        for v in np.arange(90, l - 40, 170):
                            if los.random() < .84: self.wstaw('mw-kontenery', 0, [na(s, t + v, -a + 215)], [np.pi / 2])
                        t += l + los.uniform(120, 260)
                    else:
                        m, l, bok, pod = ('aquila!', 1755.0, 372, 10) if r < .44 and t + 1755 < dl - 200 else ('pancernik!', 711.0, 178, 20) if r < .70 else ('niszczyciel!', 325.0, 92, 30) if r < .90 else ('velox!', 167.0, 50, 30)
                        if t + l > dl - 40: break
                        q = na(s, t + l / 2, bok); q[2] += pod; self.wstaw(m, 0, [q], [zn * np.pi / 2 * (1 if los.random() < .75 else -1)], None, [2.0])
                        for v in np.linspace(.2, .8, max(1, round(l / 420))) * l: self.wstaw('mw-d-ramie', 0, [na(s, t + v, 0)], [k_(s)])
                        for v in los.uniform(.1, .9, max(1, round(l / 700))) * l: self.wstaw('mw-d-zuraw', 0, [na(s, t + v, -14)], [k_(s)])
                        self.wstaw('mw-d-most', 0, [na(s, t + l * .5 + 40, 0)], [k_(s)]); v = 130.0
                        while v < l - 60: r2 = los.random(); mm, dv = (('mw-d-plyty', 250) if r2 < .42 else ('mw-d-kule', 290) if r2 < .62 else ('mw-hala', 440) if r2 < .84 and v + 300 < l else ('mw-d-plyty', 330)); self.wstaw(mm, 0, [na(s, t + v, -a + 235)], [np.pi / 2 if mm != 'mw-d-kule' else k_(s)]); v += dv
                        t += l + los.uniform(140, 330)
        x = np.arange(-74700, 71500, 1200.0); P = np.column_stack([x, np.full(len(x), -71420.0), np.full(len(x), nb[-1][1] - 186)]); w, _ = self.widac(P + (0, 0, -1500), 3000)
        if w.any():
            self.wstaw('mw-grodz', 0, P[w], np.zeros(w.sum())); r = los.random((3, w.sum()))
            for i, m in enumerate(('statek-96', 'statek-62', 'velox!')): z = r[i] < .6; self.wstaw(m, 0, (P[w] + (-330 + i * 190, 40.0, -478.0))[z], np.full(z.sum(), -np.pi / 2))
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
    """Nawierzchnia alei i ulicy z UV (droga, bok): złota linia dla okrętów, ogrody z kanałem, jezdnie z autami, turkusowe pasy ruchu cywilnego."""
    m, g = T.nowy('ulica' if ulica else 'aleja'); uv = T._uv(g); u, v = uv.x, uv.y; a = g.abs(v); k_ = .33 if ulica else 1.0; pas = lambda x0, x1: g.step(x0 * k_, a) * g.step(a, x1 * k_); q = g.vec(u, v, 0.0); s1, s2 = g.szum(q, .006, 4.0), g.szum(q, .06, 3.0); s, t = T._plyty(g, u, v, 26.0, 13.0, .8); bruk = g.vec(.34, .335, .32) * ((1 + (t - .5) * .3) * (1 - s * .35))
    # ogrody: trawniki w ramach alejek co 150 m, szpalery drzew co 18 m, co 600 m okrągły skwer
    park = g.max(pas(120, 400), pas(590, 840)); wody = pas(420, 570) * (0.0 if ulica else 1.0); jez = pas(870, 1170); L = 150.0 * (k_ * .5 + .5); os = 260.0 * k_; os2 = 715.0 * k_; doOsi = g.min(g.abs(a - os), g.abs(a - os2)); fu = g.abs(g.fract(u / L) - .5) * L; r = g.sqrt((g.fract(u / 600.0) - .5) * (g.fract(u / 600.0) - .5) * 360000.0 + doOsi * doOsi); skwer = g.step(r, 74.0 * k_ + 8); pier = g.step(r, 74.0 * k_ + 8) * g.step(62.0 * k_ + 4, r) + g.step(r, 26.0 * k_ + 3)
    al = g.clamp(g.max(g.step(L * .5 - 3.4, fu), g.step(doOsi, 5.0)) * (1 - skwer) + pier); drz = g.step(.5, g.szum(g.vec(g.floor(u / 18.0), g.floor(v / 18.0), 1.0), .37, 1.0)) * g.step(g.sqrt((g.fract(u / 18.0) - .5) * (g.fract(u / 18.0) - .5) + (g.fract(v / 18.0) - .5) * (g.fract(v / 18.0) - .5)), .40) * (1 - al) * (1 - skwer); ziel = g.mix((.040, .080, .026), (.055, .100, .034), s2); ziel = g.mix(ziel, (.012, .028, .011), drz)
    k = g.mix(bruk, g.mix(ziel, (.24, .23, .20), al), park); k = g.mix(k, (.008, .035, .045), wody); lane = (a - 870 * k_) / (25.0 * k_); pr = 1 - g.step(.08, g.fract(lane)); k = g.mix(k, g.mix((.045, .047, .052), (.36, .35, .32), pr * g.step(.5, g.fract(u / 24.0))), jez)
    zl = g.step(a, 11 * k_ + 3); tu = pas(1185, 1200); pasmo = g.floor(lane); gest = g.smooth(.40, .75, g.szum(g.vec(u * .0016, pasmo * 7.0, g.step(0.0, v) * 31.0), 1.0, 2.0)); aut = jez * g.step(1 - gest * .20, g.hash(g.floor(u / 13.0), pasmo, g.step(0.0, v))) * g.step(g.abs(g.fract(lane) - .5), .11) * g.step(g.abs(g.fract(u / 13.0) - .5), .2); lat = g.pas(u, 52.0, 2.6) * g.max(g.max(pas(847, 853), pas(1175, 1181)), g.max(pas(101, 105), pas(1501, 1505)))
    em = g.vec(1.0, .60, .20) * (zl * 1.7) + g.vec(.10, .74, .86) * (tu * 1.4) + g.mix((1.0, .86, .66), (1.0, .10, .04), g.step(0.0, v)) * (aut * 1.3) + g.vec(1.0, .74, .46) * (lat * 5.0) + k * T.JASNE * ((1 - jez) * (1 - park) * (1 - wody) * .16) + k * T.ZIMNE * (jez * 1.1) + k * T.CIEPLE * ((1 - jez) * (1 - park) * (1 - wody) * .05 + park * (.05 + al * .38)); w = T.bsdf(m, g, k, g.mix(.72, .05, wody), 0.0, g.mix(.3, .7, wody), em); return T.koniec(m, w)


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
    B = Bufor(); B.rura(np.array([(-46, 0, 0), (-56, 0, 0), (-90, 0, 0), (-150, 0, 0)]) * .001, np.array([2.6, 3.2, 1.8, .2]) * .001, BU.SLAD, 6); return B


def pylon():
    """Znak toru: biała płetwa pochylona ku alei, w krawędzi turkusowa linia, na czubku lampa. Wysokość 330 m."""
    B = Bufor(); P = bryly.krzywa(np.array([(0, 0, 0), (6, 0, 110), (26, 0, 220), (72, 0, 330)]), 18); k = np.linspace(1, .22, 18); T_ = bryly.styczne(P); V = np.tile([0, 1.0, 0], (18, 1)); U = np.cross(V, T_); B.ksztalt(P * .001, U, V, np.array([(-26, 0), (-10, 9), (18, 6), (26, 0), (18, -6), (-10, -9)])[None] * k[:, None, None] * .001, BU.BIEL, (BU.BIEL, BU.BIEL)); B.rura((P + U * (27 * k)[:, None]) * .001, .0024, BU.TURKUS, 5); B.toczenie((0, 0, 0), (0, 0, 1), np.array([(44, 0), (40, 10), (0, 12)]) * .001, BU.BETON, 20); BU._pud(B, 70, 80, -5, 5, 326, 334, BU.ROBOCZA); return B


WLASNE = {'mw-pylon': pylon, 'mw-drzewa': drzewa, 'mw-latarnia': latarnia, 'mw-filar': filar, 'mw-ogon': ogon}
