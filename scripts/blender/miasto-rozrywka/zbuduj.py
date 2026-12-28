# -*- coding: utf-8 -*-
"""Stadion, kasyno albo hotel od skryptu do pliku gry, jednym poleceniem (Pythonem systemowym, Blender startuje sam):

  python scripts/blender/miasto-rozrywka/zbuduj.py stadion-duzy hotel-tani     do dema/budynki-miasta/tn2 i do spisu budowli
  python scripts/blender/miasto-rozrywka/zbuduj.py kasyno-male blisko          sam poziom z bliska do modelu, który już jest w grze (paczka `tn-bo-<rodzaj>-blisko.tnm`)
  python scripts/blender/miasto-rozrywka/zbuduj.py kasyno-male proba           tylko do .tmp/modele-rozrywka/tn2, spis gry bez zmian

Kroki: model i jego opis (`buduj.py`), eksport do umowy tn-1 z wypiekiem światła (`budowle_osobne_tn.py`), kopia do gry, kontrola lewych stron ścian.
Jeden własny Blender naraz i dwa wątki, bo w Blenderze pracują też inne sesje. Potem: `node --test tests/rozrywkaModele.test.mjs` (limity trójkątów są w tym teście)."""
import json, os, shutil, subprocess, sys
import klucze_dali
TU = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.abspath(os.path.join(TU, '..', '..', '..')); ROB = os.path.join(REPO, '.tmp', 'modele-rozrywka'); GRA = os.path.join(REPO, 'dema', 'budynki-miasta', 'tn2')
BLENDER = os.environ.get('BLENDER', r'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe')


def blender(skrypt, *arg):
    w = subprocess.run([BLENDER, '-t', '2', '-b', '--factory-startup', '--python-exit-code', '1', '--python', skrypt, '--', *arg], cwd=REPO, capture_output=True, text=True, encoding='utf-8', errors='replace')
    if w.returncode: sys.exit('BŁĄD %s\n%s' % (os.path.basename(skrypt), (w.stdout + w.stderr)[-3000:]))
    return w.stdout.splitlines()


def do_spisu(nazwy):
    """Własne wiersze w `spis-osobne.json`; cudze zostają. Zapis przez podmianę, bo plik czytają inne sesje."""
    p = os.path.join(GRA, 'spis-osobne.json'); b = open(p, encoding='utf-8', newline='').read(); s = json.loads(b); m = json.load(open(os.path.join(ROB, 'tn2', 'spis-osobne.json'), encoding='utf-8'))
    for n in nazwy: s['opis'][n] = m['opis'][n]; s['modele'] = sorted(set(s['modele']) | {n})
    t = json.dumps(s, ensure_ascii=False, indent=1) + ('\n' if b.endswith('\n') else ''); open(p + '.nowy', 'w', encoding='utf-8', newline='').write(t.replace('\n', '\r\n') if '\r\n' in b else t); os.replace(p + '.nowy', p)


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    proba, z_bliska = 'proba' in sys.argv, 'blisko' in sys.argv; rodzaje = [a for a in sys.argv[1:] if a not in ('proba', 'blisko')]; pliki = ['tn-bo-' + r for r in rodzaje]
    if z_bliska:
        for r in rodzaje: print('\n'.join(l[:200] for l in blender(os.path.join(TU, 'buduj.py'), r + '-blisko', 'oddaj=' + os.path.join(ROB, 'oddanie')) if l.startswith('LOD')), flush=True)
        print('\n'.join(l for l in blender(os.path.join(TU, '..', 'budowle_osobne_tn.py'), os.path.join(ROB, 'oddanie'), os.path.join(ROB, 'tn2'), 'ao=1', 'probki=%d' % (16 if proba else 48), 'poziom=blisko', 'tylko=' + ','.join(rodzaje)) if 'blisko:' in l), flush=True)
        if not proba:                                                           # paczka `.tnm` do gry i pole `blisko` w JSON-ie; GLB zostaje w .tmp
            w = subprocess.run(['node', '--no-warnings', os.path.join(TU, '..', 'budowle-miasta', 'spakuj.mjs'), *(os.path.join(ROB, 'tn2', n + '-blisko.glb') for n in pliki), 'gra'], cwd=REPO, capture_output=True, text=True, encoding='utf-8', errors='replace')
            if w.returncode: sys.exit('BŁĄD pakowania\n' + (w.stdout + w.stderr)[-1500:])
            print('\n'.join(l for l in w.stdout.splitlines() if 'PACZKA' in l), flush=True)
        print('\n'.join(l for l in blender(os.path.join(TU, '..', 'budowle-miasta', 'lewe_strony.py'), *(os.path.join(ROB, 'tn2', n).replace('\\', '/') + '-blisko' for n in pliki)) if l.startswith('LEWE'))); sys.exit(0)
    for r in rodzaje: print('\n'.join(l[:200] for l in blender(os.path.join(TU, 'buduj.py'), r, 'oddaj=' + os.path.join(ROB, 'oddanie')) if l.startswith('LOD')), flush=True)
    print('\n'.join(l for l in blender(os.path.join(TU, '..', 'budowle_osobne_tn.py'), os.path.join(ROB, 'oddanie'), os.path.join(ROB, 'tn2'), 'ao=1', 'probki=%d' % (8 if proba else 24), 'tylko=' + ','.join(rodzaje)) if '→' in l or 'BLAD' in l), flush=True)
    for n in pliki: print('%s: numery okien z ulicy ma %d z %d tafli z daleka' % ((n,) + klucze_dali.przepisz(os.path.join(ROB, 'tn2', n + '.glb'))), flush=True)
    if not proba:
        for n in pliki:
            stary = os.path.join(GRA, n + '.json'); bl = json.load(open(stary, encoding='utf-8')).get('blisko') if os.path.exists(stary) else None; J = json.load(open(os.path.join(ROB, 'tn2', n + '.json'), encoding='utf-8')); J.pop('blisko', None)
            if bl: J['blisko'] = bl; print(n + ': poziom z bliska jest sprzed tej zmiany, puść jeszcze raz z dopiskiem `blisko`')
            shutil.copyfile(os.path.join(ROB, 'tn2', n + '.glb'), os.path.join(GRA, n + '.glb')); json.dump(J, open(stary + '.nowy', 'w', encoding='utf-8'), ensure_ascii=False, indent=1); os.replace(stary + '.nowy', stary)
        do_spisu(pliki); print('w grze:', ', '.join(pliki))
    print('\n'.join(l for l in blender(os.path.join(TU, '..', 'budowle-miasta', 'lewe_strony.py'), *(os.path.join(ROB, 'tn2', n).replace('\\', '/') for n in pliki)) if l.startswith('LEWE')))
