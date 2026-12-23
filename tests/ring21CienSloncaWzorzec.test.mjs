// Cienie Słońca na ringu 21: prawdziwy WGSL kerneli i odczytu (`src/3d/slonce/mapaSlonca.js`) uruchomiony w Node na wycinku miasta
// wobec niezależnego wzorca, czyli promieni do tarczy Słońca po tych samych trójkątach. Oba rozmiary Słońca: 0,18° i 6,7°.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import { Fn, float, instanceIndex, storage, uint, uniform, vec2, vertexIndex } from 'three/tsl';
import { ustawElewacjeSwiatla } from '../src/data/kierunekSwiatlaSlonca.js';
import { zgiecie21 } from '../src/game/ringStocznia/dzielnice21.js';
import { OKNA, ramaSlonca } from '../src/game/slonce/oknaMapy.js';
import { MAPA_SLONCA, gruntPlaski, mapaSlonca } from '../src/3d/slonce/mapaSlonca.js';
import { cienSlonca21 } from '../src/3d/ringStocznia/cienSlonca21.js';
import { ramaMiasta21 } from '../src/3d/ringStocznia/daneDzielnic21.js';
import { daneMiasta, kernelJs, mapaNaProcesorze, promienie, rendererAtrapy, ring, trojkaty } from './helpers/cienSlonca21.mjs';

const { PAS, POZIOMY, MARGINES } = OKNA, WIERSZY = PAS + 2 * MARGINES;
const R = ring(), dane = await daneMiasta(), rama = ramaMiasta21(R.orbita, R.u), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Punkt planu (łuk, w poprzek, wysokość) względem środka ringu i osie: wzdłuż ringu X, w górę Z. */
const miejsce = (s, t, h) => { const p = rama.punkt(s, t, h, {}, 0); return { p: [p.x, p.y, p.z], X: [p.ax, p.ay, p.az], Z: [p.nx, p.ny, p.nz] }; };

/** Mapa z okiem 120 m nad ulicą w (s, t), okna zebrane na atrapie; treść teksli liczą dopiero `kawalek` i `odczyt`. */
async function mapa(alfa, s, t) {
  const G = await rendererAtrapy(), C = cienSlonca21({ orbita: R.orbita, alfa }), M = C.mapa, oko = miejsce(s, t, 120), L = R.slonce(s);
  C.ustawMiasto({ domy: dane.domy, montaz: R.uklad.droga.montaz, tn2: dane.tn2, bloki: new Map() });   // same domy: bez modeli z Blendera
  C.ustawOko(...oko.p, L, { przod: oko.Z.map((x) => -x) });
  await C.wypiecz(G.renderer);
  const Q = mapaNaProcesorze(G.renderer, M, (n) => trojkaty(C.rzucajace, n)), { lustra } = Q;
  /** Odczyt materiału na liście punktów { rel, n, grunt } → [widoczność, waga]. */
  function odczyt(l, punkty) {
    const wej = new Float32Array(8 * punkty.length), wyj = new T.StorageBufferAttribute(new Float32Array(2 * punkty.length), 2), we = storage(new T.StorageBufferAttribute(wej, 4), 'vec4', 2 * punkty.length).toReadOnly().setName('punktyWe'), wy = storage(wyj, 'vec2', punkty.length).setName('punktyWy');
    punkty.forEach((p, i) => wej.set([...p.rel, p.grunt ? 1 : 0, ...p.n, 0], 8 * i));
    M.podajUniformy(); POZIOMY.forEach((_, k) => { if (k !== l) M.moc(k, 0); });
    const kernel = Fn(() => {
      const a = we.element(instanceIndex.mul(uint(2))).toVar(), b = we.element(instanceIndex.mul(uint(2)).add(uint(1))).toVar(), q = M.widocznosc({ rel: a.xyz, n: b.xyz, odl: b.w, przyGruncie: a.w.greaterThan(.5) });
      wy.element(instanceIndex).assign(vec2(q.v, q.waga));
    })().compute(punkty.length, [64]);
    G.renderer.compute(kernel);
    const f = kernelJs(G.renderer, kernel, lustra);
    for (let i = 0; i < punkty.length; i++) f(i);
    return Array.from({ length: punkty.length }, (_, i) => wyj.array.slice(2 * i, 2 * i + 2));
  }
  return { C, M, G, Q, oko: oko.p, L: [L.x, L.y, L.z], odczyt };
}

test('Cienie Słońca ringu: grunt promienia trafia w ulicę na płaskim mieście, na łuku i na pionowej ścianie tarasu', async () => {
  const m = await mapa(.0032, 32930, 6760);
  let najgorszy = 0, sciana = 0;
  for (const [s, t] of [[32930, 6760], [2000, 9400], [2000, 11200], [2000, 14500], [-1500, 17200], [40000, 13000]]) {
    const q = miejsce(s, t, 90), L0 = R.slonce(s), L = [L0.x, L0.y, L0.z];
    // Słońce od strony, na którą patrzy ściana: inaczej jej grunt nie należy do dolnego arkusza w Słońcu
    const er = [q.p[0], q.p[1]].map((x) => x / Math.hypot(q.p[0], q.p[1])), Lw = q.Z[2] < .9 && L[0] * er[0] + L[1] * er[1] < 0 ? [L[0] - 2 * er[0] * (L[0] * er[0] + L[1] * er[1]), L[1] - 2 * er[1] * (L[0] * er[0] + L[1] * er[1]), L[2]] : L;
    m.C.krok.czynny = true; m.M.okna.reset();
    m.C.ustawOko(...q.p, { x: Lw[0], y: Lw[1], z: Lw[2] }, { przod: q.Z.map((x) => -x) });
    await m.M.zbierz(m.G.renderer);
    const o = m.M.okna.stan[1].okno, U = o.osie.slice(0, 3), V = o.osie.slice(3, 6), D = m.M.robocze.D, lustra = new Map([[m.M.tekstury.powierzchnie, {}], [m.M.tekstury.widocznosc, {}]]);
    for (const [ds, dt] of [[0, 0], [40, 60], [-55, -30], [25, -70]]) {
      const p = miejsce(s + ds, t + dt, 0).p.map((x, i) => x - q.p[i]), a = Math.floor((dot(p, U) + o.u) / 1.5 / PAS) * PAS, b = Math.floor((dot(p, V) + o.v) / 1.5 / PAS) * PAS;
      m.M.policz(m.G.renderer, { okno: o, poziom: 1, warstwa: o.warstwa, os: 1, a, b, dl: PAS });
      const i = Math.floor((dot(p, U) + o.u) / 1.5) - a, j = Math.floor((dot(p, V) + o.v) / 1.5) - b, nr = (i + MARGINES) * WIERSZY + j + MARGINES;
      kernelJs(m.G.renderer, m.M.kernele.grunt, lustra)(nr);
      // środek teksela zamiast samego punktu: grunt przesuwa się o nachylenie płaszczyzny ulicy wobec promienia
      const Z = miejsce(s + ds, t + dt, 0).Z, r = [0, 1, 2].map((c) => U[c] * ((a + i + .5) * 1.5 - o.u - dot(p, U)) + V[c] * ((b + j + .5) * 1.5 - o.v - dot(p, V))), w = dot(p, Lw) - dot(r, Z) / dot(Lw, Z);
      najgorszy = Math.max(najgorszy, Math.abs(D.grunt.value.array[nr] - w)); if (Z[2] < .1) sciana++;
    }
  }
  assert.ok(sciana >= 4, 'próby na pionowej ścianie');
  assert.ok(najgorszy < .6, `największy błąd gruntu ${najgorszy.toFixed(2)} m wzdłuż promienia`);
});

test('Cienie Słońca ringu: grunt promienia na łuku i ścianie tarasu wzdłuż całego ringu, także przy płaskim padaniu i zmianie zgięcia', async () => {
  const m = await mapa(.0032, 32930, 6760), { S, D } = m.M.robocze, f = kernelJs(m.G.renderer, m.M.kernele.grunt, new Map()), e = 1.5;
  try {
    for (const [elewacja, brakow] of [['49', .002], ['30', .012]]) {
      ustawElewacjeSwiatla(elewacja);
      let ile = 0, brak = 0, inny = 0;
      for (let s = 0; s < R.orbita.obwod; s += 82000) {
        if (zgiecie21(R.u, s) < .3) continue;
        const Ls = R.slonce(s), L = [Ls.x, Ls.y, Ls.z], o = ramaSlonca(...L, new Float64Array(9));
        for (let t = 9000; t < 18200; t += 400) {
          const q = miejsce(s, t, 0), oko = miejsce(s + 300, t - 200, 150).p, p = q.p.map((x, i) => x - oko[i]), nl = dot(q.Z, L);
          if (nl < .02) continue;
          m.C.ustawOko(...oko, Ls, {});
          S.U.value.fromArray(o, 0); S.V.value.fromArray(o, 3); S.L.value.fromArray(o, 6); S.e.value = e; S.osA.value.set(1, 0); S.osB.value.set(0, 1);
          S.start.value.set(dot(p, o.slice(0, 3)) + MARGINES * e, dot(p, o.slice(3, 6)) + MARGINES * e);
          f(0);   // wątek 0 to teksel (−12, −12), czyli dokładnie `p`
          const w = D.grunt.value.array[0];
          ile++; if (w < -9e5) brak++; else if (Math.abs(w - dot(p, L)) > 1) inny++;
        }
      }
      // `inny`: promień przechodzi też przez niższy kawałek arkusza, obok, gdzie taras jest mniej zagięty
      assert.ok(ile > 2000 && brak <= brakow * ile && inny < .025 * ile, `elewacja ${elewacja}: z ${ile} oświetlonych miejsc bez gruntu ${brak}, inny grunt ${inny}`);
    }
  } finally { ustawElewacjeSwiatla('49'); }
});

test('Mapa Słońca: ten sam blok teksli policzony jako kawałek wierszy i kolumn jest identyczny, a inna epoka rzadszych poziomów go nie zmienia', async () => {
  for (const alfa of [.0032, .1175]) {
    const m = await mapa(alfa, 32930, 7350), o = m.M.okna.stan[1].okno, e = POZIOMY[1], q = miejsce(32930, 7350, 0).p.map((x, i) => x - m.oko[i]);
    const u = Math.floor((dot(q, o.osie.slice(0, 3)) + o.u) / e / PAS) * PAS, v = Math.floor((dot(q, o.osie.slice(3, 6)) + o.v) / e / PAS) * PAS;
    const blok = () => { const w = []; for (let j = 0; j < PAS; j++) for (let i = 0; i < PAS; i++) w.push(...m.Q.widocznosc.load(u + i, v + j, o.warstwa).slice(0, 3), ...m.Q.powierzchnie.load(u + i, v + j, o.warstwa)); return w; };
    m.Q.podKawalek(1, u, v, PAS);
    m.Q.kawalek({ l: 1, os: 1, a: u, b: v, dl: PAS }); const wiersze = blok(), { odbij } = m.M.robocze.rysunki.P;
    assert.equal(odbij.value, 1);
    m.Q.widocznosc.zapomnij(u, v, o.warstwa, PAS); m.Q.powierzchnie.zapomnij(u, v, o.warstwa, PAS);
    m.Q.kawalek({ l: 1, os: 0, a: v, b: u, dl: PAS }); const kolumny = blok();
    assert.equal(odbij.value, -1, 'kolumny rysują się odbite: inaczej karta odrzuciłaby przody zamiast tyłów trójkątów');
    assert.ok(new Set(wiersze).size > 100, 'blok bez treści');
    let inne = 0; for (let i = 0; i < wiersze.length; i++) if (Math.abs(wiersze[i] - kolumny[i]) > 1e-6) inne++;
    assert.equal(inne, 0, `Słońce ${alfa}: różnych wartości ${inne} z ${wiersze.length}`);
    if (alfa < .05) continue;
    // rzadsze poziomy zebrane przy Słońcu obróconym o .003 rad
    for (const s of m.M.okna.stan.slice(2)) { const w = s.okno; ramaSlonca(...(() => { const x = [m.L[0] + .0025, m.L[1] - .0017, m.L[2]], l = Math.hypot(...x); return x.map((c) => c / l); })(), w.osie); ['u', 'v', 'w'].forEach((n, i) => { w[n] = dot(m.oko, w.osie.slice(3 * i, 3 * i + 3)); }); }
    m.Q.podKawalek(1, u, v, PAS); m.Q.kawalek({ l: 1, os: 1, a: u, b: v, dl: PAS });
    const epoka = blok(); let roznica = 0, n = 0;
    for (let i = 0; i < epoka.length; i++) if (i % 7 < 3) { roznica += Math.abs(epoka[i] - wiersze[i]); n++; }
    assert.ok(roznica / n < .004, `rzadsze poziomy w innej epoce: średnia różnica widoczności ${roznica / n}`);
  }
});

/** Scena z pudeł `[x0, x1, y0, y1, z1]` na płaskim gruncie `wys` metrów pod okiem, okna zebrane na atrapie. `ustaw` — inne pudła. */
async function pudla(alfa, L, bryly, wys, { wzrok = [0, 0, 0], grunt = null, najdalej = 700 } = {}) {
  const trojkatow = (b) => Float64Array.from(b.flatMap(([x0, x1, y0, y1, z1]) => { const g = new T.BoxGeometry(x1 - x0, y1 - y0, z1).toNonIndexed(); g.translate((x0 + x1) / 2, (y0 + y1) / 2, z1 / 2 - wys); return [...g.attributes.position.array]; }));
  const n = Math.max(3, 36 * bryly.length), v4 = new Float32Array(4 * n), dom = storage(new T.StorageBufferAttribute(v4, 4), 'vec4', n).toReadOnly().setName('probaBryly'), G = await rendererAtrapy(), M = mapaSlonca({ alfa });
  const scena = { M, tr: null, Q: null, ustaw(b) { const w = scena.tr = trojkatow(b); for (let i = 0; i < w.length / 3; i++) v4.set(w.subarray(3 * i, 3 * i + 3), 4 * i); return scena; } };
  M.ustawRzucajace({ wierzcholkow: n, najdalej, punkt: () => dom.element(vertexIndex).xyz, wypisz: () => bryly.length ? 1 : 0, grunt: grunt ?? gruntPlaski(uniform(-wys)) });
  M.ustawOko(0, 0, 0, { x: L[0], y: L[1], z: L[2] }, { wysokosc: wys, x: wzrok[0], y: wzrok[1], z: wzrok[2] });
  await M.przygotuj(G.renderer); await M.zbierz(G.renderer);
  scena.Q = mapaNaProcesorze(G.renderer, M, () => scena.tr);
  return scena.ustaw(bryly);
}
const S49 = [.6546, 0, .756];

test('Mapa Słońca: w cieniu wieży nie ma jasnego pasa — dach niższego domu widzi przeszkodę w każdej odległości', async () => {
  // Kroki promieni stykają się także tam, gdzie zmienia się czytany poziom. Przerwy były 175–186, 204–230 i 466–489 m od dachu.
  const scena = await pudla(.1175, S49, [[-15, 15, -15, 15, 20], [0, 1, 0, 1, 1]], 100), { M, Q } = scena;
  for (const [l, droga] of [[0, 180], [1, 159], [1, 217], [2, 477]]) {
    // dach domu (20 m) leży w środku jednego bloku teksli, a wieża tak, że promień ze środka tego dachu wychodzi przez środek jej dachu
    const o = M.okna.stan[l].okno, O = o.osie, e = POZIOMY[l], U = O.slice(0, 3), V = O.slice(3, 6), pol = PAS / 2 * e, w = (20 - 100 - pol * V[2]) / S49[2], [cx, cy] = [0, 1].map((i) => pol * (U[i] + V[i]) + w * S49[i]);
    const wys = 20 + droga * S49[2], x = cx + droga * S49[0], { tr } = scena.ustaw([[cx - 15, cx + 15, cy - 15, cy + 15, 20], [x - 60, x + 60, cy - 80, cy + 80, wys]]), trafia = promienie(tr, U, V), punkty = [];
    for (let i = -8; i <= 8; i += 4) for (let j = -8; j <= 8; j += 4) { const p = [cx + i, cy + j, 20 - 100 + .03]; punkty.push({ p, u: Math.floor((dot(p, U) + o.u) / e), v: Math.floor((dot(p, V) + o.v) / e) }); }
    Q.podKawalek(l, 0, 0, PAS); Q.kawalek({ l, a: 0, b: 0, dl: PAS });
    let mapa = 0, wzor = 0;
    for (const { p, u, v } of punkty) {
      mapa += Q.widocznosc.load(u, v, o.warstwa)[1] / punkty.length;   // dach domu to druga powierzchnia od Słońca, pierwszą jest dach wieży
      for (let k = 0; k < 64; k++) { const ro = Math.sqrt((k + .5) / 64) * .1175, f = k * 2.399963; if (!trafia(p, S49.map((s, i) => s + ro * Math.cos(f) * U[i] + ro * Math.sin(f) * V[i]), 900)) wzor += 1 / 64 / punkty.length; }
    }
    assert.ok(Math.abs(mapa - wzor) < .06, `poziom ${e} m, przeszkoda ${droga} m od dachu: widać ${mapa.toFixed(2)} tarczy, powinno ${wzor.toFixed(2)}`);
  }
});

test('Mapa Słońca: pusty grunt jest jasny także z oka 19 km nad miastem i pod promieniem, który ziemi nie trafia', async () => {
  for (const [opis, L, wys, opcje] of [['oko 16 km', [.866, 0, .5], 16000, {}], ['oko 19 km', [.866, 0, .5], 19000, {}], ['bez gruntu', S49, 300, { grunt: () => float(-1e6) }]]) {
    const { M, Q } = await pudla(.1175, L, [], wys, { wzrok: [-13000, 0, -4000], ...opcje }), l = 3, o = M.okna.stan[l].okno;
    let ciemne = 0, najnizej = 0;
    for (let b = o.v0; b < o.v1; b += 4 * PAS) { const { grunt } = Q.kawalek({ l, a: o.u0 + 1024, b, dl: PAS }); for (let i = 0; i < (PAS + 2 * MARGINES) * WIERSZY; i++) if (grunt[i] > -9e5) najnizej = Math.min(najnizej, grunt[i]); for (let j = 0; j < PAS; j += 7) if (Q.widocznosc.load(o.u0 + 1024 + j, b + j, o.warstwa)[2] < .99) ciemne++; }
    assert.equal(ciemne, 0, `${opis}: ciemnych próbek ${ciemne}`);
    // poziom działa do 24 km: budynki na skraju okna mają się zmieścić w zakresie głębokości rysunku
    assert.ok(najnizej * 24 / 19 > -MAPA_SLONCA.DALEKO, `${opis}: grunt ${najnizej} m wzdłuż promienia`);
  }
  // odbiorca bez gruntu nie czyta rzadszego poziomu z innej epoki, daleko poza jego oknem (`load` rzuca wyjątek)
  const { M, Q } = await pudla(.1175, S49, [[-15, 15, -15, 15, 20]], 100, { grunt: () => float(-1e6) }), s = M.okna.stan[3].okno;
  ramaSlonca(S49[0] + .002, .0015, S49[2], s.osie);
  const o = M.okna.stan[1].okno, u = Math.floor(o.u / 1.5 / PAS) * PAS, v = Math.floor(o.v / 1.5 / PAS) * PAS;
  Q.podKawalek(1, u, v, PAS); Q.kawalek({ l: 1, a: u, b: v, dl: PAS });
});

for (const [alfa, nazwa, prog] of [[.0032, '0,18°', { grunt: .025, bryly: .16 }], [.1175, '6,7°', { grunt: .035, bryly: .16 }]]) {
  test(`Cienie Słońca ringu: widoczność tarczy ${nazwa} zgadza się z promieniami po trójkątach`, async () => {
    const m = await mapa(alfa, 32930, 7350), o = m.M.okna.stan[1].okno, U = o.osie.slice(0, 3), V = o.osie.slice(3, 6), L = [...o.osie.slice(6)], e = POZIOMY[1], bok = 128;
    // pasek nad ziemią pod okiem: 128 × 64 teksle po 1,5 m
    const q = miejsce(32930, 7350, 0).p.map((x, i) => x - m.oko[i]), a = Math.floor((dot(q, U) + o.u) / e / PAS) * PAS - PAS, b = Math.floor((dot(q, V) + o.v) / e / PAS) * PAS;
    m.Q.podKawalek(1, a, b, bok);   // dalekie kroki promieni czytają rzadsze poziomy
    const w = m.Q.kawalek({ l: 1, a, b, dl: bok });
    assert.ok(w.lista > .001 && w.lista < .35, `na liście półcienia ${(100 * w.lista).toFixed(1)}% odbiorców`);

    // wzorzec: 48 promieni do tarczy po trójkątach z całej okolicy, z której półcień może tu sięgnąć
    const zas = 25 + alfa * 900, R1 = m.C.rzucajace, tr = trojkaty(R1, R1.wypisz({ ...w.W, a0: w.W.a0 - zas, a1: w.W.a1 + zas, b0: w.W.b0 - zas, b1: w.W.b1 + zas, poziom: 1, zapas: 110, x: m.oko[0], y: m.oko[1], z: m.oko[2] })), trafia = promienie(tr, U, V);
    const tarcza = Array.from({ length: 48 }, (_, k) => { const ro = Math.sqrt((k + .5) / 48) * alfa, f = k * 2.399963, x = ro * Math.cos(f), y = ro * Math.sin(f); return L.map((l, i) => l + x * U[i] + y * V[i]); });
    const wzor = (p) => { let s = 0; for (const v of tarcza) if (!trafia(p, v, 900)) s++; return s / 48; };
    const grunt = [], bryly = [], Z = miejsce(32930, 7350, 0).Z;
    for (let j = 6; j < PAS - 6; j += 3) for (let i = 6; i < bok - 6; i += 3) {
      const x = (a + i + .5) * e - o.u, y = (b + j + .5) * e - o.v, g = w.grunt[(i + MARGINES) * WIERSZY + j + MARGINES], p = [0, 1, 2].map((c) => U[c] * x + V[c] * y + L[c] * g + Z[c] * .02);
      if (!trafia(p, Z, 600)) grunt.push({ rel: p, n: Z, grunt: true });   // pod domem nikt gruntu nie widzi
    }
    let los = 11; const rnd = () => (los = los * 16807 % 2147483647) / 2147483647;
    for (let proba = 0; proba < 3e6 && bryly.length < 600; proba++) {
      const i = 9 * Math.floor(rnd() * tr.length / 9), A = [tr[i + 3] - tr[i], tr[i + 4] - tr[i + 1], tr[i + 5] - tr[i + 2]], B = [tr[i + 6] - tr[i], tr[i + 7] - tr[i + 1], tr[i + 8] - tr[i + 2]];
      const n = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]], dl = Math.hypot(...n);
      if (dl < .5 || rnd() * 400 > dl) continue;   // punkty z wagą pola
      n.forEach((x, k) => { n[k] = x / dl; });
      let s = rnd(), t = rnd(); if (s + t > 1) { s = 1 - s; t = 1 - t; }
      const p = [0, 1, 2].map((c) => tr[i + c] + A[c] * s + B[c] * t + n[c] * .03), x = (dot(p, U) + o.u) / e - a, y = (dot(p, V) + o.v) / e - b;
      if (dot(n, L) < .1 || x < 5 || x > bok - 5 || y < 5 || y > PAS - 5) continue;
      // Bryły domów wchodzą jedna w drugą i mają stropy w środku. Liczy się powierzchnia, którą skądś widać: choć jeden wolny kierunek.
      const widac = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]].some(([c, d]) => {
        const k = [0, 1, 2].map((q) => n[q] + .9 * (c * U[q] + d * V[q])), l = Math.hypot(...k);
        return l > .3 && dot(k, n) > .1 && !trafia(p, k.map((q) => q / l), 150);
      });
      if (!widac) continue;
      bryly.push({ rel: p, n, grunt: false });
    }
    assert.ok(grunt.length > 250 && bryly.length > 200, `punktów ${grunt.length} i ${bryly.length}`);
    // Błąd światła Słońca: różnica widoczności razy cosinus padania, jak na obrazie. Punkt ściany leży tam, gdzie czyta go mapa,
    // ok. 1,9 m przed licem: wnęk okien i gzymsów mniejszych od teksela mapa z założenia nie zna.
    const blad = (P) => { const v = m.odczyt(1, P); let s = 0, c = 0, jasne = 0, wagi = 1; P.forEach((p, i) => { const x = wzor(p.grunt ? p.rel : p.rel.map((q, k) => q + p.n[k] * (MAPA_SLONCA.ODSUN * e + MAPA_SLONCA.ODSUN_M))), nl = dot(p.n, L); s += nl * Math.abs(v[i][0] - x); c += nl; jasne += x; wagi = Math.min(wagi, v[i][1]); }); return { sredni: s / c, jasne: jasne / P.length, wagi }; };
    const g = blad(grunt), s = blad(bryly);
    assert.ok(g.wagi > .99 && s.wagi > .99, 'mapa zna całe miejsce');
    assert.ok(g.jasne > .1 && g.jasne < .97, `wycinek bez cieni: ${g.jasne}`);
    assert.ok(g.sredni < prog.grunt, `grunt: średni błąd ${(100 * g.sredni).toFixed(2)}%`);
    assert.ok(s.sredni < prog.bryly, `ściany i dachy: średni błąd ${(100 * s.sredni).toFixed(2)}%`);
    console.log(`# Słońce ${nazwa}: grunt ${(100 * g.sredni).toFixed(2)}% (${grunt.length} punktów, średnio jasne ${g.jasne.toFixed(2)}), ściany i dachy ${(100 * s.sredni).toFixed(2)}% (${bryly.length}), lista ${(100 * w.lista).toFixed(1)}%`);
  });
}
