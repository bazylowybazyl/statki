# PALMA NOVA W GRZE · MORZE: kadry projektu jako kamery w osiach gry, dla `scripts/miastoB-morze-podglad.mjs`. Czysty numpy, sekunda.
#   python kamery.py     → .tmp/miasto-b/morze/kamery.json: { nazwa: { x, g, h oka w planie, przod w ramie miasta, fov } }
import json
import math
import struct
import numpy as np
from PIL import Image
from wspolne import ROBOCZE
import koncepcja as KC
import przyroda as P

X0 = 18400.0
WLASNE = {      # (oko x, g, h), (cel x, g, h), kąt widzenia
    'brzeg_blisko': ((15100, 1250, 95), (16300, 330, 20), 55), 'nad_woda': ((3100, 1150, 74), (5000, 1500, 30), 50), 'welon': ((15200, 7600, 1500), (18776, 10380, 3300), 60), 'welon_dol': ((17500, 8900, 1500), (18776, 10390, 1650), 50),
    'progi': ((14300, 3300, 620), (15700, 4900, 240), 48), 'progi_blisko': ((15050, 4080, 190), (15420, 4480, 100), 50), 'kurtyna': ((10700, 100, -230), (12500, 1530, -330), 46), 'dno': ((8200, -900, -1500), (10800, 600, -2150), 60), 'wzgorza': ((8200, 6200, 700), (10500, 9000, 700), 55), 'park_z_gory': ((16600, -300, 900), (17700, 1500, 40), 50),
    'nabrzeze_mariny': ((20300, -250, 380), (22000, 230, 20), 50), 'granica_zach': ((2500, 900, 1500), (-2600, 3800, 0), 50), 'granica_wsch': ((34500, 900, 1500), (39800, 3800, 0), 50), 'skrawki': ((9000, 3000, 5200), (9300, 11000, 1500), 60), 'parasole': ((15760, 330, 40), (15900, 380, 14), 55), 'marina_blisko': ((21500, 160, 90), (22300, 230, 20), 55),
    'podloga_kolo': ((7300, 3900, 420), (8700, 3100, 20), 50), 'podloga_wachlarz': ((23700, 1900, 620), (25050, 1000, 20), 50), 'podloga_manta': ((2300, 1500, 520), (3400, 500, 20), 50), 'podloga_lodzik': ((3900, 2500, 420), (4700, 1500, 14), 50), 'potok': ((8200, 5900, 420), (9100, 8300, 420), 45), 'mur': ((14300, -350, 150), (15300, 60, 20), 55)}


def w_ramie(k):
    x, g, h = (float(v) for v in P.ze_sceny(np.asarray(k['oko'], float))); a = X0 / P.R_RINGU; d = np.asarray(k['przod'], float); return dict(x=x, g=g, h=h, przod=[float(d[0] * math.cos(a) - d[1] * math.sin(a)), float(d[0] * math.sin(a) + d[1] * math.cos(a)), float(d[2])], fov=float(k['fov']))


def main():
    w = {}
    for n in ('po_rampie', '6_km_dalej', 'laguna', 'z_gory', 'promenada', 'zapadlisko', 'wybrzeze', 'pocztowka', 'przelot_03', 'przelot_09', 'przelot_12', 'przelot_16', 'przelot_21', 'przelot_27', 'park', 'wir', 'wir_blisko', 'korona', 'marina', 'plan_z_gory', 'hologram'):
        w[n] = w_ramie(KC.KADRY[n]())
    for n, (o, c, f) in WLASNE.items(): w[n] = w_ramie(KC._z(o, c, f))
    ROBOCZE.mkdir(parents=True, exist_ok=True); (ROBOCZE / 'kamery.json').write_text(json.dumps(w), encoding='utf-8'); print(len(w), 'kamer'); return w


def obrazki():
    """Obrazki drzew toru jako surowe piksele: podgląd w Node nie czyta webp (nagłówek: szerokość i wysokość barwy, potem kształtu)."""
    k = ROBOCZE.parents[2] / 'assets/terra-nova/tor21-drzewa'; o = [Image.open(k / n).convert('RGBA') for n in ('barwa.webp', 'ksztalt.webp')]
    (ROBOCZE / 'obrazki.bin').write_bytes(struct.pack('<4I', *o[0].size, *o[1].size) + o[0].tobytes() + o[1].tobytes())


if __name__ == '__main__': main(); obrazki()
