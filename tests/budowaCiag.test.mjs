// Ciąg budowy jednego domu: podział siatki (`wyposazenieDomu.js`) i plan (`ciagBudowy.js`) na prawdziwym modelu z bliska.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rozpakujTnm } from '../dema/budowa-miasta/paczkaTn.js';
import { podzielDom } from '../src/game/cityBuilder/wyposazenieDomu.js';
import { CIAG, autoCiagu, dronCiagu, dzwigCiagu, elementCiagu, etapCiagu, ileRury, kontenerCiagu, pozaElementu, probaCiagu, prostyPostoj, robotCiagu, ulozCiag, zwojCiagu } from '../src/game/cityBuilder/ciagBudowy.js';

const wczytaj = async (n) => {
  const k = new URL('../dema/budynki-miasta/tn2/', import.meta.url), b = readFileSync(new URL(`${n}-blisko.tnm`, k)), r = JSON.parse(readFileSync(new URL(`${n}.json`, k), 'utf8'));
  const M = await rozpakujTnm(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  return { M, r, P: podzielDom({ pos: M.pos, rola: (i) => M.fl[7 * i + 2], idx: M.idx, paleta: r.paleta, h0: r.h0, hp: r.hp, kondygnacje: r.kondygnacje }) };
};
const { M, r, P } = await wczytaj('tn-pz-32-n-z2');
const plan = (o = {}) => ulozCiag({ podzial: P, druk: 9.6, h0: r.h0, hp: r.hp, kondygnacje: r.kondygnacje, ziarno: 3, ...o });
const C = plan(), E = P.obrys, krok = (f, dt = 0.05) => { for (let t = C.t.wjazd - 1; t <= C.t.koniec + 1; t += dt) f(t); };

test('podział: każdy trójkąt w jednym miejscu, konstrukcja z otworami, wyposażenie jak w prawdziwym domu', () => {
  const ile = new Uint8Array(M.idx.length / 3);
  for (const t of P.konstrukcja) ile[t]++;
  for (const e of P.elementy) for (const t of e.tri) ile[t]++;
  assert.ok(ile.every((v) => v === 1));
  const n = {}; for (const e of P.elementy) n[e.rodzaj] = (n[e.rodzaj] || 0) + 1;
  assert.ok(n.okno >= 60 && n.balustrada === 20 && n.drzwi === 1 && n.panel === 3 && n.urzadzenie === 2 && n.meble > 10 && n.lampa >= 10, JSON.stringify(n));
  // szyby i ramy okien nie zostają w konstrukcji, a strop i czoło balkonu — tak
  const role = new Set(Array.from(P.konstrukcja, (t) => r.paleta[Math.round(M.fl[7 * M.idx[3 * t] + 2]) % 32]));
  assert.ok(!role.has('okno') && !role.has('drzwi') && !role.has('urzadzenia') && role.has('okladzina') && role.has('dach') && role.has('wneka'), [...role].join());
  for (const e of P.elementy) assert.ok(Math.max(...e.b) <= 6.7, `${e.rodzaj} ${e.b.map((v) => v.toFixed(1))} nie mieści się w kontenerze`);
});

test('inne domy przy ulicy też się dzielą', async () => {
  for (const n of ['tn-pz-24-n-z1', 'tn-sz-32-d-z1', 'tn-pz-44-n-z1']) {
    const { P: p, r: q } = await wczytaj(n), okna = p.elementy.filter((e) => e.rodzaj === 'okno').length;
    assert.ok(okna >= q.kondygnacje * 4 && p.konstrukcja.length > 1500, `${n}: ${okna} okien`);
    ulozCiag({ podzial: p, druk: 9, h0: q.h0, hp: q.hp, kondygnacje: q.kondygnacje });
  }
});

test('plan: około minuty, etapy po kolei, drukarka nie czeka', () => {
  const T = C.t;
  assert.ok(T.koniec > 50 && T.koniec < 78, `${T.koniec.toFixed(1)} s`);
  assert.ok(T.wjazd < 0 && T.postawiony < T.otwarty && T.otwarty <= T.start && T.start >= C.druk && T.zmontowane < T.proba && T.wroc < T.sklada && T.zlozony < T.zabrany && T.zabrany < T.koniec);
  assert.ok(T.poProbie - T.proba >= 3.5 && T.poProbie - T.proba <= 5 + 1e-9);
  assert.deepEqual([1, C.druk + 0.5, 25, T.proba + 1, T.koniec - 1, T.koniec + 1].map((t) => etapCiagu(C, t)), ['druk', 'kontener', 'montaż', 'próba prądu', 'odjazd', 'gotowe']);
  for (const z of C.zadania) assert.ok(z.t0 >= T.start - 1e-6 && z.t3 <= T.zmontowane + 1e-6 && z.t0 < z.t1 && z.t1 < z.t2 && z.t2 < z.t3);
});

test('kolejność: instalacja piętra przed jego oknami, meble przed balustradą, dach na końcu', () => {
  for (let f = 0; f < C.kondygnacje; f++) {
    const inst = Math.max(...C.zwoje.filter((z) => z.pietro === f).map((z) => z.zad.t3)), okna = C.elementy.filter((e) => e.rodzaj === 'okno' && e.pietro === f).map((e) => e.zad.t3);
    assert.ok(Math.min(...okna) > inst, `piętro ${f}: okno przed instalacją`);
  }
  for (const b of C.elementy.filter((e) => e.rodzaj === 'balustrada')) for (const m of C.elementy.filter((e) => e.rodzaj === 'meble' && e.strona === b.strona && e.pietro === b.pietro && Math.abs(e.s[0] - b.s[0]) < 1.5)) assert.ok(m.zad.t2 < b.zad.t3, 'meble wchodzą na balkon przed balustradą');
  const dach = Math.min(...C.elementy.filter((e) => e.strona === 'dach').map((e) => e.zad.t0)), okno = Math.max(...C.elementy.filter((e) => e.rodzaj === 'okno').map((e) => e.zad.t0));
  assert.ok(dach > okno);
});

test('element: z kontenera na swoje miejsce bez skoku, zawsze przy swoim dronie, na końcu co do milimetra', () => {
  const e = { p: [0, 0, 0] }, d = { p: [0, 0, 0] }, dt = 0.02;
  C.elementy.forEach((el, i) => {
    let p = null, widac = false;
    for (let t = el.zad.t0 - 1; t < el.zad.t3 + 0.1; t += dt) {
      elementCiagu(C, i, t, e);
      if (p && widac && e.widac) { const v = Math.hypot(e.p[0] - p[0], e.p[1] - p[1], e.p[2] - p[2]) / dt; assert.ok(v < 75, `${el.rodzaj}: skok ${v.toFixed(0)} m/s przy ${(t - el.zad.t0).toFixed(2)}`); }
      if (e.stan === 1 && t > el.zad.t1 + 0.05) { dronCiagu(C, el.zad.dron, t, d); assert.equal(d.nosi, el.zad.nr); assert.ok(Math.hypot(e.p[0] - d.p[0], e.p[1] - d.p[1], e.p[2] - d.p[2]) < Math.max(...el.b) / 2 + 1.8, 'dron przy elemencie'); }
      p = [...e.p]; widac = e.widac;
    }
    assert.ok(e.stan === 2 && e.yaw === 0 && e.plasko === 0 && e.rozlozenie === 1 && el.s.every((v, a) => v === e.p[a]));
  });
});

test('nikt nie leci przez ścianę: do środka tylko prostopadle przez własny otwór, gdziekolwiek stanie kontener', () => {
  for (const x of [null, 14, -13]) przezOtwory(x === null ? C : plan({ postoj: prostyPostoj(x, E.y0 - 3.4, { slupy: [x - 6, x + 24] }) }));
});
function przezOtwory(C) {
  const p = [0, 0, 0], wBryle = (q) => q[0] > E.x0 + 0.05 && q[0] < E.x1 - 0.05 && q[1] > E.y0 + 0.05 && q[1] < E.y1 - 0.05 && q[2] < E.z;
  for (const z of C.zadania) {
    const n = z.T.p.length / 3, K = [0, 1, 2].map((a) => z.T.p[3 * (n - 1) + a]);
    for (let k = 0; k < n; k++) {
      for (let a = 0; a < 3; a++) p[a] = z.T.p[3 * k + a];
      if (!wBryle(p)) continue;
      const otwor = z.zwoj !== undefined ? C.elementy.find((e) => e.s === C.zwoje[z.zwoj].otwor) : z, bok = z.n[0] ? 1 : 0;
      assert.ok(Math.abs(p[bok] - otwor.s[bok]) < Math.max(otwor.b[bok] / 2, 0.6) + 0.3 && Math.abs(p[2] - K[2]) < 0.9, `${z.rodzaj} ${z.strona} przez ścianę w ${p.map((v) => v.toFixed(1))}`);
    }
  }
}

test('drony: 20, bez skoków, prawie nigdy bliżej niż pół metra', () => {
  const p = Array.from({ length: C.dronow }, () => ({ p: [0, 0, 0] })), by = Array.from({ length: C.dronow }, () => null);
  let blisko = 0, par = 0;
  assert.ok(C.dronow >= 12 && C.dronow <= 20);
  krok((t) => {
    p.forEach((d, j) => { dronCiagu(C, j, t, d); if (by[j] && d.widac && by[j][3]) assert.ok(Math.hypot(d.p[0] - by[j][0], d.p[1] - by[j][1], d.p[2] - by[j][2]) < 3.2, `dron ${j} skacze przy ${t.toFixed(2)}`); by[j] = [...d.p, d.widac]; });
    for (let a = 0; a < p.length; a++) for (let b = a + 1; b < p.length; b++) if (p[a].leci > 0.5 && p[b].leci > 0.5) { par++; if (Math.hypot(p[a].p[0] - p[b].p[0], p[a].p[1] - p[b].p[1], p[a].p[2] - p[b].p[2]) < 0.5) blisko++; }
  });
  assert.ok(blisko < 0.0015 * par, `${blisko} z ${par}`);
});

test('kontener, ciężarówka, dźwigowy, roboty i rury jadą bez skoków', () => {
  const stare = {};
  const bez = (n, p, widac, maks) => { const s = stare[n]; if (s && s.widac && widac) { const d = Math.hypot(...p.map((v, i) => v - s.p[i])); assert.ok(d < maks, `${n}: ${d.toFixed(2)} m w kroku`); } stare[n] = { p: [...p], widac }; };
  let otwarty = 0, wDzwigu = 0;
  krok((t) => {
    const k = kontenerCiagu(C, t), a = autoCiagu(C, t), d = dzwigCiagu(C, t);
    bez('kontener', [k.x, k.y, k.z], k.widac, 2.6); bez('auto', [a.x, a.y], a.widac, 2.6); bez('dźwig', [d.x, d.y, d.zHak], d.widac, 2.8);
    if (k.otwarcie > 0.99) otwarty++; if (k.wDzwigu) { wDzwigu++; assert.ok(Math.abs(d.x - k.x) < 1e-6 && Math.abs(d.y - k.y) < 1e-6 && d.hak === 1, 'dźwigowy trzyma kontener'); }
    for (const i of [0, 1]) { const q = robotCiagu(C, i, t); bez('robot' + i, q.p, q.widac, 0.6); }
  });
  assert.ok(otwarty > 200 && wDzwigu > 60);
  for (const q of C.rury) { assert.ok(ileRury(q, q.t0) === 0 && ileRury(q, q.t1) === 1 && q.t1 < C.t.zmontowane); for (const v of [q.a, q.b]) assert.ok(v[0] > E.x0 && v[0] < E.x1 && v[1] > E.y0 && v[1] < E.y1 && v[2] < E.z, 'rura w domu'); }
  assert.equal(zwojCiagu(C, 0, C.t.koniec).widac, false);
});

test('plan zależy tylko od wejścia: ten sam dom i ziarno dają to samo, a pytanie o dawną chwilę nic nie psuje', () => {
  const D = plan(), a = { p: [0, 0, 0] }, b = { p: [0, 0, 0] };
  elementCiagu(D, 5, 40, b); dronCiagu(D, 3, 50); elementCiagu(D, 5, 17.3, b); elementCiagu(C, 5, 17.3, a);
  assert.deepEqual(a, b);
  assert.ok(Number.isNaN(probaCiagu(C, C.t.proba - 0.1)) && probaCiagu(C, C.t.proba) === 0 && Number.isNaN(probaCiagu(C, C.t.poProbie + 0.1)));
  assert.equal(CIAG.wersja, 1);
});

test('poza: w domu tożsamość, w kontenerze płasko i w jego obrysie, obrót bez odbicia', () => {
  const m = new Float64Array(12), K = C.kontener;
  C.elementy.forEach((e, i) => {
    assert.equal(pozaElementu(C, i, e.zad.t3 + 1, m), 2);
    [1, 0, 0, 0, 1, 0, 0, 0, 1, ...e.s].forEach((v, k) => assert.ok(Math.abs(m[k] - v) < 1e-9, `${e.rodzaj} ${k}: ${m[k]}`));
    assert.equal(pozaElementu(C, i, Math.min(e.zad.t0, C.t.start) - 0.01, m), 0);
    const pol = [0, 1, 2].map((r) => (Math.abs(m[3 * r]) * e.b[0] + Math.abs(m[3 * r + 1]) * e.b[1] + Math.abs(m[3 * r + 2]) * e.b[2]) / 2);
    assert.ok(Math.abs(m[9] - K.x) + pol[0] < K.dl / 2 + 0.1 && Math.abs(m[10] - K.y) + pol[1] < K.sz / 2 + 0.05 && pol[2] < 0.4, `${e.rodzaj} ${e.strona}: ${pol.map((v) => v.toFixed(2))}`);
    const det = m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
    assert.ok(det > 0, 'bez odbicia');
  });
});

test('dźwigowy czeka tam, gdzie nie ma latarni, i nie stoi na kontenerze', () => {
  for (const [x, slupy] of [[-5, [0, -30]], [-13, [-8, -38]], [14, [8, 38]]]) {
    const D = plan({ postoj: prostyPostoj(x, E.y0 - 3.4, { slupy }) }), od = Math.min(D.czeka, x), dokad = Math.max(D.czeka, x);
    assert.ok(Math.abs(D.czeka - x) > 7.5 && slupy.every((v) => v < od - 3.8 || v > dokad + 3.8), `${x}: czeka w ${D.czeka}`);
  }
});
