// Ściany ringu w rdzeniu (`src/okrety-szkielet/ring/`): prawdziwa scena fizyki, zastępcze pole ścian (`helpers/poleRinguTestowe.mjs`).
// Otarcie bez szkody, wgniecenia, rozbity dziób, ściana cieńsza od kroku, obrót i klin w kanale, przepustki po puszczeniu okrętu,
// wyłączenia (tor, dok, skok), odłamy, płyty, pociski, migawka, powtarzalność i brak alokacji.
import test from 'node:test';
import assert from 'node:assert/strict';
import { saDaneOkretow, scenaAi } from './helpers/aiScena.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { DLUGI } from './helpers/dlugie.mjs';
import { WYDAJNOSC } from './helpers/wydajnosc.mjs';
import { ORBITA_TESTU as O, doRingu, kanalTestowy, poleZPudel, predkoscWRingu, rastruj, zRingu } from './helpers/poleRinguTestowe.mjs';
import { RING, TYP_RINGU, ZD_RINGU, ustawRing } from '../src/okrety-szkielet/ring/stan.js';
import { W_KLASTRZE, kule, punktyRingu } from '../src/okrety-szkielet/ring/punkty.js';
import { zbierzKrok, zastosujKrok } from '../src/okrety-szkielet/migawka.js';
import { SLAD } from '../src/okrety-szkielet/obraz/iskryFizyka.js';
import { indeksBroni } from '../src/okrety-szkielet/walka/walka.js';

const BEZ = saDaneOkretow ? {} : { skip: 'brak danych okrętów' }, DLUGIE = { ...DLUGI, skip: BEZ.skip || DLUGI.skip };
const DEG = Math.PI / 180, BURTA = 1540, BRAMA = 6000;
const GLADKI = { wneki: false };

async function scena(klucz = 'atlas', kanal = GLADKI, o = {}) {
  const sc = await scenaAi(klucz, o.kukly || [], { zderzenia: 'kruche' });
  sc.wnetrznosci.ustaw(true); sc.ustawSprezystosc(true); sc.zderzeniaOdlamkow = true;
  const pole = poleZPudel(kanalTestowy(kanal), { zbiorcze: o.zbiorcze !== false });
  if (o.ring !== false) ustawRing(sc, { pole, ...O });
  return { sc, g: sc.gracz, b: sc.gracz.model.bodies[0], pole };
}
/** Okręt w osiach ringu: `kurs` [°] od osi kanału, prędkość wzdłuż kadłuba `v` i w bok ku burcie `vb`. */
function ustaw(ok, { luk = 0, bok = 0, z = 0, kurs = 0, v = 0, vb = 0 }) {
  const p = zRingu(luk, bok, z), k = p.kurs + kurs * DEG, n = p.kurs + Math.PI / 2;
  ok.ustawPoze(p.x, p.y, z, k, Math.cos(k) * v + Math.cos(n) * vb, Math.sin(k) * v + Math.sin(n) * vb, 0);
}
function kursW(g) { const b = g.model.bodies[0], R = g.model.D._refreshRot(b), k = Math.atan2(R[3], R[0]) - zRingu(doRingu(b.pos).luk).kurs; return Math.atan2(Math.sin(k), Math.cos(k)) / DEG; }
const v3 = (g) => { const b = g.model.bodies[0]; return predkoscWRingu(b.pos, b.vel); };
const energia = (b) => 0.5 * b.mass * (b.vel.x ** 2 + b.vel.y ** 2 + b.vel.z ** 2);
/** Energia z obrotem: ω w układzie ciała i odwrotność bezwładności. */
function energiaCala(b, D) {
  const R = D._refreshRot(b), w = b.angVel, l = [0, 1, 2].map((i) => R[i] * w.x + R[3 + i] * w.y + R[6 + i] * w.z), I = b.invInertiaLocal;
  const det = I[0] * (I[4] * I[8] - I[5] * I[7]) - I[1] * (I[3] * I[8] - I[5] * I[6]) + I[2] * (I[3] * I[7] - I[4] * I[6]);
  const J = [I[4] * I[8] - I[5] * I[7], I[2] * I[7] - I[1] * I[8], I[1] * I[5] - I[2] * I[4], I[5] * I[6] - I[3] * I[8], I[0] * I[8] - I[2] * I[6], I[2] * I[3] - I[0] * I[5], I[3] * I[7] - I[4] * I[6], I[1] * I[6] - I[0] * I[7], I[0] * I[4] - I[1] * I[3]].map((q) => q / det);
  let e = 0; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) e += 0.5 * l[i] * J[i * 3 + j] * l[j];
  return energia(b) + e;
}
/** Najdalszy punkt poszycia ciała głównego: `f(punkt w osiach ringu)`. */
function skraj(g, f) {
  const S = g.ring, b = g.model.bodies[0], R = g.model.D._refreshRot(b);
  let m = -Infinity;
  for (let i = 0; i < S.W.n; i++) {
    if (S.cialo[i] !== 0) continue;
    const o = i * 3, x = S.L[o], y = S.L[o + 1], z = S.L[o + 2];
    m = Math.max(m, f(doRingu({ x: b.pos.x + R[0] * x + R[1] * y + R[2] * z, y: b.pos.y + R[3] * x + R[4] * y + R[5] * z, z: b.pos.z + R[6] * x + R[7] * y + R[8] * z })));
  }
  return m + S.W.kula;
}
/** Najdalej wysunięty punkt poszycia przed początkiem modelu: w bok ku burcie przy kursie `kurs` [°]. */
function wBok(g, kurs) { const W = punktyRingu(g.sz, g.pk, g.d.obrys), c = Math.cos(kurs * DEG), s = Math.sin(kurs * DEG), m = g.d.com; let q = -1e9; for (let i = 0; i < W.n; i++) q = Math.max(q, s * (W.rest[i * 3] + m[0]) + c * (W.rest[i * 3 + 1] + m[1])); return q + W.kula; }
/** Łuk czubka dziobu całego okrętu. */
const nos = (g) => doRingu(g.model.bodies[0].pos).luk + g.d.obrys.x1;
const dziob = (g) => g.d.obrys.x1 + g.d.com[0], bokOkretu = (g) => g.d.obrys.y1 + g.d.com[1];
const skonczone = (g) => g.model.bodies.every((b) => b.dead || Number.isFinite(b.pos.x + b.pos.y + b.pos.z + b.vel.x + b.vel.y + b.vel.z + b.angVel.x + b.angVel.y + b.angVel.z + b.quat.w));
const kroki = (sc, n, ster = {}, co = null) => { for (const k in sc.wejscie) sc.wejscie[k] = !!ster[k]; for (let i = 0; i < n; i++) { sc.krok(); if (co) co(i); } };

test('punkty poszycia: rzadkie, ze skrajami obrysu, a kule drzewa obejmują swoje punkty', BEZ, async () => {
  for (const [klucz, od, doo] of [['atlas', 1200, 3200], ['jacht-tn', 300, 900]]) {
    const { g } = await scena(klucz), W = punktyRingu(g.sz, g.pk, g.d.obrys), n = W.n;
    assert.ok(n > od && n < doo, `${klucz}: ${n} punktów`);
    assert.equal(punktyRingu(g.sz, g.pk, g.d.obrys), W, 'raz na model');
    const skr = [Infinity, -Infinity, Infinity, -Infinity], P = [Infinity, -Infinity, Infinity, -Infinity];
    for (let i = 0; i < n; i++) for (let q = 0; q < 2; q++) { const v = W.rest[i * 3 + q] + W.kula * W.nrm[i * 3 + q]; skr[q * 2] = Math.min(skr[q * 2], v); skr[q * 2 + 1] = Math.max(skr[q * 2 + 1], v); }
    for (let s = 0; s < g.pk.nProbek; s++) for (let q = 0; q < 2; q++) { const v = g.pk.rest[s * 3 + q]; P[q * 2] = Math.min(P[q * 2], v); P[q * 2 + 1] = Math.max(P[q * 2 + 1], v); }
    for (let q = 0; q < 4; q++) assert.ok(Math.abs(skr[q] - P[q]) < 0.3 * W.rozstaw, `${klucz}: skraj ${q}`);
    const idx = Int32Array.from({ length: n }, (_, i) => i), K = kule(W.rest, idx, n, { nk: 0, ng: 0, K: new Float64Array(0), G: new Float64Array(0) });
    for (let i = 0; i < n; i++) for (const [T, k] of [[K.K, Math.floor(i / W_KLASTRZE)], [K.G, Math.floor(i / 64)]]) assert.ok(Math.hypot(W.rest[i * 3] - T[k * 4], W.rest[i * 3 + 1] - T[k * 4 + 1], W.rest[i * 3 + 2] - T[k * 4 + 2]) <= T[k * 4 + 3] + 1e-6);
  }
});

test('osie ringu: odległość i normalna w układzie świata, poza pasem ringu zero pytań do pola', BEZ, async () => {
  const { sc, g, pole } = await scena(), n = [0, 0, 0], p = zRingu(5000, 1500, 30), a = p.a;
  assert.ok(Math.abs(sc.ring.odstepSwiat(p.x, p.y, p.z, n) - 40) < 1e-3);
  assert.ok(Math.hypot(n[0] + Math.cos(a), n[1] + Math.sin(a), n[2]) < 1e-6, 'burta od strony kosmosu odpycha ku planecie');
  const q = zRingu(40, -1500, -2500);
  sc.ring.odstepSwiat(q.x, q.y, q.z, n);
  assert.ok(sc.ring.wPoblizu({ x: q.x, y: q.y, z: q.z }) && n.every(Number.isFinite));
  ustaw(g, { bok: 60000, v: 200 });
  const ile = pole.pytan;
  kroki(sc, 60);
  assert.equal(pole.pytan, ile);
  assert.ok(!g.ring.aktywny && !sc.ring.wPoblizu(g.model.bodies[0].pos));
});

test('otarcie do 25 m/s: ślizg bez szkody, bez odbicia i bez drgań', BEZ, async () => {
  for (const klucz of ['atlas', 'jacht-tn', 'supercapital-tn']) {
    const { sc, g, b } = await scena(klucz);
    ustaw(g, { bok: BURTA - bokOkretu(g) - 8, v: 260, vb: 20 });
    let styk = 0, za = -1e9, E = Infinity, wzrost = 0;
    kroki(sc, 180, {}, () => { styk += g.ring.styk.n > 0; za = Math.max(za, skraj(g, (r) => r.bok) - BURTA); const e = energiaCala(b, g.model.D); wzrost = Math.max(wzrost, e / E - 1); E = e; });
    const v = v3(g);
    assert.ok(styk > 0, `${klucz}: był styk`);
    assert.ok(za < 0.6, `${klucz}: za ścianą ${za.toFixed(2)} m`);
    assert.deepEqual([g.zerwLicz, g.stan.licz.oderwane], [0, 0]);
    assert.ok(v[1] < 0.5 && v[1] > -12, `${klucz}: w poprzek ${v[1].toFixed(1)}`);
    assert.ok(v[0] > 200, `${klucz}: wzdłuż ${v[0].toFixed(0)}`);
    assert.ok(wzrost < 1e-6, `${klucz}: energia rośnie o ${wzrost}`);
    // dociśnięty do burty ciągiem bocznym stoi spokojnie: ani drgań, ani szkody
    kroki(sc, 240, { bokL: true });
    const m = { v: 0, w: 0, p: 0 }, p0 = doRingu(b.pos).bok;
    kroki(sc, 180, { bokL: true }, () => { m.v = Math.max(m.v, Math.abs(v3(g)[1])); m.w = Math.max(m.w, Math.abs(b.angVel.z)); m.p = Math.max(m.p, Math.abs(doRingu(b.pos).bok - p0)); });
    assert.ok(m.v < 1.5 && m.w < 0.01 && m.p < 1.5, `${klucz}: spokój ${JSON.stringify(m)}`);
    assert.ok(g.ring.styk.n > 0 && !g.zniszczony && g.zerwLicz < 0.01 * g.sz.a.length);
  }
});

test('60 m/s czołem w ścianę: wgnieciony dziób, okręt cały i sterowny', BEZ, async () => {
  for (const klucz of ['atlas', 'jacht-tn', 'supercapital-tn']) {
    const { sc, g } = await scena(klucz, { ...GLADKI, brama: true });
    ustaw(g, { luk: BRAMA - dziob(g) - 40, v: 60 });
    kroki(sc, 100);
    assert.ok(g.dmax > 1 && g.dmax < 0.03 * (g.d.obrys.x1 - g.d.obrys.x0), `${klucz}: wgniecenie ${g.dmax.toFixed(1)} m`);
    assert.ok(g.zerwLicz <= 0.01 * g.sz.a.length && g.wn.kadlub > 0.95, `${klucz}: belki ${g.zerwLicz}, kadłub ${g.wn.kadlub}`);
    assert.ok(!g.zniszczony && Math.abs(v3(g)[0]) < 2);
    assert.ok(g.stan.odgiecia.n + g.stan.licz.oderwane > 0, `${klucz}: pogięte albo zerwane blachy`);
    kroki(sc, 120, { wstecz: true });
    assert.ok(v3(g)[0] < -20, `${klucz}: odlatuje wstecz`);
  }
});

test('500 m/s czołem w bramę: rozbity dziób i strata prędkości, ale nie przelot ani wybuch reaktora', BEZ, async () => {
  for (const klucz of ['atlas', 'supercapital-tn']) {
    const { sc, g, b } = await scena(klucz, { ...GLADKI, brama: true });
    ustaw(g, { luk: BRAMA - dziob(g) - 40, v: 500 });
    let E = energiaCala(b, g.model.D), wzrost = 0, za = -1e9;
    const E0 = E;
    kroki(sc, 80, {}, () => { const e = energiaCala(b, g.model.D); wzrost = Math.max(wzrost, (e - E) / E0); E = e; za = Math.max(za, skraj(g, (r) => r.luk) - BRAMA); });
    assert.ok(Math.abs(v3(g)[0]) < 15, `${klucz}: prędkość po 1,3 s ${v3(g)[0].toFixed(0)}`);
    assert.ok(g.dmax > 50 && g.zerwLicz >= 25 && g.stan.licz.oderwane >= 25, `${klucz}: zgniot ${g.dmax.toFixed(0)} m, belki ${g.zerwLicz}, płyty ${g.stan.licz.oderwane}`);
    assert.ok(za < 30, `${klucz}: poszycie ${za.toFixed(0)} m za licem ściany`);
    assert.ok(wzrost < 0.002, `${klucz}: energia ${wzrost}`);
    assert.ok(!g.zniszczony && g.wn.kadlub > 0.6 && !g.wn.rdzenZniszczony && sc.wnetrznosci.licz.rdzenZniszczone === 0);
    assert.ok(skonczone(g));
    // rozbity okręt nie jest uwięziony: wstecz odchodzi od bramy
    const l0 = doRingu(b.pos).luk;
    kroki(sc, 180, { wstecz: true });
    assert.ok(doRingu(b.pos).luk < l0 - 100, `${klucz}: cofnął się`);
  }
});

test('ściana cieńsza od kroku: 1000 i 1500 m/s nie przeskakuje jej kadłub, odłamy ani płyty', BEZ, async () => {
  for (const [klucz, v] of [['atlas', 1000], ['jacht-tn', 1500]]) {
    const { sc, g } = await scena(klucz, { ...GLADKI, brama: true });
    // krok 17–25 m przy ścianie 20 m, w kilku fazach podejścia
    for (const faza of [0, 6, 12]) {
      sc.reset({}); const o = sc.gracz;
      ustaw(o, { luk: BRAMA - dziob(o) - 60 - faza, v });
      let za = -1e9;
      kroki(sc, 90, {}, () => { za = Math.max(za, skraj(o, (r) => r.luk) - BRAMA); });
      assert.ok(za < 25, `${klucz} ${v} m/s: poszycie w szczycie ${za.toFixed(0)} m za licem`);
      assert.ok(skraj(o, (r) => r.luk) - BRAMA < 20, 'a po chwili przed ścianą');
      assert.ok(doRingu(o.model.bodies[0].pos).luk < BRAMA, 'środek kadłuba przed bramą');
      const c = o.model.bodies.filter((b) => !b.dead && b.activeNodes >= 3), za2 = c.filter((b) => doRingu(b.pos).luk > BRAMA + 40).length;
      assert.ok(za2 <= 0.12 * c.length, `${klucz}: ${za2} z ${c.length} części za bramą`);
      const w = o.stan.wolne.filter((q) => o.stan.stan[q] === 1), za3 = w.filter((q) => { o.stan._wChwili(q, sc.czas); return doRingu({ x: o.stan.wp[q * 3], y: o.stan.wp[q * 3 + 1], z: 0 }).luk > BRAMA + 60; }).length;
      assert.ok(w.length > 20 && za3 <= 0.03 * w.length, `${klucz}: ${za3} z ${w.length} płyt za bramą`);
      assert.ok(skonczone(o));
    }
    void g;
  }
});

test('ukos: kadłub ślizga się po burcie i traci tylko tyle, ile zabiera tarcie', BEZ, async () => {
  const wyniki = [];
  for (const kat of [10, 30, 60]) {
    const { sc, g } = await scena();
    ustaw(g, { bok: BURTA - 4 - wBok(g, kat), kurs: kat, v: 300 });
    const v0 = 300 * Math.cos(kat * DEG);
    let za = -1e9;
    kroki(sc, 150, {}, () => { za = Math.max(za, skraj(g, (r) => r.bok) - BURTA); });
    const v = v3(g);
    wyniki.push(v[0] / v0);
    assert.ok(v[1] < 30 && za < 25, `${kat}°: w poprzek ${v[1].toFixed(0)}, za burtą ${za.toFixed(0)} m`);
    assert.ok(!g.zniszczony && g.wn.kadlub > 0.9);
  }
  assert.ok(wyniki[0] > 0.7 && wyniki[0] > wyniki[1] && wyniki[1] > wyniki[2] && wyniki[2] < 0.6, wyniki.map((x) => x.toFixed(2)).join(' '));
});

test('ściana z wypieku (oczko 16 m, zapis co pół metra), skośna do rastra: schodki pola nie uszkadzają szybkiego ślizgu', BEZ, async () => {
  const kat = 7 * DEG, c = Math.cos(kat), s = Math.sin(kat), dokladne = (luk, bok) => Math.max(-400, Math.min(400, (BURTA - bok) * c + luk * s));
  for (const klucz of ['atlas', 'jacht-tn']) {
    const { sc, g, b } = await scena(klucz);
    ustawRing(sc, { pole: rastruj({ wPoblizu: () => true, odstep: dokladne }, 16, 0.5), ...O });
    ustaw(g, { bok: BURTA - (bokOkretu(g) + 8) / c, kurs: kat / DEG, v: 400, vb: 12 });
    kroki(sc, 240, { naprzod: true, bokL: true });
    const r = doRingu(b.pos), d = dokladne(r.luk, r.bok);
    assert.ok(g.ring.styk.n > 0 && Math.abs(d - bokOkretu(g)) < 0.05 * (g.d.obrys.x1 - g.d.obrys.x0), `${klucz}: ${d.toFixed(0)} m od ściany`);
    assert.ok(Math.hypot(...v3(g)) > 380 && g.zerwLicz <= 0.002 * g.sz.a.length && g.wn.kadlub > 0.95, `${klucz}: belki ${g.zerwLicz}, kadłub ${g.wn.kadlub.toFixed(3)}`);
  }
});

test('dno kanału: wrak siada na nim i nie zapada się', BEZ, async () => {
  const { sc, g } = await scena('atlas', GLADKI, { kukly: ['bellator'] }), k = sc.kukly[0], b = k.model.bodies[0];
  ustaw(g, { luk: -6000 });
  k.dzialajacy = false;
  ustaw(k, { z: -2540 - k.d.obrys.z0 + 30 }); b.vel.z = -22; b.angVel.x = 0.02;
  let min = 1e9;
  kroki(sc, 240, {}, () => { min = Math.min(min, -skraj(k, (r) => -r.z)); });
  assert.ok(min > -2540.6 && k.ring.styk.zblizanie < 25, `najniżej ${(min + 2540).toFixed(2)} m od dna`);
  assert.deepEqual([k.zerwLicz, k.stan.licz.oderwane], [0, 0]);
  assert.ok(Math.abs(b.vel.z) < 4);
});

test('narożnik i słup 24 m zatrzymują dziób, choć rozstaw punktów jest większy niż słup', BEZ, async () => {
  const a = await scena('atlas', { ...GLADKI, naroznik: true });
  ustaw(a.g, { luk: 4000 - dziob(a.g) - 60, bok: 210, v: 200 });
  kroki(a.sc, 90);
  assert.ok(a.g.zerwLicz > 0 && nos(a.g) < 4000 + 60);
  // powoli, żeby kadłub został cały: słup nigdy nie stoi w bryle okrętu (mapa wysokości) głębiej niż na brzegu
  let stoi = 0;
  for (let bok = -150; bok <= 150; bok += 23) {
    const { sc, g, b } = await scena('atlas', { ...GLADKI, slup: true }), m = g.d.mapa, p = zRingu(3000, 0), q = [0, 0, 0];
    ustaw(g, { luk: 2988 - dziob(g) - 10, bok, v: 24 });
    kroki(sc, 600);
    g.model.doRamy(p.x, p.y, b.pos.z, q);
    let w = 0;
    for (const [dx, dy] of [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]]) { const i = Math.round((q[0] + dx - m.x0) / m.cell), j = Math.round((q[1] + dy - m.y0) / m.cell); if (i >= 0 && j >= 0 && i < m.W && j < m.H && Number.isFinite(m.top[j * m.W + i])) w++; }
    assert.ok(w < 5, `słup przy bok ${bok} stoi w kadłubie`);
    assert.equal(g.zerwLicz, 0);
    stoi += Math.abs(v3(g)[0]) < 3;
  }
  assert.ok(stoi >= 6, `zatrzymany w ${stoi} z 14 prób`);
});

test('obrót w ciasnym kanale: okręt klinuje się bez drgań, a stery i silniki go uwalniają', BEZ, async () => {
  // dwie ściany co 1300 m, Atlas ma 1700 m długości
  const sc = await scenaAi('atlas', [], { zderzenia: 'kruche' }), g = sc.gracz, b = g.model.bodies[0];
  sc.wnetrznosci.ustaw(true);
  ustawRing(sc, { pole: poleZPudel([{ c: [0, 650 + 450, 0], h: [13000, 450, 3000] }, { c: [0, -650 - 450, 0], h: [13000, 450, 3000] }]), ...O });
  ustaw(g, {});
  kroki(sc, 480, { prawo: true });
  const kat = kursW(g), m = { v: 0, w: 0 };
  assert.ok(kat < -30 && kat > -70, `zaklinowany pod ${kat.toFixed(0)}°`);
  kroki(sc, 120, { prawo: true }, () => { m.v = Math.max(m.v, Math.hypot(b.vel.x, b.vel.y)); m.w = Math.max(m.w, Math.abs(b.angVel.z)); });
  assert.ok(m.v < 2 && m.w < 0.01, `spokój w klinie ${JSON.stringify(m)}`);
  assert.ok(!g.zniszczony && g.wn.kadlub > 0.8);
  kroki(sc, 150, { lewo: true });
  assert.ok(kursW(g) > kat + 12, `obrót z powrotem: ${kat.toFixed(0)}° → ${kursW(g).toFixed(0)}°`);
  kroki(sc, 150, { naprzod: true, dopalacz: true });
  assert.ok(Math.hypot(b.vel.x, b.vel.y) > 150, 'odlatuje');
});

test('puszczony w ścianie: łagodnie na zewnątrz i bez szkody, a wolna część kadłuba zderza się od razu', BEZ, async () => {
  const { sc, g, b } = await scena();
  ustaw(g, { bok: BURTA - 0.6 * bokOkretu(g), v: 100 });
  sc.krok();
  assert.ok(g.ring.przepustki > 100, `przepustki ${g.ring.przepustki}`);
  let vb = 0;
  kroki(sc, 420, {}, () => { vb = Math.min(vb, v3(g)[1]); });
  assert.equal(g.ring.przepustki, 0);
  assert.ok(vb > -RING.wypycha.maks - 2 && v3(g)[1] > -8, `wychodzi ${vb.toFixed(0)} m/s, na końcu ${v3(g)[1].toFixed(1)}`);
  assert.deepEqual([g.zerwLicz, g.stan.licz.oderwane, g.zniszczony], [0, 0, false]);
  assert.ok(skraj(g, (r) => r.bok) < BURTA + 0.6 && v3(g)[0] > 60);
  // cały w bryle (środek ściany 900 m): zderzeń nie ma, wylatuje własnymi silnikami, potem ściana znów trzyma
  ustaw(g, { bok: BURTA + 430 });
  kroki(sc, 360, { bokP: true });
  assert.ok(doRingu(b.pos).bok < BURTA - bokOkretu(g) && g.ring.przepustki === 0 && g.zerwLicz === 0);
  ustaw(g, { bok: BURTA - bokOkretu(g) - 8, vb: 15 });
  kroki(sc, 90);
  assert.ok(skraj(g, (r) => r.bok) < BURTA + 0.6);
  // rufa w bryle, a dziób leci w bramę: przepustka rufy nie jest przepustką dziobu
  const s = await scena('atlas', { ...GLADKI, brama: true });
  ustaw(s.g, { luk: BRAMA - dziob(s.g) - 30, bok: BURTA - 0.8 * bokOkretu(s.g), v: 40 });
  kroki(s.sc, 90);
  assert.ok(skraj(s.g, (r) => (r.bok < BURTA - 5 ? r.luk : -1e9)) < BRAMA + 15);
});

test('tor, dok i skok: okręt prowadzony nie zderza się z ringiem, a po puszczeniu tak', BEZ, async () => {
  for (const kto of ['tor', 'dok', 'napęd']) {
    const { sc, g, b } = await scena('atlas', { ...GLADKI, brama: true });
    ustaw(g, { luk: BRAMA - dziob(g) - 30, v: 400 });
    if (kto === 'napęd') sc.naped = { przeszkody: [], wyj: { duch: true }, resetuj() {}, krok() { return { kinematyka: false, stery: null, kat: 0, duch: true }; }, migawka: () => null };
    // `duch` sceny czyta te same pola, które ustawia tor i dok; ich ruch sprawdzają `tor21Lot` i `dokOkretu`
    const ring = sc.ring.krok.bind(sc.ring);
    if (kto !== 'napęd') sc.ring.krok = (s) => ring(s, g);
    kroki(sc, 60);
    assert.ok(nos(g) > BRAMA + 250, `${kto}: przeszedł przez bramę`);
    assert.deepEqual([g.zerwLicz, g.ring?.styk.n ?? 0], [0, 0]);
    if (kto === 'napęd') { sc.naped.wyj.duch = false; sc.naped.krok = () => null; } else sc.ring.krok = ring;
    // puszczony z bramą w poprzek kadłuba: część w ścianie ma przepustkę, reszta nie rozrywa okrętu
    kroki(sc, 120);
    assert.ok(g.zerwLicz < 0.03 * g.sz.a.length && !g.zniszczony && skonczone(g), `${kto}: belki ${g.zerwLicz}`);
    ustaw(g, { luk: 0, bok: BURTA - bokOkretu(g) - 5, vb: 15 });
    kroki(sc, 60);
    assert.ok(skraj(g, (r) => r.bok) < BURTA + 0.6, `${kto}: ściana znów trzyma`);
  }
});

test('po drugiej stronie ringu, gdzie łuk przeskakuje z końca na początek, ściana trzyma dalej', BEZ, async () => {
  const obwod = 2 * Math.PI * O.r, { sc, g, b } = await scena(), l = [{ c: [-obwod / 2, BURTA + 450, 0], h: [9000, 450, 3000] }, { c: [obwod / 2, BURTA + 450, 0], h: [9000, 450, 3000] }];
  ustawRing(sc, { pole: poleZPudel(l), ...O });
  ustaw(g, { luk: obwod / 2 - 400, bok: BURTA - bokOkretu(g) - 5, v: 400, vb: 12 });
  let za = -1e9;
  kroki(sc, 180, { bokL: true }, () => { za = Math.max(za, skraj(g, (r) => r.bok) - BURTA); });
  assert.ok(doRingu(b.pos).luk < 0 && za < 3 && g.ring.styk.n > 0, `łuk ${doRingu(b.pos).luk.toFixed(0)}, za ścianą ${za.toFixed(1)}`);
  assert.deepEqual([g.zerwLicz, g.zniszczony], [0, false]);
});

test('przestawiony okręt nie „przelatuje” ściany między miejscami', BEZ, async () => {
  const { sc, g } = await scena('atlas', { ...GLADKI, brama: true });
  ustaw(g, { luk: 3000, v: 100 }); kroki(sc, 10);
  ustaw(g, { luk: 9000, v: 100 }); kroki(sc, 30);
  assert.deepEqual([g.zerwLicz, g.ring.przepustki, g.ring.styk.n], [0, 0, 0]);
  assert.ok(v3(g)[0] > 80);
});

test('okręt AI i wrak: kukła zatrzymuje się na ścianie, a rozbita dalej na nią wpada', BEZ, async () => {
  const { sc, g } = await scena('atlas', { ...GLADKI, brama: true }, { kukly: ['bellator'] }), k = sc.kukly[0];
  ustaw(g, { luk: -6000 });
  ustaw(k, { luk: BRAMA - dziob(k) - 5, v: 160 });
  kroki(sc, 60);
  assert.ok(k.ring && k.zerwLicz > 0 && Math.abs(predkoscWRingu(k.model.bodies[0].pos, k.model.bodies[0].vel)[0]) < 10 && doRingu(k.model.bodies[0].pos).luk < BRAMA);
  k.dzialajacy = false; k.zniszczony = true; k.wrakPowod = 'próba';
  ustaw(k, { luk: BRAMA - dziob(k) - 40, bok: 300, v: 220 });
  kroki(sc, 90);
  assert.ok(doRingu(k.model.bodies[0].pos).luk < BRAMA && skonczone(k));
  // okręt dodany w biegu ma punkty od razu
  const id = sc.dodajOkret('bellator', { ...zRingu(0, 0), kurs: 0 }), n = sc.okrety.find((o) => o.id === id);
  assert.ok(n.ring !== null);
  sc.reset({});
  assert.ok(sc.ring !== null && sc.gracz !== g && sc.gracz.ring.aktywny === false);
});

test('pocisk i wiązka giną na ścianie, a okręt przed ścianą zasłania ją', BEZ, async () => {
  const { sc, g } = await scena('atlas', { ...GLADKI, brama: true }), W = sc.walka;
  ustaw(g, { luk: -3000 }); sc.krok();
  const pocisk = (a, v, bron = 'special_yamato_cannon') => {
    const p = zRingu(a.luk, a.bok, a.z || 0), q = zRingu(a.luk + v[0] / 1000, a.bok + v[1] / 1000, (a.z || 0) + v[2] / 1000);
    return W.pociskZewnetrzny(bron, p.x, p.y, p.z, (q.x - p.x) * 1000, (q.y - p.y) * 1000, (q.z - p.z) * 1000, 0, 0, 0, 5, 0);
  };
  assert.ok(pocisk({ luk: BRAMA - 60, bok: 100 }, [6000, 0, 0]) >= 0);
  sc.krok();
  assert.equal(W.n, 0, 'pocisk zatrzymany');
  const T = W.trafienia, r = doRingu({ x: T[0], y: T[1], z: T[2] });
  assert.ok(W.nTrafien === 1 && T[10] === -1 && Math.abs(r.luk - BRAMA) < 0.6 && Math.abs(r.bok - 100) < 0.6);
  assert.ok(predkoscWRingu({ x: T[0], y: T[1] }, { x: T[3], y: T[4], z: T[5] })[0] < -0.99, 'normalna ku strzelcowi');
  const z = sc.ring.zd;
  assert.ok(sc.ring.nZd === 1 && z[1] === TYP_RINGU.POCISK && z[2] === -1 && W.licz.ring === 1);
  // tuż przy ścianie i od niej: leci
  pocisk({ luk: BRAMA - 0.2, bok: 0 }, [-6000, 0, 0]); sc.krok();
  assert.equal(W.n, 1); W._usun(0);
  // wiązka na 60 km: ukos przez cały pas ringu, brama po 9 km
  W.bron[0] = indeksBroni('laser_pd_mk1'); W.strzelec[0] = -1; W.rodzaj[0] = 2; W.rak[0] = -1; W.stronaP[0] = 0;
  const a = zRingu(BRAMA - 9000, 0, 40), b = zRingu(BRAMA + 51000, 0, 40);
  assert.ok(W._zderzenie(0, a.x, a.y, a.z, b.x, b.y, b.z));
  assert.ok(Math.abs(doRingu({ x: W._pkt[0], y: W._pkt[1], z: 0 }).luk - BRAMA) < 1);
  // okręt stoi przed bramą: trafia w okręt, nie w ścianę za nim
  ustaw(g, { luk: BRAMA - 1500 }); sc.krok();
  W.bron[0] = indeksBroni('special_yamato_cannon');
  const c = zRingu(BRAMA - 4000, 60, 0), d = zRingu(BRAMA + 1000, 60, 0), bylo = W.licz.ring;
  assert.ok(W._zderzenie(0, c.x, c.y, c.z, d.x, d.y, d.z));
  assert.ok(doRingu({ x: W._pkt[0], y: W._pkt[1], z: 0 }).luk < BRAMA - 1500 && W.licz.ring === bylo);
  // daleko od ringu pole nie jest pytane
  const pyt = sc.ring.pole.pytan;
  W._zderzenie(0, c.x + 1e5, c.y, 9e4, c.x + 1.1e5, c.y, 9e4);
  assert.equal(sc.ring.pole.pytan, pyt);
});

test('salwa rakiet w okręt za ścianą rozbija się o nią, bez ściany dolatuje', BEZ, async () => {
  for (const sciana of [true, false]) {
    const { sc, g } = await scena('atlas', GLADKI, { kukly: ['bellator'] }), k = sc.kukly[0], W = sc.walka;
    ustawRing(sc, sciana ? { pole: poleZPudel([{ c: [BRAMA + 10, 0, 0], h: [10, 9000, 4000] }]), ...O } : null);
    ustaw(g, { luk: BRAMA - 2500 }); ustaw(k, { luk: BRAMA + 1600, kurs: 85 });
    sc.krok();
    W.celeWskazane(g.id, [k.id]);
    assert.ok(W.salwaRakiet(g.id) > 0);
    kroki(sc, 700);
    const L = W.licz;
    assert.ok(L.rakWystrzelone > 10);
    assert.deepEqual([L.ring, L.rakKadlub], sciana ? [L.rakWystrzelone, 0] : [0, L.rakWystrzelone]);
    assert.equal(k.zerwLicz > 0, !sciana);
  }
});

test('migawka: iskry idą drogą par styku, zdarzenia raz, a lustro nie potrzebuje pola', BEZ, async () => {
  const { sc, g } = await scena('atlas', { ...GLADKI, brama: true }), lustro = await scenaAi('atlas', [], { lustro: true });
  ustaw(g, { luk: BRAMA - dziob(g) - 30, v: 300 });
  const nry = [], rodzaje = new Set();
  let slady = 0;
  const odbierz = () => { if (lustro.zdarzeniaRingu) for (let i = 0; i < lustro.zdarzeniaRingu.length; i += ZD_RINGU) { nry.push(lustro.zdarzeniaRingu[i]); rodzaje.add(lustro.zdarzeniaRingu[i + 1]); } };
  kroki(sc, 60, {}, () => {
    zastosujKrok(lustro, structuredClone(zbierzKrok(sc, 0))); odbierz();
    for (const p of lustro.pary) if (p.styk.nSladow) {
      slady += p.styk.nSladow;
      assert.ok(p.A === lustro.gracz && p.B === null);
      const s = p.styk.slady, r = doRingu({ x: s[0], y: s[1], z: s[2] }), w = predkoscWRingu({ x: s[0], y: s[1] }, { x: s[3], y: s[4], z: 0 });
      assert.ok(Math.abs(r.luk - BRAMA) < 80 && w[0] < -0.5 && s[6] === 0 && p.styk.nSladow * SLAD <= s.length, 'iskry od ściany ku okrętowi');
    }
    zastosujKrok(lustro, structuredClone(zbierzKrok(sc, 0, false))); odbierz();
  });
  assert.ok(slady > 20 && nry.length >= 3 && nry.length < 40, `śladów ${slady}, zdarzeń ${nry.length}`);
  assert.equal(new Set(nry).size, nry.length);
  assert.ok(rodzaje.has(TYP_RINGU.ZGNIOT));
  const Z = new Float64Array(ZD_RINGU); Z.set(sc.ring.zd.subarray(0, ZD_RINGU));
  assert.equal(Z[2], g.id);
  // długi postój przy ścianie nie zasypuje strony zdarzeniami
  kroki(sc, 120); let ile = 0;
  kroki(sc, 120, {}, () => { ile += sc.ring.nZd; });
  assert.equal(ile, 0);
});

test('ten sam przebieg daje ten sam wynik, także z polem bez wersji zbiorczych', BEZ, async () => {
  const lot = async (zbiorcze) => {
    const { sc, g, b } = await scena('jacht-tn', { wneki: true, brama: true }, { zbiorcze });
    ustaw(g, { luk: BRAMA - 1500, bok: 900, kurs: 25, v: 420 });
    kroki(sc, 240, { naprzod: true });
    return [b.pos.x, b.pos.y, b.pos.z, b.vel.x, b.vel.y, b.angVel.z, g.zerwLicz, g.stan.licz.oderwane, g.model.bodies.length, sc.ring.licz.zgniecione];
  };
  const a = await lot(true);
  assert.ok(a[6] > 0);
  assert.deepEqual(await lot(true), a);
  assert.deepEqual(await lot(false), a);
});

test('krok przy ścianie i na środku kanału nie alokuje w stanie ustalonym', BEZ, async () => {
  // jedna płaska ściana: mierzy się rdzeń, nie pole
  const { sc, g } = await scena(), lico = { blad: 0, wPoblizu: () => true, odstep: () => 400,
    odstepy(P, n, D) { for (let i = 0; i < n; i++) D[i] = Math.min(400, BURTA - P[i * 3 + 1]); },
    odstepyN(P, n, D, N) { for (let i = 0; i < n; i++) { D[i] = Math.min(400, BURTA - P[i * 3 + 1]); N[i * 3] = 0; N[i * 3 + 1] = -1; N[i * 3 + 2] = 0; } } };
  ustawRing(sc, { pole: lico, ...O });
  ustaw(g, { bok: BURTA - bokOkretu(g) - 4 });
  kroki(sc, 200, { bokL: true });
  assert.ok(g.ring.styk.n > 0);
  const krok = () => sc.ring.krok(sc, null), W = sc.walka, S = sc.ring.seg, p = zRingu(0, 0), q = zRingu(60, 0);
  const strzal = () => { S[0] = p.x; S[1] = p.y; S[2] = 0; S[3] = q.x; S[4] = q.y; S[5] = 0; sc.ring.odcinek(W, 0, 1); };
  const naKrok = async (f, n, prog, opis) => { for (let i = 0; i < 3000; i++) f(); const a = await untilSteady(() => allocatedBytes(f, n) / n, (v) => v < prog, { warm: () => { for (let i = 0; i < 2000; i++) f(); } }); assert.ok(a < prog, `${opis}: ${a.toFixed(0)} B`); };
  await naKrok(krok, 500, 500, 'styk');
  await naKrok(strzal, 4000, 400, 'pocisk');
  ustaw(g, {}); sc.krok();
  await naKrok(krok, 2000, 200, 'środek kanału');
});

test('pusty ring wyłącza zderzenia, a okręty tracą kotwice', BEZ, async () => {
  const { sc, g, b } = await scena('jacht-tn', { ...GLADKI, brama: true });
  assert.equal(ustawRing(sc, null), false);
  assert.ok(sc.ring === null && g.ring === null);
  ustaw(g, { luk: BRAMA - dziob(g) - 30, v: 300 });
  kroki(sc, 90);
  assert.ok(doRingu(b.pos).luk > BRAMA && g.zerwLicz === 0);
  assert.equal(zbierzKrok(sc, 0).ring, null);
});

test('granice prędkości: od otarcia do wraku rośnie zgniot, Atlas ginie najwcześniej grubo ponad 500 m/s', DLUGIE, async (t) => {
  for (const klucz of ['atlas', 'supercapital-tn', 'supercapital-mars', 'jacht-tn', 'bellator']) {
    let bylo = -1; const wiersz = [];
    for (const v of [20, 50, 90, 150, 300, 500, 1000]) {
      const { sc, g } = await scena(klucz, { ...GLADKI, brama: true });
      ustaw(g, { luk: BRAMA - dziob(g) - 40, v });
      kroki(sc, 180);
      wiersz.push(`${v}: ${g.dmax.toFixed(0)} m, ${g.zerwLicz} b, ${g.stan.licz.oderwane} pł, kadłub ${g.wn.kadlub.toFixed(2)}`);
      if (v === 20) assert.deepEqual([g.zerwLicz, g.stan.licz.oderwane], [0, 0]);
      assert.ok(g.stan.licz.oderwane + g.zerwLicz >= bylo * 0.8, `${klucz} ${v}`); bylo = g.stan.licz.oderwane + g.zerwLicz;
      if (/^(atlas|super)/.test(klucz) && v <= 500) assert.ok(!g.zniszczony, `${klucz} ${v}: ${g.wrakPowod}`);
      assert.ok(doRingu(g.model.bodies[0].pos).luk < BRAMA && skonczone(g));
    }
    t.diagnostic(`${klucz} — ${wiersz.join(' | ')}`);
  }
});

test('koszt: jeden okręt przy ścianie do 0,15 ms, dziesięć w kanale do 0,6 ms na krok', { ...WYDAJNOSC, skip: BEZ.skip || WYDAJNOSC.skip }, async (t) => {
  const { sc, g } = await scena();
  const mierz = (n) => { const cz = []; for (let i = 0; i < n; i++) { const a = performance.now(); sc.ring.krok(sc, null); cz.push(performance.now() - a); } cz.sort((x, y) => x - y); return cz[n >> 1]; };
  ustaw(g, { bok: BURTA - bokOkretu(g) - 4 });
  kroki(sc, 300, { bokL: true });
  const jeden = Math.min(mierz(500), mierz(500), mierz(500));
  for (let i = 0; i < 9; i++) sc.dodajOkret('bellator', { ...zRingu(1200 * (i - 4), i % 2 ? 1280 : -1280), kurs: zRingu(0).kurs });
  for (const k of sc.kukly) k.dzialajacy = false;
  kroki(sc, 60, { bokL: true });
  const dziesiec = Math.min(mierz(500), mierz(500), mierz(500));
  t.diagnostic(`1 okręt ${jeden.toFixed(3)} ms, 10 okrętów ${dziesiec.toFixed(3)} ms`);
  assert.ok(jeden < 0.15 && dziesiec < 0.6);
});
