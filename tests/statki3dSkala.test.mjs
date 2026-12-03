// Demo statków 3D — obrys zderzeń i okręty w skali (dema/statki-3d/fizyka/siatka.js, cialo.js, skala.js).
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = globalThis.window || {};
window.wrecks = window.wrecks || [];

const { utworzCialoOkretu, krokCial, maskaPancernika, SILNIKI_RZUT } = await import('../dema/statki-3d/fizyka/cialo.js');
const { MASKA_PANCERNIKA, OBRYS_ZDERZEN, oknoMaski, obrysZderzen, odlegloscKw, indeksNajblizszych, kotwicaPunktu, ukladSiatki } = await import('../dema/statki-3d/fizyka/siatka.js');
const { StanObrazuSkali } = await import('../dema/statki-3d/fizyka/skala.js');
const { zapiszKomorki } = await import('../dema/statki-3d/fizyka/zgniot.js');
const { trafPromien, MapaWysokosci } = await import('../dema/statki-3d/fizyka/obrazStanu.js');
const { masyPancernika, wRzucieMasy } = await import('../dema/statki-3d/gen/forma/masy.js');
const { normalizujSpec } = await import('../dema/statki-3d/gen/kontrakt.js');
const { HullBodies } = await import('../src/game/hullBodies.js');

const alfa = (m, x, y) => {
  const px = Math.floor(x - MASKA_PANCERNIKA.x0), py = Math.floor(MASKA_PANCERNIKA.yGora - y);
  return px >= 0 && py >= 0 && px < m.width && py < m.height ? m.data[(py * m.width + px) * 4 + 3] : 0;
};

test('odległość euklidesowa (EDT) = przegląd siłowy', () => {
  const W = 23, H = 17, wl = new Uint8Array(W * H);
  for (const [x, y] of [[3, 4], [20, 2], [11, 15], [12, 15]]) wl[x + y * W] = 1;
  const d = odlegloscKw(wl, W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let m = Infinity;
    for (let q = 0; q < W * H; q++) if (wl[q]) { const dx = q % W - x, dy = Math.floor(q / W) - y; m = Math.min(m, dx * dx + dy * dy); }
    assert.equal(d[x + y * W], m, `(${x}, ${y})`);
  }
});

test('obrys zderzeń: domknięcie łata wąską szczelinę, poszerzenie o okap, szeroka wnęka zostaje', () => {
  const W = 80, H = 60, data = new Uint8ClampedArray(W * H * 4);
  const pal = (x0, x1, y0, y1) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data[(y * W + x) * 4 + 3] = 255; };
  pal(10, 30, 10, 50); pal(34, 50, 10, 50);            // szczelina 4 px
  pal(60, 70, 10, 20); pal(60, 70, 40, 50);            // wnęka 20 px między nimi (otwarta w lewo… i w prawo)
  const m = obrysZderzen({ width: W, height: H, data }, 3, 2);
  const a = (x, y) => m.data[(y * W + x) * 4 + 3];
  assert.equal(a(32, 30), 255, 'szczelina 4 px domknięta');
  assert.equal(a(8, 30), 255, 'okap 2 px');
  assert.equal(a(6, 30), 0, 'za okapem pusto');
  assert.equal(a(65, 30), 0, 'wnęka 20 px otwarta');
});

test('maska zderzeń pancernika: rzut brył i silników cały w masce, okap 8 j., wcięcie dziobu otwarte', () => {
  const m = maskaPancernika();
  assert.equal(m.width, MASKA_PANCERNIKA.szer); assert.equal(m.height, MASKA_PANCERNIKA.wys);
  const masy = masyPancernika(normalizujSpec()).masy;
  let poza = 0, n = 0;
  for (let y = -200; y <= 200; y += 3) for (let x = -315; x <= 320; x += 3) {
    if (!masy.some((q) => wRzucieMasy(q, x, y))) continue;
    n++;
    if (!alfa(m, x, y)) poza++;
  }
  assert.ok(n > 10000 && poza === 0, `rzut brył poza maską: ${poza} z ${n}`);
  for (const [x0, x1, y0, y1] of SILNIKI_RZUT) for (const s of [1, -1]) {
    assert.ok(alfa(m, (x0 + x1) / 2, s * (y0 + y1) / 2), 'silnik w masce');
    assert.ok(alfa(m, x0 - OBRYS_ZDERZEN.okap + 1, s * (y0 + y1) / 2), 'okap za silnikiem');
  }
  // lewa burta śródokręcia: maska sięga okap (8 j.) za brzeg rzutu brył
  let yb = 0;
  while (masy.some((q) => wRzucieMasy(q, 16, yb + 0.25))) yb += 0.25;
  assert.ok(yb > 150, `brzeg rzutu ${yb}`);
  assert.ok(alfa(m, 16, yb + OBRYS_ZDERZEN.okap - 1) && !alfa(m, 16, yb + OBRYS_ZDERZEN.okap + 1.5), `okap burty (brzeg rzutu ${yb})`);
  // wcięcie dziobu między zębami (rów osi otwarty ku dziobowi) zostaje dziurą w obrysie
  assert.equal(alfa(m, 300, 0), 0);
});

test('okręty w skali: komórka 15 j., okno wielokrotnością komórki, masa ∝ skala², sceny mas', () => {
  const c1 = utworzCialoOkretu();
  const m1 = c1.okret.beamHull.body.mass;
  for (const k of [0.41, 1.968]) {
    const okno = oknoMaski(k);
    assert.equal(okno.szer % 15, 0); assert.equal(okno.wys % 15, 0);
    const c = utworzCialoOkretu({ skala: k, profil: k > 1 ? 'atlas' : 'terran_destroyer' });
    const b = c.okret.beamHull.body;
    assert.equal(b.cellSize, 15); assert.equal(c.siatka.cs, 15);
    assert.equal(c.skala, k);
    const r = b.mass / m1;
    assert.ok(Math.abs(r / (k * k) - 1) < 0.08, `masa × ${r.toFixed(3)} przy skali ${k}`);
    assert.equal(b.collisionArmor, k > 1 ? 16 : 1.5);
    c.zwolnij();
  }
  // scena „masy”: stosunek mas dublera Atlasa do pancernika = Atlas : Bellator w grze (3,87 ± 1%)
  const d = utworzCialoOkretu({ skala: 1.968, profil: 'atlas' });
  const r = d.okret.beamHull.body.mass / m1;
  assert.ok(Math.abs(r / 3.866 - 1) < 0.01, `masy: ${r.toFixed(3)}`);
  // scena „masy2”: mały okręt ≈ 1/6 masy
  const e = utworzCialoOkretu({ skala: 0.41 });
  const r2 = m1 / e.okret.beamHull.body.mass;
  assert.ok(r2 > 5.7 && r2 < 6.3, `masy2: 1/${r2.toFixed(2)}`);
  for (const q of [c1, d, e]) q.zwolnij();
});

test('tłumacz stanu okrętu w skali: komórki obrazu = komórka fizyki pod środkiem, pozy × k, wgniecenia ÷ k', () => {
  const wzor = utworzCialoOkretu();
  const so = wzor.siatka, szablon = wzor.szablon;
  wzor.zwolnij();
  for (const k of [0.41, 1.968]) {
    // mały okręt taranowany przez pancernik (ten sam krok wspólny, co strona), duży — trafiony torpedą
    const c = utworzCialoOkretu({ skala: k, x: 30, y: -20, kat: 0.4 });
    const t = new StanObrazuSkali(so, szablon, c);
    let inne = null;
    if (k < 1) {
      const sf = c.siatka;
      inne = utworzCialoOkretu({ x: 30, y: -20 + sf.Y0 + sf.ny * sf.cs + 320, kat: -Math.PI / 2 });
      inne.okret.vy = 900;
      for (let i = 0; i < 40; i++) krokCial([inne, c]);
    } else {
      c.traf(30, -20, 'torpeda');
      for (let i = 0; i < 20; i++) c.krok();
    }
    const sf = c.stan();
    const st = t.przelicz(sf);
    assert.equal(t.przelicz(sf), st, 'ten sam obiekt stanu');
    assert.equal(st.skala, k); assert.equal(st.nx, so.nx); assert.equal(st.cs, so.cs);
    const ind = indeksNajblizszych(c.siatka, c.szablon, 12);
    let martwe = 0, zywe = 0;
    for (let i = 0; i < st.cialo.length; i++) {
      if (!szablon[i]) { assert.equal(st.cialo[i], -2); continue; }
      const ix = i % so.nx, iy = (i - ix) / so.nx;
      const kf = kotwicaPunktu(c.siatka, ind, (so.X0 + (ix + 0.5) * so.cs) * k, (so.Y0 + (iy + 0.5) * so.cs) * k);
      const kod = sf.cialo[kf] === -2 ? -1 : sf.cialo[kf];
      assert.equal(st.cialo[i], kod, `komórka obrazu ${i}`);
      if (kod === -1) martwe++; else zywe++;
      for (let j = 0; j < 2; j++) assert.ok(Number.isFinite(st.przesun[i * 2 + j]));
      if (kod >= 0) {
        // wgniecenie w j. modelu: |d| ≤ największe wgniecenie fizyki ÷ k
        let mx = 0;
        for (let q = 0; q < sf.cialo.length; q++) if (sf.cialo[q] >= 0) mx = Math.max(mx, Math.abs(sf.przesun[q * 2]), Math.abs(sf.przesun[q * 2 + 1]));
        assert.ok(Math.abs(st.przesun[i * 2]) <= mx / k + 1e-4 && Math.abs(st.przesun[i * 2 + 1]) <= mx / k + 1e-4);
      }
    }
    assert.ok(martwe > 0 && zywe > 0, `martwe ${martwe}, żywe ${zywe}`);
    // pozy: punkt modelu p → świat = poza fizyki w punkcie k·p
    for (let n = 0; n < st.liczbaCial; n++) {
      const a = sf.ciala[n], b = st.ciala[n];
      if (!a.zywe) continue;
      const px = 40, py = -25;
      const xs = b.c * px - b.s * py + b.tx, ys = b.s * px + b.c * py + b.ty;
      const xf = a.c * px * k - a.s * py * k + a.tx, yf = a.s * px * k + a.c * py * k + a.ty;
      assert.ok(Math.abs(xs - xf) < 1e-6 && Math.abs(ys - yf) < 1e-6);
    }
    // bufor shadera: czwarty wiersz niesie skalę (kawałki komórek w świecie)
    const out = new Float32Array((st.cialo.length) * 16), tmp = new Float32Array(st.cialo.length * 2);
    zapiszKomorki(st, out, 0, tmp);
    assert.equal(out[12], Math.fround(k));
    zapiszKomorki(wzor.stan(), out, 0, tmp);
    assert.equal(out[12], 0, 'skala 1 — wiersz 3 jak dawniej (zera)');
    c.zwolnij(); if (inne) inne.zwolnij();
  }
});

test('promień kamery trafia okręt w skali: punkt w układzie modelu, wysokość × k', () => {
  const wzor = utworzCialoOkretu();
  const so = wzor.siatka, ind = indeksNajblizszych(so, wzor.szablon, 12);
  const k = 1.968;
  const c = utworzCialoOkretu({ skala: k });
  const st = new StanObrazuSkali(so, wzor.szablon, c).przelicz(c.stan());
  const mapa = new MapaWysokosci({ min: [-320, -210, -50], max: [325, 210, 60] }, 4);
  // płaski „pokład” na wysokości 20 j. modelu nad całym oknem
  const P = Float32Array.from([-320, -210, 20, 325, -210, 20, 325, 210, 20, -320, 210, 20]);
  mapa.dodaj(P, Uint32Array.from([0, 1, 2, 0, 2, 3]));
  const out = {};
  // pionowo w dół nad punktem świata (100, 50): model = (100, 50) / k
  assert.ok(trafPromien([100, 50, 500], [0, 0, -1], mapa, st, so, ind, out, 0.5, { c: 1, s: 0, tx: 0, ty: 0 }));
  assert.equal(out.k, 0);
  assert.ok(Math.abs(out.x - 100 / k) < 1e-6 && Math.abs(out.y - 50 / k) < 1e-6);
  assert.ok(Math.abs(out.z - 20 * k) < 0.6, `wysokość ${out.z}`);
  c.zwolnij(); wzor.zwolnij();
  assert.ok(ukladSiatki(oknoMaski(k)).cs === 15);
});
