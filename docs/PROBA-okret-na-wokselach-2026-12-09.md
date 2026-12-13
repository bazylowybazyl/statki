# Próba „okręt na wokselach” (2026-12-09)

Pytanie użytkownika: czy zniszczenia okrętów mogą być prawdziwie 3D na solverze wiązanych wokseli z misji 1 i lotu nad
miastem. Próba w demie `dema/miasto-razem.html` (panel „Cel: okręt na wokselach”: brak / stoi / leci, liczba celów 1 / 4 /
16), nie integracja z grą. Opis stanu i zasad: reguła `grunt-miasta` („PRÓBA OKRĘT NA WOKSELACH”).

## Jak zbudowany jest cel

- Szablon z siatki LOD0 Bellatora (`dema/miasto-lot/szablonOkretu.js`): mapa rzutu z górą i dołem bryły, kolumny dx × dx
  od spodu do wierzchu; poszycie (fasada), pokłady co 4 warstwy, grodzie co 6 komórek i wzdłużna w osi; RAMA (kotwice):
  kil na wysokości osi dysz i krzyże wręgów co 6 komórek. Wypiek grupą „dysk” (`budowa.js`): węzeł z drogą do ramy nie
  waży, etykieta = odległość od ramy, odcięty (etykieta = cap) dostaje grawitację; bez sprężenia; wytrzymałość z podłogi
  klas `eMin` 0,01 (×5–6 SF).
- Obraz: siatka LOD0 pocięta płaszczyznami komórek, kawałek w ramie węzła, materiał kadłubów gry
  (`createShipMaterial({ shade: true })`, paleta TN) — `kawalkiOkretu.js`. Śpiący cel to zwykły model tym samym materiałem.
- Pula: ta sama pula solvera co budynki miasta (262 144 węzłów), cele nie podlegają wypieraniu.
- Ruch: flaga solvera `ramy` (`solver.js`, kernel kRama po kStatek w każdym podkroku) — kotwice jadą z pozą ramy, reszta
  to zwykłe woksele w świecie (dziedziczą prędkość). Obraz: `createWokseleObraz({ ramy })` — samotny węzeł okrętu obraca
  się z ramą.
- Trafienia: kratery jak w budynku, pula obrażeń na 5 odcinków (300 na odcinek); zero → przełamanie (rząd kraterów przez
  przekrój, `puscCzesc` obu stron z obrotem od płaszczyzny przełamania).
- Taran: kadłub gracza `statekZ`; pęd oddany węzłom celu (licznik kadłuba) przechodzi też na ramę celu (masa 2000 mas węzła,
  jak kadłub gracza).

## Wyniki (1600 × 1000, dx 10)

| Pomiar | Wynik |
|---|---|
| Węzły Bellatora, dx 10 | 7264 (kotwic 149), wypiek 0,3 s w wątku strony |
| Węzły Bellatora, dx 5 | 47 733 (kotwic 290), podkroki 19 zamiast 10 → koszt solvera na okręt ~12× |
| Trójkąty siatki kawałków | 452 tys. (dx 5: 996 tys.; LOD0 modelu 68 tys.) |
| Pamięć karty na okręt | ~920 B/węzeł (solver ~840, obraz 80) → 6,7 MB (dx 5: 44 MB) |
| Pamięć karty na model (wspólna) | siatka kawałków 65 MB (dx 5: 143 MB) + LOD0 śpiący ~7 MB |
| Pobudka bez trafienia | różnica kadru w następnej klatce 3 px / 1,6 mln (> 24/255), po 3 s 13 px; CPU 9–15 ms; 0 pipeline'ów w klatce |
| Kształt — stoi | odchyłka od sztywnej ramy 0 (równowaga bez obciążenia) |
| Kształt — prosta 600 j/s | 0 |
| Kształt — zakręt 30°/s, obrót narasta 0,5 rad/s² | RMS 0,5–0,8 j., maks. 2,5–4,4 j. (0,25–0,45 dx), 0 węzłów odpadłych |
| Zakręt skokiem obrotu (0 → 30°/s w kroku) | rozpad w ~1 s (skok prędkości kotwic na końcach ~160 j/s ponad próg szoku) |
| Zakręt z wytrzymałością z samej domyślnej podłogi klas | ugięcie RMS 5,5 j., rozpad po ~1,5 s pełnego zakrętu |
| Ostrzał, stoi | przełamanie po 21,8 s (270 trafień Tempest + Yamato); części przechylają się od przełamania i spadają 700 j. w ~2 s (g sceny 400) |
| Ostrzał, leci | 330/330 trafień z wyprzedzeniem; przełamanie 17,8 s; przód leci dalej, oba kawałki spadają ~1,3 km dalej |
| Taran ~350 j/s (bez dopalacza) | gracz 351 → ~120 j/s w 1,5 s, cel do 123 j/s, potem razem zwalniają; śródokręcie celu zgniecione wokół dziobu gracza |
| Taran z dopalaczem ~1000 j/s | kadłub gracza (sztywny) przechodzi, cel rozpada się w chmurę kawałków i spada |

Koszt karty: zmierzony tylko 1 cel w 5120 × 1440 (render GPU p50 13,26 ms śpiący / 13,05 ms obudzony — różnica w rozrzucie,
krok solvera z jednym okrętem 0,47 ms przy opróżnionej kolejce); 4 i 16 celów pominięte (decyzja: wątek okrętów zamknięty).

## Iteracja 2 — blachy zamiast kostek (uwaga użytkownika: „masa kwadratów, to powinny być blachy, gięcie, jak w BeamNG”)

- Kratownica niewidoczna: model LOD0 bez cięcia, 8281 części (spójne składowe siatki z Blendera), każdy wierzchołek
  skórowany do ≤ 4 węzłów (`plytyOkretu.js`); szkielet belek z Blendera (`assets/ships3d/pancernik-tn_szkielet.json`, 3110
  belek) pod płytami. Metal: węzły okrętu w klasie „dysk” z własnym wierszem tabeli (`METAL_OKRETU`).
- Pobudka: 73 px / 1,6 mln różnicy (0,005 %). Koszt obrazu: 68 tys. trójkątów zamiast 452 tys. (kawałki pocięte), bufor
  stanu części 0,2–15 MB (1–16 instancji).
- Błędy po drodze (naprawione): wierzchołek bez węzła wysłany na z = −10⁵ (kurtyna do gruntu), płyta skórowana do węzła
  wyrwanego kraterem (kolce), dwustronny materiał (kratka trójkątów), część między kawałkami rozciągnięta (tryb 3).
- Słabość: mocny metal (wymagany przez zakręt 30°/s) mało się wgniata od pojedynczych trafień — ślad to wyrwy w płytach;
  wyraźne zgniecenie daje taran.

## Budowle: stal obok betonu, obraz z części (decyzja użytkownika „Dokończ pod budowle”)

- Stal: `src/3d/woksele/stal.js` (`stalNaWypieku`) — klasy ciągliwe solvera (+12), wytrzymałości ×1,5, mięknięcie 0,6 dx
  w obie strony, twardy limit 160 %, bez kruszenia; pula z flagą `ciagliwe` tylko na stronie ze stalą (beton bit w bit).
- Obraz z części dla budowli: ten sam moduł co okręt (`plytyOkretu.js`) z materiałem budowli; część rozerwana między
  kawałkami jedzie sztywno z jednym węzłem (tryb 3).
- Pokaz: wieża kratownicowa 70 × 70 × 280 j. z panelami (840 części, 10 tys. trójkątów, 1632 węzły), panel „Budowla
  pokazowa (materiał)”. Pobudka: 0 px różnicy, 5,7 ms CPU, 0 pipeline'ów w klatce.

| Próba (ta sama kamera, ten sam ogień) | Stal | Beton |
|---|---|---|
| Yamato, 3 salwy (6 strzałów) | części [przy, kawałek, wolne, rozerwane] = [655, 0, 4, 53]: rząd wyrwanych paneli, wieża stoi | [383, 0, 0, 329]: górna część odłamuje się i spada |
| Tempest, 18 s (~235 trafień) | [565, 0, 10, 137] | [550, 0, 9, 153] — podobnie |
| Taran Bellatorem ~570 j/s | prędkość 568 → 281 j/s po 3 s styku; [290, 23, 0, 399]: wysoki powyginany kikut | 613 → 170 j/s; [198, 1, 0, 513]: niski kikut |

Koszt stal kontra beton (pomiar 2026-12-09, po zwolnieniu karty): RTX, 5120 × 1440, wieża w kadrze (zoom 0,6, kamera
0,0,150), 8 s na stan, krok solvera — ms ściany na krok przy opróżnionej kolejce, 120 kroków × 3 powtórzenia na przebieg.
Przebiegi A / B na przemian, po 3 czyste na materiał (stal #1, #4, #5; beton #1, #3, #4), mediana. Obciążenie tła karty
przed każdym przebiegiem 0–9 % (trzy odczyty co 2 s). Odrzucone 4 przebiegi: nałożyły się na cudzy harness Chrome
(8 procesów z `--remote-debugging-port`, karta 33–99 %).

| | Stal | Beton |
|---|---|---|
| Krok solvera, 1632 węzły (9 pomiarów) | 0,353 ms (0,346–0,369) | 0,350 ms (0,340–0,372) |
| GPU render p50, wieża śpi (model) | 7,93 ms | 7,95 ms |
| GPU render p50, wieża obudzona (obraz z części, 840 części) | 7,83 ms | 7,92 ms |
| GPU render p95, obudzona | 8,63 ms | 8,69 ms |
| Odstęp klatek p50, obudzona | 8,79 ms | 8,65 ms |
| Pipeline'y w klatce | 0 | 0 |

Wniosek: przy tej wielkości stal (rząd ciągliwy tabeli, flaga `ciagliwe`) kosztuje tyle co beton, a obraz z części
po pobudce tyle co śpiący model — różnice w szumie (±3 %). Krok ~0,35 ms to głównie narzut wysyłki kerneli, nie liczba
węzłów; różnicy kosztu na dużej puli (tysiące budynków) ten pomiar nie pokazuje. Polecenie jednego przebiegu:

```
node scripts/webgpu/miasto-budowla.mjs --material stal|beton --scenariusz koszt --rozm 5120x1440 --zoom 0.6 --kamera 0,0,150 --kosztS 8 --krokPowt 3 --out .tmp/miasto-budowla/koszt-seria/<materiał>-<n>
```

GIF-y: `.tmp/miasto-budowla/gify/` (`stal-1-yamato`, `stal-2-tempest`, `stal-3-taran`, `beton-…`), porównanie końców
`.tmp/miasto-budowla/porown-stal-beton.jpg`. Harness: `node scripts/webgpu/miasto-budowla.mjs --material stal|beton
--scenariusz pobudka,yamato,tempest,taran,koszt --z 200 --zoom 1.3`.

## Do ponownego użycia z okrętu-celu

- Swobodna bryła z ramą (`ramy` solvera + `createWokseleObraz({ ramy })` + wypiek grupą „dysk”): leci 600 j/s i skręca
  30°/s bez rozjeżdżania (RMS 0,5–0,8 j.), oderwane części dziedziczą prędkość — dla odłamków stacji i budowli.
- Rura trafień w cel (`celeOkretow.trafienie`: krater, przebicie, pula odcinków, przełamanie), wyprzedzenie strzału na cel
  w ruchu, harnessy z nagraniem i GIF-ami.

## Czego brakowało do rozgrywki okrętów na wokselach (ocena przed zamknięciem wątku)

- Odczyt trafień i HP z karty — średnio (kernel + odczyt bez czekania, łamie czystość rozgrywki 2D).
- Gniazda broni na częściach — średnio (wieża przypięta do węzła barbety).
- Wraki — wysoko (szczątki w puli, zamrażanie, kolizje gry).
- AI — nisko/średnio (rama jak dziś, zdarzenia oderwania).
- Kontakt okręt–okręt z reakcją ramy — średnio (suma sił na kotwicach).

## Pułapki znalezione w próbie

- Zakręt skokiem obrotu: kotwice na końcach kadłuba dostają skok prędkości ω·r ponad próg szoku — obrót musi narastać.
- Kadłub bez obciążenia projektowego ma tylko podłogę wytrzymałości klas; domyślna (0,0007–0,002) nie unosi
  przyspieszenia dośrodkowego ~314 j/s².
- `kObraz` toczy samotny węzeł z prędkości bezwzględnej: w locie 600 j/s to ~67 rad/s (kawałki „wybuchały” w obrazie,
  fizyka cała) — stąd opcja `ramy` obrazu.
- Śpiący model poza kadrem w rozgrzewce: `compileAsync` go pomija (frustum) — rozgrzewka bez cullingu.

Narzędzie: `node scripts/webgpu/miasto-okret.mjs --cel stoi|leci --cele N --scenariusz pobudka,lot,ostrzal,taran,koszt`.
GIF-y: `.tmp/miasto-okret/gify/`.
