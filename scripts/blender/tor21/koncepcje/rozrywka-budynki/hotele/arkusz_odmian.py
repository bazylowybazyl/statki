# ARKUSZ ODMIAN budynków powtarzalnych zespołu hoteli: składa trzy kadry sceny `hotele_zestaw p.co=arkusze` w jeden obraz 1920 × 1080.
# Zwykły Python z Pillow (bez Blendera):  python arkusz_odmian.py [pora]      → .tmp/blender/tor21/rozrywka-budynki/hotele_zestaw/arkusz-odmian-<pora>.png
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

REPO = next(p for p in Path(__file__).resolve().parents if (p / '.git').exists())
KAT = REPO / '.tmp/blender/tor21/rozrywka-budynki/hotele_zestaw'
PORA = sys.argv[1] if len(sys.argv) > 1 else 'dzien'
W, Hh, LEWY = 1920, 1080, 850


def kroj(n, rozmiar):
    for p in ('C:/Windows/Fonts/' + n, n):
        try: return ImageFont.truetype(p, rozmiar)
        except OSError: pass
    return ImageFont.load_default()


def wytnij(nazwa, w, h, sx=.5, sy=.5):
    """Kadr przeskalowany tak, żeby wypełnił pole w × h, i przycięty wokół punktu (sx, sy)."""
    im = Image.open(KAT / f'{nazwa}-{PORA}.png').convert('RGB'); k = max(w / im.width, h / im.height); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    x, y = round((im.width - w) * sx), round((im.height - h) * sy); return im.crop((x, y, x + w, y + h))


def podpis(d, x, y, tytul, opis):
    f1, f2 = kroj('segoeuib.ttf', 25), kroj('segoeui.ttf', 16); t = d.textbbox((0, 0), tytul, font=f1); o = max(d.textbbox((0, 0), q, font=f2)[2] for q in opis)
    d.rectangle((x, y, x + max(t[2], o) + 28, y + 44 + 22 * len(opis)), fill=(12, 16, 28, 205)); d.text((x + 14, y + 8), tytul, font=f1, fill=(255, 236, 205))
    for i, q in enumerate(opis): d.text((x + 14, y + 42 + 22 * i), q, font=f2, fill=(196, 204, 218))


def main():
    wyn = Image.new('RGB', (W, Hh), (10, 13, 22)); wyn.paste(wytnij('fale', LEWY, Hh, .50, .5), (0, 0)); pw = W - LEWY - 6
    wyn.paste(wytnij('wille', pw, Hh // 2 - 3, .5, .5), (LEWY + 6, 0)); wyn.paste(wytnij('krople', pw, Hh // 2 - 3, .62, .45), (LEWY + 6, Hh // 2 + 3))
    d = ImageDraw.Draw(wyn, 'RGBA')
    podpis(d, 18, Hh - 110, 'Apartamentowiec „Fala”', ['4 odmiany: 290 / 420 / 520 / 640 m, różny skręt, ogrody i korona', '9,2–12,0 tys. trójkątów; płetwy pokazują skręt, bez linii gestu'])
    podpis(d, LEWY + 24, Hh // 2 - 92, 'Willa „Liść”', ['3 odmiany × lustro (liść, dwa liście, liść zwinięty), 1,5–2,0 tys. trójkątów, z własnym ogrodem'])
    podpis(d, LEWY + 24, Hh - 88, 'Domki na wodzie „Krople”', ['2 odmiany łuku po 12 domków, 5,4 tys. trójkątów na moduł'])
    p = KAT / f'arkusz-odmian-{PORA}.png'; wyn.save(p); print(p)


if __name__ == '__main__': main()
