// Rzeki ze spływu: pnie od ujścia w górę po największej zlewni, dopływy dowiązane do pnia, gładkie zakola na nizinie.
// Lustro maleje z biegiem i kończy się na poziomie jeziora albo morza, więc woda nigdzie nie płynie pod górę.
import { szum } from './uklad.mjs';
import { KRATKA_RZEK, WEZEL, ILE_JEDN } from '../../src/game/ringSzeroki/mapa.js';

const gladko = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const PROG = { nizina: 380, gory: 130 };
const DX = [1, 1, 0, -1, -1, -1, 0, 1], DY = [0, 1, 1, 1, 0, -1, -1, -1];
export const polSzerokosc = (A) => 12 + 2.7 * Math.sqrt(A);

export function wyznaczRzeki(S, x0) {
  const { nx, ny, z, poziom, zlewnia, odbiorca, krok } = S, km = krok / 1000;
  const rzeka = (i) => poziom[i] !== poziom[i] && zlewnia[i] >= (z[i] > 900 ? PROG.gory : PROG.nizina);
  const gdzie = new Map(), pnie = [], doZrobienia = [];
  for (let i = 0; i < S.n; i++) if (rzeka(i) && poziom[odbiorca[i]] === poziom[odbiorca[i]]) doZrobienia.push([i, -1]);
  while (doZrobienia.length) {
    const [start, ujscie] = doZrobienia.pop();
    const komorki = [], pocz = ujscie >= 0 ? ujscie : odbiorca[start];
    let i = start;
    while (i >= 0) {
      komorki.push(i);
      const y = (i / nx) | 0, x = i - y * nx;
      let naj = -1, A = 0; const inne = [];
      for (let k = 0; k < 8; k++) {
        const yy = y + DY[k]; if (yy < 0 || yy >= ny) continue;
        const xx = (x + DX[k] + nx) % nx, j = yy * nx + xx;
        if (odbiorca[j] !== i || !rzeka(j)) continue;
        inne.push(j); if (zlewnia[j] > A) { A = zlewnia[j]; naj = j; }
      }
      for (const j of inne) if (j !== naj) doZrobienia.unshift([j, i]);
      i = naj;
    }
    if (komorki.length < 11) continue;      // krótszy ciek wyglądałby jak urwany kikut
    pnie.push({ komorki, pocz, doplyw: ujscie >= 0 });
  }
  // Pnie przed dopływami: dopływ kończy się tam, gdzie pień naprawdę płynie po wygładzeniu.
  pnie.sort((a, b) => a.doplyw - b.doplyw || zlewnia[b.komorki[0]] - zlewnia[a.komorki[0]]);
  const odc = { xy: [], wz: [] };
  let odlozone = pnie;
  for (let obieg = 0; odlozone.length && obieg < 40; obieg++) {
    const dalej = [];
    for (const p of odlozone) {
      if (p.doplyw && !gdzie.has(p.pocz)) { dalej.push(p); continue; }
      ulozPien(p);
    }
    odlozone = dalej;
  }

  // Punkt, od którego cięciwa odchodzi o mniej niż kilkanaście metrów, a lustro i szerokość prawie wcale, jest zbędny.
  function uprosc(P) {
    const zostaw = new Uint8Array(P.length); zostaw[0] = zostaw[P.length - 1] = 1;
    const stos = [[0, P.length - 1]];
    while (stos.length) {
      const [a, b] = stos.pop(); if (b - a < 2) continue;
      const A = P[a], B = P[b], dx = B[0] - A[0], dy = B[1] - A[1], l = Math.sqrt(dx * dx + dy * dy) || 1e-9; let naj = 0, gdzieNaj = a;
      for (let k = a + 1; k < b; k++) {
        const t = Math.max(0, Math.min(1, ((P[k][0] - A[0]) * dx + (P[k][1] - A[1]) * dy) / (l * l)));
        const e = Math.max(Math.sqrt((P[k][0] - A[0] - t * dx) ** 2 + (P[k][1] - A[1] - t * dy) ** 2) * krok / (5 + .05 * A[3]), Math.abs(P[k][2] - A[2] - t * (B[2] - A[2])) / 2.5, Math.abs(P[k][3] - A[3] - t * (B[3] - A[3])) / (4 + .08 * A[3]), (l * krok > 6000) * 1.01);
        if (e > naj) { naj = e; gdzieNaj = k; }
      }
      if (naj > 1) { zostaw[gdzieNaj] = 1; stos.push([a, gdzieNaj], [gdzieNaj, b]); }
    }
    let n = 0; for (let k = 0; k < P.length; k++) if (zostaw[k]) P[n++] = P[k];
    P.length = n;
  }

  function ulozPien({ komorki, pocz, doplyw }) {
    // Od ujścia w górę. x bez zawijania względem ujścia.
    const n = komorki.length + 1, X = new Float64Array(n), Y = new Float64Array(n), Z = new Float64Array(n), A = new Float64Array(n);
    const ux = pocz % nx, uy = (pocz / nx) | 0;
    X[0] = ux; Y[0] = uy; Z[0] = z[pocz]; A[0] = zlewnia[komorki[0]];
    for (let k = 1; k < n; k++) {
      const i = komorki[k - 1], y = (i / nx) | 0;
      let x = i - y * nx; x += nx * Math.round((X[k - 1] - x) / nx);
      X[k] = x; Y[k] = y; Z[k] = z[i]; A[k] = zlewnia[i];
    }
    if (doplyw) { const g = gdzie.get(pocz); X[0] = g[0] + nx * Math.round((ux - g[0]) / nx); Y[0] = g[1]; Z[0] = g[2]; }
    for (let o = 0; o < 14; o++) {
      let ax = X[0], ay = Y[0];
      for (let k = 1; k < n - 1; k++) { const bx = X[k], by = Y[k]; X[k] = (ax + 2 * bx + X[k + 1]) / 4; Y[k] = (ay + 2 * by + Y[k + 1]) / 4; ax = bx; ay = by; }
    }
    // Lustro: w górę biegu nigdy niżej, bez progów wyższych niż naturalny spadek.
    for (let k = 1; k < n; k++) Z[k] = Math.max(Z[k] - 1.5, Z[k - 1] + .02);
    for (let o = 0; o < 3; o++) for (let k = 1; k < n - 1; k++) Z[k] = Math.max(Z[k - 1] + .01, Math.min(Z[k], (Z[k - 1] + Z[k + 1]) / 2));
    for (let k = 1; k < n; k++) if (Z[k] < Z[k - 1]) Z[k] = Z[k - 1];
    const szer = (k) => { const w = polSzerokosc(A[k]), lej = doplyw ? 0 : Math.max(0, 1 - k / 9); return w * (1 + 1.9 * lej * lej + .22 * szum((x0 + X[k]) * km, Y[k] * km, 5, 83)); };
    // Krzywa przez punkty co 160 m, na niej zakola: tam, gdzie spadek jest mały, tym dłuższe, im szersza rzeka.
    const zr = (q) => Math.min(1, (n - 1 - q) / 13 + .05), P = [], GEST = 4;
    const cr = (T, k, u) => { const p0 = T[Math.max(0, k - 1)], p1 = T[k], p2 = T[k + 1], p3 = T[Math.min(n - 1, k + 2)]; return .5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u * u * u); };
    for (let k = 0; k < n - 1; k++) for (let q = 0; q < GEST; q++) { const u = q / GEST; P.push([cr(X, k, u), cr(Y, k, u), Z[k] + (Z[k + 1] - Z[k]) * u, (szer(k) * zr(k)) * (1 - u) + (szer(k + 1) * zr(k + 1)) * u, k + u]); }
    P.push([X[n - 1], Y[n - 1], Z[n - 1], szer(n - 1) * zr(n - 1), n - 1]);
    let droga = 0, faza = 0; const wek = P.map(() => [0, 0]);
    for (let k = 1; k < P.length - 1; k++) {
      const tx = P[k + 1][0] - P[k - 1][0], ty = P[k + 1][1] - P[k - 1][1], l = Math.sqrt(tx * tx + ty * ty) || 1, dl = krok * Math.sqrt((P[k][0] - P[k - 1][0]) ** 2 + (P[k][1] - P[k - 1][1]) ** 2);
      droga += dl;
      const o = 4 * GEST, sp = (P[Math.min(P.length - 1, k + o)][2] - P[Math.max(0, k - o)][2]) / (2 * o / GEST * krok), plasko = 1 - gladko(.003, .011, sp);
      const w = polSzerokosc(A[Math.min(n - 1, Math.round(P[k][4]))]), g = szum((x0 + P[k][0]) * km, P[k][1] * km, 14, 71), fala = (2300 + 19 * w) * (1 + .35 * g);
      faza += 2 * Math.PI * dl / fala;
      const a = plasko * gladko(0, 9, P[k][4]) * gladko(0, 9, n - 1 - P[k][4]) * fala * (.17 + .11 * szum((x0 + P[k][0]) * km, P[k][1] * km, 21, 72)) / krok;
      const f = a * (Math.sin(faza) + .28 * Math.sin(.47 * faza + 1.7));
      wek[k] = [-ty / l * f, tx / l * f];
    }
    P.forEach((q, k) => { q[0] += wek[k][0]; q[1] = Math.max(.5, Math.min(ny - 1.5, q[1] + wek[k][1])); });
    for (let k = 1; k < n; k++) { const q = P[Math.min(P.length - 1, k * GEST)]; gdzie.set(komorki[k - 1], [q[0], q[1], Z[k]]); }
    uprosc(P);
    for (let k = 0; k < P.length - 1; k++) {
      const [bx0, by0, z0, w0] = P[k], [ax0, ay0, z1, w1] = P[k + 1];
      const ax = Math.round((x0 + ax0) * WEZEL), ay = Math.round(ay0 * WEZEL), bx = Math.round((x0 + bx0) * WEZEL), by = Math.round(by0 * WEZEL);
      if (ax === bx && ay === by) continue;
      odc.xy.push(((ax % ILE_JEDN) + ILE_JEDN) % ILE_JEDN, ay, bx - ax, by - ay);
      odc.wz.push(w1, w0, z1, z0);
    }
  }

  // Kratki 5,15 km: lista odcinków, których dolina sięga kratki.
  const kx = Math.ceil(nx / KRATKA_RZEK), ky = Math.ceil(ny / KRATKA_RZEK), bok = WEZEL * KRATKA_RZEK, listy = Array.from({ length: kx * ky }, () => []);
  const jed = krok / WEZEL, il = odc.xy.length / 4;
  for (let n = 0; n < il; n++) {
    const [x, y, dx, dy] = odc.xy.slice(4 * n, 4 * n + 4), w = Math.max(odc.wz[4 * n], odc.wz[4 * n + 1]), z0 = (7 * w + 300) / jed;
    let xl = x - x0 * WEZEL; xl = ((xl % ILE_JEDN) + ILE_JEDN) % ILE_JEDN; if (xl > ILE_JEDN / 2 && nx * WEZEL < ILE_JEDN) xl -= ILE_JEDN;
    for (let a = Math.floor((Math.min(xl, xl + dx) - z0) / bok); a <= Math.floor((Math.max(xl, xl + dx) + z0) / bok); a++)
      for (let b = Math.max(0, Math.floor((Math.min(y, y + dy) - z0) / bok)); b <= Math.min(ky - 1, Math.floor((Math.max(y, y + dy) + z0) / bok)); b++)
        listy[b * kx + ((a % kx) + kx) % kx].push(n);
  }
  const kratki = new Uint32Array(kx * ky + 1); let m = 0, maks = 0;
  for (let k = 0; k < kx * ky; k++) { kratki[k] = m; m += listy[k].length; maks = Math.max(maks, listy[k].length); }
  kratki[kx * ky] = m;
  const odnosniki = new Uint32Array(m); m = 0;
  for (const l of listy) for (const n of l) odnosniki[m++] = n;
  return { kx, ky, kratki, odnosniki, xy: new Int32Array(odc.xy), wz: new Float32Array(odc.wz), maks, odcinki: il };
}
