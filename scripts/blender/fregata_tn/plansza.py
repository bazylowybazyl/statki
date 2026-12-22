"""Plansza fregaty „Velox”: ujęcia z podpisami na jednym arkuszu. Zwykły Python z PIL: python plansza.py → out/plansza.png.

Czyta out/final-*.png (scena.py … pre=final- strugi) oraz out/zestaw.png, skala.png, szyk.png, obok.png i mini.png (porownanie.py).
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parents[3] / '.tmp' / 'blender' / 'fregata-tn-nowa' / 'out'
SZER, ODST, TLO, TEKST, ZLOTO = 2400, 14, (6, 9, 16), (222, 216, 202), (214, 164, 84)
DANE = ['166 × 50 × 43 j. (Custos 154 j., M-14 160 j., Aquila 1755 j.)',
        '2 dwulufowe wieże, 4 działka obrony',
        '4 rury torped w dziobie, 4 wyrzutnie pionowe',
        'Jeden wielki silnik']
RZEDY = [
    [('final-dziob', 'Velox, fregata Terra Novy')],
    [('final-gora', 'Z góry: dziób z dwóch krótkich ostrzy, talia, biodra z wlotami i jeden silnik')],
    [('final-gra', 'Z kamery gry'), ('final-gra2', 'Z kamery gry, od rufy')],
    [('final-przod', 'Od dziobu: wyrzutnia torped między ostrzami, wloty przy biodrach'), ('final-tyl', 'Od rufy: wieża rufowa patrzy do tyłu')],
    [('final-mostek', 'Mostek z pasem szyb, bocznymi pomostami i masztem'), ('final-kanal', 'Kanał dziobu z czterema rurami torped')],
    [('final-rdzen', 'Okno reaktora pod dwoma żebrami'), ('final-biodro', 'Wlot przy biodrze')],
    [('final-burta', 'Z boku')],
    [('final-rufa', 'Silnik na całą rufę, żaluzje w pokrywie'), ('final-spod', 'Od spodu')],
    [('zestaw', 'W jednej skali: Custos, Velox, M-14 i czubki piór Aquili')],
    [('obok', 'Velox i M-14 z tej samej odległości'), ('mini', 'Rozmiar z gry z daleka: 120 px długości, powiększone 3 razy')],
    [('szyk', 'Nowa trójka w locie. Fregata leci najbliżej kamery, prawdziwą skalę widać niżej')],
    [('skala', 'W jednej skali: Aquila, a pod nią Velox, Custos, M-14, nowy niszczyciel i nowy pancernik')],
]


def czcionka(px):
    for n in ('bahnschrift.ttf', 'segoeui.ttf', 'arial.ttf'):
        try:
            return ImageFont.truetype(n, px)
        except OSError:
            pass
    return ImageFont.load_default(px)


def wczytaj(n):
    i = Image.open(OUT / f'{n}.png').convert('RGB')
    return i.resize((i.width * 3, i.height * 3), Image.NEAREST) if n == 'mini' else i


kafle, y = [], ODST
for r in RZEDY:
    w = (SZER - ODST * (len(r) + 1)) // len(r)
    im = [wczytaj(n) for n, _ in r]
    wys = [i.height if n == 'mini' else round(i.height * w / i.width) for i, (n, _) in zip(im, r)]
    h = min(v for v, (n, _) in zip(wys, r) if n != 'mini')         # obraz „mini” ma stały rozmiar, resztę kafla dopełnia tło
    assert max(wys) <= h + 2 or 'mini' in dict(r), ('kafle o różnych proporcjach ucięłyby obraz', r)
    for k, (i, (n, t)) in enumerate(zip(im, r)):
        x = ODST + k * (w + ODST)
        if n == 'mini':                         # bez skalowania: piksele mają zostać prawdziwe
            q = Image.new('RGB', (w, h), i.getpixel((2, 2)))
            q.paste(i, ((w - i.width) // 2, (h - i.height) // 2))
        else:
            q = i.resize((w, round(i.height * w / i.width)), Image.LANCZOS)
            d = (q.height - h) // 2
            q = q.crop((0, d, w, d + h))
        kafle.append((q, x, y, t))
    y += h + ODST
P = Image.new('RGB', (SZER, y), TLO)
d = ImageDraw.Draw(P)
for i, (q, x, y0, t) in enumerate(kafle):
    P.paste(q, (x, y0))
    if i == 0:
        d.text((x + 44, y0 + 34), t, font=czcionka(64), fill=ZLOTO)
        for k, s in enumerate(DANE):
            d.text((x + 46, y0 + 122 + 40 * k), s, font=czcionka(29), fill=TEKST, stroke_width=2, stroke_fill=(4, 6, 12))
        continue
    f = czcionka(30)
    b = d.textbbox((0, 0), t, font=f)
    d.text((x + 24, y0 + q.height - (b[3] - b[1]) - 30), t, font=f, fill=TEKST, stroke_width=3, stroke_fill=(4, 6, 12))
P.save(OUT / 'plansza.png', optimize=True)
print('plansza', P.size)
