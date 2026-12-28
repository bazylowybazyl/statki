---
paths:
  - "src/game/ringSzeroki/**"
  - "src/3d/ringSzeroki/**"
  - "src/gra/ringSzeroki/**"
  - "src/game/ringStocznia/wyspy21.js"
  - "src/game/ringStocznia/bryly21/lico21.js"
  - "src/okrety-szkielet/ring/gruntLadu.js"
  - "src/okrety-szkielet/naped/trasaRingu.js"
  - "tests/ringSzeroki*.test.mjs"
  - "scripts/webgpu/ring-do-ziemi.mjs"
  - "scripts/webgpu/ring-jazda.mjs"
  - "scripts/webgpu/ring-lot.mjs"
  - "scripts/webgpu/ring-kadry.mjs"
  - "scripts/webgpu/ring-arkusz.mjs"
---

# Terra Nova nad Ziemią

Duża Ziemia ma jeden ring o szerokości 150 km. `duzyUklad.js` przekazuje wspólne `ladRingu` (promień, kąt R01 i ziarno) orbicie, planecie i rdzeniowi lotu. Nad Planetą 21 nie ma tego pola. G0001 pozostaje celem „Ring Terra Novy”. Nie ma przełączników kształtu, szerokości ani przylotu.

## Przekrój

Łuk s rośnie od R01 zgodnie z ruchem w kanale. Kanał stoi na z = 0, bok b rośnie od jego osi ku kosmosowi. Pion portu to +Z. W metrach od osi ląd leży na b = −6000 − h, plecy na +4000. Współrzędna d terenu biegnie od z = −150000 w górę do z = −4330. Przy otwartym torze między miastami półka schodzi do −7300, by przepuścić dolny pas. Pod portem zachodzi na płaski spód (−4350) na 20 m. Zostaje 36 m odstępu od tunelu. Kil sięga −5540.

`wyspy21.js` ogranicza zabudowę, ruch i cień do siedmiu wysp. `szerokoscTarasu` przycina także przekrój właściwego kadłuba i jego pole odległości. Pomiędzy wyspami kadłub sięga 6,4 km ku Ziemi. Zachowuje pełny profil przy grodziach i pod Palmą.

Kolizje miasta (`bryly21/miasto21.js`) stawiają nad Ziemią samą płytę wysp i te domy, które stoją w obrazie, bez fali, stropu i pasaży. Krawędź płyty i kadłuba liczy `bryly21/lico21.js` jako łamaną na wierszach siatki. Korzystają z niej kadłub, miasto i prześwit kamery (`przeswitOka.js`). Domy na danym łuku mieszczą się w `pasDomow21`. Zgodność pola z obrazem w obie strony sprawdza `HULLFALL_TESTY_DLUGIE=1 node --test tests/kolizje21Obraz.test.mjs`.

Nad Planetą 21 miasto z falą zostaje dookoła ringu, więc testy dawnego miasta (Korona, nawis, sąsiedzi Palmy) biorą Planetę 21, a testy Ziemi miejsce na wyspie. Łuki 80, 113 i 200 km leżą między wyspami. Welon w Palma Nova zaczyna się 6,7 km nad płaszczyzną gry, gdzie nie ma już dachu miasta (test `todo` w `tests/kadrPunkty.test.mjs`).

## Teren i lot

`teren.js` wyprowadza z ziarna wysokość, wilgotność i wodę. Wynik `przekroj` żyje do następnego wywołania. `siatka.js` zagęszcza przekroje przy oku i składa krawędzie na trójkątach rzadszej siatki. Pozycje powstają w double. Shader składa grube przesunięcie względem oka i lokalną resztę. Ląd i osady korzystają ze wspólnej rozgrzewki Core3D. Cień daje `sunVisibility()`, światło odbite od Ziemi daje `swiatloPlanety`, kierunek Słońca wynika z jego położenia. Materiał odczytuje pył w granicach `BeltMedium.U.active`, z dwiema kolumnami zapasu na filtr.

`gruntLadu.js` opiera kadłub na tym samym generatorze w kroku sceny, także po wyłączeniu opcjonalnych kolizji portu. Próbkuje obrys okrętu w przechyle, usuwa zagłębienie oraz składową prędkości do stoku, poszycia lub krawędzi. Tylko w zasięgu gór dzieli powierzchnię obrysu co najwyżej co 100 m. Na grzbietach i w dolinie kontakt pozostaje sztywny, bez naliczania uszkodzeń. Współrzędne szumu przechodzą przez wspólny bufor na instancję lądu. Okręty prowadzone przez platformę i automat omijają styk. Obwiednie drogi i ograniczenie hipercruise’u uwzględniają port oraz obręcz. `horyzontRingu` podaje ćwiartki obrotu, 0 w porcie, −1 nad lądem, ±2 od spodu i +1 nad plecami. Interpolacja okrętu i kamery zawija różnicę przez spód.

Przy powrocie Home i TRAVEL TO spod skosu pancerza pierwsza część drogi wychodzi promieniowo. Okręt nabiera wysokości dopiero za burtą.

## Start i sprawdzanie

Domyślny punkt gry to G0001. Na gałęzi do oceny stała `START_NA_PLATFORMIE` w `src/gra/ringSzeroki/start.js` uruchamia Atlasa na zjeździe bez nadpisywania ustawień F2. Wyraźny wybór innego świata przez „Zastosuj” działa przy najbliższym przeładowaniu karty. „Ring Ziemi — miejsce startu” zmienia pozycję w trakcie gry. F9 powtarza wybrane podejście. Przejazd opisuje reguła `tor-ringu`.

Testy terenu i lotu są w `tests/ringSzeroki*.test.mjs`. Poniższe polecenia uruchamiaj po kolei z katalogu gry. Arkusz powstaje z dwunastu PNG bez korekty ekspozycji. Do pomiaru służą kadry c, d, e w porcie, nad środkiem lądu i obok dolnego łuku. Dwa ostatnie mają stałą kamerę bez okrętu, aby dało się porównać ten sam wycinek świata sprzed budowy kolei. Zrzuty z jazdy powstają z kamery gracza.

```powershell
node scripts/webgpu/ring-do-ziemi.mjs --jazda --lot --out .tmp/ring-do-ziemi/petla
node scripts/webgpu/ring-do-ziemi.mjs --pomiar --kadry --out .tmp/ring-do-ziemi/widoki
node scripts/webgpu/ring-do-ziemi.mjs --arkusz
```
