// Demo statków 3D: gładki obraz (dema/statki-3d/fizyka/gladko.js) i warianty styku (fizyka/styk.js).
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = globalThis.window || {};
const G = await import('../dema/statki-3d/fizyka/gladko.js');
const STYK = await import('../dema/statki-3d/fizyka/styk.js');
const { utworzCialoOkretu, krokCial } = await import('../dema/statki-3d/fizyka/cialo.js');
const { bodyRotation } = await import('../src/game/beamBand3D.js');
const { HullBodies } = await import('../src/game/hullBodies.js');

const poza = (x, y, kat) => ({ ...G.rekordPozy(), zywe: 1, c: Math.cos(kat), s: Math.sin(kat), tx: x, ty: y, x, y, kat });

test('gładko: macierz z kwaternionu = bodyRotation silnika', () => {
  const q = { x: 0.3, y: -0.5, z: 0.2, w: 0.78 };
  const l = Math.hypot(q.x, q.y, q.z, q.w); for (const k in q) q[k] /= l;
  const a = bodyRotation(q, new Float64Array(9)), b = G.macierzKwat(q.x, q.y, q.z, q.w, new Float64Array(9));
  for (let i = 0; i < 9; i++) assert.ok(Math.abs(a[i] - b[i]) < 1e-12);
});

test('gładko: pozy obrazu — FIR2 i interpolacja (α = 0 → S_{N−1}, α = 1 → S_N), skala w (c, s)', () => {
  // ruch jednostajny: P_{N−2} = 0, P_{N−1} = 10, P_N = 20 → S_{N−1} = 5, S_N = 15
  const st = { liczbaCial: 1, ciala: [poza(20, 0, 0.02)], cialaPrzed: [poza(10, 0, 0.01)], cialaPrzed2: [poza(0, 0, 0)] };
  const out = { liczbaCial: 0, ciala: [] };
  G.pozyGladkie(st, 0, 1, out); assert.ok(Math.abs(out.ciala[0].tx - 5) < 1e-9);
  G.pozyGladkie(st, 1, 1, out); assert.ok(Math.abs(out.ciala[0].tx - 15) < 1e-9);
  G.pozyGladkie(st, 0.5, 2, out);
  assert.ok(Math.abs(out.ciala[0].tx - 10) < 1e-9);
  assert.ok(Math.abs(Math.hypot(out.ciala[0].c, out.ciala[0].s) - 2) < 1e-9, 'skala okrętu w (c, s)');
  assert.ok(Math.abs(out.ciala[0].kat - 0.01) < 1e-6);
  // bez historii (ciało bez kroku) — poza bieżąca
  const st2 = { liczbaCial: 1, ciala: [poza(7, 3, 0.4)], cialaPrzed: [], cialaPrzed2: [] };
  G.pozyGladkie(st2, 0.3, 1, out);
  assert.ok(Math.abs(out.ciala[0].tx - 7) < 1e-9 && Math.abs(out.ciala[0].ty - 3) < 1e-9);
});

test('gładko: historia wgnieceń — FIR3 gasi drganie naprzemienne, wzrost idzie z opóźnieniem jednego kroku', () => {
  const N = 2, h = new G.HistoriaWgniecen(N);
  const st = { przesun: new Float32Array(N * 2), cialo: new Int16Array(N) };
  const out = new Float32Array(N * 2);
  for (let k = 0; k < 8; k++) {
    st.przesun[0] = k % 2 ? 4 : -4;       // komórka 0: drganie ±4 j. co krok
    st.przesun[2] = k;                     // komórka 1: wgniecenie rośnie 1 j. na krok
    h.zapisz(st, true);
  }
  for (const a of [0, 0.25, 0.5, 1]) {
    h.mieszaj(a, out, st);
    assert.ok(Math.abs(out[0]) < 1e-6, `drganie po filtrze przy α = ${a}: ${out[0]}`);
    assert.ok(Math.abs(out[2] - (5 + a)) < 1e-6, `wzrost: ${out[2]} przy α = ${a}`);
  }
  // komórka, która zmieniła ciało w historii — wartość bieżąca
  st.cialo[1] = 3; st.przesun[2] = 42; h.zapisz(st, true); h.mieszaj(0.5, out, st);
  assert.equal(out[2], 42);
});

test('gładko: śmierć komórki w kroku dostaje czas t_{N−1} − 1/120 i pozę ½ (P_{N−1} + P_{N−2}) właściciela', () => {
  const a = utworzCialoOkretu({ x: 0, y: 900, kat: -Math.PI / 2 });
  const c = utworzCialoOkretu({ x: 0, y: 0, kat: 0 });
  a.gladko = true; c.gladko = true;
  // taran 800 j/s — pierwsze śmierci komórek celu w styku
  const sc = c.siatka, sa = a.siatka;
  a.zwolnij();
  const b = utworzCialoOkretu({ x: 0, y: sc.Y0 + sc.ny * sc.cs + sa.X0 + sa.nx * sa.cs + 3, kat: -Math.PI / 2 });
  b.gladko = true; b.okret.vy = 800;
  let zbadane = 0;
  for (let k = 0; k < 40 && !zbadane; k++) {
    krokCial([b, c], 1 / 60);
    const st = c.stan();
    for (let j = 0; j < st.liczbaNowych; j++) {
      const kom = st.noweSmierci[j];
      assert.ok(Math.abs(st.smierc[kom * 4] - (st.czasPrzed - 0.5 / 60)) < 1e-6, 'czas śmierci w bazie zegara obrazu');
      const p1 = st.cialaPrzed[0], p2 = st.cialaPrzed2[0];
      assert.ok(Math.abs(st.smiercPoza[kom * 4 + 2] - (p1.tx + p2.tx) / 2) < 1e-3, 'poza śmierci = średnia dwóch póz');
      zbadane++;
    }
  }
  assert.ok(zbadane > 0, 'taran zabił komórki celu');
  b.zwolnij(); c.zwolnij();
});

test('styk: warianty nadpisują konfigurację silnika i wracają do nastaw gry', () => {
  HullBodies.init();
  const cfg = HullBodies.engine.config;
  const gra = STYK.nastawyGry();
  assert.equal(STYK.ustawStyk('taran'), 'taran');
  assert.equal(cfg.globalBreakMul, 0.35);
  assert.equal(STYK.ustawStyk('miekki'), 'miekki');
  assert.equal(cfg.restitution, 0);
  assert.equal(cfg.globalBreakMul, gra.globalBreakMul);
  assert.equal(STYK.ustawStyk('gra'), 'gra');
  for (const k of Object.keys(gra)) assert.equal(cfg[k], gra[k], k);
  assert.equal(STYK.ustawStyk('nieznany'), 'gra');
});

test('styk: pilot NPC hamuje dryf (≤ decel) i obrót; taranujący czeka na styk', () => {
  const c = utworzCialoOkretu({ x: 0, y: 0 });
  c.okret.vx = 300; c.okret.angVel = 0.2;
  const p = STYK.pilotNpc(c);
  p.krok(1 / 60);
  const v = Math.hypot(c.okret.vx, c.okret.vy);
  assert.ok(Math.abs(300 - v - 400 / 60) < 1e-9, `hamowanie decel: ${300 - v}`);
  assert.ok(c.okret.angVel < 0.2);
  const t = STYK.pilotNpc(c, { czekajNaStyk: true });
  c.okret.vx = 300; t.krok(1 / 60, false);
  assert.equal(c.okret.vx, 300);
  t.krok(1 / 60, true);
  assert.ok(c.okret.vx < 300);
  // poStyku: trzyma prędkość przez cały styk, hamuje dopiero po `cisza` krokach bez styku (albo `limit` po pierwszym)
  const q = STYK.pilotNpc(c, { poStyku: true, cisza: 3, limit: 10 });
  c.okret.vx = 300;
  for (let i = 0; i < 5; i++) q.krok(1 / 60, false);
  for (let i = 0; i < 4; i++) q.krok(1 / 60, true);
  q.krok(1 / 60, false); q.krok(1 / 60, false);
  assert.equal(c.okret.vx, 300, 'w styku i tuż po nim bez hamowania');
  q.krok(1 / 60, false);
  assert.ok(c.okret.vx < 300, 'po ciszy hamuje');
  const r = STYK.pilotNpc(c, { poStyku: true, cisza: 3, limit: 10 });
  c.okret.vx = 300;
  for (let i = 0; i < 9; i++) r.krok(1 / 60, true);
  assert.equal(c.okret.vx, 300);
  r.krok(1 / 60, true);
  assert.ok(c.okret.vx < 300, 'najpóźniej po limicie');
  c.zwolnij();
});
