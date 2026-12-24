# ARKUSZ ODMIAN „PODSZEWKI”: cztery kadry studia (odm0…odm3) złożone w jeden obraz 1920 × 1080. Zwykły Python z Pillow, po renderach:
#   blender … wspolne_studio.py -- budynek=dolne_podszewka p.odmiana=N "moj=odmN:-50,290,-35:0,-20,-70:52" pora=noc,zloty szer=960      (N = 0…3)
#   python scripts/blender/tor21/koncepcje/rozrywka-budynki/polswiatek/arkusz_podszewki.py noc
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

REPO = next(p for p in Path(__file__).resolve().parents if (p / '.git').exists())
KAT = REPO / '.tmp/blender/tor21/rozrywka-budynki/dolne_podszewka'
NAZWY = ('0 · zaułek z kładkami', '1 · kanał z łodziami', '2 · zaplecze hotelu', '3 · zejście z bulwaru')


def main(pora='noc'):
    wyn = Image.new('RGB', (1920, 1080), (12, 14, 20)); d = ImageDraw.Draw(wyn)
    try: f = ImageFont.truetype('segoeui.ttf', 26)
    except OSError: f = ImageFont.load_default()
    for i, n in enumerate(NAZWY):
        im = Image.open(KAT / f'odm{i}-{pora}.png').convert('RGB').resize((958, 538), Image.LANCZOS); x, y = (i % 2) * 962, (i // 2) * 542; wyn.paste(im, (x, y))
        d.rectangle((x + 14, y + 12, x + 26 + d.textlength('Podszewka ' + n, font=f), y + 50), fill=(12, 14, 20)); d.text((x + 20, y + 13), 'Podszewka ' + n, font=f, fill=(236, 226, 205))
    p = KAT / f'arkusz-odmian-{pora}.png'; wyn.save(p); print(p)


if __name__ == '__main__': main(*sys.argv[1:2])
