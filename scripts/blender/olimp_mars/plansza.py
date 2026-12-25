"""Plansza superkapitału Marsa („Olimp”): ujęcia z podpisami na jednym arkuszu. Zwykły Python z PIL: python plansza.py → out/plansza.jpg.

Czyta out/final-*.png (scena.py … pre=final- gwiazdy strugi) i out/final-porownanie-*.png (porownanie.py -- pre=final-)."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parents[3] / '.tmp' / 'blender' / 'olimp-mars' / 'out'
SZER, ODST, TLO, TEKST, TYTUL = 2400, 14, (7, 9, 14), (224, 222, 216), (232, 84, 62)
DANE = ['5,3 km długości, ponad trzy razy dłuższy od obecnego okrętu Marsa',
        'Superlaser przez cały kadłub, wylot między ramionami dziobu',
        '12 wielkich wież po cztery lufy, 42 podwójne, ponad 220 stanowisk',
        '10 silników, doki na sześć fregat M-14']
RZEDY = [
    [('final-dziob', 'Superkapitał Marsa „Olimp”')],
    [('final-gora', 'Z góry: superlaser w otwartym kanale, po bokach dwie kaskady wielkich wież')],
    [('final-wprost', 'Od dziobu: wylot superlasera, baterie Deimos i dwanaście rur torped'), ('final-tyl', 'Od rufy')],
    [('final-gra', 'Z kamery gry')],
    [('final-baterie', 'Wielkie wieże: tylna strzela nad przednią'), ('final-paszcza', 'Dziób z bliska')],
    [('final-kanal', 'Lufa superlasera w kanale'), ('final-doki', 'Doki w burcie: w każdym stoi cała fregata M-14')],
    [('final-cytadela', 'Cytadela i wyrzutnie Hydry'), ('final-mostek', 'Mostek')],
    [('final-gondola', 'Wlot gondoli napędowej'), ('final-silniki', 'Silniki')],
    [('final-burta', 'Z boku')],
    [('final-rufa', 'Od rufy z lotu'), ('final-spod', 'Od spodu: tu też są działa')],
    [('final-porownanie-lot', 'Obok Augusta (superkapitał Terra Novy), obecny okręt Marsa i Aquila')],
    [('final-porownanie-skala', 'W jednej skali: Augusta, Olimp, Aquila i obecny okręt Marsa')],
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
    im = [i.resize((w, round(i.height * w / i.width)), Image.LANCZOS) for i in im]
    h = min(i.height for i in im)
    assert max(i.height for i in im) <= h + 2, ('kafle o różnych proporcjach ucięłyby obraz', r)
    kafle += [(i.crop((0, 0, w, h)), ODST + k * (w + ODST), y, t) for k, (i, (_, t)) in enumerate(zip(im, r))]
    y += h + ODST
P = Image.new('RGB', (SZER, y), TLO)
d = ImageDraw.Draw(P)
for i, (q, x, y0, t) in enumerate(kafle):
    P.paste(q, (x, y0))
    if i == 0:
        d.text((x + 44, y0 + 34), t, font=czcionka(64), fill=TYTUL, stroke_width=3, stroke_fill=(4, 6, 12))
        for k, s in enumerate(DANE):
            d.text((x + 46, y0 + 122 + 40 * k), s, font=czcionka(29), fill=TEKST, stroke_width=2, stroke_fill=(4, 6, 12))
        continue
    f = czcionka(30)
    b = d.textbbox((0, 0), t, font=f)
    assert b[2] - b[0] < q.width - 40, ('podpis nie mieści się w kaflu', t)
    d.text((x + 24, y0 + q.height - (b[3] - b[1]) - 30), t, font=f, fill=TEKST, stroke_width=3, stroke_fill=(4, 6, 12))
P.save(OUT / 'plansza.jpg', quality=90)
print('plansza', P.size)
