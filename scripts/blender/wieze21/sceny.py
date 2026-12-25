# SCENY DO RENDERÓW: co stoi i skąd patrzymy. Każda oddaje { rzeczy: [(klucz, bufor albo funkcja, macierz 4 × 4)], ujecia: { nazwa: (oko, cel, kąt pionowy [, proporcja, szerokość]) } }.
import json
from pathlib import Path
import numpy as np
from pomoc import *
import kula as K
import baszta as BA
import mur as MU


def przesun(x=0, y=0, z=0): M = np.eye(4); M[:3, 3] = x, y, z; return M
def rz(a): c, s = np.cos(a), np.sin(a); M = np.eye(4); M[:2, :2] = [[c, -s], [s, c]]; return M
def rx(a): c, s = np.cos(a), np.sin(a); M = np.eye(4); M[1:3, 1:3] = [[c, -s], [s, c]]; return M
def ry(a): c, s = np.cos(a), np.sin(a); M = np.eye(4); M[0, 0], M[0, 2], M[2, 0], M[2, 2] = c, s, -s, c; return M
def gora(alfa, eps): return rz(-alfa * G) @ rx(eps * G)
def dol(alfa, eps): return ry(PI) @ rz(alfa * G) @ rx(-eps * G)


def kule(det, arg):
    """Trzy kule i działko obok siebie, każda w kilku zwrotach."""
    r = []; R = 450
    for i, (al, ep) in enumerate(((0, 0), (-50, 8), (-90, 0), (180, 0), (140, 20), (-35, 60))): x = (i % 3) * 1500; z = -(i // 3) * 1300; r.append(('kula-wielka', lambda: K.kula('wielka', det), przesun(x, 0, z) @ gora(al, ep))); r.append(('jarzmo-wielkie', lambda: K.jarzmo('wielka', det), przesun(x, 0, z) @ gora(al, 0)))
    for i, (n, s) in enumerate((('srednia', 250), ('mala', 130), ('dzialko', 90))):
        for j, al in enumerate((-40, 130)): r.append((f'kula-{n}', lambda n=n: K.kula(n, det), przesun(4700 + j * 620, 0, 250 - i * 620) @ gora(al, 5)))
    return dict(rzeczy=r, ujecia={'kule': ((1500, 9000, 900), (1900, 0, -650), 17, .5, 1800), 'kula-przod': ((900, 2200, 500), (0, 0, 0), 26), 'kula-bok': ((2400, 1500, 500), (1500, 0, 0), 26), 'kula-tyl': ((3900, 1900, 700), (3000, 0, 0), 26), 'kule-male': ((5000, 3600, 500), (5000, 0, -350), 30)})


def wieza(rodzaj, det, x=0.0, y=0.0, kurs=0.0, katy=None):
    """Cała wieża: baszta, kule, jarzma i działka. katy: {gniazdo: (α, ε)} w osiach ringu, gniazda G, D, S, dG1, dG2, dD1, dD2."""
    T = BA.RODZAJE[rodzaj]; k = {'G': (25, 8), 'D': (-35, -10), 'S': (-20, 0), 'dG1': (-120, 15), 'dG2': (70, 25), 'dD1': (-60, -20), 'dD2': (130, -15), **(katy or {})}; M0 = przesun(x, y); r = [(f'baszta-{rodzaj}', lambda: BA.baszta(rodzaj, det), M0 @ rz(-kurs * G))]; zg = T['pod'] + T['h']; zd = 2 * T['zs'] - zg
    roz = {'rog': 'wielka', 'mur': 'srednia', 'molo': 'mala'}[rodzaj]
    for g, z, f in (('G', zg, gora), ('D', zd, dol)):
        r.append((f'kula-{roz}', lambda: K.kula(roz, det), M0 @ przesun(0, 0, z) @ f(*k[g])))
        if rodzaj != 'molo': r.append((f'jarzmo-{roz}', lambda: K.jarzmo(roz, det), M0 @ przesun(0, 0, z) @ f(k[g][0], 0)))
    P = lambda a, d, z: przesun(d * np.sin((kurs + a) * G), d * np.cos((kurs + a) * G), z)
    if T['sciana']: R, od = T['sciana']; n = 'srednia' if rodzaj == 'rog' else 'mala'; s = np.diag([R / K.ROZMIARY[n][0]] * 3 + [1]); r.append((f'kula-{n}', lambda: K.kula(n, det), M0 @ P(0, od, T['zs']) @ gora(*k['S']) @ s))
    if T['dzialka']:
        R, od, ka = T['dzialka']; s = np.diag([R / 90] * 3 + [1]); h = {'rog': 56, 'mur': 40}[rodzaj]
        for i, a in enumerate(ka): r.append(('dzialko', lambda: K.kula('dzialko', det), M0 @ P(a, od, T['pod'] + h) @ gora(*k[f'dG{i + 1}']) @ s)); r.append(('dzialko', lambda: K.kula('dzialko', det), M0 @ P(a, od, 2 * T['zs'] - T['pod'] - h) @ dol(*k[f'dD{i + 1}']) @ s))
    return r


def rog(det, arg):
    k = lambda alfa, d, z: (*okrag(alfa, d), z); return dict(rzeczy=wieza('rog', det), ujecia={'rog': ((-2700, 6700, -1700), (0, 0, -2371), 46, 1.5, 1000), 'rog-korona': ((-1200, 1900, 350), (0, 100, -620), 38), 'rog-dol': ((-1500, 2300, -5300), (0, 100, -4050), 38), 'rog-trzon': ((500, 1900, -1750), (120, 300, -1900), 42),
        'rog-przod': (k(8, 1950, 120), (0, 0, -360), 38), 'rog-bok': (k(-62, 1950, 160), (0, 0, -370), 38), 'rog-tyl': (k(-138, 1950, 320), (0, 0, -380), 38), 'rog-sciana': (k(-38, 1900, -2050), (*okrag(-6, 640), -2371), 34)})


def mur(det, arg): return dict(rzeczy=wieza('mur', det) + [('konsola-mur', lambda: BA.konsola('mur', det), przesun())], ujecia={'mur': ((-2100, 5400, -1800), (0, 0, -2471), 48, 1.5, 1000), 'mur-korona': ((-700, 1100, -120), (0, 0, -700), 38), 'mur-tyl': ((1900, -1500, 200), (0, -300, -1100), 45), 'mur-spod': ((1500, 900, -5000), (0, -500, -3700), 45)})
def konsole(det, arg):
    """Wsporniki pod trzema wieżami, od dołu."""
    r = wieza('mur', det, 0) + [('konsola-mur', lambda: BA.konsola('mur', det), przesun())] + wieza('mur', det, 3200) + [('konsola-port', lambda: BA.konsola('port', det), przesun(3200))] + wieza('rog', det, 7000) + [('konsola-c03', lambda: BA.konsola('c03', det), przesun(7000))]
    return dict(rzeczy=r, ujecia={'konsola-mur': ((1500, 600, -4900), (0, -800, -3650), 48), 'konsola-port': ((5000, 500, -5000), (3200, -1300, -3650), 48), 'konsola-c03': ((9600, 900, -5300), (7000, -1500, -3650), 48)})


def molo(det, arg): return dict(rzeczy=wieza('molo', det), ujecia={'molo': ((-620, 1500, -700), (0, 0, -930), 42, 1.5, 1000), 'molo-tyl': ((700, -1100, -1400), (0, 0, -930), 42)})


def dookola(det, arg):
    """Wielka kula z dwunastu stron: z żadnej nie może wyglądać jak oko, twarz ani ptak. Druga klatka to samo z daleka (ok. 60 px na kulę)."""
    r = []; k = [(-a, e) for e, L in ((0, range(0, 360, 60)), (18, range(30, 390, 60))) for a in L]
    for i, (al, ep) in enumerate(k): M = przesun((i % 6) * 1450, 0, -(i // 6) * 1450); r += [('kula-wielka', lambda: K.kula('wielka', det), M @ gora(al, ep)), ('jarzmo-wielkie', lambda: K.jarzmo('wielka', det), M @ gora(al, 0))]
    return dict(rzeczy=r, ujecia={'dookola': ((3625, 21000, 1500), (3625, 0, -700), 8.6, .36, 1800), 'dookola-male': ((3625, 21000, 1500), (3625, 0, -700), 8.6, .36, 520)})


# ── Kawałek ringu z układu gry: kadłub, pokład, mur, wieże ──
def _uklad():
    """Miejsca wież i elementów muru: `wieze21.json` obok umowy (ten sam układ co w `src/game/ringStocznia/wieze21.js`)."""
    p = next(q for q in (Path(k) / '.tmp/lewa21/ksztalt/skrypty/wieze21.json' for k in Path(__file__).resolve().parents) if q.exists()); return json.loads(p.read_text(encoding='utf-8'))['Ziemia']


def kadlub(wezly, a, c, x0):
    """Lewa połowa kadłuba z pokładem między a i c [m drogi]; barwy z `BARWY_STOCZNI`."""
    b = Bufor(); w = np.array(wezly, float); W = lambda s: np.interp(s, w[:, 0], w[:, 1]); s = np.unique(np.concatenate([[a, c], w[(w[:, 0] > a) & (w[:, 0] < c), 0], np.arange(a, c, 1892.)])); m = [MASZYNA_J, KAD_R, MASZYNA_J, KAD_S, KAD_S, MASZYNA_J, KAD_S, KAD_M, MASZYNA_J]
    P = np.stack([np.column_stack([np.full(10, q - x0), MU.profil(W(q))]) for q in s]); b.siec(P[:, ::-1], np.array(m[::-1])[None].repeat(len(s) - 1, 0)); d = 118.25; n = len(s) - 1
    for i in range(n):
        for y0, y1, mm in ((1950, 3000, PLYTA), (3000, 4300, PLYTA), (4300, 5200, PLYTA), (5200, 5400, PLYTA_C)): b.kw([[(s[i] - x0, y0, -842), (s[i + 1] - x0, y0, -842), (s[i + 1] - x0, y1, -842), (s[i] - x0, y1, -842)]], mm)
        b.kw([[(s[i] - x0, 5400, -842), (s[i + 1] - x0, 5400, -842), (s[i + 1] - x0, W(s[i + 1]), -842), (s[i] - x0, W(s[i]), -842)]], PLYTA); b.kw([[(s[i] - x0, -9000, -4350), (s[i] - x0, 7020 if W(s[i]) > 8899 else np.interp(W(s[i]), [5500, 8900], [5560, 7020]), -4350), (s[i + 1] - x0, 7020 if W(s[i + 1]) > 8899 else np.interp(W(s[i + 1]), [5500, 8900], [5560, 7020]), -4350), (s[i + 1] - x0, -9000, -4350)]], MASZYNA_J)
        b.kw([[(s[i] - x0, 1540, -2700), (s[i + 1] - x0, 1540, -2700), (s[i + 1] - x0, 1540, -790), (s[i] - x0, 1540, -790)][::-1], [(s[i] - x0, 1540, -790), (s[i + 1] - x0, 1540, -790), (s[i + 1] - x0, 1950, -842), (s[i] - x0, 1950, -842)]], [KAD_M, PORCELANA_S])
        b.kw([[(s[i] - x0, -9000, -842), (s[i + 1] - x0, -9000, -842), (s[i + 1] - x0, -1540, -842), (s[i] - x0, -1540, -842)], [(s[i] - x0, -1540, -2700), (s[i + 1] - x0, -1540, -2700), (s[i + 1] - x0, 1540, -2700), (s[i] - x0, 1540, -2700)]], [KAD_M, KAD_S])
    return b


def odcinek(det, a, c, bez=()):
    """Mur i wieże między a i c, z zerem sceny w połowie. Pokład jest zastępczy, reszta to modele tego katalogu."""
    U = _uklad(); x0 = (a + c) / 2; r = [('kadlub', lambda: kadlub(U['wezly'], a - 6000, c + 6000, x0), przesun())]
    for q in U['burta']:
        if not a <= q['s'] <= c or q['id'] in bez: continue
        n, o = q['id'], q['odmiana']; dl = {'rama': 1350, 'slup': 1, 'spod-skos-b': 1892}.get(n, 946); sk = 1 if n in ('rama', 'slup') else q['dl'] / dl; zn = q['zwrot'] or 1
        r.append((f'{n}~{o}' + ('l' if zn < 0 else ''), lambda n=n, o=o, zn=zn: MU.element(n, det, o) if zn > 0 else MU.element(n, det, o).lustro(), przesun(q['s'] - x0, q['bok']) @ rz(q['kat']) @ np.diag([sk, 1, 1, 1])))
    for i, q in enumerate(U['wieze']):
        if not a <= q['s'] <= c: continue
        los = lambda k: (i * 37 * k + 11 * k) % 100 / 100; r += wieza(q['rodzaj'], det, q['s'] - x0, q['bok'], q['kurs'], dict(G=(-70 + 140 * los(3), 12 * los(5)), D=(-60 + 120 * los(7), -25 * los(2)), S=(q['kurs'] - 40 + 80 * los(11), 0)))
        k = _konsola(q, U['wezly'])
        if k: r.append((f'konsola-{k}', lambda k=k: BA.konsola(k, det), przesun(q['s'] - x0, q['bok']) @ rz(-q['kurs'] * G)))
    return r


def _konsola(q, wezly):
    w = np.array(wezly, float); ku = q['bok'] - np.interp(q['s'], w[:, 0], w[:, 1]); return '' if q['rodzaj'] == 'molo' else 'c03' if q['rodzaj'] == 'rog' and ku > 2500 else '' if q['rodzaj'] == 'rog' or ku < 700 else 'mur' if ku < 1500 else 'port'


def sciana(det, arg):
    """Narożnik pełnego brzegu i początek wąskiego muru za przystankiem M2 (km 109…121)."""
    return dict(rzeczy=odcinek(det, 108400, 121000), ujecia={'mur-od-kosmosu': ((-4200, 13800, 1300), (600, 7800, -2100), 40), 'mur-z-bliska': ((3300, 8300, -900), (1700, 5900, -1700), 45), 'mur-lico': ((3000, 9500, -1900), (2900, 5900, -2300), 45), 'mur-spod': ((-1500, 11500, -7200), (1500, 6800, -2900), 45), 'mur-kanal': ((-9200, 60, 1500), (0, 3300, -900), 45), 'mur-z-gory': ((-4000, 3000, 8500), (600, 7600, -1500), 50), 'mur-pod-okapem': ((2950, 6950, -1500), (3600, 5950, -1650), 55), 'mur-spod-blisko': ((2300, 7300, -4300), (3000, 5950, -3300), 55), 'mur-rama': ((3700, 7250, -2050), (3420, 6100, -1950), 50), 'mur-skos': ((1800, 10500, -300), (-1400, 9000, -2000), 45)})


SCENY = dict(kule=kule, dookola=dookola, rog=rog, mur=mur, molo=molo, konsole=konsole, sciana=sciana)
