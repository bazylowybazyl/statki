// src/game/fighterBombs.js
//
// BOMBY LOTNICZE (2026-10-14, prośba użytkownika: „bombowiec przelatuje NAD statkiem i zrzuca bomby NA
// statek”; broń `fighter_bomb` w src/data/weapons.js). Bomba spada na punkt kadłuba POD bombowcem w chwili
// zrzutu: od zrzutu jedzie z celem w jego układzie (pozycja i obrót celu), a po `fallTime` wybucha:
//   • cel zniknął (martwy, zniszczony, wrak to inny byt)  → nic (stats.lost),
//   • tarcza celu blokuje w tym punkcie, bez przebicia    → trafienie w tarczę (env.hitShield, stats.shield),
//   • w punkcie jest kadłub                               → trafienie w kadłub (env.hitHull, stats.hull),
//   • brak kadłuba (dziura w poszyciu, chybienie)         → przelatuje bez obrażeń (env.miss, stats.missed).
// Bomba nie leci w płaszczyźnie gry i nie jest pociskiem w `bullets`: nie trafia innych okrętów, nie jest
// celem obrony punktowej (spada 0,5 s — obronę przed bombowcem daje zestrzelenie go nad kadłubem).
//
// PRAWDZIWY SPADEK (myśliwce 3D, etap E4; env.fall3D() → true — gra poza `?mysliwcePlasko=1`): bomba rusza z miejsca
// i z prędkością bombowca (x, y, z, vx, vy, vz — w świecie, więc względem celu niesie prędkość bombowca względem niego)
// i spada ku pasowi kadłuba celu (env.bandOf(cel) → { zBot, zTop }) z przyspieszeniem `fallAccel` (broń albo
// FIGHTER_BOMB_FALL_ACCEL: 90 j. w 0,5 s). Gdy dojdzie do zTop (spod kadłuba — do zBot), rozstrzyga punkt (x, y) w tej
// chwili (cofnięty w ruchu względnym do chwili przejścia w kroku): tarcza → poszycie → dziura / obok kadłuba = chybienie.
// Mózg bombowca zrzuca z wyprzedzeniem — `impactPoint` / `canDrop` liczą punkt upadku w układzie celu. Bomby są
// niezestrzeliwalne (obrona punktowa ich nie widzi). Wyłączone (płasko) — dawny model bit w bit.
//
// Moduł CZYSTY: bez window, DOM i three; losowanie tylko z generatora `env.random` (bez niego — bez rozrzutu);
// wszystkie zapytania i skutki przez `env`. Pula o stałej pojemności, bez alokacji na zrzut i na krok.
//
// env (wszystko opcjonalne poza tym, co ma działać):
//   shieldBlocks(target, x, y) → bool   — tarcza zatrzymuje bombę w punkcie (aktywna i bez przebicia)
//   hullAt(target, x, y) → bool         — w punkcie jest żywe poszycie (HullBodies.probe)
//   hitShield(target, x, y, dmg, def, bomb)
//   hitHull(target, x, y, dmg, def, bomb, relVx, relVy) — krater, HP, efekt; relV = kierunek wgniecenia
//   miss(x, y, def, bomb)               — słaby błysk (bez obrażeń)
//   alive(target) → bool                — dodatkowy test życia celu (domyślnie: !dead && !destroyed)
//   pose(target, out) → bool            — poza celu { x, y, angle } (domyślnie pos ?? x, angle)
//   velocity(entity, out) → bool        — prędkość { x, y } (domyślnie vel ?? vx/vy) — kierunek wgniecenia
//   random() → [0, 1)                   — generator gry (rozrzut punktu upadku `def.bombScatter`)
//   player                              — encja gracza (strona bomby), albo isFriendly(bomber) → bool
//   fall3D() → bool                     — prawdziwy spadek 3D (myśliwce 3D, E4); bez — dawny model
//   bandOf(target) → { zBot, zTop }     — pionowy pas kadłuba celu (src/data/hullBands.js); bez — ±70

/** Pojemność puli bomb (bomby w locie naraz). */
export const FIGHTER_BOMB_CAP = 256;
/** Domyślny czas spadania [s], gdy broń go nie podaje. */
export const FIGHTER_BOMB_FALL_DEFAULT = 0.5;
/** Ułamek prędkości bombowca względem celu w chwili zrzutu, który idzie jako kierunek wgniecenia krateru. */
export const FIGHTER_BOMB_DENT_K = 0.25;
/** Spadek 3D: przyspieszenie ku pasowi kadłuba [j/s²] — 90 j. (bombowiec na zTop + 90) w 0,5 s, jak dawny fallTime. */
export const FIGHTER_BOMB_FALL_ACCEL = 720;
/** Pas kadłuba bez env.bandOf [j.] (słup okrętu). */
const DEFAULT_BAND = { zBot: -70, zTop: 70 };

/**
 * Czas spadku bomby z wysokości `h` (> 0, odległość do brzegu pasa) z prędkością początkową `v0` w stronę pasa
 * i przyspieszeniem `a`: t = (−v0 + √(v0² + 2ah)) / a. h ≤ 0 — 0.
 */
export function bombFallTime(h, v0, a = FIGHTER_BOMB_FALL_ACCEL) {
  if (!(h > 0)) return 0;
  if (!(a > 0)) return v0 > 0 ? h / v0 : Infinity;
  return (-v0 + Math.sqrt(v0 * v0 + 2 * a * h)) / a;
}

const _pose = { x: 0, y: 0, angle: 0 };
const _vel = { x: 0, y: 0 };

function defaultPose(t, out) {
  const px = t.pos ? Number(t.pos.x) : NaN;
  const py = t.pos ? Number(t.pos.y) : NaN;
  out.x = Number.isFinite(px) ? px : Number(t.x);
  out.y = Number.isFinite(py) ? py : Number(t.y);
  out.angle = Number(t.angle) || 0;
  return Number.isFinite(out.x) && Number.isFinite(out.y);
}

function defaultVelocity(e, out) {
  const vx = e.vel ? Number(e.vel.x) : NaN;
  const vy = e.vel ? Number(e.vel.y) : NaN;
  out.x = Number.isFinite(vx) ? vx : (Number(e.vx) || 0);
  out.y = Number.isFinite(vy) ? vy : (Number(e.vy) || 0);
  return true;
}

function makeBomb() {
  return {
    active: false,
    target: null,
    bomber: null,
    def: null,
    /** Strona zrzucającego: true — gracz i sojusznicy. */
    friendly: false,
    damage: 0,
    age: 0,
    fallTime: FIGHTER_BOMB_FALL_DEFAULT,
    /** Punkt upadku w układzie celu (obrócony o −kąt celu w chwili zrzutu). */
    lx: 0,
    ly: 0,
    /** Kurs bomby względem kursu celu (rysunek: kurs z chwili zrzutu, obraca się z celem). */
    relHeading: 0,
    /** Pozycja i kurs w świecie (aktualne po ostatnim kroku). */
    x: 0,
    y: 0,
    heading: 0,
    /** Postęp spadania 0 → 1 (rysunek: bomba maleje i blednie). */
    t: 0,
    /** Promień bomby przy zrzucie [j. świata] (rysunek). */
    radius: 5,
    /** Prędkość bombowca względem celu w chwili zrzutu × FIGHTER_BOMB_DENT_K (kierunek wgniecenia). */
    relVx: 0,
    relVy: 0,
    /** Cel zniknął w trakcie spadania — bomba stoi w świecie i gaśnie bez wybuchu. */
    orphan: false,
    /** Wysokość bombowca nad płaszczyzną gry w chwili zrzutu [j.] (obraz 3D: bomba schodzi z z₀ do 0; rozgrywka jej nie czyta). */
    z0: 0,
    // --- spadek 3D (E4) ---
    /** Bomba z prawdziwym spadkiem (pola niżej są rozgrywką). */
    mode3: false,
    /** Położenie i prędkość w świecie, położenie z początku kroku (rysunek — interpolacja). */
    z: 0, vx: 0, vy: 0, vz: 0, px: 0, py: 0, pz: 0,
    /** Wysokość wybuchu (brzeg pasa celu) i kierunek spadku (−1 w dół, +1 w górę), przyspieszenie [j/s²]. */
    zHit: 0, dir: -1, accel: FIGHTER_BOMB_FALL_ACCEL
  };
}

/**
 * Bomby lotnicze — `createFighterBombs(env)` → obiekt z:
 *   drop(bomber, target, def, damage?) → true / false — zrzut na punkt pod bombowcem,
 *   canDrop(bomber, target) → bool — czy pod bombowcem jest poszycie celu (env.hullAt),
 *   step(dt) — spadanie, jazda z celem, wybuchy,
 *   forEach(fn) / list (pierwsze `count` wpisów) — bomby w locie do rysowania,
 *   count, clear(), stats { dropped, hull, shield, missed, lost, overflow }.
 */
export function createFighterBombs(env = {}) {
  const pool = new Array(FIGHTER_BOMB_CAP);
  for (let i = 0; i < FIGHTER_BOMB_CAP; i++) pool[i] = makeBomb();
  const stats = { dropped: 0, hull: 0, shield: 0, missed: 0, lost: 0, overflow: 0 };

  const poseOf = typeof env.pose === 'function' ? env.pose : defaultPose;
  const velOf = typeof env.velocity === 'function' ? env.velocity : defaultVelocity;

  function targetAlive(t) {
    if (!t || t.dead || t.destroyed) return false;
    if (typeof env.alive === 'function' && !env.alive(t)) return false;
    return true;
  }

  function sideOf(bomber) {
    if (typeof env.isFriendly === 'function') return !!env.isFriendly(bomber);
    return !!bomber && (bomber === env.player || bomber.friendly === true);
  }

  function release(i) {
    const b = pool[i];
    b.active = false;
    b.target = null;
    b.bomber = null;
    b.def = null;
    const last = api.count - 1;
    if (i !== last) {
      pool[i] = pool[last];
      pool[last] = b;
    }
    api.count = last;
  }

  /** Pozycja bomby w świecie z pozy celu (pose = _pose już wypełnione). */
  function place(b, pose) {
    const c = Math.cos(pose.angle);
    const s = Math.sin(pose.angle);
    b.x = pose.x + b.lx * c - b.ly * s;
    b.y = pose.y + b.lx * s + b.ly * c;
    b.heading = pose.angle + b.relHeading;
  }

  function detonate(b, x = b.x, y = b.y) {
    const t = b.target;
    if (b.orphan || !targetAlive(t)) {
      stats.lost++;
      return;
    }
    if (typeof env.shieldBlocks === 'function' && env.shieldBlocks(t, x, y)) {
      stats.shield++;
      if (typeof env.hitShield === 'function') env.hitShield(t, x, y, b.damage, b.def, b);
      return;
    }
    if (typeof env.hullAt === 'function' && env.hullAt(t, x, y)) {
      stats.hull++;
      if (typeof env.hitHull === 'function') env.hitHull(t, x, y, b.damage, b.def, b, b.relVx, b.relVy);
      return;
    }
    stats.missed++;
    if (typeof env.miss === 'function') env.miss(x, y, b.def, b);
  }

  function fall3D() {
    return typeof env.fall3D === 'function' && env.fall3D() === true;
  }
  function bandOf(t) {
    const b = typeof env.bandOf === 'function' ? env.bandOf(t._realEntity || t) : null;
    return b || DEFAULT_BAND;
  }
  function accelOf(def) {
    const a = Number(def && def.fallAccel);
    return a > 0 ? a : FIGHTER_BOMB_FALL_ACCEL;
  }

  const api = {
    /** Bomby w locie: pierwsze `count` wpisów (kolejność dowolna, wpisy z puli — tylko do odczytu). */
    list: pool,
    count: 0,
    stats,

    /**
     * Punkt upadku bomby zrzuconej TERAZ z `bomber` na `target` (spadek 3D): w świecie w obecnej pozie celu (ruch
     * względny przez czas spadku, bez obrotu celu) → out { x, y, t (czas spadku) }. Płasko — punkt pod bombowcem.
     */
    impactPoint(bomber, target, out, def = null) {
      if (!bomber || !targetAlive(target) || !defaultPose(bomber, _pose)) return false;
      out.x = _pose.x;
      out.y = _pose.y;
      out.t = 0;
      if (!fall3D()) return true;
      const z = Number(bomber.z) || 0;
      const band = bandOf(target);
      const down = z >= (band.zBot + band.zTop) * 0.5;
      const h = down ? z - band.zTop : band.zBot - z;
      const v0 = (down ? -1 : 1) * (Number(bomber.vz) || 0);
      const tf = bombFallTime(h, v0, accelOf(def));
      velOf(bomber, _vel);
      const bvx = _vel.x;
      const bvy = _vel.y;
      velOf(target, _vel);
      out.x += (bvx - _vel.x) * tf;
      out.y += (bvy - _vel.y) * tf;
      out.t = tf;
      return true;
    },

    /** Czy bomba zrzucona teraz spadnie na poszycie celu — test dla mózgu bombowca (bez env.hullAt: true). */
    canDrop(bomber, target, def = null) {
      if (!api.impactPoint(bomber, target, _impact, def)) return false;
      if (typeof env.hullAt !== 'function') return true;
      return !!env.hullAt(target, _impact.x, _impact.y);
    },

    /**
     * Zrzut bomby `def` (fighter_bomb) z `bomber` na `target`: punkt upadku = pozycja bombowca (+ rozrzut
     * `def.bombScatter` z env.random), w układzie celu. Obrażenia: `damage` albo def.baseDamage. false —
     * cel martwy, brak pozy albo pełna pula. Nie sprawdza, czy pod bombowcem jest kadłub (canDrop).
     */
    drop(bomber, target, def, damage) {
      if (!bomber || !def || !targetAlive(target)) return false;
      if (!defaultPose(bomber, _pose)) return false;
      let bx = _pose.x;
      let by = _pose.y;
      const bomberAngle = _pose.angle;
      const scatter = Number(def.bombScatter) || 0;
      if (scatter > 0 && typeof env.random === 'function') {
        const a = env.random() * Math.PI * 2;
        const r = scatter * Math.sqrt(env.random());
        bx += Math.cos(a) * r;
        by += Math.sin(a) * r;
      }
      if (!poseOf(target, _pose)) return false;
      if (api.count >= FIGHTER_BOMB_CAP) { stats.overflow++; return false; }
      const b = pool[api.count++];
      b.active = true;
      b.target = target;
      b.bomber = bomber;
      b.def = def;
      b.friendly = sideOf(bomber);
      const dmg = Number(damage);
      b.damage = Number.isFinite(dmg) && dmg >= 0 ? dmg : (Number(def.baseDamage) || 0);
      b.age = 0;
      const ft = Number(def.fallTime);
      b.fallTime = ft > 0 ? ft : FIGHTER_BOMB_FALL_DEFAULT;
      b.t = 0;
      b.radius = Number(def.bombRadius) > 0 ? Number(def.bombRadius) : 5;
      b.orphan = false;
      b.z0 = Number.isFinite(bomber.z) ? bomber.z : 0;
      const c = Math.cos(_pose.angle);
      const s = Math.sin(_pose.angle);
      const dx = bx - _pose.x;
      const dy = by - _pose.y;
      b.lx = dx * c + dy * s;
      b.ly = -dx * s + dy * c;
      b.relHeading = bomberAngle - _pose.angle;
      b.x = bx;
      b.y = by;
      b.heading = bomberAngle;
      // Kierunek wgniecenia: ruch bombowca względem celu w chwili zrzutu (bomba schodzi skosem).
      velOf(bomber, _vel);
      const bvx = _vel.x;
      const bvy = _vel.y;
      velOf(target, _vel);
      b.relVx = (bvx - _vel.x) * FIGHTER_BOMB_DENT_K;
      b.relVy = (bvy - _vel.y) * FIGHTER_BOMB_DENT_K;
      b.mode3 = fall3D();
      if (b.mode3) {
        // Spadek 3D: bomba w świecie z prędkością bombowca, ku brzegowi pasa celu po swojej stronie.
        const band = bandOf(target);
        const z = Number(bomber.z) || 0;
        b.dir = z >= (band.zBot + band.zTop) * 0.5 ? -1 : 1;
        b.zHit = b.dir < 0 ? band.zTop : band.zBot;
        b.z = z;
        b.pz = z;
        b.px = bx;
        b.py = by;
        b.vx = bvx;
        b.vy = bvy;
        b.vz = Number(bomber.vz) || 0;
        b.accel = accelOf(def);
        b.fallTime = bombFallTime((b.zHit - z) * b.dir, b.vz * b.dir, b.accel);
        if (!(b.fallTime > 0)) b.fallTime = 1e-3;
      }
      stats.dropped++;
      return true;
    },

    /** Krok spadania (czas gry): bomby jadą z celem, po fallTime wybuchają (spadek 3D — przy dojściu do pasa celu). */
    step(dt) {
      const d = Number(dt) || 0;
      if (!(d > 0) || api.count === 0) return;
      for (let i = api.count - 1; i >= 0; i--) {
        const b = pool[i];
        if (b.mode3) {
          if (step3D(b, d)) release(i);
          continue;
        }
        b.age += d;
        if (!b.orphan) {
          if (targetAlive(b.target) && poseOf(b.target, _pose)) place(b, _pose);
          else b.orphan = true;   // cel zniknął: bomba stoi w ostatnim miejscu i gaśnie bez wybuchu
        }
        b.t = Math.min(1, b.age / b.fallTime);
        if (b.age >= b.fallTime) {
          detonate(b);
          release(i);
        }
      }
    },

    /** Rysunek: bomba spadku 3D ma położenie w świecie (x, y, z) i z początku kroku (px, py, pz). */

    /** fn(bomba) dla każdej bomby w locie (rysunek). */
    forEach(fn) {
      for (let i = 0; i < api.count; i++) fn(pool[i]);
    },

    /** Usuwa wszystkie bomby bez wybuchu (nowa gra, zmiana sceny). */
    clear() {
      for (let i = 0; i < api.count; i++) {
        const b = pool[i];
        b.active = false;
        b.target = null;
        b.bomber = null;
        b.def = null;
      }
      api.count = 0;
    }
  };
  // Spadek 3D w kroku: stałe przyspieszenie ku pasowi (całkowanie dokładne — ten sam tor przy 60 i 120 Hz); przejście
  // przez brzeg pasa w kroku → punkt (x, y) cofnięty w RUCHU WZGLĘDNYM celu do chwili przejścia (cel stoi już w pozie
  // końca kroku). true — bomba skończona (wybuch, chybienie albo zgubiony cel).
  function step3D(b, d) {
    b.age += d;
    b.px = b.x; b.py = b.y; b.pz = b.z;
    const a = b.accel * b.dir;
    const z1 = b.z + b.vz * d + 0.5 * a * d * d;
    const crossed = b.dir < 0 ? z1 <= b.zHit : z1 >= b.zHit;
    let tc = d;
    if (crossed) {
      // z(t) = z + vz·t + ½·a·t² = zHit — mniejszy dodatni pierwiastek.
      const A = 0.5 * a;
      const B = b.vz;
      const C = b.z - b.zHit;
      if (A !== 0) {
        const disc = B * B - 4 * A * C;
        const r = Math.sqrt(disc > 0 ? disc : 0);
        const t1 = (-B - r) / (2 * A);
        const t2 = (-B + r) / (2 * A);
        tc = t1 >= 0 && t1 <= d ? t1 : (t2 >= 0 && t2 <= d ? t2 : d);
      } else if (B !== 0) {
        tc = -C / B;
        if (!(tc >= 0 && tc <= d)) tc = d;
      }
    }
    b.x += b.vx * d;
    b.y += b.vy * d;
    b.z = z1;
    b.vz += a * d;
    b.heading = Math.atan2(b.vy, b.vx);
    const span = b.z0 - b.zHit;
    b.t = span !== 0 ? Math.min(1, Math.max(0, (b.z0 - b.z) / span)) : 1;
    if (!crossed) return false;
    b.t = 1;
    b.z = b.zHit;
    if (b.orphan || !targetAlive(b.target)) { b.orphan = true; detonate(b); return true; }
    velOf(b.target, _vel);
    const back = d - tc;
    detonate(b, b.x - (b.vx - _vel.x) * back, b.y - (b.vy - _vel.y) * back);
    return true;
  }

  return api;
}
const _impact = { x: 0, y: 0, t: 0 };
