# Pamięć gry poza stroną (2026-12-25) — W TOKU

Zasady dla kodu: reguła `pamiec-gry`. Cel użytkownika: „Gra powinna zabierać 7gb maks”. Gałąź `claude/pamiec-7gb-da716a`, baza `main` af671edf.

## Stan
Zrobione w kodzie, zmierzone na starcie w porcie (commitów sprzed fb7e64c9 nie scalać, gra na nich nie wstaje):

| Co | Gdzie | Spodziewane, z audytu 24.12 |
|---|---|---|
| Moduły shaderów tylko na czas budowy pipeline'u | `src/3d/pamiecKarty.js` | 1,5 GB RAM-u procesu karty (zmierzone w próbie audytu) |
| Wysyłki w porcjach, mapy planet czekają na kartę | `pamiecKarty.js`, `mapyPlanet.js` | do ok. 1 GB pamięci wspólnej w obu procesach (wyliczone) |
| Cele ekranowe, cienie ruin, barwa mapy cienia, atlas wydobycia | `core3d.js`, `cienMiasta.js`, `minedRocks.js` | ok. 0,3 GB karty przy 1080p (wyliczone) |
| Mapy planet w BC7, F2, domyślnie wyłączone | `src/3d/mapyBc7.js` | 853 → ok. 340 MB karty przy planecie; decyzja użytkownika |

Pomiar „przed” (audyt, RAM po starcie): karta 3,4 GB, strona 5,9 GB; cudza próba 25.12: 10,9 GB razem. Szczyt przy ładowaniu nieznany.

## Pomiary w grze (25.12, 11:42–12:11)

Start w porcie, 1920 × 1080, limit 60 klatek, ta sama wersja kodu z łatami i bez (`?pamiecKarty=0`), 20 s po odsłonięciu, porcje po 4 MB. Dane strony jeszcze stare.

| [MB] | Bez łat | Z łatami |
|---|---|---|
| Proces karty: RAM / bez stron wspólnych / prywatna | 3040 / 1958 / 8956 | 1234 / 843 / 7511 |
| Pamięć wspólna: proces karty / strona | 1776 / 1074 | 1513 / 812 |
| Proces strony: RAM / prywatna | 4976 / 6296 | 6271 / 6279 |
| Cała gra: RAM | 8276 | 7786 |

- Sumy RAM-u nie wolno tu porównywać: przy ładowaniu bez łat zostało 187 MB wolnego RAM-u i Windows wypchnął część strony na dysk (prywatna jest ta sama, RAM o 1,3 GB
  mniejszy). Pewny jest proces karty: −1,8 GB RAM-u i −1,4 GB prywatnej. Trzy inne starty z łatami dały 8,26–8,31 GB na całą grę.
- Szczyt ładowania z łatami: 8,5 GB RAM, z tego 6,6 GB strona. Pipeline'y w klatce 0, błędy 0, `gpuMs` 1,1 wobec 1,5.
- Moduły: 774 zbudowane, 10 drugi raz.

Pusta strona, ile pamięci wspólnej przybywa po wysłaniu 128 MB: zapisy po 1 MB — 15 MB, po 4 MB — 128 MB, jeden zapis 128 MB — 128 MB. Kolejne wysyłki biorą już te same
kawałki. Stąd porcja 1 MB dla zapisów (128 MB trwa wtedy 0,13 s zamiast 0,05). Obraz: pas kosztuje kartę 2,5 ms bez względu na wielkość, więc 4 MB.

BC7, proces karty (prywatna): start 7,45–7,64 → 6,52 GB, przy Marsie 7,89–8,05 → 6,66 GB. Obraz z niskiej orbity (0,1 promienia): od pełnych map różni się o więcej niż 8 / 255
0,27% pikseli przy Ziemi i 1,05% przy Marsie (dwa przebiegi pełnych map: poniżej 0,01%). W powiększeniu 4 : 1 widać na Marsie matowsze kolorowe krawędzie małych kraterów:
tryb 6 ma jedną linię barw na blok. Stąd opcja „bez barwy”.

## Zostało

1. Gdy odchudzona strona (`claude/miasto-rozrywki`) wejdzie do `main`: włączyć `main`, zmierzyć port, Palma Nova, przejazd koleją i planetę, do reguły dopisać `src/gra/pamiec.js`.
2. Szczyt ładowania: pliki dwunastu okrętów (226 MB) leżą naraz na stronie i w kopii dla workera (`src/gra/okrety.js`, `fizykaZdalna.js`), po scaleniu `claude/kolizje-ringu`.
3. Pełne testy, nowy próg w `dema/rdzen-cdp.js` (`_pamiec`, dziś 11 GB) ze zmierzonego szczytu.

Zostaje poza tą gałęzią: dawna mgławica `assets/nebula.webp` (83 MB karty, `planet3d.assets.js` ma cudze niezapisane zmiany), hala K-7 wczytywana przy imporcie (28 MB strony).
