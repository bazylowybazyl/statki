# MIASTO ROZRYWKI · odlew budynków ze wspólnego stylu (docs/nowa-gra/STYL-miasto-rozrywki.md) do plików npz dla sceny układu.
# Czyta moduły zespołów z koncepcje/rozrywka-budynki (nic tam nie zmienia): gotowy budynek, a gdy go nie ma albo się nie wczyta, bryłę wstępną.
#   blender -b --factory-startup --python-exit-code 1 --python wzory_styl.py -- [tylko=wir,oko]
# Wynik: .tmp/miasto-rozrywki/projekt/wzory/<id>.npz — v, c, n na narożnik trójkąta (metry, kod w alfie), drzewa n × 10, zrodlo.
import importlib
import math
import sys
import traceback
from pathlib import Path
import numpy as np

STUDIO = Path(__file__).resolve().parents[1] / 'rozrywka-budynki'
ARG = dict(a.split('=', 1) for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []) if '=' in a); sys.argv = sys.argv[:1] + ['--', 'pomiar=1']
sys.dont_write_bytecode = True; sys.path.insert(0, str(STUDIO))
import wspolne_studio as S                                                   # noqa: E402  (ustawia pustą scenę i ścieżki)
import elementy as E                                                         # noqa: E402
import bryly_miasta as B                                                     # noqa: E402
KAT = S.baza.REPO / '.tmp/miasto-rozrywki/projekt/wzory'
GOTOWE = dict(perla=('hotel_perla', {}), wachlarz=('wachlarz', {}), manta=('terminal_manta', dict(statki=False)), cien=('wieza_cien', dict(teren='dol')), kaskada=('hotel_kaskada', {}), stepka=('klub_stepka', {}),
              fala0=('fala', dict(odmiana=0)), fala1=('fala', dict(odmiana=1)), fala2=('fala', dict(odmiana=2)), fala3=('fala', dict(odmiana=3)), lisc0=('willa_lisc', dict(odmiana=0)), lisc1=('willa_lisc', dict(odmiana=1)), lisc2=('willa_lisc', dict(odmiana=2)), krople0=('krople', dict(odmiana=0)), krople1=('krople', dict(odmiana=1)),
              lodzik=('lodzik', {}), wir=('wir', {}), zagiel=('hotel_zagiel', {}), bukszpryt=('bukszpryt', {}), oko=('oko', dict(statki=False)), grzywacz=('grzywacz', {}), meduza=('meduza', {}), siec=('targ_siec', dict(odmiana=0)), siec1=('targ_siec', dict(odmiana=1)), skrytka=('magazyn_skrytka', dict(odmiana=0)), podszewka0=('dolne_podszewka', dict(odmiana=0)), podszewka1=('dolne_podszewka', dict(odmiana=1)), podszewka2=('dolne_podszewka', dict(odmiana=2)))
BRYLY = dict(wachlarz=B.wachlarz, lodzik=B.lodzik, wir=B.wir, zagiel=B.zagiel, kaskada=B.kaskada, manta=B.manta, bukszpryt=B.bukszpryt, oko=B.oko, grzywacz=B.grzywacz, meduza=B.meduza, cien=B.cien, stepka=B.stepka, siec=B.siec, skrytka=lambda: B.skrytka(0, True),
             plaza0=lambda: plaza(0), plaza1=lambda: plaza(1), plaza2=lambda: plaza(2), bulwar0=lambda: bulwar(0), bulwar1=lambda: bulwar(1), podszewka0=lambda: B.podszewka(0, 0), podszewka1=lambda: B.podszewka(0, 1), podszewka2=lambda: B.podszewka(0, 2), krople0=B.krople, **{f'fala{i}': (lambda i=i: B.fala_wieza(0, 0, (290, 420, 520, 640)[i], (44, 48, 50, 56)[i], i * 1.1)) for i in range(4)}, **{f'lisc{i}': (lambda i=i: B.willa(0, 0, 0, i)) for i in range(3)})
EKR = np.array([(.010, .045, .085), (.05, .30, .36), (.75, .20, .13), (.95, .48, .20), (.05, .30, .36)])


def plaza(o):
    """Kawałek plaży 60 × 36 m: rzędy parasoli z leżakami, co drugi moduł bar pod strzechą. Ludzi stawia `wzory.tlum`."""
    g = E.los(71, o); X, Y = np.meshgrid(np.arange(-27, 28, 6.0), np.arange(-15, 16, 6.0)); X, Y = X.ravel() + g.uniform(-.6, .6, X.size), Y.ravel() + g.uniform(-.6, .6, X.size); m = g.random(len(X)) < .72; X, Y = X[m], Y[m]; P = np.column_stack([X, Y, 0 * X]); E.parasole(P, 2.3, 2.5, ((0, 1), (0, 2), (0, 3))[o % 3], 3 + o, 8); E.lezaki(P + (-1.2, .8, 0), 1.57, E.TKANINA[0]); E.lezaki(P + (1.2, .8, 0), 1.57, E.TKANINA[0])
    if o == 1: E.N.obrotowa(0, -14, [(0, 5.0, E.DREWNO), (1.1, 5.0, E.DREWNO), (1.1, 3.4, E.SALA), (3.4, 3.4, E.CIEPLA), (3.5, 6.4, E.PIASKOWIEC), (6.4, .4, E.PIASKOWIEC)], 14)


def bulwar(o):
    """Kawałek promenady 60 × 20 m: białe donice z palmami, ławki, stragany z markizami, lampy. Ludzi stawia `wzory.tlum`."""
    g = E.los(72, o); E.palma_w_donicy(np.array([(x, y, 0) for x in (-24, -8, 8, 24) for y in (-7.5, 7.5)], float), (9, 14), 4 + o, 1.9); [E.stragan(x, -2.5 + 5 * (i % 2), 0, 1.57 * (i % 2) * 2, i + o, 5.0) for i, x in enumerate((-17, -1, 16)) if (i + o) % 2]
    for x in (-29, -14.5, 0, 14.5, 29): E.R.rura([(x, 9.4, 0), (x, 9.4, 6.4)], (.22, .12), E.BIEL, 6, (False, False)); E.lampion((x, 9.4, 6.9), .62)
    for x in (-20, -4, 12): E.N.pudlo(x, x + 5, 5.2, 6.4, 0, .55, E.BIEL); E.N.pudlo(x, x + 5, 6.2, 6.5, .55, 1.2, E.DREWNO)


def odlej(id_, czesci, zrodlo):
    V, C, N, D = [], [], [], []
    for o in czesci:
        q, m = S.rozdziel_drzewa(o); D.append(m)
        if not len(q.data.vertices): continue
        v, c, n = S._tablice(q); c = c.copy()
        if o.get('ekran'): k = ((v[:, 0] + v[:, 1]) / 37 + np.sin(v[:, 2] / 9) * .6) % len(EKR); i = k.astype(int); f = (k - i)[:, None]; c[:, :3] = EKR[i] * (1 - f) + EKR[(i + 1) % len(EKR)] * f; c[:, 3] = .81
        V.append(v); C.append(c); N.append(n)
    V, C, N, D = np.concatenate(V), np.concatenate(C), np.concatenate(N), np.concatenate(D); KAT.mkdir(parents=True, exist_ok=True); np.savez(KAT / f'{id_}.npz', v=V.astype('f4'), c=C.astype('f4'), n=N.astype('f4'), drzewa=D.astype('f4'), zrodlo=zrodlo); print(f'ODLEW {id_}: {len(V) // 3} trójkątów, {len(D)} drzew, {np.round(V.min(0))} … {np.round(V.max(0))}, {zrodlo}', flush=True)


def main():
    tylko = [q for q in ARG.get('tylko', '').split(',') if q]
    for id_ in dict.fromkeys([*GOTOWE, *BRYLY]):
        if tylko and id_ not in tylko: continue
        zrobione = False
        if id_ in GOTOWE and ARG.get('bryly') != '1':
            nazwa, par = GOTOWE[id_]
            try: E.LAMPY.clear(); E.EKRANY.clear(); m = S.wczytaj(nazwa); par = dict(par); t = par.pop('teren', m.OPIS.get('teren', 'taras')); odlej(id_, m.zbuduj(teren=t, **par), f'gotowy: {nazwa}.py'); zrobione = True
            except (Exception, SystemExit): traceback.print_exc(); S.E.R.B.__init__() if hasattr(S.E.R.B, 'c') else None
        if not zrobione and id_ in BRYLY:
            try: E.LAMPY.clear(); E.EKRANY.clear(); BRYLY[id_](); odlej(id_, [E.czesc('Bryła · ' + id_)] + E.zamknij_ekrany(), 'bryła wstępna')
            except Exception: traceback.print_exc()


from blokada import MiejsceBudowy                                              # noqa: E402  (jeden Blender z dużą sceną naraz na całym komputerze)
with MiejsceBudowy(): main()
