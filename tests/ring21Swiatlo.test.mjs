// Wspólne światło ringu 21: siatka latarni w planie miasta i osie działki, którymi materiał domów czyta plan (bez GPU).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SIATKA_LAMP, lampyPlanu21, siatkaLamp, swiatloLatarniCpu } from '../src/game/ringStocznia/lampyUlic21.js';
import { PLAN_TN as P, przekrojMiasta21, rozwiniecie21 } from '../src/game/ringStocznia/dzielnice21.js';
import { G, piramidaWysokosci } from '../src/game/ringStocznia/odbiciaPlanu21.js';
import { FloatType, StorageTexture, Vector3 } from 'three/webgpu';
import { Fn, textureStore, uniform, uvec2, vec3, vec4 } from 'three/tsl';
import { LightGrid } from '../src/3d/fx/lightGrid.js';
import { SWIATLO_RINGU, obejmijSwiatla, scisnijWalke, swiatloRingu, ustawOdbiciaRingu, ustawSiatkeRingu, walkaNa } from '../src/3d/ringStocznia/swiatloRingu.js';
import { MIEJSC, dachyZMarginesem, krokRozmycia } from '../src/3d/ringStocznia/cienWybuchow.js';
import { PRZED_SCIANA } from '../src/3d/ringStocznia/odbiciaRingu.js';
import { RING, kerneleWNode, miasto, mur, wysokosc } from './helpers/giRinguCpu.mjs';
import { srodowisko, tlumacz } from './helpers/wgslNaJs.mjs';
import { ramaMiasta21 } from '../src/3d/ringStocznia/daneDzielnic21.js';
import { ustawPlanOka } from '../src/3d/ringStocznia/miejscePlanu.js';
import { U21 } from './helpers/giRinguCpu.mjs';

const droga = (s0, t0, s1, t1, w, pas, flagi = 0) => [s0, t0, 0, s1, t1, 0, 0, 0, w, pas, flagi, (s0 + s1) / 2];

test('Światło ringu 21: latarnie stoją parami po obu stronach szerokiej ulicy, wąska i krótka ich nie ma', () => {
  const r = new Float32Array([...droga(1000, 500, 1060, 500, 42, 9), ...droga(3000, 500, 3060, 500, 14, 11), ...droga(5000, 500, 5020, 500, 42, 9), ...droga(7000, 500, 7060, 500, 42, 0, 1)]);
  const S = lampyPlanu21(r);
  assert.equal(S.n, 3);
  assert.deepEqual([S.lampy[0], S.lampy[4]], [1030, 1030]);
  assert.ok(Math.abs(Math.abs(S.lampy[1] - 500) - 21 * .961) < 1e-3 && Math.abs(S.lampy[1] + S.lampy[5] - 1000) < 1e-3);
  assert.equal(lampyPlanu21(r, new Uint8Array([1, 0, 0, 0])).n, 1, 'odcinek przy semaforze bez latarni');
});

test('Światło ringu 21: komórka zna każdą lampę w zasięgu, także przez szew planu', () => {
  let ziarno = 7;
  const los = () => (ziarno = (ziarno * 16807) % 2147483647) / 2147483647;
  const lampy = new Float32Array(4 * 400);
  for (let i = 0; i < 400; i++) lampy.set([(los() * 900 - 450 + P.L) % P.L, los() * 700, 10, 1], 4 * i);
  const S = siatkaLamp(lampy), { krok, nx, ny, zasieg } = SIATKA_LAMP;
  for (let q = 0; q < 3000; q++) {
    const s = (los() * 900 - 450 + P.L) % P.L, t = los() * 700, c = Math.floor(t / krok) * nx + Math.floor(s / krok);
    const lista = new Set(S.indeks.subarray(S.indeks[2 * c], S.indeks[2 * c] + S.indeks[2 * c + 1]));
    for (let i = 0; i < 400; i++) {
      let ds = lampy[4 * i] - s; ds -= P.L * Math.round(ds / P.L);
      if (Math.hypot(ds, lampy[4 * i + 1] - t) < zasieg) assert.ok(lista.has(i), `lampa ${i} poza listą komórki ${c}`);
    }
  }
  assert.equal(S.indeks.length, 2 * nx * ny + S.razem);
});

test('Światło ringu 21: fasada zwrócona do latarni jest jasna, odwrócona ciemna, poza zasięgiem zero', () => {
  const S = siatkaLamp(new Float32Array([10, 1000, 10.3, 1]));
  const przod = swiatloLatarniCpu(S, 22, 1000, 5, -1, 0, 0);
  assert.ok(przod > .2, 'przód ' + przod);
  assert.equal(swiatloLatarniCpu(S, 22, 1000, 5, 1, 0, 0), 0);
  assert.ok(Math.abs(swiatloLatarniCpu(S, P.L - 2, 1000, 5, 1, 0, 0) - przod) < 1e-6, 'przez szew planu');
  assert.equal(swiatloLatarniCpu(S, 70, 1000, 5, -1, 0, 0), 0);
});

test('Światło ringu 21: ramka świateł obejmuje zasięg każdego, bez świateł jest pusta', () => {
  const lights = new Float32Array(48), a = new Vector3(), b = new Vector3();
  lights.set([100, -50, 20, 30], 0); lights.set([-400, 10, 900, 100], 16);
  obejmijSwiatla({ lights, count: 2 }, a, b);
  assert.deepEqual([...a.toArray(), ...b.toArray()], [-500, -90, -10, 130, 110, 1000]);
  obejmijSwiatla({ lights, count: 0 }, a, b);
  assert.ok(a.x > b.x && a.y > b.y && a.z > b.z);
});

test('Światło ringu 21: materiał domów czyta plan w osiach działki', () => {
  const r = 6025000, o = { r, kat: .3, obwod: 2 * Math.PI * r, krok: 1892 }, rama = ramaMiasta21(o, rozwiniecie21(o));
  const p = (s, t, kat = 0) => ({ ...rama.punkt(s, t, 0, {}, kat) }), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const od = (a, b) => [(a.x - b.x) / 10, (a.y - b.y) / 10, (a.z - b.z) / 10];
  for (const [s, t] of [[5000, 3000], [21000, 7000], [30000, 16000]]) for (const kat of [0, .5, 2.1, 4]) {
    const O = p(s, t), es = od(p(s + 10, t), O), et = od(p(s, t + 10), O), a = p(s, t, kat), c = Math.cos(kat), d = Math.sin(kat);
    const X = [a.ax, a.ay, a.az], Y = [a.ny * a.az - a.nz * a.ay, a.nz * a.ax - a.nx * a.az, a.nx * a.ay - a.ny * a.ax];
    for (const [w, e] of [[dot(X, es), c], [dot(X, et), d], [dot(Y, es), d], [dot(Y, et), -c]]) assert.ok(Math.abs(w - e) < .03, `kąt ${kat}: ${w} ≠ ${e}`);
  }
  const zrodlo = readFileSync(new URL('../src/3d/ringStocznia/materialMetropolii.js', import.meta.url), 'utf8');
  assert.match(zrodlo, /proj=vec2\(dot\(P\.xy,plan\.zw\),dot\(P\.xy,vec2\(plan\.w,plan\.z\.negate\(\)\)\)\)/);
});

test('Światło ringu 21: krzywa wybuchów zostawia słabe światło, ogranicza silne, a barwy nie rozbiela', async () => {
  const K = await kerneleWNode(mur(0, 0)), E = uniform(new Vector3()), cel = new StorageTexture(4, 1);
  cel.name = 'krzywa walki'; cel.type = FloatType;
  const kernel = Fn(() => { textureStore(cel, uvec2(0, 0), vec4(scisnijWalke(E.toVar()), 1)); })().compute(1);
  const licz = (moc, b) => { E.value.set(...b).multiplyScalar(moc * .38); return K.odczytaj(kernel, cel.name, () => null)[0].slice(0, 3); };
  assert.deepEqual(licz(0, [1, 1, 1]), [0, 0, 0]);
  for (const b of [[1, .72, .45], [.55, .85, 1], [1, .5, .2]]) {   // rakieta, Yamato, działo okrętu
    const k = b.indexOf(1), szczyt = [.3, 1, 6, 26, 120, 840].map((m) => licz(m, b)[k]);
    assert.ok(Math.abs(szczyt[0] / (.3 * .38) - 1) < .1, 'skraj plamy: ' + szczyt[0]);
    for (let i = 1; i < szczyt.length; i++) assert.ok(szczyt[i] > 1.2 * szczyt[i - 1], 'jaśniejsze źródło daje jaśniejsze ognisko');
    assert.ok(szczyt[2] > .8 && szczyt[3] < 3 && szczyt[4] < 7, `rakieta ${szczyt[2]}, Gungnir ${szczyt[3]}, bomba ${szczyt[4]}`);
    for (const m of [1, 26, 120]) { const w = licz(m, b); for (let i = 0; i < 3; i++) assert.ok(w[i] / w[k] <= b[i] + 1e-6 && w[i] / w[k] > .25 * b[i], `barwa ${b} → ${w}`); }
  }
});

test('Światło ringu 21: błysk rozświetla białą farbę najwyżej do sufitu, a ciemnych powierzchni i dawnego światła nie zmienia', async () => {
  const K = await kerneleWNode(mur(0, 0)), [B, E, R] = [0, 1, 2].map(() => uniform(new Vector3())), gi = uniform(1), cel = new StorageTexture(4, 1);
  cel.name = 'sufit walki'; cel.type = FloatType;
  const kernel = Fn(() => { textureStore(cel, uvec2(0, 0), vec4(B.mul(walkaNa(B.toVar(), E.toVar(), R, gi)), 1)); })().compute(1), sufit = SWIATLO_RINGU.sufit.value;
  const licz = (b, e, r = 0, g = 1) => { B.value.setScalar(b); if (Array.isArray(b)) B.value.set(...b); E.value.set(e, .9 * e, .8 * e); R.value.setScalar(r); gi.value = g; return K.odczytaj(kernel, cel.name, () => null)[0].slice(0, 3); };
  assert.ok(sufit < .9, 'poniżej progu bloomu gry');
  for (const r of [0, .2, .5, 1.4]) {
    let p = 0;
    for (const e of [.2, .6, 1, 2, 3]) { const [x, , z] = licz(.52, e, r); assert.ok(x >= p && x + r < Math.max(sufit, r + .1) + 1e-6, `${e}, reszta ${r}: ${x}`); assert.ok(Math.abs(z / x - .8) < 1e-5, 'barwa zostaje'); p = x; }
  }
  for (const e of [1, 3, 6, 9]) assert.ok(licz(.52, e)[0] > licz(.23, e)[0], `farba jaśniejsza od chodnika przy ${e}`);
  assert.ok(licz(.52, 8)[0] > 1.5, 'bomba oślepia');
  assert.ok(licz(.52, 2.4)[0] > .75, 'farba przy błysku dalej jest jasna');
  assert.ok(Math.abs(licz(.05, 2.4, .05)[0] - .12) < 1e-6, 'asfalt');
  assert.ok(Math.abs(licz(.52, 4, 0, 0)[0] - 2.08) < 1e-6, 'gi = 0');
  // Barwa z atrybutu na krawędzi trójkąta bywa ujemna: dawała pojedyncze białe piksele z poświatą.
  for (const x of licz([-.02, -.01, -.03], 3)) assert.ok(Math.abs(x) < .1, `ujemna barwa: ${x}`);
});

/** Prawdziwy kod `walka` i kernel mapy cienia w Node, na płaskim mieście z osiami sceny = osiami planu. Zwraca funkcję: punkt
 *  { s, t, h, n }, światła [[położenie w planie], moc, zasięg] i stożek nieba (widac, kierunek) → natężenie. Mapę dostają światła
 *  tak jak w grze (`wybierz`), teksele liczą się na żądanie, z uniformami z chwili rozkazu, i trafiają pod adres, który podał
 *  kernel. `miejsce: false` — wywołanie bez cienia zabudowy. */
async function walkaWNode(plan) {
  const K = await kerneleWNode(plan), { mapa } = plan, grid = new LightGrid(), zaw = (x, n) => ((x % n) + n) % n, W = K.O.wybuchy;
  const dachy = dachyZMarginesem(piramidaWysokosci(mapa)[0], G.POZIOMY - 1), poziomy = [mapa];
  for (let l = 1, w = G.MX / 2, h = G.MY / 2; l < 3; l++, w /= 2, h /= 2) {
    const z = poziomy[l - 1], m = new Uint8Array(4 * w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) { const o = 8 * (2 * y * w + x) + c; m[4 * (y * w + x) + c] = Math.round((z[o] + z[o + 4] + z[o + 8 * w] + z[o + 8 * w + 4]) / 4); }
    poziomy.push(m);
  }
  const filtr = (x, y, teksel) => {
    const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, p = teksel(i, j), q = teksel(i + 1, j), r = teksel(i, j + 1), u = teksel(i + 1, j + 1);
    return [0, 1, 2, 3].map((c) => (p[c] * (1 - a) + q[c] * a) * (1 - b) + (r[c] * (1 - a) + u[c] * a) * b);
  };
  const plan2 = (l, u, v) => {
    const X = G.MX >> l, Y = G.MY >> l, m = poziomy[l];
    return filtr(u * X - .5, Math.min(Y - 1.001, Math.max(0, v * Y - .5)), (x, y) => { const o = 4 * (y * X + zaw(x, X)); return [m[o] / 255, m[o + 1] / 255, m[o + 2] / 255, m[o + 3] / 255]; });
  };
  let wynik;
  const lustra = {
    'Terra Nova / dachy z marginesem': { load: (x, y, l) => [dachy[l].data[y * dachy[l].width + x] / 255, 0, 0, 1] },
    '': { sample: (u, v, l) => { const k = Math.floor(l), a = plan2(k, u, v), b = plan2(Math.min(2, k + 1), u, v); return a.map((x, c) => x + (b[c] - x) * (l - k)); } }
  };
  // Mapa cienia: po `renderer.compute` atrapa niczego nie policzyła, więc teksel liczy przetłumaczony kernel, gdy ktoś go czyta.
  const bok = W.atlas.image.width / 2, policzone = new Set();
  let rozkazy = [], zapisane = null;
  const program = (k) => { const q = { srodowisko: srodowisko(K.renderer, k, { get: (t) => t === W.atlas ? { store: (id, w) => { zapisane = [id, w]; } } : lustra[t.name] }) }; q.biegnij = tlumacz(q.srodowisko.kod); return q; };
  let promien = null, zapisMapy = null, czyje = null;
  const compute = K.renderer.compute.bind(K.renderer);
  K.renderer.compute = (k, ...r) => {
    if (k === W.kernele && W.kernele[1].count[0] > 0) {
      // Miasto płaskie z początkiem w oku: kernel `miejsce` wpisałby położenie światła wprost (sam ma osobny test).
      const { x, y, z, w } = W.U.swiatlo.value, nr = W.U.nr.value;
      W.srodki.array.set([x, y, z, 0], 4 * nr);
      rozkazy = [{ nr, srodek: [x, y, z, 0], polowa: w, pamiec: new Map() }, ...rozkazy].slice(0, 12);
    }
    return compute(k, ...r);
  };
  const tekselMapy = (x, y) => {
    promien ??= program(W.kernele[1]); zapisMapy ??= program(W.kernele[2]);
    const kol = x % bok, rzad = y % bok, n = rzad * bok + kol;
    for (const r of rozkazy) {   // ostatni rozkaz, który pisze pod ten adres
      let v = r.pamiec.get(n);
      if (!v) {
        if (czyje !== r) { policzone.clear(); czyje = r; }
        const co = W.U.co.value = krokRozmycia(r.polowa);
        W.U.nr.value = r.nr; W.U.swiatlo.value.w = r.polowa; W.srodki.array.set(r.srodek, 4 * r.nr);
        for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
          const m = Math.min(bok - 1, Math.max(0, rzad + j * co)) * bok + Math.min(bok - 1, Math.max(0, kol + i * co));
          if (!policzone.has(m)) { promien.biegnij(m, promien.srodowisko.O); policzone.add(m); }
        }
        zapisMapy.biegnij(n, zapisMapy.srodowisko.O); r.pamiec.set(n, v = zapisane);
        for (const q of [...rozkazy].reverse()) W.srodki.array.set(q.srodek, 4 * q.nr);
      }
      if (v[0][0] === x && v[0][1] === y) return v[1];
    }
    throw new Error(`Teksel mapy (${x}, ${y}) nie został zapisany`);
  };
  ustawSiatkeRingu(grid); ustawOdbiciaRingu(K.O);
  const S = swiatloRingu(), P = uniform(new Vector3()), N = uniform(new Vector3()), nieba = uniform(new Vector3()), v = uniform(1), gi = uniform(1);
  const kernel = (zMiejscem) => {
    const cel = new StorageTexture(4, 1); cel.name = 'walka'; cel.type = FloatType;
    const miejsce = { s: P.x, t: P.y, h: P.z, n: N, es: vec3(1, 0, 0), et: vec3(0, 1, 0), Z: vec3(0, 0, 1), o: { v, kierunek: nieba }, gi, odsun: PRZED_SCIANA };
    const k = Fn(() => { textureStore(cel, uvec2(0, 0), vec4(S.walka(N, P.sub(grid.camLocal), zMiejscem ? miejsce : null), 1)); })().compute(1);
    let f = null;
    return () => {
      K.renderer.compute(k);
      f ??= srodowisko(K.renderer, k, { get: (t) => t === cel ? { store: (id, w) => { wynik = w; } } : t === W.atlas ? { sample: (a, b) => filtr(a * 2 * bok - .5, b * 2 * bok - .5, tekselMapy) } : lustra[t.name] });
      f.licz ??= tlumacz(f.kod); f.licz(0, f.O);
      return wynik.slice(0, 3);
    };
  };
  const z = kernel(true), bez = kernel(false);
  ustawSiatkeRingu(null); ustawOdbiciaRingu(null);
  let ustawione = '';
  const licznik = W.licznik;
  const walka = (p, swiatla, { widac = 1, kierunek = [0, 0, 1], bramka = 1, miejsce = true } = {}) => {
    if (ustawione !== (ustawione = JSON.stringify(swiatla))) {
      grid.begin(0, 0);
      for (const [d, moc, zasieg = 3000] of swiatla) grid.add(...d, zasieg, moc, .8 * moc, .5 * moc);
      grid.build(-4000, -4000, 40000, 22000);
      // Miasto płaskie: środek ringu tak, żeby światło leżało nad miastem, a miejsce w planie wpisuje test zamiast karty.
      W.oko(0, 0, 0); W.zgas();
      for (let n = 0; n < 8; n++) W.krok(K.renderer, grid, 28500 - RING.r, 0, .05);
    }
    P.value.set(p.s, p.t, p.h); N.value.set(...p.n); nieba.value.set(...kierunek); v.value = widac; gi.value = bramka;
    return (miejsce ? z : bez)();
  };
  /** Sam promień: teksel w kolumnie światła [s, t, h, zgięcie], najbliżej wiersza `t` → { wysoko, grunt, pewny }. */
  let sam = null;
  const promienW = (t, [s, tL, h, f = 0], polowa) => {
    if (!sam) { K.renderer.compute(W.kernele[1]); sam = program(W.kernele[1]); }
    const rzad = Math.round((t - tL) / (2 * polowa) * bok + bok / 2 - .5), n = rzad * bok + bok / 2;
    // Pół boku mapy dobrane tak, żeby środek teksela wypadł dokładnie w t.
    W.srodki.array.set([s, tL, h, f], 0); W.U.nr.value = 0; W.U.swiatlo.value.set(0, 0, 0, Math.abs((t - tL) / ((rzad + .5) / bok - .5) / 2));
    sam.biegnij(n, sam.srodowisko.O);
    const [a, b] = sam.srodowisko.O.bufory.ring21WybuchySurowe.subarray(4 * n, 4 * n + 2);
    return { wysoko: Math.max(a, -1 - a), grunt: b, pewny: a >= 0 };
  };
  return Object.assign(walka, { licznik, W, K, grid, renderer: K.renderer, promien: promienW });
}

test('Światło ringu 21: dom zasłania wybuch, a światło bliższe niż dom, wyższe niż dachy i dawna bramka przechodzą', async () => {
  const wiersz = 1000, T0 = wiersz * G.KROK, walka = await walkaWNode(mur(wiersz, 75));   // mur 50 m, ulica po stronie −t
  const grunt = { s: 5000, t: T0 - 60, h: 0, n: [0, 0, 1] }, udzial = (p, L, o) => walka(p, L, o)[0] / walka(p, L, { miejsce: false })[0];
  const { odbita } = SWIATLO_RINGU, blisko = (x, y, co, blad = .02) => assert.ok(Math.abs(x - y) < blad, `${co}: ${x.toFixed(3)} zamiast ${y}`);
  blisko(udzial(grunt, [[[5000, T0 + 400, 100], 10]]), odbita.value, 'wybuch za domem zostawia samo światło odbite');
  blisko(udzial(grunt, [[[5000, T0 - 25, 20], 10]]), 1, 'wybuch w tej samej ulicy');
  blisko(udzial(grunt, [[[5000, T0 + 200, 400], 10]]), 1, 'wybuch nad dachami');
  blisko(udzial({ s: 5000, t: T0 - .1, h: 20, n: [0, -1, 0] }, [[[5300, T0 - 300, 60], 10]]), 1, 'oświetlona ściana nie zasłania sama siebie');
  blisko(udzial({ s: 5000, t: T0 + 90, h: 50, n: [0, 0, 1] }, [[[5200, T0 + 500, 120], 10]]), 1, 'dach nie zasłania sam siebie');
  // Słabe światło (zasięg poniżej 300 m) nie ma mapy: poza stożkiem widocznego nieba gaśnie, w stożku i z bliska zostaje.
  const nad = { widac: .5, kierunek: [0, -.35, .94] }, niskie = [[[5000 - 220, T0 - 60, 25], 10, 290]];
  blisko(udzial(grunt, niskie, nad), odbita.value, 'pod granicą nieba');
  blisko(udzial(grunt, [[[5000 - 40, T0 - 90, 200], 10, 290]], nad), 1, 'nad granicą nieba');
  blisko(udzial(grunt, [[[5000 - 30, T0 - 60, 8], 10, 290]], nad), 1, 'poza stożkiem, ale w tej samej ulicy');
  for (const L of [[[[5000, T0 + 400, 100], 10]], niskie]) assert.deepEqual(walka(grunt, L, { bramka: 0, ...nad }), walka(grunt, L, { miejsce: false }), 'gi = 0 daje dawne światło');
  // Każde światło czyta własną mapę: za murem i w ulicy naraz, w obu kolejnościach.
  const za = [[5000, T0 + 300, 100], 10], wUlicy = [[6500, T0 - 200, 60], 10], obok = { s: 6400, t: T0 - 220, h: 0, n: [0, 0, 1] };
  for (const L of [[za, wUlicy], [wUlicy, za]]) {
    const w = walka(obok, L)[0], sam = walka(obok, [wUlicy])[0], oba = walka(obok, L, { miejsce: false })[0];
    assert.ok(w > .97 * sam && w < oba, `${w} przy ${sam} i ${oba}`);
    blisko(udzial(grunt, L), (walka(grunt, [wUlicy], { miejsce: false })[0] + odbita.value * walka(grunt, [za], { miejsce: false })[0]) / (walka(grunt, [wUlicy], { miejsce: false })[0] + walka(grunt, [za], { miejsce: false })[0]), 'dwa światła, jedno za murem', .06);
  }
  // Promień tuż nad szeregiem coraz wyższych domów idzie krok po kroku. Gdy nie dojdzie do światła, decyduje stożek nieba.
  const S0 = 500 * G.KROK, schody = await walkaWNode(rzedy(...Array.from({ length: 60 }, (_, i) => [S0 + 45 + 27 * i, S0 + 54 + 27 * i, Math.max(0, .1 * (45 + 27 * i) - 1.5)])));
  const p = { ...grunt, t: S0 }, ukosem = { widac: .05, kierunek: [0, 0, 1] };
  assert.ok(schody.promien(S0, [5000, S0 + 500, 50], 744).pewny, '500 m: promień dochodzi');
  assert.ok(!schody.promien(S0, [5000, S0 + 1500, 150], 1860).pewny, '1500 m: brakuje kroków');
  const czesc = (d, o) => schody(p, [[[5000, S0 + d, .1 * d], 10]], o)[0] / schody(p, [[[5000, S0 + d, .1 * d], 10]], { miejsce: false })[0];
  blisko(czesc(500, ukosem), 1, 'wolna droga z mapy');
  blisko(czesc(1500, ukosem), odbita.value, 'droga niepewna: światło poza stożkiem gaśnie');
  // Skraj zasięgu: cień wchodzi płynnie, bez jaśniejszej obwódki wokół zacienionej plamy.
  let poprz = null;
  for (let d = 1500; d < 3000; d += 25) {
    const w = walka({ ...grunt, s: 5000 + d }, [[[5000, T0 + 60, 30], 1.2]], { widac: .5 })[0];
    if (poprz !== null) assert.ok(w <= poprz + 1e-3, `${d} m: ${poprz} → ${w}`);
    poprz = w;
  }
});

test('Światło ringu 21: boczny brzeg cienia jest ostry przy ścianie, mięknie z odległością, a przy fundamencie nie ma prześwitu', async () => {
  const m = mur(0, 0), T0 = 9000, X0 = 5004, { odbita } = SWIATLO_RINGU;   // dom 90 × 90 m, wysoki na 60 m
  m.mapa.fill(0);
  for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) m.mapa[4 * ((T0 / G.KROK + y) * G.MX + X0 / G.KROK + x) + 3] = 90;
  const walka = await walkaWNode(m), L = [[[X0 + 45, T0 + 400, 110], 10, 2000]], szerokosc = [];
  for (const d of [3, 20, 120, 260]) {
    const w = [];
    for (let s = X0 + 45; s < X0 + 200; s += 2) { const p = { s, t: T0 - d, h: 0, n: [0, 0, 1] }; w.push((walka(p, L)[0] / walka(p, L, { miejsce: false })[0] - odbita.value) / (1 - odbita.value)); }
    assert.ok(w[0] < .01, `${d} m za domem: ${w[0]}`);
    for (let i = 1; i < w.length; i++) assert.ok(w[i] >= w[i - 1] - 1e-3, `${d} m: brzeg bez plam`);
    const gdzie = (v) => 2 * w.findIndex((x) => x > v), brzeg = 45 * (400 + d) / 310;   // cień dalszych rogów domu idzie szerzej od bliższych
    assert.ok(Math.abs(gdzie(.5) - 45) < 12 + brzeg - 45, `${d} m: brzeg ${gdzie(.5)} m od osi`);
    szerokosc.push(gdzie(.9) - gdzie(.1));
  }
  assert.ok(szerokosc[0] <= 10 && szerokosc[1] <= 10 && szerokosc[3] > 1.4 * szerokosc[0], `przejście: ${szerokosc} m`);
});

test('Światło ringu 21: błysk tuż przy oku przygasa cały, z dala i przy dawnym świetle się nie zmienia', async () => {
  const walka = await walkaWNode(mur(0, 0)), { grid } = walka, L = [[[5000, 6000, 60], 18, 1100]], oko = (x, y, z) => { grid.camLocal.value.set(x, y, z); };
  const ulica = (d) => walka({ s: 5000 + d, t: 6000, h: 0, n: [0, 0, 1] }, L)[0], D = [0, 60, 120, 200, 320];
  oko(5000, 5000, 700); const zDala = D.map(ulica);
  oko(5030, 5950, 6); const zBliska = D.map(ulica);
  assert.ok(zBliska[0] < .5 * zDala[0], `${zBliska[0]} zamiast ${zDala[0]}`);
  assert.ok(zBliska[0] < 2.6 && zBliska[0] > 1, `ognisko ${zBliska[0]}`);
  for (let i = 1; i < D.length; i++) assert.ok(zBliska[i] < zBliska[i - 1], `spadek od ogniska: ${zBliska}`);
  assert.ok(zBliska[3] < .6 * zBliska[0], `wyraźny spadek na 200 m: ${zBliska}`);
  walka.K.O.gi.value = 0;
  assert.deepEqual(D.map(ulica).map((v) => +v.toFixed(5)), zDala.map((v) => +v.toFixed(5)), 'gi = 0');
  walka.K.O.gi.value = 1; oko(0, 0, 0);
});

test('Światło ringu 21: kernel wpisuje światłu jego miejsce w planie', async () => {
  const { K, W } = await walkaWNode(mur(0, 0)), rama = ramaMiasta21(RING, U21), O = { x: RING.r * Math.cos(RING.kat) - 9000, y: RING.r * Math.sin(RING.kat) - 5000, z: 900 };
  ustawPlanOka(O.x, O.y, O.z, RING, U21);
  let kernel = null;
  for (const [k, [s, t, h]] of [[0, [900, 3000, 140]], [3, [4000, 7600, 60]], [1, [2500, 10400, 90]], [2, [1200, 14000, 30]]]) {
    const p = rama.punkt(s * U21.skala, t, h, {});
    W.U.nr.value = k; W.U.swiatlo.value.set(p.x - O.x, p.y - O.y, p.z - O.z, 500); W.srodki.array.fill(-1);
    K.renderer.compute(W.kernele[0]);
    kernel ??= srodowisko(K.renderer, W.kernele[0], new Map());
    tlumacz(kernel.kod)(0, kernel.O);
    const w = [...W.srodki.array.subarray(4 * k, 4 * k + 4)], ds = w[0] - s;
    assert.ok(Math.abs(ds - P.L * Math.round(ds / P.L)) < 1 && Math.abs(w[1] - t) < 1 && Math.abs(w[2] - h) < 1 && Math.abs(w[3] - 1) < .02, `${w} zamiast ${[s, t, h, 1]}`);
    assert.equal([...W.srodki.array].filter((x) => x !== -1).length, 4, 'reszta miejsc bez zmian');
  }
});

/** Plan z domami [t0, t1, wysokość] wzdłuż całego s. */
function rzedy(...domy) {
  const m = mur(0, 0);
  m.mapa.fill(0);
  for (const [a, b, h] of domy) for (let i = Math.round(a / G.KROK) * G.MX; i < Math.round(b / G.KROK) * G.MX; i++) m.mapa[4 * i + 3] = Math.round(h * 1.5);
  return m;
}
test('Światło ringu 21: promień po planie na zawinięciu, przy brzegu kanału i nad przylegającymi domami', async () => {
  // Mur tuż za początkiem łuku. W prawdziwym przekroju promień z obu stron zagięcia idzie ponad 50 m nad jego stopą.
  const luk = await walkaWNode(rzedy([9297, 9315, 35]));
  for (const t of [8700, 8799, 8801, 8900]) assert.deepEqual(luk.promien(t, [5000, 9800, 20, 1], 1200), { wysoko: 0, grunt: 1, pewny: true }, `t = ${t}`);
  for (const t of [8700, 8801]) assert.equal(luk.promien(t, [5000, 9800, 20, 0], 1200).grunt, 0, `płaskie miasto, t = ${t}`);
  const przekroj = (t, h) => przekrojMiasta21({}, 1, t, h), nad = [];
  for (let t = 8500; t < 9290; t += 40) {   // wysokość ogniska, przy której promień muska mur: kernel wobec prawdziwego przekroju
    const A = przekroj(t, 0), B = przekroj(9800, 20), M = przekroj(9306, 35), u = (M.y - A.y) / (B.y - A.y), z = A.z + (B.z - A.z) * u - M.z;
    nad.push([luk.promien(t, [5000, 9800, 20, 1], 1500).grunt > .5, z > 0]);
  }
  assert.ok(nad.filter(([a, b]) => a === b).length >= nad.length - 1, JSON.stringify(nad));
  // Pierwsze pół teksela miasta i promenada przed nim widzą te same domy co reszta ulicy.
  const brzeg = await walkaWNode(rzedy([45, 63, 50]));
  for (const t of [-30, -2, 1, 4, 5, 20]) assert.equal(brzeg.promien(t, [5000, 120, 20], 186).grunt, 0, `t = ${t}`);
  for (const t of [-30, 2]) assert.equal(brzeg.promien(t, [5000, -90, 20], 186).grunt, 1, `światło nad kanałem, t = ${t}`);
  // Dach nie świeci przez ścianę wyższego sąsiada, sam siebie nie zasłania.
  const [przylega, osobno] = [await walkaWNode(rzedy([900, 945, 20], [945, 1008, 60])), await walkaWNode(rzedy([900, 936, 20], [963, 1026, 60]))];
  for (const w of [przylega, osobno]) {
    assert.ok(w.promien(918, [5000, 1200, 40], 744).wysoko > 40);
    assert.equal(w.promien(918, [5000, 600, 40], 744).wysoko, 0, 'światło po wolnej stronie');
  }
});

test('Światło ringu 21: cień wybuchu zgadza się z dokładnym promieniem po planie miasta', async () => {
  const plan = await miasto(), walka = await walkaWNode(plan), { MX, MY, KROK: K } = G, { odbita } = SWIATLO_RINGU;
  const kod = (x, y) => { if (y < 0 || y >= MY) return 0; const o = 4 * (y * MX + ((x % MX) + MX) % MX); return plan.mapa[o + 3] < 21 && plan.mapa[o + 1] > 89 ? 0 : plan.mapa[o + 3]; };
  const dach = (s, t) => wysokosc(kod(Math.floor(s / K), Math.floor(t / K)));
  let z = 4711, dobrze = 0, wCieniu = 0, wszystkich = 0, prob = 0;
  const los = () => (z = (z * 16807) % 2147483647) / 2147483647;
  for (const wys of [60, 140, 260, 600]) {
    let L; do { L = [6000 + los() * 20000, 5000 + los() * 3500, wys]; assert.ok(++prob < 2e5, 'plan bez wolnego miejsca'); } while (dach(L[0], L[1]) > wys / 3);
    for (let n = 0; n < 60;) {
      assert.ok(++prob < 2e5, 'plan bez domów albo bez ulic');
      const a = los() * 6.2832, r = 60 + 1200 * Math.sqrt(los()), x = Math.floor((L[0] + Math.cos(a) * r) / K), y = Math.floor((L[1] + Math.sin(a) * r) / K), k = kod(x, y);
      if (n % 2 ? k < 16 : k) continue;   // na zmianę grunt i dach
      const p = { s: (x + .5) * K, t: (y + .5) * K, h: n % 2 ? wysokosc(k) + .5 : 0, n: [0, 0, 1] }, d = [L[0] - p.s, L[1] - p.t, L[2] - p.h];
      if (d[2] < 5) continue;
      const krokow = Math.ceil(Math.hypot(d[0], d[1]) / 2.5);
      let wolny = true;
      for (let i = 1; i < krokow && wolny; i++) { const q = i / krokow; wolny = p.h + d[2] * q >= dach(p.s + d[0] * q, p.t + d[1] * q); }
      // Tam, gdzie promień nie doszedł do światła, odpowiada stożek typowego nieba (trzy czwarte wolne).
      const w = walka(p, [[L, 10]], { widac: .75 })[0] / walka(p, [[L, 10]], { miejsce: false })[0];
      assert.ok(Number.isFinite(w), `${w} w punkcie ${JSON.stringify(p)}`);
      dobrze += (w > (1 + odbita.value) / 2) === wolny; wCieniu += !wolny; wszystkich++; n++;
    }
  }
  assert.ok(wCieniu > .3 * wszystkich && wCieniu < .9 * wszystkich, `punktów w cieniu ${wCieniu} z ${wszystkich}`);
  assert.ok(dobrze >= .86 * wszystkich, `zgodność ${(100 * dobrze / wszystkich).toFixed(0)}%`);
});

/** Klatki samego przydziału map: światła [x, y, z, zasięg, moc, stożek, właściciel] → ile map policzono. */
async function przydzial() {
  const { W, grid, renderer } = await walkaWNode(mur(1000, 75)), srodek = 28500 - RING.r;
  W.oko(0, 0, 0);
  const klatka = (L, dt = 1 / 60) => {
    grid.begin(0, 0);
    for (const [x, y, z, zasieg, moc, stozek = -2, w = 0] of L) grid.add(x, y, z, zasieg, moc, moc, moc, .5, 0, 0, -1, stozek, .9, 0, 0, w);
    grid.build(-4000, -4000, 40000, 22000);
    const n = W.licznik.map; W.krok(renderer, grid, srodek, 0, dt); return W.licznik.map - n;
  };
  /** Miejsce światła o tym x: { waga, mapa } albo null. */
  const miejsce = (x) => { const k = W.stan.findIndex((s) => s.czynne && Math.abs(s.x - x) < .5); return k < 0 ? null : { nr: k, waga: W.dane[k].poz.value.w > 0 ? W.wagi.value.getComponent(k) : 0, mapa: W.stan[k].mx, gotowe: W.stan[k].gotowe }; };
  const zMapa = () => W.stan.map((s, k) => s.czynne && W.dane[k].poz.value.w > 0 ? Math.round(s.x) : 0).filter(Boolean).sort((a, b) => a - b);
  return { klatka, miejsce, zMapa, W };
}

test('Światło ringu 21: mapy cienia dostają najsilniejsze światła przy mieście, jedna na klatkę, a stojące nie liczy się drugi raz', async () => {
  const { klatka, miejsce, zMapa } = await przydzial();
  const L = [[6000, 9000, 100, 2000, 5], [9000, 9000, 100, 2000, 9], [12000, 9000, 100, 2000, 1], [15000, 9000, 100, 2000, 7], [18000, 9000, 100, 2000, 3],
    [7000, 9000, 100, 2000, 50, .8], [7500, 9000, 100, 2000, 50, -2, 40], [8000, 9000, 100, 200, 50], [60000, 9000, 100, 2000, 50]];   // stożek, lampa okrętu, słabe, poza miastem
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(() => klatka(L)), [0, 1, 1, 1, 1, 0, 0], 'pierwsza klatka tylko zapamiętuje, gdzie światła stoją');
  assert.equal(MIEJSC, 4);
  assert.deepEqual(zMapa(), [6000, 9000, 15000, 18000]);
  L[1][0] += 1; assert.equal(klatka(L), 0, 'przesunięcie o metr');
  L[1][0] += 40; assert.equal(klatka(L), 1, 'przesunięcie o 40 m');
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(() => { L[1][0] += 30; return klatka(L); }), [0, 0, 1, 0, 0, 1], 'światło w ruchu: co trzecia klatka');
  L[2][4] = 3.5; assert.equal(klatka(L), 0, 'trochę mocniejsze nie wypycha światła z mapą');
  L[2][4] = 20;
  const wagi = []; let map = 0;
  for (let n = 0; n < 7; n++) { map += klatka(L); wagi.push(miejsce(18000)?.waga ?? null); }
  assert.ok(wagi[0] < 1 && wagi[0] > .5 && wagi[1] < wagi[0] && wagi.at(-1) === null, `cień słabszego schodzi, zanim odda miejsce: ${wagi}`);
  assert.equal(map, 1); assert.deepEqual(zMapa(), [6000, 9221, 12000, 15000]);
  assert.equal(klatka(L.slice(0, 1)), 0); assert.deepEqual(zMapa(), [6000], 'zgasłe światła oddają miejsca');
  assert.equal(klatka([]), 0); assert.deepEqual(zMapa(), []);
  for (let n = 0; n < 3; n++) assert.equal(klatka([[6000, 9000, 300, 700, .5]]), 0, 'lampa pod kadłubem gracza');
});

test('Światło ringu 21: gasnący i migoczący błysk zachowuje cień, a cień spóźniony wchodzi łagodnie', async () => {
  const { klatka, miejsce, W } = await przydzial(), dt = 1 / 120;
  const zanik = (u) => 6 * (1 - u) ** 2;   // błysk rakiety
  klatka([[6000, 9000, 100, 2200, 6]], dt); klatka([[6000, 9000, 100, 2200, 6]], dt);
  assert.equal(miejsce(6000).waga, 1, 'świeży błysk dostaje cień od razu');
  const map = W.licznik.map;
  for (let u = 0; zanik(u) > .05; u += .02) { klatka([[6000, 9000, 100, 2200, zanik(u)]], dt); assert.equal(miejsce(6000)?.waga, 1, `moc ${zanik(u).toFixed(2)}`); }
  assert.equal(W.licznik.map, map, 'mapa zostaje ta sama');
  klatka([], dt);
  // Dysza rakiety drży wokół progu mocy.
  let slad = '';
  for (let n = 0; n < 180; n++) { klatka([[6000, 9000, 100, 460, .81 + .09 * Math.sin(n * .5)]], dt); slad += miejsce(6000)?.waga === 1 ? 1 : 0; }
  assert.equal([...slad].filter((x, i) => i && x !== slad[i - 1]).length, 1, slad);
  klatka([], dt);
  // Cztery naraz: mapy idą po kolei, a waga każdej rośnie płynnie.
  const salwa = [6000, 9000, 12000, 15000].map((x) => [x, 9000, 100, 2000, 5]), poprz = {};
  for (let n = 0; n < 40; n++) {
    klatka(salwa, dt);
    for (const [x] of salwa) { const w = miejsce(x)?.waga ?? 0; if (poprz[x] > 0) assert.ok(w >= poprz[x] && w - poprz[x] < .2, `${poprz[x]} → ${w}`); poprz[x] = w; }
  }
  assert.deepEqual(Object.values(poprz), [1, 1, 1, 1]);
});

test('Światło ringu 21: pocisk w locie nie zabiera map wybuchom, a mapa światła w ruchu nie zostaje w tyle', async () => {
  const { klatka, miejsce, W } = await przydzial();
  // Ciężki pocisk mija 150 m na klatkę: zostaje przy stożku nieba, słabszy błysk obok ma mapę od drugiej klatki.
  for (let n = 0; n < 30; n++) {
    klatka([[4000 + 150 * n, 9000, 100, 416, 9.7], [6000, 9500, 100, 420, 6]]);
    if (n) assert.equal(miejsce(6000)?.waga, 1, `klatka ${n}`);
    assert.equal(miejsce(4000 + 150 * n), null);
  }
  assert.equal(W.licznik.map, 1);
  klatka([]);
  // Silniejszy błysk 80 m obok nie przejmuje cudzej mapy.
  const A = [6000, 9000, 100, 3000, 5], B = [6080, 9000, 100, 3000, 10];
  klatka([A]); klatka([A]); const nr = miejsce(6000).nr;
  for (let n = 0; n < 4; n++) { klatka([B, A]); assert.equal(miejsce(6000).nr, nr); for (const x of [6000, 6080]) if (miejsce(x)?.gotowe) assert.equal(miejsce(x).mapa, x); }
  assert.ok(miejsce(6080).gotowe);
  klatka([]);
  // Światło w ruchu przy serii krótkich błysków: jego mapa odświeża się na zmianę z nowymi.
  let x = 6000, naj = 0;
  for (let n = 0; n < 60; n++) {
    x += 30;
    klatka([[x, 9000, 100, 3000, 5], ...[0, 1, 2].map((q) => [15000 + (n + 2 - q) % 3 * 900 + Math.floor((n + q) / 3) * 137 % 800, 9000, 100, 2000, 9])]);
    if (n > 3) naj = Math.max(naj, x - miejsce(x).mapa);
  }
  assert.ok(naj <= 150, `mapa ${naj} m za światłem`);
  klatka([]);
  // Trzy wolniejsze pociski mają mapy i odświeżają je co chwilę, a błysk obok i tak dostaje swoją.
  const pociski = (n) => [0, 1, 2].map((q) => [4000 + 2500 * q + 25 * n, 12000, 100, 416, 9.7]);
  for (let n = 0; n < 20; n++) klatka(pociski(n));
  for (let n = 20; n < 26; n++) klatka([...pociski(n), [6000, 9500, 100, 420, 6]]);
  assert.ok(miejsce(6000).waga > .4, JSON.stringify(miejsce(6000)));
});

test('Światło ringu 21: kwadraty, które promień przeskakuje, znają też dachy tuż za swoim brzegiem', () => {
  const X = 64, Y = 32, data = new Uint8Array(X * Y);
  let z = 5; for (let i = 0; i < 40; i++) { z = (z * 16807) % 2147483647; data[z % (X * Y)] = 1 + z % 250; }
  dachyZMarginesem({ data, width: X, height: Y }, 4).forEach((p, l) => {
    const b = 2 << l;
    for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) {
      let m = 0;
      for (let j = Math.max(0, y * b - 1); j <= Math.min(Y - 1, y * b + b); j++) for (let i = x * b - 1; i <= x * b + b; i++) m = Math.max(m, data[j * X + ((i % X) + X) % X]);
      assert.equal(p.data[y * p.width + x], m, `poziom ${l}, kwadrat ${x}, ${y}`);
    }
  });
});
