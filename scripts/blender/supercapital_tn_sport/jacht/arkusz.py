"""Składa rendery z katalogu out w jeden arkusz: python arkusz.py wyjscie.jpg kolumny szerokosc plik1 plik2 …"""
import sys
from pathlib import Path

from PIL import Image

OUT = Path(__file__).resolve().parents[4] / '.tmp' / 'blender' / 'supercapital-tn-sport' / 'jacht' / 'out'


def arkusz(wy, kol, szer, pliki):
    ob = []
    for p in pliki:
        q = Path(p)
        if not q.exists():
            q = OUT / (p if p.endswith('.png') else p + '.png')
        i = Image.open(q).convert('RGB')
        ob.append(i.resize((szer, round(i.height * szer / i.width)), Image.LANCZOS))
    # układ w kolumnach: kolejny obraz idzie do najkrótszej kolumny
    h = [0] * kol
    poz = []
    for i in ob:
        k = h.index(min(h))
        poz.append((k * (szer + 6), h[k]))
        h[k] += i.height + 6
    a = Image.new('RGB', (kol * (szer + 6) - 6, max(h) - 6), (8, 10, 14))
    for i, (x, y) in zip(ob, poz):
        a.paste(i, (x, y))
    a.save(OUT / wy, quality=92)
    print(a.size)


if __name__ == '__main__':
    arkusz(sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:])
