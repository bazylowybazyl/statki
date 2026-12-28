"""Superkapitał Marsa („Olimp”) do gry. Droga i etapy jak u Aquili (`supercapital_tn/eksport_gry.py`), tu są tylko nastawy.

    python scripts/blender/olimp_mars/eksport_gry.py [etap…]

Model w pliku gry ma skalę 1:3, jak Augusta: warsztat liczy okręt wielkości klasy Capital, a do pełnych 5,3 km powiększa go gra
(`uklad.s` w `src/okrety-szkielet/modele.js`). Doki są puste: eskorta to w grze osobne okręty.
Superlaser jest częścią kadłuba. Lufa i cewki dają się rozstrzelać, a wylot (`marssuperlaser`) i oba ramiona baterii Deimos (`deimos`)
to stanowiska broni osiowej: gdy odpadną, działo milknie (`src/okrety-szkielet/walka/`).
"""
import re
import sys
from pathlib import Path

sys.dont_write_bytecode = True
TU = Path(__file__).resolve().parent
TN = TU.parent / 'supercapital_tn'
sys.path.insert(0, str(TN))
import eksport_gry as E

MODEL = 'olimp-mars'
E.MODEL, E.SKALA, E.SKRYPT = MODEL, 1 / 3, str(Path(__file__).resolve())
E.KATALOGI = [TU, TN, TU.parent / 'augusta_tn', TU.parent / 'mars']
E.ROBOCZY = E.REPO / '.tmp/blender/olimp-gra'
E.NARZEDZIA, E.EKS, E.FIZ = E.ROBOCZY / 'fizyka-wspolne', E.ROBOCZY / MODEL / 'eksport', E.ROBOCZY / MODEL / 'fizyka'
E.WYNIK, E.SKLAD = E.REPO / 'assets/statki-szkielet' / MODEL, E.ROBOCZY / 'sklad' / MODEL
# Farby floty zostają pod swoimi nazwami („Mars • …”): z nich gra zna lampy, okna i żar dysz.
E.MATERIALY, E.FARBY_GRY, E.ZAR, E.WYLOTY = {}, {}, 'Mars • dysza', True

# Wieniec wieży w skali pliku. Podwójne wieże mają wielkość z okrętu klasy Capital: wieniec modelu wieży (`WIENIEC_MARSA`) × skala floty.
SK = 1550 / 2449.6 / 3
E.RODZAJE = [('Wielka Valkyrie', 'marsvalkyrie4', 92 * .82 / 3), ('Valkyrie', 'marsvalkyrie', 39 * SK), ('Phobos', 'marsphobos', 32 * SK),
             ('Flak', 'marsflak', 15 * SK), ('Laser PD', 'marspd', 13 * SK)]
E.WYRZUTNIE = [('Wyrzutnia Hydry', 'marsvls', 1.0), ('Wyrzutnia torped', 'marstorpeda', .01), ('Wyrzutnia deimos', 'deimos', 1.0),
               ('Wyrzutnia superlaser', 'marssuperlaser', 1.0)]
E.SZYJA = (0, 0, 0, 0)
# Burtę dzielą wręgi, a okapy i listwy biegną przez cały okręt, więc przed cięciem każda warstwa pancerza to jeden obiekt na burtę.
E.SCAL = [(r'Pancerz (barku|grzbietu|dolny|spodu|wewnętrzny) \d+( podkład)?', r'Pancerz \1\2'), ('Okap burty', 'Pancerz barku'),
          ('Próg kanału', 'Pancerz grzbietu'), ('Listwa dolna burty', 'Pancerz dolny'), (r'Gondola krawędzie|Gondola obręcz \d', 'Gondola wierzch'),
          (r'Ściana wewnętrzna ramienia podkład', 'Ściana wewnętrzna ramienia'), ('Krawędź spodu', 'Pancerz środkowy spodu'),
          (r'Pas dział|Pole działa dziobowego|Tafla .+|Studnia wieży \d', 'Pancerz grzbietu'), (r'Studnia wieży dolnej \d', 'Pancerz spodu'),
          (r'(.+?) dach', r'\1'), (r'Rama wyrzutni \d', 'Pokład rufowy'), (r'Tablica numeru \d', 'Tablica numeru')]
_nazwa, _model = E.nazwa_gry, E.model


def nazwa_gry(dzial, n):
    """Okna, światła i numery to same drobiazgi na blasze, więc jadą z najbliższą płytą. Maszty nie są płytami."""
    if re.match(r'Światła|Numer|Galeria okien|.* okna( [LP])?$', n):
        return 'emisja__' + E.slug(n)
    if n.startswith('Maszty'):
        return 'detal__osprzet-' + E.slug(n)
    return _nazwa(dzial, n)


def generator(poziom):
    sys.path[:0] = [str(TU), str(TN)]
    import ol_farby
    import warsztat as W
    W.POZIOM = poziom
    ol_farby.zbuduj(W.PALETA, prosto=True)
    import ol_okret
    if poziom == 1:
        listwy_w_kawalkach()
    ol_okret.zbuduj()
    return W


def listwy_w_kawalkach(dl=270.0, szew=1.2):
    """Okapy i listwy biegną przez cały okręt. Cięcie na płyty nie umiało ich domknąć i zostawiało jedną blachę na 4,6 km,
    więc generator robi je od razu w kawałkach wielkości płyty. Końce kawałków dzieli szew: stykające się warsztat zespawałby z powrotem."""
    import numpy as np
    import powierzchnie as Po
    calosc = Po.loft

    def loft(Q, mat, gladko=True, konce=(True, True), cel=None):
        Q = np.asarray(Q, float)
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q.mean(1), axis=0), axis=1))]
        n = int(np.ceil(s[-1] / dl))
        if n < 2 or cel is not None or not all(konce):
            return calosc(Q, mat, gladko, konce, cel)
        g = sorted({int(np.argmin(np.abs(s - s[-1] * k / n))) for k in range(n + 1)})
        for a, b in zip(g, g[1:]):
            q = Q[a:b + 1].copy()
            if a:
                q[0] += (Q[a + 1] - Q[a]) * szew / (s[a + 1] - s[a])
            if b < len(Q) - 1:
                q[-1] += (Q[b - 1] - Q[b]) * szew / (s[b] - s[b - 1])
            calosc(q, mat, gladko)
    Po.loft = loft                                      # bierze ją `listwa`; części, które wołają `loft` wprost, zostają całe


def model(poziom):
    """Okręt z generatora z nazwami dla gry: superlaser wchodzi do kadłuba, osiowe lufy stają się stanowiskami, okna dostają własną farbę."""
    bpy = _model(poziom)
    ob = list(bpy.context.scene.objects)
    dzialy = {o.name: o.users_collection[0] for o in ob}
    systemy = next(k for k in bpy.data.collections if k.name == 'Systemy')
    okno = bpy.data.materials['Mars • bialy'].copy()
    okno.name = 'Mars • okno'
    for o in ob:
        n = o.name
        if poziom > 1 and n.startswith(('Wyrzutnia', 'Deimos lufa', 'Superlaser wylot')):
            bpy.data.objects.remove(o)                  # stanowiska dokłada do dalekich poziomów `hullfall-lod.mjs`, z numerem płyty
            continue
        if n.startswith(('Superlaser lufa', 'Superlaser komora', 'Cewka superlasera', 'Szyny wiązki')):
            dzialy[n].objects.unlink(o)
            systemy.objects.link(o)
        if ' okna' in n:
            for s in o.material_slots:
                if s.material.name == 'Mars • bialy':
                    s.material = okno
        o.name = re.sub(r' -(\d)', r' rufowa \1', n)    # wręgi za cytadelą mają ujemne numery
    if poziom == 1:
        for strona in 'LP':
            lufy = [o for o in bpy.context.scene.objects if re.fullmatch(rf'Deimos lufa \d {strona}', o.name)]
            with bpy.context.temp_override(active_object=lufy[0], object=lufy[0], selected_objects=lufy, selected_editable_objects=lufy):
                bpy.ops.object.join()
            lufy[0].name = 'Wyrzutnia deimos ' + strona
        bpy.data.objects['Superlaser wylot'].name = 'Wyrzutnia superlaser'
    bpy.context.view_layer.update()
    return bpy


E.nazwa_gry, E.generator, E.model = nazwa_gry, generator, model

if __name__ == '__main__':
    if 'bpy' in sys.modules:
        E.scena_lod() if sys.argv[-1] == 'lod' else E.scena_plyt()
    else:
        E.main(sys.argv[1:] or ['plyty', 'konstrukcja', 'pelny', 'rzadki', 'dopisz', 'lod', 'gra'])
