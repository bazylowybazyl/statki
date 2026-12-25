// src/3d/fighters/fighters3D.js
//
// MYŚLIWCE 3D, etap E2 — obraz maszyn i bomb lotniczych w Core3D (reguła `mysliwce`, „OBRAZ 3D”). Partia na rodzaj i LOD
// maszyny (myśliwiec, przechwytujący, szturmowy, bombowiec, torpedowiec, kanonierka), partia bomb i partia rakiet maszyn
// (korpusy Żądła i Gromu; płomień i smuga — WeaponFx). Pusta partia nie rysuje nic. Bryły i materiał: fighters.tsl.js (kontrakt geometrii rodzaju pod
// modele z Blendera).
//
// Wejście: ramka bloku `fighters` (src/render/blocks/fighterBlock.js — w workerze `applyFighterBlock`, w trybie off ta
// sama ramka z gry). Mgłę wojny, soczewkę skoku, maskowanie i kadr rozstrzyga gra (ramka niesie tylko maszyny do
// narysowania, z widocznością maskowania). Przy pochylonej kamerze głębia = z sceny: maszyna nad płaszczyzną leży
// nad kadłubami, pod nią — chowa się pod nimi.
// PRECYZJA: względem początku przy kamerze (sceneOriginNearCamera; mesh.position = początek, ustawiany przed
// Core3D.render — bez kroku Core3D.fx). Szew: bez `window`, DOM i stanu gry.
import { Core3D as CoreRef } from '../core3d.js';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { sceneOriginNearCamera } from '../sceneOrigin.js';
import { setCargoSun } from '../cargo/cargoLight.tsl.js';
import { trybCieniCial3D } from '../sunShadowMask.js';
import { swiatloProste } from '../okretySzkielet/swiatloKadluba.js';
import { BOMB_GEOMETRY_INDEX, MISSILE_GEOMETRY_INDEX, FIGHTER_GEOMETRY_KINDS, FighterBatch, buildFighterGeometryData, buildFighterMaterial, fighterGeometryRegistered } from './fighters.tsl.js';

export const FIGHTER_3D_TUNE = {
  /** Instancje partii rodzaju (= FIGHTER_BLOCK.CAP — wszystkie maszyny bloku jednego rodzaju) i partii bomb. */
  capacity: 512,
  bombCapacity: 256,
  missileCapacity: 256,
  /** Rakieta maszyny: najmniejszy promień korpusu na ekranie [px CSS] (ortho; kamery 3D — bez progu). */
  missileMinRadiusPx: 1.8,
  /**
   * Najmniejszy promień na ekranie [px CSS] — jak dawny sprite (`size = max(4, r · zoom)`, bomba `BOMB_MIN_PX` 2,2): przy
   * dalekim zoomie bryła rośnie, żeby maszyna nie znikła w kilku pikselach. Kamery 3D (perspektywa) — bez progu.
   */
  minRadiusPx: 4,
  bombMinRadiusPx: 2.2,
  /** Lampka bomby: miganie [Hz], długość błysku (ułamek), stała jasność przed upadkiem (t ≥ steadyT), poziom zgaszonej. */
  bombBlinkHz: 6,
  bombBlinkOn: 0.55,
  bombSteadyT: 0.7,
  bombLampOff: 0.12,
  /** Bomba nurkuje: pochylenie nosa w dół [rad] na starcie i przy upadku. */
  bombPitch0: 0.2,
  bombPitch1: 0.75
};

/**
 * Rodzaje ramki (`frame.kind`): 0…5 — FIGHTER_KINDS bloku `fighters`, 6 — myśliwiec Marsa, 7 — bombowiec Marsa (nowa
 * gra: maszyny okrętów Marsa). Numer bryły w rejestrze (`FIGHTER_GEOMETRY_KINDS`) — `KIND_GEOMETRY`. Rodzaj Marsa bez
 * modelu (plik nie doszedł, `?mysliwceGlb=0`) nie ma własnych partii — rysują go partie maszyny TN tej roli (`KIND_FALLBACK`).
 */
export const FIGHTER_FRAME_KIND_MARS = Object.freeze({ fighter: 6, bomber: 7 });
const KIND_GEOMETRY = Object.freeze([0, 1, 2, 3, 4, 5, FIGHTER_GEOMETRY_KINDS.indexOf('fighter-mars'), FIGHTER_GEOMETRY_KINDS.indexOf('bomber-mars')]);
const KIND_FALLBACK = Object.freeze([-1, -1, -1, -1, -1, -1, 0, 3]);
const KINDS = KIND_GEOMETRY.length;

export function createFighters3D(Core3D) {
  const T = FIGHTER_3D_TUNE;
  let ready = false;
  let material = null;
  const batches = [];
  const levels = Array.from({ length: KINDS }, () => [null, null, null]);
  const models = new Map();
  let bombs = null;
  let missiles = null;
  const origin = { x: 0, y: 0 };
  const stats = { fighters: 0, bombs: 0, missiles: 0, byKind: new Int32Array(KINDS), lod: new Int32Array(3), ms: 0 };

  function ensure() {
    if (ready || !Core3D.scene) return ready;
    // nowa gra (cień ciał 3D włącza `start.js` przed modułami): maszyna świeci tylko tym, co na nią pada, jak kadłuby
    material = buildFighterMaterial(trybCieniCial3D().tryb3D ? { swiatlo: (N) => swiatloProste(N, Core3D.fx?.grid ?? null) } : {});
    for (let k = 0; k < KINDS; k++) {
      const kind = FIGHTER_GEOMETRY_KINDS[KIND_GEOMETRY[k]];
      if (KIND_FALLBACK[k] >= 0 && !fighterGeometryRegistered(kind) && !models.has(kind)) continue;
      levels[k][0] = new FighterBatch(Core3D.scene, buildFighterGeometryData(KIND_GEOMETRY[k]), T.capacity, material, `Mysliwce:rodzaj${k}`);
      batches.push(levels[k][0]);
    }
    // rodzaj Marsa bez modelu: te same partie co maszyna TN tej roli
    for (let k = 0; k < KINDS; k++) if (!levels[k][0]) levels[k] = levels[KIND_FALLBACK[k]];
    // Pierwsze partie (KINDS) zachowują numery rodzajów. Kolejne mają wspólny materiał i osobny licznik instancji.
    for (let k = 0; k < KINDS; k++) {
      if (KIND_FALLBACK[k] >= 0 && levels[k] === levels[KIND_FALLBACK[k]]) continue;
      const variants = models.get(FIGHTER_GEOMETRY_KINDS[KIND_GEOMETRY[k]]);
      for (let l = 1; l <= 2; l++) {
        if (!variants?.[l]) continue;
        const batch = new FighterBatch(Core3D.scene, variants[l], T.capacity, material, `Mysliwce:rodzaj${k}:lod${l}`);
        levels[k][l] = batch;
        batches.push(batch);
      }
    }
    models.clear();
    bombs = new FighterBatch(Core3D.scene, buildFighterGeometryData(BOMB_GEOMETRY_INDEX), T.bombCapacity, material, 'Mysliwce:bomby');
    missiles = new FighterBatch(Core3D.scene, buildFighterGeometryData(MISSILE_GEOMETRY_INDEX), T.missileCapacity, material, 'Mysliwce:rakiety');
    ready = true;
    return ready;
  }

  function idle() {
    stats.fighters = 0; stats.bombs = 0; stats.missiles = 0; stats.byKind.fill(0); stats.lod.fill(0);
    if (!ready) return;
    for (let k = 0; k < batches.length; k++) { batches[k].begin(); batches[k].commit(); }
    bombs.begin(); bombs.commit();
    missiles.begin(); missiles.commit();
  }

  const api = {
    stats,
    addLod(kind, level, data) {
      if (ready) throw new Error('Partie myśliwców są już rozgrzane');
      if (!models.has(kind)) models.set(kind, []);
      models.get(kind)[level] = data;
    },
    /** Rozgrzane (wpis rejestru gotowy) — wolno rysować. Bez rejestru (testy) — od razu. */
    warm: !CoreRef.warmup,
    /** Partie (rozgrzewka, testy): rodzaje 0…7, opcjonalne LOD, bomby, rakiety maszyn na końcu. */
    meshes() {
      if (!ensure()) return [];
      const out = [];
      for (let k = 0; k < batches.length; k++) out.push(batches[k].mesh);
      out.push(bombs.mesh);
      out.push(missiles.mesh);
      return out;
    },
    batches() { ensure(); return batches; },
    bombBatch() { ensure(); return bombs; },
    missileBatch() { ensure(); return missiles; },
    /**
     * Klatka: `frame` — ramka bloku `fighters` (createFighterFrame), `cam` — kamera gry ({ x, y }), `sun` — Słońce
     * w układzie gry (azymut światła) albo null. Opcjonalny `lod` — poziom 0/1/2 dla każdej maszyny.
     */
    update(frame, cam, sun, lod = null) {
      const t0 = performance.now();
      const n = frame ? frame.count | 0 : 0;
      const m = frame ? frame.bombCount | 0 : 0;
      const mk = frame ? frame.missileCount | 0 : 0;
      if ((!n && !m && !mk) || !api.warm) { idle(); stats.ms = performance.now() - t0; return; }
      if (!ensure()) return;
      sceneOriginNearCamera(origin, Core3D.activeCam1);
      // Słońce maszyn: azymut Słońca od kamery, wysokość 30° (wspólne z kontenerami i kapsułami — te same wartości tej klatki).
      if (sun) setCargoSun(Math.atan2(-(sun.y - (Number(cam?.y) || 0)), sun.x - (Number(cam?.x) || 0)));
      for (let k = 0; k < batches.length; k++) batches[k].begin();
      bombs.begin();
      missiles.begin();
      stats.byKind.fill(0);
      stats.lod.fill(0);
      const ox = origin.x;
      const oy = origin.y;
      // próg rozmiaru w jednostkach świata (px CSS / zoom gry); wolna kamera 3D — bez progu
      const persp = typeof Core3D.isFreePerspectiveCamera === 'function' && Core3D.isFreePerspectiveCamera();
      const zoomCss = Math.max(1e-4, Number(cam?.zoom) || 1);
      const minR = persp ? 0 : T.minRadiusPx / zoomCss;
      const minBombR = persp ? 0 : T.bombMinRadiusPx / zoomCss;
      const minMslR = persp ? 0 : T.missileMinRadiusPx / zoomCss;
      let drawn = 0;
      for (let i = 0; i < n; i++) {
        let k = frame.kind[i];
        if (!(k < KINDS)) k = 0;
        let l = lod && lod[i] > 0 ? lod[i] : 0;
        while (l > 0 && !levels[k][l]) l--;
        const b = levels[k][l];
        // baza: nos f (kurs sceny = −kurs gry, pochylenie), lewe skrzydło l (przechył > 0 — lewe w górę)
        const yaw = -frame.yaw[i];
        const cy = Math.cos(yaw), sy = Math.sin(yaw);
        const th = frame.pitch[i];
        const cp = Math.cos(th), sp = Math.sin(th);
        const ph = frame.roll[i];
        const cr = Math.cos(ph), sr = Math.sin(ph);
        const fx = cy * cp, fy = sy * cp, fz = sp;
        const lx = -sy * cr - cy * sp * sr;
        const ly = cy * cr - sy * sp * sr;
        const lz = cp * sr;
        const r = frame.radius[i] > 0 ? frame.radius[i] : b.radius;
        const scale = (r > minR ? r : minR) / b.radius;
        if (b.push(frame.x[i] - ox, -frame.y[i] - oy, frame.z[i], scale, fx, fy, fz, lx, ly, lz,
          frame.thrust[i], frame.side[i], frame.cloak[i], -frame.turret[i], frame.seed[i] & 1023, frame.paint ? frame.paint[i] : 0)) {
          stats.byKind[k]++;
          stats.lod[l]++;
          drawn++;
        }
      }
      stats.fighters = drawn;
      let bn = 0;
      for (let i = 0; i < m; i++) {
        const t = frame.bT[i];
        const yaw = -frame.bHeading[i];
        const cy = Math.cos(yaw), sy = Math.sin(yaw);
        const th = -(T.bombPitch0 + (T.bombPitch1 - T.bombPitch0) * t);
        const cp = Math.cos(th), sp = Math.sin(th);
        const ph = (frame.bAge[i] * T.bombBlinkHz) % 1;
        const lamp = t >= T.bombSteadyT || ph < T.bombBlinkOn ? 1 : T.bombLampOff;
        const br = frame.bRadius[i] > minBombR ? frame.bRadius[i] : minBombR;
        if (bombs.push(frame.bx[i] - ox, -frame.by[i] - oy, frame.bz[i], br / bombs.radius,
          cy * cp, sy * cp, sp, -sy, cy, 0, lamp, frame.bSide[i], 1, 0, 0)) bn++;
      }
      stats.bombs = bn;
      // rakiety maszyn: nos wzdłuż lotu (kurs, pochylenie), skrzydło poziomo, dysza świeci (ciąg 1)
      let mn = 0;
      for (let i = 0; i < mk; i++) {
        const yaw = -frame.mYaw[i];
        const cy = Math.cos(yaw), sy = Math.sin(yaw);
        const th = frame.mPitch[i];
        const cp = Math.cos(th), sp = Math.sin(th);
        const mr = frame.mRadius[i] > minMslR ? frame.mRadius[i] : minMslR;
        if (missiles.push(frame.mx[i] - ox, -frame.my[i] - oy, frame.mz[i], mr / missiles.radius,
          cy * cp, sy * cp, sp, -sy, cy, 0, 1, frame.mSide[i], 1, 0, 0)) mn++;
      }
      stats.missiles = mn;
      for (let k = 0; k < batches.length; k++) {
        const b = batches[k];
        b.commit();
        b.mesh.position.set(ox, oy, 0);
      }
      bombs.commit();
      bombs.mesh.position.set(ox, oy, 0);
      missiles.commit();
      missiles.mesh.position.set(ox, oy, 0);
      stats.ms = performance.now() - t0;
    },

    /** Rozgrzewka (Core3D.warmup): wszystkie partie (wspólny materiał i układ — jeden pipeline). */
    warmupMeshes() {
      return api.meshes();
    }
  };
  return api;
}

// Jeden obraz myśliwców na Core3D (strona w trybie off albo worker renderu) + rozgrzewka przy imporcie (wzór kapsuł).
let _shared = null;
export function sharedFighters3D() {
  return _shared || (_shared = createFighters3D(CoreRef));
}
if (CoreRef.warmup && typeof CoreRef.warmup.add === 'function') {
  const reg = CoreRef.warmup;
  const w = reg.add({ name: 'myśliwce 3D', objects: () => sharedFighters3D().warmupMeshes(), phase: 'after', variant: WARIANT_INSTANCJI });
  if (w && w.promise) w.promise.then(() => { sharedFighters3D().warm = true; }); else sharedFighters3D().warm = true;
  // Kamery 3D (lot free3d, widok kamer): pierwszy widok maszyn bez kompilacji w klatce.
  reg.add({ name: 'myśliwce 3D (kamery 3D)', objects: () => sharedFighters3D().warmupMeshes(), phase: 'after', ortho: false, variant: WARIANT_INSTANCJI });
}
