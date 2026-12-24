# ZAPADLISKO · obrazy kontrolne bez Blendera i bez karty (rysuje podglad.mjs na procesorze). Otoczenie: Koło, most i Przystań z projektu, kanał z gry.
#   python podglad.py <kadr>[,kadr…] [noc] [szer=1920] [ss=2] [poziom=0] [tylko=id,id] [bez=id,id] [tlo=0]          kadry: KADRY niżej
#   python podglad.py model:<id>[:poziom] [noc]        jeden model z trzech stron, poziomy obok siebie
import json
import math
import subprocess
import sys
from pathlib import Path
import numpy as np

TU = Path(__file__).resolve().parent; REPO = TU.parents[4]; PROJ = TU.parents[1] / 'koncepcje/miasto-rozrywki'; sys.dont_write_bytecode = True; sys.path[:0] = [str(TU), str(PROJ), str(TU.parents[1] / 'wspolne')]; sys.stdout.reconfigure(encoding='utf-8')
GLOWNE = next((p for p in REPO.parents if (p / '.tmp/blender/tor21/baza/wspolne/biura.png').exists()), REPO)      # tekstury i odlewy leżą w głównym folderze
WY = REPO / '.tmp/miasto-b/zapadlisko'; SLONCE = np.array([-.45, .55, .70]) / np.linalg.norm([-.45, .55, .70])
import miasto_numpy as MN                                                    # noqa: E402
MN.atrapy()
import przyroda as P                                                         # noqa: E402
import trasa                                                                 # noqa: E402
import uklad as U                                                            # noqa: E402


def zestaw():
    import importlib
    return importlib.import_module('zestaw')


def gra(x, skret=0.0):
    q = trasa.kamera_gry('centrum', x, ciasno=0.0, kadr=trasa.KADR_KANALU)
    if skret: a = -math.radians(skret); R = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1.]]); q['przod'] = R @ q['przod']; q['oko'] = q['cel'] - q['przod'] * np.linalg.norm(q['cel'] - q['oko'])
    return dict(oko=q['oko'], przod=q['przod'], fov=q['fov'])
def z(oko, cel, fov): a, b = (P.na_scene(*[np.array([float(v)]) for v in w])[0] for w in (oko, cel)); return dict(oko=a, przod=(b - a) / np.linalg.norm(b - a), fov=fov)


def _zaulek():
    import kolejka as F
    p, t, r, u = F.ramka(F.s_zn('zaulek1') - 540); return z(tuple(p + (0, 0, 24)), tuple(p + t * 300 + (0, 0, 10)), 74)


KADRY = {
    'po_rampie': lambda: gra(1500.0), '6_km_dalej': lambda: gra(7500.0), 'przelot_3': lambda: gra(4500.0), 'przelot_9': lambda: gra(9000.0),
    'zapadlisko': lambda: z((7500, -2150, -250), (10700, 1300, -820), 56), 'z_gory': lambda: z((6700, -5300, 11200), (11900, 3000, 0), 50),
    'polki': lambda: z((8900, -500, -300), (12300, 1500, -900), 60), 'sierp': lambda: z((8000, 1650, -380), (9700, 2650, -560), 60), 'dno': lambda: z((8500, -900, -1650), (10400, 500, -2150), 60),
    'kanal_3': lambda: gra(5200.0), 'kanal_6': lambda: gra(2300.0), 'zapora': lambda: z((9700, 1500, -120), (10900, 2900, -260), 55), 'brama': lambda: z((10150, -150, -1950), (10900, 1100, -1975), 62), 'ulica': lambda: z((7560, 1200, -505), (8000, 2050, -540), 65),
    'bast_tyl': lambda: z((3400, -1900, 2100), (5650, -560, 0), 24), 'bast_tyl2': lambda: z((16600, 900, 900), (14600, -560, 0), 40), 'bastion_w': lambda: z((11300, -2900, 350), (13500, -800, -500), 55), 'bastion_z': lambda: z((8300, -2700, 400), (6200, -800, -500), 55), 'styk': lambda: z((14000, -2100, 150), (14300, -900, -500), 60), 'srodek': lambda: z((9000, 900, -800), (8300, 1750, -1100), 60), 'dol': lambda: z((11150, 900, -1430), (12200, 700, -1640), 60), 'wrak': lambda: z((8900, -500, -1880), (9900, 200, -2080), 55), 'kurtyna': lambda: z((11300, 900, -150), (12500, 1700, -120), 62), 'most': lambda: z((12250, 1750, 130), (12700, 1800, 10), 62), 'niecki': lambda: z((11500, 1100, -420), (12200, 1550, -560), 62), 'zaulek': lambda: _zaulek(), 'kolnierz': lambda: z((11950, 1500, -290), (12440, 1688, -325), 45), 'brama2': lambda: z((10700, -300, -1890), (11050, 900, -1980), 66), 'row': lambda: z((10250, 900, -900), (9700, 2300, -1000), 60), 'row2': lambda: z((9900, 1500, -480), (9450, 2700, -620), 60), 'bast': lambda: z((5900, -1700, -250), (6400, -900, -700), 58), 'bast3': lambda: z((5950, -1500, 330), (6620, -760, -90), 55), 'bast2': lambda: z((7900, -1500, -900), (6900, -950, -1300), 58), 'targ': lambda: z((9100, -1100, -2020), (10000, -640, -2130), 60), 'pirsy': lambda: z((8300, -100, -2050), (9300, 700, -2130), 60), 'srodek2': lambda: z((8300, 1000, -960), (7700, 1500, -1090), 62),
}


# ── Zapis sceny ──
class Scena:
    def __init__(self, kamera): self.s, self.e, self.b, self.od, self.k, self.t = [], [], [], 0, kamera, {}

    def tablica(self, *T):
        o = self.od
        for t in T: t = np.ascontiguousarray(t, np.float32); self.b.append(t); self.od += t.size
        return o

    def siatka(self, q, luna=True):
        """Siatka umowy w planie lokalnym → osie sceny (Y = −g, odwrócone nawinięcie). Zwraca numer."""
        n = len(q['poz']); i = np.arange(n).reshape(-1, 3)[:, ::-1].ravel(); z_ = np.array([1, -1, 1], np.float32); l = q.get('luna'); l = np.zeros((n, 3), np.float32) if l is None or not luna else l; return self.surowa(q['poz'][i] * z_, q['nor'][i] * z_, q['kol'][i], l[i])

    def surowa(self, p, n, c, l=None):
        l = np.zeros((len(p), 3), np.float32) if l is None else l; a, b = p.min(0), p.max(0); s = (a + b) / 2; self.s.append(dict(n=len(p), od=self.tablica(p, n, c, l), kula=[*map(float, s), float(np.linalg.norm(p - s, axis=1).max())])); return len(self.s) - 1

    def stawiaj(self, nr, R):
        """Egzemplarze: wiersze x, g, h, obrót°, skala, ziarno[, skala Y, skala Z]."""
        R = np.atleast_2d(np.asarray(R, float)); m = P.na_scene(R[:, 0], R[:, 1], R[:, 2])
        for r, t in zip(R, m): a = -math.radians(r[3]) - r[0] / P.R_RINGU; c, s = math.cos(a), math.sin(a); k = r[4]; ky, kz = (r[6], r[7]) if len(r) > 7 else (1, 1); self.e.append([nr, c * k, -s * k * ky, 0, float(t[0]), s * k, c * k * ky, 0, float(t[1]), 0, 0, k * kz, float(t[2])])

    def swiat(self, nr): self.e.append([nr, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0])

    def tekstura(self, nazwa, plik):
        from PIL import Image
        a = np.asarray(Image.open(plik).convert('RGBA'), np.float32) / 255; a = a[..., :4] if nazwa == 'biura' else a[..., :1]; L = []
        while True:
            L.append([self.tablica(a), a.shape[1], a.shape[0]])
            if min(a.shape[:2]) <= 1: break
            a = a.reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2, -1).mean((1, 3))
        self.t[nazwa] = dict(w=L[0][1], h=L[0][2], k=a.shape[-1], poziomy=L)

    def zapisz(self, plik, slonce=SLONCE, cien=None):
        tyl = getattr(self, 'tyl', False)
        k = {q: (np.asarray(v, float).tolist() if np.ndim(v) else float(v)) for q, v in self.k.items()}; h = json.dumps(dict(siatki=self.s, egzemplarze=self.e, kamera=k, slonce=list(map(float, slonce)), tekstury=self.t, tyl=tyl, **({'cien': list(cien)} if cien else {}))).encode(); plik.parent.mkdir(parents=True, exist_ok=True)
        with open(plik, 'wb') as f:
            f.write(len(h).to_bytes(4, 'little') + b'\0' * 4 + h + b' ' * ((4 - len(h) % 4) % 4))
            for t in self.b: f.write(t.tobytes())


def rysuj(sc, nazwa, noc=False, szer=1920, ss=2, cien=None, jasno=1):
    for n in ('biura', 'blacha'): sc.tekstura(n, GLOWNE / f'.tmp/blender/tor21/baza/wspolne/{n}.png')
    f = WY / 'robocze' / f'{nazwa}.bin'; sc.zapisz(f, cien=cien); w = WY / f'{nazwa}{"-noc" if noc else ""}.png'; subprocess.run(['node', str(TU / 'podglad.mjs'), str(f), str(w), f'--szer={szer}', f'--ss={ss}', f'--jasno={jasno}', *(['--noc'] if noc else [])], check=True); f.unlink(); return w


# ── Otoczenie ──
def _z_obiektow(f):
    """Bryły projektu (Bryla.obiekt / instancje) → trójkąty sceny (p, n, c)."""
    MN.OBIEKTY.clear(); f(); T, C = [], []
    for nazwa, me, poz, ob, sk in MN.OBIEKTY:
        v, i, c = me.v.astype(np.float32), me.i, me.c
        if c is None: continue
        c = c if len(c) == len(i) else c[i]
        if poz is None: T.append(v[i]); C.append(c); continue
        for p, a, s in zip(poz, 2 * np.arctan2(ob[:, 3], ob[:, 0]), sk): q = v * s; T.append((np.column_stack([q[:, 0] * np.cos(a) - q[:, 1] * np.sin(a), q[:, 0] * np.sin(a) + q[:, 1] * np.cos(a), q[:, 2]]) + p)[i].astype(np.float32)); C.append(c)
    return np.concatenate(T), np.concatenate(C)


def plaskie(T, C): t = T.reshape(-1, 3, 3); n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9; return T, np.repeat(n, 3, 0), C
def obie(p, n, c): return np.concatenate([p, p.reshape(-1, 3, 3)[:, ::-1].reshape(-1, 3)]), np.concatenate([n, -n.reshape(-1, 3, 3)[:, ::-1].reshape(-1, 3)]), np.concatenate([c, c.reshape(-1, 3, 4)[:, ::-1].reshape(-1, 4)])


def otoczenie(sc, kolo=True, kanal=True, morze=True):
    if kolo and cudza_czesc(sc, 'kolo'): cudza_czesc(sc, 'kolejka'); cudza_czesc(sc, 'budynki', ('podszewka', 'siec', 'skrytka', 'wydma', 'krople', 'lisc'))
    elif kolo:
        import budowle as B
        for f in (B.kolo, B.most, B.przystan): sc.swiat(sc.surowa(*obie(*plaskie(*_z_obiektow(f)))))
    if morze:                                                                # grunt i laguna: rzadka siatka z mapy projektu
        x, g = np.arange(-900, 30000, 90.0), np.concatenate([[-440.], np.arange(0, 11300, 90.0)]); X, G = np.meshgrid(x, g); L = U.lad(X, G); H = U.wysokosc(X, G); zz = U.zapad(X, G); c = np.empty((*X.shape, 4)); wd = np.clip(-L / 300, 0, 1)[..., None]; hz = U.wzgorza(X, G)[..., None]; c[..., :3] = np.where((L <= 0)[..., None], np.array([.06, .42, .42]) * (1 - wd) + np.array([.008, .15, .27]) * wd, np.where(hz > 20, (.04, .085, .02), (.42, .36, .24))); c[..., 3] = np.where(L <= 0, .52, 0)
        i = np.arange(X.size).reshape(X.shape); o = (zz[:-1, :-1] < 0) & (zz[1:, :-1] < 0) & (zz[:-1, 1:] < 0) & (zz[1:, 1:] < 0) & ((G[:-1, :-1] >= 0) | (X[:-1, :-1] < 6000)); q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1)[o]; F = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]).ravel(); V = P.na_scene(X.ravel(), G.ravel(), H.ravel()).astype(np.float32); cf = c.reshape(-1, 4)[F].reshape(-1, 3, 4); cf[..., 3] = cf[:, :1, 3]; sc.swiat(sc.surowa(*plaskie(V[F], cf.reshape(-1, 4).astype(np.float32))))
        t = np.linspace(-.23, math.pi + .23, 60); a, g_ = 9900 + 3300 * .50 * np.cos(t), np.maximum(-620 + 3850 * .50 * np.sin(t), -979.); o = np.column_stack([a, g_]); T = np.stack([np.broadcast_to([9900., 100.], (60, 2)), o, np.roll(o, -1, 0)], 1); V = P.na_scene(T[..., 0].ravel(), T[..., 1].ravel(), np.full(180, -2151.0)).reshape(-1, 3, 3)[:, ::-1].reshape(-1, 3).astype(np.float32); sc.swiat(sc.surowa(V, np.tile(np.array([[0, 0, 1]], np.float32), (180, 1)), np.tile(np.array([[.006, .016, .024, .52]], np.float32), (180, 1))))      # czarna woda dna: rysuje ją „Morze”, tu zastępczo
    if kanal:
        sys.path.insert(0, str(WY)); import glb; W = glb.wczytaj(REPO / 'assets/terra-nova/orbita-21.glb'); kr = 1891.958; s0 = U.ZAPAD['x'] - .5 * kr - 1009 * kr + 1009 * kr      # środek ujścia = środek przęsła 1009
        def czesc(n):
            p, no, c = W[n]; return sc.surowa((p * 1000).astype(np.float32), no.astype(np.float32), c.astype(np.float32))
        N = {n: czesc(n) for n in ('Pylon-M', 'Pylon-LOD', 'Pylon', 'Pasaz', 'Pasaz-LOD', 'PasDna', 'Pochylnia-LOD', 'Chlodnia-LOD', *(f'Taras-{i}-LOD' for i in range(4)), *(f'Taras-{i}' for i in range(4)), *(f'Wneka-{i}-LOD' for i in range(3)), *(f'Nabrzeze-{i}-LOD' for i in range(6)))}; ox = float(sc.k['oko'][0]); R = P.R_RINGU
        def st(n, x, pi=False): a = x / R; k = -a + (math.pi if pi else 0); c, s = math.cos(k), math.sin(k); sc.e.append([N[n], c, -s, 0, R * math.sin(a), s, c, 0, -2 * R * math.sin(a / 2) ** 2, 0, 0, 1, 0])
        for j in range(-14, 60):
            x = U.ZAPAD['x'] + j * kr; blisko = abs(x - ox) < 4000; uj = abs(j) <= 2
            for b in (-1, 1):
                t = x + b * kr / 4; m = 'Pylon' if blisko else 'Pylon-LOD'; st(m, t, True); st('PasDna' if uj else m, t); st(f'Nabrzeze-{(2 * j + b) % 6}-LOD', t, True)
                if not uj: st(f'Taras-{(2 * j + b) % 4}' + ('' if blisko else '-LOD'), t); st(f'Wneka-{(2 * j + b) % 3}-LOD', t)
            if not uj: st('Pasaz' if blisko else 'Pasaz-LOD', x)
            st('Pochylnia-LOD' if j % 3 else 'Chlodnia-LOD', x)


def _drzewko():
    """Zastępcza palma do podglądu (w grze sadzi je część „zieleń” z opis['drzewa']): wysokość 1, promień 1."""
    T, C = [], []; f = np.arange(7) * 2 * math.pi / 7
    for a in f: c, s = math.cos(a), math.sin(a); p = np.array([[0, 0, .86], [.55 * c - .22 * s, .55 * s + .22 * c, .98], [1.0 * c, 1.0 * s, .72], [.55 * c + .22 * s, .55 * s - .22 * c, .94]]); T += [p[[0, 3, 2]], p[[0, 2, 1]]]; C += [(.045, .105, .022, 0), (.065, .13, .03, 0)]
    for a in range(3): u, v = a * 2.0944, (a + 1) * 2.0944; q = np.array([[.05 * math.cos(u), .05 * math.sin(u), 0], [.05 * math.cos(v), .05 * math.sin(v), 0], [0, 0, .9]]); T.append(q); C.append((.14, .10, .065, 0))
    T = np.array(T, np.float32); return T.reshape(-1, 3), np.repeat(np.array(C, np.float32), 3, 0)


def drzewa(sc, C, R, tylko=(), bez=()):
    T, k = _drzewko(); p, n, c = plaskie(T, k); n = np.where(n[:, 2:] < 0, -n, n) * .3 + np.array([0, 0, .7]); nr = sc.surowa(p.astype(np.float32), n.astype(np.float32), c)
    for id_, r in R.items():
        D = C.get(id_, {}).get('opis', {}).get('drzewa')
        if D is None or tylko and not any(id_.startswith(q) for q in tylko): continue
        for e in np.atleast_2d(r):
            a = math.radians(e[3]); x, g = e[0] + (D[:, 0] * math.cos(a) - D[:, 1] * math.sin(a)) * e[4], e[1] + (D[:, 0] * math.sin(a) + D[:, 1] * math.cos(a)) * e[4]; m = P.na_scene(x, g, e[2] + D[:, 2] * e[4])
            for t, d in zip(m, D): sc.e.append([nr, float(d[4] * e[4] * math.cos(d[5])), float(-d[4] * e[4] * math.sin(d[5])), 0, float(t[0]), float(d[4] * e[4] * math.sin(d[5])), float(d[4] * e[4] * math.cos(d[5])), 0, float(t[1]), 0, 0, float(d[3] * e[4]), float(t[2])])


_SUROWE = {}
def surowe(czesc):
    """Modele innej części z ostatniego eksportu (.tmp/miasto-b/surowe/<część>): { id: { poziomy, miejsca, progi } }; None, gdy części jeszcze nie ma."""
    kat = REPO / '.tmp/miasto-b/surowe' / czesc
    if czesc in _SUROWE or not (kat / 'rozstaw.json').exists(): return _SUROWE.get(czesc)
    m = json.loads((kat / 'rozstaw.json').read_text(encoding='utf-8')); W = _SUROWE[czesc] = {}
    for id_ in m['modele']:
        if not (kat / f'{id_}.bin').exists(): continue
        W[id_] = dict(kat=kat, miejsca=np.array(m['miejsca'].get(id_, []), float))
    return W


def wczytaj_surowy(w, id_):
    if 'poziomy' in w: return w
    d = json.loads((w['kat'] / f'{id_}.json').read_text(encoding='utf-8')); b = np.fromfile(w['kat'] / f'{id_}.bin', '<f4'); g = lambda q, k: b[q['pola'][k][0] // 4:q['pola'][k][0] // 4 + q['narozniki'] * q['pola'][k][1]].reshape(-1, q['pola'][k][1]) if k in q['pola'] else None; f = lambda q: dict(poz=g(q, 'p'), nor=g(q, 'n'), kol=g(q, 'c'), luna=g(q, 'l'))
    w['poziomy'] = [f(d['warstwy'][f'poziom{i}']) if f'poziom{i}' in d['warstwy'] else None for i in range(3)]; w['poziomy'] = [q or w['poziomy'][0] for q in w['poziomy']]; w['progi'] = d['opis'].get('progi') or (2000, 9000, 90000); return w


def cudza_czesc(sc, czesc, bez=(), zasieg=9000.0):
    """Prawdziwe modele innej części w promieniu od środka Zapadliska, poziom z odległości."""
    W = surowe(czesc); ok = np.asarray(sc.k['oko'], float)
    for id_, w in (W or {}).items():
        r = w['miejsca']
        if not len(r) or any(id_.startswith(q) for q in bez): continue
        r = r[np.hypot(r[:, 0] - 9900, r[:, 1] - 900) < zasieg]
        if not len(r): continue
        wczytaj_surowy(w, id_); od = np.linalg.norm(P.na_scene(r[:, 0], r[:, 1], r[:, 2]) - ok, axis=1); k = np.where(od < w['progi'][0] * 1.5, 0, np.where(od < w['progi'][1], 1, 2))
        for i in (0, 1, 2):
            if (k == i).any(): sc.stawiaj(sc.siatka(w['poziomy'][i]), r[k == i])
    return W is not None


def moje(sc, poziom=0, tylko=(), bez=(), oko=None, cudze=True):
    """Modele tej części; `poziom` 0…2 albo 'gra' (poziom z odległości)."""
    M = zestaw(); C, R = M.czesci(), M.rozstaw(); licz = {}; ok = np.asarray(sc.k['oko'], float)
    if not getattr(sc, 'tyl', False): drzewa(sc, C, R, tylko, bez)
    for id_, r in R.items():
        if tylko and not any(id_.startswith(q) for q in tylko) or any(id_.startswith(q) for q in bez): continue
        if id_ in C:
            pz = C[id_]['poziomy']; r = np.atleast_2d(r); s0 = pz[0]['poz']; prom = float(np.linalg.norm(np.ptp(s0, axis=0))) / 2; sr = (s0.max(0) + s0.min(0)) / 2; op = C[id_].get('opis', {}); pr = op.get('progi', (1500, 6000, 1e9)); od = np.linalg.norm(P.na_scene(r[:, 0], r[:, 1], r[:, 2] + sr[2]) - ok, axis=1) - prom; pzm = np.where(od < pr[0], 0, np.where(od < pr[1], 1, 2)) if poziom == 'gra' else np.full(len(r), poziom); pzm = np.where(od > pr[2], 9, pzm) if poziom == 'gra' else pzm
            for k in (0, 1, 2):
                m = pzm == k
                if m.any(): sc.stawiaj(sc.siatka(pz[k]), r[m]); [sc.stawiaj(sc.siatka(e['siatka']), r[m]) for e in C[id_].get('ekrany', [])]; licz[id_, k] = (int(m.sum()), len(pz[k]['poz']) // 3 * int(m.sum()))
        elif cudze and id_ in (surowe('budynki') or {}):                      # prawdziwy moduł z części „Budynki”
            w = wczytaj_surowy(surowe('budynki')[id_], id_); r = np.atleast_2d(r); od = np.linalg.norm(P.na_scene(r[:, 0], r[:, 1], r[:, 2]) - ok, axis=1); k = np.where(od < w['progi'][0] * 1.5, 0, np.where(od < w['progi'][1], 1, 2)) if poziom == 'gra' else np.where(od < 4500, 0, 1)
            for i in (0, 1, 2):
                if (k == i).any(): sc.stawiaj(sc.siatka(w['poziomy'][i]), r[k == i]); licz[id_, 'odlew'] = (len(r), len(w['poziomy'][0]['poz']) // 3 * len(r))
        elif cudze:
            cieple = '_ciepla' in id_; c0 = id_.replace('_ciepla', ''); f = GLOWNE / '.tmp/miasto-rozrywki/projekt/wzory' / ({'podszewka_0': 'podszewka0', 'podszewka_1': 'podszewka1', 'podszewka_2': 'podszewka2', 'podszewka_3': 'podszewka1', 'siec_0': 'siec', 'siec_1': 'siec1', 'siec_2': 'siec', 'skrytka_0': 'skrytka', 'skrytka_1': 'skrytka', 'skrytka_2': 'skrytka'}.get(c0, c0) + '.npz')
            if not f.exists(): print('  brak odlewu', id_); continue
            q = np.load(f); c = q['c'].astype(np.float32).copy()
            if cieple: m = (c[:, 3] > .78) & ((c[:, 2] > c[:, 1] * 1.15) | (c[:, 1] > c[:, 0] * 1.3)); c[m] = (.80, .46, .18, .81); b = c[:, 3] < .3; c[b, :3] = c[b, :3] * .4 + np.array((.36, .31, .235)) * .75
            r = np.atleast_2d(r).copy();  sc.stawiaj(sc.surowa(q['v'].astype(np.float32), q['n'].astype(np.float32), c), r); licz[id_, 'odlew'] = (len(r), len(q['v']) // 3 * len(r))
    return licz


def tyly(nazwy):
    """Kadry z tyłami ścian na zielono: gracz nie powinien ich widzieć. Zwraca udział takich pikseli."""
    W = {}
    for n in nazwy: sc = Scena(KADRY[n]()); sc.tyl = True; moje(sc, 0, cudze=False); w = Path(f'{rysuj(sc, f"tyly-{n}", False, 960, 1)}.json'); W[n] = json.loads(w.read_text())['tyly']; w.unlink(); print(f'{n}: {W[n]:.4f}')
    return W


def kadr(nazwa, noc=False, szer=1920, ss=2, poziom=0, tylko=(), bez=(), tlo=True, plik=None, kamera=None):
    k = kamera or KADRY[nazwa](); sc = Scena(k); l = moje(sc, poziom, tylko, bez)
    if tlo: otoczenie(sc)
    s = P.na_scene(np.array([9900.]), np.array([1000.]), np.array([-700.]))[0]; ile = sum(q[1] for (a, b), q in l.items() if b != 'odlew'); print(nazwa, f'moje: {ile / 1e3:.0f} tys. trójkątów', {f'{a}/{b}': q for (a, b), q in l.items()} if len(l) < 9 else ''); return rysuj(sc, plik or nazwa, noc, szer, ss, cien=(*map(float, s), 4600.0))


def model(id_, poziomy=(0, 1, 2), noc=False, szer=1920, ss=2, kier=((-.7, -1, .45), (.8, -.6, .9), (.3, 1, .5))):
    """Jeden model: rząd = kierunek patrzenia, kolumny = poziomy."""
    from PIL import Image
    C = zestaw().czesci()[id_]; w = []
    for i, d in enumerate(kier):
        for p in poziomy:
            q = C['poziomy'][p]['poz']; s = (C['poziomy'][0]['poz'].max(0) + C['poziomy'][0]['poz'].min(0)) / 2 * (1, -1, 1); r = np.linalg.norm(np.ptp(C['poziomy'][0]['poz'], axis=0)) / 2; e = np.array(d) * (1, -1, 1); e = e / np.linalg.norm(e); sc = Scena(dict(oko=s + e * r * 3.4, przod=-e, fov=30)); sc.swiat(sc.siatka(C['poziomy'][p])); w.append(Image.open(rysuj(sc, f"_m{i}{p}", noc, szer // len(poziomy), ss, cien=(*map(float, s), float(r * 1.2)))).copy())
    a, b = w[0].size; o = Image.new('RGB', (a * len(poziomy), b * len(kier)))
    for i, m in enumerate(w): o.paste(m, (i % len(poziomy) * a, i // len(poziomy) * b))
    f = WY / f'model-{id_}{"-noc" if noc else ""}.png'; o.save(f); [q.unlink() for q in WY.glob('_m*.png')]; print(f); return f


def main():
    a = sys.argv[1:]; o = dict(q.split('=', 1) for q in a if '=' in q); noc = 'noc' in a; lista = lambda k: tuple(q for q in o.get(k, '').split(',') if q); pz = o.get('poziom', '0'); pz = int(pz) if pz.isdigit() else pz
    for n in a[0].split(','):
        if n.startswith('model:'): m = n.split(':'); model(m[1], tuple(int(q) for q in m[2]) if len(m) > 2 else (0, 1, 2), noc, int(o.get('szer', 1920)), int(o.get('ss', 2)))
        else: kadr(n, noc, int(o.get('szer', 1920)), int(o.get('ss', 2)), pz, lista('tylko'), lista('bez'), o.get('tlo') != '0', o.get('plik'))


if __name__ == '__main__': main()
