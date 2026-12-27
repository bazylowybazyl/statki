---
paths:
  - "src/game/ringSzeroki/**"
  - "src/3d/ringSzeroki/**"
  - "src/gra/ringSzeroki/**"
  - "src/game/ringStocznia/wyspy21.js"
  - "src/okrety-szkielet/ring/gruntLadu.js"
  - "src/okrety-szkielet/naped/trasaRingu.js"
  - "tests/ringSzeroki*.test.mjs"
---

# Terra Nova nad Ziemią

Duża Ziemia ma jeden ring o szerokości 150 km. `duzyUklad.js` przekazuje wspólne `ladRingu` (promień, kąt R01 i ziarno) orbicie, planecie i rdzeniowi lotu. Nad Planetą 21 nie ma tego pola. G0001 pozostaje celem „Ring Terra Novy”. Nie ma przełączników kształtu, szerokości ani przylotu.

## Przekrój

Łuk s rośnie od R01 zgodnie z ruchem w kanale. Kanał stoi na z = 0, bok b rośnie od jego osi ku kosmosowi. Pion portu to +Z. W metrach od osi ląd leży na b = −6000 − h, plecy na +4000. Współrzędna d terenu biegnie od z = −150000 w górę do z = −4330. Przy otwartym torze między miastami półka schodzi do −7300, by przepuścić dolny pas. Pod portem zachodzi na płaski spód na −4350, 36 m poniżej tunelu. Kil sięga −5540.

`wyspy21.js` ogranicza zabudowę, ruch i cień do siedmiu wysp. `szerokoscTarasu` przycina także przekrój właściwego kadłuba i jego pole odległości. Pomiędzy wyspami kadłub sięga 6,4 km ku Ziemi. Zachowuje pełny profil przy grodziach i pod Palmą. Nie wczytujemy wypieku kolizji dawnej fali. Kanał, bramy, doki, dworce i kolej mają własne bryły.

## Teren i lot

`teren.js` wyprowadza z ziarna wysokość, wilgotność i wodę. Wynik `przekroj` żyje do następnego wywołania. `siatka.js` zagęszcza przekroje przy oku i składa krawędzie na trójkątach rzadszej siatki. Pozycje powstają w double. Shader składa grube przesunięcie względem oka i lokalną resztę. Ląd i osady korzystają ze wspólnej rozgrzewki Core3D. Cień daje `sunVisibility()`, światło odbite od Ziemi daje `swiatloPlanety`, kierunek Słońca wynika z jego położenia. Materiał odczytuje pył w granicach `BeltMedium.U.active`, z dwiema kolumnami zapasu na filtr.

`gruntLadu.js` opiera kadłub na tym samym generatorze w kroku sceny, także po wyłączeniu opcjonalnych kolizji portu. Próbkuje obrys okrętu w przechyle, usuwa zagłębienie oraz składową prędkości do stoku, poszycia lub krawędzi. Okręty prowadzone przez platformę i automat omijają styk. Obwiednie drogi i ograniczenie hipercruise’u uwzględniają port oraz obręcz. `horyzontRingu` podaje ćwiartki obrotu, 0 w porcie, −1 nad lądem, ±2 od spodu i +1 nad plecami. Interpolacja okrętu i kamery zawija różnicę przez spód.

Testy obszaru są w `tests/ringSzeroki*.test.mjs`.
