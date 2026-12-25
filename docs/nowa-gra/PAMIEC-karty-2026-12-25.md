# Pamięć gry poza stroną (2026-12-25)

Zasady dla kodu: reguła `pamiec-gry`. Cel użytkownika: „Gra powinna zabierać 7gb maks”. Gałąź `claude/pamiec-7gb-da716a`, `main` do 1892aaa1 włączony.

## Wynik całej gry (25.12 wieczorem, ostateczny kod)

Jeden przebieg z odchudzoną stroną i nowym interfejsem, 1920 × 1080, limit 60 klatek, odczyt 20 s po ustawieniu miejsca. RAM = suma procesów Chrome; pamięć wspólna strony i karty
(ok. 1,2 GB) liczy się w obu.

| [MB] | Cała gra | Karta | Strona | Prywatna razem |
|---|---|---|---|---|
| Szczyt ładowania (78. sekunda) | 9259–9387 | 3034–3077 | 6109–6209 | 12953–13178 |
| Port, 23 s po odsłonięciu | 6730 | 2270 | 4185 | 10947 |
| Port, ok. 80 s po odsłonięciu | 6268 | 2249 | 3720 | 10508 |
| Palma Nova | 6444 | 2255 | 3888 | 10719 |
| Po przejeździe koleją | 6564 | 2286 | 3977 | 11133 |
| Ziemia, w gryzie | 6577 | 2297 | 3979 | 11292 |

- Cel 7 GB jest spełniony w każdym z czterech miejsc, z zapasem ok. 0,6 GB. Ponad nim jest tylko ładowanie i pierwsze sekundy po nim.
- Pipeline'y w klatce 0, błędy 0, konsola pusta. Klatka 16,8 ms, 95% poniżej 18,7, najdłuższa 20,6.
- Pamięć karty graficznej: 1,3 GB przed startem, 8,3 w grze. Jedna gra trzyma ok. 7 GB z 16.
- Wersja z dzieleniem buforów (usunięta, powód w „Czas ładowania”) miała w tych miejscach 4,5–5,2 GB i 7,7–7,9 GB przy ładowaniu.

Wobec czystego `main`, po dwa wczytania na przemian, port 3 s po odsłonięciu:

| | `main` | Gałąź |
|---|---|---|
| Ładowanie [s] | 69,0 / 77,9 | 67,0 / 68,4 |
| Czas procesora przy ładowaniu [s]: karta / strona | 154,7 / 110,9 i 165,1 / 120,1 | 153,0 / 106,6 i 155,5 / 108,6 |
| Proces karty: RAM / prywatna [MB] | 4355–4493 / ok. 10160 | 2851–2869 / 8110–8141 |
| Pamięć wspólna: karta / strona [MB] | 2432–2624 / 1743–1935 | 1914–1918 / 1225–1229 |

## Czas ładowania

Dzielenie buforów i tekstur z danych na `writeBuffer` / `writeTexture` wydłużało ładowanie i zostało usunięte. Zegary na prototypach WebGPU (jedno wczytanie, sekundy na wątku strony):

| | `writeBuffer` | `writeTexture` |
|---|---|---|
| `main` (three zakłada bufor od razu z danymi) | 0,04–0,06 | 0,2–0,9 |
| Porcje 1 MB | 3,9–5,6 | 4,0–4,6 |
| Porcje 4 MB | 9,4–10,4 | 1,2–2,6 |

Na ekranie ładowania karta buduje shadery i nie odbiera poleceń, więc strona stoi w zapisie bez względu na wielkość porcji. Pomiar na pustej stronie (niżej) tego nie widział, bo karta
nic tam nie buduje. Czasów całego ładowania z różnych serii nie porównywać: ten sam `main` wczytywał się 56–104 s zależnie od tego, co robił komputer.
Zostało dzielenie samych obrazów na pasy: `copyExternalImageToTexture` 0,3–0,5 s wobec 0,4–0,6 w `main`.

## Próg dla kolejki Chrome

Jedna próba potrzebuje w szczycie ok. 8,4 GB wolnego RAM-u (9,4 bez pamięci wspólnej liczonej podwójnie, z serwerem Vite), a po dwóch minutach od startu trzyma ok. 5,5 GB.

- Jedna próba: 10 GB wolnego RAM-u. Przy dzisiejszych 8 szczyt się nie mieści.
- Dwie naraz: ogranicza pamięć karty graficznej. Dwie gry to ok. 14 GB, pulpit i inne programy 1,3–3,4, a karta ma 16,3. Mieszczą się tylko przy prawie pustym pulpicie, więc na razie
  zostać przy jednej. Gdy planety stracą mapy albo próby pójdą w mniejszej rozdzielczości: druga próba przy 10 GB wolnego RAM-u i 8 GB wolnej pamięci karty, najwcześniej 2 minuty po
  pierwszej (bez odstępu 19 GB RAM-u, bo pierwsza próba w chwili sprawdzania jeszcze nic nie zajęła).
- `czekajNaMiejsceChrome` sprawdza RAM tylko przy limicie 1. Samo podniesienie limitu do 2 wyłącza sprawdzanie. Po kwadransie próba rusza też bez wolnej pamięci.

## Stan
Zrobione w kodzie, zmierzone na starcie w porcie (commitów sprzed fb7e64c9 nie scalać, gra na nich nie wstaje):

| Co | Gdzie | Spodziewane, z audytu 24.12 |
|---|---|---|
| Moduły shaderów tylko na czas budowy pipeline'u | `src/3d/pamiecKarty.js` | 1,5 GB RAM-u procesu karty (zmierzone w próbie audytu) |
| Obrazy pasami, mapy planet czekają na kartę | `pamiecKarty.js`, `mapyPlanet.js` | zmierzone: 0,5–0,7 GB pamięci wspólnej w każdym procesie |
| Cele ekranowe, cienie ruin, barwa mapy cienia, atlas wydobycia | `core3d.js`, `cienMiasta.js`, `minedRocks.js` | ok. 0,3 GB karty przy 1080p (wyliczone) |
| Mapy nocy, chmur i wody w BC7 | `src/3d/mapyBc7.js` | decyzja użytkownika z 25.12: kolor zostaje pełny |

Pomiar „przed” (audyt, RAM po starcie): karta 3,4 GB, strona 5,9 GB; cudza próba 25.12: 10,9 GB razem. Szczyt przy ładowaniu nieznany.

## Pomiary przed odchudzeniem strony (25.12, 11:42–12:11)

Start w porcie, 1920 × 1080, limit 60 klatek, ta sama wersja kodu z łatami i bez (`?pamiecKarty=0`), 20 s po odsłonięciu, porcje po 4 MB. Dane strony jeszcze stare.

| [MB] | Bez łat | Z łatami |
|---|---|---|
| Proces karty: RAM / bez stron wspólnych / prywatna | 3040 / 1958 / 8956 | 1234 / 843 / 7511 |
| Pamięć wspólna: proces karty / strona | 1776 / 1074 | 1513 / 812 |
| Proces strony: RAM / prywatna | 4976 / 6296 | 6271 / 6279 |
| Cała gra: RAM | 8276 | 7786 |

- Sumy RAM-u nie wolno tu porównywać: przy ładowaniu bez łat zostało 187 MB wolnego RAM-u i Windows wypchnął część strony na dysk (prywatna jest ta sama, RAM o 1,3 GB
  mniejszy).
- 1234 MB z tabeli to najniższy z sześciu startów z łatami. Pozostałe: 1742, 1957, 1788, 1814 i 1715 MB (dwa ostatnie z mapami BC7); przyczyny odchyłki nie ustalono. Łaty zdejmują więc
  z procesu karty ok. 1,1–1,3 GB RAM-u, a prywatnej 1,3–1,6 GB (7372–7635 wobec 8956, pełne mapy). „Bez łat” zmierzono tylko raz.
- Cała gra z łatami i starą stroną: 7,8–8,3 GB w sześciu startach. Suma „bez łat” jest zaniżona, więc zysku na całej grze ten pomiar nie pokazuje.
- Szczyt ładowania z łatami: 8,5 GB RAM, z tego 6,6 GB strona. Pipeline'y w klatce 0, błędy 0, `gpuMs` 1,1 wobec 1,5.
- Moduły: 774 zbudowane, 10 drugi raz.

Pusta strona, ile pamięci wspólnej przybywa po wysłaniu 128 MB: zapisy po 1 MB — 15 MB, po 4 MB — 128 MB, jeden zapis 128 MB — 128 MB. Kolejne wysyłki biorą już te same
kawałki. Stąd porcja 1 MB dla zapisów (128 MB trwa wtedy 0,13 s zamiast 0,05). Obraz: pas kosztuje kartę 2,5 ms bez względu na wielkość, więc 4 MB.

W grze porcja 1 MB (dwa starty wobec czterech z 4 MB): pamięć wspólna procesu karty 1488–1513 → 1365–1390 MB, strony 787–812 → 681–706 MB. Bez łat było 1776 i 1074. Szczyt ładowania
8,1 GB. Ładowanie trwało 95 s wobec 78 s przy 4 MB, po jednym przebiegu: nie wiadomo, czy to porcja, czy zajęty komputer. Do powtórzenia przy pomiarze całości.

BC7, proces karty (prywatna): start 7,45–7,64 → 6,52 GB, przy Marsie 7,89–8,05 → 6,66 GB. Obraz z niskiej orbity (0,1 promienia): od pełnych map różni się o więcej niż 8 / 255
0,27% pikseli przy Ziemi i 1,05% przy Marsie (dwa przebiegi pełnych map: poniżej 0,01%). W powiększeniu 4 : 1 widać na Marsie matowsze kolorowe krawędzie małych kraterów:
tryb 6 ma jedną linię barw na blok. Stąd opcja „bez barwy”.

BC7 „bez barwy” (noc, chmury, woda), proces karty (prywatna): start 7,37 → 6,79 GB (ten sam kod), przy Marsie 7,89–8,05 → 6,77 GB (pełne mapy mierzone jeszcze z porcją 4 MB, a mapa wody
Marsa mogła się jeszcze wczytywać). RAM-u nie zmienia. Obraz z 0,1 promienia: ponad 8 / 255 różni się 0,012–0,017% pikseli przy Ziemi (szum 0,009%) i 0,032% przy Marsie (szum 0,006%),
a w powiększeniu 4 : 1 różnicy nie widać. Noc nad Ziemią (światła miast) i kadry z 0,02 promienia
też bez widocznej różnicy: najwyżej 0,017% pikseli ponad 8 / 255. Zmierzona wersja kompresowała też kolor Wenus (`venus_atmosphere.jpg`) i połysk Merkurego; stała lista
`KOMPRESOWANE` zostawia je pełne, więc zysk jest odrobinę mniejszy.

## Te same kadry co w `main`

Czysty `main` i gałąź, zegar efektów zatrzymany: Ziemia (dzień, noc, z 0,02 promienia), Mars, Wenus, Neptun, Merkury, Jowisz, Saturn i Luna różnią się najwyżej tyle, co dwa przebiegi
`main`. Uran obrócił się między zrzutami, więc porównany tylko wzrokiem. W porcie i w Palma Nova różnią się przewijane napisy, płomienie i kurz.

Błąd zastany, nie z tej gałęzi: nad ruinami Ziemi potrafi zabraknąć całej dzielnicy. `miasto3D.js: zbuduj` stawia ją w dwóch krokach, a `okolica()` między nimi czyści kolejkę i dzielnicy,
która ma już miejsce, nie dodaje z powrotem. Odtworzone w Node na kodzie z `main`: nieparzysta liczba kroków przed zmianą okolicy gubi 293–560 kwartałów z 49 804.

## Zostało

1. Szczyt ładowania (9,4 GB), jedyne miejsce ponad celem. Pierwszy kandydat: pliki dwunastu okrętów (226 MB) leżą naraz na stronie i w kopii dla workera (`src/gra/okrety.js`, `fizykaZdalna.js`).
2. Mapy planet: bez dalszej pracy. Użytkownik chce planet bez map obrazkowych, jak Planeta 21 (25.12, według sesji „Audyt Planet 21 i Mars”); pilotem jest Ziemia, która ma
   docelowo zająć na karcie do 300 MB zamiast ok. 850. Kompresja nocy, chmur i wody jest rozwiązaniem przejściowym.

Zostaje poza tą gałęzią: dawna mgławica `assets/nebula.webp` (83 MB karty, `planet3d.assets.js` ma cudze niezapisane zmiany), hala K-7 wczytywana przy imporcie (28 MB strony).
