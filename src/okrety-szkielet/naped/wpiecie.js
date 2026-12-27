// ============================================================
// NOWA GRA — WPIĘCIE AUTOMATU NAPĘDU W SCENĘ FIZYKI (krok 2 planu; moduł czysty rdzenia). `ScenaSzkieletu.krok` woła
// `krokNapedu(scena)` przed lotem gracza: automat (`automat.js`) dostaje stan ciała głównego gracza i stery z rozkazu
// strony, a oddaje ALBO stery autopilota (model lotu `lot.js` liczy je jak klawisze — obrót, dolot, hamulec, ślizg),
// ALBO prowadzenie kinematyczne (skok, rampa wyjścia, hipercruise: prędkość i obrót ciała wprost, bez modelu lotu)
// z flagą „duch” (bez styku okręt ↔ okręt — warp niewrażliwy, decyzja użytkownika 2026-10-11).
// Automat tworzy worker (`fizyka.worker.js`, `utworzNapedSceny`); lustro strony go nie ma — stan idzie migawką kroku
// (`migawka.js`: pole `naped`).
// ============================================================
import { NapedGracza } from './automat.js';
import { utworzLot, krokLotu, wejscieLotu } from '../lot.js';
import { createDriveTransmission } from '../../game/flight/driveTransmission.js';
import { MODELE_SZKIELETU } from '../modele.js';
import { ScianyNapedu } from './sciany.js';
import { POZIOM } from '../poziom.js';
import { wrogAutomatu } from '../walka/automat.js';
import { HYPERCRUISE_TUNE } from '../../data/driveModes.js';

const ZASIEG2 = HYPERCRUISE_TUNE.massLockRange ** 2;
const WROG = `HIPERCRUISE: wróg w promieniu ${HYPERCRUISE_TUNE.massLockRange / 1000} km`;

/** Automat napędu dla gracza sceny (kadłub i osiągi z tabeli lotu gry — te same co `ScenaSzkieletu.lot`). */
export function utworzNapedSceny(sc) {
  const g = sc.gracz;
  const klucz = sc.kluczGracza;
  const kadlub = (klucz && MODELE_SZKIELETU[klucz]?.naped) || 'atlas';
  const ob = g ? g.d.obrys : null;
  const dlugosc = ob ? ob.x1 - ob.x0 : 1800;
  const model = {
    utworzLotSym: () => { const s = utworzLot({ x: 0, y: 0, z: 0, kurs: 0 }); s.naped = createDriveTransmission({ hullClass: kadlub }); s.spec = s.naped.flightSpec; return s; },
    krokLotu, wejscieLotu
  };
  const n = new NapedGracza({ spec: sc.lot ? sc.lot.spec : createDriveTransmission({ hullClass: kadlub }).flightSpec, dlugosc, kadlub, model });
  n._gracz = g;
  return n;
}

const _stan = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, omega: 0, kat: 0 };
/** [j.] zapas strefy omijania okrętu sceny (kukły) ponad promień jego obrysu. */
export const ZAPAS_OKRETU = 1500;
/** Promień okrętu w płaszczyźnie (pół przekątnej obrysu modelu). */
function przeszkodaR(ok) {
  const ob = ok.d.obrys;
  return ob ? 0.5 * Math.sqrt((ob.x1 - ob.x0) ** 2 + (ob.y1 - ob.y0) ** 2) : 600;
}

/**
 * Krok automatu przed lotem gracza (raz na krok sceny). Zwraca wyjście automatu (`NapedGracza.wyj`) albo null (brak
 * gracza / automatu). Nowy gracz po resecie sceny — automat od nowa (cel i podróż znikają).
 */
export function krokNapedu(sc, dt) {
  const n = sc.naped, g = sc.gracz;
  if (!n || !g) return null;
  if (n._gracz !== g) { n.resetuj(); n._gracz = g; }
  const b = g.model.bodies[0];
  // Walka poprzedniego kroku jest już po przyroście czasu sceny. Rozkaz między krokami może wyczyścić zdarzenia obrazu.
  let powod = g.ostatnieTrafienie === sc.czas ? 'HIPERCRUISE: trafienie' : '';
  // kukły jako strefy omijania trasy (promień obrysu + zapas) — obiekty przepisywane w miejscu
  const P = n.przeszkody;
  P.length = sc.kukly.length;
  for (let i = 0; i < sc.kukly.length; i++) {
    const ok = sc.kukly[i], c = ok.model.bodies[0].pos, R = przeszkodaR(ok);
    // Te same aktywne okręty co dla wież. Prawdziwe położenie w 3D przed rzutowaniem przeszkód na poziom walki.
    if (!powod && wrogAutomatu(sc, g, ok, null)) {
      const dx = c.x - b.pos.x, dy = c.y - b.pos.y, dz = c.z - b.pos.z;
      if (dx * dx + dy * dy + dz * dz < ZASIEG2) powod = WROG;
    }
    const o = P[i] || (P[i] = { id: `okret:${i}`, nazwa: ok.d.nazwa || ok.d.klucz, x: 0, y: 0, z: 0, R: 0, rOmin: 0 });
    const h = c.z - (sc.zStartu ?? 0);
    o.x = c.x; o.y = c.y; o.z = h > POZIOM.granica || h < -POZIOM.granica ? h : 0; o.R = R; o.rOmin = ok.ai?.wezwany && ok.dzialajacy ? 0 : R + ZAPAS_OKRETU;   // eskorta leci z graczem i sama schodzi z drogi, jej wrak już nie
  }
  // ściany ringu: automat nie obraca okrętu w ścianę i nie oddaje sterów w jego bryle
  n.sciany = sc.ring != null && typeof n.krok === 'function' ? (n._sciany ??= new ScianyNapedu(sc)) : null;
  // wnętrzności: silniki główne poniżej progu — bez skoku i hipercruise'u (trwający przerwany)
  if (typeof n.ustawBlokadeSilnikow === 'function') n.ustawBlokadeSilnikow(!!(sc.wnetrznosci && sc.wnetrznosci.napedZablokowany(g)));   // (zastępcze automaty testów jej nie mają)
  n.blokadaHipera?.(powod);
  _stan.x = b.pos.x; _stan.y = b.pos.y; _stan.z = b.pos.z - (sc.zStartu ?? 0);
  _stan.vx = b.vel.x; _stan.vy = b.vel.y; _stan.vz = b.vel.z;
  _stan.yaw = g.kurs(); _stan.omega = b.angVel.z;
  _stan.R = g.model.D._refreshRot(b);
  _stan.kat = Math.asin(Math.max(-1, Math.min(1, _stan.R[6])));
  _stan.horyzont = sc.horyzont;
  _stan.przylot = sc.planeta21?.stan.przylot;
  return n.krok(_stan, sc.wejscie, dt);
}

/** Prowadzenie kinematyczne: prędkość i obrót ciała gracza z automatu (zamiast modelu lotu); pochylenie prowadzi scena (`wyj.kat`). */
export function zastosujKinematyke(sc, wyj) {
  const g = sc.gracz, b = g.model.bodies[0];
  b.vel.x = wyj.vx; b.vel.y = wyj.vy; b.vel.z = wyj.vz; b.angVel.z = wyj.omega;
  const s = sc.lot;
  if (s) { s.vx = wyj.vx; s.vy = wyj.vy; s.vz = wyj.vz; s.omega = wyj.omega; s.ciagGlowny = 0; }
  if (sc.sterDysz) { sc.sterDysz.pion = 0; sc.sterDysz.bok = 0; sc.sterDysz.obrot = 0; sc.sterDysz.pochyl = 0; sc.sterDysz.beczka = 0; }
  g.model.D.wake(b, g.model.D.config.wakeHoldFrames);
}
