# CZOŁO „BRAMA” · plansze do podglądu ekranów w renderze (zwykły Python z Pillow, bez Blendera):  python czolo_brama_podglad.py [katalog z obrazami panoram]
# Hasła i układ (granat i porcelana na zmianę, przed hasłem znak) są z modułu propagandy gry; w grze rysuje je ten moduł, tu tylko widać, jak pas
# czyta się w architekturze. Wynik: .tmp/blender/tor21/czolo-brama/ekrany/*.png (pas 4096 × 256 = 16 wysokości, panorama na całe okno).
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageEnhance

REPO = next(p for p in Path(__file__).resolve().parents if (p / '.git').exists()); WY = REPO / '.tmp/blender/tor21/czolo-brama/ekrany'
GRANAT, PORCELANA, MOSIADZ, BIEL = (9, 24, 58), (222, 214, 196), (232, 168, 74), (240, 236, 224)
HASLA = dict(powitanie=('WITAJ W DOMU', 'KANAŁ WOLNY'), praca=('TWOJA PRACA TRZYMA RING', 'KAŻDA PARA RĄK'), dom=('TERRA NOVA STRZEŻE', 'PAMIĘTAMY ZIEMIĘ'), niebo=('RAZEM PONAD CHMURAMI', 'CZYSTE NIEBO, SPOKOJNY DOM'))


def znak(d, x, y, r, m):
    d.ellipse((x - r * .32, y - r * .32, x + r * .32, y + r * .32), outline=m, width=max(2, int(r * .09)))
    for s in (-1, 1):
        for i in range(3): a, b, h = r * (.42 - .02 * i), r * (1.0 - .16 * i), r * (.22 - .24 * i); d.polygon([(x + s * a, y - h), (x + s * b * .82, y - h), (x + s * b, y - h - r * .16), (x + s * a, y - h - r * .10)], fill=m)


def pas(nazwa, hasla, sz=4096, wys=256):
    o = Image.new('RGB', (sz, wys)); d = ImageDraw.Draw(o); f = ImageFont.truetype('C:/Windows/Fonts/bahnschrift.ttf', int(wys * .60)); szer = [d.textlength(h, f) for h in hasla]; k = sz / (sum(szer) + len(hasla) * wys * 2.4); x = 0.0
    for i, (h, s) in enumerate(zip(hasla, szer)):
        w = (s + wys * 2.4) * k; tlo, lit = ((GRANAT, BIEL), (PORCELANA, GRANAT))[i % 2]; d.rectangle((x, 0, x + w, wys), fill=tlo); d.rectangle((x, 0, x + w, wys * .035), fill=MOSIADZ); d.rectangle((x, wys * .965, x + w, wys), fill=MOSIADZ)
        t = Image.new('L', (int(s) + 8, wys), 0); ImageDraw.Draw(t).text((4, wys / 2), h, 255, f, anchor='lm'); t = t.resize((max(1, int(t.width * k)), wys)); o.paste(Image.new('RGB', t.size, lit), (int(x + wys * 1.75 * k), 0), t); znak(d, x + wys * .95 * k, wys / 2, wys * .36 * min(k, 1.15), MOSIADZ); x += w
    o.save(WY / f'{nazwa}.png')


if __name__ == '__main__':
    WY.mkdir(parents=True, exist_ok=True)
    for n, h in HASLA.items(): pas(n, h)
    if len(sys.argv) > 1:
        im = Image.open(Path(sys.argv[1]) / 'panorama-chmury.webp').convert('RGB'); print(im.size); c = im.height * 5200 / 3500; c = min(im.width, c); l = (im.width - c) / 2; im = im.crop((int(l), 0, int(l + c), im.height)).resize((2048, 1378), Image.LANCZOS)
        fl = Image.open(Path(sys.argv[1]) / 'flota-szyk.webp'); print(fl.size, fl.mode); im.save(WY / 'panorama.png')
    print('zapisano', WY)
