# Powrót własną platformą z miasta B (plan)

> 2026-12-24, sesja dokowania. Zlecenie sesji ringu: na razie sam plan, praca zaczyna się po scaleniu miasta rozrywki (`statki/miasto-rozrywki`), bo ono zmienia okolicę zjazdu.
> Działanie toru dziś: reguła `tor-ringu`. Umowa części: `KONTRAKT-tor-w-grze.md`. Liczby niżej są policzone dla ringu dużej Ziemi.

## Co dostaje gracz

W kanale miasta B, przy Koronie, stoi ta sama stacja co przy Bramie: panel „Kolej ringu”, U zamawia platformę, okręt gaśnie przy wpięciu, W rusza. Cel: Brama miasta A.
Platforma zjeżdża rampą pod dno kanału, jedzie tunelem, wypada z Klifu, przechodzi na wielki pas powrotny (−3550) i kończy przed Bramą tak jak dziś obwód. Okręt włącza się
6,2 s przed puszczeniem. Cała jazda ok. 46 s: rampa i tunel 22 s, do przęsła 629 8 s, potem 16 s istniejącym końcem obwodu.

## Droga: ta sama szyna w drugą stronę

| Odcinek | Przęsła | Co stoi | Czego brakuje |
|---|---|---|---|
| Stacja | 1004, Korona | szyna przechodzi przez wierzchołek: na ±400 m opada o 10 m, na ±800 m o 38 m | płaski odcinek pod platformę (±925 m) i jarzma |
| Rampa i tunel | 1004 → 858, 276 km | rampa, otwór w dnie, tunel, wszystkie modele | nic |
| Przejście na pas −3550 | ok. 855 → 800, 104 km | szyny obu pasów | most nad pasami −1550 i −2200 |
| Pas powrotny | 800 → 629, 324 km | szyna i otoczenie | nic |
| Koniec obwodu | 629 → 165, 879 km | wszystko, razem z puszczeniem i odjazdem pustej platformy | nic |

Dlaczego tak:
- Na pasie głównym za przęsłem 770 nie ma zwykłego ruchu (`PAS_GRACZA.do`), a gracz jest jeden. Jednotorowy odcinek nikomu nie przeszkadza.
- Nie powstaje żaden nowy otwór w dnie kanału ani tunel pod laguną i Zapadliskiem, więc miasto rozrywki nie musi się do niczego dopasować.
- Własny tunel dla pasa −3550 to 276 km drugiego tunelu pod miastem, druga rampa i kolejna dziura w dnie kanału, w miejscu, które właśnie dostaje morze. Odpada.
- Pas +1550 jedzie w tunelu w dobrą stronę, ale jego szyna jest na małe platformy, a za Klifem trzeba by przejść w poprzek wszystkich pasów. Odpada.

Pusta platforma dla gracza wyjeżdża otworem, którym dziś chowają się puste platformy (6,7–12,1 km za Koroną), i cofa się na wierzchołek. Ten otwór i szyna już istnieją.

## Kod

1. **Droga** (`src/game/tor21/`): nowy czysty moduł `powrotB21.js` na wzór `obwod21.js`. Własna droga `S_POWROTU` = 2e8 + metry od Korony B, `poza`, `limit`, `naRing`. Od przęsła 629
   ta sama tablica co koniec obwodu, bez drugiej kopii wzorów. `trasa21.js` pyta dziś `naObwodzie(s)`: każde takie miejsce dostaje trzeci przypadek, najlepiej jedną funkcją „na jakiej drodze jest `s`”.
2. **Rdzeń** (`naped/tor.js`, `dokowanieToru.js`, `kolejkaToru.js`): stacja jako dane (miejsce, zwrot, strefa, skąd przyjeżdża platforma), a nie stałe jednej stacji. Prawo przejazdu i najdłuższe
   czekanie 60 s zostają wspólne. Okręt może nadlecieć od strony Korony, więc naprowadzenie obraca go także o 180° (przy 14°/s ok. 13 s).
3. **Ruch** (`oproznijPowrot` w `rozklad21.js`): wielki pas opróżnia się dla gracza od przęsła 856, nie od 629. Dziś robi to jazda po łuku, tu zegarem jest chwila zamówienia.
4. **Obraz** (reszta `rozklad21.js`, `tor21.js`): fala cewek i lampy prowadzące w stronę jazdy, zasięg tunelu przy oku patrzącym w drugą stronę, goście kolejki na stacji B.
5. **Klej** (`src/gra/tor/`): cel w panelu z nazwą miasta, nazwy odcinków, kadr toru w tunelu w drugą stronę, `podMiastem` i `szybko` dla nowej drogi. F9 bez zmian.
6. **Modele** (Blender): most 855 → 800 z giętką iglicą na początku, jarzma stacji B, płaski wierzchołek przy Koronie. Wzór iglicy i mostu: początek obwodu (przęsła 800–820).

## Kolejka przy stacji B

Czekające statki stoją na szynie w stronę rampy i ruszają tym samym ruchem co gracz, tak jak przy Bramie. Przyjeżdżają tym samym otworem co platforma gracza. Zasady pierwszeństwa bierze z jednego
miejsca (`PRAWO_PRZEJAZDU`), więc odpowiedź użytkownika na otwarte pytanie o okręty wojskowe przy małej reputacji obejmie obie stacje.

## Co sprawdzić najpierw

- **Most w Akwedukcie.** Musi przejść ok. 1450 m nad dwoma małymi pasami i zmieścić się w łukach. Obwód wznosi się tam o 2150 m dopiero od przęsła 800. Pomiar skrajni na modelach przed rysowaniem; jeśli nie
  ma miejsca, most przenosi się za Akwedukt (747 → 690), a do tego czasu powrót jedzie pasem głównym. Wtedy trzeba opróżnić także ruch na nim (zaczyna się przy 770).
- **Przyspieszenia mostu** przy 36 km/s: w bok ok. 2,5 km/s², w pionie ok. 4 km/s². Kopy toru mają 22 km/s², więc kadr je zniesie, ale kamerę sprawdza test klatka po klatce.
- **Miejsce stacji** po scaleniu miasta B: terminal „Manta” i kolejka „Szpilka” stoją przy samej Koronie (0–4 km). Strefa stacji nie może wchodzić w ruch promów.
- **Koniec dawnego przejazdu:** pusta platforma z jazdy do miasta B zjeżdża tą samą szyną. Zamówienie powrotu czeka, aż zniknie pod dnem.

## Kolejność i sprawdzanie

1. Pomiar skrajni i droga `powrotB21.js` z testami: ciągłość pozy, brak skoku przy 629, czas jazdy.
2. Stacja jako dane w rdzeniu. Testy dzisiejszej stacji przechodzą bez zmian.
3. Klej i obraz na istniejących modelach, most jako zwykła szyna. Tu powrót jest już przejezdny.
4. Modele mostu i stacji, potem kolejka statków.
5. `tests/tor21Przejazd.test.mjs` dostaje trzecią trasę, a `tor-stacja.mjs` opcję `--trasa powrot`: dojazd do miasta B, stacja, powrót przed Bramę bez F9.

Nowość wchodzi pod przełącznik „Tor szybkiego ruchu”, bez własnego przełącznika: bez niej stacji B po prostu nie ma.
