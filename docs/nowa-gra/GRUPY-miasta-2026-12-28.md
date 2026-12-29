# Wspólna droga modelu na kartę: próba na ogromnym mieście (2026-12-28)

Prośba użytkownika: „ogladajac material od unreal engine na temat nanite - tam juz modele musialy byc pod to przystosowane… budowany jest nowy ring z nowym miastem, osobno budowany jest city builder. obydwa nieprzystosowane?”,
potem „tak zrob, musimy to ustandaryzowac bo projekty mi sie rozjezdzaja” i „zrob ogromne miasto, testuj na ogromnym”. Zasady: reguła `modele-grupy`.

Miasto do prób: `scripts/miasto-probne.mjs --bok 48`, 7,5 × 7,5 km. Karta RTX 5080, 2560 × 1440, kadr stojący, mediana klatek w ms.

## Dlaczego ogromne

W dzielnicy na 389 domów same wierzchołki to 0,14–0,6 ms i wychodziło, że trójkąty prawie nic nie kosztują. W mieście na 22 tys. domów to 1,2–5,4 ms. Stare rysowanie (z neonowymi biurowcami):

| Kadr | Trójkąty klatki | Karta | Domy | Same wierzchołki domów | Dom zawsze w dalekim modelu | Procesor, rysunek |
|---|---|---|---|---|---|---|
| ulica | 10,2 mln | 5,90 | 3,64 | 1,91 | 3,91 | 25 |
| blisko | 8,1 mln | 5,24 | 3,18 | 1,34 | 3,38 | 21 |
| dzielnica | 9,0 mln | 5,10 | 2,90 | 1,23 | 3,92 | 22 |
| miasto | 21,3 mln | 8,38 | 5,17 | 4,38 | 8,39 | 17 |
| panorama | 30,4 mln | 13,56 | 9,25 | 5,40 | 13,93 | 14 |

- Sama głębia przed rysunkiem, która pomogła stoczni R01, tu nic nie daje (6,05 / 5,03 / 5,19 / 10,2 / 15,0 ms): drugi raz te same wierzchołki kosztują tyle, ile zdejmuje nakładanie.
- Z bliska połowa kosztu to drobne trójkąty, które karta cieniuje po cztery piksele naraz. Dlatego daleki model oszczędza więcej, niż wynika z samych wierzchołków.
- Wniosek z kodu, nie z osobnego pomiaru: procesor traci czas na puste siatki. Ok. tysiąca siatek domów (model × poziom, szyby, para) three przelicza w każdym passie, także te bez egzemplarzy.

## Nowe rysowanie: pomiar końcowy 2026-12-29

20303 domów, 2560 × 1440, czas karty razem z kernelami wyboru, ms (10% najkrótszych klatek, bo karta bywa dzielona z grą użytkownika). „W ruchu” = mapa cienia odświeżana co klatkę.
„Różnica” to udział pikseli, które w nowym rysowaniu różnią się o ponad 8 z 255; „szum” to samo stare rysowanie zrobione dwa razy.

| Kadr | Dawne | Nowe | Dawne w ruchu | Nowe w ruchu | Nowe bez przebiegu głębi | Różnica | Szum | Tło bez domów |
|---|---|---|---|---|---|---|---|---|
| ulica | 6,3 | 4,2 | 7,5 | 4,5 | 5,6 | 1,6% | 2,1% | 1,8 |
| blisko | 5,6 | 3,9 | 6,5 | 4,2 | 5,3 | 1,9% | 0,0% | 1,9 |
| dzielnica | 6,3 | 4,9 | 7,0 | 5,3 | 5,7 | 3,7% | 0,0% | 2,1 |
| miasto | 10,8 | 8,6 | 13,9 | 10,0 | 9,6 | 3,1% | 0,0% | 3,1 |
| panorama | 17,5 | 11,7 | 21,8 | 13,8 | 13,6 | 7,7% | 0,0% | 3,9 |

- Co zostało z różnicy: krawędzie drobnych okien, listwy cieńsze niż piksel i najdalszy pas domów na horyzoncie, gdzie dom ma kilka pikseli.
- Pomiar idzie na three r188 z poprawkami zgodności z folderu głównego (`src/3d/three/zgodnosc.js`). Na r183 karta wybierała te same grupy i obraz różnił się tak samo; dawne rysowanie w ruchu było tam wolniejsze (miasto 18,2 ms, panorama 26,9 ms).
- Zysk jest mniejszy niż w pierwszych pomiarach (panorama 18,6 → 5,8 ms), bo tamte liczby były z obrazem, który gubił listwy, lampki i zadaszenia. Równy obraz kosztuje dokładniejsze poziomy.
- NOC: osobny rozdział niżej. Pierwsze porównanie nocne pominęło panoramę i nie wyłapało brązowego pasa na horyzoncie.
- Pomiary pośrednie z tego samego dnia (`dzien`…`dzien4`, `koniec` na r183) dotyczą wersji przed poprawkami.

## Co było źle i jak wyszło

1. INNY ODCIEŃ SZYB był błędem DAWNEGO rysowania. Shader kompilowała najpierw kamera z góry, a three pamięta go bez względu na rodzaj kamery, więc kierunek patrzenia był w nim stały. Teraz pierwsza kompiluje kamera 3D i oba rysowania liczą odbicia tak samo.
2. LISTWY I LAMPKI ginęły przy upraszczaniu. Dopuszczalny błąd to teraz pół piksela, a drobne części mają limit 20 razy ostrzejszy (`DRABINA.delikatne` 0,05).
   To nie wystarczyło: na ścianach wygiętych po łuku lampki dalej znikały, a listwy grubiały. Uproszczenie liczyło błąd na prostym modelu, a prawie każdy dom w mieście (19,7 z 20,3 tys.) stoi na łuku, do 14 m wybrzuszenia. Ściana traciła podziały za darmo i po wygięciu szła cięciwą.
   Teraz błąd liczy się na modelu wygiętym najmocniej, jak bywa (`miara`), a przetwarzarka sprawdza promieniami, czy drobnych części widać tyle samo. Na ok. 70 modelach `lod0` stara metoda psuła 22 (złoto 28% widoku zamiast 4%), nowa odbiega na 1, i to lekko.
   Trzecia strata: zadaszenia z blachy bez grubości znikały całe (36 m² → 0 przy błędzie 8 cm), bo dla upraszczacza mają objętość zero. Kawałek szerszy niż półtora piksela zostaje teraz nietknięty, gdy traci ponad 30% pola z którejś strony. Koszt: 4–8% trójkątów na ostatnich poziomach.
3. PRÓG BRYŁY DALEKIEJ 1,6 / 2,7 m. Próba z 0,9 / 1,5 m oszczędzała ok. 1 ms w kadrze miasta, ale różnica obrazu rosła z 3,7 do 8,4%, a w panoramie z 8,7 do 19,6%.
4. SAMA GŁĘBIA z puli przed rysunkiem skraca klatkę w każdym kadrze (kolumna „bez przebiegu głębi”).
5. LISTA CIENIA dochodziła w panoramie do 200 tys. grup na 262 tys. miejsc. Cień ma teraz błąd do całego piksela mapy, a lista dwa razy więcej miejsc.
6. PRZEGLĄD KODU (Astra 6.3) i sprawdzenie uwag: adres trójkąta we float32 mylił się od 16,7 mln trójkątów w puli, część ruchoma znikała na brzegu kadru, plik grup pasował do innej wersji modelu o tej samej liczbie wierzchołków, materiał starej puli zostawał w pamięci. Poprawione, z testami.

## Noc i biurowce z daleka: błąd znaleziony po ocenie (2026-12-29 wieczór)

Zgłoszenie sesji ringu: biurowce z daleka nie świecą. W city builderze nocna panorama też była zła: najdalszy pas miasta robił się płaski i brązowy (rozrzut jasności 31 zamiast 50).

- OKNO MNIEJSZE NIŻ PIKSEL dostawało równą średnią. Teraz świeci w kratkach co najmniej dwupikselowych, przyczepionych do ściany (`DALEKA_TN`). Przy ruchu kamery o 0,7 m przeskakuje mniej pikseli niż w dawnym rysowaniu (domy mieszkalne 16–18% zamiast 20%).
- SKLEPY I NEONY: bryła daleka zna udział reklam i to, że w biurach i sklepach nocą świeci prawie całe piętro. Bez tego dzielnice neonowe były o ok. 20% ciemniejsze i bez koloru.
- BIUROWCE I REZYDENCJE mają same szyby z wnętrzem, które rysuje osobny materiał, a przetwarzarka ich nie widziała (33 domy bez okien z daleka). Bryła daleka zna teraz ich udział (`osobno` w profilu), a osobna siatka szkła rysuje się tylko do odległości, w której dom przechodzi w bryłę daleką.
- W DZIEŃ ten sam pas był o 5–10% ciemniejszy: promienie wpadały przez otwory po szybach do ciemnego wnętrza, a barwa tafli była za mocna. Zostało: białe biurowce na horyzoncie o 4–8% ciemniejsze niż dawniej.

Różnica wobec dawnego rysowania po poprawce (udział pikseli innych o ponad 8 z 255 i największa różnica średniej barwy w kwadracie 64 × 64 px):

| Kadr | Dzień | Kwadrat, dzień | Noc | Kwadrat, noc |
|---|---|---|---|---|
| ulica | 1,63% | 6,7 | 0,57% | 2,3 |
| blisko | 1,86% | 9,5 | 1,19% | 4,6 |
| dzielnica | 3,66% | 8,6 | 1,98% | 3,8 |
| miasto | 3,13% | 5 | 2,14% | 2,9 |
| panorama | 7,63% | 11,6 | 6,8% | 12,8 |

## Stan i co dalej

2026-12-29 użytkownik obejrzał nowe rysowanie na ogromnym mieście: „Wygląda dobrze”. Kod jest w folderze głównym.

- Część wspólna (`src/3d/odsiew/**`, `scripts/grupy-modeli.mjs`) ma commit w `main`.
- Podłączenie domów (`grupyTn.js`, `materialTn.js`, `budowa-miasta.js`, `naPlanecie.js`, profil `scripts/grupy/tn.mjs`, test `grupyModeli`) stoi na plikach city buildera, które nie mają jeszcze commita, i czeka na wspólny commit z nimi.
- Gdzie: `dema/budowa-miasta.html`, panel „Wygląd”, „Rysowanie domów: nowe / dawne”. Poligon (`?start=dawny`) ma obok „Wczytaj ogromne miasto”.

Dalej:
1. Pula ma sama dobierać nowe modele. Dziś zbiera te, które stoją w chwili włączenia, a dom nowego rodzaju postawiony później rysuje się po staremu, aż przełącznik włączy się jeszcze raz. Potem nowe rysowanie może być domyślne, a przełącznik zniknąć.
2. Miasto na ringu: własny łącznik, bo domy stoją tam na łuku i jest ich za dużo na jedną listę.
3. Na później: odrzucanie domów zasłoniętych przez inne, mniejszy wierzchołek (dziś 64 bajty).

Pliki poza gitem do odtworzenia: modele `dema/budynki-miasta/{lz,ccg,tn,tn2,modele,drzewa-liscie,cytadela}` (skopiować z folderu głównego), `node scripts/grupy-modeli.mjs --profil tn` (75 s),
`node scripts/miasto-probne.mjs --bok 48 --out .tmp/miasto-grupy/ogromne-tn.json` (30 s).
