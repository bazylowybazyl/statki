// JEDEN ŚWIAT 3D (nowa gra, 2026-12-13, decyzja użytkownika: „na rzucie izometrycznym musi być tak samo, bez sztuczek”):
// kamera pochylona Core3D w trybie `jedenSwiat` (prawdziwy kod `Core3D.syncCamera` w Node) = prawdziwa kamera równoległa
// obrócona o 40° — ten sam piksel i ta sama kolejność głębi dla środka i brzegu kuli Ziemi, punktów ringu i okrętu; zakres
// głębi obejmuje kule w kadrze; bez flagi kamera jak dotąd (dema). Wykrycie wlotu w atmosferę, zakres kadru, start nie za kulą.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { Core3D, zakresKameryJedenSwiat } from '../src/3d/core3d.js';
import { kuleSwiata, wlotWCialo, zaslonietyWKameraPochylonej, promienPlanety, MNOZNIK_PROMIENIA_PLANETY } from '../src/gra/cialaNiebieskie.js';
import { utworzKamere, krokKamery, przelaczTryb, obroc, rzutNaEkran, promienEkranu } from '../src/gra/kamera.js';
import { utworzUklad } from '../src/gra/uklad.js';
import { zbudujUklad, miejsceStartu } from '../src/gra/mapaUkladu.js';
import { tekstWlotu } from '../src/gra/hud.js';

const DEG = Math.PI / 180, TILT = 40 * DEG, W = 1600, H = 900;
const blisko = (a, b, eps, m = '') => assert.ok(Math.abs(a - b) <= eps, `${m} ${a} ≠ ${b}`);

function przygotujCore(jeden) {
  Core3D.isInitialized = true;
  Core3D.cameraOrtho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400000);
  Core3D.cameraPersp = new THREE.PerspectiveCamera(50, W / H, 1, 1e6);
  Core3D.width = W; Core3D.height = H;
  Core3D.jedenSwiat = jeden;
}
/** Prawdziwa kamera równoległa obrócona o tilt (patrzy ku +Y sceny i w dół), ten sam kadr i środek w płaszczyźnie. */
function kameraObrocona(camX, camY, zoom) {
  const c = new THREE.OrthographicCamera(-W / 2 / zoom, W / 2 / zoom, H / 2 / zoom, -H / 2 / zoom, 1, 1e7);
  const przod = new THREE.Vector3(0, Math.sin(TILT), -Math.cos(TILT)), gora = new THREE.Vector3(0, Math.cos(TILT), Math.sin(TILT));
  c.position.set(camX, camY, 0).addScaledVector(przod, -5e6);
  c.up.copy(gora); c.lookAt(camX + przod.x, camY + przod.y, przod.z);
  c.updateMatrixWorld(true); c.updateProjectionMatrix();
  return c;
}

test('JEDNA kamera gry: rzut i promień przez piksel (kamera.js) = macierze Core3D.cameraPersp po syncCamera (zablokowana i wolna)', () => {
  const u = zbudujUklad(), e = u.planets.find((p) => p.id === 'earth'), R = promienPlanety(e), kule = kuleSwiata(u);
  const s = miejsceStartu(u, 2400), uk = utworzUklad(s.x, -s.y), k = utworzKamere(W, H);
  const we = { dt: 1 / 60, u: uk, poza: [0, -1400, 0], v: [0, 0], kule };
  for (const tryb of ['zablokowana', 'wolna', 'od spodu', 'odwrócona']) {
    if (tryb === 'wolna') { przelaczTryb(k, 'wolna'); obroc(k, 250, -60); }
    if (tryb === 'od spodu') obroc(k, 0, -500);
    if (tryb === 'odwrócona') obroc(k, 160, -240);
    for (let i = 0; i < 40; i++) krokKamery(k, we);
    przygotujCore(true);
    Core3D.syncCamera(k.cam, W, H);
    const c3 = Core3D.cameraPersp;
    c3.updateMatrixWorld(true);
    assert.equal(c3.near, k.cam.near); assert.equal(c3.far, k.cam.far);
    const v = new THREE.Vector3();
    const punkty = [k.cam.cel, [e.x, -e.y, 0], [e.x - R, -e.y, 0], [e.x, -e.y, R], [s.x, -s.y + 2600, 50], [s.x + 3000, -s.y - 900, -400]];
    for (const p of punkty) {
      const r = rzutNaEkran(k.cam, p[0], p[1], p[2]);
      v.set(p[0], p[1], p[2]).project(c3);
      if (!r.przed) continue;
      blisko(r.x, (v.x + 1) / 2 * W, 1e-6, `${tryb} x`); blisko(r.y, (1 - v.y) / 2 * H, 1e-6, `${tryb} y`);
    }
    for (const [px, py] of [[800, 450], [100, 50], [1550, 880], [400, 700]]) {
      const pr = promienEkranu(k, px, py), t = 7000;
      const P = [pr.o[0] + pr.d[0] * t, pr.o[1] + pr.d[1] * t, pr.o[2] + pr.d[2] * t];
      v.set(P[0], P[1], P[2]).project(c3);
      blisko((v.x + 1) / 2 * W, px, 1e-6, `${tryb} promień x`); blisko((1 - v.y) / 2 * H, py, 1e-6, `${tryb} promień y`);
    }
  }
});

test('kamera pochylona Core3D (ortho, ścieżka jednego świata — dziś NIEUŻYWANA przez grę) = rzut równoległy pod 40°', () => {
  przygotujCore(true);
  const u = zbudujUklad(), e = u.planets.find((p) => p.id === 'earth'), R = promienPlanety(e);
  const ex = e.x, eY = -e.y;
  // kadr: kamera gry nad punktem 30 tys. j. na południe od Ziemi, zoom 0,02 (Ziemia w kadrze)
  const cam = { x: e.x, y: e.y + 30000, zoom: 0.02, tilt: TILT, roll: 0, zMin: -(R + 4250), zMax: R + 4250 };
  Core3D.syncCamera(cam, W, H);
  const c3 = Core3D.cameraOrtho;
  c3.updateMatrixWorld(true);
  const ref = kameraObrocona(cam.x, -cam.y, cam.zoom);
  const punkty = [
    [ex, eY, 0], [ex + R, eY, 0], [ex, eY + R, 0], [ex, eY - R, 0], [ex, eY, R], [ex, eY, -R],
    ...[0, 1, 2, 3, 4, 5].map((i) => [ex + 42500 * Math.cos(i), eY + 42500 * Math.sin(i), 0]),
    [ex, eY - R - 9000, 0], [ex, eY + R + 3000, 0], [ex, eY, R + 500], [ex - 5000, eY - 45000, 1200]
  ];
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  const glebie = [];
  for (const p of punkty) {
    a.set(...p).project(c3); b.set(...p).project(ref);
    blisko(a.x, b.x, 1e-9, 'x'); blisko(a.y, b.y, 1e-9, 'y');
    assert.ok(a.z > -1 && a.z < 1, `punkt ${p} w zakresie głębi (${a.z})`);
    glebie.push([a.z, b.z]);
  }
  // ta sama kolejność głębi dla punktów na jednym promieniu (ten sam piksel): środek kuli i punkt za nią / przed nią
  const promien = (x, y, z, t) => [x, y - t * Math.sin(TILT), z + t * Math.cos(TILT)];   // ku kamerze
  for (const [x0, y0] of [[ex, eY + R + 3000], [ex + 1000, eY], [ex - 30000, eY - 10000]]) {
    const P = [0, 5000, 20000, 60000].map((t) => promien(x0, y0, 0, t));
    for (let i = 1; i < P.length; i++) {
      a.set(...P[i - 1]).project(c3); const za = a.z; a.set(...P[i]).project(c3);
      b.set(...P[i - 1]).project(ref); const zb = b.z; b.set(...P[i]).project(ref);
      assert.equal(Math.sign(a.z - za), Math.sign(b.z - zb), 'kolejność głębi wzdłuż promienia');
      a.set(...P[i]).project(c3); b.set(...P[0]).project(c3);
      blisko(a.x, b.x, 1e-9); blisko(a.y, b.y, 1e-9);
    }
  }
  // zakres: oko nad kulą, far pod nią
  assert.ok(c3.position.z > R && c3.position.z - c3.far < -R);
});

test('bez flagi jednego świata kamera pochylona jak dotąd (dema: oko 150 000, far 400 000)', () => {
  przygotujCore(false);
  Core3D.syncCamera({ x: 6e6, y: 7e6, zoom: 0.03, tilt: TILT, zMin: -1e5, zMax: 1e5 }, W, H);
  assert.equal(Core3D.cameraOrtho.position.z, 150000);
  assert.equal(Core3D.cameraOrtho.far, 400000);
  const z = zakresKameryJedenSwiat(-42000, 40000);
  assert.equal(z.camZ, 41000); assert.equal(z.far, 84000);
});

test('ciała: promień rysowanej kuli jak obraz planet, wlot w atmosferę, linia HUD', () => {
  const src = readFileSync(new URL('../src/3d/planet3d.assets.js', import.meta.url), 'utf8');
  assert.match(src, new RegExp(`const PLANET_SIZE_MULTIPLIER = ${MNOZNIK_PROMIENIA_PLANETY};`), 'MNOZNIK_PROMIENIA_PLANETY = PLANET_SIZE_MULTIPLIER obrazu');
  const u = zbudujUklad(), kule = kuleSwiata(u), e = kule.find((k) => k.id === 'earth');
  assert.equal(e.R, 37800);
  assert.equal(wlotWCialo(kule, e.x + e.R + e.atm + 10, e.y, 0), null);
  const w = wlotWCialo(kule, e.x + e.R + 600, e.y, 0);
  assert.equal(w.id, 'earth'); blisko(w.wysokosc, 600, 1e-6); assert.ok(w.glebokosc > 0);
  assert.equal(wlotWCialo(kule, e.x, e.y, e.R + 500).id, 'earth', 'nad biegunem w atmosferze');
  assert.equal(tekstWlotu(w), 'Earth: wejście w atmosferę — lądowanie w budowie');
  assert.equal(tekstWlotu(null), '');
});

test('przesłonięcie kulą w kamerze 40° (wzór); start gracza i rząd kukieł widoczne, nie w kuli i nie za nią', () => {
  const u = zbudujUklad(), kule = kuleSwiata(u), e = kule.find((k) => k.id === 'earth'), R = e.R;
  // za Ziemią (północ sceny = −y gry) bliżej niż R / cos — zasłonięty; przed nią i nad biegunem — nie
  assert.equal(zaslonietyWKameraPochylonej(kule, e.x, e.y - (R + 3000), 0, TILT)?.id, 'earth');
  assert.equal(zaslonietyWKameraPochylonej(kule, e.x, e.y + R + 9000, 0, TILT), null);
  assert.equal(zaslonietyWKameraPochylonej(kule, e.x, e.y, R + 500, TILT), null);
  assert.equal(zaslonietyWKameraPochylonej(kule, e.x, e.y - (R / Math.cos(TILT) + 500), 0, TILT), null, 'dalej niż R / cos — widoczny');
  const s = miejsceStartu(u, 2400);
  for (let dy = -2000; dy <= 3000; dy += 250) {      // gracz (~−1400) i kukły (0 … +2600) wzdłuż osi Y fizyki = −y gry
    assert.equal(zaslonietyWKameraPochylonej(kule, s.x, s.y - dy, 0, TILT), null, `rząd przy dy ${dy}`);
    assert.equal(wlotWCialo(kule, s.x, s.y - dy, 0), null);
  }
  assert.ok(Math.hypot(s.x - e.x, s.y - e.y) > s.ringR + 2000, 'poza płytą ringu');
});
