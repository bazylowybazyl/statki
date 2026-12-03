// src/game/weapons3D.js
//
// BROŃ W 3D (myśliwce 3D, etap E4, 2026-12-02; reguła `mysliwce`, „Broń w 3D”). Okręty zostają w płaszczyźnie gry
// (fizyka 2D, silnik belek), ich bryła zajmuje w pionie pas [zBot, zTop] (src/data/hullBands.js); myśliwce latają
// w 3D. Pocisk z ROZGRYWKĄ 3D (`b.z3 === true`: pole `z`, prędkość `vz`, odziedziczona `ivz`) trafia:
//   • kadłub — tylko w pasie (wysokość pocisku na odcinku kroku w [zBot − r, zTop + r]); pocisk nad / pod pasem
//     leci dalej; pocisk, który wchodzi w pas nad obrysem (nurkowanie), trafia pokład w punkcie wejścia w pas;
//     tarcza zajmuje ten sam pas (walec nad obrysem tarczy);
//   • myśliwiec — kulę 3D o promieniu encji (także pocisk płaski: z = 0 mija maszynę nad płaszczyzną).
// Działa główne okrętów zostają płaskie (z = 0) — myśliwca nad pasem nie dosięgną; broń płaska go nie wybiera
// (`flatShotReaches`). Obrona punktowa i flak celują w prawdziwe z (wyprzedzenie 3D — `leadAim3D`).
// Przy z = 0 wszędzie (`?mysliwcePlasko=1`) gra liczy dawnymi ścieżkami 2D — bit w bit.
//
// Moduł CZYSTY: bez window, DOM i three; bez alokacji (wyniki w tablicach / obiektach wołającego).

/** Strojenie broni 3D (gra: window.Weapons3DTune). */
export const WEAPONS3D_TUNE = {
  /** Pocisk 3D łapie płaskie przeszkody świata (ring, doki, stacje, olbrzymy pasa, drony naprawcze, statki ruchu)
   *  tylko przy |z| ≤ tyle [j.] — słup okrętu silnika belek (HULL_BODY_CONFIG.shipColumn). */
  worldBand: 70,
  /** Płaski pocisk / wybuch sięga myśliwca, gdy |z_maszyny − z| ≤ promień + tyle [j.]. */
  craftPad: 4,
  /** Celowanie w okręt z wysokości: wysokość punktu celowania w pasie zwężonym o tyle wysokości pasa z obu stron. */
  aimInset: 0.25,
  /** Sufit czasu lotu w wyprzedzeniu 3D [s] (jak getLeadAim). */
  leadMaxT: 2.0,
  /** Torpeda lotnicza: wysokość docelowa w pasie zwężonym o tyle wysokości z obu stron; zejście kończy się w tej
   *  części czasu dolotu do burty (reszta lotu w pasie); sufit |vz| — ułamek prędkości torpedy. */
  torpInset: 0.3,
  torpLeadFrac: 0.5,
  torpVzMax: 0.35,
  /** ZAPALNIK ZBLIŻENIOWY CIWS przeciw maszynom (decyzja użytkownika 2026-12-03): pocisk działka obrony punktowej
   *  (`type: 'ciws'`, gracz i NPC) wybucha, gdy na odcinku kroku w ruchu względnym minie kulę maszyny o tyle [j.]
   *  (najbliższe podejście 3D ≤ promień maszyny + pocisku + ciwsFuse), i rani ją. Torpedy i rakiety — bez zmian.
   *  0 — bez zapalnika (dawny wynik). */
  ciwsFuse: 20
};

/** Liczniki rozgrywki 3D (narzędzia: window.Weapons3DStats; gra tylko dodaje). */
export const WEAPONS3D_STATS = {
  /** Pocisk 3D przeleciał nad / pod pasem kadłuba, który w 2D by trafił. */
  overBand: 0,
  underBand: 0,
  /** Trafienia pocisków 3D w kadłub (pas) i w tarczę (walec pasa), w myśliwca (kula). */
  bandHull: 0,
  bandShield: 0,
  craftHit: 0,
  /** Wejście w pas nad obrysem (pokład / dno) — część bandHull + bandShield. */
  deckEntry: 0,
  /** Myśliwiec poza zasięgiem pocisku płaskiego pominięty przy wyborze celu broni płaskiej. */
  flatSkip: 0,
  /** Trafienia CIWS w maszynę z zapalnika zbliżeniowego (kula bez zapalnika by ją minęła) — część craftHit. */
  ciwsFuse: 0,
  reset() {
    this.overBand = 0; this.underBand = 0; this.bandHull = 0; this.bandShield = 0; this.craftHit = 0;
    this.deckEntry = 0; this.flatSkip = 0; this.ciwsFuse = 0;
  }
};

/**
 * Zapalnik zbliżeniowy pocisku `b` przeciw maszynie [j.] — dodatek do promienia kuli trafienia: CIWS (`type: 'ciws'`)
 * przy włączonej broni 3D (`on` — w grze `fighters3DOn()`; płasko — 0, wynik bit w bit jak dawniej), reszta — 0.
 */
export function craftFuseRadius(b, on, T = WEAPONS3D_TUNE) {
  if (!on || b.type !== 'ciws') return 0;
  const f = T.ciwsFuse;
  return f > 0 ? f : 0;
}

/** Czy encja to maszyna latająca w 3D (myśliwiec, bombowiec…) — pole `fighter` encji. */
export function isCraft(e) {
  return !!e && e.fighter === true;
}

/** Wysokość encji w rozgrywce [j.]: myśliwiec — `z`, reszta (okręty, gracz, stacje) — 0. */
export function craftZ(e) {
  if (!e || e.fighter !== true) return 0;
  const z = e.z;
  return typeof z === 'number' && z === z ? z : 0;
}

/**
 * Czy pocisk / wybuch na wysokości `z` (domyślnie płaski — 0) sięga encji `e`: okręt — zawsze (płaszczyzna gry
 * leży w pasie każdego kadłuba), myśliwiec — gdy |z_maszyny − z| ≤ promień + `craftPad`.
 */
export function flatShotReaches(e, z = 0, pad = WEAPONS3D_TUNE.craftPad) {
  if (!e || e.fighter !== true) return true;
  const dz = craftZ(e) - z;
  const r = (Number(e.radius) || 0) + pad;
  return dz <= r && dz >= -r;
}

/**
 * Odcinek pocisku w pasie [lo, hi]: przedział ułamków odcinka [tIn, tOut] ⊂ [0, 1], w którym z leży w pasie
 * (z liniowe od z0 do z1). Wynik w `out[0]`, `out[1]`; false — odcinek mija pas.
 */
export function bandSpan(z0, z1, lo, hi, out) {
  if (z0 === z1) {
    if (z0 < lo || z0 > hi) return false;
    out[0] = 0; out[1] = 1;
    return true;
  }
  const inv = 1 / (z1 - z0);
  let a = (lo - z0) * inv;
  let b = (hi - z0) * inv;
  if (a > b) { const t = a; a = b; b = t; }
  if (a < 0) a = 0;
  if (b > 1) b = 1;
  if (a > b) return false;
  out[0] = a; out[1] = b;
  return true;
}

/**
 * Czas wejścia odcinka 3D (x0, y0, z0) → (x1, y1, z1) w kulę (cx, cy, cz, r) jako ułamek odcinka [0, 1]:
 * 0 — początek w kuli, −1 — mija (wzór segmentCircleToi z projectileTrajectory.js w 3D).
 */
export function segmentSphereToi(x0, y0, z0, x1, y1, z1, cx, cy, cz, radius) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dz = z1 - z0;
  const fx = x0 - cx;
  const fy = y0 - cy;
  const fz = z0 - cz;
  const r2 = radius * radius;
  const c = fx * fx + fy * fy + fz * fz - r2;
  if (c <= 0) return 0;
  const a = dx * dx + dy * dy + dz * dz;
  if (a <= 1e-12) return -1;
  const b = 2 * (fx * dx + fy * dy + fz * dz);
  const disc = b * b - 4 * a * c;
  if (disc < 0) return -1;
  const root = Math.sqrt(disc);
  const inv = 1 / (2 * a);
  const near = (-b - root) * inv;
  if (near >= 0 && near <= 1) return near;
  const far = (-b + root) * inv;
  return far >= 0 && far <= 1 ? far : -1;
}

/**
 * Wyprzedzenie 3D: cel w położeniu względnym (px, py, pz) od strzelca, z prędkością względną (rvx, rvy, rvz) —
 * pocisk leci prosto z prędkością `speed` w układzie strzelca (dziedziczy jego prędkość w 100%). Punkt celowania
 * (względem strzelca) w out[0] / [1] / [2], czas lotu w out[3] (0…leadMaxT); `out` — Float64Array(4) (pola obiektu
 * o kształcie dzielonym z innymi modułami mogły mieć reprezentację ogólną i każdy zapis liczby alokował). Wzór
 * getLeadAim (src/ai/aiUtils.js) w 3D.
 */
export function leadAim3D(px, py, pz, rvx, rvy, rvz, speed, out, maxT = WEAPONS3D_TUNE.leadMaxT) {
  let t = 0;
  if (speed > 0 && speed < Infinity) {
    const A = rvx * rvx + rvy * rvy + rvz * rvz - speed * speed;
    const B = 2 * (px * rvx + py * rvy + pz * rvz);
    const C = px * px + py * py + pz * pz;
    if (A < 1e-3 && A > -1e-3) {
      t = -C / (B > -1e-3 ? -1e-3 : B);
    } else {
      const disc = B * B - 4 * A * C;
      t = disc > 0 ? (-B - Math.sqrt(disc)) / (2 * A) : 0;
    }
    if (!(t > 0)) t = 0;
    else if (t > maxT) t = maxT;
  }
  out[0] = px + rvx * t;
  out[1] = py + rvy * t;
  out[2] = pz + rvz * t;
  out[3] = t;
  return out;
}

/**
 * Celowanie w okręt z wysokości: wysokość punktu celowania w odległości poziomej `dh` W ŚWIECIE (pocisk myśliwca
 * leci wzdłuż nosa także w świecie — dziedziczy prędkość maszyny, a nos to kierunek jej lotu). Promień nosa (`z0` +
 * `dh` · tg pochylenia) w pasie [zBot, zTop] — dokładnie on; poza pasem — przycięty do pasu zwężonego o `aimInset`
 * (bramka ognia mózgu pilnuje, że nos jest przy pasie). Wieżyczka (bez nosa) podaje tanP = 0 — celuje w najbliższą
 * część pasa.
 */
export function shipAimHeight(z0, dh, tanP, zBot, zTop, inset = WEAPONS3D_TUNE.aimInset) {
  const h = zTop - zBot;
  const lo = zBot + h * inset;
  const hi = zTop - h * inset;
  const zn = z0 + dh * tanP;
  if (zn >= zBot && zn <= zTop) return zn;
  return zn < lo ? lo : (zn > hi ? hi : zn);
}

/**
 * Prędkość pionowa torpedy lotniczej w kroku (profil zejścia): wysokość docelowa = z przycięte do pasu celu zwężonego
 * o `torpInset`; zejście kończy się po `torpLeadFrac` czasu dolotu do burty (`distEdge` / `closing`), |vz| ≤
 * `torpVzMax` · `speed`. Torpeda nad pasem schodzi do niego zawsze PRZED celem.
 */
export function torpedoDescentVz(z, distEdge, closing, zBot, zTop, speed, dt, T = WEAPONS3D_TUNE) {
  const h = zTop - zBot;
  const lo = zBot + h * T.torpInset;
  const hi = zTop - h * T.torpInset;
  const zt = z < lo ? lo : (z > hi ? hi : z);
  const dz = zt - z;
  if (dz === 0) return 0;
  const tGo = (distEdge > 0 ? distEdge : 0) / (closing > 1 ? closing : 1) * T.torpLeadFrac;
  let vz = dz / (tGo > dt ? tGo : (dt > 0 ? dt : 1 / 60));
  const cap = T.torpVzMax * speed;
  if (vz > cap) vz = cap;
  else if (vz < -cap) vz = -cap;
  return vz;
}

/**
 * Wysokość celowania rakiety maszyny w okręt (przebudowa uzbrojenia myśliwców, 2026-12-03): wysokość rakiety przycięta
 * do pasu kadłuba zwężonego o `aimInset` — rakieta w pasie leci prosto w burtę, nad / pod pasem schodzi do niego
 * (punkt celowania w środku obrysu: nad kadłubem trafia pokład / dno w punkcie wejścia w pas).
 */
export function missileShipAimZ(z, zBot, zTop, inset = WEAPONS3D_TUNE.aimInset) {
  const h = zTop - zBot;
  const lo = zBot + h * inset;
  const hi = zTop - h * inset;
  return z < lo ? lo : (z > hi ? hi : z);
}

/**
 * NAPROWADZANIE RAKIETY MASZYNY W 3D (pocisk `z3`, `type: 'rocket'` — Żądło, Grom): własna prędkość rakiety (v − iv,
 * iv — prędkość odziedziczona po strzelcu, jak w `steerHomingBullet` pętli pocisków) obraca się ku punktowi celowania
 * (tx, ty, tz) o najwyżej `turnRate` · dt [rad] (łuk na sferze — kierunek pośredni z sinusów), szybkość bez zmian.
 * Punkt celowania jak w 2D poprawiony o unoszenie iv · t (t — czas dolotu, ≤ 3 s, gdy iv ≠ 0). Pisze b.vx / vy / vz.
 * `aim` — Float64Array [tx, ty, tz, turnRate rad/s] (liczby double w argumentach i wyniku niewklejonej funkcji V8 pakuje
 * na stercie — bez alokacji tylko przez tablicę typowaną). Wynik: nic.
 */
export function steerMissile3D(b, aim, dt) {
  const tx = aim[0], ty = aim[1], tz = aim[2], turnRate = aim[3];
  const ivx = Number(b.ivx) || 0;
  const ivy = Number(b.ivy) || 0;
  const ivz = Number(b.ivz) || 0;
  const ox = b.vx - ivx;
  const oy = b.vy - ivy;
  const oz = (Number(b.vz) || 0) - ivz;
  const speed = Math.sqrt(ox * ox + oy * oy + oz * oz);
  if (!(speed > 1e-6)) return;
  let dx = tx - b.x;
  let dy = ty - b.y;
  let dz = tz - (Number(b.z) || 0);
  if (ivx !== 0 || ivy !== 0 || ivz !== 0) {
    let driftT = Math.sqrt(dx * dx + dy * dy + dz * dz) / (speed > 300 ? speed : 300);
    if (driftT > 3) driftT = 3;
    dx -= ivx * driftT;
    dy -= ivy * driftT;
    dz -= ivz * driftT;
  }
  const dl = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (!(dl > 1e-6)) return;
  const ux = ox / speed, uy = oy / speed, uz = oz / speed;
  const wx = dx / dl, wy = dy / dl, wz = dz / dl;
  let c = ux * wx + uy * wy + uz * wz;
  if (c > 1) c = 1;
  else if (c < -1) c = -1;
  const th = Math.acos(c);
  const m = turnRate * dt;
  let nx, ny, nz;
  if (th <= m) {
    nx = wx; ny = wy; nz = wz;
  } else {
    const s = Math.sin(th);
    if (s < 1e-6) return;   // cel dokładnie za rakietą — bez określonej płaszczyzny obrotu (następny krok rozstrzygnie)
    const a = Math.sin(th - m) / s;
    const k = Math.sin(m) / s;
    nx = ux * a + wx * k; ny = uy * a + wy * k; nz = uz * a + wz * k;
    const nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
    nx /= nl; ny /= nl; nz /= nl;
  }
  b.vx = ivx + nx * speed;
  b.vy = ivy + ny * speed;
  b.vz = ivz + nz * speed;
}
