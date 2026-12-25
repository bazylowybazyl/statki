"""Plansza superkapitału „Augusta”: ujęcia z podpisami na jednym arkuszu. Zwykły Python z PIL: python plansza.py → out/plansza.png.

Czyta out/final-*.png (scena.py … pre=final- strugi) i out/final-porownanie-*.png (porownanie.py -- pre=final-)."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parents[3] / '.tmp' / 'blender' / 'augusta-tn' / 'out'
SZER, ODST, TLO, TEKST, ZLOTO = 2400, 14, (6, 9, 16), (222, 216, 202), (214, 164, 84)
DANE = ['Trzy razy dłuższy od Aquili: 5,3 km',
        '5 wielkich, 17 dużych i 38 małych kul laserowych',
        '48 działek obrony, 38 bloków rakiet, 12 rur torped',
        '12 silników, dwa reaktory, doki na sześć fregat']
RZEDY = [
    [('final-dziob', 'Superkapitał Terra Novy')],
    [('final-gora', 'Z góry: lanca z cytadelą, po bokach dwa kadłuby, między nimi doliny reaktorów i doki')],
    [('final-przod', 'Od dziobu: wloty obu reaktorów i działa na lancy'), ('final-tyl', 'Od rufy')],
    [('final-gra', 'Z kamery gry')],
    [('final-lanca', 'Wielkie lasery na lancy'), ('final-wlot', 'Wlot reaktora')],
    [('final-dolina', 'Dolina reaktora pod żebrami'), ('final-doki', 'Doki z fregatami pod pancernymi mostami')],
    [('final-cytadela', 'Cytadela: pięć pięter, w każdym po kilka pokładów'), ('final-mostek', 'Mostek')],
    [('final-silniki', 'Silniki'), ('final-hangar', 'Hangar w burcie')],
    [('final-burta', 'Z boku')],
    [('final-rufa', 'Od rufy z lotu'), ('final-spod', 'Od spodu')],
    [('final-porownanie-lot', 'Obok Aquila (Capital) i pancernik')],
    [('final-porownanie-skala', 'W jednej skali')],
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
        d.text((x + 44, y0 + 34), t, font=czcionka(64), fill=ZLOTO, stroke_width=3, stroke_fill=(4, 6, 12))
        for k, s in enumerate(DANE):
            d.text((x + 46, y0 + 122 + 40 * k), s, font=czcionka(29), fill=TEKST, stroke_width=2, stroke_fill=(4, 6, 12))
        continue
    f = czcionka(30)
    b = d.textbbox((0, 0), t, font=f)
    d.text((x + 24, y0 + q.height - (b[3] - b[1]) - 30), t, font=f, fill=TEKST, stroke_width=3, stroke_fill=(4, 6, 12))
P.save(OUT / 'plansza.png', optimize=True)
P.save(OUT / 'plansza.jpg', quality=90)
print('plansza', P.size)
