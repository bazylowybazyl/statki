---
paths:
  - "src/gra/duzyUklad.js"
  - "src/gra/mapaUkladu.js"
  - "src/gra/planeta21/planetyLotu.js"
  - "tests/duzyUklad.test.mjs"
  - "src/3d/planet3d.assets.js"
  - "scripts/webgpu/uklad-gra.mjs"
---

# Układ dużych planet (nowa gra, przełącznik F2 „Układ Słoneczny”)

> Reguła obszaru. Podróż, trasy i skok w 3D: reguła `naped-gry`; lądowanie i teren: `planeta-seamless`, `mars-proba`, `ziemia-proba`,
> `regolit`; ring z klocków Terra Novy: `ring-terra-nova-21`. Pomiary: `docs/nowa-gra/UKLAD-duzych-planet-2026-12-22.md`.

## Stan i zasady

- Zlecenie użytkownika (2026-12-22): „zespawnuj sesje do powiekszenia i dopasowania ukladu slonczenego z planetami 21 - skoro
  sa duze rtzeba przebudowac uklad”. Liczby i pomiary: `docs/nowa-gra/UKLAD-duzych-planet-2026-12-22.md`.
- DOMYŚLNY ŚWIAT GRY (decyzja użytkownika 2026-12-22: „planety 21 - nowe - musza byc jako domyslne,w raz z nowym ringiem terra
  novy”). TYMCZASOWY przełącznik `ukladPlanet` (`przeladuj`): `duzy` (domyślny) / `dzisiejszy` (dawny układ z małymi planetami,
  jedyny z Planetą 21 i ringami „Halo”). Wybór leży w polu `ukladPlanet.duzeDomyslne`, więc zapis sprzed tej decyzji nie cofa gry.
  Usunięcie dawnego układu z gry czeka na słowo użytkownika.
- NARZĘDZIA ze scenami ustawionymi pod dawny układ (`gra-zrzuty.mjs`, `mars-gra.mjs`, `ring21-*.mjs` i inne) mają w adresie
  `ukladPlanet=dzisiejszy`. Późniejszy parametr wygrywa, więc `--query ukladPlanet=duzy` sprawdza w nich świat domyślny. Grę tak, jak
  startuje u gracza, otwierają `uklad-gra.mjs` i `electron-gra.mjs --tryb dev` (bez parametrów adresu).
- PROPOZYCJE SESJI, NIE DECYZJE UŻYTKOWNIKA (przyjęte jako punkt wyjścia, użytkownik się do nich nie odniósł): pomniejszone
  olbrzymy, wielkość Słońca, Mars bez ringu, Planeta 21 poza Układem Słonecznym. Jego decyzje na dany temat zastępują ten wpis.
- JEDNA TABELA: `CIALA_DUZE` w `src/gra/duzyUklad.js` (promień, granica powietrza dla tras, strefa, orbity księżyców). Skaliste
  i Luna w prawdziwej wielkości (z `CIALA_LOTU`), olbrzymy pomniejszone do pierwiastka trzeciego stopnia stosunku do Ziemi, Słońce trochę
  większe od Ziemi. Obraz, trasy, AI, radar, cień ciał i pas czytają ją przez `p.ladowanie` planety (nazwa z czasów jednej
  planety w skali lotu); księżyce w `p.ksiezyce`, Luna jest wpisem w `uklad.planets`. Nowe ciało albo inny promień — wiersz
  tabeli, nic więcej.
- SKALA ORBIT ×600 (`SKALA_DUZEGO_UKLADU`, decyzja użytkownika 2026-12-23: „"naturealnie" byloby zeby byly male z daleka i jak
  dolatujesz to sie powiekszaja”, potem „Od razu 10 razy” zamiast dawnej ×60). Z orbity jednej planety każda inna ma poniżej 5°
  (test), znad Ziemi zwykle 0,3–2°. `najmniejszaSkala()` to dolna granica z tabeli, przy której pierścienie zajęte przez sąsiednie
  ciała z księżycami są rozłączne dla każdego ziarna. Nowe ciało albo dalszy księżyc nie może jej podnieść ponad 600.
- LUNA krąży na 20 promieniach Ziemi (1,6° na niebie). Prawdziwe 60 promieni nie mieści się między Wenus a Marsem.
- DOLOT (`NAPED.dolotTau` 1,5 s w `src/okrety-szkielet/naped/automat.js`): skok, który kończy się przy ciele z `ladowanie`, leci
  najwyżej z prędkością odległość od środka / 1,5 s, więc tarcza rośnie od 3° do 90° przez ponad 4 s (test `podroz3D`), a nie w ostatniej chwili.
  Ciało, znad którego okręt rusza, nie zwalnia. Ręczny „Swobodny lot” pod O jest niezależny od skali układu
  (`HIPER_RECZNY`, reguła `naped-gry`). Tylko wariant „Dawny” ma przy planecie najwyżej ×60 tabeli i rośnie do ×600
  z odległością (`_skalaHiperu`).
- GŁĘBIA DALEKICH CIAŁ (`src/3d/glebiaCial.js`). Przy ×600 jeden krok 24-bitowej głębi bywa większy od planety, więc dwa ciała na jednej
  linii wzroku miały tę samą głębię i wygrywało dalsze. `kolejnoscCial` w `planet3d.assets.js` co klatkę znajduje takie pary i daje bliższemu
  ciału stałą głębię 12 kroków przed dalszym (chmury i powłoki leżą 4 kroki przed swoją kulą, dysk pierścieni 6, a rzut gubi do 1,7 na siatkę). Reszta zostaje przy prawdziwej głębi, więc ring i okręty zasłaniają się z planetą jak dotąd.
  Nowa siatka rysowana na kuli ciała (powłoka, dysk) → materiał przez `zGlebiaCiala` i siatka na liście w `przygotujGlebieCial`, z innego modułu
  `dolaczDoCiala(id, siatki)`. Podmiana materiału po starcie świata (Wenus w `planeta21/obraz.js`) → `zGlebiaCiala` na nowym materiale. Test `glebiaCial`.
- KSIĘŻYCE URANA (`rownik` w tabeli) krążą w płaszczyźnie jego równika, prawie pionowo, za pierścieniami (2,15–2,35 R). Mają `z`, a do zasięgu
  ciała liczy się ich odległość w płaszczyźnie gry (`rzut`).
- TEREN mają wszystkie ciała z `PLANETY_LOTU` (Mars, Ziemia, Merkury, Luna) w jednej grze, bez przeładowania. Pozostałe rysują
  się jako kule w prawdziwej wielkości, bez gruntu i zderzeń. „Lot planetarny” wybiera tu tylko ciało i miejsce startu, bez
  wyboru Ziemia. Planety 21 i ringów „Halo” w tym układzie nie ma.
- RING TERRA NOVY I START GRY (decyzja użytkownika 2026-12-22: „start przy ringu terra novy”). Ring stoi 350 km nad Ziemią zawsze,
  także przy starcie nad inną planetą: `p.ringTN` Ziemi (`ringZiemi` w `duzyUklad.js`) to plan `planOrbity21` z promieniem Ziemi, resztę
  robi moduł stoczni jak nad Planetą 21 (reguła `ring-terra-nova-21`). Gra zaczyna się przed bramą G0001, dziobem do wlotu. Miejsce
  startu zmienia F2 „Ring Ziemi — miejsce startu” (`PODEJSCIE_ZIEMI`, zapis `podejscieC.duzaZiemia`), F9 je powtarza. Start nad gruntem
  z „Lot planetarny” zostaje nad planetą (`startPrzyRingu`). Kukły i początek fizyki są 50 km za bramą (`miejsceStartu`). Ściany ringu są twarde (reguła `kolizje-ringu`).
- TRASY I RING: cel „Ring Terra Novy” to punkt 18 km od osi kanału przed bramą G0001, po przylocie automat ustawia dziób do bramy (`kurs` celu). Trasa, która zaczyna się i kończy poza ringiem, omija
  go w całości (`ringZew`, `kuleTrasy`). Dolot na Ziemię kończy się 350 km nad płaszczyzną ringu (`nadRingiem`, `punktPrzyCiele`), więc mija
  ring górą i zostawia go w kadrze. Z wnętrza ringu skok wychodzi wprost przez zabudowę, jak nad Planetą 21.
- WYMIANA (`src/gra/planeta21/wymiana.js`, czysta, i `modul.js`): dane terenu (karta i RAM) ma najwyżej jedna planeta, cel podróży
  albo najbliższa. Pole liczy `pole.worker.js` od TRAVEL TO, stara planeta oddaje pamięć, gdy okręt i kamera są nad jej strefą
  lotu, nowa wchodzi po jednej teksturze na klatkę, na końcu do fizyki (rozkaz `planeta21`; `null` zdejmuje strefę). Bez danych
  rysuje się sam glob. Tablice pola to SharedArrayBuffer, bez kopii do workera fizyki.
- MAPY GLOBÓW (reguła `planety`, „Pamięć map”): pełne ma tylko planeta, przy której jest oko, i cel podróży, reszta ma 4096 albo 2048 px. Dane terenu
  wchodzą w skoku, więc wypiek pogody w `wczytaj` czeka na pełną mapę chmur (`mapyPlanet.trzymaj`). Nowa planeta z mapami nic nie dokłada do startu.
- SHADERY WSZYSTKICH PLANET powstają na ekranie ładowania, z opisu pola bez danych: `opisMarsa`, `opisZiemi`, `opisRegolitu`
  (`PLANETY_LOTU[id].opis`). Shader poznaje jeziora, rzeźbę i pogodę po obecności tablic, więc nowe pole planety albo tablica,
  od której zależy graf → także w opisie (test porównuje opis z prawdziwym polem). Nowa tekstura z danych planety → lista
  `tekstury` sceny z `wczytaj` / `zwolnij`, dane do niej liczy `daneKarty.js` w workerze.
- RZECZ PRZY OKRĘCIE ALBO W ROZMIARZE EKRANU (chmury na ekranie, głębia i barwa gruntu, części przy Atlasie, widok atmosfery w materiałach okrętów) jest
  jedna na wszystkie planety: `wspolne.wez(nazwa, utworz)` z `wspolneDlaPlanet()` (`dema/planeta-seamless/profil.js`). Osobna na
  planetę mnoży pamięć przez cztery, a materiał okrętu czytałby tylko pierwszą. Różnica między planetami = uniform, który
  ustawia `wspolne.ustaw(profil, R)` przy wczytaniu, nie stała w grafie. Uniform na OBIEKCIE planety (macierz kamery) wskazuje ten z pierwszej
  z nich, więc następne muszą pisać do tego samego obiektu (`widokLokalny` w `scenaPlanety`; inaczej niebo Marsa liczyło się z kamery Ziemi).
- SŁOŃCE W ZERZE świata (`zbudujUklad(…, { srodek: 0 })`) — najmniejsze liczby dla float32. Kod nie może zakładać dodatnich
  współrzędnych ani Słońca w środku `worldSize`.
- PAS: `uklad.pas` (`fieldConfig`, `familyConfig`, `lightConfig`) powiększa pola i siatkę cienia razem z układem. Bez tego liczba
  pól rośnie z kwadratem skali i ładowanie trwałoby minuty. Kopia pola i cienia w obrazie bierze te same nadpisania ze świata
  pasa (`fieldArgs`, `world.lightConfig`).
- SKAŁY PASA omijają każde ciało w skali lotu, także w dzisiejszym układzie (`strefaBezSkal`, promień z atmosferą).
- `SWIATLO_SLONCA.przyCiele` jest jedno na grę: w tym układzie pisze je tylko planeta, która ma dane.
- Sprawdzenie: `node --test tests/duzyUklad.test.mjs tests/podroz3D.test.mjs tests/wymianaPlanety.test.mjs` (400 ziaren bez nachodzenia, ring i podróże poza nim; z `HULLFALL_TESTY_DLUGIE=1`
  400 miejsc nad Marsem i wszystkie pary ciał), gra: `node scripts/webgpu/uklad-gra.mjs [--sceny start,ring,ciala,podroze,ladowania,namiar] [--cele mars,luna,start]`.
