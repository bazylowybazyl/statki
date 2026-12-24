# PLANSZA z gotowych widoków (zwykły Python z Pillow, bez Blendera):
#   python scripts/blender/tor21/wspolne/plansza.py <koncepcja> [widok1 widok2 …] [kolumny=2] [szer=960] [plik=plansza.png]
#       jedna koncepcja, dowolna lista widoków; bez listy — wszystkie widoki z trasa.WIDOKI
#   python scripts/blender/tor21/wspolne/plansza.py koncepcje=a,b,c [widok1 …] [szer=960] [plik=…]
#       zestawienie: wiersz = widok, kolumna = koncepcja
# Wynik: .tmp/blender/tor21/<koncepcja>/plansza.png albo .tmp/blender/tor21/zestawienie.png. Brakujący obraz = puste pole z podpisem.
# Obraz bez pomiaru jasności w json pochodzi sprzed drugiej wersji sceny (inne krawędzie i kadry) i dostaje dopisek „stary obraz”.
import json
import os
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

sys.dont_write_bytecode = True
TU = Path(__file__).resolve().parent
sys.path.insert(0, str(TU))
from trasa import WIDOKI, PLANSZE

OPISY = dict(start='start — koniec miasta A, kadr dzisiejszej gry', tor='tor — odkryty odcinek, niski kadr', tor_bok='tor_bok — z zewnątrz, km 1000',
             czolo='czolo — 29 km przed miastem B, niski kadr', czolo_orbita='czolo_orbita — całe czoło miasta B', tunel='tunel — pod pokładem, niski kadr',
             rampa='rampa — rozjazd i otwór w dnie kanału, niski kadr', wylot='wylot — km 1896,2, niski kadr', rampa_bok='rampa_bok — przekrój, km 1883–1902 (lot w lewo)',
             tor_ped='tor_ped — to samo przy 30 km/s', ruch_ped='ruch_ped — wyprzedzanie przy 30 km/s', platforma_ped='platforma_ped — przy 30 km/s',
             czolo_ped='czolo_ped — 29 km przed miastem B przy 30 km/s', tor_bok_ped='tor_bok_ped — z zewnątrz przy 30 km/s',
             platforma='platforma — Atlas w uchwytach', ruch='ruch — jacht na sąsiednim pasie', dolina='dolina — lot nad rzeką', z_kanalu='z_kanalu — taras znad kanału',
             korona='korona — centrum z góry', krawedz_a='krawedz_a — koniec miasta A z góry', krawedz_b='krawedz_b — początek miasta B z góry',
             sciana_a='sciana_a — przekrój miasta A', sciana_b='sciana_b — przekrój miasta B',
             tor_grzbiet='tor_grzbiet — przedmieście A, km 405', tor_fabryka='tor_fabryka — pas fabryczny, km 858', tor_akwedukt='tor_akwedukt — podejście do B, km 1520',
             przejscie_miasto='przejscie_miasto — 12 km przed km 452', przejscie_fabryka='przejscie_fabryka — 12 km przed km 753', przejscie_pustka='przejscie_pustka — 12 km przed km 963',
             przejscie_akwedukt='przejscie_akwedukt — 12 km przed km 1413', tunel_szybki='tunel_szybki — pełna prędkość, km 1834', bok_grzbiet='bok_grzbiet — z zewnątrz, km 405',
             bok_fabryka='bok_fabryka — z zewnątrz, km 858', bok_akwedukt='bok_akwedukt — z zewnątrz, km 1520')
REPO = next(k for k in TU.parents if (k / '.git').exists())
WYNIKI = Path(os.environ.get('TOR21_WYNIKI') or REPO / '.tmp/blender/tor21')
ARG = dict(q.split('=', 1) for q in sys.argv[1:] if '=' in q); reszta = [q for q in sys.argv[1:] if '=' not in q]
if ARG.keys() - {'koncepcje', 'kolumny', 'szer', 'plik'}: sys.exit('nieznane argumenty: ' + ', '.join(ARG.keys() - {'koncepcje', 'kolumny', 'szer', 'plik'}))
if 'koncepcje' in ARG:
    koncepcje = [q for q in ARG['koncepcje'].split(',') if q]; widoki = reszta or list(WIDOKI)
    pola = [(k, w) for w in widoki for k in koncepcje]; kolumny = len(koncepcje); domyslny = WYNIKI / 'zestawienie.png'
else:
    k = reszta[0] if reszta else 'brak'; widoki = reszta[1:] or list(PLANSZE.get(k, WIDOKI))
    pola = [(k, w) for w in widoki]; kolumny = max(1, int(ARG.get('kolumny', 2))); domyslny = WYNIKI / k / 'plansza.png'
plik = domyslny.parent / ARG['plik'] if 'plik' in ARG else domyslny      # ścieżka bezwzględna też działa
W = int(ARG.get('szer', 960)); H, O, P = round(W * 9 / 16), 12, 34
wiersze = -(-len(pola) // kolumny)
plansza = Image.new('RGB', (kolumny * (W + O) + O, wiersze * (H + P + O) + O), (16, 18, 22))
rys = ImageDraw.Draw(plansza)
try: font = ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf', 21 if W >= 800 else 16)
except OSError: font = ImageFont.load_default()
# Tunel i rampa w kolumnie „brak” są doświetlone lampami, których koncepcje nie dostają (`baza.swiatla_pomocnicze`).
DOSWIETLONE = ('tunel', 'rampa')
def uwagi(k, w):
    """Komunikaty koncepcji zapisane przy obrazie, np. o brakującym otoczeniu."""
    try: return json.loads((WYNIKI / k / f'{w}.json').read_text(encoding='utf-8')).get('uwagi') or []
    except (OSError, ValueError): return []


def stary(k, w):
    try: return 'srednia_luminancja' not in json.loads((WYNIKI / k / f'{w}.json').read_text(encoding='utf-8'))
    except (OSError, ValueError): return True


brak, stare = [], []
for i, (k, w) in enumerate(pola):
    x, y = O + (i % kolumny) * (W + O), O + (i // kolumny) * (H + P + O); obraz = WYNIKI / k / f'{w}.png'
    if obraz.exists():
        im = Image.open(obraz).convert('RGB'); im.thumbnail((W, H), Image.LANCZOS) if im.width >= W else None
        if im.width < W: im = im.resize((W, round(im.height * W / im.width)), Image.LANCZOS)
        plansza.paste(im.crop((0, 0, W, H)) if im.height > H else im, (x + (W - im.width) // 2, y + P))
    else: rys.rectangle((x, y + P, x + W, y + P + H), outline=(90, 60, 50)); brak.append(f'{k}/{w}')
    dop = ' (brak obrazu)' if not obraz.exists() else ' (STARY OBRAZ, wyrenderuj ponownie)' if stary(k, w) else ' (światło pomocnicze)' if k == 'brak' and w in DOSWIETLONE else ''
    if 'STARY' in dop: stare.append(f'{k}/{w}')
    if not dop and (u := uwagi(k, w)): dop = f' ({len(u)} uwag: {u[0][:60]}…)'
    podpis = f"{k} · {OPISY.get(w, OPISY.get(w.removesuffix('_ped'), w) + (' (w pędzie)' if w.endswith('_ped') else ''))}"
    while rys.textlength(podpis + dop, font=font) > W - 8 and len(podpis) > 12: podpis = podpis[:-2].rstrip(' ,—…') + '…'
    rys.text((x + 4, y + 2), podpis + dop, fill=(255, 176, 96) if stare and stare[-1] == f'{k}/{w}' else (222, 224, 228), font=font)
plik.parent.mkdir(parents=True, exist_ok=True); plansza.save(plik)
print(plik, plansza.size, ('brakuje: ' + ', '.join(brak)) if brak else '', ('stare obrazy: ' + ', '.join(stare)) if stare else '')
