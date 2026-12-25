# Pokład lewej strony ringu: modele

Generatory numpy (bez Blendera) → zestaw gry `assets/terra-nova/lewa21/`. Wymiary i funkcje: `docs/nowa-gra/KONTRAKT-lewa-strona-i-kolej.md`, punkt 12.2. Małe statki mają własny katalog `statki/`.

```bash
python scripts/blender/lewa21/kontrola_siatek.py [id …]   # trójkąty, zwrot ścian, obrys
python scripts/blender/lewa21/wywoz.py [id …]             # siatki → .tmp/lewa21/surowe
node scripts/lewa21-gry.mjs [id …]                        # wypiek światła, pliki GLB, lewa21.json (razem ok. minuty)
node --test tests/lewa21Zestaw.test.mjs
```

| Plik | Co |
|---|---|
| `czesci.py` | spis modeli: id → funkcja (szczegółowość 2 z bliska, 1, 0 z daleka) |
| `klocki.py`, `barwy_lewa.py` | wspólne bryły; barwy z kodem powierzchni (kodu .35, okien mieszkań, nie ma) |
| `stacja_hala`, `stacja_czolo`, `stacja_znak`, `pawilony`, `maszt`, `keja`, `parking`, `wieza_nadzoru`, `skraj`, `pochylnia_dal` | modele |
| `daleko.py` | najdalszy poziom wszystkich modeli |
| `drzewa_obrazki.py` | drzewa w obrazach z Blendera: płytki z obrazkami gatunków, wzór z `src/3d/dworzec21/drzewa.js` |

- **Osie**: x wzdłuż ringu (0 w środku modułu), y = bok od osi kanału, z od płaszczyzny gry, metry.
- **Światło**: lampy z modelu oświetlają go w wypieku (110 próbek, trzy odbicia), wynik siedzi w wierzchołkach jako łuna. Moc lamp na moduł: `MOC_LAMP` w `lewa21-gry.mjs`. Szkło malowane na dalszych poziomach dostaje łunę wnętrza z tabeli `WNETRZE`.
- **Poziomy** porównuj na tym samym kadrze i w nocy: różnice w barwie dachu hali, szklarni i dróg wychodziły dopiero wtedy.
- **Łoża** `parking.py` czyta prosto z `SZEREGI_LOZ` i `SZEREGI_DWORCA` w `lewa21.js` (przez `node`): po zmianie liczb przelicz `parking`. Inny układ na próbę, bez ruszania gry: `LEWA21_SZEREGI=<plik.json>` (`{ loza, dworzec }`). Przerwy między grupami model znajduje sam (`przerwy`) i stawia w nich dystrybutor, obsługę albo zejście.
- **Okrąg łoża**: odcinki `KREG` świecą zawsze, `KREG_Z` (zielony kanał 0) tylko przy zajętym; barwę daje stan łoża w grze.
- **Ekrany**: `ekran` to płaszczyzna na treść gry, `spoczynek` za nią to strzałka i linie rozkładu, które widać, dopóki treści nie ma.
- **Końce modułów** stojących w rzędzie biorą łunę ze środka (`CIAGLE`, `zeSrodka`), bo wypiek nie widzi lamp sąsiada.
- **Zieleń** ma kod .11 (bez spoin płyt), plamy i przetarcia dokłada wypiek (`trawa`). Drzewa z bliska rysuje gra z obrazków `tor21-drzewa`; bryły koron z `drobne.drzewo` to daleki plan.

## Obrazy

Najszybciej i najbliżej gry, bez karty: `node scripts/lewa21-podglad.mjs port,poklad,parking kolej=1 [noc=1]` (prawdziwe shadery na procesorze, ok. 30 s na kadr).

Drzewa są tam pustymi płytkami, bo Node nie czyta WebP.

W Blenderze (drzewa z tych samych obrazków co w grze, `drzewa_obrazki.py`), przez kolejkę, z `TOR21_DANE=<główny folder>/.tmp/lewa21/baza`:

```bash
node scripts/blender/tor21/wspolne/eksport_bazy.mjs --miejsce port --cel "$TOR21_DANE"   # raz: miasto i kanał przy stacji
node scripts/blender/lewa21/dane_obrazow.mjs                                             # układ i modele toru, po ich zmianie
blender -b --factory-startup --python scripts/blender/lewa21/podglad.py -- co=hala:0:0,hala-czolo:473:0 oko=1500,3900,-560 cel=380,4640,-500 nazwa=proba
blender -b --factory-startup --python scripts/blender/lewa21/render_port.py -- widok=gra x=2400 nazwa=proba      # cała stacja; LEWA_NOC=1 — noc
blender -b --factory-startup --python scripts/blender/lewa21/tyly.py -- hala                                      # ściany odwrócone tyłem
```
