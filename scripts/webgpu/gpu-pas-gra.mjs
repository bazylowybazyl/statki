// GPU W POLU ASTEROID Z GAZEM przy rozdzielczości monitora użytkownika — tryb gracza (render w workerze). Zgłoszenie
// 2026-10-29 (5120 × 1440 @ 240 Hz, RTX 5080, 7800X3D): „pole asteroid dropi do 100 fps” — PerfHUD: strona 96 kl/s,
// „Obraz 3D (worker) 96 kl/s · wiek 5 · CPU 3,1 · GPU 0,5+1,5 · kolejka 86 ms”; „gazy i mgła w polu asteroid mocno
// drżą”; „na oddalonej kamerze nie widać wypychania gazu, ogon za statkiem szybko znika”.
// Vite + Chrome z WebGPU (CDP), gra swobodna, Atlas w gęstym polu pasa (miejsce „pole” dema asteroid, jak
// gaz-kosmos-gra.mjs), Atlas nieśmiertelny. Szkielet pomiaru: gpu-baza-gra.mjs (sonda GPU workera, ślad Chrome,
// nvidia-smi, rytm złożeń).
//
//   node scripts/webgpu/gpu-pas-gra.mjs [--okno 0|1] [--rozmiar 5120x1440] [--out .tmp/gpu-pas-baza] [--query grafika=wysoka]
//        [--rytm 1] [--slad 3] [--oknoS 5] [--zoomBlisko 0.3413] [--zoomSrednio 0.15] [--zoomDaleko 0.0667] [--zoomMaks 0.035]
//        [--ab 1|0|G0,B1,…] [--abBlisko G0,B0,…] [--abLot G0,B0,…] [--abS 3.5] [--abPowt 1] [--balastGb N]
//        [--chrome harness|gracz] [--devFeatures 1] [--cisza 30] [--ciszaMaks 1200] [--okna postoj-blisko,…] [--kolkoAb S2]
//        [--rzedniecie 60] [--zoomRz 0.1] [--obrazAB CRoff,…] [--zrzutyAB .tmp/gpu-pas-ab] [--zoomyAB blisko,srednio,daleko,max]
//        [--lotAB 4] [--rampaAB 1] [--tloAB .tmp/gpu-pas-tlo] [--tloMiejsca pole-blisko,pole-daleko,port,port-soczewka,
//        port-soczewka-gesto,skok] [--tloHdr 1] [--tloUstal 2.5] [--tloZaslona 0.8] [--tloCzekaj 15]
//
// Okna główne (każde: złożenia obrazu / s, klatki strony / s, klatki workera / s, CPU workera p50 / p95, sonda GPU
// workera — GPU render / compute wg passów, kroków Core3D.fx i modułów, opóźnienie kolejki GPU śr / p95 / maks, wysyłki
// wg etykiet, nowe zasoby, pamięć gry od instalacji sondy, passy, rozwiązania MSAA i czyszczenia three; nvidia-smi:
// zajętość, pamięć, moc, PCIe; liczniki Windows: pamięć dedykowana / współdzielona procesu GPU Chrome i karty, silniki;
// rytm złożeń strony; dziennik drżenia gazu klatka po klatce w workerze; dane oddalenia — zanik obrazu gazu, pokrycie
// kadru oknem pola, płaty mgły pasa):
//   postoj-blisko  — Atlas trzymany w gęstym gazie, zoom domyślny Atlasa (kadłub 20% szerokości);
//   postoj-daleko  — to samo przy zoomie z zrzutu użytkownika (okręt ~200 px na 5120 px);
//   ciag-blisko / ciag-srednio / ciag-daleko / ciag-max — przelot przez gaz (W) od tego samego miejsca przy 4 zoomach
//                    (ostatni — oddalenie maksymalne); po oknie zrzut PNG i przekroje kanału za rufą (odczyt pola).
// A/B (--ab): w tym samym położeniu (zoom daleki, Atlas trzymany z ciągiem W) warianty przełączane w workerze albo na
//   stronie po kolei, każdy z oknem --abS s i oknem bazy przed nim; potem podzbiór przy zoomie bliskim (--abBlisko) i
//   w przelocie (--abLot). Liczby wariantu wobec średniej sąsiednich okien bazy.
// Warianty S0–S5 (2026-10-29): DAWNE zachowanie gazu i mgły na żywo (S0 zegar, S1 okno przy kamerze, S2 bez drabiny map
//   i ośrodka, S3 ciśnienie od zera, S4 klatka Core3D.fx po taktach rAF workera, S5 dawny zanik) — baza = nowy kod;
//   --kolkoAb S2 powtarza okno ząbków kółka z wariantem.
// Warianty poprawek wydajności pola (2026-10-29, docs/AUDYT-wydajnosc-baza-gpu-2026-10-28.md § 9) — DAWNE zachowanie:
//   C5off (passy czyszczenia three), R1off (rozwiązanie MSAA w każdym passie), CRoff (oba), L0 (kolejka koszyków LOD),
//   Z0 (bez znaczka głębi skał gry), V0 (dawna zasłona), STARE (wszystkie). Sondy kosztu skał: LODREV, SORT, FLATB, FLATP
//   (trywialny fragment skał tła / gry — koszt fragmentów). Po oknach postoju: rozkład skał w kadrze (STAT_SKAL — koszyki
//   LOD, suma pól rzutów, drobne skały).
// --obrazAB Z0,V0,…: obraz A/B w pauzie — bufor sceny odczytany w workerze (A, A2 — kontrola, B — wariant; równe odstępy),
//   piksele różne, siatka 16 × 4, próbki i nakładanie masek różnic wariantów (np. Z0 ∩ B1p — pokrycie skał gry).
// --zrzutyAB <katalog>: zrzuty PNG A/B przełączników zmian wyglądu (stara wartość ↔ nowa) w tym samym kadrze — opis przy
//   ZAB_PAUZA niżej (w pauzie: zanik S5, obwiednia, brzeg pyłu, drabina S2, poprawki pola STARE; w locie: okno pola S1,
//   ciśnienie S3; --rampaAB 1 — rampa zoomu w pauzie dla drabiny teksla). Bez okien: --okna brak --kolko 0 --ab 0.
// --tloAB <katalog> (przegląd 2026-10-29, zasłona pola a inne obiekty passa tła): w pauzie zrzuty PNG nowej kolejki passa
//   tła wobec dokładnie dawnej (STARA) i kolejki z 2064497e (K5), z parą kontrolną, w miejscach --tloMiejsca — opis przy
//   TLO_WARIANTY niżej. Bez okien: --okna brak --kolko 0 --ab 0 --rytm 0 --slad 0.
// --brzeg <katalog> (sprawdzenie poprawek 2026-10-29: miękki brzeg okna pola poza kadrem): przeloty ze STAŁĄ prędkością
//   (pętla rAF strony pisze ship.vel / angle i zoom co klatkę, bez W) od miejsca „pole” przy zoomach --brzegZoomy
//   (domyślnie zoom bliski,0.512,0.682,0.77), prędkościach --brzegV (1400,507) i kierunkach --brzegKier (px,mx,py,my —
//   osie świata gry); po --brzegUstal s (sprężyna śladu okna) dziennik workera przez --brzegS s: odstęp wewnętrznej
//   krawędzi pasa SPACE_GAS_WINDOW_EDGE od brzegu kadru na każdym boku (obrazy obu kroków z wagą > 1% — mapy przenikają
//   dwa okna; pył — bieżące okno), najmniejsza waga okna kw na bokach kadru (jak w mapach), przesunięcie okna wobec
//   kamery, wstrząs; ≥ 0 = pas poza kadrem. Zrzuty PNG brzegu kadru od strony lotu (pierwsza prędkość) i kadru w skali
//   1/4 (kierunek pierwszy). Bez okien: --okna brak --kolko 0 --ab 0.
// --rampaZoom 1 (poprawki 2026-10-29: zanik obrazu a wyłączenie gazu przy oddaleniu): okręt trzymany w polu, zoom
//   strony co klatkę po rampie geometrycznej --rampaZoomOd (0.035) → --rampaZoomDo (0.012) w --rampaZoomS s (6), postój
//   --rampaZoomTrzymaj s (1,5) i z powrotem; dziennik workera klatka po klatce: gaz w grze (IN.active), zanik obrazu
//   (viewFade z wejścia, fade i widoczność warstwy, zanik skoku), resety pola, płytkie płaty mgły (alfa, widoczność) —
//   przełączenia, skoki na klatkę, resety. Zoom kamery nie schodzi poniżej limitu kadłuba (Atlas 0,035 —
//   syncCameraZoomLimits co klatkę; niżej tylko kadr przylotu warpa), więc --rampaSkala s skaluje RAZEM próg zaniku
//   obrazu (SpaceGas.tune.fadeView) i próg wyłączenia gazu w grze (SpaceGasInputTune.maxViewHalf) — ta sama geometria
//   przejścia przy zoomie / s (np. --rampaSkala 0.3 --rampaZoomOd 0.12 --rampaZoomDo 0.035).
// --takt 1: headless Z TAKTEM MONITORA (bez --disable-frame-rate-limit / --disable-gpu-vsync — rAF ~240 Hz jak u gracza
//   z VSync, bez okna na pulpicie); bez taktu headless nie ma sufitu klatek (pomiar kosztu — okna główne).
// --drzenie <katalog> (2026-10-29 wieczór — „snopy świateł drżą”, „gazy drżą przy zoomie i przy oddaleniu”): sondy klatka
//   po klatce w workerze (scripts/webgpu/drzenieSondy.mjs) — światła gracza wobec pozy renderu, drabiny map / kolumn /
//   obwiedni przy rampach zoomu, zrzuty wycinków kanwy kolejnych stron z różnicami po kompensacji kamery; opis przy
//   drzenieSeria niżej. Baza: --takt 1 --query "grafika=ultra&renderWorker=1" --okna brak --kolko 0 --ab 0 --rytm 0 --slad 0.
// Obce obciążenie (2026-10-29): przed i po każdym oknie pomiaru cudze harnessy (node scripts/….mjs, Chrome z
//   --remote-debugging-port) i `node --test`; obce przed oknem — czekanie na ciszę do 60 s; okno z obcymi = `obce` w
//   raporcie, okna główne (postój, przeloty) powtarzane raz (`<okno>-powt`). Mecz League of Legends
//   (`League of Legends.exe`, sprawdzany co 5 s) — koniec przebiegu (kod 4) z raportem tego, co jest.
// --okno 0 (domyślnie, 2026-10-29: „testy rób headless, bo pracuję”) — Chrome headless: bez okna na ekranie i bez vsync,
//   więc obraz / s nie ma sufitu 240 i przy karcie zajętej w 100% ms na obraz (1000 / obraz) = czas karty na klatkę razem
//   z pracą bez znaczników (porównuj czasy GPU / CPU, kolejkę, wysyłki i A/B, nie kl/s z monitorem 240 Hz).
//   --okno 1 — pełnoekranowe okno z vsync jak u gracza (tylko przy wolnym komputerze: zasłania ekran).
// --chrome gracz: Chrome bez flag harnessu (--enable-unsafe-webgpu --enable-features=Vulkan,WebGPU) — jak u gracza.
// --devFeatures 1 (domyślnie): --enable-webgpu-developer-features (znaczniki czasu GPU bez kwantyzacji do 100 µs).
// --balastGb N: osobny Chrome zajmuje N GB pamięci karty (balastVram.mjs) przed oknami głównymi.
// --cisza S: przed startem czeka, aż przez S s nie działa żaden inny harness (`node scripts/….mjs`, Chrome z
//   --remote-debugging-port), sprawdzając co 5 s; zajęta maszyna — czeka najwyżej --ciszaMaks s (co 30 s).
// Raport: <out>/raport.json (+ zrzuty PNG). Pomiar tylko przy wolnej maszynie (stan nvidia-smi i procesy w raporcie).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { spawn, execFile } from 'node:child_process';
import { parseArgs, startVite, startChrome, waitFor, evaluate, screenshotPng, sleep, repo, writeJson } from './wspolne.mjs';
import { SONDA_INSTALUJ, SONDA_CZYTAJ, stanMaszyny, analizaSladu } from './sondaGpuWorkera.mjs';
import { startVramBallast } from './balastVram.mjs';
import { readPng, writePng } from './png.mjs';
import { SPACE_GAS_WINDOW_EDGE, SPACE_GAS_MAP_MARGIN, SPACE_GAS_IN, spaceGasViewHalf } from '../../src/3d/spaceGas/spaceGasLayout.js';
import { SPACE_GAS_INPUT_TUNE } from '../../src/game/spaceGasInput.js';
import { DRZ_LOG, DRZ_Z, drzInstaluj, drzRoznice, drzMapaRoznicy, swiatlaStat, kolumnyStat, drabinaStat, oknoStat, podsumujRoznice } from './drzenieSondy.mjs';

const args = parseArgs();
const [W, H] = String(args.rozmiar || '5120x1440').split('x').map(Number);
const out = resolve(repo, args.out || '.tmp/gpu-pas-baza');
mkdirSync(out, { recursive: true });
const QUERY = args.query !== undefined ? String(args.query) : 'grafika=wysoka';
const query = QUERY ? `&${QUERY}` : '';
const OKNO = String(args.okno ?? '0') === '1';
const RYTM = String(args.rytm ?? '1') === '1';
const SLAD = Number(args.slad ?? 3);
const OKNO_S = Number(args.oknoS || 5);
const AB_S = Number(args.abS || 3.5);
const AB_POWT = Number(args.abPowt || 1);
const ATLAS_LEN = 3000;   // HULL_RENDER_PROFILES.atlas.length
const ZB = Number(args.zoomBlisko || (0.2 * W / ATLAS_LEN));   // domyślny kadr Atlasa (cameraRig hullScreenFraction 0,2)
const ZS = Number(args.zoomSrednio || 0.15);
const ZD = Number(args.zoomDaleko || (200 / ATLAS_LEN));        // okręt ~200 px — zrzut użytkownika
const ZM = Number(args.zoomMaks || 0.035);                       // minZoom kamery
const CHROME_TRYB = String(args.chrome || 'harness');
const DEV_FEATURES = String(args.devFeatures ?? '1') === '1';
const CISZA = Number(args.cisza ?? 30);
const CISZA_MAKS = Number(args.ciszaMaks ?? 1200);
const BALAST_GB = Number(args.balastGb || 0);
const TAKT = String(args.takt ?? '0') === '1';
const listaArg = (v, def) => (v === undefined || v === '1' ? def : v === '0' ? [] : String(v).split(',').map((s) => s.trim()).filter(Boolean));
const tStart = Date.now();
let balast = null;
// strażnik czasu liczony od końca czekania na ciszę (czekanie trwa do --ciszaMaks s)
let watchdog = null;

// ── WARIANTY A/B (kod workera: C = Core3D workera, S = stan workera; kod strony — w oknie strony) ─────────────────
const C5_KOD = `const r = C.renderer; if (!r.__c5) { const o = r.__c5 = { clear: r.clear, render: r.render, pend: null };
  r.clear = function (c = true, d = true, s = true) { if (d && this.getRenderTarget() === C.composerTarget) { o.pend = { c: !!c, s: !!s }; return this; } return o.clear.call(this, c, d, s); };
  r.render = function (scene, camera) { const p = o.pend; if (!p || this.getRenderTarget() !== C.composerTarget) return o.render.call(this, scene, camera);
    o.pend = null; const a = [this.autoClear, this.autoClearColor, this.autoClearDepth, this.autoClearStencil];
    this.autoClear = true; this.autoClearColor = p.c; this.autoClearDepth = true; this.autoClearStencil = p.s;
    try { return o.render.call(this, scene, camera); } finally { this.autoClear = a[0]; this.autoClearColor = a[1]; this.autoClearDepth = a[2]; this.autoClearStencil = a[3]; } }; }`;
const C5_PRZYWROC = `const r = C.renderer, o = r.__c5; if (o) { r.clear = o.clear; r.render = o.render; delete r.__c5; }`;
// poprawki drżenia gazu (2026-10-29 wieczór): dawne i nowe wartości przełączników (SPACE_GAS_TUNE, src/3d/spaceGas/spaceGas.js).
// „nowe” = DOMYŚLNE od 2026-10-30 (pomiar w grze, docs/AUDYT-drzenie-swiatel-2026-10-29.md § 6): jedna próbka na teksel
// (mapTaps 1 — jak dawniej), B-spline wł., zanik drobin pyłu [0,3; 1,2] px; lodMean (średnie kanałów wygaszonej faktury)
// domyślnie WYŁ. (zmiana barwy przy oddaleniu czeka na decyzję użytkownika) — propozycja: wariant D5. Rozmiar map jest przy
// budowie (domyślnie 768 × 432) — A/B osobnym przebiegiem z --query "…&gazMapa=proporcje" / "…&gazMapa=szeroka"
const DRZ_GAZ_DAWNE = 'Object.assign(S.spaceGas.tune, { matrixSync: false, mapTaps: 1, layerCubic: false, envBlend: 0, lodMean: false, dustMinPx: 0 })';
const DRZ_GAZ_NOWE = 'Object.assign(S.spaceGas.tune, { matrixSync: true, mapTaps: 1, layerCubic: true, envBlend: 0.35, lodMean: false, dustMinPx: 2.5, dustFadePx: [0.3, 1.2] })';
// poprawki drżenia świateł statków (2026-10-29 wieczór, docs/AUDYT-drzenie-swiatel-2026-10-29.md): dawne i nowe wartości
// przełączników (pas: poza renderu gracza, oś reflektorów bez zaokrąglenia — wszystkie statki, siatka kolumn ośrodka i mapy
// pola w układzie sceny, zegar poświaty lamp pozycyjnych)
const DRZ_SW_DAWNE = "S.belt.lightsRenderPose = false; S.belt.lightDirTune.exact = false; S.belt.volume.tune.worldAnchor = false; S.belt.fieldMap.tune.worldAnchor = false; S.belt.navClock = 'belt'";
const DRZ_SW_NOWE = "S.belt.lightsRenderPose = true; S.belt.lightDirTune.exact = true; S.belt.volume.tune.worldAnchor = true; S.belt.fieldMap.tune.worldAnchor = true; S.belt.navClock = 'frame'";
// próbki mapy gazu × odczyt B-spline warstwy (2026-10-30, wybór domyślnych — koszt przy oddaleniu): baza = domyślne
// (mapTaps 1, layerCubic wł.), wariant T<najwięcej próbek>C<B-spline 1 / 0> (T4C1 — dawne domyślne z 2026-10-29; T1C1 =
// domyślne — okno kontrolne, nazwa z przebiegów 2026-10-30); przy mapie 768 × 432 na 5120 × 1440 4 próbki biorą teksel
// > 150 j. (zoom < ~0,05), 2 — teksel > 64 j. (zoom < ~0,11), B-spline — teksel > 40 j. (zoom < ~0,19); przy mapie
// w proporcjach kadru (1086 × 306) — ~0,0365 / ~0,08 / ~0,134
const DRZ_TC = { T4C1: [4, true], T2C1: [2, true], T1C1: [1, true], T4C0: [4, false], T2C0: [2, false], T1C0: [1, false] };
const drzTcKod = (t, c) => `S.spaceGas.tune.mapTaps = ${t}; S.spaceGas.tune.layerCubic = ${c}`;
const DRZ_TC_WAR = Object.fromEntries(Object.entries(DRZ_TC).map(([n, [t, c]]) => [n,
  { opis: `gaz: mapTaps ${t}, layerCubic ${c ? 'wł.' : 'wył.'} (domyślnie 1, wł.)`, gaz: true, wk: drzTcKod(t, c), wkPrzywroc: drzTcKod(1, true) }]));
const WARIANTY = {
  G0: { opis: 'gaz wył. (wejście gry; płytka mgła pasa wraca)', strona: 'window.SpaceGasInputTune.enabled = false', stronaPrzywroc: 'window.SpaceGasInputTune.enabled = true', po: 4 },
  G1: { opis: 'pył gazu wył.', wk: 'S.spaceGas.tune.dust = false', wkPrzywroc: 'S.spaceGas.tune.dust = true' },
  G2: { opis: 'pole gazu wył. (samo pole dalekie, bez pyłu)', wk: 'S.spaceGas.tune.sim = false', wkPrzywroc: 'S.spaceGas.tune.sim = true', po: 2 },
  G3: { opis: 'warstwy gazu niewidoczne (pole, mapy i pył liczone)', wk: 'S.spaceGas.layer.setVisible = function () { this.lower.visible = this.upper.visible = false; }', wkPrzywroc: 'delete S.spaceGas.layer.setVisible' },
  G4: { opis: 'obraz gazu zgaszony fadeView (pole i mapy liczone, płytka mgła wraca)', wk: 'S.spaceGas.tune.fadeView = [1, 2]', wkPrzywroc: 'S.spaceGas.tune.fadeView = [40000, 80000]' },
  B0: { opis: 'pas wył.', wk: 'S.belt.setEnabled(false)', wkPrzywroc: 'S.belt.setEnabled(true)', ustal: 3, po: 5 },
  B1: { opis: 'skały i minerały niewidoczne', wk: 'S.belt.layers.forEach((L) => L.setVisible(false))', wkPrzywroc: 'S.belt.layers.forEach((L) => L.setVisible(true))', po: 2 },
  B1t: { opis: 'warstwy skał w perspektywie (RUBBLE, MID, DEEP) niewidoczne', wk: 'S.belt.layers.slice(1).forEach((L) => L.setVisible(false))', wkPrzywroc: 'S.belt.layers.slice(1).forEach((L) => L.setVisible(true))', po: 2 },
  // rozbicie skał na warstwy (pass gry: PLAY + minerały; pass tła: RUBBLE / MID / DEEP osobno)
  B1p: { opis: 'warstwa skał PLAY (pass gry) z minerałami niewidoczna', wk: 'S.belt.layers[0].setVisible(false)', wkPrzywroc: 'S.belt.layers[0].setVisible(true)', po: 2 },
  B1m: { opis: 'minerały warstwy PLAY niewidoczne', wk: 'S.belt.playMinerals.setVisible(false)', wkPrzywroc: 'S.belt.playMinerals.setVisible(true)', po: 1 },
  B1r: { opis: 'warstwa skał RUBBLE (tło) niewidoczna', wk: 'S.belt.layers[1].setVisible(false)', wkPrzywroc: 'S.belt.layers[1].setVisible(true)', po: 2 },
  B1s: { opis: 'warstwa skał MID (tło) niewidoczna', wk: 'S.belt.layers[2].setVisible(false)', wkPrzywroc: 'S.belt.layers[2].setVisible(true)', po: 2 },
  B1d: { opis: 'warstwa skał DEEP (tło) niewidoczna', wk: 'S.belt.layers[3].setVisible(false)', wkPrzywroc: 'S.belt.layers[3].setVisible(true)', po: 2 },
  FX: { opis: 'klatka Core3D.fx przy KAŻDYM renderze workera (bez pomijania przy tym samym info.frame)', gaz: true,
    wk: 'const fx = C.fx; if (!fx.__f0) { const f0 = fx.__f0 = fx.frame; fx.frame = function () { this.frameId = -1; return f0.apply(this, arguments); }; }',
    wkPrzywroc: 'const fx = C.fx; if (fx.__f0) { fx.frame = fx.__f0; delete fx.__f0; }' },
  B2: { opis: 'płaty mgły pasa wył.', wk: 'S.belt.fog.setVisible(false)', wkPrzywroc: 'S.belt.fog.setVisible(true)' },
  // poprawki gazu i mgły 2026-10-29 — DAWNE zachowanie na żywo (wariant = stary kod, baza = nowy)
  S0: { opis: 'gaz: dawny zegar (dt strony, własny akumulator kroku)', gaz: true, wk: 'S.spaceGas.tune.clock = false', wkPrzywroc: 'S.spaceGas.tune.clock = true' },
  S1: { opis: 'gaz: dawne okno pola przy kamerze (bez wstrząsu)', gaz: true, sladRufa: true, strona: 'window.SpaceGasInputTune.followShip = false', stronaPrzywroc: 'window.SpaceGasInputTune.followShip = true', po: 2 },
  S2: { opis: 'gaz i ośrodek pasa: teksel / kolumna wprost z kadru (bez drabiny)', gaz: true, wk: 'S.spaceGas.tune.texelLadder = false; S.belt.volume.tune.cellLadder = false', wkPrzywroc: 'S.spaceGas.tune.texelLadder = true; S.belt.volume.tune.cellLadder = true' },
  S3: { opis: 'gaz: przesunięcie okna zeruje ciśnienie', gaz: true, wk: 'S.spaceGas.sim.tune.shiftPrs = 0; S.spaceGas.sim.syncTune()', wkPrzywroc: 'S.spaceGas.sim.tune.shiftPrs = 1; S.spaceGas.sim.syncTune()' },
  S4: { opis: 'klatka Core3D.fx po taktach rAF workera (dawniej — bez klucza strony)', gaz: true, wk: 'S.fxPerPage = false', wkPrzywroc: 'S.fxPerPage = true' },
  S5: { opis: 'gaz: dawny zanik max(pół szer., pół wys.)', gaz: true, wk: 'S.spaceGas.tune.fadeAspect = 0', wkPrzywroc: 'S.spaceGas.tune.fadeAspect = 16 / 9' },
  // poprawki drżenia gazu przy zoomie i oddaleniu 2026-10-29 wieczór — DAWNE zachowanie na żywo (wariant = stary kod).
  // Rozmiar map jest przy budowie (domyślnie 768 × 432 — jak dawniej) — A/B osobnym przebiegiem z --query
  // …&gazMapa=proporcje (1086 × 306 na 32:9) albo …&gazMapa=szeroka (1536 × 432)
  D0: { opis: 'gaz: wszystkie poprawki drżenia wył. (macierze, B-spline, obwiednia, pył)', gaz: true, wk: DRZ_GAZ_DAWNE, wkPrzywroc: DRZ_GAZ_NOWE },
  D1: { opis: 'gaz: warstwy i pył z macierzą poprzedniej klatki (dawniej)', gaz: true, wk: 'S.spaceGas.tune.matrixSync = false', wkPrzywroc: 'S.spaceGas.tune.matrixSync = true' },
  // D2: próbki na teksel — domyślnie 1 jak dawniej (2026-10-30), więc wariant = sam odczyt dwuliniowy mapy w warstwie
  D2: { opis: 'gaz: mapa w warstwie odczytem dwuliniowym (dawniej; jedna próbka na teksel — jak domyślnie)', gaz: true, wk: 'S.spaceGas.tune.mapTaps = 1; S.spaceGas.tune.layerCubic = false', wkPrzywroc: 'S.spaceGas.tune.mapTaps = 1; S.spaceGas.tune.layerCubic = true' },
  D3: { opis: 'pył gazu: bok w j. świata bez najmniejszego boku w px (dawniej)', gaz: true, wk: 'S.spaceGas.tune.dustMinPx = 0', wkPrzywroc: 'S.spaceGas.tune.dustMinPx = 2.5' },
  D4: { opis: 'gaz: krok siatki obwiedni bez przenikania (dawniej)', gaz: true, wk: 'S.spaceGas.tune.envBlend = 0', wkPrzywroc: 'S.spaceGas.tune.envBlend = 0.35' },
  // D5 odwrotnie niż reszta: lodMean jest domyślnie wył. — wariant = propozycja (średnie kanałów), baza = dawne cele
  D5: { opis: 'gaz: średnie kanałów wygaszonej faktury (lodMean wł. — propozycja, domyślnie wył.: barwa przy oddaleniu inna)', gaz: true, wk: 'S.spaceGas.tune.lodMean = true', wkPrzywroc: 'S.spaceGas.tune.lodMean = false' },
  // poprawki drżenia świateł statków (2026-10-29 wieczór) — dawne zachowanie; DW — wszystkie poprawki drżenia (gaz i światła)
  DL: { opis: 'światła statków: wszystkie poprawki drżenia wył. (poza fizyki, oś z zaokrągleniem, siatki względem początku pola, zegar skał)', wk: DRZ_SW_DAWNE, wkPrzywroc: DRZ_SW_NOWE },
  DW: { opis: 'wszystkie poprawki drżenia wył. (gaz D0 + światła DL)', gaz: true, wk: `${DRZ_GAZ_DAWNE}; ${DRZ_SW_DAWNE}`, wkPrzywroc: `${DRZ_GAZ_NOWE}; ${DRZ_SW_NOWE}` },
  ...DRZ_TC_WAR,
  B3: { opis: 'ośrodek objętościowy pasa wył.', wk: 'S.belt.volume.setVisible(false)', wkPrzywroc: 'S.belt.volume.setVisible(true)' },
  B4: { opis: 'zasłona pasa wył.', wk: 'S.belt._updateVeil = function () { this.veil.setVisible(false); }', wkPrzywroc: 'delete S.belt._updateVeil' },
  B6: { opis: 'atlas cieni reflektorów wył.', wk: 'S.belt.atlas.enabled = false', wkPrzywroc: 'S.belt.atlas.enabled = true' },
  B8: { opis: 'pole przesłaniania słońca wył.', wk: 'C.__sof = C.setSunOcclusionField; C.setSunOcclusionField = function () {}; C.clearSunOcclusionField()', wkPrzywroc: 'C.setSunOcclusionField = C.__sof' },
  B9: { opis: 'burza pasa wył.', wk: 'S.belt.storm.setVisible(false)', wkPrzywroc: 'S.belt.storm.setVisible(true)' },
  K0: { opis: 'pas i gaz wył. (sam okręt w próżni)', strona: 'window.SpaceGasInputTune.enabled = false', stronaPrzywroc: 'window.SpaceGasInputTune.enabled = true',
    wk: 'S.belt.setEnabled(false)', wkPrzywroc: 'S.belt.setEnabled(true)', ustal: 3, po: 5 },
  C1: { opis: 'bloom wył.', wk: 'C.perfToggles.bloom = false', wkPrzywroc: 'C.perfToggles.bloom = true' },
  C2: { opis: 'smugi cieni (maska słońca) wył.', wk: 'C.perfToggles.shadowShafts = false', wkPrzywroc: 'C.perfToggles.shadowShafts = true' },
  C3: { opis: 'pass tła wył.', wk: 'C.perfToggles.bgPass = false; C._passTogglesDirty = true', wkPrzywroc: 'C.perfToggles.bgPass = true; C._passTogglesDirty = true' },
  C4: { opis: 'skala renderu 0,5', wk: 'C.__rs = C.renderScale; C.setRenderScale(0.5)', wkPrzywroc: 'C.setRenderScale(C.__rs)', ustal: 2, po: 2 },
  C5: { opis: 'czyszczenie w passie sceny (bez passów clear three i ich rozwiązań MSAA)', wk: C5_KOD, wkPrzywroc: C5_PRZYWROC },
  P1: { opis: 'HUD strony ukryty (nakładki 2D)', strona: 'window.StoryGame.hudHidden = true', stronaPrzywroc: 'window.StoryGame.hudHidden = false' },
  P2: { opis: 'pacer: wiek obrazu najwyżej 3', strona: 'const p = window.RenderWorkerHost.pacer; p.__ma = p.maxAge; p.maxAge = 3; if (p.age > 3) p.age = 3;',
    stronaPrzywroc: 'const p = window.RenderWorkerHost.pacer; p.maxAge = p.__ma;', ustal: 2 },
  // ── POPRAWKI WYDAJNOŚCI POLA (2026-10-29) — DAWNE zachowanie na żywo (wariant = stary kod, baza = nowy) ──
  C5off: { opis: 'dawne passy czyszczenia three (renderer.clear przed passem sceny)', wk: 'C.clearInPass = false', wkPrzywroc: 'C.clearInPass = true' },
  R1off: { opis: 'dawne rozwiązanie MSAA celu sceny w KAŻDYM passie', wk: 'C.msaaResolveOnce = false', wkPrzywroc: 'C.msaaResolveOnce = true' },
  CRoff: { opis: 'dawne czyszczenie i rozwiązania MSAA (C5off + R1off)', wk: 'C.clearInPass = false; C.msaaResolveOnce = false', wkPrzywroc: 'C.clearInPass = true; C.msaaResolveOnce = true' },
  // L0: DOKŁADNIE dawna kolejka skał (renderOrder sprzed 2026-10-29: tło 2, gra 1, bez odstępów pasm i koszyków) — skały
  //   tła wtedy ZA nową zasłoną (−0,1): zasłona liczy się też pod nimi (obraz ten sam); dawny pass tła w całości — STARE
  L0: { opis: 'dawna kolejka skał (renderOrder 2 / 1, najmniejsze koszyki pierwsze; zasłona przed skałami tła)', wk: 'S.belt.setRockOrder(false)', wkPrzywroc: 'S.belt.setRockOrder(true)' },
  Z0: { opis: 'bez znaczka głębi skał gry przed passem tła', wk: 'S.belt.stampEnabled = false', wkPrzywroc: 'S.belt.stampEnabled = true' },
  V0: { opis: 'dawna zasłona pola (przed skałami, bez testu głębi)', wk: 'S.belt.veil.setDepthCull(false)', wkPrzywroc: 'S.belt.veil.setDepthCull(true)', ustal: 2.5, po: 2 },
  STARE: { opis: 'wszystkie poprawki pola wył. (CRoff + L0 + Z0 + V0)', ustal: 2.5, po: 2,
    wk: 'C.clearInPass = false; C.msaaResolveOnce = false; S.belt.setRockOrder(false); S.belt.stampEnabled = false; S.belt.veil.setDepthCull(false)',
    wkPrzywroc: 'C.clearInPass = true; C.msaaResolveOnce = true; S.belt.setRockOrder(true); S.belt.stampEnabled = true; S.belt.veil.setDepthCull(true)' },
  // wszystkie poprawki gazu i mgły naraz (dawne zachowanie z przełączników: S0–S5, obwiednia, brzeg pyłu) i razem z
  // poprawkami pola (STARE) — przestoje klatek workera i koszt CPU dawnego kodu w tym samym przebiegu
  GSTARE: { opis: 'wszystkie poprawki gazu wył. (S0–S5 + obwiednia + brzeg pyłu)', gaz: true, ustal: 2, po: 2,
    strona: 'window.SpaceGasInputTune.followShip = false; window.SpaceGasInputTune.envCover = false',
    stronaPrzywroc: 'window.SpaceGasInputTune.followShip = true; window.SpaceGasInputTune.envCover = true',
    wk: 'S.spaceGas.tune.clock = false; S.spaceGas.tune.texelLadder = false; S.belt.volume.tune.cellLadder = false; S.spaceGas.sim.tune.shiftPrs = 0; S.spaceGas.sim.syncTune(); S.fxPerPage = false; S.spaceGas.tune.fadeAspect = 0; S.spaceGas.tune.dustEdge = false',
    wkPrzywroc: 'S.spaceGas.tune.clock = true; S.spaceGas.tune.texelLadder = true; S.belt.volume.tune.cellLadder = true; S.spaceGas.sim.tune.shiftPrs = 1; S.spaceGas.sim.syncTune(); S.fxPerPage = true; S.spaceGas.tune.fadeAspect = 16 / 9; S.spaceGas.tune.dustEdge = true' },
  WSZYSTKO: { opis: 'wszystkie poprawki gazu i pola wył. (GSTARE + STARE)', gaz: true, ustal: 2.5, po: 2,
    strona: 'window.SpaceGasInputTune.followShip = false; window.SpaceGasInputTune.envCover = false',
    stronaPrzywroc: 'window.SpaceGasInputTune.followShip = true; window.SpaceGasInputTune.envCover = true',
    wk: 'S.spaceGas.tune.clock = false; S.spaceGas.tune.texelLadder = false; S.belt.volume.tune.cellLadder = false; S.spaceGas.sim.tune.shiftPrs = 0; S.spaceGas.sim.syncTune(); S.fxPerPage = false; S.spaceGas.tune.fadeAspect = 0; S.spaceGas.tune.dustEdge = false; C.clearInPass = false; C.msaaResolveOnce = false; S.belt.setRockOrder(false); S.belt.stampEnabled = false; S.belt.veil.setDepthCull(false)',
    wkPrzywroc: 'S.spaceGas.tune.clock = true; S.spaceGas.tune.texelLadder = true; S.belt.volume.tune.cellLadder = true; S.spaceGas.sim.tune.shiftPrs = 1; S.spaceGas.sim.syncTune(); S.fxPerPage = true; S.spaceGas.tune.fadeAspect = 16 / 9; S.spaceGas.tune.dustEdge = true; C.clearInPass = true; C.msaaResolveOnce = true; S.belt.setRockOrder(true); S.belt.stampEnabled = true; S.belt.veil.setDepthCull(true)' },
  // pseudo-wariant bez przełączeń — okna nowego kodu w sekwencji --oknaWariant (np. WSZYSTKO,NOWE,WSZYSTKO)
  NOWE: { opis: 'nowy kod (bez przełączeń)' },
  // ── SONDY KOSZTU SKAŁ (2026-10-29, poprawki wydajności pola): kolejka rysowania skał i koszt fragmentów ──
  // LODREV: koszyki LOD każdej warstwy od NAJWIĘKSZYCH na ekranie (renderOrder) — sonda sprzed poprawki (wtedy lod0 —
  //   najmniejsze — szły pierwsze, więc duże skały przykrywały już cieniowane małe; early-z nie odrzuca). Dziś to kolejka
  //   domyślna (ROCK_LOD_ORDER), sonda liczy od bazy warstwy (bez zmiany względem nowej kolejki).
  LODREV: { opis: 'sonda: koszyki LOD skał od największych na ekranie (renderOrder)',
    wk: 'const B = S.belt; B.__ro = []; B.layers.forEach((L) => { for (const bk of [L.buckets, L.moonBuckets]) for (const d of bk.lods) { B.__ro.push([d.mesh, d.mesh.renderOrder]); d.mesh.renderOrder = bk.renderOrder + (bk.lods.length - 1 - d.index) * 0.01; } })',
    wkPrzywroc: 'for (const [m, r] of S.belt.__ro) m.renderOrder = r; S.belt.__ro = []' },
  // SORT: instancje w każdym koszyku od najbliższych kamerze (z + r malejąco) — przebudowa koszyków wymuszona
  SORT: { opis: 'sonda: instancje w koszykach skał od najbliższych (z + r)', ustal: 1.5, po: 1.5,
    wk: `const B = S.belt; const sortB = (lv) => { const n = lv.count; if (n < 2) return; const d = lv.data, F = 20; const key = new Float32Array(n); const idx = []; for (let i = 0; i < n; i++) { idx.push(i); key[i] = d[i * F + 2] + d[i * F + 3]; } idx.sort((a, b) => key[b] - key[a]); const c = d.slice(0, n * F); for (let j = 0; j < n; j++) d.set(c.subarray(idx[j] * F, idx[j] * F + F), j * F); };
      for (const L of B.layers) { const bk = L.buckets; if (!bk.__c0) { bk.__c0 = bk.commit; bk.commit = function () { for (const lv of this.lods) sortB(lv); return this.__c0(); }; } L._built.version = -1; }`,
    wkPrzywroc: 'for (const L of S.belt.layers) { const bk = L.buckets; if (bk.__c0) { delete bk.commit; delete bk.__c0; } L._built.version = -1; }' },
  // FLATB / FLATP: skały tła / PLAY z trywialnym fragmentem (materiał mapy cienia — te same wierzchołki, ta sama kolejka
  //   i stan głębi) — koszt fragmentów skał = baza − sonda (reszta: wierzchołki, raster, nadmiarowe cieniowanie kwadów).
  //   Nowe pipeline'y kompilują się synchronicznie przy pierwszym rysunku (sonda — nie w grze).
  FLATB: { opis: 'sonda: skały tła z trywialnym fragmentem (koszt fragmentów)', ustal: 3, po: 1.5,
    wk: 'const B = S.belt, SM = B.atlas.maps[0].mesh.material.constructor; B.__fm = B.__fm || []; for (const L of B.layers.slice(1)) { const m = L.__flat || (L.__flat = new SM(L.material)); m.transparent = true; m.blending = 0; m.depthWrite = true; m.depthTest = true; m.name = "sonda:flatB"; for (const bk of [L.buckets, L.moonBuckets]) for (const d of bk.lods) { B.__fm.push([d.mesh, d.mesh.material]); d.mesh.material = m; } }',
    wkPrzywroc: 'for (const [m, mat] of S.belt.__fm) m.material = mat; S.belt.__fm = []' },
  FLATP: { opis: 'sonda: skały PLAY z trywialnym fragmentem (koszt fragmentów)', ustal: 3, po: 1.5,
    wk: 'const B = S.belt, SM = B.atlas.maps[0].mesh.material.constructor; B.__fm = B.__fm || []; const L = B.layers[0]; const m = L.__flat || (L.__flat = new SM(L.material)); m.name = "sonda:flatP"; for (const bk of [L.buckets, L.moonBuckets]) for (const d of bk.lods) { B.__fm.push([d.mesh, d.mesh.material]); d.mesh.material = m; }',
    wkPrzywroc: 'for (const [m, mat] of S.belt.__fm) m.material = mat; S.belt.__fm = []' }
};

// OBRAZ A/B W PAUZIE (--obrazAB CRoff,…): bufor sceny (composerTarget po passach — HDR przed postem) odczytany w workerze:
// A, A2 (kontrola — co rusza się w pauzie: zegar efektów biegnie), B z wariantem — odstępy A → A2 i A2 → B równe (czas
// ustalenia wariantu). Wynik: piksele różne (którykolwiek kanał RGB) i największa różnica (półfloat) A–A2 oraz A2–B.
// Wariant bez zmiany obrazu: A2–B na poziomie kontroli A–A2.
const OBRAZ_CZYTAJ = (slot) => `(async () => {
  const C = globalThis.__C3, R = C.renderer, rt = C.composerTarget;
  const a = await R.readRenderTargetPixelsAsync(rt, 0, 0, rt.width, rt.height);
  (globalThis.__obraz || (globalThis.__obraz = {}))['${slot}'] = a;
  return { n: a.length, typ: a.constructor.name, w: rt.width, h: rt.height };
})()`;
const OBRAZ_ROZNICA = (s1, s2, maska = '') => `(() => {
  const O = globalThis.__obraz || {}, a = O['${s1}'], b = O['${s2}'];
  if (!a || !b || a.length !== b.length) return { blad: 'brak odczytu' };
  const M = '${maska}' ? ((globalThis.__obrazMaski || (globalThis.__obrazMaski = {}))['${maska}'] = new Uint8Array(a.length >> 2)) : null;
  const h2f = (h) => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; return e === 0 ? s * m * 5.960464477539063e-8 : e === 31 ? (m ? NaN : s * Infinity) : s * Math.pow(2, e - 15) * (1 + m / 1024); };
  const half = a instanceof Uint16Array, val = (x) => (half ? h2f(x) : x);
  const W = globalThis.__C3.composerTarget.width, GX = 16, GY = 4, siatka = new Array(GX * GY).fill(0), probki = [];
  let px = 0, maks = 0, sum = 0; const n = a.length >> 2;
  for (let i = 0; i < n; i++) {
    const o = i * 4; let diff = false, dm = 0;
    for (let c = 0; c < 3; c++) if (a[o + c] !== b[o + c]) { diff = true; const d = Math.abs(val(a[o + c]) - val(b[o + c])); if (d > maks) maks = d; if (d > dm) dm = d; sum += d; }
    if (diff) {
      px++;
      if (M) M[i] = 1;
      const x = i % W, y = (i / W) | 0;
      siatka[Math.min(GY - 1, (y * GY / (n / W)) | 0) * GX + Math.min(GX - 1, (x * GX / W) | 0)]++;
      if (probki.length < 24 && (px % 97) === 1) probki.push([x, y, +dm.toFixed(4), [0, 1, 2].map((c) => +val(a[o + c]).toFixed(4)), [0, 1, 2].map((c) => +val(b[o + c]).toFixed(4))]);
    }
  }
  return { pikseli: n, rozne: px, rozneProc: +(100 * px / n).toFixed(4), maks: +maks.toFixed(5), srednia: +(sum / n).toFixed(7), siatka16x4: siatka, probki };
})()`;

// Etykiety compute gazu w sondzie GPU (2026-10-30): w kroku „gaz przestrzeni” wywołanie map (kGas + kLight) jako
// `fx:gaz mapy`, pył jako `fx:gaz pył` — reszta (pole) zostaje `fx:gaz przestrzeni`; czas GPU map wprost ze znacznika
// (koszt próbek na teksel i rozmiaru map bez A/B okien). Owija renderer.compute NA sondzie (etykieta w chwili wywołania).
const SONDA_GAZ_ETYKIETY = `(() => {
  const C = globalThis.__C3, S = globalThis.__ST, P = globalThis.__gpuProbe, r = C && C.renderer;
  if (!r || !P) return 'brak sondy';
  if (r.__gazEtyk) return 'już';
  // pipeline'y compute tworzone po starcie gry (three r183 tworzy je synchronicznie — każdy nowy w grze = przestój):
  // licznik na całą sesję od instalacji (sonda liczy je tylko w oknach)
  const dev = r.backend && r.backend.device;
  if (dev && !globalThis.__cSync) {
    const cs = globalThis.__cSync = { n: 0, lista: [] }, cp0 = dev.createComputePipeline;
    dev.createComputePipeline = function (d) {
      cs.n++;
      if (cs.lista.length < 20) {
        // skąd: etykieta deskryptora, krok Core3D.fx (etykieta sondy), klatka three i stos bez three / Vite
        const st = String(new Error().stack || '').split('\\n').slice(2).filter((l) => !/node_modules|three|vite-deps|\\.vite\\/deps|<anonymous>|eval at/.test(l)).slice(0, 8).map((l) => l.trim().slice(0, 160));
        cs.lista.push({ label: String((d && d.label) || '?'), fx: P.curLabel || '', klatka: r.info && r.info.frame, t: Math.round(performance.now()), stos: st });
      }
      return cp0.apply(this, arguments);
    };
  }
  const c0 = r.__gazEtyk = r.compute;
  r.compute = function (nodes) {
    const SG = S && S.spaceGas, M = SG && SG.maps, D = SG && SG.dust;
    let lab = null;
    if (M && Array.isArray(nodes) && nodes[0] === M.kGas) lab = 'fx:gaz mapy';
    else if (D && D.kStep && (nodes === D.kStep || (Array.isArray(nodes) && nodes.indexOf(D.kStep) >= 0))) lab = 'fx:gaz pył';
    if (!lab || !P.curLabel || P.curLabel.indexOf('fx:gaz') !== 0) return c0.apply(this, arguments);
    const prev = P.curLabel;
    P.curLabel = lab;
    try { return c0.apply(this, arguments); } finally { P.curLabel = prev; }
  };
  return 'ok';
})()`;

// Rozkład skał w kadrze (koniec okna): instancje na koszyk LOD, suma pól rzutów [px bufora] wobec ekranu (nadmiar
// rysowania), liczba skał drobnych (promień < 2 / 4 / 9 px — trójkąty siatki LOD0 mniejsze od kwadu 2 × 2)
const STAT_SKAL = `(() => {
  const S = globalThis.__ST, C = globalThis.__C3, B = S.belt;
  if (!B || !B.layers) return null;
  const f = B._frame, v = B._view, zoom = v.zoom, focal = f.focalPx, camZ = focal / zoom;
  const W = C.composerTarget.width, H = C.composerTarget.height;
  const out = { ekranPx: W * H, zoom: +zoom.toFixed(4), camZ: Math.round(camZ), warstwy: [] };
  B.layers.forEach((L) => {
    const persp = L.perspective;
    const w = { pasmo: L.band.id, lod: [0, 0, 0, 0, 0, 0], poleLod: [0, 0, 0, 0, 0, 0], pole: 0, ponizej2px: 0, ponizej4px: 0, ponizej9px: 0, n: 0 };
    for (const bk of [L.buckets, L.moonBuckets]) bk.lods.forEach((d, i) => {
      let area = 0;
      for (let s = 0; s < d.count; s++) {
        const b = s * 20, r = d.data[b + 3], z = d.data[b + 2];
        const rPx = r * (persp ? focal / Math.max(1, camZ - z) : zoom);
        const st = (d.data[b + 16] + d.data[b + 17] + d.data[b + 18]) / 3;
        area += Math.PI * rPx * rPx * st * st;
        if (rPx < 2) w.ponizej2px++; else if (rPx < 4) w.ponizej4px++; else if (rPx < 9) w.ponizej9px++;
      }
      w.lod[i] += d.count; w.poleLod[i] = Math.round(w.poleLod[i] + area); w.pole += area; w.n += d.count;
    });
    w.pole = Math.round(w.pole); w.udzialEkranu = +(w.pole / (W * H)).toFixed(3);
    out.warstwy.push(w);
  });
  return out;
})()`;
// ── ZRZUTY A/B (--zrzutyAB <katalog>, 2026-10-29): przełączniki zmian wyglądu poprawek gazu i pola (stara wartość ↔ nowa)
// w tym samym kadrze — zrzuty PNG strony do oceny okiem, z danymi kadru (zanik, pokrycie kadru oknem, płaty mgły, ślad za
// rufą). Dla każdego zoomu z --zoomyAB (blisko, srednio, daleko, max):
//  1) przelot od miejsca „pole”: pole gazu od nowa (requestReset; sprężyna śladu okna na stronie wyzerowana w trzymaniu —
//     każdy przelot startuje z tego samego stanu), rozgrzanie 3 s, ciąg W przez --lotAB s, PAUZA (ten sam stan gry i kadr):
//     `nowe`, `nowe-kontrola` (szum pauzy — zegar efektów biegnie), dla każdego przełącznika ZAB_PAUZA `<n>-stare` (potem
//     przywrócenie), `nowe-koniec`;
//  2) przełączniki zależne od historii pola (ZAB_LOT: S1 — okno pola przy kamerze, S3 — ciśnienie od zera przy
//     przesunięciu) — drugi przelot ze starą wartością i trzeci (kontrola lot ↔ lot) z nową, pauza po tym samym czasie;
//  3) --rampaAB 1: rampa zoomu w pauzie przy zoomie bliskim (drabina teksla S2: okręt trzymany, zoom × 1,006 na kadr —
//     tempo sprężyny po ząbku kółka) dla nowe i stare, kadry `rampa-<strona>-NN` z kamerą (obróbka: skrypt poza grą).
const ZAB_PAUZA = [
  { n: 'S5', opis: 'gaz: dawny zanik przy oddaleniu — max(pół szer., pół wys.): 32:9 gaśnie od zoomu 0,064, płytkie płaty mgły pasa wracają', wk: 'S.spaceGas.tune.fadeAspect = 0', wkP: 'S.spaceGas.tune.fadeAspect = 16 / 9' },
  { n: 'ENV', opis: 'gaz: dawna siatka obwiedni (samo okno × 1,3 — przy oddaleniu mapa sięga poza siatkę, pole dalekie z rozmazanego brzegu)', strona: 'window.SpaceGasInputTune.envCover = false', stronaP: 'window.SpaceGasInputTune.envCover = true', ustal: 2.5 },
  { n: 'PYL', opis: 'pył gazu: dawny twardy brzeg okna pola', wk: 'S.spaceGas.tune.dustEdge = false', wkP: 'S.spaceGas.tune.dustEdge = true' },
  { n: 'S2', opis: 'gaz i ośrodek pasa: teksel map / kolumna ośrodka wprost z kadru (bez drabiny) — w pauzie tylko inny teksel; drganie widać w rampie', wk: 'S.spaceGas.tune.texelLadder = false; S.belt.volume.tune.cellLadder = false', wkP: 'S.spaceGas.tune.texelLadder = true; S.belt.volume.tune.cellLadder = true' },
  // poprawki drżenia 2026-10-29 wieczór zmieniające nieruchomy kadr (tylko przy oddaleniu; przy zbliżeniu bez zmian)
  { n: 'D2', opis: 'gaz: mapa w warstwie odczytem dwuliniowym (dawniej — schodki teksla przy oddaleniu; B-spline do decyzji użytkownika: miękkszy o ~½ teksla)', wk: 'S.spaceGas.tune.mapTaps = 1; S.spaceGas.tune.layerCubic = false', wkP: 'S.spaceGas.tune.mapTaps = 1; S.spaceGas.tune.layerCubic = true' },
  { n: 'D3', opis: 'pył gazu: dawny bok w j. świata (drobiny < 2,5 px — w kadrze nieruchomym iskry 1 px albo brak)', wk: 'S.spaceGas.tune.dustMinPx = 0', wkP: 'S.spaceGas.tune.dustMinPx = 2.5' },
  // D5 odwrotnie: kadr „D5-stare” = PROPOZYCJA lodMean wł. (domyślnie wył. — dawne cele); do decyzji użytkownika
  { n: 'D5', opis: 'gaz: średnie kanałów wygaszonej faktury — propozycja lodMean wł. (siarka −13%, lód +25%, wyrzut −30% przy oddaleniu; domyślnie wył.)', wk: 'S.spaceGas.tune.lodMean = true', wkP: 'S.spaceGas.tune.lodMean = false' },
  { n: 'STARE', opis: 'poprawki wydajności pola wył. (CRoff + L0 + Z0 + V0) — obraz ma być ten sam', wk: 'C.clearInPass = false; C.msaaResolveOnce = false; S.belt.setRockOrder(false); S.belt.stampEnabled = false; S.belt.veil.setDepthCull(false)',
    wkP: 'C.clearInPass = true; C.msaaResolveOnce = true; S.belt.setRockOrder(true); S.belt.stampEnabled = true; S.belt.veil.setDepthCull(true)', ustal: 2.5 }
];
const ZAB_LOT = { blisko: ['S3'], srednio: ['S1'], daleko: ['S1'], max: ['S1'] };
const AB_DALEKO = listaArg(args.ab, ['G0', 'G1', 'G2', 'G3', 'G4', 'B0', 'B1', 'B1t', 'B1p', 'B1m', 'B1r', 'B1s', 'B1d', 'B2', 'B3', 'B4', 'B6', 'B8', 'B9', 'K0', 'C1', 'C2', 'C3', 'C4', 'C5', 'P1', 'P2', 'FX']);
const AB_BLISKO = args.ab === '0' ? [] : listaArg(args.abBlisko, ['G0', 'B0', 'B1', 'B1p', 'B1t', 'B2', 'B3', 'K0', 'C3', 'C4', 'C5']);
const AB_LOT = args.ab === '0' ? [] : listaArg(args.abLot, ['G0', 'B0', 'K0', 'C5', 'FX']);
const AB_SLAD = new Set(String(args.abSlad || 'baza,G0,B0,K0,C5').split(','));
for (const n of [...AB_DALEKO, ...AB_BLISKO, ...AB_LOT]) if (!WARIANTY[n]) { console.error('nieznany wariant', n); process.exit(1); }
for (const w of listaArg(args.abLotStaly, [])) for (const n of (w.split(':')[1] ? w.split(':')[1].split('+') : listaArg(args.abLotStalyWarianty, []))) if (!WARIANTY[n]) { console.error('nieznany wariant (abLotStaly)', n); process.exit(1); }

const report = {
  args, tryb: OKNO ? 'okno z vsync' : TAKT ? 'headless z taktem monitora (rAF ~240 Hz)' : 'headless (bez vsync)', rozmiar: [W, H], zoomy: { blisko: ZB, srednio: ZS, daleko: ZD, maks: ZM }, chrome: CHROME_TRYB, devFeatures: DEV_FEATURES,
  cisza: null, maszynaStart: null, okna: [], slady: {}, ab: [], abPodsumowanie: [], gaz: {}, oddalenie: {}, slad: {}, skaly: {}, obrazAB: [], zrzuty: [],
  obceWTrakcie: [], wkLogi: [], strona: [], bledy: []
};

// ── maszyna: obce harnessy, nvidia-smi, liczniki Windows ─────────────────────────────────────────────────────────
function psRun(cmd, timeoutMs = 30000) {
  return new Promise((ok) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { maxBuffer: 64 << 20, windowsHide: true, timeout: timeoutMs },
      (err, stdout) => ok(String(stdout || '')));
  });
}
let mojPort = null;
async function obceProcesy() {
  const txt = await psRun(`Get-CimInstance Win32_Process -Filter "Name='node.exe' OR Name='chrome.exe' OR Name='electron.exe'" | ForEach-Object { "$($_.ProcessId)|$($_.Name)|$($_.CommandLine)" }`);
  const rows = [];
  for (const line of txt.split(/\r?\n/)) {
    const i1 = line.indexOf('|'), i2 = line.indexOf('|', i1 + 1);
    if (i1 < 0 || i2 < 0) continue;
    const pid = Number(line.slice(0, i1)), name = line.slice(i1 + 1, i2).toLowerCase(), cmd = line.slice(i2 + 1);
    if (!cmd || pid === process.pid) continue;
    if (name === 'node.exe' && /scripts[\\/][^"'\s]*\.mjs/i.test(cmd) && !/scripts[\\/]webgpu[\\/]gpu-pas-gra\.mjs/i.test(cmd)) rows.push({ pid, cmd: cmd.slice(0, 220) });
    else if (name === 'node.exe' && /scripts[\\/]webgpu[\\/]gpu-pas-gra\.mjs/i.test(cmd)) rows.push({ pid, cmd: cmd.slice(0, 220) });   // drugi egzemplarz tego narzędzia
    else if (name === 'node.exe' && /(^|\s)--test(\s|=|$)/.test(cmd)) rows.push({ pid, cmd: cmd.slice(0, 220) });   // node --test (zestaw testów — CPU)
    else if (name !== 'node.exe') {
      const m = /--remote-debugging-port=(\d+)/.exec(cmd);
      if (m && (mojPort === null || Number(m[1]) !== mojPort)) rows.push({ pid, cmd: cmd.slice(0, 220) });
    }
  }
  return rows;
}
async function czekajNaCisze() {
  if (!(CISZA > 0)) return { pominieta: true };
  const t0 = Date.now();
  let quietFrom = Date.now(), last = [];
  const log = [];
  for (;;) {
    const obce = await obceProcesy();
    if (obce.length) {
      last = obce;
      if (!log.length || log[log.length - 1].n !== obce.length) log.push({ s: Math.round((Date.now() - t0) / 1000), n: obce.length, obce: obce.slice(0, 4) });
      console.log(`cisza: zajęte (${obce.length}) — ${obce.slice(0, 2).map((o) => o.cmd.slice(0, 90)).join(' | ')}`);
      if (Date.now() - t0 > CISZA_MAKS * 1000) return { czekano_s: Math.round((Date.now() - t0) / 1000), zajete: true, log, ostatnie: last };
      await sleep(30000);
      quietFrom = Date.now();
      continue;
    }
    if (Date.now() - quietFrom >= CISZA * 1000) return { czekano_s: Math.round((Date.now() - t0) / 1000), zajete: false, log };
    await sleep(5000);
  }
}
// League of Legends: mecz (`League of Legends.exe`) = user gra → koniec pomiarów GPU; klient (`LeagueClient*`) — notatka
function ligaProcesy() {
  return new Promise((ok) => {
    execFile('tasklist', ['/FO', 'CSV', '/NH'], { windowsHide: true, maxBuffer: 16 << 20, timeout: 15000 }, (err, stdout) => {
      const s = String(stdout || '');
      ok({ mecz: /"(League of Legends|forzahorizon6)\.exe"/i.test(s), klient: /"LeagueClient(Ux)?(Render)?\.exe"/i.test(s) });
    });
  });
}
let ligaStraz = null;
async function topCpu() {
  const txt = await psRun(`Get-Process | Sort-Object CPU -Descending | Select-Object -First 10 | ForEach-Object { "$($_.Name)|$([math]::Round($_.CPU,0))|$([int]($_.WorkingSet64/1MB))" }`);
  return txt.split(/\r?\n/).filter(Boolean).map((l) => l.split('|'));
}

/** nvidia-smi: zajętość, pamięć, moc, zegary, PCIe (co ms) + dmon (rxpci / txpci MB/s, sm %, mem %). */
function startSmi(ms = 500) {
  const samples = [], dm = [];
  const procs = [];
  try {
    const p = spawn('nvidia-smi', ['--query-gpu=utilization.gpu,utilization.memory,memory.used,power.draw,clocks.gr,clocks.mem,temperature.gpu,pcie.link.gen.current,pcie.link.width.current',
      '--format=csv,noheader,nounits', '-lms', String(ms)], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
    procs.push(p);
    let buf = '';
    p.stdout.on('data', (d) => {
      buf += d.toString();
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        const [u, um, mem, pw, clk, mclk, temp, gen, width] = line.split(',').map((x) => Number(x.trim()));
        if (Number.isFinite(u)) samples.push({ t: Date.now(), u, um, mem, pw, clk, mclk, temp, gen, width });
      }
    });
  } catch (_) { /* brak nvidia-smi */ }
  try {
    const p = spawn('nvidia-smi', ['dmon', '-s', 'ut', '-d', '1'], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
    procs.push(p);
    let buf = '';
    p.stdout.on('data', (d) => {
      buf += d.toString();
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line || line.startsWith('#')) continue;
        const v = line.split(/\s+/).map(Number);
        // idx sm mem enc dec jpg ofa rxpci txpci
        if (v.length >= 9 && Number.isFinite(v[1])) dm.push({ t: Date.now(), sm: v[1], mem: v[2], rx: v[7], tx: v[8] });
      }
    });
  } catch (_) { /* brak dmon */ }
  return {
    samples, dm,
    okno(t0, t1 = Date.now()) {
      const a = samples.filter((s) => s.t >= t0 && s.t <= t1);
      const b = dm.filter((s) => s.t >= t0 && s.t <= t1 + 1000);
      if (!a.length) return null;
      const avg = (arr, k) => (arr.length ? +(arr.reduce((x, s) => x + (Number.isFinite(s[k]) ? s[k] : 0), 0) / arr.length).toFixed(1) : null);
      const max = (arr, k) => (arr.length ? Math.max(...arr.map((s) => (Number.isFinite(s[k]) ? s[k] : 0))) : null);
      return { n: a.length, zajetosc: avg(a, 'u'), zajetoscMaks: max(a, 'u'), pamiecKontr: avg(a, 'um'), pamiecMB: avg(a, 'mem'), pamiecMaksMB: max(a, 'mem'),
        mocW: avg(a, 'pw'), zegarMHz: avg(a, 'clk'), zegarPamMHz: avg(a, 'mclk'), pcie: a[a.length - 1].gen + 'x' + a[a.length - 1].width,
        dmon: b.length ? { n: b.length, sm: avg(b, 'sm'), mem: avg(b, 'mem'), rxMBs: avg(b, 'rx'), txMBs: avg(b, 'tx'), rxMaks: max(b, 'rx'), txMaks: max(b, 'tx') } : null };
    },
    stop() { for (const p of procs) { try { p.kill(); } catch (_) {} } }
  };
}

/** Liczniki Windows (Get-Counter co 1 s): pamięć GPU procesu GPU Chrome i karty (dedykowana / współdzielona), silniki. */
function startLiczniki(gpuPid) {
  const samples = [];
  const dwmPs = '(Get-Process dwm | Select-Object -First 1).Id';
  // bez pid procesu GPU Chrome (0) — tylko karta i dwm (ścieżka bez instancji psuje całe Get-Counter)
  const procCnt = gpuPid > 0 ? `('\\GPU Process Memory(pid_{0}_*)\\Dedicated Usage' -f $gp), ('\\GPU Process Memory(pid_{0}_*)\\Shared Usage' -f $gp), ('\\GPU Engine(pid_{0}_*)\\Utilization Percentage' -f $gp), ` : '';
  const ps = `$gp = ${gpuPid}; $d = ${dwmPs}; $c = @(${procCnt}'\\GPU Adapter Memory(*)\\Dedicated Usage', '\\GPU Adapter Memory(*)\\Shared Usage', ('\\GPU Engine(pid_{0}_*engtype_3D)\\Utilization Percentage' -f $d)); Get-Counter -Counter $c -SampleInterval 1 -Continuous -ErrorAction SilentlyContinue | ForEach-Object { $t = [DateTimeOffset]::new($_.Timestamp).ToUnixTimeMilliseconds(); foreach ($s in $_.CounterSamples) { '{0}|{1}|{2}' -f $t, $s.Path, [math]::Round($s.CookedValue, 1) } }`;
  let proc = null;
  try {
    proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
    let buf = '';
    proc.stdout.on('data', (d) => {
      buf += d.toString();
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        const p = line.split('|');
        if (p.length !== 3) continue;
        const t = Number(p[0]), v = Number(String(p[2]).replace(',', '.'));
        if (Number.isFinite(t) && Number.isFinite(v)) samples.push({ t, path: p[1].toLowerCase(), v });
      }
    });
  } catch (_) { proc = null; }
  return {
    samples,
    okno(t0, t1 = Date.now()) {
      const a = samples.filter((s) => s.t >= t0 - 500 && s.t <= t1 + 500);
      if (!a.length) return null;
      const byT = new Map();
      for (const s of a) { let m = byT.get(s.t); if (!m) byT.set(s.t, m = []); m.push(s); }
      const rows = [];
      for (const [, list] of byT) {
        const r = { chromeDed: 0, chromeShared: 0, kartaDed: 0, kartaShared: 0, dwm3D: 0, silniki: {} };
        for (const s of list) {
          if (s.path.includes('gpu process memory') && s.path.includes('dedicated usage')) r.chromeDed = Math.max(r.chromeDed, s.v);
          else if (s.path.includes('gpu process memory') && s.path.includes('shared usage')) r.chromeShared = Math.max(r.chromeShared, s.v);
          else if (s.path.includes('gpu adapter memory') && s.path.includes('dedicated usage')) r.kartaDed = Math.max(r.kartaDed, s.v);
          else if (s.path.includes('gpu adapter memory') && s.path.includes('shared usage')) r.kartaShared = Math.max(r.kartaShared, s.v);
          else if (s.path.includes('gpu engine')) {
            const m = /pid_(\d+)_.*engtype_([a-z0-9_]+)\)/.exec(s.path);
            if (!m) continue;
            if (Number(m[1]) === gpuPid) r.silniki[m[2]] = (r.silniki[m[2]] || 0) + s.v;
            else r.dwm3D += s.v;
          }
        }
        rows.push(r);
      }
      const n = rows.length;
      const avg = (k) => +(rows.reduce((x, r) => x + r[k], 0) / n);
      const sil = {};
      for (const r of rows) for (const [k, v] of Object.entries(r.silniki)) sil[k] = (sil[k] || 0) + v / n;
      for (const k of Object.keys(sil)) sil[k] = +sil[k].toFixed(1);
      const MB = 1048576;
      return { n, chromeDedMB: Math.round(avg('chromeDed') / MB), chromeSharedMB: Math.round(avg('chromeShared') / MB),
        kartaDedMB: Math.round(avg('kartaDed') / MB), kartaSharedMB: Math.round(avg('kartaShared') / MB), dwm3D: +avg('dwm3D').toFixed(1), silnikiChrome: sil };
    },
    stop() { try { proc && proc.kill(); } catch (_) {} }
  };
}
// Ekran włączony na czas pomiaru (--okno 1): Chrome oznacza okno jako zasłonięte, gdy ekran zgasł po bezczynności
// (visibilityState 'hidden', rAF stoi — 2026-10-29 przebieg próbny stał na ekranie ładowania). Pomocnik trzyma
// SetThreadExecutionState(ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED) do końca przebiegu i budzi ekran
// ruchem myszy o 0 px (bez zmiany ustawień zasilania; po zamknięciu pomocnika system wraca do swoich limitów).
function startEkran() {
  const ps = `Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class KeepScreen { [DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(int f); [DllImport("user32.dll")] public static extern void mouse_event(uint f, int dx, int dy, uint d, IntPtr e); }'; [void][KeepScreen]::SetThreadExecutionState(-2147483645); [KeepScreen]::mouse_event(1, 0, 0, 0, [IntPtr]::Zero); 'ekran: ok'; while ($true) { Start-Sleep -Seconds 20; [void][KeepScreen]::SetThreadExecutionState(-2147483645) }`;
  let proc = null;
  try { proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { stdio: 'ignore', windowsHide: true }); } catch (_) { proc = null; }
  return { stop() { try { proc && proc.kill(); } catch (_) {} } };
}
// Okno przeglądarki harnessu na cały ekran (0, 0, W, H) i nad innymi — --start-fullscreen bywa ignorowane, gdy Chrome
// startuje przy zgaszonym ekranie albo w tle innego okna.
async function oknoNaEkran(port) {
  const ps = `Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class WinPos { [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int cx, int cy, uint f); [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c); [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; } [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r); [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h); }'; $b = Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*--remote-debugging-port=${port}*' -and $_.CommandLine -notlike '*--type=*' } | Select-Object -First 1; if (-not $b) { 'brak procesu'; exit }; $h = [IntPtr](Get-Process -Id $b.ProcessId).MainWindowHandle; if ($h -eq [IntPtr]::Zero) { 'brak okna'; exit }; [void][WinPos]::ShowWindow($h, 9); [void][WinPos]::SetWindowPos($h, [IntPtr](-1), 0, 0, ${W}, ${H}, 0x0040); $r = New-Object WinPos+RECT; [void][WinPos]::GetWindowRect($h, [ref]$r); "okno $($r.L),$($r.T),$($r.R),$($r.B) widoczne=$([WinPos]::IsWindowVisible($h)) pierwszy_plan=$([WinPos]::GetForegroundWindow() -eq $h)"`;
  return (await psRun(ps)).trim();
}
// Proces GPU Chrome harnessu: dziecko procesu przeglądarki z naszym portem debugowania; zapasowo — proces GPU
// utworzony po starcie narzędzia (przebieg próbny 2026-10-29 nie znalazł dziecka po ParentProcessId → liczniki null).
async function znajdzProcesGpu(port) {
  const txt = await psRun(`Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | ForEach-Object { $t = 0; try { $t = [DateTimeOffset]::new($_.CreationDate).ToUnixTimeMilliseconds() } catch {}; "$($_.ProcessId)|$($_.ParentProcessId)|$t|$($_.CommandLine)" }`);
  const all = [];
  for (const line of txt.split(/\r?\n/)) {
    const p = line.split('|');
    if (p.length < 4) continue;
    all.push({ pid: Number(p[0]), ppid: Number(p[1]), t0: Number(p[2]), cmd: p.slice(3).join('|') });
  }
  const browsers = all.filter((r) => r.cmd.includes(`--remote-debugging-port=${port}`) && !/--type=/.test(r.cmd)).map((r) => r.pid);
  const gpus = all.filter((r) => /--type=gpu-process/.test(r.cmd));
  const ours = new Set(browsers);
  // potomkowie przeglądarki harnessu (gdyby proces GPU wisiał pod procesem pośrednim)
  for (let changed = true; changed;) {
    changed = false;
    for (const r of all) if (!ours.has(r.pid) && ours.has(r.ppid)) { ours.add(r.pid); changed = true; }
  }
  let gpu = gpus.find((r) => browsers.includes(r.ppid)) || gpus.find((r) => ours.has(r.pid)) || null;
  let jak = gpu ? 'rodzic' : null;
  if (!gpu) {
    const nowe = gpus.filter((r) => r.t0 >= tStart - 2000).sort((a, b) => b.t0 - a.t0);
    if (nowe.length) { gpu = nowe[0]; jak = nowe.length > 1 ? 'czas-niepewny' : 'czas'; }
  }
  return { browser: browsers[0] ?? null, browsers, gpu: gpu ? gpu.pid : null, jak,
    kandydaci: gpus.map((r) => ({ pid: r.pid, ppid: r.ppid, sOdStartu: Math.round((r.t0 - tStart) / 1000) })) };
}

// ── Vite, Chrome, CDP ───────────────────────────────────────────────────────────────────────────────────────────
report.ligaStart = await ligaProcesy();
if (report.ligaStart.mecz) {
  console.error('League of Legends: mecz trwa — bez pomiarów GPU');
  report.bledy.push('LoL: mecz przed startem — bez pomiaru');
  writeJson(join(out, 'raport.json'), report);
  process.exit(4);
}
report.cisza = await czekajNaCisze();
console.log('cisza:', JSON.stringify(report.cisza));
if (report.cisza.zajete) { console.error('maszyna zajęta przez inne pomiary — przerywam bez pomiaru'); writeJson(join(out, 'raport.json'), report); process.exit(3); }
watchdog = setTimeout(() => { console.error('STRAŻNIK: przebieg > 45 min — koniec'); report.bledy.push('strażnik czasu 45 min'); finish(2); }, 45 * 60 * 1000);
report.maszynaStart = { ...(await stanMaszyny()), topCpu: await topCpu() };
console.log('maszyna:', JSON.stringify(report.maszynaStart.gpu), report.maszynaStart.topCpu.slice(0, 5).map((r) => r.join(':')).join(' '));
const smi = startSmi(500);
const ekran = OKNO ? startEkran() : null;
const { server, base } = await startVite(Number(args.port || 5397));
const extraArgs = ['--no-first-run', '--no-default-browser-check'];
if (OKNO) extraArgs.push('--window-position=0,0', '--start-fullscreen', '--disable-backgrounding-occluded-windows');
if (DEV_FEATURES) extraArgs.push('--enable-webgpu-developer-features');
if (args.chromeArgs) extraArgs.push(...String(args.chromeArgs).split(' ').filter(Boolean));
// --takt 1: headless bez flag „bez limitu klatek” startChrome (headless: false + własne --headless=new) — rAF z taktem
// monitora (~240 Hz), jak u gracza z VSync, bez okna na pulpicie
if (TAKT && !OKNO) extraArgs.push('--headless=new');
const chrome = await startChrome({ width: W, height: H, renderMode: 'worker', headless: OKNO || TAKT ? false : undefined,
  webgpu: CHROME_TRYB === 'gracz' ? false : undefined, extraArgs });
const { cdp } = chrome;
// mecz League of Legends w trakcie — koniec pomiarów GPU (raport z tym, co jest)
ligaStraz = setInterval(() => {
  ligaProcesy().then((l) => {
    if (!l.mecz || report.ligaStop) return;
    report.ligaStop = { s: Math.round((Date.now() - tStart) / 1000) };
    console.error('League of Legends: mecz wystartował — koniec pomiarów GPU');
    report.bledy.push(`LoL: mecz w ${report.ligaStop.s} s — przebieg przerwany`);
    finish(4);
  }).catch(() => {});
}, 5000);
try { mojPort = Number(/:(\d+)\//.exec(cdp.ws.url)[1]); } catch (_) { mojPort = null; }
const ev = (e, t = 120000) => evaluate(cdp, e, t);
let liczniki = null;

const wk = { sid: null, id: 8000000 };
const wkSend = (method, params = {}, timeoutMs = 60000) => new Promise((ok, reject) => {
  if (!wk.sid) { reject(new Error('brak sesji workera')); return; }
  const id = ++wk.id;
  const timer = setTimeout(() => { cdp.pending.delete(id); reject(new Error(`limit ${method}`)); }, timeoutMs);
  cdp.pending.set(id, { ok: (r) => { clearTimeout(timer); ok(r); }, reject: (e) => { clearTimeout(timer); reject(e); } });
  cdp.ws.send(JSON.stringify({ id, method, params, sessionId: wk.sid }));
});
const wkEval = async (expression, timeoutMs = 60000) => {
  const r = await wkSend('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, timeoutMs);
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};
cdp.on((msg) => {
  if (msg.method === 'Target.attachedToTarget') {
    const ti = msg.params?.targetInfo;
    if (ti?.type === 'worker' && /render\.worker/.test(ti.url || '')) { wk.sid = msg.params.sessionId; wkSend('Runtime.enable').catch(() => {}); }
    return;
  }
  if (msg.method === 'Runtime.consoleAPICalled') {
    const text = msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 400);
    const row = { s: +((Date.now() - tStart) / 1000).toFixed(1), type: msg.params.type, text };
    if (msg.sessionId && msg.sessionId === wk.sid) { if (report.wkLogi.length < 400) report.wkLogi.push(row); }
    else if (!msg.sessionId && /warn|error/.test(msg.params.type) && report.strona.length < 200) report.strona.push(row);
  }
  if (msg.method === 'Runtime.exceptionThrown' && report.strona.length < 200) {
    report.strona.push({ s: +((Date.now() - tStart) / 1000).toFixed(1), type: 'exception', text: String(msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text).slice(0, 400) });
  }
});
await cdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
// gra swobodna (kampania domyślna blokuje start) + rejestrator odstępów rAF strony (histogram w odświeżeniach 240 Hz)
await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('sc_story_campaign', '0'); localStorage.setItem('sc_story_tutorial', '0'); } catch (e) {}
(() => {
  const R = window.__rafRec = { n: 0, max: 0, slow: 0, last: 0, h: new Int32Array(10) };
  const raf = (t) => { if (R.last) { const d = t - R.last; R.n++; if (d > R.max) R.max = d; if (d > 50) R.slow++; R.h[Math.min(9, Math.round(d / (1000 / 240)))]++; } R.last = t; requestAnimationFrame(raf); };
  requestAnimationFrame(raf);
})();` });

const KEYS = { w: { key: 'w', code: 'KeyW', windowsVirtualKeyCode: 87 }, d: { key: 'd', code: 'KeyD', windowsVirtualKeyCode: 68 } };
const down = (k) => cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', ...KEYS[k] });
const up = (k) => cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...KEYS[k] });

const GUARD = `(() => {
  if (window.__guard) return true;
  window.__guard = setInterval(() => {
    const s = window.ship;
    if (!s) return;
    if (s.hull) s.hull.val = s.hull.max;
    if (s.shield) s.shield.val = s.shield.max;
    if (window.fireControl) window.fireControl.posture = 'hold';
  }, 100);
  return true;
})()`;

// Atlas w gęstym polu (miejsce „pole” dema asteroid), trzymany pętlą rAF (__hold), kamera statku z zadanym zoomem
const NA_MIEJSCE = (z, dx = 0, dy = 0) => `(async () => {
  const Wd = await import('/dema/asteroidy-webgpu/world.js');
  const s0 = Wd.SPOTS.field, s = { x: s0.x + ${Number(dx) || 0}, y: s0.y + ${Number(dy) || 0} };
  window.__hold = { x: s.x, y: s.y, heading: -0.4, on: true };
  if (!window.__holdLoop) {
    window.__holdLoop = true;
    const tick = () => {
      const H = window.__hold;
      if (H && H.on) { const p = window.ship; p.pos.x = H.x; p.pos.y = H.y; p.vel.x = 0; p.vel.y = 0; p.angle = H.heading; if (p.angVel !== undefined) p.angVel = 0; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  window.DevScene.teleport(s.x, s.y, -0.4);
  window.DevScene.syncCamera();
  const c = window.camera;
  if (c.mode === 'rts' && c.exitRtsMode) c.exitRtsMode();
  c.minZoom = Math.min(c.minZoom, ${z}); c.maxZoom = Math.max(c.maxZoom, ${z}); c.manualZoom = true; c.zoom = c.targetZoom = c.zoomBase = ${z};
  return { x: Math.round(s.x), y: Math.round(s.y) };
})()`;
const setZoom = (z) => ev(`(() => { const c = window.camera; c.minZoom = Math.min(c.minZoom, ${z}); c.maxZoom = Math.max(c.maxZoom, ${z}); c.manualZoom = true; c.zoom = c.targetZoom = c.zoomBase = ${z}; return true; })()`);

// Stan strony: złożenia, klatki, wiek i liczniki pacera, wiersz workera PerfHUD (kolejka), rAF, statek, kamera
const PAGE_STATE = `(() => {
  const H = window.RenderWorkerHost;
  if (H && typeof H.readStats === 'function') H.readStats();
  const R = window.__rafRec;
  const raf = R ? { n: R.n, max: +R.max.toFixed(1), slow: R.slow, hist: Array.from(R.h) } : null;
  if (R) { R.n = 0; R.max = 0; R.slow = 0; R.h.fill(0); }
  const s = window.ship, c = window.camera, P = H && H.pacer;
  return { t: performance.now(), f: window.__frameId | 0, composed: H ? H.composed : -1, age: P ? P.age : -1,
    pacer: P ? { arrived: P.stats.arrived, late: P.stats.late, raised: P.stats.raised, lowered: P.stats.lowered, ageHist: Array.from(P.stats.ageHist).slice(0, 8) } : null,
    hud: H ? { cpu: +(H.stats[6] || 0).toFixed(2), gpuR: +(H.stats[0] || 0).toFixed(2), gpuC: +(H.stats[1] || 0).toFixed(2), fxMs: +(H.stats[11] || 0).toFixed(2),
      kolejka: +(H.stats[20] || 0).toFixed(1), skala: +(H.stats[12] || 0).toFixed(3) } : null,
    wk: H ? { takty: H.stats[13] | 0, czekania: H.stats[14] | 0, porzucone: H.stats[15] | 0, rendery: H.stats[16] | 0, zWiadomosci: H.stats[17] | 0 } : null,
    raf, statek: s ? { x: s.pos.x, y: s.pos.y, vx: s.vel.x, vy: s.vel.y, a: s.angle } : null,
    watekGry: window.__PH ? { ms: +(window.__PH.display.frameMs || 0).toFixed(2), p50: +(window.__PH.display.frameP50 || 0).toFixed(2), p95: +(window.__PH.display.frameP95 || 0).toFixed(2),
      fizyka: +(window.__PH.display.physicsTime || 0).toFixed(2) } : null,
    kamera: c ? { x: c.x, y: c.y, zoom: c.zoom } : null, wejscieZablokowane: window.__blokadaWejscia ? window.__blokadaWejscia.n : null };
})()`;

// Blokada wejścia użytkownika w oknie harnessu (przebieg bazowy 2026-10-29: kółko myszy na pełnoekranowym oknie
// zmieniło zoom w połowie A/B — 0,0667 → 0,22 → 0,078 → 0,43 → 0,12). Faza przechwytywania na window, przed
// obsługą gry; przepuszcza tylko W i D (ciąg i obrót wysyłane przez CDP — D: obrót w --drzenie). Licznik zablokowanych
// zdarzeń idzie do każdego okna.
const BLOKADA_WEJSCIA = `(() => {
  if (window.__blokadaWejscia) return 'już';
  const B = window.__blokadaWejscia = { n: 0 };
  const stop = (e) => { if ((e.type === 'keydown' || e.type === 'keyup') && (e.code === 'KeyW' || e.code === 'KeyD')) return; B.n++; e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); };
  for (const t of ['wheel', 'mousedown', 'mouseup', 'mousemove', 'pointerdown', 'pointerup', 'pointermove', 'click', 'dblclick', 'contextmenu', 'keydown', 'keyup'])
    window.addEventListener(t, stop, { capture: true, passive: false });
  return 'ok';
})()`;

const WK_FRAMES = `(() => {
  const f = globalThis.__rwFrameTimes;
  const n = f ? f.n : 0, from = Math.max(globalThis.__wkSeenN || 0, n - 8192);
  globalThis.__wkSeenN = n;
  const a = [];
  for (let i = from; i < n; i++) a.push(f.ms[i & 8191]);
  a.sort((x, y) => x - y);
  const q = (p) => (a.length ? +a[Math.min(a.length - 1, Math.floor(p * a.length))].toFixed(2) : 0);
  // klatki workera z CPU > 8 / 12 / 20 ms (przestoje pojedynczych klatek — max okna to jedna próbka)
  let g8 = 0, g12 = 0, g20 = 0;
  for (let i = a.length - 1; i >= 0 && a[i] > 8; i--) { g8++; if (a[i] > 12) g12++; if (a[i] > 20) g20++; }
  return { n: a.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: a.length ? +a[a.length - 1].toFixed(1) : 0, ponad8: g8, ponad12: g12, ponad20: g20 };
})()`;

// Rozszerzenie sondy: grupy wiązań, setBindGroup / setPipeline, passy render i ich rozwiązania MSAA, passy czyszczenia
// three (enkoder 'clear'), passy compute — średnie na klatkę workera (granica: renderSingle, jak sonda)
const SONDA_EXT = `(() => {
  const P = globalThis.__gpuProbe, C = globalThis.__C3;
  if (!P) return 'brak sondy';
  if (P.ext) return 'już';
  const dev = C.renderer.backend.device;
  const X = P.ext = { klatki: 0, bindGroupy: 0, setBindGroup: 0, setPipeline: 0, passy: 0, rozwiazania: 0, czyszczenia: 0, rozwiazaniaCzyszczen: 0, passyCompute: 0 };
  const w = (o, n, mk) => { const f = o && o[n]; if (typeof f === 'function') o[n] = mk(f); };
  w(dev, 'createBindGroup', (f) => function () { X.bindGroupy++; return f.apply(this, arguments); });
  for (const E of [GPURenderPassEncoder, GPUComputePassEncoder]) {
    w(E.prototype, 'setBindGroup', (f) => function () { X.setBindGroup++; return f.apply(this, arguments); });
    w(E.prototype, 'setPipeline', (f) => function () { X.setPipeline++; return f.apply(this, arguments); });
  }
  w(GPUCommandEncoder.prototype, 'beginRenderPass', (f) => function (d) {
    let r = 0; const a = d && d.colorAttachments;
    if (a) for (const c of a) if (c && c.resolveTarget) r++;
    X.passy++; X.rozwiazania += r;
    if (this.label === 'clear' || (d && d.label === 'clear')) { X.czyszczenia++; X.rozwiazaniaCzyszczen += r; }
    return f.apply(this, arguments);
  });
  w(GPUCommandEncoder.prototype, 'beginComputePass', (f) => function () { X.passyCompute++; return f.apply(this, arguments); });
  // klatka Core3D.fx pominięta (FxFrame.frame: ten sam renderer.info.frame co w poprzednim renderze — info.frame liczy
  // takty rAF pętli three w workerze, a worker rysuje z wiadomości strony)
  X.fxPominiete = 0;
  const FX = C.fx;
  if (FX && typeof FX.frame === 'function') { const ff = FX.frame; FX.frame = function () { const r = ff.apply(this, arguments); if (r === false) X.fxPominiete++; return r; }; }
  const rs = C.renderSingle;
  C.renderSingle = function () { X.klatki++; return rs.apply(this, arguments); };
  return 'ok';
})()`;
const SONDA_EXT_CZYTAJ = `(() => {
  const X = globalThis.__gpuProbe && globalThis.__gpuProbe.ext;
  if (!X) return null;
  const n = Math.max(1, X.klatki), o = { klatki: X.klatki };
  for (const k in X) if (k !== 'klatki') { o[k] = +(X[k] / n).toFixed(2); X[k] = 0; }
  X.klatki = 0;
  return o;
})()`;

// ── dziennik drżenia gazu (klatka po klatce w workerze; opakowanie SpaceGas._update) ────────────────────────────
const GL = { K: 0, WALL: 1, FDT: 2, TG: 3, ALPHA: 4, SER: 5, DTG: 6, ACT: 7, ACC: 8, W1: 9, SUB: 10, SHIFT: 11, RESET: 12, OX: 13, OY: 14,
  CX: 15, CY: 16, TX: 17, TY: 18, CAMX: 19, CAMY: 20, ZOOM: 21, ROLL: 22, NSX: 23, NSY: 24, CTXDT: 25, NOW: 26, VCELL: 27, VLOC: 28,
  CPU: 29, STEPS: 30, HW: 31, HH: 32, SIMR: 33, FADE: 34, WARM: 35, SIM: 36, DISP: 37, F: 38 };
const GAZ_LOG_INSTALUJ = `(() => {
  const S = globalThis.__ST;
  if (!S || !S.spaceGas) return 'brak spaceGas';
  if (globalThis.__sgLog) return 'już';
  const SG = S.spaceGas, H = S.mods.layoutMod.HEAD, F = ${GL.F}, N = 16384;
  const L = globalThis.__sgLog = { n: 0, rn: 0, F, N, a: new Float64Array(N * F), err: null };
  const up0 = SG._update;
  SG._update = function (ctx) {
    const sim = this.sim, sh0 = sim ? sim.stats.shifts : 0, rs0 = sim ? sim.stats.resets : 0;
    const res = up0.call(this, ctx);
    try {
      const page = S.reader && S.reader.page;
      if (!page || !sim) return res;
      const h = page.head, IN = this.input, a = L.a, o = (L.n % N) * F, b = S.belt, T = this.maps && this.maps.U && this.maps.U.texel.value;
      a[o] = h[H.K]; a[o + 1] = h[H.WALL]; a[o + 2] = h[H.FRAME_DT]; a[o + 3] = h[H.T_GAME]; a[o + 4] = h[H.ALPHA];
      // dt, które gaz naprawdę wziął (od 2026-10-29 zegar gry — przyrost czasu renderu przez pominięte strony; dawniej dt strony)
      a[o + 5] = IN[0]; a[o + 6] = Number.isFinite(this.stats.dt) ? this.stats.dt : IN[3]; a[o + 7] = IN[1];
      a[o + 8] = sim.acc; a[o + 9] = sim.image.w1; a[o + 10] = this.stats.active ? sim.stats.substeps : 0; a[o + 11] = sim.stats.shifts - sh0; a[o + 12] = sim.stats.resets - rs0;
      a[o + 13] = sim.ox; a[o + 14] = sim.oy; a[o + 15] = IN[6]; a[o + 16] = IN[7];
      a[o + 17] = T ? T.x : NaN; a[o + 18] = T ? T.y : NaN;
      a[o + 19] = h[H.CAM_X]; a[o + 20] = h[H.CAM_Y]; a[o + 21] = h[H.CAM_ZOOM]; a[o + 22] = h[H.CAM_ROLL] || 0; a[o + 23] = h[H.CAMNS_X]; a[o + 24] = h[H.CAMNS_Y];
      a[o + 25] = ctx ? ctx.dt : NaN; a[o + 26] = performance.now();
      a[o + 27] = b && b.volume && b.volume.U && b.volume.U.cell ? b.volume.U.cell.value.x : NaN; a[o + 28] = b ? h[H.CAM_X] - b._originX : NaN;
      a[o + 29] = this.stats.cpuMs; a[o + 30] = sim.steps; a[o + 31] = IN[8]; a[o + 32] = IN[9]; a[o + 33] = h[H.SIM_RENDER];
      a[o + 34] = this.layer ? this.layer.L.fade.value : NaN; a[o + 35] = sim.warmLeft; a[o + 36] = h[H.SIM]; a[o + 37] = this.stats.dispatches;
      L.n++;
    } catch (e) { L.err = String(e); }
    return res;
  };
  return 'ok';
})()`;
const GAZ_LOG_CZYTAJ = (wiersze) => `(() => {
  const L = globalThis.__sgLog;
  if (!L) return null;
  const from = Math.max(L.rn, L.n - L.N + 1), r = [];
  if (${wiersze ? 'true' : 'false'}) for (let i = from; i < L.n; i++) { const o = (i % L.N) * L.F; r.push(Array.from(L.a.subarray(o, o + L.F))); }
  const n = L.n - from;
  L.rn = L.n;
  return { n, wiersze: r, blad: L.err };
})()`;

// Dane oddalenia (koniec okna): zanik obrazu gazu, okno pola wobec kadru, teksel i LOD faktury, obwiednia, płaty mgły
const ODDALENIE = `(() => {
  const S = globalThis.__ST, g = S.spaceGas, b = S.belt;
  if (!g || !g.sim) return null;
  const IN = g.input, s = g.sim, C = s.cell, N = s.N, T = g.tune;
  const x0 = s.ox * C, y0 = s.oy * C, x1 = x0 + N * C, y1 = y0 + N * C;
  const cx = IN[6], cy = IN[7], hw = IN[8], hh = IN[9];
  const ov = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
  const covX = ov(x0, x1, cx - hw, cx + hw) / (2 * hw), covY = ov(y0, y1, cy - hh, cy + hh) / (2 * hh);
  const half = Math.max(hw, hh), f = T.fadeView;
  const viewFade = Number.isFinite(g.stats.viewFade) ? g.stats.viewFade : 1 - Math.min(1, Math.max(0, (half - f[0]) / (f[1] - f[0])));
  const Tx = g.maps.U.texel.value, U = g.maps.U;
  const sm = (a, c, x) => { const q = Math.min(1, Math.max(0, (x - a) / (c - a))); return q * q * (3 - 2 * q); };
  const fog = b && b.fog ? b.fog.slices.map((sl) => [sl.def.fg ? 1 : 0, sl.mesh.visible ? 1 : 0, +sl.S.alpha.value.toFixed(3)]) : null;
  return { aktywny: !!g.stats.active, scena: IN[2], viewFade: +viewFade.toFixed(3), fadeWarstwy: +g.layer.L.fade.value.toFixed(3), fadeSkoku: +g.stats.fade.toFixed(3),
    warstwyWidoczne: !!g.layer.lower.visible, pylWidoczny: g.dust ? !!g.dust.mesh.visible : null,
    pokrycie: +(covX * covY).toFixed(3), pokrycieX: +covX.toFixed(3), pokrycieY: +covY.toFixed(3), oknoJ: N * C, polKadru: [Math.round(hw), Math.round(hh)],
    kotwica: [IN[4], IN[5]], okno: [x0, y0, x1, y1], kamera: [cx, cy], srodekOkna: [IN[31], IN[32]], zegar: !!g.stats.clock, dyszePominiete: g.stats.jetsSkipped,
    teksel: [+Tx.x.toFixed(2), +Tx.y.toFixed(2)], lodFaktury: +sm(U.lodLo.value, U.lodHi.value, Math.max(Tx.x, Tx.y)).toFixed(3),
    obwiedniaPol: IN[17] * 16, mapaPolX: Math.round(hw * 1.08), mapaPolY: Math.round(hh * 1.08),
    zrodla: g.stats.sources, kadluby: g.stats.hulls, odgazowanie: g.stats.vents, kroki: g.stats.substeps, dispatche: g.stats.dispatches, cpuMs: +g.stats.cpuMs.toFixed(3),
    mgla: fog,
    pas: b ? { aktywny: !!b.stats.active, cpuMs: +b.stats.cpuMs.toFixed(2), swiatla: b.stats.lights, mapyCienia: b.stats.shadowMaps, rzucajacy: b.stats.shadowCasters,
      kolumny: b.stats.volumeColumns, kolumnaJ: b.volume && b.volume.U.cell ? +b.volume.U.cell.value.x.toFixed(1) : null, skaly: [...b.stats.rocks], mineraly: b.stats.minerals,
      oczekujace: b.stats.pending, warstwy: b.layers.map((L) => [L.stats.instances, L.stats.drawn, L.stats.cells]), olbrzymy: b._giantViews.size,
      zaslona: b.veil && b.veil.u ? +b.veil.u.veil.value.toFixed(3) : null, burza: +(b.stats.storm || 0).toFixed(3), tryb: b.stats.warpMode, zanik: b.stats.fade } : null };
})()`;

// Przekroje kanału za rufą (po oknie przelotu): gęstość / gęstość odniesienia w pasie ±600 j. wobec boków 1000–1400 j.
const SLAD_GAZU = (sx, sy, vx, vy, zoom) => `(async () => {
  const g = globalThis.__ST.spaceGas, s = g && g.sim;
  if (!s) return null;
  const R = globalThis.__C3.renderer, IN = g.input, C = s.cell, N = s.N;
  const x0 = s.ox * C, y0 = s.oy * C, x1 = x0 + N * C, y1 = y0 + N * C;
  const px = ${sx} - IN[4], py = ${sy} - IN[5], vx = ${vx}, vy = ${vy}, v = Math.hypot(vx, vy) || 1;
  const ux = -vx / v, uy = -vy / v, nx = -uy, ny = ux;
  const edge = Math.min(ux > 0 ? (x1 - px) / ux : ux < 0 ? (x0 - px) / ux : 1e9, uy > 0 ? (y1 - py) / uy : uy < 0 ? (y0 - py) / uy : 1e9);
  const den = new Float32Array(await R.getArrayBufferAsync(s.buf.denA.value));
  const rest = new Float32Array(await R.getArrayBufferAsync(s.buf.restA.value));
  const rel = (x, y) => { const i = Math.floor((x - x0) / C), j = Math.floor((y - y0) / C); if (i < 1 || j < 1 || i >= N - 1 || j >= N - 1) return null; const k = (j * N + i) * 4; return (den[k] + den[k + 1] + den[k + 2] + den[k + 3]) / Math.max(rest[k + 2], 1e-3); };
  const przekroje = [500, 1000, 2000, 3000, 4500, 6000, 9000, 12000, 16000].map((d) => {
    let mn = Infinity, side = 0, ns = 0, poza = 0;
    for (let t = -1400; t <= 1400; t += 64) { const r = rel(px + ux * d + nx * t, py + uy * d + ny * t); if (r === null) { poza++; continue; } if (Math.abs(t) <= 600) mn = Math.min(mn, r); else if (Math.abs(t) >= 1000) { side += r; ns++; } }
    return [d, poza > 20 || !ns ? 'poza oknem' : +(mn / Math.max(side / ns, 1e-3)).toFixed(2)];
  });
  const cx = IN[6], cy = IN[7];
  return { zoom: ${zoom}, v: Math.round(v), statekWOknie: px > x0 && px < x1 && py > y0 && py < y1, statekOdSrodkaOkna: [Math.round(px - (x0 + x1) / 2), Math.round(py - (y0 + y1) / 2)],
    kameraOdStatku: Math.round(Math.hypot(cx - px, cy - py)), doTylnejKrawedziOkna: Math.round(edge), doTylnejKrawedziPx: Math.round(edge * ${zoom}), przekroje };
})()`;

// Rzednięcie okna na postoju (--rzedniecie S): średnie ρ / ρ_ref w głębi okna pola (≥ 32 komórki od brzegu) i przy brzegu
// (≤ 12 komórek — dopływ pola dalekiego). Zanik kanałów (look.decay) działa w całym oknie, a ciśnienie nie wyrównuje
// równomiernego niedoboru w głębi — przy oddaleniu okno mniejsze od kadru mogłoby się odcinać jako rzadszy prostokąt.
const RZEDNIECIE = `(async () => {
  const g = globalThis.__ST.spaceGas, s = g && g.sim;
  if (!s) return null;
  const R = globalThis.__C3.renderer, N = s.N;
  const den = new Float32Array(await R.getArrayBufferAsync(s.buf.denA.value));
  const rest = new Float32Array(await R.getArrayBufferAsync(s.buf.restA.value));
  let a = 0, n = 0, e = 0, ne = 0;
  for (let j = 4; j < N - 4; j += 2) for (let i = 4; i < N - 4; i += 2) {
    const k = (j * N + i) * 4, ref = rest[k + 2];
    if (!(ref > 0.05)) continue;
    const r = (den[k] + den[k + 1] + den[k + 2] + den[k + 3]) / ref;
    const edge = Math.min(i, j, N - 1 - i, N - 1 - j);
    if (edge >= 32) { a += r; n++; } else if (edge <= 12) { e += r; ne++; }
  }
  return { glab: n ? +(a / n).toFixed(3) : null, brzeg: ne ? +(e / ne).toFixed(3) : null, komorek: n, krokow: s.steps };
})()`;

// --rytm: dziennik zegarów strony (jak gpu-baza-gra.mjs) — rAF opakowany (znacznik klatki), SimClock.beginRender,
// postFrame (numer strony), ring.compose (która strona w tej klatce ekranu)
const RYTM_INSTALL = `(() => {
  if (window.__rytmZ) return 'już';
  const H = window.RenderWorkerHost, P = window.RenderSnapshot && window.RenderSnapshot.packer, SC = window.SimClock;
  if (!H || !P || !SC || !H.ring) return 'brak';
  const N = 16384, M = N - 1;
  const R = window.__rytmZ = { n: 0, rn: 0, k: new Int32Array(N), ts: new Float64Array(N), pk: new Float64Array(N),
    sim: new Float64Array(N), rend: new Float64Array(N), cn: 0, rcn: 0, cK: new Int32Array(N), cTs: new Float64Array(N), cur: -1 };
  const raf0 = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf0((ts) => { window.__rytmTs = ts; cb(ts); });
  const br0 = SC.beginRender;
  SC.beginRender = function (a, d, p) { br0.call(SC, a, d, p); const i = R.n & M; R.k[i] = -1; R.ts[i] = window.__rytmTs;
    R.pk[i] = performance.now(); R.sim[i] = SC.sim; R.rend[i] = SC.render; R.cur = i; R.n++; };
  const pf0 = H.postFrame;
  H.postFrame = function () { if (R.cur >= 0) R.k[R.cur] = P.k; return pf0.apply(this, arguments); };
  const rc0 = H.ring.compose;
  H.ring.compose = function (k) { const i = R.cn & M; R.cK[i] = k; R.cTs[i] = window.__rytmTs; R.cn++; return rc0.call(this, k); };
  return 'ok';
})()`;
const RYTM_CZYTAJ = `(() => {
  const R = window.__rytmZ; if (!R) return null;
  const M = R.k.length - 1, o = { k: [], ts: [], pk: [], sim: [], rend: [], cK: [], cTs: [] };
  for (let i = Math.max(R.rn, R.n - M); i < R.n; i++) { const j = i & M; o.k.push(R.k[j]); o.ts.push(R.ts[j]); o.pk.push(R.pk[j]); o.sim.push(R.sim[j]); o.rend.push(R.rend[j]); }
  for (let i = Math.max(R.rcn, R.cn - M); i < R.cn; i++) { const j = i & M; o.cK.push(R.cK[j]); o.cTs.push(R.cTs[j]); }
  R.rn = R.n; R.rcn = R.cn;
  return o;
})()`;
const stAbs = (arr) => {
  const a = arr.map(Math.abs).sort((x, y) => x - y);
  if (!a.length) return null;
  const sr = a.reduce((s, v) => s + v, 0) / a.length;
  return { n: a.length, sr: +sr.toFixed(2), p95: +a[Math.min(a.length - 1, Math.floor(0.95 * a.length))].toFixed(2), ponad1ms: +(100 * a.filter((v) => v > 1).length / a.length).toFixed(1) };
};
const kwantyle = (arr) => {
  const a = arr.filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return null;
  const q = (p) => +a[Math.min(a.length - 1, Math.floor(p * a.length))].toFixed(3);
  return { n: a.length, sr: +(a.reduce((s, v) => s + v, 0) / a.length).toFixed(3), p50: q(0.5), p95: q(0.95), maks: +a[a.length - 1].toFixed(3) };
};
// błąd przesunięcia treści na złożenie (vsync): przyrost zegara treści między złożonymi stronami − odstęp złożeń [ms]
function rytmStat(d) {
  if (!d || !d.cK || d.cK.length < 3) return null;
  const byK = new Map();
  for (let i = 0; i < d.k.length; i++) if (d.k[i] >= 0) byK.set(d.k[i], i);
  const e = { kadluby: [], efektyNowy: [], pociskiNpcKrok: [] };
  let zlozen = 0, powt = 0, przesk = 0;
  const odstep = [];
  for (let j = 1; j < d.cK.length; j++) {
    const dv = d.cTs[j] - d.cTs[j - 1];
    if (!(dv > 0) || dv > 50) continue;
    zlozen++;
    odstep.push(dv);
    const k0 = d.cK[j - 1], k1 = d.cK[j];
    if (k1 === k0) powt++;
    else if (k1 - k0 >= 2) przesk++;
    const a = byK.get(k0), b = byK.get(k1);
    if (a === undefined || b === undefined) continue;
    const kad = (d.rend[b] - d.rend[a]) * 1000;
    e.kadluby.push(kad - dv);
    e.efektyNowy.push(d.ts[b] - d.ts[a] - dv);
    e.pociskiNpcKrok.push((d.sim[b] - d.sim[a]) * 1000 - dv);
  }
  const vs = 1000 / 240, hist = [0, 0, 0, 0, 0, 0];
  for (const v of odstep) hist[Math.min(5, Math.round(v / vs))]++;
  const out = { zlozen, powtorzone: powt, przeskoczone: przesk, odstepZlozenWOdswiezeniach: hist };
  for (const [k, v] of Object.entries(e)) out[k] = stAbs(v);
  return out;
}

// Ułamek przenikania kroków pola (sim.acc · 60 = waga bieżącego kroku w mapach) wobec alfy renderu strony (ALPHA
// nagłówka): przy fizyce 60 Hz zegar gry daje ułamek = alfa; przy rAF 240 Hz alfy (i ułamki) to 0 / 0,25 / 0,5 / 0,75
// (± drganie rAF). hist8 — kosze co 1/8 (0, 2, 4, 6 = ćwiartki), sekwencja — [numer strony K, ułamek] kolejnych klatek.
function przenikanieStat(rows) {
  const d = [], h8 = new Array(9).fill(0);
  let n = 0, przy4 = 0;
  for (const r of rows) {
    if (!(r[GL.ACT] > 0.5) || r[GL.WARM] > 0) continue;
    const u = r[GL.ACC] * 60;
    n++;
    d.push(Math.abs(u - r[GL.ALPHA]));
    h8[Math.max(0, Math.min(8, Math.round(u * 8)))]++;
    if (Math.abs(u * 4 - Math.round(u * 4)) < 0.08) przy4++;
  }
  if (!n) return null;
  const seq = [];
  for (let i = 0; i < Math.min(rows.length, 40); i++) seq.push([rows[i][GL.K], +(rows[i][GL.ACC] * 60).toFixed(3)]);
  return { n, hist8: h8, przyCwiartkach: +(przy4 / n).toFixed(3), odchylkaOdAlfy: kwantyle(d), sekwencjaKUlamek: seq };
}

// Statystyki dziennika gazu (+ złączenie ze złożeniami strony po K: zegar treści gazu wobec odstępu złożeń)
function gazStat(rows, rr) {
  const n = rows.length;
  if (n < 3) return { klatek: n };
  const SUB = 1 / 60;
  const dur = (rows[n - 1][GL.NOW] - rows[0][GL.NOW]) / 1000;
  const dk = [0, 0, 0, 0];
  let sumTg = 0, sumDtg = 0;
  const clkCtx = [], clkCtxSkip = [], clkGas = [];
  let rephMove = 0, rephMoveN = 0, rephStat = 0, rephStatN = 0, rephVMove = 0, rephVMoveN = 0, rephVStat = 0, rephVStatN = 0;
  let shifts = 0, resets = 0, steps = 0, aktywne = 0, warm = 0;
  const stepHist = [0, 0, 0, 0, 0];
  const shiftEv = [];
  const shake = [], cpu = [], disp = [], fade = [], tekselX = [], tekselY = [];
  let phC = 0, phS = 0, phN = 0;
  const zoomRuch = [];
  for (let i = 0; i < n; i++) {
    const r = rows[i];
    if (r[GL.ACT] > 0.5) aktywne++;
    if (r[GL.WARM] > 0) warm++;
    steps += r[GL.SUB];
    stepHist[Math.max(0, Math.min(4, r[GL.SUB] | 0))]++;
    shifts += r[GL.SHIFT]; resets += r[GL.RESET];
    cpu.push(r[GL.CPU]); disp.push(r[GL.DISP]); fade.push(r[GL.FADE]); tekselX.push(r[GL.TX]); tekselY.push(r[GL.TY]);
    shake.push(Math.hypot(r[GL.CAMX] - r[GL.NSX], r[GL.CAMY] - r[GL.NSY]) * r[GL.ZOOM]);
    if (r[GL.ACT] > 0.5 && !(r[GL.WARM] > 0)) {
      const ph = (((r[GL.ACC] * 60 - r[GL.ALPHA]) % 1) + 1) % 1;
      phC += Math.cos(2 * Math.PI * ph); phS += Math.sin(2 * Math.PI * ph); phN++;
    }
    if (i === 0) continue;
    const p = rows[i - 1];
    const d = r[GL.K] - p[GL.K];
    dk[Math.max(0, Math.min(3, d))]++;
    const dTg = r[GL.TG] - p[GL.TG];
    const fresh = r[GL.SER] !== p[GL.SER];
    sumTg += dTg;
    if (fresh) sumDtg += r[GL.DTG];
    const dWall = (r[GL.WALL] - p[GL.WALL]) / 1000;
    (d === 1 ? clkCtx : clkCtxSkip).push((r[GL.CTXDT] - dWall) * 1000);
    if (d === 1 && fresh) clkGas.push((r[GL.DTG] - dTg) * 1000);
    zoomRuch.push(Math.abs(r[GL.ZOOM] / p[GL.ZOOM] - 1));
    if (r[GL.ACT] > 0.5 && p[GL.ACT] > 0.5 && r[GL.TX] > 0 && p[GL.TX] > 0) {
      const rx = Math.abs(r[GL.CX]) * Math.abs(r[GL.TX] / p[GL.TX] - 1) / r[GL.TX];
      const ry = Math.abs(r[GL.CY]) * Math.abs(r[GL.TY] / p[GL.TY] - 1) / r[GL.TY];
      const moving = Math.abs(r[GL.ZOOM] / p[GL.ZOOM] - 1) > 1e-5 || r[GL.ROLL] !== p[GL.ROLL];
      const bad = Math.max(rx, ry) > 0.25;
      if (moving) { rephMoveN++; if (bad) rephMove++; } else { rephStatN++; if (bad) rephStat++; }
    }
    if (r[GL.VCELL] > 0 && p[GL.VCELL] > 0 && Number.isFinite(r[GL.VLOC])) {
      const rv = Math.abs(r[GL.VLOC]) * Math.abs(r[GL.VCELL] / p[GL.VCELL] - 1) / r[GL.VCELL];
      const moving = Math.abs(r[GL.ZOOM] / p[GL.ZOOM] - 1) > 1e-5;
      if (moving) { rephVMoveN++; if (rv > 0.25) rephVMove++; } else { rephVStatN++; if (rv > 0.25) rephVStat++; }
    }
    if (r[GL.SHIFT] > 0) shiftEv.push([i, r[GL.OX] - p[GL.OX], r[GL.OY] - p[GL.OY]]);
  }
  let pingPong = 0;
  for (let j = 1; j < shiftEv.length; j++) {
    const a = shiftEv[j - 1], b = shiftEv[j];
    if (b[0] - a[0] <= 3 && (a[1] * b[1] < 0 || a[2] * b[2] < 0)) pingPong++;
  }
  // zegar treści gazu przy złożeniach strony: Δ(kroki/60 + akumulator) między złożonymi stronami − odstęp złożeń
  let zlozenia = null;
  if (rr && rr.cK && rr.cK.length > 3) {
    const byK = new Map();
    for (const r of rows) byK.set(r[GL.K], r);
    const eg = [], eh = [], egh = [];
    let brak = 0;
    for (let j = 1; j < rr.cK.length; j++) {
      const dv = rr.cTs[j] - rr.cTs[j - 1];
      if (!(dv > 0) || dv > 50) continue;
      const a = byK.get(rr.cK[j - 1]), b = byK.get(rr.cK[j]);
      if (!a || !b) { brak++; continue; }
      if (a[GL.WARM] > 0 || b[GL.WARM] > 0 || b[GL.RESET] > 0 || !(a[GL.ACT] > 0.5) || !(b[GL.ACT] > 0.5)) continue;
      const dg = ((b[GL.STEPS] - a[GL.STEPS]) * SUB + (b[GL.ACC] - a[GL.ACC])) * 1000;
      const dh = (b[GL.SIMR] - a[GL.SIMR]) * 1000;
      eg.push(dg - dv); eh.push(dh - dv); egh.push(dg - dh);
    }
    zlozenia = { gaz: stAbs(eg), kadluby: stAbs(eh), gazWzglKadlubow: stAbs(egh), bezWierszaWorkera: brak };
  }
  const R = phN ? Math.hypot(phC, phS) / phN : null;
  return {
    klatek: n, s: +dur.toFixed(2), klatekNaS: dur > 0 ? +(n / dur).toFixed(1) : null, aktywne, rozgrzanie: warm,
    deltaK: { '1': dk[1], '2': dk[2], '3+': dk[3], '0': dk[0] },
    utrataCzasuGazu: sumTg > 0 ? +((sumTg - sumDtg) / sumTg).toFixed(3) : null,
    zegary: { ctxDtMinusWall_K1: stAbs(clkCtx), ctxDtMinusWall_pominiete: stAbs(clkCtxSkip), dtGazuMinusTGry_K1: stAbs(clkGas) },
    kroki: { suma: steps, naS: dur > 0 ? +(steps / dur).toFixed(1) : null, hist012_34: stepHist },
    oknoPola: { przesuniecia: shifts, naS: dur > 0 ? +(shifts / dur).toFixed(2) : null, resety: resets, pingPong },
    wstrzasPx: kwantyle(shake),
    przeprobkowanieMap: { klatkiZoomRuch: rephMoveN, zlychZoomRuch: rephMove, klatkiStale: rephStatN, zlychStale: rephStat,
      udzialZoomRuch: rephMoveN ? +(rephMove / rephMoveN).toFixed(3) : null, udzialStale: rephStatN ? +(rephStat / rephStatN).toFixed(3) : null },
    przeprobkowanieOsrodka: { klatkiZoomRuch: rephVMoveN, zlychZoomRuch: rephVMove, klatkiStale: rephVStatN, zlychStale: rephVStat },
    zoomZmianaNaKlatke: kwantyle(zoomRuch),
    fazaGazWzglFizyki_R: R === null ? null : +R.toFixed(3),
    przenikanie: przenikanieStat(rows),
    cpuGazuMs: kwantyle(cpu), dispatcheNaKlatke: kwantyle(disp), fadeWarstwy: kwantyle(fade), teksel: [kwantyle(tekselX), kwantyle(tekselY)],
    zlozenia
  };
}

// ── ślad Chrome (po oknie): zajętość wątków, najdroższe zdarzenia, zdarzenia procesu GPU wg wzorców ───────────────
const WZORY = { sharedImage: /SharedImage/i, rezydencja: /Residen|Evict|MakeResident|Paging/i, tworzenie: /CreateTexture|CreateBuffer|CreateBindGroup/i,
  wysylki: /WriteBuffer|WriteTexture|CopyBuffer|CopyTexture/i, prezentacja: /Present|SwapBuffers|DrawAndSwap/i, czyszczenie: /Clear|Resolve/i,
  pipeline: /Pipeline/i, submit: /Submit/i, raster: /Raster/i, dawn: /Dawn|WebGPU|Wire/i };
async function slad(s, kategorie = ['viz', 'gpu.service']) {
  const events = [];
  let done = null;
  const handler = (msg) => {
    if (msg.method === 'Tracing.dataCollected') { for (const e of msg.params.value) if (e.ph === 'X' || e.ph === 'M') events.push(e); }
    else if (msg.method === 'Tracing.tracingComplete' && done) { const f = done; done = null; f(); }
  };
  cdp.on(handler);
  const licz = () => ev('(() => { const h = window.RenderWorkerHost; return { f: window.__frameId | 0, c: h ? h.composed : 0, t: performance.now() }; })()');
  try {
    const fin = new Promise((ok) => { done = ok; });
    const a0 = await licz();
    await cdp.send('Tracing.start', { traceConfig: { recordMode: 'recordAsMuchAsPossible',
      includedCategories: ['toplevel', '__metadata', 'gpu', 'gpu.dawn', ...kategorie], excludedCategories: ['*'] }, transferMode: 'ReportEvents' });
    await sleep(s * 1000);
    await cdp.send('Tracing.end');
    const a1 = await licz();
    await Promise.race([fin, sleep(30000)]);
    const A = analizaSladu(events, a0, a1);
    // zdarzenia CrGpuMain i VizCompositorThread wg wzorców (sumy zdarzeń o pasujących nazwach — zagnieżdżone liczą się
    // podwójnie; to wskaźnik rodzaju pracy, nie zajętość)
    const tname = new Map();
    for (const e of events) if (e.ph === 'M' && e.name === 'thread_name') tname.set(`${e.pid}:${e.tid}`, e.args?.name);
    const keys = { gpuMain: null, viz: null };
    for (const [k, n] of tname) { if (n === 'CrGpuMain') keys.gpuMain = k; if (n === 'VizCompositorThread') keys.viz = k; }
    const obrazy = Math.max(1, (a1.c - a0.c) || 1);
    const wg = {};
    for (const [nm, key] of Object.entries(keys)) {
      if (!key) continue;
      const m = {};
      for (const e of events) {
        if (e.ph !== 'X' || !(e.dur > 0) || `${e.pid}:${e.tid}` !== key) continue;
        for (const [w, re] of Object.entries(WZORY)) if (re.test(e.name)) { const r = m[w] || (m[w] = [0, 0]); r[0] += e.dur / 1000; r[1]++; }
      }
      for (const w of Object.keys(m)) m[w] = { msNaObraz: +(m[w][0] / obrazy).toFixed(3), naObraz: +(m[w][1] / obrazy).toFixed(2) };
      wg[nm] = m;
    }
    return { ...A, wzorce: wg, zdarzen: events.length };
  } finally {
    const i = cdp.handlers ? cdp.handlers.indexOf(handler) : -1;
    if (i >= 0) cdp.handlers.splice(i, 1);
  }
}

// ── okno pomiaru ────────────────────────────────────────────────────────────────────────────────────────────────
const dtW = (p0, p1) => Math.max(1e-3, (p1.t - p0.t) / 1000);
async function okno(label, sekundy, { sladS = 0, gaz = false, oddalenie = false } = {}) {
  // obce obciążenie przed oknem (cudze harnessy, node --test): czekanie na 20 s ciszy (karta po cudzym Chrome: zegary,
  // pamięć wyrzucona do współdzielonej — przebieg 2026-10-29: okno tuż po końcu cudzego harnessu +2,2 ms/obraz), najwyżej
  // 180 s; okno po obcych przed nim albo z obcymi w trakcie = `obce` (okna główne — powtórka)
  let obPrzed = await obceProcesy().catch(() => []);
  const obWidziane = [...obPrzed];
  let cisza0 = obPrzed.length ? 0 : Date.now();
  for (const tw = Date.now(); obWidziane.length && Date.now() - tw < 180000;) {
    if (obPrzed.length) {
      console.log(`okno ${label}: obce przed oknem (${obPrzed.length}) — ${obPrzed.slice(0, 2).map((o) => o.cmd.slice(0, 80)).join(' | ')} — czekam`);
      cisza0 = 0;
    } else if (!cisza0) cisza0 = Date.now();
    else if (Date.now() - cisza0 >= 20000) break;
    await sleep(5000);
    obPrzed = await obceProcesy().catch(() => []);
    for (const o of obPrzed) if (!obWidziane.some((q) => q.pid === o.pid)) obWidziane.push(o);
  }
  const p0 = await ev(PAGE_STATE);
  if (wk.sid) {
    await wkEval(WK_FRAMES).catch(() => null);
    await wkEval(SONDA_CZYTAJ).catch(() => null);
    await wkEval(SONDA_EXT_CZYTAJ).catch(() => null);
    await wkEval(GAZ_LOG_CZYTAJ(false)).catch(() => null);
  }
  if (RYTM) await ev(RYTM_CZYTAJ).catch(() => null);
  const t0 = Date.now();
  await sleep(sekundy * 1000);
  const t1 = Date.now();
  const rr = RYTM ? await ev(RYTM_CZYTAJ, 60000).catch(() => null) : null;
  const p1 = await ev(PAGE_STATE);
  const wf = wk.sid ? await wkEval(WK_FRAMES).catch((e) => ({ err: e.message })) : null;
  const sonda = wk.sid ? await wkEval(SONDA_CZYTAJ).catch((e) => ({ err: e.message })) : null;
  const ext = wk.sid ? await wkEval(SONDA_EXT_CZYTAJ).catch((e) => ({ err: e.message })) : null;
  const glog = wk.sid ? await wkEval(GAZ_LOG_CZYTAJ(gaz), 60000).catch((e) => ({ err: e.message })) : null;
  const odd = wk.sid && (gaz || oddalenie) ? await wkEval(ODDALENIE).catch((e) => ({ err: e.message })) : null;
  const obPo = await obceProcesy().catch(() => []);
  const obce = [...obWidziane, ...obPo.filter((o) => !obWidziane.some((q) => q.pid === o.pid))];
  if (obce.length) console.log(`   OBCE przy oknie ${label} (${obce.length}; przed oknem ${obWidziane.length}, w trakcie / po ${obPo.length}): ${obce.slice(0, 3).map((o) => o.cmd.slice(0, 90)).join(' | ')}`);
  const rytm = rr ? rytmStat(rr) : null;
  const g = gaz && glog && glog.wiersze ? gazStat(glog.wiersze, rr) : null;
  let sl = null;
  if (sladS > 0 && SLAD > 0) {
    sl = await slad(sladS).catch((e) => ({ blad: String(e) }));
    report.slady[label] = sl;
  }
  const dt = Math.max(1e-3, (p1.t - p0.t) / 1000);
  const so = sonda && !sonda.err ? sonda : null;
  const pac = p1.pacer && p0.pacer ? { przyjscia: p1.pacer.arrived - p0.pacer.arrived, spoznione: p1.pacer.late - p0.pacer.late,
    podniesienia: p1.pacer.raised - p0.pacer.raised, obnizenia: p1.pacer.lowered - p0.pacer.lowered } : null;
  const wkLicz = p1.wk && p0.wk ? { taktyRafS: +((p1.wk.takty - p0.wk.takty) / dtW(p0, p1)).toFixed(1), renderyS: +((p1.wk.rendery - p0.wk.rendery) / dtW(p0, p1)).toFixed(1),
    zWiadomosciS: +((p1.wk.zWiadomosci - p0.wk.zWiadomosci) / dtW(p0, p1)).toFixed(1), czekaniaS: +((p1.wk.czekania - p0.wk.czekania) / dtW(p0, p1)).toFixed(1),
    porzucone: p1.wk.porzucone - p0.wk.porzucone } : null;
  const zlozeniaS = +((p1.composed - p0.composed) / dt).toFixed(1);
  // ms na obraz (1000 / obraz): przy karcie w 100% (headless — bez sufitu vsync) to czas karty na klatkę razem z pracą
  // bez znaczników (czyszczenia three z rozwiązaniem MSAA, kopie, składanie strony); poza znacznikami = reszta po passach
  const msNaObraz = zlozeniaS > 0 ? +(1000 / zlozeniaS).toFixed(3) : null;
  const znacznikiMs = so ? +((so.gpuRender.msNaKlatke || 0) + (so.gpuCompute.msNaKlatke || 0)).toFixed(3) : null;
  const row = {
    okno: label, s: +((Date.now() - tStart) / 1000).toFixed(1), dt: +dt.toFixed(2),
    obceN: obce.length, obce: obce.length ? obce.slice(0, 6) : undefined,
    zlozeniaS, klatkiStronyS: +((p1.f - p0.f) / dt).toFixed(1),
    msNaObraz, znacznikiMs, pozaZnacznikamiMs: msNaObraz !== null && znacznikiMs !== null ? +(msNaObraz - znacznikiMs).toFixed(3) : null,
    workerKlatkiS: wf && !wf.err ? +(wf.n / dt).toFixed(1) : null, workerMs: wf, wiek: p1.age, pacer: pac, workerLiczniki: wkLicz, hud: p1.hud, raf: p1.raf,
    watekGry: p1.watekGry,
    statek: p1.statek, kamera: p1.kamera,
    // zoom na początku i końcu okna (zmiana > 1% = okno z ruchem kamery — kółko, reżyser kadru) i zablokowane zdarzenia
    zoomPK: p0.kamera && p1.kamera ? [+p0.kamera.zoom.toFixed(4), +p1.kamera.zoom.toFixed(4)] : null,
    zoomZmiana: p0.kamera && p1.kamera ? Math.abs(p1.kamera.zoom / p0.kamera.zoom - 1) > 0.01 : null,
    wejscieZablokowane: p1.wejscieZablokowane !== null && p0.wejscieZablokowane !== null ? p1.wejscieZablokowane - p0.wejscieZablokowane : null,
    nvidia: smi.okno(t0, t1), liczniki: liczniki ? liczniki.okno(t0, t1) : null,
    kolejka: so ? { sr: so.sr.lat, p95: so.p95.lat, maks: so.latMax } : null,
    gpuRender: so ? so.gpuRender.msNaKlatke : null, gpuCompute: so ? so.gpuCompute.msNaKlatke : null,
    passy: ext && !ext.err ? ext : null, sonda, rytm, gaz: g, oddalenie: odd, gazLogBlad: glog && glog.blad ? glog.blad : undefined,
    slad: sl ? true : undefined
  };
  report.okna.push(row);
  if (g) report.gaz[label] = g;
  if (odd) report.oddalenie[label] = odd;
  const f1 = (v) => (v === null || v === undefined ? '-' : v);
  console.log(`${label.padEnd(18)} obraz ${String(row.zlozeniaS).padStart(6)}/s  strona ${String(row.klatkiStronyS).padStart(6)}/s  wk ${String(row.workerKlatkiS).padStart(6)}/s  cpuWk ${f1(wf?.p50)}/${f1(wf?.p95)}`
    + `  gpuR ${f1(row.gpuRender)}  gpuC ${f1(row.gpuCompute)}  ms/obraz ${f1(row.msNaObraz)} (poza znacznikami ${f1(row.pozaZnacznikamiMs)})  kolejka ${so ? so.sr.lat + '/' + so.p95.lat + '/' + so.latMax : '-'} (HUD ${f1(p1.hud?.kolejka)}, HUD GPU ${f1(p1.hud?.gpuR)}+${f1(p1.hud?.gpuC)})  wiek ${p1.age}`
    + `  wysyłki ${so ? ((so.sr.wbB + so.sr.wtB + so.sr.ceB) / 1024).toFixed(0) + ' KB' : '-'}  nowe ${so ? ((so.sr.nbB + so.sr.ntB) / 1024).toFixed(0) + ' KB' : '-'}`
    + `  rys ${so ? so.sr.draws : '-'} rp ${so ? so.sr.rp : '-'} disp ${so ? so.sr.disp : '-'}  pipe s/a ${so ? so.suma.psync + '/' + so.suma.pasync : '-'}`
    + `  GPU% ${row.nvidia ? row.nvidia.zajetosc + ' ' + row.nvidia.mocW + 'W ' + row.nvidia.pamiecMB + 'MB' : '-'}`);
  if (so) {
    if (so.wysylkiBuforow && so.wysylkiBuforow.length) console.log('   wysyłki B:', so.wysylkiBuforow.slice(0, 6).map((w) => `${w[0]} ${(w[1] / 1024).toFixed(0)}KB×${w[2]}`).join(' | '));
    if (so.wysylkiTekstur && so.wysylkiTekstur.length) console.log('   wysyłki T:', so.wysylkiTekstur.slice(0, 4).map((w) => `${w[0]} ${(w[1] / 1024).toFixed(0)}KB×${w[2]}`).join(' | '));
    console.log('   render:', so.gpuRender.wiersze.slice(0, 7).map((w) => `${w[0]} ${w[1]}`).join(' | '));
    console.log('   compute:', so.gpuCompute.wiersze.slice(0, 6).map((w) => `${w[0]} ${w[1]}`).join(' | '));
  }
  if (row.passy) console.log('   passy:', JSON.stringify(row.passy), ' worker:', JSON.stringify(wkLicz));
  if (row.liczniki) console.log('   liczniki:', JSON.stringify(row.liczniki), ' pcie', JSON.stringify(row.nvidia?.dmon || null));
  if (rytm) {
    const f = (o) => (o ? `${o.sr}/${o.p95}/${o.ponad1ms}%` : '-');
    console.log(`   rytm: złożeń ${rytm.zlozen}, powt. ${rytm.powtorzone}, przesk. ${rytm.przeskoczone}, odstępy [vsync] ${JSON.stringify(rytm.odstepZlozenWOdswiezeniach)} | kadłuby ${f(rytm.kadluby)}, efekty ${f(rytm.efektyNowy)}`);
  }
  if (g) console.log(`   gaz: ΔK ${JSON.stringify(g.deltaK)} utrata ${g.utrataCzasuGazu} kroki/s ${g.kroki?.naS} okno ${JSON.stringify(g.oknoPola)} wstrząs ${g.wstrzasPx?.sr}px faza R ${g.fazaGazWzglFizyki_R} | złożenia gaz ${g.zlozenia?.gaz ? g.zlozenia.gaz.sr + '/' + g.zlozenia.gaz.p95 + '/' + g.zlozenia.gaz.ponad1ms + '%' : '-'} wzgl. kadłubów ${g.zlozenia?.gazWzglKadlubow ? g.zlozenia.gazWzglKadlubow.sr + '/' + g.zlozenia.gazWzglKadlubow.ponad1ms + '%' : '-'} | przepróbk. map ruch ${g.przeprobkowanieMap.udzialZoomRuch} stałe ${g.przeprobkowanieMap.udzialStale}`
    + (g.przenikanie ? ` | przenikanie: kosze 1/8 ${JSON.stringify(g.przenikanie.hist8)} przy ćwiartkach ${g.przenikanie.przyCwiartkach} |ułamek−alfa| maks ${g.przenikanie.odchylkaOdAlfy?.maks}` : ''));
  if (odd && !odd.err) console.log(`   oddalenie: viewFade ${odd.viewFade} pokrycie ${odd.pokrycie} (x ${odd.pokrycieX}, y ${odd.pokrycieY}) teksel ${odd.teksel} lod ${odd.lodFaktury} mgła ${JSON.stringify(odd.mgla)} źródła ${odd.zrodla} kadłuby ${odd.kadluby} | pas ${odd.pas ? JSON.stringify({ sw: odd.pas.swiatla, mc: odd.pas.mapyCienia, rz: odd.pas.rzucajacy, kol: odd.pas.kolumny, sk: odd.pas.skaly, mi: odd.pas.mineraly, ocz: odd.pas.oczekujace }) : '-'}`);
  if (sl && !sl.blad) console.log('   ślad: zajętość', JSON.stringify(sl.zajetosc), 'wątki', JSON.stringify(sl.watki?.slice(0, 6)), '\n   top GPU:', sl.topGpuMain.slice(0, 6).map((r) => `${r[0]} ${r[1]}ms/${r[2]}`).join(' | '), '\n   wzorce:', JSON.stringify(sl.wzorce));
  // raport cząstkowy po każdym oknie (przerwany przebieg zostawia liczby, nie same zrzuty)
  try { report.czasS = Math.round((Date.now() - tStart) / 1000); writeJson(join(out, 'raport.json'), report); } catch (_) { /* zapis w finish */ }
  return row;
}

async function obceTeraz(gdzie) {
  const o = await obceProcesy().catch(() => []);
  if (o.length) { report.obceWTrakcie.push({ gdzie, s: Math.round((Date.now() - tStart) / 1000), obce: o.slice(0, 5) }); console.log(`UWAGA: obce procesy pomiarowe (${gdzie}):`, o.map((x) => x.cmd.slice(0, 80)).join(' | ')); }
  return o;
}

// Przelot od miejsca „pole” przy zoomie z: teleport, trzymanie, W, puszczenie (zwraca po `rozped` s ruchu)
async function przelotStart(z, { trzymaj = 3, rozped = 2 } = {}) {
  await up('w').catch(() => {});
  await ev(NA_MIEJSCE(z));
  await sleep(trzymaj * 1000);
  await down('w');
  await ev('(() => { window.__hold.on = false; return true; })()');
  await sleep(rozped * 1000);
}
async function sladZaRufa(label) {
  const st = await ev('(() => { const s = window.ship, c = window.camera; return { x: s.pos.x, y: s.pos.y, vx: s.vel.x, vy: s.vel.y, zoom: c.zoom }; })()');
  const r = await wkEval(SLAD_GAZU(st.x, st.y, st.vx, st.vy, st.zoom), 60000).catch((e) => ({ blad: e.message }));
  report.slad[label] = r;
  console.log(`   ślad za rufą (${label}):`, JSON.stringify(r));
  return r;
}
async function zrzut(name) {
  const f = join(out, `${name}.png`);
  await screenshotPng(cdp, f).catch((e) => console.log('zrzut', name, e.message));
  report.zrzuty.push(f);
}

const wkKod = (kod) => wkEval(`(() => { const C = globalThis.__C3, S = globalThis.__ST; ${kod}; return true; })()`);
const stronaKod = (kod) => ev(`(() => { ${kod}; return true; })()`);
async function wariant(nazwa, prefix, r, przygotuj = null) {
  const v = WARIANTY[nazwa];
  try {
    if (v.strona) await stronaKod(v.strona);
    if (v.wk) await wkKod(v.wk);
  } catch (e) { console.log('ab', nazwa, e.message); report.bledy.push(`ab ${nazwa}: ${e.message}`); }
  // przelot: świeży start od miejsca „pole” już z wariantem (teleport + trzymanie + rozpęd = czas ustalenia)
  if (przygotuj) await przygotuj();
  else { await sleep((v.ustal ?? 1.2) * 1000); await zoomSerii(); }
  const row = await okno(`${prefix}-${nazwa}-${r}`, AB_S, { sladS: AB_SLAD.has(nazwa) ? SLAD : 0, gaz: !!v.gaz });
  if (v.sladRufa) row.sladRufa = await sladZaRufa(`${prefix}-${nazwa}-${r}`);
  try {
    if (v.wkPrzywroc) await wkKod(v.wkPrzywroc);
    if (v.stronaPrzywroc) await stronaKod(v.stronaPrzywroc);
  } catch (e) { console.log('ab przywróć', nazwa, e.message); report.bledy.push(`ab przywróć ${nazwa}: ${e.message}`); }
  await sleep((v.po ?? 1) * 1000);
  return row;
}
const abWiersz = (wariant, gdzie, r, row) => ({ wariant, gdzie, r, obraz: row.zlozeniaS, msObraz: row.msNaObraz, strona: row.klatkiStronyS, wk: row.workerKlatkiS, cpuWk: row.workerMs?.p50,
  cpuWkP95: row.workerMs?.p95, cpuWkMax: row.workerMs?.max, cpuWk8: row.workerMs?.ponad8 ?? null,
  kolejkaSr: row.kolejka?.sr, kolejkaP95: row.kolejka?.p95, kolejkaMaks: row.kolejka?.maks, kolejkaHud: row.hud?.kolejka, gpuR: row.gpuRender, gpuC: row.gpuCompute,
  nv: row.nvidia?.zajetosc, mocW: row.nvidia?.mocW, rys: row.sonda?.sr?.draws, rp: row.sonda?.sr?.rp, passy: row.passy?.passy, rozw: row.passy?.rozwiazania, czysc: row.passy?.czyszczenia,
  wysylkiKB: row.sonda?.sr ? +((row.sonda.sr.wbB + row.sonda.sr.wtB + row.sonda.sr.ceB) / 1024).toFixed(0) : null,
  gpuMain: report.slady[row.okno]?.zajetosc?.gpuMain ?? null, wiek: row.wiek,
  fxPomin: row.passy?.fxPominiete ?? null, utrataGazu: row.gaz?.utrataCzasuGazu ?? null, krokiGazuS: row.gaz?.kroki?.naS ?? null });
// zoom serii A/B w miejscu (null — przelot: zoom ustawia przelotStart) przywracany przed każdym oknem
let zoomAB = null;
async function zoomSerii() { if (zoomAB !== null) { await setZoom(zoomAB); await sleep(400); } }
async function seriaAB(gdzie, lista, przygotuj) {
  for (let r = 0; r < AB_POWT; r++) {
    for (const nazwa of lista) {
      if (przygotuj) await przygotuj(); else await zoomSerii();
      const b = await okno(`ab-${gdzie}-baza-${nazwa}-${r}`, AB_S, { sladS: AB_SLAD.has('baza') && nazwa === lista[0] ? SLAD : 0, gaz: !!WARIANTY[nazwa].gaz });
      if (WARIANTY[nazwa].sladRufa) b.sladRufa = await sladZaRufa(`ab-${gdzie}-baza-${nazwa}-${r}`);
      report.ab.push(abWiersz('baza', gdzie, r, b));
      const v = await wariant(nazwa, `ab-${gdzie}`, r, przygotuj);
      report.ab.push(abWiersz(nazwa, gdzie, r, v));
    }
    if (przygotuj) await przygotuj(); else await zoomSerii();
    const b = await okno(`ab-${gdzie}-baza-koniec-${r}`, AB_S);
    report.ab.push(abWiersz('baza', gdzie, r, b));
  }
}
function podsumujAB() {
  const rows = report.ab;
  const outRows = [];
  for (let i = 0; i < rows.length; i++) {
    const v = rows[i];
    if (v.wariant === 'baza') continue;
    // baza przed (i − 1) i po (następna baza tej samej serii)
    const b0 = rows[i - 1] && rows[i - 1].wariant === 'baza' && rows[i - 1].gdzie === v.gdzie ? rows[i - 1] : null;
    let b1 = null;
    for (let j = i + 1; j < rows.length; j++) { if (rows[j].gdzie !== v.gdzie) break; if (rows[j].wariant === 'baza') { b1 = rows[j]; break; } }
    const bs = [b0, b1].filter(Boolean);
    const sr = (k) => { const a = bs.map((b) => b[k]).filter(Number.isFinite); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : null; };
    const d = (k) => { const b = sr(k); return Number.isFinite(v[k]) && b !== null ? +(v[k] - b).toFixed(2) : null; };
    outRows.push({ wariant: v.wariant, opis: WARIANTY[v.wariant]?.opis, gdzie: v.gdzie, r: v.r,
      obraz: v.obraz, obrazBaza: sr('obraz') !== null ? +sr('obraz').toFixed(1) : null, dObraz: d('obraz'),
      // ms na obraz wobec bazy: przy karcie w 100% (headless) = koszt podsystemu w czasie karty na klatkę, ze wszystkim
      // (także praca bez znaczników); dMsObraz − (dGpuR + dGpuC) = część poza znacznikami
      msObraz: v.msObraz, msObrazBaza: sr('msObraz') !== null ? +sr('msObraz').toFixed(3) : null, dMsObraz: d('msObraz'),
      kolejka: v.kolejkaSr, kolejkaBaza: sr('kolejkaSr') !== null ? +sr('kolejkaSr').toFixed(1) : null, dKolejka: d('kolejkaSr'), dKolejkaP95: d('kolejkaP95'),
      dGpuR: d('gpuR'), dGpuC: d('gpuC'), dNv: d('nv'), dMoc: d('mocW'), dCpuWk: d('cpuWk'), dRys: d('rys'), dRozw: d('rozw'), dCzysc: d('czysc'), dWysylkiKB: d('wysylkiKB'),
      gpuMain: v.gpuMain, wiek: v.wiek, fxPomin: v.fxPomin, fxPominBaza: sr('fxPomin'), utrataGazu: v.utrataGazu, krokiGazuS: v.krokiGazuS,
      utrataGazuBaza: b0 ? b0.utrataGazu : null, krokiGazuSBaza: b0 ? b0.krokiGazuS : null });
  }
  report.abPodsumowanie = outRows;
  console.log('\nA/B (wariant wobec średniej sąsiednich baz): obraz/s, Δobraz, kolejka śr (Δ), ΔGPU R/C, Δnvidia%, ΔW, ΔCPU wk, Δrys, Δrozw/czyszcz.');
  for (const r of outRows) console.log(`  ${r.gdzie.padEnd(7)} ${r.wariant.padEnd(4)} ${String(r.obraz).padStart(6)} (${r.dObraz >= 0 ? '+' : ''}${r.dObraz})  ms/obraz ${r.msObraz} (Δ ${r.dMsObraz})  kol ${r.kolejka} (${r.dKolejka})  GPU ${r.dGpuR}/${r.dGpuC}  nv ${r.dNv}  W ${r.dMoc}  cpu ${r.dCpuWk}  rys ${r.dRys}  rozw ${r.dRozw}/${r.dCzysc}  wysyłki ${r.dWysylkiKB} KB  CrGpuMain ${r.gpuMain ?? '-'}  fx pomin. ${r.fxPomin ?? '-'} (baza ${r.fxPominBaza ?? '-'})${r.utrataGazu !== null && r.utrataGazu !== undefined ? `  gaz: utrata ${r.utrataGazu} (baza ${r.utrataGazuBaza}), kroki/s ${r.krokiGazuS} (baza ${r.krokiGazuSBaza})` : ''}  — ${r.opis}`);
}

// ── ZRZUTY A/B (--zrzutyAB) — opis przy ZAB_PAUZA ──
const ZAB_DIR = args.zrzutyAB && args.zrzutyAB !== '0' ? resolve(repo, String(args.zrzutyAB)) : null;
const KAMERA = '(() => { const c = window.camera, s = window.ship; return { x: c.x, y: c.y, zoom: c.zoom, roll: c.roll || 0, statek: s ? { x: s.pos.x, y: s.pos.y, vx: s.vel.x, vy: s.vel.y, a: s.angle } : null }; })()';
const pauza = (on) => ev(`(() => { window.__setGamePaused(${on ? 'true' : 'false'}); return true; })()`);
async function zrzutAB(name, extra = {}) {
  const f = join(ZAB_DIR, `${name}.png`);
  const kam = await ev(KAMERA).catch(() => null);
  const odd = wk.sid ? await wkEval(ODDALENIE).catch((e) => ({ err: e.message })) : null;
  await screenshotPng(cdp, f).catch((e) => console.log('zrzut A/B', name, e.message));
  const row = { plik: f, nazwa: name, kamera: kam, ...extra,
    gaz: odd && !odd.err ? { viewFade: odd.viewFade, fadeWarstwy: odd.fadeWarstwy, pokrycie: odd.pokrycie, pokrycieX: odd.pokrycieX, pokrycieY: odd.pokrycieY,
      teksel: odd.teksel, lodFaktury: odd.lodFaktury, obwiedniaPol: odd.obwiedniaPol, mapaPolX: odd.mapaPolX, srodekOkna: odd.srodekOkna, kamera: odd.kamera, mgla: odd.mgla,
      kolumnaJ: odd.pas ? odd.pas.kolumnaJ : null, zrodla: odd.zrodla, kadluby: odd.kadluby } : odd };
  report.zrzutyAB.push(row);
  return row;
}
// przelot do zrzutu: teleport + trzymanie (pole gazu od nowa, sprężyna śladu okna zgaszona szybkim zanikiem), ciąg W
// przez lotS s, pauza
async function przelotAB(z, lotS) {
  await up('w').catch(() => {});
  await stronaKod('window.SpaceGasInputTune.__tauDown = window.SpaceGasInputTune.__tauDown ?? window.SpaceGasInputTune.wakeTauDown; window.SpaceGasInputTune.wakeTauDown = 0.05');
  await ev(NA_MIEJSCE(z));
  await sleep(600);
  await wkKod('S.spaceGas.sim.requestReset(S.spaceGas.tune.warmStart)');
  await sleep(3000);
  await stronaKod('window.SpaceGasInputTune.wakeTauDown = window.SpaceGasInputTune.__tauDown');
  await down('w');
  await ev('(() => { window.__hold.on = false; return true; })()');
  await sleep(lotS * 1000);
  await pauza(true);
  await sleep(1500);
}
async function wznowAB() { await pauza(false); await up('w').catch(() => {}); await sleep(300); }
async function przelacz(p, stare) {
  try {
    if (stare) { if (p.strona) await stronaKod(p.strona); if (p.wk) await wkKod(p.wk); }
    else { if (p.wkP) await wkKod(p.wkP); if (p.stronaP) await stronaKod(p.stronaP); }
  } catch (e) { console.log('zrzuty A/B', p.n, e.message); report.bledy.push(`zrzuty A/B ${p.n}: ${e.message}`); }
}
async function zrzutyAB() {
  report.zrzutyAB = [];
  mkdirSync(ZAB_DIR, { recursive: true });
  const LOT_S = Number(args.lotAB || 4);
  const ZOOMY = { blisko: ZB, srednio: ZS, daleko: ZD, max: ZM };
  const lista = listaArg(args.zoomyAB, ['blisko', 'srednio', 'daleko', 'max']).filter((n) => ZOOMY[n] !== undefined);
  report.zrzutyABOpis = { lotS: LOT_S, zoomy: Object.fromEntries(lista.map((n) => [n, ZOOMY[n]])), pauza: ZAB_PAUZA.map((p) => ({ n: p.n, opis: p.opis })),
    lot: Object.fromEntries(lista.map((n) => [n, (ZAB_LOT[n] || []).map((v) => ({ n: v, opis: WARIANTY[v].opis }))])) };
  for (const nazwa of lista) {
    const z = ZOOMY[nazwa];
    // 1) przelot z nowymi wartościami, w pauzie przełączniki po kolei
    await przelotAB(z, LOT_S);
    await zrzutAB(`${nazwa}-nowe`, { zoom: z, strona: 'nowe' });
    const sl = await sladZaRufa(`zab-${nazwa}-nowe`);
    report.zrzutyAB[report.zrzutyAB.length - 1].slad = sl;
    await sleep(1500);
    await zrzutAB(`${nazwa}-nowe-kontrola`, { zoom: z, strona: 'nowe', kontrola: true });
    // --zabPauza D2,D3,…: tylko te przełączniki pauzy (domyślnie wszystkie ZAB_PAUZA)
    const zabP = listaArg(args.zabPauza, ZAB_PAUZA.map((q) => q.n));
    for (const p of ZAB_PAUZA.filter((q) => zabP.includes(q.n))) {
      const ustal = (p.ustal ?? 1.5) * 1000;
      await przelacz(p, true);
      await sleep(ustal);
      await zrzutAB(`${nazwa}-${p.n}-stare`, { zoom: z, strona: 'stare', przelacznik: p.n });
      await przelacz(p, false);
      await sleep(ustal);
    }
    await zrzutAB(`${nazwa}-nowe-koniec`, { zoom: z, strona: 'nowe', kontrola: true });
    await wznowAB();
    // 2) przełączniki zależne od historii pola: przelot ze starą wartością, potem kontrola lot ↔ lot z nową
    for (const v of String(args.zabLot ?? '1') === '0' ? [] : ZAB_LOT[nazwa] || []) {
      const W0 = WARIANTY[v];
      const p = { n: v, strona: W0.strona, stronaP: W0.stronaPrzywroc, wk: W0.wk, wkP: W0.wkPrzywroc };
      await przelacz(p, true);
      await przelotAB(z, LOT_S);
      await zrzutAB(`${nazwa}-${v}-stare`, { zoom: z, strona: 'stare', przelacznik: v, lot: true });
      report.zrzutyAB[report.zrzutyAB.length - 1].slad = await sladZaRufa(`zab-${nazwa}-${v}-stare`);
      await wznowAB();
      await przelacz(p, false);
      await przelotAB(z, LOT_S);
      await zrzutAB(`${nazwa}-${v}-nowe-lot2`, { zoom: z, strona: 'nowe', przelacznik: v, lot: true, kontrola: true });
      report.zrzutyAB[report.zrzutyAB.length - 1].slad = await sladZaRufa(`zab-${nazwa}-${v}-nowe-lot2`);
      await wznowAB();
    }
    console.log(`zrzuty A/B ${nazwa}: ${report.zrzutyAB.filter((r) => r.zoom === z).length} plików`);
  }
  // 3) rampa zoomu w pauzie (drabina teksla map i kolumny ośrodka — S2)
  if (String(args.rampaAB ?? '1') === '1') {
    const S2 = ZAB_PAUZA.find((p) => p.n === 'S2');
    const N = Number(args.rampaN || 16), K = Number(args.rampaKrok || 1.006);
    await up('w').catch(() => {});
    await ev(NA_MIEJSCE(ZB));
    await sleep(600);
    await wkKod('S.spaceGas.sim.requestReset(S.spaceGas.tune.warmStart)');
    await sleep(4500);
    await pauza(true);
    // --rampaUkryj B1,C3,P1: na czas rampy schowane warianty (skały, pass tła, HUD) — w kadrze sam gaz z mgłą i okręt;
    // przy normalizacji skali paralaksa warstw w perspektywie i HUD przypięty do ekranu zagłuszają drganie map gazu
    const ukryj = listaArg(args.rampaUkryj, []).filter((n) => WARIANTY[n]);
    for (const n of ukryj) await przelacz({ n, strona: WARIANTY[n].strona, stronaP: WARIANTY[n].stronaPrzywroc, wk: WARIANTY[n].wk, wkP: WARIANTY[n].wkPrzywroc }, true);
    report.zrzutyABOpis.rampaUkryj = ukryj;
    await sleep(1500);
    for (const strona of ['nowe', 'stare']) {
      if (strona === 'stare') await przelacz(S2, true);
      for (let i = 0; i < N; i++) {
        await setZoom(ZB * Math.pow(K, i));
        await sleep(i === 0 ? 1500 : 400);
        await zrzutAB(`rampa-${strona}-${String(i).padStart(2, '0')}`, { zoom: ZB * Math.pow(K, i), strona, rampa: i });
      }
      if (strona === 'stare') await przelacz(S2, false);
      await setZoom(ZB);
    }
    for (const n of [...ukryj].reverse()) await przelacz({ n, strona: WARIANTY[n].strona, stronaP: WARIANTY[n].stronaPrzywroc, wk: WARIANTY[n].wk, wkP: WARIANTY[n].wkPrzywroc }, false);
    await pauza(false);
  }
  writeJson(join(out, 'raport.json'), report);
}

// ── ZASŁONA A OBIEKTY PASSA TŁA (--tloAB <katalog>; przegląd 2026-10-29 — uwaga [4]) ──────────────────────────────
// Kolejka passa tła po poprawce: niebo i gwiazdy (< −0,5) → skały tła (−0,45 … −0,20) → zasłona (−0,1, test głębi) →
// każda inna rzecz tła (≥ 0). W PAUZIE w każdym miejscu, w równych odstępach --tloUstal s (zegar efektów biegnie też
// w pauzie — każde porównanie ma ten sam odstęp co para kontrolna): N0 → N1 (kontrola) → STARA (wobec N1) → N2 → K5
// (wobec N2) → N3 (druga kontrola). Wynik: odsetek pikseli PNG strony różnych o > 8/255 (i > 2 / > 32) + mapa różnic,
// bufor sceny (HDR, bity półfloatu — --tloHdr 1), spis siatek passa tła (warstwa 1: kolejka, renderOrder, zapis / test
// głębi), stan zasłony, pipeline'y synchroniczne workera. Nakładki HUD na kanwie schowane (StoryGame.hudHidden), kokpit
// DOM zostaje (w pauzie stoi — wchodzi do pary kontrolnej).
// Miejsca (--tloMiejsca): pole-blisko / pole-daleko — gęste pole dema; port — port pasa (dok portu bez ringu) z NAJWIĘKSZĄ
// zasłoną w miejscu doku, dok i stacja w kadrze; port-soczewka — ten sam kadr z dokiem i stacją w passie TŁA (warstwa 1),
// jak w pierwszej klatce soczewki skoku gracza (applyDockLens / setStationLensLayers — β ≈ 0, macierz ≈ ramka; dawny
// kwad zasłony malował się po nich); port-soczewka-gesto — to samo z zasłoną gęstego pola wymuszoną w kadrze (u.veil =
// --tloZaslona, domyślnie 0,8: porty pasa leżą dziś poza gęstymi polami — zasłona przy doku Ceres ~0,003 — a położenia
// małych ciał zależą od ziarna świata); skok — prawdziwy skok z tego portu (TRAVEL TO), pauza w ładowaniu, gdy zanik pola
// (belt._fade) jest w 0,25–0,75 i dok jest w passie tła (albo gdy pole zgaśnie sekundę po starcie soczewki; bez soczewki —
// po 45 s); próbki co ~0,1 s (faza, β, zanik, zasłona, siatki doku w tle) w tlo.json: skokPrzebieg, skokProby. Zawsze:
// stan pola w miejscu bazy piratów (StoryGame._shipyardCenter).
const TLO_DIR = args.tloAB && args.tloAB !== '0' ? resolve(repo, String(args.tloAB)) : null;
const TLO_USTAL = Number(args.tloUstal || 2.5);
const TLO_WARIANTY = {
  STARA: { opis: 'DOKŁADNIE dawna kolejka passa tła: zasłona −0,5 bez testu głębi (V0) + skały tła 2 (L0)',
    wk: 'S.belt.veil.setDepthCull(false); S.belt.setRockOrder(false)', wkP: 'S.belt.veil.setDepthCull(true); S.belt.setRockOrder(true)' },
  K5: { opis: 'kolejka z 2064497e: zasłona 5 z testem głębi, skały tła 2 + pasmo · 0,1 + koszyk · 0,01',
    wk: 'const B = S.belt; B.veil.mesh.__r0 = B.veil.mesh.renderOrder; B.veil.mesh.renderOrder = 5; B.layers.slice(1).forEach((L, i) => { for (const bk of [L.buckets, L.moonBuckets]) { bk.__r0 = bk.renderOrder; bk.renderOrder = 2 + i * 0.1; bk.applyOrder(); } })',
    wkP: 'const B = S.belt; B.veil.mesh.renderOrder = B.veil.mesh.__r0; B.layers.slice(1).forEach((L) => { for (const bk of [L.buckets, L.moonBuckets]) { bk.renderOrder = bk.__r0; bk.applyOrder(); } })' }
};
// Spis siatek passa tła (warstwa 1, widoczne z przodkami, niepuste) wg obiektu najwyższego poziomu + stan zasłony
const TLO_SPIS = `(() => {
  const C = globalThis.__C3, S = globalThis.__ST, B = S.belt, bit = 2;
  const out = { zaslona: B && B.veil ? { widoczna: !!B.veil.mesh.visible, veil: +B.veil.u.veil.value.toFixed(4), renderOrder: B.veil.mesh.renderOrder,
    testGlebi: B.veil.material.depthTest, zanik: B._fade, poleAktywne: !!B.active } : null, pipeSync: S.pipeSync | 0, obiekty: {} };
  const widoczny = (o) => { for (let p = o; p; p = p.parent) if (p.visible === false) return false; return true; };
  C.scene.traverse((o) => {
    if (!(o.isMesh || o.isPoints || o.isLine) || !(o.layers.mask & bit) || !widoczny(o)) return;
    const g = o.geometry;
    if (g && g.isInstancedBufferGeometry && g.instanceCount === 0) return;
    let top = o; while (top.parent && top.parent !== C.scene) top = top.parent;
    const k = top.name || top.type;
    const m = Array.isArray(o.material) ? o.material[0] : (o.material || {});
    const e = out.obiekty[k] || (out.obiekty[k] = { siatki: 0, rodzaje: {} });
    e.siatki++;
    const r = (m.transparent ? 'przezr' : 'nieprzezr') + ' rO ' + o.renderOrder + ' zapis ' + (m.depthWrite ? 1 : 0) + ' test ' + (m.depthTest ? 1 : 0);
    e.rodzaje[r] = (e.rodzaje[r] || 0) + 1;
  });
  return out;
})()`;
// Miejsca: doki portów bez ringu z celem zasłony pola w miejscu doku (jak _updateVeil: waga · smoothstep(gęstość) · wyrwa
// + gaz), stacja portu, baza piratów
const TLO_MIEJSCA = `(() => {
  const F = window.__beltWorld && window.__beltWorld.field, SUN = window.SUN || { x: 0, y: 0 }, AU = 42253.52;
  const zasl = (x, y) => { if (!F || typeof F.sampleMacro !== 'function') return null; const m = F.sampleMacro(x, y);
    const t = Math.min(1, Math.max(0, (m.cluster - 0.06) / (0.42 - 0.06))); return +(m.weight * t * t * (3 - 2 * t) * m.hole + m.gas).toFixed(4); };
  const au = (x, y) => +(Math.hypot(x - SUN.x, y - SUN.y) / AU).toFixed(2);
  const st = window.stations || [];
  const docks = ((window.PortDocks && window.PortDocks.docks) || []).map((d) => {
    let s = st.find((q) => q && (q.id === d.stationId || q.marketId === d.stationId)) || null;
    if (!s) { let best = 4e4; for (const q of st) { const dd = q ? Math.hypot(q.x - d.x, q.y - d.y) : Infinity; if (dd < best) { best = dd; s = q; } } }
    return { id: d.stationId, kind: d.kind, x: d.x, y: d.y, keepR: d.keepR, au: au(d.x, d.y), zaslona: zasl(d.x, d.y),
      stacja: s ? { id: s.id, name: s.name, x: s.x, y: s.y, r: s.r || s.baseR || 0 } : null };
  });
  let baza = null;
  try { const c = window.StoryGame && typeof window.StoryGame._shipyardCenter === 'function' ? window.StoryGame._shipyardCenter() : null;
    if (c) baza = { x: Math.round(c.x), y: Math.round(c.y), au: au(c.x, c.y), zaslona: zasl(c.x, c.y), makro: F ? (({ weight, cluster, hole, gas }) => ({ weight, cluster, hole, gas }))(F.sampleMacro(c.x, c.y)) : null }; }
  catch (e) { baza = { blad: String(e) }; }
  return { docks, baza };
})()`;
// Statek w miejscu (x, y) trzymany pętlą rAF (__hold), kamera statku z zoomem z
const TLO_STAW = (x, y, h, z) => `(() => {
  window.__hold = Object.assign(window.__hold || {}, { x: ${x}, y: ${y}, heading: ${h}, on: true });
  window.DevScene.teleport(${x}, ${y}, ${h});
  window.DevScene.syncCamera();
  const c = window.camera;
  if (c.mode === 'rts' && c.exitRtsMode) c.exitRtsMode();
  c.minZoom = Math.min(c.minZoom, ${z}); c.maxZoom = Math.max(c.maxZoom, ${z}); c.manualZoom = true; c.zoom = c.targetZoom = c.zoomBase = ${z};
  return { x: Math.round(window.ship.pos.x), y: Math.round(window.ship.pos.y) };
})()`;
// Dok i stacja portu w passie tła (warstwa 1) jak w soczewce skoku: wszystkie siatki obiektów najwyższego poziomu
// z userData.fgCategory 'stations' (budowle doków — portDocks3D setupDock, grupy stacji — stations3D) bliżej niż `r`
// od punktu sceny (x, −y); maski warstw zapamiętane do przywrócenia
const TLO_SOCZEWKA = (x, y, r, on) => on ? `(() => {
  const C = globalThis.__C3, list = globalThis.__tloWarstwy = [], v = { x: 0, y: 0, z: 0 }, nazwy = [];
  for (const top of C.scene.children) {
    if (!top.userData || top.userData.fgCategory !== 'stations' || top.visible === false) continue;
    top.updateMatrixWorld(true);
    const e = top.matrixWorld.elements, dx = e[12] - (${x}), dy = e[13] + (${y});
    if (dx * dx + dy * dy > ${r} * ${r}) continue;
    nazwy.push(top.name || top.type);
    top.traverse((o) => { list.push([o, o.layers.mask]); o.layers.set(1); });
  }
  return { obiekty: nazwy, siatki: list.length };
})()` : `(() => { const list = globalThis.__tloWarstwy || []; for (const [o, m] of list) o.layers.mask = m; globalThis.__tloWarstwy = null; return list.length; })()`;

function roznicaPng(fa, fb, mapa = null) {
  let a, b;
  try { a = readPng(fa); b = readPng(fb); } catch (e) { return { blad: e.message }; }
  if (a.width !== b.width || a.height !== b.height) return { blad: 'rozmiar' };
  const n = a.width * a.height, siatka = new Array(16 * 4).fill(0), map = mapa ? new Uint8Array(n * 4) : null;
  let d2 = 0, d8 = 0, d32 = 0, max = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const m = Math.max(Math.abs(a.data[o] - b.data[o]), Math.abs(a.data[o + 1] - b.data[o + 1]), Math.abs(a.data[o + 2] - b.data[o + 2]));
    if (m > max) max = m;
    if (m > 2) d2++;
    if (m > 8) { d8++; siatka[Math.min(3, ((((i / a.width) | 0) * 4) / a.height) | 0) * 16 + Math.min(15, (((i % a.width) * 16) / a.width) | 0)]++; }
    if (m > 32) d32++;
    if (map) { const g = Math.min(255, m * 8); map[o] = m > 8 ? 255 : g; map[o + 1] = m > 8 ? 40 : g; map[o + 2] = m > 8 ? 40 : g; map[o + 3] = 255; }
  }
  if (map && d2 > 0) writePng(mapa, { width: a.width, height: a.height, data: map });
  const pct = (k) => +(100 * k / n).toFixed(4);
  return { pikseli: n, ponad2: pct(d2), ponad8: pct(d8), ponad32: pct(d32), ponad8N: d8, maks: max, siatka16x4ponad8: siatka };
}

async function tloAB() {
  mkdirSync(TLO_DIR, { recursive: true });
  const HDR = String(args.tloHdr ?? '1') === '1';
  const miejscaArg = listaArg(args.tloMiejsca, ['pole-blisko', 'pole-daleko', 'port', 'port-soczewka', 'port-soczewka-gesto', 'skok']);
  const T = report.tlo = { ustalS: TLO_USTAL, warianty: Object.fromEntries(Object.entries(TLO_WARIANTY).map(([k, v]) => [k, v.opis])), miejsca: [], hdr: HDR };
  T.wejscie = await ev(TLO_MIEJSCA).catch((e) => ({ blad: e.message }));
  console.log('tło A/B — baza piratów:', JSON.stringify(T.wejscie.baza));
  console.log('tło A/B — doki portów:', JSON.stringify((T.wejscie.docks || []).map((d) => [d.id, d.kind, d.au, d.zaslona, d.stacja && d.stacja.name])));
  const pasowe = (T.wejscie.docks || []).filter((d) => d.zaslona !== null).sort((p, q) => q.zaslona - p.zaslona);
  const port = pasowe[0] || null;
  T.port = port;
  await stronaKod('window.StoryGame.hudHidden = true').catch(() => {});
  const plik = (m, n) => join(TLO_DIR, `${m}-${n}.png`);
  const czytaj = async (slot) => { if (HDR) await wkEval(OBRAZ_CZYTAJ(slot), 120000).catch((e) => console.log('hdr', slot, e.message)); };
  const hdr = async (s1, s2) => (HDR ? wkEval(OBRAZ_ROZNICA(s1, s2), 120000).then((r) => (r && r.siatka16x4 ? { ...r, siatka16x4: undefined, probki: undefined } : r)).catch((e) => ({ blad: e.message })) : null);
  const zrzucTlo = async (m, n) => { await screenshotPng(cdp, plik(m, n)); };
  const przelaczTlo = (w, on) => wkKod(on ? TLO_WARIANTY[w].wk : TLO_WARIANTY[w].wkP);
  async function seria(m, extra = {}) {
    const u = TLO_USTAL * 1000;
    const row = { miejsce: m, ...extra, kamera: await ev(KAMERA).catch(() => null), spis: await wkEval(TLO_SPIS).catch((e) => ({ blad: e.message })) };
    console.log(`tło A/B ${m}: zasłona ${JSON.stringify(row.spis && row.spis.zaslona)}`);
    for (const [k, v] of Object.entries((row.spis && row.spis.obiekty) || {})) console.log(`   pass tła: ${k} — ${v.siatki} siatek ${JSON.stringify(v.rodzaje)}`);
    await zrzucTlo(m, 'N0'); await czytaj('N0');
    await sleep(u);
    await zrzucTlo(m, 'N1'); await czytaj('N1');
    await przelaczTlo('STARA', true);
    await sleep(u);
    await zrzucTlo(m, 'STARA'); await czytaj('S');
    await przelaczTlo('STARA', false);
    await sleep(u);
    await zrzucTlo(m, 'N2'); await czytaj('N2');
    await przelaczTlo('K5', true);
    await sleep(u);
    await zrzucTlo(m, 'K5'); await czytaj('K');
    await przelaczTlo('K5', false);
    await sleep(u);
    await zrzucTlo(m, 'N3'); await czytaj('N3');
    row.png = {
      kontrola: roznicaPng(plik(m, 'N0'), plik(m, 'N1'), plik(m, 'mapa-kontrola')),
      STARA: roznicaPng(plik(m, 'N1'), plik(m, 'STARA'), plik(m, 'mapa-STARA')),
      K5: roznicaPng(plik(m, 'N2'), plik(m, 'K5'), plik(m, 'mapa-K5')),
      kontrola2: roznicaPng(plik(m, 'N2'), plik(m, 'N3'), plik(m, 'mapa-kontrola2'))
    };
    if (HDR) row.hdr = { kontrola: await hdr('N0', 'N1'), STARA: await hdr('N1', 'S'), K5: await hdr('N2', 'K'), kontrola2: await hdr('N2', 'N3') };
    row.pipeSyncPo = await wkEval('(globalThis.__ST.pipeSync | 0)').catch(() => null);
    T.miejsca.push(row);
    const p = row.png;
    console.log(`tło A/B ${m}: PNG > 8/255 — kontrola ${p.kontrola.ponad8}% · STARA ${p.STARA.ponad8}% · K5 ${p.K5.ponad8}% · kontrola2 ${p.kontrola2.ponad8}% (> 2/255: ${p.kontrola.ponad2} · ${p.STARA.ponad2} · ${p.K5.ponad2} · ${p.kontrola2.ponad2}; maks ${p.kontrola.maks} · ${p.STARA.maks} · ${p.K5.maks} · ${p.kontrola2.maks})`);
    if (row.hdr) console.log(`   HDR (piksele różne w bitach): kontrola ${row.hdr.kontrola && row.hdr.kontrola.rozne} · STARA ${row.hdr.STARA && row.hdr.STARA.rozne} · K5 ${row.hdr.K5 && row.hdr.K5.rozne} · kontrola2 ${row.hdr.kontrola2 && row.hdr.kontrola2.rozne}`);
    await wkEval('(() => { globalThis.__obraz = null; return true; })()').catch(() => {});
    return row;
  }
  T.pipeSyncStart = await wkEval('(globalThis.__ST.pipeSync | 0)').catch(() => null);
  for (const m of miejscaArg) {
    try {
      if (m === 'pole-blisko' || m === 'pole-daleko') {
        await ev(NA_MIEJSCE(m === 'pole-blisko' ? ZB : ZD));
        await sleep(6000);
        await pauza(true);
        await sleep(1500);
        await seria(m, { zoom: m === 'pole-blisko' ? ZB : ZD });
        await pauza(false);
      } else if ((m === 'port' || m === 'port-soczewka' || m === 'port-soczewka-gesto') && port) {
        // statek między dokiem a stacją portu (poza dyskiem zapasu doku), dziobem ku stacji; kadr: dok i stacja
        const s = port.stacja || { x: port.x, y: port.y };
        let ux = s.x - port.x, uy = s.y - port.y; const L = Math.hypot(ux, uy) || 1; ux /= L; uy /= L;
        const off = Math.min(L * 0.5, port.keepR + 2000);
        const x = port.x + ux * Math.max(off, port.keepR + 1500), y = port.y + uy * Math.max(off, port.keepR + 1500);
        const span = Math.max(L + port.keepR * 2, port.keepR * 3);
        const z = Math.min(ZB, (W * 0.5) / (0.75 * span), (H * 0.5) / (1.3 * port.keepR));
        T.portKadr = { x: Math.round(x), y: Math.round(y), zoom: +z.toFixed(4), odlStacji: Math.round(L) };
        await ev(TLO_STAW(x, y, Math.atan2(uy, ux), z));
        // komórki pola, gaz i pamięć nieba po teleporcie — pierwsza para kontrolna przy 8 s jeszcze się ustalała
        await sleep(Number(args.tloCzekaj || 15) * 1000);
        await pauza(true);
        await sleep(1500);
        if (m === 'port') await seria(m, { zoom: z, port: port.id });
        else {
          const sc = await wkEval(TLO_SOCZEWKA(port.x, port.y, Math.max(L, port.keepR) + 30000, true)).catch((e) => ({ blad: e.message }));
          console.log(`tło A/B ${m}: w passie tła`, JSON.stringify(sc));
          // port-soczewka-gesto: zasłona gęstego pola w tym kadrze (u.veil = --tloZaslona, domyślnie 0,8 — pole z rdzenia
          // gęstego pola; porty pasa leżą dziś poza gęstymi polami, a położenia małych ciał zależą od ziarna świata)
          if (m === 'port-soczewka-gesto') {
            const vv = Number(args.tloZaslona || 0.8);
            await wkKod(`const B = S.belt; if (!B.__uv) { B.__uv = true; B._updateVeil = function () { Object.getPrototypeOf(this)._updateVeil.call(this); this.veil.u.veil.value = ${vv}; this.veil.setVisible(true); }; }`);
          }
          await sleep(TLO_USTAL * 1000);
          try { await seria(m, { zoom: z, port: port.id, soczewka: sc, zaslonaWymuszona: m === 'port-soczewka-gesto' ? Number(args.tloZaslona || 0.8) : null }); } finally {
            await wkEval(TLO_SOCZEWKA(0, 0, 0, false)).catch(() => {});
            if (m === 'port-soczewka-gesto') await wkKod('const B = S.belt; if (B.__uv) { delete B._updateVeil; delete B.__uv; }').catch(() => {});
          }
        }
        await pauza(false);
      } else if (m === 'skok' && port) {
        // prawdziwy skok z portu: TRAVEL TO daleko od Słońca, pauza w ładowaniu (zanik pola 0,25–0,75, dok w passie tła)
        const s = port.stacja || { x: port.x, y: port.y };
        let ux = s.x - port.x, uy = s.y - port.y; const L = Math.hypot(ux, uy) || 1; ux /= L; uy /= L;
        const x = port.x + ux * (port.keepR + 1500), y = port.y + uy * (port.keepR + 1500);
        const z = Math.min(ZB, (W * 0.5) / (0.75 * Math.max(L + port.keepR * 2, port.keepR * 3)), (H * 0.5) / (1.3 * port.keepR));
        await ev(TLO_STAW(x, y, Math.atan2(uy, ux), z));
        await sleep(6000);
        const cel = await ev(`(() => { window.__hold.on = false; window.DevFlags && (window.DevFlags.unlimitedWarp = true);
          const S0 = window.SUN || { x: 0, y: 0 }, s = window.ship; let dx = s.pos.x - S0.x, dy = s.pos.y - S0.y; const l = Math.hypot(dx, dy) || 1;
          const tx = s.pos.x + dx / l * 900000, ty = s.pos.y + dy / l * 900000; window.setTravelTarget(tx, ty, 'tło A/B');
          return { tx: Math.round(tx), ty: Math.round(ty) }; })()`);
        let stan = null;
        const t0 = Date.now();
        // przebieg: każda próbka (co ~0,1 s) — faza podróży, β soczewki, zanik pola, zasłona, siatki doku / stacji w passie tła
        const przebieg = [];
        const proby = { n: 0, dokWTle: 0, dokWTleZaslona: 0, maksZaslonaPrzyDoku: 0, pierwszaDokWTle: null };
        for (let i = 0; Date.now() - t0 < 90000; i++) {
          stan = await wkEval(`(() => { const B = globalThis.__ST.belt, C = globalThis.__C3; let lens = 0;
            for (const top of C.scene.children) if (top.userData && top.userData.fgCategory === 'stations' && top.visible !== false) top.traverse((o) => { if (o.isMesh && (o.layers.mask & 2)) lens++; });
            return { zanik: B ? B._fade : null, veil: B && B.veil ? B.veil.u.veil.value : null, widoczna: B && B.veil ? B.veil.mesh.visible : null, siatkiWTle: lens,
              trybSkoku: B ? !!B._warpMode : null }; })()`).catch((e) => ({ blad: e.message }));
          const nv = await ev('(() => ({ faza: window.travelNav && window.travelNav.phase, warp: window.warp && window.warp.state, beta: window.__warpWorldLens ? +window.__warpWorldLens.state.beta.toFixed(3) : null }))()').catch(() => null);
          const s = { t: +((Date.now() - t0) / 1000).toFixed(2), ...stan, ...(nv || {}) };
          przebieg.push(s);
          proby.n++;
          if (stan && stan.siatkiWTle > 0) {
            proby.dokWTle++;
            if (proby.pierwszaDokWTle === null) proby.pierwszaDokWTle = s;
            if (stan.widoczna) { proby.dokWTleZaslona++; if (stan.veil > proby.maksZaslonaPrzyDoku) proby.maksZaslonaPrzyDoku = +stan.veil.toFixed(4); }
          }
          if (nv && nv.beta > 0.02) proby.betaOd = proby.betaOd ?? s.t;
          // okno, o które chodzi (dok w passie tła, pole w połowie zaniku) — albo soczewka ruszyła i pole zgasło, albo
          // soczewki brak przez 45 s
          if (stan && stan.zanik !== null && stan.zanik < 0.75 && stan.zanik > 0.25 && stan.siatkiWTle > 0) break;
          if (proby.betaOd !== undefined && stan && stan.zanik !== null && stan.zanik <= 0.25 && s.t > proby.betaOd + 1) break;
          if (proby.betaOd === undefined && s.t > 45) break;
          await sleep(50);
        }
        T.skokPrzebieg = przebieg;
        T.skokProby = proby;
        console.log('tło A/B skok — próbki:', JSON.stringify(proby), '| przebieg (co 10.):', JSON.stringify(przebieg.filter((_, k) => k % 10 === 0 || k === przebieg.length - 1)));
        await pauza(true);
        const nav = await ev('(() => ({ faza: window.travelNav && window.travelNav.phase, warp: window.warp && window.warp.state, beta: window.__warpWorldLens ? +window.__warpWorldLens.state.beta.toFixed(3) : null }))()').catch(() => null);
        console.log('tło A/B skok: cel', JSON.stringify(cel), 'stan w pauzie', JSON.stringify(stan), JSON.stringify(nav), 'po', ((Date.now() - t0) / 1000).toFixed(1), 's');
        await sleep(1500);
        await seria(m, { zoom: z, port: port.id, skok: { cel, stan, nav } });
        await pauza(false);
        await ev('(() => { window.cancelTravel && window.cancelTravel(""); return true; })()').catch(() => {});
        await sleep(1500);
      } else console.log('tło A/B: miejsce pominięte', m, port ? '' : '(brak portu pasa z dokiem)');
    } catch (e) {
      console.log('tło A/B', m, e.message);
      report.bledy.push(`tło A/B ${m}: ${e.message}`);
      await pauza(false).catch(() => {});
    }
  }
  T.pipeSyncKoniec = await wkEval('(globalThis.__ST.pipeSync | 0)').catch(() => null);
  T.pipeSyncLog = report.wkLogi.filter((l) => /pipeline sync/.test(l.text)).map((l) => l.text.slice(0, 200));
  await stronaKod('window.StoryGame.hudHidden = false').catch(() => {});
  writeJson(join(TLO_DIR, 'tlo.json'), T);
  writeJson(join(out, 'raport.json'), report);
}

// ── BRZEG OKNA POLA A KADR (--brzeg <katalog>; sprawdzenie poprawek 2026-10-29) ─────────────────────────────────────
// Dziennik workera klatka po klatce (opakowanie SpaceGas._update; stan po aktualizacji — wejście TEJ klatki, oba obrazy
// kroków z rogami okna, waga przenikania, bieżące okno): odstęp wewnętrznej krawędzi miękkiego pasa okna
// (SPACE_GAS_WINDOW_EDGE boku) od brzegu kadru; kadr = kamera klatki ze wstrząsem ± pół kadru z wejścia (IN 6–9, świat
// gry względem kotwicy, y w dół); > 0 — pas poza kadrem. Mapy przenikają dwa obrazy (A: róg imgO0, B: imgO1, waga B =
// w1), więc odstęp dla każdego obrazu z wagą > 1% (najmniejszy), a waga okna kw (smoothstep(0, krawędź, odległość od
// brzegu okna / bok), ważona przenikaniem — jak w mapach) — najmniejsza z 33 punktów na boku kadru. Pył gaśnie w pasie
// BIEŻĄCEGO okna (sim.ox / oy).
const BZ = { K: 0, ACT: 1, CX: 2, CY: 3, HW: 4, HH: 5, WX: 6, WY: 7, O0X: 8, O0Y: 9, O1X: 10, O1Y: 11, W1: 12, OCX: 13, OCY: 14,
  XP: 15, XM: 16, YP: 17, YM: 18, XP0: 19, XP1: 20, XM0: 21, XM1: 22, YP0: 23, YP1: 24, YM0: 25, YM1: 26,
  KXP: 27, KXM: 28, KYP: 29, KYM: 30, DXP: 31, DXM: 32, DYP: 33, DYM: 34, SHX: 35, SHY: 36, ZOOM: 37, NOW: 38, ON: 39, VALID: 40, F: 41 };
const BZ_STRONY = { XP: [BZ.XP, BZ.KXP, BZ.DXP], XM: [BZ.XM, BZ.KXM, BZ.DXM], YP: [BZ.YP, BZ.KYP, BZ.DYP], YM: [BZ.YM, BZ.KYM, BZ.DYM] };
const BRZEG_LOG_INSTALUJ = `(() => {
  const S = globalThis.__ST;
  if (!S || !S.spaceGas) return 'brak spaceGas';
  if (globalThis.__bzLog) return 'już';
  const SG = S.spaceGas, H = S.mods.layoutMod.HEAD, F = ${BZ.F}, N = 16384, E = ${SPACE_GAS_WINDOW_EDGE}, P = 33;
  const L = globalThis.__bzLog = { n: 0, rn: 0, F, N, a: new Float64Array(N * F), err: null };
  const sm = (e) => { if (!(e > 0)) return 0; const t = Math.min(1, e / E); return t * t * (3 - 2 * t); };
  const ox = [0, 0], oy = [0, 0], wt = [0, 0];
  const kwAt = (px, py, SW) => { let s = 0; for (let k = 0; k < 2; k++) { if (!(wt[k] > 0)) continue; const u = (px - ox[k]) / SW, v = (py - oy[k]) / SW; s += wt[k] * sm(Math.min(u, v, 1 - u, 1 - v)); } return s; };
  const up0 = SG._update;
  SG._update = function (ctx) {
    const res = up0.call(this, ctx);
    try {
      const sim = this.sim, IN = this.input, page = S.reader && S.reader.page;
      if (!sim || !page) return res;
      const h = page.head, img = sim.image, C = sim.cell, SW = sim.N * C, B = E * SW;
      const cx = IN[6], cy = IN[7], hw = IN[8], hh = IN[9], w1 = img.w1;
      ox[0] = img.origin[0].x; oy[0] = img.origin[0].y; ox[1] = img.origin[1].x; oy[1] = img.origin[1].y; wt[0] = 1 - w1; wt[1] = w1;
      const a = L.a, o = (L.n % N) * F;
      a[o] = h[H.K]; a[o + 1] = IN[1]; a[o + 2] = cx; a[o + 3] = cy; a[o + 4] = hw; a[o + 5] = hh; a[o + 6] = IN[31]; a[o + 7] = IN[32];
      a[o + 8] = ox[0]; a[o + 9] = oy[0]; a[o + 10] = ox[1]; a[o + 11] = oy[1]; a[o + 12] = w1; a[o + 13] = sim.ox * C; a[o + 14] = sim.oy * C;
      let xp = Infinity, xm = Infinity, yp = Infinity, ym = Infinity;
      for (let k = 0; k < 2; k++) {
        const dxp = (ox[k] + SW - B) - (cx + hw), dxm = (cx - hw) - (ox[k] + B), dyp = (oy[k] + SW - B) - (cy + hh), dym = (cy - hh) - (oy[k] + B);
        a[o + 19 + k] = dxp; a[o + 21 + k] = dxm; a[o + 23 + k] = dyp; a[o + 25 + k] = dym;
        if (wt[k] > 0.01) { if (dxp < xp) xp = dxp; if (dxm < xm) xm = dxm; if (dyp < yp) yp = dyp; if (dym < ym) ym = dym; }
      }
      a[o + 15] = xp; a[o + 16] = xm; a[o + 17] = yp; a[o + 18] = ym;
      let kxp = 1, kxm = 1, kyp = 1, kym = 1;
      for (let i = 0; i < P; i++) {
        const t = -1 + 2 * i / (P - 1);
        kxp = Math.min(kxp, kwAt(cx + hw, cy + t * hh, SW)); kxm = Math.min(kxm, kwAt(cx - hw, cy + t * hh, SW));
        kyp = Math.min(kyp, kwAt(cx + t * hw, cy + hh, SW)); kym = Math.min(kym, kwAt(cx + t * hw, cy - hh, SW));
      }
      a[o + 27] = kxp; a[o + 28] = kxm; a[o + 29] = kyp; a[o + 30] = kym;
      const qx = sim.ox * C, qy = sim.oy * C;
      a[o + 31] = (qx + SW - B) - (cx + hw); a[o + 32] = (cx - hw) - (qx + B); a[o + 33] = (qy + SW - B) - (cy + hh); a[o + 34] = (cy - hh) - (qy + B);
      a[o + 35] = h[H.CAM_X] - h[H.CAMNS_X]; a[o + 36] = h[H.CAM_Y] - h[H.CAMNS_Y]; a[o + 37] = h[H.CAM_ZOOM]; a[o + 38] = performance.now();
      a[o + 39] = this.stats.active ? 1 : 0; a[o + 40] = img.valid ? 1 : 0;
      L.n++;
    } catch (e) { L.err = String(e); }
    return res;
  };
  return 'ok';
})()`;
// odczyt pierścienia dziennika workera (globalThis[nazwa]: n, rn, N, F, a) — wiersze od ostatniego odczytu
const LOG_CZYTAJ = (nazwa, wiersze) => `(() => {
  const L = globalThis.${nazwa};
  if (!L) return null;
  const from = Math.max(L.rn, L.n - L.N + 1), r = [];
  if (${wiersze ? 'true' : 'false'}) for (let i = from; i < L.n; i++) { const o = (i % L.N) * L.F; r.push(Array.from(L.a.subarray(o, o + L.F))); }
  const n = L.n - from;
  L.rn = L.n;
  return { n, wiersze: r, blad: L.err };
})()`;
// Stała prędkość okrętu: pętla rAF strony pisze ship.vel, kąt (dziób wzdłuż lotu) i zoom kamery co klatkę (fizyka gracza
// między klatkami: regulator i tłumiki ujmują kilka j/s na krok — prędkość rzeczywista z przesunięcia w raporcie).
// kurs = 1 (--drzenie, obrót klawiszem D): prędkość |v| wzdłuż BIEŻĄCEGO kursu, bez zapisu kąta — kąt całkuje fizyka
// (poza fizyczna zmienia się tylko w krokach, jak w grze)
const LOT_STALY = (vx, vy, a, z, kurs = 0) => `(() => {
  window.__cruise = { on: true, vx: ${vx}, vy: ${vy}, a: ${a}, z: ${z}, kurs: ${kurs ? 1 : 0}, v: ${Math.hypot(vx, vy)} };
  if (!window.__cruiseLoop) {
    window.__cruiseLoop = true;
    const tick = () => {
      const C = window.__cruise, p = window.ship, c = window.camera;
      if (C && C.on && p) {
        if (C.kurs) { p.vel.x = C.v * Math.cos(p.angle); p.vel.y = C.v * Math.sin(p.angle); }
        else { p.vel.x = C.vx; p.vel.y = C.vy; p.angle = C.a; if (p.angVel !== undefined) p.angVel = 0; }
        if (c && C.z > 0) { c.manualZoom = true; c.zoom = c.targetZoom = c.zoomBase = C.z; }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  if (window.__hold) window.__hold.on = false;
  return true;
})()`;
const LOT_STOP = '(() => { if (window.__cruise) window.__cruise.on = false; return true; })()';
const STATEK_TERAZ = '(() => { const s = window.ship, c = window.camera; return { t: performance.now(), x: s.pos.x, y: s.pos.y, vx: s.vel.x, vy: s.vel.y, zoom: c.zoom }; })()';
async function zrzutKlip(file, clip) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false,
    clip: { x: clip.x, y: clip.y, width: clip.width, height: clip.height, scale: clip.scale || 1 } });
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.from(data, 'base64'));
  return file;
}
// Odstęp brzegu z geometrii (bez opóźnienia kroku i wstrząsu): luz przycięcia środka okna jak placeGasWindow, okno
// przesunięte najdalej pod ślad; przód = strona lotu (kwantyzacja okna do komórki w −x / −y zabiera do komórki na
// stronie +x / +y), tył — bez straty
function brzegTeoria(h, N, C) {
  const halfWin = N * C / 2, band = SPACE_GAS_WINDOW_EDGE * N * C, m = h * SPACE_GAS_MAP_MARGIN;
  const a = halfWin - band - C - m, b = m - halfWin, s = Math.max(0, a, b);
  return { rezim: a > 0 ? 'przycięcie (okno pod śladem)' : b > 0 ? 'okno mniejsze od mapy (brzeg w kadrze z założenia)' : 'martwa strefa (okno przy kamerze)',
    luz: Math.round(s), przodPlusMin: +(halfWin - band - C - s - h).toFixed(1), przodMinusMin: +(halfWin - band - s - h).toFixed(1) };
}
const minStat = (arr) => {
  const a = arr.filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return null;
  return { n: a.length, min: +a[0].toFixed(1), p5: +a[Math.floor(0.05 * a.length)].toFixed(1), p50: +a[Math.floor(0.5 * a.length)].toFixed(1), maks: +a[a.length - 1].toFixed(1) };
};
function brzegStat(rows, dx, dy) {
  const ok = rows.filter((r) => r[BZ.ON] > 0.5 && r[BZ.VALID] > 0.5 && r[BZ.ACT] > 0.5);
  if (ok.length < 3) return { klatek: ok.length };
  const strony = [];
  if (dx > 0.3) strony.push('XP');
  if (dx < -0.3) strony.push('XM');
  if (dy > 0.3) strony.push('YP');
  if (dy < -0.3) strony.push('YM');
  const out = { klatek: ok.length, stronyLotu: strony, boki: {} };
  for (const s of ['XP', 'XM', 'YP', 'YM']) {
    const [iD, iK, iP] = BZ_STRONY[s];
    const d = ok.map((r) => r[iD]);
    out.boki[s] = { odstep: minStat(d), ujemnych: +(d.filter((v) => v < 0).length / d.length).toFixed(3),
      kwMin: +Math.min(...ok.map((r) => r[iK])).toFixed(4), pylOdstepMin: +Math.min(...ok.map((r) => r[iP])).toFixed(1) };
  }
  out.lotOdstepMin = Math.min(...strony.map((s) => out.boki[s].odstep.min));
  out.lotKwMin = Math.min(...strony.map((s) => out.boki[s].kwMin));
  out.wszystkieOdstepMin = Math.min(...Object.values(out.boki).map((b) => b.odstep.min));
  out.wszystkieKwMin = Math.min(...Object.values(out.boki).map((b) => b.kwMin));
  // środek okna wobec kamery wzdłuż lotu (< 0 — okno przesunięte pod ślad, za kamerę)
  out.oknoWzdluzLotu = minStat(ok.map((r) => (r[BZ.WX] - r[BZ.CX]) * dx + (r[BZ.WY] - r[BZ.CY]) * dy));
  out.wstrzasJMaks = +Math.max(...ok.map((r) => Math.hypot(r[BZ.SHX], r[BZ.SHY]))).toFixed(2);
  out.zoomZmierzony = +(ok.reduce((s, r) => s + r[BZ.ZOOM], 0) / ok.length).toFixed(4);
  out.polKadru = [Math.round(ok[0][BZ.HW]), Math.round(ok[0][BZ.HH])];
  return out;
}
const BRZEG_DIR = args.brzeg && args.brzeg !== '0' ? resolve(repo, String(args.brzeg)) : null;
async function brzegOkna() {
  mkdirSync(BRZEG_DIR, { recursive: true });
  const zoomy = listaArg(args.brzegZoomy, [String(ZB), '0.512', '0.682', '0.77']).map(Number).filter((z) => z > 0);
  const predkosci = listaArg(args.brzegV, ['1400', '507']).map(Number).filter((v) => v > 0);
  const KIER = { px: [1, 0], mx: [-1, 0], py: [0, 1], my: [0, -1] };
  const kier = listaArg(args.brzegKier, ['px', 'mx', 'py', 'my']).filter((k) => KIER[k]);
  const USTAL = Number(args.brzegUstal || 3.5), LOG_S = Number(args.brzegS || 2);
  const inst = await wkEval(BRZEG_LOG_INSTALUJ).catch((e) => e.message);
  const oknoPola = await wkEval('(() => { const s = globalThis.__ST.spaceGas.sim; return { N: s.N, cell: s.cell }; })()').catch(() => null);
  const B = report.brzeg = { rozmiar: [W, H], zoomy, predkosci, kierunki: kier, ustalS: USTAL, logS: LOG_S, okno: oknoPola, pasUlamek: SPACE_GAS_WINDOW_EDGE,
    instalacja: inst, loty: [], zrzuty: [], podsumowanie: [] };
  console.log('brzeg okna:', inst, JSON.stringify(oknoPola), 'zoomy', JSON.stringify(zoomy), 'v', JSON.stringify(predkosci), 'kierunki', kier.join(','));
  await obceTeraz('brzeg okna: start');
  for (const z of zoomy) {
    for (const v of predkosci) {
      for (const k of kier) {
        const [dx, dy] = KIER[k], a = Math.atan2(dy, dx);
        await ev(LOT_STOP);
        await up('w').catch(() => {});
        await ev(NA_MIEJSCE(z));
        await ev(`(() => { window.__hold.heading = ${a}; return true; })()`);
        await sleep(1200);
        await ev(LOT_STALY(v * dx, v * dy, a, z));
        await sleep(USTAL * 1000);
        await wkEval(LOG_CZYTAJ('__bzLog', false)).catch(() => null);
        const s0 = await ev(STATEK_TERAZ);
        await sleep(LOG_S * 1000);
        const s1 = await ev(STATEK_TERAZ);
        const log = await wkEval(LOG_CZYTAJ('__bzLog', true), 60000).catch((e) => ({ blad: e.message }));
        const st = log && log.wiersze ? brzegStat(log.wiersze, dx, dy) : { klatek: 0 };
        const vRz = Math.hypot(s1.x - s0.x, s1.y - s0.y) / Math.max(1e-3, (s1.t - s0.t) / 1000);
        const h = st.polKadru ? (Math.abs(dx) > 0.5 ? st.polKadru[0] : st.polKadru[1]) : (Math.abs(dx) > 0.5 ? W / 2 / z : H / 2 / z);
        const teoria = oknoPola ? brzegTeoria(h, oknoPola.N, oknoPola.cell) : null;
        const row = { zoom: z, v, kier: k, vRzecz: Math.round(vRz), teoria, ...st, bladLogu: log && log.blad ? log.blad : undefined };
        if (v === predkosci[0]) {
          // brzeg kadru od strony lotu (pas 12% szerokości / 20% wysokości) i kadr w skali 1/4 (pierwszy kierunek)
          const tag = `z${z.toFixed(4)}-v${v}-${k}`;
          const pw = Math.round(W * 0.12), ph = Math.round(H * 0.2);
          const clip = dx > 0.5 ? { x: W - pw, y: 0, width: pw, height: H } : dx < -0.5 ? { x: 0, y: 0, width: pw, height: H }
            : dy > 0.5 ? { x: 0, y: H - ph, width: W, height: ph } : { x: 0, y: 0, width: W, height: ph };
          try {
            row.zrzutBrzegu = await zrzutKlip(join(BRZEG_DIR, `brzeg-${tag}.png`), clip);
            if (k === kier[0]) row.zrzutKadru = await zrzutKlip(join(BRZEG_DIR, `kadr-${tag}.png`), { x: 0, y: 0, width: W, height: H, scale: 0.25 });
          } catch (e) { row.zrzutBlad = e.message; }
        }
        B.loty.push(row);
        const f = (x) => (x === undefined || x === null ? '-' : x);
        console.log(`brzeg z ${z.toFixed(4)} v ${v} (rzecz. ${row.vRzecz}) ${k}: klatek ${st.klatek} | lot ${f(st.stronyLotu && st.stronyLotu.join('+'))} odstęp min ${f(st.lotOdstepMin)} (p5 ${f(st.stronyLotu && st.boki[st.stronyLotu[0]].odstep.p5)}, ujemnych ${f(st.stronyLotu && st.boki[st.stronyLotu[0]].ujemnych)}) kw min ${f(st.lotKwMin)}`
          + ` | wszystkie boki odstęp min ${f(st.wszystkieOdstepMin)} kw min ${f(st.wszystkieKwMin)} | okno wzdłuż lotu ${f(st.oknoWzdluzLotu && st.oknoWzdluzLotu.p50)} | wstrząs ${f(st.wstrzasJMaks)} j.`
          + ` | teoria: ${teoria ? `${teoria.rezim}, luz ${teoria.luz}, przód +/− ≥ ${teoria.przodPlusMin}/${teoria.przodMinusMin}` : '-'}`);
      }
    }
    const zl = B.loty.filter((r) => r.zoom === z && Number.isFinite(r.lotOdstepMin));
    if (zl.length) {
      const w = zl.reduce((m, r) => (r.lotOdstepMin < m.lotOdstepMin ? r : m));
      const p = { zoom: z, lotow: zl.length, lotOdstepMin: w.lotOdstepMin, gdzie: `${w.kier} v ${w.v}`, lotKwMin: Math.min(...zl.map((r) => r.lotKwMin)),
        wszystkieOdstepMin: Math.min(...zl.map((r) => r.wszystkieOdstepMin)), wszystkieKwMin: Math.min(...zl.map((r) => r.wszystkieKwMin)),
        ujemnychLotow: zl.filter((r) => r.lotOdstepMin < 0).length };
      B.podsumowanie.push(p);
      console.log(`brzeg z ${z.toFixed(4)} — PODSUMOWANIE: odstęp od strony lotu min ${p.lotOdstepMin} j. (${p.gdzie}), kw min ${p.lotKwMin}, loty z odstępem < 0: ${p.ujemnychLotow}/${p.lotow} | wszystkie boki min ${p.wszystkieOdstepMin}, kw ${p.wszystkieKwMin}`);
    }
  }
  await ev(LOT_STOP);
  await obceTeraz('brzeg okna: koniec');
  writeJson(join(out, 'raport.json'), report);
}

// ── RAMPA ZOOMU A WYŁĄCZENIE GAZU (--rampaZoom 1; sprawdzenie poprawek 2026-10-29) ───────────────────────────────────
// Dziennik workera klatka po klatce: zoom nagłówka, pół kadru, gaz w grze (IN.active), gaz w renderze (stats.active),
// zanik z wejścia (spaceGasViewFade z tune — liczony też przy gazie wyłączonym), fade i widoczność warstwy (obraz =
// widoczność · fade), zanik skoku, widoczność pyłu, resety pola (licznik), rozgrzanie, płytkie płaty mgły (alfa,
// widoczność, krok siatki płatu), pokrycie z alfy płatu (1 − alfa / alfa płatu).
const RZ = { K: 0, NOW: 1, ZOOM: 2, HW: 3, HH: 4, ACT: 5, ON: 6, VF: 7, LF: 8, LV: 9, WF: 10, DV: 11, RES: 12, WARM: 13,
  FA0: 14, FV0: 15, FA1: 16, FV1: 17, FST0: 18, VALID: 19, COVER: 20, F: 21 };
const RAMPA_LOG_INSTALUJ = `(() => {
  const S = globalThis.__ST;
  if (!S || !S.spaceGas) return 'brak spaceGas';
  if (globalThis.__rzLog) return 'już';
  const SG = S.spaceGas, H = S.mods.layoutMod.HEAD, F = ${RZ.F}, N = 16384;
  const L = globalThis.__rzLog = { n: 0, rn: 0, F, N, a: new Float64Array(N * F), err: null, fg: null };
  const up0 = SG._update;
  SG._update = function (ctx) {
    const res = up0.call(this, ctx);
    try {
      const page = S.reader && S.reader.page;
      if (!page) return res;
      const h = page.head, IN = this.input, st = this.stats, sim = this.sim, T = this.tune, b = S.belt;
      if (!L.fg && b && b.fog) L.fg = b.fog.slices.filter((s) => s.def.fg);
      const fg = L.fg || [];
      const hw = IN[8], hh = IN[9], asp = T.fadeAspect, fv = T.fadeView;
      const half = asp > 0 ? Math.max(Math.min(hw, hh * asp), hh) : Math.max(hw, hh);
      const vf = 1 - Math.min(1, Math.max(0, (half - fv[0]) / (fv[1] - fv[0])));
      const a = L.a, o = (L.n % N) * F;
      a[o] = h[H.K]; a[o + 1] = performance.now(); a[o + 2] = h[H.CAM_ZOOM]; a[o + 3] = hw; a[o + 4] = hh;
      a[o + 5] = IN[1]; a[o + 6] = st.active ? 1 : 0; a[o + 7] = vf; a[o + 8] = this.layer.L.fade.value; a[o + 9] = this.layer.lower.visible ? 1 : 0;
      a[o + 10] = st.fade; a[o + 11] = this.dust && this.dust.mesh.visible ? 1 : 0; a[o + 12] = sim.stats.resets; a[o + 13] = sim.warmLeft;
      a[o + 14] = fg[0] ? fg[0].S.alpha.value : NaN; a[o + 15] = fg[0] && fg[0].mesh.visible ? 1 : 0;
      a[o + 16] = fg[1] ? fg[1].S.alpha.value : NaN; a[o + 17] = fg[1] && fg[1].mesh.visible ? 1 : 0;
      a[o + 18] = fg[0] ? fg[0].step : NaN; a[o + 19] = sim.image.valid ? 1 : 0;
      a[o + 20] = fg[0] && fg[0].def.alpha > 0 ? 1 - fg[0].S.alpha.value / fg[0].def.alpha : NaN;
      L.n++;
    } catch (e) { L.err = String(e); }
    return res;
  };
  return 'ok';
})()`;
// rampa geometryczna zoomu strony: z0 → z1 w D s, postój HOLD s, z1 → z0 w D s (co klatkę rAF: zoom, cel, baza)
const RAMPA_START = (z0, z1, D, HOLD) => `(() => {
  const c = window.camera, t0 = performance.now(), L = Math.log(${z1} / ${z0});
  c.minZoom = Math.min(c.minZoom, ${Math.min(z0, z1)}); c.maxZoom = Math.max(c.maxZoom, ${Math.max(z0, z1)}); c.manualZoom = true;
  const R = window.__rampaZoom = { on: true, n: 0, z: ${z0} };
  const tick = () => {
    if (!R.on) return;
    const t = (performance.now() - t0) / 1000;
    let f;
    if (t < ${D}) f = t / ${D}; else if (t < ${D + HOLD}) f = 1; else if (t < ${2 * D + HOLD}) f = 1 - (t - ${D + HOLD}) / ${D}; else { f = 0; R.on = false; }
    const z = ${z0} * Math.exp(L * f);
    c.zoom = c.targetZoom = c.zoomBase = z; R.n++; R.z = z;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return true;
})()`;
function rampaStat(rows) {
  const n = rows.length;
  if (n < 5) return { klatek: n };
  const vis = (r) => (r[RZ.LV] > 0.5 ? r[RZ.LF] : 0);   // obraz gazu: widoczność warstwy · fade
  const r4 = (x) => (Number.isFinite(x) ? +x.toFixed(4) : null);
  const kr = (r) => ({ K: r[RZ.K], zoom: +r[RZ.ZOOM].toFixed(5), gra: r[RZ.ACT], render: r[RZ.ON], viewFade: r4(r[RZ.VF]), obraz: r4(vis(r)), skok: r4(r[RZ.WF]), pyl: r[RZ.DV],
    resety: r[RZ.RES], mgla: [r4(r[RZ.FA0]), r4(r[RZ.FA1])], mglaWid: [r[RZ.FV0], r[RZ.FV1]], pokrycie: r4(r[RZ.COVER]) });
  const przel = [], resety = [], krokMgly = [];
  let maxDF = 0, iDF = -1, maxDA = 0, iDA = -1, maxDK = 0;
  for (let i = 1; i < n; i++) {
    const r = rows[i], p = rows[i - 1];
    if (r[RZ.ACT] !== p[RZ.ACT]) przel.push({ i, gaz: r[RZ.ACT] > 0.5 ? 'wł.' : 'wył.', zoom: +r[RZ.ZOOM].toFixed(5), polKadru: Math.round(spaceGasViewHalf(r[RZ.HW], r[RZ.HH])),
      obrazPrzed: r4(vis(p)), obrazPo: r4(vis(r)), viewFadePrzed: r4(p[RZ.VF]), viewFadePo: r4(r[RZ.VF]), mglaPrzed: [r4(p[RZ.FA0]), r4(p[RZ.FA1])], mglaPo: [r4(r[RZ.FA0]), r4(r[RZ.FA1])],
      okolica: rows.slice(Math.max(0, i - 2), Math.min(n, i + 4)).map(kr) });
    if (r[RZ.RES] > p[RZ.RES]) resety.push({ i, zoom: +r[RZ.ZOOM].toFixed(5), gra: r[RZ.ACT], viewFade: r4(r[RZ.VF]), obraz: r4(vis(r)), skok: r4(r[RZ.WF]), mgla: [r4(r[RZ.FA0]), r4(r[RZ.FA1])] });
    if (r[RZ.FST0] !== p[RZ.FST0] && Number.isFinite(r[RZ.FST0])) krokMgly.push({ i, zoom: +r[RZ.ZOOM].toFixed(5), krok: r[RZ.FST0], gaz: r[RZ.ACT] });
    const dF = Math.abs(vis(r) - vis(p));
    if (dF > maxDF) { maxDF = dF; iDF = i; }
    const dA = Math.max(Math.abs(r[RZ.FA0] - p[RZ.FA0]) || 0, Math.abs(r[RZ.FA1] - p[RZ.FA1]) || 0);
    if (dA > maxDA) { maxDA = dA; iDA = i; }
    maxDK = Math.max(maxDK, r[RZ.K] - p[RZ.K]);
  }
  // pierwsza klatka bez obrazu gazu w drodze w dół (widoczność warstwy gaśnie przy fade ≤ 0,004) i pierwsza z obrazem w drodze w górę
  let iMin = 0;
  for (let i = 1; i < n; i++) if (rows[i][RZ.ZOOM] < rows[iMin][RZ.ZOOM]) iMin = i;
  let iZgas = -1, iWraca = -1;
  for (let i = 1; i <= iMin; i++) if (vis(rows[i]) <= 0.004 && vis(rows[i - 1]) > 0.004) iZgas = i;
  for (let i = iMin + 1; i < n; i++) if (vis(rows[i]) > 0.004 && vis(rows[i - 1]) <= 0.004) { iWraca = i; break; }
  return {
    klatek: n, s: +((rows[n - 1][RZ.NOW] - rows[0][RZ.NOW]) / 1000).toFixed(2), zoomMin: +rows[iMin][RZ.ZOOM].toFixed(5), maksSkokStron: maxDK,
    przelaczeniaGazuWGrze: przel, resetyPola: resety,
    obrazZgasl: iZgas >= 0 ? kr(rows[iZgas]) : null, obrazWraca: iWraca >= 0 ? kr(rows[iWraca]) : null,
    maksSkokObrazuNaKlatke: { d: r4(maxDF), przy: iDF >= 0 ? kr(rows[iDF]) : null, przed: iDF > 0 ? kr(rows[iDF - 1]) : null },
    maksSkokAlfyMglyNaKlatke: { d: r4(maxDA), przy: iDA >= 0 ? kr(rows[iDA]) : null, przed: iDA > 0 ? kr(rows[iDA - 1]) : null },
    krokSiatkiPlatu: krokMgly.slice(0, 12)
  };
}
// --rampaSkala s (≠ 1): zoom poniżej limitu kadłuba (Atlas 0,035 — syncCameraZoomLimits co klatkę) jest tylko w kadrze
// przylotu warpa, więc próg zaniku obrazu (SpaceGas.tune.fadeView, worker) i próg wyłączenia gazu w grze
// (SpaceGasInputTune.maxViewHalf, strona) skalowane RAZEM o s na czas rampy — to samo pół kadru (spaceGasViewHalf) przy
// zoomie / s, cała droga zanik → wyłączenie → powrót w zakresie zoomu kamery (np. s 0,3: rampa 0,12 → 0,035)
async function rampaZoom() {
  const z0 = Number(args.rampaZoomOd || 0.035), z1 = Number(args.rampaZoomDo || 0.012), D = Number(args.rampaZoomS || 6), HOLD = Number(args.rampaZoomTrzymaj || 1.5);
  const SK = Number(args.rampaSkala || 1);
  await ev(LOT_STOP).catch(() => {});
  await up('w').catch(() => {});
  await ev(NA_MIEJSCE(z0));
  await sleep(4000);
  const inst = await wkEval(RAMPA_LOG_INSTALUJ).catch((e) => e.message);
  if (SK !== 1) {
    await wkKod(`const T = S.spaceGas.tune; T.__fv0 = T.fadeView; T.fadeView = [T.fadeView[0] * ${SK}, T.fadeView[1] * ${SK}]`);
    await stronaKod(`const T = window.SpaceGasInputTune; T.__mvh0 = T.maxViewHalf; T.maxViewHalf = T.maxViewHalf * ${SK}`);
    await sleep(500);
  }
  const tune = await wkEval('(() => { const T = globalThis.__ST.spaceGas.tune; return { fadeView: [...T.fadeView], fadeAspect: T.fadeAspect, fogReplace: T.fogReplace }; })()').catch(() => null);
  const mvh = await ev('(window.SpaceGasInputTune.maxViewHalf)').catch(() => SPACE_GAS_INPUT_TUNE.maxViewHalf * SK);
  // oczekiwane progi z kadru tego przebiegu: pół kadru = spaceGasViewHalf(W/2, H/2) / zoom
  const k = spaceGasViewHalf(W / 2, H / 2);
  const oczek = tune ? { skala: SK, zoomObrazPelny: +(k / tune.fadeView[0]).toFixed(5), zoomObrazZero: +(k / tune.fadeView[1]).toFixed(5),
    zoomGraWylacza: +(k / mvh).toFixed(5), maxViewHalf: mvh,
    dawnyWzorGry: { zoomGraWylacza: +(Math.max(W / 2, H / 2) / mvh).toFixed(5), zanikPrzyCieciu: +(1 - Math.min(1, Math.max(0, (k * mvh / Math.max(W / 2, H / 2) - tune.fadeView[0]) / (tune.fadeView[1] - tune.fadeView[0])))).toFixed(3) } } : null;
  console.log('rampa zoomu:', inst, 'tune', JSON.stringify(tune), 'oczekiwane', JSON.stringify(oczek));
  await obceTeraz('rampa zoomu: start');
  await wkEval(LOG_CZYTAJ('__rzLog', false)).catch(() => null);
  await ev(RAMPA_START(z0, z1, D, HOLD));
  await sleep((2 * D + HOLD + 1.5) * 1000);
  const log = await wkEval(LOG_CZYTAJ('__rzLog', true), 60000).catch((e) => ({ blad: e.message }));
  const st = log && log.wiersze ? rampaStat(log.wiersze) : { klatek: 0 };
  if (SK !== 1) {
    await wkKod('const T = S.spaceGas.tune; if (T.__fv0) { T.fadeView = T.__fv0; delete T.__fv0; }').catch(() => {});
    await stronaKod('const T = window.SpaceGasInputTune; if (T.__mvh0) { T.maxViewHalf = T.__mvh0; delete T.__mvh0; }').catch(() => {});
  }
  report.rampaZoom = { z0, z1, D, HOLD, skala: SK, tune, oczek, instalacja: inst, bladLogu: log && log.blad ? log.blad : undefined, ...st };
  console.log(`rampa zoomu ${z0} → ${z1} → ${z0}: klatek ${st.klatek}, ${st.s} s, zoom min ${st.zoomMin}, maks skok stron ${st.maksSkokStron}`);
  for (const p of st.przelaczeniaGazuWGrze || []) console.log(`   gaz w grze ${p.gaz} przy zoomie ${p.zoom} (pół kadru ${p.polKadru}): obraz ${p.obrazPrzed} → ${p.obrazPo}, viewFade ${p.viewFadePrzed} → ${p.viewFadePo}, mgła ${JSON.stringify(p.mglaPrzed)} → ${JSON.stringify(p.mglaPo)}`);
  for (const r of st.resetyPola || []) console.log(`   reset pola przy zoomie ${r.zoom}: gaz ${r.gra}, viewFade ${r.viewFade}, obraz ${r.obraz}, zanik skoku ${r.skok}, mgła ${JSON.stringify(r.mgla)}`);
  console.log(`   obraz zgasł: ${JSON.stringify(st.obrazZgasl)} | wraca: ${JSON.stringify(st.obrazWraca)}`);
  console.log(`   maks skok obrazu na klatkę ${st.maksSkokObrazuNaKlatke && st.maksSkokObrazuNaKlatke.d} (${JSON.stringify(st.maksSkokObrazuNaKlatke && st.maksSkokObrazuNaKlatke.przy)}) | maks skok alfy mgły ${st.maksSkokAlfyMglyNaKlatke && st.maksSkokAlfyMglyNaKlatke.d} (${JSON.stringify(st.maksSkokAlfyMglyNaKlatke && st.maksSkokAlfyMglyNaKlatke.przy)})`);
  await obceTeraz('rampa zoomu: koniec');
  writeJson(join(out, 'raport.json'), report);
}

// ── DRŻENIE ŚWIATEŁ STATKÓW I GAZU (--drzenie <katalog>, 2026-10-29 wieczór) ─────────────────────────────────────────
// Zgłoszenie (5120 × 1440 @ 240 Hz, worker, Ultra): (1) „snopy front i pomocnicze drżą”, (2) „gazy drżą przy zoom in /
// out”, (3) „przybliżona kamera OK, oddalona — gazy drżą”. Sondy w workerze: scripts/webgpu/drzenieSondy.mjs (dziennik
// klatka po klatce + zrzuty wycinków kanwy kolejnych stron do buforów GPU, analiza po serii). Części (--drzenieCzesci):
//  swiatla — okręt w polu, zoom bliski (--swiatlaZoom, domyślnie domyślny kadr Atlasa), stała prędkość wzdłuż +x (--swiatlaV
//    600,1400,3000 j/s, ciąg W) i obrót D przy 600 j/s (--swiatlaObrot 1): położenie świateł gracza z siatki Core3D.fx.grid
//    (reflektory dalekie, otoczenia, dookólne, grupy lamp pozycyjnych) w układzie kadłuba POZY RENDERU na każdej stronie
//    (--swiatlaS s dziennika po 3 s ustalenia), oś reflektora wobec kąta pozy, poza fizyczna − renderu, kosze alfy renderu,
//    skoki na stronach z krokiem fizyki i bez, siatka świateł (zgubione), przeskoki początku Core3D.fx a faza siatki kolumn
//    ośrodka; sekwencja PNG (--swiatlaPng klatek) wycinka przed dziobem (obrót — wokół kadłuba), cały obraz (bez ukrywania);
//  zoom — „sam gaz” (skały, pass tła, burza, pył kosmiczny i reflektory gracza wył.; ośrodek pasa, gaz i pył gazu zostają),
//    okręt trzymany: (a) na żywo ząbki kółka e^±0,2 co --zoomZabekMs ms od zoomu bliskiego do 0,035 i z powrotem oraz płynna
//    rampa geometryczna (--zoomRampaS s w każdą stronę) — dziennik drabin (stopnie map gazu x / y, kolumny ośrodka, krok
//    obwiedni: liczba, zoom, faza siatki tekseli na środku kadru); (b) PAUZA (gaz, pył i ośrodek stoją): pasma zoomu
//    (--zoomPasma — zoom startu; --zoomKroki kroków × 1 / --zoomKrok — tempo sprężyny po ząbku), w każdym para kontrolna
//    (ten sam zoom) i zrzut trzech wycinków (lewy, środek — okręt pominięty, prawy) po KAŻDYM kroku; różnica kolejnych
//    klatek po usunięciu zmiany skali (punkt świata → piksel) liczona strumieniowo — luminancja i największy kanał RGB,
//    pary ze zdarzeniem drabiny (mapa / kolumna / obwiednia) wobec par bez zdarzenia; warianty --zoomWarianty (pyl,
//    osrodek, mapy — podsystem wył.) w pasmach --zoomWariantyPasma; PNG pasm --zoomPng (klatki środka + mapy różnic
//    zdarzeń);
//  daleko — „sam gaz”, zoomy --dalekoZoomy (bliski, 0.1, 0.0667, 0.035), tryby --dalekoTryby: lot (stała prędkość
//    --dalekoV wzdłuż +x bez ciągu), lotW (to samo z ciągiem W — dysze pchają gaz), postoj (okręt trzymany — kamera stoi,
//    gaz płynie): --dalekoKlatki kolejnych stron, trzy wycinki (A — środek okna pola, B — prawa góra kadru, C — tylny
//    brzeg okna), pierwsza różnica (pary) i druga różnica w czasie (trójki) po kompensacji ruchu kamery, regiony: wnętrze
//    okna / pas brzegu / pole dalekie, prostokąt okrętu (kadłub, poświata dysz) pominięty; pył gazu w kadrze wg rozmiaru
//    w px; okno pola (przesunięcia / s, kroki obwiedni); warianty --dalekoWarianty (pyl, osrodek) z ciągiem przy
//    --dalekoWariantyZoomy; PNG (--dalekoPng klatek wycinka A + mapy różnic, wycinek C).
// Każda część: obce harnessy po części → `obce` i powtórka raz. --drzenieWk / --drzenieStrona: kod (worker: C, S; strona)
// przed seriami — A/B poprawek bez zmiany narzędzia. Wynik: <katalog>/drzenie.json, PNG; raport.json (report.drzenie).
// Poprawki drżenia gazu (2026-10-29 wieczór, reguła gaz-przestrzeni) — DAWNE zachowanie jako wariant w tym samym przebiegu:
//   --zoomWarianty / --zoomZywoWarianty (rampy na żywo) / --dalekoWarianty: dawne (wszystkie przełączniki poza rozmiarem
//   map), macierze (matrixSync), mapa (layerCubic — próbki na teksel domyślnie 1 jak dawniej), obwiednia (envBlend),
//   pylMin (dustMinPx), T4C1 / T2C1 / T4C0 / T2C0 / T1C0 (próbki × B-spline; baza = domyślne, T1C1 — kontrola); w --ab i --zrzutyAB:
//   D0–D5 (WARIANTY / ZAB_PAUZA); --zabPauza D2,D3,… — tylko te przełączniki pauzy, --zabLot 0 — bez przelotów ZAB_LOT.
//   Rozmiar map (przy budowie; domyślnie 768 × 432) — osobny przebieg z --query "…&gazMapa=proporcje" albo "…&gazMapa=szeroka".
//   Lustro CPU skoku na stopniu drabiny (bez GPU): scripts/gazZoomSonda.mjs.
// Weryfikacja poprawek (2026-10-29 wieczór, przebieg PO z tymi samymi sondami co baza): --swiatlaWarianty dawne,poza,os,
//   kotwica (wpis „os:obrot-v600+prosto-v600” — tylko te scenariusze; --swiatlaWariantyScen — podzbiór dla wpisów bez
//   listy) — scenariusze świateł z poprawkami świateł w dawnym stanie (DRZ_SW_*);
//   rampy na żywo raportują też krok siatki obwiedni (np. --zoomZywo 0.088:0.044,0.044:0.022 — rampy przez zoom kroku);
//   --zoomPngWarianty dawne — PNG pasm pauzy także dla wariantu; w --ab: DL (światła dawne), DW (gaz D0 + światła DL),
//   --abZoomDaleko / --abZoomLot — zoom serii A/B „daleko” i przelotu (np. 0.035).
const DRZ_DIR = args.drzenie && args.drzenie !== '0' ? resolve(repo, String(args.drzenie)) : null;
const DRZ_GAZ_SAM_WK = 'S.belt.layers.forEach((L) => L.setVisible(false)); S.belt.storm.setVisible(false); C.perfToggles.bgPass = false; C._passTogglesDirty = true; S.dustOn = false';
const DRZ_GAZ_SAM_WK_P = 'S.belt.layers.forEach((L) => L.setVisible(true)); S.belt.storm.setVisible(true); C.perfToggles.bgPass = true; C._passTogglesDirty = true; S.dustOn = true';
const drzLib = (name, arg, t = 180000) => wkEval(`globalThis.__drz.lib.${name}(${arg === undefined ? '' : JSON.stringify(arg)})`, t);
const drzLogCzytaj = (wiersze) => wkEval(LOG_CZYTAJ('__drz.log', wiersze), 120000);
const drzRect = (cx, cy, w, h, st) => ({ x: Math.max(0, Math.min(st.Wb - w, Math.round(cx - w / 2))), y: Math.max(0, Math.min(st.Hb - h, Math.round(cy - h / 2))), w, h });
const drzEkran = (st, wx, wy) => [st.Wb / 2 + (wx - st.cam[0]) * st.cam[2] * st.ps, st.Hb / 2 + (wy - st.cam[1]) * st.cam[2] * st.ps];
function drzPng(nazwa, b64) {
  if (!b64) return null;
  const f = join(DRZ_DIR, `${nazwa}.png`);
  writeFileSync(f, Buffer.from(b64, 'base64'));
  return f;
}
async function drzGazSam(on) {
  if (on) { await wkKod(DRZ_GAZ_SAM_WK); await stronaKod('window.ship.roadLightsOff = true'); }
  else { await wkKod(DRZ_GAZ_SAM_WK_P); await stronaKod('window.ship.roadLightsOff = false'); }
  await sleep(600);
}
// ząbki kółka jak obsługa `wheel` w index.html (targetZoom × e^(∓100 · wheelSpeed), manualZoom) — od z0 w dół do z1, postój,
// z powrotem do ≥ z0; window.__kolkoR.faza 'done' na końcu
const DRZ_KOLKO = (z0, z1, odstepMs, trzymajMs) => `(() => {
  const c = window.camera, f = Math.exp(-100 * (c.wheelSpeed || 0.002));
  const R = window.__kolkoR = { n: 0, faza: 'out', t: [] };
  c.manualZoom = true;
  const krok = () => {
    if (R.faza === 'out') {
      c.targetZoom = Math.max(c.minZoom, c.targetZoom * f); R.n++; R.t.push(performance.now());
      if (c.targetZoom <= ${z1} * 1.0001 || c.targetZoom <= c.minZoom * 1.0001) {
        clearInterval(R.iv); R.faza = 'hold';
        setTimeout(() => { R.faza = 'in'; R.iv = setInterval(krok, ${odstepMs}); }, ${trzymajMs});
      }
    } else if (R.faza === 'in') {
      c.targetZoom = Math.min(c.maxZoom, c.targetZoom / f); R.n++; R.t.push(performance.now());
      if (c.targetZoom >= ${z0} * 0.9999) { clearInterval(R.iv); R.faza = 'done'; }
    }
  };
  R.iv = setInterval(krok, ${odstepMs});
  return true;
})()`;
// okręt w miejscu „pole” z kursem 0 (+x świata gry), zoom z; ciąg i obrót puszczone; off = [dx, dy] — przesunięcie od
// miejsca „pole” [j.] (--dalekoPrzesun: część `daleko` w gęstym gazie, gdy w miejscu „pole” jest wyrwa / olbrzym)
async function drzStart(z, off = null) {
  await ev(LOT_STOP).catch(() => {});
  await up('w').catch(() => {});
  await up('d').catch(() => {});
  await ev(NA_MIEJSCE(z, off ? off[0] : 0, off ? off[1] : 0));
  await ev('(() => { window.__hold.heading = 0; return true; })()');
  await sleep(1200);
}
// część z jedną powtórką przy obcym obciążeniu (harnessy innych sesji po części)
async function drzCzesc(nazwa, fn) {
  const o0 = await obceProcesy().catch(() => []);
  let wynik = await fn(nazwa);
  const o1 = await obceProcesy().catch(() => []);
  const obce = [...o0, ...o1];
  if (!obce.length) return wynik;
  console.log(`drżenie: część ${nazwa} przy obcym obciążeniu (${obce.length}) — powtórka`);
  report.obceWTrakcie.push({ gdzie: `drżenie ${nazwa}`, s: Math.round((Date.now() - tStart) / 1000), obce: obce.slice(0, 5) });
  const w2 = await fn(`${nazwa}-powt`);
  const o2 = await obceProcesy().catch(() => []);
  return { obce: true, pierwsza: wynik, powtorka: w2, obcePrzyPowtorce: o2.length };
}

async function drzSwiatla(tag) {
  const z = Number(args.swiatlaZoom || ZB);
  const Vs = listaArg(args.swiatlaV, ['600', '1400', '3000']).map(Number).filter((v) => v > 0);
  const S_LOG = Number(args.swiatlaS || 5), NPNG = Number(args.swiatlaPng || 16);
  const scen0 = [...Vs.map((v) => ({ nazwa: `prosto-v${v}`, v, obrot: false })),
    ...(String(args.swiatlaObrot ?? '1') === '1' ? [{ nazwa: 'obrot-v600', v: 600, obrot: true }] : [])];
  // --swiatlaWarianty dawne,poza,os,kotwica (weryfikacja poprawek 2026-10-29 wieczór): po scenariuszach nowego kodu te
  // same scenariusze (--swiatlaWariantyScen — podzbiór nazw, domyślnie wszystkie) z poprawkami świateł w dawnym stanie —
  // A/B w jednym przebiegu; nazwa scenariusza z przyrostkiem wariantu (dziennik, PNG)
  const SWAR = { dawne: { wk: DRZ_SW_DAWNE, wkP: DRZ_SW_NOWE },
    poza: { wk: 'S.belt.lightsRenderPose = false', wkP: 'S.belt.lightsRenderPose = true' },
    os: { wk: 'S.belt.lightDirTune.exact = false', wkP: 'S.belt.lightDirTune.exact = true' },
    kotwica: { wk: 'S.belt.volume.tune.worldAnchor = false; S.belt.fieldMap.tune.worldAnchor = false', wkP: 'S.belt.volume.tune.worldAnchor = true; S.belt.fieldMap.tune.worldAnchor = true' } };
  // wpis wariantu: nazwa albo nazwa:scenariusz+scenariusz (np. os:obrot-v600 — tylko ten scenariusz)
  const swWar = listaArg(args.swiatlaWarianty, []).map((s) => s.split(':')).filter((p) => SWAR[p[0]]);
  const swScen = listaArg(args.swiatlaWariantyScen, scen0.map((s) => s.nazwa));
  const scen = [...scen0.map((s) => ({ ...s, wariant: null })),
    ...swWar.flatMap(([w, lista]) => scen0.filter((s) => (lista ? lista.split('+') : swScen).includes(s.nazwa)).map((s) => ({ ...s, nazwa: `${s.nazwa}-${w}`, wariant: w })))];
  const out = [];
  let wlaczony = null;
  try { for (const sc of scen) {
    if (sc.wariant !== wlaczony) {
      if (wlaczony) await wkKod(SWAR[wlaczony].wkP);
      if (sc.wariant) await wkKod(SWAR[sc.wariant].wk);
      wlaczony = sc.wariant;
      await sleep(600);
    }
    await drzStart(z);
    await ev(LOT_STALY(sc.v, 0, 0, z, sc.obrot ? 1 : 0));
    await down('w');
    if (sc.obrot) await down('d');
    await sleep(3000);
    await drzLogCzytaj(false);
    await sleep(S_LOG * 1000);
    const log = await drzLogCzytaj(true);
    const stat = log && log.wiersze ? swiatlaStat(log.wiersze, DRZ_LOG, { scenariusz: sc.nazwa, vZadana: sc.v, obrot: sc.obrot, wariant: sc.wariant }) : { blad: 'brak dziennika' };
    if (log && log.wiersze) {
      stat.kolumnyOsrodka = kolumnyStat(log.wiersze, DRZ_LOG);
      // surowe wiersze dziennika (układ DRZ_LOG) do analizy poza narzędziem
      stat.plikWierszy = join(DRZ_DIR, `${tag}-${sc.nazwa}-wiersze.json`);
      writeJson(stat.plikWierszy, { uklad: DRZ_LOG, wiersze: log.wiersze });
    }
    stat.bladDziennika = log && log.blad ? log.blad : undefined;
    // sekwencja PNG kolejnych stron: przed dziobem (prosto) albo wokół kadłuba (obrót); --swiatlaKadlub 1 (domyślnie,
    // 2026-10-30 — dowód z obrazu): przy locie prosto drugi wycinek wokół kadłuba (plamy reflektorów otoczenia na własnym
    // kadłubie, początek snopów), przy obrocie większy wycinek (kadłub + bliskie pole snopów); meta stron (kamera, poza
    // renderu i fizyczna) w raporcie — analiza w układzie kadłuba poza narzędziem
    try {
      const st = await drzLib('state');
      if (st.pose) {
        const L2 = ATLAS_LEN / 2, KAD = String(args.swiatlaKadlub ?? '1') === '1';
        const [sx, sy] = drzEkran(st, st.pose[0], st.pose[1]);
        const rects = sc.obrot
          ? [KAD ? drzRect(sx, sy, 1792, 896, st) : drzRect(sx, sy, 1280, 640, st)]
          : [(() => { const [bx, by] = drzEkran(st, st.pose[0] + Math.cos(st.pose[2]) * L2, st.pose[1] + Math.sin(st.pose[2]) * L2); return drzRect(bx + 384, by, 1024, 512, st); })(),
            ...(KAD ? [drzRect(sx, sy, 1536, 640, st)] : [])];
        const arm = await drzLib('arm', { rects, max: NPNG, reset: true, timeoutMs: 6000 });
        const rd = await drzLib('read', { rgb: true });
        stat.png = { rect: rects[0], rects, klatek: rd.klatek, uzbrojenie: arm, kPierwsza: rd.meta[0]?.k, alfy: rd.meta.map((m) => +(m.alpha ?? NaN).toFixed(3)),
          krokiFizyki: rd.meta.map((m, i) => (i && m.sim !== rd.meta[i - 1].sim ? 1 : 0)), pliki: [], plikiKadlub: [],
          meta: rd.meta.map((m) => ({ k: m.k, alpha: m.alpha, sim: m.sim, cam: m.cam, pose: m.pose, phys: m.phys, ps: m.ps, Wb: m.Wb, Hb: m.Hb })) };
        for (let i = 0; i < rd.klatek; i++) {
          stat.png.pliki.push(drzPng(`${tag}-${sc.nazwa}-${String(i).padStart(2, '0')}`, await drzLib('png', { i, ri: 0 })));
          if (rects.length > 1) stat.png.plikiKadlub.push(drzPng(`${tag}-${sc.nazwa}-kadlub-${String(i).padStart(2, '0')}`, await drzLib('png', { i, ri: 1 })));
        }
        await drzLib('free');
      }
    } catch (e) { stat.pngBlad = e.message; }
    await up('d').catch(() => {});
    await up('w').catch(() => {});
    out.push(stat);
    const f = (o) => (o ? `${o.rozp} (|Δ| śr ${o.dSr}, maks ${o.dMaks})` : '-');
    const d0 = stat.swiatla?.daleki0, fl0 = stat.swiatla?.otoczenia0;
    console.log(`drżenie / światła ${sc.nazwa}: stron ${stat.stron}, v ${stat.predkoscJs} j/s, ω ${stat.obrotRadS} rad/s, ΔK ${JSON.stringify(stat.deltaK)}, liczby ${JSON.stringify(stat.liczbySwiatel)}`
      + ` | poza fiz − render wzdłuż [px] ${f(stat.fizykaMinusRender?.wzdluzPx)} | daleki0 wzdłuż [px] ${f(d0?.wzdluzPx)}, w poprzek ${f(d0?.wpoprzekPx)}, oś−kadłub [°] ${f(d0?.osWzglKadluba)}`
      + ` | otoczenia0 wzdłuż [px] ${f(fl0?.wzdluzPx)} | korelacja z fiz−render ${stat.korelacjaDaleki0ZFizMinusRender} | siatka: zgubione maks ${stat.siatka?.zgubioneMaks}, najwięcej w komórce ${stat.siatka?.najwiecejWKomorce?.maks}`);
    if (sc.obrot && d0?.osKroki) console.log(`   oś reflektora przy obrocie: ${JSON.stringify(d0.osKroki)}`);
    if (stat.kolumnyOsrodka?.przeskokiPoczatku) console.log(`   przeskoki początku Core3D.fx: ${JSON.stringify(stat.kolumnyOsrodka.lista)}`);
  } } finally { if (wlaczony) { await wkKod(SWAR[wlaczony].wkP).catch(() => {}); await sleep(600); } }
  await ev(LOT_STOP).catch(() => {});
  return out;
}

async function drzZoom(tag) {
  const out = {};
  const ZWAR = { pyl: { opis: 'pył gazu wył.', wk: 'S.spaceGas.tune.dust = false', wkP: 'S.spaceGas.tune.dust = true' },
    osrodek: { opis: 'ośrodek objętościowy pasa wył.', wk: 'S.belt.volume.setVisible(false)', wkP: 'S.belt.volume.setVisible(true)' },
    mapy: { opis: 'warstwy map gazu niewidoczne (pył i ośrodek zostają)', wk: 'S.spaceGas.layer.setVisible = function () { this.lower.visible = this.upper.visible = false; }', wkP: 'delete S.spaceGas.layer.setVisible' },
    // poprawki drżenia 2026-10-29 wieczór: dawne zachowanie (baza = nowe)
    dawne: { opis: 'gaz: wszystkie poprawki drżenia wył.', wk: DRZ_GAZ_DAWNE, wkP: DRZ_GAZ_NOWE },
    macierze: { opis: 'gaz: macierze warstw i pyłu z poprzedniej klatki', wk: 'S.spaceGas.tune.matrixSync = false', wkP: 'S.spaceGas.tune.matrixSync = true' },
    mapa: { opis: 'gaz: odczyt dwuliniowy mapy (jedna próbka na teksel — jak domyślnie)', wk: 'S.spaceGas.tune.mapTaps = 1; S.spaceGas.tune.layerCubic = false', wkP: 'S.spaceGas.tune.mapTaps = 1; S.spaceGas.tune.layerCubic = true' },
    obwiednia: { opis: 'gaz: krok siatki obwiedni bez przenikania', wk: 'S.spaceGas.tune.envBlend = 0', wkP: 'S.spaceGas.tune.envBlend = 0.35' },
    // próbki mapy × B-spline (DRZ_TC — wybór domyślnych 2026-10-30)
    ...Object.fromEntries(Object.entries(DRZ_TC_WAR).map(([n, v]) => [n, { opis: v.opis, wk: v.wk, wkP: v.wkPrzywroc }])) };
  await drzStart(ZB);
  await drzGazSam(true);
  await sleep(2500);
  // (a) na żywo: ząbki kółka i płynna rampa (dziennik drabin); --zoomDrabiny 0 — bez nich
  const ZAB_MS = Number(args.zoomZabekMs || 250), RS = Number(args.zoomRampaS || 4);
  if (String(args.zoomDrabiny ?? '1') === '1') {
  await drzLogCzytaj(false);
  await ev(DRZ_KOLKO(ZB, 0.035, ZAB_MS, 1000));
  for (let i = 0; i < 60; i++) { await sleep(500); if ((await ev('(window.__kolkoR && window.__kolkoR.faza)')) === 'done') break; }
  await sleep(1200);
  const kl = await drzLogCzytaj(true);
  const zabki = await ev('(window.__kolkoR ? window.__kolkoR.n : null)');
  out.kolko = kl && kl.wiersze ? { zabkow: zabki, odstepMs: ZAB_MS, ...drabinaStat(kl.wiersze, DRZ_LOG) } : { blad: 'brak dziennika' };
  if (out.kolko.zmianyMap !== undefined) out.kolko.zmianyMapNaZabek = +(out.kolko.zmianyMap / Math.max(1, zabki)).toFixed(2);
  await setZoom(ZB);
  await sleep(1500);
  await drzLogCzytaj(false);
  await ev(RAMPA_START(ZB, 0.035, RS, 1));
  await sleep((2 * RS + 1 + 1.2) * 1000);
  const rl = await drzLogCzytaj(true);
  out.rampa = rl && rl.wiersze ? { s: RS, ...drabinaStat(rl.wiersze, DRZ_LOG) } : { blad: 'brak dziennika' };
  console.log(`drżenie / zoom na żywo: ząbki ${zabki} — mapy ${out.kolko.zmianyMap} (${out.kolko.zmianyMapNaZabek}/ząbek), kolumny ${out.kolko.zmianyKolumn}, obwiednia ${out.kolko.zmianyObwiedni}, faza środka ${JSON.stringify(out.kolko.fazaSrodkaPrzyStopniuMap)}`
    + ` | rampa ${RS} s: mapy ${out.rampa.zmianyMap}, kolumny ${out.rampa.zmianyKolumn}, obwiednia ${out.rampa.zmianyObwiedni} (zoom ${JSON.stringify(out.rampa.obwiednia?.map((e) => e.zoom))})`);
  }
  // (c) na żywo (bez pauzy) — kolejne strony w czasie szybkiej rampy zoomu (--zoomZywo z0:z1 w --zoomZywoS s, tempo
  // ~sprężyny po ząbku): pary kolejnych klatek po usunięciu skali (krok 1) i z pominięciem klatki (krok 2) — czy klatka tuż
  // po stopniu drabiny map odstaje od obu sąsiadów (błysk jednej klatki) także w grze, nie tylko w pauzie
  out.zywo = [];
  const ZYWO = listaArg(args.zoomZywo, ['0.12:0.06', '0.06:0.035']).map((s) => s.split(':').map(Number)).filter((p) => p[0] > 0 && p[1] > 0);
  const ZYS = Number(args.zoomZywoS || 1.5), NZ = Number(args.zoomZywoKlatki || 48);
  const maskaZ = { przod: 0.7 * ATLAS_LEN, tyl: 0.8 * ATLAS_LEN, pol: 0.5 * ATLAS_LEN };
  // --zoomZywoWarianty dawne,macierze,…: te same rampy na żywo z podsystemem w dawnym stanie (ZWAR) — A/B w jednym przebiegu
  const ZYW_WAR = listaArg(args.zoomZywoWarianty, []).filter((n) => ZWAR[n]);
  for (const zywoWar of [null, ...ZYW_WAR]) {
  if (zywoWar) { await wkKod(ZWAR[zywoWar].wk); await sleep(600); }
  for (const [z0, z1] of ZYWO) {
    try {
      await drzLib('free');
      await setZoom(z0);
      await sleep(1500);
      const st = await drzLib('state');
      const rects = [0.25, 0.5, 0.75].map((fx) => drzRect(st.Wb * fx, st.Hb * 0.5, 1024, 512, st));
      await ev(RAMPA_START(z0, z1, ZYS, 0.5));
      await sleep(120);
      const arm = await drzLib('arm', { rects, max: NZ, reset: true, timeoutMs: 5000 });
      const rd = await drzLib('read', {});
      const M = rd.meta;
      const zd = (a, b) => {
        const r = [];
        if (a.lvl && b.lvl && (a.lvl[0] !== b.lvl[0] || a.lvl[1] !== b.lvl[1])) r.push('mapa');
        if (a.vcell !== b.vcell) r.push('kolumna');
        if (a.env !== b.env) r.push('obwiednia');
        if (a.shifts !== b.shifts) r.push('okno');
        return r;
      };
      const wyc = [];
      for (let ri = 0; ri < rects.length; ri++) {
        const a1 = await drzLib('diff', { ri, pary: true, trojki: false, brzeg: 24, okno: false, statek: ri === 1 ? maskaZ : null });
        const a2 = await drzLib('diff', { ri, pary: true, trojki: false, brzeg: 24, okno: false, statek: ri === 1 ? maskaZ : null, krok: 2 });
        const p1 = new Map((a1.pary || []).map((p) => [p.t, p.luma.wszystko]));
        const p2 = new Map((a2.pary || []).map((p) => [p.t, p.luma.wszystko]));
        const kroki = [];
        for (let t = 0; t + 1 < M.length; t++) {
          const e = zd(M[t], M[t + 1]);
          // stopień map gazu albo krok siatki obwiedni (weryfikacja 2026-10-29: przenikanie obwiedni widać tylko na żywo —
          // rampy przez zoom kroku, np. --zoomZywo 0.088:0.044,0.044:0.022)
          if (!e.includes('mapa') && !e.includes('obwiednia')) continue;
          const f = (s) => (s ? [s.proc4, s.proc8, s.maks, s.rms] : null);
          // para przez stopień (t → t+1), para po nim (t+1 → t+2), z pominięciem klatki po stopniu (t → t+2) — [>4 %, >8 %, maks, rms]
          kroki.push({ t, zoom: +M[t].cam[2].toFixed(5), zdarzenia: e, przezStopien: f(p1.get(t)), poStopniu: f(p1.get(t + 1)), zPominieciem: f(p2.get(t)), przedStopniem: f(p1.get(t - 1)) });
        }
        const bez = (a1.pary || []).filter((p) => p.luma.wszystko && !zd(M[p.t], M[p.t + 1]).length && !(p.t > 0 && zd(M[p.t - 1], M[p.t]).includes('mapa')));
        wyc.push({ wycinek: ['lewy', 'srodek', 'prawy'][ri], kroki, bezZdarzen: podsumujRoznice(bez, 'wszystko', 'luma') });
      }
      let dk = 0;
      for (let i = 1; i < M.length; i++) if (M[i].k - M[i - 1].k !== 1) dk++;
      const r = { z0, z1, s: ZYS, wariant: zywoWar, klatek: rd.klatek, przerwyK: dk, zoomZakres: M.length ? [+M[0].cam[2].toFixed(5), +M[M.length - 1].cam[2].toFixed(5)] : null, uzbrojenie: arm, wycinki: wyc };
      out.zywo.push(r);
      console.log(`drżenie / zoom na żywo${zywoWar ? ' [' + zywoWar + ']' : ''} ${z0} → ${z1} (${ZYS} s): klatek ${r.klatek} (przerwy K ${dk}), zoom ${JSON.stringify(r.zoomZakres)}`);
      for (const w of wyc) console.log(`   ${w.wycinek.padEnd(6)} bez zdarzeń >4 med ${w.bezZdarzen?.proc4?.med}% | stopnie map / obwiedni: ${w.kroki.map((k) => `${k.zdarzenia.join('+')}@${k.zoom} przez ${JSON.stringify(k.przezStopien)} po ${JSON.stringify(k.poStopniu)} z pominięciem ${JSON.stringify(k.zPominieciem)}`).join(' ; ')}`);
    } catch (e) { out.zywo.push({ z0, z1, wariant: zywoWar, blad: e.message }); console.log('drżenie / zoom na żywo — błąd', e.message); }
    await drzLib('free').catch(() => {});
  }
  if (zywoWar) { await wkKod(ZWAR[zywoWar].wkP); await sleep(600); }
  }
  await setZoom(ZB);
  await sleep(800);
  // (b) pauza: pasma zoomu, zrzut po każdym kroku (trzy wycinki: lewy, środek — okręt pominięty, prawy), różnice par po
  // usunięciu zmiany skali liczone od razu (strumieniowo — w workerze zostają dwie ostatnie klatki); --zoomWarianty
  // pyl,osrodek,mapy — te same pasma (--zoomWariantyPasma) z podsystemem wył. (który składnik daje skok na stopniu)
  const PASMA = listaArg(args.zoomPasma, ['0.345', '0.205', '0.105', '0.082', '0.0525', '0.0398']).map(Number).filter((z) => z > 0);
  const KROKI = Number(args.zoomKroki || 28), KROK = Number(args.zoomKrok || 1.0037);
  const ZPNG = listaArg(args.zoomPng, ['0.105', '0.0398']).map(Number);
  // wpis wariantu: nazwa albo nazwa:pasmo+pasmo (np. T4C1:0.0525+0.0372 — tylko te pasma; bez listy — --zoomWariantyPasma)
  const warianty = listaArg(args.zoomWarianty, ['pyl', 'osrodek', 'mapy']).map((s) => s.split(':')).filter((p) => ZWAR[p[0]]);
  const WPASMA = listaArg(args.zoomWariantyPasma, ['0.205', '0.105']).map(Number);
  const statekMaska = { przod: 0.7 * ATLAS_LEN, tyl: 0.8 * ATLAS_LEN, pol: 0.5 * ATLAS_LEN };
  const WYC = ['lewy', 'srodek', 'prawy'];
  const zdarzeniaPary = (a, b) => {
    const zd = [];
    if (a.lvl && b.lvl && (a.lvl[0] !== b.lvl[0] || a.lvl[1] !== b.lvl[1])) zd.push('mapa');
    if (a.vcell !== b.vcell) zd.push('kolumna');
    if (a.env !== b.env) zd.push('obwiednia');
    if (a.shifts !== b.shifts) zd.push('okno');
    return zd;
  };
  // inne zmiany pary (nie liczą się jako zdarzenie drabiny — „bez zdarzeń” jak dotąd): nowa wersja siatki obwiedni bez
  // zmiany kroku (przesunięcie / doliczenie wierszy), przesunięcie siatki kolumn ośrodka o całe kolumny, róg mapy
  const inneZmiany = (a, b) => {
    const r = [];
    if (a.env === b.env && a.envVer !== b.envVer) r.push('wersjaObwiedni');
    if (a.vcell === b.vcell && a.vorg && b.vorg && (a.vorg[0] !== b.vorg[0] || a.vorg[1] !== b.vorg[1])) r.push('siatkaKolumn');
    if (a.lvl && b.lvl && a.lvl[0] === b.lvl[0] && a.lvl[1] === b.lvl[1] && a.mapMin && b.mapMin && (a.mapMin[0] !== b.mapMin[0] || a.mapMin[1] !== b.mapMin[1])) r.push('rogMapy');
    return r;
  };
  async function pasmo(z0, wariant) {
    await drzLib('free');
    await setZoom(z0);
    await sleep(900);
    const st = await drzLib('state');
    const rects = [0.25, 0.5, 0.75].map((fx) => drzRect(st.Wb * fx, st.Hb * 0.5, 1024, 512, st));
    const zs = [z0, z0];
    for (let i = 1; i <= KROKI; i++) { const z = z0 / KROK ** i; if (z < 0.035) break; zs.push(z); }
    // PNG pasm: nowy kod, a z --zoomPngWarianty dawne,… także te warianty (sekwencje przed / po w jednym przebiegu)
    const png = (!wariant || listaArg(args.zoomPngWarianty, []).includes(wariant)) && ZPNG.some((z) => Math.abs(z - z0) < 1e-9);
    const tag2 = `${tag}-pasmo-${z0}${wariant ? '-' + wariant : ''}`;
    const pary = WYC.map(() => []);
    const pliki = [];
    let blad = null, M = [];
    for (let i = 0; i < zs.length; i++) {
      await setZoom(zs[i]);
      const r = await drzLib('arm', { rects, max: 1, waitZoom: zs[i], reset: i === 0, timeoutMs: 3000 });
      if (r.limit || r.blad) { blad = `krok ${i}: ${r.blad || 'limit czasu'}`; break; }
      const rd = await drzLib('read', { rgb: true });
      M = rd.meta;
      if (png) pliki.push(drzPng(`${tag2}-srodek-${String(i).padStart(2, '0')}`, await drzLib('png', { i, ri: 1 })));
      if (i >= 1) {
        const zd = zdarzeniaPary(M[i - 1], M[i]);
        for (let ri = 0; ri < rects.length; ri++) {
          const an = await drzLib('diff', { ri, od: i - 1, do: i, pary: true, trojki: false, maxKanal: true, brzeg: 16, okno: false, statek: ri === 1 ? statekMaska : null });
          const p = an.pary && an.pary[0];
          // wycinek całkiem pod okrętem (środek przy zoomie bliskim) — bez pikseli do porównania
          if (!p || !p.luma || !p.luma.wszystko) continue;
          pary[ri].push({ t: i - 1, zoom: +M[i - 1].cam[2].toFixed(5), skala: p.skala, zdarzenia: zd, inne: inneZmiany(M[i - 1], M[i]),
            fine: [M[i - 1].fine, M[i].fine], lod: [M[i - 1].lod, M[i].lod], luma: p.luma.wszystko, kanal: p.kanal ? p.kanal.wszystko : null });
          if (png && zd.length) pliki.push(drzPng(`${tag2}-${WYC[ri]}-roznica-${String(i - 1).padStart(2, '0')}-${zd.join('+')}`, await drzLib('png', { i: i - 1, ri, rodzaj: 'roznica' })));
        }
      }
      await drzLib('trim', 2);
    }
    const sumuj = (lista, pole) => podsumujRoznice(lista.map((p) => ({ [pole]: { wszystko: p[pole] } })), 'wszystko', pole);
    const wyc = WYC.map((n, ri) => {
      const L = pary[ri], bez = L.filter((p) => p.t > 0 && !p.zdarzenia.length), ze = L.filter((p) => p.zdarzenia.length);
      // wszystkie pary w skrócie: [t, zoom, zdarzenia+inne, kanał > 4 %, > 8 %, maks, luma rms, ośrodek fine (po), LOD gazu (po)]
      const lista = L.map((p) => [p.t, p.zoom, [...p.zdarzenia, ...p.inne.map((x) => '~' + x)].join('+'), p.kanal?.proc4 ?? null, p.kanal?.proc8 ?? null,
        p.kanal?.maks ?? null, p.luma?.rms ?? null, p.fine[1] ?? null, p.lod[1] ?? null]);
      return { wycinek: n, rect: rects[ri], kontrola: L[0] || null, bezZdarzen: { luma: sumuj(bez, 'luma'), kanal: sumuj(bez, 'kanal') }, zdarzenia: ze, pary: lista };
    });
    const M0 = M[0];
    const res = { zoomStart: z0, wariant: wariant || null, opis: wariant ? ZWAR[wariant].opis : null, zoomKoniec: +zs[zs.length - 1].toFixed(5), krokow: zs.length - 1, blad,
      tekselPx: M0 && M0.texel ? [+(M0.texel[0] * z0 * M0.ps).toFixed(2), +(M0.texel[1] * z0 * M0.ps).toFixed(2)] : null,
      kolumnaPx: M0 ? +(M0.vcell * z0 * M0.ps).toFixed(2) : null, krokObwiedniJ: M0 ? M0.env : null, wycinki: wyc, png: pliki.length ? pliki : undefined };
    console.log(`drżenie / pasmo ${z0}${wariant ? ' [' + wariant + ']' : ''} → ${res.zoomKoniec} (${res.krokow} kroków, teksel ${JSON.stringify(res.tekselPx)} px bufora, kolumna ${res.kolumnaPx} px)${blad ? ' BŁĄD ' + blad : ''}`);
    for (const w of wyc) {
      const b = w.bezZdarzen;
      console.log(`   ${w.wycinek.padEnd(6)} kontrola >4 ${w.kontrola?.kanal?.proc4}% | bez zdarzeń kanał >4 med ${b.kanal?.proc4?.med}% maks ${b.kanal?.proc4?.maks}% (luma rms med ${b.luma?.rms?.med})`
        + ` | ${w.zdarzenia.map((p) => `${p.zdarzenia.join('+')}@${p.zoom}: kanał >4 ${p.kanal?.proc4}% >8 ${p.kanal?.proc8}% maks ${p.kanal?.maks} (luma rms ${p.luma?.rms})`).join(' ; ')}`);
    }
    return res;
  }
  await setZoom(ZB);
  await sleep(1000);
  await pauza(true);
  await sleep(1500);
  out.pasma = [];
  out.pasmaWarianty = [];
  try {
    for (const z0 of PASMA) out.pasma.push(await pasmo(z0, null));
    for (const [n, lista] of warianty) {
      const v = ZWAR[n];
      const pasmaW = lista ? lista.split('+').map(Number).filter((z) => z > 0) : WPASMA;
      await wkKod(v.wk);
      await sleep(600);
      try { for (const z0 of pasmaW) out.pasmaWarianty.push(await pasmo(z0, n)); } finally { await wkKod(v.wkP); await sleep(600); }
    }
  } finally {
    await drzLib('free').catch(() => {});
    await pauza(false);
  }
  await setZoom(ZB);
  await drzGazSam(false);
  return out;
}

async function drzDaleko(tag) {
  const zoomy = listaArg(args.dalekoZoomy, [String(ZB), '0.1', '0.0667', '0.035']).map(Number).filter((z) => z > 0);
  const tryby = listaArg(args.dalekoTryby, ['lot', 'lotW', 'postoj']);
  const V = Number(args.dalekoV || 600), NK = Number(args.dalekoKlatki || 40), NPNG = Number(args.dalekoPng || 6), USTAL = Number(args.dalekoUstal || 4);
  // warianty (podsystem wył. na czas przelotu z ciągiem) przy zoomach --dalekoWariantyZoomy — który składnik drga
  const DWAR = { pyl: { opis: 'pył gazu wył.', wk: 'S.spaceGas.tune.dust = false', wkP: 'S.spaceGas.tune.dust = true' },
    osrodek: { opis: 'ośrodek objętościowy pasa wył.', wk: 'S.belt.volume.setVisible(false)', wkP: 'S.belt.volume.setVisible(true)' },
    // poprawki drżenia 2026-10-29 wieczór: dawne zachowanie (baza = nowe)
    dawne: { opis: 'gaz: wszystkie poprawki drżenia wył.', wk: DRZ_GAZ_DAWNE, wkP: DRZ_GAZ_NOWE },
    pylMin: { opis: 'pył gazu: bez najmniejszego boku w px', wk: 'S.spaceGas.tune.dustMinPx = 0', wkP: 'S.spaceGas.tune.dustMinPx = 2.5' },
    macierze: { opis: 'gaz: macierze warstw i pyłu z poprzedniej klatki', wk: 'S.spaceGas.tune.matrixSync = false', wkP: 'S.spaceGas.tune.matrixSync = true' },
    mapa: { opis: 'gaz: odczyt dwuliniowy mapy (jedna próbka na teksel — jak domyślnie)', wk: 'S.spaceGas.tune.mapTaps = 1; S.spaceGas.tune.layerCubic = false', wkP: 'S.spaceGas.tune.mapTaps = 1; S.spaceGas.tune.layerCubic = true' },
    // próbki mapy × B-spline (DRZ_TC — wybór domyślnych 2026-10-30)
    ...Object.fromEntries(Object.entries(DRZ_TC_WAR).map(([n, v]) => [n, { opis: v.opis, wk: v.wk, wkP: v.wkPrzywroc }])) };
  // wpis wariantu: nazwa albo nazwa:zoom+zoom (np. T4C1:0.0667+0.035 — tylko te zoomy; bez listy — --dalekoWariantyZoomy)
  const warianty = listaArg(args.dalekoWarianty, ['pyl']).map((s) => s.split(':')).filter((p) => DWAR[p[0]]);
  const WZ = listaArg(args.dalekoWariantyZoomy, ['0.1', '0.0667']).map(Number);
  const WTRYB = String(args.dalekoWariantyTryb || 'lotW');
  const out = [];
  const OFF = args.dalekoPrzesun ? String(args.dalekoPrzesun).split(',').map(Number) : null;
  async function scenariusz(z, tryb, wariant) {
    await drzStart(z, OFF);
    if (OFF) await sleep(Number(args.dalekoPrzesunUstal || 2) * 1000);   // pole gazu od nowa po skoku okna
    if (tryb !== 'postoj') { await ev(LOT_STALY(V, 0, 0, z)); if (tryb === 'lotW') await down('w'); }
    await sleep(USTAL * 1000);
    await drzLogCzytaj(false);
    const etyk = wariant ? `${tryb}-${wariant}` : tryb;
    const row = { zoom: z, tryb, wariant: wariant || null, opis: wariant ? DWAR[wariant].opis : null, v: tryb === 'postoj' ? 0 : V };
    try {
      await drzLib('free');
      const st = await drzLib('state');
      // A — środek okna pola, B — prawa góra kadru (przed okrętem: przy oddaleniu pole dalekie), C — tylny brzeg okna
      // (lot wzdłuż +x: lewy bok okna, na wysokości środka okna) — wnętrze, pas brzegu i pole dalekie
      const wc = st.win ? drzEkran(st, (st.win[0] + st.win[2]) / 2, (st.win[1] + st.win[3]) / 2) : [st.Wb / 2, st.Hb / 2];
      const we = st.win ? drzEkran(st, st.win[0], (st.win[1] + st.win[3]) / 2) : [st.Wb * 0.2, st.Hb / 2];
      const rects = [drzRect(wc[0], wc[1], 1024, 512, st), drzRect(st.Wb * 0.8, st.Hb * 0.22, 1024, 512, st), drzRect(we[0], we[1], 1024, 512, st)];
      const arm = await drzLib('arm', { rects, max: NK, reset: true, timeoutMs: 6000 });
      const rd = await drzLib('read', { rgbKlatki: [...Array(NPNG).keys()] });
      const M = rd.meta;
      let dk = 0, kroki = 0;
      for (let i = 1; i < M.length; i++) { if (M[i].k - M[i - 1].k !== 1) dk++; if (M[i].sim !== M[i - 1].sim) kroki++; }
      // okręt pominięty: kadłub (± pół długości) z poświatą dysz MAIN za rufą (ciąg W — 1,3 długości)
      const statek = { przod: 0.7 * ATLAS_LEN, tyl: (tryb === 'lotW' ? 1.3 : 0.8) * ATLAS_LEN, pol: 0.55 * ATLAS_LEN };
      row.zrzut = { uzbrojenie: arm, klatek: rd.klatek, przerwyK: dk, krokiFizyki: kroki, rects, tekselPx: M[0]?.texel ? [+(M[0].texel[0] * z * M[0].ps).toFixed(2), +(M[0].texel[1] * z * M[0].ps).toFixed(2)] : null,
        kolumnaPx: M[0] ? +(M[0].vcell * z * M[0].ps).toFixed(2) : null, oknoPx: M[0]?.win ? +((M[0].win[2] - M[0].win[0]) * z * M[0].ps).toFixed(0) : null, statekPominietyJ: statek };
      row.wycinki = [];
      for (let ri = 0; ri < rects.length; ri++) {
        const an = await drzLib('diff', { ri, pary: true, trojki: true, brzeg: 12, statek, okno: true });
        const w = { wycinek: ['A-okno', 'B-kadr', 'C-brzeg'][ri], regiony: an.regiony, pary: {}, trojki: {} };
        for (const reg of ['wszystko', 'wnetrze', 'pas', 'dalekie']) {
          w.pary[reg] = podsumujRoznice(an.pary || [], reg, 'luma');
          w.trojki[reg] = podsumujRoznice(an.trojki || [], reg, 'luma');
        }
        row.wycinki.push(w);
      }
      row.pyl = await drzLib('dust').catch((e) => ({ blad: e.message }));
      row.png = [];
      for (let i = 0; i < Math.min(NPNG, rd.klatek); i++) row.png.push(drzPng(`${tag}-${etyk}-z${z.toFixed(4)}-A-${String(i).padStart(2, '0')}`, await drzLib('png', { i, ri: 0 })));
      for (const i of [0, Math.min(NPNG, rd.klatek) - 2]) if (i >= 0) row.png.push(drzPng(`${tag}-${etyk}-z${z.toFixed(4)}-A-roznica-${String(i).padStart(2, '0')}`, await drzLib('png', { i, ri: 0, rodzaj: 'roznica' })));
      row.png.push(drzPng(`${tag}-${etyk}-z${z.toFixed(4)}-C-00`, await drzLib('png', { i: 0, ri: 2 })));
      row.png.push(drzPng(`${tag}-${etyk}-z${z.toFixed(4)}-C-roznica-00`, await drzLib('png', { i: 0, ri: 2, rodzaj: 'roznica' })));
    } catch (e) { row.blad = e.message; }
    await sleep(1500);
    const log = await drzLogCzytaj(true);
    row.okno = log && log.wiersze ? oknoStat(log.wiersze, DRZ_LOG) : null;
    await drzLib('free').catch(() => {});
    await up('w').catch(() => {});
    out.push(row);
    const p = (w, k, reg) => { const s = w && w[k] && w[k][reg]; return s ? `rms ${s.rms.sr} >4 ${s.proc4.sr}% >8 ${s.proc8.sr}% igły ${s.igliceNaMpx.sr}/Mpx` : '-'; };
    const A = row.wycinki?.[0], B = row.wycinki?.[1], Cw = row.wycinki?.[2];
    console.log(`drżenie / daleko z ${z} ${etyk}: klatek ${row.zrzut?.klatek} (przerwy K ${row.zrzut?.przerwyK}), teksel ${JSON.stringify(row.zrzut?.tekselPx)} px, okno ${row.zrzut?.oknoPx} px, regiony A ${JSON.stringify(A?.regiony)} C ${JSON.stringify(Cw?.regiony)}${row.blad ? ' BŁĄD ' + row.blad : ''}`);
    console.log(`   A pary: wnętrze ${p(A, 'pary', 'wnetrze')} | trójki ${p(A, 'trojki', 'wnetrze')}`);
    console.log(`   C pary: wnętrze ${p(Cw, 'pary', 'wnetrze')} | pas ${p(Cw, 'pary', 'pas')} | dalekie ${p(Cw, 'pary', 'dalekie')} || trójki pas ${p(Cw, 'trojki', 'pas')}`);
    console.log(`   B pary: wszystko ${p(B, 'pary', 'wszystko')} | trójki ${p(B, 'trojki', 'wszystko')} (regiony ${JSON.stringify(B?.regiony)})`);
    console.log(`   pył: ${JSON.stringify(row.pyl)} | okno: ${JSON.stringify(row.okno && { przesunieciaNaS: row.okno.przesunieciaNaS, zmianyKrokuObwiedni: row.okno.zmianyKrokuObwiedni, stopnieMap: row.okno.stopnieMap, tekselCiagly: row.okno.tekselCiagly, krokObwiedniJ: row.okno.krokObwiedniJ })}`);
  }
  await drzGazSam(true);
  try {
    for (const z of zoomy) for (const tryb of tryby) await scenariusz(z, tryb, null);
    for (const [n, lista] of warianty) {
      const zw = lista ? lista.split('+').map(Number).filter((z) => z > 0) : WZ;
      await wkKod(DWAR[n].wk);
      await sleep(600);
      try { for (const z of zw) await scenariusz(z, WTRYB, n); } finally { await wkKod(DWAR[n].wkP); await sleep(600); }
    }
  } finally {
    await ev(LOT_STOP).catch(() => {});
    await up('w').catch(() => {});
    await drzGazSam(false).catch(() => {});
  }
  return out;
}

// ── JASNOŚĆ PYŁU GAZU PRZY ODDALENIU (--drzenieCzesci jasnosc, 2026-10-30) ─────────────────────────────────────────────
// Najmniejszy bok drobiny w px z zachowaniem energii (dustMinPx) i zanik drobin < ~1 px tylko z MSAA (spaceGasDustFadeFor):
// czy ŚREDNIA jasność pyłu zgadza się z dawnym wzorem (dustMinPx = 0) przy presecie przebiegu (Ultra: MSAA 4, skala 1,25;
// Wysoka: MSAA 4, 1,0) i bez MSAA (--jasnoscBezMsaa 1: Core3D.setMsaaEnabled(false) w biegu NA KOŃCU — pipeline'y
// synchroniczne tylko w narzędziu; przywrócenie MSAA po pomiarze). Zoomy --jasnoscZoomy (0.0667,0.035), „sam gaz”, okręt
// trzymany, --jasnoscUstal s (pył rodzi się tylko w kadrze × 1,25 — po oddaleniu musi wypełnić okno), PAUZA: bufor sceny
// (composerTarget — HDR przed postem, po rozwiązaniu MSAA) A (nowy wzór), B (pył wył.), C (dawny wzór), A2 (kontrola);
// energia pyłu = Σ luminancji liniowej (A − B) wobec (C − B), cały kadr i poza okrętem (prostokąt jak w drzRoznice).
const JAS_KROK = (slot, refs) => `(async () => {
  const C = globalThis.__C3, S = globalThis.__ST, R = C.renderer, rt = C.composerTarget;
  const J = globalThis.__jas || (globalThis.__jas = { Y: {} });
  if (!J.h2f) {
    const t = J.h2f = new Float32Array(65536);
    for (let h = 0; h < 65536; h++) { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; t[h] = e === 0 ? s * m * 5.960464477539063e-8 : e === 31 ? 0 : s * Math.pow(2, e - 15) * (1 + m / 1024); }
  }
  const a = await R.readRenderTargetPixelsAsync(rt, 0, 0, rt.width, rt.height);
  const W = rt.width, H = rt.height, n = W * H, Y = new Float32Array(n), t = J.h2f, half = a instanceof Uint16Array;
  for (let i = 0, o = 0; i < n; i++, o += 4) {
    const r = half ? t[a[o]] : a[o], g = half ? t[a[o + 1]] : a[o + 1], b = half ? t[a[o + 2]] : a[o + 2];
    Y[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  J.Y['${slot}'] = Y;
  const H0 = S.mods.layoutMod.HEAD, h = S.reader && S.reader.page && S.reader.page.head, pp = S.players && S.players.playerPose;
  const z = h ? h[H0.CAM_ZOOM] * (C.pxScale || 1) : 0, cx = h ? h[H0.CAM_X] : 0, cy = h ? h[H0.CAM_Y] : 0;
  const key = [W, H, z, cx, cy, pp ? pp.x : 0, pp ? pp.y : 0].join(',');
  if (J.maskKey !== key) {
    const M = J.mask = new Uint8Array(n), L = ${ATLAS_LEN};
    if (pp && z > 0) {
      const ca = Math.cos(pp.angle), sa = Math.sin(pp.angle);
      for (let y = 0; y < H; y++) {
        const wy = cy + (y + 0.5 - H / 2) / z;
        for (let x = 0; x < W; x++) {
          const wx = cx + (x + 0.5 - W / 2) / z, dx = wx - pp.x, dy = wy - pp.y;
          const al = dx * ca + dy * sa, ac = -dx * sa + dy * ca;
          if (al < 0.7 * L && al > -0.8 * L && Math.abs(ac) < 0.55 * L) M[y * W + x] = 1;
        }
      }
    }
    J.maskKey = key;
  }
  const M = J.mask;
  let sum = 0, sumPoza = 0;
  for (let i = 0; i < n; i++) { sum += Y[i]; if (!M[i]) sumPoza += Y[i]; }
  const SG = S.spaceGas, U = SG && SG.dust && SG.dust.U;
  const out = { slot: '${slot}', w: W, h: H, samples: rt.samples, msaa: C.msaaSamples, ps: C.pxScale, zoom: h ? h[H0.CAM_ZOOM] : null, sumaY: sum, sumaYPoza: sumPoza,
    pyl: U ? { wl: !!(SG.tune.dust), minPx: U.minPx.value, fade: [U.fadeLo.value, U.fadeHi.value], pxNaJ: U.pxPerUnit.value, widoczny: !!(SG.dust.mesh && SG.dust.mesh.visible) } : null };
  for (const ref of ${JSON.stringify(refs)}) {
    const B = J.Y[ref];
    if (!B) continue;
    let s = 0, sa = 0, sp = 0, sap = 0, dod = 0, uje = 0;
    for (let i = 0; i < n; i++) {
      const d = Y[i] - B[i], ad = d < 0 ? -d : d;
      s += d; sa += ad;
      if (!M[i]) { sp += d; sap += ad; }
      if (d > 1e-3) dod++; else if (d < -1e-3) uje++;
    }
    out['wzgl_' + ref] = { suma: s, sumaAbs: sa, sumaPoza: sp, sumaAbsPoza: sap, pikseliDodatnich: dod, pikseliUjemnych: uje };
  }
  return out;
})()`;
async function drzJasnosc(tag) {
  const zoomy = listaArg(args.jasnoscZoomy, ['0.0667', '0.035']).map(Number).filter((z) => z > 0);
  const USTAL = Number(args.jasnoscUstal || 5), PO = Number(args.jasnoscPo || 0.8) * 1000;
  const etapy = ['msaa', ...(String(args.jasnoscBezMsaa ?? '1') === '1' ? ['bezMsaa'] : [])];
  const out = { etapy: [] };
  const pomiar = async (z) => {
    await drzStart(z);
    await drzGazSam(true);
    await sleep(USTAL * 1000);
    const pyl = await drzLib('dust').catch((e) => ({ blad: e.message }));
    // poświata lamp pozycyjnych na zegarze pasa (stoi w pauzie) — z zegarem klatki pulsuje w pauzie i oświetla gaz i pył
    // przy okręcie inaczej przy każdym odczycie (szum kontroli)
    await wkKod("S.belt.navClock = 'belt'").catch(() => {});
    await pauza(true);
    await sleep(1200);
    const r = { zoom: z, pyl };
    try {
      // dwie serie: A (nowy wzór), B (pył wył.), C (dawny wzór) — kontrola A2 / B2 / C2 (to, co zmienia się w pauzie)
      for (const s of ['', '2']) {
        r['A' + s] = await wkEval(JAS_KROK('A' + s, s ? ['A', 'B', 'C'] : []), 120000);
        await wkKod('S.spaceGas.tune.dust = false'); await sleep(PO);
        r['B' + s] = await wkEval(JAS_KROK('B' + s, s ? ['A' + s, 'B'] : ['A']), 120000);
        await wkKod('S.spaceGas.tune.dust = true; S.spaceGas.tune.dustMinPx = 0'); await sleep(PO);
        r['C' + s] = await wkEval(JAS_KROK('C' + s, s ? ['B' + s, 'C'] : ['B', 'A']), 120000);
        await wkKod('S.spaceGas.tune.dustMinPx = 2.5'); await sleep(PO);
      }
      // energia pyłu: nowy wzór Σ(A − B) = −Σ(B − A), dawny Σ(C − B) — seria 1 i 2; kontrola: Σ(A2 − A), Σ(B2 − B), Σ(C2 − C)
      const e = (s) => ({ nowa: -r['B' + s]['wzgl_A' + s].suma, dawna: r['C' + s]['wzgl_B' + s].suma,
        nowaPoza: -r['B' + s]['wzgl_A' + s].sumaPoza, dawnaPoza: r['C' + s]['wzgl_B' + s].sumaPoza });
      const e1 = e(''), e2 = e('2');
      const q = (a, b) => (b ? +(a / b).toFixed(4) : null), f3 = (x) => +x.toFixed(3);
      r.wynik = { energiaNowa: f3(e1.nowa), energiaNowa2: f3(e2.nowa), energiaDawna: f3(e1.dawna), energiaDawna2: f3(e2.dawna),
        nowaDoDawnej: q(e1.nowa, e1.dawna), nowa2DoDawnej: q(e2.nowa, e2.dawna), sredniaNowaDoDawnej: q(e1.nowa + e2.nowa, e1.dawna + e2.dawna),
        pozaOkretem: { nowa: f3(e1.nowaPoza + e2.nowaPoza), dawna: f3(e1.dawnaPoza + e2.dawnaPoza), nowaDoDawnej: q(e1.nowaPoza + e2.nowaPoza, e1.dawnaPoza + e2.dawnaPoza) },
        kontrola: { A: f3(r.A2.wzgl_A.suma), B: f3(r.B2.wzgl_B.suma), C: f3(r.C2.wzgl_C.suma), Apoza: f3(r.A2.wzgl_A.sumaPoza), Bpoza: f3(r.B2.wzgl_B.sumaPoza), Cpoza: f3(r.C2.wzgl_C.sumaPoza), Aabs: f3(r.A2.wzgl_A.sumaAbs) },
        kontrolaSuma: f3(r.A2.wzgl_A.suma), kontrolaAbs: f3(r.A2.wzgl_A.sumaAbs), pikseleNowa: r.B.wzgl_A.pikseliUjemnych, pikseleDawna: r.C.wzgl_B.pikseliDodatnich,
        msaa: r.A.msaa, probki: r.A.samples, skala: r.A.ps, bufor: [r.A.w, r.A.h], pylNowy: r.A.pyl, pylDawny: r.C.pyl };
      // --jasnoscFade "0.4,1.2;0.25,1.2": inne progi zaniku drobin < ~1 px (dustFadePx) wobec tego samego B i C (kalibracja
      // średniej jasności dawnego rastra) — energia F − B wobec średniej dawnej (C − B, C2 − B2); po nich wraca domyślne
      // [0,3; 1,2] (kalibracja 2026-10-30)
      const fades = String(args.jasnoscFade || '').split(';').map((s) => s.split(',').map(Number)).filter((p) => p.length === 2 && p.every(Number.isFinite));
      if (fades.length) {
        const eDawna = (e1.dawna + e2.dawna) / 2, eDawnaP = (e1.dawnaPoza + e2.dawnaPoza) / 2;
        r.wynik.zaniki = [];
        for (let i = 0; i < fades.length; i++) {
          await wkKod(`S.spaceGas.tune.dustFadePx = [${fades[i][0]}, ${fades[i][1]}]`); await sleep(PO);
          const F = await wkEval(JAS_KROK('F' + i, ['B', 'B2']), 120000);
          const eF = (F.wzgl_B.suma + F.wzgl_B2.suma) / 2, eFp = (F.wzgl_B.sumaPoza + F.wzgl_B2.sumaPoza) / 2;
          r.wynik.zaniki.push({ fadePx: fades[i], energia: f3(eF), doDawnej: q(eF, eDawna), pozaOkretemDoDawnej: q(eFp, eDawnaP), pyl: F.pyl });
        }
        await wkKod('S.spaceGas.tune.dustFadePx = [0.3, 1.2]');
      }
    } catch (e) { r.blad = e.message; }
    await wkKod("S.belt.navClock = 'frame'").catch(() => {});
    await wkEval('(() => { globalThis.__jas = null; return true; })()').catch(() => {});
    await wkKod('S.spaceGas.tune.dust = true; S.spaceGas.tune.dustMinPx = 2.5').catch(() => {});
    await pauza(false);
    await drzGazSam(false);
    const w = r.wynik;
    console.log(`drżenie / jasność pyłu [${tag}] zoom ${z}: MSAA ${w?.msaa} (próbki celu ${w?.probki}), skala ${w?.skala}, bufor ${JSON.stringify(w?.bufor)} — energia nowa ${w?.energiaNowa} (powt. ${w?.energiaNowa2}), dawna ${w?.energiaDawna}, nowa/dawna ${w?.nowaDoDawnej} (powt. ${w?.nowa2DoDawnej}; poza okrętem ${w?.pozaOkretem?.nowaDoDawnej}) | kontrola Σ ${w?.kontrolaSuma} Σ|·| ${w?.kontrolaAbs} | piksele z pyłem nowa ${w?.pikseleNowa} dawna ${w?.pikseleDawna} | pył ${JSON.stringify(w?.pylNowy)}${r.blad ? ' BŁĄD ' + r.blad : ''}`
      + (w?.zaniki ? ` | zaniki: ${w.zaniki.map((x) => `${x.fadePx.join('–')} px → ${x.doDawnej} (poza okrętem ${x.pozaOkretemDoDawnej})`).join('; ')}` : ''));
    return r;
  };
  // --jasnoscSkale 1.25,1: skala renderu w biegu (Core3D.setRenderScale — sam rozmiar celów) przed pomiarami — Wysoka
  // (MSAA 4, skala 1,0) w przebiegu Ultra; pierwsza wartość = skala przebiegu
  const skale = listaArg(args.jasnoscSkale, []).map(Number).filter((s) => s > 0);
  try {
    for (const etap of skale.length ? skale.flatMap((s) => etapy.map((e) => [e, s])) : etapy.map((e) => [e, 0])) {
      const [etapN, skala] = etap;
      if (skala > 0) {
        out.skale = out.skale || [];
        out.skale.push(await wkEval(`(() => { const C = globalThis.__C3; C.setRenderScale(${skala}); return { skala: C.renderScale, ps: C.pxScale, cel: [C.composerTarget.width, C.composerTarget.height] }; })()`).catch((err) => ({ blad: err.message })));
        await sleep(2500);
      }
      const e = { etap: skala > 0 ? `${etapN}@${skala}` : etapN, pomiary: [] };
      if (etapN === 'bezMsaa') {
        e.pipeSyncPrzed = await wkEval('(globalThis.__ST && globalThis.__ST.pipeSync) | 0').catch(() => null);
        e.przelaczenie = await wkEval('(() => { const C = globalThis.__C3; C.setMsaaEnabled(false); return { msaa: C.msaaSamples, probki: C.composerTarget.samples }; })()').catch((err) => ({ blad: err.message }));
        await sleep(5000);
      }
      for (const z of zoomy) e.pomiary.push(await pomiar(z));
      out.etapy.push(e);
    }
  } finally {
    if (etapy.includes('bezMsaa')) {
      out.przywrocenieMsaa = await wkEval('(() => { const C = globalThis.__C3; C.setMsaaEnabled(true, 4); return { msaa: C.msaaSamples, probki: C.composerTarget.samples }; })()').catch((err) => ({ blad: err.message }));
      await sleep(4000);
    }
    if (skale.length) { await wkEval(`(() => { globalThis.__C3.setRenderScale(${skale[0]}); return true; })()`).catch(() => {}); await sleep(2000); }
  }
  return out;
}

// ── KADRY MAP GAZU (--drzenieCzesci mapa, 2026-10-30; porównanie rozmiaru map przebiegami: domyślny (768 × 432),
// ?gazMapa=proporcje (1086 × 306 na 32:9), ?gazMapa=szeroka (1536 × 432)) ───────────────────────────────────────────
// „Sam gaz”, okręt trzymany, PAUZA, zoomy --mapaZoomy (bliski, 0.0667, 0.035): trzy wycinki 1024 × 512 (¼, ½, ¾ szerokości)
// w dwóch trybach: `pole` — pole gazu z chwili pauzy (różne między przebiegami) i `dalekie` — samo pole dalekie
// (SpaceGas.tune.sim = false) z całką wiatru wyzerowaną (sim.U.windOff = 0): treść zależy tylko od miejsca, zoomu i siatki
// obwiedni — TE SAME kadry w każdym przebiegu (mapy różnią się tylko rozdzielczością i próbkowaniem). PNG + meta (teksel).
async function drzMapa(tag) {
  const zoomy = listaArg(args.mapaZoomy, [String(ZB), '0.0667', '0.035']).map(Number).filter((z) => z > 0);
  const out = [];
  await drzStart(ZB);
  await drzGazSam(true);
  await sleep(Number(args.mapaUstal || 4) * 1000);
  await pauza(true);
  await sleep(1200);
  const WYC = ['lewy', 'srodek', 'prawy'];
  try {
    for (const tryb of ['pole', 'dalekie']) {
      if (tryb === 'dalekie') await wkKod('const s = S.spaceGas.sim; S.__windOff = s.U.windOff.value.clone(); s.U.windOff.value.set(0, 0); S.spaceGas.tune.sim = false');
      for (const z of zoomy) {
        try {
          await drzLib('free');
          await setZoom(z);
          await sleep(900);
          const st = await drzLib('state');
          const rects = [0.25, 0.5, 0.75].map((fx) => drzRect(st.Wb * fx, st.Hb * 0.5, 1024, 512, st));
          const arm = await drzLib('arm', { rects, max: 1, waitZoom: z, reset: true, timeoutMs: 3000 });
          const rd = await drzLib('read', { rgb: true });
          const m = rd.meta[0] || {};
          const row = { tryb, zoom: z, uzbrojenie: arm, mapa: await wkEval('(() => { const M = globalThis.__ST.spaceGas.maps; return [M.w, M.h]; })()').catch(() => null),
            teksel: m.texel, tekselPx: m.texel ? [+(m.texel[0] * z * m.ps).toFixed(2), +(m.texel[1] * z * m.ps).toFixed(2)] : null, lvl: m.lvl, lod: m.lod,
            cam: m.cam, rects, pliki: [] };
          for (let ri = 0; ri < rects.length; ri++) row.pliki.push(drzPng(`${tag}-${tryb}-z${z.toFixed(4)}-${WYC[ri]}`, await drzLib('png', { i: 0, ri })));
          out.push(row);
          console.log(`drżenie / kadry map [${tryb}] zoom ${z}: mapa ${JSON.stringify(row.mapa)}, teksel ${JSON.stringify(row.teksel)} j. = ${JSON.stringify(row.tekselPx)} px bufora, LOD ${row.lod}`);
        } catch (e) { out.push({ tryb, zoom: z, blad: e.message }); }
      }
      if (tryb === 'dalekie') await wkKod('S.spaceGas.tune.sim = true; if (S.__windOff) S.spaceGas.sim.U.windOff.value.copy(S.__windOff)');
    }
  } finally {
    await drzLib('free').catch(() => {});
    await wkKod('S.spaceGas.tune.sim = true').catch(() => {});
    await pauza(false);
    await setZoom(ZB);
    await drzGazSam(false);
  }
  return out;
}

async function drzenieSeria() {
  mkdirSync(DRZ_DIR, { recursive: true });
  const IN = {};
  for (const k of ['anchorX', 'anchorY', 'winX', 'winY', 'envCell', 'envVer', 'envX0', 'envY0']) IN[k] = SPACE_GAS_IN[k];
  const cfg = { LG: DRZ_LOG, N: 8192, IN, Z: DRZ_Z, edge: SPACE_GAS_WINDOW_EDGE };
  const inst = await wkEval(`(${drzInstaluj.toString()})(${JSON.stringify(cfg)}, ${drzRoznice.toString()}, ${drzMapaRoznicy.toString()})`).catch((e) => e.message);
  const R = report.drzenie = { instalacja: inst, rozmiar: [W, H], zoomBliski: ZB, atlas: ATLAS_LEN, czesci: [] };
  console.log('drżenie: sondy w workerze —', inst);
  if (inst !== 'ok' && inst !== 'już') { report.bledy.push(`drżenie: instalacja ${inst}`); return; }
  if (args.drzenieWk) { await wkKod(String(args.drzenieWk)); R.kodWorkera = String(args.drzenieWk); }
  if (args.drzenieStrona) { await stronaKod(String(args.drzenieStrona)); R.kodStrony = String(args.drzenieStrona); }
  R.stan = await drzLib('state').catch((e) => ({ blad: e.message }));
  console.log('drżenie: stan', JSON.stringify(R.stan));
  const czesci = listaArg(args.drzenieCzesci, ['swiatla', 'zoom', 'daleko']);
  const zapisz = () => { writeJson(join(DRZ_DIR, 'drzenie.json'), R); writeJson(join(out, 'raport.json'), report); };
  for (const c of czesci) {
    const t0 = Date.now();
    try {
      if (c === 'swiatla') R.swiatla = await drzCzesc('swiatla', drzSwiatla);
      else if (c === 'zoom') R.zoom = await drzCzesc('zoom', drzZoom);
      else if (c === 'daleko') R.daleko = await drzCzesc('daleko', drzDaleko);
      else if (c === 'mapa') R.mapa = await drzCzesc('mapa', drzMapa);
      else if (c === 'jasnosc') R.jasnosc = await drzCzesc('jasnosc', drzJasnosc);
      else continue;
    } catch (e) { console.log(`drżenie: część ${c} — błąd`, e.message); report.bledy.push(`drżenie ${c}: ${e.message}`); }
    R.czesci.push({ czesc: c, s: Math.round((Date.now() - t0) / 1000) });
    R.bladDziennika = await wkEval('(globalThis.__drz && (globalThis.__drz.log.err || globalThis.__drz.cap.err)) || null').catch(() => null);
    zapisz();
  }
  // pipeline'y synchroniczne workera w czasie serii (zrzuty i analiza nie tworzą pipeline'ów renderu; część `jasnosc` bez
  // MSAA tworzy je celowo — liczba sprzed przełączenia w R.jasnosc.etapy[1].pipeSyncPrzed)
  R.pipeSync = await wkEval('(globalThis.__ST && globalThis.__ST.pipeSync) | 0').catch(() => null);
  R.computeSync = await wkEval('(globalThis.__cSync ? { n: globalThis.__cSync.n, lista: globalThis.__cSync.lista } : null)').catch(() => null);
  console.log('drżenie: pipeline\'y synchroniczne w klatkach workera (render, od startu):', R.pipeSync, '| compute od instalacji sondy:', JSON.stringify(R.computeSync));
  zapisz();
}

function finish(code = 0) {
  if (finish.done) return;
  finish.done = true;
  clearInterval(ligaStraz);
  try { smi.stop(); liczniki?.stop(); ekran?.stop(); report.nvidiaProbki = smi.samples.length; report.czasS = Math.round((Date.now() - tStart) / 1000); writeJson(join(out, 'raport.json'), report); } catch (e) { console.error(e); }
  if (balast) { const b = balast; balast = null; b.stop().catch(() => {}); }
  Promise.resolve(chrome.close?.()).finally(() => Promise.resolve(server.close?.()).finally(() => process.exit(code)));
}

try {
  // menu → gra swobodna (bez kampanii), pas wczytany
  if (OKNO) { report.oknoPrzegladarki = await oknoNaEkran(mojPort).catch((e) => String(e)); console.log('okno przeglądarki:', report.oknoPrzegladarki); }
  await cdp.send('Page.navigate', { url: `${base}/index.html?dev=1${query}` });
  if (!await waitFor(cdp, '!!(window.ship && window.DevScene && window.RenderWorkerHost)', 240000, 400)) throw new Error('gra nie wstała (albo bez workera renderu)');
  report.widocznosc = await ev(`new Promise((ok) => { const R = window.__rafRec, n0 = R ? R.n : 0; setTimeout(() => ok({ stan: document.visibilityState, rafNa1s: R ? R.n - n0 : null }), 1000); })`).catch((e) => ({ blad: e.message }));
  console.log('widoczność strony:', JSON.stringify(report.widocznosc));
  if (OKNO && report.widocznosc && report.widocznosc.stan !== 'visible') {
    report.oknoPrzegladarki2 = await oknoNaEkran(mojPort).catch((e) => String(e));
    await sleep(2000);
    report.widocznosc2 = await ev(`new Promise((ok) => { const R = window.__rafRec, n0 = R ? R.n : 0; setTimeout(() => ok({ stan: document.visibilityState, rafNa1s: R ? R.n - n0 : null }), 1000); })`).catch((e) => ({ blad: e.message }));
    console.log('widoczność strony (po ponownym ustawieniu okna):', JSON.stringify(report.widocznosc2), report.oknoPrzegladarki2);
    if (report.widocznosc2.stan !== 'visible') throw new Error('strona niewidoczna (ekran zgaszony albo okno zasłonięte) — pomiar okna z vsync niemożliwy');
  }
  await waitFor(cdp, '!!(window.__menuBackdrop && window.__menuBackdrop.ready)', 120000, 500);
  // obsługa przycisków menu rejestruje się pod koniec modułu index.html (po await-ach startu) — klik wcześniej ginie:
  // klikaj, aż widok trybu gry będzie aktywny, potem start, aż menu zniknie
  for (let i = 0; i < 120; i++) {
    const v = await ev(`(() => { document.getElementById('btn-new-game')?.click(); return !!document.getElementById('menu-gamemode-view')?.classList.contains('active'); })()`).catch(() => false);
    if (v) break;
    await sleep(1000);
  }
  await sleep(600);
  for (let i = 0; i < 60; i++) {
    // startGame dodaje „is-launching” synchronicznie (przed pierwszym await) — drugi klik startu już nie pójdzie
    const v = await ev(`(() => { const mm = document.getElementById('main-menu');
      if (mm && (mm.classList.contains('is-launching') || mm.classList.contains('hidden'))) return true;
      document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click();
      return !!mm && (mm.classList.contains('is-launching') || mm.classList.contains('hidden')); })()`).catch(() => false);
    if (v) break;
    await sleep(1000);
  }
  if (!await waitFor(cdp, "document.getElementById('loading')?.classList.contains('hidden') && !!window.shipDriveState?.calib && !!window.camera && !!window.__beltWorld", 300000, 400)) throw new Error('gra nie ruszyła');
  await sleep(2500);
  for (let i = 0; i < 40 && !wk.sid; i++) await sleep(250);
  console.log('sesja workera:', !!wk.sid, 'czas startu', ((Date.now() - tStart) / 1000).toFixed(0), 's');
  if (!wk.sid) throw new Error('bez sesji workera renderu — narzędzie mierzy tryb gracza');
  await ev(`(window.RenderWorkerHost.dev({ eval: 'globalThis.__C3 = Core3D; globalThis.__ST = st;' }), true)`);
  let inst = '';
  for (let i = 0; i < 20 && inst !== 'ok' && inst !== 'już'; i++) { await sleep(500); inst = await wkEval(SONDA_INSTALUJ).catch((e) => e.message); }
  console.log('sonda:', inst, '| rozszerzenie:', await wkEval(SONDA_EXT).catch((e) => e.message), '| etykiety compute gazu:', await wkEval(SONDA_GAZ_ETYKIETY).catch((e) => e.message));
  await ev(GUARD);
  // wejście użytkownika w oknie harnessu zablokowane (--blokada 0 — bez blokady)
  if (String(args.blokada ?? '1') === '1') { report.blokadaWejscia = await ev(BLOKADA_WEJSCIA).catch((e) => e.message); console.log('blokada wejścia:', report.blokadaWejscia); }
  // PerfHUD strony (czas wątku gry na klatkę) — ten sam moduł co index.html
  await ev(`(async () => { try { window.__PH = (await import('/src/ui/perfHud.js')).PerfHUD; } catch (e) { window.__PH = null; } return !!window.__PH; })()`).catch(() => false);
  if (RYTM) console.log('rytm:', await ev(RYTM_INSTALL));
  report.adapter = await wkEval(`(async () => { const C = globalThis.__C3, d = C.renderer.backend.device, a = C.renderer.backend.adapter;
    let info = null; try { info = a && a.info ? { vendor: a.info.vendor, architecture: a.info.architecture, description: a.info.description } : null; } catch (_) {}
    return { info, features: d ? [...d.features].filter((f) => /timestamp|shader-f16|subgroups/.test(f)) : null, msaa: C.msaaSamples, renderScale: C.renderScale, pixelRatio: C.pixelRatio,
      cel: C.composerTarget ? [C.composerTarget.width, C.composerTarget.height, C.composerTarget.samples] : null, halo: C.planetHaloTarget ? [C.planetHaloTarget.width, C.planetHaloTarget.height] : null }; })()`).catch((e) => ({ blad: e.message }));
  console.log('adapter / cele:', JSON.stringify(report.adapter));

  // Atlas w gęstym polu, zoom bliski; rozgrzanie pola gazu (3 s × 4), komórki pasa
  report.miejsce = await ev(NA_MIEJSCE(ZB));
  console.log('miejsce:', JSON.stringify(report.miejsce), 'zoomy', JSON.stringify(report.zoomy));
  await sleep(8000);
  let gl = '';
  for (let i = 0; i < 20 && gl !== 'ok' && gl !== 'już'; i++) { gl = await wkEval(GAZ_LOG_INSTALUJ).catch((e) => e.message); if (gl !== 'ok' && gl !== 'już') await sleep(500); }
  console.log('dziennik gazu:', gl);
  const proc = await znajdzProcesGpu(mojPort).catch((e) => ({ blad: String(e) }));
  report.procesy = proc;
  // bez procesu GPU Chrome liczniki karty (pamięć dedykowana / współdzielona adaptera, 3D dwm) i tak się przydają
  liczniki = startLiczniki(proc.gpu || 0);
  await sleep(2500);
  console.log('proces GPU Chrome:', JSON.stringify(proc), 'liczniki:', !!liczniki);
  if (BALAST_GB > 0) {
    balast = await startVramBallast({ gb: BALAST_GB, port: 5700 + Math.floor(Math.random() * 200) });
    report.balast = { info: balast.info, gb: BALAST_GB };
    console.log('balast VRAM:', JSON.stringify(balast.info));
    await sleep(3000);
  }
  await obceTeraz('start');

  // ── okna główne (--okna lista: postoj-blisko,postoj-daleko,ciag-blisko,ciag-srednio,ciag-daleko,ciag-max,kolko) ──
  const OKNA = args.okna ? new Set(String(args.okna).split(',').map((s) => s.trim())) : null;
  const okn = (n) => !OKNA || OKNA.has(n);
  const statSkal = async (label) => {
    const r = await wkEval(STAT_SKAL).catch((e) => ({ blad: e.message }));
    report.skaly[label] = r;
    if (r && r.warstwy) console.log(`   skały (${label}): ekran ${r.ekranPx} px, zoom ${r.zoom}`, r.warstwy.map((w) => `${w.pasmo}: n ${w.n} lod ${JSON.stringify(w.lod)} pole/ekran ${w.udzialEkranu} (<2px ${w.ponizej2px}, <4px ${w.ponizej4px}, <9px ${w.ponizej9px}) pole lod ${JSON.stringify(w.poleLod)}`).join(' | '));
    else console.log(`   skały (${label}):`, JSON.stringify(r));
  };
  // okno główne z jedną powtórką, gdy w trakcie było obce obciążenie (przygotuj — od nowa przed powtórką, np. przelot)
  const oknoGlowne = async (label, s, opts, przygotuj = null) => {
    if (przygotuj) await przygotuj();
    const row = await okno(label, s, opts);
    if (!row.obceN) return row;
    console.log(`UWAGA: okno ${label} przy obcym obciążeniu — powtórka (${label}-powt)`);
    if (przygotuj) await przygotuj();
    const r2 = await okno(`${label}-powt`, s, opts);
    r2.powtorkaZ = label;
    return r2;
  };
  if (okn('postoj-blisko')) {
    await oknoGlowne('postoj-blisko', OKNO_S, { sladS: SLAD, gaz: true });
    await statSkal('postoj-blisko');
    await zrzut('01-postoj-blisko');
  }
  if (okn('postoj-daleko')) {
    await ev(NA_MIEJSCE(ZD));
    await sleep(3000);
    await oknoGlowne('postoj-daleko', OKNO_S, { sladS: SLAD, gaz: true });
    await statSkal('postoj-daleko');
  }
  // obraz A/B w pauzie (--obrazAB lista wariantów) przy bieżącym kadrze
  const OBRAZ_AB = listaArg(args.obrazAB, []).filter((n) => WARIANTY[n]);
  if (OBRAZ_AB.length) {
    await ev('(() => { window.__setGamePaused(true); return true; })()');
    await sleep(1500);
    for (const nazwa of OBRAZ_AB) {
      const v = WARIANTY[nazwa];
      try {
        // kontrola A → A2 i wariant A2 → B w tym samym odstępie (czas ustalenia wariantu): to, co rusza się w pauzie
        // (zegar efektów), zmienia oba porównania tak samo
        const ustal = (v.ustal ?? 1.2) * 1000;
        await wkEval(OBRAZ_CZYTAJ('A'), 60000);
        await sleep(ustal);
        await wkEval(OBRAZ_CZYTAJ('A2'), 60000);
        if (v.strona) await stronaKod(v.strona);
        if (v.wk) await wkKod(v.wk);
        await sleep(ustal);
        await wkEval(OBRAZ_CZYTAJ('B'), 60000);
        if (v.wkPrzywroc) await wkKod(v.wkPrzywroc);
        if (v.stronaPrzywroc) await stronaKod(v.stronaPrzywroc);
        const kontrola = await wkEval(OBRAZ_ROZNICA('A', 'A2', 'k-' + nazwa), 60000);
        const wynik = await wkEval(OBRAZ_ROZNICA('A2', 'B', nazwa), 60000);
        report.obrazAB.push({ wariant: nazwa, opis: v.opis, kontrola, wynik });
        console.log(`obraz A/B ${nazwa}: kontrola A–A2 ${JSON.stringify(kontrola)} | A2–B ${JSON.stringify(wynik)} — ${v.opis}`);
      } catch (e) { console.log('obraz A/B', nazwa, e.message); report.bledy.push(`obraz A/B ${nazwa}: ${e.message}`); }
      await sleep((v.po ?? 1) * 1000);
    }
    // nakładanie się masek różnic wariantów (np. Z0 wobec B1p — pokrycie skałami gry): |A ∩ B| / |A|
    report.obrazMaski = await wkEval(`(() => { const M = globalThis.__obrazMaski || {}, k = Object.keys(M), o = {};
      for (const a of k) for (const b of k) if (a !== b) { const x = M[a], y = M[b]; let n = 0, w = 0; for (let i = 0; i < x.length; i++) if (x[i]) { n++; if (y[i]) w++; } o[a + '∩' + b] = n ? +(w / n).toFixed(3) : null; }
      globalThis.__obrazMaski = null; return o; })()`, 60000).catch((e) => ({ blad: e.message }));
    console.log('obraz A/B — nakładanie masek różnic |A∩B|/|A|:', JSON.stringify(report.obrazMaski));
    await wkEval('(() => { globalThis.__obraz = null; return true; })()').catch(() => {});
    await ev('(() => { window.__setGamePaused(false); return true; })()');
    await sleep(1000);
  }
  const PRZELOTY = [['blisko', ZB, '02'], ['srednio', ZS, '03'], ['daleko', ZD, '04'], ['max', ZM, '05']].filter((p) => okn(`ciag-${p[0]}`));
  for (const [nazwa, z, nr] of PRZELOTY) {
    await oknoGlowne(`ciag-${nazwa}`, OKNO_S, { gaz: true }, () => przelotStart(z));
    await zrzut(`${nr}-ciag-${nazwa}`);
    await sladZaRufa(`ciag-${nazwa}`);
    if (nazwa === 'daleko' && SLAD > 0) {
      const sl = await slad(SLAD).catch((e) => ({ blad: String(e) }));
      report.slady['ciag-daleko-po'] = sl;
      if (sl && !sl.blad) console.log('   ślad (przelot daleko):', JSON.stringify(sl.zajetosc), sl.topGpuMain.slice(0, 5).map((r) => `${r[0]} ${r[1]}ms/${r[2]}`).join(' | '));
    }
    await up('w');
  }
  // ząbki kółka (3 × przybliżenie, 3 × oddalenie, co 0,7 s — sprężyna zoomu): mapy gazu i ośrodek pasa
  // przepróbkowywane przy każdej zmianie zoomu (dziennik gazu: przeprobkowanieMap / przeprobkowanieOsrodka)
  if (String(args.kolko ?? '1') === '1' && okn('kolko')) {
    await up('w').catch(() => {});
    await ev(NA_MIEJSCE(ZB));
    await sleep(3000);
    await ev(`(() => { window.__kolkoN = 0; window.__kolko = setInterval(() => { const c = window.camera, k = ++window.__kolkoN;
      c.targetZoom = c.targetZoom * (Math.floor((k - 1) / 3) % 2 === 0 ? 1 / 1.15 : 1.15); }, 700); return true; })()`);
    await okno('kolko-blisko', OKNO_S, { gaz: true });
    await ev('(() => { clearInterval(window.__kolko); return window.__kolkoN; })()');
    // --kolkoAb S2,…: te same ząbki kółka z wariantem (dawne zachowanie) — przepróbkowanie map i ośrodka przy ruchu zoomu
    for (const nazwa of listaArg(args.kolkoAb, []).filter((n) => WARIANTY[n])) {
      const v = WARIANTY[nazwa];
      await ev(NA_MIEJSCE(ZB));
      if (v.strona) await stronaKod(v.strona);
      if (v.wk) await wkKod(v.wk);
      await sleep(3000);
      await ev(`(() => { window.__kolkoN = 0; window.__kolko = setInterval(() => { const c = window.camera, k = ++window.__kolkoN;
        c.targetZoom = c.targetZoom * (Math.floor((k - 1) / 3) % 2 === 0 ? 1 / 1.15 : 1.15); }, 700); return true; })()`);
      await okno(`kolko-blisko-${nazwa}`, OKNO_S, { gaz: true });
      await ev('(() => { clearInterval(window.__kolko); return window.__kolkoN; })()');
      if (v.wkPrzywroc) await wkKod(v.wkPrzywroc);
      if (v.stronaPrzywroc) await stronaKod(v.stronaPrzywroc);
    }
  }
  // --oknaWariant WSZYSTKO,NOWE,…: po oknach głównych okna postoju i przelotu przy zoomie dalekim (--oknoS s) po kolei
  // z wariantem włączonym na cały czas okien (nie naprzemiennie co 15 s — przestoje klatek workera bez przejść po
  // przełączeniach: 3 s zapasu po włączeniu i po przywróceniu)
  for (const nazwa of listaArg(args.oknaWariant, []).filter((n) => WARIANTY[n])) {
    const v = WARIANTY[nazwa];
    const p = { n: nazwa, strona: v.strona, stronaP: v.stronaPrzywroc, wk: v.wk, wkP: v.wkPrzywroc };
    await przelacz(p, true);
    await sleep((v.ustal ?? 1.2) * 1000 + 3000);
    await ev(NA_MIEJSCE(ZD));
    await sleep(3000);
    await okno(`postoj-daleko-${nazwa}`, OKNO_S, { gaz: true });
    await przelotStart(ZD);
    await okno(`ciag-daleko-${nazwa}`, OKNO_S, { gaz: true });
    await up('w');
    await przelacz(p, false);
    await sleep((v.po ?? 1) * 1000 + 3000);
  }
  if (String(args.oknaWariant || '') !== '') await obceTeraz('po oknach z wariantem');
  if (ZAB_DIR) {
    await zrzutyAB();
    await obceTeraz('po zrzutach A/B');
  }
  if (TLO_DIR) {
    await tloAB();
    await obceTeraz('po zasłonie a obiektach passa tła');
  }
  // miękki brzeg okna pola a kadr (--brzeg) i rampa zoomu przy oddaleniu (--rampaZoom) — sprawdzenie poprawek 2026-10-29
  if (BRZEG_DIR) await brzegOkna();
  if (String(args.rampaZoom ?? '0') === '1') await rampaZoom();
  // drżenie świateł statków i gazu (--drzenie <katalog>, 2026-10-29 wieczór); --drzeniePoAB 1 — po seriach A/B (część
  // `jasnosc` bez MSAA przebudowuje pipeline'y — koszt A/B przed nią)
  const DRZ_PO_AB = String(args.drzeniePoAB ?? '0') === '1';
  if (DRZ_DIR && !DRZ_PO_AB) {
    await drzenieSeria();
    await obceTeraz('po drżeniu');
  }

  // ── A/B ── (--abZoomDaleko / --abZoomLot: zoom serii „daleko” i przelotu, domyślnie zoom daleki; np. 0.035 — oddalenie
  // maksymalne, gdzie mapy gazu biorą najwięcej próbek)
  const ZAB_D = Number(args.abZoomDaleko || ZD), ZAB_L = Number(args.abZoomLot || ZD);
  if (AB_DALEKO.length) {
    await up('w');
    await ev(NA_MIEJSCE(ZAB_D));
    await down('w');   // ciąg w miejscu (dysze pchają gaz), kamera stoi
    await sleep(4000);
    zoomAB = ZAB_D;
    await seriaAB('daleko', AB_DALEKO);
    zoomAB = null;
    await up('w');
    await obceTeraz('po A/B daleko');
  }
  if (AB_BLISKO.length) {
    await ev(NA_MIEJSCE(ZB));
    await down('w');
    await sleep(4000);
    zoomAB = ZB;
    await seriaAB('blisko', AB_BLISKO);
    zoomAB = null;
    await up('w');
    await obceTeraz('po A/B blisko');
  }
  if (AB_LOT.length) {
    // w przelocie: przed każdym oknem (baza i wariant) świeży przelot od miejsca „pole” przy zoomie dalekim
    await seriaAB('lot', AB_LOT, () => przelotStart(ZAB_L, { trzymaj: 2.5, rozped: 1.5 }));
    await up('w');
  }
  // --abLotStaly "0.035:T4C1+T2C1,0.0667:T1C0" (2026-10-30): serie A/B w locie ze STAŁĄ prędkością (LOT_STALY — --abLotStalyV
  // j/s wzdłuż +x z ciągiem W, jak część `daleko` drżenia) przy podanych zoomach; wpis bez listy — --abLotStalyWarianty;
  // przed każdym oknem (baza i wariant) świeży start od miejsca „pole” i rozpęd --abLotStalyRozped s
  for (const wpis of listaArg(args.abLotStaly, [])) {
    const [zs, lista] = wpis.split(':');
    const z = Number(zs);
    const warLS = (lista ? lista.split('+') : listaArg(args.abLotStalyWarianty, [])).filter((n) => WARIANTY[n]);
    if (!(z > 0) || !warLS.length) continue;
    await seriaAB(`lotS${z}`, warLS, async () => {
      await up('w').catch(() => {});
      await ev(LOT_STOP).catch(() => {});
      await ev(NA_MIEJSCE(z));
      await ev('(() => { window.__hold.heading = 0; return true; })()');
      await sleep(900);
      await ev(LOT_STALY(Number(args.abLotStalyV || 600), 0, 0, z));
      await down('w');
      await sleep(Number(args.abLotStalyRozped || 2.5) * 1000);
    });
    await up('w').catch(() => {});
    await ev(LOT_STOP).catch(() => {});
    await obceTeraz(`po A/B lotS${z}`);
  }
  if (report.ab.length) podsumujAB();
  if (DRZ_DIR && DRZ_PO_AB) {
    await up('w').catch(() => {});
    await ev(LOT_STOP).catch(() => {});
    await drzenieSeria();
    await obceTeraz('po drżeniu');
  }
  // ── balast VRAM po A/B (--balastPo N GB): te same okna postoju i przelotu przy zoomie dalekim pod presją pamięci
  // karty (u gracza: dwm ~3,8 GB + inne programy) — kolejka GPU rośnie przy małych znacznikach = stronicowanie ──
  // ── rzednięcie okna na długim postoju (--rzedniecie S, zoom --zoomRz 0.1) ──
  const RZ_S = Number(args.rzedniecie || 0);
  if (RZ_S > 0) {
    await up('w').catch(() => {});
    const zr = Number(args.zoomRz || 0.1);
    await ev(NA_MIEJSCE(zr));
    const t0 = Date.now(), pomiary = [];
    for (const t of [5, RZ_S / 2, RZ_S]) {
      const czekaj = t * 1000 - (Date.now() - t0);
      if (czekaj > 0) await sleep(czekaj);
      const r = await wkEval(RZEDNIECIE, 60000).catch((e) => ({ blad: e.message }));
      pomiary.push({ s: Math.round((Date.now() - t0) / 1000), ...r });
      console.log(`rzednięcie okna (zoom ${zr}): ${JSON.stringify(pomiary.at(-1))}`);
    }
    report.rzedniecie = { zoom: zr, pomiary };
    await zrzut('06-postoj-dlugi');
  }
  const BALAST_PO = Number(args.balastPo || 0);
  if (BALAST_PO > 0) {
    await up('w').catch(() => {});
    balast = await startVramBallast({ gb: BALAST_PO, port: 5700 + Math.floor(Math.random() * 200) });
    report.balastPo = { info: balast.info, gb: BALAST_PO };
    console.log('balast VRAM (po A/B):', JSON.stringify(balast.info));
    await sleep(5000);
    await ev(NA_MIEJSCE(ZD));
    await sleep(3000);
    await okno('balast-postoj-daleko', OKNO_S, { sladS: SLAD, gaz: true });
    await przelotStart(ZD);
    await okno('balast-ciag-daleko', OKNO_S, { gaz: true });
    await up('w');
    report.balastPoStan = await balast.stan().catch(() => null);
    const b = balast; balast = null;
    await b.stop().catch(() => {});
    await sleep(5000);
    await ev(NA_MIEJSCE(ZD));
    await sleep(3000);
    await okno('po-balascie-postoj-daleko', OKNO_S, { gaz: true });
  }
} catch (err) {
  console.error(err);
  report.bledy.push(String(err?.stack || err));
} finally {
  clearTimeout(watchdog);
  await up('w').catch(() => {});
  report.obceKoniec = await obceProcesy().catch(() => null);
  report.maszynaKoniec = await stanMaszyny().catch(() => null);
  if (balast) { report.balastKoniec = await balast.stan().catch(() => null); }
  const other = report.wkLogi.filter((l) => /warn|error|exception|pipeline sync|kompilacja w grze/.test(l.type + ' ' + l.text));
  for (const l of other.slice(0, 20)) console.log('  wk', l.type, l.s, l.text.slice(0, 220));
  for (const l of report.strona.slice(0, 10)) console.log('  strona', l.type, l.s, l.text.slice(0, 220));
  console.log('raport:', join(out, 'raport.json'));
  finish(0);
}
