// Pamięć kafli gruntu: wybór kafli na procesorze (`src/3d/planetaReguly/kafle.js`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { BRAK, ILE, KAFEL, OSTROSC, kierunekKafla, utworzKafle } from '../src/3d/planetaReguly/kafle.js';

/** Kamera nad (lon, lat) na wysokości `h` promieni, odchylona od pionu o `odch` radianów. */
function kamera(lon, lat, h, { odch = 0, W = 2560, H = 1440, najwyzej = 256 } = {}) {
  const c = [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)], E = [-Math.sin(lon), 0, Math.cos(lon)], N = [-Math.sin(lat) * Math.cos(lon), Math.cos(lat), -Math.sin(lat) * Math.sin(lon)];
  const f = c.map((v, i) => -v * Math.cos(odch) + N[i] * Math.sin(odch)), u = c.map((v, i) => v * Math.sin(odch) + N[i] * Math.cos(odch)), ty = Math.tan(25 * Math.PI / 180);
  return { x: c[0] * (1 + h), y: c[1] * (1 + h), z: c[2] * (1 + h), fx: f[0], fy: f[1], fz: f[2], rx: E[0], ry: E[1], rz: E[2], ux: u[0], uy: u[1], uz: u[2], tx: ty * W / H, ty, px: 2 * ty / H, teraz: 1, najwyzej };
}
const doskonale = (K, kam, max = 60) => { let n = 0; while (n++ < max) { K.krok(kam); if (!K.stan.brakuje && !K.stan.n) return n; } return n; };
/** Kafel, który trafi pod kierunek: ta sama droga po drzewie co w shaderze. */
function znajdz(K, d, cel) {
  const a = d.map(Math.abs), os = a[0] >= a[1] && a[0] >= a[2] ? 0 : a[1] >= a[2] ? 1 : 2, s = 2 * os + (d[os] < 0 ? 1 : 0), q = os === 0 ? [d[1], d[2]] : os === 1 ? [d[0], d[2]] : [d[0], d[1]];
  const st = q.map(v => Math.min(0.9999999, Math.atan(v / a[os]) * 2 / Math.PI + 0.5)); let nr = s, L = 0;
  while (L < cel) { const k = (Math.floor(st[0] * (2 << L)) & 1) + 2 * (Math.floor(st[1] * (2 << L)) & 1), c = K.dzieci[4 * nr + k]; if (c === BRAK) break; nr = c; L++; }
  return { nr, L };
}

test('kierunek kafla trafia z powrotem do tego samego kafla', () => {
  const K = utworzKafle(), kam = kamera(0.3, 0.4, 0.06); doskonale(K, kam);
  for (let nr = 0; nr < ILE; nr++) if (K.zajety[nr]) assert.equal(znajdz(K, [K.sr[3 * nr], K.sr[3 * nr + 1], K.sr[3 * nr + 2]], K.poziom[nr]).nr, nr);
});

test('w każdym punkcie kadru leży kafel o tekselu nie większym niż piksel razy ostrość', () => {
  for (const [h, odch] of [[0.0577, 0], [0.0577, 1.05], [0.02, 0.4], [0.3, 0], [3, 0]]) {
    const K = utworzKafle(), kam = kamera(1.1, -0.35, h, { odch }), krokow = doskonale(K, kam); let zle = 0, razem = 0;
    assert.ok(krokow < 60, `kafle ułożyły się w ${krokow} krokach`);
    for (let j = 0; j < 30; j++) for (let i = 0; i < 40; i++) {
      const a = (i / 39 * 2 - 1) * kam.tx, b = (j / 29 * 2 - 1) * kam.ty, p = [0, 1, 2].map(k => [kam.fx, kam.fy, kam.fz][k] + a * [kam.rx, kam.ry, kam.rz][k] + b * [kam.ux, kam.uy, kam.uz][k]), l = Math.hypot(...p), v = p.map(x => x / l);
      const o = [kam.x, kam.y, kam.z], s = o[0] * v[0] + o[1] * v[1] + o[2] * v[2], D = s * s - (o[0] ** 2 + o[1] ** 2 + o[2] ** 2) + 1; if (D <= 0) continue;
      const t = -s - Math.sqrt(D), d = o.map((x, k) => x + v[k] * t), mu = -(d[0] * v[0] + d[1] * v[1] + d[2] * v[2]); if (mu < 0.06) continue;
      const px = t / l * kam.px * Math.max(1, 0.45 / mu), cel = Math.ceil(Math.log2(Math.PI / 2 / KAFEL / (px * OSTROSC)) - K.stan.zapas * (i / 39 * 2 - 1) ** 2); razem++;
      if (znajdz(K, d, cel).L < cel) zle++;
    }
    assert.ok(razem > 100 && zle === 0, `wysokość ${h}, odchylenie ${odch}: za grubo w ${zle} z ${razem} punktów`);
  }
});

test('pamięć nie przepełnia się przy 5120 × 1440 i w locie, a nowe kafle liczą się w porcjach', () => {
  const K = utworzKafle(); let najwiecej = 0;
  for (let i = 0; i < 600; i++) { K.krok(kamera(0.2 + i * 0.0004, 0.1, 0.06 * Math.exp(-i / 500), { W: 5120, najwyzej: 48 })); assert.ok(K.stan.n <= 48 + 6 && K.stan.zajetych <= ILE); if (i > 100) najwiecej = Math.max(najwiecej, K.stan.brakuje); }
  assert.ok(najwiecej < 500, `w locie brakuje naraz ${najwiecej} kafli`);
  // Drzewo zostaje spójne: każdy kafel ma rodzica w pamięci.
  for (let nr = 6; nr < ILE; nr++) if (K.zajety[nr]) { const od = K.rodzic[nr]; assert.ok(K.zajety[od] && [0, 1, 2, 3].some(k => K.dzieci[4 * od + k] === nr)); }
});

test('nieruchoma kamera niczego nie liczy ponownie', () => {
  const K = utworzKafle(), kam = kamera(2, 0.5, 0.0577); doskonale(K, kam);
  for (let i = 0; i < 30; i++) assert.equal(K.krok(kam), 0);
  assert.equal(K.stan.zapas, 0, `przy 2560 × 1440 mieści się wszystko (zajętych ${K.stan.zajetych} z ${ILE})`);
});
