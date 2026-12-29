// Lot Bellatora nad miastem (strona złożona `dema/miasto-razem.html`) — MODEL LOTU. Czysty moduł: bez three i DOM.
//
// PŁASZCZYZNA JAK W GRZE (gracz w kadłubie `battleship`, index.html → physicsStep): liczby napędu z modułu gry
// (`createDriveTransmission` — tabela lotu `terran_battleship`: limit bojowy 643 j/s, ciąg 325 j/s² rosnący z obrotami
// rdzenia napędu, hamulec 400 j/s², ciąg wsteczny 120 j/s², boczny 80 j/s², obrót 30°/s przy 34°/s², opór trybu
// bojowego, regulator 800 j/s² ponad limitem, dopalacz Shift do 1440 j/s z ciągiem × 2,5) i te same zasady klawiszy:
//   W — ciąg naprzód (przeciw ruchowi wstecz mocniej — `counterThrust` gry),
//   S — hamulec do zatrzymania, dopiero potem ciąg wsteczny (automat retro gry: wsteczny od 22 j/s, wraca do hamulca,
//       gdy okręt leci naprzód szybciej niż 44 j/s); W + S — sam hamulec (oś ciągu = 0),
//   A / D — obrót; puszczony ster gasi obrót tabelowym przyspieszeniem kątowym,
//   Q / E — ciąg boczny z tabeli, Shift — dopalacz (bez paliwa dopalacza — demo).
// Gra nie odchyla dysz głównych w zakręcie (pchnięcie w bok przy pełnym ciągu) — tu obrót jest czysty.
// OŚ PIONOWA (gra jest płaska — plan „2D + wysokość”: docs/PLAN-lot-wysokosc.md): Spacja / C — dysze pionowe; puszczone — okręt trzyma
// wysokość (pion gaśnie `PION.trzymaj`). Wysokość środka okrętu w granicach `PION.minZ` … `PION.maxZ` (dno kadłuba
// leży 86 j. pod środkiem).
// Krok stały 1/60 s (PHYS_HZ gry); obraz interpoluje między krokami (`pozaLotu`). Jednostki: 1 j. = 1 m (skala gry).
import { createDriveTransmission, updateDriveTransmission, applyDriveSpeedGovernor, driveBoostSpeed } from '../game/flight/driveTransmission.js';
import { SHIP_PHYSICS } from '../game/flight/thrusterModel.js';
import { SHIP_STANCE_TUNE } from '../game/shipModes.js';

const DEG = Math.PI / 180;
/** Krok fizyki [s] — PHYS_HZ gry. */
export const KROK_LOTU = 1 / 60;
/** Kadłub napędu gracza (katalog gry: `battleship` → tabela lotu `terran_battleship`). */
export const KADLUB_NAPEDU = 'battleship';

/** Automat retro gracza (thrusterModel.js: RETRO_REVERSE_ENGAGE_SPEED, RETRO_REVERSE_RELEASE_FORWARD_SPEED). */
const RETRO = Object.freeze({ wlacz: 22, zwolnij: 44 });
/** Przeciwciąg gracza (physicsStep: counterThrustMul — ciąg naprzód przy ruchu wstecz). */
const KONTRA = Object.freeze({ maks: 1.75, skala: Math.max(600, SHIP_PHYSICS.SPEED * 4) });

/** Oś pionowa (nowa — demo): dysze pionowe, utrzymanie wysokości, granice wysokości środka okrętu [m]. */
export const PION = Object.freeze({
  przysp: 140,     // j/s² przy Spacji / C
  maks: 280,       // j/s
  trzymaj: 240,    // j/s² — puszczone Spacja / C: pion gaśnie do zera
  minZ: 110,       // dno kadłuba (−86 j.) ~24 m nad gruntem
  maxZ: 2000,
  // start nad dachami: najwyższe budowle stolicy ~650 m (kapitol na placu 625 m) — dno kadłuba ~634 m
  startZ: 720
});

/** Poza obrazu (nie fizyka): przechył w zakręcie i przy ciągu bocznym, pochylenie przy wznoszeniu. */
export const POZA_LOTU = Object.freeze({
  przechylObrotu: 0.55,     // rad przechyłu na rad/s obrotu (30°/s → ~16°… przycięte niżej)
  przechylBoku: 5 * DEG,    // Q / E
  przechylMaks: 12 * DEG,
  pochylMaks: 8 * DEG,
  pochylPredkosc: 300,      // j/s — mianownik kąta wznoszenia przy małej prędkości poziomej
  tau: 0.4                  // s — wygładzenie
});

/** Struga dysz głównych (obraz): jałowy płomyk, pełny ciąg, dopalacz (jak MAIN_EXHAUST_TUNE.boost gry), narastanie i opadanie [s]. */
export const STRUGA_LOTU = Object.freeze({ jalowy: 0.12, pelny: 1, dopalacz: 1.5, narasta: 0.12, opada: 0.3 });

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const zbliz = (v, cel, d) => (v < cel ? Math.min(cel, v + d) : v > cel ? Math.max(cel, v - d) : cel);
const zawin = (a) => { a %= 2 * Math.PI; if (a > Math.PI) a -= 2 * Math.PI; else if (a < -Math.PI) a += 2 * Math.PI; return a; };

/** Wejście lotu (klawisze trzymane) — obiekt wielokrotnego użytku. */
export function wejscieLotu() {
  return { naprzod: false, wstecz: false, lewo: false, prawo: false, bokL: false, bokP: false, gora: false, dol: false,
    dziobGora: false, dziobDol: false, beczkaL: false, beczkaP: false, dopalacz: false };
}

/**
 * Stan lotu. `kurs` — kąt dziobu w płaszczyźnie [rad] od +X (wschód) przeciwnie do zegara (π/2 — dziobem na północ).
 */
export function utworzLot({ x = 0, y = 0, z = PION.startZ, kurs = Math.PI / 2 } = {}) {
  const naped = createDriveTransmission({ hullClass: KADLUB_NAPEDU });
  const z0 = clamp(z, PION.minZ, PION.maxZ);
  return {
    x, y, z: z0, vx: 0, vy: 0, vz: 0, kurs, omega: 0,
    zadanyKat: 0, zadanyPrzechyl: 0, tempoBeczki: 0, obrotZ: 0, skretDziobu: 0,
    // obrót ustawienia kadłuba (`obrotKadluba.js`): tryb 'dysze' | 'dawny', stabilizacja (wył. — A/D też nie hamuje
    // sam), poziomowanie Spacją / automatem, polecenia drążka, pionowa składowa ustawienia z poprzedniego kroku,
    // budżet dysz osi kadłuba [rad/s², `momentDysz.js`] i udziały momentu osi dla obrazu dysz
    trybObrotu: 'dysze', stabilizacja: true, poziomowanie: false, cmdDziob: 0, cmdBeczka: 0, obrotZ0: 0, zadanyKurs: NaN,
    alfaDysz: null, uDysz: new Float64Array(3),
    // kurs A / D z momentu dysz (gracz, tryb 'dysze'): przyspieszenie wokół pionu [w lewo, w prawo] z żywych dysz albo
    // null (tabela: AI, dema, tryb dawny, kinematyka automatu), pełne (dysze całe — sufit momentu z niesymetrii ciągu),
    // zmiana tempa, którą dały dysze w tym kroku [rad/s], surowe stery (bez stabilizacji — A / D w osi kadłuba)
    alfaKursu: null, alfaKursuPelna: 0, dKurs: 0, surowyObrot: false, cmdKurs: 0,
    naped,
    spec: naped.flightSpec,
    wsteczny: false,        // automat retro: S daje ciąg wsteczny (po zatrzymaniu)
    hamowanieHipera: false, // przytrzymane S po wyjściu nie włącza wstecznego
    dopalacz: false,
    hamulec: false,
    ciagGlowny: 0,          // ciąg główny w tym kroku (0 / 1)
    rewers: 0, ciagWstecz: 0, // osłony silników 0…1 i moc gazu puszczonego do przodu (`ciagWsteczny.js`)
    // wnętrzności (`wnetrznosci/`): udział ciągu żywych silników, moment z niesymetrii [rad/s² na j/s² ciągu], mnożnik
    // zdolności obrotu, sufit momentu (× przyspieszenie obrotu tabeli) — domyślnie pełny ciąg (jak przed wnętrznościami)
    ciag: 1, momentCiagu: 0, znosCiagu: 0, obrotK: 1, momentMaks: 0.8, _alfaCiagu: 0,
    // tryb TARCZE gracza (`postawaLotu`): przyspieszenie obrotu i sufit prędkości obrotu (limit i ciąg — w napędzie)
    obrotPostawa: 1, obrotMaksPostawa: 1,
    // gęste powietrze (`oporPowietrza.js`): mnożnik ciągu bocznego i tłumienie obrotu bez stabilizacji [1/s]
    bokPowietrza: 1, tlumObrotu: 0,
    ped: 0, pedPoziom: 0,   // pęd wyniesiony znad planety [j/s] (`pedOdlotu`), 0 — zwykłe limity
    struga: STRUGA_LOTU.jalowy,
    przechyl: 0, pochyl: 0, // poza obrazu [rad]
    predkosc: 0,            // prędkość pozioma [j/s]
    kroki: 0,
    // stan sprzed ostatniego kroku (interpolacja obrazu)
    p: { x, y, z: z0, kurs, przechyl: 0, pochyl: 0, struga: STRUGA_LOTU.jalowy }
  };
}

const _v = { x: 0, y: 0 };

/**
 * Tryb TARCZE (dawna postawa „TARCZE” starej gry, `SHIP_STANCE_TUNE.shield`): limit lotu × 0,4 i ciąg × 0,5 (regulator
 * i ciąg napędu — `stanceLimit` / `stanceThrust`), przyspieszenie obrotu × 0,45, sufit obrotu × 0,55. wl = false — pełny lot.
 */
export function postawaLotu(s, wl) {
  const P = SHIP_STANCE_TUNE.shield;
  s.naped.stanceLimit = wl ? P.speed : 1;
  s.naped.stanceThrust = wl ? P.thrust : 1;
  s.obrotPostawa = wl ? P.turn : 1;
  s.obrotMaksPostawa = wl ? P.turnRate : 1;
}

/**
 * Kurs A / D z MOMENTU DYSZ (gracz, prośba użytkownika 2026-12-21: „przenieś też A/D na moment z dysz”): komputer lotu
 * zadaje tempo (ster × limit obrotu tabeli, puszczony — 0), dysze rozpędzają i hamują najwyżej o przyspieszenie z żywych
 * dysz i bezwładności (`s.alfaKursu`), a moment z niesymetrii ciągu równoważą z tego samego budżetu. Surowe stery (bez
 * stabilizacji): tu działa tylko niesymetria ciągu, A / D daje moment w osi kadłuba w `obrotKadluba.js`.
 */
function krokKursuDysz(s, ster, wmax, dt) {
  const zab = s._alfaCiagu * dt;
  s._alfaCiagu = 0; s.dKurs = 0;
  if (!s.surowyObrot) {
    const d = ster * wmax - s.omega - zab;
    s.dKurs = clamp(d, -s.alfaKursu[1] * dt, s.alfaKursu[0] * dt);
  }
  s.omega += zab + s.dKurs;
}

/** Pion po kroku dysz: rozpędzają najwyżej do `maks`, ale szybszego (po odlocie z planety) nie tną. Przeciw niemu hamują tempem `ham`. */
function pionBezCiecia(vz, dv, ham, maks = PION.maks) {
  if (vz >= -maks && vz <= maks) return clamp(vz + dv, -maks, maks);
  return dv * vz >= 0 ? vz : zbliz(vz, 0, Math.max(Math.abs(dv), ham));
}

/**
 * PĘD ODLOTU (gracz): prędkość wyniesiona znad planety jest wyższa niż limit bojowy. Na ciągu zostaje, puszczony gaz wytraca ją
 * tempem dysz trzymających wysokość, a nie regulatorem napędu. Woła scena przed `krokLotu`; `v` — cała prędkość ciała.
 */
export function pedOdlotu(s, v, ciag, dt) {
  if (!(s.ped > 0)) return;
  // na ciągu silnik odrabia to, co co krok zjada tłumienie silnika fizyki; większy ubytek (zderzenie, S) zostaje
  const poziom = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
  s.ped = Math.min(s.ped, ciag ? v + 60 : v);
  if (s.ped <= s.spec.maxSpeed) s.ped = 0;
  // limit regulatora w poziomie: na ciągu reszta pędu ponad to, co jest w pionie, bez ciągu równe hamowanie (pion hamuje osobno)
  s.pedPoziom = !s.ped ? 0 : ciag ? Math.sqrt(Math.max(0, s.ped * s.ped - s.vz * s.vz)) : Math.max(0, poziom - PION.trzymaj * dt);
}

/** Jeden krok fizyki lotu (dt — krok stały). */
export function krokLotu(s, w, dt = KROK_LOTU, szybowanie = null, pionDziobu = 0) {
  const p = s.p;
  p.x = s.x; p.y = s.y; p.z = s.z; p.kurs = s.kurs; p.przechyl = s.przechyl; p.pochyl = s.pochyl; p.struga = s.struga;
  const sp = s.spec;
  const cos = Math.cos(s.kurs), sin = Math.sin(s.kurs);

  // — oś ciągu jak flightControl gry: W − S; S trzymane = hamulec (także z W)
  const os = s.ciag > 0 ? (w.naprzod ? 1 : 0) - (w.wstecz ? 1 : 0) : 0;
  const glowny = os > 0 ? os : 0;
  // Przytrzymane S po zatrzymaniu hipercruise'u pozostaje hamulcem do puszczenia klawisza.
  if (!w.wstecz) s.hamowanieHipera = false;
  const retro = os < 0 && !s.hamowanieHipera ? -os : 0;
  s.hamulec = s.ciag > 0 && !!w.wstecz;
  s.dopalacz = s.ciag > 0 && !!w.dopalacz;
  s.naped.boostLimit = s.dopalacz ? driveBoostSpeed(s.naped) : 0;
  if (s.ped > 0) s.naped.boostLimit = Math.max(s.naped.boostLimit, s.pedPoziom);

  // — automat retro (thrusterModel.resolveRetroThrusterState)
  const vFwd = s.vx * cos + s.vy * sin;
  const v0 = Math.sqrt(s.vx * s.vx + s.vy * s.vy + (szybowanie ? s.vz * s.vz : 0));
  if (szybowanie || retro <= 1e-3) s.wsteczny = false;
  else if (s.wsteczny) { if (vFwd > RETRO.zwolnij) s.wsteczny = false; }
  else if (v0 <= RETRO.wlacz) s.wsteczny = true;

  // — obroty rdzenia napędu (gra: updateDriveTransmission) → ciąg główny = SPEED × mainForceScale
  updateDriveTransmission(s.naped, v0, glowny, dt);
  let ax = 0, ay = 0;
  if (glowny > 0) {
    const kontra = 1 + KONTRA.maks * clamp(-vFwd / KONTRA.skala, 0, 1);
    const a = SHIP_PHYSICS.SPEED * s.naped.mainForceScale * (s.dopalacz ? SHIP_PHYSICS.BOOST_MULT : 1) * kontra * glowny * s.ciag;
    // W locie szybowym główny ciąg jest skierowany wzdłuż rzeczywistej osi
    // kadłuba. Regulator ogranicza gaz, zachowując pęd po puszczeniu W.
    if (szybowanie) {
      const t = a * clamp(((s.dopalacz ? 5100 : 1550) - v0) / 140, 0, 1);
      ax += t * szybowanie.dx; ay += t * szybowanie.dy; s.vz += t * szybowanie.dz * dt;
    } else if (pionDziobu) {
      const poziom = a * Math.sqrt(Math.max(0, 1 - pionDziobu*pionDziobu));
      ax += cos * poziom; ay += sin * poziom;
      if (!w.gora && !w.dol) s.vz = pionBezCiecia(s.vz, a * pionDziobu * dt, PION.przysp * dt, Math.max(PION.maks, s.ped * Math.abs(pionDziobu)));
    } else { ax += cos * a; ay += sin * a; }
    // ciąg niesymetryczny (zniszczone silniki po jednej burcie): linia ciągu poza środkiem masy — ZNOS w bok (składowa
    // ciągu w stronę martwych dysz) i moment (niżej, po sterach: skręt w stronę martwych łatwiejszy, w stronę żywych trudniejszy)
    if (s.znosCiagu !== 0) { const l = -a * s.znosCiagu; ax += -sin * l; ay += cos * l; }
    if (s.momentCiagu !== 0) {
      // momentMaks ≤ 0,9 · obrotK — stery (obrotK) zawsze przeważają; z dysz: całe dysze zwrotu przeważają, rozbite nie
      const amax = s.momentMaks * (s.alfaKursu ? s.alfaKursuPelna : sp.turnAccel * DEG);
      const al = -a * s.momentCiagu;     // żywe po lewej (+Y) burcie, ciąg +X → moment w prawo (−Z)
      s._alfaCiagu = al > amax ? amax : al < -amax ? -amax : al;
    }
  }
  // — wsteczny po zatrzymaniu: tabelowy ciąg, prędkość wstecz do `reverseSpeedFrac` limitu (jak okręty z tabeli)
  if (retro > 0 && s.wsteczny && -vFwd < sp.maxSpeed * (sp.reverseSpeedFrac || 0.4)) {
    ax -= cos * sp.reverseAccel * retro * s.ciag; ay -= sin * sp.reverseAccel * retro * s.ciag;   // wsteczny × udział silników
  }
  // — ciąg boczny Q / E (+ — lewa burta: (−sin, cos))
  const bok = (w.bokL ? 1 : 0) - (w.bokP ? 1 : 0);
  if (bok !== 0) { const b = sp.strafeAccel * s.bokPowietrza * bok; ax += -sin * b; ay += cos * b; }
  s.vx += ax * dt; s.vy += ay * dt;
  s.ciagGlowny = glowny;

  if (szybowanie) {
    // Hamowanie manewrowe wzdłuż całego wektora lotu, także w nurkowaniu.
    if (s.hamulec && v0 > 0) {
      const k = Math.max(0, 1 - s.naped.brakeAccel * s.ciag * dt / v0);
      s.vx *= k; s.vy *= k; s.vz *= k;
    }
  } else {
    // — opór trybu bojowego (gra: pow(linearFriction, dt · 60))
    // (na ciągu nie zjada pędu z odlotu, bo przy takiej prędkości silnik by go nie odrobił)
    const opor = s.ped > 0 && glowny > 0 ? 1 : Math.pow(s.naped.linearFriction, dt * 60);
    s.vx *= opor; s.vy *= opor;

    // — hamulec S przed wstecznym (gra: tłumik z tabelowym `decel` przeciw całej prędkości)
    if (s.hamulec && !s.wsteczny) {
      const v = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
      if (v > 1e-4) {
        const d = Math.min(v, s.naped.brakeAccel * s.ciag * dt);   // hamulec × udział silników (wnętrzności)
        s.vx -= (s.vx / v) * d; s.vy -= (s.vy / v) * d;
      }
    }

    // — regulator prędkości gry (limit bojowy albo dopalacza)
    _v.x = s.vx; _v.y = s.vy;
    applyDriveSpeedGovernor(s.naped, _v, dt);
    s.vx = _v.x; s.vy = _v.y;
  }

  // — obrót: tabelowe przyspieszenie i limit; puszczony ster — hamowanie (gra: brakeTurnAccel / 1,5 = turnAccel);
  //   gracz z wyłączoną stabilizacją (`obrotKadluba.js`) — bez hamowania: kurs obraca się dalej, aż go wyhamuje
  const ster = (w.lewo ? 1 : 0) - (w.prawo ? 1 : 0);
  const wmax = sp.turnRate * DEG * s.obrotMaksPostawa, ok = s.obrotK * s.obrotPostawa;
  if (s.alfaKursu) krokKursuDysz(s, ster, wmax, dt);
  else if (ster !== 0) s.omega = clamp(s.omega + ster * sp.turnAccel * ok * DEG * dt, -wmax, wmax);
  else if (s.stabilizacja !== false || s.poziomowanie) s.omega = zbliz(s.omega, 0, (s.naped.brakeTurnAccel / 1.5) * ok * dt);
  if (s._alfaCiagu !== 0) { s.omega = clamp(s.omega + s._alfaCiagu * dt, -wmax, wmax); s._alfaCiagu = 0; }
  s.kurs = zawin(s.kurs + s.omega * dt);

  if (!szybowanie) {
    // — pion (demo): dysze pionowe, utrzymanie wysokości, granice
    const pion = (w.gora ? 1 : 0) - (w.dol ? 1 : 0);
    if (pion !== 0) s.vz = pionBezCiecia(s.vz, pion * PION.przysp * dt, PION.trzymaj * dt);
    else if (!glowny || !pionDziobu) s.vz = zbliz(s.vz, 0, PION.trzymaj * dt);
  }

  s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
  if (s.z < PION.minZ) { s.z = PION.minZ; if (s.vz < 0) s.vz = 0; }
  else if (s.z > PION.maxZ) { s.z = PION.maxZ; if (s.vz > 0) s.vz = 0; }
  s.predkosc = Math.sqrt(s.vx * s.vx + s.vy * s.vy);

  // — obraz: struga (moc z ciągu, dopalacz × 1,5), przechył i pochylenie (wygładzone)
  const S = STRUGA_LOTU;
  const celStrugi = glowny > 0 ? (s.dopalacz ? S.dopalacz : S.pelny) : S.jalowy;
  s.struga += (celStrugi - s.struga) * (1 - Math.exp(-dt / (celStrugi > s.struga ? S.narasta : S.opada)));
  const Z = POZA_LOTU;
  const celPrzechyl = clamp(-s.omega * Z.przechylObrotu - bok * Z.przechylBoku, -Z.przechylMaks, Z.przechylMaks);
  const celPochyl = clamp(-Math.atan2(s.vz, Math.max(s.predkosc, Z.pochylPredkosc)), -Z.pochylMaks, Z.pochylMaks);
  const k = 1 - Math.exp(-dt / Z.tau);
  s.przechyl += (celPrzechyl - s.przechyl) * k;
  s.pochyl += (celPochyl - s.pochyl) * k;
  s.kroki++;
  return s;
}

/**
 * Zegar kroków stałych: dokłada czas klatki (najwyżej `maksKlatka` s — karta w tle, przestój) i robi tyle kroków, ile
 * się zmieści. Zwraca α (0…1) do interpolacji obrazu między stanem sprzed kroku i po nim. `poKroku(s, dt)` — wołane po
 * każdym kroku (etap 2: krok solvera wokseli z pozą kadłuba sprzed kroku w `s.p` i po nim w `s`).
 */
export function prowadzLot(s, w, dtKlatki, zegar, maksKlatka = 0.25, poKroku = null) {
  zegar.zapas = (zegar.zapas || 0) + clamp(Number(dtKlatki) || 0, 0, maksKlatka);
  while (zegar.zapas >= KROK_LOTU) {
    krokLotu(s, w, KROK_LOTU);
    zegar.zapas -= KROK_LOTU;
    if (poKroku) poKroku(s, KROK_LOTU);
  }
  return clamp(zegar.zapas / KROK_LOTU, 0, 1);
}

/** Poza obrazu w chwili α między krokami (wynik do `out`). */
export function pozaLotu(s, a, out) {
  const p = s.p;
  out.x = p.x + (s.x - p.x) * a;
  out.y = p.y + (s.y - p.y) * a;
  out.z = p.z + (s.z - p.z) * a;
  out.kurs = p.kurs + zawin(s.kurs - p.kurs) * a;
  out.przechyl = p.przechyl + (s.przechyl - p.przechyl) * a;
  out.pochyl = p.pochyl + (s.pochyl - p.pochyl) * a;
  out.struga = p.struga + (s.struga - p.struga) * a;
  return out;
}

/** Przeniesienie okrętu w punkt (kadr panelu): wysokość i kurs zostają, ruch staje. */
export function przeniesLot(s, x, y) {
  s.x = x; s.y = y; s.vx = 0; s.vy = 0; s.vz = 0; s.omega = 0; s.wsteczny = false;
  const p = s.p;
  p.x = x; p.y = y; p.z = s.z; p.kurs = s.kurs;
}
