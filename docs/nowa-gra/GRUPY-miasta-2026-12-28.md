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

## Nowe rysowanie: pomiar 2026-12-29 (przebieg `biura2`, białe biurowce Terra Novy, 20 303 domy, karta wolna)

Czas karty razem z kernelami wyboru, ms. „W ruchu” = mapa cienia odświeżana co klatkę.

| Kadr | Dawne | Nowe | Dawne w ruchu | Nowe w ruchu |
|---|---|---|---|---|
| ulica | 7,4 | 5,1 | 10,2 | 5,5 |
| blisko | 6,8 | 5,4 | 9,0 | 5,5 |
| dzielnica | 6,8 | 5,2 | 8,7 | 5,8 |
| miasto | 11,5 | 5,4 | 17,8 | 6,4 |
| panorama | 18,6 | 5,8 | 26,1 | 7,1 |

- OBRAZ NIE BYŁ WTEDY JESZCZE TAKI SAM (niżej), więc to nie są liczby końcowe. Tło bez domów kosztuje w tych kadrach 2,0–4,2 ms.
- Przebieg `biura` (przed poprawką puli) od drugiego kadru rysował bez większości domów, a `biura3` szedł przy karcie zajętej przez Blendera. Ich czasów nie używać.

## Stan przy przerwaniu pracy (2026-12-29 ok. 00:45), od czego zacząć

Gałąź `proba/grupy-miasta` (kopia `statki/focused-pare-655405`). Stoi na migawce cudzej niezapisanej pracy (`7eb3bff3f`): NIE scalać całej, tylko moje commity po niej. Do `main` nic nie weszło.

Działa: przetwarzarka, pula, cień z puli, przełącznik „Rysowanie domów” w panelu „Wygląd”, testy `grupyModeli` (7).

Do zrobienia, po kolei:
1. SZYBY MAJĄ INNY ODCIEŃ NIŻ W DAWNYM RYSOWANIU. Zmierzone (`grupy-proby/ab3.mjs`, dane materiału wypisane na obraz): rola, rekord, normalna, par, uv, miejsce, barwa i szorstkość są identyczne, różni się tylko `emisja` (odbicie i światło szyb), 9,7% pikseli.
   Sprawdzone i wykluczone: kod piksela jest ten sam, obrót mapy otoczenia nic nie zmienia, kolejność kroków w wierzchołku jest ta sama. Następny krok: tak samo wypisać na obraz `v`, `r`, `fresnel`, `gladkie`, `dawne`, `odbicie` i pokój za szybą.
   Trop bez dowodu: węzeł użyty pierwszy raz w `If` (pułapka z reguły `modele-grupy`), bo w tym `Fn` jest ich kilka.
2. CIENKIE ZŁOTE LISTWY giną przy progu 1 px. Zejść do 0,5 px (`prog` w `utworzGrupyTn`) i zmierzyć.
3. BRYŁA DALEKA zaczyna się za wcześnie: `DRABINA.daleka` 1,16 → 1,6 i `pudla` 1,9 → 2,7. Sklepy: barwa szyb zależna od rodzaju okna (biurowe są brązowe), ekrany i neony w barwach reklam, a witryna nie jest oknem. Po zmianie przeliczyć modele.
4. SAMA GŁĘBIA Z PULI przed rysunkiem: gotowa zmiana `grupy-proby/glebia.py`, nie wgrana i nie zmierzona.
5. Powtórzyć `miasto-grupy.mjs` przy wolnej karcie (`nvidia-smi`), potem ocena użytkownika na przełączniku i dopiero wtedy następne miasto (ring).

Pliki poza gitem do odtworzenia: modele `dema/budynki-miasta/{lz,ccg,tn,tn2,modele,drzewa-liscie,cytadela}` (skopiować z folderu głównego), `node scripts/grupy-modeli.mjs --profil tn` (75 s),
`node scripts/miasto-probne.mjs --bok 48 --out .tmp/miasto-grupy/ogromne-tn.json` (30 s).
