---
paths:
  - "src/3d/shield3D.js"
  - "src/3d/shield/**"
  - "src/game/shieldBreach.js"
  - "shieldSystem.js"
  - "src/okrety-szkielet/tarcze/**"
  - "src/gra/tarcze/**"
  - "tests/tarczeRdzen.test.mjs"
  - "tests/tarczeObraz.test.mjs"
  - "dema/tarcza-wyglad/**"
  - "dema/tarcza-wyglad.html"
---

# Tarcze: pula slotów, przebicie, twardość, wygląd pokazanej tarczy

> STAN 2026-12-14: sekcje o wpięciu w starą grę są historyczne (tag `checkpoint-stara-gra-2026-12-13`) — dawna pula i demo
> `dema/tarcza-webgpu.html` zostają bez zmian; NOWA GRA — sekcja „Nowa gra: tarcze 3D” na końcu.

> Reguła obszaru (podział AGENTS.md, 2026-10-19). Claude Code wczytuje ją sam, gdy czytasz albo edytujesz plik pasujący do `paths`. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Odnośnik „§ X” = nagłówek sekcji w tej albo innej regule (`grep -rn "## X" .claude/rules`). Nową wiedzę o obszarze dopisuj tutaj: stan i zasady w czasie teraźniejszym, historię i wyniki pomiarów — do `docs/`.

## Tarcze: wygląd z dema WebGPU (2026-10-05; `src/3d/shield3D.js`, `src/3d/shield/`, opis `docs/webgpu/DEMO-TARCZA.md` § W grze)

- Rozgrywka bez zmian (`shieldSystem.js`: stany, obrys r(θ), `registerShieldImpact` — rekord trafienia niesie `damage`). Tarcza PRZEZROCZYSTA: widać ją tylko w miejscu trafienia (płytki-heksy na czaszy nad obrysem — ciało miękkie, żar, szwy naprężenia, fala, iskry ślizgające się po czaszy, światła trafień, załamanie w warstwie DIST) i przy pęknięciu (czoło rys od ostatniego trafienia, płytki kruszą się — `SHIELD_SHATTER`, celowo powściągliwie: pole pęka, okręt nie wybucha). Dawna kopuła z łatami i `shieldImpactFx` usunięte.

- PULA SLOTÓW (`shieldPool.js`): 12 slotów × 4096 płytek w jednym zestawie buforów i jedna pula iskier; każdy kernel = jeden dispatch po wszystkich slotach, cała klatka = jedno `renderer.compute(lista)` w kroku `Core3D.fx` „tarcze”, jeden rysunek płytek (warstwa 7) i jeden w DIST. Slot dostaje tarcza trafiona / pękająca i ≥ `ShieldTuning.minPx` (9 px) na ekranie; spokój 4,5 s, koniec pęknięcia, zgaszenie albo zejście z ekranu go zwalnia; pełna pula wypiera najmniej ważną (×1,5 zapasu, ≤ 3 przydziały na klatkę). W spoczynku zero dispatchy i rysunków. Nie dokładaj zasobów GPU per tarcza — nowe dane per tarcza = pole bloku slotu (`SLOT`, `SLOT_VEC4`) albo wycinek wspólnego bufora.

- Limity wiązań pilnuje `tests/shieldPool.test.mjs` (kernele ≤ 8 buforów storage — stan pękniętej płytki mieszka w buforach przyczepionej: `defA` = prędkość lotu, `heatA` = życie i rodzaj, przebicie B w `waveA.w` = ±(1 + B); ≤ 8 buforów wierzchołków). Pole dema (fala, energia, przebicie) liczone na siatce płytek.

- PRZEBICIE (mechanika — zmienia rozgrywkę): długi ostrzał w jeden punkt przegrzewa pole, płytki odpadają, dziura zamyka się po ostygnięciu. Mapa dziur wraca z GPU co 0,1 s i idzie do gry KANAŁEM ZWROTNYM (RW-29): `shield3D.js` pisze rekord na slot puli do RET (`src/render/returnLayout.js`: slot + generacja encji z `RenderSlots`, klucz obrysu `shieldProfileHash`, bity płytek), gra raz na klatkę przed fizyką (`ShieldBreach.refresh()`, `src/game/shieldBreach.js`) stawia `encja.__shieldBreach` (tania flaga) i sama testuje punkt `isShieldBreachedAt(encja, x, y)` na siatce płytek (`acquireShieldLattice`) z pozy gry — render nie pisze flagi i gra go nie pyta. Pocisk w dziurze nie jest blokowany, do końca lotu pomija tę tarczę (`b.shieldPassed`) i trafia kadłub z `bypassShield` (pętla kandydatów w `index.html`); wiązki (`resolveBeamWorldHit` → `out.breach`) i rakiety (`rocketSystem3D._onHit`) tak samo. Nowa ścieżka obrażeń zatrzymywanych przez tarczę — ten sam test. Działa tylko dla tarcz w slocie (na ekranie). KLASA trafienia (`shieldImpactClass`, `src/data/weapons.js`): „special” (duży efekt i szybkie przebicie) tylko dla ciężkiego, wolnego strzału ciężkich gniazd — ≥ `SHIELD_SPECIAL_MIN_DAMAGE` (150) i przeładowanie ≥ `SHIELD_SPECIAL_MIN_COOLDOWN` (1 s); szybkostrzelne specjale (Goliath, Plasma Gatling) liczą się jak „main” (decyzja użytkownika 2026-10-11 — zasłaniały Atlasa i przebijały tarczę w ~1,3 s; `tests/shieldImpactClass.test.mjs`).

- TWARDOŚĆ i POKAZANIE (2026-10-05): `encja.shield.hardness` (domyślnie 1) → slot `SLOT.HARD` — próg przebicia × twardość, narastanie przebicia ÷ √twardość (`ShieldTuning.threshold` / `breachRate`); Atlas ma 2,5 z katalogu kadłubów (`playerHullCatalog.js` → `shield.hardness` → `ship.shield.baseHardness`), tryb TARCZE mnoży × 3 (`applyShipStance`). `encja.shield.show` (`SLOT.HARD.z`, narasta / gaśnie w `showFade`) — slot trzymany na czas pokazania; domyślnie tarcza niewidoczna.

- WYGLĄD POKAZANEJ TARCZY (2026-10-12, zgłoszenie użytkownika: „zwykłe heksy, mało przypomina tarczę — w idle brakuje feelu”; dawniej równa siatka podwójnych linii o stałej jasności): CZASZA POLA (`ShieldPool.fieldMesh`, instancja = slot, siatka polarna `SHIELD_FIELD_RINGS`, r(θ) z binów slotu w wierzchołkach — `profileRFrom`, ta sama Catmull-Rom co obrys gry) — gładki świecący brzeg na t = 1 (grubość ≥ `limbPx`, tylko on ponad progiem bloomu), poświata do wnętrza i pas przy krawędzi, w warstwie DIST soczewka przy krawędzi (`fieldDistMesh`); siatka płytek jako FAKTURA pola: spokojne płytki się stykają (jeden szew zamiast dwóch linii ze szczeliną — `gapEff`), szwy ~1,8 px wygładzone po `fwidth` i gasnące przy drobnych komórkach (oddalenie), nad kadłubem prawie niewidoczne, ku krawędzi pola jaśniejsze, przed postrzępionym brzegiem siatki gasną; PRĄDY ENERGII (`fieldFlow` — szum tile2D w odstępach siatki, wspólny dla płytek, czaszy i poświaty na pancerzu), migające komórki, ZMARSZCZKI (`emitRipples` w shield3D.js: słabe zdarzenia samej fali — `evB.z = 1`, bez krateru i energii — fizyka fali przechyla płytki, tło pod polem lekko drży); komórki zapalają się / gasną w LOSOWEJ kolejności (bez fali po siatce), słabe pole (< 35% HP) czerwienieje, gubi komórki i drga. Wszystko × `SLOT.HARD.z` — niepokazana tarcza rysuje się bit w bit jak dawniej (trafienia, pęknięcie, przebicie bez zmian). Strojenie `ShieldTuning.field` (`limb`, `limbWidth`, `limbPx`, `rim`, `lattice`, `flow`, `flowSpeed`, `twinkle`, `sheen`, `lens`, `hullTint`, `ripple`, `rippleRate`, `shimmer`). Koszt (RTX 5080, 1920 × 1080, przybliżenie 1 — pole na pół ekranu): pokazana tarcza ~0,27 ms GPU (dawniej ~0,2), +2 rysunki, 0 pipeline'ów w klatce przy włączeniu TARCZ (rozgrzewka: obie siatki czaszy w `prewarmShields3D`). W grze: `node scripts/webgpu/tarcza-pokazana-gra.mjs [--zoomy def,0.5,1,2] [--klatki 40] [--ab 1] [--przejscie 1] [--trafienie 1] [--slabe 1] [--kamera3d 1] [--sonda 1] [--koszt 1] [--przed <ref gita>]` (przybliżenia, klatki animacji, A/B warstw pola na tej samej klatce, wejście w TARCZE, trafienie, słabe pole, kamery 3D, |h| fali z GPU, koszt, pipeline'y w klatce — ma być 0; `--przed` — oba pliki tarczy z refa gita na tych samych kadrach).

- Rozruch i gaszenie widoczne (siatka odrasta za czołem, `ShieldTuning.fronts`); poświata pola na pancerzu = trzecia siatka płytek (plamy mnożące obraz kadłuba w passie tarcz, `ShieldTuning.hullGlow`).

- Czas tarcz = czas gry renderu (`updateShields3D(PAUSED ? 0 : frameDt, renderSeen, …)` — mgła wojny jak dawniej). Strojenie: `window.ShieldTuning` (także `.shatter`), stan: `window.getShieldPoolStats()`. W grze: `node scripts/webgpu/tarcze-gra.mjs [--zoom 1.1] [--duza]` (trafienia, pęknięcie, bitwa, kompilacje w klatce — oczekiwane zero).

## Nowa gra: tarcze 3D (`src/okrety-szkielet/tarcze/`, `src/3d/shield/shieldPool3D.js`, `src/gra/tarcze/`)

- Zlecenie użytkownika (2026-12-14): „tarcze, stare (ze statków izometrycznych) ale w 3d dookoła statku”. Mechanika
  i wygląd dawnych tarcz (sekcje wyżej), ale pole jest ZAMKNIĘTĄ POWIERZCHNIĄ dookoła całego okrętu (góra, dół, burty,
  dziób, rufa) — nie czaszą nad płaskim obrysem. Decyzje użytkownika z dawnych tarcz obowiązują: pole NIEWIDOCZNE
  w spoczynku (widać trafienie, rozruch / gaszenie, pęknięcie), pęknięcie powściągliwe, zatrzymuje TYLKO ostrzał
  (kadłuby przechodzą — taran trafia w metal), słabe pole (< 35% HP) czerwienieje i drga.
- KSZTAŁT (`ksztalt.js`, czysty, raz na mapę wysokości modelu — `WeakMap` po `d.mapa`): przestrzeń ŚCIEŚNIONA
  q' = (q − c) / e (c — środek pudła mapy, e — połowy wymiarów + odstęp), promień po kierunku R'(u') w MAPIE SZEŚCIANU
  (6 × 24² binów + pas z sąsiednich ścian, dwuliniowo) = koperta kul o promieniu ODSTĘPU wokół próbek kadłuba (góra
  i dół kolumn mapy, burty w pionie), domknięta i wygładzona. Odstęp = 0,06 × połowa największego wymiaru + 12, w 24…54 j.
  JEDNA tablica dla rdzenia (test trafień) i obrazu (płytki) — jak dawna krzywa r(θ). Każdy punkt kadłuba z mapy leży
  w polu (test).
- RDZEŃ (`tarcza.js`, `TarczaOkretu` na `ok.tarcza`, leniwie w `Walka.tarczaOkretu` — DOPIERO przy włączonych tarczach
  sceny, potem zostaje; bez rozkazu `tarcze` rdzeń nie buduje tarcz ani kształtów, także przy rozkazach automatu i AI;
  lustro tworzy ją z migawki — `utworzTarcze`, gdy worker ją ma; ta sama klasa w lustrze):
  stany WYŁ / ROZRUCH / AKTYWNA / PĘKANIE / GASZENIE, HP i odbudowa po przerwie, próg ponownego rozruchu 20% HP,
  blokowanie od postępu 0,2 — liczby `shieldSystem.js`. Krok tarcz na początku `Walka.krok` (przed lotem pocisków).
  Pole istnieje: przełącznik sceny `sc.tarczeWl` (rozkaz `tarcze(wl, mocne)`, przeżywa reset; RDZEŃ DOMYŚLNIE BEZ PÓL — testy,
  dema i narzędzia bez rozkazu liczą jak przed tarczami) i okręt działa (gracz zawsze, NPC — `ok.dzialajacy`; wrak pola
  nie ma). Liczby okrętów: `TARCZE_MODELI` (Atlas 18 000 HP, 150 HP/s po 2,5 s, twardość 2,5 — encja gracza i katalog
  kadłubów, superkapitał Marsa 16 000 HP przy tej samej odbudowie i twardości co Atlas, pancernik / M-07 / M-14 Marsa
  8 600 / 2 600 / 800 HP przy odbudowie i opóźnieniu odpowiednika TN,
  Pancernik TN, Bellator i Iron Skull 7 200, 320 HP/s po 5,2 s, Velox i Custos 650, 130 HP/s po 3,6 s,
  Niszczyciel TN i Hasta 2 200, 200 HP/s po 4,5 s, frachtowiec bez tarczy).
  `MODELE_3D` w `shieldPool3D.js` (16) musi pomieścić wszystkie kształty
  z rejestru, także dla okrętów dodawanych z panelu G. Testy pilnują pojemności i zgodności z tabelami NPC.
- Każdy okręt z tarczą ma jedną pulę HP i wspólny zegar odbudowy dla wszystkich kierunków. Przebicia pozostają miejscowe.
  Gra stosuje dawny wygląd i jedną wzmocnioną tarczę (`mocne`, Atlas 36 000 HP). Względem `TARCZE_MODELI` podwaja HP
  oraz tempo odbudowy wszystkich stron konfliktu, a największym okrętom zapewnia pełne ładowanie w najwyżej 60 s po przerwie.
  Trafienie dodaje połowę ciepła, przebicie narasta dwa razy wolniej. Tryb V działa na wybranym wariancie.
  Zmiana w locie zachowuje procent HP, stan, przerwę w odbudowie, nagrzanie i dziury. Flaga `sc.tarczeMocne`
  przeżywa F9, obejmuje nowe okręty i trafia do lustra z migawką.
- TRAFIENIE (`walka.js`, `_zderzenie`): odcinek kroku pocisku w RAMIE M okrętu (ten sam ruch względny co kadłub) najpierw
  w pole — `wejscieOdcinkaT` (marsz po cięciwie kuli-obwiedni w krokach ≤ 0,4 × odstęp DŁUGOŚCI ŚWIATA — krok liczony
  w przestrzeni ścieśnionej rósł wzdłuż długiej osi i odcinek po skosie przeskakiwał cienki fragment pola — i bisekcja,
  bez alokacji: odcinek i wynik w tablicy typowanej — V8 pakuje liczby przekazywane do funkcji; czas testów pola
  `licz.msTarcze` z próbki co 16. testu). POCZĄTEK ODCINKA WEWNĄTRZ POLA = brak wejścia (pocisk z własnego
  pola, po przelocie przez dziurę, wróg w polu — trafia kadłub). Wejście poza dziurą: pocisk / rakieta / wiązka ginie na
  polu (koniec wiązki = punkt pola), HP − min(HP, obrażenia), zegar odbudowy od nowa, energia do przebicia, zdarzenie
  `ZD_TARCZA` (punkt i normalna ramy M, obrażenia, klasa `shieldImpactClass`, punkt świata, HP po); kadłub tego okrętu
  się nie liczy. Strzał testowy sceny (`strzelSwiat`, F7) — to samo (`promienWPola`, klasa z karty broni, którą udaje —
  `KLASA_BRONI_TESTOWEJ`). Nowa ścieżka ostrzału → przez
  `_zderzenie` / `promienWPola` (inaczej pole jej nie zatrzyma).
- PRZEBICIE NA CPU (w starej grze mapa dziur wracała z GPU — obraz nie może zmieniać wyniku gry): biny kształtu = siatka
  nagrzewania. Trafienie dokłada energię klasy (`TARCZE.klasy` = `SHIELD_HIT_CLASS`: promień, energia + na obrażenia)
  binom w promieniu (gauss; siatka przestrzenna środków binów), energia stygnie (2,6 s); ponad progiem 1,4 × twardość
  rośnie przebicie B (1/0,7 s ÷ √twardość), B = 1 → DZIURA (bit binu), pod progiem B opada (1/2,5 s), B = 0 → dziura
  zamknięta. Lista gorących binów — krok kosztuje tyle, ile binów grzeje. Bity dziur idą do lustra tylko po zmianie.
  Automat samymi działami (losowy punkt kadłuba po każdym strzale) nie dochodzi do progu — pole schodzi samym HP; dziurę
  robi ogień w jeden punkt (ręka) albo bateria (klasa special) — pomiary: `docs/nowa-gra/TARCZE-3d-2026-12-14.md` § „Runda 2b”.
- MIGAWKA (`migawkaTarcz.js` z `migawkaWalki.js`): na krok stan tarczy na okręt (8 liczb — z trybem TARCZE), przełącznik i tryb TARCZE sceny, zdarzenia pola,
  bity dziur po zmianie; lustro (`zastosujTarcze`) pisze `ok.tarcza` i `walka.zd.tarcze` / `nTarcz`.
- OBRAZ — DWA WYGLĄDY (przełącznik w grze „Wygląd tarcz”, `tarczeWyglad`, `naZywo`; decyzja użytkownika 2026-12-15 „tak
  przenieś”): „jak w starej grze” (DOMYŚLNIE, `tarczaDawna3D.js`, punkt niżej) i „uproszczony” (`shieldPool3D.js`, ten
  punkt) — do porównania. Obie pule dzielą geometrię płytek (`tilesB`) i bity dziur; rekordy tarcz i sloty są wspólne
  (`obraz.js`), obie rozgrzane; zmiana podmienia widoczność i zeruje stan płytek dawnej puli w zajętych slotach.
- WYGLĄD „JAK W STAREJ GRZE” (`src/3d/shield/tarczaDawna3D.js`, `PulaTarczDawnych3D`): PORT dawnej puli (`shieldPool.js`
  + klej `shield3D.js`) z płaskiej siatki czaszy na zamknięte pole 3D — te same kernele compute, liczby i shadery:
  ciało miękkie (sprężyny do sąsiadów, ściskanie 3,2 ×, wybrzuszenie, płynięcie i wgniecenie plastyczne, gojenie), żar
  i stres, fala h_tt = c²∇²h − γh_t − kh, energia z rozpływem (przeciążenie → pomarańcz), podkroki 1/480 s parami,
  pęknięcie `SHIELD_SHATTER` (czoło rys, szwy zapalają się przed czołem, 8% odłamków lecących z fizyką, pył), rozruch
  za czołem (od szczytu pola do dna — `t` płytki w `plytkiTarczy3D.js`), słabe pole, ISKRY compute (32 768 w pierścieniu,
  rysunek i kernel tylko po ŁUKU ŻYWYCH — `zakresIskier`: od najstarszego żywego zgłoszenia; z łącznej liczby wyemitowanych,
  więc po obiegu pierścienia łuk = cała pula; przepełnienie rejestru zgłoszeń łączy dwa najstarsze; ślizg po
  POWIERZCHNI pola: „RUCH ISKIER” niżej, mniejszość odlatuje), poświata na pancerzu,
  DIST (przechył płytek; soczewka czaszy), tarcza POKAZANA (czasza z mapy kształtu, brzeg = SYLWETKA — fresnel, grubość
  jak dawny brzeg ≥ `limbPx`, prądy energii trójrzutem, migotanie, zmarszczki `_zmarszczki`). Strojenie i światła z dawnej
  gry (`TARCZE_DAWNE` w `obraz.js` = `SHIELD_TUNING`, `HIT_LIGHT`, `BREAK_SPARKS`, `CRACKLE`, światła rozgrzanych miejsc;
  promienie klas × `sizeK` = clamp(połowa długości pola / 900, 0,35, 1,2) jak dawniej). JASNOŚĆ CIĘŻKICH TRAFIEŃ (klasa
  special: biel na znacznej części trafionego okrętu, głównie od iskier) — decyzja użytkownika 2026-12-15 po porównaniu kadrów
  „dziś” i „iskry special × 0,35”: „Zostaw jak dziś”. Sprawa zamknięta — nie proponować ponownie zmniejszania iskier ani
  przyciemniania ciężkich trafień. Zmiany WYMUSZONE PRZEZ 3D:
  przesunięcia ciała miękkiego w PŁASZCZYŹNIE STYCZNEJ płytki (`bazaStyczna(n)` — ta sama w każdym kernelu i shaderze;
  wartości sąsiada przenoszone z jego bazy), SĄSIEDZI z odległości 3D (`sasiedziPlytek`: do 6 najbliższych w 1,45 h,
  kierunki ≥ 35°; laplasjan 4 / (n d²), gradient 2 / (n d²)), pole bez brzegu (brak sąsiada = brak sprężyny), |h| maks.
  0,32 × odstęp pola, przebicie liczy RDZEŃ (bit dziury binu → płytka odpada jak dawny odłamek przebicia, wraca po
  zamknięciu). Kernele ≤ 8 buforów storage (podkrok: geometria, sąsiedzi, 3 pary ping-pong). POŚWIATA NA PANCERZU:
  plamy mnożą obraz (dst · (1 + s)) z testem wspólnej głębi — TYLKO PRZÓD (płytki zwrócone do kamery) i każda plama
  mnoży przez swój udział (1 + S)^(g / 2,6): mnożenie się SKŁADA, a ~8 nakładających się plam przy fali na całym polu
  (pęknięcie) dawało × 20 i bloom na cały kadr; iloczyn sąsiadów = dawna suma ×2,6. Narzędzia: hak
  `__gra.tarcze.warstwy({ plytki, iskry, poswiata, czasza, dist })` (rozbicie kadru), `dawne` (strojenie na żywo).
- WYGLĄD UPROSZCZONY (`shieldPool3D.js` — OBOK dawnej puli, która zostaje bez zmian dla dema i starej ścieżki): PŁYTKI-HEKSY z trzech
  płaskich siatek heksów (osie ramy M, oba zwroty) rzutowanych na pole, płytka tam, gdzie oś dominuje w normalnej
  (`plytkiTarczy3D.js`, czysty; ~5 000 płytek na model, odstęp z pola powierzchni) — czysty plaster miodu na pokładzie,
  dnie i burtach; na zaokrągleniach z pary płytek różnych osi bliżej niż 0,6 h zostaje lepiej dopasowana (`szewOsi` —
  bez podwójnych płytek na szwie). Geometria raz na model w JEDNYM buforze storage; per slot blok uniformów
  (`SLOT_3D`: poza ramy obrazu okrętu względem początku siatek, barwa i HP, stan pola, pęknięcie, środek kształtu)
  i 16 ostatnich trafień. STAN PŁYTKI ANALITYCZNIE w wierzchołku (bez kerneli): żar (energia × gauss promienia klasy,
  stygnie), błysk rdzenia, fala (pierścień 900 j./s: szwy naprężenia i ugięcie), wgniecenie sprężyste, rozruch /
  gaszenie (płytki w losowej kolejności), słabe pole (czerwień z HP, drżenie, gaśnięcie komórek, rzadkie czerwone
  błyski), pęknięcie (czoło od ostatniego trafienia: rysy, pył, ~8% odłamków wzdłuż normalnej stygnących do czerwieni),
  dziury (bity binów). Płytka bez energii ZWIJA SIĘ w wierzchołku — tarcza w spoczynku nie rysuje żadnego fragmentu.
  Płytka = 7 wierzchołków z indeksem (stan liczy się w każdym wierzchołku). Strojenie jasności: promienie trafień = połowa
  `SHIELD_HIT_CLASS` (10 / 22 / 55 j.), żar z energii klasy × 2,2, szczyt żaru 2,4, błysk 0,75, fala gaśnie z odległością.
  Barwy i rampa żaru — z dawnej puli. ISKRY: pierścień 8192 (CPU pisze przy trafieniu, zakresy wysyłki), smuga jak
  iskry okrętów, tor z opadu pola wokół trafienia („RUCH ISKIER” niżej), epoka slotu gasi iskry wypartej tarczy, iskra
  za okiem ginie; siatka iskier znika po końcu życia ostatniej (`iskryKoniec`).
  Światło trafienia i pęknięcia — `Core3D.fx.lights.flash` (barwa z HP).
- RUCH ISKIER (zgłoszenie użytkownika 2026-12-26, Bellator: „iskry zawijają się do jego środka”): pole jest długie i płaskie, więc
  promień ze środka okrętu biegnie prawie wzdłuż powierzchni. Nic, co ma leżeć na polu, nie wolno dociągać po tym promieniu ani
  prowadzić po kuli o środku w okręcie: ściąga to efekt do środka, a krok co klatkę robi to tym szybciej, im więcej klatek.
  Wygląd dawny: kernel dosuwa iskrę wzdłuż PRAWDZIWEJ normalnej pola (gradient mapy kształtu, nie normalna elipsoidy) i trzyma
  jej prędkość; lustro CPU `krokIskryPola` (`ksztalt.js`) zmieniaj razem z kernelem. Wygląd uproszczony: opad pola w kierunku iskry
  z `platPola` / `wzdluzPlata` (wspólne z rozbryzgiem dział ciężkich), za końcem płata lot prosto. Test `tarczeObraz` („iskry tarczy”).
- PULA: `SLOTY_3D` 12 slotów; slot dostaje tarcza OBUDZONA (trafienie w ostatnich 4,5 s, rozruch, gaszenie, pęknięcie
  do końca animacji, pole pokazane), W KADRZE i ≥ 9 px promienia na ekranie (`_ekran`: kula pola rzutem kamery
  ostatniej klatki); najwyżej 3 przydziały na klatkę (pęknięcie poza limitem); pełna pula wypiera NAJLŻEJSZĄ (waga = px
  / (1 + czas od obudzenia), gracz i pole pokazane ponad wszystkimi), tylko z zapasem × 1,5; nie wypiera się pękających,
  obudzonych w ostatnich 0,35 s ani przydzielonych w ostatnich 0,5 s; GRACZ i POLE POKAZANE — pierwszeństwo bezwzględne (bez
  ochrony, zapasu i limitu klatki; pękające dalej chronione); zejście z kadru oddaje slot — dawne priorytety
  `shield3D.js` w czystym `src/gra/tarcze/sloty.js` (test). Bez nich tarcze obudzone ponad pojemność puli wypierały się
  co klatkę, a każdy przydział zeruje stan płytek dawnej puli. Obudzenie (`budzonyT`) liczą tylko trafienia i zmiany stanu —
  pętla budzenia przydziela slot BEZ odświeżania wieku (`_przydziel(r, false, false)`; inaczej kandydat ma zawsze wiek 0
  i po ustaniu ostrzału tarcze wymieniały się w kółko — scena `tarczeSloty`). Rysunki: płytki (instancje = aktywne sloty × 6144)
  i iskry — warstwa tarcz 7 (pass tarcz Core3D po passie gry, wspólna głębia — płytki za kadłubem zasłonięte), zgłoszenie
  `setShieldLayerActive` co klatkę — W SPOCZYNKU PASS TARCZ SIĘ POMIJA: przy `Core3D.jedenSwiat` warstwa tarcz idzie
  ze zgłoszenia (`LAYERS_JEDEN_SWIAT_BEZ_TARCZ`, mała zmiana w `core3d.js`), liczniki `stat.klatkiZPassem` / `klatkiBezPassu`. Siatki w grupie okrętów (`okr3d.grupa`, początek fizyki), `position` = rama obrazu
  gracza — duże liczby tylko na CPU. Rozgrzewka: wpis „tarcze 3D” (warstwa 7, kamera perspektywy, `WARIANT_INSTANCJI`);
  geometria wszystkich modeli z tarczą wgrana przed rozgrzewką. Czas obrazu = czas gry strony (pauza stoi).
- STRONA (`src/gra/tarcze/`): moduł `modulTarcz` (po walce w `MODULY_GRY`) — przełącznik w grze „Tarcze”
  (`tarcze`: standardowe / wzmocnione / wyłączone, `naZywo`, domyślnie wzmocnione → rozkaz `tarcze`), obraz (`obraz.js`: zdarzenia pola
  z każdego NOWEGO pakietu walki po tożsamości `walka.zd`, bez zerowania — tak samo efekty broni, kolejność modułów nie
  gra roli; także z wyniku rozkazu, po którym hak kroku nie idzie; worker zeruje zdarzenia walki przed rozkazem z wynikiem —
  wynik niesie tylko zdarzenia rozkazu). Hak `window.__gra.tarcze`:
  `stan()` (tarcze okrętów lustra i pula), `ustaw(wl, mocne = false)` (jak panel), `postawa(wl)` (tryb TARCZE jak V), `wyglad(v)`
  (`'dawny'` | `'uproszczony'`, jak panel), `warstwy(o)`, `dawne`, `widoczne(wl)` (obraz wł. / wył. — pomiar GPU),
  `strojenie` (`TARCZE_3D_STROJENIE`, na żywo), `stres(n)` (sztuczne trafienia TYLKO w obrazie w `n` okrętów — pomiar GPU
  przy pełnej puli).
- INTERFEJS (`encje.js`, `stanPasa.js`): KADŁUB = nośność z wnętrzności (bez nich procent płyt), TARCZA = HP tarczy, gdy pole istnieje
  (`T.wl` z migawki — przełącznik i nie-wrak — i stan inny niż WYŁ / GASZENIE; rdzeń ładuje HP także bez pola), inaczej 0;
  opis celu tak samo. Encja interfejsu: `tarcza`, `tarczaMax`,
  `tarczaStan`, `tarczaBlokuje`.
- AI: wróg strzela i obrywa przez ten sam rdzeń. Stan tarczy NPC jest w workerze (`ok.tarcza`: `val`, `max`, `stan`,
  `blokuje()`). ODWRÓT NA ODBUDOWĘ TARCZY (decyzja użytkownika 2026-12-14): mózg podaje `ok.tarcza` warstwie decyzji
  (`npc.shield`) tylko przy włączonych tarczach — okręt ze słabą tarczą odchodzi poza zasięg dział celu i wraca po
  odbudowie (histereza osobowości); bez tarcz odwrotu nie ma (reguła `ai-gry`, § „Odwrót na odbudowę tarczy”).
- TRYB TARCZE gracza (dawna postawa „TARCZE” starej gry, liczby 1:1 z `SHIP_STANCE_TUNE.shield` — `POSTAWA_TARCZ`
  w `tarcza.js`): klawisz V (w starej grze koło trybów pod ŚPM; w nowej ŚPM przesuwa cel wolnej kamery) → rozkaz
  `postawaTarcz(wl)` (scena `postawaTarcz`, przeżywa reset). Tarcza gracza: twardość × 3, odbudowa × 2,5 po 2 × krótszej
  przerwie, przyjmuje 65% obrażeń; lot (`postawaLotu` w `lot.js`): limit × 0,4 i ciąg × 0,5 (napęd `stanceLimit` /
  `stanceThrust`), przyspieszenie obrotu × 0,45, sufit obrotu × 0,55. Migawka: 7. pole tarczy (`T.postawa`) i flaga sceny
  → lustro; obraz pokazuje pole (`r.show`, wejście / zejście 0,45 s) tylko w wyglądzie dawnym; linia HUD modułu.
  DWA SKUTKI (rozstrzygnięcia 2026-12-15): ODBUDOWA, przyjmowane obrażenia i twardość (`T.postawa`) — przy włączonych
  tarczach i żywym graczu, także przy pękniętym polu (jak dawna postawa: szybsza odbudowa); SPOWOLNIENIE lotu i POKAZANIE
  pola (`T.pokaz`, `sc._postawaEfekt`) — tylko przy żywym polu (rozruch, aktywne), poza skokiem i hipercruise'em (prowadzenie
  kinematyczne — pole chowa się, tryb wraca po wyjściu). Zamiar gracza (`sc.postawaTarcz`, klawisz) zostaje (także po F9);
  V bez pola → linia HUD „TRYB TARCZE — czeka na pole”. Migawka: pola 7 i 8 stanu tarczy (`postawa`, `pokaz`). Autopilot napędu (`automat.js`: `this.postawa`) liczy obrót i limit lotu z mnożnikami
  trybu (TRAVEL TO przy V nie przestrzeliwuje kursu).
- RÓŻNICE WYGLĄDU DAWNEGO WOBEC `shieldPool.js` / `shield3D.js` (decyzje rundy 4, lista z przeglądu): przebicie na binach
  rdzenia (niżej); brzeg pola pokazanego = sylwetka — po zewnętrznej stronie nie ma powierzchni, więc dawna ostrzejsza
  zewnętrzna połowa gaussa brzegu i maska `inside` nie mają czego rysować (odległość od sylwetki z pochodnych ekranowych
  n·v, bez założenia kuli; „crawl” — po kącie wokół osi widoku); poświata na pancerzu — tylko przód i iloczyn plam (inaczej
  bloom na cały kadr), plama 0,8 × odstęp pod polem (rzut na kadłub); |h| maks. 0,32 × odstęp (ta sama proporcja do grubości
  pola nad kadłubem co dawne 0,32 × wysokość czaszy); laplasjan 4 / (n d²) i rozpływ × 6 / n to dawne wzory dla dowolnej liczby
  sąsiadów (przy n = 6 bit w bit dawne); `sizeK` z połowy długości pola z odstępem = dawne `maxR` obrysu; bez „wsunięcia”
  punktu trafienia (`inset` trzymał krater w obrębie czaszy — pole zamknięte nie ma brzegu); rozruch od szczytu do dna
  (w 3D nie ma środka i brzegu czaszy); iskry bez spadania z krawędzi czaszy (pole zamknięte). Grubość iskier w j. świata
  przeliczana na px z dolnym progiem 1,3 px — jak dawne `max(szerokość, sparkMinW)`, gdzie klej `shield3D.js` co klatkę
  ustawiał `sparkMinW = 1,3 / zoomPx` (wartość początkowa uniformu 1 j. nigdy nie szła do obrazu).
- ZNANY BRAK: warstwa DIST nie ma bufora głębi — płytki zwrócone do kamery (przód pola) jednego okrętu wyginają też okręt
  stojący PRZED nim i (przy wklęsłej kopercie pola) własny kadłub przed płytką; naprawa wymagałaby głębi w passie DIST
  (zmiana `core3d.js`) — nie robiona.
- DWIE PULE W PAMIĘCI GPU (dawna ~12 MB + uproszczona): przełącznik „Wygląd tarcz” jest tymczasowy — po decyzji użytkownika
  przegrany wygląd znika razem z przełącznikiem i swoją pulą.
- NIE MA: przebicie na siatce płytek jak dawniej (dawna pula liczyła dziury na GPU i odczytywała je co 0,1 s — wynik gry
  zależałby od obrazu; zostaje przebicie rdzenia na binach 6 × 24², płytki pokazują jego dziury).
- JAK SPRAWDZIĆ: `node --test tests/tarczeRdzen.test.mjs tests/tarczeObraz.test.mjs`; strona —
  `node scripts/webgpu/gra-zrzuty.mjs --sceny tarcze --out .tmp/tarcze` (zrzuty 30–37, `raport.sceny.tarcze`: HP,
  płyty, odbudowa, wróg, taran, koszt); `--sceny tarczeDawne` — kadry porównawcze z demem dawnej tarczy (trafienie,
  seria, ciężkie z rozbiciem na warstwy, pęknięcie z rozbiciem, rozruch, pole pokazane, te same kadry w wyglądzie
  uproszczonym — prefiksy D / U; demo dawnej tarczy w tych chwilach: `node scripts/webgpu/tarcza-demo-kadry.mjs`); `--sceny tarczeKoszt [--rozm 5120x1440]` — czas GPU przy 1 i 12 obudzonych tarczach
  (dawny / uproszczony / bez obrazu) i pola pokazanego. Inne sceny narzędzia idą z `tarcze=wyl` w adresie (liczą trafienia w płyty),
  `--tarcze wl` — z polami; sceny `start` i `pomiar` włączają tarcze same (ustawienie użytkownika), a `start`, `tarcze`, `tarczeDawne`, `tarczeKoszt` i `aiOdwrot` wyłączają je na końcu dla następnych scen. Pomiary i przebieg: `docs/nowa-gra/TARCZE-3d-2026-12-14.md`.

## Demo „Tarcza bez heksów” (`dema/tarcza-wyglad.html`, niewpięte)

Decyzja użytkownika 2026-12-22 po obejrzeniu trzech wariantów: „z tego wszystkiego podoba mi się najbardziej tarcza, która jest w grze”. Gra ZOSTAJE na płytkach-heksach. Włókna, membrana i szkło zostają w demie, niewpięte. Płynne szkło użytkownik przeznaczył na efekt WODY (strzały w morza, jeziora i rzeki, okręt wpadający do wody).

- Wspólna scena `scena.js`: prawdziwy Atlas i rdzeń tarczy gry (HP, dziury, pękanie, rozruch), warianty to tylko obraz tych samych zdarzeń. Interfejs wariantu, lista „co ma być widać” i gust użytkownika: `dema/tarcza-wyglad/KONTRAKT.md`. Klik / przytrzymanie = ostrzał, klawisze 1–4 = wygląd. Narzędzie: `node scripts/webgpu/tarcza-wyglad-demo.mjs --wariant <id> --sceny … [--kamera gra,blisko,detal] [--koszt 1]`.
- Na pasie walki tarczę pokazuje gładki obrys okrętu (`powloka.js`, reguła `interfejs-gry`), nie płytki: zmiana wyglądu pola go nie dotyczy.
- WŁÓKNA (`wlokna/`): pole = 176 strun od dziobu do rufy × 128 węzłów (`linie.js`), każda struna liczona na GPU (krok 1/480 s: napięcie wzdłuż, słabsze sprzężenie w poprzek, sprężyna do linii spoczynku). Stan węzła: przesunięcie w ramie linii, energia płynąca ku rufie i osobno ku dziobowi, żar, życie. Trafienie wgniata struny, rozpycha je na boki i wpuszcza energię; ślad jest wydłużony wzdłuż linii i nierówny między strunami (nie okrąg). Zerwanie (życie 0) — dziura z bitów rdzenia albo pęknięcie: energia nie przechodzi, zamienia się w żar na wolnym końcu.
- Obraz włókien: sploty po 5 nitek (wstęgi do kamery), zorza między strunami, krople stopionego pocisku ślizgające się po liniach, załamanie, światła biegnące po kadłubie z energią. Z daleka mniej strun, ale mocniejszych (rangi `i mod 4` wg pikseli na jednostkę). Wierzchołka bez światła nie odcinać przez `w`/pozycję poza kadrem — trójkąt rozciąga się przez ekran; wstęga zwija się do zera szerokości.
- Światło włókien na pancerzu: osobna siatka tuż nad płytami MNOŻY obraz (dst · (1 + S), energia rozmyta na ±15 strun) — detal kadłuba zostaje, puste niebo nie świeci; S ≤ 5, bo rozżarzone całe pole przepala kadr na biało.
- Pęknięcie: struny czekają na falę zerwania od miejsca trafienia (2600 j./s), każda pęka w kilku miejscach, świecą TYLKO wolne końce; słabe pole i pęknięcie mają barwę żaru (`U.czerw`), nie mieszankę z błękitem (wychodził róż).
- Dziura: brzeg żarzy się tak długo, jak jest otwarta; środek musi zostać ciemny.
