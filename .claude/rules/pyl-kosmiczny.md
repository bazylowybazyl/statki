---
paths:
  - "src/3d/dust/**"
  - "src/gra/pyl/**"
  - "tests/pylSwiata.test.mjs"
  - "tests/spaceDust.test.mjs"
---

# Pył kosmiczny — wrażenie lotu

> Reguła obszaru (podział AGENTS.md, 2026-10-19). Claude Code wczytuje ją sam, gdy czytasz albo edytujesz plik pasujący do `paths`. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Odnośnik „§ X” = nagłówek sekcji w tej albo innej regule (`grep -rn "## X" .claude/rules`). Nową wiedzę o obszarze dopisuj tutaj: stan i zasady w czasie teraźniejszym, historię i wyniki pomiarów — do `docs/`.

## Nowa gra: pył 3D (`Core3D.jedenSwiat`, 2026-12-14 — `pylSwiata.js`, `pylSwiata3D.js`, `src/gra/pyl/`)

- Po co: niebo nowej gry jest NIERUCHOME (reguła `niebo`, § „Nowa gra: niebo nieruchome”) i płaskie warstwy gwiazd są
  wyłączone, więc poza dyszami nic nie zdradzało ruchu okrętu. Pył nowej gry to drobiny, które STOJĄ W ŚWIECIE wokół
  okrętu i mijają kamerę z prawdziwą paralaksą perspektywy (bliższe szybciej), a przy dużej prędkości wydłużają się
  w smugi. Nie ma w nim przesuwania nieba ani warstw z udawaną paralaksą. Przyjęty charakter (uwagi użytkownika
  2026-10-05): w spoczynku prawie niewidoczne, smugi dopiero w ruchu, bez agresywnej gęstości; ślad za rufą — odrzucony.
- CO WZIĘTE, CO WŁASNE: wzięty jest wariant kamer 3D pyłu starej gry (sekcja niżej, „KAMERY 3D”) — sześcian drobin
  wokół kamery zakotwiczony w świecie (fract(kamera / C) na CPU w double; shader dostaje położenie względem kamery,
  więc okręt miliony j. od startu nie wnosi dużych liczb), oktawy kontenera z wagami (gęstość w kadrze stała przy każdym
  zoomie), zanik przy kamerze i przy brzegu sześcianu (zawinięcie na przeciwną ścianę przy widoczności 0), graf
  wierzchołków `createSpaceDust3DVertex` i wspólny fragment, tablica uniformów w tym samym układzie (lustro
  `dust3DMoteRel`). Własne (`pylSwiata.js`):
  - SMUGA Z PRĘDKOŚCI OKRĘTU, nie kamery: ogon = gdzie drobina była `shutter` temu względem okrętu, rzut kamerą klatki.
    Obrót, przesuw i zoom wolnej kamery ruszają drobiny w kadrze (paralaksa), ale ich nie wydłużają ani nie rozjaśniają.
  - PUDŁO ROŚNIE Z PRĘDKOŚCIĄ: odległość odniesienia oktaw = max(odległość kamery od celu, prędkość × `boxTime`). W
    hipercruise'ie (20 tys. j/s; przy skali układu ×5 / ×10 odpowiednio więcej) widać pył DALSZY — prędkość drobin
    w kadrze i długość smug mają naturalny sufit, ruch na klatkę zostaje krótszy od smugi (nic nie miga). Twardy sufit
    długości: `streakMaxScreen` (ułamek wysokości kadru).
  - progi jasności i sufit smugi w UŁAMKACH WYSOKOŚCI KADRU (`speedScreen`, `streakMaxScreen`) — ten sam obraz w 900p
    i 1440p; `tuneKadru` przelicza je na piksele dla wspólnego zapisu `writeDust3DUniforms`.
  - GĘSTOŚĆ przełącznikiem: ułamek drobin po randze (waga oktawy × ułamek) — rzadki ⊂ średni ⊂ gęsty, bez przebudowy
    siatki (siatka ma zawsze `free3d.count` drobin na slot).
  - głębia klipu przycięta do [0, 1] (`createSpaceDust3DVertex(…, { clampDepth: true })`): kamera gry ma bliską
    płaszczyznę w 10% odległości od celu — bez przycięcia drobina mijająca kamerę znikałaby na niej skokiem.
- OBRAZ (`pylSwiata3D.js`): jedna siatka instancji w passie gry (warstwa 0, perspektywa, wspólna głębia — okręty i kule
  ciał zasłaniają pył za sobą; pył przed okrętem rysuje się na nim), addytywna, siatka w (0, 0, 0). Strona woła
  `PylSwiata3D.klatka(stan)` (hak `przedRenderem`), krok efektów `Core3D.addFxStep` (`pylSwiata`) pisze uniformy
  i odsłania siatkę. Rozgrzewka: wpis `pył świata (nowa gra)` kamerą perspektywy (`ortho: false`); siatka nie rysuje się,
  póki wpis nie skończy. Światło efektów (`Core3D.fx.grid`) czytane jak w starej grze. POŚWIATY DYSZ NIE MA: okręty na
  szkielecie nie zgłaszają dysz do `EngineFrame` (liczba stożków 0, pętla w shaderze pusta) — do zrobienia razem
  z dyszami szkieletu w `EngineFrame`, nie osobno.
- STRONA (`src/gra/pyl/`, moduł przez haki `src/gra/moduly.js`): `modul.js` — kamera klatki (`t.cam`: oko, odległość
  od celu) i prędkość okrętu z lustra fizyki (osie fizyki = osie sceny) → `klatka`; `stanPylu.js` (czysty) — widoczność:
  zwykły lot, dopalacz, hipercruise — 1; ładowanie skoku gasi z postępem ładowania, skok — 0, rampa wyjścia oddaje pył
  z prędkości (`warpFade` × skala układu), wygładzenie `visTau`. Wygląd skoku należy do modułu napędu.
  Kamera obserwatora na gruncie Planety 21 (Y) ukrywa pył od razu. Powrót do okrętu przywraca
  widoczność z napędu bez zmiany ustawienia gracza.
- PRZEŁĄCZNIKI W GRZE (zasada z `AGENTS.md`: wariant do oceny = przełącznik w grze): „Pył kosmiczny” (`pyl`: włączony /
  wyłączony, domyślnie włączony) i „Pył kosmiczny: gęstość” (`pylGestosc`: rzadki / średni / gęsty), tryb na żywo —
  moduł rejestruje je w `ctx.przelaczniki`, gdy powłoka podaje rejestr; bez rejestru działają `PYL_DOMYSLNIE`
  (`stanPylu.js`). Narzędzia przełączają hakiem `__gra.pyl.ustaw({ wlaczony, gestosc, odRazu })`, nie adresem.
- JEDNO MIEJSCE STROJENIA: `PYL_SWIATA_TUNE` (`pylSwiata.js`) — gęstość (`free3d.count`, `density`), jasność
  w spoczynku (`restAlpha`, `speedScreen`, `intensity`), smuga (`shutter`, `streakMaxScreen`), pudło z prędkości
  (`boxTime`), skok (`warpFade`, `visTau`). Na żywo: `__gra.pyl.strojenie` (+ `przebuduj()` po zmianie `free3d`).
- Sprawdzenie: `node --test tests/pylSwiata.test.mjs` (drobina stoi w świecie, zawinięcie przy widoczności 0, smuga
  z prędkości okrętu z sufitem, pudło z prędkości, gęstość przy zoomie, widoczność z napędu, wpisy przełączników, moduł
  tylko w nowej grze, WGSL w Node); gra: `node scripts/webgpu/gra-zrzuty.mjs --sceny pyl --out .tmp/pyl-3d
  [--rozm 5120x1440]` — pary zrzutów z pyłem i bez (`*-para.png`), piksele zmienione między klatkami lotu, obrót
  wolnej kamery (smuga 0), skok, koszt; liczby w `raport.sceny.pyl` (`--pylTylko koszt` — sam pomiar kosztu, 40 próbek).
  Pomiary z dnia wpięcia (piksele ruchu z pyłem i bez, drobiny w kadrze, koszt GPU poniżej szumu pomiaru):
  `docs/nowa-gra/PYL-3d-2026-12-14.md`. Pomiar ruchu rób z dala od pasa i skał bliskich Ziemi (tło ma tam własny gaz).

## Pył kosmiczny — wrażenie lotu (2026-10-05, `src/3d/dust/`) — pył starej gry (warstwy paralaksy), dema i wzory

- Po co (zgłoszenie użytkownika: „nie czuć, że statek leci, zwłaszcza przy przybliżeniu”): w pustce jedynym odniesieniem były mgławica (paralaksa 0,02 — stoi) i gwiazdy w płaszczyźnie gry (przy zoomie 0,45 ~1 „szybka” gwiazda w kadrze). Pył = drobiny w warstwach PARALAKSY p (przesuw na ekranie = −p × ruch kamery × zoom; 0,36 / 0,6 / 1 / 1,45 pod kadłubami w passie ortho, z = −12, test głębi; 2,3 — rzadkie, rozmyte, w passie FG nad wszystkim), w ruchu SMUGA wzdłuż prędkości na ekranie (migawka `shutter`, głowa jaśniejsza) i jaśnieją (w spoczynku `restAlpha`).

- OKTAWY ZOOMU: warstwa = dwa sloty (parzystość oktawy), wzór o kontenerze C0 · 2^k z wagami z log2 (kapelusz) — gęstość w kadrze stała przy każdym zoomie (~135–155 drobin), wzór się nie powtarza w kadrze; oktawa k zawsze w slocie k & 1 (bez przeskoków — zmiana oktawy przy wadze 0). Położenie wzoru = fract(kamera / C) liczone na CPU w double (świat 5–10 mln j.), shader dostaje ułamek i kontener w px.

- Obraz (`spaceDust3D.js`, TSL): kwad instancji liczy piksele kadru wprost (głębia i w z rzutu początku siatki — siatka stoi w 0, 0, `frustumCulled = false`; obrót kadru — hipercruise: wzór drobin i kierunek smug obracane do osi ekranu uniformem `G4.yz` = (cos, sin roll), kąt z kamery ortho passa, kontener oktaw z pudła obróconego kadru; lustro CPU `dustMotePx` zwraca punkt w osiach sceny przed obrotem), siatki 'ortho' i 'fg' na jednym grafie wierzchołków, wszystkie trzy na wspólnym fragmencie (te same varyingi), ONE/ONE z alfą = max(rgb). Uniformy (tablice vec4 `spaceDust` / `spaceDust3d`) pisze hak `Core3D.addPassHook('ortho')` z kamerą TEGO renderu (podzielony ekran: dwa widoki; prędkość kamery per widok z `frame()` — kamera BEZ wstrząsu, w pauzie dt = 0 — smugi stoją). Słońce: `sunShadeUnlit` (cień planety, mrok pola); światło efektów: drobina czyta `Core3D.fx.grid` w wierzchołkach (błyski luf, trafienia, wybuchy, reflektory w pasie) z sufitem `DUST_LIGHT_CAP`.

- POŚWIATA DYSZ (druga prośba 2026-10-05): stożek światła za gromadą dysz MAIN okrętu (najwyżej `DUST_PLUME_CAP` = 16 najjaśniejszych i najbliższych, `writeDustPlumes` → pętla `plumeLight` w wierzchołkach) rozświetla drobiny barwą `light` palety silnika; moc = moc strugi po rampie × widoczność maskowania (dopalacz jaśniej, ukryty okręt nie świeci). Źródło: `EngineFrame` (`src/3d/engineFrame.js` — dysze MAIN klatki per okręt, pisze `EngineVfxSystem`: `begin` / `beginShip` / `nozzle` / `endShip`; tylko okręty, których dysze się rysują). Nowy efekt „za silnikami” czyta tę listę, nie liczy dysz drugi raz. Strojenie `SpaceDustTune.plume`.

- KAMERY 3D (K, free3d): pass ortho rysuje kamerą perspektywy ze wspólną głębią — wtedy siatka 'free': drobiny w SZEŚCIANIE wokół kamery (`buildDust3DInstances`, `writeDust3DUniforms`: oktawy z odległości kamery od celu `viewDistance`, zanik przy kamerze i przy brzegu sześcianu), obrót kamery bez przesunięcia (`cameraViewMatrix × (pozycja względem kamery, 0)`), smuga = rzut drogi drobiny względem kamery w migawce, promień rośnie ku kamerze (bliskie — miękkie). Prędkość: położenie kamery perspektywy (`frame()` — `step3`). Strojenie `SpaceDustTune.free3d`; rozgrzewka wpis `pył kosmiczny (kamery 3D)` (`ortho: false`).

- Gaśnie: zoom < `zoomFade` (widok strategiczny), prędkość kamery > `speedFade` (warp ma ośrodek „Nurt”), `WARP_STARS.stretch` (ładowanie skoku); skok kamery > `cutScreens` kadrów na klatkę = cięcie (teleport) bez smug. Opcja menu Grafika → „Pył kosmiczny” (`OPTIONS.spaceDust`, `sc_space_dust`). Strojenie na żywo: `window.SpaceDustTune` (warstwy — po zmianie `SpaceDust3D.rebuild()`; rozmiar tablicy uniformów stały: `DUST_MAX_LAYERS`). Rozgrzewka: wpis `pył kosmiczny`. Koszt: 2 rysunki z góry, 1 w kamerach 3D. Ślad za rufą — odłożony (użytkownik zrobi własny na compute).

- KAMERA POCHYLONA (audyt efektów 2026-12-03, etap 3): pion piksela drobiny i pion prędkości smugi × cos(tilt) (gałąź `If(G4.w > 0)` — G4.w = cos przy pochyleniu, z góry 0: obraz bit w bit; `view.tilt` z `cameraTilt` kamery gry, podzielony ekran 0), kontener oktaw liczy kadr w płaszczyźnie (pion / cos). Warstwa p = 1 jedzie w kadrze razem z okrętami, warstwy p ≠ 1 traktowane jak płaszczyzny równoległe (paralaksa p × ruch płaszczyzny gry w obu osiach); światło siatki i poświata dysz czytane w punkcie płaszczyzny pod drobiną. Przy pochyleniu w kadrze ~30% więcej pyłu (płaszczyzna widziana skośnie, 1/cos) — zostawione, do oceny na obrazie. Lustra `dustMoteScreenPx`, `dustSlotScreenVel`; `stats.tiltCos`.

- Testy: `tests/spaceDust.test.mjs` (lustra CPU shadera `dustMotePx` / `dust3DMoteRel` / `dustPlumeLightCpu`, ciągłość przy zoomie, kotwica w świecie, gęstość, stożki dysz, sześcian 3D, WGSL w Node), `tests/engineFrame.test.mjs`; w grze: `node scripts/webgpu/pyl-gra.mjs [--zoomy 0.2,0.45,0.9] [--seria 36] [--kamery 0] [--pas 0]` (postój / 500 j/s / dopalacz, A/B bez pyłu i bez poświaty dysz, błysk, ogień, kamery 3D z A/B pościgu, pas, Ziemia, pipeline'y synchroniczne pyłu — ma być 0).
