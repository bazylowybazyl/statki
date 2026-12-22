"""Plansza niszczyciela: ujęcia z podpisami na jednym arkuszu i porównanie w skali. Zwykły Python z PIL: python ns_plansza.py → out/plansza.png."""
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parents[3] / '.tmp' / 'blender' / 'niszczyciel-tn-nowy' / 'out'
SZER, ODST, TLO, TEKST, ZLOTO, SZARY = 2400, 14, (6, 9, 16), (222, 216, 202), (214, 164, 84), (150, 152, 160)
RZEDY = [
    [('final-dziob', 'Niszczyciel Terra Novy')],
    [('final-gora_s', 'Z góry: dziób rozcięty na dwa ostrza, talia z reaktorem, biodra nad dwoma silnikami')],
    [('final-gra', 'Kamera jak w grze'), ('final-rufa', 'Od rufy: dwa duże silniki, między nimi rzędy okien')],
    [('final-przod', 'Od dziobu: trzy wieże obok siebie, dwie wyżej na biodrach'), ('final-wieze', 'Przednie baterie, wyrzutnie i reaktor pod belkami')],
    [('final-ostrza', 'Ostrza z bliska: maszynownia w ścianach rozcięcia'), ('final-wlot', 'Wlot między kadłubem a biodrem')],
    [('final-mostek', 'Nadbudówka z masztem'), ('final-pawez', 'Pawęż i silniki')],
    [('skala', 'W jednej skali')],
    [('trojka', 'Trzy niszczyciele w jednej skali: M-07 z Marsa, nowy, Hasta'), ('final-spod', 'Od spodu')],
    [('final-burta', 'Z boku')],
]
OPISY = {'Aquila': 'Aquila, supercapital', 'Pancernik': 'nowy pancernik', 'Niszczyciel': 'nowy niszczyciel', 'Hasta': 'Hasta, dzisiejszy', 'M-07': 'M-07, Mars'}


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
    h = min(round(i.height * w / i.width) for i in im)
    for k, (i, (n, t)) in enumerate(zip(im, r)):
        q = i.resize((w, round(i.height * w / i.width)), Image.LANCZOS)
        d = (q.height - h) // 2
        kafle.append((n, q.crop((0, d, w, d + h)), ODST + k * (w + ODST), y, t))
    y += h + ODST
P = Image.new('RGB', (SZER, y), TLO)
d = ImageDraw.Draw(P)
for i, (n, q, x, y0, t) in enumerate(kafle):
    P.paste(q, (x, y0))
    f = czcionka(64 if i == 0 else 30)
    b = d.textbbox((0, 0), t, font=f)
    assert b[2] < q.width - 40, f'podpis nie mieści się w kaflu: {t}'
    if i == 0:
        d.text((x + 44, y0 + 36), t, font=f, fill=ZLOTO)
    else:
        yt = y0 + q.height - 58                              # ciemne tło, bo część kafli jest jasna aż po brzeg
        pole = (x + 10, yt - 8, x + 38 + b[2], y0 + q.height - 10)
        P.paste(Image.blend(P.crop(pole), Image.new('RGB', (pole[2] - pole[0], pole[3] - pole[1]), TLO), .78), pole[:2])
        d.text((x + 24, yt), t, font=f, fill=TEKST)
    if n == 'skala':                                        # nazwy i długości pod okrętami
        for k, p in json.loads((OUT / 'skala.json').read_text(encoding='utf-8')).items():
            f1, f2 = czcionka(28), czcionka(24)
            for nr, (s, ff, barwa) in enumerate(((OPISY[k], f1, ZLOTO if k == 'Niszczyciel' else TEKST), (f"{p['dl']:.0f} j.", f2, SZARY))):
                sz = d.textlength(s, font=ff)
                d.text((x + p['x'] * q.width - sz / 2, y0 + p['y'] * q.height + 8 + 32 * nr), s, font=ff, fill=barwa, stroke_width=2, stroke_fill=(4, 6, 12))
P.save(OUT / 'plansza.png')
print('plansza', P.size)
