// src/render/blocks/fighterBlock.js — blok migawki: myśliwce i bomby lotnicze w 3D (myśliwce 3D, etap E2; reguła `mysliwce`,
// „OBRAZ 3D”).
//
// Gra (src/game/fighterRenderFrame.js: `fillFighterRenderFrame`, `fillFighterBombFrame`) składa ramkę obrazu maszyn:
// poza w chwili klatki renderu (x, y, z z interpolacji między krokami fizyki, kurs), przechył, pochylenie nosa, ciąg,
// rodzaj (doktryna), strona i malowanie (bit 1 pola strony: 1 — piraci), kąt wieżyczki kanonierki, widoczność maskowania, stałe ziarno i promień; tylko maszyny
// widoczne — mgłę wojny, kropki soczewki skoku i maskowanie rozstrzyga gra. Bomby: punkt upadku w pozie renderu celu,
// wysokość, kurs, postęp spadania. Rakiety maszyn (przebudowa uzbrojenia 2026-12-03 — Żądło, Grom: pociski `z3` z
// `bullets`): położenie w chwili obrazu (ten sam wzór co WeaponFx — płomień i korpus razem), kurs, pochylenie, strona,
// promień korpusu. Worker renderu (i tryb `off` na stronie) rysuje z niej partie
// src/3d/fighters/fighters3D.js.
//
// Rejestracja (strona gry): `packer.addBlock(createFighterBlock())`, w klatce `frame.fighters = ramka`. Strona renderu:
// `applyFighterBlock(view.blocks.fighters, ramka)` (ramka z `createFighterFrame`). Czysty moduł (bez three, DOM, `window`).

/** Rodzaje maszyn (doktryny eskadr, src/data/fighterSquadrons.js) — indeks = numer partii obrazu. */
export const FIGHTER_KINDS = Object.freeze(['fighter', 'interceptor', 'strike', 'bomber', 'torpedo', 'gunship']);

/** Doktryna → numer rodzaju (nieznana — myśliwiec). */
export function fighterKindIndex(doctrine) {
  switch (doctrine) {
    case 'interceptor': return 1;
    case 'strike': return 2;
    case 'bomber': return 3;
    case 'torpedo': return 4;
    case 'gunship': return 5;
    default: return 0;
  }
}

export const FIGHTER_BLOCK = Object.freeze({
  HEAD: 4,                         // [maszyn, bomb, słowa użyte, rakiet]
  ITEM: Object.freeze({
    X: 0, Y: 1, Z: 2, YAW: 3, ROLL: 4, PITCH: 5, THRUST: 6, KIND: 7, SIDE: 8, TURRET: 9, CLOAK: 10, SEED: 11, RADIUS: 12,
    STRIDE: 13
  }),
  BOMB: Object.freeze({ X: 0, Y: 1, Z: 2, HEADING: 3, T: 4, SIDE: 5, RADIUS: 6, AGE: 7, STRIDE: 8 }),
  MISSILE: Object.freeze({ X: 0, Y: 1, Z: 2, YAW: 3, PITCH: 4, SIDE: 5, RADIUS: 6, STRIDE: 7 }),
  /** Najwięcej maszyn w bloku (kadr bitwy flot z lotniskowcami). */
  CAP: 512,
  /** Najwięcej bomb (= FIGHTER_BOMB_CAP puli bomb, src/game/fighterBombs.js). */
  BOMB_CAP: 256,
  /** Najwięcej rakiet maszyn w bloku (w kadrze — salwy eskadr). */
  MISSILE_CAP: 256
});

const B = FIGHTER_BLOCK;
const I = B.ITEM;
const J = B.BOMB;
const R = B.MISSILE;

/** Ramka obrazu myśliwców i bomb (strona gry i renderu — ten sam kształt). */
export function createFighterFrame(cap = B.CAP, bombCap = B.BOMB_CAP, missileCap = B.MISSILE_CAP) {
  const n = Math.max(1, cap | 0);
  const m = Math.max(1, bombCap | 0);
  const r = Math.max(1, missileCap | 0);
  return {
    cap: n,
    count: 0,
    x: new Float64Array(n),
    y: new Float64Array(n),
    z: new Float32Array(n),
    /** Kurs nosa w układzie gry [rad] (jak `npc.angle`). */
    yaw: new Float32Array(n),
    /** Przechył [rad]: > 0 — prawe skrzydło w dół (skręt w prawo, kąt gry rośnie). */
    roll: new Float32Array(n),
    /** Pochylenie nosa [rad]: > 0 — nos w górę (wznoszenie). */
    pitch: new Float32Array(n),
    thrust: new Float32Array(n),
    /** Kąt wieżyczki względem nosa w układzie gry [rad] (kanonierka; reszta 0). */
    turret: new Float32Array(n),
    /** Widoczność maskowania 0…1. */
    cloak: new Float32Array(n),
    /** Promień maszyny [j.] (`npc.radius` — skala bryły). */
    radius: new Float32Array(n),
    kind: new Uint8Array(n),
    /** Strona: 1 — gracz i sojusznicy, 0 — reszta. */
    side: new Uint8Array(n),
    /** Malowanie kadłuba: 0 — zwykłe, 1 — piraci (znak zastępczy do czasu własnych modeli piratów). */
    paint: new Uint8Array(n),
    seed: new Int32Array(n),
    bombCap: m,
    bombCount: 0,
    bx: new Float64Array(m),
    by: new Float64Array(m),
    bz: new Float32Array(m),
    bHeading: new Float32Array(m),
    bT: new Float32Array(m),
    bRadius: new Float32Array(m),
    bAge: new Float32Array(m),
    bSide: new Uint8Array(m),
    missileCap: r,
    missileCount: 0,
    mx: new Float64Array(r),
    my: new Float64Array(r),
    mz: new Float32Array(r),
    /** Kurs rakiety w układzie gry [rad]. */
    mYaw: new Float32Array(r),
    /** Pochylenie [rad]: > 0 — nos w górę. */
    mPitch: new Float32Array(r),
    mRadius: new Float32Array(r),
    mSide: new Uint8Array(r)
  };
}

export function fighterBlockSize() {
  return B.HEAD + B.CAP * I.STRIDE + B.BOMB_CAP * J.STRIDE + B.MISSILE_CAP * R.STRIDE;
}

/** Ramka → blok (Float64): maszyny, za nimi bomby. */
export function packFighterBlock(F, frame) {
  const n = Math.min(frame?.count | 0, B.CAP, frame?.cap | 0);
  let o = B.HEAD;
  for (let i = 0; i < n; i++, o += I.STRIDE) {
    F[o + I.X] = frame.x[i]; F[o + I.Y] = frame.y[i]; F[o + I.Z] = frame.z[i]; F[o + I.YAW] = frame.yaw[i];
    F[o + I.ROLL] = frame.roll[i]; F[o + I.PITCH] = frame.pitch[i]; F[o + I.THRUST] = frame.thrust[i];
    // Pole SIDE niesie stronę (bit 0) i malowanie (bit 1) — bez nowej kolumny rekordu.
    F[o + I.KIND] = frame.kind[i]; F[o + I.SIDE] = (frame.side[i] & 1) | ((frame.paint[i] & 1) << 1); F[o + I.TURRET] = frame.turret[i];
    F[o + I.CLOAK] = frame.cloak[i]; F[o + I.SEED] = frame.seed[i]; F[o + I.RADIUS] = frame.radius[i];
  }
  const m = Math.min(frame?.bombCount | 0, B.BOMB_CAP, frame?.bombCap | 0);
  for (let i = 0; i < m; i++, o += J.STRIDE) {
    F[o + J.X] = frame.bx[i]; F[o + J.Y] = frame.by[i]; F[o + J.Z] = frame.bz[i]; F[o + J.HEADING] = frame.bHeading[i];
    F[o + J.T] = frame.bT[i]; F[o + J.SIDE] = frame.bSide[i]; F[o + J.RADIUS] = frame.bRadius[i]; F[o + J.AGE] = frame.bAge[i];
  }
  const k = Math.min(frame?.missileCount | 0, B.MISSILE_CAP, frame?.missileCap | 0);
  for (let i = 0; i < k; i++, o += R.STRIDE) {
    F[o + R.X] = frame.mx[i]; F[o + R.Y] = frame.my[i]; F[o + R.Z] = frame.mz[i]; F[o + R.YAW] = frame.mYaw[i];
    F[o + R.PITCH] = frame.mPitch[i]; F[o + R.SIDE] = frame.mSide[i]; F[o + R.RADIUS] = frame.mRadius[i];
  }
  F[0] = n;
  F[1] = m;
  F[2] = o;
  F[3] = k;
}

/** Blok do `packer.addBlock` (faza begin). Brak ramki (`frame.fighters` null) — pusty blok. */
export function createFighterBlock() {
  return {
    name: 'fighters', f64: fighterBlockSize(), phase: 'begin',
    pack(blk, frame) {
      const F = blk.f64;
      if (!frame.fighters) { F[0] = 0; F[1] = 0; F[2] = B.HEAD; F[3] = 0; return; }
      packFighterBlock(F, frame.fighters);
    }
  };
}

/** Blok → ramka `out` (z `createFighterFrame`). Zwraca `out`. */
export function applyFighterBlock(blk, out) {
  const F = blk && blk.f64;
  out.count = 0;
  out.bombCount = 0;
  out.missileCount = 0;
  if (!F) return out;
  const nIn = F[0] | 0;
  const n = Math.min(nIn, B.CAP, out.cap);
  let o = B.HEAD;
  for (let i = 0; i < n; i++, o += I.STRIDE) {
    out.x[i] = F[o + I.X]; out.y[i] = F[o + I.Y]; out.z[i] = F[o + I.Z]; out.yaw[i] = F[o + I.YAW];
    out.roll[i] = F[o + I.ROLL]; out.pitch[i] = F[o + I.PITCH]; out.thrust[i] = F[o + I.THRUST];
    const sp = F[o + I.SIDE] | 0;
    out.kind[i] = F[o + I.KIND]; out.side[i] = sp & 1; out.paint[i] = (sp >> 1) & 1; out.turret[i] = F[o + I.TURRET];
    out.cloak[i] = F[o + I.CLOAK]; out.seed[i] = F[o + I.SEED]; out.radius[i] = F[o + I.RADIUS];
  }
  out.count = n;
  // bomby leżą za WSZYSTKIMI maszynami bloku (także tymi, których ramka nie zmieściła)
  o = B.HEAD + Math.min(nIn, B.CAP) * I.STRIDE;
  const m = Math.min(F[1] | 0, B.BOMB_CAP, out.bombCap);
  for (let i = 0; i < m; i++, o += J.STRIDE) {
    out.bx[i] = F[o + J.X]; out.by[i] = F[o + J.Y]; out.bz[i] = F[o + J.Z]; out.bHeading[i] = F[o + J.HEADING];
    out.bT[i] = F[o + J.T]; out.bSide[i] = F[o + J.SIDE]; out.bRadius[i] = F[o + J.RADIUS]; out.bAge[i] = F[o + J.AGE];
  }
  out.bombCount = m;
  // rakiety leżą za WSZYSTKIMI bombami bloku
  o = B.HEAD + Math.min(nIn, B.CAP) * I.STRIDE + Math.min(F[1] | 0, B.BOMB_CAP) * J.STRIDE;
  const k = Math.min(F[3] | 0, B.MISSILE_CAP, out.missileCap | 0);
  for (let i = 0; i < k; i++, o += R.STRIDE) {
    out.mx[i] = F[o + R.X]; out.my[i] = F[o + R.Y]; out.mz[i] = F[o + R.Z]; out.mYaw[i] = F[o + R.YAW];
    out.mPitch[i] = F[o + R.PITCH]; out.mSide[i] = F[o + R.SIDE]; out.mRadius[i] = F[o + R.RADIUS];
  }
  out.missileCount = k;
  return out;
}
