// Generator statków 3D — fizyka okrętu (dema/statki-3d/fizyka/): siatka komórek z rzutu brył zgodna z kratownicą silnika
// belek, przypięcie obrazu do komórek, warstwa „ciało okrętu” na prawdziwym HullBodies (trafienie, rzaz, krok, stan),
// determinizm. Testy nie mierzą czasu ściany.
// node --test tests/statki3dFizyka.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

import { HullBodies } from '../src/game/hullBodies.js';
import { masyPancernika } from '../dema/statki-3d/gen/forma/masy.js';
import { normalizujSpec } from '../dema/statki-3d/gen/kontrakt.js';
import { ukladSiatki, komorkaPod, indeksNajblizszych, kotwicaPunktu, odlegloscOdKomorki, MASKA_PANCERNIKA } from '../dema/statki-3d/fizyka/siatka.js';
import { utworzCialoOkretu } from '../dema/statki-3d/fizyka/cialo.js';
import { przypnijSzkielet, komorkiTrojkatow, komorkiWierzcholkow, przytnijDoSiatki, rozdarteTrojkaty } from '../dema/statki-3d/fizyka/przypiecie.js';

const blisko = (a, b, eps, co = '') => assert.ok(Math.abs(a - b) <= eps, `${co} oczekiwane ${b} ± ${eps}, jest ${a}`);

/** Węzeł silnika w świecie dema (Y = −y gry) kontra poza ciała ze stanu × środek komórki + wgniecenie. */
function bladPozy(c, st) {
  const s = c.siatka;
  let max = 0, n = 0;
  for (let nr = 0; nr < st.liczbaCial; nr++) {
    const e = c.encja(nr), h = e?.beamHull;
    if (!h || h.entity !== e || h.body.dead) continue;
    const S = h.body.nodeStore, r = st.ciala[nr];
    for (let i = 0; i < S.count; i++) {
      if (!S.active[i]) continue;
      const w = HullBodies.nodeWorld(h, i, {});
      const k = S.ix[i] + S.iy[i] * s.nx;
      assert.equal(st.cialo[k], nr, `komórka ${k} węzła ciała ${nr}`);
      const px = s.X0 + (S.ix[i] + 0.5) * s.cs + st.przesun[k * 2], py = s.Y0 + (S.iy[i] + 0.5) * s.cs + st.przesun[k * 2 + 1];
      max = Math.max(max, Math.abs(r.c * px - r.s * py + r.tx - w.x), Math.abs(r.s * px + r.c * py + r.ty + w.y));
      n++;
    }
  }
  return { max, n };
}

/** Trójkąty ścian brył (masy pancernika) — geometria testowa w układzie okrętu. */
function trojkatyMas() {
  const pos = [];
  for (const m of masyPancernika(normalizujSpec()).masy) for (const sc of m.bryla.sciany) {
    const w = sc.w;
    for (let i = 1; i + 1 < w.length; i++) pos.push(...w[0], ...w[i], ...w[i + 1]);
  }
  const P = Float32Array.from(pos), I = new Uint32Array(P.length / 3);
  for (let i = 0; i < I.length; i++) I[i] = i;
  return { pos: P, idx: I };
}

test('siatka: wymiary jak kratownica silnika (structureFor / sampleSpriteLattice)', () => {
  const s = ukladSiatki(MASKA_PANCERNIKA);
  assert.deepEqual([s.nx, s.ny, s.cs, s.X0, s.Y0], [43, 28, 15, -320, -210]);
  const c = utworzCialoOkretu();
  const b = c.okret.beamHull.body;
  assert.deepEqual([b.dims.x, b.dims.y, b.dims.z, b.cellSize], [43, 28, 1, 15]);
  assert.equal(b.activeNodes, 876, 'obrys zderzeń (rzut brył i silników, domknięcie 12, okap 8): 876 węzłów');
  assert.equal(b.beamStore.count, 3481, 'obrys zderzeń: 3481 belek');
  assert.equal(c.szablon.reduce((p, q) => p + q, 0), 876);
});

test('układy: punkt dziobu i burt → komórka → węzeł silnika (osie: Y sceny = −y gry), także przy obrocie', () => {
  const c = utworzCialoOkretu();
  const s = c.siatka, h = c.okret.beamHull, st = c.stan();
  // czubek LEWEGO zęba dziobu (Y > 0), lewa i prawa burta śródokręcia
  for (const [x, y, ix, iy] of [[303, 33, 41, 16], [16, 186, 22, 26], [16, -186, 22, 1]]) {
    const k = komorkaPod(s, x, y);
    assert.equal(k, ix + iy * s.nx, `komórka punktu (${x}, ${y})`);
    assert.equal(c.szablon[k], 1, `punkt (${x}, ${y}) leży nad komórką kadłuba`);
    assert.equal(st.cialo[k], 0);
    // gra: y w dół — punkt (x, y) okrętu to (x, −y) gry; najbliższy węzeł gry to ta sama komórka
    const w = HullBodies.bindCell(c.okret, x, -y, 2, {});
    assert.deepEqual([w.ix, w.iy], [ix, iy], `bindCell gry w (${x}, ${-y})`);
    const i = HullBodies.engine._latticeIndex(h.body).cells[k];
    const nw = HullBodies.nodeWorld(h, i, {});
    blisko(nw.x, s.X0 + (ix + 0.5) * s.cs, 1e-9, 'x węzła');
    blisko(-nw.y, s.Y0 + (iy + 0.5) * s.cs, 1e-9, 'Y węzła (= −y gry)');
  }
  // lewa burta (Y > 0) leży w grze u góry (y < 0)
  assert.ok(HullBodies.probe(c.okret, 16, -180) && !HullBodies.probe(c.okret, 16, -214));
  for (const [x, y, kat] of [[0, 0, 0], [250, -120, 0.7], [-40, 900, -2.3]]) {
    const q = utworzCialoOkretu({ x, y, kat });
    const e = bladPozy(q, q.stan());
    assert.equal(e.n, 876);
    assert.ok(e.max < 1e-9, `poza ciała = nodeWorld (błąd ${e.max})`);
    // początek układu okrętu w świecie = (x, y), kurs = kat
    const r = q.stan().ciala[0];
    blisko(r.tx, x, 1e-9); blisko(r.ty, y, 1e-9); blisko(Math.atan2(r.s, r.c), kat, 1e-12);
  }
});

test('przypięcie: węzły i odcinki belek, kotwice poza szablonem', () => {
  const c = utworzCialoOkretu();
  const s = c.siatka, ind = indeksNajblizszych(s, c.szablon, 12);
  // belka ukośna przez kilka komórek, belka pionowa, węzeł za rufą (poza siatką)
  const szk = { wezly: Float32Array.from([0, 0, 0, 100, 37, 10, 0, 0, 40, -365, 0, 0]), belki: [{ a: 0, b: 1 }, { a: 0, b: 2 }, { a: 3, b: 0 }] };
  const p = przypnijSzkielet(szk, s, ind);
  assert.equal(p.wezelKomorka[0], komorkaPod(s, 0, 0));
  assert.equal(p.wezelOdl[0], 0);
  assert.ok(p.wezelOdl[3] > 30, 'węzeł za rufą daleko od kotwicy');
  assert.ok(c.szablon[p.wezelKomorka[3]], 'kotwica poza szablonem to komórka szablonu');
  for (let b = 0; b < 3; b++) {
    const o0 = p.belkaOdc0[b], o1 = p.belkaOdc0[b + 1];
    assert.ok(o1 > o0);
    blisko(p.odcT0[o0], 0, 0); blisko(p.odcT1[o1 - 1], 1, 1e-6);
    for (let o = o0; o < o1; o++) {
      if (o > o0) blisko(p.odcT0[o], p.odcT1[o - 1], 1e-7, 'odcinki ciągłe');
      const { a, b: bb } = szk.belki[b];
      const tm = (p.odcT0[o] + p.odcT1[o]) / 2;
      const x = szk.wezly[a * 3] + (szk.wezly[bb * 3] - szk.wezly[a * 3]) * tm, y = szk.wezly[a * 3 + 1] + (szk.wezly[bb * 3 + 1] - szk.wezly[a * 3 + 1]) * tm;
      assert.equal(p.odcKomorka[o], kotwicaPunktu(s, ind, x, y));
    }
  }
  // ukośna belka (0,0) → (100,37): linie x = 10, 25, 40, 55, 70, 85 (x = 100 to jej koniec) i y = 10, 25 → 9 odcinków
  assert.equal(p.belkaOdc0[1] - p.belkaOdc0[0], 9);
  assert.equal(p.belkaOdc0[2] - p.belkaOdc0[1], 1, 'belka pionowa — jedna komórka');
});

test('przypięcie: trójkąt → komórka pod środkiem; cięcie liniami siatki — każdy trójkąt nad jedną komórką', () => {
  const c = utworzCialoOkretu();
  const s = c.siatka, ind = indeksNajblizszych(s, c.szablon, 12);
  const g = trojkatyMas();
  const A = komorkiTrojkatow(g.pos, g.idx, s, ind);
  for (let t = 0; t < A.komorka.length; t += 97) {
    const i = g.idx[t * 3] * 3, j = g.idx[t * 3 + 1] * 3, k = g.idx[t * 3 + 2] * 3;
    const x = (g.pos[i] + g.pos[j] + g.pos[k]) / 3, y = (g.pos[i + 1] + g.pos[j + 1] + g.pos[k + 1]) / 3;
    assert.equal(A.komorka[t], kotwicaPunktu(s, ind, x, y));
    blisko(A.odl[t], odlegloscOdKomorki(s, A.komorka[t], x, y), 1e-9);
  }
  const czesc = { pos: g.pos, nor: new Float32Array(g.pos.length).fill(0), idx: g.idx, dane: new Float32Array(g.pos.length / 3 * 4) };
  for (let v = 0; v < g.pos.length / 3; v++) { czesc.nor[v * 3 + 2] = 1; czesc.dane[v * 4] = 0.3; czesc.dane[v * 4 + 2] = 7; }
  const B = przytnijDoSiatki(czesc, s, ind);
  assert.ok(B.pociete > 0 && B.idx.length > g.idx.length);
  // pole zachowane, każdy trójkąt w jednym kwadracie komórki (± 1e-3), komórka wierzchołka = komórka jego trójkątów
  const pole = (P, I) => { let a = 0; for (let t = 0; t < I.length; t += 3) { const i = I[t] * 3, j = I[t + 1] * 3, k = I[t + 2] * 3; const ux = P[j] - P[i], uy = P[j + 1] - P[i + 1], uz = P[j + 2] - P[i + 2], vx = P[k] - P[i], vy = P[k + 1] - P[i + 1], vz = P[k + 2] - P[i + 2]; a += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; } return a; };
  blisko(pole(B.pos, B.idx), pole(g.pos, g.idx), pole(g.pos, g.idx) * 1e-4, 'pole');
  for (let t = 0; t < B.komorkaTr.length; t++) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let e = 0; e < 3; e++) {
      const v = B.idx[t * 3 + e];
      assert.equal(B.komorka[v], B.komorkaTr[t], 'komórka wierzchołka = komórka trójkąta');
      x0 = Math.min(x0, B.pos[v * 3]); x1 = Math.max(x1, B.pos[v * 3]); y0 = Math.min(y0, B.pos[v * 3 + 1]); y1 = Math.max(y1, B.pos[v * 3 + 1]);
    }
    const ix0 = Math.floor((x0 + 1e-3 - s.X0) / s.cs), ix1 = Math.floor((x1 - 1e-3 - s.X0) / s.cs);
    const iy0 = Math.floor((y0 + 1e-3 - s.Y0) / s.cs), iy1 = Math.floor((y1 - 1e-3 - s.Y0) / s.cs);
    assert.ok(ix0 >= ix1 && iy0 >= iy1, `trójkąt ${t} przez linię siatki`);
  }
  // kanały dyskretne nie są interpolowane
  for (let v = 0; v < B.pos.length / 3; v++) { blisko(B.dane[v * 4 + 2], 7, 0); blisko(B.dane[v * 4], 0.3, 1e-6); }
  const kw = komorkiWierzcholkow(B.pos, s, ind);
  assert.equal(kw.length, B.pos.length / 3);
});

/** Scenariusz próby: krater Yamato w czubek lewego zęba, torpeda w lewą burtę, rzaz w poprzek przy x = 150. */
function scenariusz() {
  const c = utworzCialoOkretu();
  const zapis = [];
  const migawka = (st) => zapis.push({ cialo: Array.from(st.cialo), przesun: Array.from(st.przesun), ciala: st.ciala.slice(0, st.liczbaCial).map((r) => [r.zywe, r.c, r.s, r.tx, r.ty]) });
  const t1 = c.traf(320, 30, 'yamato', { kierunek: [-1, 0] });
  for (let k = 0; k < 300; k++) c.krok();
  migawka(c.stan());
  const t2 = c.traf(10, 100, 'torpeda', { kierunek: [0, -1] });
  for (let k = 0; k < 300; k++) c.krok();
  migawka(c.stan());
  const t3 = c.tnij(150, -300, 150, 300);
  const poRzazie = c.stan();
  migawka(poRzazie);
  for (let k = 0; k < 300; k++) c.krok();
  migawka(c.stan());
  return { c, zapis, t1, t2, t3 };
}

test('ciało okrętu: trafienie, torpeda i rzaz — niezmienniki stanu i przypięcia', () => {
  const { c, zapis, t1, t2, t3 } = scenariusz();
  const s = c.siatka, ind = indeksNajblizszych(s, c.szablon, 12);
  assert.equal(t1.nr, 0); assert.ok(t1.zabite >= 10, `krater Yamato zabił ${t1.zabite}`);
  assert.ok(t1.x > 290, 'krater na czubku zęba');
  assert.equal(t2.nr, 0); assert.ok(t2.zabite >= 1 && t2.y > 170, 'torpeda w lewej burcie');
  assert.ok(t3 > 50, `rzaz zabił ${t3}`);
  const st = c.stan();
  // każdy żywy węzeł w swojej komórce i pozie; komórek martwych = szablon − żywe
  const e = bladPozy(c, st);
  assert.ok(e.max < 1e-6, `poza ciał (błąd ${e.max})`);
  let zywe = 0, martwe = 0;
  for (let k = 0; k < st.cialo.length; k++) {
    if (!c.szablon[k]) assert.equal(st.cialo[k], -2);
    else if (st.cialo[k] === -1) martwe++; else zywe++;
  }
  assert.equal(zywe, e.n); assert.equal(zywe + martwe, 876);
  // dziób odcięty: żywe komórki przed pasem rzazu (x > 185) należą do wraków, za nim (x < 115) — do okrętu
  let wDziobie = 0;
  for (let k = 0; k < st.cialo.length; k++) {
    if (st.cialo[k] < 0) continue;
    const xc = s.X0 + (k % s.nx + 0.5) * s.cs;
    if (xc > 185) { assert.ok(st.cialo[k] > 0, `komórka ${k} (x ${xc}) dziobu w okręcie`); wDziobie++; }
    if (xc < 115) assert.equal(st.cialo[k], 0, `komórka ${k} (x ${xc}) rufy poza okrętem`);
  }
  assert.ok(wDziobie > 40, `dziób we wraku: ${wDziobie} komórek`);
  assert.ok(st.liczbaCial >= 2 && st.ciala[1].zywe > 0);
  // wrak odjechał od okrętu (pęd rzazu)
  const p = c.naSwiat(1, 250, 0), q = c.naSwiat(0, 250, 0);
  assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) > 50, 'wrak odjechał');
  // geometria pocięta liniami siatki: 0 trójkątów rozdartych (między ciała ani nad martwe komórki)
  const g = trojkatyMas();
  const czesc = { pos: g.pos, nor: new Float32Array(g.pos.length), idx: g.idx, dane: new Float32Array(g.pos.length / 3 * 4) };
  const B = przytnijDoSiatki(czesc, s, ind);
  const rB = rozdarteTrojkaty(B.pos, B.idx, B.komorkaTr, s, st.cialo);
  assert.equal(rB.razem, 0, `rozdarte po cięciu: ${JSON.stringify(rB)}`);
  // bez cięcia (kotwica — środek trójkąta) przy brzegach dziur są rozdarcia (stan wiedzy próby)
  const A = komorkiTrojkatow(g.pos, g.idx, s, ind);
  assert.ok(rozdarteTrojkaty(g.pos, g.idx, A.komorka, s, st.cialo).razem > 0);
  // wersja stanu rosła przy zmianach mapy
  assert.ok(st.wersja >= 3, `wersja ${st.wersja}`);
  assert.equal(zapis.length, 4);
});

test('ciało okrętu: determinizm (ten sam scenariusz dwa razy — te same komórki, wgniecenia i pozy)', () => {
  const a = scenariusz().zapis, b = scenariusz().zapis;
  assert.deepEqual(a, b);
});

test('ciało okrętu: stan() i krok() bez nowych tablic w stanie ustalonym', () => {
  const c = utworzCialoOkretu();
  const st = c.stan();
  const { cialo, przesun, ciala } = st;
  for (let k = 0; k < 20; k++) { c.krok(); assert.equal(c.stan(), st); }
  assert.equal(st.cialo, cialo); assert.equal(st.przesun, przesun); assert.equal(st.ciala, ciala);
  assert.equal(st.krok, 20);
});
