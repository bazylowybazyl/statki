---
paths:
  - "src/3d/odsiew/**"
  - "scripts/grupy-modeli.mjs"
  - "scripts/grupy/**"
  - "scripts/miasto-probne.mjs"
  - "scripts/webgpu/miasto-grupy.mjs"
  - "dema/budowa-miasta/grupyTn.js"
  - "tests/grupyModeli.test.mjs"
---

# Wspólna droga modelu na kartę: grupy trójkątów

> Reguła obszaru. Zasady przekrojowe i indeks: `AGENTS.md`. Las z tym samym zapisem grup: `planeta-seamless`. Budynki city buildera: `budowle-miasta`, `grunt-miasta`, miasto na lądzie ringu: `ring-do-ziemi`.
> Pomiary: `docs/nowa-gra/GRUPY-miasta-2026-12-28.md`.

Prośba użytkownika 2026-12-28: „musimy to ustandaryzowac bo projekty mi sie rozjezdzaja”, „zrob ogromne miasto, testuj na ogromnym”.
Każde miasto miało własną przetwarzarkę modeli i własny wybór szczegółu. Od tej reguły droga jest jedna, a miasto dokłada tylko to, co naprawdę ma własne: wygląd i układ.

## Droga modelu

1. MODEL z Blendera, taki jak dotąd. Nikt nie robi go „pod Nanite”: im lepszy pełny model, tym lepiej. Gotowe rzadsze wersje (`lod0`, `lod1`) wolno mieć, nowych robić nie trzeba.
2. PRZETWARZARKA `node scripts/grupy-modeli.mjs --profil <rodzina>` robi z niego coraz prostsze poziomy w grupach po najwyżej 128 trójkątów (`src/3d/odsiew/drabinaModelu.js`) i pisze plik `.grp`.
   Rodzina modeli to PROFIL, jeden plik `scripts/grupy/<rodzina>.mjs`: lista modeli, wczytanie siatki takiej, jaką ma gra, co wolno upraszczać i jaką barwę ma powierzchnia z daleka.
3. PULA `src/3d/odsiew/grupy.js` trzyma wszystkie modele w jednym buforze. Procesor mówi tylko, gdzie co stoi. Karta co klatkę wybiera grupy, które są w kadrze, patrzą na oko i mają błąd do pół piksela (`prog`). Przy całym pikselu gasły złote listwy i lampki.
   Całość to jeden rozkaz pośredni na klasę wielkości, a nie rysunek na model. Mapa cienia to drugi WIDOK tej samej puli.
4. ŁĄCZNIK miasta (wzór: `dema/budowa-miasta/grupyTn.js`) podaje: jak spakować wierzchołek (`slowa`), jak przesunąć kulę grupy tak samo jak wierzchołek (`bryla`), i materiał, który czyta wierzchołek z puli.

## Zasady dla modeli

- ZWYKŁA BRYŁA NIEPRZEZROCZYSTA idzie przez pulę. Szkło z wnętrzem i para mają osobny przezroczysty materiał i osobny rysunek, tak jak w Unrealu.
- RUCHOMA CZĘŚĆ ma swoje grupy bez odrzucania po stronie i kadrze (znacznik `ruchome` w profilu), bo kula policzona w spoczynku jej nie obejmuje.
- TAFLA Z RYSUNKIEM (okno, ekran, szyld, drzwi: rysunek w UV modułu) jest w profilu `stale`. Automat nie może jej zwęzić ani zlać z sąsiednią.
- DROBIAZG niech będzie osobnym kawałkiem, a nie wtopiony w ścianę: znika cały, gdy jest mniejszy niż piksel. Osobne wierzchołki na każdy trójkąt nie szkodzą, bo automat łączy je po położeniu.
- CIENKIE, A WAŻNE (listwy między piętrami, lampki, neony) wpisz w profilu do `delikatne`: upraszczają się z błędem `DRABINA.delikatne` razy mniejszym. Bez tego znikają całe, a to one rysują piętra z daleka.
- MODEL, KTÓRY GRA ODKSZTAŁCA (dom wygięty po łuku ulicy), dostaje w profilu `miara`: te same wierzchołki odkształcone najmocniej, jak bywają w grze, i `krzywizna`. Na nich liczy się błąd. Płaska ściana traci podziały za darmo, a potem nie ma na czym się wygiąć: tnie łuk cięciwą, zakrywa lampki i odsłania schowane listwy.
- STRAŻNIK DROBNYCH CZĘŚCI: przetwarzarka mierzy promieniami, jaką część widoku zajmują (`widokDrobnych`), i gdy na uproszczonym poziomie wychodzi inaczej niż w pełnym modelu, bierze łagodniejsze uproszczenie ściany.
- BLACHA BEZ GRUBOŚCI (przód i tył w tym samym miejscu) ma dla upraszczacza objętość zero i potrafi zniknąć cała, nawet 3 × 9 m. Przetwarzarka porównuje więc pole każdego osobnego kawałka z sześciu stron i zostawia nietknięty ten, który jest szerszy niż `DRABINA.szeroki` błędów, a traci ponad 30%. Modele można robić dalej tak samo.
- BARWA Z DALEKA. Od błędu 1,6 m ściana i okna to jedna powierzchnia w średniej barwie (`srednia` w profilu), od 2,7 m kilka pudeł (`DRABINA.daleka`, `pudla`). Niższe progi oszczędzają ok. 1 ms karty, ale różnica w kadrze całego miasta rośnie dwa razy. Zmiana wyglądu szyb w materiale = nowe liczby w profilu i zrzut obu poziomów obok siebie, w dzień I W NOCY, także w panoramie.
- NOC Z DALEKA: okno mniejsze niż piksel świeci w kratkach szerszych niż dwa piksele, przyczepionych do ściany (`DALEKA_TN.kratka`). Równa średnia robiła z odległego miasta brązową plamę, a pojedyncze okna mrugały w locie.
- CZĘŚĆ RYSOWANA INNYM MATERIAŁEM (szyby z wnętrzem) idzie w profilu do `osobno`: w poziomach jej nie ma, ale bryła daleka zna jej udział. Bez tego biurowce z samych szyb nocą gasły. Osobnej siatki szkła nie rysuj przed bryłą daleką (`userData.szybyDo`), bo okna są wtedy podwójne.
- ŚWIATŁO PASA NA HORYZONCIE stroi się do liczb, nie na oko: średnia barwa, rozrzut i udział pikseli, które przeskakują przy przesunięciu kamery o kilkadziesiąt centymetrów, osobno dla domów, biur i neonów.
- OKNA MRUGAJĄ Z DALEKA (miasto oglądane z lotu, okno na 2–4 piksele)? `utworzGrupy({ progDalekiej })` wpuszcza ścianę ze średnią barwą okien wcześniej, przy tylu pikselach błędu, a próg kształtu zostaje. Stosunek obu progów ustala się przy budowie puli. W city builderze zostaje wyłączone: wcześniejsze przejście całej bryły dalekiej psuło tam kadr miasta.
- PO ZMIANIE MODELU puść przetwarzarkę. Plik pamięta liczbę wierzchołków i odcisk ich położeń (`odciskModelu`). Do innej wersji modelu nie da się go użyć: taki model rysuje się po staremu, a strona mówi który.

## Pułapki

- KULA GRUPY musi obejmować grupę PO przekształceniu (gięcie po łuku, stopa domu, gruz). Za ciasna kula to kawałki domu znikające na brzegu kadru. Pilnuje tego `tests/grupyModeli.test.mjs`: liczy prawdziwy WGSL w Node i szuka na liście
  każdego widocznego trójkąta. Nowa `bryla` = nowy przypadek w tym teście, także z progiem 0,02 piksela, bo dopiero wtedy stoją całe płaskie ściany.
- CIEŃ RYSUJE TYŁ ŚCIAN (three zamienia strony), więc widok Słońca bierze `tylne: true`. Bez tego cienie mają dziury. Błąd w cieniu to cały piksel mapy, dwa razy więcej niż dla oka.
- PAMIĘĆ STRONY: modele po wysłaniu czyta już tylko karta, więc łącznik woła co klatkę `g.oddajKopie(renderer)`, a pula oddaje kopie, gdy bufory są na karcie. Rekordy i lista „co stoi” zostają. Po oddaniu nie wolno zmieniać modeli w puli: nowy model = nowa pula.
- PEŁNA LISTA GUBI KAWAŁKI DOMÓW PO CICHU, i to co klatkę inne (`KLASY`, `MAX_BLOKOW`). Narzędzie pomiaru krzyczy „LISTA PRAWIE PEŁNA” od 80%. Ponad limit trójkątów (`MAX_TROJKATOW`) łącznik zostawia modele w dawnym rysowaniu.
- LICZBA CAŁKOWITA WE FLOAT32 jest dokładna do 2^24. Adres trójkąta w puli leży dlatego w dwóch częściach.
- CZĘŚĆ RUCHOMA wychodzi poza kulę ze spoczynku także na szczeblu źródła i bloku, nie tylko grupy: żaden z nich nie odrzuca jej po kadrze.
- MATERIAŁ PULI trzyma jej tablice, setki MB. Po `dispose()` musi zniknąć także z pamięci materiałów (`materialTn`).
- WĘZEŁ WIERZCHOŁKA BUDUJ ZA KAŻDYM RAZEM OD NOWA (`wierzcholek.slowo(k)`), a w `Fn` przepisz do zmiennej. Wspólny węzeł three zapisuje tam, gdzie pada pierwszy raz: użyty najpierw w `If` jest zerem poza gałęzią.
- BUFOR RAZ NA SHADER. Każde `storage(…)` to osobne wiązanie, a karta ma ich osiem na etap.
- PIERWSZA KOMPILUJE KAMERA PERSPEKTYWY. three pamięta shader bez względu na rodzaj kamery, a kierunek patrzenia dla kamery równoległej jest stały. Gdy pierwsza jest kamera z góry, szyby w 3D odbijają źle (tak było w dawnym rysowaniu).
- SAMA GŁĘBIA NAJPIERW: przebieg głębi z tej samej puli (`niezmiennaPozycja`, `renderOrder` −1000) skraca klatkę w każdym kadrze, bo drogi materiał liczy się raz na piksel. Przy dawnym rysowaniu nic nie dawał.
- MIASTO W PRZESUNIĘTEJ GRUPIE (planeta, ląd ringu): kule grup są w układzie miasta, więc `widok.kamera(kam, wys, miejsce)` dostaje `matrixWorld` tej grupy, także dla Słońca. Wybór woła ten, kto rysuje, już po ustawieniu miasta, kamery i światła na tę klatkę
  (`G.przedRysunkiem` w `naPlanecie.js`). Bez tego wołania domy znikają, bo lista jest pusta.
- THREE r188: `kernel.count` jako tablica grup i `setCount` działają tylko z `src/3d/three/zgodnosc.js`; bez niego kernel nie liczy nic i nie zgłasza błędu.
- PUSTA SIATKA TEŻ KOSZTUJE ok. 20 µs procesora na klatkę. Po przejściu na pulę dawne siatki idą na warstwę, na którą nie patrzy żadna kamera.

## Sprawdzanie

- `node --test tests/grupyModeli.test.mjs`.
- W GRZE: panel „Wygląd”, „Rysowanie domów: nowe / dawne” (poligon `dema/budowa-miasta.html?start=dawny` ma obok „Wczytaj ogromne miasto”; bez parametru strona startuje na planecie). Użytkownik przyjął nowe rysowanie 2026-12-29 („Wygląda dobrze”). Domyślne jest jeszcze dawne, bo pula zbiera modele tylko w chwili włączenia: dom nowego rodzaju postawiony później rysuje się po staremu.
- OGROMNE MIASTO do prób: `node scripts/miasto-probne.mjs --bok 48` (22 tys. domów, 7,5 × 7,5 km, plik w `.tmp/miasto-grupy/`). Mała dzielnica nie pokazuje kłopotu: w niej trójkąty są tanie.
- KARTA: `node scripts/webgpu/miasto-grupy.mjs` porównuje stare i nowe rysowanie w pięciu kadrach, także z cieniem odświeżanym co klatkę („pelny cień”, „grupy cień”), jak w ruchu. Sam procent różnicy nie wystarcza: powiększ pary zrzutów i porównaj dom po domu. Tak wyszły znikające lampki, grube listwy i brakujące zadaszenia.
