# ZŁOŻENIE LEWEJ STRONY W SCENIE RINGU do obrazów: moduły stoją tam, gdzie stawia je układ gry (`lewa21.js` przez dane_obrazow.mjs). Rzeczy innych właścicieli
# (szyny, windy, wykop, portal, statki) biorą się z gotowych plików gry po `dane_obrazow.mjs`, tylko pokład jest tu zastępczy, bo w grze liczy go shader.
import json
import math
import os
from pathlib import Path
import numpy as np
import bpy
import barwy_lewa as B
B.do_obrazow()
import scena                                                                    # styk z Blenderem z zestawu dworca
import siatka
from siatka import A, PI, Bufor
from barwy_lewa import *
import czesci
import drzewa_obrazki as DO

REPO = next(p for p in Path(__file__).resolve().parents if (p / '.git').exists())
import blokada
GLOWNE = blokada.wspolne_repo(REPO)
PLIK_UKLADU = GLOWNE / '.tmp/lewa21/obrazy.json'                                # robi go dane_obrazow.mjs
UKLAD = json.loads(PLIK_UKLADU.read_text(encoding='utf-8')) if PLIK_UKLADU.exists() else {}
SUROWE = GLOWNE / '.tmp/lewa21/raw'
BEZ = set(filter(None, os.environ.get('LEWA_BEZ', '').split(',')))             # moduły pominięte w próbie, np. LEWA_BEZ=parking-s
STAN = {'x0': 0.0, 'x1': 5676.0}
_wz = {}


def z_gry(plik, siatka_='poziom0', kat=None):
    """Siatka z pliku gry (po `dane_obrazow.mjs`) jako obiekt z barwą i kodem."""
    k = f'{plik}:{siatka_}'
    if k in _wz: return _wz[k]
    kat = kat or SUROWE; o = json.loads((kat / f'{plik}.json').read_text(encoding='utf-8')).get(siatka_)
    if not o: return None
    b = (kat / f'{plik}.bin').read_bytes(); t = lambda q: np.frombuffer(b, '<f4' if q[3] == 'f4' else '<u4', q[1] * q[2], q[0]).reshape(-1, q[2]) if q[3] == 'f4' else np.frombuffer(b, '<u4', q[1], q[0])
    import baza
    P, N, C, I = t(o['p']), t(o['n']), t(o['c']).copy(), t(o['idx'])
    me = baza.siatka(k, P, I, [('Color', 'FLOAT_COLOR', C)], baza.material_kodow(), plaskie=False); me.normals_split_custom_set_from_vertices(N.tolist())
    _wz[k] = bpy.data.objects.new(k, me); return _wz[k]


def statek(id_, lakier):
    """Mały statek z zestawu gry w podanym malowaniu: kod .52 niesie wybór barwy (r / g) i zacienienie (g), barwy są w opisie zestawu."""
    k = f'{id_} lakier {lakier}'
    if k in _wz: return _wz[k]
    import baza
    L = UKLAD['lakiery'][lakier]; o = z_gry(id_); me = o.data.copy(); a = me.attributes['Color'].data; c = np.empty(4 * len(a), 'f4'); a.foreach_get('color', c); c = c.reshape(-1, 4); w = np.abs(c[:, 3] - .52) < .01
    u = np.clip(c[w, 0] / np.maximum(c[w, 1], .004), 0, 1)[:, None]; c[w, :3] = (np.array(L['a']) * (1 - u) + np.array(L['b']) * u) * c[w, 1:2]; c[w, 3] = .035; a.foreach_set('color', c.ravel()); _wz[k] = bpy.data.objects.new(k, me); return _wz[k]


def gieta(plik, x0, dl, z):
    """Kawałek szyny położony na profilu zjazdu: w grze gnie go shader, tu przesunięte wierzchołki. `z(x)` — wysokość osi w miejscu x sceny."""
    k = f'{plik} gięta {x0:.0f}'
    if k in _wz: return _wz[k]
    o = z_gry(plik); me = o.data.copy(); n = len(me.vertices); p = np.empty(3 * n, 'f4'); me.vertices.foreach_get('co', p); p = p.reshape(-1, 3); s = dl / np.ptp(p[:, 0]); p[:, 0] *= s; p[:, 2] += np.array([z(x0 + v) for v in p[:, 0]]); me.vertices.foreach_set('co', p.ravel()); me.update(); _wz[k] = bpy.data.objects.new(k, me); return _wz[k]


def wzor(nazwa, robi):
    if nazwa not in _wz: _wz[nazwa] = scena.obiekt(nazwa, robi(), 1)
    return _wz[nazwa]


def stawiaj(baza, nazwa, o, poz, kat=None, skala=None):
    """Instancje w układzie miejsca: poz (n, 3) = x po łuku, bok, z; kat — obrót wokół pionu [rad]."""
    if o is None or not len(poz): return
    poz = np.asarray(poz, float); P = np.array([baza.punkt(*p) for p in poz]); a = -poz[:, 0] / baza.trasa.R_RINGU + (0 if kat is None else np.asarray(kat))
    q = np.column_stack([np.cos(a / 2), 0 * a, 0 * a, np.sin(a / 2)])
    if o.name not in baza._kolekcja('Wzory').objects: baza._kolekcja('Wzory').objects.link(o)
    return baza.instancje(nazwa, o, P, q, skala, None, baza.kolekcja_koncepcji())


# ── Zastępstwa rzeczy innych właścicieli ──
def poklad(x0, x1, dziury):
    """Pokład: płyty 59 m z mosiężnymi listwami, grafitowe pasy dróg; w dziurach nic."""
    b = Bufor(); dx = 59.125; z = -842.0; ys = np.unique(np.concatenate([np.arange(1950, 10600, 62.0), [2350, 3450, 4200, 5200, 5400, 8500, 10200, 10600]])); xs = np.arange(x0, x1 - 1, dx); r = np.random.default_rng(4)
    a, c = np.meshgrid(xs + dx / 2, (ys[:-1] + ys[1:]) / 2, indexing='ij'); ya, yb = np.broadcast_to(ys[:-1], a.shape), np.broadcast_to(ys[1:], a.shape); w = np.ones(a.shape, bool)
    for q in dziury: w &= ~((a > q[0]) & (a < q[1]) & (c > q[2]) & (c < q[3]))
    a, c, ya, yb = a[w], c[w], ya[w], yb[w]; los = r.random(len(a)); m = np.where(los < .16, PLYTA_S, PLYTA); m = np.where((c > 9300) & (c < 9700), PLYTA_C, m); m = np.where((c > 5200) & (c < 5400), PLYTA_S, m)
    P = np.stack([np.column_stack([a - dx / 2, ya, 0 * a + z]), np.column_stack([a + dx / 2, ya, 0 * a + z]), np.column_stack([a + dx / 2, yb, 0 * a + z]), np.column_stack([a - dx / 2, yb, 0 * a + z])], 1); b.kw(P, m)
    for g, s, mm in [(1956, 2, MOSIADZ), (2340, 3, MOSIADZ), (3460, 3, MOSIADZ), (4190, 2, MOSIADZ), (5205, 2, MOSIADZ), (5395, 2, MOSIADZ), (8500, 3, BURSZTYN), (10200, 3, BURSZTYN), (9300, 2, MOSIADZ), (9700, 2, MOSIADZ)]: b.kw([[(x0, g - s, z + .6), (x1, g - s, z + .6), (x1, g + s, z + .6), (x0, g + s, z + .6)]], mm)
    for x in np.arange(x0 + 118.25, x1, 236.5): b.kw([[(x - .8, 8520, z + .5), (x + .8, 8520, z + .5), (x + .8, 10180, z + .5), (x - .8, 10180, z + .5)]], MOSIADZ_C)
    x = np.arange(x0 + 60, x1, 118.25); b.kw(np.array([[-20, -3, 0], [20, -3, 0], [20, 3, 0], [-20, 3, 0]])[None] + np.column_stack([x, 0 * x + 9500, 0 * x + z + .8])[:, None], BURSZTYN)
    return b


def lawa(x0, x1): b = Bufor(); b.pudlo(x0, x1, 4560, 4840, -842, -796, PLYTA_S, 'z-', 6); return b


def zjazd(profil, szczyt):
    """Wysokość osi szyny w miejscu x sceny (wzór z umowy, punkt 5.1; sam zjazd w dół, bez dolnego łuku, bo leży pod pokładem)."""
    p = UKLAD['profileZjazdu'][profil]; G = lambda t: 0 if t <= 0 else t - .5 if t >= 1 else t ** 3 - t ** 4 / 2; return lambda x: p['z0'] - p['m'] * p['L1'] * G((x - szczyt) / p['L1'])


def zbuduj(miejsce, baza):
    q = UKLAD; s0 = baza.MIEJSCA[miejsce] * 1000; X0, X1 = STAN['x0'], STAN['x1']
    if os.environ.get('LEWA_PRZED') == '1': return
    baza.wytnij(X0 - 1, X1 + 1, 1655, 12600, -835, 3000, 'pokład lewy'); baza.wytnij(X0, X1, 1320, 1655, -670, -380, 'nabrzeże')
    for o in q['otwory']:
        if 'wykop' in o['rodzaj'] and X0 < o['od'] - s0 < X1: baza.wytnij(o['od'] - s0, o['do'] - s0 + (900 if o['rodzaj'] == 'wykop' else 400), o['b0'], o['b1'], -4200, -836, 'wykop')
    k = getattr(baza.S, 'kadr', None); oko = np.array(k[0]['oko'], float) if k else A(0, 0, 1600)
    grupy = {}
    for w in q['moduly']:
        x = w['s'] - s0
        if not X0 - 200 < x < X1 + 200 or w['przeslo'] < -8 or w['przeslo'] > -6 or w['id'] in BEZ: continue
        grupy.setdefault((w['id'], w['odmiana'], w['zwrot']), []).append((x, w['bok'], 0.0, w['dl']))
    for (id_, odm, zw), miejsca in grupy.items():
        M = np.array(miejsca); poz = M[:, :3]
        if id_ in czesci.CZESCI:
            d = np.linalg.norm(poz + A(0, 3500, -700) - oko, axis=1); blisko = d < 1e9
            if os.environ.get('LEWA_GRA'): o = z_zestawu(id_, int(os.environ['LEWA_GRA']), GLOWNE / '.tmp/lewa21/raw-lewa'); stawiaj(baza, f'{id_} {odm} {zw}', o, poz, None, np.tile((zw, 1, 1), (len(poz), 1))); drzewa(baza, f'{id_} {odm} {zw}', czesci.CZESCI[id_](2, odm), poz, zw); continue
            o = wzor(f'{id_} {odm} {zw}', lambda: (lambda b: b.lustro() if zw < 0 else b)(DO.bez_koron(B.bez_ekranow(czesci.CZESCI[id_](2, odm))))); stawiaj(baza, f'{id_} {odm} {zw}', o, poz[blisko]); drzewa(baza, f'{id_} {odm} {zw}', czesci.CZESCI[id_](2, odm), poz, zw)
        elif id_ == 'szyny-zejscie': stawiaj(baza, id_, z_gry('szyny-zejscie'), poz)
        elif id_ in ('szyny-poklad', 'szyny-rampa-wysoka', 'szyny-rampa', 'lacznica-szyna', 'szyna-kolejki'):
            kol = id_ in ('lacznica-szyna', 'szyna-kolejki'); od = next(o for o in q['odcinki'] if o['id'] == 'PORT'); z = zjazd('kolejki' if kol else od['profil'], (od['front'] if kol else od['szczyt']) - s0)
            for x, y, _, dl in M: o = gieta(id_, x, dl, z); stawiaj(baza, f'{id_} {x:.0f}', o, [(x, y, 0)])
        elif id_ in ('winda-gracza', 'winda-statkow'): stawiaj(baza, id_, z_gry(id_), poz); stawiaj(baza, id_ + ' pomost', z_gry(id_ + '-pomost'), poz)
        elif id_ == 'portal-zjazdu': stawiaj(baza, id_, z_gry('portal-stromy'), poz)
        elif id_ in ('wykop-stromy', 'wykop-kolejki'): stawiaj(baza, id_, z_gry(id_), poz)
    dz = [(o['od'] - s0, o['do'] - s0, o['b0'], o['b1']) for o in q['otwory'] ]
    postaw = lambda n, b: stawiaj(baza, n, wzor(n, lambda: b), [(0, 0, 0)])
    postaw('Pokład (zastępczy)', poklad(X0, X1, dz)); postaw('Ława', lawa(600, 3835))
    od = next(o for o in q['odcinki'] if o['id'] == 'PORT')
    ruch(baza, od, s0); statki_na_lozach(baza, q, s0, X0, X1)


def drzewa(baza, nazwa, bufor, poz, zw):
    """Drzewa modułu jako obrazki zwrócone do kamery, tak jak w grze."""
    if not bufor.drzewa or os.environ.get('LEWA_DRZEWA') == '0': return
    k = getattr(baza.S, 'kadr', None); oko = k[0]['oko'] if k else (0, 0, 1600)
    DO.wstaw(baza.kolekcja_koncepcji(), [(*baza.punkt(p[0] + x * zw, p[1] + y, p[2] + z), h, r, g) for p in poz for x, y, z, h, r, g in bufor.drzewa], oko, 'Drzewa ' + nazwa)


def ruch(baza, od, s0):
    """Platforma Atlasa na miejscu wsiadania i kolejka pięciu statków na szynie."""
    if 'ruch' in BEZ: return
    import statki
    stawiaj(baza, 'Platforma Atlasa', z_gry('platforma-atlas'), [(od['slot0'] - s0, 2900, 0)])
    x = od['front'] - s0
    for n, dl in (('liniowiec', 634), ('jacht', 564), ('niszczyciel', 400), ('fregata', 306), ('kurier', 212)):
        x -= dl / 2; stawiaj(baza, f'Kolejka platforma {n}', z_gry(f'platforma-{n}'), [(x, 4700, -410)]); o = statki.wczytaj(n); w = statki.wymiary(n); dol = float(w[0][2]) if np.ndim(w[0]) else -w[2] / 2
        stawiaj(baza, f'Kolejka {n}', o, [(x, 4700, -410 - 150 - dol)]); x -= dl / 2 + 110


def statki_na_lozach(baza, q, s0, X0, X1):
    """Zajęte łoża parkingu PORT: jacht i kurier z gry, reszta z zestawu małych statków."""
    if 'statki' in BEZ: return
    import statki
    n = {}
    for w in q['loza']:
        if not w['zajete']: continue
        s = UKLAD['statki'][w['model']]; n.setdefault((s['id'], w['lakier']), []).append((w['s'] - s0, w['bok'], w['z'], w['kurs'], s))
    for (id_, lak), l in n.items():
        P = np.array([v[:3] for v in l]); kat = np.array([v[3] for v in l]); s = l[0][4]
        if id_ in ('jacht', 'kurier'): o = statki.wczytaj(id_); g = statki.wymiary(id_); P[:, 2] -= float(g[0][2]) if np.ndim(g[0]) else -g[2] / 2
        else: o = statek(id_, lak)
        stawiaj(baza, f'Łoże {id_} {lak}', o, P, kat)


def z_zestawu(id_, poziom, kat):
    """Moduł wczytany z gotowego pliku gry: bryły poziomu, linie, okręgi, lampa, szyby i ekrany jako jedna siatka (kontrola eksportu i poziomów)."""
    k = f'gra {id_} {poziom}'
    if k in _wz: return _wz[k]
    import baza
    o = json.loads((kat / f'{id_}.json').read_text(encoding='utf-8')); b = (kat / f'{id_}.bin').read_bytes(); t = lambda q: np.frombuffer(b, '<f4', q[1] * q[2], q[0]).reshape(-1, q[2]); P, N, C, I, od = [], [], [], [], 0
    for s in (f'poziom{poziom}', f'linie{poziom}', f'kregi{poziom}', f'lampa{poziom}', *(('szklo0', 'ekrany') if poziom == 0 else ('szklo0',) if id_ == 'hala' and poziom == 1 else ())):
        if s not in o: continue
        q = o[s]; n = t(q['n']).copy(); c = t(q['c']).copy(); i = np.frombuffer(b, '<u4', q['idx'][1], q['idx'][0]).reshape(-1, 3)
        if s[:5] in ('linie', 'kregi'): n[:] = (0, 0, 1)
        if s == 'ekrany': c[:] = (.008, .018, .034, 0)
        P.append(t(q['p'])); N.append(n); C.append(c); I.append(i + od); od += len(n)
    P, N, C, I = map(np.concatenate, (P, N, C, I)); me = baza.siatka(k, P, I.ravel(), [('Color', 'FLOAT_COLOR', C)], baza.material_kodow(), plaskie=False); me.normals_split_custom_set_from_vertices(N.tolist()); _wz[k] = bpy.data.objects.new(k, me); return _wz[k]
