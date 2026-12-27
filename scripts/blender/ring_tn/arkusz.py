# ARKUSZ Z PODPISAMI: python scripts/blender/ring_tn/arkusz.py  → .tmp/ring-wyglad/blender/arkusz.jpg (jedna kolumna, czytelna na telefonie)
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

TU = Path(__file__).resolve().parent; sys.path.append(str(TU.parent / 'tor21/wspolne'))
from blokada import wspolne_repo

KAT = wspolne_repo() / '.tmp/ring-wyglad/blender'
PODPISY = [
    ('a', 'Ring z 500 km', 'Klamry co 587 km, żebra co 29 km, port i miasto na krawędzi w prawdziwej skali'),
    ('b', 'Ring z 20 000 km', 'Zostają: jasna obręcz, klamry jak podziałka i linie światła po nocnej stronie'),
    ('c', 'Dolna ściana z przelotu', 'Dwie porcelanowe wargi, świecąca arkada, wieże z kulami w obie strony'),
    ('d', 'Brama odnogi', 'Kolej schodzi z lądu (u góry), okrąża krawędź i wyjeżdża na plecy (u dołu)'),
    ('e', 'Plecy z kolei', 'Rogi żeber trzymają szynę, łuk to klamra; po bokach chłodnice, baterie, doki'),
    ('f', 'Klamra nad lądem', 'Widok z toru głównego, następne klamry widać aż pod Ziemię'),
    ('g', 'Okręt przechodzi przez tarczę', 'Błona nie świeci, widać tylko załamanie obrazu wokół kadłuba'),
]


def main(szer=1080, dop=''):
    f = lambda n, r: ImageFont.truetype(f'C:/Windows/Fonts/{n}', r); wys = round(szer * 9 / 16); pas = 118; gora = 150; im = Image.new('RGB', (szer, gora + len(PODPISY) * (wys + pas)), (11, 15, 22)); d = ImageDraw.Draw(im)
    d.text((32, 30), 'Ring Terra Novy: projekt wyglądu', font=f('segoeuib.ttf', 46), fill=(238, 232, 220)); d.text((32, 92), 'Modele z Blendera, prawdziwa skala, światło jak w grze', font=f('segoeui.ttf', 28), fill=(168, 176, 190)); y = gora
    for nr, (k, t, o) in enumerate(PODPISY, 1):
        im.paste(Image.open(KAT / f'{k}{dop}.png').convert('RGB').resize((szer, wys), Image.LANCZOS), (0, y)); d.text((32, y + wys + 14), f'{nr}. {t}', font=f('segoeuib.ttf', 34), fill=(238, 232, 220)); d.text((32, y + wys + 60), o, font=f('segoeui.ttf', 25), fill=(168, 176, 190)); y += wys + pas
    im.save(KAT / 'arkusz.jpg', quality=90); print(KAT / 'arkusz.jpg', im.size)


main(dop=sys.argv[1] if len(sys.argv) > 1 else '')
