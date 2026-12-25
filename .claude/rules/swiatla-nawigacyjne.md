---
paths:
  - "src/data/shipNavLights.js"
  - "src/3d/tsl/navBlink.js"
  - "src/3d/shipLights3D.js"
  - "src/game/shipLightRuntime.js"
  - "src/ui/shipLightEditorModel.js"
  - "scripts/lampy-nawigacyjne.mjs"
  - "tests/shipNavLights.test.mjs"
  - "tests/shipLights3D.test.mjs"
  - "tests/shipLightRuntime.test.mjs"
  - "src/3d/snopy/**"
  - "src/gra/reflektory/**"
  - "tests/reflektory*.test.mjs"
  - "tests/gniazdaLamp.test.mjs"
  - "dema/swiatla-okretow*"
  - "dema/swiatla-okretow/**"
  - "scripts/webgpu/swiatla-okretow-*.mjs"
---

# Światła nawigacyjne okrętów: sześć lamp, „blink blink”, oświetlanie tylko w błysku

> Reguła obszaru. Claude Code wczytuje ją sam, gdy czytasz albo edytujesz plik pasujący do `paths`. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Nową wiedzę o obszarze dopisuj tutaj: stan i zasady w czasie teraźniejszym, historię i wyniki pomiarów — do `docs/`.

## Decyzje użytkownika (2026-11-06)

- „Blink blink” czerwono-zielone jak w samolotach, znacznie mniej lamp: dwie z przodu, dwie na najszerszym elemencie, dwie z tyłu — na każdym statku. Lewa burta czerwona, prawa zielona.
- Lampa oświetla (czerwono albo zielono) tylko w błysku; bez błysku nie oświetla ani własnego kadłuba, ani statków obok.
- Różne odmiany: żółte ostrzegawcze dla statków konstrukcyjnych (styl `warning`).

## Jak to działa

- DANE: `src/data/shipNavLights.js` (czysty moduł). `NAV_LIGHT_POINTS` — klucz edytora → promień lampy i sześć punktów w px PNG (kolejność: dziób lewa / prawa, najszersze lewa / prawa, rufa lewa / prawa), tabela generowana: `node scripts/lampy-nawigacyjne.mjs --zapisz` (`--podglad <katalog>` — sprite'y z lampami do obejrzenia). `withShipNavLights(klucz, lights)` buduje blok wpisu edytora; `hardpointEditorDefaults.js` przepuszcza przez nią każdy wpis, a `atlasHardpointDefaults.js` — Atlasa.
- STYL = wiersz `NAV_LIGHT_STYLES` (barwa burt, numer wzoru migania, przesunięcie prawej burty w cyklu, moc). Kadłub poza stylem domyślnym → wiersz w `NAV_LIGHT_HULL_STYLE` (dziś `construction_tug`, `service_tug`). Nowy statek konstrukcyjny: punkty w tabeli + `warning` w tym wierszu. Podgląd w grze z `?dev`: `DevScene.navStyl('warning')` (gracz), `restyleNavLights(blok, styl)` — dowolna encja.
- WZORY MIGANIA: `NAV_BLINK_PATTERNS` (czasy w ułamkach cyklu); nowy wzór na końcu listy, shader czyta tabelę sam. Lampa niesie `blink` (numer wzoru) i `lag` (przesunięcie w cyklu); `normalizeLightMarker` / `compactLightMarker` je przepuszczają.
- KOD MIGANIA = numer wzoru + faza w cyklu (`navBlinkCode`, faza = `lag` + faza okrętu); ujemny — światło stałe. Jedna liczba idzie do: billboardu (`aParams.x`), slotu lampy w kadłubie (`lightExtra.x` typów 0 i 2 — kierunku nie mają), kuli modelu 3D (`iCol.w`, −1 = reflektor). Błysk liczy jedna funkcja `navBlinkNode` (`src/3d/tsl/navBlink.js`), lustro CPU `navBlinkValue` — zmiana wzoru tylko w tabeli; zegar we wszystkich odbiorcach to `Core3D.frameNowMs`.
- FAZA OKRĘTU (`navPhaseOf`): z tożsamości encji — `id`, `uid`, ród kadłuba `beamHull.dmgKey`, nazwa (większość NPC nie ma `id`; nazwa jest wspólna dla typu, więc na końcu). Flota nie miga równo. Proxy statków ruchu: wspólny slot lamp rodzaju ma fazę 0, faza okrętu idzie w instancji (`iHull.w` → `P.uNavPhase`, `navPhaseFromId(kurs)`), a billboard dostaje ją w `view.navPhase`.
- OŚWIETLANIE: własny kadłub — lampa typu 0 mnożona przez błysk (`NAV_LIGHT_LOOK.hullGain`); cudzy — każda lampa to osobne światło typu 2 (`buildNavLightClusters`, moc × `NAV_CLUSTER.powerMul`, zasięg z długości kadłuba), błysk liczy shader, więc podpis lamp nie zmienia się co klatkę i nie ma wysyłek. Skały i gaz: `lightGrid.addShipLights` dodaje światło tylko przy `pulse` > 0. Światło świata (błysk burzy) bez kodu świeci stale. Blok z więcej niż `NAV_CLUSTER.maxLamps` lampami (dołożone w edytorze) — grupy burta × połowa długości z rytmem pierwszej lampy.
- BILLBOARD (`shipLights3D.js`, warstwa FG): w błysku rdzeń i halo HDR z bloomem; między błyskami sam mały punkt `NAV_LIGHT_LOOK.idle` pod progiem bloomu, bez halo. Pula `MAX_NAV_LIGHT_SPRITES` = 1024: sześć lamp na okręt, kadłuby przed proxy.
- ROZMIAR PRZY ODDALENIU (zgłoszenie użytkownika 2026-11-11: „jak oddalę kamerę, mocno się powiększają; są za duże”): halo skaluje się z kadłubem (`minHaloPx` 1 — tylko przeciw migotaniu subpiksela, dawniej 3,2 px trzymało stały rozmiar na ekranie), a lampy gasną z promieniem kadłuba na ekranie od `NAV_SPRITE_FADE_PX` [10, 30] px (`shipLightRuntime.js`; proxy — `LIGHT_VIEW_MIN_PX` 10). Z daleka lampa nie jest większa względem kadłuba niż z bliska.

## Nowa gra: reflektory, reflektor dziobowy, lampy nawigacyjne (2026-12-24)

Życzenie użytkownika: „źródłami światła powinny być lampy, neony, źródła światła (…) statki powinno oświetlać wiele rzeczy”, „snopy światła (…) statek widzę, że nie ma?”. Stoi pod przełącznikiem F2 „Światło tylko ze źródeł” (`swiatloZrodla`, rejestruje go moduł światła): „dawne” = bez tych świateł i bez snopów. Obraz w grze czeka na ocenę.

- PODZIAŁ. `src/3d/snopy/gniazdaLamp.js` (czysty) wybiera miejsca na modelu raz, pod kurtyną. `reflektoryOkretow.js` to krok `Core3D.fx` w fazie `lights` (kolejność 11: po pasie asteroid i module planety), który dokłada światła do siatki. `snopy3D.js` rysuje snop każdego stożka siatki, `poswiaty3D.js` soczewki i błyski jednym rysunkiem. Klej strony, klawisz i hak `__gra.reflektory` są w `src/gra/reflektory/`.
- MIEJSCA. Reflektorem zostaje biała lampa modelu, jeśli jest na dziobie po obu burtach i nie ma przed nią własnego kadłuba (`wolnePole`), inaczej przednia krawędź z mapy wysokości. Lampa nawigacyjna to czerwona i zielona lampa modelu, gdy stoją parą przy swoim miejscu, inaczej burta z mapy. +y to lewa burta. Nowy model dostaje miejsca sam; sprawdza je `tests/gniazdaLamp.test.mjs` (dopisz klucz).
- POZA to poza płyty pod lampą razy macierz grupy okrętu, jak w `swiatlaWlasne.js`. Lampa gaśnie z płytą: odpadłą, odsuniętą dalej niż 12% długości okrętu albo wygiętą ponad 35°. Do tego prąd okrętu (`pradOkretu`), wrak, śmierć, skok i postój w doku. `dzialajacy` gracza jest zawsze fałszem, więc jego śmierć to `zniszczony`.
- LICZBA. Reflektory ma 14 okrętów najbliższych oka i zawsze gracz. Pierwszych 5 i gracz mają po dwa snopy, dalsze jeden o tym samym świetle. Okręt krótszy na ekranie niż 26 px nie świeci. Moc zależy od widoczności Słońca: 3,2 w cieniu planety, 1,2 w Słońcu. Strojenie na żywo: `__gra.reflektory.strojenie`.
- KTO ZAPALIŁ PIERWSZY. Pas asteroid i moduł planety dają graczowi własną parę (`addShipLights`). Krok pyta `shipLightsAdded` i drugiej nie dokłada.
- SNOP W KAMERZE PERSPEKTYWY: siatka snopów stoi na okrągłej wysokości pierwszego snopu (`wysokoscSnopow`, uniform `zBaza`), bo okręt nad planetą lata tysiące kilometrów nad z = 0. Oko w snopie (`okoWSnopie`, w shaderze ten sam warunek): stożek rysuje dalekie ściany na bliskiej płaszczyźnie, a promień liczy się od oka, więc reflektor świecący w kamerę nie znika. Kosztem jest brak zasłaniania takiego snopu przez kadłub stojący między okiem a lampą. Obraz bez karty: `scripts/miasto-b/rysownik.mjs` rysuje prawdziwy WGSL snopów (hak rulonu trzeba zdjąć, wzór w `tests/reflektoryOkretow.test.mjs`).
- REFLEKTOR DZIOBOWY (`;`): kąt od lampy, nie od środka okrętu, łuk ±60° w bok i ±40° w pionie, 2,6 rad/s. Bez prądu gaśnie i sam się wyłącza. Sygnatury nie podnosi: rdzeń nowej gry nie ma na to rozkazu.
- CZEGO NIE OŚWIETLA. Płyty i wieże czytają siatkę świateł tylko w cieniu planety (bramka w `swiatloKadluba.js`), a bryły belek nie czytają jej wcale. W Słońcu reflektor na cudzym kadłubie jest więc niewidoczny, zostaje sam snop.
- LAMPA MODELU ŚWIECI STALE. Emisja lamp jest wspólna dla okrętu (`partia.js`, kanał `NAV` w `zasilanie.js`), błyska dołożona poświata i światło w siatce. Żeby migała sama powierzchnia, kanał `NAV` w `emisjaZasilana` musi dostać `navBlinkNode` z fazą okrętu.
- SNOPY REFLEKTORÓW RINGU jeszcze nie istnieją: oprawy są wtopione w siatki portów i przęseł (kod w alfie barwy), a ich światło liczy materiał, więc w siatce świateł nie ma stożków. Potrzebna jest lista opraw (miejsce, kierunek) z geometrii i snop, który niczego nie oświetla, inaczej ring dostanie to światło drugi raz.
- Testy: `node --test tests/reflektoryOkretow.test.mjs tests/reflektoryGra.test.mjs tests/gniazdaLamp.test.mjs`.

## Podgląd świateł okrętów bez całej gry (`dema/swiatla-okretow.html`)

Lekka strona do strojenia świateł: Core3D, okręty, wieże i kamera nowej gry, Ziemia z prawdziwym cieniem, kawałek ringu i dym. Bez workera fizyki: okręty stoją w pozach sceny, zasilanie idzie automatem gry. Panel ma tylko wybór sceny i nowe / stare / bez świateł; drugi klik w wybraną scenę daje następne ujęcie, Alt i mysz działają jak w grze, `;` zapala reflektor za kursorem.

- SCENY i ujęcia są danymi w `dema/swiatla-okretow/sceny.js` (układ fizyki wokół miejsca przy Ziemi, kąty w stopniach). Nowa scena = wpis tam; test sprawdza, czy pokazuje to, co obiecuje (oko w snopie, okręt na drodze światła, cień planety).
- MODUŁY ŚWIATEŁ przełącza `dema/swiatla-okretow/swiatla.js`: „nowe” to klasa `SwiatlaOkretow` z `src/3d/swiatlaOkretow/index.js` (strona znajduje plik sama), „stare” to zamrożona kopia w `dema/swiatla-okretow/stare/`. Kopia znika razem z wyborem „stare” po decyzji użytkownika.
- ZEGAR strony jest jeden i cofa się do zera przy zmianie sceny. Moduł świateł bierze czas z `Core3D.frameNowMs()` i `ctx.dt`, ujemna różnica to dt = 0. Przełącznik nowe / stare / bez działa od razu, także przy stojącym zegarze: rozpalanie dotyczy zasilania okrętu i zmiany sceny, nie `wej.wl`.
- KLATKI: 60 na sekundę (`dema/swiatla-okretow/takt.js`), także w narzędziu; `__swiatla.limit = 0` zdejmuje limit tylko na czas pomiaru karty.
- OKOLICA jest pusta: Ziemia bez elektrowni w gryzie i jej szyny dookoła kuli, bez Księżyca, a doba Ziemi zaczyna się w każdej scenie od `DOBA_ZIEMI`. Dzięki temu nic obcego nie wchodzi w snop, a zrzuty tej samej sceny mają to samo tło.
- SPRAWDZANIE: `node --test tests/swiatlaOkretowDemo.test.mjs`; cała strona w Node na atrapie karty, bez kolejki Chrome: `node scripts/webgpu/swiatla-okretow-sucho.mjs [--sceny …] [--tryby …]`; zrzuty 2560 × 1440 wszystkich scen, czas karty ze światłami i bez na zmianę, potoki w klatce (liczby z obrazów powstają już po zamknięciu Chrome): `node scripts/webgpu/swiatla-okretow-demo.mjs [--tryb nowe|stare] [--sceny …] [--koszt …|0]` (hak strony `__swiatla`).

## Reflektory otoczenia

Generator z obrysu lamp (`computeAutoFloodMarkers`) nie ma z sześciu lamp obrysu: reflektory kadłubów, które je miały, stoją na stałe w `SHIP_FLOOD_LIGHTS` (Atlas, Citadella, Colossus po 5, Hasta 1 — miejsca i progi z dawnego obrysu; Citadella od 2026-12-03 przeniesiona na sprite z rzutu modelu), reszta floty ich nie ma, jak dotąd. Generator w grze działa tylko przy `autoFlood: true` w źródle (kreator); przycisk „wstaw” edytora dalej z niego korzysta.

## Zapis edytora

`hpEditor.v1` z dawnymi lampami obrysu: `migrateSavedNavLights` (wołana z `migratePirateSpriteLayout` — gracz, NPC, edytor) zastępuje `position` lampami z tabeli raz; własne reflektory z zapisu zostają. Edytor zapisuje `navLayout` (`compactLights`) — układ zapisany po tej zmianie jest decyzją użytkownika i migracja go nie rusza. Nowy kształt danych lamp → podbij `NAV_LIGHT_LAYOUT`.

## Pułapki

- Zmienna `.toVar()` powstaje w miejscu pierwszego użycia (pułapka 29): błysk w pętli lamp kadłuba przypisany PRZED gałęzią typu 2, inaczej reflektory czytałyby zmienną nieprzypisaną.
- Pierścień pakietów `PACK_RING` jest wspólny dla rodzajów świateł: każdy pakiet ustawia swój `blink` (reflektor −1), inaczej zostaje kod poprzedniego światła.
- Parowanie lamp opiera się na kolejności i id (`_l`, `_r`), nie na znaku y: oś sprite'a bywa przesunięta i obie lampy wąskiego dziobu mogą mieć y < 0 (`repair_drone`).
- Jasny kadłub traci barwę przy dużej mocy rozlewu (biel zamiast czerwieni): `NAV_CLUSTER.powerMul` ~0,5, sprawdzać na Citadelli i Bellatorze, nie na ciemnym Atlasie.

## Jak sprawdzić

- `node --test tests/shipNavLights.test.mjs tests/shipLights3D.test.mjs tests/shipLightRuntime.test.mjs` (komplet kadłubów, lampy na alfie sprite'a, burty, wzory, oświetlanie tylko w błysku, migracja zapisu).
- Nowy kadłub albo sprite: `node scripts/lampy-nawigacyjne.mjs --zapisz --podglad .tmp/lampy/podglad`, obejrzeć podgląd.
- W grze: `node scripts/webgpu/lampy-gra.mjs [--query renderWorker=1] [--out .tmp/webgpu/lampy-gra]` — zatrzymany zegar: Atlas z sąsiadami po obu burtach w chwili błysku i w przerwie (przyrost czerwieni i zieleni na sąsiadach), zbliżenie, oba błyski „blink blink”, daleki zoom, styl ostrzegawczy, pipeline'y w klatkach.
