// src/3d/dust/pylSwiata.js
//
// PYŁ ŚWIATA — pył kosmiczny NOWEJ GRY 3D (jeden świat, jedna kamera perspektywy; reguła `pyl-kosmiczny`, § „Nowa gra:
// pył 3D”). Logika bez three (testy w Node: tests/pylSwiata.test.mjs). Obraz: pylSwiata3D.js.
//
// Po co: niebo nowej gry jest NIERUCHOME (decyzja użytkownika 2026-12-14 — obraz nieba zależy tylko od obrotu kamery),
// więc w zwykłym locie i w hipercruise'ie nic poza dyszami nie zdradza ruchu okrętu. Pył to drobiny, które STOJĄ
// W ŚWIECIE wokół okrętu i mijają kamerę z prawdziwą paralaksą perspektywy; przy dużej prędkości wydłużają się w smugi.
//
// Co jest wzięte z pyłu starej gry (spaceDust.js, wariant kamer 3D `free3d`), a co własne:
//   • WZIĘTE: sześcian drobin wokół kamery (wzór zakotwiczony w świecie: fract(kamera / C) liczone na CPU w double,
//     shader dostaje ułamek i położenie względem kamery — małe liczby przy okręcie miliony j. od startu), oktawy
//     kontenera C0 · 2^k z wagami z log2 (gęstość w kadrze stała przy każdym zoomie, zmiana oktawy przy wadze 0),
//     zanik przy kamerze i przy brzegu sześcianu (zawinięcie drobiny na przeciwną ścianę wypada przy widoczności 0),
//     smuga = rzut drogi drobiny względem kamery w czasie migawki, graf fragmentu.
//   • WŁASNE: (1) smuga z prędkości OKRĘTU, nie kamery — obrót, przesuw i zoom wolnej kamery ruszają drobiny w kadrze
//     (prawdziwa paralaksa), ale ich nie wydłużają ani nie rozjaśniają; (2) PUDŁO ROŚNIE Z PRĘDKOŚCIĄ: odległość
//     odniesienia oktaw = max(odległość kamery od celu, prędkość × boxTime) — w hipercruise'ie (20 tys. j/s, w podglądzie
//     skali układu 5–10 razy więcej) widać pył DALSZY, więc prędkość drobin w kadrze i długość smug mają naturalny sufit
//     i nic nie miga (ruch na klatkę < długość smugi); (3) progi w ułamkach wysokości kadru (ten sam obraz w 900p
//     i 1440p); (4) gęstość przełącznikiem — ułamek drobin po randze (rzadki ⊂ średni ⊂ gęsty), bez przebudowy siatki;
//     (5) głębia przycięta do bliskiej płaszczyzny (kamera gry ma ją w 10% odległości od celu).
// Poświaty dysz (stożki `EngineFrame`) nowa gra nie ma: okręty na szkielecie nie zgłaszają dysz do `EngineFrame`
// (liczba stożków 0 — pętla w shaderze pusta). Śladu za rufą nie ma (odrzucony przez użytkownika).
//
// Układ: SCENA (X wschód, Y północ = −y gry, Z w górę); piksele kadru od środka, y w górę.

import {
  DUST3D_HEADER_VEC4, DUST3D_SLOT_VEC4, DUST3D_SLOTS, dust3DMoteRel, writeDust3DUniforms
} from './spaceDust.js';

/**
 * JEDNO MIEJSCE STROJENIA pyłu nowej gry (na żywo: hak narzędzi `__gra.pyl.strojenie`; zmiana `free3d.count / size / bright`
 * wymaga `PylSwiata3D.przebuduj()`). Klucze jak w SPACE_DUST_TUNE tam, gdzie czyta je wspólny kod (spaceDust.js).
 * Jasności w HDR gry (próg bloomu ~0,9): drobina zostaje POD progiem — szara drobina, nie gwiazda.
 */
export const PYL_SWIATA_TUNE = {
  enabled: true,
  // ── GĘSTOŚĆ ──────────────────────────────────────────────────────────────────────────────────────────────────
  // count — drobin w slocie (oktawie) przy gęstości „gęsty”; size — promień [px] w odległości odniesienia
  // (refDepth × kontener); bright — jasność drobiny (min, max); kontener oktawy u szczytu wagi = boxMul × odległość
  // odniesienia; near / far — zanik przy kamerze i przy brzegu sześcianu (× kontener; brzeg = 0,5).
  free3d: {
    count: 7200, size: [0.6, 1.3], bright: [0.35, 1.0], C0: 1000, boxMul: 3.0,
    near: [0.01, 0.04], far: [0.34, 0.48], refDepth: 0.2, sizeMax: 3.0, nearClip: 2
  },
  // ułamek drobin przy poziomie gęstości (przełącznik w grze „Pył kosmiczny: gęstość”)
  density: { rzadki: 0.25, sredni: 0.5, gesty: 1.0 },
  rankBand: 0.15,            // miękkość pojawiania się drobin przy zmianie wagi oktawy i gęstości
  // ── JASNOŚĆ ──────────────────────────────────────────────────────────────────────────────────────────────────
  color: [0.9, 0.93, 1.0],
  intensity: 0.8,            // jasność HDR rdzenia najjaśniejszej drobiny w ruchu
  restAlpha: 0.15,           // widoczność drobiny w spoczynku (ruch → 1) — „prawie niewidoczne, póki okręt stoi”
  // prędkość drobiny w kadrze [wysokości kadru / s], w której przechodzi z restAlpha do 1 (rampa ^0,6)
  speedScreen: [0.004, 0.14],
  lightGain: 0.8,            // światło efektów (błyski luf, trafienia, wybuchy) rozproszone na drobinach
  // ── SMUGA ────────────────────────────────────────────────────────────────────────────────────────────────────
  shutter: 0.045,            // „migawka” [s]: długość smugi = droga drobiny względem okrętu w tym czasie, w kadrze
  streakMaxScreen: 0.11,     // najdłuższa smuga [wysokości kadru]
  // ── PRĘDKOŚĆ ─────────────────────────────────────────────────────────────────────────────────────────────────
  // pudło rośnie z prędkością: odległość odniesienia = max(odległość kamery od celu, prędkość × boxTime). Przy
  // nasyceniu drobina w odległości odniesienia przecina wysokość kadru w ~boxTime / 1,07 s (FOV 50°), a jej smuga ma
  // 1,07 × shutter / boxTime wysokości kadru (0,07 — bliższe drobiny dłuższe, do sufitu; dalsze krótsze).
  boxTime: 0.7,
  // skok warp: pył gaśnie (wygląd skoku — osobny moduł). Prędkość okrętu [j/s] × skala układu: poniżej pierwszej pył
  // pełny (hipercruise 20 tys. j/s), powyżej drugiej zgaszony; visTau — wygładzenie widoczności [s]
  warpFade: [45000, 100000],
  visTau: 0.3
};

/** Poziomy gęstości w kolejności przełącznika. */
export const GESTOSCI_PYLU = Object.freeze(['rzadki', 'sredni', 'gesty']);

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const finiteOr = (v, d) => (Number.isFinite(v) ? v : d);

/** Ułamek drobin (0..1) dla poziomu gęstości; nieznany poziom — „średni”. */
export function ulamekGestosci(tune, poziom) {
  const D = tune.density || {};
  const v = Number(D[poziom]);
  return clamp01(Number.isFinite(v) ? v : finiteOr(Number(D.sredni), 0.5));
}

/**
 * Odległość odniesienia oktaw [j.]: odległość kamery od celu, a przy dużej prędkości okrętu — droga w czasie `boxTime`
 * (pudło rośnie z prędkością: widać pył dalszy, prędkość w kadrze ma sufit).
 */
export function odlegloscOdniesienia(tune, odleglosc, predkosc) {
  const d = Math.max(1, finiteOr(odleglosc, 8000));
  const v = Math.max(0, finiteOr(predkosc, 0));
  return Math.max(d, v * Math.max(0, Number(tune.boxTime) || 0));
}

// Wspólny zapis (writeDust3DUniforms) czyta progi w pikselach (`streakMaxPx`, `speedPx`) — tu liczone z ułamków kadru.
// Obiekt dziedziczący po strojeniu (jeden na strojenie, bez alokacji w klatce).
const _tunePx = new WeakMap();
function tuneKadru(tune, H) {
  let t = _tunePx.get(tune);
  if (!t) { t = Object.create(tune); t.speedPx = [0, 1]; t.streakMaxPx = 0; _tunePx.set(tune, t); }
  const sp = tune.speedScreen;
  t.streakMaxPx = Math.max(0, Number(tune.streakMaxScreen) || 0) * H;
  t.speedPx[0] = Math.max(0, Number(sp[0]) || 0) * H;
  t.speedPx[1] = Math.max(0, Number(sp[1]) || 0) * H;
  return t;
}

const _w = { camX: 0, camY: 0, camZ: 0, dist: 1, halfW: 1, halfH: 1, velX: 0, velY: 0, velZ: 0, gridX: 0, gridY: 0, gridZ: 0, time: 0, vis: 0, plumes: 0 };

/**
 * Uniformy klatki: `out` = Float32Array(dust3DUniformCount × 4) — układ tablicy jak pył kamer 3D starej gry
 * (writeDust3DUniforms), więc wspólny graf wierzchołków i lustro `dust3DMoteRel` czytają je bez zmian.
 * widok = { camX, camY, camZ — kamera w SCENIE (double), odleglosc — kamera ↔ cel [j.], halfW, halfH — pół kadru [px
 *           bufora], velX, velY, velZ — prędkość OKRĘTU w scenie [j/s], gridX, gridY, gridZ — kamera względem początku
 *           siatki świateł, time [s], vis — widoczność 0..1, gestosc — ułamek drobin 0..1 }
 */
export function zapiszUniformyPylu(tune, widok, out) {
  const vx = finiteOr(widok.velX, 0), vy = finiteOr(widok.velY, 0), vz = finiteOr(widok.velZ, 0);
  _w.camX = widok.camX; _w.camY = widok.camY; _w.camZ = widok.camZ;
  _w.dist = odlegloscOdniesienia(tune, widok.odleglosc, Math.sqrt(vx * vx + vy * vy + vz * vz));
  _w.halfW = widok.halfW; _w.halfH = widok.halfH;
  _w.velX = vx; _w.velY = vy; _w.velZ = vz;
  _w.gridX = widok.gridX; _w.gridY = widok.gridY; _w.gridZ = widok.gridZ;
  _w.time = widok.time; _w.vis = widok.vis; _w.plumes = 0;
  // progi w ułamkach wysokości kadru → piksele bufora (sufit smugi out[4], rampa jasności out[6..7])
  const H = 2 * Math.max(1, finiteOr(widok.halfH, 1));
  writeDust3DUniforms(tuneKadru(tune, H), _w, out);
  // gęstość: waga oktawy × ułamek drobin (shader chowa drobiny o randze powyżej wagi)
  const g = clamp01(finiteOr(widok.gestosc, 1));
  for (let s = 0; s < DUST3D_SLOTS; s++) out[(DUST3D_HEADER_VEC4 + s * DUST3D_SLOT_VEC4) * 4 + 4] *= g;
  return out;
}

/** Kontenery oktaw z tablicy uniformów [j.]: [C slotu 0, C slotu 1]. */
export function konteneryPylu(u, out = [0, 0]) {
  for (let s = 0; s < DUST3D_SLOTS; s++) out[s] = u[(DUST3D_HEADER_VEC4 + s * DUST3D_SLOT_VEC4) * 4 + 3];
  return out;
}

const _rel = { x: 0, y: 0, z: 0, fade: 0 };

/**
 * Lustro CPU drobiny: położenie w SCENIE (double: kamera + położenie względem kamery) i zanik jak w shaderze.
 * cam = { x, y, z } — kamera, z którą zapisano uniformy.
 */
export function drobinaSwiata(u, inst, i, cam, tune = PYL_SWIATA_TUNE, out = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, fade: 0 }) {
  dust3DMoteRel(u, inst, i, tune, _rel);
  out.rx = _rel.x; out.ry = _rel.y; out.rz = _rel.z;
  out.x = cam.x + _rel.x; out.y = cam.y + _rel.y; out.z = cam.z + _rel.z;
  out.fade = _rel.fade;
  return out;
}

/**
 * Lustro CPU smugi drobiny (shader: createSpaceDust3DVertex): rel — drobina względem kamery (scena), kam — baza kamery
 * gry { prawo, gora, przod [3] jednostkowe, fov [° pion], aspect }. Zwraca głowę { x, y } [px od środka kadru, y
 * w górę], `glebia` wzdłuż osi widoku, `Lraw` — długość smugi przed sufitem [px], `L` — po suficie, kierunek (dx, dy)
 * od ogona do głowy; `widac` = false, gdy głowa za bliską płaszczyzną pyłu.
 */
export function smugaDrobinyPx(u, rel, kam, out = { x: 0, y: 0, glebia: 0, Lraw: 0, L: 0, dx: 1, dy: 0, widac: false }) {
  const R = kam.prawo, G = kam.gora, P = kam.przod;
  const f = 1 / Math.tan((kam.fov * Math.PI) / 360);
  const halfW = u[0], halfH = u[1], shutter = u[3], cap = u[4], nearClip = u[21];
  const aspect = Number(kam.aspect) > 0 ? kam.aspect : halfW / halfH;
  const hx = rel.x * R[0] + rel.y * R[1] + rel.z * R[2];
  const hy = rel.x * G[0] + rel.y * G[1] + rel.z * G[2];
  const hd = rel.x * P[0] + rel.y * P[1] + rel.z * P[2];
  out.glebia = hd;
  out.widac = hd > nearClip;
  out.Lraw = 0; out.L = 0; out.dx = 1; out.dy = 0;
  if (!out.widac) { out.x = 0; out.y = 0; return out; }
  out.x = (hx * f) / aspect / hd * halfW;
  out.y = (hy * f) / hd * halfH;
  // ogon: gdzie drobina była `migawkę` temu względem kamery (kamera jedzie z okrętem — prędkość u[16..18])
  const tx0 = rel.x + u[16] * shutter, ty0 = rel.y + u[17] * shutter, tz0 = rel.z + u[18] * shutter;
  let tx = tx0 * R[0] + ty0 * R[1] + tz0 * R[2];
  let ty = tx0 * G[0] + ty0 * G[1] + tz0 * G[2];
  let td = tx0 * P[0] + ty0 * P[1] + tz0 * P[2];
  if (td < nearClip) {
    const k = clamp01((hd - nearClip) / Math.max(hd - td, 1e-3));
    tx = hx + (tx - hx) * k; ty = hy + (ty - hy) * k; td = hd + (td - hd) * k;
  }
  const sx = out.x - (tx * f) / aspect / td * halfW;
  const sy = out.y - (ty * f) / td * halfH;
  const L = Math.sqrt(sx * sx + sy * sy);
  out.Lraw = L;
  out.L = Math.min(L, cap);
  if (L > 1e-3) { out.dx = sx / L; out.dy = sy / L; }
  return out;
}

const _m = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, fade: 0 };
const _s = { x: 0, y: 0, glebia: 0, Lraw: 0, L: 0, dx: 1, dy: 0, widac: false };
const _r = { x: 0, y: 0, z: 0 };

/**
 * Drobiny w kadrze (narzędzia i testy — pomiar gęstości): liczba drobin o zaniku > `prog` z głową w kadrze, suma
 * zaników, średnia i największa długość smugi [px]. `n` — liczba drobin w buforze `inst`.
 */
export function drobinyWKadrze(u, inst, n, kam, tune = PYL_SWIATA_TUNE, prog = 0.05) {
  let liczba = 0, suma = 0, sumaL = 0, maxL = 0;
  const cam = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < n; i++) {
    drobinaSwiata(u, inst, i, cam, tune, _m);
    if (!(_m.fade > prog)) continue;
    _r.x = _m.rx; _r.y = _m.ry; _r.z = _m.rz;
    smugaDrobinyPx(u, _r, kam, _s);
    if (!_s.widac || Math.abs(_s.x) > u[0] || Math.abs(_s.y) > u[1]) continue;
    liczba++;
    suma += _m.fade;
    sumaL += _s.L;
    if (_s.L > maxL) maxL = _s.L;
  }
  return { liczba, suma, smugaSrednia: liczba ? sumaL / liczba : 0, smugaMax: maxL };
}
