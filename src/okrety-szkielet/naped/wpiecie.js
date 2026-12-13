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

const _stan = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, omega: 0 };

/**
 * Krok automatu przed lotem gracza (raz na krok sceny). Zwraca wyjście automatu (`NapedGracza.wyj`) albo null (brak
 * gracza / automatu). Nowy gracz po resecie sceny — automat od nowa (cel i podróż znikają).
 */
export function krokNapedu(sc, dt) {
  const n = sc.naped, g = sc.gracz;
  if (!n || !g) return null;
  if (n._gracz !== g) { n.resetuj(); n._gracz = g; }
  const b = g.model.bodies[0];
  _stan.x = b.pos.x; _stan.y = b.pos.y; _stan.z = b.pos.z - (sc.zStartu ?? 0);
  _stan.vx = b.vel.x; _stan.vy = b.vel.y; _stan.vz = b.vel.z;
  _stan.yaw = g.kurs(); _stan.omega = b.angVel.z;
  return n.krok(_stan, sc.wejscie, dt);
}

/** Prowadzenie kinematyczne: prędkość i obrót ciała gracza z automatu (zamiast modelu lotu), poziomowanie zostaje. */
export function zastosujKinematyke(sc, wyj) {
  const g = sc.gracz, b = g.model.bodies[0];
  b.vel.x = wyj.vx; b.vel.y = wyj.vy; b.vel.z = wyj.vz; b.angVel.z = wyj.omega;
  const s = sc.lot;
  if (s) { s.vx = wyj.vx; s.vy = wyj.vy; s.vz = wyj.vz; s.omega = wyj.omega; s.ciagGlowny = 0; }
  if (sc.sterDysz) { sc.sterDysz.pion = 0; sc.sterDysz.bok = 0; sc.sterDysz.obrot = 0; }
  g.model.D.wake(b, g.model.D.config.wakeHoldFrames);
}
