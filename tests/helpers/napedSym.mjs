// Mini-symulacja lotu gracza dla testów automatu napędu (krok 2 nowej gry): ten sam model lotu (`lot.js`) co scena
// szkieletu, ciało = punkt (pozycja, prędkość, kurs, obrót); kinematyka z automatu jak `zastosujKinematyke`.
import { utworzLot, krokLotu, wejscieLotu } from '../../src/okrety-szkielet/lot.js';
import { createDriveTransmission } from '../../src/game/flight/driveTransmission.js';
import { NapedGracza } from '../../src/okrety-szkielet/naped/automat.js';

export const DT = 1 / 60;

export function modelLotu(kadlub = 'atlas') {
  return {
    utworzLotSym: () => { const s = utworzLot({ x: 0, y: 0, z: 0, kurs: 0 }); s.naped = createDriveTransmission({ hullClass: kadlub }); s.spec = s.naped.flightSpec; return s; },
    krokLotu, wejscieLotu
  };
}

/** Automat + punkt-okręt. kule (fizyka, z rOmin), start { x, y, yaw }; opcje — dodatkowe opcje `NapedGracza` (np. `warpDrive`). */
export function utworzSym(kule, start = { x: 0, y: 0, yaw: Math.PI / 2 }, pas = null, opcje = {}) {
  const model = modelLotu();
  const lot = model.utworzLotSym();
  const n = new NapedGracza({ spec: lot.spec, dlugosc: 1980, kadlub: 'atlas', model, ...opcje });
  n.ustawKule(kule, pas);
  const st = { x: start.x, y: start.y, z: start.z || 0, vx: 0, vy: 0, vz: 0, yaw: start.yaw ?? Math.PI / 2, omega: 0, kat: start.kat || 0 };
  const reka = wejscieLotu();
  // minOdKul — od powierzchni kuli (R); minOdBryly — od bryły z atmosferą i płytą ringu (max(R + atm, ring))
  const log = { minOdKul: Infinity, kulaMin: null, minOdBryly: Infinity, brylaMin: null, maxV: 0, kroki: 0 };
  function krok() {
    const o = n.krok(st, reka, DT);
    if (o.kinematyka) { st.vx = o.vx; st.vy = o.vy; st.vz = o.vz; st.omega = o.omega; }
    else {
      // wysokość: jak scena — stan lotu w środku przedziału PION (bez przycięcia), pion z modelu lotu
      lot.vx = st.vx; lot.vy = st.vy; lot.vz = st.vz; lot.kurs = st.yaw; lot.omega = st.omega; lot.x = st.x; lot.y = st.y; lot.z = 1000;
      krokLotu(lot, o.stery || reka, DT);
      st.vx = lot.vx; st.vy = lot.vy; st.vz = lot.vz; st.omega = lot.omega;
    }
    st.x += st.vx * DT; st.y += st.vy * DT; st.z += st.vz * DT;
    st.yaw += st.omega * DT;
    st.yaw = Math.atan2(Math.sin(st.yaw), Math.cos(st.yaw));
    // pochylenie dzioba jak scena: regulator ku kątowi z automatu, najwyżej 28°/s (`obrotKadluba.js`)
    const tempo = 28 * Math.PI / 180;
    st.kat += Math.max(-tempo, Math.min(tempo, (o.kat - st.kat) * 2.5)) * DT;
    for (const k of kule) {
      const d = Math.hypot(st.x - k.x, st.y - k.y, st.z - (k.z || 0)) - k.R;
      if (d < log.minOdKul) { log.minOdKul = d; log.kulaMin = k.id; }
      const db = d + k.R - Math.max(k.R + (k.atm || 0), k.ring || 0);
      if (db < log.minOdBryly) { log.minOdBryly = db; log.brylaMin = k.id; }
    }
    const v = Math.hypot(st.vx, st.vy, st.vz);
    if (v > log.maxV) log.maxV = v;
    log.kroki++;
    return o;
  }
  return { n, st, reka, krok, log, lot };
}
