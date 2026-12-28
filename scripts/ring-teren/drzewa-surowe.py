# Rozpakowuje obrazki drzew toru do surowych pikseli dla podglądu lądu na procesorze (`obraz.mjs las=1`).
import json, os
from PIL import Image
K = '.tmp/teren-ringu/drzewa/'; os.makedirs(K, exist_ok=True)
for n in ('barwa', 'ksztalt'):
    a = Image.open(f'assets/terra-nova/tor21-drzewa/{n}.webp').convert('RGBA'); open(K + n + '.raw', 'wb').write(a.tobytes())
    if n == 'barwa': json.dump(a.size, open(K + 'wymiar.json', 'w'))
