# Wieże i mur lewej strony ringu: modele

Generatory numpy (bez Blendera) → zestaw gry `assets/terra-nova/wieze21/`. Wymiary, osie, budżety: `docs/nowa-gra/KONTRAKT-ksztalt-lewej-strony.md`, punkty 3 i 5.

```bash
python scripts/blender/wieze21/wywoz.py [id …]       # siatki → .tmp/wieze21/surowe
node scripts/wieze21-gry.mjs [id …]                  # wypiek światła, pliki GLB, wieze21.json i burta.json (razem ok. pół minuty)
node --test tests/wieze21Zestaw.test.mjs
```

| Plik | Co |
|---|---|
| `czesci.py` | spis modeli: id → zestaw i funkcja (szczegółowość 2 z bliska, 1, 0 z daleka) |
| `kula.py` | kule trzech wielkości, działko, jarzma; wymiary w promieniach R |
| `baszta.py` | trzy baszty (górna połowa i jej odbicie), oprawa kuli w ścianie, wsporniki do kadłuba |
| `mur.py` | gzyms, pasy lica, rama Y, słup, dolne żebra; profil kadłuba z umowy |
| `pomoc.py`, `barwy_wiez.py` | wspólne bryły; barwy z kodem powierzchni |
| `sceny.py`, `podglad.py` | rendery w Cycles przez wspólną blokadę karty |

- **Osie**: +X z lotem, +Y ku kosmosowi, +Z w górę, metry. Kąt α od czoła (+Y) ku lotowi.
- **Zero**: baszta na osi, z bezwzględne; kula, jarzmo i działko w środku kuli, lufa ku +Y; mur według tabeli 5.2 umowy.
- **Kod .11** mają części obrotowe: spoiny płyt liczone z miejsca na ringu jeździłyby po kuli. Duże spoiny kuli są w modelu.
- **Szczelina** (kod 1,0, barwa niebieska) i jej ścianki (.61): siłę światła daje gra ze stanu kuli. Łuna na klinie pochodzi tylko od szczeliny, na reszcie kuli tylko od lampek.
- **Linie na krawędziach muru** rysuje obraz (`src/3d/lewa21/mur.js`). W modelach jest dla nich rowek w gzymsie i listwa pod dolną krawędzią, a warstwa `swiatlo0` świeci w samym wypieku.
- **Styki**: rury, półki i krawędzie dochodzą do X = ±473 na tych samych wysokościach we wszystkich odmianach (pilnuje test). Nowa odmiana pasa musi to zachować.
- **Zarys baszty** jest bryłą kolizji: poza oprawą kuli w ścianie model wystaje najwyżej 5 m, więc balkony i galerie są cofnięte w trzon.

## Rendery

```bash
blender -b --factory-startup --python-exit-code 1 --python scripts/blender/wieze21/podglad.py -- scena=sciana ujecia=mur-lico szer=1600 [noc=1]
```

Sceny i ujęcia są w `sceny.py`; miejsca wież i elementów muru bierze z `.tmp/lewa21/ksztalt/skrypty/wieze21.json` (układ gry zapisany do pliku).
