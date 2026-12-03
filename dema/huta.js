// Demo: HUTA — CAŁY KOMPLEKS (złączenie elementów 1–5: ruda → wytop → formowanie i walcowanie → czysta stal → dzielenie
// i zwijanie) w jednej scenie, jeden Core3D, jedna pętla.
//   /dema/huta.html   (?metal=0|1, ?view=1|2|3|X|Q|W|E|R|T|4…0|A|S|D|Z, ?tempo=0.25|1|2, ?shot=1 — bez panelu i pętli:
//                      klatki z API `window.__huta`, ?worker=0 — stanowisko rudy na wątku strony, ?gaz=0 — bez pola gazu,
//                      ?slonce=ruda — A/B: część rudy w słońcu dema rudy, ?program=arkusze|kregi|zmiana,
//                      ?kociol=stary — makieta kotła i pomostu zamiast wzorca wyglądu `ring-dzielnice/huta/kociol/`)
// Etap 2 złączenia (`.tmp/huta/kompleks/PROJEKT-zlaczenie.md`): stanowisko rudy (worker, tryb kroków na zamówienie)
// idzie L = 6 kroków przed stroną; ziarno z końca taśmy rudy wchodzi do komory przez PRZESYP (`kompleks/przesyp.js`,
// `feed(n, cechy)`), sterownik wsadu zamawia kupę i resztę na zasuwach kopca, zator zatrzymuje taśmę rudy, jedna księga
// masy (`kompleks/ksiega.js`). Obraz elementów — te same moduły co strony `huta-ruda.html` i `huta-wytop.html`
// (wnętrza bez zmian), bryły szwu: `kompleks/szew.js` (etap 4 — OTWARTY POKŁAD: bez płyty placu, ścian wokół hali, rowu
// i szybów; stanowisko rudy na słupach, taśma rudy estakadą, place odbioru za bramami WYJAZD; układ `kompleks/uklad.js`
// XC 1 610, ZC 9 000). Etap 3: kadry kamery gry 1 / 2 / 3 / X i widoki elementów
// z jedną mapą klawiszy (`kompleks/widoki.js`, opis widoku w panelu), stan startowy (rozbieg przez pierwszy zrzut do
// pierwszego kręgu — `kompleks.js` ROZBIEG), profil kroku strony (`__huta.prof()`), wyroby w drodze (`__huta.products()`).
//
// Etap 5 (KOMINY): gaz zebrany przez odciąg komory idzie od separatora kanałem pod pokładem do wentylatora z filtrem
// i kominem na płycie za krawędzią +z hali (`kompleks/komin.js` — model i konto emisji w księdze, `kominBryly.js`),
// smuga dymu z wylotu i pył z komina stacji dmuchawy rudy — jedna partia kłębów (`smuga.js`, `smugaTSL.js`), `?smuga=0`.
//
// Etap 7 (poprawki po krytyku całości): PLACE ODBIORU — tory wyjazdu kaset i kręgów otwarte od góry, wyrób zjeżdża na
// stół placu i stoi do odbioru (`kompleks/odbior.js` — konto placu w księdze, `odbiorObraz.js` — te same partie kaset,
// arkuszy i kręgów; `?plac=0` — A/B: tory z dachami, bez wyrobów na stołach); ZBIORNIKI TLENU komory w kompleksie stoją
// puste, a impulsy rury kończą się na rozdzielaczu — cały zebrany gaz idzie kanałem do komina, jak w księdze
// (`?zbiorniki=1` — A/B: obraz zbiorników z komory, jak w demie wytopu); księga w panelu zwinięta (klawisz B).
//
// Runda 2, etap 1 (POZIOMY, `.tmp/huta/kompleks/SPEC.md` § 7): płaszczyzna gry (statek, stanowisko rudy — scena z = 0)
// leży na pierścieniu podpór naczynia: komora, hala, linia i pokład wytopu stoją w grupie `chamberHost` podniesionej
// o LIFT = 760 j. (cały walec kotła nad płaszczyzną gry), taśma rudy idzie estakadą POD GÓRĘ do wlotu zatoki (XC 2 400,
// pierścień taśmy 1 024 komórek), komin wychodzi 300 j. ponad kołnierz kotła; taśma, estakada, okap, komin i jego smuga
// rysują się 1:1 nad płaszczyzną (jak kocioł), bryły stanowiska — konwencją gry × 0,42; kadry z góry liczą perspektywę
// brył na ich wysokościach (`frameTop` z `vol`); `__huta.project()` — rzut punktów na ekran (kopie robocze zrzutów).
// Runda 2, etap 2 (MAGAZYN WYROBÓW, SPEC § 8 — „i nie zrobiłeś magazynu na coile i kasety. Od razu jadą do transportu,
// a pewnie powinny stać na magazynie i magazyn wydaje.”): wyroby z torów WYJAZD jadą przesuwami na podnośniki, na
// poziomie gry suwnice bramowe (po dwie na skład) odkładają je na miejsca, a na zamówienie wydają najstarszy na
// stanowiska wydawania (`kompleks/magazyn.js` — model z księgą i pędem, `magazynBryly.js` — bryły stałe w budowli szwu,
// `magazynObraz.js` — suwnice, platformy, ramy kaset, arkusze i kręgi partiami elementu dzielenia); kadr X — magazyn;
// `?magazyn=0` — A/B: place odbioru z etapu 7; `__huta.magazyn()`, `magazynSlad(id)` — serie i wykresy.
// Runda 3, etap 2 (HUTA NA RINGU): wszystko, co dotyczy kompleksu w scenie (stanowisko rudy w workerze, krok całości,
// budowle, obraz elementów, rozgrzewka, rozbieg, klatka), jest we WSPÓLNYM MODULE MONTAŻU `kompleks/montaz.js` — ten sam
// kod pracuje we wtyczce dzielnicy huty na ringu (`dema/ring-dzielnica.html?d=huta`); tu zostaje strona: kamera,
// widoki, panel, API. ATLAS gracza (`kit/atlas.js` — statek z gospodarza dzielnic) z bryłami kolizji kompleksu
// (`kompleks/kolizje.js`): klawisz L — lot (W / S, A / D, Spacja, Shift; kamera gry za statkiem), `__huta.atlas*`.
// UKŁADY: komora (xk, yk, zk) — gospodarz sceny w środku komory (P0); kompleks = układ stanowiska rudy (x, y K-7, z):
// x = xk + XC, z = zk + ZC (`kompleks/uklad.js`). Grupa kompleksu jest przesunięta w scenie o (−XC, +ZC).
// Obraz rudy pokazuje krok stanowiska n + L (o 0,1 s wcześniej niż komora — przeskok ziarna jest pod okapem przesypu).
import * as THREE from 'three';
import { Core3D } from '../src/3d/core3d.js';
import { drawHexShips3D, initHexShips3D, resizeHexShips3D, updateHexShips3D } from '../src/3d/hexShips3D.js';
import { Fx3D } from '../src/3d/fxParticles3D.js';
import { ShipProxyBatch3D } from '../src/3d/shipProxyBatch3D.js';
import { SimClock } from '../src/game/simClock.js';
import { rollToScreen, rollToWorld, rolledHalfExtents } from '../src/3d/viewRoll.js';
import { resolvePortBuildingStyle } from '../src/3d/portBuildings/portBuildingStyle.js';
import { PORT_SPACE_LIGHT } from '../src/3d/portBuildings/portBuildings3D.js';
import { K7CollisionWorld } from '../src/3d/haloRing/haloPortK7Layout.js';
// ruda
import { SHIP_STATES, STATE as RS } from './ring-dzielnice/huta/ruda/stanowisko.js';
import { RUN_CN } from './ring-dzielnice/huta/ruda/ruda.worker.js';
// wytop, formowanie, dzielenie
import { LICZNIK, PHASE_NAMES, STAN } from './ring-dzielnice/huta/wytop/komora.js';
import { METALE } from './ring-dzielnice/huta/wytop/metale.js';
import { LIN_STAN } from './ring-dzielnice/huta/formowanie/linia.js';
import { LICZ, PROGRAM } from './ring-dzielnice/huta/dzielenie/model.js';
import { KAS, KAS_CAP, KAS_N, KAS_ST, KAS_ST_NAMES } from './ring-dzielnice/huta/dzielenie/stojak.js';
import { KR, KR_CAP, KR_N, KR_ST, KR_ST_NAMES, SAN, SAN_N, ZW, ZW_N, ZW_ST_NAMES } from './ring-dzielnice/huta/dzielenie/zwijanie.js';
// kompleks
import { KOMPLEKS, OBRYS, ODBIOR, STANOWISKO, sceneHeight } from './ring-dzielnice/huta/kompleks/uklad.js';
import { PRZ } from './ring-dzielnice/huta/kompleks/przesyp.js';
import { PLAN_NAMES } from './ring-dzielnice/huta/kompleks/sterownik.js';
import { PROF } from './ring-dzielnice/huta/kompleks/kompleks.js';
import { KEYMAP, PANEL_PX, VIEWS, frameTop } from './ring-dzielnice/huta/kompleks/widoki.js';
import { KOM, KOMIN_WYLOT } from './ring-dzielnice/huta/kompleks/komin.js';
import { PM, PM_N, PM_ST } from './ring-dzielnice/huta/kompleks/odbior.js';
// (runda 2, etap 2) magazyn wyrobów: model (obraz i bryły stałe — w montażu)
import { IS, IS_N, IS_ST_NAMES, LF, LF_CAP, LF_N, LF_ST_NAMES, MG, MG_CAP, MG_N, MG_ST, MG_ST_NAMES, ML, SW, SW_CAP, SW_N, SW_PH_NAMES } from './ring-dzielnice/huta/kompleks/magazyn.js';
import { GAME_CAM_PRESETS, GAME_CAM_TARGETS, heightSpis, hutaZOf, installHeightHook, mapZ, parseHeightVariant } from './ring-dzielnice/huta/kompleks/wysokosci.js';
// (runda 3, etap 2) wspólny montaż kompleksu, bryły kolizji, Atlas gospodarza dzielnic
import { chamberZ, createComplexMount } from './ring-dzielnice/huta/kompleks/montaz.js';
import { complexSolids } from './ring-dzielnice/huta/kompleks/kolizje.js';
import { ATLAS_FLIGHT_KEYS, createDemoAtlas } from './ring-dzielnice/kit/atlas.js';

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot') === '1';
// (runda 2, etap 2) MAGAZYN WYROBÓW (domyślnie); `?magazyn=0` — A/B: place odbioru z etapu 7 (`?plac=0` — bez nich)
const magOn = params.get('magazyn') !== '0';
const placOn = !magOn && params.get('plac') !== '0';
const tanksFromChamber = params.get('zbiorniki') === '1';
const useWorker = params.get('worker') !== '0';
// (runda 4) WYSOKOŚCI (`kompleks/wysokosci.js`; decyzja użytkownika 2026-11-21 „Jak w grze”): bez parametru — konwencja gry
// (nad płaszczyzną × 0,42, pod nią 1:1); `?wysokosc=1` — porównanie „wszystko 1:1”. Hak wierzchołków przed budową materiałów.
const heightVariant = parseHeightVariant(params.get('wysokosc'));
installHeightHook();
if (shotMode) document.body.classList.add('shot');
const $ = (id) => document.getElementById(id);
const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DT = KOMPLEKS.DT;
const L = KOMPLEKS.L;
const XC = KOMPLEKS.XC;
const ZC = KOMPLEKS.ZC;
const LIFT = KOMPLEKS.LIFT;

// ---------------------------------------------------------------------------
// Błędy na ekranie
const errors = [];
function reportError(text) {
  errors.push(String(text).slice(0, 2000));
  const el = $('errors');
  el.style.display = 'block';
  el.textContent = errors.join('\n\n');
  console.error(text);
}
addEventListener('error', (e) => reportError(`JS: ${e.message} @ ${e.filename}:${e.lineno}`));
addEventListener('unhandledrejection', (e) => reportError(`Promise: ${e.reason?.stack || e.reason}`));

// ---------------------------------------------------------------------------
// Core3D jak w grze (kanwa WebGPU pod spodem, klatka kopiowana na 2D)
const canvas2d = $('c');
const ctx2d = canvas2d.getContext('2d');
const glCanvas = $('webgl-layer');
let W = canvas2d.width = innerWidth;
let H = canvas2d.height = innerHeight;
glCanvas.width = W;
glCanvas.height = H;
initHexShips3D({ canvas: glCanvas });
addEventListener('resize', () => {
  W = canvas2d.width = innerWidth;
  H = canvas2d.height = innerHeight;
  resizeHexShips3D(W, H);
  if (state.mode === 'top' && window.__huta?.ready && !flight.on) applyView(state.view);
});

// Początek układu daleko od zera (precyzja float32 jak w grze) = ŚRODEK KOMORY. JEDNO SŁOŃCE (D-29): słońce dema wytopu
// (z lewej od góry, 31° nad pokładem). A/B `?slonce=ruda` — część rudy w słońcu dema rudy (49°, inny azymut).
const P0 = Object.freeze({ x: 7_080_000, y: 6_290_000 });
window.SUN = { x: P0.x - 1_000_000, y: P0.y - 640_000, r: 2600 };
const SUN_ELEVATION = 31;
const SUN_OPTS = { sun: window.SUN, at: P0, elevationDeg: SUN_ELEVATION };
const oreSunRuda = params.get('slonce') === 'ruda';
const ORE_AT = { x: P0.x - XC, y: P0.y - ZC };
const ORE_SUN = oreSunRuda ? { x: ORE_AT.x - 1_150_000, y: ORE_AT.y + 420_000, r: 2600 } : window.SUN;
const ORE_SUN_OPTS = oreSunRuda ? { sun: ORE_SUN, at: ORE_AT } : { sun: window.SUN, at: ORE_AT, elevationDeg: SUN_ELEVATION };

(function addStars() {
  const n = 3200;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  let seed = 9173;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (rnd() - 0.5) * 900000;
    pos[i * 3 + 1] = (rnd() - 0.5) * 620000;
    pos[i * 3 + 2] = -90000 - rnd() * 40000;
    const b = Math.pow(rnd(), 6) * 1.2 + 0.05;
    const tint = rnd();
    col[i * 3] = b * (0.85 + 0.15 * tint);
    col[i * 3 + 1] = b * 0.92;
    col[i * 3 + 2] = b * (1.05 - 0.15 * tint);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, depthWrite: false }));
  pts.frustumCulled = false;
  pts.position.set(P0.x, -P0.y, 0);
  pts.layers.set(1);
  Core3D.scene.add(pts);
})();

const host = new THREE.Group();
host.name = 'Kompleks huty (gospodarz)';
host.position.set(P0.x, -P0.y, 0);
Core3D.scene.add(host);
// (runda 3, etap 2) grupa kompleksu (układ stanowiska rudy = kompleksu): przesunięcie (−XC, +ZC) w scenie (x → +X, z → −Y);
// grupa komory (podniesiona o LIFT) powstaje w niej w montażu
const complexRoot = new THREE.Group();
complexRoot.name = 'Kompleks (układ stanowiska rudy)';
complexRoot.position.set(-XC, ZC, 0);
host.add(complexRoot);
const LAYER_BG = 1;
const LAYER_FG = 2;
const style = resolvePortBuildingStyle('earth');

function sunDir(sun, at, elDeg) {
  const az = Math.atan2(-(sun.y - at.y), sun.x - at.x);
  const el = elDeg * DEG;
  return [Math.cos(el) * Math.cos(az), Math.sin(el), -Math.cos(el) * Math.sin(az)];
}
const sunChamber = () => sunDir(window.SUN, P0, SUN_ELEVATION);
const sunStation = () => (oreSunRuda ? sunDir(ORE_SUN, ORE_AT, PORT_SPACE_LIGHT.sunElevationDeg) : sunDir(window.SUN, P0, SUN_ELEVATION));

// ---------------------------------------------------------------------------
// Stan strony i montaż kompleksu (`kompleks/montaz.js`): komora, przesyp, linia, dzielenie — wątek strony; stanowisko
// rudy — worker
const metal = clamp(Number(params.get('metal')) | 0, 0, 1);
const state = {
  view: '1',
  mode: 'top',
  cam: { x: P0.x, y: P0.y, zoom: 0.2, roll: 0 },
  speed: Number(params.get('tempo')) > 0 ? Number(params.get('tempo')) : 1,
  paused: false,
  fps: 60
};
const programParam = ['arkusze', 'kregi'].includes(params.get('program')) ? params.get('program') : 'zmiana';
const X = createComplexMount({
  root: complexRoot, style, metal, program: programParam, odbior: params.get('odbior') === 'stop' ? 'stop' : 'auto',
  magazyn: magOn, plac: placOn, separator: params.get('separator') !== '0',
  worker: useWorker, gas: params.get('gaz') !== '0',
  gasPreset: params.get('gazJakosc') === null ? 1 : Number(params.get('gazJakosc')) | 0,
  plume: params.get('smuga') !== '0', heat: params.get('drganie') !== '0', tanksFromChamber, heightVariant,
  rozbieg: params.get('rozbieg') !== '0',
  // WZORZEC WYGLĄDU KOTŁA (domyślnie); `?kociol=stary` — makieta kotła i pomostu (porównanie)
  kociol: params.get('kociol') === 'stary' ? 'stary' : 'nowy',
  // (O1) obudowa kotła do oceny kształtu (`?obudowa=1|2`), domyślnie bez
  obudowa: Math.max(0, Math.min(2, Number(params.get('obudowa')) | 0)),
  // świat gry ↔ układ kompleksu: środek komory w P0
  toWorld: (x, z, out) => { out[0] = P0.x + x - XC; out[1] = P0.y + z - ZC; return out; },
  toLocal: (gx, gy, out) => { out[0] = gx - P0.x + XC; out[1] = gy - P0.y + ZC; return out; },
  sunChamber, sunStation, sunOpts: SUN_OPTS, oreSunOpts: ORE_SUN_OPTS, layers: { bg: LAYER_BG, fg: LAYER_FG },
  onError: reportError, onProgress: (t) => { if (!shotMode) $('load').textContent = t; }
});
const K = X.K;
const S = X.S;
const C = X.C;
const M = X.M;
const geo = X.geo;
const timing = X.timing;
const ledger = X.ledger;
const sim = X.sim;
const cur = X.cur;
const curS = X.curS;
const lerpS = X.lerpS;
const HZ_TRUE = X.hz.true;
const HZ_K7 = X.hz.k7;
PROF.on = true;
let heatOn = params.get('drganie') !== '0';

// ---------------------------------------------------------------------------
// (runda 3, etap 2) ATLAS GRACZA z bryłami kolizji kompleksu: układ Atlasa = świat gry − P0 (środek komory), bryły
// kompleksu przesunięte o (−XC, −ZC). Klawisz L — lot (kamera gry za statkiem, zoom 1).
const collision = new K7CollisionWorld();
const SOLIDS = complexSolids(-XC, -ZC);
for (const q of SOLIDS) collision.addPolygon(q.id, q.points.map(([x, z]) => ({ x, z })), 0, 150);
// postój Atlasa: przy kotle od strony drogi (x kompleksu XC − 400, z 7 000), dziobem ku kotłowi — poza bryłami kolizji
const ATLAS_START = Object.freeze({ x: -400, z: 7000 - ZC, angle: Math.PI / 2 });
const atlasLoc = (x, z, out) => {
  const xc = x + XC;
  const zc = z + ZC;
  out.inside = xc > OBRYS[0] - 200 && xc < OBRYS[2] + 200 && zc > OBRYS[1] - 200 && zc < OBRYS[3] + 200 ? 0.35 : 0;
  out.place = out.inside > 0 ? 'kompleks' : 'przestrzeń';
  return out;
};
const atlas = createDemoAtlas({ scene: Core3D.scene, collision, P0, sun: () => window.SUN, start: { ...ATLAS_START }, locate: atlasLoc });
const flight = { on: false, zoom: 1, T: 0 };
function setFlight(on) {
  flight.on = !!on;
  if (flight.on) { state.mode = 'top'; state.cam.roll = 0; state.cam.zoom = flight.zoom; }
  if (!shotMode) $('viewSub').textContent = flight.on ? 'LOT ATLASEM (L — koniec): W / S — ciąg, A / D — obrót, Spacja — hamulec, Shift — dopalacz; kamera gry za statkiem. Kocioł, pomost, estakada, komin, stanowisko rudy i magazyny to bryły kolizji.' : '';
}
function stepAtlas(dt) {
  if (dt <= 0) return;
  flight.T += dt;
  atlas.step(dt);
  if (flight.on && state.mode === 'top') {
    const p = atlas.player;
    const k = 1 - Math.exp(-4.5 * dt);
    state.cam.x += (P0.x + p.x + p.vx * 0.55 - state.cam.x) * k;
    state.cam.y += (P0.y + p.z + p.vz * 0.55 - state.cam.y) * k;
  }
}

// ---------------------------------------------------------------------------
// Widoki (etap 3: `kompleks/widoki.js` — kadry kamery gry 1 / 2 / 3 / X i widoki elementów, jedna mapa klawiszy)
const cine = { cam: null, persp: new THREE.PerspectiveCamera(42, 1, 5, 400000), target: new THREE.Vector3(), k: 's', at: [0, 0, 0], az: 1, el: 0.6, dist: 900, follow: false, followY: 106 };
cine.persp.up.set(0, 0, 1);
const _ft = { zoom: 1, x: 0, z: 0, roll: 0 };

/** Kadr z góry widoku `v` (prostokąt kompleksu z obrotem) na bieżący ekran, z miejscem na panel. */
function applyTop(v) {
  frameTop(v.top, v.roll, W, H, shotMode ? 0 : PANEL_PX, _ft, v.vol);
  state.cam.zoom = _ft.zoom;
  state.cam.roll = _ft.roll;
  state.cam.x = P0.x + _ft.x - XC;
  state.cam.y = P0.y + _ft.z - ZC;
}
const _fp = [0, 0];
function followPoint(Sr) {
  const shipSt = curS[RS.ship] | 0;
  const atShip = cur.has && (shipSt === 1 || shipSt === 2);
  _fp[0] = atShip ? Sr[RS.trolleyX] : geo.hold.fields[0].x;
  _fp[1] = atShip ? Sr[RS.gantryZ] : geo.hold.fields[0].z;
}
function applyView(key) {
  const v = VIEWS.find((q) => q.key === String(key)) || VIEWS[0];
  if (flight.on) setFlight(false);
  state.view = v.key;
  if (!shotMode) $('viewSub').textContent = `${v.sub}${v.from !== '—' ? ` (dawniej: ${v.from})` : ''}`;
  if (v.top) { state.mode = 'top'; applyTop(v); } else {
    state.mode = 'cine';
    cine.k = v.cine.k;
    cine.az = v.cine.az; cine.el = v.cine.el; cine.dist = v.cine.dist;
    cine.follow = !!v.cine.follow;
    cine.followY = v.cine.y || 106;
    if (v.cine.at) cine.at = v.cine.at.slice(); else { followPoint(curS); cine.at = [_fp[0], cine.followY, _fp[1]]; }
  }
  for (const b of viewButtons) b.classList.toggle('on', b.dataset.view === v.key);
}
function cineCamera(realDt) {
  if (cine.follow && cur.has) {
    const k = realDt > 0 ? 1 - Math.exp(-4 * realDt) : 1;
    followPoint(lerpS);
    cine.at[0] += (_fp[0] - cine.at[0]) * k;
    cine.at[2] += (_fp[1] - cine.at[2]) * k;
    cine.at[1] = cine.followY;
  }
  const p = cine.persp;
  const ce = Math.cos(cine.el);
  // punkty kompleksu: wysokość K-7 → 1:1 (`sceneHeight`) → rysunek wariantu (konwencja gry: = `k7HeightToZ`)
  if (cine.k === 's') cine.target.set(P0.x + cine.at[0] - XC, -(P0.y + cine.at[2] - ZC), mapZ(sceneHeight(cine.at[1]), HZ_TRUE));
  else cine.target.set(P0.x + cine.at[0], -(P0.y + cine.at[2]), mapZ(chamberZ(cine.at[1]), HZ_TRUE));
  p.aspect = W / Math.max(1, H);
  p.near = Math.max(5, cine.dist * 0.03);
  p.updateProjectionMatrix();
  p.position.set(cine.target.x + Math.cos(cine.az) * ce * cine.dist, cine.target.y - Math.sin(cine.az) * ce * cine.dist, cine.target.z + Math.sin(cine.el) * cine.dist);
  p.lookAt(cine.target);
  p.updateMatrixWorld();
  if (!cine.cam) cine.cam = { mode: 'free3d', position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: 42, near: 5, far: 400000, zoom: 1 };
  cine.cam.near = p.near;
  cine.cam.position.copy(p.position);
  cine.cam.quaternion.copy(p.quaternion);
  cine.cam.x = p.position.x;
  cine.cam.y = -p.position.y;
  return cine.cam;
}

// ---------------------------------------------------------------------------
// UI
const viewButtons = VIEWS.map((v) => {
  const b = document.createElement('button');
  b.dataset.view = v.key;
  b.textContent = `${v.key} · ${v.name}`;
  b.addEventListener('click', () => { applyView(v.key); canvas2d.focus(); });
  $('views').appendChild(b);
  return b;
});
const css = (c) => `rgb(${c.map((q) => Math.round(255 * Math.pow(clamp(q, 0, 1), 1 / 2.2))).join(',')})`;
METALE.filter((m) => m.gotowy).forEach((m) => {
  const b = document.createElement('button');
  b.className = 'metal' + (m.index === metal ? ' on' : '');
  b.innerHTML = `<i style="background:${css(m.ramp[2])}"></i>${m.name.toLowerCase()}`;
  b.title = `${m.name} z: ${m.oreName} — nowy kompleks (przeładowanie)`;
  b.addEventListener('click', () => { if (m.index !== metal) { params.set('metal', String(m.index)); location.search = params.toString(); } });
  $('metals').appendChild(b);
});
const SPEEDS = [['pauza', 0], ['×¼', 0.25], ['×1', 1], ['×2', 2]];
const speedButtons = SPEEDS.map(([label, s]) => {
  const b = document.createElement('button');
  b.textContent = label;
  b.addEventListener('click', () => { setSpeed(s); canvas2d.focus(); });
  $('speeds').appendChild(b);
  return b;
});
function setSpeed(s) {
  state.paused = s === 0;
  if (s > 0) state.speed = s;
  speedButtons.forEach((b, i) => b.classList.toggle('on', state.paused ? SPEEDS[i][1] === 0 : SPEEDS[i][1] === state.speed));
}
const t1 = (v) => v.toFixed(1).padStart(7);
const ksiegaEl = $('ksiega');
const lastInfo = { calls: 0, triangles: 0 };
function updateHud() {
  if (shotMode) return;
  const a = K.audit();
  const T = a.tony;
  const cn = K.cn;
  const pools = K.transfer.pools();
  const st = K.stack.view.st;
  const Y = K.yard;
  const ym = Y ? Y.view.m : null;
  const onYard = (m) => (ym && ym[m * PM_N + PM.st] !== PM_ST.WOLNE ? (ym[m * PM_N + PM.st] === PM_ST.PRZESUW ? 'zjeżdża' : `stoi ${(ym[m * PM_N + PM.t]).toFixed(0)} s`) : '—');
  // zawsze widoczne: metal, faza, obieg, wyroby na placach, tempo
  const MGZ = K.magazyn;
  const ML_ = MGZ ? MGZ.view.l : null;
  $('summary').innerHTML = [
    `<b>${M.name}</b> z: ${M.oreName}`,
    `<span class="dim">${K.runUp ? 'rozbieg' : PHASE_NAMES[S[STAN.phase]]} · obieg ${S[STAN.cycle]}</span>`,
    MGZ
      ? `<span class="dim">magazyn: kasety ${MGZ.stock(0)}/${MGZ.capacity(0)} · kręgi ${MGZ.stock(1)}/${MGZ.capacity(1)} · wydane ${ML_[ML.nWydK]} + ${ML_[ML.nWydR]}</span>`
      : `<span class="dim">P-K: ${onYard(0)} · P-R: ${onYard(1)} / ${onYard(2)}</span>`,
    `<span class="dim">${state.fps.toFixed(0)} kl/s · krok ${timing.stepMs.toFixed(2)} ms</span>`,
    flight.on ? `<span class="dim">Atlas ${Math.hypot(atlas.player.vx, atlas.player.vz).toFixed(0)} j./s (L — koniec lotu)</span>` : '<span class="dim">L — lot Atlasem</span>'
  ].join('\n');
  if (!ksiegaEl.open) return;
  // księga (rozwijana, klawisz B): wiersze w szerokości panelu
  $('counters').innerHTML = [
    `wejście      <b>${t1(T.wejscie)}</b> t`,
    `ruda         <b>${t1(T.ruda)}</b> t`,
    `<span class="dim"> kopiec ${(cn[RUN_CN.bunker] / 128).toFixed(0)} t · dost. ${(cn[RUN_CN.live] / 128).toFixed(0)} t</span>`,
    `<span class="dim"> taśma ${(cn[RUN_CN.belt] / 128).toFixed(1)} t · ${['statek w drodze', 'statek podchodzi', 'statek przy pirsie', 'statek odpływa'][cn[RUN_CN.ship] | 0]}</span>`,
    `przesyp      <b>${t1(T.przesyp)}</b> t`,
    `<span class="dim"> lej ${pools.hopper} · kolejka ${pools.queue}${K.jam ? ' · ZATOR' : ''}</span>`,
    `komora       <b>${t1(T.komora)}</b> t`,
    `<span class="dim"> kupa ${(C[LICZNIK.heap] / 128).toFixed(0)} t</span>`,
    `linia        <b>${t1(T.linia)}</b> t`,
    `dzielenie    <b>${t1(T.dzielenie)}</b> t`,
    `${MGZ ? 'magazyn     ' : 'plac        '} <b>${t1(T.plac)}</b> t`,
    `kasety       <b>${t1(T.kasety)}</b> t`,
    `kręgi        <b>${t1(T.kregi)}</b> t`,
    `przetop      <b>${t1(T.przetop)}</b> t`,
    `żużel        <b>${t1(T.zuzel)}</b> t`,
    `komin        <b>${t1(T.komin)}</b> t`,
    `<span class="dim"> kanał ${T.kanal.toFixed(1)} t · ${st[KOM.flow].toFixed(2)} t/s</span>`,
    `<span class="dim"> wylot ${st[KOM.vExit].toFixed(0)} j./s · ${st[KOM.tExit].toFixed(0)} K</span>`,
    // (runda 2, etap 4) separator: opar w zbiornikach i oddany do sieci ringu
    `tlen         <b>${t1(T.tlen)}</b> t`,
    `<span class="dim"> zbiorniki ${T.zbiorniki.toFixed(1)} t · ${[st[KOM.tank0], st[KOM.tank1], st[KOM.tank2]].map((f) => Math.round(f * 100)).join('/')} %</span>`,
    `zgorzelina   <b>${t1(T.zgorzelina)}</b> t`,
    `<span class="dim">bilans ${a.balance} · styki ${a.styk.join('/')}</span>`,
    `<span class="dim">złych kroków ${timing.bad}</span>`,
    `<span class="dim">${PLAN_NAMES[K.ster.plan]}</span>`,
    `<span class="dim">ruda ${sim.stepMs.toFixed(2)} ms · rys. ${lastInfo.calls}</span>`
  ].join('\n');
}

let dragging = false;
let lastX = 0;
let lastY = 0;
const _rw = { x: 0, y: 0 };
const _rh = { hw: 0, hh: 0 };
canvas2d.addEventListener('contextmenu', (e) => e.preventDefault());
canvas2d.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; lastY = e.clientY; canvas2d.setPointerCapture(e.pointerId); canvas2d.focus(); });
canvas2d.addEventListener('pointerup', () => { dragging = false; });
canvas2d.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  if (state.mode === 'cine') { cine.az += dx * 0.005; cine.el = clamp(cine.el + dy * 0.004, 0.08, 1.5); return; }
  rollToWorld(dx, dy, state.cam.roll, _rw);
  state.cam.x -= _rw.x / state.cam.zoom;
  state.cam.y -= _rw.y / state.cam.zoom;
});
canvas2d.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (state.mode === 'cine') { cine.dist = clamp(cine.dist * Math.exp(e.deltaY * 0.001), 60, 12000); return; }
  const k = Math.exp(-e.deltaY * 0.0012);
  const z0 = state.cam.zoom;
  const z1 = clamp(z0 * k, 0.04, 6);
  rollToWorld(e.clientX - W / 2, e.clientY - H / 2, state.cam.roll, _rw);
  state.cam.x += _rw.x / z0 - _rw.x / z1;
  state.cam.y += _rw.y / z0 - _rw.y / z1;
  state.cam.zoom = z1;
  if (flight.on) flight.zoom = z1;
}, { passive: false });
// (runda 3, etap 1) TRYB „KAMERA GRY” (klawisz G — kolejne ustawienia): kamera z góry dokładnie jak w grze — zoom gry
// (3,2 największe zbliżenie, 1 domyślny, 0,035 najdalszy Atlasa), bez kadrowania pod panel; cele: nad osią kotła, statek
// tuż przy kotle, statek rudy przy pirsie (`kompleks/wysokosci.js`)
/**
 * (runda 4) Najwyższe wierzchołki brył kompleksu w RYSUNKU nad płaszczyzną gry (z ramek geometrii; mnożnik haka obiektu —
 * `hutaZOf`): pięć najwyższych siatek { nazwa, z }. Siatki z ramką ≥ 1e5 (partie z ramką „nieskończoną”) i rysowane
 * z pozycji w shaderze pomija — to sprawdzenie liczb spisu, nie dowód.
 */
function measureDrawnTops() {
  const box = new THREE.Box3();
  const out = [];
  complexRoot.updateMatrixWorld(true);
  complexRoot.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.visible) return;
    const g = o.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    if (!g.boundingBox || !Number.isFinite(g.boundingBox.max.z)) return;
    box.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
    if (box.max.z - box.min.z > 1e5) return;
    out.push({ nazwa: o.name || o.parent?.name || '?', z: +mapZ(box.max.z, hutaZOf(o)).toFixed(1) });
  });
  out.sort((a, b) => b.z - a.z);
  return out.slice(0, 5);
}
let gameCamIdx = -1;
function applyGameCam(i) {
  const g = GAME_CAM_PRESETS[i];
  if (!g) return null;
  if (flight.on) setFlight(false);
  gameCamIdx = i;
  state.mode = 'top';
  state.cam.x = P0.x + g.x - XC;
  state.cam.y = P0.y + g.z - ZC;
  state.cam.zoom = g.zoom;
  state.cam.roll = 0;
  const camH = (H * 0.5) / Math.tan(17.5 * DEG) / g.zoom;
  if (!shotMode) $('viewSub').textContent = `KAMERA GRY: ${g.target}, zoom ${g.zoom} — kamera ${camH.toFixed(0)} j. nad płaszczyzną gry (okno ${H} px); wysokości: ${heightVariant}`;
  return { ...g, camH };
}
const FLIGHT_KEYS = new Set(ATLAS_FLIGHT_KEYS);
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return;
  if (e.code === 'KeyL') { setFlight(!flight.on); return; }
  if (flight.on && FLIGHT_KEYS.has(e.code)) { atlas.keys.add(e.code); e.preventDefault(); return; }
  if (KEYMAP[e.code]) applyView(KEYMAP[e.code]);
  else if (e.code === 'KeyG') applyGameCam((gameCamIdx + 1) % GAME_CAM_PRESETS.length);
  else if (e.code === 'KeyP') K.toggleProgram();
  else if (e.code === 'KeyK' && K.line) K.line.drain();
  else if (e.code === 'KeyB') { ksiegaEl.open = !ksiegaEl.open; updateHud(); }
  else if (e.code === 'Space') { setSpeed(state.paused ? state.speed : 0); e.preventDefault(); }
});
addEventListener('keyup', (e) => { atlas.keys.delete(e.code); });
addEventListener('blur', () => atlas.keys.clear());

// ---------------------------------------------------------------------------
// Klatka
const cullInfo = { x: 0, y: 0, drawHalfW: 0, drawHalfH: 0, halfW: 0, halfH: 0 };
const view = { mode: 'top', cam: null, persp: null, cineDist: 0, W: 0, H: 0, fov: 35, pxScale: 1, realDt: 0, simDt: 0, heatOn: true, rollToScreen };
const ship = { show: false, id: '', hull: '', x: 0, y: 0, angle: 0, opts: null };

function render(realDt) {
  if (X.live && !state.paused) X.advance(realDt * state.speed);
  else if (!X.live) X.alpha = 1;
  X.pump();
  const cam = state.mode === 'cine' ? cineCamera(realDt) : state.cam;
  const simDt = X.live && !state.paused ? realDt * state.speed : 0;
  view.mode = state.mode;
  view.cam = state.cam;
  view.persp = cine.persp;
  view.cineDist = cine.dist;
  view.W = W;
  view.H = H;
  view.fov = state.mode === 'cine' ? 42 : (Core3D.cameraPersp?.fov || 35);
  view.pxScale = Core3D.pxScale || 1;
  view.realDt = realDt;
  view.simDt = simDt;
  view.heatOn = heatOn;
  X.frame(view);
  // statek: proxy ruchu (prawdziwy sprite), układ kompleksu → świat (środek komory = P0)
  ShipProxyBatch3D.begin(cam);
  X.shipPose(ship, simDt);
  if (ship.show) ShipProxyBatch3D.push(ship.id, ship.hull, ship.x, ship.y, ship.angle, ship.opts);
  ShipProxyBatch3D.end();
  // Atlas gracza (lot na żywo: klawisz L; w zrzutach — `__huta.atlasFly`)
  if (X.live && !state.paused && flight.on) stepAtlas(realDt);
  atlas.place(flight.T);
  const zoom = state.mode === 'cine' ? 1 : cam.zoom;
  cullInfo.x = cam.x;
  cullInfo.y = cam.y;
  rolledHalfExtents(W * 0.5 / zoom, H * 0.5 / zoom, state.mode === 'cine' ? 0 : state.cam.roll, _rh);
  cullInfo.drawHalfW = _rh.hw + 600;
  cullInfo.drawHalfH = _rh.hh + 600;
  cullInfo.halfW = cullInfo.drawHalfW * 3;
  cullInfo.halfH = cullInfo.drawHalfH * 3;
  SimClock.advance(realDt);
  Fx3D.update(simDt);
  updateHexShips3D(cam, ShipProxyBatch3D.engineEntities, cullInfo);
  drawHexShips3D(ctx2d, W, H);
  const r = Core3D.lastFrameRenderInfo?.total || Core3D.renderer?.info?.render || null;
  lastInfo.calls = r ? r.calls || 0 : 0;
  lastInfo.triangles = r ? r.triangles || 0 : 0;
}

let lastMs = performance.now();
let hudAt = 0;
function loop(now) {
  const realDt = Math.min(0.1, Math.max(0, (now - lastMs) / 1000));
  lastMs = now;
  state.fps = state.fps * 0.95 + (realDt > 0 ? 1 / realDt : 60) * 0.05;
  try { render(realDt); } catch (err) { reportError(err.stack || String(err)); return; }
  if (now - hudAt > 200) { hudAt = now; updateHud(); }
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------
// Pipeline'y: licznik tworzonych synchronicznie (rysunek bez rozgrzewki) — ma być 0 po starcie
const pipes = { list: [], atReady: 0 };
function hookPipelines() {
  const pu = Core3D.renderer?.backend?.pipelineUtils;
  if (!pu || pu.__hutaHook) return;
  pu.__hutaHook = true;
  const orig = pu.createRenderPipeline;
  pu.createRenderPipeline = function (ro, promises) {
    if (pipes.list.length < 4096) pipes.list.push({ sync: !promises, name: `${ro?.material?.name || ro?.material?.type || '?'} @ ${ro?.object?.name || ro?.object?.type || '?'}` });
    return orig.call(this, ro, promises);
  };
}

// ---------------------------------------------------------------------------
// API zrzutów (scripts/webgpu/huta-demo.mjs). Współrzędne kamer w UKŁADZIE KOMPLEKSU (x, z; y = K-7).
const nextTask = () => new Promise((ok) => setTimeout(ok, 0));
window.__huta = {
  ready: false,
  get errors() { return errors.slice(); },
  view(k) { applyView(k); return VIEWS.find((q) => q.key === state.view)?.name; },
  /** (runda 3) Kamera gry: ustawienie `i` z `gameCams()` (cel, zoom gry) albo dowolny cel `[x, z]` i zoom. */
  gameCam(i, zoom) {
    if (Array.isArray(i)) { this.camera(i[0], i[1], zoom); return { x: i[0], z: i[1], zoom, camH: (H * 0.5) / Math.tan(17.5 * DEG) / zoom }; }
    if (typeof i === 'string') { const t = GAME_CAM_TARGETS[i]; return t ? this.gameCam(t, zoom) : null; }
    return applyGameCam(i);
  },
  gameCams() { return GAME_CAM_PRESETS.map((g) => ({ ...g })); },
  /** (runda 3) Wariant wysokości strony i spis wysokości brył (rysowane w tym wariancie, prawdziwe 1:1). */
  heights() { return { variant: heightVariant, hzTrue: HZ_TRUE, hzK7: HZ_K7, viewH: H, spis: heightSpis(heightVariant), zmierzone: measureDrawnTops() }; },
  views() { return VIEWS.map((v) => ({ key: v.key, name: v.name })); },
  /** Kamera z góry: środek (x, z) kompleksu, zoom [px / j.], obrót kadru. */
  camera(x, z, zoom, roll = 0) { state.mode = 'top'; state.cam.x = P0.x + x - XC; state.cam.y = P0.y + z - ZC; state.cam.zoom = zoom; state.cam.roll = roll; },
  /** Kamera z ukosa wokół punktu kompleksu (x, y K-7, z). */
  cine(az, el, dist, x, y, z) {
    state.mode = 'cine';
    cine.k = 's'; cine.follow = false;
    if (Number.isFinite(az)) cine.az = az;
    if (Number.isFinite(el)) cine.el = el;
    if (Number.isFinite(dist)) cine.dist = dist;
    if (Number.isFinite(x)) cine.at = [x, y, z];
  },
  speed(k) { setSpeed(k); },
  /** `seconds` symulacji całości bez zegara ściany (zrzuty). Obietnica: { steps, ms, stepMs }. */
  async simulate(seconds, tail = 3) {
    X.live = false;
    const n = Math.max(0, Math.round(seconds / DT));
    const t0 = performance.now();
    const done = await X.stepN(n, tail);
    const ms = performance.now() - t0;
    return { steps: done, ms, stepMs: done ? ms / done : 0, stepMax: timing.stepMax, stalls: timing.stalls };
  },
  /** Krokuje do fazy komory `name` i `t` s w niej (najwyżej 200 s). */
  async seek(name, t = 0) {
    X.live = false;
    const want = PHASE_NAMES.indexOf(name);
    let guard = 0;
    while (guard < 200 * 60 && S[STAN.phase] === want && S[STAN.phaseT] > t + 1e-6) { await X.stepN(1, 0); guard++; }
    while (guard < 200 * 60 && !(S[STAN.phase] === want && S[STAN.phaseT] >= t - 1e-6)) { await X.stepN(1, 0); guard++; }
    await X.stepN(1, 3);
    return { phase: PHASE_NAMES[S[STAN.phase]], phaseT: S[STAN.phaseT], time: K.time, steps: guard };
  },
  /** Krokuje, aż funkcja (`stats()`) zwróci prawdę (najwyżej `max` s); kroki po `krok` s. */
  async until(fn, max = 60, krok = 1 / 60) {
    X.live = false;
    let t = 0;
    while (t < max && !fn(this.stats())) { await X.stepN(Math.max(1, Math.round(krok / DT)), 3); t += krok; }
    return { t, ok: t < max };
  },
  resume() { X.live = true; X.acc = 0; },
  /** Profil kroku strony od `profReset()`: średnie [ms] części kroku, kroki ponad budżet klatki 240 Hz (4,17 ms). */
  profReset() { X.profReset(); },
  prof() {
    const P = X.pageProf; const n = Math.max(1, P[6]); const kp = K.prof; const kn = Math.max(1, kp[4]);
    const f = (v) => +(v).toFixed(3);
    return {
      krokow: P[6], ms: { calosc: f(P[5] / n), krokKompleksu: f(P[0] / n), rozkaz: f(P[1] / n), wizualia: f(P[2] / n), gaz: f(P[3] / n), ksiega: f(P[4] / n) },
      kompleks: { przesyp: f(kp[0] / kn), komora: f(kp[1] / kn), liniaIDzielenie: f(kp[2] / kn), magazyn: f(kp[5] / kn), reszta: f(kp[3] / kn) },
      ponadBudzet: P[7], ponadBudzetLista: X.overList.slice()
    };
  },
  /** Skrót przebiegu: kompleks strony (komora, linia, dzielenie, przesyp, sterownik) i liczniki stanowiska rudy. */
  async hash() {
    // liczniki rudy i kolejka styku z tej samej chwili: czekanie, aż worker odpowie na wszystkie żądania (krok n + L + 1)
    for (let g = 0; g < 4000 && K.cnStep < K.steps + L + 1; g++) await new Promise((ok) => setTimeout(ok, 1));
    return `${K.steps}|${K.cnStep}|${K.hash()}|${Array.from(K.cn).join(',')}`;
  },
  async renderFrames(n = 1, dt = 1 / 60) {
    for (let i = 0; i < n; i++) { render(dt); if (i + 1 < n) await nextTask(); }
    updateHud();
    return { ...lastInfo };
  },
  snapshot(type = 'image/jpeg', quality = 0.9) { render(0); return canvas2d.toDataURL(type, quality); },
  /** Księga w czasie: próbki kont [t] co 0,25 s (wykres). */
  ledger() { return { t: ledger.t.slice(), konta: ledger.konta.slice(), rytm: ledger.rytm.slice(), rytmPola: ['kopiecT', 'dostepneT', 'lej', 'statek', 'faza', 'obieg', 'program', 'zator', 'rozbieg'], fazy: PHASE_NAMES }; },
  /**
   * Ziarna przy przesypie (serie klatek): ostatnie ziarna na końcu taśmy rudy (s ≥ długość − 120), w leju, na ogonie
   * taśmy komory (droga < 160 j.), w locie za bramą 0 g i w kupie.
   */
  transfer() {
    const pools = K.transfer.pools();
    return { lej: pools.hopper, kolejka: pools.queue, zator: K.jam, podane: K.transfer.counters[PRZ.fed], tasmaKomory: C[LICZNIK.belt], lot: C[LICZNIK.flight], kupa: C[LICZNIK.heap], przyjmuje: K.chamber.acceptsFeed, tasmaRudy: K.cn[RUN_CN.belt], dojechalo: K.cn[RUN_CN.taken] - K.cn[RUN_CN.taken0] };
  },
  /** Wyroby w drodze (serie): kasety [stan, arkuszy, dx, dz], kręgi [stan], sanie [stan, dz], zwijarki [stan]. */
  products() {
    const d = K.divider;
    if (!d) return null;
    const KS = d.view.kas;
    const kas = [];
    for (let c = 0; c < KAS_CAP; c++) { const o = c * KAS_N; if (KS[o + KAS.st] !== KAS_ST.WOLNA) kas.push([KAS_ST_NAMES[KS[o + KAS.st]], KS[o + KAS.k] | 0, +KS[o + KAS.dx].toFixed(0), +KS[o + KAS.dz].toFixed(0)]); }
    const cv = d.coiler.view;
    const kr = [];
    for (let c = 0; c < KR_CAP; c++) if (cv.kr[c * KR_N + KR.st] !== KR_ST.WOLNY) kr.push(KR_ST_NAMES[cv.kr[c * KR_N + KR.st]]);
    return {
      program: d.program === PROGRAM.KREGI ? 'KRĘGI' : 'ARKUSZE', kasety: kas, kregi: kr,
      sanie: [0, 1].map((k) => [cv.san[k * SAN_N + SAN.st], +cv.san[k * SAN_N + SAN.dz].toFixed(0)]),
      zwijarki: [0, 1].map((k) => ZW_ST_NAMES[cv.zw[k * ZW_N + ZW.st]]),
      // (etap 7) place odbioru: [stan 0 wolne / 1 zjeżdża / 2 stoi, czas na placu, t] — stół P-K, stoły P-R (Z1, Z2)
      plac: K.yard && !K.magazyn ? [0, 1, 2].map((m) => [K.yard.view.m[m * PM_N + PM.st], +K.yard.view.m[m * PM_N + PM.t].toFixed(1), +(K.yard.view.m[m * PM_N + PM.units] / 1536).toFixed(1)]) : null,
      placObraz: X.odb ? { ...X.odb.stats } : null,
      odbiory: K.yard && !K.magazyn ? { przyPrzyjeciu: K.yard.pickAtArrival, poCzasie: K.yard.pickAged } : null,
      // (runda 2, etap 2) magazyn: zapas kaset / kręgów, wydane, instancje obrazu
      magazyn: K.magazyn ? { zapas: [K.magazyn.stock(0), K.magazyn.stock(1)], wydane: [K.magazyn.view.l[ML.nWydK], K.magazyn.view.l[ML.nWydR]], obraz: X.mob ? { ...X.mob.stats } : null } : null
    };
  },
  stats() {
    const sync = pipes.list.filter((p) => p.sync);
    const a = K.audit();
    const L2 = K.divider ? K.divider.view.licz : null;
    return {
      ...lastInfo,
      metal: M.id, view: state.view, mode: state.mode, wysokosc: heightVariant, live: X.live, worker: useWorker, time: K.time, steps: K.steps, runUp: K.runUp,
      phase: PHASE_NAMES[S[STAN.phase]], phaseT: S[STAN.phaseT], cycle: S[STAN.cycle], cycleTime: S[STAN.cycleTime],
      impactT: S[STAN.impactT], radius: S[STAN.radius],
      ruda: { krok: cur.step, czas: cur.has ? curS[RS.time] : 0, statek: SHIP_STATES[curS[RS.ship] | 0], kursow: K.cn[RUN_CN.trips], kopiecT: K.cn[RUN_CN.bunker] / 128, dostepneT: K.cn[RUN_CN.live] / 128, tasmaT: K.cn[RUN_CN.belt] / 128, zamowione: K.cn[RUN_CN.want], tasmaJedzie: curS[RS.beltRun], obraz: X.obraz ? { ...X.obraz.counts, lodFar: X.obraz.lodFar } : null, msKroku: sim.stepMs, msKrokuSzczyt: sim.stepMax },
      przesyp: this.transfer(),
      sterownik: { plan: PLAN_NAMES[K.ster.plan], zamowien: K.ster.orders },
      ksiega: { bilans: a.balance, styki: a.styk, elementy: a.elements, niezgodnosc: a.mismatch, ok: a.ok, tony: a.tony, zlychKrokow: timing.bad, pierwszyZly: timing.firstBad },
      rytm: { obiegi: K.rhythm.cycles.map((c) => ({ t: +c.t.toFixed(1), dur: +c.dur.toFixed(1), pusta: +c.empty.toFixed(1), zator: +c.jam.toFixed(1) })), minDostepneT: K.rhythm.minLive / 128, maxZasiekT: K.rhythm.maxBunker / 128, lejMax: K.transfer.counters[PRZ.hopperMax], suchePrzyZamowieniu: K.rhythm.dryAtOrder },
      linia: K.line ? { tryb: K.line.stan[LIN_STAN.mode], startow: K.line.stan[LIN_STAN.starts], blonaT: K.line.tons().blona, przelot: L2 ? L2[LICZ.przelot] / 1536 : 0, kasetT: L2 ? L2[LICZ.odebrane] / 1536 : 0, kregiT: L2 ? L2[LICZ.odebraneKregi] / 1536 : 0, program: K.divider && K.divider.program === PROGRAM.KREGI ? 'KRĘGI' : 'ARKUSZE' } : null,
      sim: { ...timing },
      pipelines: {
        total: pipes.list.length, sync: sync.length, syncList: sync.slice(0, 12).map((p) => p.name),
        syncAfterReady: pipes.list.slice(pipes.atReady).filter((p) => p.sync).length,
        syncAfterReadyList: pipes.list.slice(pipes.atReady).filter((p) => p.sync).slice(0, 12).map((p) => p.name)
      },
      gpuMs: Core3D.gpuFrameMs || 0, gpuComputeMs: Core3D.gpuComputeMs || 0, fps: state.fps,
      waiting: ShipProxyBatch3D.stats.waitingImage,
      atlas: { x: atlas.player.x + XC, z: atlas.player.z + ZC, angle: atlas.player.angle, speed: Math.hypot(atlas.player.vx, atlas.player.vz), lot: flight.on },
      errors: errors.slice()
    };
  },
  /**
   * (runda 2, etap 2) MAGAZYN WYROBÓW (serie): wyroby [id, typ, stan, x, y, z, vx, vy, vz, ax, ay, az, T śr., wiek, miejsce],
   * suwnice [x, z, y, vx, vz, vy, ax, az, ay, faza, zadanie, wyrób, pole, blokada], podnośniki [y, vy, ay, stan, wyrób],
   * zapas, zamówienia, liczniki, obraz (instancje partii). Współrzędne kompleksu (x, z), wysokości K-7.
   */
  magazyn() {
    const G = K.magazyn;
    if (!G) return null;
    const V = G.view;
    const r = (v, d = 2) => +(+v).toFixed(d);
    const wyroby = [];
    for (let i = 0; i < MG_CAP; i++) {
      const o = i * MG_N;
      if (V.p[o + MG.st] === MG_ST.WOLNY) continue;
      wyroby.push([V.p[o + MG.id], V.p[o + MG.typ], MG_ST_NAMES[V.p[o + MG.st]], r(V.p[o + MG.x]), r(V.p[o + MG.y]), r(V.p[o + MG.z]), r(V.p[o + MG.vx], 3), r(V.p[o + MG.vy], 3), r(V.p[o + MG.vz], 3), r(V.p[o + MG.ax], 3), r(V.p[o + MG.ay], 3), r(V.p[o + MG.az], 3), r(V.p[o + MG.Tavg], 1), r(G.time - V.p[o + MG.born], 1), V.p[o + MG.loc]]);
    }
    const suwnice = [];
    for (let k = 0; k < SW_CAP; k++) {
      const o = k * SW_N; const Wv = V.sw;
      suwnice.push([r(Wv[o + SW.x]), r(Wv[o + SW.z]), r(Wv[o + SW.y]), r(Wv[o + SW.vx], 3), r(Wv[o + SW.vz], 3), r(Wv[o + SW.vy], 3), r(Wv[o + SW.ax], 3), r(Wv[o + SW.az], 3), r(Wv[o + SW.ay], 3), SW_PH_NAMES[Wv[o + SW.ph]], Wv[o + SW.job], Wv[o + SW.prod], r(Wv[o + SW.field], 3), Wv[o + SW.mx], r(Wv[o + SW.busy], 1), r(Wv[o + SW.wait], 1)]);
    }
    const podnosniki = [];
    for (let k = 0; k < LF_CAP; k++) { const o = k * LF_N; podnosniki.push([r(V.lf[o + LF.y]), r(V.lf[o + LF.vy], 3), r(V.lf[o + LF.ay], 3), LF_ST_NAMES[V.lf[o + LF.st]], V.lf[o + LF.prod]]); }
    const Lv = V.l;
    const a = G.audit();
    // (runda 2, etap 4) stoły wydawania: [stan, wierzch stołu y, vy, ay, kąt klap, prędkość kątowa]
    const stoly = [];
    for (let s = 0; s * IS_N < V.is.length; s++) { const o = s * IS_N; stoly.push([IS_ST_NAMES[V.is[o + IS.st]], r(V.is[o + IS.y]), r(V.is[o + IS.vy], 3), r(V.is[o + IS.ay], 3), r(V.is[o + IS.a], 4), r(V.is[o + IS.va], 4)]); }
    return {
      stoly,
      czas: r(G.time), zapas: [G.stock(0), G.stock(1)], pojemnosc: [G.capacity(0), G.capacity(1)], zamowienia: [V.ord[2], V.ord[3]],
      wydane: [Lv[ML.nWydK], Lv[ML.nWydR]], przelew: Lv[ML.przelew], awaria: Lv[ML.awaria], odlozen: Lv[ML.odlozen],
      ksiega: { tor: Lv[ML.tor] / 1536, podnosnik: Lv[ML.pod] / 1536, magazyn: Lv[ML.mag] / 1536, wydane: (Lv[ML.wydK] + Lv[ML.wydR]) / 1536, bilans: a.balance, niezgodnosc: a.mismatch, ped: a.ped.map((v) => +v.toExponential(2)) },
      wyroby, suwnice, podnosniki, obraz: X.mob ? { ...X.mob.stats } : null
    };
  },
  /**
   * (runda 2, etap 2) Ślad do wykresów (lekki — co krok): czas, zapas K / R, wyrób `id` [stan, x, y, z, vx, vy, vz, ax, ay,
   * az, T] (null — nie ma go w magazynie), suwnice [x, z, y, vx, vz, vy, ax, az, ay, faza, wyrób], podnośniki [y, vy, ay].
   */
  magazynSlad(id = -1) {
    const G = K.magazyn;
    if (!G) return null;
    const V = G.view;
    let w = null;
    for (let i = 0; i < MG_CAP; i++) {
      const o = i * MG_N;
      if (V.p[o + MG.st] === MG_ST.WOLNY || V.p[o + MG.id] !== id) continue;
      w = [V.p[o + MG.st], V.p[o + MG.x], V.p[o + MG.y], V.p[o + MG.z], V.p[o + MG.vx], V.p[o + MG.vy], V.p[o + MG.vz], V.p[o + MG.ax], V.p[o + MG.ay], V.p[o + MG.az], V.p[o + MG.Tavg]];
    }
    const sw = [];
    for (let k = 0; k < SW_CAP; k++) { const o = k * SW_N; const Wv = V.sw; sw.push([Wv[o + SW.x], Wv[o + SW.z], Wv[o + SW.y], Wv[o + SW.vx], Wv[o + SW.vz], Wv[o + SW.vy], Wv[o + SW.ax], Wv[o + SW.az], Wv[o + SW.ay], Wv[o + SW.ph], Wv[o + SW.prod] >= 0 ? V.p[Wv[o + SW.prod] * MG_N + MG.id] : -1, Wv[o + SW.job]]); }
    const lf = [];
    for (let k = 0; k < LF_CAP; k++) { const o = k * LF_N; lf.push([V.lf[o + LF.y], V.lf[o + LF.vy], V.lf[o + LF.ay], V.lf[o + LF.prod] >= 0 ? V.p[V.lf[o + LF.prod] * MG_N + MG.id] : -1]); }
    return { t: G.time, zapas: [G.stock(0), G.stock(1)], czeka: [V.ord[2], V.ord[3]], w, sw, lf };
  },
  /** (etap 5) Komin: stan modelu (kanał, wentylator, trzon, emisja), smuga (kłęby), pył stacji dmuchawy. */
  komin() {
    const st = K.stack.view.st;
    const o = {};
    for (const [k, i] of Object.entries(KOM)) if (k !== 'size') o[k] = st[i];
    const plume = X.plume;
    return { ...o, czas: K.time, faza: S[STAN.phase], rozbieg: K.runUp ? 1 : 0, flue: K.stack.flue, delays: K.stack.delays, kleby: plume.st.alive, narodzin: plume.st.spawned, rysowane: X.smuga ? X.smuga.count : 0, pylTs: X.dustSt.flow, wylot: KOMIN_WYLOT.slice(), rudaWylot: [X.ORE_STACK.x, X.ORE_STACK.y, X.ORE_STACK.z] };
  },
  /**
   * (runda 2) Rzut punktów kompleksu na ekran bieżącą kamerą (kopie robocze zrzutów: poziom gry na obrazie). `pts` —
   * [[x, h, z], …]: x, z w układzie kompleksu, h — wysokość w scenie nad płaszczyzną gry (0 = płaszczyzna gry, statek).
   * Wynik: [[px, py, przed kamerą 0 / 1], …] w pikselach CSS kanwy.
   */
  project(pts) {
    const camObj = state.mode === 'cine' ? cine.persp : Core3D.cameraPersp;
    if (!camObj) return null;
    camObj.updateMatrixWorld();
    const v = new THREE.Vector3();
    return pts.map(([x, h, z]) => {
      v.set(P0.x + x - XC, -(P0.y + z - ZC), h);
      const inFront = v.clone().applyMatrix4(camObj.matrixWorldInverse).z < 0 ? 1 : 0;
      v.project(camObj);
      return [+((v.x + 1) * 0.5 * W).toFixed(2), +((1 - v.y) * 0.5 * H).toFixed(2), inFront];
    });
  },
  /** Kamera kina (widoki z ukosa): rodzaj, punkt, azymut, wzniesienie, odległość. */
  cineState() { return { k: cine.k, at: cine.at.slice(), az: cine.az, el: cine.el, dist: cine.dist }; },
  /**
   * (etap 4) Układ kompleksu: obrys [x0, z0, x1, z1], środek komory (XC, ZC), stanowisko, punkty odbioru; (runda 2)
   * poziomy: YK, LIFT (kołnierz kotła nad płaszczyzną gry), pokład hali (K-7).
   */
  layout() { return { bbox: OBRYS.slice(), XC, ZC, YK: KOMPLEKS.YK, LIFT, planeY: KOMPLEKS.planeY, stanowisko: { ...STANOWISKO }, odbior: { PK: [ODBIOR.PK.x, ODBIOR.PK.z], PR: [ODBIOR.PR.x, ODBIOR.PR.z] }, tail: { ...KOMPLEKS.tail } }; },
  /** (runda 3, etap 2) Bryły kolizji kompleksu (układ kompleksu). */
  solids() { return complexSolids().map((q) => ({ id: q.id, points: q.points.map(([x, z]) => [+x.toFixed(1), +z.toFixed(1)]) })); },
  /** Atlas: teleport (układ kompleksu x, z; kurs gry), lot włącz / wyłącz. */
  atlas(x, z, angle = 0, fly = true) { atlas.teleport(x - XC, z - ZC, angle); setFlight(fly); state.cam.x = P0.x + x - XC; state.cam.y = P0.y + z - ZC; return this.stats().atlas; },
  atlasKey(code, down) { if (down) atlas.keys.add(code); else atlas.keys.delete(code); },
  /**
   * Lot Atlasa bez zegara ściany: `seconds` s z wciśniętymi `keys` (np. ['KeyW', 'ShiftLeft']); co `every` s zapis pozy.
   * Wynik: { tor: [[t, x, z, kurs, prędkość]], min — najmniejsza odległość od środka kotła, trafienia brył }.
   */
  atlasFly(seconds, keys = ['KeyW'], every = 0.25) {
    atlas.keys.clear();
    for (const k of keys) atlas.keys.add(k);
    const tor = [];
    const n = Math.round(seconds * 120);
    for (let i = 0; i <= n; i++) {
      if (i) stepAtlas(1 / 120);
      if (i % Math.max(1, Math.round(every * 120)) === 0) tor.push([+(i / 120).toFixed(2), +(atlas.player.x + XC).toFixed(1), +(atlas.player.z + ZC).toFixed(1), +atlas.player.angle.toFixed(3), +Math.hypot(atlas.player.vx, atlas.player.vz).toFixed(1)]);
    }
    atlas.keys.clear();
    // czy obrys kolizyjny Atlasa wszedł w którąś bryłę (punkt w wielokącie, wierzchołki obrysu)
    const poly = atlas.polygon();
    const hits = [];
    for (const q of SOLIDS) {
      const inside = (px, pz) => { let s = 0; for (let k = 0; k < q.points.length; k++) { const a = q.points[k]; const b = q.points[(k + 1) % q.points.length]; const c = (b[0] - a[0]) * (pz - a[1]) - (b[1] - a[1]) * (px - a[0]); if (Math.abs(c) < 1e-9) continue; const sg = c > 0 ? 1 : -1; if (!s) s = sg; else if (sg !== s) return false; } return true; };
      if (poly.some((p) => inside(p.x, p.z))) hits.push(q.id);
    }
    return { tor, hits };
  },
  get state() { return state; },
  get complex() { return K; },
  get mount() { return X; }
};

// ---------------------------------------------------------------------------
// Start
try {
  if (!(await Core3D.ready)) throw new Error(`WebGPU: ${Core3D.gpuError || 'brak urządzenia — demo wymaga przeglądarki z WebGPU'}`);
  hookPipelines();
  // budowle, obraz elementów, rozgrzewka (montaż), potem ROZBIEG pod kurtyną (D-30)
  await X.build();
  await X.runUp();
  timing.runUpSteps = K.steps;
  setSpeed(state.speed);
  {
    const vq = params.get('view');
    applyView(vq && VIEWS.some((q) => q.key === vq.toUpperCase()) ? vq.toUpperCase() : '1');
  }
  // klatki rozgrzewki: kula rysowana także przy pustej komorze, proxy statku z ciągiem (obraz kadłuba wczytuje się w tle),
  // Atlas z płomieniami dysz (tekstura sprite'a)
  X.wobraz.forceBall = true;
  X.warmShip = 1;
  atlas.thrustMain = 1;
  atlas.thrustRetro = 1;
  for (let k = 0; k < 160; k++) {
    render(0);
    if (ShipProxyBatch3D.stats.waitingImage === 0 && atlas.texturesReady() && k > 4) break;
    await new Promise((ok) => setTimeout(ok, 40));
  }
  X.warmShip = 0;
  X.wobraz.forceBall = false;
  atlas.thrustMain = 0;
  atlas.thrustRetro = 0;
  render(0);
  pipes.atReady = pipes.list.length;
  $('load').style.display = 'none';
  X.live = !shotMode;
  window.__huta.ready = true;
  if (!shotMode) {
    lastMs = performance.now();
    requestAnimationFrame(loop);
  }
} catch (err) {
  reportError(err.stack || String(err));
}
