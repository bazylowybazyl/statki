# -*- coding: utf-8 -*-
# EKSPORT GALERII Z WNĘTRZEM (`tn-hg-*`, umowa tn-1): budowla z generatora, w pasażu wnętrze z `wnetrze.py`.
#
# Eksporter `eksport_tn.py` i generator leżą w `.tmp/blender/` i służą wszystkim budowlom miasta, więc zostają bez zmian.
# Ten skrypt bierze jego tekst i dokłada pięć rzeczy; gdy tekst się zmieni, `wstaw` zatrzyma eksport zamiast go zepsuć:
#   1. wnętrze do modelu z bliska i do bryły dalekiej,
#   2. sklepienie przezroczyste przy szukaniu ścian niewidocznych (inaczej wycina cały pasaż),
#   3. wypiek światła lamp i miękkie normalne zieleni (`rysik.doswietl`),
#   4. opis wnętrza w pliku JSON,
#   5. siatki do podglądu (`podglad=<plik.blend>`).
# Użycie (jeden Blender naraz, 2 wątki):
#   blender --factory-startup -b -t 2 --python scripts/blender/galerie-miasta/eksport.py -- <katalog> ziarno=1 nazwa=tn-hg-104x78-n-z1 [podglad=… ao=0]
import os, sys

TU = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.normpath(os.path.join(TU, '..', '..', '..')); sys.path.insert(0, TU)
ZRODLO = os.path.join(REPO, '.tmp', 'blender', 'miasto-tn', 'eksport_tn.py'); sys.path.insert(0, os.path.join(REPO, '.tmp', 'blender', 'generator-budynkow'))
STALE = dict(typ='hg', L='98.8', G='72.8', klasa='n', rzut='104.5x77.7')
i = sys.argv.index('--') + 1; ARG = dict(a.split('=', 1) for a in sys.argv[i + 1:]); PODGLAD = ARG.pop('podglad', None)
sys.argv[i + 1:] = ['%s=%s' % kv for kv in {**STALE, **ARG}.items()]

import rysik  # noqa: E402
import wnetrze  # noqa: E402
from gb.siatka import Los  # noqa: E402

BUDOWLE = {}
SZKLO_OD = 16.0          # pole tafli sklepienia [m²], od którego strona rysuje prawdziwą szybę (`SZKLO_MIASTA.sklepienie`)


def _wnetrze(S, el, lod):
    p = wnetrze.Pasaz(S, el, Los('wnetrze-galerii', int(ARG.get('ziarno', 1))), bool(lod)); n = len(S.F); p.zbuduj(); BUDOWLE[lod] = p
    print('WNETRZE lod%d: +%d scian, ludzi %d, lamp %d' % (lod, len(S.F) - n, p.osob, len(p.lampy)), flush=True)


def _przezroczysta(f, bm, R):
    w = bm.faces.layers; r = f[w.int.get('rola')] % 32
    return r == R['para'] or (r == R['swietlik'] and f[w.float.get('p0')] * f[w.float.get('p1')] > SZKLO_OD)


def _doswietl(me, rola, par, nazwa):
    p = BUDOWLE[int(nazwa[-1])]; print('SWIATLO %s: doswietlonych %d, zieleni %d wierzcholkow' % ((nazwa,) + rysik.doswietl(me, rola, par, p, p.pole)), flush=True)


def _opis(man):
    p = BUDOWLE[0]; man['wnetrze'] = dict(skrypt='scripts/blender/galerie-miasta', osob=p.osob, lamp=len([l for l in p.lampy if l[5] in (0, 1)]), pietra=[p.z0, p.z1, p.z2])


T = open(ZRODLO, encoding='utf-8').read()
def wstaw(stare, nowe):
    global T
    if T.count(stare) != 1: raise SystemExit('GALERIE BLAD: w eksport_tn.py %d x: %s' % (T.count(stare), stare[:80]))
    T = T.replace(stare, nowe)


a = "ob, el, S, czasy = gra.zbuduj('mieszkalne', L, KLASA, ZIARNO, nazwa='tn_generator', styl=STYL, G=G)\n"; wstaw(a, a + '_wnetrze(S, el, 0)\n')
a = "    _o1, _e1, S1, _c1 = gra.zbuduj('mieszkalne', L, KLASA, ZIARNO, nazwa='tn_daleki', styl=STYL, poziom='daleki', G=G)\n"; wstaw(a, a + '    _wnetrze(S1, _e1, 1)\n')
wstaw("if Lr_ is not None and f[Lr_] % 32 == R['para']]", "if Lr_ is not None and _przezroczysta(f, bm, R)]")
wstaw("geom=[f for f in bm2.faces if f[L2] % 32 == R['para']]", "geom=[f for f in bm2.faces if _przezroczysta(f, bm2, R)]")
a = "    for nm in ('rola', 'id', 'p0', 'p1', 'p2', 'b0', 'b1', 'b2'): me.attributes.remove(me.attributes[nm])\n"; wstaw(a, a + '    _doswietl(me, rola, par, nazwa)\n')
wstaw("    for p_ in me.polygons: p_.use_smooth = False\n", "")          # gładkie ściany o własnych wierzchołkach są płaskie, a własne normalne zieleni zostają
wstaw("nn = int(min(14, max(1, math.ceil(Lm / 3.0))))", "nn = int(min(14, max(2, math.ceil(Lm / 2.2))))")
a = "_c0 = el.domy[0].cechy\n"; wstaw(a, '_opis(man)\n' + a)
exec(compile(T, ZRODLO, 'exec'), dict(__file__=ZRODLO, __name__='__main__', _wnetrze=_wnetrze, _przezroczysta=_przezroczysta, _doswietl=_doswietl, _opis=_opis))

if PODGLAD:
    import bpy
    os.makedirs(os.path.dirname(os.path.abspath(PODGLAD)), exist_ok=True); bpy.data.libraries.write(os.path.abspath(PODGLAD), {bpy.data.objects['lod0'], bpy.data.objects['lod1']}); print('PODGLAD', PODGLAD, flush=True)
