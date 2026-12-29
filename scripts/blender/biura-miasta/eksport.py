# -*- coding: utf-8 -*-
# EKSPORT BIUR TERRA NOVY (`tn-b…`, umowa tn-1): modele z `modele.py` przez wspólny eksporter miasta.
#
# `eksport_tn.py` (`.tmp/blender/miasto-tn/`) zostaje bez zmian: ten skrypt bierze jego tekst, podstawia własne budynki zamiast
# generatora i dokłada szybę, przezroczystość przy szukaniu ścian niewidocznych oraz światło lamp. Gdy tekst się zmieni,
# `wstaw` zatrzyma eksport.
#   blender --factory-startup -b -t 2 --python scripts/blender/biura-miasta/eksport.py -- <katalog> tn-bp-52x26-d-z1 [podglad=<plik.blend>] [ao=0]
import math, os, re, sys, time
from types import SimpleNamespace as Rzecz

TU = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.normpath(os.path.join(TU, '..', '..', '..')); ZRODLO = os.path.join(REPO, '.tmp', 'blender', 'miasto-tn', 'eksport_tn.py')
for p in (os.path.join(REPO, '.tmp', 'blender', 'generator-budynkow'), os.path.join(TU, '..', 'galerie-miasta'), TU): sys.path.insert(0, os.path.normpath(p))
i = sys.argv.index('--') + 1; KAT, NAZWA = sys.argv[i:i + 2]; ARG = dict(a.split('=', 1) for a in sys.argv[i + 2:]); PODGLAD = ARG.pop('podglad', None)

import rysik  # noqa: E402
import spis  # noqa: E402
from gb.siatka import Siatka, Los  # noqa: E402

FUN, KW, RZUT, KLASA, (H0, HP), PIETRA, LUK, BUDZET = spis.MODELE[NAZWA]; TYP, ZIARNO = re.match(r'tn-([a-z]+)-.*-z(\d+)$', NAZWA).groups()
sys.argv[i:] = [KAT] + ['%s=%s' % kv for kv in dict(typ=TYP, L=RZUT[0], G=RZUT[1], klasa=KLASA, ziarno=ZIARNO, nazwa=NAZWA, rzut='%sx%s' % RZUT, styl='terranova-biura', **ARG).items()]
ROLE = {'okladzina', 'zloto', 'grafit', 'dach', 'nawierzchnia', 'panel-pv', 'urzadzenia', 'drzwi', 'okno-biuro', 'okno', 'swiatlo', 'szyba'}; BUDOWLE = {}


def _zlote_linie(S, szer=.6):
    """Bryła daleka: złota linia światła jest z wysoka cieńsza niż piksel i rozpada się na migające kropki. Tu ma `szer` m i świeci o tyle słabiej,
    więc światła jest tyle samo, ale linia zostaje ciągła. Szerokie złote płaszczyzny (kopuły) bez zmian."""
    stary = S.wielokat

    def wielokat(pts, mat, **kw):
        if mat == 'zloto' and len(pts) == 4:
            a, b = math.dist(pts[0], pts[1]), math.dist(pts[1], pts[2]); w = min(a, b)
            if .02 < w < .35 and max(a, b) > 1.2:
                k = (szer / w - 1) / 2; odsun = lambda p, q: tuple(p[i] + (p[i] - q[i]) * k for i in range(3)); P = [tuple(p) for p in pts]; i = 0 if a < b else 1
                for u, v in ((i, i + 1), ((i + 2) % 4, (i + 3) % 4)): P[u], P[v] = odsun(P[u], P[v]), odsun(P[v], P[u])
                return stary(P, 'swiatlo', barwa=(.94, .72, .42), par=(1.5 * w / szer / 5, .3, 2.0))
        return stary(pts, mat, **kw)
    S.wielokat = wielokat


def _zbuduj(*_, nazwa=None, poziom=None, **__):
    t = time.time(); S = Siatka(); S.role = ROLE; S.FID = []; S.daleka = poziom == 'daleki'; lod = int(S.daleka); (_zlote_linie(S) if lod else None); m = spis.Wysoki(S, Los('biura-tn', NAZWA), S.daleka); FUN(m, **KW); BUDOWLE[lod] = m
    print('BIURO lod%d: %d scian, ludzi %d, sal %d, lamp %d' % (lod, len(S.F), m.osob, len(m.sale), len(m.lampy)), flush=True)
    return Rzecz(hide_render=True, name='brak'), Rzecz(L=RZUT[0], G=RZUT[1], domy=[Rzecz(h0=H0, hp=HP, pietra=PIETRA, cechy={})]), S, {'siatkaMs': round((time.time() - t) * 1000)}


GRA = Rzecz(zbuduj=_zbuduj, opis=lambda ob, el, S, cz: dict(trojkaty=sum(len(f) - 2 for f in S.F), materialy=len(S.mat), domy=1, kondygnacje=PIETRA, porty=[], podium=None, detal=2, budzet=list(BUDZET)))


def _przezroczysta(f, bm, R): w = bm.faces.layers; return f[w.int.get('rola')] % 32 in (R['para'], R['szyba'])
def _dlugie(bm, od=2.0):
    F = [f for f in bm.faces if max(v.co.x for v in f.verts) - min(v.co.x for v in f.verts) > od]; E = {e for f in F for e in f.edges}; V = {v for f in F for v in f.verts}
    return list(V) + list(E) + F


def _doswietl(me, rola, par, nazwa): p = BUDOWLE[int(nazwa[-1])]; print('SWIATLO %s: doswietlonych %d, zieleni %d wierzcholkow' % ((nazwa,) + rysik.doswietl(me, rola, par, p, p.pole)), flush=True)
def _opis(man): p = BUDOWLE[0]; man['ciecie'] = 4.0 if LUK else 0; man['wnetrze'] = dict(skrypt='scripts/blender/biura-miasta', osob=p.osob, sal=len(p.sale), lamp=len(p.lampy))


T = open(ZRODLO, encoding='utf-8').read()
def wstaw(stare, nowe):
    global T
    if T.count(stare) != 1: raise SystemExit('BIURA BLAD: w eksport_tn.py %d x: %s' % (T.count(stare), stare[:80]))
    T = T.replace(stare, nowe)


a = 'from gb import gra, materialy, scena  # noqa: E402\n'; wstaw(a, a + 'gra = _GRA\n')
wstaw("'zar', 'para', 'lampa-ostrz', 'tasma', 'szklo-hali', 'plama', 'pasy')\nR = ", "'zar', 'para', 'lampa-ostrz', 'tasma', 'szklo-hali', 'plama', 'pasy', 'szyba')\nR = ")
a = "STALE = {'zloto'"; wstaw(a, "MAPA['szyba'] = ('szyba', None, par_id)\n" + a)
wstaw("'fk': (30000, 3000)}.get(TYP, (30000, 4000))", "'fk': (30000, 3000)}.get(TYP, _BUDZET)"); wstaw("LUK = TYP in ('pz', 'zg', 'pg', 'sz', 'hz', 'hs')", 'LUK = _LUK')
wstaw("if Lr_ is not None and f[Lr_] % 32 == R['para']]", "if Lr_ is not None and _przezroczysta(f, bm, R)]"); wstaw("geom=[f for f in bm2.faces if f[L2] % 32 == R['para']]", "geom=[f for f in bm2.faces if _przezroczysta(f, bm2, R)]")
a = "    for nm in ('rola', 'id', 'p0', 'p1', 'p2', 'b0', 'b1', 'b2'): me.attributes.remove(me.attributes[nm])\n"; wstaw(a, a + '    _doswietl(me, rola, par, nazwa)\n'); wstaw("    for p_ in me.polygons: p_.use_smooth = False\n", "")
wstaw("nn = int(min(14, max(1, math.ceil(Lm / 3.0))))", "nn = int(min(14, max(2, math.ceil(Lm / 2.2)))) if Lr_ is not None and f[Lr_] % 32 == R['swiatlo'] else int(min(14, max(4, math.ceil(Lm / 1.2))))")          # gęste próby ścian: listwa albo okno zasłaniało wszystkie punkty i z muru znikały trójkąty
wstaw("geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-4, plane_co=", "geom=_dlugie(bm, 2.0 if CIECIE < 5 else 9.0), dist=1e-4, plane_co=")          # łuk drogi gnie długie ściany; mebel, człowiek i liść zostają w całości
wstaw("    if LUK: nc = tnij(bm)\n", "    CIECIE = 4.0 if lod == 0 else 8.0          # z daleka łuk drogi nie potrzebuje gęstego cięcia\n    if LUK: nc = tnij(bm)\n")
a = "_c0 = el.domy[0].cechy\n"; wstaw(a, '_opis(man)\n' + a)
exec(compile(T, ZRODLO, 'exec'), dict(__file__=ZRODLO, __name__='__main__', _GRA=GRA, _BUDZET=BUDZET, _LUK=LUK, _przezroczysta=_przezroczysta, _dlugie=_dlugie, _doswietl=_doswietl, _opis=_opis))

if PODGLAD:
    import bpy
    os.makedirs(os.path.dirname(os.path.abspath(PODGLAD)), exist_ok=True); bpy.data.libraries.write(os.path.abspath(PODGLAD), {bpy.data.objects['lod0'], bpy.data.objects['lod1']}); print('PODGLAD', PODGLAD, flush=True)
