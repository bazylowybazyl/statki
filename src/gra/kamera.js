// ============================================================
// NOWA GRA — KAMERA (moduł czysty: bez three i DOM; wynik to obiekt kamery `free3d` dla `Core3D.syncCamera`).
//
// JEDNA KAMERA: zawsze perspektywa Core3D (ścieżka `free3d`, wspólna głębia passów). Decyzja użytkownika 2026-12-13: „jak
// klikniesz Alt i masz 3D — ona jest fajna — ponowne kliknięcie Alt powinno ją zostawić i się tylko »zablokować«,
// »przenieść« na podobną pozycję co rzut izometryczny”. Dwa STANY tej samej kamery:
//  - 'zablokowana' (domyślny) — poza „jak rzut izometryczny”: patrzy na okręt z południa (północ u góry kadru), 40° od
//    pionu, odległość z zoomu (kółko) i FOV — skala okrętu przy celu = zoom [px / j.], jak dawna kamera 40°; środek
//    kadru prowadzi rig gry (`stepCameraRig`, wyprzedzenie lotu w px ekranu); mysz kamerą nie obraca;
//  - 'wolna' — PPM pełny obrót w poziomie i pionie, ŚPM / Shift + PPM przesuw celu, kółko — zoom.
// Stuknięcie Alt (`przelaczTryb`): zablokowana → wolna zaczyna DOKŁADNIE z bieżącej pozy (azymut, kąt i przesunięcie celu
// = te z ostatniej klatki — zero skoku); wolna → zablokowana WRACA płynnie (smoothstep, `powrotS`) do pozy izometrycznej:
// oba kąty najkrótszą drogą do ujęcia riga, przesunięcie celu do wyprzedzenia riga, zoom zostaje.
// Głębia: near / far co klatkę z odległości do celu i do kul ciał (`zakresPerspektywy`): near = 10% odległości do celu
// (najmniej 2 j.), far — za najdalszą kulą (najmniej cel + 200 tys. j.); rozdzielczość głębi 24 bitów ≈ D² / (near · 2²⁴).
// Rzuty dla modułów (znaczniki, celowanie): `rzutNaEkran` (świat sceny → piksel CSS) i `promienEkranu` (piksel → promień)
// — te same macierze co kamera Core3D (test `graNowa`).
// ============================================================
// KADR BITWY (2026-12-14, `kadrBitwy.js`): w stanie zablokowanym zoom na ekranie = zoom gracza · e^(k.bitwa.log) (człon
// przejściowy; > 0 tylko z kółkiem w walce), środek kadru przesuwa rig (`biasX / biasY` = przesunięcie `k.bitwa.a / b` w px),
// wyprzedzenie lotu × (1 − obecność walki). Wolna kamera trzyma człon (Alt bez skoku); kółko w walce zmienia człon (wybór do
// końca walki, potem powrót do zoomu gracza sprzed walki), poza walką — zoom gracza (`kolko`); w blokadzie napędu człon jest
// złożony w zoom gracza (`skladanieWBlokadzie`).
// Wejście kadru liczy klej `src/gra/kadr/modul.js` (hak `przedKrokiem` — przed tą funkcją w tej samej klatce).
import { createCameraRig, stepCameraRig, stepCameraRigRing, applyCameraRigRing, applyCameraRigRingDirector, createCameraHitShake, stepCameraHitShake, CAMERA_RIG_DEFAULTS } from '../game/cameraRig.js';
import { rozpoznajRing } from './stocznia/kadrRingu.js';
import { kolkoRezysera, krokRezysera } from './stocznia/rezyserRingu.js';
import { yawZMacierzy } from './uklad.js';
import { utworzKadrBitwy, kolkoKadru, skladanieWBlokadzie } from './kadrBitwy.js';
import { WstrzasWalki } from '../game/wstrzasWalki.js';
import { kadrObwodu, wygasObwod } from './tor/kadrObwodu.js';
import { kadrLadu } from './tor/kadrLadu.js';
import { celKadruPokladu, nalozPoklad, przyblizTor } from './tor/kadrToru.js';

const DEG = Math.PI / 180;

export const KAMERA_GRY = Object.freeze({
  tiltDeg: 40,             // pochylenie pozy zablokowanej od pionu (dawna kamera 40°)
  zoomMin: 0.02, zoomMax: 3, // px CSS na j. świata przy celu kamery
  malyOkret: 900,          // j. — krótszy okręt gracza ma własne, bliższe zbliżenie (`ustawZblizenie`)
  kadrStartu: 4800,        // j. świata na wysokość kadru przy celu na starcie (zoom = wysokość okna / kadr)
  wielkiOkret: 2500, kadrWielkiego: 2.4,   // j. — dłuższy okręt gracza (superkapitał) startuje z kadrem tyle razy większym od swojej długości
  zoomOmega: 10,           // 1/s — sprężyna log(zoom)
  kolko: 0.0012,           // mnożnik zoomu na px kółka: zoom · e^(−Δ · kolko)
  fov: 50,                 // ° — FOV (pionowy) kamery
  wolnaTau: 0.09,          // s — wygładzanie obrotu i przesuwu w trybie wolnym
  powrotS: 0.5,            // s — powrót wolna → zablokowana
  nearUlamek: 0.1, nearMin: 2, farZapas: 200000, farMax: 1e7,
  maxSpeed: 700            // j/s — v_max do wyprzedzenia riga (Atlas w zwykłym locie)
});

/** `opcje.farMax` — sufit far [j.] (podgląd skali układu: `KAMERA_GRY.farMax` × N — `start.js`). */
export function utworzKamere(viewW = 1600, viewH = 900, opcje = {}) {
  const zoom = viewH / KAMERA_GRY.kadrStartu;
  return {
    tryb: 'zablokowana',
    zoom, zoomCel: zoom, zoomMin: opcje.zoomMin ?? KAMERA_GRY.zoomMin, zoomMax: KAMERA_GRY.zoomMax, zoomMaxWolna: KAMERA_GRY.zoomMax,
    rig: createCameraRig(),
    bitwa: utworzKadrBitwy(),
    ring: null,             // tylko Terra Nova (wariant C)
    czyn: null,             // kamera według czynności: za rufą, z boku w walce, z góry pod Altem (`kadr/czynnosci.js`, zakłada ją `kadr/modul.js`)
    katPoza: null,          // jej pochylenie poza ringiem: od niego rusza wejście w ring
    strzaly: new WstrzasWalki(),
    wstrzas: createCameraHitShake(),   // zderzenie okrętu gracza (`src/gra/kolizje/`): zgłoszenia `noteCameraHit` / `noteCameraRub` z riga
    // wejście riga (obiekt trwały — bez alokacji w klatce)
    _rigIn: { dt: 0, viewW, viewH, mouseX: 0, mouseY: 0, lookEnabled: false, velX: 0, velY: 0, maxSpeed: KAMERA_GRY.maxSpeed,
      mode: 'never', holdDt: 0, leadGain: CAMERA_RIG_DEFAULTS.navLead, biasX: 0, biasY: 0 },
    // poza bieżąca (az — ° wokół Z, 0 = patrzy na północ; kat — ° od pionu; ofs — przesunięcie celu od okrętu, scena)
    az: 0, kat: KAMERA_GRY.tiltDeg, ofs: [0, 0, 0],
    // cele trybu wolnego
    azCel: 0, katCel: KAMERA_GRY.tiltDeg, przes: [0, 0, 0], przesCel: [0, 0, 0],
    // powrót do pozy zablokowanej: wiek [s] (< 0 — brak) i poza w chwili Alt
    powrotT: -1, powrotZ: { az: 0, celAz: 0, kat: 0, celKat: 0, ofs: [0, 0, 0] },
    viewW, viewH,
    // wynik dla Core3D i modułów (obiekt trwały — KONTRAKT `t.cam`, opis w `src/gra/moduly.js`)
    cam: {
      mode: 'free3d', stan: 'zablokowana',
      bazaLotu: null, promienLotu: 0,     // horyzont sterów nałożony w tej klatce przez moduł planety
      position: { x: 0, y: 0, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 },
      fov: KAMERA_GRY.fov, near: 2, far: 1e6, aspect: viewW / viewH,
      cel: [0, 0, 0], przod: [0, 0, -1], prawo: [1, 0, 0], gora: [0, 1, 0], odleglosc: 1,
      pxNaJednostke: zoom, zoom, x: 0, y: 0, viewW, viewH,
      farMax: opcje.farMax > 0 ? opcje.farMax : KAMERA_GRY.farMax,
      /** przesunięcie oka i celu od wstrząsu w tej klatce [scena]; `promienEkranu` je odejmuje, więc kursor celuje tak, jakby kadr stał */
      wstrzas: [0, 0, 0],
      wstrzasPx: [0, 0]      // ten sam wstrząs w px ekranu: kamera czynności nakłada go na własną pozę
    },
    baza: { prawo: [1, 0, 0], gora: [0, 1, 0], przod: [0, 0, -1] },
    _lead: [0, 0, 0]
  };
}

export function ustawOkno(k, w, h) {
  k.viewW = Math.max(1, w); k.viewH = Math.max(1, h);
  if (k.okret) ustawZblizenie(k, k.okret[0], k.okret[1]);
}

/**
 * Najbliższe zbliżenie dla okrętu gracza. Mały (jacht, fregata) podchodzi tak blisko, że widać ludzi na pokładzie, ale oko
 * zablokowanej kamery zostaje nad najwyższym punktem kadłuba (`wierzch` — nad środkiem masy). Duże okręty jak dotąd. Na
 * kilkukilometrowym superkapitale oko przy zwykłym zbliżeniu byłoby w środku kadłuba, więc on ma zbliżenie mniejsze.
 */
export function ustawZblizenie(k, dlugosc, wierzch) {
  const T = KAMERA_GRY;
  k.okret = [dlugosc, wierzch];
  k.zoomMax = k.zoomMaxWolna = T.zoomMax;
  k.kadr = dlugosc > T.wielkiOkret ? T.kadrWielkiego * dlugosc : T.kadrStartu;
  if (!(dlugosc > 0) || (dlugosc > T.malyOkret && dlugosc <= T.wielkiOkret)) return k.zoomMax;
  const d = (Math.max(0, wierzch) + 0.03 * dlugosc + 4) / Math.cos(T.tiltDeg * DEG);
  if (dlugosc > T.wielkiOkret) return (k.zoomMax = Math.min(T.zoomMax, k.viewH / (2 * d * Math.tan(T.fov * DEG / 2))));
  k.zoomMax = Math.max(T.zoomMax, Math.min(12, k.viewW / (0.36 * dlugosc), k.viewH / (2 * d * Math.tan(T.fov * DEG / 2))));
  k.zoomMaxWolna = Math.max(k.zoomMax, 24);
  return k.zoomMax;
}

/** Zoom kadru startowego okrętu gracza [px/j.]. */
export const zoomStartu = (k) => k.viewH / (k.kadr || KAMERA_GRY.kadrStartu);

/** Stan kamery: 'zablokowana' (także w trakcie powrotu) albo 'wolna'. Alt przełącza (bez argumentu). */
export function przelaczTryb(k, tryb = k.tryb === 'wolna' ? 'zablokowana' : 'wolna') {
  if (tryb === 'gra') tryb = 'zablokowana';   // dawna nazwa (narzędzia)
  if (tryb === k.tryb) return k.tryb;
  if (k.ring) { k.ring.podglad = false; k.ring.start = null; }
  if (tryb === 'wolna') {
    // zero skoku: wolna startuje z pozy tej klatki (także w połowie powrotu)
    k.azCel = k.az; k.katCel = k.kat;
    for (let q = 0; q < 3; q++) { k.przes[q] = k.ofs[q]; k.przesCel[q] = k.ofs[q]; }
    k.powrotT = -1;
  } else {
    k.powrotT = 0;
    k.zoomCel = Math.min(k.zoomCel, k.zoomMax);
    k.powrotZ.az = k.powrotZ.celAz = k.az;
    k.powrotZ.kat = k.powrotZ.celKat = k.kat;
    for (let q = 0; q < 3; q++) k.powrotZ.ofs[q] = k.ofs[q];
  }
  k.tryb = tryb;
  return k.tryb;
}

/** Kółko myszy: Δ w px (deltaY). */
export function kolko(k, deltaY) {
  if (k.czyn?.kolko(k, deltaY)) return;
  if (k.ring) { k.ring.podglad = false; kolkoRezysera(k.ring.rezyser); }
  // kadr bitwy: w walce kółko zmienia od razu zoom na ekranie (człon kadru) i trzyma wybór do końca walki — zoom gracza
  // zostaje (po walce powrót do niego); poza walką — zoom gracza jak zawsze (`kolkoKadru`)
  if (kolkoKadru(k.bitwa, -deltaY * KAMERA_GRY.kolko, k.zoom, KAMERA_GRY.zoomMin, k.zoomMax)) return;
  const z = k.zoomCel * Math.exp(-deltaY * KAMERA_GRY.kolko);
  k.zoomCel = Math.min(k.tryb === 'wolna' ? k.zoomMaxWolna : k.zoomMax, Math.max(k.zoomMin, z));
}
/** Tryb wolny: obrót przeciągnięciem (px). */
export function obroc(k, dx, dy) {
  if (k.tryb !== 'wolna') return;
  if (k.ring) k.ring.podglad = false;
  // Wygładzanie potrzebuje ciągłych kątów także przy przejściu przez pion i po pełnym obrocie.
  k.azCel -= dx * 0.25;
  k.katCel -= dy * 0.25;
}
/** Tryb wolny: przesuw celu przeciągnięciem (px) w płaszczyźnie kadru. */
export function przesun(k, dx, dy) {
  if (k.tryb !== 'wolna') return;
  if (k.ring) k.ring.podglad = false;
  bazaWolnej(k.az, k.kat, k.baza);
  const s = 1 / Math.max(1e-6, zoomNaEkranie(k)), a = -dx * s, c = dy * s, b = k.baza;
  for (let q = 0; q < 3; q++) k.przesCel[q] += b.prawo[q] * a + b.gora[q] * c;
}

/** Baza kamery o azymucie `az` i kącie od pionu `kat` [°]: prawo, góra, przód (scena, Z w górę). */
export function bazaWolnej(az, kat, out) {
  const k = kat * DEG, a = az * DEG, s = Math.sin(k), c = Math.cos(k), ca = Math.cos(a), sa = Math.sin(a);
  out.prawo[0] = ca; out.prawo[1] = sa; out.prawo[2] = 0;
  out.gora[0] = -sa * c; out.gora[1] = ca * c; out.gora[2] = s;
  out.przod[0] = -sa * s; out.przod[1] = ca * s; out.przod[2] = -c;
  return out;
}

/** Kwaternion z bazy kamery three (oś X = prawo, Y = góra, Z = −przód). */
export function kwaternionBazy(b, out) {
  const m00 = b.prawo[0], m10 = b.prawo[1], m20 = b.prawo[2];
  const m01 = b.gora[0], m11 = b.gora[1], m21 = b.gora[2];
  const m02 = -b.przod[0], m12 = -b.przod[1], m22 = -b.przod[2];
  const tr = m00 + m11 + m22;
  if (tr > 0) {
    const s = 0.5 / Math.sqrt(tr + 1);
    out.w = 0.25 / s; out.x = (m21 - m12) * s; out.y = (m02 - m20) * s; out.z = (m10 - m01) * s;
  } else if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    out.w = (m21 - m12) / s; out.x = 0.25 * s; out.y = (m01 + m10) / s; out.z = (m02 + m20) / s;
  } else if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    out.w = (m02 - m20) / s; out.x = (m01 + m10) / s; out.y = 0.25 * s; out.z = (m12 + m21) / s;
  } else {
    const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
    out.w = (m10 - m01) / s; out.x = (m02 + m20) / s; out.y = (m12 + m21) / s; out.z = 0.25 * s;
  }
  return out;
}

/** Odległość kamery od celu przy zoomie `zoom` [px/j. przy celu] i wysokości okna `viewH` [px]. */
export function odlegloscWolnej(zoom, viewH, fovDeg = KAMERA_GRY.fov) {
  return viewH / (2 * Math.max(1e-6, zoom) * Math.tan(fovDeg * DEG / 2));
}

/**
 * Near / far perspektywy: near = ułamek odległości do celu (≥ nearMin), far = za najdalszą kulą ciała (gra: x, y, R;
 * środek na z = 0) od oka (scena), najmniej cel + farZapas, najwyżej `farMax` (domyślnie `KAMERA_GRY.farMax`). out { near, far }.
 */
export function zakresPerspektywy(odleglosc, oko, kule = null, out = { near: 2, far: 1e6 }, farMax = KAMERA_GRY.farMax) {
  const T = KAMERA_GRY;
  out.near = Math.max(T.nearMin, odleglosc * T.nearUlamek);
  let far = odleglosc + T.farZapas;
  if (kule) for (let i = 0; i < kule.length; i++) {
    const c = kule[i], dx = c.x - oko[0], dy = -c.y - oko[1], dz = -oko[2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) + c.R + (c.atm || 0);
    if (d > far) far = d;
  }
  out.far = Math.min(farMax, Math.max(far, out.near + 1000));
  return out;
}

const gladko = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const katNaj = (a) => { a = ((a + 180) % 360 + 360) % 360 - 180; return a; };

/**
 * Krok kamery raz na klatkę obrazu. we = { dt, u (układ), poza: [x, y, z] fizyki (poza renderu gracza),
 * R: macierz ramy gracza, v: [vx, vy] fizyki (prędkość gracza), kule (ciała — far) }. Zwraca `k.cam` dla `Core3D.syncCamera`.
 */
export function krokKamery(k, we) {
  const dt = Math.max(0, we.dt || 0), T = KAMERA_GRY;
  skladanieWBlokadzie(k.bitwa, k);   // blokada napędu: człon kadru bitwy w zoomie gracza (obraz bez zmian)
  // zoom: sprężyna w log(zoom), niezależna od FPS
  const kz = 1 - Math.exp(-dt * T.zoomOmega);
  k.zoom = Math.exp(Math.log(k.zoom) + (Math.log(k.zoomCel) - Math.log(k.zoom)) * (dt > 0 ? kz : 1));
  if (Math.abs(k.zoom / k.zoomCel - 1) < 1e-4) k.zoom = k.zoomCel;
  // Ta sama poza co kadłub tej klatki. Alt zamraża także korektę zoomu ringu.
  const r = k.ring, rez = r ? r.rezyser : null;
  let stacja = false;      // kadr stacji kolei na lewym pokładzie nałożony na kadr ringu (`src/gra/tor/kadrPokladu.js`)
  if (r && k.tryb !== 'wolna') {
    const x = we.u.X + we.poza[0], y = we.u.Y + we.poza[1];
    const start = r.start;
    if (start && !start.czeka && Math.abs(x - start.x) < 600 && Math.abs(y - start.y) < 600) r.start = null;
    if (!r.start && !k.bitwa.blokada && we.R) rozpoznajRing(r, x, y, we.poza[2], yawZMacierzy(we.R));
    else r.sila = 0;
    if (r.tor) przyblizTor(r, k, dt);
    if (r.sila || r.w || r.az) {
      if (k.katPoza !== null && !r.w && !r.az) r.kat = k.katPoza;
      stepCameraRigRing(r, dt, k.zoom, k.viewH, T.fov, k.katPoza ?? T.tiltDeg, k.bitwa, !!start && !r.start);
    } else if (k.czyn) r.kat = T.tiltDeg;      // śpi: z góry patrzy się zawsze pod 40°
    if (r.pochyl && !(r.sila && (r.tor?.prowadzi || r.obsluga?.waga))) r.pochyl = Math.abs(r.pochyl) < 1e-3 ? 0 : r.pochyl * Math.exp(-dt * 5);
    // Reżyser kadru liczy się obok: czyta to samo miejsce i oddaje własny kadr z wagą (`stocznia/rezyserRingu.js`).
    if (rez && we.R) {
      const o = rez.okret; o[0] = x; o[1] = y; o[2] = we.poza[2]; o[3] = yawZMacierzy(we.R); o[4] = we.v ? we.v[0] : 0; o[5] = we.v ? we.v[1] : 0; o[6] = dt;
      krokRezysera(rez, k, r, !!start && !r.start);
    }
    // Kadr stacji jest ostatni: miesza się z tym, co naprawdę widać, czyli z kadrem reżysera albo z samym rigiem.
    if (r.tor) stacja = nalozPoklad(r, k, dt, rez && rez.kadr.waga > 0 ? rez.kadr : null);
  }
  // wyprzedzenie lotu z rigu gry: prędkość w osiach ekranu pozy zablokowanej (północ w górę: y gry w dół = −vy fizyki);
  // kadr bitwy: przesunięcie środka kadru (`biasX / Y` px — po sprężynie riga, rig pilnuje kadru okrętu), wyprzedzenie
  // gaśnie z obecnością walki
  const B = k.bitwa, zE = zoomNaEkranie(k), ri = k._rigIn;
  ri.dt = dt; ri.holdDt = dt; ri.viewW = k.viewW; ri.viewH = k.viewH; ri.mouseX = k.viewW / 2; ri.mouseY = k.viewH / 2;
  ri.velX = we.v ? we.v[0] : 0; ri.velY = we.v ? -we.v[1] : 0;
  ri.leadGain = CAMERA_RIG_DEFAULTS.navLead * (1 - B.w);
  ri.biasX = B.a * zE; ri.biasY = -B.b * zE;
  stepCameraRig(k.rig, ri);
  // wyprzedzenie [px ekranu] → przesunięcie celu w bazie pozy zablokowanej (prawo, −góra)
  const bz = bazaWolnej(0, T.tiltDeg, k.baza), s = 1 / zE, L = k._lead;
  for (let q = 0; q < 3; q++) L[q] = bz.prawo[q] * k.rig.offsetX * s - bz.gora[q] * k.rig.offsetY * s;
  const kadr = rez && rez.kadr.waga > 0 && k.tryb !== 'wolna' ? rez.kadr : null;
  if (kadr) for (let q = 0; q < 3; q++) kadr.lead[q] = L[q];
  if (r && r.w) applyCameraRigRing(r, L);
  if (kadr) applyCameraRigRingDirector(kadr, r, kadr.lead, L);
  if (stacja) celKadruPokladu(r.tor.poklad, L, r.tor.skala);
  const az = stacja ? r.tor.poklad.az : kadr ? kadr.az : r ? r.az : 0, kat = stacja ? r.tor.poklad.kat : kadr ? kadr.kat : r ? r.kat + r.pochyl : T.tiltDeg;     // pochyl: na torze ramię leży wzdłuż szyny, także na rampie
  if (k.tryb === 'wolna') {
    const kw = dt > 0 ? 1 - Math.exp(-dt / T.wolnaTau) : 1;
    k.az += (k.azCel - k.az) * kw; k.kat += (k.katCel - k.kat) * kw;
    for (let q = 0; q < 3; q++) { k.przes[q] += (k.przesCel[q] - k.przes[q]) * kw; k.ofs[q] = k.przes[q]; }
  } else if (k.powrotT >= 0) {
    k.powrotT += dt;
    const g = gladko(k.powrotT / T.powrotS), Z = k.powrotZ;
    // Cel też może skręcać. Po minięciu przeciwnego kursu zachowaj wybraną stronę powrotu.
    Z.celAz += katNaj(az - Z.celAz);
    Z.celKat += katNaj(kat - Z.celKat);
    k.az = Z.az + (Z.celAz - Z.az) * g;
    k.kat = Z.kat + (Z.celKat - Z.kat) * g;
    for (let q = 0; q < 3; q++) k.ofs[q] = Z.ofs[q] + (L[q] - Z.ofs[q]) * g;
    if (g >= 1) { k.powrotT = -1; k.az = az; k.kat = kat; }
  } else {
    k.az = az; k.kat = kat;
    for (let q = 0; q < 3; q++) k.ofs[q] = L[q];
  }
  const c = ustawPoze(k, we.u, we.poza, we.kule), ped = r?.tor?.kadr;
  c.naObwodzie = false; c.bazaLotu = null; c.promienLotu = 0;
  if (r?.tor?.obwod.lad && we.R) {
    const luk = kadrLadu(c, we, r.u.srodekRingu, r.tor, dt);
    kwaternionBazy(c, c.quaternion); zastosujKadr(c, luk, we.kule);
  } else if (r?.tor?.obwod.waga) {      // obwód toru: kadr w ramie szyny położonej na burtę (`src/gra/tor/kadrObwodu.js`), do wolnej kamery przechodzi płynnie
    wygasObwod(r.tor, dt, k.tryb === 'wolna'); _okret[0] = we.u.X + we.poza[0]; _okret[1] = we.u.Y + we.poza[1]; _okret[2] = we.poza[2];
    kadrObwodu(c, r.tor, _okret, (q) => { kwaternionBazy(q, q.quaternion); zastosujKadr(q, null, we.kule); });
  }
  if (ped?.czynny && r.tor.prowadzi) {      // efekt pędu na torze (`src/gra/tor/kadrToru.js`): szersze pole widzenia, szarpnięcie, drżenie
    zastosujKadr(c, ped, we.kule);
  }
  const W = stepCameraHitShake(k.wstrzas, dt), o = c.wstrzas;
  const D = k.strzaly.krok(we.dtGry ?? dt), wx = c.wstrzasPx[0] = W.x + D.x, wy = c.wstrzasPx[1] = W.y + D.y;
  if (wx !== 0 || wy !== 0) {
    const j = 1 / Math.max(1e-6, c.pxNaJednostke);
    for (let q = 0; q < 3; q++) o[q] = (c.prawo[q] * wx + c.gora[q] * wy) * j;
    _wstrzas.przesuniecie = o; zastosujKadr(c, _wstrzas, we.kule);
  } else o[0] = o[1] = o[2] = 0;
  return c;
}

/** Zoom na ekranie [px / j. przy celu] z przejściowymi członami bitwy, ringu i reżysera kadru. */
export function zoomNaEkranie(k) {
  const log = (k.bitwa?.log || 0) + (k.ring?.log || 0) + (k.ring?.rezyser?.kadr.dLog || 0);
  return log ? k.zoom * Math.exp(log) : k.zoom;
}

/** Wynik kamery z bieżącej pozy (az, kat, ofs, zoom) nad okrętem w punkcie `poza` (fizyka). */
function ustawPoze(k, u, poza, kule) {
  const b = bazaWolnej(k.az, k.kat, k.baza);
  const zE = zoomNaEkranie(k);
  const d = odlegloscWolnej(zE, k.viewH);
  const c = k.cam;
  c.cel[0] = u.X + poza[0] + k.ofs[0]; c.cel[1] = u.Y + poza[1] + k.ofs[1]; c.cel[2] = poza[2] + k.ofs[2];
  c.position.x = c.cel[0] - b.przod[0] * d; c.position.y = c.cel[1] - b.przod[1] * d; c.position.z = c.cel[2] - b.przod[2] * d;
  kwaternionBazy(b, c.quaternion);
  for (let q = 0; q < 3; q++) { c.przod[q] = b.przod[q]; c.prawo[q] = b.prawo[q]; c.gora[q] = b.gora[q]; }
  _oko[0] = c.position.x; _oko[1] = c.position.y; _oko[2] = c.position.z;
  zakresPerspektywy(d, _oko, kule, _zakres, c.farMax);
  c.near = _zakres.near; c.far = _zakres.far;
  c.fov = KAMERA_GRY.fov; c.aspect = k.viewW / k.viewH; c.viewW = k.viewW; c.viewH = k.viewH;
  c.odleglosc = d; c.pxNaJednostke = zE; c.zoom = zE;
  c.stan = k.tryb === 'wolna' ? 'wolna' : (k.powrotT >= 0 ? 'powrot' : 'zablokowana');
  // środek kadru w układzie GRY (moduły z kadrem płaskim: niebo, ring, pas — culling i LOD)
  c.x = c.cel[0]; c.y = -c.cel[1];
  return c;
}
const _wstrzas = { oddalenie: 1, przesuniecie: null };
const _okret = [0, 0, 0], _oko = [0, 0, 0], _zakres = { near: 2, far: 1e6 };

/**
 * KADR MODUŁU na kamerze tej klatki (hak `poKamerze`, np. kadr skoku napędu) — czysty, spójny z `ustawPoze`:
 * `oddalenie` — mnożnik odległości oka od celu (> 1 dalej; kierunek patrzenia bez zmian, cel stoi), `przesuniecie` —
 * wektor sceny [3] (oko i cel razem), `fov` — przyrost pionowego pola widzenia [°]. Przelicza `position`, `cel`,
 * `odleglosc`, `pxNaJednostke` / `zoom` (skala przy celu), near / far (`zakresPerspektywy` z tymi samymi kulami
 * co `krokKamery`) i `x` / `y` (cel w układzie gry).
 * Orientacja (`quaternion`, `przod` / `prawo` / `gora`) bez zmian. Zwraca `c`.
 */
export function zastosujKadr(c, kadr = null, kule = null) {
  const odd = kadr && kadr.oddalenie > 0 ? kadr.oddalenie : 1, ps = kadr ? kadr.przesuniecie : null;
  const f = c.przod, P = c.position, d0 = c.odleglosc > 0 ? c.odleglosc : 1;
  // Tor i ręczny hipercruise rozszerzają pole widzenia o podany kąt [°] tylko w tej klatce.
  if (kadr?.fov) {
    const t = Math.tan(c.fov * DEG / 2);
    c.fov += kadr.fov; c.pxNaJednostke *= t / Math.tan(c.fov * DEG / 2); c.zoom = c.pxNaJednostke;
  }
  if (odd !== 1) {
    const d = d0 * odd;
    P.x = c.cel[0] - f[0] * d; P.y = c.cel[1] - f[1] * d; P.z = c.cel[2] - f[2] * d;
    c.odleglosc = d; c.pxNaJednostke /= odd; c.zoom = c.pxNaJednostke;
  }
  if (ps) {
    P.x += ps[0]; P.y += ps[1]; P.z += ps[2];
    c.cel[0] += ps[0]; c.cel[1] += ps[1]; c.cel[2] += ps[2];
  }
  _oko[0] = P.x; _oko[1] = P.y; _oko[2] = P.z;
  zakresPerspektywy(c.odleglosc, _oko, kule, _zakres, c.farMax);
  c.near = _zakres.near; c.far = _zakres.far;
  c.x = c.cel[0]; c.y = -c.cel[1];
  return c;
}

/**
 * Punkt sceny (X, Y, Z) → piksel CSS kadru kamery `c` (`k.cam`): out { x, y, glebia (odległość wzdłuż osi widoku),
 * przed (true — przed kamerą) }. Ten sam rzut co `Core3D.cameraPersp` (test).
 */
export function rzutNaEkran(c, X, Y, Z, out = { x: 0, y: 0, glebia: 0, przed: false }) {
  const vx = X - c.position.x, vy = Y - c.position.y, vz = Z - c.position.z;
  const g = vx * c.przod[0] + vy * c.przod[1] + vz * c.przod[2];
  const t = Math.tan(c.fov * DEG / 2);
  const ny = (vx * c.gora[0] + vy * c.gora[1] + vz * c.gora[2]) / (g * t);
  const nx = (vx * c.prawo[0] + vy * c.prawo[1] + vz * c.prawo[2]) / (g * t * c.aspect);
  out.x = c.viewW / 2 + nx * c.viewW / 2;
  out.y = c.viewH / 2 - ny * c.viewH / 2;
  out.glebia = g; out.przed = g > c.near;
  return out;
}

/**
 * Odległość wzdłuż promienia kursora (o, d) do punktu celu, gdy pod kursorem nie ma okrętu ani gruntu: płaszczyzna na wysokości okrętu gracza `p`, a w kamerach
 * czynności także głębokość najbliższego wroga (`kadr/czynnosci.js`). Wszystko w układzie fizyki.
 */
export function glebiaKursora(k, o, d, p) {
  if (k.czyn?.wl) return k.czyn.glebiaKursora(k, o, d, p);
  const t = Math.abs(d[2]) > 1e-4 ? (p[2] - o[2]) / d[2] : -1;
  return t > 0 ? t : 3000;
}

/** Piksel CSS (px, py) → promień sceny przez niego: { o: oko kamery bez wstrząsu, d: kierunek jednostkowy }. */
export function promienEkranu(k, px, py, out = { o: [0, 0, 0], d: [0, 0, 0] }) {
  const c = k.cam || k, t = Math.tan(c.fov * DEG / 2);
  const fy = ((c.viewH / 2 - py) / (c.viewH / 2)) * t, fx = ((px - c.viewW / 2) / (c.viewW / 2)) * t * c.aspect;
  const dx = c.przod[0] + c.prawo[0] * fx + c.gora[0] * fy, dy = c.przod[1] + c.prawo[1] * fx + c.gora[1] * fy, dz = c.przod[2] + c.prawo[2] * fx + c.gora[2] * fy;
  const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
  const w = c.wstrzas;
  out.o[0] = c.position.x - (w ? w[0] : 0); out.o[1] = c.position.y - (w ? w[1] : 0); out.o[2] = c.position.z - (w ? w[2] : 0);
  out.d[0] = dx / l; out.d[1] = dy / l; out.d[2] = dz / l;
  return out;
}
