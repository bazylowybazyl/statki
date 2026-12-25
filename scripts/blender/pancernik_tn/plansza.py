"""Plansza pancernika: ujęcia z podpisami na jednym arkuszu. Zwykły Python z PIL: python plansza.py → out/plansza.png."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parents[3] / '.tmp' / 'blender' / 'pancernik-tn-nowy' / 'out'
SZER, ODST, TLO, TEKST, ZLOTO = 2400, 14, (6, 9, 16), (222, 216, 202), (214, 164, 84)
RZEDY = [
    [('final-dziob', 'Pancernik Terra Novy')],
    [('final-gora', 'Z góry: dwa pasy pancerza biegną od silników po ostrza dziobu, między nimi stalowy pokład')],
    [('final-gra', 'Kamera jak w grze'), ('final-rufa', 'Od rufy: trzy silniki, czwarty laser bije do tyłu')],
    [('final-przod', 'Od dziobu: para laserów strzela obok przedniego'), ('final-skos', 'Małe lasery na barkach i biodrach')],
    [('final-rdzen', 'Reaktor pod belkami pancernymi'), ('final-mostek', 'Nadbudówka z masztem')],
    [('final-burta', 'Z boku'), ('final-spod', 'Od spodu')],
    [('skala', 'W jednej skali: Aquila, a pod nią nowy pancernik, pancernik Marsa i Bellator')],
]


def czcionka(px):
    for n in ('bahnschrift.ttf', 'segoeui.ttf', 'arial.ttf'):
        try:
            return ImageFont.truetype(n, px)
        except OSError:
            pass
    return ImageFont.load_default(px)


kafle, y = [], ODST
for r in RZEDY:
    w = (SZER - ODST * (len(r) + 1)) // len(r)
    im = [Image.open(OUT / f'{n}.png').convert('RGB') for n, _ in r]
    h = max(round(i.height * w / i.width) for i in im) if r[0][0] == 'final-burta' else min(round(i.height * w / i.width) for i in im)
    for k, (i, (_, t)) in enumerate(zip(im, r)):
        q = i.resize((w, round(i.height * w / i.width)), Image.LANCZOS)
        if q.height < h:                                    # niższy kadr dostaje tło własnej barwy
            tlo = Image.new('RGB', (w, h), q.getpixel((4, 4)))
            tlo.paste(q, (0, (h - q.height) // 2))
            q = tlo
        d = (q.height - h) // 2
        kafle.append((q.crop((0, d, w, d + h)), ODST + k * (w + ODST), y, t))
    y += h + ODST
P = Image.new('RGB', (SZER, y), TLO)
d = ImageDraw.Draw(P)
for i, (q, x, y0, t) in enumerate(kafle):
    P.paste(q, (x, y0))
    f = czcionka(64 if i == 0 else 30)
    b = d.textbbox((0, 0), t, font=f)
    if i == 0:
        d.text((x + 44, y0 + 36), t, font=f, fill=ZLOTO)
    else:
        d.text((x + 24, y0 + q.height - (b[3] - b[1]) - 30), t, font=f, fill=TEKST, stroke_width=3, stroke_fill=(4, 6, 12))
P.save(OUT / 'plansza.png')
print('plansza', P.size)
