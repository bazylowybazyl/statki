---
paths:
  - "src/data/propaganda*.js"
  - "src/3d/propaganda/**"
  - "src/game/propaganda/**"
  - "src/gra/propaganda/**"
  - "scripts/blender/propaganda/**"
  - "scripts/webgpu/propaganda-*"
  - "dema/propaganda.*"
  - "tests/propaganda*.test.mjs"
---

# Propaganda: ekrany i hologramy w mieście na ringu

> Reguła obszaru. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Ring, bramy G, pałace i montaż: `ring-terra-nova-21`. Porównanie sposobów odtwarzania z liczbami: `docs/nowa-gra/PROPAGANDA-odtwarzanie-2026-12-22.md`.

## Stan

- CIĄGI SĄ W ZWYKŁEJ GRZE (decyzja użytkownika 2026-12-22: „Włącz w grze”): `src/gra/propaganda/modul.js` na liście `MODULY_GRY` zaraz po module stoczni, z którego bierze orbitę, montaż i kierunek Słońca. Działają tylko przy ringu Planety 21 (F2 → „Planeta 21” → „Terra Nova · ring 350 km nad Planetą 21”), przy innym starcie moduł nic nie wczytuje.
- Przełącznik F2 „Ekrany na ringu” (`ekranyRingu`, `przeladuj`, domyślnie włączone) jest TYMCZASOWY: czeka na ocenę wyglądu i kosztu, potem znika.
- Wieże z telebimem i hologramy stawia tylko demo `dema/propaganda.html` (ta sama gra z panelem). Demo podaje `ekranyRingu=wyl`, bo ciągi stawia samo, moduł gry narysowałby je drugi raz.
- Pliki `assets/propaganda` gra czyta ścieżką w biegu, dlatego są na liście `KATALOGI_DANYCH_GRY` w `vite.config.js` (paczka Electrona).
- DECYZJE UŻYTKOWNIKA (2026-12-22): o próbie stylu „sam styl tak moze byc”; o wieżach z telebimem „jako pojedyncz eteleibmy spoko - jednak powinienes wykorzostac sama infrastrukture i wbudowac w nia ekran - przez cala szerokosc hotelu, czy na boku wyrwy transportowej”; o reszcie „przemyslk tez sam gdzie takie miasto by mialo ekrany jako ozdoby”. Nowe ekrany wbudowujemy w bryły ringu, wolno stojących wież nie dokładamy. Ton spokojny i dumny, wojskowy tylko przy alarmie.

## Ciągi ekranów

- CIĄG = jeden obraz idący przez wiele modułów budowli. Dane: `src/data/propagandaCiagi.js` (`CIAGI` — gdzie, `TRESCI_CIAGOW` — co i jak się rusza, `TASMY_FRAKCJI` — hasła). Rozstawienie: `src/game/propaganda/ukladCiagow.js` (czysty, z tych samych wzorów co `przesla21.js` i `metropolia21.js`). Obraz: `src/3d/propaganda/ciagi3D.js`, materiał `materialyCiagow.js`.
- PORT R01 (decyzja użytkownika 2026-12-22, „tak” na ekrany w porcie): od −9460 do +17974 m od R01 ściany kanału są z `r01-kanal.py`, a nie z przęseł orbitalnych. Pas haseł idzie przez port bez przerwy (te same moduły `Gzyms` na głowicach co 946 m i `Zlacze`, pół modułu bez lampy na każdym końcu, bo rytm głowic przesuwa się tam o 473 m). Między żebrami stoi szerszy `Witraz`, na licu dworca nad kanałem `Portal` („Witaj w domu”, wlot i wylot), a na sklepieniu tunelu `Sklepienie` (niebo z miastem i szykiem). Wymiary: `PORT_R01` w danych, zgodne z `r01-kanal.py` i `r01-tunel.py`.
- `dach: true` w `RODZAJE_CIAGU`: nośnik znika razem ze stropem tunelu, który gra chowa przed kamerą z góry (`klockiStoczni3D.przekroj`). Stan stropu podaje `dach: () => bool` z kleju strony.
- MIEJSCA: gzyms na głowicach pylonów po obu stronach kanału (bez przerw przez cały ring), okna między ramionami pylonów (6 przęseł co 20), korona na czole nawisu, elewacje trzech pałaców Arkadii między gzymsami balkonów, sztuczne niebo na podsufitce nawisu, łuki portali G z obu stron, chorągwie na wieżowcach.
- Powierzchnie i ramy powstają w `scripts/blender/propaganda/ciagi.py` z wymiarów źródeł ringu (`r01-orbita.py`, `r01-arkadia.py`, `r01-portal.py`, `nawierzchnia21.js`). Po zmianie tych brył sprawdź dopasowanie: `podglad_ciagi.py` składa moduły ringu i ekrany, trwa kilkanaście sekund. Nic nie wychodzi do toru lotu (|Y| ≤ 1000).
- WSPÓŁRZĘDNA CZYTANIA. Ekran nie ma własnej planszy, tylko metry `r` rosnące w stronę czytania: od strony kosmosu r = s, od strony miasta r = −s. Instancja niesie `r` względem początku sektora oka, resztę (modulo długość taśmy) liczy procesor w double i podaje w uniformach. Nowy ruchomy obraz liczy fazę tak samo, inaczej przeskoczy przy zmianie sektora.
- TAŚMA (`tasma.js`): osiem rzędów haseł w jednej teksturze 4096 × 1024 — pola odległości liter i godła, wybór planszy (granat albo porcelana) i promienie. Zawija się w poziomie, dzięki mipmapom daleki ciąg jest spokojną linią w średniej barwie. Nowe hasło = wpis w danych. `{okret}` przelicza tylko rząd powitania.
- PANORAMA i FLOTA to obrazy z Blendera (`obrazy_ciagow.py`, potem `koduj_obrazy.py`), osobne dla frakcji (`panorama`, `szyk` w danych). Zmiana frakcji podmienia wartość wspólnych węzłów, bez kompilacji. Panorama leży `glebia` metrów za szybą i przesuwa się z kątem patrzenia jak krajobraz za oknem.
- ALARM idzie falą od podanego miejsca (`reakcja({ typ: 'alarm', s })`) przez wszystkie ciągi.
- Moduł bez żebra, pałacu albo bramy w montażu ringu znika razem z nimi.
- Bez ekranów zostają ściany przy hali C (±8980 m) i od strony miasta przy przeładunku M03 (`UkladCiagow.wolne`): zajmują je ich własne okładziny.

## Telebim, wieże i hologramy

- Wieże i spoty czytają kanał wspólnego telebimu (`telebim.js`, `nadawca.js`, `uklady.js`): jeden rysunek do atlasu najwyżej 31 razy na sekundę i tylko wtedy, gdy jakaś wieża jest w kadrze. Ciągi telebimu nie używają.
- Godło nad ekranem wieży to osobny model na frakcję (`Godlo-<frakcja>` w `nosniki.glb`), wybiera je frakcja kanału.
- Hologramy: `HOLOGRAMY` w danych, modele `hologramy.glb`. Flagowiec powstaje z `hologram.py`, strażniczka, planeta z ringiem i godło z `hologramy_tn.py` (postać z Microsoft Rocketbox, licencja MIT, plik źródłowy poza repozytorium). Wysokość bryły idzie w atrybucie instancji `okno`, więc wszystkie rodzaje dzielą jeden materiał. Postać z `przodem: true` nie krąży, tylko kołysze się twarzą do kanału.

## Nowa frakcja albo inne miasto

- Frakcja: wpis w `FRAKCJE_PROPAGANDY` (barwy, krój, godło), spoty, rzędy w `TASMY_FRAKCJI`, godło w `tasma.js`, `telebimTSL.js` i `nosniki.py`. Wzór: `mars_yards`.
- Inny ring: własna lista ciągów i własny układ z metodami `ustaw(sOka)` i `listy`. Obraz nie wie, skąd się wzięły miejsca.

## Pułapki

- `Propaganda3D.start()` nie czeka na rozgrzewkę i moduł gry też nie może: wpis fazy `loading` kończy się po `Core3D.warmup.flush`, a gra woła go po starcie wszystkich modułów. Czekanie w `start(ctx)` zawiesza ekran ładowania bez żadnego błędu. Na `p.gotowe` czekają tylko dema i narzędzia. Wpięcie sprawdzaj pełnym startem `gra.html`, nie włączaniem modułu w działającej grze.
- PODMIANA BUFORA INSTANCJI W BIEGU: three r183 poznaje nowy atrybut po `attribute.id`, a `InterleavedBufferAttribute` numeru nie ma. Bez własnego `id` (`Ciagi3D._miejsce`) rysunek zostaje przy starym, za krótkim buforze, karta odrzuca całą klatkę i obraz gry zastyga BEZ błędu w konsoli. `geometry.dispose()` nie pomaga. Takie błędy widać tylko w zdarzeniu `uncapturederror` urządzenia: studio je wypisuje, w grze trzeba nasłuchać samemu. Strażnik: „Dłuższa lista dostaje nowy bufor” w `tests/propagandaCiagi.test.mjs`.
- Szkło jest jednostronne. Kolejność rogów w `ciagi.py`: od lewego dolnego przeciwnie do ruchu wskazówek zegara, patrząc z przodu. Podgląd w Blenderze pokazuje obie strony i błędu nie zdradzi.
- `RenderTarget` ani drugi materiał nie są potrzebne dla nowego nośnika: wpis w `RODZAJE_CIAGU`, `Lico-` i `Rama-` w pliku modeli, reszta idzie z danych.
- Numer treści jedzie do fragmentu jako liczba zmiennoprzecinkowa: `T.z.add(.5).toInt()`. Samo `toInt()` obcina 0,9999 do zera i ekran szumi.
- W `positionNode` nie wolno użyć `pozycjaWzglOka()` (zależy od pozycji). Odległość od oka bierz z położenia instancji i uniformu `oko`.
- Elewacje pałaców mieszają się z oknami pod spodem i nie ruszają alfy celu (znacznik Słońca). Dalekie modele pałaców mają rzadszy łuk, dlatego szkło z daleka odsuwa się o 11 m.
- Rury instalacji w ścianie kanału wychodzą przed pylony od z = −1590 w dół. Ekran między pylonami kończy się wyżej.

## Jak sprawdzić

```text
node --test tests/propaganda.test.mjs tests/propagandaCiagi.test.mjs
node scripts/webgpu/propaganda-ciagi.mjs --tylko port,kanal,okna,korona,palace,bramy,alarm,koszt
node scripts/webgpu/propaganda-zrzuty.mjs --ujecia dzien,noc,noc-okna,noc-palac,noc-korona
blender -b --factory-startup --python scripts/blender/propaganda/podglad_ciagi.py -- .tmp/propaganda/ciagi [port,kanal,okno,korona,brama,niebo]
```

`propaganda-ciagi` rysuje prawdziwy moduł na bryłach ringu bez miasta (start kilka sekund). `propaganda-zrzuty` uruchamia całą grę (start 2–3 minuty). Rendery Blendera biorą kartę przez wspólną blokadę `gpu.lock`.
