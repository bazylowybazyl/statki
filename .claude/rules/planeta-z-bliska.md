---
paths:
  - "src/3d/planetGen/planetGenPatch.js"
  - "src/3d/planetGen/planetGenNear.js"
  - "src/3d/planetGen/planetGenSurfaceNear.tsl.js"
  - "src/3d/planetGen/planetGenCloudsNear.tsl.js"
  - "src/3d/planetGen/planetGenCloudVolume.tsl.js"
  - "src/3d/planetGen/planetGenPlume.tsl.js"
  - "src/3d/planetGen/planetGenShell.tsl.js"
  - "src/3d/planetGen/planetGenNoise3D.js"
  - "src/3d/planetGen/planetGenWeather.js"
  - "src/3d/planetGen/planetGenStorms.js"
  - "src/3d/planetGen/planetGenRegion*.js"
  - "src/3d/planetGen/planetGenTerrainMap.js"
  - "src/3d/planetGen/planetGenPlace.js"
  - "src/3d/planetGen/planetGenC*.js"
  - "dema/planeta-zblizenie.html"
  - "dema/planeta-zblizenie.js"
  - "dema/planeta-seamless.html"
  - "dema/planeta-seamless/**"
  - "tests/planetaSeamless.test.mjs"
  - "dema/mapa-terenu.html"
  - "dema/mapa-terenu.js"
  - "dema/mapa-terenu.worker.js"
  - "scripts/webgpu/planeta-*.mjs"
  - "scripts/mapa-terenu-png.mjs"
  - "tests/planetGenNear.test.mjs"
  - "tests/planetGenStorms.test.mjs"
  - "tests/planetGenRegion.test.mjs"
  - "tests/planetGenPlace.test.mjs"
  - "tests/planetGenTerrainMap.test.mjs"
---

# Planeta generatora z bliska (okna mapy pod kamerą, widok orbitalny, pogoda, miasta, mapa terenu)

> Reguła obszaru. Claude Code wczytuje ją sam, gdy czytasz albo edytujesz plik pasujący do `paths`. Zasady przekrojowe
> i indeks reguł: `AGENTS.md`. Generator, przepisy rodzajów (pole, barwy, rzeki, prowincje roślinności, dno morza)
> oraz wspólne zasady i pułapki wypieku — reguła `generator-planet` (wczytuje się przy każdym pliku
> `src/3d/planetGen/`). Opis, decyzje użytkownika, pomiary i błędy po drodze: `docs/OPIS-generator-planet.md` § 10.
> Cel użytkownika: statki na orbicie ostrzeliwują miasto na planecie, potem desant i mini-RTS — na SAMEJ planecie,
> ostrej w obu widokach („PLANETA, nie dwuklik na planetę”); osobny panel mapy terenu jest podglądem.

## Ciągły lot z orbity do gruntu (`dema/planeta-seamless.html`, osobny prototyp)

- `lot.js` wypieka raz terrańską planetę 21. Z `baked.drainage` bierze wysokość, temperaturę, wilgotność i graf
  odpływu 2048 × 1024. Kamera przez cały lot porusza się nad tą samą sferą. Wybór miejsca zmienia współrzędne.
  Demo działa niezależnie od budowy miasta i okien mapy. Rysuje na rendererze Core3D, po `compileAsyncNaCelu`.
- `pole.js` i `planeta.js` liczą ten sam grunt w metrach. CPU prowadzi kamerę, TSL odkształca dysk z pierścieni
  o odstępach rosnących logarytmicznie aż za horyzont. Baza styczna w punkcie pod kamerą, fazy oktaw
  szumu 3D z pozycji w double, na GPU tylko przesunięcia względem tej bazy. Zmiany kształtu grzbietów,
  szerokości rzek i profilu brzegów utrzymuj zgodne w obu próbnikach. Rzeki biegną do odbiorcy spływu.
- `chmury.js` wyznacza odcinek promienia w sferycznej warstwie w kilometrach. W obu materiałach
  (niebo i grunt) ten sam marsz kończy się najpóźniej na powierzchni. Odległości próbek są niezależne od
  długości odcinka do gruntu, żeby na sylwetkach gór nie przeskakiwało pole gęstości. Światło wewnątrz
  chmur oraz cień na terenie próbkują to samo pole w kierunku słońca. Z orbity struktury poniżej rozmiaru
  piksela przechodzą w średnie pokrycie frontów. Wysokie pierzaste mają osobną cienką powłokę.
- Rodzaj pogody w trybie zmiennym pochodzi z `cloudRegime`. Wybór ręczny przełącza uniformy `POGODA`
  i zachowuje materiał. F prowadzi kamerę na pułap chmur, V zmienia rodzaj, C włącza lub wyłącza warstwy
  wraz z ich cieniem. Weryfikacja przez `node --test tests/planetaSeamless.test.mjs` i w przeglądarce przez
  `window.__seamless` (`ready`, `view(wysokośćM, indeksMiejsca)`, `frames(n)`, `stats()`). Kółko lub suwak
  zmienia wysokość, spacja włącza lub zatrzymuje lot, H ukrywa panel, L zmienia światło.

## Planeta z bliska (demo `dema/planeta-zblizenie.html`, niewpięte)

- WYCINEK MAPY POD KAMERĄ (`planetGenPatch.js`, opis i liczby: `docs/OPIS-generator-planet.md` § 10): te same grafy
  wypieku w OKNIE kadru (`bakeCoords` — gałąź okna `uWin` + `uFrX / Y / Z`; `C.lat` / `C.u` to prawdziwa szerokość
  i długość, odległości tekseli — `C.latGrid`, `C.stE`, `C.stN`). Układ okna = jedna z sześciu ścian sześcianu, siatka
  stała (teksel mapy planety / 2^poziom, początek co 16 tekseli) — przesunięte okno daje te same teksele. Chmury: dwa
  miejsca z przenikaniem; wypiek W PASACH (`patchSteps`, `bakePatchStep`). Cel pola wypiekacza służy wycinkom —
  nie wołaj `releaseScratch`, póki wycinki żyją.
- STOS OKIEN (`update(dirs, dt, force, view = { pixel, focus })`, opis § 10.25): poziom okna z PIKSELA ekranu w punkcie
  skupienia (teksel ≤ piksel, kroki ćwierć oktawy; o krok grubiej, gdy tyle brakuje do objęcia całego kadru), okno
  w proporcji ekranu (demo: 1,3 × ekran). Trzy miejsca wypieku: dwa WIDOCZNE — główne (`active`) i drugie (`under`:
  zapas oktawę grubszy i dwa razy szerszy albo poprzednie główne), drobniejsze na wierzchu (`top`) — oraz jedno
  wolne; gotowe okno zastępuje zbędne (`_pickDrop`), widoczne nie znika na czas wypieku. Przesuwanie: kopia części
  wspólnej + paski (`patchSlideSteps`); oddalanie: drabinka co oktawę (zamiana ról bez wypieku); plan na 0,5 s
  naprzód (`_motion`); po bezruchu dopiekany zapas. Okna czytaj przez `visible` / `top` (litery A / B materiału,
  `uGn?T.z`), nie `slots[0 / 1]`. Bez `view` (chmury, `?okno=stare`): dwa miejsca z przenikaniem, okno = cały kadr.
- Materiały: `'genSolidNear'` (`planetGenSurfaceNear.tsl.js`: wycinki, detal na drabinie stałych oktaw, cień terenu
  po wycinku, żar i dryf lawy, fale i iskrzenie morza, rzeki, cień chmur i pióropusza), `'genCloudsNear'`
  (`planetGenCloudsNear.tsl.js`: okno mapy chmur, światło z grubości chmur ku słońcu — bez marszu promienia),
  pióropusz erupcji (`planetGenPlume.tsl.js`: marsz promienia, ta sama gęstość daje cień na gruncie).
  Składanie: `planetGenNear.js` (`createGenNearBody`). Dalsze planety: `'genSolid'`.
- Rodzaj gotowy do okna ma pole ZGODNE MIĘDZY POZIOMAMI: fbm z `full = true` (dzielnik = suma całego szeregu — kolejna
  oktawa dokłada detal i nie przeskalowuje progów z próby), sufity `pgOctavesFor` ponad mapy planety, obiekty
  wchodzące bramką z rozmiaru w tekselach (`C.stN`), linie nie węższe niż ~1,3 teksela. Zrobione:
  `volcanic`, `terran` / `ocean`, chmury.
- Obiekty w komórkach (wulkany, kaldery, kratery) — pętla po 27 komórkach, każde miejsce dokłada własny profil
  gasnący w promieniu 1 komórki (`forSites`, wzór `pgCraterOctave`). „Hasz najbliższej komórki × profil odległości”
  urywa profil na krawędzi komórki (z bliska uskoki i wielokąty).
- Przesunięcie dziedziny szumu (`seedOffset`) zostaje MAŁE (< 7): float32 przy setkach ma krok ~3·10⁻⁵ rad = teksel
  wycinka. Drobny detal (kłęby chmur, plamistość) w dziedzinie SUROWEJ (kierunek + ziarno): dziedzina odkształcona
  (`pgWarp`) albo skręcona (cyklony) rozciąga go w smugi.
- Gałąź z warunkiem z uniformu liczy się także WYŁĄCZONA (kompilator GPU spekulatywnie): `normalize(0)` i
  `atan2(0, 0)` w gałęzi okna przy zerach w uniformach dały NaN w polu całej planety. Dzielenie przez
  `max(długość, ε)`, uniformy wyłączonej gałęzi skończone i niezdegenerowane.
- Nożyce przy rysunku do celu: prostokąt z `renderTarget.scissor`, ale włącza je `renderer.setScissorTest(true)`
  (flaga celu nic nie robi — pas rysował cały cel); czyszczenie nie zna nożyc (`autoClear = false` na pasy).
- Szumu pióropusza i chmur nie przesuwaj promieniście o stałą długość (okrąg tego promienia trafia w jeden punkt
  szumu — współśrodkowe pręgi); ruch w miejscu = przesuw wzdłuż osi przez cienką warstwę.
- Odcień żaru z palety planety tylko słaby (potęga ~0,12): barwa sRGB lawy to liniowo ~(1; 0,15; 0,01) i mnożenie
  przez nią zostawia samą czerwień — barwę niesie temperatura.

## Widok orbitalny: powłoki liczone marszem promienia (demo, niewpięte; opis i koszt: `docs/OPIS-generator-planet.md` § 10.8)

- Powłoki nad planetą to kule jednostkowe (promień daje graf), dzieci kuli planety, bez odcinania kadrem; promień
  widzenia w układzie obiektu z `shellRay` (`planetGenShell.tsl.js`) — kamera perspektywiczna (z pozycji kamery)
  i ortho gry (stały kierunek) jednym grafem. `createGenNearBody`: `setCamera(camera)` i `setSun(dir)` co klatkę,
  `setCloudMode('volume' | 'flat' | 'off')`, `setAtmosphere(on)`. Kolejność rysunku: chmury 5, atmosfera 6, zorza 7,
  pióropusz 10 (`renderOrder`).
- Tekstura szumu 3D (`planetGenNoise3D.js`, 64³, okres 1, z haszu na CPU) jest wspólna dla chmur, zorzy i cienia
  kłębów na gruncie. Próbki w pętli i gałęziach z jawnym poziomem (`texture3D(t, uvw, float(0))`, `.level()`).
- CHMURY JAKO BRYŁA (`planetGenCloudVolume.tsl.js`; opis, błędy po drodze i koszt: `docs/OPIS-generator-planet.md`
  § 10.22–10.23): gęstość = (szum kłębów − próg) · K; próg z MASY i WYSOKOŚCI w powłoce (`cloudShape`, liczby
  `CLOUD_MODEL` na kwantylach kanału R szumu — pilnuje test). MASA = pokrycie z mapy chmur + szum SKUPISK (~3×
  większa skala niż kłąb): zbiorowiska lite w środku, z czystym niebem pomiędzy. Samo pokrycie w progu (kłęby równo
  po całym polu) wygląda z daleka jak piana.
- RODZAJ chmur z pola niskiej częstości (`cloudRegime`, raz na piksel, stały w kolumnie): ława warstwowa (niska,
  kopułki z kanału Worleya próbki kłębu), kłębiaste (nachylenie progu 0,5 = kłąb wysoki jak szeroki; 0,8 dawało
  półprzezroczyste placki), WIEŻE (szum kłębów w kolumnie — pion ściśnięty 5×; pod stropem próg niższy = kowadło).
  Dno progu podstawy zależne od rodzaju (`topDeck`, `topCum`) — masa nie wypełnia powłoki, wieże wystają ponad nią.
  Rodzaje per styl chmur planety: `uCvKind`.
- WARSTWY CIENKIE (cirrus, altocumulus) RAZ NA PIKSEL w punkcie przecięcia promienia z kulą warstwy, bez marszu:
  wzór o ściśniętej osi y dziedziny (smugi wzdłuż równoleżników), miękki próg, krycie z ILOŚCI (próg rosnący
  z ilością zostawia cienkie „żyłki”). Średnia tylko na obrzeżach układów chmur (nad litą masą zasłania jej rzeźbę).
- ŚWIATŁO słońca RAZ NA PIKSEL na WIERZCHU chmury — punkt nad pierwszą wyraźnie gęstą próbką, wyznaczony z rampy
  progu (`topUp`, ciągły między pikselami): dwie bliskie próbki z kłębami i drobnym szczegółem + dalekie do stropu
  powłoki bez szumu kłębów (cień wieży na niższych chmurach); głębsze próbki ciemnieją z grubością optyczną przebytą
  po promieniu widzenia. Światło w miejscu KAŻDEJ próbki zależy od jej położenia w kroku: z przesunięciem startu
  szumem piksela — ziarno (zgłoszenie użytkownika), bez niego — pasy. Przesunięcie startu częściowe (`CLOUD_JITTER`).
- GĘSTOŚĆ w próbce marszu = ŚREDNIA z kroku (`stepH`: całka rampy progu), nie wartość w punkcie; próbki gęstsze ku
  podstawie powłoki. Szczegół poniżej piksela wchodzi średnią (`lodW`). DROBNY SZCZEGÓŁ z bliska (`detail`): trzy
  oktawy szumu kłębów (~22, ~5, ~1,3 km) w PROGU, wchodzące z rozmiarem piksela, czytane w KOLUMNIE (szczegół 3D
  drobniejszy niż krok marszu daje ziarno), amplitudy jak w szeregu fraktalnym (mniejsze nie przebijają rampy),
  próbki tylko przy powierzchni chmury (w każdej próbce marszu podwajały koszt). Z bliska brzeg ostrzejszy (`sharp`).
- BURZE (`planetGenStorms.js`, opis § 10.24): jawne układy z ziarna planety (kierunek, promień; najwyżej
  `STORM_MAX`), nie skutek szumu — program wie, gdzie są; wiatr pasa przenosi je z chmurami. W tarczy burzy
  (`stormAt`, `stormCover`) chmura jest lita niezależnie od mapy, niestabilność = 1, kowadło grubą płytą z kopułami
  ponad nim, barwa stalowa. BŁYSKI = funkcja (ziarno, czas) liczona na CPU (`stormFlashes`), w bryle światło
  WEWNĄTRZ chmury poza gałęzią słońca (widać w nocy), jaśniej w szczelinach. Uniformy „brak” niezerowe jako wektor
  (pułapka 46). Zrzut wybranej chwili: `body.stormPace = 0`, `body.stormTime = t` (zegar dema biegnie — błysk
  gaśnie przed zrzutem). Demo: burza przy bohaterze (`?burza=0` — z ziarna), przycisk „Burza”.
- Zmiana modelu = zmiana cienia na gruncie: materiał powierzchni woła `cloudCover`, `cloudRegime`, `cloudShape` na
  trzech wysokościach; wieże i przesunięcie rodzaju przechodzą do cienia w `setCloudMode` (`uGnCloudVol3.y / z`).
- Gęstość „pokrycie × profil wysokości + szum” daje gładką masę (wygląd bitej śmietany); kłęby jednej skali —
  z daleka równy „popcorn” i widoczny okres kafla szumu. Kopuły wychodzą z progu rosnącego z wysokością.
- Demo: bryła domyślnie w OBU widokach; `?bryla=0` albo przycisk „chmury bryłą” — płaska maska (~2× tańsza).
  NIE zrobione: chmury płaskie (dalsze planety) mają dawny wygląd i inny układ chmur (maska z samej mapy pokrycia);
  warstwy cienkie bez cienia na gruncie; lekkie ziarno na granicach cienia; rodzaj chmur nie wynika z klimatu mapy.
- Jasność chmur w jednostkach grafu gry: oświetlony wierzchołek ~0,9 (pod progiem bloomu), faza pod słońce
  przycięta (Henyey–Greenstein bez przycięcia to ×5 — prześwietlona cała ława), słońce bez mnożenia przez jasność
  ponad 1. Zorza i krawędź atmosfery to emitery HDR — jasność dobieraj na kadrze, w którym leżą na krawędzi tarczy
  (droga promienia przez powłokę jest tam wielokrotnie dłuższa niż z góry).
- ATMOSFERA: faza Rayleigha w jednostkach grafu gry to 3 / 16 · (1 + cos²) (bez podzielenia przez 4π wybiela kadr);
  droga słońca z funkcji Chapmana z gałęzią za terminatorem (przez punkt promienia najbliższy planecie) — droga
  „jak na horyzoncie” zostawia za terminatorem jasny, blady pas. Powłoka dokłada rozpraszanie nad tarczą, więc
  barwa mgiełki grafu gry idzie przy niej ×0,6 (`setAtmosphere`); ekstynkcja i barwy zachodu grafu gry zostają.
- Oszczędności marszu: liczba kroków z długości odcinka w powłoce (20–44), pokrycie z mapy raz na krok (służy też
  bliskiej próbce światła), dalekie próbki światła raz na piksel, nocna strona bez próbek światła, odcinek o zerowym
  średnim pokryciu (próbka z mipmapy obejmującej odcinek) bez marszu, punkt ponad najwyższym możliwym wierzchem
  masy i poza strefą wież bez próbek szumu. Dalsza dźwignia przy wpięciu: pół rozdzielczości.
- Kamera orbitalna dema stoi względem miejsca-bohatera (`orbitAt`), słońce w widoku orbitalnym wyżej (34° za
  terminatorem); `advance()` ustawia kamerę orbitalną przed krokami (kierunki kadru dla wycinka biorą jej macierz).

## Pogoda: ruchome chmury (demo, niewpięte; opis i koszt: `docs/OPIS-generator-planet.md` § 10.9)

- Pogoda to CZAS w grafie chmur (`planetGenBake.tsl.js`: `uWx`, `uCycS*`), nie symulacja: obraz w chwili t jest
  funkcją (ziarno, t). Bez `uWx` (zera) graf daje mapę nieruchomą, bit w bit jak przed pogodą — mapa planety
  z `bakeSystem` zostaje bez zmian. Uniformy wypieku startują od ZER (`bakeUniforms` — pułapka 46 w regule
  `webgpu-tsl`): z domyślnym w = 1 flaga `uWx.w` była włączona w PIERWSZYM wypieku mapy chmur i planeta miała inne
  chmury niż jej wycinki; sprawdzenie odczytem celu — mapa planety równa wypiekowi starym grafem. Prawo wiatru w dwóch miejscach, które muszą się zgadzać: `bandAngle` grafu i
  `windRate` / `bandAngle` w `planetGenWeather.js` (stałe `WX_BANDS`, `WX_PHASE`, `WX_SEAM` wspólne).
- Pasy wiatru jadą SZTYWNO (punkt należy do pasa o najbliższym środku), mieszanie dwóch pasów tylko w strefie
  `WX_SEAM`…0,5 szerokości pasa. Obrót ciągły z szerokością ścina wzór bez końca; mieszanie na całej szerokości pasa
  („daszek”) sprawia, że wzory mijają się wszędzie i chmury zmieniają kształt w miejscu zamiast płynąć.
- Mieszanie dwóch niezależnych szumów — z zachowaniem wariancji (`mixNoise`: średnia / √(w² + (1 − w)²)); zwykła
  średnia zostawia w strefie mieszania pas o niższym kontraście (mniej chmur wzdłuż równoleżnika).
- Ten sam podział na pasy mają: pokrycie (graf chmur), kłęby bryły (`bandFrames`), cień kłębów na gruncie i ślizg mapy
  (`wxGlideU`). Kłęby dostają BIEŻĄCY czas pogody, mapa pokrycia jest z chwili `bakedTime` i ślizga się z wiatrem pasa
  do następnego przeliczenia — kłęby z czasem mapy skakałyby przy każdej zamianie, a pokrycie bez ślizgu pulsuje
  względem kłębów.
- Mapa pogody (`PlanetGenWeather`): przeliczenie w pasach celu z JEDNĄ zamrożoną chwilą (`snapshot`) do drugiego
  celu, zamiana po ostatnim pasie; nowe przeliczenie dopiero po przesunięciu o `texelStep` teksela. Wycinek chmur pod
  kamerą tak samo zamraża chwilę na cały wypiek okna (`PlanetGenPatches.weather`, `refresh()`).
- Cyklon: oś przenosi CPU (`cycloneAt` — te same rekordy z ziarna co mapa nieruchoma, ta sama kolejność losowań),
  obrót własny to sztywny obrót szumu w tarczy z przenikaniem przy brzegu; kąt dodany do skrętu spirali nawijałby
  ramiona bez końca.
- Zmiana `texture` mapy pogody = przepięcie trzech odbiorców (`bindWeather` w `planetGenNear.js`): chmury płaskie
  (`cloudTexture`), bryła (`cloudTexture`, `uCvWx`), powierzchnia (`cloudShadowTexture`, `uGnCloudVol2 / 3`).

## Płynne zbliżenie: głębokie poziomy okna pod kamerą (etap 1; opis, liczby, błędy po drodze: `docs/OPIS-generator-planet.md` § 10.18)

- Cel użytkownika: planeta sama wyostrza się do skali mapy terenu (kadr ~30 km) w każdym miejscu, bez panelu.
  Droga: te same funkcje pola i barw, tylko z drobniejszymi warstwami — spójność z poziomami dalszymi wynika
  z budowy. Mapa terenu na CPU (`planetGenTerrainMap.js`) nie jest poziomem zbliżenia planety: jej rzeka i pola
  mają własny układ.
- RZEKA (`riverNet`): sąsiedztwo 7 × 7 komórek (łuk należy do DAWCY, a leży wokół odbiorcy — jego dalszy koniec
  bywa ponad 2 komórki od niej); brzeg miękki z daleka, ostry z bliska, zawsze w 0,7 szerokości (`soft`);
  wychylenie zakola × obwiednia sin²(πt) (w węzłach łuku znika wychylenie i jego pochodna — bez załamań),
  ≤ 0,45 najmniejszego promienia łuku Béziera (większe: wstęga przecina samą siebie — „namioty” i proste cięcie
  wzdłuż osi łuku) i gasnące z kątem zakrętu; `RIVER_MEANDER` = 0,5 (zbocze zakola do ~57°; 0,7 = zęby piły);
  szerokość i muł interpolowane wzdłuż odcinka GŁÓWNEGO dawcy do wartości odbiorcy (`lfT` — bez schodka na
  łączeniu; dopływ zostaje przy swojej szerokości); muł ważony pokryciem (czysty dopływ nie maluje ciemnej wody
  na mętnej rzece).
- Odległość od koryta z przybliżenia |poprzek − m| / √(1 + m′²) jest dobra tylko PRZY korycie: poprawka stromości
  gaśnie poza ~2–6 szerokościami (`nearK`), inaczej strome zbocze zakola daje „odległość ~0” daleko od rzeki.
- POLA: pięć warstw (`fenLayer`: ~120, ~33, ~9, ~2,5, ~0,7 km; dwie drobne rzadsze), pas zarośli wokół pól
  (ten sam szum z niższym progiem), wyspy drzew z komórek w dwóch skalach (`isle`: promień z haszu, obrys
  łamany szumem — równe kółka wyglądają jak dziurkacz). Wszystko, czego cel nie rozdziela, wchodzi średnią.
- KORONY W RZEŹBIE: alfa mapy dnia na LĄDZIE = wysokość pokrycia (`EARTH_CANOPY_KM` = 0,12 km na jednostkę; na
  morzu alfa to dalej lód morski). Graf rzeźby dodaje ją do wysokości (`uRel.w`, węzeł `day` — `_reliefU` podstawia
  mapę dnia tego samego celu), więc materiał liczy światło i cień także od lasu: skraj lasu rzuca cień na
  torfowisko, korony mają fakturę (komórki ~210, ~107, ~53 m). Planeta z plików: wysokość w pliku ma już korony
  (`_reliefU(…, false)`). Drobny detal w dziedzinie surowej (`C.dir`, bez przesunięcia ziarna) — float32.
- STRUMIENIE REGIONU (etap 2, `planetGenRegion.js`, opis § 10.19): gdy okno zejdzie dość głęboko, żeby zmieścić
  się w regionie (siatka 1024 × 1024 komórek ~0,5 km w układzie ściany okna, początek na stałej kracie co 64
  komórki), `PlanetGenRegionStreams.update()` zleca: pole planety w oknie regionu → odczyt CPU
  (`baker.readRegionField`) → UJŚCIA (`regionSinkHeights`: morze, woda słodka planety i pierścień brzegu regionu
  mają wysokość −1) → `computeDrainage` w workerze (`planetGenRegion.worker.js`) → tekstura → `base.region` →
  `patches.refresh()`. Graf pola rysuje ją drugim wywołaniem `riverNet` (uniformy `uDr2`, `uRg`, `uRg2`; skala =
  komórka regionu), z odkształceniem biegu gasnącym przy rzece planety i gaśnięciem przy brzegu siatki.
- Rzeki planety jako ujścia to warunek: bez nich spływ regionu rysuje drugą rzekę obok rzeki planety (dolina jest
  wycięta w wysokości). Brzeg regionu jako ujście — inaczej zlewnie przecięte krawędzią szukają drogi w środku.
- Wypiekacz podaje siatkę regionu tylko oknu w układzie TEJ SAMEJ ściany (`rg.axes !== win.frame` → gałąź
  wyłączona, uniformy skończone); liczenie nie startuje w trakcie wypieku okna (wspólny graf pola).
- Hasze węzłów siatki regionu biorą numer komórki na kracie planety (`hash: { ox, oy }` w `riverNet`) — przesunięty
  region daje tym samym komórkom te same węzły.
- NIE zrobione (kolejne etapy): zakola z symulacji wędrówki koryta i starorzecza, delta i wybrzeże z bliska
  (brzeg z szumu jest postrzępiony, piana obrysowuje każdy ząbek), pozostałe biomy; strumienie poza regionem
  (poziomy płytsze niż ~7) nie istnieją.

## Miasta na planecie (demo, niewpięte; opis, pomiary i błędy po drodze: `docs/OPIS-generator-planet.md` § 10.28)

- Cel: miasto na SAMEJ planecie w obu widokach, ostre na każdym zbliżeniu i to samo między poziomami. Miasto jest
  SCENĄ rozgrywki (plan użytkownika 2026-11-30): ostrzał z orbity niszczy armaty, działa i osłony chroniące punkty
  krytyczne i wojskowe → desant (kapsuły i statki z nieba) → RTS na powierzchni w stylu Empire at War, cel —
  przejęcie kapitolu, bez rozbudowy bazy. Cele ostrzału mają być jawnymi obiektami na CPU (jak miasta i burze).
- Ocena użytkownika: wygląd „do przyjęcia”, ale „zbyt mało futurystyczny — żadnych neonów, żadnego cyberpunk”;
  „różne style, zależne od frakcji”. STYL należy do miasta (rekord `style`, `CITY_STYLES`: `ziemski` — współczesny,
  `neon` — megamiasto: wieże w całym śródmieściu, arkologie o trzech tarasach, ciemne dachy; nocą oświetlone
  NORMALNIE (ciepłe latarnie i okna) z neonami jako akcentem — co dziesiąty szyld i obrysy tarasów arkologii
  w magencie / cyjanie (decyzja użytkownika: dzielnice w barwach neonu były „zbyt kolorowe”), `monument` — jedna siatka ulic, bulwary do placu centralnego, jasny kamień, zimne światło) i wynika
  z frakcji (`cityStyleFor`, tabela `CITY_STYLE_BY_FACTION`); domyślny `neon`. Styl zmienia tylko wygląd — miejsca,
  rozmiary i ziarna miast te same. Nowy styl = wpis w `CITY_STYLES` + flaga w `cityAt` + wiersz tabeli frakcji.
- MIEJSCA (`planetGenCities.js`, czysty JS): `planetCities(baked, { hero?, count? })` — jawne rekordy (kierunek,
  promień, strona morza `sea`, kąt siatki `rot`, ziarno) z danych spływu planety: ujścia rzek (przepływ ≥
  `CITY_MOUTH_FLOW` komórek) i wybrzeże, klimat bez mrozu, nisko, część koła ~30 km to morze; kilka na planetę
  (2 + 6 · `spec.night.cities`; planeta dzika — bez miast), odstęp ≥ `CITY_SEPARATION`, pierwsze = stolica
  (promień 18–22 km, pozostałe 5–12,5 km). Wartości miasta to HASZE (ziarno planety, „miasta”, komórka siatki) —
  osobny strumień, reszta planety bez zmian, miasto w danym miejscu takie samo niezależnie od wyboru pozostałych.
  `hero` — stolica przy wskazanym kierunku (najlepsze miejsce w `CITY_HERO_KM` = 150 km, ujście rzeki przed gołym
  wybrzeżem). `nearestCity`, `cityCandidates` — dla gry i narzędzi.
- Lista jest przy wyniku wypieku: `bakeSystem(…, { cities })` → `baked.cities` (po policzeniu spływu, przed mapami
  planety); zmiana po wypieku — `baker.setCities(baked, lista)` (piecze od nowa dzień, rzeźbę i maski planety;
  okna odświeża wołający; nie w trakcie wypieku okna — wspólny cel pola). Pliki planety: `meta.cities`.
- GRAF (`planetGenCity.tsl.js`): `cityAt(U, C, { h, wet, slope })` woła graf DNIA terrańskiej (barwy: grunt
  utwardzony, dachy, jezdnie, mosty, pola uprawne; ALFA = wysokość zabudowy razem z koronami — rzeźba i cień
  budynków z materiału) i wspólny graf MASEK (kanał B = światła nocy, kanał A = BARWA świateł 0…1 — paleta
  w materiale: sód → bursztyn → magenta → fiolet → cyjan → biel; materiał z bliska świeci nimi po nocnej stronie,
  siła `uGnCity.z`). Teksel nieoświetlony niesie barwę swojej dzielnicy (próbka dwuliniowa na brzegu światła nie
  zmienia odcienia). Graf POLA woła `cityBodyAt` — w zwartej zabudowie cieki regionu są skanalizowane.
  Rekordy miast: uniformy `uCt{k}` / `uCt{k}b` (`CITY_DEFS`, `cityUniforms`; puste = zera) we wszystkich trzech
  przejściach — wypiekacz dokłada je przez `_cityU(baked)`; nowe przejście czytające miasto też.
- Układ lokalny: kilometry w płaszczyźnie stycznej w środku miasta (wschód, północ) z różnicy kierunków; wzór
  zależy tylko od nich i ziarna miasta — ten sam w mapie planety i w oknie każdego poziomu. Bramki z teksela
  (`uGeo.y` [km]): linia węższa niż ~1,3 teksela ma 1,3 teksela i pokrycie (szerokość / teksel)^0,7 (`line`);
  siatka, kwartały, działki, pola — rysunek, gdy okres ≥ 4 teksele, ŚREDNIA (udział jezdni, średni dach, średnia
  wysokość, średnie światło), gdy ≤ 2. Każda skala świateł (aleje, ulice, okna) ma własną bramkę — z orbity widać
  sieć alej na łunie kwartałów, nie jednolitą plamę; okna to co czwarta działka jako jasny punkt (każda działka
  świecąca słabo dawała z bliska kremowy, prześwietlony kadr).
- Wzór: obrys = koło spłaszczone wzdłuż brzegu z płatami szumu (stały na każdym poziomie), płaty przedmieść do
  ~1,9 promienia; dzielnice = komórki ~3,6 km z własnym kątem siatki (granica dzielnic = aleja); aleje co
  0,76–1,08 km, ulice co 1/4 i 1/8; kwartał z haszu: park, plac, wieże (centrum), hale (dzielnica przemysłowa
  i NABRZEŻE — niski ląd przy morzu w środkowej części miasta), kontenery; drogi wylotowe (6 promieni do ~3–5,6
  promienia zabudowy) i obwodnica; pola uprawne do ~2,7 promienia (regiony ~3 km, pola 320–620 m w czterech
  barwach z palety roślinności planety, granica pól po miedzach, zagajniki).
- Rzeźba zabudowy: `CITY_RELIEF` = 0,06 prawdziwej wysokości dla domów, `CITY_RELIEF_TOWER` = 0,2 dla wież
  centrum. Materiał przesadza rzeźbę lądu (cień × 3,6, normalne × 5): przy pełnej wysokości (także × 0,3) co
  drugi teksel to krawędź domu odwrócona od słońca i całe miasto było ciemne i sine zamiast w barwie dachów.
- Maski terenu pod zabudowę luźne (woda słodka od pokrycia 0,15–0,5, stromizna 0,3–0,6): ślad małego cieku
  i ścianki jego dolinki wycinały w zabudowie wijące się szare pasy.
- Jasność świateł nocy trzymaj nisko (`uGnCity.z` = 1,25; płaszczyzny — tarasy arkologii — świecą pasami na
  krawędziach): suma świateł z bloomem bieliła nocne zbliżenie do pastelowej plamy, w której akcenty neonów ginęły.
- Wzory, które wyglądały źle (nie wracać): hale w dwóch jasnościach po równo = szachownica (jasne z lekkim
  rozrzutem, co ósma ciemna); zagajniki w polach gęsto i w jednej skali = „skóra lamparta”; światła liczone
  jedną średnią do poziomu działek = prześwietlona plama bez struktury; gęstość spadająca od 0,3 promienia =
  miasto wyglądało jak siatka ulic na łące.
- Testy czytające ŹRÓDŁO grafu (`tests/planetGenDrainage.test.mjs`) dopasowują dokładne linie — po zmianie zapisu
  w `earthField` / `earthColor` uruchom je i popraw wzorzec albo zapis.
- Demo: start na stolicy (`S.start` — dawne miejsce startowe → `planetCities(…, { hero })` → `setCities`), widok
  orbitalny z niskiej orbity ukośnie na miasto (`startOrbit`, `CITY_ORBIT`), przycisk „Miasto” (kolejne miasta),
  `?miasta=0` — bez miast, lista „miasta” i `?miasto=ziemski|neon|monument` — styl (przebudowa planety); najgłębszy
  poziom okna 11 (teksel ~4 m). Bliska płaszczyzna kamery orbitalnej zależy
  od wysokości (stała 0,02 R cięła grunt przy ukośnym spojrzeniu z 0,025 R — czarny klin). Kółko: widok orbitalny do
  `ORBIT_MIN` = 1,003 R ze zbliżaniem do punktu w środku kadru (`orbitZoom` — zachowuje punkt i kąt spojrzenia), widok
  z góry do `TOP_ZOOM_MAX` = 120 px / j.; granica kółka nie może być ciaśniejsza niż kadr startowy (dawne 1,06 R i 3 px / j.
  — pierwszy ruch kółka oddalał i blokował zbliżenie: zgłoszenie użytkownika).
- OBLĘŻENIE (`planetGenSiege.js`, czysty JS; opis § 10.29): stan na CPU przy wyniku wypieku — `baked.siege =
  createSiege(cities, rKm)` = { targets, hits, rev }. CELE z ziarna miasta (`cityTargets`): stolica — kapitol,
  2 generatory osłon, 2 bazy, 4 baterie (układ sztywny, odbity / obrócony z haszu; kapitol i jedna baza z baterią
  pod osłonami, reszta odsłonięta), inne miasta — generator i bateria, razem ≤ `TARGET_MAX` = 16. `siegeHit(siege,
  dir)`: pod stojącą osłoną trafienie POCHŁONIĘTE (bez krateru; sam emiter odsłonięty), inaczej krater + szkody
  w zasięgu; kapitol nie pada (cel desantu). `siegeStatus` → `landingOpen` (żadna bateria ani generator nie stoi),
  `nextTarget` (kolejność ostrzału). Pamiętane `HIT_MAX` = 24 ostatnie trafienia.
- Obraz oblężenia: uniformy `uTg{j}` / `uTg{j}b` / `uHit{j}` / `uHitB` są w `CITY_DEFS` (pole, dzień, maski);
  wypiekacz bierze je z `baked.siege` (`_cityU`, klucz `siege.rev`). `cityAt` rysuje budowlę celu (plac, wieża
  z lufą / kopuła / lądowiska / gmach na planie krzyża; zniszczona — rumowisko bez świateł) i pierścień granicy
  osłony; `hitsAt` daje krater w POLU (misa − 0,14 promienia, wał; dno nie niżej niż 1,5 m nad morze — materiał
  rysuje morze poniżej zera), gruz, wypaloną ziemię i szkliste wnętrze w barwach, a w maskach gasi światła (do 6,5
  promienia) i dokłada żar pożarów. Cele w km LOKALNYCH miasta (float32 nie rozdzieli kilkuset metrów iloczynem
  skalarnym kierunków), trafienia jako kierunki z odległością z RÓŻNICY kierunków; pętla trafień tylko w stożku
  `uHitB`. Po trafieniu `patches.refresh()` — odświeża okno główne i zapas (`_refreshWide`), ~0,1 s.
- Demo: przycisk „Ogień” (następny cel wybranego miasta), `F` — strzał pod kursor, linia stanu obrony i desantu;
  narzędzie `node scripts/webgpu/planeta-ostrzal.mjs` (zrzuty przed / po, dzień i noc).
- NIE zrobione: pocisk, błysk i fala trafienia, rozbłysk osłony przy pochłonięciu (trafienie pojawia się od razu),
  dym; odpowiedź baterii ogniem; desant i RTS; znaczniki celów (z orbity budowle są małe); mapy planety nie znają
  trafień (dalsze planety); trafień ponad 24 — najstarsze znikają (docelowo trwała mapa zniszczeń); zapis stanu;
  styl monumentalny jest
  szkicem (bez gmachów o własnym kształcie); style dla pozostałych frakcji (stocznie, pas, piraci); ruch
  na ulicach (światła stoją); pirsy i falochrony (port to pas hal i kontenerów na brzegu — pole nie
  zna odległości od morza); nabrzeża rzek, mosty tylko w ciągu alej; styl dla innych biomów i rodzajów planet
  (pustynia, lód), mniejsze miasteczka i wsie; mapa nocy planety (`night`) nie zna miast z listy — dalsze planety
  (`'genSolid'`) ich nie świecą, a plamy świateł z mapy nocy nie mają w dzień zabudowy; lotnisko, kosmoport;
  planety z plików trzeba wypalić od nowa; współrzędne lokalne z float32 (~0,5 m) — dokładniejsze z kątów okna.

## Mapa terenu — trzeci poziom (prototyp; opis, wzorzec i różnice: `docs/OPIS-generator-planet.md` § 10.13–10.15)

- CEL użytkownika: ostrzał miast z orbity i desant (minigra RTS o miasta) — wokół miasta ma być krajobraz jak na
  zdjęciu satelitarnym, a biom miejsca wyznacza resztę. Planeta i zbliżenie tego nie pokażą (komórka sieci rzecznej
  planety ~17 km, zdjęcie wzorca ~30 km): krajobraz w skali miejsca robi MAPA TERENU, nie dalsze strojenie planety.
- `planetGenTerrainMap.js` (czysty JS — przeglądarka, worker, Node): `generateTerrainMap({ seed, size, extentKm,
  biome, river, veg, riverWidthM })` → warstwy: `albedo` (RGBA8 sRGB, wiersz 0 = północ), `height` [m], `cover`
  (`TERRAIN_COVER`: woda, piasek, łąka, zarośla, las, torfowisko — także pod rozgrywkę), `river` (oś [m]), `sea`.
  Biomy: `TERRAIN_MAP_BIOMES` (dziś `tajga`). Opcje ze złącza z planetą: `flowAngle` (kierunek spływu rzeki; układ
  mapy: x — wschód, y — południe), `vegTint` (mnożniki barw całej palety roślinności).
  Opcja `normalneTerenu: true` dla budowy miasta oddaje albedo bez wypalonego światłocienia i dodatkowe
  `normalXY` (RG8, 128 + 127 × składowa, +Y na północ). Zachowuje układ wierszy rastra, wysokości i pokrycie.
- ZŁĄCZE Z PLANETĄ (`planetGenPlace.js`, czysty JS): `describePlace(baked, kierunek)` czyta dane miejsca, które
  wypiek zostawił na CPU (`baked.drainage`: drzewo rzek, odległość od morza, `heightM` Int16 [m], `temp` / `moist`
  Uint8 — kodowanie `PLACE_T` / `PLACE_M`, ten sam klimat co barwy planety), i zwraca gotowe opcje
  `generateTerrainMap` (`map`): styl i szerokość rzeki z przepływu, kierunek spływu z pierwszych kroków w dół rzeki
  (przy delcie morze leży po właściwej stronie), roślinność, bok mapy, ziarno = (ziarno planety, komórka) — to samo
  miejsce daje tę samą mapę. Punkt w morzu przy brzegu przeskakuje na ląd, punkt obok rzeki — na największą rzekę
  okolicy (`searchKm`); otwarte morze → `{ ok: false, reason: 'morze' }`.
- Mapa terenu NIE odtwarza planety teksel w teksel: bierze z niej, CO jest w miejscu (rzeka tej wielkości płynąca
  w tę stronę, morze w tym kierunku, taki klimat), i buduje krajobraz w swojej skali. Kształt brzegu morza i bieg
  zakoli na mapie nie są kształtem z planety.
- Barwy mapy przy planecie: układ palety z klimatu miejsca (`tajga` / `tropik`; planeta o rdzawej roślinności —
  `czerwona`), odcień w połowie ku barwie lasu PLANETY (`vegTint`, siła `PLACE_TINT`). Wybór innej palety mapy
  z nazwy palety planety dawał mapę w innej barwie niż planeta widziana z orbity — nie wracać.
- Biom miejsca (`biome`: las, step, pustynia, tundra, góry, lód i śnieg) z progów klimatu planety; `supported`
  mówi, czy biom ma przepis mapy (dziś tylko las — reszta dostaje mapę lasu z dopiskiem w demie). Nowy biom =
  przepis w `generateTerrainMap` + wpis w `describePlace`.
- Tajga: linie cieków z wygładzonego rastra pokrycia (`streamCov`), brzeg torfowisk z szumem i zielonym pasem
  zarośli, faktura lasu z szumu WYSOKOŚCI koron (cieniowanie robi resztę) — szum dokładany wprost do barwy lasu
  daje płaską „kaszę”.
- STYLE RZEK (`TERRAIN_RIVERS`, wzorce — zdjęcia od użytkownika, § 10.14 opisu): `meandry` (symulacja), `wielka`
  (szerokie koryto z wyspami i bocznymi ramionami, muł), `roztoki` (żwirowe łożysko z plecionką koryt), `delta`
  (morze, ramiona delty z lejkami pływowymi, potoki pływowe, smugi osadu). Bok mapy dobieraj do stylu: wielka rzeka
  i delta ~40 km, roztoki ~12–16 km. ROŚLINNOŚĆ (`TERRAIN_VEGETATION`): `tajga`, `tropik`, `czerwona`, `purpura`,
  `zlota` — decyzja użytkownika: barwy roślin mogą być śmiałe („drzewa są nie tylko zielone”).
- Współrzędne „wzdłuż / w poprzek” rzeki (wyspy, plecionka, boczne ramiona, pas doliny) liczone od NAJBLIŻSZEGO
  węzła osi skaczą między węzłami o ~odległość × kąt załamania: oś gęsto (węzły co ⅛ szerokości koryta przy wzorach
  daleko od osi), inaczej kształty są pocięte prostymi krawędziami. Brzeg wody z kół wokół węzłów — także z punktów
  pośrednich (koła co pół szerokości dają brzeg jak sznur korali).
- Wielka rzeka z symulacji meandrów wychodzi wężem o równych pętlach — jej koryto to oś doliny z kołysaniem, a wyspy
  i ramiona są wzorem. Źródła smug osadu w morzu tylko w ujściach ramion delty; potoki pływowe tylko z większych
  cieków blisko morza, z położeniem uśrednionym wzdłuż cieku.
- Rzeka to SYMULACJA wędrówki koryta (`simulateMeanders`), nie wzór: zakola, odcięcia i starorzecza wynikają z modelu,
  a łachy, łuki dawnych koryt, zasięg doliny i sukcesja roślin — z rastra „kiedy ostatnio płynęła tu rzeka”.
  Zaburzenie startowe osi rzędu szerokości koryta i na całej długości (mniejsze zostawia górny odcinek prosty).
- Cieki: `computeDrainage` w trybie mapy lokalnej (`wrapX: false`, `rowWeight: false`, `keep: true`). Rastry
  pochodne ze spływu (wysokość nad ciekiem, wielkość cieku) WYGŁADZAĆ przed użyciem w progach — surowe skaczą na
  granicach zlewni (schodkowe brzegi torfowisk i łęgów).
- Wygląd oceniać OBOK zdjęcia wzorca w tej samej skali i z kwantyzacją palety (liczby w opisie), nie na oko.
- Wzory regularne zdradzają generator także tu: równe kółka wysp drzew, kreska przy każdym strumyku, pasmo o stałej
  szerokości — losować obecność, kształt i szerokość.
- Narzędzia: demo `dema/mapa-terenu.html` (listy rzeki i roślinności, `?rzeka=`, `?ros=`), PNG
  `node scripts/mapa-terenu-png.mjs --rzeka delta --ros tropik --km 40 --roz 2048 --ziarno 4 --out …`, testy
  `tests/planetGenTerrainMap.test.mjs`. Złącze: demo planety `dema/planeta-zblizenie.html?styl=terran` — dwuklik
  na lądzie otwiera mapę terenu miejsca (worker, `?teren=2048` — większa mapa; `window.__zbl.openPlace(kierunek)`,
  `pickDir(x, y)`, `closePlace()`, stan w `terrain`), testy `node --test tests/planetGenPlace.test.mjs`.

## Narzędzia

- Planeta z bliska: demo `dema/planeta-zblizenie.html` (`?styl=popiol|lawa|siarka|terran`, `?wycinek=2048|4096`,
  `?wycinki=0`, `?erupcja=0`, `?gpu=1`, `?widok=orbita|gora`, `?bryla=0` (chmury płaskie w obu widokach), `?chmury=0…1`, `window.__zbl`: `setView`,
  `goVent`, `setViewMode`, `orbitAt`, `advance(s)`, `measureGpu(n, pre)`, `snapshot()`), zrzuty
  `node scripts/webgpu/planeta-zblizenie-demo.mjs --styl terran --kadry planeta,daleko,wulkan,blisko,bez-wycinka`
  (demo: `?ultra=1|0`, `?mapa=2048|4096|8192`, `?rzeki=1024|2048|4096`, `?wycinek=2048|4096|6144|8192`,
  `?plik=<nazwa>` — planeta z plików map, `?poziom=1…11` — najgłębszy poziom okna, `?strumienie=0`,
  `?ros=zielona|czerwona|purpurowa|zlota|morska|oliwkowa` — roślinność (także lista w panelu),
  `?wilg=0…1,1` i `?temp=−0,3…0,3` — klimat planety (mało wilgoci — pustynie),
  `?region=512|1024|1536|2048` — strumienie regionu;
  orbitalne: `orbita,orbita-plaska,orbita-blisko,orbita-daleko,orbita-noc,orbita-zorza` albo
  `orbita-nazwa:dAz,dEl,odległość,px,py[,1]`; `--pogoda "0,1,2,13"` — ten sam kadr po kolejnych sekundach pogody,
  `--bez-raf 1` — start bez klatek rAF), demo: `?pogoda=0…12|off`, `?czas=`, `?mapaPogody=2048`; testy
  `node --test tests/planetGenNear.test.mjs`.
- Ostrość i okna: `node scripts/webgpu/planeta-seria.mjs` (seria zrzutów jednego miejsca: poziom okna, teksel
  w pikselach ekranu — ≤ ~1 = ostro, czas GPU; `--cel`, `--widok orbita|gora`, `--odl`, `--zoomy`, `--q`, `--chmury 0`),
  `planeta-ostrosc-ruch.mjs` (teksel i pokrycie kadru oknami przy zbliżaniu, oddalaniu, przesuwaniu),
  `planeta-okno-pasek.mjs` (okno przesunięte paskami = pieczone od zera, odczyt GPU), `planeta-okno-duch.mjs` (obraz po
  ruchu kamery z rysowaniem każdej klatki = obraz z okien od zera). Wada przy brzegu albo w barwach → najpierw zrzut
  z okien od zera: wada przepisu wygląda tak samo bez ruchu kamery (tak było z „podtopionym” lądem — § 10.26).
- Oblężenie: testy `node --test tests/planetGenSiege.test.mjs`.
- Miasta: `node scripts/webgpu/planeta-miasta.mjs [--q "ultra=1"]` (lista miast prawdziwego wypieku: miejsce, promień,
  rodzaj, odległość bohatera od miejsca startowego); seria bez `--cel` staje na stolicy; `--wypiek 1` (z `--gpu 1`) —
  czas GPU wypieku całego okna po przejściach (`__zbl.measureBake`); noc: `--slonce -30`; testy
  `node --test tests/planetGenCities.test.mjs`.
- Użytkownik ocenia SERIĄ zbliżeń jednego miejsca przy 5120 × 1440 i ogląda demo na żywo w trakcie pracy — zapis
  pliku przeładowuje jego kartę z demem (planeta piecze się u niego od nowa, także w trakcie przebiegu narzędzia).
- Edycja plików: `sed -i` w Git Bash zamienia końce linii CRLF na LF w całym pliku — poprawki skryptem, który
  zachowuje końce linii, albo narzędziem edycji.
