// Gięcie budynków (src/game/cityPlan/giecieBudynkow.js): wzór gięcia modelu po łuku — ten sam liczy materiał TSL
// budynków z gięciem (dema/budynki-miasta/ccg.js). Front zostaje na okręgu i zachowuje długość, głębokość — odległość
// od frontu, κ = 0 to model bez zmian; krzywizna okręgu przez trzy punkty; łańcuch rzutu wygiętego budynku.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { wygnijPunkt, wygnijKierunek, wygnijDoSwiata, krzywiznaTrzechPunktow, lancuchRzutu, KAPPA_ZERO } from '../src/game/cityPlan/giecieBudynkow.js';

const blisko = (a, b, tol, opis) => assert.ok(Math.abs(a - b) <= tol, `${opis}: ${a} ≠ ${b} (tol ${tol})`);

test('gięcie: κ = 0 (i |κ| < KAPPA_ZERO) — model bez zmian co do milimetra', () => {
  for (const k of [0, KAPPA_ZERO / 3, -KAPPA_ZERO / 2]) {
    for (const [x, y] of [[0, -11.6], [32.6, -11.6], [-30, 4], [17.5, 11.6]]) {
      const [bx, by] = wygnijPunkt(x, y, k, -11.6);
      blisko(bx, x, 1e-3, `x (κ ${k})`); blisko(by, y, 2e-3, `y (κ ${k})`);
    }
  }
});

test('gięcie: front leży na okręgu o promieniu 1/|κ| i zachowuje długość łuku; tył — odsunięty o głębokość', () => {
  const yF = -11.6, gl = 23.2;
  for (const R of [40, 95, -63, -180]) {
    const k = 1 / R;
    // środek okręgu frontu w układzie modelu: (0, yF + R) — po stronie budynku dla R > 0
    const cx = 0, cy = yF + R;
    let poprz = null, luk = 0;
    for (let x = -32; x <= 32; x += 0.5) {
      const [fx, fy] = wygnijPunkt(x, yF, k, yF);
      blisko(Math.hypot(fx - cx, fy - cy), Math.abs(R), 1e-6, `front na okręgu R ${R}`);
      if (poprz) luk += Math.hypot(fx - poprz[0], fy - poprz[1]);
      poprz = [fx, fy];
      // punkt w głębi: na tym samym promieniu, |R| − d (R > 0) albo |R| + d (R < 0)
      const [tx, ty] = wygnijPunkt(x, yF + gl, k, yF);
      blisko(Math.hypot(tx - cx, ty - cy), Math.abs(R - gl), 1e-6, `tył R ${R}`);
    }
    blisko(luk, 64, 0.01, `długość frontu R ${R}`);
  }
  // środek frontu zostaje w miejscu, styczna w nim — oś x
  const [x0, y0] = wygnijPunkt(0, yF, 1 / 50, yF);
  blisko(x0, 0, 1e-12, 'środek x'); blisko(y0, yF, 1e-12, 'środek y');
});

test('gięcie: normalna obrócona o κ·x (ściana frontu patrzy od środka łuku)', () => {
  const k = 1 / 40, yF = -10;
  for (const x of [-20, 0, 15]) {
    const [nx, ny] = wygnijKierunek(0, -1, k, x);
    const [fx, fy] = wygnijPunkt(x, yF, k, yF);
    // promień od środka okręgu (0, yF + 40) do punktu frontu — równoległy do normalnej frontu
    const rx = fx - 0, ry = fy - (yF + 40), rl = Math.hypot(rx, ry);
    blisko(nx * rx / rl + ny * ry / rl, 1, 1e-9, `normalna w x ${x}`);
  }
});

test('gięcie: wygnijDoSwiata = gięcie, obrót, przesunięcie (jak rekord instancji)', () => {
  const b = { x: 100, y: -40, obrot: 0.7, kappa: -1 / 90, yF: -11.6 };
  const [lx, ly] = wygnijPunkt(12, 3, b.kappa, b.yF);
  const [wx, wy] = wygnijDoSwiata(12, 3, b);
  blisko(wx, 100 + lx * Math.cos(0.7) - ly * Math.sin(0.7), 1e-9, 'x');
  blisko(wy, -40 + lx * Math.sin(0.7) + ly * Math.cos(0.7), 1e-9, 'y');
});

test('krzywizna przez trzy punkty: ±1/R na okręgu, 0 na prostej', () => {
  for (const R of [30, 120, 800]) {
    const p = (a) => [5 + R * Math.cos(a), -7 + R * Math.sin(a)];
    blisko(krzywiznaTrzechPunktow(p(0.1), p(0.3), p(0.5)), 1 / R, 1e-9, `lewo R ${R}`);
    blisko(krzywiznaTrzechPunktow(p(0.5), p(0.3), p(0.1)), -1 / R, 1e-9, `prawo R ${R}`);
  }
  assert.equal(krzywiznaTrzechPunktow([0, 0], [10, 0], [20, 0]), 0);
});

test('łańcuch rzutu: czworokąty od xMin do xMax, przody na froncie, łącznie pole ≈ dl · gl (łuk wklęsły większy)', () => {
  const pole = (q) => { let a = 0; for (let i = 0, j = q.length - 1; i < q.length; j = i++) a += q[j][0] * q[i][1] - q[i][0] * q[j][1]; return Math.abs(a) / 2; };
  const b0 = { x: 0, y: 0, obrot: 0, kappa: 0, yF: -11.6, xMin: -30, xMax: 30, gl: 23.2 };
  const q0 = lancuchRzutu(b0, 6);
  assert.equal(q0.length, 10);
  blisko(q0.reduce((s, q) => s + pole(q), 0), 60 * 23.2, 0.05, 'pole prostego (κ = 0 liczy się jak ±KAPPA_ZERO)');
  const qw = lancuchRzutu({ ...b0, kappa: -1 / 80 }, 6);
  const qv = lancuchRzutu({ ...b0, kappa: 1 / 80 }, 6);
  const pw = qw.reduce((s, q) => s + pole(q), 0), pv = qv.reduce((s, q) => s + pole(q), 0);
  // pierścień: pole = dl · gl · (1 ∓ κ · gl / 2) — tył dłuższy przy łuku wklęsłym, krótszy przy wypukłym
  blisko(pw, 60 * 23.2 * (1 + 23.2 / 160), 2, 'pole wklęsłego');
  blisko(pv, 60 * 23.2 * (1 - 23.2 / 160), 2, 'pole wypukłego');
});

test('materiał TSL liczy ten sam wzór (strażnik źródła ccg.js)', () => {
  const src = readFileSync(new URL('../dema/budynki-miasta/ccg.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(src, /attribute\('iBmC', 'vec4'\)/);
  assert.match(src, /bx = sa\.div\(kap\)\.sub\(sa\.mul\(d\)\)/, 'x\' = sin a / κ − sin a · d');
  assert.match(src, /by = yF\.add\(hs\.mul\(hs\)\.mul\(2\.0\)\.div\(kap\)\)\.add\(ca\.mul\(d\)\)/, 'y\' = yF + 2 sin²(a/2) / κ + cos a · d');
});
