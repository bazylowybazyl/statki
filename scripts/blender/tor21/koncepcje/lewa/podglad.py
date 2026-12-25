# PODGLĄD CZĘŚCI TORU LEWEJ STRONY na prawdziwym odcinku: modele stoją tam, gdzie stawia je układ gry (`lewa21.js` → .tmp/lewa21/uklad.json), szyny i rury
# są gięte po drodze zjazdu tak jak w grze. Lekka scena: bez miasta i planety, z zastępczym pokładem i kanałem (do gry nie idą).
#   blender -b --factory-startup --python-exit-code 1 --python scripts/blender/tor21/koncepcje/lewa/podglad.py -- odc=PORT kadr=gra s=-14600 nazwa=proba
# kadr=gra | zjazd | tor (s = droga okrętu) | z (oko=s,bok,z cel=s,bok,z fov=) | modul (sam moduł na podstawie: modul=<id> kat= pion= odl=)
# tyly=1 — ściany oglądane od tyłu na różowo: gra rysuje tylko przód, więc taka ściana jest tam dziurą; tyly=lista — bez renderu, spis takich miejsc z promieni
# kadry=plik — wiele kadrów w jednym uruchomieniu (z tyly=lista): wiersz = parametry jednego kadru
#   modul także od środka: moko=x,y,z mcel=x,y,z fov=; plus=id,x,y,z;… dokłada części, ciag=id,id… — następne wzdłuż toru, tor=id,od,ile[,z] — szyny
# noc=1, szer=, probki=, okret=atlas|jacht|fregata|aquila|brak, bez=id,id, zakres=przed,za [m]
import json
import math
import os
import sys
from pathlib import Path
import numpy as np
import bpy

TU = Path(__file__).resolve().parent; WSP = TU.parents[1] / 'wspolne'
sys.dont_write_bytecode = True
for k in (WSP, TU): sys.path.insert(0, str(k))
from blokada import Blokada, LekkaPraca, wspolne_repo                       # noqa: E402
GLOWNE = wspolne_repo(); os.environ.setdefault('TOR21_DANE', str(GLOWNE / '.tmp/lewa21/baza'))
import baza                                                                  # noqa: E402
import planeta                                                               # noqa: E402
import trasa                                                                 # noqa: E402
import miary_lewa as M                                                       # noqa: E402

ARG = dict(a.split('=', 1) for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []) if '=' in a)
arg = lambda k, d: type(d)(ARG[k]) if k in ARG else d
UKLAD = json.loads((GLOWNE / '.tmp/lewa21/uklad.json').read_text(encoding='utf-8'))
RING = UKLAD['ringi']['Planeta 21']; R_, K_ = trasa.R_RINGU, trasa.KROK
SUROWE = (baza.REPO / '.tmp/blender/tor21/lewa-surowe', baza.REPO / '.tmp/blender/tor21/lewa-surowe/brama', GLOWNE / '.tmp/lewa21/tory/gotowe')
WYNIKI = GLOWNE / '.tmp/lewa21/tory'
BEZ = set(filter(None, ARG.get('bez', '').split(',')))
# odmiana z układu → nazwa części; to samo co `lewa.odmiany` w tor21.json
from czesci_lewa import ODMIANY                                              # noqa: E402


# ── Części ──
TRESCI = [('portal', 'cel', ('PALMA NOVA', '69 S'), 0), ('komora-wylot', 'cel', ('PALMA NOVA',), 3), ('', 'kosmos', ('JEDEN RING  JEDEN DOM',), 0), ('', 'planeta', ('PALMA NOVA',), 3)]
def tresc_ekranu(id_, n, p, nor, uv, odbij=False):
    """Napis na ekranie do podglądu: taki, jaki w grze rysują tablice kolei i ekrany toru, z liter warsztatu."""
    import warsztat as w
    A = np.column_stack([uv[:3], np.ones(3)]); X = np.linalg.solve(A, p[:3]); u0, u1 = float(uv[:, 0].min()), float(uv[:, 0].max()); wys = float(np.linalg.norm(X[1])); jest = next((q for q in TRESCI if id_.startswith(q[0]) and n == 'ekran-' + q[1]), None)
    if jest is None: return p[:0], nor[:0], np.zeros((0, 4), np.float32)
    kolumny = [(t, k) for k, t in enumerate(jest[2])]; marg = min(60.0, (u1 - u0) * .05); ile = sum(len(t) for t, _ in kolumny) + (3 if len(kolumny) > 1 else 0) + jest[3] * 1.0; h = min(wys * .50, (u1 - u0 - 2 * marg) / (ile * .9)); Q, C = [], []
    def kreska(a, b, gr, kol):
        d = b - a; l = np.linalg.norm(d); d = d / max(l, 1e-6) * gr / 2; e = np.array((-d[1], d[0])); q = [a - d - e, b + d - e, b + d + e, a - d + e]
        for k in (0, 1, 2, 0, 2, 3): Q.append(q[k]); C.append(kol)
    for t, k in kolumny:
        kol = (.80, .72, .56, .61) if k == 0 else (.12, .66, .76, .85); x = u0 + marg + h * .35 if k == 0 else u1 - marg - (len(t) - .6) * .9 * h
        for zn in t:
            for kr in w.glyph[zn]:
                for a, b in zip(kr, kr[1:]): kreska(np.array((x + (a[0] - 3) * h / 10, (a[1] - 5) * h / 10)), np.array((x + (b[0] - 3) * h / 10, (b[1] - 5) * h / 10)), h * .13, kol)
            x += .9 * h
    for i in range(jest[3]):
        x = u1 - marg - h * (.3 + .55 * (jest[3] - 1 - i))
        for s in (1, -1): kreska(np.array((x - h * .3, s * h * .45)), np.array((x, 0.0)), h * .12, (.12, .66, .76, .85))
    Q = np.array(Q)
    if odbij: Q[:, 0] = u0 + u1 - Q[:, 0]                # część w lustrze: napis odwrócony wychodzi prosto
    P = X[2] + (X[0] * Q[:, :1]) + X[1] * (.5 + Q[:, 1:] / wys) + nor[0] * .8; T = P.reshape(-1, 3, 3); g = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]) @ nor[0] < 0; T[g] = T[g][:, ::-1]
    return T.reshape(-1, 3).astype(np.float32), np.repeat(nor[:1], len(P), 0), np.array(C, np.float32)


_sur = {}
def czesc(id_, odbij=False):
    klucz = id_ + ('|lustro' if odbij else '')
    if klucz not in _sur:
        _sur[klucz] = None
        for kat in SUROWE:
            if (kat / f'{id_}.json').exists():
                o = json.loads((kat / f'{id_}.json').read_text(encoding='utf-8')); b = (kat / f'{id_}.bin').read_bytes(); w = []
                for n, q in o['warstwy'].items():
                    if n in ('fala', 'para', 'zaslony') or n.startswith('poziom') or n == ('bryla' if 'calosc' in o['warstwy'] else 'calosc'): continue
                    t = lambda k: np.frombuffer(b, '<f4', q['narozniki'] * q['pola'][k][1], q['pola'][k][0]).reshape(-1, q['pola'][k][1])
                    c = t('c').copy()
                    if n.startswith('ekran'): c[:] = (.012, .030, .048, .85); w.append(tresc_ekranu(id_, n, t('p'), t('n'), t('uv'), odbij))      # w grze treść daje moduł propagandy
                    w.append((t('p'), t('n'), c))
                _sur[klucz] = tuple(np.concatenate([q[k] for q in w]) for k in range(3)); break
    return _sur[klucz]


_nr = [0]
MOC_SWIATEL = 6.0                                    # ta sama miara co `MOC_WYPIEKU` w tor21-lewa-gry.mjs
def dodaj(p, n, c, nazwa):
    m = np.repeat(c[::3, 3] > 1.5, 3)                    # reflektory: lampy sceny zamiast trójkątów
    if m.any():
        if ARG.get('tyly') is None:
            for q, k, moc in zip(np.asarray(p, float)[m].reshape(-1, 3, 3).mean(1), np.asarray(n)[m][::3], c[m][::3, 0] * 1000):
                from mathutils import Vector
                l = bpy.data.lights.new('reflektor', 'AREA'); l.shape = 'DISK'; l.size = 9.0; l.color = (1, .80, .56); l.energy = math.pi * moc * MOC_SWIATEL; o = bpy.data.objects.new('reflektor', l); bpy.context.scene.collection.objects.link(o); o.location = q; o.rotation_euler = Vector(k).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False
        p, n, c = np.asarray(p)[~m], np.asarray(n)[~m], c[~m]
    if ARG.get('tyly') == 'lista': CZESCI_SCENY.append((np.asarray(p, float), nazwa)); _nr[0] += len(p) // 3; return None
    me = baza.siatka(nazwa, p, np.arange(len(p)), [('Color', 'FLOAT_COLOR', c)], baza.material_kodow(), plaskie=False)
    me.shade_smooth(); me.normals_split_custom_set(n.tolist()); _nr[0] += len(p) // 3
    o = bpy.data.objects.new(nazwa, me); bpy.context.scene.collection.objects.link(o); return o


def na_ring(s, y, z, s0):
    a = (s - s0) / R_; return np.column_stack([(R_ + y) * np.sin(a), (R_ + y) * np.cos(a) - R_, z])


# ── Droga szyny ──
class Droga:
    """Oś szyny odcinka: gracza (bok z `bokDrogi`) albo kolejki."""
    def __init__(self, q, kolejka=False):
        self.q, self.k = q, kolejka; self.p = M.PROFILE['kolejki' if kolejka else q['profil']]; self.s0 = q['front'] if kolejka else q['szczyt']
    def bok(self, s):
        s = np.asarray(s, float)
        if self.k: return 0 * s + M.KOLEJKA
        w = self.q['bokDrogi']; y = np.full(s.shape, float(w[0][1])); lag = lambda t: t ** 3 * (t * (6 * t - 15) + 10)
        for (a, ya), (b, yb) in zip(w, w[1:]): y = np.where(s > a, ya + (yb - ya) * lag(np.clip((s - a) / (b - a), 0, 1)), y)
        return y
    def z(self, s): return self.p.z(np.asarray(s, float) - self.s0)
    def kat(self, s): return self.p.kat(np.asarray(s, float) - self.s0)
    def punkt(self, s, y, h):
        a = self.kat(s); return np.asarray(s, float) - h * np.sin(a), self.bok(s) + y, self.z(s) + h * np.cos(a)


ZROB = {}
RYTM_RUR = (0, 1, 2, 0, 2, 1)
def odmiana_rury(m):
    """Numer odmiany rury, jaki ma podać układ (`rury` w lewa21.js): co drugi kawałek jest „techniczny”, a jego odmiany idą nierówno."""
    return RYTM_RUR[int(m['s'] // 946 // 2) % 6]


def stawiaj(m, q, s0):
    if m['id'].startswith(('rura-b', 'rura-port')): m = {**m, 'odmiana': odmiana_rury(m)}
    l_ = ODMIANY.get(m['id'], [m['id']]); id_ = l_[m['odmiana']] if m['odmiana'] < len(l_) else l_[0]
    if id_ in BEZ or m['id'] in BEZ: return
    if m['id'] in ('winda-gracza', 'winda-statkow') and 'czesc' not in m: winda(m, q, s0)
    c = czesc(id_, m['zwrot'] < 0)
    if c is None: ZROB.setdefault('brak', set()).add(id_); return
    p, n, kol = c; dl = UKLAD['katalog'].get(m['id'], {}).get('dl', m['dl']); sk = m['dl'] / dl * m['zwrot']; os_ = UKLAD['katalog'].get(m['id'], {}).get('os')
    if m['zwrot'] < 0: kol3 = np.arange(len(p)).reshape(-1, 3)[:, ::-1].ravel(); p, n, kol = p[kol3], n[kol3] * (-1, 1, 1), kol[kol3]
    if os_ == 'szyna':
        kolejka = 'kolejk' in id_; d = Droga(q, kolejka); s = m['s'] + p[:, 0] * sk
        if kolejka and m['bok'] != 4700: x, y, z = s, m['bok'] + p[:, 1], p[:, 2] - 410
        else:
            x, y, z = d.punkt(s, p[:, 1], p[:, 2]); a = d.kat(s); n = np.column_stack([n[:, 0] * np.cos(a) - n[:, 2] * np.sin(a), n[:, 1], n[:, 0] * np.sin(a) + n[:, 2] * np.cos(a)])
    else: x, y, z = m['s'] + p[:, 0] * sk, p[:, 1] + m['bok'], p[:, 2]
    dodaj(na_ring(x, y, z, s0), n, kol, id_)


def winda(m, q, s0):
    """Pomost na wysokości `w` (1 — na górze) i skrzydła klapy: otwarte, gdy pomost jest w ruchu albo na górze."""
    from windy import RUCH
    r, w_ = RUCH[m['id']], arg('winda', 1.0); y0 = 2900 if 'gracza' in m['id'] else 4700; otw = 1.0 if w_ > 0 else 0.0; p, n, k = czesc(m['id'] + '-pomost'); dodaj(na_ring(m['s'] + p[:, 0], p[:, 1] + m['bok'], p[:, 2] + r['pomost'] * (1 - w_), s0), n, k, 'pomost')
    p, n, k = czesc(m['id'] + '-klapa')
    for dy, obrot, droga, nizej in r['klapy']: y = p[:, 1] - y0 + dy + droga * otw; z = -1 if obrot else 1; dodaj(na_ring(m['s'] + p[:, 0] * z, y0 + y * z + m['bok'], p[:, 2] + nizej * otw, s0), n * (z, z, 1), k, 'klapa')


def pozycja(nazwa, s, d, h, s0, pol=800):
    """Sztywna rzecz (platforma, okręt) na cięciwie toru."""
    c = czesc(nazwa)
    if c is None: ZROB.setdefault('brak', set()).add(nazwa); return
    p, n, kol = c; s = np.asarray(s, float); a = math.atan2(float(d.z(s + pol) - d.z(s - pol)), 2 * pol); zs = float(d.z(s + pol) + d.z(s - pol)) / 2 if pol > 400 else float(d.z(s)); zs = max(zs, float(d.z(s)) - 60)
    x = s + p[:, 0] * math.cos(a) - (p[:, 2] + h) * math.sin(a); z = zs + p[:, 0] * math.sin(a) + (p[:, 2] + h) * math.cos(a); N = np.column_stack([n[:, 0] * math.cos(a) - n[:, 2] * math.sin(a), n[:, 1], n[:, 0] * math.sin(a) + n[:, 2] * math.cos(a)])
    dodaj(na_ring(x, float(d.bok(s)) + p[:, 1], z, s0), N, kol, nazwa)


class DrogaGlowna:
    """Tor główny pod kanałem: prosto na −3600."""
    p = type('p', (), dict(z=staticmethod(lambda x: 0 * np.asarray(x, float) + M.Z_TORU)))
    def bok(self, s): return 0 * np.asarray(s, float)
    def z(self, s): return 0 * np.asarray(s, float) + M.Z_TORU
    def kat(self, s): return 0 * np.asarray(s, float)
    def punkt(self, s, y, h): return np.asarray(s, float), 0 * np.asarray(s, float) + y, M.Z_TORU + h


def tor_glowny(s0, od, ile, nazwy):
    """`ile` przęseł od przęsła `od`: szyny, a poza komorami kolejne odmiany tunelu z listy."""
    plan = json.loads((SUROWE[0] / 'opis.json').read_text(encoding='utf-8'))      # rozkład toru pod miastem: ten sam, który trafia do tor21.json
    if nazwy == ['auto']:
        for id_, n, x in plan['dodatki']:
            if od <= n < od + ile and (c := czesc(id_)): dodaj(na_ring((n + .5) * K_ + x + c[0][:, 0], c[0][:, 1], c[0][:, 2] + M.Z_TORU, s0), c[1], c[2], id_)
    for i in range(ile):
        n = od + i; hala = n < 23 or any(q['komora'][0] <= n <= q['komora'][1] for q in RING['odcinki']); auto = ('tunel-tn-serwis', 'tunel-tn-rozdzielnia', 'tunel-tn-peron') if nazwy == ['auto'] else nazwy
        for id_ in plan['przesla'].get(str(n), []) if nazwy == ['auto'] else ('szyny-tunel-tn', *([] if hala else [auto[n % len(auto)]])):
            c = czesc(id_)
            if c is None: ZROB.setdefault('brak', set()).add(id_); continue
            p, no, k = c; dodaj(na_ring((n + .5) * K_ + p[:, 0], p[:, 1], p[:, 2] + M.Z_TORU, s0), no, k, id_)


def podpory(q, s0, a, b):
    """Pylony pod szynami, które schodzą przez komorę, i wrota na końcu szyny kolejki (M1…M5)."""
    k0, k1 = q['komora'][0] * K_, (q['komora'][1] + 1) * K_
    for d, id_ in ((Droga(q), 'podpora-szyny'), (Droga(q, True), 'podpora-kolejki')):
        c = czesc(id_)
        if c is None: return
        for s in np.arange(k0 + 473, min(k1, q['stopaKolejki'] if d.k else k1), 946.0):
            h = float(d.z(s)) - ((386 if d.k else 690) + 54) / math.cos(float(d.kat(s))) + 54 + 4 + 4290.0
            if h < 130 or not a < s < b: continue
            p, n, kol = c; z = np.where(p[:, 2] > 739, p[:, 2] + h - 1000, np.where(p[:, 2] > 60, p[:, 2] + (h - 1000) * (p[:, 2] - 60) / 680, p[:, 2])); dodaj(na_ring(s + p[:, 0], float(d.bok(s)) + p[:, 1], z - 4290.0, s0), n, kol, id_)
    if not q['stacja'] and (c := czesc('wrota-kolejki')) and a < q['stopaKolejki'] < b: p, n, kol = c; dodaj(na_ring(q['stopaKolejki'] + p[:, 0], 4700 + p[:, 1], p[:, 2] - 3600, s0), n, kol, 'wrota')


# ── Zastępczy pokład i kanał ──
def czw(l, m): return np.array(l, float), m
def otoczenie(s0, a, b):
    """Pokład z otworami z układu, kanał z krawędziami, taras miasta. Płyty 118 m w dwóch tonach."""
    PL, PS, SC, DN, TU_, CI, MO = (.44, .415, .365, .06), (.36, .34, .30, .06), (.50, .455, .37, 0), (.05, .06, .075, .06), (.10, .74, .86, .85), (1, .62, .28, .81), (.62, .36, .11, .17)
    V, C = [], []; r = np.random.default_rng(3)
    def q(p, m): V.extend([p[0], p[1], p[2], p[0], p[2], p[3]]); C.extend([m] * 6)
    ys = sorted({1950, 2350, 2380, 2900, 3420, 3450, 3800, 4200, 4440, 4520, 4880, 4960, 5200, 5400, *range(5900, 10600, 500), 10600}); xs = sorted({*np.arange(a, b + 1, 118.25).tolist(), *[o[k] for o in RING['otwory'] for k in ('od', 'do') if a < o[k] < b]})
    portale = [(o['portal'][0], o['portal'][1], 2350, 3450) for o in RING['odcinki']] if ARG.get('otwarty', '1') == '1' else []
    dz = [(o['od'], o['do'], o['b0'], o['b1']) for o in RING['otwory']] + portale
    for x0, x1 in zip(xs, xs[1:]):
        for y0, y1 in zip(ys, ys[1:]):
            m = ((x0 + x1) / 2, (y0 + y1) / 2)
            if any(d[0] < m[0] < d[1] and d[2] < m[1] < d[3] for d in dz): continue
            q([(x0, y0, -842), (x1, y0, -842), (x1, y1, -842), (x0, y1, -842)], PL if r.random() > .3 else PS)
        q([(x1, -9000, -842), (x1, -1950, -842), (x0, -1950, -842), (x0, -9000, -842)], PS); q([(x0, -1185, -2631), (x1, -1185, -2631), (x1, 1185, -2631), (x0, 1185, -2631)], DN)
        m = (x0 + x1) / 2                                                    # ława pod szyną kolejki: w grze jest częścią pokładu
        if any(o['od'] < m < o['wykopKolejki'][0] for o in RING['odcinki']) and not any(o['rodzaj'] == 'windaStatkow' and o['od'] < m < o['do'] for o in RING['otwory']):
            q([(x0, 4568, -796), (x1, 4568, -796), (x1, 4832, -796), (x0, 4832, -796)], SC); q([(x0, 4568, -842), (x1, 4568, -842), (x1, 4568, -796), (x0, 4568, -796)], SC); q([(x1, 4832, -842), (x0, 4832, -842), (x0, 4832, -796), (x1, 4832, -796)], SC)
        for s in (1, -1):
            l = [(x0, s * 1950, -842), (x1, s * 1950, -842), (x1, s * 1660, -672), (x0, s * 1660, -672)]; q(l[::-s], SC); l = [(x0, s * 1660, -672), (x1, s * 1660, -672), (x1, s * 1200, -672), (x0, s * 1200, -672)]; q(l[::-s], SC); l = [(x0, s * 1200, -672), (x1, s * 1200, -672), (x1, s * 1200, -2631), (x0, s * 1200, -2631)]; q(l[::-s], SC)
            l = [(x0, s * 1212, -669), (x1, s * 1212, -669), (x1, s * 1202, -669), (x0, s * 1202, -669)]; q(l[::-s], TU_)
    V = np.array(V, float); n = np.cross(V[1::3] - V[::3], V[2::3] - V[::3]); n /= np.linalg.norm(n, axis=1, keepdims=True); dodaj(na_ring(V[:, 0], V[:, 1], V[:, 2], s0), np.repeat(n, 3, 0), np.array(C, np.float32), 'pokład')


# ── Obraz ──
def aces(c): return np.clip(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0, 1)
def srgb(c): return np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** .41666 - .055)
def _zm(a, h, w_):
    def os_(b, n, ax): m = b.shape[ax]; p = (np.arange(n) + .5) * m / n - .5; i = np.clip(np.floor(p).astype(int), 0, m - 1); f = p - np.floor(p); ks = [1, 1, 1]; ks[ax] = n; return b.take(i, ax) * (1 - f.reshape(ks)) + b.take(np.minimum(i + 1, m - 1), ax) * f.reshape(ks)
    return os_(os_(a, h, 0), w_, 1)
def bloom(o, sila=.38, prom=.4, prog=.9):
    lum = o @ np.array([.2126, .7152, .0722]); t = np.clip((lum - prog) / .01, 0, 1); h, w_ = round(o.shape[0] / 2), round(o.shape[1] / 2); a = _zm(np.minimum(o, 60) * (t * t * (3 - 2 * t))[..., None], h, w_); wy = np.zeros_like(o)
    for r, wsp in zip((6, 10, 14, 18, 22), (1.0, .8, .6, .4, .2)):
        a = _zm(a, h, w_) if a.shape[:2] != (h, w_) else a; k = np.exp(-.5 * (np.arange(-r + 1, r) / (r / 3)) ** 2); k /= k.sum()
        for ax in (1, 0): b = np.pad(a, [(r - 1, r - 1) if q == ax else (0, 0) for q in range(3)], 'edge'); a = sum(k[i] * b.take(range(i, i + a.shape[ax]), ax) for i in range(len(k)))
        wy += _zm(a, *o.shape[:2]) * (wsp + (1.2 - wsp - wsp) * prom); h, w_ = round(h / 2), round(w_ / 2)
    return o + wy * sila


def pokaz_tyly():
    m = baza.material_kodow(); n, l = m.node_tree.nodes, m.node_tree.links; wy = next(q for q in n if q.type == 'OUTPUT_MATERIAL'); stary = wy.inputs['Surface'].links[0].from_socket
    e = n.new('ShaderNodeEmission'); e.inputs['Color'].default_value = (1, 0, .7, 1); e.inputs['Strength'].default_value = 1.0; g = n.new('ShaderNodeNewGeometry'); x = n.new('ShaderNodeMixShader'); k = n.new('ShaderNodeLightPath'); q = n.new('ShaderNodeMath'); q.operation = 'MULTIPLY'; l.new(g.outputs['Backfacing'], q.inputs[0]); l.new(k.outputs['Is Camera Ray'], q.inputs[1]); l.new(q.outputs[0], x.inputs[0]); l.new(stary, x.inputs[1]); l.new(e.outputs[0], x.inputs[2]); l.new(x.outputs[0], wy.inputs['Surface'])


def lista_tylow(oko, cel, fov, s0, opis, szer=480):
    """Promienie z kamery w całą scenę: ile pikseli widzi ścianę od tyłu, w której części i gdzie (droga względem kadru, bok, z)."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    P = np.concatenate([q[0] for q in CZESCI_SCENY]); nr = np.repeat(np.arange(len(CZESCI_SCENY)), [len(q[0]) // 3 for q in CZESCI_SCENY]); T = P.reshape(-1, 3, 3); drzewo = BVHTree.FromPolygons(P.tolist(), np.arange(len(P)).reshape(-1, 3).tolist(), all_triangles=True); N = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    oko, cel = np.asarray(oko, float), np.asarray(cel, float); f = (cel - oko) / np.linalg.norm(cel - oko); r = np.cross(f, (0, 0, 1)); r /= np.linalg.norm(r); u = np.cross(r, f); wys = szer * 9 // 16; t = math.tan(math.radians(fov / 2)); K = {}; ile = 0; o = Vector(oko)
    for y in range(wys):
        for x in range(szer):
            d = f + r * ((x + .5) / szer * 2 - 1) * t * szer / wys + u * (1 - (y + .5) / wys * 2) * t; m, _, i, _ = drzewo.ray_cast(o, Vector(d))
            if i is None or N[i] @ d <= 0: continue
            naz = CZESCI_SCENY[nr[i]][1]
            if naz.startswith(('statek', 'pokład', 'platforma')) or naz in ('atlas', 'aquila', 'jacht', 'fregata'): continue
            ile += 1; a = math.atan2(m[0], m[1] + R_); k = (naz, round((math.hypot(m[0], m[1] + R_) - R_) / 40) * 40, round(m[2] / 40) * 40); q = K.setdefault(k, [0, 1e9, -1e9]); q[0] += 1; q[1] = min(q[1], R_ * a); q[2] = max(q[2], R_ * a)
    print(f'{opis}: od tyłu {ile / szer / wys * 100:.2f}% kadru', flush=True)
    for (naz, b, z), (n, a, e) in sorted(K.items(), key=lambda q: -q[1][0])[:9]:
        if n > 8: print(f'    {n:6d} px  {naz:24s} bok {b:6.0f}  z {z:6.0f}  droga {a:+.0f} … {e:+.0f}', flush=True)


CZESCI_SCENY = []
def cycles(probki):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; c = sc.cycles
    if ARG.get('gpu') != '0':
        pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
        for d in pr.devices: d.use = d.type == 'OPTIX'
        c.device = 'GPU'
    c.samples = probki; c.use_adaptive_sampling = True; c.adaptive_threshold = .015; c.adaptive_min_samples = 16; c.time_limit = arg('limit', 25.0)
    c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = ARG.get('gpu') != '0'; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces, c.transparent_max_bounces = 4, 3, 2, 0, 32; c.sample_clamp_indirect = 3.0; c.caustics_reflective = c.caustics_refractive = False; c.use_light_tree = True; c.blur_glossy = 1.0
    sc.view_settings.view_transform = 'Raw'


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True); odc = {q['id']: q for q in RING['odcinki']}[ARG.get('odc', 'PORT')]; kadr = ARG.get('kadr', 'gra'); noc = ARG.get('noc') == '1'; szer = arg('szer', 960); wys = round(szer * 9 / 16)
    s = arg('s', float(odc['szczyt'] - 1200)); s0 = s; przed, za = (float(v) for v in ARG.get('zakres', '6000,26000').split(',')); a, b = s0 - przed, s0 + za; d = Droga(odc); fov = 50.0
    if kadr == 'modul':
        id_ = ARG['modul']; c = czesc(id_); p = c[0]; dodaj(p, c[1], c[2], id_); lo, hi = p.min(0), p.max(0); sr = (lo + hi) / 2; r = np.linalg.norm(hi - lo) / 2; ka, pi_ = math.radians(arg('kat', -35.0)), math.radians(arg('pion', 28.0)); fov = 32.0
        cel = sr + np.array([float(v) for v in ARG.get('cel', '0,0,0').split(',')]); odl = arg('odl', r / math.sin(math.radians(fov / 2)) * .9); oko = cel + odl * np.array([-math.cos(ka) * math.cos(pi_), -math.sin(ka) * math.cos(pi_), math.sin(pi_)])
        if 'moko' in ARG: oko, cel = (np.array([float(v) for v in ARG[k].split(',')]) for k in ('moko', 'mcel')); fov = arg('fov', 60.0)
        for k, n_ in enumerate(filter(None, ARG.get('ciag', '').split(','))):      # sąsiedzi wzdłuż toru: pierwszy stoi też za plecami
            c2 = czesc(n_); dl = round(float(c[0][:, 0].max() - c[0][:, 0].min()) / 473) * 473
            for m_ in ((k + 1), *([-1] if k == 0 else [])): dodaj(c2[0] + np.array([m_ * dl, 0, 0]), c2[1], c2[2], n_)
        if 'tor' in ARG:                                                     # tor=id,od,ile[,z]: szyny pod spodem
            n_, od, ile, *z_ = ARG['tor'].split(','); c2 = czesc(n_); dl = round(float(c2[0][:, 0].max() - c2[0][:, 0].min()) / 236.5) * 236.5
            for k in range(int(ile)): dodaj(c2[0] + np.array([float(od) + k * dl, 0, float(z_[0]) if z_ else 0]), c2[1], c2[2], n_)
        for q in filter(None, ARG.get('plus', '').split(';')):
            n_, *przes = q.split(','); c2 = czesc(n_)
            if c2: dodaj(c2[0] + np.array([float(v) for v in (przes or [0, 0, 0])]), c2[1], c2[2], n_)
    else:
        if ARG.get('pod') != '1': otoczenie(s0, a, b)
        for m in RING['moduly'] + RING['podPokladem']:
            if m['id'] in UKLAD['katalog'] and UKLAD['katalog'][m['id']]['zestaw'] == 'tor' and a < m['s'] < b and ARG.get('uklad') != '0':
                o_ = next((q for q in RING['odcinki'] if q['od'] - 100 < m['s'] < max(q['bokDrogi'][-1][0], q['stopaKolejki']) + 100), odc); stawiaj(m, o_, s0)
        for m in json.loads(ARG.get('dodaj', '[]')): stawiaj(m, odc, s0)
        ok = ARG.get('okret', 'atlas'); n0 = math.floor(s0 / K_)
        if 'tunel' in ARG: tor_glowny(s0, n0 - 3, arg('ile', 14), ARG['tunel'].split(','))
        for q in RING['odcinki']: podpory(q, s0, a, b)
        if kadr == 'glowny': d = DrogaGlowna()
        if kadr == 'gra':
            y = arg('bok', 0.0); trasa.MIEJSCA['tu'] = s0 / 1000; k = trasa.kamera_gry('tu', 0.0, ciasno=0.0, kadr=trasa.KADR_KANALU, y_okretu=y, z=0.0); oko, cel = k['oko'], k['oko'] + k['przod'] * 1000
            if ok != 'brak' and (c := czesc('statek-' + ok)): dodaj(na_ring(s0 + c[0][:, 0], y + c[0][:, 1], c[0][:, 2], s0), c[1], c[2], ok)
        elif kadr in ('zjazd', 'tor', 'glowny'):
            # oko na niskim ramieniu za rufą, `strop` nad osią szyny
            dl = arg('ramie', 3100.0 if ok in ('atlas', 'aquila') else 900.0); strop = arg('strop', 480.0 if kadr == 'zjazd' else 560.0); q = d.punkt(s0 - dl, 0, strop); oko = na_ring(*[np.array([float(v)]) for v in q], s0)[0]; q = d.punkt(s0 + 300, 0, 90.0); cel = na_ring(*[np.array([float(v)]) for v in q], s0)[0]
        if kadr == 'z': oko, cel = (na_ring(*[np.array([float(v)]) for v in ARG[k].split(',')], s0)[0] for k in ('oko', 'cel')); fov = arg('fov', 45.0)
        if ok != 'brak' and kadr != 'gra' or ARG.get('platforma'):
            pl = ARG.get('platforma', ok); s1 = arg('sp', s0); pozycja({'aquila': 'platforma-aquila'}.get(pl, 'platforma-' + pl), s1, d, 0.0, s0, 800 if pl in ('atlas', 'aquila') else 200)
            if ok != 'brak' and kadr != 'gra': pozycja('statek-' + ok, s1, d, {'atlas': 0, 'jacht': -122.4, 'fregata': -173.0, 'aquila': -32.8}.get(ok, 0), s0, 800 if ok in ('atlas', 'aquila') else 200)
    if ARG.get('tyly') == '1': pokaz_tyly()
    if ARG.get('tyly') == 'lista': lista_tylow(oko, cel, fov, s0, ' '.join(f'{k}={v}' for k, v in ARG.items() if k != 'tyly')); return
    print('trójkątów w scenie:', _nr[0], 'brak części:', ZROB.get('brak', '—'), flush=True)
    kol = bpy.context.scene.collection; sl = (-.549, .357, .756); planeta.swiat((-.838, .545, 0), .0032)
    if ARG.get('pod') == '1' and kadr != 'modul': noc = True
    planeta.slonce(kol, sl, .0032, planeta.SLONCE_MOC * (.004 if noc else 1)); w_ = planeta.slonce(kol, (-.35, .80, .48), .35, .02 if noc else .20)
    k = dict(oko=np.asarray(oko, float), przod=(np.asarray(cel, float) - oko) / np.linalg.norm(np.asarray(cel, float) - oko), gora=(0, 0, 1), fov=fov); baza.ustaw_kamere(k, szer, wys); cycles(arg('probki', 24)); bpy.context.view_layer.update()
    WYNIKI.mkdir(parents=True, exist_ok=True); nazwa = ARG.get('nazwa', 'proba'); exr = WYNIKI / f'{nazwa}.exr'; sc = bpy.context.scene; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_mode = 'RGB'; sc.render.filepath = str(exr)
    with Blokada(): bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(str(exr)); im.colorspace_settings.name = 'Non-Color'; px = np.empty(4 * szer * wys, np.float32); im.pixels.foreach_get(px); o = np.nan_to_num(px.reshape(wys, szer, 4)[..., :3], nan=0, posinf=60); wy = srgb(aces(bloom(o)))
    out = bpy.data.images.new('wynik', szer, wys, alpha=False); out.colorspace_settings.name = 'Non-Color'; px[:] = 1; px.reshape(wys, szer, 4)[..., :3] = wy; out.pixels.foreach_set(px); out.filepath_raw = str(WYNIKI / f'{nazwa}.png'); out.file_format = 'PNG'; out.save(); exr.unlink(); print('zapisano', WYNIKI / f'{nazwa}.png', flush=True)


if __name__ == '__main__':
    with LekkaPraca():
        if 'kadry' in ARG:
            wspolne = {k: v for k, v in ARG.items() if k != 'kadry'}
            for w_ in Path(ARG['kadry']).read_text(encoding='utf-8').splitlines():
                if not w_.strip(): continue
                ARG.clear(); ARG.update(wspolne); ARG.update(a.split('=', 1) for a in w_.split()); BEZ.clear(); BEZ.update(filter(None, ARG.get('bez', '').split(','))); CZESCI_SCENY.clear(); _nr[0] = 0; main()
        else: main()
