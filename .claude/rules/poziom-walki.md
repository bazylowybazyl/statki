---
paths:
  - "src/okrety-szkielet/horyzont.js"
  - "src/okrety-szkielet/poziom.js"
  - "src/okrety-szkielet/lotPlanetarny.js"
  - "src/okrety-szkielet/lot.js"
  - "src/game/planeta21/uklad.js"
  - "tests/odlotPoziom.test.mjs"
  - "scripts/webgpu/odlot-gra.mjs"
---

# Odlot z planety, horyzont i poziom walki

> Reguła obszaru. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Stery, obrót z dysz i podróż: `naped-gry`; AI: `ai-gry`; myśliwce: `mysliwce-gra`.

- Decyzja użytkownika (2026-12-26) o eksploracji i płaszczyźnie gry: ani pełne 3D bez poziomu, ani start, który zawsze ciągnie na
  płaszczyznę. PŁASZCZYZNA IDZIE ZA OKRĘTEM: przy planecie poziomem jest jej horyzont, przy ringu jego pokład, w pustce wysokość gracza.
  Bez przełącznika („bez przelącznika”).
- HORYZONT (`src/okrety-szkielet/horyzont.js`, czysty) to stan w czasie, nie funkcja wysokości. `t` = 1: góra od środka planety, 0: oś Z.
  Do 310 km (`KRES`) obowiązuje planeta, wyżej horyzont obraca się najwyżej 14°/s, ale STOI, dopóki pilot trzyma R albo F, więc R prowadzi
  od planety z każdej szerokości. W skoku obrót trwa 2,5 s, a przy dolocie idzie za wysokością. Lot planetarny (`przygotujLot`) trwa
  nad `KRES`, dopóki `t` > 0, więc przejście nie zmienia osi ani prędkości. Kadłub w poziomie obraca się z horyzontem, a na ciągu
  z podniesionym albo opuszczonym dziobem leci prosto (`trzymajKierunek`). Kamera bierze ten sam `t` z migawki (`fiz.horyzontStan`,
  `ustawKamerePlanety`), z interpolacją między krokami. Nowy kod przy planecie: `bazaLotu(…, t)`, nie sama wysokość.
- KRAWĘDŹ SZEROKIEGO RINGU (użytkownik 2026-12-28: „problemy z przejsciem na nowy ring wierzchem do ziemi”). Kto schodzi z portu poziomo, przechodzi przez krawędź razem z poziomem także na ciągu (`H.krawedz`),
  dziobem wzdłuż lądu, a nie wycelowany w Ziemię. Strzałka dziobu oddaje mu kierunek. Z powrotem (`H.wraca`) okręt na ciągu leci prosto nad port, bo obrócony z poziomem wszedłby w jego burtę. Test `tests/ringSzerokiKamera.test.mjs`.
- Ręczny hipercruise „Swobodny lot” korzysta ze zwykłego horyzontu pilota, również z zatrzymania obrotu pod R/F.
  W kroku kinematycznym prowadzi kadłub przez `obrotHipera`, przy wyjściu oddaje lokalne kąty regulatorowi (reguła `naped-gry`).
- PĘD ODLOTU (`pedOdlotu` w `lot.js`, `s.ped`): prędkość wyniesiona znad planety zostaje, dopóki okręt jest na ciągu (W). Puszczony gaz
  wytraca ją tempem `PION.trzymaj`, osobno w poziomie i w pionie. Model lotu nigdy nie tnie prędkości w jednym kroku, także pionu
  ponad `PION.maks`.
- GRACZ NIE MA GRANICY WYSOKOŚCI. `LOT_3D.granicaZ` (±1000 j.) wiąże tylko NPC, liczona od poziomu walki.
- POZIOM WALKI (`src/okrety-szkielet/poziom.js`, `sc.poziom`, w lustrze `fiz.poziom`): do 1000 j. od płaszczyzny ringu i orbit jest nią
  ona sama, dalej wysokość gracza (powrót od 800 j., nad ringiem zawsze pokład). Od niego liczą się NPC, myśliwce (`zRef`), radar
  i kreski. NPC dalej niż 60 km od gracza trzyma swój ostatni poziom (`poziomOkretu`). `sc.zStartu` zostaje stały: od niego liczą się
  kule, trasy i ściany ringu. Nowa rzecz, która mierzy „nad / pod” w walce, bierze `poziom`, w podróży `zStartu`.
- HOME, powrót na poziom ringu (prośba użytkownika 2026-12-21: „potrzebny jeszcze jeden przycisk — powrót do płaszczyzny gameplayowej”; akcja
  `naped.plaszczyzna`, rozkaz `powrotPlaszczyzny(port)` → `{ wl, powod, podroz?, nazwa? }`). Drugi raz przerywa. Odmowa w skoku, w doku,
  na torze i bez zasilania, z wierszem nad taśmą broni.
  - Dalej niż 3 km i znad planety: zwykła podróż z blokadami TRAVEL TO (137 km, tor, dok, paliwo). `punktPowrotu` (`naped/trasa.js`)
    wybiera bramę ringu Terra Novy, gdy najbliżej jest Ziemia (do 10 jej promieni), inaczej najbliższy punkt płaszczyzny orbit poza ciałami.
  - Bliżej: dysze pionowe (`_powrot`), tempo ≤ `PION.maks`, ≤ √(2 · 165 · d), ≤ 1,2 · d, kadłub się wyrównuje (kąt i przechył 0, kurs
    zostaje). W / A / D / Q / E działają dalej, R / F i strzałki przejmują stery. Tor ringu odstawia okręt samymi dyszami
    (`powrotDoPlaszczyzny(true)`).
- KOKPIT: nad planetą wysokość nad gruntem, poza nią „Od poziomu ringu”.
- NIEZROBIONE: NPC przy planecie dalej mają za górę oś Z, nie horyzont planety. Orbity leżą w jednej płaszczyźnie (`przygotujLot` zakłada
  środek planety na z = 0).
- Sprawdzenie: `node --test tests/odlotPoziom.test.mjs`, w grze `node scripts/webgpu/odlot-gra.mjs [--szer -45]` (odlot, obrót kamery,
  wróg z dala od płaszczyzny, Home; zrzuty w `.tmp/odlot/gra`).
