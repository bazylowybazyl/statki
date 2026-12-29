---
paths:
  - "src/3d/swiatlaOkretow/**"
  - "src/gra/swiatla/**"
  - "src/data/oprawyOkretow.js"
  - "src/data/lampyKadlubaFloty.js"
  - "scripts/oprawy-okretow.mjs"
  - "tests/swiatla*.test.mjs"
  - "tests/helpers/swiatla*.mjs"
  - "dema/swiatla-okretow*"
  - "dema/swiatla-okretow/**"
  - "scripts/webgpu/swiatla-okretow-*.mjs"
---

# Światła okrętów nowej gry: reflektory ze snopami, podświetlenie kadłuba, reflektor za kursorem, oprawy ringu

> Reguła obszaru. Claude Code wczytuje ją sam, gdy czytasz albo edytujesz plik pasujący do `paths`. Pomiary, oceny i historia: `docs/nowa-gra/SWIATLA-okretow-2026-12-24.md`. Wzory mrugania i lampy starych kadłubów: reguła `swiatla-nawigacyjne`.

## Decyzje użytkownika

- 2026-12-24: „źródłami światła powinny być lampy, neony, źródła światła (…) statki powinno oświetlać wiele rzeczy”; „no i same światło, snopy światła (…) statek widzę, że nie ma?”; po podglądzie starego snopu, który świecił parę stopni w dół: „przejrzyj ten kod i napisz nowy moduł, porządnie, nowe światła AAA, dopasowanie do nowej gry 3D”.
- Reflektor pod `;` to sam wygląd, wykrywania nie zmienia.
- Światła stoją pod przełącznikiem F2 „Światło tylko ze źródeł” (`swiatloZrodla`, rejestruje go moduł światła; „dawne” = bez nich). Siła snopów w pustce: F2 „Snopy reflektorów” (`snopySwiatel`). Oba TYMCZASOWE, czekają na wybór użytkownika, tak jak obraz w grze.

## Oświetlenie kierunkowe kadłubów

- Tymczasowe F2 „Oświetlenie kadłuba” (`lampyKadluba`, na żywo) czeka na wybór użytkownika między „obecne” (domyślne) a „kierunkowe”. Działa też w pauzie. Po decyzji usuń przełącznik i niewybrany wariant dla objętych nim okrętów.
- `lampyKadluba.js` dobiera 12 par do uskoków pokładu i burt Atlasa oraz piór i napisu na Aquili. `src/data/lampyKadlubaFloty.js` zawiera pary dla Augusty, eskorty TN, jachtu, frachtowca i pięciu okrętów Marsa. Na Marsie chłodna biel oświetla pokład, a na TN ciepła biel pada wzdłuż piór. Pozostałe miejsca zajmują oprawy uzupełniające z tabeli, bez zwiększania liczby lamp. Inne modele i zmienione podpisy korzystają z tabeli w całości. Po eksporcie sprawdź punkty P0, numery płyt, osie i przesłonięcie promieniami w `tests/swiatlaOprawy.test.mjs`, zanim zmienisz podpis.
- `node scripts/webgpu/gra-zrzuty.mjs --sceny lampyKadluba --swFlota 1 --rozm 1600x900 --out .tmp/lampy-flot` porównuje ujęcia od dziobu, od rufy i z bliska w obu flotach. Narzędzie przejmuje także modele NPC przez rozkaz workera `zmienOkretGracza`. Samo przekazuje `zrzutyFloty=1` do rozgrzewki osłon silników tych czterech modeli przed `oddajPartie`, bez rozszerzania listy okrętów w F2.
- Limit jasności plamy `POLE.SUFIT` trafia do istniejącej maski. Zero oznacza zwykły limit. W cieniu słabnie emisja okien i białych świetlówek w materiale płyt (`jasnoscOkien`), bez zmiany zasilania, żaru silników, nawigacji i lamp awaryjnych. Scena `node scripts/webgpu/gra-zrzuty.mjs --sceny lampyKadluba --rozm 1600x900 --out .tmp/lampy-kadluba` porównuje oba ustawienia za Ziemią. Opcja `--swKoszt 1` zbiera też czasy GPU.

## Zasada

- Jedna lampa = jeden rekord (`styk.js`). Z niego powstaje plama, snop, cień, blask szkła i obudowa, więc kąt, barwa i mruganie zgadzają się same. OPRAWY (`oprawyOkretow.js`: gdzie lampa stoi i ile świeci) piszą rekordy raz na klatkę, OBRAZ (`obrazSwiatel.js`) tylko czyta. Zero w mocy wyłącza drogę: `I` plama, `J` snop, `S` szkło, `BRYLA` obudowa.
- KOLEJNOŚĆ rekordów: oprawy nieruchome, świecące lampy okrętów, na końcu ciemne obudowy. Lista (640) wypełnia się od tego, co świeci; nie dopisuj ciemnych rekordów w pierwszym przebiegu.
- ŻADNYCH STAŁYCH POCHYLEŃ ANI WYSOKOŚCI. Oś reflektora to oś dziobu: poza płyty pod lampą × macierz grupy okrętu (`pozaLampy`). Pilnuje tego `tests/swiatlaOprawy.test.mjs`: każdy model, pięć póz w 3D, 0,5°.

## Oprawy: gdzie stoją i ile świecą

- MIEJSCA leżą w tabeli `src/data/oprawyOkretow.js`, którą pisze `node scripts/oprawy-okretow.mjs [--modele a,b] [--grupy …] --zapisz`. NOWY MODEL ALBO EKSPORT z Blendera = policz od nowa (test porównuje podpis modelu; gra bez wpisu liczy przy starcie, wolno i z ostrzeżeniem). Lampę poprawioną ręcznie blokuje `reczna: ['reflektory']`; tak samo wskazuje się oprawę wymodelowaną w Blenderze.
- LAMPY ŚCIAN (`podswietlenie.js`) świecą po blasze, w górę ściany albo wzdłuż burty. Próba promieniami na siatce modelu: co najmniej 35% światła na kadłub, najwyżej 10% na płaski pokład i 15% za ścianę (nie mają mapy cienia). Gdzie świecą światła własne modelu (`swiatlaWlasne.js`), nowej lampy nie ma. Kolejność w tabeli = ważność: z daleka świecą pierwsze.
- LAMPY POKŁADOWE (`poklad.js`, 4–14 słabych na niskich masztach) robią z okrętu w cieniu czytelną bryłę. Pokład ma być przygaszony, nie zalany. Na gładkim lakierze Aquili płaskie światło daje pod światło mocny połysk, więc lampa naprzeciw nisko stojącej kamery przygasa (`_podSwiatlo`), a `SUFIT_LAMPEK` ścina same najjaśniejsze plamki. Zmiana mocy albo wiązki w `POKLAD` = policz tabelę od nowa (`--grupy podswietlenie`).
- ODBLASK (`_odblask`): reflektor rozlewa słabe światło na własną obudowę i blachę pod sobą. Bez niego czubek dziobu jest czarny i snop zaczyna się w próżni.
- ILE ŚWIECI (`zachowanie.js`, długość okrętu na ekranie): 8 px same szkła, 40 px jeden snop o mocy pary i 4 lampy kadłuba, 115 px dwa snopy i 12 lamp, 300 px komplet. Powrót wymaga 12% zapasu, przejście trwa 0,35 s. Na klatkę 24 snopy i 200 lamp kadłuba: gracz pierwszy, snop w całości za kamerą ostatni, wrak i okręt bez prądu nie zajmują miejsc. Jedyny snop świeci z lampy, która jest sprawna. Przy stojącym zegarze i skoku kamery nic nie narasta: zrzut wychodzi zawsze ten sam.
- MOC: prąd okrętu (`pradOkretu`) × obwiednia frakcji × migotanie × Słońce (w pełnym Słońcu plama 45%, snop i kadłub 15%) × `wej.moc` (skok, dok). `dzialajacy` gracza jest zawsze fałszem, więc jego śmierć to `zniszczony`.
- ROZRUCH I GASZENIE idą za automatem zasilania: lampy kadłuba za falą światła od reaktora (`mocObwodu`), sekcja po sekcji, reflektory po nich, a snop rośnie od lampy (`POLE.SNOP`). Gaśnie od krańców, szkła dogasają żarem.
- TRAFIENIE: lampy obok gasną na 0,1 s razem do trzeciej części (`zapasc`), potem mrugają losowo. Lampa znika z odpadłą płytą i gaśnie na wygiętej o ponad 35°, na wraku zostają ciemne obudowy.
- FRAKCJE (`frakcje.js`, po modelu): Terra Nova biała i szybka, Mars bursztynowy i powolny, piraci nierówno, z przygaśnięciami przy zapalaniu i krzywo wiszącymi małymi lampami, cywile słabiej i cieplej.
- Złomiarze (`zlomiarze` w rejestrze okrętów) mają własne ciepłe reflektory i mocniejsze podświetlenie ciemnego pokładu. Przy wyznaczaniu miejsc opraw stałe rury torped (`tuba`, m.in. na dziobie Veloksa) zajmują miejsce zgodnie z bryłą kadłuba. Tylko ruchome wieże potrzebują zapasu na obrót lufy.
- REFLEKTOR ZA KURSOREM: łuk ±60° w bok i ±40° w pionie, nie niżej niż własny pokład (`dol` w tabeli), sprężyna do 2,2 rad/s, kierunek przycięty do łuku w każdej klatce. Cel daje `src/gra/swiatla/celowanie.js`: okręt, grunt albo płaszczyzna na wysokości gracza.
- LAMPA MODELU ŚWIECI STALE: jej emisja jest wspólna dla okrętu (kanał `NAV` w `zasilanie.js`), mruga szkło i światło z rekordu.

## Otoczenie w grze (`src/gra/swiatla/`)

- W CZYM WIDAĆ SNOP (`osrodek.js` → `wej.osrodek`): powietrze planety, kanał ringu, najwyżej 8 kłębów dymu po rakietach i śmierci okrętu. Gęstość i promień kłębu dochodzą do celu płynnie, seria rakiet w jedno miejsce nie kasuje dymu.
- PAS ASTEROID zapala graczowi własną parę reflektorów (`addShipLights`: parę stopni w dół, ze stałej wysokości) wszędzie, gdzie się budzi, także nad Ziemią i przy ringu. Moduł gry gasi ją flagą `roadLightsOff`, a ustępuje jej (`wej.pas` 0…1) tylko w gęstym pyle (`wPylePasa`).
- OPRAWY NIERUCHOME ringu: `oprawy.dodaj({ x, y, z, dx, dy, dz, kat, zasieg, moc, barwa, grupa, tylkoSnop })`, `moc(grupa, 0…1)`, `usun`, `wyczysc` (`oprawyStale.js`). `tylkoSnop: true`, gdy materiał ringu już liczy to światło. Świecą 64 najbliższe oka; oprawa wchodzi na listę i wypada z niej w 0,4 s. Ring jeszcze ich nie zgłasza.
- ŚCIANY (`wej.sciany`, prostokąty, za które światło nie przechodzi) i PUDŁA (`wej.pudla`, do 32 brył rzucających cień). W grze obie listy są puste, wypełni je kod kolizji z ringiem.
- Materiał, który nie czyta siatki świateł (grunt planet), plamy reflektora nie pokaże; snop nad nim widać.
- STARY MODUŁ `src/3d/snopy/snopy3D.js` zostaje dla dawnych kadłubów i dem; nowa gra go nie uruchamia.

## Część obrazu

- KROK PO ŚWIECIE: `Core3D.addPoSwiecie(fn)` (`removePoSwiecie`) woła `fn(kamera)` po świecie i tarczach, tuż przed FG, także przy rozmyciu ruchu (haki passa FG idą tam PRZED światem). Głębię celu sceny wolno wtedy czytać tylko, rysując do własnego celu: w celu sceny jest załącznikiem. Rysunek do celu sceny: mieszanie (One, One), alfa 0 (niesie znaczniki Słońca). Cel, warstwy kamery i rozwiązanie MSAA oddaje Core3D, kolor czyszczenia krok.
- MASKA (`maski.js`) siedzi w `grid.shadows` siatki świateł i jest jego jedynym właścicielem: numery 1–24 to mapy skał pasa, od `NR_MASKI` (64) lampy okrętów. Nowe mapy wpinaj przez `podlaczMapySkal`, bo `grid.shadows = …` zgasiłoby cień i rozkład wszystkich reflektorów. Musi stać przed budową pierwszego materiału i kernela, który czyta siatkę; w grze zakłada ją pas asteroid.
- KOSZT WIĄZAŃ: maska dokłada każdemu czytelnikowi siatki jeden bufor storage i jedną teksturę. Najbliżej normy WebGPU (8 buforów na etap) jest światło dymu rakiet: 7.
- PLAMA: rozkład (`profil.js`), ściana, cień i miękki sufit (`SUFIT_PLAMY`) są w masce, światło siatki ma pełną moc i właściciela `MODEL_LIGHT_OWNER`. Oś bardziej stroma niż 64° i szeroka wiązka idą jako światło dookólne (siatka gubi komórki takich wycinków), stożek robi maska. Stal o albedo 0,4 ma zostać pod progiem poświaty poza miejscem tuż przy lampie (test).
- CIEŃ (`cienieBryl.js`): atlas 2048 × 1024 R16F, zapis 100 / odległość, mieszanie MAX, bryła to LOD 2 z pozami płyt. Rysują się ściany odwrócone od lampy (oświetlona burta nie wpada we własny cień). Model bez LOD 2 cienia nie rzuca.
- PÓŁCIEŃ: szerokość brzegu = p · (1/zb − 1/z), zb to odległość najbliższej bryły w stożku (`zaslona`). Powierzchnia sprawdza pięć miejsc i dopiero na brzegu liczy osiem prób na spirali; snop przesuwa próbkę innym teksel o inną, a miękki brzeg składa nakładka.
- SNOP (`snopy.js`): całka wzdłuż promienia oka z próbkami równo w kącie widzianym z lampy, w połowie rozdzielczości; nakładka w pełnej wybiera teksele z głębi własnej powierzchni. Spada z odległością jak 1/z, `J` to jasność z boku tuż przy szkle. Pod światło jaśnieje tym mocniej, im gęstszy ośrodek (`fazaOsrodka`: w pustce 1,6 raza, w dymie 8 razy).
- ŻEBY SNOP NIE ZALAŁ EKRANU: sufit jednego snopu (`sufitProzni`, rośnie jak pierwiastek gęstości), sufit sumy (`sufitSnopow`), słaba faza w pustce, `PRZED_OKIEM` (światło tuż przed okiem prawie się nie liczy) i DYM PO DRODZE: `dym.js` liczy grubość dymu lampa → miejsce → oko w ośmiu miejscach osi. Snop jaśniejszy w dymie strój razem na ujęciach `ZASLONA/pod-swiatlo`, `BITWA/nisko` i `RING/posadzka`.
- Szkło mniejsze od teksela liczy się jako teksel z odpowiednio słabszym światłem (`NAJMNIEJSZE_SZKLO`); bez tego na dziobach dalekich okrętów stoją białe klocki.
- KŁĘBIENIE jest tylko w kłębach dymu, we wzorze w skali kłębu. W pustce, w powietrzu i w kanale ringu snop jest gładki: falisty brzeg czyta się jak dym, nie światło.
- KAFLE (`kafle.js`): nakładka rysuje tylko kafle ze snopem, a snop obok kamery, cały poza kadrem, nie włącza niczego.
- SOCZEWKA: na wprost oślepia, do 26° od osi zostaje gorący punkt (`OGON`), dalej słaby punkt z boku. Próby zasłonięcia leżą w tej samej elipsie co szkło.
- Wzory snopu zmieniaj razem z testem: `tests/swiatlaObrazSnop.test.mjs` liczy prawdziwy WGSL obok gęstego marszu (`tests/helpers/swiatlaWzorzec.mjs` ma te same stałe). `U.klebi.value = 0` wyłącza kłębienie do testów całki.
- Zmienna w pętli i w funkcji używanej przez wiele materiałów: `zmienna(typ, wyrażenie)` z `maski.js` (pułapka 40). Liczby do funkcji wołanych raz na lampę podawaj tablicą: V8 pakuje ułamki z argumentów i wyniku do pamięci.
- PAMIĘĆ: cele i atlas mają 1 × 1 do pierwszego rysunku (`resizeRenderTarget`), bok atlasu w shaderze jest stałą.

## Strojenie i sprawdzanie

- W grze na żywo: `__gra.swiatla.strojenie` (`lampy`, `obraz`), `stan()`, `ustaw(wl)`, `szukacz(wl)`, `kat(az, el)`.
- STRONA PODGLĄDU `dema/swiatla-okretow.html`: Core3D, okręty, wieże i kamera nowej gry, Ziemia z cieniem, kawałek ringu i dym, bez workera fizyki. Panel wybiera scenę i nowe / stare / bez świateł; drugi klik w scenę daje następne ujęcie, Alt, mysz i `;` jak w grze. Sceny i ujęcia to dane w `dema/swiatla-okretow/sceny.js`, test sprawdza, czy pokazują to, co obiecują. „Stare” to zamrożona kopia w `dema/swiatla-okretow/stare/`, znika po decyzji użytkownika.
- ZEGAR strony jest jeden i cofa się do zera przy zmianie sceny; ujemna różnica to dt = 0. Rozpalanie dotyczy zasilania okrętu i zmiany sceny, nie `wej.wl`.
- Testy: `node --test tests/swiatlaOprawy.test.mjs tests/swiatlaZachowanie.test.mjs tests/swiatlaGra.test.mjs tests/swiatlaObraz.test.mjs tests/swiatlaObrazSnop.test.mjs tests/swiatlaOkretowDemo.test.mjs`.
- Cała strona w Node na atrapie karty, bez kolejki Chrome: `node scripts/webgpu/swiatla-okretow-sucho.mjs [--sceny …] [--tryby …]`.
- Karta: `node scripts/webgpu/swiatla-okretow-demo.mjs [--tryb nowe|stare] [--para stare] [--sceny …] [--koszt SAM,BITWA:nisko,…|0]`: zrzuty 2560 × 1440, czas karty ze światłami i bez na zmianę, potoki w klatce. Limit 60 klatek schodzi tylko na czas pomiaru.
