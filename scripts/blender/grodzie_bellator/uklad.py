"""Sprawdzenie w jednostkach modelu przed utworzeniem obiektów w Blenderze."""
import hashlib
import json
from pathlib import Path
import shutil
import sys
import numpy as np

KAT = Path(__file__).resolve().parent
REPO = KAT.parents[2]
PRACA = REPO / '.tmp/grodzie-bellator'
ZRODLO = REPO / 'assets/statki-szkielet/pancernik-tn'
CEL = ZRODLO.with_name('pancernik-tn-grodzie')
WARSZTAT = PRACA/'fizyka-wspolne'
if not WARSZTAT.exists():
    shutil.copytree(PRACA.parent/'blender/fizyka-wspolne', WARSZTAT, ignore=shutil.ignore_patterns('__pycache__'))
sys.path.insert(0, str(WARSZTAT))
from blachy import Panel
from arkusze import rozwin, wolne, probki_scian
import glb
import wnetrze


def czytaj(plik):
    return json.loads(plik.read_text(encoding='utf-8-sig'))


def pole():
    plik = PRACA/'pole.npz'
    model = ZRODLO/'pancernik-tn-plyty.glb'
    podpis = hashlib.sha256()
    for p in (model, WARSZTAT/'glb.py', WARSZTAT/'wnetrze.py'):
        podpis.update(p.read_bytes())
    if plik.exists():
        with np.load(plik) as m:
            if 'podpis' in m and m['podpis'] == podpis.hexdigest():
                return m['o'], m['g']
    obiekty, _ = glb.obiekty(model, trojkaty=True)
    wnetrze.G_MAX = 26
    m = wnetrze.Wnetrze(obiekty, pomin=('czesc__bron-', 'czesc__wieza-glowna'))
    np.savez_compressed(plik, o=m.o, g=m.g, podpis=podpis.hexdigest())
    return m.o, m.g


def rezerwacje(cfg):
    projekt = PRACA.parent/'wnetrze-bellator/moduly.json'
    moduly = czytaj(projekt)['moduly'] if projekt.exists() else cfg['rezerwacje']
    if moduly != cfg['rezerwacje']:
        raise ValueError('Projekt modułów nie zgadza się z nastawami')
    # Komora trafień to strefa rozgrywki. Wymiary pierścieni określają miejsce na model.
    return moduly


def probki(panel,sciany):
    # Wnętrza ścian także na przekątnych. Każdy punkt trójkąta do 0,75 j. od próbki.
    t = np.array([[f[0], a, b] for f in sciany for a,b in zip(f[1:],f[2:])])
    p = panel.punkty[t]
    return np.concatenate([a.reshape(-1,3) for _,a in probki_scian(p)])


def uklad(cfg):
    o, g = pole()
    moduly = rezerwacje(cfg)
    panele, bledy = [], []
    for rodzaj, lista in cfg.items():
        if not rodzaj.startswith(('poklad','dno','burty','poprzeczne','druga')):
            continue
        for i,wiersz in enumerate(lista):
            for strona in ([1,-1] if rodzaj.endswith('Pary') else [1]):
                panel = Panel(f'czesc__grodz-{len(panele)+1:03d}', rodzaj, wiersz, strona, cfg)
                panele.append(panel)
    rozwin(panele,o,g,wnetrze.H_WOKSEL,moduly,cfg)
    for panel in panele:
        for segment, sciany, margines in [('lice',panel.sciany[:panel.detale],4),('rant',panel.sciany[panel.detale:],3)]:
            if not sciany:
                continue
            p = probki(panel,sciany)
            I = np.floor((p-o)/wnetrze.H_WOKSEL).astype(int)
            if np.any((I < 0) | (I >= g.shape)):
                raise ValueError(f'{panel.nazwa} poza polem kadłuba')
            zapas = g[tuple(I.T)]
            if zapas.min()<margines:
                bledy.append((panel.nazwa,segment,'brzeg',int(zapas.min()),p[zapas.argmin()].round(1)))
            lo,hi = p.min(0),p.max(0)
            for m in moduly:
                c = np.array(m['srodek'])
                h = np.array(m['wymiary'])/2 + cfg['przeswit']+.75
                if np.any((lo>c+h)|(hi<c-h)):
                    continue
                ok = wolne(p,[m],cfg['przeswit']+.75)
                if not ok.all():
                    bledy.append((panel.nazwa,segment,m['nazwa'],p[~ok][0].round(1)))
    return panele, bledy


if __name__ == '__main__':
    panele,bledy = uklad(czytaj(KAT/'nastawy.json'))
    for b in bledy:
        print(*b)
    print(len(panele),'grodzi, błędy',len(bledy),'trójkąty',
          sum(len(f)-2 for p in panele for f in p.sciany))
    sys.exit(1 if bledy else 0)
