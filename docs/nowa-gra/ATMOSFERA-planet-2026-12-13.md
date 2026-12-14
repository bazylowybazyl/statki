# Atmosfera planet w nowej grze jak w demach (2026-12-13)

Zlecenie sesji prowadzącej po słowach użytkownika: „efekt halo był robiony na starą 2D grę — tło atmosfery planety jest
znacznie lepsze w `dema/planeta-seamless.html` oraz `dema/planeta-zblizenie.html`”. Gałąź `claude/nowa-gra-atmosfera-62477d`.
Stan i zasady: reguła `planety`, § „ATMOSFERA W TRYBIE JEDNEGO ŚWIATA”. Tu: rozpoznanie, wybór, pomiary, ocena obrazu.

## 1. Rozpoznanie

| | demo `planeta-seamless` | demo `planeta-zblizenie` | gra przed zmianą (`/gra.html`) |
|---|---|---|---|
| gdzie | tylko pliki dema: `dema/planeta-seamless/planeta.js` (`atmosfera` l. 115, `tlo` l. 194, w gruncie `brzask` / `limb` l. 182–183, mgła l. 186) | `src/3d/planetGen/planetGenShell.tsl.js` (`shellRay` l. 53, `planetLit` l. 71, `buildAtmosphere` l. 111, `atmosphereUniforms` l. 176), składanie `planetGenNear.js` (powłoka l. 221, `HAZE_WITH_SHELL` 0,6 l. 248) | `planet3d.assets.js`: dysk limbu `createRingAtmosphere` (l. 316, graf `buildRingAtmosphereGraph` w `planet3d.assets.tsl.js` l. 609) dla Ziemi, Marsa, Jowisza; powłoka halo (`buildAtmosphereGraph` l. 567) dla reszty; `core3d.js`: pre-pass halo `_renderPlanetHaloPrepass` (l. 2872) + quad `planetHaloPass` (l. 1154) |
| model | kamera STOI przy gruncie (wysokość ~2 m – 12 000 km nad planetą 21); niebo analityczne (zenit → horyzont, zachód z wysokości słońca); niebieski brzeg planety z orbity to tło PEŁNOEKRANOWE z odległości promienia od środka (`exp(−(minR − R) / 46 500 m)`), bez głębi sceny | powłoka-KULA 1,07 R nad planetą; rozpraszanie pojedyncze po promieniu widzenia: gęstość e^(−h / Hs), Hs = 0,012 R, 10 próbek, droga słońca z funkcji Chapmana z gałęzią za terminatorem, cień planety; addytywnie; ortho i perspektywa jednym grafem | dysk w płaszczyźnie środka planety (cięciwa przez powłokę R + H) twarzą do kamery; halo — obraz w ekranie z własną maską głębi planet; w wolnej kamerze dysk nie działa (zrzuty „przed”: brak atmosfery) |
| terminator, noc | pora dnia przyciemnia całe niebo; noc bez limbu | czerwień zmierzchu i błękit krawędzi z jednego wzoru; noc ciemna, cień planety w powietrzu | z grafu powierzchni (`SUNSET`) — pas zachodu na gruncie; limb dysku gaśnie po nocnej stronie |
| głębia | brak (tło i grunt jednym materiałem) | test głębi, bez zapisu | dysk — z głębią passa ring-planet; halo — maska z pre-passa |

Różnica dem: seamless to widok Z PLANETY (niebo i brzeg liczone w ekranie dla kamery nad gruntem), zbliżenie — widok
planety Z KOSMOSU jako bryły. Z orbity oba dają cienki niebieski brzeg gasnący w czerń; zbliżenie dodaje terminator
i mgiełkę nad tarczą z tego samego wzoru.

Zrzuty odniesienia: `.tmp/atmosfera/demo-zblizenie/` (`planeta`, `orbita`, `orbita-daleko`, `orbita-noc`, `orbita-blisko`;
`node scripts/webgpu/planeta-zblizenie-demo.mjs --styl terran --ziarno 21 --erupcja 0 --kadry …`),
`.tmp/atmosfera/demo-seamless/` (`orbita`, `orbita-blisko`, `region`, `orbita-pora1–3`; skrypt `.tmp/atmosfera/seamless.mjs`).
Demo seamless ze stanu gałęzi = `main`: niezacommitowane zmiany żywej sesji w folderze głównym dotyczą `chmury.js`,
`lot.js`, `styl.css` i strony — `planeta.js` (atmosfera) jest taki sam.

## 2. Wybór: powłoka z rozpraszaniem z dema `planeta-zblizenie`

Atmosfera seamless to obraz w ekranie liczony dla kamery stojącej przy gruncie — nie ma głębi sceny i nie zna kul
oglądanych z boku; przeniesiona do gry byłaby kolejnym „halo w ekranie”, które użytkownik odrzucił. Powłoka dema
zbliżenia jest prawdziwą bryłą: kulą w scenie z testem głębi, liczoną po promieniu kamery (rzut równoległy i perspektywa),
z kierunkiem słońca — daje to samo z orbity (cienki błękit krawędzi gasnący w czerń), a dokłada terminator, mgiełkę
nad tarczą i poprawne przesłanianie przez okręty i ring. Rozpraszanie (`atmosphereScatter`) jest w `src/3d/planetGen/`
— gra je importuje (wydzielone z `buildAtmosphere` bez zmiany WGSL dema: porównanie bajt w bajt, ortho i perspektywa).
W grze dopisany jest tylko promień: kierunek ŚCIĘCIA kamery 40° z macierzy rzutu, start w punkcie powłoki (float32
przy kamerze daleko), kamera wewnątrz powłoki (siatka od środka).

## 3. Wpięcie (stan — reguła `planety`)

`src/3d/atmosferaPlanet.js` + `.tsl.js`, dane `src/data/atmosferyPlanet.js`. Za flagą `Core3D.jedenSwiat`: powłoka na
warstwie 0 (pass gry, po nieprzezroczystych, wspólna głębia), dawna poświata wyłączona (dysk, powłoki halo, pre-pass,
quad). Grubość atmosfery w rozgrywce (`cialaNiebieskie.js`): z tabeli `1250 / 700 / 2400 j.` (wysokość dysku starej
gry) na powłokę obrazu `0,07 R` — Ziemia 2646 j., Mars 1800, Jowisz 3360 (liczby dema; przy 1250 j. powietrze na
brzegu ma jeszcze e^(−2,75) ≈ 6% gęstości przy gruncie — brzeg powłoki byłby widoczną krawędzią).

## 3a. Jedna kamera 3D (zmiana założenia w trakcie pracy)

Decyzja użytkownika 2026-12-13 (plan § 1 i § 4, wiadomość sesji prowadzącej): gra ma JEDNĄ kamerę — perspektywę Core3D
(`free3d`), w pozie zablokowanej jak rzut izometryczny (z południa, 40°) i wolnej; kamera ortho pochylona znika. Atmosfera
działa w perspektywie (ta sama ścieżka w obu pozach); zrzuty i pomiary niżej z kamery 3D (scena `atmosfera`: poza `izo` =
wolna, azymut 0, 40° od pionu, i `bok` = azymut 90°, 75° od pionu). Zrobione wcześniej pod kamerę ortho i zostawione bez
rozwijania: gałąź promienia równoległego i wpis rozgrzewki `…: kamera 40°`. 2026-12-14, po scaleniu jednej kamery z `main`
(`27264542`): obie USUNIĘTE — powłoka liczy promień tylko z perspektywy (`uShCam.w`: 0 z zewnątrz, 1 od środka), jeden wpis
rozgrzewki. Przy tej okazji poprawka bliskiej płaszczyzny: kamera gry ma near = 10% odległości oka od celu
(`zakresPerspektywy`), więc kamera tuż za powłoką (np. 300 j. przy near 600) przecinała jej przód — powłoka przechodzi na
siatkę od środka już przy odległości < 2 × near (`ZAPAS_NEAR`), a graf powierzchni dostaje wtedy pełną barwę mgiełki (tył
powłoki leży za kulą). Pomiary i zrzuty kamery 40° w punkcie 4–5 są z okresu dwóch kamer; aktualne: `pary3d/7-jedna-kamera.png`
(poza zablokowana i z boku), przebieg `.tmp/atmosfera/gra-1kam/` (kod 0, 0 pipeline'ów w klatce; GPU 1600 × 900 z powłoką /
bez: Ziemia pół ekranu 1,034 / 1,027, cały ekran 0,818 / 0,780, limb 0,717 / 0,693, bez planety 0,469 / 0,468 ms).

## 4. Pomiary GPU (`Core3D.gpuFrameMs`, 5120 × 1440, RTX, headless; maszyna obciążona innymi sesjami)

Klatka całej gry, przebiegi na zmianę (`gra-zrzuty.mjs --sceny atmosfera --rozm 5120x1440`; przed = drzewo `bcb9b5c2`):

| kadr | przed 1 | po 1 | przed 2 | po 2 |
|---|---|---|---|---|
| Ziemia na pół ekranu, 40° | 2,77 | 3,72 | 3,79 | 2,81 |
| Ziemia na pół ekranu, wolna | 2,19 | 3,77 | 3,04 | 1,85 |
| Ziemia na cały ekran, 40° | 1,58 | 1,66 | 1,76 | 1,68 |
| bez planety, 40° | 1,18 | 1,50 | 1,76 | 1,18 |

Szum między przebiegami (kadr bez planety 1,18–1,76 ms) jest większy niż koszt atmosfery. Dokładniej: A/B na tej
samej stronie i tym samym kadrze, 5 rund na zmianę, mediana (`.tmp/atmosfera/ab.mjs`):

| kadr | po: powłoka wł. / wył. | przed: dysk limbu wł. / wył. |
|---|---|---|
| Ziemia ~pół ekranu (zoom 0,0095) | 3,82 / 3,74 (+0,08) | 2,79 / 3,64 (szum) |
| Ziemia na cały ekran (zoom 0,038) | 2,42 / 2,12 (+0,3) | 3,19 / 2,73 (+0,46) |
| limb dnia z bliska (zoom 0,1) | 1,66 / 1,61 (+0,05) | 2,33 / 1,18 (szum: próbki 1,2 ↔ 2,6) |
| bez planety | 1,19 / 1,19 (0) | 1,19 / 1,19 (0) |

Kamera 3D (poza izometryczna, scena `atmosfera`, z powłoką / bez, 3 rundy na zmianę, mediana) — 5120 × 1440:
Ziemia ~pół ekranu 3,34 / 3,72, Ziemia na cały ekran 3,45 / 3,43, limb dnia z bliska 3,31 / 2,58, bez planety 0,96 / 0,96;
1600 × 900: 0,99 / 0,98, 0,81 / 1,41, 1,03 / 1,29, 0,85 / 0,88. Różnice w obie strony — w szumie.

Wniosek: powłoka kosztuje do ~0,3 ms przy Ziemi na całym ekranie 5120 × 1440 (10 próbek marszu na piksel tarczy
z atmosferą), ~0,1 ms przy pół ekranu, 0 bez planety — tyle co dawny dysk, w granicach szumu tej maszyny. CPU: jeden
hak passa (macierz odwrotna na widoczną planetę), budowa grafu ~50 ms raz (rozgrzewka). Pipeline'y synchroniczne po
starcie: 0 (wszystkie kadry, obie kamery, kamera w powłoce).

## 5. Ocena obrazu obok dem (`.tmp/atmosfera/pary/*.png`)

Pary KAMERY 3D (aktualne): `.tmp/atmosfera/pary3d/` — `1-ziemia-z-daleka`, `2-limb-dzien`, `3-terminator`,
`4-okret-tarcza-limb` (demo zbliżenia, demo seamless, gra przed w wolnej kamerze 40°, gra po w pozie izometrycznej i z
boku, kamera w atmosferze). Pary z okresu dwóch kamer: `.tmp/atmosfera/pary/` — te same nazwy (gra przed / po w 40°
i w wolnej), `5-planety` (Mars, Jowisz, Saturn, Wenus, Uran, Neptun — powłoka wł. / wył.),
`6-zoom-limb` (seria zoomu 0,02–0,6 przy limbie).

- Barwa i grubość limbu: ten sam model i te same liczby co demo zbliżenia dla Ziemi — błękit przy krawędzi, miękko
  gasnący w czerń, ~0,07 R. W wolnej kamerze z boku (para 2, 4) wygląda jak orbita dema. Demo seamless ma brzeg
  cieńszy i bardziej nasycony (to obraz w ekranie z 46,5 km skali przy R ≈ 6000 km) — tego nie odtwarzamy.
- Dzień / noc: czerwień zmierzchu w powietrzu przy terminatorze, noc bez poświaty (cień planety w powłoce). W kamerze
  40° przy limbie na terminatorze cięciwy są długie i ukośne — wychodzą wyraźne pasy: błękit, ciemny cień planety,
  pomarańcz (para 3, „gra PO 40° limb”) — bardziej „tęczowo” niż w demie.
- Gaśnięcie w czerń: wykładnicze, bez krawędzi powłoki; bez migotania w serii zoomu, wielokrotny Alt nie zmienia obrazu
  (różnice tylko w liczniku kl/s HUD-u i dobie Ziemi).
- Tarcza dnia w kamerze 40° dostaje wyraźną błękitnobiałą mgiełkę (patrzymy ukośnie, blisko limbu) — beżowa „zajechana”
  Ziemia gry blednie mocniej niż ciemnoniebieska planeta dema.
- Olbrzymy: powłoka nie dokłada pasów (pasy są w mapie / żywej atmosferze powierzchni) — daje tylko beżową (Jowisz,
  Saturn) albo błękitną (Uran, Neptun) krawędź; przy rzadkich atmosferach (Mars, olbrzymy) efekt jest słaby — liczby
  gęstości do strojenia w `ATMOSFERY_PLANET`.

## 5a. Dema bez flagi — przed / po

- `dema/warp-ped.html` (`warp-ped-demo.mjs --fazy lot,przelot,po`, przelot obok Marsa): różnice 0,03–0,05% pikseli > 8
  — szum, obraz bez zmian.
- `dema/warp-kilwater-gemini.html` (`warp-kilwater-gra.mjs --tylko demo`): demo NIE jest powtarzalne między przebiegami
  (dwa przebiegi tego samego kodu po zmianie różnią się o 22–41% pikseli — inny kierunek i miejsce skoku; świeży profil
  Chrome = nowe ziarno świata), więc porównanie pikseli przed / po (52–78%) nic nie mówi. Zmiany obrazu są za flagą
  `Core3D.jedenSwiat`, którą ustawia tylko `src/gra/start.js` (grep: żadne demo jej nie ustawia); poza flagą jedyna
  zmiana kodu to `planetGenShell.tsl.js` (WGSL dema zbliżenia bajt w bajt ten sam).
- Tło menu: nowa gra nie ma menu (`index.html` to strona z odnośnikami), dawne tło menu ma własne materiały
  (`createMenuAtmosphereMaterial`) — bez zmian.

## 6. Wady (gorzej niż w demach) i dlaczego

1. Okręt WEWNĄTRZ powłoki (np. 2500 j. nad Ziemią przy limbie) dostaje mgiełkę z całej cięciwy, także zza siebie
   (`6-zoom-limb`, kadry 5–7). Zostaje w „Znanych długach” (reguła `gra-3d`). Bez nowego passa się nie da: powłoka musiałaby
   znać głębię sceny w passie gry, a cel sceny ma MSAA 4 próbki. `viewportDepthTexture` three r183
   (`WebGPUBackend.copyFramebufferToTexture`) kopiuje głębię celu `copyTextureToTexture` do tekstury 1 próbki — przy
   4 próbkach to błąd walidacji WebGPU — i w środku passa go kończy i otwiera od nowa (z „load” wszystkich załączników).
   Drogi i koszt (5120 × 1440, 7,4 mln px):
   - (a) rozwiązanie głębi MSAA quadem / compute czytającym głębię wielopróbkową do R32F po passie gry, potem powłoka:
     przerwanie passa = zapis i ponowne wczytanie koloru MSAA HalfFloat (~4 × 8 B × 7,4 mln ≈ 240 MB w obie strony) i
     głębi (~120 MB) — rząd 0,3–0,6 ms GPU na klatkę z planetą w kadrze, plus jeden render (~40 µs CPU);
   - (b) osobny pass samej głębi okrętów bez MSAA (warstwa 0, materiał zastępczy) przed powłoką: + rysunki okrętów drugi
     raz (~15–25 µs CPU na rysunek) i ~0,1–0,3 ms GPU — tylko przy planecie w kadrze;
   - (c) „perspektywa powietrzna” w materiałach okrętów i ringu (fragment sam liczy przepuszczalność i rozpraszanie od
     kamery do siebie, ~10 próbek tylko na pikselach okrętów przy planecie), a powłoka rysowana PRZED okrętami (pass
     planet): bez nowego passa, daje też przyciemnienie tego, co za powietrzem (wada 2) — ale wchodzi w materiały okrętów
     (krok 3) i ringu. Rekomendacja: (c) przy przebudowie materiału okrętów na „graf raz na rodzaj” (dług kroku 3).
2. Atmosfera tylko dokłada światło — nie przyciemnia tego, co jest za nią (ekstynkcja okrętu / ringu za limbem).
3. Rzeczy rysowane po passie gry (tarcze, FG) mgiełki nie dostają.
4. Pasy przy terminatorze w kamerze 40° (pkt 5) — 10 próbek na długiej cięciwie i ostry cień planety w powietrzu.
5. Planety generatora (inne układy, `_attachGen`) w trybie jednego świata nie mają atmosfery (dawna powłoka halo bez
   pre-passa się nie rysuje). Poświaty księżyców i małych ciał też zniknęły (były tylko w pre-passie).

## 7. Propozycje (nie robione — powierzchnia bez zmian)

- Chmury: demo zbliżenia ma chmury jako BRYŁĘ (marsz promienia, kłęby, cień na gruncie, pogoda — `planetGenCloudVolume`)
  i chmury płaskie z erozją brzegów; gra ma płaską maskę z mapy Ziemi. Wpięcie bryły dla Ziemi = mapa chmur z mapy gry
  + koszt +0,5–1,3 ms (pomiar dema).
- Terminator powierzchni: demo liczy cień terenu i światło nieba na stokach (`skyFill`); gra ma pas zachodu `SUNSET`
  na płaskiej mapie — wygląda dobrze, ale bez rzeźby.
- Zorza (powłoka `createGenAuroraMaterial`, ten sam promień) — tani dodatek dla nocnej strony Ziemi.
- Mgiełka okrętu w powłoce — droga (c) z wady 1.
