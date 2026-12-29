// dema/pojazdy-miasta/ulica.js
//
// POJAZDY MIASTA — próbna sieć ulic dema: plan w kształcie, jaki czyta `gruntMiasta` (te same pasy ruchu i łączniki co
// w mieście), położona na łagodnym wzgórzu. Czysty JS (bez three i DOM).
import { gruntMiasta } from '../../src/game/cityPlan/grunt/gruntMiasta.js';
import { KLASY_DROG } from '../../src/game/cityPlan/grafDrog.js';
import { RODZAJE } from '../../src/game/cityPlan/grunt/przekroje.js';
import { STREFY, UZYCIA } from '../../src/game/cityPlan/planMiasta.js';

export const OCZKO = Object.freeze({ x: 168, y: 132 });

/** Wysokość terenu [m]: wzgórze na wschodzie sieci, nachylenie ulic do ok. 7%. */
export function wysokosc(x, y, nx) {
  const L = nx * OCZKO.x / 2, g = (a, b, q) => { const t = Math.min(1, Math.max(0, (q - a) / (b - a))); return t * t * t * (t * (t * 6 - 15) + 10); };
  return 7.5 * g(L * 0.02, L * 0.02 + 200, x) * (1 - 0.35 * g(-60, 140, Math.abs(y)));
}

/** Sieć nx × ny oczek; co druga ulica wschód–zachód w środku to aleja z pasem zieleni. */
export function planUlic(nx = 3, ny = 2) {
  const wezly = [], krawedzie = [], id = (i, j) => j * (nx + 1) + i, sr = Math.floor(ny / 2);
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const r = (i > 0 && i < nx ? 2 : 1) + (j > 0 && j < ny ? 2 : 1); wezly.push({ id: id(i, j), x: (i - nx / 2) * OCZKO.x, y: (j - sr) * OCZKO.y, typ: r >= 3 ? 'swiatla' : 'punkt' }); }
  const kr = (a, b, klasa) => krawedzie.push({ id: krawedzie.length, a, b, klasa, szer: KLASY_DROG[klasa].szer, dl: Math.sqrt((wezly[a].x - wezly[b].x) ** 2 + (wezly[a].y - wezly[b].y) ** 2), poziom: 0, linia: -1, most: false, teren: false });
  for (let j = 0; j <= ny; j++) for (let i = 0; i < nx; i++) kr(id(i, j), id(i + 1, j), (j - sr) % 3 === 0 && j > 0 && j < ny ? 'aleja' : 'ulica');
  for (let i = 0; i <= nx; i++) for (let j = 0; j < ny; j++) kr(id(i, j), id(i, j + 1), 'ulica');
  const R = Math.max(nx * OCZKO.x, ny * OCZKO.y) / 2 + 400, N = Math.ceil(R / 180) + 2, W = 2 * N + 1;
  return {
    R, obrys: new Array(64).fill(1), brzeg: { morze: false, s: [1, 0], d: null }, rzeka: null, siatka: { u: [1, 0], v: [0, 1], oczko: [250, 180], ulica: 26, linie: null },
    oczka: { N, W, uzycie: new Uint8Array(W * W).fill(UZYCIA.indexOf('poza')), strefa: new Uint8Array(W * W).fill(STREFY.indexOf('osiedla')), dzielnica: new Int32Array(W * W).fill(-1), dzialka: new Int32Array(W * W).fill(-1) },
    dzialki: [], cele: [], wezly: [], mosty: [], arterie: [], wyloty: [], kolej: { h: 24, linie: [], stacje: [] }, plac: { x: 1e7, y: 1e7, rDrogi: 30.5, r: 0 },
    drogi: { wezly, krawedzie, klasy: KLASY_DROG }, ronda: [], strefyZabudowy: []
  };
}

/** Grunt sieci z pasami i łącznikami uniesionymi na wzgórze. Wierzchołki siatek i osie pasów dostają tę samą wysokość. */
export function ulicaProbna(nx = 3, ny = 2, { pagorek = true } = {}) {
  const plan = planUlic(nx, ny), X = nx * OCZKO.x / 2 + 340, Y = ny * OCZKO.y / 2 + 320, h = (x, y) => (pagorek ? wysokosc(x, y, nx) : 0);
  const g = gruntMiasta(plan, { okno: { x0: -X, y0: -Y, x1: X, y1: Y }, bezTerenu: true });
  // na wzgórzu długie trójkąty jezdni odstawałyby od osi pasów
  if (pagorek) for (const k of g.kawalki) podzielDlugie(k, 9);
  g.kawalki.push(...plytyKwartalow(nx, ny, h), ...laka(X, Y, h));
  for (const k of g.kawalki) {
    if (k.gotowy) continue;
    const p = k.pozycje, n = k.normalne;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i] + k.ox, y = p[i + 1] + k.oy, e = 0.5, sx = (h(x + e, y) - h(x - e, y)) / (2 * e), sy = (h(x, y + e) - h(x, y - e)) / (2 * e);
      p[i + 2] += h(x, y); const nx_ = n[i] - sx * n[i + 2], ny_ = n[i + 1] - sy * n[i + 2], nz_ = n[i + 2], l = Math.sqrt(nx_ * nx_ + ny_ * ny_ + nz_ * nz_) || 1; n[i] = nx_ / l; n[i + 1] = ny_ / l; n[i + 2] = nz_ / l;
    }
  }
  // osie pasów gęściej (co ~4 m), bo na wzgórzu odcinek między skrzyżowaniami nie jest prosty w pionie
  for (const p of g.pasy) p.punkty = zagesc(p.punkty, 4, h);
  for (const l of g.laczniki) l.punkty = zagesc(l.punkty, 2, h);
  return { plan, grunt: g, wysokosc: h, zasieg: { X, Y } };
}

/** Podział krawędzi dłuższych niż `L` w połowie, aż do skutku. O podziale decyduje sama krawędź, więc sąsiedzi się schodzą. */
export function podzielDlugie(k, L) {
  const W = { poz: Array.from(k.pozycje), nor: Array.from(k.normalne), pow: Array.from(k.pow), noc: Array.from(k.noc) }; let I = Array.from(k.indeksy);
  const d2 = (a, b) => (W.poz[a * 3] - W.poz[b * 3]) ** 2 + (W.poz[a * 3 + 1] - W.poz[b * 3 + 1]) ** 2, L2 = L * L;
  for (let r = 0; r < 8; r++) {
    const sr = new Map(), nowe = []; let zm = false;
    const pol = (a, b) => { const kl = a < b ? a * 4194304 + b : b * 4194304 + a; let v = sr.get(kl); if (v === undefined) { v = W.poz.length / 3; for (const [t, m] of [[W.poz, 3], [W.nor, 3], [W.pow, 4], [W.noc, 4]]) for (let q = 0; q < m; q++) t.push((t[a * m + q] + t[b * m + q]) / 2); sr.set(kl, v); } return v; };
    for (let i = 0; i < I.length; i += 3) {
      const [a, b, c] = [I[i], I[i + 1], I[i + 2]], x = d2(a, b) > L2, y = d2(b, c) > L2, z = d2(c, a) > L2; if (!x && !y && !z) { nowe.push(a, b, c); continue; } zm = true;
      const ab = x ? pol(a, b) : -1, bc = y ? pol(b, c) : -1, ca = z ? pol(c, a) : -1;
      if (x && y && z) nowe.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
      else if (x && y) nowe.push(ab, b, bc, a, ab, bc, a, bc, c); else if (y && z) nowe.push(bc, c, ca, b, bc, ca, b, ca, a); else if (z && x) nowe.push(ca, a, ab, c, ca, ab, c, ab, b);
      else if (x) nowe.push(a, ab, c, ab, b, c); else if (y) nowe.push(b, bc, a, bc, c, a); else nowe.push(c, ca, b, ca, a, b);
    }
    I = nowe; if (!zm) break;
  }
  k.pozycje = Float32Array.from(W.poz); k.normalne = Float32Array.from(W.nor); k.pow = Float32Array.from(W.pow); k.noc = Float32Array.from(W.noc); k.indeksy = Uint32Array.from(I);
}

/** Siatka prostokąta jako kawałek gruntu (układ jak `gruntMiasta`), od razu na wzgórzu. */
function arkusz(x0, y0, x1, y1, krok, z, rodzaj, h, noc, pow4 = 0) {
  const nx = Math.max(1, Math.ceil((x1 - x0) / krok)), ny = Math.max(1, Math.ceil((y1 - y0) / krok)), poz = [], nor = [], pow = [], nc = [], idx = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx, y = y0 + (y1 - y0) * j / ny, sx = (h(x + 0.5, y) - h(x - 0.5, y)), sy = (h(x, y + 0.5) - h(x, y - 0.5)), l = Math.sqrt(1 + sx * sx + sy * sy); poz.push(x, y, z + h(x, y)); nor.push(-sx / l, -sy / l, 1 / l); pow.push(RODZAJE.indexOf(rodzaj), x, y, pow4); nc.push(...noc); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, a + 1, b + 1, a, b + 1, b); }
  return { ix: 0, iy: 0, ox: 0, oy: 0, warstwa: 'grunt', gotowy: true, pozycje: Float32Array.from(poz), normalne: Float32Array.from(nor), pow: Float32Array.from(pow), noc: Float32Array.from(nc), indeksy: Uint32Array.from(idx) };
}

/** Wnętrza kwartałów: płyta przy chodnikach, trawnik w środku. Zwraca kawałki; prostokąty daje `kwartaly`. */
export function kwartaly(nx, ny) {
  const sr = Math.floor(ny / 2), W = (j) => ((j - sr) % 3 === 0 && j > 0 && j < ny ? 30 : 13), out = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) out.push({ i, j, x0: (i - nx / 2) * OCZKO.x + 13, x1: (i + 1 - nx / 2) * OCZKO.x - 13, y0: (j - sr) * OCZKO.y + W(j), y1: (j + 1 - sr) * OCZKO.y - W(j + 1) });
  return out;
}
const plytyKwartalow = (nx, ny, h) => kwartaly(nx, ny).flatMap((q) => [arkusz(q.x0, q.y0, q.x1, q.y1, 8, 0.15, 'sciezka', h, [0.42, 0.30, 0.17, 30]), arkusz(q.x0 + 30, q.y0 + 26, q.x1 - 30, q.y1 - 26, 8, 0.19, 'trawnik', h, [0.10, 0.08, 0.05, 30])]);
const laka = (X, Y, h) => [arkusz(-X * 2.2, -Y * 2.2, X * 2.2, Y * 2.2, 24, -0.25, 'trawnik', h, [0, 0, 0, 0])];

function zagesc(q, krok, h) {
  const out = [];
  for (let i = 0; i + 5 < q.length; i += 3) { const dx = q[i + 3] - q[i], dy = q[i + 4] - q[i + 1], dz = q[i + 5] - q[i + 2], n = Math.max(1, Math.round(Math.sqrt(dx * dx + dy * dy) / krok)); for (let k = 0; k < n; k++) { const f = k / n, x = q[i] + dx * f, y = q[i + 1] + dy * f; out.push(x, y, q[i + 2] + dz * f + h(x, y)); } }
  const e = q.length - 3; out.push(q[e], q[e + 1], q[e + 2] + h(q[e], q[e + 1])); return Float32Array.from(out);
}
