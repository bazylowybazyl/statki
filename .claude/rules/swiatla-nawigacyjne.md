---
paths:
  - "src/data/shipNavLights.js"
  - "src/3d/tsl/navBlink.js"
  - "src/3d/shipLights3D.js"
  - "src/game/shipLightRuntime.js"
  - "src/ui/shipLightEditorModel.js"
  - "scripts/lampy-nawigacyjne.mjs"
  - "tests/shipNavLights.test.mjs"
  - "tests/shipLights3D.test.mjs"
  - "tests/shipLightRuntime.test.mjs"
  - "src/3d/swiatlaOkretow/**"
  - "src/gra/swiatla/**"
  - "src/data/oprawyOkretow.js"
  - "scripts/oprawy-okretow.mjs"
  - "tests/swiatla*.test.mjs"
  - "dema/swiatla-okretow*"
  - "dema/swiatla-okretow/**"
  - "scripts/webgpu/swiatla-okretow-*.mjs"
---

# Światła nawigacyjne okrętów: sześć lamp, „blink blink”, oświetlanie tylko w błysku

> Reguła obszaru. Claude Code wczytuje ją sam, gdy czytasz albo edytujesz plik pasujący do `paths`. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Nową wiedzę o obszarze dopisuj tutaj: stan i zasady w czasie teraźniejszym, historię i wyniki pomiarów — do `docs/`.

## Decyzje użytkownika (2026-11-06)

- „Blink blink” czerwono-zielone jak w samolotach, znacznie mniej lamp: dwie z przodu, dwie na najszerszym elemencie, dwie z tyłu — na każdym statku. Lewa burta czerwona, prawa zielona.
- Lampa oświetla (czerwono albo zielono) tylko w błysku; bez błysku nie oświetla ani własnego kadłuba, ani statków obok.
- Różne odmiany: żółte ostrzegawcze dla statków konstrukcyjnych (styl `warning`).

## Jak to działa

- DANE: `src/data/shipNavLights.js` (czysty moduł). `NAV_LIGHT_POINTS` — klucz edytora → promień lampy i sześć punktów w px PNG (kolejność: dziób lewa / prawa, najszersze lewa / prawa, rufa lewa / prawa), tabela generowana: `node scripts/lampy-nawigacyjne.mjs --zapisz` (`--podglad <katalog>` — sprite'y z lampami do obejrzenia). `withShipNavLights(klucz, lights)` buduje blok wpisu edytora; `hardpointEditorDefaults.js` przepuszcza przez nią każdy wpis, a `atlasHardpointDefaults.js` — Atlasa.
- STYL = wiersz `NAV_LIGHT_STYLES` (barwa burt, numer wzoru migania, przesunięcie prawej burty w cyklu, moc). Kadłub poza stylem domyślnym → wiersz w `NAV_LIGHT_HULL_STYLE` (dziś `construction_tug`, `service_tug`). Nowy statek konstrukcyjny: punkty w tabeli + `warning` w tym wierszu. Podgląd w grze z `?dev`: `DevScene.navStyl('warning')` (gracz), `restyleNavLights(blok, styl)` — dowolna encja.
- WZORY MIGANIA: `NAV_BLINK_PATTERNS` (czasy w ułamkach cyklu); nowy wzór na końcu listy, shader czyta tabelę sam. Lampa niesie `blink` (numer wzoru) i `lag` (przesunięcie w cyklu); `normalizeLightMarker` / `compactLightMarker` je przepuszczają.
- KOD MIGANIA = numer wzoru + faza w cyklu (`navBlinkCode`, faza = `lag` + faza okrętu); ujemny — światło stałe. Jedna liczba idzie do: billboardu (`aParams.x`), slotu lampy w kadłubie (`lightExtra.x` typów 0 i 2 — kierunku nie mają), kuli modelu 3D (`iCol.w`, −1 = reflektor). Błysk liczy jedna funkcja `navBlinkNode` (`src/3d/tsl/navBlink.js`), lustro CPU `navBlinkValue` — zmiana wzoru tylko w tabeli; zegar we wszystkich odbiorcach to `Core3D.frameNowMs`.
- FAZA OKRĘTU (`navPhaseOf`): z tożsamości encji — `id`, `uid`, ród kadłuba `beamHull.dmgKey`, nazwa (większość NPC nie ma `id`; nazwa jest wspólna dla typu, więc na końcu). Flota nie miga równo. Proxy statków ruchu: wspólny slot lamp rodzaju ma fazę 0, faza okrętu idzie w instancji (`iHull.w` → `P.uNavPhase`, `navPhaseFromId(kurs)`), a billboard dostaje ją w `view.navPhase`.
- OŚWIETLANIE: własny kadłub — lampa typu 0 mnożona przez błysk (`NAV_LIGHT_LOOK.hullGain`); cudzy — każda lampa to osobne światło typu 2 (`buildNavLightClusters`, moc × `NAV_CLUSTER.powerMul`, zasięg z długości kadłuba), błysk liczy shader, więc podpis lamp nie zmienia się co klatkę i nie ma wysyłek. Skały i gaz: `lightGrid.addShipLights` dodaje światło tylko przy `pulse` > 0. Światło świata (błysk burzy) bez kodu świeci stale. Blok z więcej niż `NAV_CLUSTER.maxLamps` lampami (dołożone w edytorze) — grupy burta × połowa długości z rytmem pierwszej lampy.
- BILLBOARD (`shipLights3D.js`, warstwa FG): w błysku rdzeń i halo HDR z bloomem; między błyskami sam mały punkt `NAV_LIGHT_LOOK.idle` pod progiem bloomu, bez halo. Pula `MAX_NAV_LIGHT_SPRITES` = 1024: sześć lamp na okręt, kadłuby przed proxy.
- ROZMIAR PRZY ODDALENIU (zgłoszenie użytkownika 2026-11-11: „jak oddalę kamerę, mocno się powiększają; są za duże”): halo skaluje się z kadłubem (`minHaloPx` 1 — tylko przeciw migotaniu subpiksela, dawniej 3,2 px trzymało stały rozmiar na ekranie), a lampy gasną z promieniem kadłuba na ekranie od `NAV_SPRITE_FADE_PX` [10, 30] px (`shipLightRuntime.js`; proxy — `LIGHT_VIEW_MIN_PX` 10). Z daleka lampa nie jest większa względem kadłuba niż z bliska.

## Nowa gra: światła okrętów (`src/3d/swiatlaOkretow/`, `src/gra/swiatla/`)

Życzenia użytkownika (2026-12-24): „źródłami światła powinny być lampy, neony, źródła światła (…) statki powinno oświetlać wiele rzeczy”; „no i same światło, snopy światła (…) statek widzę, że nie ma?”; po podglądzie starego snopu, który świecił parę stopni w dół: „przejrzyj ten kod i napisz nowy moduł, porządnie, nowe światła AAA, dopasowanie do nowej gry 3D”. Reflektor pod `;` to sam wygląd, wykrywania nie zmienia. Światła stoją pod przełącznikiem F2 „Światło tylko ze źródeł” (`swiatloZrodla`, rejestruje go moduł światła; „dawne” = bez nich). Obraz w grze czeka na ocenę.

- ZASADA: jedna lampa = jeden rekord (`styk.js`). Z niego powstaje plama, snop, cień, blask szkła i obudowa, więc kąt, barwa i mruganie zgadzają się same. OPRAWY (`oprawyOkretow.js`: gdzie lampa stoi i ile świeci) piszą rekordy raz na klatkę, OBRAZ (`obrazSwiatel.js`) tylko czyta. Zero w mocy wyłącza drogę: `I` plama, `J` snop, `S` szkło, `BRYLA` obudowa.
- ŻADNYCH STAŁYCH POCHYLEŃ ANI WYSOKOŚCI. Oś reflektora głównego to oś dziobu: poza płyty pod lampą × macierz grupy okrętu (`pozaLampy`). Pilnuje tego `tests/swiatlaOprawy.test.mjs`: każdy model, pięć póz w 3D, 0,5°, lampa na kadłubie.
- MIEJSCA leżą w tabeli `src/data/oprawyOkretow.js`, którą pisze narzędzie: `node scripts/oprawy-okretow.mjs [--modele a,b] --zapisz`. NOWY MODEL ALBO NOWY EKSPORT z Blendera = policz od nowa (test porównuje podpis modelu; gra bez wpisu liczy przy starcie, wolno i z ostrzeżeniem). Lampę można poprawić ręcznie i zablokować: `reczna: ['reflektory']` w tabeli, tak samo wskazuje się oprawę wymodelowaną w Blenderze.
- PODŚWIETLENIE KADŁUBA (`podswietlenie.js`): lampa na wsporniku świeci PO blasze, w górę ściany, w dół burty albo wzdłuż niej. Każde miejsce przechodzi próbę promieniami na prawdziwej siatce: co najmniej 35% światła na kadłub, najwyżej 10% na płaski pokład, najwyżej 15% za ścianę (małe lampy nie mają mapy cienia). Tam, gdzie i tak świecą światła własne modelu (`swiatlaWlasne.js`), nowej lampy nie ma. Kolejność w tabeli = ważność: z daleka świecą pierwsze.
- LAMPY POKŁADOWE (`poklad.js`, klasa `poklad` w tej samej liście, przeplecione ze ścianami): 4–14 słabych, szerokich lamp na niskich masztach, świecą prawie płasko po kadłubie. To one robią z okrętu w cieniu planety czytelną bryłę: bez nich widać tylko jasne plamy na czarnym tle. Miejsca wybiera „ile widocznego kadłuba jest jeszcze ciemne” (próbki z kamery gry z czterech stron), z karą za prześwietlenie i za światło przechodzące przez nadbudówkę. Moc `POKLAD.moc` 5 wobec 24 lampy ściany (× `poklad` frakcji); pokład ma być przygaszony, nie zalany (pilnuje tego test: najwyżej 2% kadłuba powyżej `najwiecej`); płaskie światło na gładkim lakierze Aquili daje pod światło mocny połysk, więc lampa, naprzeciw której kamera stoi nisko, przygasa do jednej czwartej (`_podSwiatlo`), a moc podnosić ostrożnie. Zmiana mocy albo kształtu wiązki w `POKLAD` = policz tabelę od nowa (`--grupy podswietlenie`).
- ILE ŚWIECI (`zachowanie.js`, długość okrętu na ekranie): 20 px same szkła, 40 px jeden snop z jednej prawdziwej lampy o mocy pary i 4 lampy kadłuba, 115 px dwa snopy i 12 lamp, 300 px komplet. Powrót wymaga 12% zapasu, przejście trwa 0,35 s. Na klatkę 24 snopy i 200 lamp kadłuba, gracz pierwszy, a kto już ma snop, ten go trzyma. Przy stojącym zegarze i skoku kamery nic nie narasta: zrzut wychodzi zawsze ten sam.
- MOC: prąd okrętu (`pradOkretu`) × obwiednia rozpalania frakcji × migotanie × Słońce (w pełnym Słońcu plama 45%, kadłub 15%) × `wej.moc` (skok, dok). `dzialajacy` gracza jest zawsze fałszem, więc jego śmierć to `zniszczony`. Lampa znika z odpadłą płytą, gaśnie na wygiętej o ponad 35°, na wraku zostają ciemne obudowy.
- FRAKCJE (`frakcje.js`, po modelu): Terra Nova biała i szybka, Mars bursztynowy i powolny, piraci nierówno, z przygaśnięciami przy zapalaniu i krzywo wiszącymi małymi lampami, cywile słabiej i cieplej.
- REFLEKTOR ZA KURSOREM (`;`): na środku okrętu w przedniej połowie, kąt od lampy w ramie okrętu, łuk ±60° w bok i ±40° w pionie, nie niżej niż własny pokład (`dol` w tabeli), sprężyna do 2,2 rad/s. Cel daje `src/gra/swiatla/celowanie.js`: okręt, grunt albo płaszczyzna na wysokości gracza.
- W CZYM WIDAĆ SNOP (`src/gra/swiatla/osrodek.js` → `wej.osrodek`): powietrze planety, kanał ringu, dym po rakietach i śmierci okrętu. Siła snopów w próżni: przełącznik F2 „Snopy reflektorów” (`snopySwiatel`: delikatne / wyraźne), TYMCZASOWY, czeka na wybór użytkownika.
- OPRAWY NIERUCHOME ringu: `oprawy.dodaj({ x, y, z, dx, dy, dz, kat, zasieg, moc, barwa, grupa, tylkoSnop })`, `moc(grupa, 0…1)`, `usun`, `wyczysc` (`oprawyStale.js`). `tylkoSnop: true`, gdy materiał ringu już liczy to światło. Ring jeszcze ich nie zgłasza.
- ŚCIANY (`wej.sciany`): duże prostokąty, za które światło nie przechodzi. PUDŁA (`wej.pudla`, do 32, po 12 liczb: środek i trzy półosie): nieruchome bryły, które rzucają cień w świetle lamp tą samą mapą co okręty. W grze obie listy są puste, wypełni je kod kolizji z ringiem.
- PAS ASTEROID zapala graczowi własną parę reflektorów (`addShipLights`: parę stopni w dół, ze stałej wysokości) wszędzie, gdzie się budzi, także przy rzadkich skałach nad Ziemią i przy ringu. Moduł gry gasi ją flagą `roadLightsOff`, a ustępuje jej (`wej.pas` 0…1) tylko w gęstym pyle (`wPylePasa`), bo tam pas liczy snop przez pył i cień skał.
- LAMPA MODELU ŚWIECI STALE: emisja lamp jest wspólna dla okrętu (kanał `NAV` w `zasilanie.js`), mruga szkło i światło z rekordu. Żeby migała sama powierzchnia, kanał `NAV` musi dostać `navBlinkNode` z fazą okrętu.
- STARY MODUŁ `src/3d/snopy/snopy3D.js` zostaje dla dawnych kadłubów i dem; nowa gra go nie uruchamia (włącza go `prewarmHexShips3D`).
- Strojenie na żywo: `__gra.swiatla.strojenie` (`lampy` — `LAMPY`, `obraz`), hak: `stan()`, `ustaw(wl)`, `szukacz(wl)`, `kat(az, el)`.
- Testy: `node --test tests/swiatlaOprawy.test.mjs tests/swiatlaZachowanie.test.mjs tests/swiatlaGra.test.mjs`, obraz: `tests/swiatlaObraz*.test.mjs`.

## Światła okrętów: część obrazu (`obrazSwiatel.js` i pliki, które woła)

- KROK PO ŚWIECIE: `Core3D.addPoSwiecie(fn)` (`removePoSwiecie`) woła `fn(kamera)` po passie świata i tarczach, tuż przed FG, także przy rozmyciu ruchu (haki passa FG idą tam PRZED światem). Głębię celu sceny wolno wtedy czytać we własnym celu, w celu sceny już nie, bo jest załącznikiem. Rysunek do celu sceny: mieszanie (One, One), alfa 0 (niesie znaczniki Słońca). Cel, warstwy kamery i rozwiązanie MSAA oddaje Core3D, kolor czyszczenia krok. Bez zgłoszeń nic nie kosztuje.
- MASKA (`maski.js`) siedzi w `grid.shadows` siatki świateł i jest jego jedynym właścicielem: numery 1–24 to mapy skał pasa, od `NR_MASKI` (64) lampy okrętów. Nowe mapy wpinaj przez `podlaczMapySkal`, bo `grid.shadows = …` zgasiłoby cień i rozkład wszystkich reflektorów. Musi stać przed budową pierwszego materiału i kernela, który czyta siatkę; w grze zakłada ją pas asteroid, bo dotyka siatki pierwszy.
- KOSZT WIĄZAŃ: maska dokłada każdemu czytelnikowi siatki jeden bufor storage i jedną teksturę. Najbliżej normy WebGPU (8 buforów na etap) jest światło dymu rakiet: 7. Nowy kernel z siatką i pięcioma własnymi buforami jest już na granicy.
- PLAMA: rozkład, ściana, cień i miękki sufit są w masce, więc światło siatki ma pełną moc i właściciela `MODEL_LIGHT_OWNER`. Oś bardziej stroma niż 64° i szeroka wiązka idą jako światło dookólne (siatka gubi komórki takich wycinków), stożek robi maska.
- CIEŃ: atlas 2048 × 1024 R16F bez głębi, zapis 100 / odległość, mieszanie MAX, bryła to LOD 2 z pozami płyt z puli okrętów. Rysują się ściany odwrócone od lampy: na wszystkich 12 modelach nawinięcie LOD 2 zgadza się z normalnymi, a oświetlona burta wpada we własny cień w najwyżej 4% punktów (przy ścianach obustronnych do 22%). Model bez LOD 2 cienia nie rzuca.
- SNOP: całka wzdłuż promienia oka z próbkami równo w kącie widzianym z lampy, w połowie rozdzielczości; nakładka w pełnej wybiera teksele z głębi własnej powierzchni. Pod światło jaśnieje tym mocniej, im gęstszy ośrodek (`fazaOsrodka`: w pustce niecałe 2 razy wobec widoku z boku, w dymie 14 razy). Trzy rzeczy pilnują, żeby reflektor świecący w oczy nie zalał ekranu szarą mgłą: sufit jednego snopu w próżni (`strojenie.obraz.sufitProzni`), słaba faza w pustce i `PRZED_OKIEM` (światło rozproszone bliżej niż ok. 16% zasięgu od oka prawie się nie liczy, więc kamera w snopie widzi to, na co on pada). Gorący środek snopu jest węższy niż plamy (`SNOP_WEZEJ`), inaczej snop z boku wygląda jak równa rura. Szkło mniejsze od teksela liczy się jako teksel z odpowiednio słabszym światłem (`NAJMNIEJSZE_SZKLO`), a nakładka na powierzchni z kilkoma tekselami waży je odległością od piksela; bez tego na dziobach dalekich okrętów stoją białe klocki.
- KŁĘBIENIE (`klebi` w `snopy.js`): gęstość ośrodka faluje w świecie (okres 1400 j., powolny dryf), mocno w dymie, słabo w próżni; kłąb dymu ma własny wzór w skali swojej wielkości i leci razem z nim. Położenie oka w okresie fali liczy procesor w double, więc 7 mln j. od zera wzór jest ten sam. `U.fala.value.w = 0` wyłącza je do testów całki. Wzory snopu zmieniaj razem z testem: `tests/swiatlaObrazSnop.test.mjs` liczy prawdziwy WGSL obok gęstego marszu.
- Zmienna w pętli i w funkcji używanej przez wiele materiałów: `zmienna(typ, wyrażenie)` z `maski.js` (pułapka 40). Liczby do funkcji wołanych raz na lampę podawaj tablicą: V8 pakuje ułamki z argumentów i wyniku do pamięci.
- Testy: `node --test tests/swiatlaObraz.test.mjs tests/swiatlaObrazSnop.test.mjs` (pomocniki `tests/helpers/swiatlaProbne.mjs`, `swiatlaWzorzec.mjs`: rekordy próbne, wierzchołek i piksel z WGSL w Node).

## Podgląd świateł okrętów bez całej gry (`dema/swiatla-okretow.html`)

Lekka strona do strojenia świateł: Core3D, okręty, wieże i kamera nowej gry, Ziemia z prawdziwym cieniem, kawałek ringu i dym. Bez workera fizyki: okręty stoją w pozach sceny, zasilanie idzie automatem gry. Panel ma tylko wybór sceny i nowe / stare / bez świateł; drugi klik w wybraną scenę daje następne ujęcie, Alt i mysz działają jak w grze, `;` zapala reflektor za kursorem.

- SCENY i ujęcia są danymi w `dema/swiatla-okretow/sceny.js` (układ fizyki wokół miejsca przy Ziemi, kąty w stopniach). Nowa scena = wpis tam; test sprawdza, czy pokazuje to, co obiecuje (oko w snopie, okręt na drodze światła, cień planety).
- MODUŁY ŚWIATEŁ przełącza `dema/swiatla-okretow/swiatla.js`: „nowe” to klasa `SwiatlaOkretow` z `src/3d/swiatlaOkretow/index.js` (strona znajduje plik sama), „stare” to zamrożona kopia w `dema/swiatla-okretow/stare/`. Kopia znika razem z wyborem „stare” po decyzji użytkownika.
- ZEGAR strony jest jeden i cofa się do zera przy zmianie sceny. Moduł świateł bierze czas z `Core3D.frameNowMs()` i `ctx.dt`, ujemna różnica to dt = 0. Przełącznik nowe / stare / bez działa od razu, także przy stojącym zegarze: rozpalanie dotyczy zasilania okrętu i zmiany sceny, nie `wej.wl`.
- KLATKI: 60 na sekundę (`dema/swiatla-okretow/takt.js`), także w narzędziu; `__swiatla.limit = 0` zdejmuje limit tylko na czas pomiaru karty.
- OKOLICA jest pusta: Ziemia bez elektrowni w gryzie i jej szyny dookoła kuli, bez Księżyca, a doba Ziemi zaczyna się w każdej scenie od `DOBA_ZIEMI`. Dzięki temu nic obcego nie wchodzi w snop, a zrzuty tej samej sceny mają to samo tło.
- SPRAWDZANIE: `node --test tests/swiatlaOkretowDemo.test.mjs`; cała strona w Node na atrapie karty, bez kolejki Chrome: `node scripts/webgpu/swiatla-okretow-sucho.mjs [--sceny …] [--tryby …]`; zrzuty 2560 × 1440 wszystkich scen, czas karty ze światłami i bez na zmianę, potoki w klatce (liczby z obrazów powstają już po zamknięciu Chrome): `node scripts/webgpu/swiatla-okretow-demo.mjs [--tryb nowe|stare] [--sceny …] [--koszt …|0]` (hak strony `__swiatla`).

## Reflektory otoczenia

Generator z obrysu lamp (`computeAutoFloodMarkers`) nie ma z sześciu lamp obrysu: reflektory kadłubów, które je miały, stoją na stałe w `SHIP_FLOOD_LIGHTS` (Atlas, Citadella, Colossus po 5, Hasta 1 — miejsca i progi z dawnego obrysu; Citadella od 2026-12-03 przeniesiona na sprite z rzutu modelu), reszta floty ich nie ma, jak dotąd. Generator w grze działa tylko przy `autoFlood: true` w źródle (kreator); przycisk „wstaw” edytora dalej z niego korzysta.

## Zapis edytora

`hpEditor.v1` z dawnymi lampami obrysu: `migrateSavedNavLights` (wołana z `migratePirateSpriteLayout` — gracz, NPC, edytor) zastępuje `position` lampami z tabeli raz; własne reflektory z zapisu zostają. Edytor zapisuje `navLayout` (`compactLights`) — układ zapisany po tej zmianie jest decyzją użytkownika i migracja go nie rusza. Nowy kształt danych lamp → podbij `NAV_LIGHT_LAYOUT`.

## Pułapki

- Zmienna `.toVar()` powstaje w miejscu pierwszego użycia (pułapka 29): błysk w pętli lamp kadłuba przypisany PRZED gałęzią typu 2, inaczej reflektory czytałyby zmienną nieprzypisaną.
- Pierścień pakietów `PACK_RING` jest wspólny dla rodzajów świateł: każdy pakiet ustawia swój `blink` (reflektor −1), inaczej zostaje kod poprzedniego światła.
- Parowanie lamp opiera się na kolejności i id (`_l`, `_r`), nie na znaku y: oś sprite'a bywa przesunięta i obie lampy wąskiego dziobu mogą mieć y < 0 (`repair_drone`).
- Jasny kadłub traci barwę przy dużej mocy rozlewu (biel zamiast czerwieni): `NAV_CLUSTER.powerMul` ~0,5, sprawdzać na Citadelli i Bellatorze, nie na ciemnym Atlasie.

## Jak sprawdzić

- `node --test tests/shipNavLights.test.mjs tests/shipLights3D.test.mjs tests/shipLightRuntime.test.mjs` (komplet kadłubów, lampy na alfie sprite'a, burty, wzory, oświetlanie tylko w błysku, migracja zapisu).
- Nowy kadłub albo sprite: `node scripts/lampy-nawigacyjne.mjs --zapisz --podglad .tmp/lampy/podglad`, obejrzeć podgląd.
- W grze: `node scripts/webgpu/lampy-gra.mjs [--query renderWorker=1] [--out .tmp/webgpu/lampy-gra]` — zatrzymany zegar: Atlas z sąsiadami po obu burtach w chwili błysku i w przerwie (przyrost czerwieni i zieleni na sąsiadach), zbliżenie, oba błyski „blink blink”, daleki zoom, styl ostrzegawczy, pipeline'y w klatkach.
