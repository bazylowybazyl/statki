# SKŁADANIE RINGU W PRAWDZIWEJ SKALI. Moduły jako egzemplarze w trzech szczegółowościach według odległości od oka, dalej ciągła skorupa aż do pełnego okrążenia.
import numpy as np
import bpy
from mathutils import Matrix
import bryly as B
from bryly import PI
import klamra, brzeg, plecy, port, modele, maszyneria, emitery
from miara import *
from tworzywa import *


class Ring:
    def __init__(self, miejsce, oko, kol, bez=()):
        self.m, self.kol, self.oko, self.bez = miejsce, kol, np.asarray(oko, float), bez; self.mat = zestaw(); self.tn = tn(); self.wz = {}; self.ile = {}; self.dalekie = []

    # ── egzemplarze ──
    def wzor(self, klucz, f):
        if klucz not in self.wz: b = f(); self.wz[klucz] = B.obiekt('·'.join(map(str, klucz)), b, self.mat).data; self.ile[klucz] = [b.trojkaty(), 0]
        return self.wz[klucz]

    def postaw(self, klucz, f, s, b=0.0, z=0.0, baza=None):
        me = self.wzor(klucz, f); self.ile[klucz][1] += 1; o = bpy.data.objects.new(me.name, me); o.matrix_world = Matrix(self.m.macierz(s, b, z, baza).tolist()); self.kol.objects.link(o); return o

    def z_gry(self, nazwa, s, b, z, baza, skala=1.0):
        me = modele.czesc(nazwa, self.tn); o = bpy.data.objects.new(nazwa, me); M = self.m.macierz(s, b, z, np.asarray(baza, float) * skala); o.matrix_world = Matrix(M.tolist()); self.kol.objects.link(o); return o

    def det(self, s, progi): d = float(np.linalg.norm(self.m(s, 0, float(np.clip(self.oko[2] + self.m.p0[2], -152, 0))) - self.oko)); return 2 if d < progi[0] else 1 if d < progi[1] else 0

    # ── wieża z gry na obu końcach kolumny ──
    def kolumna(self, s, det):
        self.postaw(('trzon', det), lambda: brzeg.trzon(det), s)
        k = 1.55; G = np.array([[-1.0, 0, 0], [0, 0, -1.0], [0, -1.0, 0]]).T; D = np.array([[1.0, 0, 0], [0, 0, -1.0], [0, 1.0, 0]]).T
        if det == 0:
            for y in (brzeg.KORONA, brzeg.STOPA): self.postaw(('czapka', 0), lambda: _czapka(), s, y, brzeg.OS_WIEZY)
            return
        for i, (baza, y) in enumerate(((G, brzeg.KORONA), (D, brzeg.STOPA))):
            zn = 1 if i == 0 else -1                                                              # zero modelu: podłoga korony z −0,61; oś w górę modelu → −b (góra) albo +b (dół)
            q = lambda z: y + (-(z + .61) * k if i == 0 else (z + .61) * k)
            self._baszta(s, q(0), baza * k); los = np.random.default_rng(int(abs(s) * 10) + i); a, e = los.uniform(-60, 60), los.uniform(2, 26)
            Rz = lambda t: np.array([[np.cos(t), -np.sin(t), 0], [np.sin(t), np.cos(t), 0], [0, 0, 1]]); Rx = lambda t: np.array([[1, 0, 0], [0, np.cos(t), -np.sin(t)], [0, np.sin(t), np.cos(t)]]); g = PI / 180
            self.z_gry('kula-wielka', s, q(-.33), brzeg.OS_WIEZY, baza @ Rz(-a * g) @ Rx(e * g), k); self.z_gry('jarzmo-wielkie', s, q(-.33), brzeg.OS_WIEZY, baza @ Rz(-a * g), k)
            for kat in (100, -100): d = .655 * k; x, w = d * np.sin(kat * g), d * np.cos(kat * g); self.z_gry('dzialko', s + baza[0, 0] * x + 0.0, q(-.554), brzeg.OS_WIEZY - w, baza @ Rz(-kat * g), k)

    def _baszta(self, s, b, baza):
        if 'polowa' not in modele._gotowe:                                                        # górna połowa baszty „róg” (do płaszczyzny odbicia −2371 m), bez wspornika do muru
            q, P, N, C, I, M = modele.surowe('baszta-rog'); ok = (P[I][:, :, 2] > -2372).all(1) & (np.hypot(P[I][:, :, 0], P[I][:, :, 1]) < 790).all(1); modele._gotowe['polowa'] = modele.siatka('polowa baszty', P * .001, N, C, I[ok], M[ok] * 0, [self.tn])
        o = bpy.data.objects.new('baszta', modele._gotowe['polowa']); o.matrix_world = Matrix(self.m.macierz(s, b, brzeg.OS_WIEZY, baza).tolist()); self.kol.objects.link(o)

    # ── całość ──
    def zloz(self, zasieg=700.0, progi=(70.0, 260.0), klamry_det=None, port_szczegol=400.0):
        z0 = self.m.s0; i0, i1 = int(np.floor((z0 - zasieg - KLAMRA_S0) / ZEBRO)), int(np.ceil((z0 + zasieg - KLAMRA_S0) / ZEBRO)); d2 = progi
        for i in range(i0, i1):
            s, sr = KLAMRA_S0 + i * ZEBRO, KLAMRA_S0 + (i + .5) * ZEBRO; n = i % 20; d = self.det(sr, d2); dz = self.det(s, d2)
            self.postaw(('koryto', d), lambda: plecy.koryto(d), sr); self.postaw(('sklepienie', d), lambda: plecy.sklepienie(d), sr)
            for l in 'ABCD':
                if 'pola' in self.bez: break
                r = plecy.UKLAD[l][n]; w = 'L' if n == 0 else 'P' if n == 19 else ''; self.postaw(('pole', r, l, w, d), lambda: plecy.pole(r, l, d, w), sr)
            kol = 2075 < s < 2445 and n != 0
            if n: self.postaw(('zebro', dz, kol), lambda: plecy.zebro(dz, kol), s)
            elif 2075 < s < 2445:                                                                     # klamra pod odnogą: oba pasy wypuszczają własne rogi
                for zn in (-1, 1): self.postaw(('wrota', dz), lambda: plecy.wrota(dz), s + zn * 5.4, 0, TOR_Z)
            br = abs(sr - S_BRAMY) < 1
            wz = maszyneria.GEN_X if n == 0 else ZEBRO - maszyneria.GEN_X if n == 19 else None; self.postaw(('brzeg', d, br, wz), lambda: brzeg.zbuduj(d, br, wz), s)
            o = maszyneria.odmiana(n); lus = n == 19; self.postaw(('maszyny', o, d, lus), lambda: maszyneria.zbuduj(o, d, lus), s)
            self.kolumna(s, dz)
        self.kolumna(KLAMRA_S0 + i1 * ZEBRO, 0)
        ile = ILE_KLAMER // 2; sk = klamry(z0, ile)[:-1] if klamry_det != 'brak' else []
        for s in sk:
            d = self.det(s, (240.0, 900.0)); o = self.postaw(('klamra', d), lambda: klamra.zbuduj(d), s)
            if abs(s - z0) > 1500: self.dalekie.append(o)
            if d: self.postaw(('głowice', d), lambda: emitery.na_klamrze(d), s)
        self.skorupa(KLAMRA_S0 + i1 * ZEBRO, KLAMRA_S0 + i0 * ZEBRO + OBWOD, 900); self.port(port_szczegol)
        if i0 * ZEBRO + KLAMRA_S0 < S_BRAMY < i1 * ZEBRO + KLAMRA_S0: 
            self.postaw(('wachlarz', 1), lambda: brzeg.wachlarz(1), S_BRAMY); Q = np.array([[0, 0, -1.0], [0, 1.0, 0], [1.0, 0, 0]])
            for z in (-139.0, -121.0, -103.0): self.postaw(('podpora', 2), lambda: plecy.podpora(2), S_BRAMY, 0, z, Q)

    def dodaj(self, nazwa, buf, kat=32.0):
        """Bufor w osiach ringu (s, b, z) → siatka zgięta dokładnie po obręczy."""
        o = B.obiekt(nazwa, buf.przesun(self.m.p), self.mat, kat); self.kol.objects.link(o); return o

    def skorupa(self, s0, s1, n):
        """Daleka część ringu: te same krawędzie brył jednym przekrojem."""
        if s1 - s0 < 1: return
        b = B.Bufor(); X = np.linspace(s0, s1, n); p = [(-6.35, -144.6), (-8.0, -148.8), (-9.0, -149.6), (-8.6, -151.0), (-7.4, -152.4), (-5.4, -152.2), (-5.3, -150.6), (.4, -150.6), (.5, -152.2), (2.4, -151.6), (4.7, -148.6), (4.9, -144.0), (4.05, -141.0), (4.05, -106.0), (4.6, -105), (4.6, -102), (4.05, -101), (4.05, -49), (4.6, -48), (4.6, -45), (4.05, -44), (4.05, -21), (5.8, -10.0), (10.4, -5.1)]
        m = [PORC_C, PORC, PORC, PORC, PORC, CICHA, GALERIA, PORC, PORC, PORC, PORC, STAL, GRANAT, RURA, RURA, RURA, GRANAT, RURA, RURA, RURA, GRANAT, GRANAT, GRANAT]; b.siec(np.array([[(x, *q) for q in p] for x in X]), m); self.dalekie.append(self.dodaj('skorupa', b))

    def port(self, szczegol):
        E = np.eye(3); g = max(szczegol, 100.0); self.dodaj('port', port.kadlub(np.arange(-g, g + 1, g / 60) + self.m.s0)); self.dalekie.append(self.dodaj('port daleki', port.kadlub(np.linspace(g, OBWOD - g, 1400) + self.m.s0))); n = int(szczegol / KROK); k0 = int(self.m.s0 / KROK)
        if szczegol < 20: return
        for k in range(k0 - n, k0 + n):
            s = (k + .5) * KROK
            for q in (-.25, .25): self.z_gry('pas-szeroki', s + q * KROK, 11.8, 0, E)
            self.z_gry('rama', s, 11.8, 0, E)
            if k % 8 == 0:
                self.z_gry('baszta-rog', s, 11.93, 0, E); self.z_gry('kula-wielka', s, 11.93, -.33, E); self.z_gry('kula-wielka', s, 11.93, -4.412, np.diag([-1.0, 1, -1]))
            if k % 4 == 2: self.z_gry('hala', s, 0, 0, E)

    def miasto(self, katalog, wyspy=False):
        """Miasto przy starcie do kadru z daleka: prawdziwe budowle kanału z gry i siedem wysp tarasu."""
        for n, P, N, C, I in port.budowle(katalog): self.kol.objects.link(bpy.data.objects.new('port ' + n, modele.siatka('port ' + n, self.m.p(P), N, C, I, np.zeros(len(I), int), [self.tn])))
        if not wyspy: return                                                                          # z 500 km ich nierówny brzeg wygląda jak strzępy; włącza je kadr z wyspy=True
        o = B.obiekt('wyspy', port.wyspy().przesun(self.m.p), [miasto_z_daleka(), self.mat[PORC], self.mat[CIEPLA], self.mat[GRANAT]]); self.kol.objects.link(o)

    def raport(self): return {' '.join(map(str, k)): v for k, v in sorted(self.ile.items(), key=lambda q: -q[1][0] * q[1][1])}


def _czapka(): b = B.Bufor(); b.toczenie((0, 0, 0), (0, 1, 0), [(0, -1.0), (.6, -.72), (.75, 0), (.6, .72), (0, 1.0)], PORC_G, 12); return b
