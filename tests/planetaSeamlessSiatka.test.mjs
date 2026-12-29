// Stabilność obrazu dema planeta-seamless przy ruchu kamery: siatka gruntu ślizga się pod kamerą,
// więc kształt wolno budować tylko z oktaw, które ta siatka udźwignie, a kamera nie może jechać
// po każdym garbie. Diagnoza i liczby: docs/BRIEF-planeta-seamless.md, zadanie F.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { scenaPlanety } from '../dema/planeta-seamless/planeta.js';
import {
  GRAN, KATY, PASY, PROBEK_MIN, PROBEK_PELNA, SKALE, TAU, odstepSiatki, przygotujPole, probka, smooth, szum,
  szum3D, wagaOktawy, zasieg
} from '../dema/planeta-seamless/pole.js';

const R = 5675000, PX_RAD = 1440 / (51 * Math.PI / 180);

test('oktawa wchodzi do kształtu dopiero, gdy siatka ma na jej komórkę dość wierzchołków', () => {
  assert.ok(PROBEK_MIN >= 2 && PROBEK_PELNA > PROBEK_MIN);
  for (const odstep of [0.01, 1, 250]) {
    assert.equal(wagaOktawy(odstep * PROBEK_MIN, odstep), 0);
    assert.equal(wagaOktawy(odstep * PROBEK_PELNA, odstep), 1);
    const srodek = wagaOktawy(odstep * (PROBEK_MIN + PROBEK_PELNA) / 2, odstep);
    assert.ok(srodek > 0.4 && srodek < 0.6);
  }
  // Odstęp rośnie z odległością i nigdy nie jest zerem (pierwszy pierścień pod kamerą).
  const start = 0.12 * 300, log = Math.log1p(zasieg(R, 300) / start);
  assert.ok(odstepSiatki(0, start, log) > 0);
  assert.ok(odstepSiatki(3000, start, log) > odstepSiatki(300, start, log));
  assert.ok(odstepSiatki(3000, start, log) >= 3000 * TAU / KATY);
});

// Emulacja wierzchołków: rzeźba wzdłuż promienia od kamery, odtworzona liniowo między
// pierścieniami. Kamera jedzie pół odstępu do przodu — o ile przesuwa się punkt gruntu w kadrze?
function falowanie(wys, wagi) {
  const noise = falowanie.noise || (falowanie.noise = szum3D(21));
  const start = 0.12 * wys, log = Math.log1p(zasieg(R, wys) / start);
  const r = [0];
  for (let k = 0; k < PASY; k++) r.push(start * Math.expm1((k + 1) / PASY * log));
  const odstep = d => odstepSiatki(d, start, log);
  const relief = (X, xc) => {
    let s = 0;
    for (const l of SKALE) {
      const g = 2 * szum(noise, X / l + 11.3, 5.7 + 0.37 * X / l, 3.1) - 1, d = X - xc;
      s += wagi === 'siatka'
        ? (0.28 - Math.sqrt(g * g + (GRAN * odstep(d) / l) ** 2)) * 0.19 * l ** 0.94 * wagaOktawy(l, odstep(d))
        : (0.28 - Math.abs(g)) * 0.19 * l ** 0.94 * (1 - smooth(26 * l, 100 * l, Math.max(d, wys)));
    }
    return s;
  };
  const siatka = (X, xc) => {
    const d = X - xc;
    let k = 1;
    while (k < r.length - 1 && r[k] < d) k++;
    const t = (d - r[k - 1]) / (r[k] - r[k - 1]);
    return { h: relief(xc + r[k - 1], xc) * (1 - t) + relief(xc + r[k], xc) * t, krok: r[k] - r[k - 1] };
  };
  let suma = 0, n = 0, max = 0;
  for (const mult of [3, 10, 30, 100]) for (let i = 0; i < 60; i++) {
    const xc = 1e5 + i * 31.7, d = wys * mult * (1 + 0.2 * i / 60), X = xc + d;
    const a = siatka(X, xc);
    let zmiana = 0;
    for (let j = 1; j <= 4; j++) {
      const xn = xc + a.krok * 0.5 * j / 4;
      // Zmiana samej powierzchni idealnej (wagi zależą od odległości) jest płynna i zamierzona.
      zmiana = Math.max(zmiana, Math.abs(siatka(X, xn).h - a.h - (relief(X, xn) - relief(X, xc))));
    }
    const px = zmiana * d / (d * d + wys * wys) * PX_RAD;
    suma += px * px; n++; max = Math.max(max, px);
  }
  return { rms: Math.sqrt(suma / n), max };
}

test('ruch kamery nie zmienia kształtu gór odtwarzanego przez siatkę', () => {
  for (const wys of [2, 300, 30000]) {
    const nowe = falowanie(wys, 'siatka'), dawne = falowanie(wys, 'odleglosc');
    // Kadr 1440 px: średnio poniżej pół piksela, pojedyncze granie kilka pikseli.
    assert.ok(nowe.rms < 0.5, `kamera ${wys} m: średnie falowanie ${nowe.rms.toFixed(2)} px`);
    assert.ok(nowe.max < 4, `kamera ${wys} m: największe falowanie ${nowe.max.toFixed(2)} px`);
    // Wagi z samej odległości (stan sprzed poprawki) dawały kilka razy więcej.
    assert.ok(dawne.rms > 3 * nowe.rms, `kamera ${wys} m: ${dawne.rms.toFixed(2)} → ${nowe.rms.toFixed(2)} px`);
  }
});

const w = 32, h = 16;
const d = { width: w, height: h, data: new Uint8Array(w * h * 4),
  heightM: new Int16Array(w * h).fill(900), temp: new Uint8Array(w * h), moist: new Uint8Array(w * h) };
d.heightM[8 * w + 5] = 4900;
const p = przygotujPole(d, R, 21);

test('kamera trzyma się gruntu wygładzonego w skali swojej wysokości', () => {
  const lon = TAU * 5.3 / w, lat = Math.PI * (8.4 / h - 0.5);
  for (const wys of [2, 300, 5000]) {
    // Miara szarpania: suma zmian nachylenia toru kamery (drugie różnice wysokości). Samo
    // wznoszenie nad dużymi wzgórzami zostaje — znika podskakiwanie na garbach mniejszych niż wys.
    let ruchPelny = 0, ruchGladki = 0, a = null, b = null;
    for (let i = 0; i <= 300; i++) {
      const l = lon + i * 0.07 * wys / (R * Math.cos(lat));
      const pelna = probka(p, l, lat), z = probka(p, l, lat, {}, wys);
      // Dotychczasowe pola próbnika nie zależą od skali, a bez skali wynik jest pełną rzeźbą.
      assert.equal(z.h, pelna.h);
      assert.equal(z.teren, pelna.teren);
      assert.equal(pelna.gladka, pelna.h);
      // Kamera (gladka + wys) zostaje co najmniej 0,35 wys nad prawdziwym gruntem bez ogranicznika.
      assert.ok(z.h - z.gladka < 0.65 * wys, `kamera ${wys} m: grunt ${(z.h - z.gladka).toFixed(2)} m ponad podstawą`);
      if (b) {
        ruchPelny += Math.abs(z.h - 2 * a.h + b.h);
        ruchGladki += Math.abs(z.gladka - 2 * a.gladka + b.gladka);
      }
      b = a; a = { h: z.h, gladka: z.gladka };
    }
    assert.ok(ruchPelny > 0);
    assert.ok(ruchGladki < 0.25 * ruchPelny,
      `kamera ${wys} m: szarpanie ${ruchGladki.toFixed(2)} m przy ${ruchPelny.toFixed(2)} m po pełnej rzeźbie`);
  }
});

test('grunt przekazuje do piksela odstęp siatki, a światło liczy pochodne ekranu przed gałęziami', () => {
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const { scena, ustaw } = scenaPlanety(p);
  const grunt = scena.children.find(o => o.geometry.index && o.geometry.attributes.position.count === 1 + KATY * PASY);
  assert.ok(grunt, 'siatka gruntu ma 1 + KATY × PASY wierzchołków');
  const b = renderer.backend.createNodeBuilder(grunt, renderer);
  b.material = b.context.material = grunt.material;
  b.scene = scena;
  b.camera = new THREE.PerspectiveCamera();
  b.build();
  assert.match(b.vertexShader, /vSiatka/);
  assert.match(b.fragmentShader, /vSiatka/);
  const pochodna = b.fragmentShader.search(/dpdx\s*\(/);
  assert.ok(pochodna > 0, 'rozmiar piksela z pochodnych ekranu');
  const main = b.fragmentShader.indexOf('fn main');
  const pierwszaGalaz = b.fragmentShader.indexOf('if ', main);
  assert.ok(pochodna > main && pochodna < pierwszaGalaz, 'pochodne ekranu przed pierwszą gałęzią (pułapka 29)');
  assert.doesNotMatch(b.fragmentShader, /NaN|Infinity|undefined/);
  // Podstawa kamery z lot.js (s.baza) zastępuje pełną rzeźbę; bez niej zostaje dawne zachowanie.
  const s = probka(p, 0.3, 0.1, {}, 300);
  ustaw(0.3, 0.1, 300, s, new THREE.Vector3(1, 0, 0), 0, 1, 0);
  ustaw(0.3, 0.1, 300, { ...s, baza: s.gladka }, new THREE.Vector3(1, 0, 0), 0, 1, 0);
});
