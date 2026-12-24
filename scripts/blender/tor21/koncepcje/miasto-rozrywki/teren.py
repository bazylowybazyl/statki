# MIASTO ROZRYWKI · grunt, laguna, półki Zapadliska i wzgórza jako jedna siatka z mapą odległości od brzegu (palma: palma.py); zasięg, pod którym
# znika dawne miasto; wycięcia w bazie.
import math
import numpy as np
import baza
import materialy as M
import przyroda as P
import trasa
import mapy
import uklad as U

S0 = trasa.KM_KORONY * 1000


def poklad(x, g): return np.minimum(P.poklad(P.zgiecie(S0 + x), np.maximum(g, 0)), 9000.0)
def h(x, g):
    """Grunt pod rzeczą ustawianą w planie (najbliższa komórka rastra 12 m)."""
    x, g = np.broadcast_arrays(np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(g, float))); return mapy.czytaj('H', x, g, False).astype(float)
def lad(x, g): return mapy.czytaj('L', x, g).astype(float)
def piasek(x, g): return mapy.czytaj('S', x, g).astype(float)


class Zasieg:
    """Gdzie nasz grunt leży nad płytą tarasu: tam dawna zabudowa znika, całymi budynkami."""
    def __init__(self):
        m = mapy.mapy(); x, g = np.arange(mapy.X0, mapy.X1, mapy.KR), np.arange(mapy.G0, mapy.G1, mapy.KR); f = P.zgiecie(S0 + x); w = np.zeros(m['H'].shape, bool)
        for a in range(0, len(g), 100): s = slice(a, a + 100); w[s] = m['ob'][s] & (m['H'][s] > np.minimum(P.poklad(np.broadcast_to(f, (len(g[s]), len(x))), np.maximum(g[s], 0)[:, None]), 9000) + 1)
        X, G = np.meshgrid(x, g); bl = (X > 6400) & (X < 13400) & (G < 3500); z = np.zeros(w.shape, bool); z[bl] = U.zapad(X[bl], G[bl]) > -60; self.m = w | z | U.w_leju(X, G, 30)

    def jest(self, x, g):
        i, j = np.rint((x - mapy.X0) / mapy.KR).astype(int), np.rint((g - mapy.G0) / mapy.KR).astype(int); ok = (i >= 0) & (j >= 0) & (i < self.m.shape[1]) & (j < self.m.shape[0]); return ok & self.m[np.clip(j, 0, self.m.shape[0] - 1), np.clip(i, 0, self.m.shape[1] - 1)]

    def maska(self, s, t):
        """Dla `przyroda.usun_zabudowe`: (x miejsca, rozwinięcie tarasu) → czy zabudowa znika."""
        g, _ = P.przekroj(P.zgiecie(S0 + s), np.clip(t, 0, P.SZER_TARASU)); uj = (np.abs(s - U.ZAPAD['x']) < U.ZAPAD['a'] - 5) & (t <= 0); return np.where(t > P.SZER_TARASU, False, np.where(t <= 0, uj, self.jest(s, g)))


def wytnij():
    """Zapadlisko w kadłubie i nabrzeżu oraz pasaż z torowiskiem przy krawędzi tarasu na odcinkach, gdzie morze dochodzi do kanału."""
    z = U.ZAPAD; dol, gora = -2612.0, 1500.0; baza.wytnij(z['x'] - z['a'] + 8, z['x'] + z['a'] - 8, -2165, -1060, dol, gora, 'ujście Zapadliska'); n = 9; e = np.linspace(-.985, .985, n + 1)
    for a, b in zip(e, e[1:]): w = min(abs(a), abs(b)) if a * b > 0 else 0.0; g = z['g'] + z['b'] * math.sqrt(1 - w * w) + 40; baza.wytnij(z['x'] + a * z['a'], z['x'] + b * z['a'], -2160 - g, -2160, dol, gora, 'Zapadlisko')
    baza.wytnij(*U.X_GROBLI, -2163, -2160 - U.G_GROBLI, -470, 900, 'pasaż ustępuje lagunie')


def _noc(g):
    """Przełącznik nocy (0 / 1): laguna świeci od dna wzdłuż brzegów i w basenach palmy. Ustawia go zdjecia.py."""
    from wezly import W
    n = g.wezel('ShaderNodeValue'); n.name = 'Noc'; n.outputs[0].default_value = 0.0; return W(g, n.outputs[0], 'f')


def material():
    m, g = M.material('PN · grunt i woda')
    if g is None: return m
    a, b = g.atrybut('m1'), g.atrybut('m2'); lad_, pias, bas = a.x, a.y, a.z; hz, zap, rodz = b.x, b.y, b.z; p = g.swiat(); nz = g.normalna().z; oko = P._odleglosc_oka(g); blisko = 1 - g.smooth(2500, 6500, oko); hp = p.z - P.POZIOM
    n1, n2, n3 = g.szum(p, 1 / 640, 4, .6), g.szum(p, 1 / 110, 4, .6), g.szum(p, 1 / 13, 3, .6)
    # Woda: białe koralowe dno, więc turkus sięga daleko; w głębi szafir z ławicami raf. Baseny palmy są płytkie i najjaśniejsze.
    d = g.max(lad_ * -1.0, 0); dd = d * (.62 + n1 * .7) + (n2 - .5) * 30; dd = g.mix(dd, g.min(dd, 34) + 8 * n1, bas)
    woda = g.mix((.50, .74, .60), (.105, .58, .53), g.smooth(2, 34, dd)); woda = g.mix(woda, (.020, .33, .395), g.smooth(40, 210, dd)); woda = g.mix(woda, (.008, .150, .270), g.smooth(180, 620, dd)); woda = g.mix(woda, (.005, .078, .180), g.smooth(700, 1900, dd))
    rafa = g.smooth(.53, .66, g.szum(p + (70., 20., 0.), 1 / 420, 4, .62)) * g.smooth(90, 260, dd) * (1 - bas); woda = g.mix(woda, (.035, .40, .43), rafa * .42); ciemna = g.smooth(.56, .68, n2) * g.smooth(14, 60, dd) * (1 - g.smooth(300, 700, dd)); woda = g.mix(woda, (.016, .150, .170), ciemna * .42)
    woda = woda * (.92 + n2 * .18); pian = (1 - g.smooth(1.5, 7.5, d + (n3 - .5) * 10)) * .85; woda = g.mix(woda, (.80, .84, .82), pian)
    # Plaża: mokry pas, jasny piasek, rzędy parasoli i leżaków; za nią promenada, dalej ogrody z alejkami i place.
    piach = g.mix((.80, .69, .50), (.70, .575, .39), n2) * (.93 + n3 * .14); piach = g.mix((.47, .375, .25), piach, g.smooth(2, 13, lad_))
    kx, ky = p.x * .82 + p.y * .57, p.y * .82 - p.x * .57; par = g.pas(kx, 13.0, 5.2) * g.pas(ky, 13.0, 5.2) * g.step(20.0, lad_) * g.step(lad_, pias - 12) * g.step(.42, g.hash(g.floor(kx / 13.0 + .5), g.floor(ky / 13.0 + .5)))
    los = g.hash(g.floor(kx / 52.0), g.floor(ky / 78.0), 3.0); piach = g.mix(piach, g.mix(g.mix((.82, .13, .08), (.90, .85, .76), g.step(.33, los)), (.05, .40, .50), g.step(.7, los)), par * blisko * g.smooth(800, 1200, oko))
    trawa = g.mix((.050, .105, .022), (.105, .175, .042), n2) * (.72 + n3 * .55); trawa = g.mix(trawa, (.026, .062, .016), g.smooth(.50, .62, n3 * .5 + n2 * .5))
    sc = g.min(g.abs(g.szum(p, 1 / 260, 2, .5) - .5), g.abs(g.szum(p + (90., 40., 0.), 1 / 340, 2, .5) - .48)); alej = (1 - g.smooth(.003, .007, sc)) * .5; bruk = g.mix((.60, .55, .455), (.49, .44, .36), g.pas(p.x, 24.0, 2.0) + g.pas(p.y, 24.0, 2.0)) * (.9 + n3 * .2); ogrod = g.mix(trawa, bruk, g.max(alej, g.step(.5, rodz)))
    prom = g.step(pias, lad_) * g.step(lad_, pias + 24); wezw = g.mix(ogrod, bruk, prom); kol = g.mix(piach, wezw, g.step(pias, lad_))
    # Wzgórza: dżungla, na stromym jasna skała.
    skala = g.mix((.150, .148, .118), (.300, .285, .240), g.szum(g.vec(p.x * .5, p.y * .5, p.z * 2.4), 1 / 60, 6, .68)) * (.75 + n3 * .5); skala = g.mix(skala, (.050, .085, .028), g.smooth(.50, .60, n2) * .75); dz = g.mix((.022, .056, .014), (.060, .115, .028), n2 * .6 + n3 * .4); gor = g.mix(dz, skala, g.smooth(.50, .66, 1 - nz + (n2 - .5) * .24)); kol = g.mix(kol, gor, g.smooth(14, 60, hz)); kol = g.mix(kol, woda, g.step(lad_, 0.0))
    # Zapadlisko: trzy półki. Górna: jasny bruk i ogrody; środkowa: ochra i place; dolna: mokry beton; dno: czarna woda z odbiciem neonów.
    p1, p2, p3 = g.step(-900.0, hp), g.step(-1400.0, hp) * g.step(hp, -900.0), g.step(-2000.0, hp) * g.step(hp, -1400.0); dno = g.step(hp, -2000.0); siat = g.max(g.pas(p.x + n1 * 60, 88.0, 9.0), g.pas(p.y + n1 * 60, 74.0, 8.0))
    z1 = g.mix(g.mix((.50, .44, .34), (.39, .335, .25), siat), trawa * 1.1, g.smooth(.50, .56, g.szum(p, 1 / 150, 3, .55))); z2 = g.mix((.235, .165, .105), (.115, .085, .064), siat) * (.7 + n2 * .7); z3 = g.mix((.105, .088, .080), (.045, .043, .046), g.smooth(.40, .60, n2)) * (.8 + n3 * .4); cz = (.010, .022, .030)
    zk = z1 * p1 + z2 * p2 + z3 * p3 + g.vec(*cz) * dno; kol = g.mix(kol, zk, zap)
    # Światła: linia brzegu, siatka lamp na placach, uliczki półek w trzech barwach, plamy neonu w mokrym bruku.
    linia = g.rowne(lad_, pias + 7.0, 4.5) * (1 - zap) * g.step(hz, 40.0) * g.step(0.0, lad_); lampy = g.pas(p.x, 21.0, 3.0) * g.pas(p.y, 21.0, 3.0); ul = g.hash(g.floor(p.x / 230.0), g.floor(p.y / 230.0), 1.0); neon = g.mix(g.mix((1.0, .055, .36), (1.0, .30, .05), g.step(.46, ul)), (.10, .55, .75), g.step(.88, ul)); dysk = g.pas(p.x, 34.0, 5.0) * g.pas(p.y, 34.0, 5.0)
    em = g.vec(1.0, .58, .23) * (linia * g.mix(.30, 1.2, g.smooth(500, 1800, oko)) + lampy * prom * g.step(0.0, lad_) * (1 - zap) * g.mix(.12, .9, g.smooth(500, 1800, oko))) + g.vec(1.0, .62, .27) * (dysk * siat * p1 * 1.3 + siat * p1 * .05) * zap + g.vec(1.0, .42, .12) * (dysk * siat * p2 * 1.6 + siat * p2 * .10) * zap + neon * ((dysk * 1.7 + siat * .16) * p3 * zap)
    # Nocą plaże i bulwary stoją w ciepłych kręgach lamp, ogrody w rzadszych i słabszych.
    kr = lambda o: g.pow(g.max(1 - g.sqrt(g.pow((g.fract(p.x / o + .5) - .5) * o, 2.0) + g.pow((g.fract(p.y / o + .5) - .5) * o, 2.0)) / (o * .62), 0.0), 2.0); brz = g.step(lad_, pias + 24)
    em = em + kol * g.vec(1.0, .68, .38) * (_noc(g) * g.step(0.0, lad_) * (1 - zap) * g.step(hz, 40.0) * (kr(44.0) * brz * 1.15 + kr(82.0) * (1 - brz) * .55 + brz * .05))
    em = em * (1 - g.step(lad_, 0.0) * (1 - zap)) + woda * (g.step(lad_, 0.0) * (1 - zap) * (.05 + bas * .06)) + woda * (_noc(g) * g.step(lad_, 0.0) * (1 - zap) * (.10 + (1 - g.smooth(20, 420, dd)) * .55 + bas * .35))
    mokre = g.max(g.step(lad_, 0.0) * (1 - zap), dno * zap); mz = zap * p3 * g.smooth(.40, .60, n2); fala = (g.szum(p, 1 / 17, 3, .55) * .8 * (1 - g.smooth(1500, 7000, oko)) + g.szum(p, 1 / 70, 2, .5) * 1.0) * mokre
    M.zakoncz(m, g, kol, em, g.mix(g.mix(.86, .22, mz), g.mix(.10, .22, g.smooth(3000, 15000, oko)), mokre * (1 - pian)), 0.0, g.mix(g.mix(.2, .5, mz), g.mix(.34, .60, dno * zap), mokre))
    g.wloz(next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Normal'], P._bump(g, fala + (n3 * 1.2) * (1 - mokre) * blisko, .5)); m.cycles.emission_sampling = 'NONE'; return m


def plac(x, g):
    """1 — bruk placów: korona zapory, nabrzeże mariny, wyspa Manty, półwysep Wachlarza, grobla przy kanale."""
    z = -U.zapad(x, g); r = (z > -5) & (z < U.ZAPORA + 5); m = U.MARINA; r |= (x > m['x'][0] - 300) & (x < m['x'][1] + 200) & (g < 700); r |= U.pudlo(x, g, (3350, 560), 770, 210, 0, 160) > 0; r |= np.hypot(x - U.WACHLARZ[0], g - U.WACHLARZ[1]) < 330; r |= (np.hypot(x - U.MEDUZA[0], g - U.MEDUZA[1]) < 250) | (np.hypot(x - U.WIR[0], g - U.WIR[1]) < 330); r |= np.hypot(x - U.PERLA[0], g - U.PERLA[1]) < 250
    import park
    w = U.park_lad(x, g) > 0
    if w.any(): r = r | False; r[w] |= park.zajete(x[w], g[w], 6)
    return (r | (g < U.brzeg_kanalu(x) + 2) & (x < 10000)).astype(np.float32)


def postaw(krok=14.0, daleko=24.0):
    import bpy
    from siatki import kol
    G0 = -979.0
    for nazwa, x, g in (('laguna', np.arange(U.X_POCZ - 200, 21000.1, krok), np.concatenate([[G0, -620.], np.arange(-600, 11301, krok)])), ('wybrzeże', np.concatenate([[21000 - 8.], np.arange(21000 + daleko, U.X_KONC + 1300, daleko)]), np.arange(0, 11301, daleko))):
        X, G = np.meshgrid(x, g); H = np.empty(X.shape, np.float32); A = np.empty((*X.shape, 3), np.float32); B = np.empty((*X.shape, 3), np.float32); O = np.empty(X.shape, bool)
        for a in range(0, len(g), 80):
            s = slice(a, a + 80); q, r = X[s], G[s]; H[s] = U.wysokosc_gruntu(q, r); z = U.zapad(q, r); L = U.lad(q, r); hz = mapy.czytaj('W', q, r) * (L > 120)
            A[s] = np.stack([np.clip(L, -3000, 3000), U.piasek(q, r), 0 * L], -1); B[s] = np.stack([hz, z > 0, plac(q, r)], -1); O[s] = U.obszar(q, r) & ((H[s] > poklad(q, r) - 25) | (z > 0))
        ny, nx = X.shape; i = np.arange(ny * nx, dtype=np.int64).reshape(ny, nx); o = O[:-1, :-1] | O[1:, :-1] | O[:-1, 1:] | O[1:, 1:]; o &= (G[:-1, :-1] >= -1) | (O[:-1, :-1] & O[:-1, 1:] & O[1:, 1:] & O[1:, :-1])
        q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1)[o]; F = np.concatenate([q[:, [0, 2, 1]], q[:, [0, 3, 2]]]); uz, F = np.unique(F, return_inverse=True); F = F.reshape(-1, 3)
        Vs = P.na_scene(X.ravel()[uz], G.ravel()[uz], H.ravel()[uz]); me = baza.siatka('PN grunt ' + nazwa, Vs, F.ravel(), [('m1', 'FLOAT_VECTOR', A.reshape(-1, 3)[uz]), ('m2', 'FLOAT_VECTOR', B.reshape(-1, 3)[uz])], material(), plaskie=False); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(38)); kol().objects.link(bpy.data.objects.new('PN grunt ' + nazwa, me)); print(f'  grunt {nazwa}: {len(F) / 1e6:.2f} mln trójkątów', flush=True)
