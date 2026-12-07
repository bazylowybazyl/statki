# Demo warpa „Tunel” (rzut izometryczny, 2026-12-04)

Motyw 2 z 2 do porównania nowego efektu skoku pod rzut izometryczny (kamera pochylona 40°, kadr się nie obraca — statek
leci w dowolnym kierunku ekranu). Motyw 1 — „Kilwater” (`dema/warp-kilwater.html`). Demo NIE zmienia gry; zwycięzcę
wdroży osobna sesja.

- Strona: `dema/warp-tunel.html` + `dema/warp-tunel.js` (scena wspólna z motywem 1: `dema/warp-iso/scena.js` — buduje
  DOM, panel, HUD; efekt podpina się przez `effect.init(api)` / `effect.setFrame(fr)`, przyciski przez `opts.groups`,
  obraz statku przez `opts.shipImage`).
- Obraz: `src/3d/warp/tunnelFx.js` (TSL, krok `Core3D.addFxStep`), czyste funkcje: `src/3d/warp/tunnelPath.js`.
- Testy: `node --test tests/warpTunnel.test.mjs`.
- Zrzuty: `node scripts/webgpu/warp-tunel-demo.mjs [--kursy gora,prawo,dol,skos] [--kamery izo,gora] [--rozmiar 5120x1440]`
  (własny Vite na porcie 5207, Chrome z `--mute-audio`, zrzuty w `.tmp/warp-tunel/`).
- Czas planety w kadrze na fizyce gry: `node scripts/warp-tunel-okno.mjs [--zoom …] [--rozmiar …]`.
- Efekt nie bierze nic ze starego warpa (soczewka świata, „Nurt”, gwiazdy skoku, efekty boków kadru, obrót kadru) ani
  z dem „Pęd” / „Nurt” — powstały pod widok z góry z kursem w górę ekranu. Z gry bierze tylko funkcję zwolnienia przy
  ciałach (`warpFlybySlowdown`, `WARP_FLYBY_DEFAULTS` z `src/game/warpDrive.js`) — podaje ją strona dema, bo
  `tunnelPath.js` (moduł renderu) nie importuje `src/game` (szew renderu, `tests/szewRenderu.test.mjs`).

## Co widać

| Faza | Obraz |
|---|---|
| Ładowanie | Przed dziobem otwiera się wlot: rura rośnie od zera do pełnego przekroju, jasny pierścień wlotu. Świat wokół widać. |
| Kop (0,45 s) | Pierścień wlotu przejeżdża przez statek za rufę kadru — ściana domyka kadr od dziobu ku rufie; głębokie tło narasta. |
| Lot | Pełny, wijący się tunel: niebiesko-czarny marmur, jasne żyły płyną wzdłuż rury ku rufie, na stromych ścianach zagęszczają się (widać krzywiznę). Nad statkiem rzadkie, cienkie łuki gasnące ku stropowi i nad kadłubem. Nic ze świata (planety, gwiazdy). |
| Okno przy planecie | Gdzie skok i tak zwalnia przy ciele (`warpFlybySlowdown`), a ciało jest w kadrze albo tuż obok: baza marmuru i tło gasną, zostają rzadkie smugi żył, tunel się prostuje, obraz statku wraca na oś. Planeta prawdziwa, w prawdziwej skali, bez soczewki. |
| Wyjście | Wychylenie gaśnie przed chwilą zatrzymania; w chwili zatrzymania (początek hamowania rampy) jednocześnie: tunel pęka frontem od dziobu ku rufie (front prosty w kadrze, brzeg z rozpadem), świat z planetą celu od razu na miejscu, błysk i jedna fala refrakcji (`fxDistortion().shock`). Przylot = jedno zdarzenie. |

## Bryła i pochylenie kamery

- Rura to prawdziwa siatka 3D (220 × 144 czworokątów) wokół kursu; wierzchołki liczą oś w shaderze z parametrów
  (siatka stała, bez wysyłek). Przekrój: superelipsa (wykładnik 2,6 — płaskie dno, strome ściany) PO DŁUGOŚCI ŁUKU
  (`tunnelProfileTable` — punkty przekroju w atrybucie siatki; parametr po kącie superelipsy ma na dnie osobliwość:
  linie wzoru na środku dna rozjeżdżały się i mocno przechylały w szerokiej rurze 32:9), pół szerokości `W` = pół
  kadru w poprzek kursu × 1,12 (z zapasem na odsunięcie kadru lotu), wysokość `H` = 0,62 `W`, oś na wysokości
  płaszczyzny gry (statek leci środkiem rury). Liczba linii wzoru dookoła = obwód / 0,34 `u` (wielokrotność 4 —
  `tunnelAroundCells`), więc odstęp żył w kadrze jest ten sam w 16:9 i 32:9.
- Patrzymy z góry, więc to KORYTO: wnętrze rury (strona przednia siatki, krycie pełne, zapis głębi) — dno i ściany
  pod statkiem; zewnętrze (strona tylna) — nad płaszczyzną rzadkie łuki (strop), pod nią bliższa ściana widziana
  z zewnątrz, prawie przezroczysta. Głębia z wysokości (kamera ortho — kolejność wzdłuż promienia = samo z), więc
  statek (warstwa głębi modeli tuż pod płaszczyzną) zawsze leży nad dnem; łuki i żyły stropu gasną nad kadłubem —
  maska liczona W KADRZE (punkt na wysokości z jak punkt płaszczyzny przesunięty o tg · z, pion × cos), bo przy kursie
  w poziomie ekranu łuk nad statkiem w świecie leży w kadrze wyżej niż kadłub.
- Pod rurą głęboka warstwa tła (płaszczyzna pod dnem, ten sam ciemny granat z wolniejszymi smugami): poza ścianami nie
  ma „dziury” — przy kursie w poprzek wąskiego boku kadru (32:9, kurs w prawo) rura bywa węższa niż kadr.
- POCHYLENIE PRZESUWA W KADRZE DNO RURY: punkt na wysokości z leży w kadrze tak jak punkt płaszczyzny przesunięty o
  tg 40° · z w pionie ekranu. Przy kursie w górę dno pod statkiem w kadrze to dno ~0,84 `H` PRZED dziobem. Dlatego:
  front pęknięcia liczy się w drodze rzutowanej na kadr (s + z · (−tg · uy) / ref — prosty front od dziobu), pierścień
  wlotu stoi przed dziobem dalej o tg · `H` · |uy| (dno pierścienia też przed dziobem), a tło jest cięte tak samo.
  Bez tego front wyjścia odsłaniał cały kadr naraz (pierwsza wersja).

## Ruch: fazy z CPU, zakręty tylko w obrazie

- DWIE JEDNOSTKI Z KADRU: `ref` — pół kadru wzdłuż kursu (zasięg rury, fazy wlotu, kopu i pęknięcia), `u` — pół
  MNIEJSZEGO wymiaru kadru w płaszczyźnie (przy 16:9 i 32:9 — pół wysokości / cos): wzór ściany, zakręty i przepływ są
  w `u`, więc wyglądają tak samo w 16:9 i 32:9 i przy każdym kierunku kursu (w `ref` żyły przy kursie w poziomie 32:9
  wychodziły 2,4× rzadsze i grubsze).
- Wzór ściany płynie z fazą całkowaną na CPU (`stepTunnelPhases`: faza += droga widoczna / długość wzoru, zawijana do
  okresu szumu 64 — szum okresowy, zawinięcie bez szwu), nie czas × prędkość w shaderze; bez gotowania się (szum się
  nie zmienia, tylko płynie). Prędkość widoczna = 2,1 `u` / s × (|v| / prędkość przelotowa) — w oknie zwalnia
  razem ze skokiem. Zegar: `Core3D.frameNowMs()` (w demie zegar sceny — ten sam co fizyka statku), poza statku = poza
  renderu kadłuba.
- Skala tunelu (ref = pół kadru wzdłuż kursu) idzie za zoomem kamery z wygładzeniem 0,2 s (zmiana zoomu rozciąga tunel
  wokół statku), cięcie kamery (zoom × 1,6 w klatce) — od razu.
- Oś wije się: dwie harmoniczne w bok (fala 6 i 3,1 `u`, amplituda 0,25 i 0,025 `u`), jedna w pionie (fala 4,5 `u`,
  0,05 `u`); zakręt (pół fali) mija statek co ~1,4 s przy pełnej prędkości. Amplituda i fala w tej samej jednostce, więc
  skos osi — i odchylenie obrazu statku (≤ ~20°) — nie zależy od proporcji ekranu ani kierunku kursu; wychylenie w bok
  najwyżej 0,3 `W`. Narasta 0,25–1,35 s po kopie, gaśnie w oknie i 0,25 s przed chwilą zatrzymania.
- Trzy tryby (przyciski „Zakręty”): „wije się, statek płynie zakrętami” (domyślny) — obraz modelu przesuwa się na oś,
  odchyla o skos osi i przechyla w zakręt (przechył = atan(0,9 · krzywizna · ref), ≤ 23°); „wije się, statek prosto” —
  oś prostuje się przy statku (g(s) = 1 − exp(−(s / 0,55 u)²)); „prosty”. Fizyka statku zawsze prosto (skok w grze to
  linia prosta). Obraz statku idzie hakiem sceny `opts.shipImage(fr, out)` (`TunnelFx.shipImageOut`): przesunięcie
  na oś rury (out.dx, out.dy), odchylenie o skos osi (out.yaw), przechył w zakręt (out.bank) i pochylenie za osią
  w pionie (out.pitch, ~4°) i wychylenie w pionie (out.dz, ±0,05 `u`); scena obraca i przesuwa nimi samą siatkę
  modelu Atlasa, fizyka i kamera bez zmian.

## Okna przy planetach

- Otwarcie = `tunnelWindowOpen`: dla każdego mijanego ciała (planety bez startu i celu — jak ciała zwolnienia sceny)
  głębia zwolnienia gry 1 − `warpFlybySlowdown(wzdłuż, w bok, r)` → otwarcie smoothstep(0,12 … 0,6), razy bramka „ciało
  w kadrze albo tuż obok” (tarcza dalej od prostokąta kadru niż 0,3 pół kadru + droga przelotu w 0,7 s przed statkiem —
  okno otwiera się chwilę przed wjazdem planety). Największe otwarcie wygrywa.
- Krycie: tryb „pełna z oknami” — baza × (1 − okno), żyły × (1 − 0,72 · okno); „pełna bez okien” — bez okien;
  „półprzezroczysta cały czas” — baza 0,42, żyły 0,8.
- Czas planety w kadrze (Mars dokładnie na kursie, fizyka GRY z podłogą `warpSpeedFactor`, kamera lotu sceny —
  kadłub 7,5% wysokości kadru, wyprzedzenie 0,42; `node scripts/warp-tunel-okno.mjs --zoom … --rozmiar …`):

  | Kadr | Kurs | Mk I | Mk II | Mk III |
  |---|---|---|---|---|
  | 1920 × 1080 | w pionie kadru | 5,8 s | 3,1 s | 2,0 s |
  | 1920 × 1080 | w poziomie kadru | 6,2 s | 3,3 s | 2,1 s |
  | 5120 × 1440 | w pionie kadru | 5,8 s | 3,1 s | 2,0 s |
  | 5120 × 1440 | w poziomie kadru | 7,5 s | 4,1 s | 2,6 s |

  Zmierzone w samym demie (`--pomiar 1`; scena liczy prędkość jak gra — przelotowa × `warpSpeedFactor`, 1080p):
  Mk I 5,6 / 5,9 s, Mk II 2,9 / 3,1 s, Mk III 1,9 / 2,0 s (kurs w pionie / w poziomie kadru). Wszystko powyżej progu
  ~1,5 s — stałe gry bez zmian, przycisku głębszego zwolnienia nie ma (scena ma do tego `api.flyby({ depth, width })`).
  Mars 75 tys. j. z boku kursu nie wchodzi w kadr skoku wcale (okna nie ma, skok i tak zwalnia).

## Sprawdzone (2026-12-04)

- Zrzuty faz (ładowanie, kop, lot w zakręcie, okno przy planecie, wyjście, po przylocie) dla kursu w górę, w prawo,
  w dół i na skos, kamera pochylona i z góry, 1920 × 1080 i 5120 × 1440, warianty ściany i zakrętów, panel z HUD-em —
  `scripts/webgpu/warp-tunel-demo.mjs`, 0 błędów konsoli w każdym przebiegu.
- Płynność przy 240 Hz (`--plynnosc 1`, 720 klatek lotu): przyrosty fazy wzoru, osi zakrętów oraz przesunięcia
  i przechyłu obrazu statku równe klatka po klatce (największy przyrost / średnia sąsiadów 1,00–1,01) — jeden zegar
  (scena: `Core3D.fxNowMs` = zegar fizyki), bez szarpnięć.
- Koszt GPU (zegar GPU współdzielony z innymi sesjami — orientacyjnie): cała klatka w locie 1080p ≈ 0,45 ms,
  5120 × 1440 ≈ 1,3–1,4 ms wobec ~1,0–1,2 ms bez tunelu.

## Technika

- Tylko TSL; rysuje Core3D (warstwa 0, pass ortho). Materiały: wnętrze, zewnątrz (ta sama siatka, `FrontSide` /
  `BackSide`), tło, błysk — w rozgrzewce (`Core3D.warmup`, faza `loading`). Kolejność: wnętrze (pisze głębię), tło
  (pod pełną ścianą odpada testem głębi), zewnątrz, błysk. Mieszanie premultiplied (ONE,
  1 − SRC_ALPHA) — żyły HDR dodają światło także przy kryciu 0 (okno). Szum: wartościowy z hasza, okresowy w obu osiach
  (szew dookoła rury na dnie i zawinięcie fazy bez skoku); funkcje wklejane (bez `setLayout` — pułapki 1 i 35).
- Duży offset w `mesh.position` (statek), wierzchołki względem niego; siatki przestawione w kroku `Core3D.addFxStep`
  same wołają `updateMatrixWorld()`. Fala przylotu: `Core3D.fxDistortion().shock` z kroku.
- WGSL buduje się w Node (test w `tests/warpTunnel.test.mjs`).

## Decyzje podjęte w demie (bez pytania użytkownika)

- Wlot w ładowaniu: rura przed dziobem rośnie od zera (otwarcie promienia), pierścień wlotu świeci; świat wokół widać.
- Kop: pierścień przejeżdża przez statek (statek „wpada” w rurę), tło narasta razem z nim.
- Pęknięcie: front prosty w kadrze, 0,55 s, przyspiesza ku rufie (potęga 1,5), z rozpadem z szumu i jasnym brzegiem
  (miękkość krawędzi cięć 0,06 `u` — ten sam front przy każdym kierunku i proporcji).
- Łuki stropu co 1,15 `u`, gasną ku stropowi i nad kadłubem.
- Domyślna trasa dema — „Przelot nad Marsem” (planeta przechodzi pod statkiem).
