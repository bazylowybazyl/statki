# Bellator w kreatorze a sprite gry — skąd wrażenie „modułowego” pancerza (2026-11-22)

Zadanie użytkownika (2026-11-22): „spójrz na belaltora z kreatora i porównaj go ze spritem obecnym w grze. ten z kreatora
też ma zbyt modułowy pancerz.” Wzór czystego stylu TN — sprite Bellatora (decyzja 2026-10-14).

Narzędzie: `node scripts/webgpu/kreator-bellator-pancerz.mjs --etykieta przed|po [--rev <commit>]` — zrzuty
z kompozytora (demo, headless) w skali i kadrze sprite'a, ten sam pomiar na obu obrazach, plansze z podpisami
(`.tmp/kreator/bellator-pancerz/plansza-{caly,rufa,dziob,caly-klasy}.png`); `--tylko-pomiar` — ponowny pomiar zrzutów
z dysku bez GPU. Opis miar — nagłówek skryptu.

## Liczby (kadr „caly”, natywna skala sprite'a, ~1,86 px/j.)

„Przed + obwódka” — Bellator sprzed zmian z włączoną w demie skorupą (rytm A) — to, co użytkownik ocenił: „to juz jest
»obwodka« … już nie ma kanciastych ksztaltow. kraty tylko są kanciaste”, potem „modulowosc to poprawia kanciastosc to
nadal problem”.

| miara | sprite | przed | przed + obwódka | po |
|---|---|---|---|---|
| płyty rozdzielone ciemnym (≥ 30 j²) | 43 | 49 | 43 | 33 |
| **5 największych płyt — udział kadłuba** | **71,1 %** | **36,5 %** | 57,6 % | **54,4 %** |
| przejścia na 100 j.: szwy (szarawe, ≤ 3 j.) | 2,51 | 1,99 | 1,57 | 1,67 |
| szpary (ciemne, ≤ 3 j.) | 1,44 | 1,22 | 1,96 | 1,50 |
| **rowy (ciemne, 3–12 j.)** | **0,94** | **1,28** | 1,75 | **1,27** |
| otwarte (> 12 j.: maszynownia, prześwit) | 0,56 | 0,35 | 0,35 | 0,36 |
| szerokość ciemnej przerwy (mediana / p90) | 2,2 / 8,1 j. | 3,2 / 8,6 j. | 2,7 / 7,5 j. | 2,7 / 7,0 j. |
| ciemne piksele kadłuba | 25,0 % | 30,6 % | 25,1 % | 26,6 % |
| bryły płyt (poziom 1 / 2) | — | 31 / 12 | 15 / 12 | 7 / 6 |

Kolumna „po” — po poprawce obiegu w `clip` (połączenie, niżej): wpusty na odsłoniętej skorupie wróciły, więc „5
największych płyt” spadło z 69,6 % (commit 7ca48ecf, wpusty zgubione) do 54,4 %, a rowy wzrosły z 1,06 do 1,27 na 100 j.
Równo ze spritem jest udział ciemnego i szerokość przerwy; rytm wpustów to dalej obwódka, której sprite nie ma.

Plansze (`.tmp/kreator/bellator-pancerz/`): `plansza-caly.png`, `plansza-rufa.png`, `plansza-dziob.png`,
`plansza-krata.png` (wrota ładowni w kanale osi), `plansza-caly-klasy.png` (szwy żółte, szpary czerwone, rowy
pomarańczowe, otwarte niebieskie).

## Przyczyny modułowości (przed)

1. **Szew klocków wygląda jak rów.** Styk klocków (`TN_SEAM` 4 jd = 1,5 j.) to zejście płyty do ramy: ściana + faza
   z obu stron (3,8 jd na stronę) — ciemne pasmo ~4,4 j., jak rów maszynowni. Na spricie szew to linia 1–2 px.
2. **Płyta dzielona tam, gdzie sprite ma jedną** (pas burty, wieża, rufa, dziób, płyty przy kanale osi) — 43 bryły.
3. **Ozdobny brzeg na każdej bryle**: faza, poduszka, linia przy krawędzi, nity.
4. **Rowy ramy tam, gdzie sprite ma płytę albo szew** (pion i poziom przy sekcji pierścienia, skos pod płytą dziobu).

## Kanciastość (po włączeniu obwódki)

1. **Rytm skorupy w poprzek nadbudówek** — obwódka i wpusty liczą się od brzegu skorupy poziomu 1 i kompozytor rysuje
   je także na wieży z orłem, sponsonie i dziobie: proste i schodkowe linie przez płyty, których sprite nie przecina.
2. **Kraty**: kratki / radiatory (`vent`) i wrota ładowni — ostre prostokąty (`sdBox`), sprite TN ma fazy 45°.
3. **Rogi sylwetki** bez ścięć tam, gdzie sprite je ma (nos klina, róg sponsonu).
4. Wszystko poza skorupą zamknięte — sprite pokazuje maszynownię za wieżą i kanał osi.

## Co zmieniłem

- **Preset Bellatora**: skorupa `{ rhythm: 'wzor', clip: true }`, `panels` 0; otwarcia (klocki-wycięcia poziomu 1)
  tylko na wnętrze sprite'a — maszynownia za wieżą (2 klocki), kanał osi (2 klocki, tylny ze ściętymi rogami);
  ścięcia rogów sylwetki: wycięcie ramy obrócone o 45° na nosie klina (12 j.) i rogu sponsonu (8 j.); wnęka
  przyłącza zbiornika paliwa jako otwarcie z lustrem (wnęka generatora była tylko po jednej burcie); nadbudówki bez
  szczelin (`gap: 0`) z 3 rowkami-szwami (wieża, dziób); `modCh` 10; cztery klocki dosunięte na styk.
- **Generator (opcje, domyślnie wyłączone — inne okręty bez zmian, sprawdzone w Node i testem)**:
  `shell.clip` (`clipShellGrooves`, `hullDesignShell.js`: rowki rytmu dzielone na krawędziach nadbudówek, wpust —
  różnica wielokątów, zamknięta pętla na odsłoniętej skorupie) i `design.modCh` (kompozytor: `sdChamBox` — ścięcie
  rogów krat i wrót ładowni, ≤ 0,6 krótszego boku; 0 → ten sam `sdBox`).
- Bez zmian: sylwetka (IoU alfy 0,923), gniazda, systemy, mostek, sieć (`pipeNetworkCheck` 0, przyłącza paliwa
  widoczne), rama w jednej bryle.

## Co dalej odstaje od sprite'a

- Kanał osi: sprite ma tam rząd zatok maszynowni z rurami, kreator — wrota ładowni (slot systemu z gry, stały).
- Pokrywy wyrzutni rakiet (gniazda z gry) to kwadraty z krzyżem; na spricie w tym miejscu jest okrągły pierścień.
- Duże płyty klina i sponsonu gładsze niż na spricie (sprite ma gęstsze, urwane linie paneli).
- Obwódka wokół otwarcia maszynowni idzie schodkiem (odległość ośmiokątna od rogów otwarcia).

## Połączenie z mostkiem VII drednota (2026-11-22)

- Gałąź scalona z `main` i `claude/drednot-mostek-9863eb` bez konfliktów; reguła `kreator-kadlubow` odchudzona do
  ~42 300 znaków (szczegóły Stoczni i palet → `docs/KREATOR-KADLUBA.md` § „Stocznia — szczegóły dema”).
- `clip` włączony na drednocie (decyzja orkiestratora); nadbudówki dla `clip` obejmują też gniazda mostka (bryły
  'rect', ośmiokąt ze ścięciem). Poprawka: różnica wielokątów zależy od obiegu — pętle rytmu mają obieg ujemny,
  przez co przycięte wpusty ginęły (Bellator w 7ca48ecf tracił 4 z 5 wpustów); teraz obieg wyrównany, test pilnuje
  powierzchni wpustów poza nadbudówkami. A/B drednota: `.tmp/kreator/polaczenie/plansza-drednot-{caly,mostek,skrzydlo}.png`.
