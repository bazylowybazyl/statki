# ARKUSZ Z PODPISAMI: python scripts/blender/stocznia_wojskowa/arkusz.py [postep]  → arkusz.jpg (jedna kolumna, czytelna na telefonie) albo postep.jpg z tego, co już jest
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
from warsztat import WY

PODPISY = [
    ('1-start', 'Pierwszy kadr gry', 'Velox w uchwytach gniazda N1: paliwo od rufy, trap dla załogi, z przodu wyjście w basen'),
    ('2-basen', 'Wyjście w basen', 'Po prawej Aquila przy nabrzeżu, po lewej Augusta w budowie pod szponami z suwnicami'),
    ('3-z-kosmosu', 'Stocznia od strony kosmosu', 'Pochylnia otwarta w przestrzeń, wieże takie same na górze i na dole krawędzi'),
    ('4-brama-i-kanal', 'Brama i kanał', 'Rozsunięte grodzie, złota linia prowadzi do kanału, po lewej stacja szybkiej kolei'),
    ('5-sprzet-gniazda', 'Sprzęt gniazda', 'Uchwyty, przewody i galerie dla załogi z bliska'),
    ('6-plan', 'Plan z góry', 'Złota linia: droga gracza. Turkusowa: okręty kapitalne prosto w kosmos'),
    ('7-przekroj', 'Przekrój', 'Wysokości w metrach, 0 to poziom gry'),
]


def main(nazwa='arkusz', dop='', szer=1080):
    P = [(WY / f'{k}{dop}.png', t, o) for k, t, o in PODPISY if (WY / f'{k}{dop}.png').exists()]; f = lambda n, r: ImageFont.truetype(f'C:/Windows/Fonts/{n}', r); wys = round(szer * 9 / 16); pas, gora = 112, 140; im = Image.new('RGB', (szer, gora + len(P) * (wys + pas)), (11, 15, 22)); d = ImageDraw.Draw(im); d.text((32, 26), 'Stocznia wojskowa Terra Novy', font=f('segoeuib.ttf', 46), fill=(238, 232, 220)); d.text((32, 86), 'Projekt z Blendera, prawdziwa skala i światło, okręty z gry', font=f('segoeui.ttf', 27), fill=(168, 176, 190)); y = gora
    for nr, (p, t, o) in enumerate(P, 1): im.paste(Image.open(p).convert('RGB').resize((szer, wys), Image.LANCZOS), (0, y)); d.text((32, y + wys + 12), f'{nr}. {t}', font=f('segoeuib.ttf', 33), fill=(238, 232, 220)); d.text((32, y + wys + 58), o, font=f('segoeui.ttf', 24), fill=(168, 176, 190)); y += wys + pas
    im.save(WY / f'{nazwa}.jpg', quality=90); print(WY / f'{nazwa}.jpg', im.size)


main(*sys.argv[1:3])
