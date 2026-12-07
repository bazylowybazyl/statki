// Lot Bellatorem nad miastem, etap 2 (strzelanie i zniszczenia): czyste moduły dema `dema/miasto-lot/` — promień kursora
// po kolumnach szablonu, bity ścian najbardziej zewnętrznych (skóra), kolizja kadłuba z budynkiem (taran), pola ijk
// i przydział puli, wypieranie z pełnej puli (kadr, klasa, wybór), pole kadłuba (rzut + zakres wysokości), pakowanie
// atlasu skóry, zegar lotu z krokiem solvera.
import test from 'node:test';
import assert from 'node:assert/strict';
import { promienBudynku, bityZewnetrzne, wysokoscPod, kolizjaKadluba, poleIjk, przydzialPuli, doModelu, budynekWKadrze, klasaWyparcia, wybierzDoWyparcia } from '../dema/miasto-lot/promien.js';
import { poleKadluba, edt } from '../dema/miasto-lot/kadlub.js';
import { spakujWidoki, dobierzGestosc, afinWidoku, ATLAS_SKORY } from '../dema/miasto-lot/skoraBudynkow.js';
import { utworzLot, wejscieLotu, prowadzLot, KROK_LOTU } from '../dema/miasto-lot/lot.js';

/** Szablon „na niby”: kolumny nx × ny o wysokościach `wys` (warstwy), dx 10, róg (gx0, gy0) i węzły pryzmatu. */
function szablon(nx, ny, wys, gx0 = -nx * 5, gy0 = -ny * 5) {
  const ijk = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) for (let k = 0; k < wys[j * nx + i]; k++) ijk.push(i, j, k);
  const nz = Math.max(...wys);
  return { dx: 10, nx, ny, nz, gx0, gy0, wys: Uint16Array.from(wys), w: { n: ijk.length / 3, ijk: Int32Array.from(ijk) } };
}

test('promień kursora: z góry trafia w dach kolumny, z boku w ścianę, obok — Infinity; obrót budynku', () => {
  const sz = szablon(4, 3, [6, 6, 6, 6, 6, 20, 20, 6, 6, 6, 6, 6]);
  const b = { x: 1000, y: 2000, obrot: 0 };
  // pionowo w dół w środek wieży (kolumny i = 1, 2 w rzędzie j = 1: 200 m)
  const t1 = promienBudynku(sz, b, [1000, 2000, 900], [0, 0, -1]);
  assert.ok(Math.abs(t1 - 700) < 1e-6, `t ${t1}`);
  // pionowo w dół na skraj (kolumna 0, 0: 60 m)
  const t2 = promienBudynku(sz, b, [1000 - 15, 2000 - 10, 900], [0, 0, -1]);
  assert.ok(Math.abs(t2 - 840) < 1e-6, `t ${t2}`);
  // poziomo od −x na wysokości 100 m: ściana wieży w x = −10 (lokalnie), start z x = −500
  const t3 = promienBudynku(sz, b, [1000 - 500, 2000 + 2, 100], [1, 0, 0]);
  assert.ok(Math.abs(t3 - 490) < 1e-6, `t ${t3}`);
  assert.equal(promienBudynku(sz, b, [1000 + 300, 2000, 900], [0, 0, -1]), Infinity);
  // obrót o 90°: lokalne x to światowe y
  const br = { x: 0, y: 0, obrot: Math.PI / 2 };
  const t4 = promienBudynku(sz, br, [0, -500, 100], [0, 1, 0]);
  assert.ok(Math.abs(t4 - 490) < 1e-6, `obrót: t ${t4}`);
  const l = doModelu(br, 0, -490, [0, 0]);
  assert.ok(Math.abs(l[0] + 490) < 1e-9 && Math.abs(l[1]) < 1e-9);
  assert.equal(wysokoscPod(sz, b, 1000, 2000), 200);
  assert.equal(wysokoscPod(sz, b, 1500, 2000), 0);
});

test('bity ścian najbardziej zewnętrznych: dziedziniec zasłania ścianę wewnętrzną, wierzch kolumny ma bit dachu', () => {
  // pierścień 5 × 5 wysoki na 3 warstwy z pustym środkiem (dziedziniec)
  const wys = [];
  for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) wys.push(i === 2 && j === 2 ? 0 : 3);
  const sz = szablon(5, 5, wys);
  const bity = bityZewnetrzne(sz);
  const ijk = sz.w.ijk;
  const bit = (i, j, k) => { for (let q = 0; q < sz.w.n; q++) if (ijk[3 * q] === i && ijk[3 * q + 1] === j && ijk[3 * q + 2] === k) return bity[q]; return -1; };
  // ściana +x komórki (1, 2) wychodzi na dziedziniec, ale dalej w +x jest skrzydło: nie najbardziej zewnętrzna
  assert.equal(bit(1, 2, 1) & 1, 0);
  // ściana +x komórki (4, 2) — zewnętrzna
  assert.equal(bit(4, 2, 1) & 1, 1);
  // −x komórki (0, 2)
  assert.equal(bit(0, 2, 1) & 2, 2);
  // dach: wierzch kolumny (k = 2), niżej nie
  assert.equal(bit(0, 0, 2) & 16, 16);
  assert.equal(bit(0, 0, 1) & 16, 0);
});

test('kolizja kadłuba z budynkiem: oś rozdzielająca w rzucie, zakres wysokości, zapas', () => {
  const sz = szablon(4, 3, Array(12).fill(10));     // 40 × 30 × 100
  const b = { x: 0, y: 0, obrot: 0.3 };
  const k = (cx, cy, z0, z1) => ({ cx, cy, kurs: 0, hx: 300, hy: 190, z0, z1 });
  assert.equal(kolizjaKadluba(k(0, 0, 50, 250), sz, b), true);
  assert.equal(kolizjaKadluba(k(0, 0, 150, 300), sz, b), false, 'nad dachem');
  assert.equal(kolizjaKadluba(k(0, 0, 150, 300), sz, b, 60), true, 'z zapasem');
  assert.equal(kolizjaKadluba(k(400, 0, 50, 250), sz, b), false);
  assert.equal(kolizjaKadluba(k(310, 0, 50, 250), sz, b), true);
});

test('pola ijk: rozłączne (64 komórki odstępu albo inna grupa) i w 10 bitach', () => {
  const zaj = new Map();
  for (let s = 0; s < 900; s++) {
    const p = poleIjk(s);
    assert.ok(p.oi + 63 < 1024 && p.oj + 63 < 1024 && p.og >= 0 && p.og < 4);
    const k = `${p.oi},${p.oj},${p.og}`;
    assert.ok(!zaj.has(k), `slot ${s} dzieli pole z ${zaj.get(k)}`);
    zaj.set(k, s);
  }
});

test('przydział puli: pierwsze pasujące, zwolnienie skleja sąsiednie, szczyt = koniec najdalszego zajętego', () => {
  const p = przydzialPuli(1000);
  const a = p.zajmij(300), b = p.zajmij(300), c = p.zajmij(300);
  assert.deepEqual([a, b, c], [0, 300, 600]);
  assert.equal(p.zajmij(200), -1);
  assert.equal(p.szczyt, 900);
  p.zwolnij(b);
  assert.equal(p.zajmij(250), 300);
  p.zwolnij(c);
  assert.equal(p.szczyt, 550);
  p.zwolnij(a);
  p.zwolnij(300);
  assert.equal(p.wolneWezly, 1000);
  assert.equal(p.zajmij(1000), 0);
});

test('kadr na gruncie: szerokość, dół i góra kadru, wysoki budynek za dolną krawędzią, zasięg przewróconej wieży', () => {
  // kadr 2000 × 1000 j. gruntu wokół (0, 0), „w górę ekranu” = +y, pochylenie 40°
  const kadr = { cx: 0, cy: 0, fx: 0, fy: 1, pw: 1000, ph: 500, tg: Math.tan(40 * Math.PI / 180) };
  const b = (x, y, h = 100, r = 30) => ({ x, y, h, r });
  assert.equal(budynekWKadrze(kadr, b(0, 0)), true);
  assert.equal(budynekWKadrze(kadr, b(1020, 0)), true, 'rzut zachodzi na prawą krawędź');
  assert.equal(budynekWKadrze(kadr, b(1100, 0)), false);
  assert.equal(budynekWKadrze(kadr, b(0, 560)), false, 'nad górną krawędzią');
  assert.equal(budynekWKadrze(kadr, b(0, -560, 20)), false, 'niski pod dolną krawędzią');
  assert.equal(budynekWKadrze(kadr, b(0, -560, 200)), true, 'wysoki: wierzch wchodzi w kadr od dołu');
  assert.equal(budynekWKadrze(kadr, b(1100, 0), 200), true, 'zasięg przewróconej wieży');
  // kadr obrócony: „w górę ekranu” = +x, więc szerokość idzie po y
  const obr = { ...kadr, fx: 1, fy: 0 };
  assert.equal(budynekWKadrze(obr, b(0, 1020)), true);
  assert.equal(budynekWKadrze(obr, b(560, 0)), false);
  assert.equal(budynekWKadrze(null, b(1e6, 1e6)), true, 'bez kadru — wszystko w kadrze');
});

test('wypieranie z pełnej puli: najpierw nietknięte (sen), potem ranne spoza kadru, spokojne w kadrze, świeże; najdalej od okrętu', () => {
  const W = { minWiek: 60, laskaTaranu: 30, cisza: 360, zapasKadru: 60, rezerwa: 0.2 };
  const kadr = { cx: 0, cy: 0, fx: 0, fy: 1, pw: 1000, ph: 500, tg: 0.84 };
  const f = 10000, krokLotu = 5000;
  const bud = (x, y, o = {}) => ({ x, y, r: 30, h: 100, t0: 0, tZdarz: 0, ranny: false, przewrocony: false, taranKrok: -1e9, ...o });
  // klasy
  assert.equal(klasaWyparcia(bud(0, 0, { t0: f - 10 }), f, krokLotu, kadr, W), -1, 'młody');
  assert.equal(klasaWyparcia(bud(0, 0, { taranKrok: krokLotu - 5 }), f, krokLotu, kadr, W), -1, 'pod kadłubem');
  assert.equal(klasaWyparcia(bud(0, 0), f, krokLotu, kadr, W), 0, 'nietknięty w kadrze');
  assert.equal(klasaWyparcia(bud(5000, 0, { ranny: true }), f, krokLotu, kadr, W), 1, 'ranny poza kadrem');
  assert.equal(klasaWyparcia(bud(0, 0, { ranny: true, tZdarz: f - 400 }), f, krokLotu, kadr, W), 2, 'ranny w kadrze, spokojny');
  assert.equal(klasaWyparcia(bud(0, 0, { ranny: true, tZdarz: f - 100 }), f, krokLotu, kadr, W), 3, 'ranny w kadrze, świeży');
  assert.equal(klasaWyparcia(bud(1100, 0, { ranny: true, tZdarz: f - 100, przewrocony: true }), f, krokLotu, kadr, W), 3, 'przewrócona wieża sięga kadru');
  // wybór: najniższa klasa, w niej najdalej od okrętu
  const statek = [0, 0];
  const zyjace = [
    bud(100, 0, { ranny: true, tZdarz: f - 100 }),      // 3
    bud(300, 0, { ranny: true, tZdarz: f - 400 }),      // 2
    bud(5000, 0, { ranny: true }),                      // 1
    bud(200, 0),                                         // 0
    bud(-400, 0),                                        // 0, dalej od okrętu
    bud(9000, 0, { t0: f - 10 }),                       // młody — nigdy
  ];
  const w = wybierzDoWyparcia(zyjace, f, krokLotu, statek, kadr, W, 3);
  assert.deepEqual([w.k, w.klasa], [4, 0], 'nietknięty najdalej od okrętu');
  zyjace.splice(3, 2);
  assert.deepEqual(((o) => [o.k, o.klasa])(wybierzDoWyparcia(zyjace, f, krokLotu, statek, kadr, W, 3)), [2, 1]);
  zyjace.splice(2, 1);
  assert.equal(wybierzDoWyparcia(zyjace, f, krokLotu, statek, kadr, W, 1).k, -1, 'domino: w kadrze zostaje ranny gruz');
  assert.deepEqual(((o) => [o.k, o.klasa])(wybierzDoWyparcia(zyjace, f, krokLotu, statek, kadr, W, 2)), [1, 2], 'strzał: spokojny gruz');
  assert.deepEqual(((o) => [o.k, o.klasa])(wybierzDoWyparcia([zyjace[0]], f, krokLotu, statek, kadr, W, 3)), [0, 3], 'taran tuż przed dziobem: świeży');
  // zapas puli: tylko spoza kadru (nietknięty w kadrze zostaje)
  assert.equal(wybierzDoWyparcia([bud(0, 0), bud(0, 300)], f, krokLotu, statek, kadr, W, 1, true).k, -1);
  assert.equal(wybierzDoWyparcia([bud(0, 0), bud(0, -3000)], f, krokLotu, statek, kadr, W, 1, true).k, 1);
  assert.equal(wybierzDoWyparcia([bud(0, -3000)], f, krokLotu, statek, null, W, 1, true).k, -1, 'bez kadru zapas nie wypiera');
});

test('pole kadłuba: odległość ujemna w rzucie, dodatnia poza nim, zakres wysokości kolumny; transformata odległości dokładna na prostokącie', () => {
  // mapa: prostokąt 200 × 60 j. (komórka 5), wierzch 40, spód −20
  const W = 41, H = 13, cell = 5;
  const top = new Float32Array(W * H).fill(40), bot = new Float32Array(W * H).fill(-20);
  const mapa = { x0: -100, y0: -30, cell, W, H, top, bot };
  const pk = poleKadluba(mapa, { szer: 64, wys: 32, zapas: 20 });
  assert.equal(pk.hx, 120);
  assert.equal(pk.hy, 50);
  const tex = (u, v) => 4 * (v * 64 + u);
  const srodek = tex(32, 16), brzeg = tex(2, 16);
  assert.ok(pk.pole[srodek] < -20, `środek ${pk.pole[srodek]}`);
  assert.equal(pk.pole[srodek + 1], 40);
  assert.equal(pk.pole[srodek + 2], -20);
  assert.ok(pk.pole[brzeg] > 0, `poza kadłubem ${pk.pole[brzeg]}`);
  assert.deepEqual(pk.zakres, [-20, 40]);
  // EDT: odległość od pojedynczego teksela celu
  const m = new Uint8Array(9 * 9).fill(1);
  m[4 * 9 + 4] = 0;
  const d = edt(m, 9, 9, 2, 3, 1);
  assert.ok(Math.abs(d[4 * 9 + 8] - 8) < 1e-9, 'wzdłuż x: 4 teksele × 2');
  assert.ok(Math.abs(d[8 * 9 + 4] - 12) < 1e-9, 'wzdłuż y: 4 × 3');
  assert.ok(Math.abs(d[0] - Math.hypot(8, 12)) < 1e-9);
});

test('atlas skóry: widoki się mieszczą i nie nachodzą, afin widoku kładzie rogi pudła w rogach prostokąta (v od góry)', () => {
  const pudla = [{ min: [-112, -77, 0], max: [112, 77, 300] }, { min: [-237, -167, 0], max: [237, 167, 600] }, { min: [-35, -28, 0], max: [34, 28, 235] }];
  const r = dobierzGestosc(pudla);
  assert.ok(r.t >= ATLAS_SKORY.tekselMin);
  const prost = r.rect.flat();
  for (let a = 0; a < prost.length; a++) {
    const [u0, v0, du, dv] = prost[a];
    assert.ok(u0 >= 0 && v0 >= 0 && u0 + du <= 1 && v0 + dv <= 1);
    for (let b = a + 1; b < prost.length; b++) {
      const [x0, y0, ex, ey] = prost[b];
      const nachodzi = u0 < x0 + ex && x0 < u0 + du && v0 < y0 + ey && y0 < v0 + dv;
      assert.ok(!nachodzi, `prostokąty ${a} i ${b}`);
    }
  }
  assert.equal(spakujWidoki(pudla, 0.05), null, 'za gęsto — nie mieści się');
  // widok dachu modelu 0: (x0, y0) → (u0, v0 + dv) [dół obrazu], (x1, y1) → (u0 + du, v0)
  const p = pudla[0], rect = r.rect[0][0];
  const [Au, Bu, Av, Bv] = afinWidoku(0, p, rect);
  assert.ok(Math.abs(Au * p.min[0] + Bu - rect[0]) < 1e-9);
  assert.ok(Math.abs(Av * p.min[1] + Bv - (rect[1] + rect[3])) < 1e-9);
  assert.ok(Math.abs(Av * p.max[1] + Bv - rect[1]) < 1e-9);
  // widok +X: xc = y, yc = z; dach (z max) u góry prostokąta
  const rx = r.rect[0][1];
  const [Au1, Bu1, Av1, Bv1] = afinWidoku(1, p, rx);
  assert.ok(Math.abs(Au1 * p.max[1] + Bu1 - (rx[0] + rx[2])) < 1e-9);
  assert.ok(Math.abs(Av1 * p.max[2] + Bv1 - rx[1]) < 1e-9);
});

test('zegar lotu: poKroku wołane po każdym kroku stałym, z pozą sprzed kroku w s.p', () => {
  const s = utworzLot({ x: 0, y: 0 });
  const w = wejscieLotu();
  w.naprzod = true;
  const zegar = { zapas: 0 };
  const kroki = [];
  prowadzLot(s, w, 3.5 * KROK_LOTU, zegar, 0.25, (st, dt) => kroki.push({ dt, px: st.p.x, x: st.x, py: st.p.y, y: st.y }));
  assert.equal(kroki.length, 3);
  for (const k of kroki) assert.equal(k.dt, KROK_LOTU);
  assert.ok(kroki[2].y > kroki[2].py, 'okręt leci naprzód (północ), poza sprzed kroku w s.p');
  assert.equal(kroki[1].py, kroki[0].y);
});
