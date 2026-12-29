// Generator statków 3D — złom STYLU 5 (domyślny; `?zlom=5`, runda 5 wyglądu złomu): duże pogięte ARKUSZE z kilku
// sąsiednich zgniecionych komórek (1×2 … 2×3), sterta jak kra (najnowszy przy czole, starsze głębiej), nadmiar odlatuje
// jako te same arkusze — wolno, w bok wzdłuż czoła, gaśnie przy ranie. Fizyka (zbiór zgniecionych komórek) bez zmian.
// Style 0–4 bez zmian pilnują `statki3dZlom4.test.mjs` (odcisk stylu 3, testy stylu 4).
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';

import { MATERIALY } from '../dema/statki-3d/gen/kontrakt.js';
import { utworzMaterialy, NASTAWY_ZYWE } from '../dema/statki-3d/obraz/materialy.js';
import { wzorArkusza } from '../dema/statki-3d/obraz/okret.js';
import { utworzCialoOkretu, krokCial } from '../dema/statki-3d/fizyka/cialo.js';
import { ZlomOkretu, LOS, NASTAWY_ZLOMU, WIERSZE_ZLOMU } from '../dema/statki-3d/fizyka/zlom.js';
import * as STYK from '../dema/statki-3d/fizyka/styk.js';

function zZiarnem(s, fn) {
  const orig = Math.random;
  let a = s >>> 0;
  Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try { return fn(); } finally { Math.random = orig; }
}

function taran(v, kroki, styk, styl) {
  STYK.ustawStyk(styk);
  const a = utworzCialoOkretu({ x: 0, y: 0, kat: 0 }); const s = a.siatka;
  const b = utworzCialoOkretu({ x: 0, y: s.Y0 + s.ny * s.cs + s.X0 + s.nx * s.cs + 3, kat: -Math.PI / 2 }); b.okret.vy = v;
  const za = new ZlomOkretu({ siatka: s, styl }), zb = new ZlomOkretu({ siatka: s, bazaBryl: 512, styl });
  let sa = a.stan(), sb = b.stan(); sa.zlom = za; sb.zlom = zb;
  for (let i = 0; i < kroki; i++) { krokCial([a, b]); sa = a.stan(); sb = b.stan(); za.aktualizuj(sa); zb.aktualizuj(sb); }
  STYK.ustawStyk('gra');
  return { a, b, sa, sb, za, zb, s };
}

const N5 = { plytaWstaje5: NASTAWY_ZYWE.plytaWstaje5, arkuszWznos: NASTAWY_ZYWE.arkuszWznos };
const stoi = (z, k) => z.lider[k] === k && z.los[k] === LOS.ZLOM && z.podpora[k] >= 0 && z.tStart[k] < 1e8;

for (const styk of ['taran', 'gra']) {
  test(`styl 5, taran 800 (styk ${styk}): te same zgniecione komórki co styl 4; arkusze 1–6 komórek w obrysie ≤ 2 × 3, średnio ≥ 2,5 komórki; parametry arkusza`, () => {
    const r4 = zZiarnem(23, () => taran(800, 160, styk, 4));
    const r5 = zZiarnem(23, () => taran(800, 160, styk, 5));
    const cs = r5.s.cs, D = Math.PI / 180;
    let ark = 0, kom = 0;
    for (const [z4, z5] of [[r4.za, r5.za], [r4.zb, r5.zb]]) {
      const zg = (z) => { const w = []; for (let k = 0; k < z.N; k++) if (z.los[k] === LOS.ZLOM || z.los[k] === LOS.BRYLA_ZE_ZLOMU || z.zNadmiaru[k]) w.push(k); return w; };
      assert.deepEqual(zg(z5), zg(z4), 'fizyka bez zmian — zbiór zgniecionych komórek ten sam');
      for (let L = 0; L < z5.N; L++) {
        if (!stoi(z5, L)) continue;
        ark++;
        const P = z5.prost.subarray(L * 4, L * 4 + 4);
        const nU = Math.round((P[1] - P[0]) / cs), nW = Math.round((P[3] - P[2]) / cs);
        assert.ok(Math.min(nU, nW) <= 2 && Math.max(nU, nW) <= 3, `obrys ${nU} × ${nW}`);
        const dx = z5.kierX[L], dy = z5.kierY[L];
        assert.ok(Math.abs(dx) + Math.abs(dy) === 1, 'oś arkusza wzdłuż siatki');
        let n = 0;
        for (let k = 0; k < z5.N; k++) {
          if (z5.lider[k] !== L || z5.los[k] !== LOS.ZLOM) continue;
          n++;
          const ox = z5._sx(k) - z5._sx(L), oy = z5._sy(k) - z5._sy(L), u = ox * dx + oy * dy, w = -ox * dy + oy * dx;
          assert.ok(u > P[0] && u < P[1] && w > P[2] && w < P[3], 'członek w obrysie lidera');
          assert.equal(z5.podpora[k], z5.podpora[L], 'jedna podpora arkusza');
          assert.equal(z5.zNadmiaru[k], z5.zNadmiaru[L], 'cały arkusz w stercie albo cały w nadmiarze');
        }
        assert.ok(n >= 1 && n <= 6 && n <= nU * nW, `komórek ${n}`);
        kom += n;
        // parametry (wiersze 5–7): pochylenie 25–70° (przewrócony 125–150°), załamanie ≤ 60°, grubość 0,12–0,2 boku
        const Q = z5.plyta.subarray(L * 12, L * 12 + 12);
        const flip = Q[0] > Math.PI / 2;
        for (let i = 0; i < 3; i++) assert.ok(flip ? Q[i] > 100 * D && Q[i] <= 150 * D + 1e-6 : Q[i] > 0 && Q[i] <= 70 * D + 1e-6, `pochylenie ${(Q[i] / D).toFixed(1)}°`);
        assert.ok(Math.abs(Q[5]) <= 60 * D + 1e-6 && Math.abs(Q[7]) <= 45 * D + 1e-6, 'załamania');
        assert.ok(Q[6] >= 0.35 && Q[6] <= 0.6 && Q[8] > Q[6] && Q[8] <= 1, 'miejsca załamań');
        assert.ok(Q[10] >= 0.12 && Q[10] <= 0.2 && (Q[11] === 1 || Q[11] === -1), 'grubość i strona');
        // wiersze 5–11 w buforze złomu
        const tz = new Float32Array(z5.N * WIERSZE_ZLOMU * 4); z5.zapiszZlom(tz, 0);
        const o = L * WIERSZE_ZLOMU * 4;
        for (let j = 0; j < 12; j++) assert.ok(Math.abs(tz[o + 20 + j] - Q[j]) < 1e-5, 'wiersze 5–7');
        for (let j = 0; j < 4; j++) assert.ok(Math.abs(tz[o + 32 + j] - P[j]) < 1e-4, 'wiersz 8 — obrys');
        assert.equal(tz[o + 36], L, 'wiersz 9 — lider');
        break;
      }
      // średnia z całej sterty obu okrętów (po kolei: każdy lider jeszcze raz, bez parametrów)
    }
    // pełny przegląd rozmiarów
    ark = 0; kom = 0;
    for (const z5 of [r5.za, r5.zb]) for (let L = 0; L < z5.N; L++) {
      if (!stoi(z5, L)) continue;
      ark++;
      for (let k = 0; k < z5.N; k++) if (z5.lider[k] === L && z5.los[k] === LOS.ZLOM) kom++;
    }
    assert.ok(ark >= 8, `arkuszy ${ark}`);
    assert.ok(kom / ark >= 2.5, `średnio ${(kom / ark).toFixed(2)} komórki na arkusz`);
    // lista instancji: jeden wpis na stojący arkusz (lider), nie na komórkę
    for (const z5 of [r5.za, r5.zb]) {
      const Lst = new Float32Array(z5.N), n = z5.listaPlyt(Lst, LOS.ZLOM);
      let ile = 0; for (let L = 0; L < z5.N; L++) if (stoi(z5, L)) ile++;
      assert.equal(n, ile);
      for (let i = 0; i < n; i++) assert.ok(stoi(z5, Lst[i]));
    }
    for (const r of [r4, r5]) { r.a.zwolnij(); r.b.zwolnij(); }
  });
}

test('styl 5: punkt arkusza (wzór shadera) — przy a = 0 płaski na miejscu komórek, potem pochylony nad pokładem najwyżej ~bok; ciągły w czasie (240 Hz)', () => {
  const r = zZiarnem(23, () => taran(800, 160, 'taran', 5));
  const cs = r.s.cs, p = [0, 0, 0], q = [0, 0, 0];
  let spr = 0, maks = 0;
  for (const z of [r.za, r.zb]) for (let L = 0; L < z.N; L++) {
    if (!stoi(z, L) || z.nadm5[L]) continue;
    // bez przejścia warstwy (Δ = 0): sama geometria arkusza
    const kop = [z.dX[L], z.dY[L], z.vX[L], z.vY[L]];
    z.dX[L] = 0; z.dY[L] = 0; z.vX[L] = 0; z.vY[L] = 0;
    const t0 = z.tStart[L], P = z.prost, dx = z.kierX[L], dy = z.kierY[L];
    const m = z.miejsceWarstwy2(L, 0, 0, t0, [0, 0, 0, 0]);
    for (const sF of [0, 0.5, 1]) for (const wF of [-0.5, 0, 0.5]) {
      z.punktArkusza5(L, t0, 0, 0, 0, N5, p, sF, wF);
      assert.ok(Math.abs(p[2] - z.zP[L]) < 1e-3, 'a = 0: płasko na wysokości pokładu');
      const u = (p[0] - m[0]) * dx + (p[1] - m[1]) * dy, w = -(p[0] - m[0]) * dy + (p[1] - m[1]) * dx;
      assert.ok(u > P[L * 4] - 1e-3 && u < P[L * 4 + 1] + 1e-3 && w > P[L * 4 + 2] - 1e-3 && w < P[L * 4 + 3] + 1e-3, 'a = 0: w obrysie komórek');
    }
    let zMax = -Infinity;
    for (const sF of [0, 0.25, 0.5, 0.75, 1]) { z.punktArkusza5(L, t0 + 3, 0, 0, 0, N5, p, sF, 0); zMax = Math.max(zMax, p[2] - z.zP[L]); }
    // ~bok: ograniczenie kątów liczy oś arkusza (`wys5`), do tego wznos środka sterty, przechył i skręcenie szerokości
    assert.ok(zMax <= (NASTAWY_ZLOMU.wys5 + 0.25) * cs, `najwyżej ${(zMax / cs).toFixed(2)} boku nad pokładem`);
    // ciągłość przez wstawanie i przejście: klatki 240 Hz
    z.punktArkusza5(L, t0 - 0.01, 0, 0, 0, N5, q, 1, 0.5);
    for (let i = 1; i < 240; i++) {
      z.punktArkusza5(L, t0 - 0.01 + i / 240, 0, 0, 0, N5, p, 1, 0.5);
      maks = Math.max(maks, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
      q[0] = p[0]; q[1] = p[1]; q[2] = p[2];
    }
    [z.dX[L], z.dY[L], z.vX[L], z.vY[L]] = kop;
    spr++;
  }
  assert.ok(spr >= 8);
  assert.ok(maks < 0.15 * cs, `największy krok między klatkami ${maks.toFixed(3)} j.`);
  r.a.zwolnij(); r.b.zwolnij();
});

test('styl 5: arkusz w formowaniu (przed wstaniem) ma już σ = ±1 i grubość — pokład leży płasko na miejscu komórek, nie zwija się do punktu', () => {
  const r = zZiarnem(23, () => {
    STYK.ustawStyk('taran');
    const a = utworzCialoOkretu({ x: 0, y: 0, kat: 0 }); const s = a.siatka;
    const b = utworzCialoOkretu({ x: 0, y: s.Y0 + s.ny * s.cs + s.X0 + s.nx * s.cs + 3, kat: -Math.PI / 2 }); b.okret.vy = 800;
    const za = new ZlomOkretu({ siatka: s, styl: 5 }), zb = new ZlomOkretu({ siatka: s, bazaBryl: 512, styl: 5 });
    let sa = a.stan(), sb = b.stan(); sa.zlom = za; sb.zlom = zb;
    const cs = s.cs, p0 = [0, 0, 0], p1 = [0, 0, 0];
    let spr = 0;
    for (let i = 0; i < 120; i++) {
      krokCial([a, b]); sa = a.stan(); sb = b.stan(); za.aktualizuj(sa); zb.aktualizuj(sb);
      for (const z of [za, zb]) for (let L = 0; L < z.N; L++) {
        if (z.lider[L] !== L || z.los[L] !== LOS.ZLOM || z.podpora[L] < 0 || z.tStart[L] < 1e8) continue;
        const Q = z.plyta.subarray(L * 12, L * 12 + 12);
        assert.ok(Q[11] === 1 || Q[11] === -1, `σ formującego się arkusza ${Q[11]}`);
        assert.ok(Q[10] >= 0.12 && Q[10] <= 0.2, 'grubość od początku');
        // a = 0: bliższa i dalsza krawędź arkusza (s = 0 i s = L) leżą o długość obrysu od siebie, płasko
        z.punktArkusza5(L, z.tR[L], 0, 0, 0, N5, p0, 0, 0);
        z.punktArkusza5(L, z.tR[L], 0, 0, 0, N5, p1, 1, 0);
        const dl = Math.sqrt((p1[0] - p0[0]) ** 2 + (p1[1] - p0[1]) ** 2), L0 = z.prost[L * 4 + 1] - z.prost[L * 4];
        assert.ok(Math.abs(dl - L0) < 1e-3 && Math.abs(p1[2] - p0[2]) < 1e-3, `rozpiętość ${dl.toFixed(3)} wobec ${L0} (bok ${cs})`);
        spr++;
      }
    }
    STYK.ustawStyk('gra');
    return { a, b, spr };
  });
  assert.ok(r.spr >= 20, `sprawdzeń arkuszy w formowaniu ${r.spr}`);
  r.a.zwolnij(); r.b.zwolnij();
});

test('styl 5, nadmiar: arkusz (nie kafelek) odlatuje 20–60 j/s w bok wzdłuż czoła i trochę w głąb ofiary, gaśnie — po 30 s 60–270 j od miejsca startu; ruch ciągły', () => {
  const r = zZiarnem(23, () => taran(800, 160, 'taran', 5));
  const nZ = NASTAWY_ZLOMU, p0 = [0, 0, 0], p = [0, 0, 0], q = [0, 0, 0];
  let ile = 0;
  for (const z of [r.za, r.zb]) for (let L = 0; L < z.N; L++) {
    if (!stoi(z, L) || !z.nadm5[L]) continue;
    ile++;
    const O = z.lot.subarray(L * 8, L * 8 + 8), dx = z.kierX[L], dy = z.kierY[L], ex = -dy, ey = dx;
    const vb = Math.abs(O[0] * ex + O[1] * ey), vg = O[0] * dx + O[1] * dy;
    assert.ok(vb >= nZ.vBok5 - 1e-3 && vb <= nZ.vBok5Max + 1e-3, `w bok ${vb.toFixed(1)} j/s`);
    assert.ok(vg >= 0 && vg <= vb * (nZ.wGlab5 * 1.5 + 0.8) + 1e-3, 'w głąb ofiary (do +0,8 — koniec lotu nad żywym kadłubem), nie przez taranującego');
    // koniec lotu nad żywym kadłubem ciała podpory (albo najwolniej i najgłębiej, gdy nigdzie się nie da)
    {
      const st = z === r.za ? r.sa : r.sb, s0 = z.podpora[L], G = 1 / nZ.lot5 - 0.25;
      const ix = Math.floor((z._sx(s0) + O[0] * G - z.X0) / z.cs), iy = Math.floor((z._sy(s0) + O[1] * G - z.Y0) / z.cs);
      const nad = ix >= 0 && iy >= 0 && ix < z.nx && iy < z.ny && st.cialo[ix + iy * z.nx] === st.cialo[s0];
      assert.ok(nad || Math.abs(vb - nZ.vBok5) < 1e-3, 'koniec lotu nad żywym kadłubem ofiary');
    }
    assert.ok(Math.abs(O[2]) <= vb * nZ.wznos5 * 1.4 + 1e-3, 'lekko w górę albo w dół');
    assert.equal(O[3], nZ.lot5, 'gaśnie');
    assert.ok(Math.hypot(O[4], O[5], O[6]) <= nZ.obrot5 + 1e-6, 'wolny obrót');
    for (let k = 0; k < z.N; k++) if (z.lider[k] === L && z.los[k] === LOS.ZLOM) assert.equal(z.zNadmiaru[k], 1);
    const t0 = O[7];
    z.punktArkusza5(L, t0, 0, 0, 0, N5, p0, 0.5, 0);
    z.punktArkusza5(L, t0 + 30, 0, 0, 0, N5, p, 0.5, 0);
    const d30 = Math.hypot(p[0] - p0[0], p[1] - p0[1]);
    assert.ok(d30 >= 60 && d30 <= 270, `po 30 s ${d30.toFixed(0)} j.`);
    z.punktArkusza5(L, t0 + 60, 0, 0, 0, N5, q, 0.5, 0);
    assert.ok(Math.hypot(q[0] - p[0], q[1] - p[1]) < 3, 'po 30 s prawie stoi');
    let maks = 0;
    z.punktArkusza5(L, t0, 0, 0, 0, N5, q, 1, 0.5);
    for (let i = 1; i < 240 * 3; i++) {
      z.punktArkusza5(L, t0 + i / 240, 0, 0, 0, N5, p, 1, 0.5);
      maks = Math.max(maks, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
      q[0] = p[0]; q[1] = p[1]; q[2] = p[2];
    }
    assert.ok(maks < (nZ.vBok5Max * 1.3) / 240 + 0.15 * z.cs, `skok ${maks.toFixed(3)}`);
  }
  assert.ok(ile > 0, 'nadmiar w taranie 800');
  r.a.zwolnij(); r.b.zwolnij();
});

test('WGSL stylu 5: siatka arkuszy — instancje z listy s3dPlyty, wiersze 5–11 bufora złomu; wzorzec arkusza zamknięty poza szwami załamań; styl 5 domyślny', () => {
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const materialy = utworzMaterialy(MATERIALY);
  const m = materialy.arkusze.material;
  const wz = wzorArkusza();
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', wz.position); g.setAttribute('normal', wz.normal); g.setAttribute('aPlyta', wz.aPlyta); g.setIndex(wz.index);
  g.instanceCount = 1;
  const siatka = new THREE.Mesh(g, m); siatka.userData.s3d = materialy.dla('pancerz').wartosci;
  const b = renderer.backend.createNodeBuilder(siatka, renderer);
  b.material = m; b.scene = new THREE.Scene(); b.camera = new THREE.OrthographicCamera();
  b.lightsNode = renderer.lighting.getNode(b.scene, b.camera);
  b.context.material = m;
  b.build();
  const v = b.vertexShader, f = b.fragmentShader;
  assert.ok(/instance_index|instanceIndex/.test(v), 'instancje');
  assert.ok(/s3dPlyty/.test(v), 'lista liderów arkuszy');
  assert.ok(/12\.0\s*\)\s*\+\s*(8|9|10|11)\.0/.test(v), 'wiersze 8–11 (obrys, lider, odlot)');
  assert.ok(/4\.5/.test(v), 'gałąź stylu 5');
  assert.ok(!/NaN|undefined|Infinity/.test(v + f));
  assert.equal(m.name, 'statki3d/arkusz');
  // wzorzec: każda krawędź dzielona przez dwa trójkąty, poza szwami między odcinkami (tam wierzchołki dwóch odcinków
  // leżą w tym samym miejscu po złożeniu ramy)
  const P = wz.position.array, I = wz.index.array, A = wz.aPlyta.array;
  const klucz = (i) => `${A[i * 4 + 3]}:${P[i * 3]},${P[i * 3 + 1]},${P[i * 3 + 2]}`;
  const kr = new Map();
  for (let t = 0; t < I.length; t += 3) for (let j = 0; j < 3; j++) {
    const a = klucz(I[t + j]), c = klucz(I[t + (j + 1) % 3]);
    const k = a < c ? `${a}|${c}` : `${c}|${a}`;
    kr.set(k, (kr.get(k) || 0) + 1);
  }
  const szew = (k) => k.split('|').every((x) => { const [sg, r] = x.split(':'); const a = +r.split(',')[0]; return (sg === '0' && a === 1) || sg === '1' || (sg === '2' && a === 0); });
  const otwarte = [...kr.entries()].filter(([k, n]) => n !== 2 && !szew(k));
  assert.equal(otwarte.length, 0, 'bez otwartych krawędzi poza szwami');
  const role = new Set(); for (let i = 0; i < A.length; i += 4) role.add(A[i]);
  assert.deepEqual([...role].sort(), [0, 1, 2]);
  assert.ok(wz.trojkaty <= 400, 'tania siatka instancji');
  // strona dema: ?zlom=5 — styl 5 (od rundy 6 domyślny jest styl 6 — złom w pełnym 3D, `statki3dZlom6.test.mjs`)
  const src = readFileSync(new URL('../dema/statki-3d.js', import.meta.url), 'utf8');
  assert.match(src, /params\.get\('zlom'\) === '4' \? 4 : params\.get\('zlom'\) === '5' \? 5 : 6;/);
});
