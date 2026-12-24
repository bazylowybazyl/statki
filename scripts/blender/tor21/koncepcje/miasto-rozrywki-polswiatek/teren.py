# MIASTO ROZRYWKI · grunt, morze, Zapadlisko i wzgórza jako jedna siatka z mapą odległości od brzegu; do tego zasięg, pod którym znika dawne miasto.
import math
import numpy as np
import baza
import materialy as M
import przyroda as P
import trasa
import uklad as U

S0 = trasa.KM_KORONY * 1000


def poklad(x, g): return np.minimum(P.poklad(P.zgiecie(S0 + x), np.maximum(g, 0)), 9000.0)


# ── Zasięg na rastrze 20 m: gdzie nasz grunt leży nad płytą ──
class Zasieg:
    KR = 20.0
    def __init__(self):
        x = np.arange(U.X_POCZ - 200, U.X_KONC + 200, self.KR); g = np.arange(-20, 11600, self.KR); X, G = np.meshgrid(x, g); m = np.zeros(X.shape, bool)
        for a in range(0, len(g), 60):
            s = slice(a, a + 60); q = U.obszar(X[s], G[s]); m[s] = q & (U.wysokosc(X[s], G[s]) > poklad(X[s], G[s]) + 1)
        z = (U.zapad(X, G) > -60); self.m, self.x0, self.g0 = m | (z & (X > 6000)), x[0], g[0]

    def jest(self, x, g):
        i, j = np.rint((x - self.x0) / self.KR).astype(int), np.rint((g - self.g0) / self.KR).astype(int); ok = (i >= 0) & (j >= 0) & (i < self.m.shape[1]) & (j < self.m.shape[0])
        return ok & self.m[np.clip(j, 0, self.m.shape[0] - 1), np.clip(i, 0, self.m.shape[1] - 1)]

    def maska(self, s, t):
        """Dla `przyroda.usun_zabudowe`: (x miejsca, rozwinięcie tarasu) → czy zabudowa znika."""
        g, _ = P.przekroj(P.zgiecie(S0 + s), np.clip(t, 0, P.SZER_TARASU)); ujscie = (np.abs(s - U.ZAPAD['x']) < U.ZAPAD['a'] - 5) & (t <= 0)
        return np.where(t > P.SZER_TARASU, False, np.where(t <= 0, ujscie, self.jest(s, g)))


def wytnij_zapadlisko():
    """Zapadlisko w kadłubie, nabrzeżu i nawierzchni: pudła w środku obrysu, brzegi przykrywa grunt z zapasem."""
    z = U.ZAPAD; y1 = -1060.0; dol, gora = -2612.0, 1500.0
    baza.wytnij(z['x'] - z['a'] + 8, z['x'] + z['a'] - 8, -2165, y1, dol, gora, 'ujście Zapadliska'); n = 9; e = np.linspace(-.985, .985, n + 1)
    for a, b in zip(e, e[1:]):
        w = min(abs(a), abs(b)) if a * b > 0 else 0.0; g = z['g'] + z['b'] * math.sqrt(1 - w * w) + 40; baza.wytnij(z['x'] + a * z['a'], z['x'] + b * z['a'], -2160 - g, -2160, dol, gora, 'Zapadlisko')


def _siatka(x, g):
    X, G = np.meshgrid(x, g); return X, G


def material():
    from wezly import W
    m, g = M.material('MR · grunt i woda')
    if g is None: return m
    a, b = g.atrybut('m1'), g.atrybut('m2'); lad, pias, st = a.x, a.y, a.z; hz, zap, rodz = b.x, b.y, b.z; p = g.swiat(); nz = g.normalna().z; oko = P._odleglosc_oka(g)
    blisko = 1 - g.smooth(2500, 6500, oko)
    n1, n2, n3 = g.szum(p, 1 / 640, 4, .6), g.szum(p, 1 / 110, 4, .6), g.szum(p, 1 / 13, 3, .6)
    # Woda: sztuczna laguna o białym dnie, więc turkus sięga daleko; w głębi granat z jaśniejszymi ławicami.
    d = g.max(lad * -1.0, 0); dd = d * (.72 + n1 * .5) + (n2 - .5) * 26
    woda = g.mix(g.mix((.36, .66, .58), (.075, .47, .46), g.smooth(4, 60, dd)), (.014, .215, .285), g.smooth(80, 360, dd)); woda = g.mix(woda, (.006, .085, .150), g.smooth(300, 1050, dd))
    woda = woda * (.90 + n2 * .22) + (1.0, 1.0, 1.0) * g.smooth(.60, .74, g.szum(p, 1 / 34, 4, .7)) * .018
    pian = (1 - g.smooth(1.5, 7.0, d + (n3 - .5) * 9)) * .75; woda = g.mix(woda, (.78, .82, .80), pian)
    # Plaża z rzędami parasoli, za nią promenada z linią światła, dalej ogrody z alejkami.
    piach = g.mix((.70, .585, .405), (.60, .49, .335), n2) * (.93 + n3 * .14); piach = g.mix((.43, .345, .235), piach, g.smooth(2, 12, lad))
    kx, ky = p.x * .82 + p.y * .57, p.y * .82 - p.x * .57; par = g.pas(kx, 15.0, 6.0) * g.pas(ky, 15.0, 6.0) * g.step(20.0, lad) * g.step(lad, pias - 14) * g.step(.45, g.hash(g.floor(kx / 15.0 + .5), g.floor(ky / 15.0 + .5)))
    los = g.hash(g.floor(kx / 45.0), g.floor(ky / 60.0), 3.0); piach = g.mix(piach, g.mix(g.mix((.80, .10, .07), (.86, .80, .70), g.step(.33, los)), (.05, .38, .48), g.step(.7, los)), par * blisko)
    trawa = g.mix((.045, .085, .020), (.090, .145, .036), n2) * (.72 + n3 * .55); trawa = g.mix(trawa, (.030, .060, .018), g.smooth(.52, .64, n3 * .5 + n2 * .5))
    sc = g.min(g.abs(g.szum(p, 1 / 260, 2, .5) - .5), g.abs(g.szum(p + (90., 40., 0.), 1 / 340, 2, .5) - .48)); alej = (1 - g.smooth(.003, .007, sc)) * .42; bruk = g.mix((.50, .45, .365), (.40, .355, .285), g.pas(p.x, 24.0, 2.0) + g.pas(p.y, 24.0, 2.0)) * (.9 + n3 * .2)
    ogrod = g.mix(trawa, bruk, g.max(alej, g.step(.5, rodz)))
    prom = g.step(pias, lad) * g.step(lad, pias + 26); wezw = g.mix(ogrod, bruk, prom)
    kol = g.mix(piach, wezw, g.step(pias, lad))
    # Wzgórza: dżungla, na stromym skała.
    skala = g.mix((.115, .110, .100), (.235, .220, .195), g.szum(g.vec(p.x * .4, p.y * .4, p.z * 1.6), 1 / 70, 5, .65)); dz = g.mix((.018, .042, .012), (.050, .090, .024), n2 * .6 + n3 * .4)
    gor = g.mix(dz, skala, g.smooth(.42, .60, 1 - nz + (n2 - .5) * .22)); kol = g.mix(kol, gor, g.smooth(14, 60, hz)); kol = g.mix(kol, woda, g.step(lad, 0.0))
    # Zapadlisko: ściany stopni to mieszkania wykute w betonie, półki brudnieją ku dołowi, dno zalane czarną wodą z przelewów.
    f = g.fract(st); nr = g.floor(st); dol = g.smooth(1.5, 7.5, nr); szyba, okna = M._biura(g, p, g.normalna(), M.obraz('biura', baza.WSPOLNE / 'biura.png'), .1); pion = g.step(nz, .62)
    beton = g.mix(g.mix((.42, .37, .29), (.205, .140, .098), dol), (.060, .036, .026), g.smooth(.45, .75, g.szum(g.vec(p.x, p.y, p.z * .18), 1 / 30, 5, .7)) * (.25 + dol * .55)); polka = g.mix(g.mix((.40, .35, .27), (.165, .125, .096), dol), (.075, .064, .056), g.smooth(.45, .62, n2) * dol) * (.75 + n3 * .5)
    zk = g.mix(polka, beton, pion); dno = g.step(10.98, st); zk = g.mix(zk, (.052, .088, .094) * (.45 + n2 * 1.1), dno); kol = g.mix(kol, zk, zap)
    # Światła: linia brzegu, krawędzie stopni (złoto u góry, neon niżej), punkty lamp na promenadach.
    linia = g.rowne(lad, pias + 8.0, 4.5) * (1 - zap) * g.step(hz, 40.0); los2 = g.hash(nr, g.floor((p.x + p.y * .7) / 210.0), 1.0)
    neon = g.mix(g.mix((1.0, .05, .40), (1.0, .28, .04), g.step(.40, los2)), (.05, .60, .85), g.step(.86, los2)); kraw = g.step(.105, f) * g.step(f, .175) * zap * (1 - dno); zf = g.fract(((p.z - P.POZIOM) * -1.0 + U.H_WODY + 12) / ((U.H_WODY + 12 - U.H_DNA) / U.ZAPAD['stopni'])); luna = g.pow(zf, 1.8) * pion * zap * (1 - dno) * (.35 + g.smooth(.35, .65, n2) * .9)
    em = g.vec(1.0, .58, .23) * (linia * 1.25 + g.pas(p.x, 21.0, 3.0) * g.pas(p.y, 21.0, 3.0) * prom * (1 - g.step(lad, 0.0)) * .9) + g.mix((1.0, .60, .24), neon * g.step(.30, g.hash(nr, g.floor((p.x + p.y * .7) / 70.0), 5.0)), g.step(2.5, nr)) * kraw * 1.25 + g.mix((.85, .42, .14), neon, g.step(2.5, nr)) * luna * .20 + neon * (1 - g.step(.42, f)) * g.step(.10, f) * zap * (1 - dno) * g.step(3.5, nr) * .035
    em = em * (1 - g.step(lad, 0.0) * (1 - zap)) + okna * pion * zap * (1 - dno) * g.mix(1.0, .55, dol)
    mokre = g.max(g.step(lad, 0.0) * (1 - zap), dno); fala = (g.szum(p, 1 / 17, 3, .55) * .9 * (1 - g.smooth(1500, 7000, oko)) + g.szum(p, 1 / 70, 2, .5) * 1.2) * mokre
    M.zakoncz(m, g, kol, em, g.mix(.86, g.mix(.13, .24, g.smooth(3000, 15000, oko)), mokre * (1 - pian)), 0.0, g.mix(.2, .42, mokre))
    g.wloz(next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Normal'], P._bump(g, fala + (n3 * 1.2) * (1 - mokre) * blisko, .5)); m.cycles.emission_sampling = 'NONE'
    return m


def postaw(zas, krok=14.0, daleko=22.0):
    """Siatka gruntu: laguna gęściej, wybrzeże za nią rzadziej. Trójkąty poza zasięgiem i pod pokładem łuku odpadają."""
    import bpy
    from siatki import kol
    G0 = -979.0
    for nazwa, x, g in (('laguna', np.arange(U.X_POCZ, U.X_PASMA + .1, krok), np.concatenate([[G0, -620.], np.arange(-600, 11301, krok)])), ('wybrzeże', np.concatenate([[U.X_PASMA - 8], np.arange(U.X_PASMA + daleko, U.X_KONC, daleko)]), np.arange(0, 4250, daleko))):
        X, G = _siatka(x, g); H = np.empty(X.shape); A = np.empty((*X.shape, 3), np.float32); B = np.empty((*X.shape, 3), np.float32); O = np.empty(X.shape, bool)
        for a in range(0, len(g), 80):
            s = slice(a, a + 80); q, r = X[s], G[s]; H[s] = U.wysokosc(q, r); z = U.zapad(q, r); L = U.lad(q, r); hz = U.wzgorza(q, r) * (L > 120)
            A[s] = np.stack([np.clip(L, -3000, 3000), U.piasek(q, r), U.stopien(q, r)], -1); B[s] = np.stack([hz, z > 0, plac(q, r)], -1); O[s] = U.obszar(q, r) & (H[s] > poklad(q, r) - 25)
        ny, nx = X.shape; i = np.arange(ny * nx, dtype=np.int64).reshape(ny, nx); o = O[:-1, :-1] | O[1:, :-1] | O[:-1, 1:] | O[1:, 1:]; o &= (G[:-1, :-1] >= -1) | (O[:-1, :-1] & O[:-1, 1:] & O[1:, 1:] & O[1:, :-1])
        q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1)[o]; F = np.concatenate([q[:, [0, 2, 1]], q[:, [0, 3, 2]]]); uz, F = np.unique(F, return_inverse=True); F = F.reshape(-1, 3)
        V = P.na_scene(X.ravel()[uz], G.ravel()[uz], H.ravel()[uz]); me = baza.siatka('MR grunt ' + nazwa, V, F.ravel(), [('m1', 'FLOAT_VECTOR', A.reshape(-1, 3)[uz]), ('m2', 'FLOAT_VECTOR', B.reshape(-1, 3)[uz])], material(), plaskie=False)
        me.shade_smooth()
        me.set_sharp_from_angle(angle=math.radians(38)); ob = bpy.data.objects.new('MR grunt ' + nazwa, me); kol().objects.link(ob); print(f'  grunt {nazwa}: {len(F) / 1e6:.2f} mln trójkątów', flush=True)


def plac(x, g):
    """1 — bruk placów (zapora, nabrzeże mariny, cypel, pień palmy, pas przy kanale)."""
    z = -U.zapad(x, g); r = (z > -5) & (z < U.ZAPORA + 5); (cx, cg), a, b, k = U.CYPEL; r |= U.pudlo(x, g, (cx, cg), a - 30, b - 30, k, 150) > 0; m = U.MARINA; r |= (x > m['x'][0]) & (x < m['x'][1]) & (g < 700)
    u, v = U.w_osi(x, g); r |= (np.abs(v) < 26) & (u > -3300) & (u < 3000); r |= np.hypot(u - 2930, v) < 150; r |= (g < 46); return r.astype(np.float32)


def h(x, g):
    """Grunt pod rzeczą ustawianą w planie."""
    x, g = np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(g, float)); return U.wysokosc(x, g)
