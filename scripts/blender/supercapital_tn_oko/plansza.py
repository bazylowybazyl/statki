"""Plansza propozycji: ujęcia z podpisami na jednym arkuszu. Zwykły Python z PIL: python plansza.py → out/plansza.png."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parents[3] / '.tmp' / 'blender' / 'supercapital-tn-oko' / 'out'
SZER, ODST, TLO, TEKST, ZLOTO = 2400, 14, (6, 9, 16), (222, 216, 202), (214, 164, 84)
RZEDY = [
    [('final-dziob', 'Argus, okręt-oko')],
    [('final-gora', 'Z góry: tęczówka to reaktor pierścieniowy, w źrenicy stoi mostek')],
    [('final-oko2', 'Reaktor i mostek z bliska'), ('final-poklad', 'Pokład startowy; maszyny wylatują szczeliną w dziobie')],
    [('final-rufa', 'Pięć silników w grocie, żyły mocy od reaktora'), ('final-przod', 'Od dziobu: ostrze rozcięte torem startowym')],
    [('final-spod', 'Od spodu: zamknięta przesłona, tędy wyrzuca się rdzeń'), ('szyk', 'W jednej skali: Mars, Bellator, Argus, Aquila')],
    [('final-burta', 'Z boku')],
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
    h = min(round(i.height * w / i.width) for i in im)
    for k, (i, (_, t)) in enumerate(zip(im, r)):
        q = i.resize((w, round(i.height * w / i.width)), Image.LANCZOS)
        d = (q.height - h) // 2
        kafle.append((q.crop((0, d, w, d + h)), ODST + k * (w + ODST), y, t, len(r) == 1))
    y += h + ODST
P = Image.new('RGB', (SZER, y), TLO)
d = ImageDraw.Draw(P)
for i, (q, x, y0, t, duzy) in enumerate(kafle):
    P.paste(q, (x, y0))
    f = czcionka(64 if i == 0 else 30)
    b = d.textbbox((0, 0), t, font=f)
    if i == 0:
        d.text((x + 44, y0 + 36), t, font=f, fill=ZLOTO)
    else:
        d.text((x + 24, y0 + q.height - (b[3] - b[1]) - 30), t, font=f, fill=TEKST, stroke_width=3, stroke_fill=(4, 6, 12))
P.save(OUT / 'plansza.png')
print('plansza', P.size)
