# BARWY WIEŻ I MURU: lista lewej strony (`lewa21/barwy_lewa.py`, a w niej dworzec) i kilka wpisów dopisanych na końcu. Kody alfy to słownik ringu.
# Kula i jarzmo się obracają, więc ich pancerz ma kod .11: powierzchnia bez spoin płyt, które materiał ringu liczy z miejsca na ringu (jeździłyby po kuli).
# Spoiny kuli są bryłami w modelu. Baszty i mur stoją, więc biorą zwykłe kody kamienia (0 bloki, .035 gładki) i ściany technicznej (.41).
import sys
from pathlib import Path

BLENDER = Path(__file__).resolve().parents[1]
for k in ('dworzec21', 'lewa21'):
    if str(BLENDER / k) not in sys.path: sys.path.append(str(BLENDER / k))      # na końcu: moduły tego katalogu mają pierwszeństwo
import barwy
import barwy_lewa

NOWE = [
    ('PANCERZ', (.63, .562, .455), .11),         # porcelana płyt kuli
    ('PANCERZ_J', (.72, .652, .540), .11),       # jaśniejsza: czapki, obrzeża
    ('PANCERZ_C', (.51, .452, .365), .11),       # ciemniejsza: pokrywy, drugi ton płyt
    ('PANCERZ_D', (.40, .355, .285), .11),       # działko z daleka: pancerz, żebra i klin razem
    ('KLIN', (.030, .050, .098), .11),           # granat klina
    ('KLIN_J', (.062, .092, .155), .11),         # granat jaśniejszy: ścięte krawędzie, płyciny
    ('ZEBRO_C', (.058, .066, .080), .11),        # lamele chłodzenia
    ('ZEBRO_J', (.165, .125, .078), .11),        # ich krawędzie: przygaszony brąz
    ('ZEBRO_D', (.105, .085, .062), .11),        # chłodnica z daleka: lamele, ich krawędzie i rdzeń razem
    ('SPOINA', (.050, .047, .044), .11),         # dno szczelin między płytami
    ('SZCZELINA', (.105, .43, 1.0), 1.0),         # światło lasera w klinie
    ('SZCZELINA_C', (.030, .110, .300), .61),    # jego odblask na ściankach szczeliny
    ('MASZYNA', (.040, .058, .092), .035),       # granatowe maszyny muru
    ('MASZYNA_J', (.080, .108, .155), .035),
    ('MASZYNA_T', (.070, .094, .135), .41),      # to samo w okładzinie technicznej: panele i żaluzje z materiału ringu
    ('RURA_S', (.17, .185, .205), .035),         # stalowe rury
    ('PAS_SWIATLA', (1.0, .66, .30), .81),       # ciepły pas na baszcie i linia na krawędzi muru
    ('LINIA_MURU', (1.0, .70, .37), .82),        # linia światła na krawędzi: w grze rysuje ją pręt obrazu muru, tu świeci w wypieku i na renderach
    ('PAS_CIEPLY', (1.0, .60, .27), .61),        # szersze, przygaszone pole pasa z bliska
    ('OKNO_W', (1.0, .60, .26), .61),            # okienko obsługi: rząd w opasce korony
    # porcelana wież: o ton cieplejsza od pokładu, jak na przyjętych obrazach
    ('PORCELANA', (.60, .530, .425), 0.0), ('PORCELANA_J', (.71, .640, .525), .035), ('PORCELANA_C', (.33, .292, .235), .035),
    ('PORCELANA_S', (.43, .382, .310), .035),    # w cieniu: wsporniki, tyły, spody
    ('LAMPA_S', (.62, .38, .17), .61),           # świecący sufit galerii
    ('PAS_D', (.80, .47, .20), .61),             # przygaszony brzeg pasa światła na poziomie średnim
    # dalsze poziomy: średnie barwy bliższych
    ('ZLOBEK_D', (.43, .378, .302), .035),        # rowek żłobkowania na poziomie średnim
    ('OPASKA_D', (.62, .36, .15), .61),          # opaska z oknami: światło i granat razem
    ('KAD_M', (.25, .285, .32), .035), ('KAD_R', (.36, .39, .42), .035), ('KAD_S', (.046, .061, .082), .035),      # kadłub ringu na renderach (`BARWY_STOCZNI`)
    ('RURY_D', (.46, .310, .150), .035), ('MASZYNY_D', (.165, .152, .142), .035), ('MASZYNA_D', (.095, .105, .126), .035), ('SPOD_D', (.085, .098, .124), .035), ('STAL_D', (.190, .195, .205), .035),      # mur z daleka: rury i maszyny razem
    ('TRZON_D', (.53, .468, .375), .035), ('KORONA_T', (.52, .440, .340), .035),
]
if barwy.BARWY[-1][0] != NOWE[-1][0]: barwy.BARWY.extend(NOWE)
barwy.NUMER.update({n: i for i, (n, _, _) in enumerate(barwy.BARWY)}); vars(barwy).update(barwy.NUMER)
globals().update(barwy.NUMER)
tabela = barwy.tabela
