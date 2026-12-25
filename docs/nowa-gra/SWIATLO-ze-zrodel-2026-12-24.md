# Światło tylko ze źródeł: ring i okręty (2026-12-24 / 25)

Gałąź `claude/swiatlo-zasada`. Zasady i pułapki: reguła `swiatlo-zrodel`. Tu przebieg, pomiary i oceny.

Słowa użytkownika po locie: „źródłami światła powinny być lampy, neony, źródła światła i oczywiście słońce”, „a wszystko na ringu jest jasne, statek czarny”, „statki powinno oświetlać wiele rzeczy, pociski, światła ringu, budowli”, „sam ring powinien być jasno ciemny, mieć prawdziwe cienie”.

## Przyczyny

- Port, bramy, przęsła i doki liczyły Słońce bez cienia brył, a do każdego materiału dodawały stałą jasność. Słońce świeciło przez dach bramy i strop doku.
- Siatka świateł gry działała na kadłub tylko w cieniu planety, więc w Słońcu ciemna burta nie brała nic z bitwy.
- Z ringu okręt dostawał dwa zastępcze pasma lamp i nie stał w jego cieniu.

## Co powstało

- Cień brył ringu: cztery mapy głębi od strony Słońca z prawdziwych trójkątów (`kaskadySlonca.js`, `cienPortu21.js`), wspólne dla ringu i okrętów. Dach zamkniętych dzielnic miasta liczy się ze wzoru (`cienTarasu21.js`).
- Lampy, neony, okna i ekrany ringu świecą na okręty z wypieku (`poleSwiatla21`, plik 10 MB, 17 MB na karcie), z tej strony, z której są. Tym samym wypiekiem świeci hala C.
- Walka świeci na kadłub także w Słońcu. Własne światło mają silniki, płomienie i wybuchy rakiet.
- Stałe jasności bez źródła zniknęły, a te, które źródło mają, zostały w części.
- Przełącznik F2 „Światło tylko ze źródeł” (nowe / dawne), na żywo, domyślnie nowe.

## Ocena na ślepo, 11 par

| Krytyk | nowe lepsze | dawne lepsze | remis |
|---|---|---|---|
| Fable | 8 | 2 (Atlas w bitwie w Słońcu, Aquila w bitwie w cieniu) | 1 |
| Astra 6.3 | 9 | 2 (nocne miasto, Atlas w bitwie w Słońcu) | 0 |

Usterka „blokuje” z listy Fable (wybuchy nie oświetlają burty) opisywała kadry 05-B i 06-B, czyli dawne światło.

### Poprawione po ocenie

- Dach hali C i 1336 klocków stoczni nie trafiały do żadnej mapy cienia (promień z sześcianu 1 × 1 × 1). Teraz rzucają cień, a hala świeci lampami z wypieku.
- Światło miasta na kadłubie nie kończyło się od strony planety. Zamyka je pancerz ringu.
- Silne światło na płask przyciemniało płytę, a połysk z rozproszonym przekraczały próg bloomu. Zapas do bieli ma dwa kroki, które tylko rosną.
- Salwa rozjaśniała cały okręt równo. Światło trafienia sięga ok. 960 m zamiast 1240 m i na kadłubie gaśnie szybciej: na białej płycie .53 / .29 / .17 / .08 / .03 w odległości 50 / 150 / 300 / 450 / 600 m od jednego trafienia.
- Kanał: oprawa obok okrętu stała 655 m nad pokładem. Stoi na 400 m, na średniej wysokości prawdziwych lamp nad pokładem, a od miasta świeci chłodny pas. Barwa lamp ringu na kadłubach ma mniejsze nasycenie, bo biały pancerz robił się jednolicie żółty.
- Pasek i klin na posadzce bramy wpadały szczeliną 285 m między dachami hal. Zasłania ją bryła tylko do cienia.
- Słońce odbite od ringu ma na okrętach moc zgodną z tym, jak jasne są oświetlone ściany (.2 zamiast .075).
- Szkło wież nocą odbija sąsiednie okna i ulice.
- Mniejsze: daleka mapa przerywana w połowie rysunku przy zmianie przęseł, mnożnik reflektorów doku tylko w stanowisku, limit świateł bez odrzuconych, lampy przy F2 „Cień planet: wyłączony”, jedno przejście nieba na skraju pola, szyba okrętu bez stałej, cień okrętów bez przesunięcia o pół teksela, okręty rzucają cień na tor, ściana bramy także z zewnątrz, niskie Słońce w zakresie mapy, cień dachu na dalekim mieście, drzewa dworca w cieniu planety, bufory cienia wspólne z obrazem.

### Odrzucone

- Rozjaśnienie czerni pod platformą i kontur bez źródła: bez Słońca i lampy ma być prawie czarno.
- Ciemniejsze ściany nocnego miasta: drugi krytyk prosił o odwrotne, a łuna ma źródło w oknach i ulicach.
- Zbicie jasności neonów i jąder wybuchów: nic z tego, co użytkownik widział, nie słabnie.
- Cień ramion doku na kadłubie: kadłub oświetlają tam lampy, a te nie mają map cienia.
- Cień okrętu na dnie kanału: pada na tę połowę dna, którą zacienia już port.

## Pomiary końcowe

RTX 5080, 2560 × 1440, dawne i nowe na zmianę w jednym uruchomieniu, 6 do 8 rund, `scripts/webgpu/swiatlo-zasada.mjs`. Prawie czarne: luminancja poniżej 0,02. Limit: 1,0 ms w ringu, 0,3 ms w bitwie w kosmosie.

Najdroższy kadr ringu: 0,96 ms (HALA kadlub). Najdroższy kadr bitwy w kosmosie: 0,23 ms (BITWA-SLONCE kadlub).

### Atlas

| Scena, kadr | karta dawne → nowe [ms] | dopłata, mediana [ms] | kadłub: jasność | kadłub: prawie czarne | ring: prawie czarne |
|---|---|---|---|---|---|
| START gra | 2,21 → 2,62 | +0,41 | 0,123 → 0,130 | 38% → 29% | 21% → 37% |
| START kadlub | 2,89 → 3,36 | +0,47 | 0,095 → 0,097 | 33% → 28% | 18% → 27% |
| BRAMA gra | 2,69 → 3,46 | +0,77 | 0,132 → 0,129 | 33% → 7% | 3% → 18% |
| BRAMA kadlub | 3,11 → 3,94 | +0,84 | 0,110 → 0,092 | 22% → 20% | 16% → 18% |
| KANAL gra | 3,07 → 3,33 | +0,35 | 0,115 → 0,082 | 16% → 36% | 16% → 17% |
| KANAL kadlub | 3,46 → 3,95 | +0,48 | 0,140 → 0,116 | 15% → 19% | 26% → 26% |
| MIASTO miasto | 3,22 → 3,38 | +0,16 | — | — | 12% → 15% |
| MIASTO gra | 2,72 → 3,14 | +0,35 | 0,075 → 0,062 | 46% → 52% | 12% → 15% |
| MIASTO kadlub | 2,73 → 3,06 | +0,33 | 0,082 → 0,059 | 41% → 49% | 18% → 22% |
| WLOTNOC gra | 3,31 → 3,48 | +0,09 | 0,063 → 0,095 | 75% → 34% | 42% → 45% |
| WLOTNOC kadlub | 3,46 → 3,56 | +0,10 | 0,033 → 0,045 | 76% → 60% | 38% → 51% |
| NOC gra | 2,23 → 2,30 | +0,08 | 0,047 → 0,048 | 58% → 47% | 25% → 30% |
| NOC kadlub | 3,07 → 3,31 | +0,24 | 0,073 → 0,084 | 46% → 37% | 38% → 40% |
| MIASTONOC miasto | 2,80 → 2,88 | +0,08 | — | — | 58% → 66% |
| BITWA-RING kadlub | 3,62 → 4,00 | +0,39 | 0,171 → 0,180 | 29% → 24% | 20% → 25% |
| BITWA-RING gra | 2,89 → 3,16 | +0,20 | 0,127 → 0,130 | 21% → 18% | 41% → 47% |
| HALA gra | 2,04 → 2,83 | +0,79 | 0,133 → 0,086 | 21% → 45% | 43% → 70% |
| HALA kadlub | 2,73 → 3,70 | +0,96 | 0,124 → 0,062 | 17% → 50% | 25% → 58% |
| DOK gra | 2,79 → 3,17 | +0,38 | 0,123 → 0,109 | 16% → 13% | 36% → 37% |
| DOK kadlub | 3,10 → 3,68 | +0,58 | 0,140 → 0,107 | 16% → 18% | 31% → 32% |
| BITWA-SLONCE kadlub | 1,85 → 2,06 | +0,21 | 0,175 → 0,189 | 28% → 19% | — |
| BITWA-SLONCE gra | 1,03 → 1,12 | +0,09 | 0,129 → 0,134 | 4% → 4% | — |
| BITWA-CIEN kadlub | 2,50 → 2,65 | +0,14 | 0,189 → 0,196 | 23% → 22% | — |
| BITWA-CIEN gra | 1,45 → 1,49 | +0,04 | 0,128 → 0,130 | 18% → 19% | — |

### Aquila

| Scena, kadr | karta dawne → nowe [ms] | dopłata, mediana [ms] | kadłub: jasność | kadłub: prawie czarne | ring: prawie czarne |
|---|---|---|---|---|---|
| BRAMA gra | 3,03 → 3,83 | +0,80 | 0,401 → 0,330 | 4% → 0% | 3% → 18% |
| BRAMA kadlub | 3,45 → 4,11 | +0,66 | 0,476 → 0,324 | 6% → 4% | 11% → 11% |
| NOC gra | 2,73 → 2,83 | +0,10 | 0,274 → 0,216 | 15% → 15% | 25% → 30% |
| NOC kadlub | 3,43 → 3,75 | +0,35 | 0,300 → 0,298 | 16% → 13% | 35% → 36% |
| DOK gra | 2,95 → 3,34 | +0,40 | 0,429 → 0,290 | 7% → 10% | 38% → 40% |
| DOK kadlub | 3,38 → 4,03 | +0,65 | 0,489 → 0,286 | 5% → 14% | 32% → 37% |
| BITWA-SLONCE kadlub | 2,06 → 2,29 | +0,23 | 0,218 → 0,292 | 19% → 17% | — |
| BITWA-SLONCE gra | 1,17 → 1,25 | +0,07 | 0,204 → 0,240 | 22% → 18% | — |
| BITWA-CIEN kadlub | 2,77 → 2,94 | +0,16 | 0,299 → 0,312 | 15% → 15% | — |
| BITWA-CIEN gra | 1,60 → 1,66 | +0,06 | 0,172 → 0,184 | 19% → 20% | — |

- Lot kanałem 395 m/s, dwie próby na przemian: mediana 2,92 i 2,99 → 3,28 i 3,33 ms, najgorszy procent klatek 3,35 i 3,29 → 3,63 i 3,67 ms, 0 potoków w klatce.
- Pamięć karty: tekstury 4597 MB przed zmianą (inny okręt, ten sam ring) → 4678 MB, czyli +81 MB; z nazw: mapy cienia 45 MB, cel rysunku 9 MB, pole lamp 17 MB (limit 120 MB).
- Błędów konsoli i potoków budowanych w klatce: 0.
- Testy na kodzie końcowym: obszar i strażnicy 1361, przeszło 1348, pominięte 13 (długie i wydajnościowe), padło 0. Dwa długie testy tego obszaru puszczone osobno przeszły. Pełny zestaw (7605) przed dwiema ostatnimi zmianami: padło 8, wszystkie te same co przed tą rundą i spoza obszaru.

W dziennym kanale i nad dziennym miastem ciemny pancerz Atlasa jest trochę ciemniejszy niż dawniej (prawie czarne 16% → 36% i 46% → 52% w zwykłej kamerze): zniknęła stała jasność i chłodna lampa od miasta, której w kanale nie ma. W bramie, na starcie, nocą i w bitwie jest odwrotnie.

## Czego brakuje

- Tarcza Słońca 1,2° jest stałą kerneli mapy miasta, więc przy F2 „dawne” cienie wieżowców zostają ostrzejsze niż przed zmianą.
- Palma Nova, czoła toru, promy i pociągi nie rzucają cienia na kanał. Światła walki nie znają zasłaniania przez kadłub.
- Brzegi plam światła na posadzce bramy mają z bliska drobne schodki: gęstszy filtr kosztowałby w najdroższym kadrze.
- Większość broni kładzie światło trafienia blisko płaszczyzny gry, a nie na wysokości trafienia (`weaponFx.js`, poza tą gałęzią).
