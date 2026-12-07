# Demo „Warp — tunel wg obrazów” (rzut izometryczny)

`http://localhost:5173/dema/warp-tunel-obraz.html` — skok warp Atlasa w kamerze gry (ortho pochylona 40°, bez obrotu
kadru) w wijącym się tunelu, którego wygląd odtwarza trzy obrazy-wzory przyjęte przez użytkownika
(`.tmp/warp-inspiracje/tunel-lot.png`, `tunel-okno.png`, `tunel-wyjscie.png`). Demo zbudowane od zera: nie korzysta ze
starych dem warpa (`warp-ped`, `warp-webgpu`, `mostki-webgpu`) ani ze starego warpa gry (soczewka świata, „Nurt”, efekty
boków kadru, kamera skoku z `cameraRig.js`), ani z kadłuba na belkach. Stan: 2026-12-04, niewpięte do gry.

Skok leci w pętli od razu po otwarciu: przestrzeń → ładowanie (wlot tunelu przed dziobem) → kop (ściana zamyka kadr frontem
od dziobu ku rufie) → lot w tunelu z zakrętami → okno przy planecie (Neptun) → lot → wyjście (rozdarcie przy dziobie, błysk,
fala refrakcji — jedno zdarzenie) → ślizg z pędem przy planecie celu (Saturn) → od nowa.

## Sterowanie (panel w prawym górnym rogu)

- **Kurs**: ↑ ↗ → ↘ ↓ — kierunek lotu na ekranie (kadr się nie obraca).
- **Trasa**: przelot przy planecie (Neptun z boku kursu, Saturn przed dziobem po wyjściu) / lot w próżni (bez ciał).
- **Napęd**: Mk I / II / III (`src/data/driveModes.js` — 100 / 175 / 250 tys. j/s; prędkość przelotowa z planu gry).
- **Zakręty**: statek płynie zakrętami (domyślnie — obraz modelu odchyla się z osią i przechyla w zakręt, pozycja z fizyki
  idzie prosto) / statek prosto, tunel prostuje się przy statku / tunel prosty.
- **Zwolnienie przy planecie**: jak w grze (15%) / głębsze (5%) — wariant do oceny; stałe gry bez zmian.
- **Kamera**: pochylona 40° / z góry (klawisz K). **Skocz teraz** (Enter). H — panel, spacja — pauza, kółko — zoom.

## Jak działa

**Fizyka skoku** (`dema/warp-tunel-obraz/skok.js`) — prosty automat na funkcjach gry z `src/game/warpDrive.js`: ładowanie
`WARP_DRIVE.chargeTime` (0,8 s), kop z planem prędkości `planWarpCruise` (czas podróży jak gracz — `warpTripTuneFor`),
lot ze zwolnieniem przy ciałach `warpFlybyFactor` × `warpSpeedFactor` (podłoga `WARP_SLOW_FLOOR`), automat wyjścia przy
punkcie trasy (droga rampy + ślizgu jak `playerWarpExitPlan`), rampa `createWarpExitRamp` z pędem (vEnd = 3 × 507 j/s,
tabela lotu Atlasa), ślizg 200 j/s² do prędkości bojowej. Krok stały 60 Hz; obraz z pozy interpolowanej.

**Tunel** (`tunelTSL.js` — graf TSL, `tunel3d.js` — Core3D) to prawdziwa bryła w passie gry (warstwa 0):

- *koryto* — wstęga z dnem pod statkiem (z −380), ścianami i grzbietami brzegów (z 1150, ±2550 j. od osi) i zewnętrznym
  stokiem w ciemność; dwie połowy z szwem na osi (rozdarcie rozsuwa połowy). Grzbiet jest niżej niż 1,19 × odległość od
  statku — brzeg nigdy nie zasłania kadłuba w kamerze pochylonej. Koryto przesunięte w poprzek kursu o średnią wysokość
  × tg pochylenia: w kadrze leży symetrycznie wokół statku (z góry — bez przesunięcia);
- *materia* — pasma wzdłuż prądu jako poziomice zakrzywionej współrzędnej w poprzek (szum 1D, linie o stałej szerokości
  w pikselach, nie zamykają się), trzy skale (włosy, pasma, żyły) + rozgałęzione włókna i iskry na grzbietach, impulsy
  biegnące po żyłach; strefy przekroju: dno — gładki prąd, ściana — jaśniej, grzbiet — najjaśniejsze żyły, zewnętrzny stok —
  ciemna „skała”. Faza wzoru całkowana na CPU czasem klatki z prędkością widoczną v / √(1 + v / 7000) (w oknie →
  prawdziwa — smugi i planeta w tym samym tempie);
- *zasłona* — ciemny kwad pod dnem: w locie poza tunelem czerń bez gwiazd; okno i rozdarcie ją zdejmują;
- *łuki* — rzadkie cienkie wstęgi światła nad tunelem (pierścień slotów na CPU, `fxRandom`), gasną przy kadłubie;
- *błysk* przy dziobie (kwad do kamery) i *fala* przylotu — sama refrakcja (`Core3D.fxDistortion().shock`), jeden pierścień.

**Oś i zakręty** (`tunelOs.js`, czyste funkcje — te same wzory w shaderze): oś = dwie sinusoidy (szerokie S, amplituda
2400 j., fale 30 / 67 tys. j.), faza zakrętów jedzie z 0,3 prędkości widocznej. Tryby jako wagi (PŁYNIE — oś przez
statek; PROSTO — prosto przy statku, zakręty dalej). Kop: amplituda narasta od zera; okno i ostatnie 1,5 s przed wyjściem:
PŁYNIE przechodzi w PROSTO — przy statku prosto (wychylenie obrazu modelu 0), dalej wstęga dalej się wije.

**Okno przy planecie**: otwarcie = smootherstep((1 − `warpFlybyFactor` ciała) / 0,85) × bramka kadru (tarcza w kadrze
albo tuż obok); wzdłuż tunelu — wokół ciała. W oknie dno znika (prawdziwa planeta w prawdziwej skali pod statkiem, gwiazdy),
ściany rozchodzą się łukiem i rzedną w równoległe smugi, prosty odcinek obejmuje kadr — przy brzegach kadru ściana wraca.

**Fazy**: ładowanie — brzeg tunelu (wlot) z jasnym frontem dochodzi z przodu kadru do dziobu, zasłona przygasza przód;
kop — front zamknięcia biegnie od dziobu do tyłu kadru w 0,42 s, ściany rosną za frontem; przylot (początek hamowania
rampy) — w tej samej chwili: rozdarcie od dziobu (strzępy przy krawędziach rozcięcia rozchodzą się klinem, reszta znika),
przestrzeń poza wstęgą się odsłania, błysk, fala refrakcji; rozdarcie biegnie wstecz 0,7 s, strzępy gasną w 0,9 s.

**Technika**: jeden renderer `Core3D` (bez własnego), tylko TSL, graf raz na demo; praca klatki w kroku
`Core3D.addFxStep` (siatki przestawiane w kroku — `updateMatrixWorld()`), światła tunelu na kadłubie przez siatkę świateł
efektów (`ctx.lights.point`, demo włącza je też w słońcu — `setShipLightLook({ gridSun: 1 })`); czas klatki z
`Core3D.frameNowMs()`; poza tunelu = poza renderu modelu; duży offset świata (7,6 mln j.) w `mesh.position`, dane
względem statku; materiały w rejestrze `Core3D.warmup`. Model: `assets/ships3d/atlas.glb` (paleta `atlas`) przez
`parseShipGlb` + `createShipMaterial` + światło modeli gry; struga dysz — prosty addytywny kwad za pięcioma dyszami
(środki żaru dzwonów z modelu).

## Pliki

- `dema/warp-tunel-obraz.html` — strona (panel, kanwa Core3D).
- `dema/warp-tunel-obraz/scena.js` — scena, pętla, kamera, panel, hak harnessu `window.__tunel`.
- `dema/warp-tunel-obraz/skok.js` — automat skoku, trasa, miejsce planety celu, pomiar czasu planety w kadrze.
- `dema/warp-tunel-obraz/tunelOs.js` — czyste funkcje: oś, tryby zakrętów, poza obrazu modelu, prędkość widoczna, okno, fronty faz.
- `dema/warp-tunel-obraz/tunelTSL.js` — graf TSL (koryto, zasłona, łuki, błysk).
- `dema/warp-tunel-obraz/tunel3d.js` — siatki w Core3D, rozgrzewka, krok efektów, łuki, światła, fala.
- `dema/warp-tunel-obraz/atlas3d.js` — model Atlasa i struga dysz.
- `dema/warp-tunel-obraz/zrzuty.mjs` — harness zrzutów (własny Vite od portu 5203, Chrome z `--mute-audio`).
- `tests/warpTunelObraz.test.mjs` — testy czystych funkcji i grafu TSL (WGSL w Node).

## Sprawdzanie

```
node --test tests/warpTunelObraz.test.mjs
node dema/warp-tunel-obraz/zrzuty.mjs --rozmiar 1920x1080 --tylko wzory,serie,kamery,zakrety,czas --kursy gora,prawo,dol,skos
```

Etapy harnessu: `wzory` (ujęcia jak trzy obrazy-wzory: lot ↗ w próżni, okno → przy planecie, wyjście ↘), `serie` (fazy
skoku dla kursów), `kamery` (z góry), `zakrety` (trzy tryby w tej samej chwili), `czas` (planeta w kadrze — Mk I/II/III,
zwolnienie jak w grze i głębsze), `panel`. Zrzuty i `raport.json` (stany, błędy konsoli) w `.tmp/warp-tunel-obraz/`.

Wynik ostatniego przebiegu (1920 × 1080, 57 zrzutów): 0 błędów konsoli (także walidacji WebGPU / WGSL); 32 pipeline'y
renderu, z tego synchronicznie: 4 przed gotowością dema (generacja mapy otoczenia okrętów PMREM — jak w grze, pod kurtyną
ładowania) i 1 w biegu — `SkySphere:zapisPamieci` (pierwszy zapis pamięci nieba w module nieba gry `src/3d/sky3D.js`,
poza kodem dema; czy gra ma to samo, nie sprawdzałem). Materiały dema (koryto, zasłona, łuki, błysk, kadłub, struga) —
wszystkie z rozgrzewki.

## Pomiar: ile sekund mijana planeta jest w kadrze

Mijany Neptun (kula 9000 j., kurs 12 800 j. od środka — tuż nad krawędzią tarczy), trasa → w kadrze kamery dema (Atlas
≈ 22% wysokości kadru), fizyka skoku gry. Czas, przez który tarcza dotyka kadru (harness `czas` w przeglądarce
1920 × 1080 = liczenie w Node `czasPlanetyWKadrze`; 5120 × 1440 — Node):

| Napęd | 1920 × 1080, zwolnienie gry (15%) | 1920 × 1080, głębsze (5%) | 5120 × 1440, zwolnienie gry |
|---|---|---|---|
| Mk I (100 tys. j/s) | 1,68 s | 3,37 s | 2,32 s |
| Mk II (175 tys. j/s) | 1,10 s | 2,22 s | 1,53 s |
| Mk III (250 tys. j/s) | 0,93 s | 1,82 s | 1,30 s |

Prędkość przy planecie: Mk II — prędkość przelotowa z planu ~139 tys. j/s, najniżej ~21 tys. j/s (podłoga 15% + gonienie
6 / s). Przy zwolnieniu gry Mk II i Mk III dają poniżej ~1,5 s w 1920 × 1080 — stałe gry (`WARP_FLYBY_DEFAULTS.depth`
0,85, `WARP_SLOW_FLOOR` 0,15) zostały bez zmian; wariant „Głębsze (5%)” (depth 0,95, podłoga 0,05 — tylko w demie)
podwaja czas. Plan prędkości gry nadrabia wolniejszy przelot szybszym lotem gdzie indziej (czas skoku bez zmian).

## Odstępstwa od obrazów-wzorów

- **Kamera i skala**: wzory to grafika z lekką perspektywą i statkiem ~1/4–1/5 szerokości kadru; demo ma kamerę gry
  (ortho, 40°) i Atlasa ~1/8 szerokości kadru 16:9 (jak w promptach) — tunel wygląda węziej, a brzegi są dalej od krawędzi
  kadru. Na 5120 × 1440 przy kursie ↑ / ↓ po bokach wstęgi zostaje czerń (wzór: ciemne rogi poza tunelem).
- **Statek**: Atlas z Blendera w grafitowej palecie gry zamiast białego okrętu ze wzorów; struga dysz prosta (kwady).
- **Materia**: proceduralna (pasma z szumu, żyły, iskry, impulsy) — mniej „malarska” i mniej gęsta niż wzór, bez
  marmurowych wirów w skali całych brzegów.
- **Okno**: wzór pokazuje tunel z boku; w kamerze gry okno to prześwit w dnie i ścianach widziany z góry. Planeta jest
  w prawdziwej skali (Neptun, kula 9000 j. — prawie półtorej szerokości kadru), więc widać jej czaszę pod statkiem, nie
  całą tarczę; tło to niebo gry (Droga Mleczna), nie czysta czerń.
- **Wyjście**: planeta celu to Saturn (kula 16 650 j., z pierścieniami) — Jowisz gry w prawdziwej skali (R 48 000 j.)
  dawał w kadrze prawie prostą krawędź na pół ekranu. Fala refrakcji jest tylko refrakcją (wymóg — bez obrysu), na tle
  materii słabo widoczna; wzór ma wyraźny jasny okrąg.
- **Łuki** nad tunelem: cieńsze i rzadsze niż na wzorze, gasną przy kadłubie (kadłub czysty).

## Czego demo nie sprawdza

- Płynność przy 240 Hz oceniona z konstrukcji (jedna poza renderu i jeden zegar klatki dla modelu, tunelu, świateł, fali
  i kamery; fazy wzoru całkowane czasem klatki), nie z pomiaru czasów klatek — inne sesje używały GPU.
- Koszt GPU materii (~10 próbek szumu na piksel koryta) niezmierzony.
- Render w workerze nie dotyczy dema (Core3D na stronie, tryb `off`).
