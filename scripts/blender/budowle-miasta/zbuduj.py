# -*- coding: utf-8 -*-
"""Budowla od skryptu do pliku gry, jednym poleceniem (Pythonem systemowym, Blender startuje sam):

  python scripts/blender/budowle-miasta/zbuduj.py bank posterunek          — do dema/budynki-miasta/tn2 i do spisu
  python scripts/blender/budowle-miasta/zbuduj.py bank proba               — do .tmp/budowle-miasta/proby/gra, bez światła otoczenia, szybko

  python scripts/blender/budowle-miasta/zbuduj.py bank blisko              — poziom „blisko” (gęsta siatka, osobny plik) do modelu, który już jest w grze

Dopisek `szybko` pomija promienie kontroli ścian. Bez `proba` czeka, aż skończy się Blender innej sesji. Kroki: model (źródło w .tmp/budowle-miasta/oddanie), eksport do umowy tn-1, kontrola limitu trójkątów, działki i lewych stron ścian."""
import glob
import json
import os
import re
import subprocess
import sys
import time

TU = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(TU, '..', '..', '..'))
BLENDER = os.environ.get('BLENDER', r'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe')
ODDANIE = os.path.join(REPO, '.tmp', 'budowle-miasta', 'oddanie')


def czekaj_na_kolej(limit=1200):
    """Jeden Blender naraz na cały komputer: czeka, aż skończy się cudzy (najwyżej `limit` s, potem startuje mimo wszystko)."""
    t0 = time.time()
    while time.time() - t0 < limit and 'blender.exe' in subprocess.run(['tasklist', '/FI', 'IMAGENAME eq blender.exe'], capture_output=True, text=True, errors='replace').stdout:
        time.sleep(3)
    if time.time() - t0 > 5:
        print('czekałem na innego Blendera %.0f s' % (time.time() - t0), flush=True)


def blender(skrypt, *arg, **srodowisko):
    w = subprocess.run([BLENDER, '--factory-startup', '-b', *(['-t', '2'] if 'szybko' in sys.argv else []), '--python-exit-code', '1', '--python', skrypt, '--', *arg], cwd=REPO, capture_output=True, text=True, encoding='utf-8', errors='replace',
                       env={**os.environ, **srodowisko})
    if w.returncode:
        sys.exit('BŁĄD %s\n%s' % (os.path.basename(skrypt), (w.stdout + w.stderr)[-3000:]))
    return w.stdout.splitlines()


LIMIT_BLISKO = 40000, 2.8, 240000                           # stała część (wejście, latarnie, ludzie) + na m² ścian i dachów (z lod1), najwyżej na model


def powierzchnia(plik):
    """Pole ścian i dachów bryły dalekiej [m²], bez pary."""
    import numpy as np
    from zloto_wymiar import wczytaj
    A, F = wczytaj(plik)['lod1']
    T = A['POSITION'][F[np.round(A['_ROLA'][F[:, 0], 0]) % 32 != 25]]
    return float(np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1).sum() / 2)


def zbuduj_blisko(skrypty, wy, proba):
    """Poziom „blisko” budowli, które już są w `wy`: ten sam skrypt przy TN_POZIOM=-1, eksport do osobnego pliku."""
    for s in skrypty:
        p = os.path.join(TU, s + '.py')
        n = re.search(r"Budowla\('\d+', '([\w-]+)'", open(p, encoding='utf-8').read()).group(1)
        print('\n'.join(l for l in blender(p, ODDANIE, TN_POZIOM='-1') if l.startswith(('BLISKO', '!!'))))
        blender(os.path.join(REPO, 'scripts', 'blender', 'budowle_osobne_tn.py'), ODDANIE, wy, 'ao=%d' % (not proba), 'probki=48', 'poziom=blisko', 'tylko=' + n)
        plik = os.path.join(wy, 'tn-bo-%s' % n)
        J = json.load(open(plik + '.json', encoding='utf-8'))['blisko']
        wlasny = [json.load(open(q, encoding='utf-8')).get('budzet', {}).get('blisko') for q in glob.glob(os.path.join(ODDANIE, '*-' + n, n + '.json'))]      # drobne modele stawiane setkami mają własny limit
        lim = next((w for w in wlasny if w), None) or min(LIMIT_BLISKO[2], LIMIT_BLISKO[0] + LIMIT_BLISKO[1] * powierzchnia(plik + '.glb'))
        print('%s blisko: %d / %d trójkątów, %.1f MB na karcie%s' % (n, J['trojkaty'], lim, (J['trojkaty'] * 12 + J['wierzcholki'] * 60) / 1e6, '  !! PONAD LIMIT' if J['trojkaty'] > lim else ''))
        if 'szybko' not in sys.argv:
            print('\n'.join(l for l in blender(os.path.join(TU, 'lewe_strony.py'), plik.replace('\\', '/') + '-blisko') if l.startswith('LEWE')))


def main():
    proba = 'proba' in sys.argv
    if not proba:
        czekaj_na_kolej()
    wy = os.path.join(REPO, '.tmp', 'budowle-miasta', 'proby', 'gra') if proba else os.path.join(REPO, 'dema', 'budynki-miasta', 'tn2')
    nazwy, skrypty = [], [a for a in sys.argv[1:] if a not in ('proba', 'szybko', 'blisko')]
    if 'blisko' in sys.argv:
        return zbuduj_blisko(skrypty, wy, proba)
    for s in skrypty:
        p = os.path.join(TU, s + '.py')
        nazwy.append(re.search(r"Budowla\('\d+', '([\w-]+)'", open(p, encoding='utf-8').read()).group(1))
        print('\n'.join(l for l in blender(p, ODDANIE) if l.startswith(('LOD', '!!'))))
    blender(os.path.join(REPO, 'scripts', 'blender', 'budowle_osobne_tn.py'), ODDANIE, wy, 'ao=%d' % (not proba), 'probki=64', 'tylko=' + ','.join(nazwy))
    for n in nazwy:
        J = json.load(open(os.path.join(wy, 'tn-bo-%s.json' % n), encoding='utf-8'))
        Z = next(json.load(open(os.path.join(k, n + '.json'), encoding='utf-8')) for k, _, f in os.walk(ODDANIE) if n + '.json' in f)
        for lod in ('lod0', 'lod1'):
            q = Z.get('zielen', {}).get(lod, 0)                   # zieleń dostaje dodatek do limitu (`tn_zielen.limit`)
            t, lim, lz = J[lod]['trojkaty'] - q, Z['budzet'][lod], Z['zielen']['limit'][lod == 'lod1'] if q else 0
            print('%s %s: %d / %d trójkątów, zieleń %d / %d%s' % (n, lod, t, lim, q, lz, '  !! PONAD LIMIT' if t + q > lim + lz else ''))
        if J.get('wystaje', 0) > 0.05:
            print('!! %s wystaje %.2f m poza działkę' % (n, J['wystaje']))
    if 'szybko' not in sys.argv:
        print('\n'.join(l for l in blender(os.path.join(TU, 'lewe_strony.py'), *(os.path.join(wy, 'tn-bo-' + n).replace('\\', '/') for n in nazwy)) if l.startswith('LEWE')))
    if not proba:                                             # miniatura do paska z tego samego pliku gry
        import miniatury
        miniatury.zrob(nazwy)


if __name__ == '__main__':
    main()
