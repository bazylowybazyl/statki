// src/render/blocks/spotterDroneBlock.js — blok migawki: drony zwiadowcze gracza (src/game/spotterDrone.js).
//
// Gra (`SpotterDroneSystem.fillRenderFrame`) składa ramkę obrazu dronów: poza w chwili klatki renderu (x, y gry), wysokość
// obrazu nad płaszczyzną gry (z — ta sama, przy której HUD drona rysuje napis stanu i pasek HP), kurs gry, ciąg 0…1,
// wiek, numer drona i flagi (aktywny — dron podglądu PiP, na stanowisku, powrót). Obraz (src/3d/spotterDrone/
// spotterDrones3D.js) rysuje z niej korpusy i światła: strona w trybie off tę samą ramkę, worker po `applySpotterDroneBlock`.
// Drony w kropkach soczewki skoku gracza odfiltrowuje gra (ramka niesie tylko drony do narysowania).
//
// Rejestracja (strona gry): `packer.addBlock(createSpotterDroneBlock())`, w klatce `frame.spotter = ramka`. Strona renderu:
// `applySpotterDroneBlock(view.blocks.spotter, ramka)` (ramka z `createSpotterDroneFrame`). Czysty moduł (bez three, DOM,
// `window`).

export const SPOTTER_BLOCK = Object.freeze({
  HEAD: 2,                         // [dronów, słowa użyte]
  ITEM: Object.freeze({ X: 0, Y: 1, Z: 2, ANG: 3, THRUST: 4, AGE: 5, UID: 6, FLAGS: 7, STRIDE: 8 }),
  /** Najwięcej dronów w bloku (gra trzyma ich najwyżej `DRONE_CONFIG.maxDrones` = 3). */
  CAP: 8,
  /** Flagi drona: aktywny (podgląd PiP) — obraz go wyróżnia. */
  ACTIVE: 1,
  /** Flagi drona: na stanowisku (krąży wokół punktu). */
  STATION: 2,
  /** Flagi drona: powrót do statku (RTB). */
  RETURNING: 4
});

const B = SPOTTER_BLOCK;
const I = B.ITEM;

/** Ramka obrazu dronów (strona gry i renderu — ten sam kształt). */
export function createSpotterDroneFrame(cap = B.CAP) {
  const n = Math.max(1, cap | 0);
  return {
    cap: n,
    count: 0,
    x: new Float64Array(n),
    y: new Float64Array(n),
    z: new Float32Array(n),
    ang: new Float32Array(n),
    thrust: new Float32Array(n),
    age: new Float32Array(n),
    uid: new Int32Array(n),
    flags: new Uint8Array(n)
  };
}

export function spotterDroneBlockSize() {
  return B.HEAD + B.CAP * I.STRIDE;
}

/** Ramka → blok (Float64). */
export function packSpotterDroneBlock(F, frame) {
  const n = Math.min(frame?.count | 0, B.CAP);
  let o = B.HEAD;
  for (let i = 0; i < n; i++, o += I.STRIDE) {
    F[o + I.X] = frame.x[i]; F[o + I.Y] = frame.y[i]; F[o + I.Z] = frame.z[i]; F[o + I.ANG] = frame.ang[i];
    F[o + I.THRUST] = frame.thrust[i]; F[o + I.AGE] = frame.age[i]; F[o + I.UID] = frame.uid[i];
    F[o + I.FLAGS] = frame.flags[i];
  }
  F[0] = n;
  F[1] = o;
}

/** Blok do `packer.addBlock` (faza begin). Brak ramki (`frame.spotter` null) — pusty blok. */
export function createSpotterDroneBlock() {
  return {
    name: 'spotter', f64: spotterDroneBlockSize(), phase: 'begin',
    pack(blk, frame) {
      const F = blk.f64;
      if (!frame.spotter) { F[0] = 0; F[1] = B.HEAD; return; }
      packSpotterDroneBlock(F, frame.spotter);
    }
  };
}

/** Blok → ramka `out` (z `createSpotterDroneFrame`). Zwraca `out`. */
export function applySpotterDroneBlock(blk, out) {
  const F = blk && blk.f64;
  out.count = 0;
  if (!F) return out;
  const n = Math.min(F[0] | 0, B.CAP, out.cap);
  let o = B.HEAD;
  for (let i = 0; i < n; i++, o += I.STRIDE) {
    out.x[i] = F[o + I.X]; out.y[i] = F[o + I.Y]; out.z[i] = F[o + I.Z]; out.ang[i] = F[o + I.ANG];
    out.thrust[i] = F[o + I.THRUST]; out.age[i] = F[o + I.AGE]; out.uid[i] = F[o + I.UID];
    out.flags[i] = F[o + I.FLAGS];
  }
  out.count = n;
  return out;
}
