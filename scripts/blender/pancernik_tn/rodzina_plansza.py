"""Plansza rodziny Aquili: wspólny lot, trzy nowe okręty z bliska i zestawienie w jednej skali.

Zwykły Python z PIL: python rodzina_plansza.py → .tmp/blender/pancernik-tn-nowy/out/rodzina.png (po rodzina.py i planszach trzech okrętów)."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

KAT = Path(__file__).resolve().parents[3] / '.tmp' / 'blender'
OUT = KAT / 'pancernik-tn-nowy' / 'out'
SZER, ODST, TLO, TEKST, ZLOTO = 2400, 14, (6, 9, 16), (222, 216, 202), (214, 164, 84)


def czcionka(px):
    for n in ('bahnschrift.ttf', 'segoeui.ttf', 'arial.ttf'):
        try:
            return ImageFont.truetype(n, px)
        except OSError:
            pass
    return ImageFont.load_default(px)


def wczytaj(p, w):
    i = Image.open(p).convert('RGB')
    return i.resize((w, round(i.height * w / i.width)), Image.LANCZOS)


CALY, TRZ = SZER - 2 * ODST, (SZER - 4 * ODST) // 3
lot, skala = wczytaj(OUT / 'rodzina-lot.png', CALY), wczytaj(OUT / 'rodzina-skala.png', CALY)
trzy = [(wczytaj(KAT / k / 'out' / 'final-dziob.png', TRZ), t) for k, t in (
    ('pancernik-tn-nowy', 'Pancernik: trzy wieże trzylufowe, trzy silniki'), ('niszczyciel-tn-nowy', 'Niszczyciel: pięć dwulufowych, dwa silniki'),
    ('fregata-tn-nowa', 'Fregata: dwie dwulufowe i torpedy, jeden silnik'))]
gora = [(wczytaj(KAT / k / 'out' / 'final-gra.png', TRZ), '') for k in ('pancernik-tn-nowy', 'niszczyciel-tn-nowy', 'fregata-tn-nowa')]
h1, h2 = min(i.height for i, _ in trzy), min(i.height for i, _ in gora)
P = Image.new('RGB', (SZER, lot.height + skala.height + h1 + h2 + 5 * ODST), TLO)
d = ImageDraw.Draw(P)


def podpis(x, y, t, px=30, barwa=TEKST):
    d.text((x, y), t, font=czcionka(px), fill=barwa, stroke_width=3, stroke_fill=(4, 6, 12))


y = ODST
P.paste(lot, (ODST, y))
podpis(ODST + 44, y + 34, 'Nowa flota Terra Novy', 64, ZLOTO)
podpis(ODST + 46, y + 112, 'Aquila, pancernik, niszczyciel i fregata. Mniejsze lecą bliżej kamery.')
y += lot.height + ODST
for rzad, h in ((trzy, h1), (gora, h2)):
    for k, (i, t) in enumerate(rzad):
        x, dy = ODST + k * (TRZ + ODST), (i.height - h) // 2
        P.paste(i.crop((0, dy, TRZ, dy + h)), (x, y))
        if t:
            podpis(x + 18, y + h - 46, t, 26)
    y += h + ODST
P.paste(skala, (ODST, y))
podpis(ODST + 24, y + 22, 'W jednej skali')
m = CALY / 2000                                             # px na jednostkę w rodzina.py, widok 'skala'
for x, t, j in ((-522, 'Pancernik', 710), (165, 'Niszczyciel', 325), (560, 'Fregata', 166), (640, 'Aquila', 1755)):
    s = f'{t}, {j} j.'
    q = czcionka(28)
    b = d.textbbox((0, 0), s, font=q)
    yy = y + skala.height / 2 + (550 if t != 'Aquila' else 60) * m
    d.text((ODST + CALY / 2 + x * m - (b[2] - b[0]) / 2 + (170 * m if t == 'Aquila' else 0), yy), s, font=q, fill=TEKST, stroke_width=3, stroke_fill=(4, 6, 12))
P.save(OUT / 'rodzina.png')
print('rodzina', P.size)
