---
paths:
  - "src/3d/rozmycie/**"
  - "src/gra/rozmycie/**"
  - "tests/rozmycieRuchu.test.mjs"
  - "scripts/webgpu/rozmycie-ruchu.mjs"
---

# Rozmycie ruchu przy ogromnych prędkościach (nowa gra)

> Reguła obszaru. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Passy i post: `core3d`; Słońce i znaczniki w alfie: `slonce-gry`; obraz skoku: `naped-gry`, `warp-efekty`; ring: `ring-terra-nova-21`. Stan i zasady w czasie teraźniejszym; liczby i wybór metody: `docs/nowa-gra/ROZMYCIE-RUCHU-2026-12-22.md`.

## Co widzi gracz

- Słowa użytkownika 2026-12-22: „chyba brakuje nam motion blur do ogromnych predkosci”. W hipercruisie, przy przelocie kanałem ringu i na torze 30 km/s otoczenie smuży się w stronę, w którą ucieka po ekranie: bliskie mocno, dalekie prawie wcale. Okręt gracza ze strugami, bronią i tarczą, HUD, gwiazdy i tarcze planet są ostre. Statek z przeciwka smuży się mocniej niż świat, statek lecący równo jest ostry.
- Zwykła walka jest cała pod progiem: obraz i koszt jak bez efektu.
- F2 → „Rozmycie ruchu”: wyłączone / umiarkowane / mocne (`rozmycieRuchu`, na żywo, domyślnie umiarkowane). PRZEŁĄCZNIK TYMCZASOWY: czeka na decyzję użytkownika, która siła zostaje i czy próg prędkości jest dobry. Preset grafiki Niska (`motionBlur: 'off'` w `GFX_PRESETS`) ustawia start na wyłączone, wybór gracza w F2 ma pierwszeństwo.

## Jak działa

- BEZ HISTORII KLATEK. Kamera jedzie z okrętem, więc droga punktu na ekranie w czasie migawki wynika z głębi piksela, prędkości gracza i prędkości bryły, do której piksel należy. Długość smugi = prędkość × migawka (`ROZMYCIE.migawka` 1/120 s × siła 1 albo 2), taka sama przy 60 i 240 kl./s. Teleport, przestawienie początku buforów float32, zmiana kamery, pauza i pierwsza klatka nie mają czego pomylić. Nie dokładaj poprzedniej pozy kamery ani czasu klatki. Obrót i zoom kamery nic nie smużą.
- PRÓG: udział migawki rośnie gładko od `od` 3000 do `pelne` 12 000 j./s prędkości WZGLĘDEM GRACZA (dopalacz 1440, dwa okręty na dopalaczu lecące na siebie 2880). Nisko nad gruntem planety (`nisko`: lot w jej powietrzu, poniżej 12 km nad terenem) świat ma progi 600 / 1100, więc smuży dopiero dopalacz (1137). `czynne()` rozstrzyga co klatkę; nieczynne = passy sceny jak bez efektu.
- KOLEJNOŚĆ (`Core3D._runSwiatZRozmyciem`, tylko klatka czynna): nieprzezroczyste warstw 0 i 2 + przezroczyste oznaczone jako świat → rozwiązanie MSAA → sześć kerneli w jednym `renderer.compute` → nakładka do celu sceny (bez mieszania; piksele bez rozmycia zostają ze swoimi próbkami) → reszta przezroczystych (strugi, broń, iskry, pył, atmosfery), tarcze, FG. Rzeczy rysowane PO nakładce są ostre bez poświaty. Podział robi `renderer.setRenderObjectFunction` i `renderer.opaque`, bez zmian warstw i pipeline'ów.
- Przezroczysta rzecz, która należy do nieruchomego świata, dostaje `userData.rozmycieZeSwiatem = true` na sobie albo na grupie (dziś grupy `RingStocznia` i `HaloRing`: znakuje je moduł gry na początku każdego rozpędu, `SWIAT` w `modul.js`). Bez znacznika zostaje ostra. Przynależność jest pamiętana na obiekt, więc znacznik stawiaj przed pierwszą szybką klatką.
- GŁĘBIA: `composerTarget.depthTexture` jest jawna (ten sam format co automat three), kernele czytają próbkę 0 przez `textureLoad` (`texture_depth_multisampled_2d`). Odległość z `(1 − d) / near + d / far`.
- KLASY PIKSELA: 1 — okręt gracza (nigdy się nie smuży), 0,4 — bryła dużo wolniejsza na ekranie niż tło za nią (statek lecący równo; jej krawędź ma tę samą ochronę), 0 — reszta. Próbki tła omijają klasy chronione, więc krawędź okrętu nie dostaje poświaty z żadnej strony.
- PRÓBKI: grzebień co M px (M ≈ √(5L)) w kernelu i M kolejnych pikseli w nakładce, razem każdy piksel drogi dokładnie raz. Bez szumu: seria klatek jest spokojna, a drobne światła nie kreskują. Smugę poza sylwetką daje rozsianie po kaflach 32 px (`atomicMax`: najdłuższa droga, która dosięga kafla). Kafel „gładki” (droga zmienia się wzdłuż smugi powoli, bez chronionych krawędzi) czyta sam obraz. Sufit długości: miękki, 0,3 wysokości kadru (mocne: 0,45).
- ALFA celu sceny zostaje (nakładka przepisuje alfę rozwiązanej sceny): znaczniki Słońca, sonda i smugi czytają to samo co bez efektu. Bloom liczy się z rozmytego obrazu.
- Tarcze ciał niebieskich (`cialo`, cztery największe na niebie) stoją także w hipercruisie. Lista bierze się z kul gry i z tarcz klatki Core3D (księżyce). Ciało, nad którego gruntem oko jest niżej niż 30 km (małe ciała: proporcjonalnie do promienia), nie jest na liście i smuży się jak świat.
- SKOK WARPA: `zgaszone` przy `napedStan.tryb === 'warp'` (ładowanie, lot, rampa). Skok ma własny obraz pędu, a świat w nim tylko miga.

## Jak wpiąć tor magnetyczny ringu (i każdą inną rzecz ruchomą)

- Przęsła toru to nieruchomy świat: nic nie trzeba. Prędkość gracza bierze się z `bodies[0].vel` lustra fizyki, więc ruch na platformie MUSI mieć prędkość w ciele okrętu, nie samą podstawianą pozycję.
- Platforma pod Atlasem i platformy z jachtami dopisują co klatkę swoje pudła:

```js
ctx.rozmycieRuchu.bryly.add((R, ctx, t) => {
  R.bryla(x, y, z, M, hx, hy, hz, vx, vy, vz, true);    // platforma gracza: ostra razem z okrętem
  R.bryla(x, y, z, M, hx, hy, hz, vx, vy, vz);          // platforma z jachtem: jej własna prędkość [j./s]
});
```

- Układ SCENY w double (środek, macierz obrotu 3 × 3 wierszami lokalny → scena, półosie, prędkość). Najwyżej 32 bryły na klatkę, gracz i okręty fizyki idą pierwsze: zgłaszaj te najbliżej kamery. Bez pudła platforma smuży się jak nieruchomy tor. Pudło ma obejmować rzecz ciasno: wszystko, co w nim leży, dostaje jej prędkość.
- Cień okrętu na torze smuży się razem z torem (w prawdziwej migawce stałby z okrętem).

## Czego post nie załatwi: rytm przęseł

- Migawka 1/120 s to 250 m drogi przy 30 km/s. Kontrast wzoru o okresie P spada do |sin(πx) / (πx)|, x = 250 m / P: P ≤ 250 m znika, 400 m ma jeszcze 47%, 946 m (żebra dzisiejszego kanału, dwa na stronę w przęśle) 89%, 1892 m 97%.
- Przy 60 kl./s okręt pokonuje 500 m na klatkę, więc wzór o okresie poniżej 1000 m pozornie stoi, cofa się albo miga w dwóch położeniach (żebra co 946 m: co druga klatka wygląda prawie tak samo). Zakres 250–1000 m musi wygasić materiał przęsła: domieszka średniej barwy wzdłuż X (stała modułu albo mip mapy wzdłuż toru) o sile `smoothstep(0,5; 1; v / 60 / P)`. Przy 240 kl./s krok to 125 m i zostaje tylko zakres poniżej 250 m, który zlewa post.
- Rytm świateł i dużych brył co 1892 m albo rzadziej; pęd niosą linie ciągłe (nie rozmywają się w swoim kierunku).

## Pułapki

- `StorageTexture.setSize` three r183 zwalnia GPUTexture bez zmiany `version`: po rozgrzewce 1 × 1 kernele pisały do zniszczonej tekstury. Po `setSize` ustaw `needsUpdate = true`.
- three odświeża `uniformArray` raz na numer renderu, a kernele idą między renderami: po zapisie wołaj `update()` na węźle tablicy.
- Kernel, który pomija kafel, i tak zapisuje zera: nakładka sąsiedniego kafla czyta te piksele.

## Jak sprawdzić

- `node --test tests/rozmycieRuchu.test.mjs` (próg, droga na ekranie wobec różnicy rzutów, brak historii, próbki, WGSL, przełącznik i preset).
- `node scripts/webgpu/rozmycie-ruchu.mjs [--rozm 5120x1440] [--sceny kanal,mijanka,seria,hiper,walka] [--pomiar 1]`: zrzuty par, seria klatek jak przy 60 i 240 kl./s, prawdziwy hipercruise obok ringu, brak zmiany w walce, czas karty na zmianę.
- Hak `__gra.rozmycie`: `stan()` (czynne, udział, bryły), `podglad([vx, vy, vz] | null)` (prędkość odniesienia zamiast prawdziwej, do zrzutów w pauzie).
