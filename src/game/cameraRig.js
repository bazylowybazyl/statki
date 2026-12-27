// Kamera statku gracza: dwie postawy (nawigacja / walka) mieszane płynnie.
//
// Kamera = statek + offset. Offset liczymy w PIKSELACH EKRANU (zoom go nie
// rusza) i prowadzimy sprężyną krytyczną krokowaną raz na klatkę renderu.
// Sam statek zostaje przyklejony sztywno — wygładzamy tylko offset, bo
// wygładzona pozycja kamery w świecie gubiłaby statek przy 10 000 j/s.
//
// - Nawigacja: kursor to wskaźnik (świat stoi), kamera wyprzedza lot o ułamek
//   pół ekranu proporcjonalny do prędkości, sprężyna wolna (kamera sunie).
// - Walka: kamera zagląda za kursorem (martwa strefa, krzywa do `combatLook`
//   pół ekranu przy krawędzi), wyprzedzenie mniejsze, sprężyna szybka
//   (filtruje drżenie ręki).
// - Kadr: środek statku nigdy bliżej krawędzi niż `frameMargin` ekranu.
// - Postawę wybiera waga walki 0…1: sygnały walki (strzał, trafienie, wrogi cel,
//   wróg w zasięgu) trzymają ją `combatHold` s, wejście i wyjście liniowe.
// - Zamrożony kursor (menu PPM, koło ŚPM, Alt, tablet, kursor poza kanwą)
//   trzyma OSTATNI punkt patrzenia — nie zeruje go, więc nie ma skoku.
//
// - Kop warpa (zadanie 22-B, demo „Nurt”: dema/warp-webgpu/scenes.js — createTripScene /
//   createFreeScene): przy skoku statek wyrywa się do przodu w kadrze, a kamera go dogania
//   (cofnięcie kamery wzdłuż kursu, impuls PO sprężynie — kształt z dema), zoom −10% i wstrząs;
//   na czas ładowania i skoku zoom × warpZoomOut, przy wyjściu impuls +10% i powrót do zoomu
//   gracza w warpZoomReturn s. Zoom to przejściowy człon log(zoom) dla sprężyny zoomu
//   (cameraZoom.js: camera.zoom = zoomBase · e^człon) — targetZoom gracza nietknięty.
//   Oś kopu biegnie w czasie gry (w pauzie stoi): stepCameraRigWarp raz na klatkę przed
//   zoomem i rigiem; zdarzenia z automatu warpa gracza: noteCameraRigWarp('kick' | 'exit').
// - Wyjście z warpa: WYJŚCIE = przylot jak u NPC; oddalenie trzymane do końca zwolnienia (input.exitAge / exitSlow /
//   exitHalt — rampa wyjścia rozgrywki). Każdy skok gracza ma cel albo punkt końca (DECYZJE-2 T2, 2026-10-26: warp
//   zawsze do celu — dawna gałąź swobodnego skoku z wysunięciem statku 0,4 pół kadru i powrotem wyprzedzenia usunięta):
//   bez wysunięcia — kadr przylotu (K1, src/render/warpArrivalFrame.js) prowadzi zoom tak, by cel był w kadrze.
//
// Dawniej (do 2026-09-27) kamera brała 2× odległość kursora od środka bez
// limitu i bez wygładzania: statek wypadał z kadru, gdy kursor odjechał o ćwierć
// ekranu (270 px w pionie przy 1080 p), a świat pod kursorem jechał 3× szybciej
// niż ręka.

import { WARP_EXIT } from './warpDrive.js';
// Kadr przylotu — jedno źródło z soczewką świata (czysty moduł szwu, bez three i DOM).
import { WARP_ARRIVAL_FRAME, warpViewEdgePx, warpArrivalZoom, warpArrivalSoftMin } from '../render/warpArrivalFrame.js';

export const CAMERA_RIG_DEFAULTS = Object.freeze({
  // Nawigacja
  navLook: 0,           // kursor → kamera przy krawędzi (ułamek pół ekranu)
  navLead: 0.35,        // pełne wyprzedzenie lotu (ułamek pół ekranu)
  navOmega: 3,          // 1/s — 95% drogi po ~1,6 s
  // Wyprzedzenie = pełne × (1 − e^(−v / (to × v_max))): 63% przy ¼ v_max, 98% przy v_max.
  // Liniowe v / v_max było niewidoczne — Atlas (v_max 10 000) po 6 s ciągu leci ~1400 j/s.
  leadSpeedRef: 0.25,
  // Stery fregaty zwiadu (2026-10-11, prośba użytkownika: „fregata jest na środku ekranu — trudniej zbadać bazę;
  // kamera wraz z przyspieszeniem powinna przejść do przodu”): pełne wyprzedzenie z prędkości fregaty, bez kursora.
  scoutLead: 0.55,
  // Walka
  combatLook: 0.75,
  combatLead: 0.12,
  combatOmega: 8,       // 1/s — 95% drogi po ~0,6 s
  lookDeadZone: 0.12,   // martwa strefa kursora (ułamek pół ekranu)
  lookExponent: 1.2,    // krzywa za martwą strefą (1 = liniowa)
  // Kadr
  frameMargin: 0.12,    // min. odległość środka statku od krawędzi (ułamek ekranu)
  // Przełączanie postaw
  combatHold: 6,        // s bez sygnałów walki do powrotu do nawigacji
  combatEnterTime: 0.5, // s przejścia nawigacja → walka
  combatExitTime: 1.5,  // s przejścia walka → nawigacja
  hostileRangeScale: 1.2, // wróg bliżej niż zasięg broni głównej × to = walka
  // Kursor poza kanwą (nad panelem HUD, poza oknem): punkt patrzenia trzymany tyle s, potem wraca do środka
  // (2026-10-11: dawniej trzymany bez końca — kadr zostawał przesunięty tam, gdzie kursor zszedł z kanwy).
  lookAwayHold: 2.5,
  lookAwayTau: 1.2,     // s — stała zaniku punktu patrzenia po lookAwayHold
  // Wstrząs (px ekranu)
  shakeScale: 0.5,      // camera.addShake(mag) → mag × to px
  weaponShakeScale: 0.12, // wstrząs strzałów (WeaponFx, window.__weapon3dCameraShake) → mag × to px
  shakeMaxPx: 16,
  shakeHz: 12,
  // Kopnięcie kadru od ciężkich strzałów gracza (2026-10-13, „feel strzelania”): sprężyna w px ekranu, impuls
  // WZDŁUŻ strzału — okręt na ekranie odskakuje w tył jak od odrzutu, kadr wraca z lekkim przerzutem. Tylko
  // grupa w ręku (wieże na auto mają wstrząs × 0,1 — poniżej progu) i broń ze `shake` ≥ weaponKickMin
  // (src/data/weapons.js: armata 6,5, Lanca L 9, Valkyrie 12, Yamato 20, Hexlance 14). 0 w weaponKickPerShake wyłącza.
  weaponKickMin: 5,         // wstrząs broni (pole shake), od którego strzał kopie kadrem
  weaponKickPerShake: 0.9,  // px szczytu kopnięcia na jednostkę shake ponad próg (Yamato: ~13 px)
  weaponKickShotMaxPx: 14,  // sufit jednego strzału
  weaponKickMaxPx: 16,      // sufit wychylenia (salwa 6 wież Yamato sumuje się do niego)
  weaponKickHz: 5,          // częstotliwość sprężyny
  weaponKickDamping: 0.55,  // tłumienie ζ (< 1; im bliżej 1, tym mniejszy przerzut)
  weaponKickSign: 1,        // 1 — kadr w stronę strzału (okręt na ekranie w tył); −1 — odwrotnie
  // Zoom startowy: kadłub zajmuje taki ułamek szerokości ekranu
  hullScreenFraction: 0.2,
  // Kop warpa (demo „Nurt”, createTripScene — liczby dema). 0 / 1 wyłącza człon.
  warpKickPx: 140,        // cofnięcie kamery przy skoku: 140 px × impuls(0,05 / 0,42 s) — szczyt ~96 px po 0,11 s (px przy kadrze 1080 wierszy)
  warpZoomOut: 0.55,      // zoom na czas ładowania i skoku (× zoom gracza); 1 = bez oddalenia
  warpZoomKick: 0.1,      // impuls zoomu przy skoku: × (1 − 0,1 · impuls(0,04 / 0,25 s))
  warpZoomExit: 0.1,      // impuls zoomu przy wyjściu: × (1 + 0,1 · impuls(0,03 / 0,18 s))
  warpZoomReturn: 1.4,    // s powrotu do zoomu gracza po wyjściu (easeOut³, liniowo w zoomie jak w demie)
  // Ujednolicony kadr skoku (demo „Pęd”, 2026-10-19): oddalenie liczy się od zoomu odniesienia (input.zoomRef —
  // domyślny zoom statku), nie od zoomu gracza; 1 — pełne, 0 — dawne (× zoom gracza). Działa przy warpZoomOut < 1.
  warpZoomUnify: 1,
  warpZoomUnifyHold: 1,   // s po zatrzymaniu (koniec rampy wyjścia), zanim kadr wróci do zoomu gracza
  // Kadr przylotu (ujednolicony zoom, wyjście — input.arrivalDist): bliski brzeg prawdziwej tarczy celu na tym ułamku
  // drogi od statku do krawędzi kadru przed dziobem; sprężyna logarytmu zoomu [1/s]. 0 w warpArrivalFill wyłącza.
  warpArrivalFill: 0.75,
  warpArrivalOmega: 3,
  // KADR PRZYLOTU Z CELEM (DECYZJE K1, 2026-10-26 — etap integracji soczewki świata): podłoga zoomu kadru przylotu
  // × zoomRef (wyjątek od limitu kadłuba tylko przy warpArrOn — cameraZoom.js: cameraZoomFloor; Atlas 1080p ~0,015),
  // trzymanie kadru po zatrzymaniu (koniec rampy i ślizgu) [s] i powrót do zoomu gracza smoothstep [s]. Przy wyjściu
  // statek się nie wysuwa, wyprzedzenie zostaje (każdy skok ma cel albo punkt końca — DECYZJE-2 T2).
  warpArrivalFloor: 0.07,
  warpArrivalHold: 1,
  warpArrivalReturn: 2,
  // Nowy skok w trakcie kadru przylotu (ładowanie kolejnego odcinka TRAVEL TO zaraz po ślizgu, ręczny skok): kadr przylotu
  // schodzi do kadru skoku smoothstep w tyle s (≈ ładowanie 0,8 s), podłoga zoomu trzyma do końca — zdjęcie w jednej
  // klatce dawało zoom ×15 w 2 klatkach (recenzja etapu 2, 2026-10-26).
  warpArrivalRelease: 0.8,
  warpChargeShakePx: 4,   // drżenie w drugiej połowie ładowania [px] (demo: 4 · smooth(0,5, 1, ładowanie))
  // Obrót kadru w skoku (stepCameraRigRoll — demo „Pęd”, 2026-10-19): sprężyna krytyczna kąta [1/s]
  // (90° w ~1 s) i ile sekund po zatrzymaniu kadr jeszcze trzyma kurs, zanim wróci do północy.
  warpRollOmega: 3.2,
  warpRollHold: 0.5,
  // Obrót kadru w skoku WARPA gracza (gra, port dema „Pęd” 2026-10-23 — input.omega): szybciej niż hipercruise, żeby kadr
  // stał już przy kopie (przy 3,2/s i kursie ~150° obrót trwał jeszcze sekundę lotu).
  warpJumpRollOmega: 5,
  // HIPERCRUISE v2 (2026-10-29, user: „za mocno drga” — input.hyper): kop kamery hipercruise'u jako lekkie pchnięcie,
  // nie wyrzut z tunelu — cofnięcie × hyperKickScale (140 → ~42 px), impulsy zoomu startu i wyjścia × hyperZoomPulse
  // (±10% → ±3%), drżenie rozruchu hyperChargeShakePx (zamiast warpChargeShakePx: 4 px przy 12 Hz przez 1–2 s).
  hyperKickScale: 0.3,
  hyperZoomPulse: 0.3,
  hyperChargeShakePx: 0,
  // KADR LOTU W SKOKU WARPA GRACZA (2026-10-29, user: „kamera jest za blisko na statek, trzeba ją oddalić, dopasować to tak,
  // żeby było spójne”): po kopie kadr odsuwa się od kadru ładowania (input.zoomRef — domyślny zoom statku) do kadru lotu
  // (input.zoomRefFar — warpJumpZoomRef: domyślny zoom statku × warpJumpFrame, z szerokości kadru najwyżej warpJumpAspect ×
  // wysokość, jak soczewka świata — worldLens.js: aspectMax), smoothstep w warpJumpFrameRise s; trzyma przez wyjście
  // i kadr przylotu. W locie statek ma ~8% wysokości kadru przy 16:9, 21:9 i 32:9 (dawniej ~20% przy 16:9, ~39% przy
  // 32:9 — zoom z szerokości). Ładowanie zostaje w kadrze ładowania: bramka ringu planety startu i decyzje wejścia soczewki
  // zapadają w kadrze sprawdzonym symulatorem (dalszy kadr ładowania trzymał Ziemię z ringiem poza soczewką przez 2,4 s
  // przelotu — warp-soczewka-sym S12). 0,4 — symulator jak przy dawnej kamerze na 16:9 / 21:9 / 32:9 (0,45–0,7: wyjście
  // przy Jowiszu S8 na 32:9 ponad P4). Hipercruise bez zmian (bez zoomRef — zoom gracza × warpZoomOut).
  warpJumpFrame: 0.4,
  warpJumpAspect: 16 / 9,   // 0 — z pełnej szerokości kadru (jak kadr ładowania)
  warpJumpFrameRise: 1.5,
  // wyprzedzenie w skoku warpa gracza (ułamek pół ekranu, zamiast mieszanki postaw navLead / combatLead — index.html:
  // rigIn.leadGain przy playerWarpCameraBusy): kotwica soczewki P0 stała przy każdej postawie; 0,35 = navLead, z którym
  // przechodzi symulator soczewki (0,22 — statek bliżej środka — dawało kop i wyjście ponad P4: S10 61 / 60, S8 65 / 60 px)
  warpJumpLead: 0.35
});

// Zakresy strojenia (sanityzacja wartości z konsoli i testów).
export const CAMERA_RIG_RANGES = Object.freeze({
  navLook: [0, 1],
  navLead: [0, 0.8],
  navOmega: [0.5, 20],
  leadSpeedRef: [0.02, 2],
  scoutLead: [0, 0.8],
  combatLook: [0, 1.2],
  combatLead: [0, 0.8],
  combatOmega: [0.5, 30],
  lookDeadZone: [0, 0.6],
  lookExponent: [0.5, 3],
  frameMargin: [0, 0.45],
  combatHold: [0, 30],
  combatEnterTime: [0.05, 5],
  combatExitTime: [0.05, 8],
  hostileRangeScale: [0, 3],
  lookAwayHold: [0, 30],
  lookAwayTau: [0.05, 10],
  shakeScale: [0, 3],
  weaponShakeScale: [0, 2],
  shakeMaxPx: [0, 80],
  shakeHz: [1, 40],
  weaponKickMin: [0, 40],
  weaponKickPerShake: [0, 4],
  weaponKickShotMaxPx: [0, 60],
  weaponKickMaxPx: [0, 80],
  weaponKickHz: [1, 20],
  weaponKickDamping: [0.1, 0.95],
  weaponKickSign: [-1, 1],
  hullScreenFraction: [0.03, 0.9],
  warpKickPx: [0, 400],
  warpZoomOut: [0.3, 1],
  warpZoomKick: [0, 0.3],
  warpZoomExit: [0, 0.3],
  warpZoomReturn: [0.2, 4],
  warpZoomUnify: [0, 1],
  warpZoomUnifyHold: [0, 5],
  warpArrivalFill: [0, 0.95],
  warpArrivalOmega: [0.5, 12],
  warpArrivalFloor: [0.01, 1],
  warpArrivalHold: [0, 5],
  warpArrivalReturn: [0.2, 6],
  warpArrivalRelease: [0.1, 3],
  warpChargeShakePx: [0, 16],
  warpRollOmega: [0.5, 12],
  warpRollHold: [0, 3],
  warpJumpRollOmega: [0.5, 12],
  hyperKickScale: [0, 1],
  hyperZoomPulse: [0, 1],
  hyperChargeShakePx: [0, 16],
  warpJumpFrame: [0.2, 1],
  warpJumpAspect: [0, 4],
  warpJumpFrameRise: [0.1, 6],
  warpJumpLead: [0, 0.8]
});

// Impulsy kopu warpa (s): narastanie i zanik — stałe dema (dema/warp-webgpu/scenes.js).
export const CAMERA_WARP_PULSES = Object.freeze({
  lagRise: 0.05, lagFall: 0.42,          // cofnięcie kamery (statek wyrywa się do przodu)
  kickZoomRise: 0.04, kickZoomFall: 0.25, // zoom −10% przy skoku
  exitZoomRise: 0.03, exitZoomFall: 0.18  // zoom +10% przy wyjściu
});
// Po tylu sekundach impuls jest zerem (lag: 140 · e^(−4 / 0,42) ≈ 0,01 px).
const WARP_PULSE_END = 4;
// Oddalanie: mnożnik zoomu idzie za celem najwyżej tyle na sekundę. Krzywa ładowania (0,8 s gry:
// do 0,84/s) przechodzi dokładnie, skok celu (np. powrót do kamery statku w skoku) to rampa ~0,3 s.
const WARP_ZOOM_OUT_RATE = 1.5;
// Kop w px przy kadrze tej wysokości (demo 1920×1080) — wyżej / niżej proporcjonalnie, jak wyprzedzenie.
const WARP_KICK_REF_H = 1080;
// Odstęp środka statku od pasa HUD (ułamek wysokości kadru) — input.insetTop / insetBottom.
const HUD_PAD = 0.04;

export const CAMERA_LOOK_MODES = Object.freeze(['auto', 'always', 'never']);

export function normalizeCameraLookMode(mode) {
  return CAMERA_LOOK_MODES.includes(mode) ? mode : 'auto';
}

// Opcja „Kop kamery przy warpie” (menu → Sterowanie, localStorage sc_camera_warp_kick):
// 'off' wyłącza cofnięcie kamery, impulsy i oddalenie zoomu warpa (wstrząsy zostają).
export const CAMERA_WARP_KICK_MODES = Object.freeze(['on', 'off']);

export function normalizeCameraWarpKickMode(mode) {
  return mode === 'off' ? 'off' : 'on';
}

function clamp(value, min, max) {
  return value < min ? min : (value > max ? max : value);
}

function finite(value, fallback) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

// Kopia strojenia z domyślnych + nadpisań (zapis panelu dev), przycięta do zakresów.
export function createCameraRigTune(overrides = null) {
  const tune = { ...CAMERA_RIG_DEFAULTS };
  if (overrides && typeof overrides === 'object') {
    for (const key of Object.keys(CAMERA_RIG_DEFAULTS)) {
      if (!Object.prototype.hasOwnProperty.call(overrides, key)) continue;
      const [min, max] = CAMERA_RIG_RANGES[key];
      tune[key] = clamp(finite(overrides[key], CAMERA_RIG_DEFAULTS[key]), min, max);
    }
  }
  return tune;
}

// Wspólne strojenie gry: czyta je render(); na żywo z konsoli — CameraRig.tune (index.html).
// Jeden obiekt w instancji modułu.
export const cameraRigTune = createCameraRigTune();

export function createCameraRig() {
  return {
    // Offset kamery względem statku w px ekranu (kamera przed statkiem): wynik riga = sprężyna
    // + kop warpa, w kadrze. Stan sprężyny (springX/Y) i jego prędkość (velX/Y) osobno — kop
    // idzie po sprężynie, nie przez nią.
    offsetX: 0,
    offsetY: 0,
    springX: 0,
    springY: 0,
    velX: 0,
    velY: 0,
    // Ostatni punkt patrzenia kursora, znormalizowany do pół ekranu (−1…1 na krawędzi).
    lookNX: 0,
    lookNY: 0,
    // Ile s kursor jest poza kanwą (input.lookAway).
    lookAwayT: 0,
    // Waga walki 0…1 (liniowa) i jej wygładzona postać używana do mieszania.
    combatRaw: 0,
    combat: 0,
    // Ile sekund jeszcze trzymać walkę bez nowych sygnałów.
    combatHoldLeft: 0,
    combatReason: '',
    // Do podglądu w panelu: skąd wziął się ostatni cel offsetu.
    targetX: 0,
    targetY: 0,
    // Kop warpa (stepCameraRigWarp). Wyjście na tę klatkę: człon log(zoom) dla sprężyny zoomu,
    // cofnięcie kamery wzdłuż kursu [px] i drżenie ładowania [px].
    warpZoomLog: 0,
    warpLagPx: 0,
    warpShakePx: 0,
    warpDirX: 1,
    warpDirY: 0,
    // Stan: zdarzenia automatu czekające na krok, wiek impulsów [s] (< 0 = brak), mnożnik zoomu
    // na czas skoku (1 = zoom gracza) i powrót po wyjściu (easeOut³ od warpRelFrom).
    warpKickPending: false,
    warpExitPending: false,
    warpKickAge: -1,
    warpExitAge: -1,
    // hipercruise v2 (input.hyper): zatrzask stanu (cofnięcie, drżenie rozruchu) i skala zapamiętana PER IMPULS w chwili
    // przyjęcia zdarzenia — kop / wyjście hipercruise'u przerwanego ładowaniem warpa nie bierze skali warpa
    warpHyper: false,
    warpKickHyper: false,
    warpExitHyper: false,
    warpHold: 1,
    warpRelFrom: 1,
    warpRelAge: -1,
    // Ujednolicony kadr skoku (input.zoomRef): waga 0…1 (1 — zoom liczony od zoomu odniesienia) i jej powrót do
    // zoomu gracza po zatrzymaniu (easeOut³ od warpUnifyFrom).
    warpUnifyW: 0,
    warpUnifyFrom: 0,
    warpUnifyRelAge: -1,
    // Kadr lotu (input.zoomRefFar): postęp odsuwania 0…1 (rośnie tylko w locie, smoothstep → waga) i zoom odniesienia tej
    // klatki [px CSS / j.] = zoomRef^(1 − waga) · zoomRefFar^waga (NaN — bez ujednolicenia) — czyta go soczewka świata
    // (index.html: rekord osi β, zoomRef / zoomJump).
    warpFarU: 0,
    warpZoomRef: NaN,
    // Kadr przylotu: zatrzaśnięty przy wyjściu, log zoomu kadru (sprężyna) i jego prędkość.
    warpArrOn: false,
    warpArrLog: 0,
    warpArrVel: 0,
    // K1: czas od zatrzymania po wyjściu z celem [s] (< 0 — statek jeszcze leci / brak), powrót wagi ujednolicenia
    // smoothstep (zamiast easeOut³) i podłoga zoomu kadru przylotu [px/j.] dla sprężyny zoomu (NaN — limit kadłuba).
    warpStopAge: -1,
    warpUnifySmooth: false,
    warpZoomFloor: NaN,
    // Zejście kadru przylotu przy nowym skoku [s] (< 0 — brak; warpArrivalRelease): człon przylotu × (1 − smoothstep).
    warpArrRelAge: -1,
    // Obrót kadru w skoku (stepCameraRigRoll): kąt [rad] dla kamery gry (`cam.roll` — src/3d/viewRoll.js)
    // i prędkość sprężyny.
    roll: 0,
    rollVel: 0,
    // Kotwica kadru skoku (nowy warp, DECYZJE M3): nominalny offset kamery [px ekranu] — sprężyna + reżyser kadru, BEZ
    // impulsu kopu warpa i BEZ wysunięcia statku przy wyjściu (wynik stepCameraRig obok offsetX / Y). Statek w kadrze
    // nominalnie w (−nominalX, −nominalY) px od środka; gra publikuje to do migawki (WORLD.WARP_ANCHOR_SX / SY).
    nominalX: 0,
    nominalY: 0
  };
}

// Sygnał walki: trzyma postawę walki przez `combatHold` s od teraz.
export function noteCameraRigCombat(rig, tune = CAMERA_RIG_DEFAULTS, reason = '') {
  if (!rig) return;
  const hold = Math.max(0, finite(tune.combatHold, CAMERA_RIG_DEFAULTS.combatHold));
  if (hold >= rig.combatHoldLeft) {
    rig.combatHoldLeft = hold;
    if (reason) rig.combatReason = reason;
  }
}

// Wielkość przesunięcia kursora (ułamek pół ekranu) z martwą strefą i krzywą.
// Bez górnego limitu — róg ekranu sięga dalej, kadr i tak przycina oś.
export function cameraLookMagnitude(r, deadZone, exponent) {
  const dz = clamp(finite(deadZone, 0), 0, 0.95);
  if (!(r > dz)) return 0;
  const t = (r - dz) / (1 - dz);
  const p = Math.max(0.05, finite(exponent, 1));
  return p === 1 ? t : Math.pow(t, p);
}

function smoothstep01(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

function easeOut3(t) {
  const u = 1 - clamp(t, 0, 1);
  return 1 - u * u * u;
}

function smoothRange(a, b, x) {
  return smoothstep01((x - a) / Math.max(1e-6, b - a));
}

/** Impuls 0 → 1 → 0 (demo: narasta w `rise`, gaśnie z czasem `fall`); szczyt po rise·ln((rise + fall) / rise). */
export function cameraWarpPulse(t, rise, fall) {
  return t <= 0 ? 0 : (1 - Math.exp(-t / rise)) * Math.exp(-t / fall);
}

// Jedna oś sprężyny krytycznej: x(t) = (x0 + (v0 + ωx0)t)·e^(−ωt), dokładnie
// dla stałego celu w obrębie kroku — przebieg nie zależy od FPS.
function springAxis(rig, posKey, velKey, target, omega, h) {
  const x0 = rig[posKey] - target;
  const v0 = rig[velKey];
  const decay = Math.exp(-omega * h);
  const k = v0 + omega * x0;
  rig[posKey] = target + (x0 + k * h) * decay;
  rig[velKey] = (v0 - k * omega * h) * decay;
}

// Krok kamery o `input.dt` s (czas klatki renderu).
// input:
//   viewW, viewH       — rozmiar kadru w px
//   mouseX, mouseY     — kursor w px kadru
//   lookFrozen         — true: trzymaj ostatni punkt patrzenia (kursor zajęty UI)
//   lookAway           — true: kursor poza kanwą — trzymaj lookAwayHold s, potem wróć do środka
//   lookEnabled        — false: kursor nie rusza kamerą (split-screen)
//   lookScale          — mnożnik zaglądania za kursorem (reżyser kadru: cameraDirector.lookScale), domyślnie 1
//   biasX, biasY       — przesunięcie środka kadru od reżysera kadru [px, po sprężynie, w kadrze]
//   insetTop, insetBottom — pasy kadru zasłonięte przez HUD [px]: środek statku zostaje poza nimi (+ HUD_PAD)
//   velX, velY         — prędkość prowadzonego okrętu (j/s), maxSpeed — jego v_max (Atlas: tryb napędu)
//   leadGain           — pełne wyprzedzenie (ułamek pół ekranu) zamiast mieszanki postaw (stery fregaty zwiadu:
//                        tune.scoutLead); brak / NaN — navLead ↔ combatLead wg wagi walki
//   mode               — 'auto' | 'always' | 'never' (opcja „Kamera za kursorem”)
//   holdDt             — czas gry tej klatki (0 w pauzie) — tyle schodzi z trzymania walki
// Zwraca rig (offsetX/offsetY w px: kamera = statek + offset / zoom).
export function stepCameraRig(rig, input, tune = CAMERA_RIG_DEFAULTS) {
  const h = Math.max(0, finite(input.dt, 0));
  const halfW = Math.max(1, finite(input.viewW, 1) * 0.5);
  const halfH = Math.max(1, finite(input.viewH, 1) * 0.5);
  const mode = normalizeCameraLookMode(input.mode);

  // --- Waga walki ---
  const holdDt = Math.max(0, finite(input.holdDt, h));
  rig.combatHoldLeft = Math.max(0, rig.combatHoldLeft - holdDt);
  const combatTarget = mode === 'always' ? 1 : (mode === 'never' ? 0 : (rig.combatHoldLeft > 0 ? 1 : 0));
  if (rig.combatRaw < combatTarget) {
    rig.combatRaw = Math.min(combatTarget, rig.combatRaw + h / Math.max(1e-3, tune.combatEnterTime));
  } else if (rig.combatRaw > combatTarget) {
    rig.combatRaw = Math.max(combatTarget, rig.combatRaw - h / Math.max(1e-3, tune.combatExitTime));
  }
  const w = smoothstep01(rig.combatRaw);
  rig.combat = w;

  // --- Punkt patrzenia kursora ---
  if (input.lookEnabled === false) {
    rig.lookNX = 0;
    rig.lookNY = 0;
    rig.lookAwayT = 0;
  } else if (input.lookFrozen) {
    rig.lookAwayT = 0;
  } else if (input.lookAway) {
    rig.lookAwayT += h;
    if (rig.lookAwayT > finite(tune.lookAwayHold, 2.5)) {
      const k = Math.exp(-h / Math.max(0.05, finite(tune.lookAwayTau, 1.2)));
      rig.lookNX *= k;
      rig.lookNY *= k;
    }
  } else {
    rig.lookAwayT = 0;
    rig.lookNX = clamp((finite(input.mouseX, halfW) - halfW) / halfW, -1.5, 1.5);
    rig.lookNY = clamp((finite(input.mouseY, halfH) - halfH) / halfH, -1.5, 1.5);
  }
  const lookScale = clamp(finite(input.lookScale, 1), 0, 1);
  const lookGain = (tune.navLook + (tune.combatLook - tune.navLook) * w) * lookScale;
  let lookX = 0;
  let lookY = 0;
  // Math.sqrt, nie Math.hypot — ten alokuje w V8 (pułapka z zadania 17), a krok idzie co klatkę.
  const r = Math.sqrt(rig.lookNX * rig.lookNX + rig.lookNY * rig.lookNY);
  if (lookGain > 0 && r > 1e-6) {
    const mag = cameraLookMagnitude(r, tune.lookDeadZone, tune.lookExponent) * lookGain;
    lookX = (rig.lookNX / r) * mag * halfW;
    lookY = (rig.lookNY / r) * mag * halfH;
  }

  // --- Wyprzedzenie z prędkości ---
  const vx = finite(input.velX, 0);
  const vy = finite(input.velY, 0);
  const speed = Math.sqrt(vx * vx + vy * vy);
  const maxSpeed = Math.max(1, finite(input.maxSpeed, 1));
  const leadOverride = Number(input.leadGain);
  const leadGain = Number.isFinite(leadOverride)
    ? Math.max(0, leadOverride)
    : tune.navLead + (tune.combatLead - tune.navLead) * w;
  let leadX = 0;
  let leadY = 0;
  if (speed > 1e-3 && leadGain > 0) {
    // W px ekranu, bez zoomu: zoom w locie nie przesuwa statku po ekranie.
    const vRef = Math.max(1e-3, finite(tune.leadSpeedRef, CAMERA_RIG_DEFAULTS.leadSpeedRef)) * maxSpeed;
    const s = (1 - Math.exp(-speed / vRef)) * leadGain;
    leadX = (vx / speed) * s * halfW;
    leadY = (vy / speed) * s * halfH;
  }

  // --- Cel w kadrze ---
  const margin = clamp(finite(tune.frameMargin, 0), 0, 0.49);
  const maxX = halfW * 2 * (0.5 - margin);
  // Pionowo asymetrycznie: środek statku nie wchodzi pod panel celu misji u góry ani pod kopułę radaru u dołu
  // (offsetY > 0 — statek nad środkiem kadru). Bez pasów HUD — symetrycznie jak dawniej.
  const marginPx = halfH * 2 * margin;
  const padPx = halfH * 2 * HUD_PAD;
  const maxYUp = Math.max(0, halfH - Math.max(marginPx, finite(input.insetTop, 0) + padPx));
  const maxYDown = Math.max(0, halfH - Math.max(marginPx, finite(input.insetBottom, 0) + padPx));
  const targetX = clamp(lookX + leadX, -maxX, maxX);
  const targetY = clamp(lookY + leadY, -maxYDown, maxYUp);
  rig.targetX = targetX;
  rig.targetY = targetY;

  // --- Sprężyna ---
  const omega = Math.max(0.05, tune.navOmega + (tune.combatOmega - tune.navOmega) * w);
  if (h > 0) {
    springAxis(rig, 'springX', 'velX', targetX, omega, h);
    springAxis(rig, 'springY', 'velY', targetY, omega, h);
  }
  // Gwarancja kadru także w trakcie ruchu (przestrzał z rozpędu, zmiana okna).
  if (rig.springX > maxX) { rig.springX = maxX; if (rig.velX > 0) rig.velX = 0; }
  else if (rig.springX < -maxX) { rig.springX = -maxX; if (rig.velX < 0) rig.velX = 0; }
  if (rig.springY > maxYUp) { rig.springY = maxYUp; if (rig.velY > 0) rig.velY = 0; }
  else if (rig.springY < -maxYDown) { rig.springY = -maxYDown; if (rig.velY < 0) rig.velY = 0; }

  // --- Kop warpa: kamera cofa się wzdłuż kursu (statek wyrywa się do przodu), PO sprężynie —
  // impuls ma kształt z dema (sprężyna ω 3–8/s zjadłaby szczyt po 0,11 s). Kadr pilnuje sumy.
  // Px dema przy 1080 wierszach — w innym kadrze proporcjonalnie (jak wyprzedzenie).
  const wdx = finite(rig.warpDirX, 0);
  const wdy = finite(rig.warpDirY, 0);
  const lag = finite(rig.warpLagPx, 0) * (halfH * 2 / WARP_KICK_REF_H);
  // Reżyser kadru (cameraDirector.js): przesunięcie ku bitwie — już wygładzone, dokładane po sprężynie; kadr
  // statku pilnuje suma.
  const bx = finite(input.biasX, 0);
  const by = finite(input.biasY, 0);
  rig.offsetX = clamp(rig.springX - wdx * lag + bx, -maxX, maxX);
  rig.offsetY = clamp(rig.springY - wdy * lag + by, -maxYDown, maxYUp);
  // Kotwica kadru skoku: to samo bez kopu (createCameraRig: nominalX / Y).
  rig.nominalX = clamp(rig.springX + bx, -maxX, maxX);
  rig.nominalY = clamp(rig.springY + by, -maxYDown, maxYUp);
  return rig;
}

// Zdarzenie automatu warpa gracza (index.html: engageWarp → 'kick', exitWarp → 'exit'). Rozgrywka
// tylko zgłasza — impuls rusza w najbliższym stepCameraRigWarp (czas gry, raz na klatkę).
export function noteCameraRigWarp(rig, event) {
  if (!rig) return;
  if (event === 'kick') rig.warpKickPending = true;
  else if (event === 'exit') rig.warpExitPending = true;
}

// Krok kopu warpa o `input.dt` s CZASU GRY (0 w pauzie — oś stoi), raz na klatkę renderu PRZED
// zoomem (updateCameraZoom bierze warpZoomLog) i rigiem (stepCameraRig bierze warpLagPx).
// input:
//   dt              — czas gry tej klatki
//   state, charge   — automat warpa gracza: 'idle' | 'charging' | 'active', ładowanie 0..1
//   dirX, dirY      — kurs skoku (jednostkowy; świat = ekran, y w dół)
//   enabled         — opcja „Kop kamery przy warpie” i kamera statku; false: zdarzenia przepadają,
//                     oddalenie wraca do zoomu gracza (rozpoczęte impulsy dobiegają końca)
//   suspend         — zoom prowadzi przejście kamery (fokus stacji / edytor): kop znika od razu
//                     (przejście startuje z zoomu na ekranie, więc bez skoku)
//   exitAge         — wiek rampy wyjścia [s] (< 0: brak), exitSlow / exitHalt — koniec zwolnienia
//                     i zatrzymanie (warpDrive.js: createWarpExitRamp)
//   rulon           — (dawne) ignorowane: styl 'rulon' usunięty (sprzątanie S1, 2026-10-26) — w ładowaniu i locie
//                     zawsze zwykłe wyprzedzenie (index.html podaje jeszcze `warpRulonEnabled(…)` = false)
//   zoomRef, zoomBase — UJEDNOLICONY KADR SKOKU (user 2026-10-19: „na przybliżonej kamerze największe skoki, na
//                     oddalonej w miarę ok — może ujednolicić kamerę na czas warpa”): zoom odniesienia (domyślny zoom
//                     statku — defaultShipZoom) i zoom gracza; w skoku kadr = zoomRef × warpZoomOut niezależnie od
//                     zoomu gracza (soczewka świata, kop i przejścia wyglądają zawsze jak przy zoomie domyślnym), wejście
//                     i powrót tą samą krzywą co oddalenie. Bez nich (albo warpZoomUnify 0) — oddalenie × zoom gracza.
//   zoomRefFar      — KADR LOTU (2026-10-29): zoom odniesienia lotu (warpJumpZoomRef); w locie odniesienie przechodzi
//                     do niego w warpJumpFrameRise s (rig.warpFarU), trzyma przez wyjście i kadr przylotu, wraca z wagą
//                     ujednolicenia; podłoga K1 zostaje z zoomRef. Bez niego (≤ 0) — kadr skoku z zoomRef jak dawniej.
//   arriving        — statek po rampie wyjścia wciąż dolatuje (ślizg z pędem): ujednolicony kadr trzyma się do końca
//                     ślizgu (powrót do zoomu gracza dopiero po nim — cel przylotu zostaje w kadrze)
//   arrivalDist, viewW, viewH — KADR PRZYLOTU (user 2026-10-19: „przy zoomie stałym statek najpierw hamuje, a planeta
//                     powiększa się potem — opóźniona; przy oddalonej kamerze OK”): odległość statku od bliskiego brzegu
//                     tarczy celu [j.] (< 0 — brak celu) i kadr [px]. Od wyjścia ujednolicony zoom nie jest większy niż
//                     ten, przy którym brzeg leży na warpArrivalFill drogi do krawędzi kadru przed dziobem — kamera
//                     odsuwa się w zwolnieniu (sprężyna warpArrivalOmega), planeta rośnie razem z hamowaniem i dolotem
//                     (soczewka świata oddaje ją w trakcie hamowania), przy zatrzymaniu kadr wraca do zoomu odniesienia
//                     (hipercruise gracza karmi te same stany — index.html: updateCameraWarpKick, E5 2026-10-22)
//   arrivalDepthK   — cel na tle (planety bez ringu, z = −50 000): głębokość / ogniskowa w px CSS (warpArrivalDepthK —
//                     src/render/warpArrivalFrame.js); 0 — płaszczyzna gry. Kadr przylotu liczy brzeg PRAWDZIWEGO obrazu.
//   K1 (DECYZJE, etap integracji soczewki świata 2026-10-26) — wyjście z celem (arrivalDist ≥ 0; gra podaje go przy
//                     KAŻDYM skoku warpa — ciało celu albo punkt końca: punkt w próżni, skok awaryjny, DECYZJE-2 T2): statek
//                     się nie wysuwa, wyprzedzenie zostaje; kadr przylotu trzymany do zatrzymania (koniec rampy i ślizgu)
//                     + warpArrivalHold s, potem powrót do zoomu gracza smoothstep w warpArrivalReturn s; podłoga zoomu
//                     warpArrivalFloor × zoomRef (rig.warpZoomFloor → camera.zoomImpulseMin — cameraZoom.js). Bez celu
//                     (arrivalDist < 0 — hipercruise, demo) kadru przylotu nie ma; wysunięcia statku nie ma nigdy. Nowe
//                     ładowanie przy zatrzaśniętym kadrze — zejście do kadru skoku smoothstep w warpArrivalRelease s
//                     (rig.warpArrRelAge), podłoga trzyma do końca zejścia.
// Wynik w rig: warpZoomLog (człon log(zoom)), warpLagPx, warpShakePx, warpDirX/Y, warpZoomFloor.
export function stepCameraRigWarp(rig, input, tune = CAMERA_RIG_DEFAULTS) {
  const dt = Math.max(0, finite(input.dt, 0));
  const on = input.enabled !== false;
  const P = CAMERA_WARP_PULSES;
  if (input.suspend === true) {
    rig.warpKickPending = false;
    rig.warpExitPending = false;
    rig.warpKickAge = -1;
    rig.warpExitAge = -1;
    rig.warpKickHyper = false;
    rig.warpExitHyper = false;
    rig.warpHold = 1;
    rig.warpRelAge = -1;
    rig.warpUnifyW = 0;
    rig.warpUnifyRelAge = -1;
    rig.warpFarU = 0;
    rig.warpZoomRef = NaN;
    rig.warpArrOn = false;
    rig.warpArrRelAge = -1;
    rig.warpStopAge = -1;
    rig.warpZoomFloor = NaN;
    rig.warpZoomLog = 0;
    rig.warpLagPx = 0;
    rig.warpShakePx = 0;
    return rig;
  }

  // Wiek impulsów, potem nowe zdarzenia (przy wyłączonym kopie przepadają). Klatka zdarzenia ma
  // wiek 0 — jak efekty warpa „Nurt” (player.js: kickT / exitT = czas klatki, w której automat
  // pierwszy raz pokazał skok / wyjście), więc kamera i efekt idą w tym samym czasie.
  if (rig.warpKickAge >= 0) { rig.warpKickAge += dt; if (rig.warpKickAge > WARP_PULSE_END) rig.warpKickAge = -1; }
  if (rig.warpExitAge >= 0) { rig.warpExitAge += dt; if (rig.warpExitAge > WARP_PULSE_END) rig.warpExitAge = -1; }
  if (rig.warpKickPending) {
    rig.warpKickPending = false;
    if (on) { rig.warpKickAge = 0; rig.warpKickHyper = input.hyper === true; }
  }
  if (rig.warpExitPending) {
    rig.warpExitPending = false;
    // wyjście: zatrzask z poprzedniej klatki (lot hipercruise'u) — ta klatka mogła już przejść w ładowanie warpa
    if (on) { rig.warpExitAge = 0; rig.warpExitHyper = rig.warpHyper === true; }
  }

  // Kurs (cofnięcie kamery idzie wzdłuż niego).
  const dx = finite(input.dirX, 0);
  const dy = finite(input.dirY, 0);
  const dl = Math.sqrt(dx * dx + dy * dy);
  if (dl > 1e-6) { rig.warpDirX = dx / dl; rig.warpDirY = dy / dl; }

  // Oddalenie na czas ładowania i skoku: mnożnik zoomu liniowo jak `zf` dema — ładowanie
  // lerp(1, warpZoomOut, smoothstep(ładowanie)), skok warpZoomOut, poza nimi 1 (zoom gracza).
  const state = input.state;
  const charge = clamp(finite(input.charge, 0), 0, 1);
  const zoomOut = clamp(finite(tune.warpZoomOut, 1), 0.05, 1);
  let target = 1;
  const exitAge = finite(input.exitAge, -1);
  const exitSlow = Math.max(0.05, finite(input.exitSlow, WARP_EXIT.slow));
  const exitHalt = Math.max(exitSlow, finite(input.exitHalt, exitSlow));
  if (on) {
    if (state === 'active') target = zoomOut;
    else if (state === 'charging') target = 1 + (zoomOut - 1) * smoothstep01(charge);
    // Wyjście: oddalenie zostaje do końca zwolnienia (demo: zoom wraca od wlotu).
    else if (exitAge >= 0 && exitAge < exitSlow) target = Math.min(rig.warpHold, zoomOut);
  }
  // Ładowanie, lot i wyjście: zwykłe wyprzedzenie (dawny środek lejka rulonu usunięty — jeden warp; dawne wysunięcie
  // statku przy wyjściu swobodnego skoku usunięte — DECYZJE-2 T2: każdy skok ma cel albo punkt końca, kadr przylotu
  // liczy krawędź od nominalnego miejsca statku).
  const arrDist = finite(input.arrivalDist, -1);
  if (target < rig.warpHold - 1e-9) {
    // oddalanie: za celem z limitem tempa (ładowanie — po krzywej dema, skok celu — rampa)
    rig.warpHold = Math.max(target, rig.warpHold - WARP_ZOOM_OUT_RATE * dt);
    rig.warpRelAge = -1;
  } else if (target > rig.warpHold + 1e-9 || rig.warpRelAge >= 0) {
    // powrót do zoomu gracza: easeOut³ w warpZoomReturn s od chwili rozpoczęcia (demo: wyjście
    // lerp(0,55, 1, easeOut³(t / 1,4))); cel czytany co klatkę — jego zmiana nie daje skoku
    // klatka rozpoczęcia ma wiek 0 (jak impuls wyjścia)
    if (rig.warpRelAge < 0) { rig.warpRelAge = 0; rig.warpRelFrom = rig.warpHold; }
    else rig.warpRelAge += dt;
    const u = easeOut3(rig.warpRelAge / Math.max(0.05, finite(tune.warpZoomReturn, 1.4)));
    rig.warpHold = rig.warpRelFrom + (target - rig.warpRelFrom) * u;
    if (u >= 1) { rig.warpHold = target; rig.warpRelAge = -1; }
  }

  // Impulsy: zoom −10% przy skoku, +10% przy wyjściu; cofnięcie kamery przy skoku. Hipercruise v2 (input.hyper, zatrzask
  // z ładowania i lotu): lekkie pchnięcie — impulsy × hyperZoomPulse, cofnięcie × hyperKickScale, drżenie rozruchu
  // hyperChargeShakePx.
  if (state === 'charging' || state === 'active' || input.hyper === true) rig.warpHyper = input.hyper === true;
  const hyperK = rig.warpHyper === true;
  const hyperPulse = clamp(finite(tune.hyperZoomPulse, 1), 0, 1);
  const kickZoom = rig.warpKickAge >= 0 ? cameraWarpPulse(rig.warpKickAge, P.kickZoomRise, P.kickZoomFall) : 0;
  const exitZoom = rig.warpExitAge >= 0 ? cameraWarpPulse(rig.warpExitAge, P.exitZoomRise, P.exitZoomFall) : 0;
  const f = rig.warpHold
    * (1 - finite(tune.warpZoomKick, 0) * (rig.warpKickHyper ? hyperPulse : 1) * kickZoom)
    * (1 + finite(tune.warpZoomExit, 0) * (rig.warpExitHyper ? hyperPulse : 1) * exitZoom);
  rig.warpZoomLog = f > 0 && f !== 1 ? Math.log(Math.max(1e-3, f)) : 0;
  // Ujednolicony kadr: waga wchodzi z oddaleniem (postęp warpHold 1 → warpZoomOut), trzyma przez skok i przylot do
  // zatrzymania + warpZoomUnifyHold s (zoom wraca od wlotu do zoomRef — przylot jak przy zoomie domyślnym), potem
  // wraca do zoomu gracza (easeOut³ w warpZoomReturn s). Zoom = zoomBase × warpHold × (zoomRef / zoomBase)^waga —
  // przy pełnej wadze zoom gracza zmieniany w skoku kadru nie rusza.
  const span = 1 - zoomOut;
  // K1: zatrzymanie po wyjściu z celem (koniec rampy i ślizgu z pędem) — kadr przylotu trzyma się warpArrivalHold s po nim.
  const moving = state === 'charging' || state === 'active' || input.arriving === true
    || (exitAge >= 0 && exitAge < exitHalt);
  if (moving) rig.warpStopAge = -1;
  else if (rig.warpStopAge >= 0) rig.warpStopAge += dt;
  else if (rig.warpArrOn) rig.warpStopAge = 0;
  const arrHold = rig.warpArrOn && rig.warpStopAge >= 0 && rig.warpStopAge < Math.max(0, finite(tune.warpArrivalHold, 1));
  const inJump = on && (moving || arrHold
    || (exitAge >= 0 && exitAge < exitHalt + Math.max(0, finite(tune.warpZoomUnifyHold, 1))));
  if (inJump && span > 1e-3) {
    rig.warpUnifyW = Math.max(rig.warpUnifyW, clamp((1 - rig.warpHold) / span, 0, 1));
    rig.warpUnifyRelAge = -1;
  } else if (rig.warpUnifyW > 0) {
    // Powrót do zoomu gracza: po kadrze przylotu (K1) smoothstep w warpArrivalReturn s (bez największego nachylenia na
    // starcie — easeOut³ dawał 7,5% zoomu na klatkę), bez kadru przylotu (hipercruise) — easeOut³ w warpZoomReturn s.
    if (rig.warpUnifyRelAge < 0) { rig.warpUnifyRelAge = 0; rig.warpUnifyFrom = rig.warpUnifyW; rig.warpUnifySmooth = rig.warpArrOn; }
    else rig.warpUnifyRelAge += dt;
    const u = rig.warpUnifySmooth
      ? smoothRange(0, Math.max(0.05, finite(tune.warpArrivalReturn, 2)), rig.warpUnifyRelAge)
      : easeOut3(rig.warpUnifyRelAge / Math.max(0.05, finite(tune.warpZoomReturn, 1.4)));
    rig.warpUnifyW = rig.warpUnifyFrom * (1 - u);
    if (u >= 1) { rig.warpUnifyW = 0; rig.warpUnifyRelAge = -1; }
  }
  // Kadr lotu: odsuwanie tylko w locie (ładowanie — kadr ładowania: bramka ringu i decyzje wejścia soczewki), trzymanie
  // przez wyjście i kadr przylotu, koniec razem z wagą ujednolicenia (nowe ładowanie przy niezerowym postępie go trzyma —
  // bez pompowania zoomu między odcinkami TRAVEL TO).
  const zRefCharge = finite(input.zoomRef, 0);
  const zFar = finite(input.zoomRefFar, 0);
  if (!(zFar > 0) || !(zRefCharge > 0) || !(rig.warpUnifyW > 0)) rig.warpFarU = 0;
  else if (on && state === 'active') {
    rig.warpFarU = Math.min(1, rig.warpFarU + dt / Math.max(0.05, finite(tune.warpJumpFrameRise, 1.5)));
  }
  const farW = smoothstep01(rig.warpFarU);
  const zRef = farW > 0 ? zRefCharge * Math.exp(farW * Math.log(zFar / zRefCharge)) : zRefCharge;
  const zBase = finite(input.zoomBase, 0);
  const unify = clamp(finite(tune.warpZoomUnify, 0), 0, 1);
  const unifyOk = unify > 0 && zRef > 0 && zBase > 0;
  rig.warpZoomRef = unifyOk ? zRef : NaN;
  // Kadr przylotu: zatrzask od wyjścia (rampa albo ślizg) do końca powrotu wagi ujednolicenia, nowy skok go zdejmuje.
  // Sprężyna prowadzi log zoomu, przy którym bliski brzeg PRAWDZIWEGO obrazu celu leży na `warpArrivalFill` drogi od
  // statku do krawędzi kadru przed dziobem (statek na ekranie = środek − offset riga, kurs w osiach ekranu; cel na tle —
  // perspektywa i paralaksa: input.arrivalDepthK) — src/render/warpArrivalFrame.js, ta sama funkcja co podgląd celu
  // w soczewce świata; kadr skoku bierze miękkie minimum z nim (kamera tylko się odsuwa). Start sprężyny nad kadrem
  // skoku — zatrzask bez skoku zoomu.
  const B = Math.log(Math.max(1e-9, zRef)) + rig.warpZoomLog;
  const fill = clamp(finite(tune.warpArrivalFill, 0), 0, 0.95);
  const vw = finite(input.viewW, 0);
  const vh = finite(input.viewH, 0);
  // Nowy skok (ładowanie) przy zatrzaśniętym kadrze przylotu: kadr przylotu nie znika w jednej klatce — człon przylotu
  // schodzi do kadru skoku smoothstep w warpArrivalRelease s (sprężyna kadru stoi), podłoga zoomu trzyma do końca zejścia
  // (zdjęcie w jednej klatce: zoom ×15 w 2 klatkach, a przycięcie do limitu kadłuba nadpisywało zoom gracza). Zejście raz
  // rozpoczęte biegnie do końca (przerwane ładowanie go nie cofa).
  const jumping = state === 'charging' || state === 'active';
  const relT = Math.max(0.05, finite(tune.warpArrivalRelease, 0.8));
  if (rig.warpArrRelAge >= 0) rig.warpArrRelAge += dt;
  else if (rig.warpArrOn && jumping) rig.warpArrRelAge = 0;
  if (!unifyOk || !(rig.warpUnifyW > 0) || rig.warpArrRelAge >= relT || (jumping && !(rig.warpArrRelAge >= 0))) {
    rig.warpArrOn = false;
    rig.warpArrRelAge = -1;
  } else if (!rig.warpArrOn && !jumping && on && fill > 0 && arrDist >= 0 && vw > 0 && vh > 0
    && (exitAge >= 0 || input.arriving === true)) {
    rig.warpArrOn = true;
    rig.warpArrRelAge = -1;
    rig.warpArrLog = B + 0.3;
    rig.warpArrVel = 0;
  }
  if (!rig.warpArrOn) rig.warpStopAge = -1;
  let arrive = 0;
  if (rig.warpArrOn) {
    if (rig.warpArrRelAge < 0 && arrDist >= 0 && vw > 0 && vh > 0) {
      const edge = warpViewEdgePx(rig.warpDirX, rig.warpDirY, vw * 0.5, vh * 0.5, -rig.offsetX, -rig.offsetY);
      const ce = warpViewEdgePx(rig.warpDirX, rig.warpDirY, vw * 0.5, vh * 0.5, 0, 0);
      const target = Math.log(warpArrivalZoom(edge, arrDist, fill, finite(input.arrivalDepthK, 0), ce));
      // Odsuwanie łagodne (ω), dosuwanie za dolotem 3× szybciej — inaczej kamera zostaje w ślizgu ~25% za kadrem
      // i część wzrostu planety przechodzi na czas po zatrzymaniu.
      const omega = Math.max(0.1, finite(tune.warpArrivalOmega, 3)) * (target > rig.warpArrLog ? 3 : 1);
      springAxis(rig, 'warpArrLog', 'warpArrVel', target, omega, dt);
    }
    arrive = warpArrivalSoftMin(rig.warpArrLog - B, WARP_ARRIVAL_FRAME.soft);
    if (rig.warpArrRelAge >= 0) arrive *= 1 - smoothRange(0, relT, rig.warpArrRelAge);
  }
  if (unifyOk && rig.warpUnifyW > 0) {
    rig.warpZoomLog += rig.warpUnifyW * unify * (Math.log(zRef / zBase) + arrive);
  }
  // Podłoga zoomu kadru przylotu (K1): cel przy przylocie potrzebuje kadru dalszego niż limit kadłuba (Atlas 0,035 —
  // przy 1080p kadr przylotu do Marsa ~0,019); wyjątek tylko przy zatrzaśniętym kadrze przylotu (cameraZoom.js).
  // (podłoga z kadru ładowania — bez zmian przy dalszym kadrze lotu)
  rig.warpZoomFloor = rig.warpArrOn && zRefCharge > 0
    ? zRefCharge * clamp(finite(tune.warpArrivalFloor, 0.07), 0.001, 1) : NaN;
  rig.warpLagPx = rig.warpKickAge >= 0
    ? Math.max(0, finite(tune.warpKickPx, 0)) * (rig.warpKickHyper ? clamp(finite(tune.hyperKickScale, 1), 0, 1) : 1)
      * cameraWarpPulse(rig.warpKickAge, P.lagRise, P.lagFall)
    : 0;
  // Drżenie w drugiej połowie ładowania (wstrząs kopu i wyjścia to camera.addShake — warp „Nurt”).
  rig.warpShakePx = on && state === 'charging'
    ? Math.max(0, finite(hyperK ? tune.hyperChargeShakePx : tune.warpChargeShakePx, 0)) * smoothstep01((charge - 0.5) / 0.5)
    : 0;
  return rig;
}

// Kąt do przedziału (−π, π].
function wrapPi(a) {
  const t = a - Math.PI * 2 * Math.floor((a + Math.PI) / (Math.PI * 2));
  return t <= -Math.PI ? t + Math.PI * 2 : t;
}

export const CAMERA_WARP_ROLL_MODES = Object.freeze(['up', 'right', 'off']);

// Opcja „Kamera w hipercruisie” (menu → Sterowanie, localStorage sc_camera_hyper_roll; 2026-10-23, zgłoszenie
// użytkownika: „odpalenie hipercruise = przestawienie kamery za statkiem”): 'up' — kadr kursem w górę (domyślnie),
// 'off' — północ w górę jak w zwykłym locie; 'right' (kurs w prawo) tylko z adresu `?hcKamera=right` (A/B).
export function normalizeCameraHyperRollMode(mode) {
  return CAMERA_WARP_ROLL_MODES.includes(mode) ? mode : 'up';
}

// OBRÓT KADRU W SKOKU (user 2026-10-19: „obracajmy kamerę na czas warpu w kierunku lotu — możemy wtedy lepiej
// bawić się tym, co jest przed nami”; demo „Pęd”, dema/warp-ped.html). Od startu ładowania do `warpRollHold` s po
// zatrzymaniu na rampie wyjścia kadr obraca się KURSEM W GÓRĘ ekranu (mode 'up': roll = kurs + π/2; 'right' — kurs
// w prawo, wzdłuż dłuższego boku kadru: roll = kurs; 'off' — bez obrotu), potem wraca do północy (roll 0).
// Sprężyna krytyczna na kącie (`warpRollOmega`), najkrótszą drogą, dokładna w kroku — nie zależy od FPS.
// input: dt (czas gry tej klatki; w pauzie 0 — stoi), state ('idle' | 'charging' | 'active'), dirX, dirY (kurs skoku),
//        exitAge, exitHalt (rampa wyjścia — jak stepCameraRigWarp), arriving (ślizg z pędem po rampie — kurs trzymany
//        do końca ślizgu), hold (kurs trzymany — np. hamowanie wyjścia z hipercruise'u w grze, 2026-10-23; po nim
//        wołający podaje exitAge od końca hamowania z exitHalt 0), enabled (kamera statku), mode, omega (opcjonalnie —
//        sprężyna tego wejścia [1/s]; warp gracza w grze: warpJumpRollOmega).
// Wynik: rig.roll [rad] — kamera gry `cam.roll` (src/3d/viewRoll.js: ekran = R(−roll)·(świat − kamera)). Rig
// liczy wyprzedzenie i kop w osiach EKRANU: wołający obraca prędkość i kurs o −roll, a offset o +roll.
export function stepCameraRigRoll(rig, input, tune = CAMERA_RIG_DEFAULTS) {
  const dt = Math.max(0, finite(input.dt, 0));
  const mode = CAMERA_WARP_ROLL_MODES.includes(input.mode) ? input.mode : 'up';
  const exitAge = finite(input.exitAge, -1);
  const inWarp = input.state === 'charging' || input.state === 'active' || input.arriving === true || input.hold === true
    || (exitAge >= 0 && exitAge < finite(input.exitHalt, 0) + finite(tune.warpRollHold, 0.5));
  const on = input.enabled !== false && mode !== 'off' && inWarp;
  let target = 0;
  if (on) {
    const course = Math.atan2(finite(input.dirY, 0), finite(input.dirX, 1));
    target = mode === 'right' ? course : course + Math.PI * 0.5;
  }
  const cur = finite(rig.roll, 0);
  rig.rollVel = finite(rig.rollVel, 0);
  // input.omega — sprężyna tego wejścia (warp gracza: warpJumpRollOmega), inaczej warpRollOmega strojenia.
  const omega = finite(input.omega, 0) > 0 ? input.omega : finite(tune.warpRollOmega, 3.2);
  springAxis(rig, 'roll', 'rollVel', cur + wrapPi(target - cur), Math.max(0.1, omega), dt);
  // Kąt bez narastania (pełne obroty niewidoczne); po powrocie dokładne zero — kadr osiami świata jak dawniej.
  if (Math.abs(rig.roll) > Math.PI) rig.roll = wrapPi(rig.roll);
  if (!on && Math.abs(rig.roll) < 1e-4 && Math.abs(rig.rollVel) < 1e-3) {
    rig.roll = 0;
    rig.rollVel = 0;
  }
  return rig;
}

// Próba szerokiego ringu. Przy punkcie dolotu z góry zablokowany kadr patrzy na Ziemię pod zwykłym kątem 40°.
// Po oddaleniu o połowę wysokości przylotu wraca do północy. Zasięg nie sięga bramy ani pokładu.
export function azymutPanoramyRingu(p, x, y, z, az) {
  const d2 = (x - p.x) ** 2 + (y - p.y) ** 2 + (z - p.z) ** 2;
  if (d2 >= .25 * p.z * p.z) return az;
  const w = Math.min(1, (.5 - Math.sqrt(d2) / p.z) / .4);
  return az + wrapPi(p.kurs - Math.PI / 2 - az * Math.PI / 180) * (180 / Math.PI) * w*w*(3 - 2*w);
}

// Prowadzenie w ringu. Cel przesuwamy w górę świata zamiast wyprzedzać
// prędkością wzdłuż ekranu (przy niskim oku takie wyprzedzenie przebija strop).
// r.kierunek w radianach sceny, az / kat w stopniach kamery perspektywy.
export function stepCameraRigRing(r, dt, zoom, viewH, fov, tilt, battle, snap) {
  const w = r.sila, low = r.ciasno, turn = r.skret;
  const k = snap ? 1 : 1 - Math.exp(-dt * 7);
  const deg = 180 / Math.PI;
  if (w === 1 || !r.w) r.axis = wrapPi(r.kierunek);
  else if (w > 0) r.axis += wrapPi(r.kierunek - r.axis);
  const delta = wrapPi(r.axis * w - r.az / deg) * deg;
  r.az += snap ? delta : clamp(delta * (1 - Math.exp(-dt * 10)), -160 * dt, 160 * dt);
  // Kółko zmienia wielkość kadru w granicach prześwitu. Zachowujemy zoom
  // gracza pod spodem, tak jak przy automatycznym oddaleniu w walce.
  const base = viewH / zoom;
  const manual = battle.reka ? base * Math.exp(-battle.log) : base;
  // `najblizej` — mały okręt na torze szybkiego ruchu podchodzi bliżej (`src/gra/tor/kadrToru.js`).
  // `przybliz` — dok podchodzi z kadrem do pracy przy okręcie (`src/gra/dok/stanDoku.js`).
  const height = clamp(manual * (.71 - .16 * low) * (r.przybliz || 1), r.najblizej || 1950, 4200 - 1170 * low);
  const logH = Math.log(height + (1670 - height) * turn);
  // Wygładzamy odległość oka, a nie poprawkę względem zoomu. Dzięki temu
  // szybkie oddalenie kółkiem nie przebija na chwilę sufitu.
  r.logH += (logH - r.logH) * (r.w ? k : 1);
  r.w += (w - r.w) * k;
  const scale = 2 * Math.tan(fov / (2 * deg));
  if (r.sciana > 0) {
    // Rzut ramienia na normalną ściany. Przy obrocie w poprzek tunelu
    // ograniczenie dotyczy bieżącego kierunku oka, nawet gdy dziób już skręcił.
    const side = Math.sin(r.normalna - r.az / deg);
    const room = r.polowa - 180 + Math.sign(side) * r.bok;
    const limit = Math.max(1100, scale * room / Math.max(.001, Math.abs(side)));
    r.logH = Math.min(r.logH, Math.log(limit + (1 - r.sciana) * 4200));
  }
  r.log = (Math.log(base) - r.logH - battle.log) * r.w;
  const h = Math.exp(r.logH);
  const d = h / scale;
  const lift = Math.min(h * .078, Math.max(0, r.strop - d * Math.cos(88 / deg)));
  const angle = Math.max(81 + 5 * turn, Math.acos(clamp((r.strop - lift) / d, 0, 1)) * deg);
  const pitch = 68 + (Math.min(88, angle) - 68) * low;
  r.kat += (tilt + (pitch - tilt) * w - r.kat) * k;
  r.nad += ((h * .078 + (lift - h * .078) * low) * w - r.nad) * k;
  if (!w && r.w < .00001 && Math.abs(wrapPi(r.az / deg)) < .00001) {
    r.w = r.az = r.nad = r.log = 0;
    r.kat = tilt;
  }
}

export function applyCameraRigRing(r, offset) {
  offset[0] *= 1 - r.w;
  offset[1] *= 1 - r.w;
  offset[2] = offset[2] * (1 - r.w) + r.nad;
  if (r.kuPracy) { offset[0] += r.kuPracy[0] * r.w; offset[1] += r.kuPracy[1] * r.w; }     // dok: środek kadru na gnieździe i barce
  // Dok okrętu: panel zajmuje prawą stronę ekranu, więc kadr odsuwa się w prawo o część swojej wysokości (`src/gra/dok/stanDoku.js`).
  if (r.wPrawo) {
    const a = r.az * Math.PI / 180, d = r.wPrawo * Math.exp(r.logH) * r.w;
    offset[0] += Math.cos(a) * d;
    offset[1] += Math.sin(a) * d;
  }
  // Na rampie toru „nad okrętem” idzie prostopadle do pochylonej szyny.
  if (r.pochyl) {
    const p = r.pochyl * Math.PI / 180, a = r.az * Math.PI / 180, w = r.nad * Math.sin(p);
    offset[0] += Math.sin(a) * w;
    offset[1] -= Math.cos(a) * w;
    offset[2] -= r.nad * (1 - Math.cos(p));
  }
}

// ── REŻYSER KADRU W RINGU ──
// Ruch kadru, który wybiera `src/gra/stocznia/rezyserRingu.js`. Ujęcie to komplet liczb (obrót, pochylenie, odległość, miejsce okrętu
// w kadrze) i wszystkie jadą jedną sprężyną, więc zaczynają i kończą razem. Obok stoi drugi, spokojny komplet: ujęcie bezpieczne (dzisiejsze
// za rufą). `room` mówi, ile wolno z ujęcia: 2 — całe, 1 — samo bezpieczne, niżej kadr ucieka przed ścianą. Drogi ucieczki są dwie, a `up` mówi,
// która: 1 — oko idzie w górę i patrzy na okręt bardziej z góry, 0 — ramię się skraca (pod stropem).
// Sprężyny są krytyczne i liczone dokładnie w krokach nie dłuższych niż 1/240 s, więc 60 i 240 klatek na sekundę daje ten sam ruch.
export const RING_DIRECTOR = Object.freeze({
  step: 1 / 240,
  soft: 5,                       // [1/s] cel ujęcia dochodzi miękko: ruch nie zaczyna się szarpnięciem
  turnOmega: 1.35, turnMax: 10.5,  // [1/s], [°/s] obrót, którego nie robi sam skręt okrętu: wejście w ring, wyjście, zmiana prowadzenia
  fastOmega: 2.4, fastMax: 80,   // to samo przy skoku napędu: widok z góry ma być gotowy, zanim okręt ruszy
  lookOmega: 1.1, lookMax: 9.5,  // spojrzenie w bok
  fightOmega: 2, fightMax: 10.5, // w walce wróg ma wejść w kadr w ok. 2 s
  sumMax: 11.6,                  // spojrzenie w bok i obrót prowadzenia razem
  insideOmega: 1.5, insideFast: 3,
  safeOmega: 2.3, shotOmega: 1.1,
  roomOmega: 5, roomUp: .3, armUp: .4,
  roomDown: 1.6, roomLook: 10,   // na sekundę: jak szybko cofa się ujęcie, ale spojrzenie w bok wraca przy tym najwyżej tyle stopni
  armTilt: 22, armLog: .55,      // ucieczka przed ścianą: najszybsze pochylanie [°/s] i zmiana odległości [ln/s]
  urgent: 1.45,                   // tyle razy szybciej, gdy okręt już schował się za przeszkodą
  upOmega: 3,
  holdOmega: 14                  // celowanie zatrzymuje ujęcie w jedną piątą sekundy
});
/** Numery liczb kadru w tablicach stanu. `safe*` — ujęcie bezpieczne, reszta — wybrane. */
export const RD = Object.freeze({ turn: 0, inside: 1, safeTilt: 2, safeLog: 3, safeLift: 4, look: 5, tilt: 6, log: 7, lift: 8, side: 9, room: 10, up: 11, COUNT: 12 });

/** `escape`: [ln najkrótszego ramienia względem bezpiecznego, kąt okrętu widzianego z góry °, ln wysokości kadru z tamtej odległości, o ile ° kadr patrzy przed dziób w połowie drogi (na końcu trochę mniej: okręt widziany z góry jest długi i ma się zmieścić cały), wysokość kadru na metr odległości]; `tempo`: [skok napędu 0…1, walka 0…1, sufit spojrzenia w bok °/s]. */
export function createRingDirectorRig() {
  const f = () => new Float64Array(RD.COUNT);
  return { pos: f(), vel: f(), goal: f(), soft: f(), hold: new Float64Array(2), escape: Float64Array.of(-1.2, 15, 0, 0, .9326), tempo: Float64Array.of(0, 0, 99) };
}
/** Kadr stoi od razu w celu (początek lotu, F9). */
export function snapRingDirector(D) {
  for (let i = 0; i < RD.COUNT; i++) { D.pos[i] = D.soft[i] = D.goal[i]; D.vel[i] = 0; }
}
// Liczby idą przez tablice, nie przez argumenty: liczba z przecinkiem podana funkcji ląduje w V8 na stercie, a to jest klatka gry.
const springGoal = new Float64Array(RD.COUNT), springOmega = new Float64Array(RD.COUNT), springMax = new Float64Array(RD.COUNT), springStep = new Float64Array(RD.COUNT);
// Sprężyny krytyczne z największą prędkością `springMax` (0 — bez granicy): dalej niż 2·max/ω cel jedzie przed nimi.
function stepRingSprings(D) {
  const p = D.pos, v = D.vel;
  for (let i = 0; i < RD.COUNT; i++) {
    const o = springOmega[i], h = springStep[i], m = springMax[i], e = Math.exp(-o * h);
    let x = p[i] - springGoal[i];
    if (m > 0) { const far = 2 * m / o; x = x > far ? far : x < -far ? -far : x; }
    const to = p[i] - x, k = v[i] + o * x;
    p[i] = to + (x + k * h) * e;
    v[i] = (v[i] - k * o * h) * e;
  }
}
/** Tempo cofania ujęcia: im większe spojrzenie w bok, tym wolniej. */
export function roomSpeed(D) { return Math.min(RING_DIRECTOR.roomDown, RING_DIRECTOR.roomLook / (1 + Math.abs(D.pos[RD.look]))); }
/** Tempo ucieczki przed ścianą: droga w górę liczy się pochyleniem, krótsze ramię — zmianą odległości. */
export function armSpeed(D) {
  const T = RING_DIRECTOR, E = D.escape, u = D.pos[RD.up];
  return 1 / Math.max(.4, u * Math.abs(D.pos[RD.safeTilt] - E[1]) / T.armTilt + (1 - u) * Math.abs(E[0]) / T.armLog);
}
/**
 * Krok ruchu. `hold` — gracz celuje: wybrane ujęcie staje (jego zegar zwalnia do zera), bezpieczne i prześwit działają dalej.
 * `turnHold` — zatrzymaj także obrót prowadzenia. `urgent` — okręt już schował się za przeszkodą: kadr cofa się szybciej.
 */
export function stepRingDirector(D, dt, hold, turnHold, urgent = false) {
  const T = RING_DIRECTOR, n = Math.min(48, Math.ceil(dt / T.step - 1e-6)), h = n > 0 ? dt / n : 0, soft = 1 - Math.exp(-T.soft * h), H = D.hold, stop = 1 - Math.exp(-T.holdOmega * h), g = D.goal, s = D.soft, p = D.pos, fast = D.tempo[0], fight = D.tempo[1], G = springGoal, O = springOmega, M = springMax, S = springStep;
  O[RD.turn] = T.turnOmega + (T.fastOmega - T.turnOmega) * fast; M[RD.turn] = T.turnMax + (T.fastMax - T.turnMax) * fast; O[RD.inside] = T.insideOmega + (T.insideFast - T.insideOmega) * fast;
  O[RD.safeTilt] = O[RD.safeLog] = O[RD.safeLift] = T.safeOmega; O[RD.look] = T.lookOmega + (T.fightOmega - T.lookOmega) * fight;
  O[RD.tilt] = O[RD.log] = O[RD.lift] = O[RD.side] = T.shotOmega + (T.fightOmega - T.shotOmega) * .5 * fight; O[RD.room] = T.roomOmega; O[RD.up] = T.upOmega;
  for (let j = 0; j < n; j++) {
    H[0] += ((hold ? 1 : 0) - H[0]) * stop; H[1] += ((turnHold ? 1 : 0) - H[1]) * stop;
    const own = h * (1 - H[0]), pull = urgent ? T.urgent : 1;
    for (let i = RD.look; i <= RD.side; i++) { s[i] += (g[i] - s[i]) * soft; G[i] = s[i]; S[i] = own; }
    for (let i = RD.inside; i <= RD.safeLift; i++) { G[i] = g[i]; S[i] = h; }
    G[RD.turn] = 0; S[RD.turn] = h * (1 - H[1]); G[RD.room] = g[RD.room]; G[RD.up] = g[RD.up]; S[RD.room] = S[RD.up] = h;
    M[RD.look] = Math.min(T.lookMax + (T.fightMax - T.lookMax) * fight, D.tempo[2], Math.max(.9, T.sumMax - Math.max(Math.abs(D.vel[RD.turn]), Math.min(M[RD.turn], .7 * Math.abs(p[RD.turn])))));
    M[RD.room] = g[RD.room] >= p[RD.room] ? (p[RD.room] < 1 ? Math.min(T.armUp, .75 * armSpeed(D)) : T.roomUp) : (p[RD.room] > 1 ? roomSpeed(D) : armSpeed(D)) * pull;
    stepRingSprings(D);
  }
}
/** Od 0 rusza z zerową prędkością: w chwili, gdy ujęcie się kończy, a zaczyna ucieczka, kadr zwalnia i skręca łagodnie, zamiast zmienić ruch w jednej klatce. */
const EASE = .14, easeRoom = (x) => x * x * (1 + EASE) / (x + EASE);
/** Liczby kadru po odjęciu tego, na co nie ma miejsca. Zapis do `P`: look [°], tilt [°], log (wysokość kadru), lift (ułamek wysokości), side (x okrętu 0…1). `room` i droga ucieczki `up` w `P.room`, `P.up`. */
export function shotOfRingDirector(D, P) {
  const p = D.pos, E = D.escape, room = P.room, u = room >= 2 ? 1 : room <= 1 ? 0 : easeRoom(room - 1), s = room >= 1 ? 0 : room <= 0 ? 1 : easeRoom(1 - room), a = s * P.up;
  P.look = p[RD.look] * u;
  P.tilt = p[RD.safeTilt] + (p[RD.tilt] - p[RD.safeTilt]) * u;
  P.log = p[RD.safeLog] + (p[RD.log] - p[RD.safeLog]) * u + E[0] * (s - a);
  P.lift = p[RD.safeLift] + (p[RD.lift] - p[RD.safeLift]) * u;
  if (a > 0) {
    // Droga w górę: oko idzie po łuku nad okręt, a kadr patrzy przy tym przed dziób, więc widać, dokąd się leci, a nie sam pokład. Liczy się kąt i odległość
    // od okrętu, a dopiero z nich pochylenie, ramię i uniesienie celu. Ramię skraca się na początku drogi, bo z krótszym oko prędzej mieści się przed ścianą.
    const rad = Math.PI / 180, k = P.tilt * rad, sk = Math.sin(k), nad = P.lift * E[4] + Math.cos(k), o0 = Math.sqrt(sk * sk + nad * nad), t0 = Math.atan2(sk, nad), l0 = P.log + Math.log(o0);
    const b = 1 - (1 - a) ** 3, t = t0 + (E[1] * rad - t0) * a, dl = l0 + Math.min(0, E[2] - l0) * b, przod = k - t0 + (E[3] * rad * (1.1 - .35 * a) - k + t0) * b, K = t + przod, ln = Math.log(Math.sin(t) / Math.sin(K));
    P.tilt = K / rad; P.log = dl + ln; P.lift = Math.sin(przod) / (Math.sin(t) * E[4]);
  }
  P.side = .5 + (p[RD.side] - .5) * u;
}
/**
 * Nakłada kadr reżysera na przesunięcie celu `offset` policzone przez `applyCameraRigRing`. `K` = { waga, wRingu, az [°], x (w prawo kadru), nad [m] }, `lead` — wyprzedzenie
 * lotu sprzed ringu. Przy wadze 0 nic się nie zmienia.
 */
export function applyCameraRigRingDirector(K, r, lead, offset) {
  const a = K.az * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), w = K.wRingu, m = K.waga, p = r.pochyl * Math.PI / 180, wzdluz = -K.nad * Math.sin(p);
  let x = c * K.x - s * wzdluz, y = s * K.x + c * wzdluz;
  const z = K.nad * Math.cos(p);
  if (r.kuPracy) { x += r.kuPracy[0]; y += r.kuPracy[1]; }
  offset[0] += (lead[0] * (1 - w) + x * w - offset[0]) * m;
  offset[1] += (lead[1] * (1 - w) + y * w - offset[1]) * m;
  offset[2] += (lead[2] * (1 - w) + z * w - offset[2]) * m;
}
// ── koniec reżysera kadru ──

// Zoom, przy którym kadłub o długości `hullLength` zajmuje `hullScreenFraction` szerokości.
export function defaultShipZoom(viewW, hullLength, tune = CAMERA_RIG_DEFAULTS, minZoom = 0.035, maxZoom = 3.2) {
  const len = Math.max(1, finite(hullLength, 1));
  const zoom = finite(tune.hullScreenFraction, CAMERA_RIG_DEFAULTS.hullScreenFraction) * finite(viewW, 1) / len;
  return clamp(zoom, minZoom, maxZoom);
}

// Zoom odniesienia KADRU LOTU warpa gracza [px CSS / j.] (input.zoomRefFar stepCameraRigWarp — gra, symulator soczewki,
// demo „Pęd”): domyślny zoom statku z szerokości kadru najwyżej warpJumpAspect × wysokość, × warpJumpFrame. Kadr lotu na
// ekranie (× warpZoomOut) nie dalej niż limit kadłuba (inaczej w locie przycina go cameraZoom.js, a zatrzask podłogi K1
// przy wyjściu zdejmuje przycięcie skokiem w jednej klatce — okno 1280 × 720: −11%) i nie bliżej niż kadr ładowania.
export function warpJumpZoomRef(viewW, viewH, hullLength, tune = CAMERA_RIG_DEFAULTS, minZoom = 0.035, maxZoom = 3.2) {
  const w = Math.max(1, finite(viewW, 1));
  const h = Math.max(0, finite(viewH, 0));
  const am = Math.max(0, finite(tune.warpJumpAspect, CAMERA_RIG_DEFAULTS.warpJumpAspect));
  const wEff = am > 0 && h > 0 ? Math.min(w, am * h) : w;
  const k = clamp(finite(tune.warpJumpFrame, CAMERA_RIG_DEFAULTS.warpJumpFrame), 0.05, 1);
  const zOut = clamp(finite(tune.warpZoomOut, 1), 0.05, 1);
  const far = defaultShipZoom(wEff, hullLength, tune, minZoom, maxZoom) * k;
  return Math.min(defaultShipZoom(w, hullLength, tune, minZoom, maxZoom), Math.max(far, finite(minZoom, 0.035) / zOut));
}

// Amplituda wstrząsu w px: camera.addShake (bieżące mag po wygaszaniu)
// + wstrząs strzałów z WeaponFx (window.__weapon3dCameraShake) + `extraPx` wprost w px
// (drżenie ładowania warpa: rig.warpShakePx), z sufitem.
export function cameraShakeAmplitudePx(cameraMag, weaponMag, tune = CAMERA_RIG_DEFAULTS, extraPx = 0) {
  const a = Math.max(0, finite(cameraMag, 0)) * tune.shakeScale
    + Math.max(0, finite(weaponMag, 0)) * tune.weaponShakeScale
    + Math.max(0, finite(extraPx, 0));
  return Math.min(Math.max(0, tune.shakeMaxPx), a);
}

// Kopnięcie kadru od strzału (sprężyna tłumiona w px ekranu): stan { x, y, vx, vy }.
const KICK_PEAK_INV = 1.92;
export function createCameraKick() {
  return { x: 0, y: 0, vx: 0, vy: 0 };
}

// Strzał gracza w kierunku (dirX, dirY) [świat = ekran, y w dół] bronią o wstrząsie `shake` (pole broni × ułamek
// grupy — wieże na auto ściszone) i przeładowaniu `cooldown` [s]: impuls prędkości, którego szczyt wychylenia ≈
// kopnięcie strzału. Szybkostrzelne (Goliath, Plasma Gatling) kopią słabiej — × clamp(cooldown / 1 s, ¼, 1), inaczej
// seria trzymałaby kadr przesunięty. Zwraca px.
export function addCameraKick(kick, dirX, dirY, shake, tune = CAMERA_RIG_DEFAULTS, cooldown = 1) {
  const rate = Math.min(1, Math.max(0.25, finite(cooldown, 1)));
  const px = Math.min(Math.max(0, finite(tune.weaponKickShotMaxPx, 14)),
    (finite(shake, 0) - finite(tune.weaponKickMin, 5)) * Math.max(0, finite(tune.weaponKickPerShake, 0))) * rate;
  if (!(px > 0)) return 0;
  const l = Math.sqrt(dirX * dirX + dirY * dirY);
  if (!(l > 1e-9)) return 0;
  const w = 2 * Math.PI * Math.max(0.5, finite(tune.weaponKickHz, 5));
  // Szczyt odpowiedzi sprężyny na impuls v0 to v0/ω · e^(−ζ·atan(√(1−ζ²)/ζ)/√(1−ζ²)) ≈ 0,52 · v0/ω przy ζ = 0,55.
  const v = px * w * KICK_PEAK_INV * (finite(tune.weaponKickSign, 1) < 0 ? -1 : 1) / l;
  kick.vx += dirX * v;
  kick.vy += dirY * v;
  // Salwa wielu wież: prędkość nie większa niż ta, która dociągnęłaby do sufitu wychylenia.
  const vmax = Math.max(0, finite(tune.weaponKickMaxPx, 16)) * w * KICK_PEAK_INV;
  const vl = Math.sqrt(kick.vx * kick.vx + kick.vy * kick.vy);
  if (vl > vmax) { kick.vx *= vmax / vl; kick.vy *= vmax / vl; }
  return px;
}

// Krok sprężyny — rozwiązanie dokładne oscylatora tłumionego (ζ < 1), więc ten sam ruch przy każdym FPS;
// wychylenie z sufitem. Zwraca stan.
export function stepCameraKick(kick, dt, tune = CAMERA_RIG_DEFAULTS) {
  const h = Math.min(0.1, Math.max(0, finite(dt, 0)));
  if (h <= 0 || (kick.x === 0 && kick.y === 0 && kick.vx === 0 && kick.vy === 0)) return kick;
  const w = 2 * Math.PI * Math.max(0.5, finite(tune.weaponKickHz, 5));
  const z = Math.min(0.95, Math.max(0.05, finite(tune.weaponKickDamping, 0.55)));
  const a = z * w;
  const wd = w * Math.sqrt(1 - z * z);
  const e = Math.exp(-a * h);
  const c = Math.cos(wd * h);
  const s = Math.sin(wd * h);
  const max = Math.max(0, finite(tune.weaponKickMaxPx, 16));
  const bx = (kick.vx + a * kick.x) / wd;
  const by = (kick.vy + a * kick.y) / wd;
  const x = e * (kick.x * c + bx * s);
  const y = e * (kick.y * c + by * s);
  kick.vx = e * (kick.vx * c - (wd * kick.x + a * bx) * s);
  kick.vy = e * (kick.vy * c - (wd * kick.y + a * by) * s);
  kick.x = x;
  kick.y = y;
  const r = Math.sqrt(kick.x * kick.x + kick.y * kick.y);
  if (r > max) { kick.x *= max / r; kick.y *= max / r; }
  if (r < 0.02 && Math.abs(kick.vx) + Math.abs(kick.vy) < 0.5) { kick.x = 0; kick.y = 0; kick.vx = 0; kick.vy = 0; }
  return kick;
}

// Gładki szum wstrząsu (dwie sinusoidy na oś o niewspółmiernych częstotliwościach):
// w przedziale ±amplitude, ciągły w czasie — nie biały szum losowany co klatkę.
export function sampleCameraShakePx(amplitude, timeSec, tune = CAMERA_RIG_DEFAULTS, out = { x: 0, y: 0 }) {
  const a = Math.max(0, finite(amplitude, 0));
  if (a <= 0) {
    out.x = 0;
    out.y = 0;
    return out;
  }
  const w = 2 * Math.PI * Math.max(0.1, finite(tune.shakeHz, 12));
  const t = finite(timeSec, 0);
  out.x = a * (0.6 * Math.sin(w * t + 1.3) + 0.4 * Math.sin(w * 1.73 * t + 4.1));
  out.y = a * (0.6 * Math.sin(w * 1.19 * t + 2.7) + 0.4 * Math.sin(w * 2.07 * t + 0.4));
  return out;
}

// ---------------------------------------------------------------- wstrząs od zderzenia (nowa gra: ściany ringu i statki w kanale)

/**
 * Wstrząs kadru od zderzenia okrętu gracza [px ekranu]. Uderzenie: szczyt = `hitPx` · (1 − e^(−Δv / `hitV`)) · waga okrętu, gaśnie ze stałą
 * `tau` (lekki, ciężki okręt). Otarcie: ciągłe drżenie do `rubPx` przy poślizgu `rubV`, trwa `rubHold` s po ostatnim zgłoszeniu. `hz` — częstotliwość
 * [lekki, ciężki]; `heavy` — masa, od której okręt jest ciężki, `light` — od której lekki, `lightK` — waga lekkiego.
 */
export const CAMERA_HIT = Object.freeze({
  hitPx: 14, hitV: 130, quiet: 4, tau: Object.freeze([0.2, 0.42]), attack: 0.035,
  rubPx: 1.8, rubV: 450, rubHold: 0.2, rubTau: 0.12,
  hz: Object.freeze([13, 8]), light: 1e4, heavy: 8e5, lightK: 0.5
});
export function createCameraHitShake() {
  return { peak: 0, tau: CAMERA_HIT.tau[1], rub: 0, rubGoal: 0, rubLeft: 0, amp: 0, hz: CAMERA_HIT.hz[1], phase: 0, x: 0, y: 0 };
}
const _hitTune = { shakeHz: 1 }, _hitOut = { x: 0, y: 0 };
/** Jak ciężki jest okręt: 0 — fregata, 1 — Atlas i większe. */
export function cameraHitWeight(mass) {
  const T = CAMERA_HIT;
  return clamp(Math.log(Math.max(1, finite(mass, T.heavy)) / T.light) / Math.log(T.heavy / T.light), 0, 1);
}
/** Szczyt wstrząsu [px] od zmiany prędkości `dv` [m/s] okrętu o masie `mass`. */
export function cameraHitPx(dv, mass) {
  const T = CAMERA_HIT, v = finite(dv, 0) - T.quiet;
  return v > 0 ? T.hitPx * (1 - Math.exp(-v / T.hitV)) * (T.lightK + (1 - T.lightK) * cameraHitWeight(mass)) : 0;
}
/** Uderzenie: nie słabsze od tego, które jeszcze trwa, i nigdy się nie sumuje. → szczyt [px] */
export function noteCameraHit(s, dv, mass) {
  const T = CAMERA_HIT, px = cameraHitPx(dv, mass), w = cameraHitWeight(mass);
  if (px > s.peak) { s.peak = px; s.tau = T.tau[0] + (T.tau[1] - T.tau[0]) * w; s.hz = T.hz[0] + (T.hz[1] - T.hz[0]) * w; }
  return px;
}
/** Otarcie z poślizgiem `slip` [m/s]. */
export function noteCameraRub(s, slip) {
  s.rubGoal = CAMERA_HIT.rubPx * clamp(finite(slip, 0) / CAMERA_HIT.rubV, 0, 1); s.rubLeft = CAMERA_HIT.rubHold;
}
/** Raz na klatkę → `s.x`, `s.y` [px ekranu, y w górę]; bez wstrząsu dokładne zera. */
export function stepCameraHitShake(s, dt) {
  const T = CAMERA_HIT, h = clamp(finite(dt, 0), 0, 0.1);
  if (s.peak === 0 && s.rub === 0 && s.amp === 0 && s.rubLeft <= 0) { s.x = s.y = 0; return s; }
  s.phase += h * s.hz; s.rubLeft -= h; s.peak *= Math.exp(-h / s.tau);
  if (s.rubLeft <= 0) s.rubGoal = 0;
  s.rub += (s.rubGoal - s.rub) * (1 - Math.exp(-h / T.rubTau));
  const goal = Math.min(T.hitPx, s.peak + s.rub); s.amp = goal > s.amp ? s.amp + (goal - s.amp) * (1 - Math.exp(-h / T.attack)) : goal;
  if (s.amp < 0.05 && s.rubGoal === 0 && s.peak < 0.05) { s.peak = s.rub = s.amp = s.x = s.y = 0; return s; }
  // `sampleCameraShakePx` mnoży czas przez częstotliwość; tu faza narasta sama, więc zmiana częstotliwości nie robi skoku
  sampleCameraShakePx(s.amp, s.phase, _hitTune, _hitOut); s.x = _hitOut.x; s.y = _hitOut.y;
  return s;
}
