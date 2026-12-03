// Generator statków 3D — złom STYLU 6 (domyślny; `?zlom=6`): to, co się ODRYWA, leci w próżni w pełnym 3D — prędkość
// komórki w chwili oderwania + wyrzut z pełnej bryły kąta (także w górę i w dół od płaszczyzny gry), wielkość z energii
// zderzenia i odwrotnie do wielkości kawałka, koziołkowanie wokół trzech osi, ruch jednostajny (bez odrzutu, rozchylenia
// i wygaszania). Arkusze nadmiaru odrywają się od razu jako bryły (świat, nie układ ofiary). Fizyka zderzeń bez zmian;
// styl 5 co do bitu jak przed rundą 6 (odcisk). Testy w Node, bez GPU i bez czasu ściany; fizyka z ziarnem.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

import { utworzCialoOkretu, krokCial } from '../dema/statki-3d/fizyka/cialo.js';
import { zapiszKomorki } from '../dema/statki-3d/fizyka/zgniot.js';
import { ZlomOkretu, LOS, WIERSZE_ZLOMU, WIERSZE_BRYLY, NASTAWY_ZLOMU } from '../dema/statki-3d/fizyka/zlom.js';
import * as STYK from '../dema/statki-3d/fizyka/styk.js';

function zZiarnem(s, fn) {
  const orig = Math.random;
  let a = s >>> 0;
  Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try { return fn(); } finally { Math.random = orig; }
}

/** Odcisk: los, CAŁY bufor złomu (wiersze 0–11), tabela brył, wiersz 3 stanu. */
function odcisk(z, st) {
  const h = createHash('sha256'), N = z.N;
  const tz = new Float32Array(N * WIERSZE_ZLOMU * 4); z.zapiszZlom(tz, 0);
  const tb = new Float32Array(z.M * WIERSZE_BRYLY * 4); z.zapiszBryly(tb);
  const out = new Float32Array(N * 16), tmp = new Float32Array(2 * N), w3 = new Float32Array(N * 4);
  zapiszKomorki(st, out, 0, tmp);
  for (let k = 0; k < N; k++) for (let j = 0; j < 4; j++) w3[k * 4 + j] = out[k * 16 + 12 + j];
  for (const a of [z.los, tz, tb, w3]) h.update(Buffer.from(a.buffer, a.byteOffset, a.byteLength));
  return h.digest('hex').slice(0, 16);
}

function taran(v, kroki, styk, styl) {
  STYK.ustawStyk(styk);
  const a = utworzCialoOkretu({ x: 0, y: 0, kat: 0 }); const s = a.siatka;
  const b = utworzCialoOkretu({ x: 0, y: s.Y0 + s.ny * s.cs + s.X0 + s.nx * s.cs + 3, kat: -Math.PI / 2 }); b.okret.vy = v;
  const za = new ZlomOkretu({ siatka: s, styl }), zb = new ZlomOkretu({ siatka: s, bazaBryl: 512, styl });
  let sa = a.stan(), sb = b.stan();
  for (let i = 0; i < kroki; i++) { krokCial([a, b]); sa = a.stan(); sb = b.stan(); za.aktualizuj(sa); zb.aktualizuj(sb); }
  STYK.ustawStyk('gra');
  return { a, b, sa, sb, za, zb, s };
}

test('styl 5 (?zlom=5): losy, cały bufor złomu, tabela brył i wiersz 3 co do bitu jak przed rundą 6 (odcisk zapisany przed zmianą)', () => {
  // wzorzec: .tmp/statki-3d/zar-iskry-zlom/narz/odcisk5.mjs na zlom.js sprzed rundy 6 (ten sam przebieg i ziarna)
  const W = { trafienie: '26308102f4007f4d', taran800: '469ec562959e661c/fe1e2284500040d6', taran300: '201aeda1b98e78d5/0b34749ff64ce7cf' };
  const wyn = {};
  zZiarnem(11, () => {
    const c = utworzCialoOkretu({ x: 0, y: 3000, kat: 0 }); const z = new ZlomOkretu({ siatka: c.siatka, styl: 5 });
    let st = c.stan(); c.traf(100, 3040, 'yamato', { sonda: 12 }); st = c.stan(); z.aktualizuj(st);
    for (let i = 0; i < 20; i++) { krokCial([c]); st = c.stan(); z.aktualizuj(st); }
    wyn.trafienie = odcisk(z, st); c.zwolnij();
  });
  for (const [nazwa, v, kroki, styk] of [['taran800', 800, 160, 'taran'], ['taran300', 300, 200, 'banan']]) {
    zZiarnem(23, () => { const r = taran(v, kroki, styk, 5); wyn[nazwa] = odcisk(r.za, r.sa) + '/' + odcisk(r.zb, r.sb); r.a.zwolnij(); r.b.zwolnij(); });
  }
  assert.deepEqual(wyn, W);
});

test('styl 6: klasa liczy jak styl 5 (styl = 5, lot3d); fizyka bez zmian — te same zgniecione komórki co styl 5', () => {
  const z6 = new ZlomOkretu({ siatka: { nx: 4, ny: 4, cs: 15, X0: 0, Y0: 0 }, styl: 6 });
  assert.equal(z6.styl, 5); assert.equal(z6.lot3d, true);
  assert.equal(new ZlomOkretu({ siatka: { nx: 4, ny: 4, cs: 15, X0: 0, Y0: 0 }, styl: 5 }).lot3d, false);
  const r5 = zZiarnem(23, () => taran(800, 160, 'taran', 5));
  const r6 = zZiarnem(23, () => taran(800, 160, 'taran', 6));
  const zg = (z) => { const w = []; for (let k = 0; k < z.N; k++) if (z.los[k] === LOS.ZLOM || z.los[k] === LOS.BRYLA_ZE_ZLOMU || z.zNadmiaru[k]) w.push(k); return w; };
  assert.deepEqual(zg(r6.za), zg(r5.za));
  assert.deepEqual(zg(r6.zb), zg(r5.zb));
  // stan ciał (fizyka) identyczny
  assert.deepEqual(Array.from(r6.sa.cialo), Array.from(r5.sa.cialo));
  assert.deepEqual(Array.from(r6.sb.przesun), Array.from(r5.sb.przesun));
  for (const r of [r5, r6]) { r.a.zwolnij(); r.b.zwolnij(); }
});

/** Bryły żywe (bez dolnych zapasowych): { i, n, vz, v, w, k0, v0 } */
function bryly(z) {
  const b = z.b, w = [];
  for (let i = 0; i < z.M; i++) {
    if (!b.zywa[i]) continue;
    w.push({ i, n: b.komorek[i], dolna: b.dolna[i], vx: b.vx[i], vy: b.vy[i], vz: b.vz[i], w: Math.hypot(b.wx[i], b.wy[i], b.wz[i]), wz: b.wz[i], k0: b.k0[i], v0: Math.hypot(b.v0x[i], b.v0y[i], b.v0z[i]), r: b.r[i] });
  }
  return w;
}

test('styl 6, taran 800 (styk taran i gra): odrywające się kawałki lecą w obie półkule pionu, bez odrzutu i wygaszania', () => {
  let gora = 0, dol = 0, wszystkie = 0;
  for (const [v, styk] of [[800, 'taran'], [800, 'gra']]) {
    const r = zZiarnem(23, () => taran(v, 200, styk, 6));
    const B = [...bryly(r.za), ...bryly(r.zb)];
    assert.ok(B.length >= 4, `${v}/${styk}: brył ${B.length}`);
    gora += B.filter((q) => q.vz > 5).length; dol += B.filter((q) => q.vz < -5).length; wszystkie += B.length;
    for (const q of B) {
      assert.equal(q.k0, 0, 'bez wygaszania (k = 0)');
      assert.equal(q.v0, 0, 'bez odrzutu');
    }
    // koziołkowanie wokół trzech osi: oś obrotu nie leży przy płaszczyźnie (|ωz| / |ω| > 0,4 w części brył)
    assert.ok(B.filter((q) => q.w > 0 && Math.abs(q.wz) / q.w > 0.4).length >= 1, `${v}/${styk}: obrót także wokół pionu`);
    r.a.zwolnij(); r.b.zwolnij();
  }
  assert.ok(gora >= 2 && dol >= 2, `w górę ${gora}, w dół ${dol} z ${wszystkie}`);
});

test('styl 6 (_lot6): małe kawałki szybciej niż duże, obie półkule pionu, kierunek uderzenia, obrót ∝ 1 / R, ruch jednostajny', () => {
  const s = { nx: 10, ny: 10, cs: 15, X0: -75, Y0: -75 };
  const z = new ZlomOkretu({ siatka: s, styl: 6 });
  const st = { kop: new Float32Array(100 * 3) };
  for (let k = 0; k < 100; k++) st.kop[k * 3] = 600;      // wciskanie +X 600 j/s
  const pomiar = (n, R, e = 600) => {
    for (let k = 0; k < 100; k++) st.kop[k * 3] = e;
    const kom = []; for (let k = 0; k < n; k++) kom.push(k);
    let v = 0, w = 0, gora = 0, dol = 0, vx = 0;
    for (let nr = 1; nr <= 400; nr++) {
      z._lot6(st, kom, 'rozdarcie', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, R, 1, 0, nr);
      const b = z.b;
      v += Math.hypot(b.vx[0], b.vy[0], b.vz[0]); w += Math.hypot(b.wx[0], b.wy[0], b.wz[0]); vx += b.vx[0];
      if (b.vz[0] > 0) gora++; else dol++;
    }
    return { v: v / 400, w: w / 400, gora, dol, vx: vx / 400 };
  };
  const s3 = pomiar(2, 16, 300), s8 = pomiar(2, 16, 800);
  assert.ok(s8.v > s3.v * 1.8, `energia: wciskanie 800 → ${s8.v.toFixed(0)}, 300 → ${s3.v.toFixed(0)} j/s`);
  const male = pomiar(1, 10), duze = pomiar(6, 40);
  assert.ok(male.v > duze.v * 1.8, `wyrzut: 1 komórka ${male.v.toFixed(0)}, 6 komórek ${duze.v.toFixed(0)} j/s`);
  assert.ok(male.w > duze.w * 2.5, `obrót: ${male.w.toFixed(2)} vs ${duze.w.toFixed(2)} rad/s`);
  assert.ok(male.gora > 120 && male.dol > 120, `pion: w górę ${male.gora}, w dół ${male.dol}`);
  assert.ok(male.vx > 0.2 * male.v, `kierunek uderzenia (+X): średnia vx ${male.vx.toFixed(0)}`);
  assert.ok(male.v <= NASTAWY_ZLOMU.v6Max * 1.35 + 1);
  // ruch jednostajny: pozycja liniowa w czasie (bez gaśnięcia)
  const b = z.b;
  b.px[0] = 0; b.py[0] = 0; b.pz[0] = 0; b.t0[0] = 0; b.pc[0] = 1; b.ps[0] = 0; b.ptx[0] = 0; b.pty[0] = 0;
  const p1 = z.pozycjaBryly(0, 1, [0, 0, 0]), p2 = z.pozycjaBryly(0, 2, [0, 0, 0]), p8 = z.pozycjaBryly(0, 8, [0, 0, 0]);
  for (let i = 0; i < 3; i++) {
    assert.ok(Math.abs(p2[i] - 2 * p1[i]) < 1e-6 * (1 + Math.abs(p2[i])));
    assert.ok(Math.abs(p8[i] - 8 * p1[i]) < 1e-5 * (1 + Math.abs(p8[i])));
  }
});
