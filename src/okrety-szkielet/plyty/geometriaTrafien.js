import { LUK, MAX_MOC, POZA_FLOAT } from './mocowania.js';
import { zawin } from './luk.js';

export const BLOK = 16 * 3;

// Tylko dla trójkątów za testem pudła. R i t są już w promieniu, zostają
// reszty w lokalnej ramie obiektu (również po oderwaniu), jak w partia.js.
export function wygnij(V, W, P, b, i, j, out) {
  let dx = 0, dy = 0, dz = 0, suma = 0;
  for (let k = 0; k < MAX_MOC; k++) {
    const w = W[i * MAX_MOC + k], q = b + 12 + k * 4;
    dx += w * P[q]; dy += w * P[q + 1]; dz += w * P[q + 2]; suma += w;
  }
  const s = 1 / (suma || 1);
  zawin(P, b, V[i * 3], V[i * 3 + 1], V[i * 3 + 2], out, j);
  out[j] += dx * s; out[j + 1] += dy * s; out[j + 2] += dz * s;
}

// Jedna pamięć podręczna na model. Porównujemy tylko lokalny kształt,
// niezależnie od egzemplarza okrętu i ruchu odłamka. Wierzchołek GLB
// należy do jednego obiektu, więc zapis nie unieważnia sąsiedniej blachy.
export function przygotujLuk(S, P, o, b) {
  if (!S.wygiete) pamiecZgiec(S);
  const poprzednia = S.ksztalt, k = o * (POZA_FLOAT - 12);
  let i = 12;
  while (i < POZA_FLOAT && poprzednia[k + i - 12] === P[b + i]) i++;
  if (i === POZA_FLOAT) return;
  for (; i < POZA_FLOAT; i++) poprzednia[k + i - 12] = P[b + i];
  przeliczPudla(S, o, S.aabb, P, b);
}

function przeliczPudla(S, o, A, P, b) {
  const V = P ? S.wygiete : S.pos, T = S.tri, B = S.bloki, a = o * 6;
  let maxWys = -Infinity;
  const n = b + LUK + 8;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  let t = S.triStart[o];
  const zn = P ? ++S.znak : 0;
  for (let j = S.blokStart[o] * 6; j < S.blokStart[o + 1] * 6; j += 6) {
    const end = Math.min(t + BLOK, S.triStart[o + 1]);
    let ax = Infinity, ay = Infinity, az = Infinity, bx = -Infinity, by = -Infinity, bz = -Infinity;
    for (; t < end; t++) {
      const w = T[t], q = w * 3;
      if (P && S.policzone[w] !== zn) {
        S.policzone[w] = zn;
        wygnij(S.pos, S.wagi, P, b, w, q, V);
        const wys = V[q] * P[n] + V[q + 1] * P[n + 1] + V[q + 2] * P[n + 2];
        if (wys > maxWys) { maxWys = wys; S.brzeg[o] = q; }
      }
      const x = V[q], y = V[q + 1], z = V[q + 2];
      ax = Math.min(ax, x); ay = Math.min(ay, y); az = Math.min(az, z);
      bx = Math.max(bx, x); by = Math.max(by, y); bz = Math.max(bz, z);
    }
    B[j] = ax; B[j + 1] = ay; B[j + 2] = az; B[j + 3] = bx; B[j + 4] = by; B[j + 5] = bz;
    x0 = Math.min(x0, ax); y0 = Math.min(y0, ay); z0 = Math.min(z0, az);
    x1 = Math.max(x1, bx); y1 = Math.max(y1, by); z1 = Math.max(z1, bz);
  }
  if (x0 > x1) x0 = y0 = z0 = x1 = y1 = z1 = 1e9;
  A[a] = x0; A[a + 1] = y0; A[a + 2] = z0; A[a + 3] = x1; A[a + 4] = y1; A[a + 5] = z1;
}

function przygotujBloki(S, n) {
  const start = S.blokStart = new Int32Array(n + 1);
  for (let o = 0; o < n; o++) start[o + 1] = start[o] + Math.ceil((S.triStart[o + 1] - S.triStart[o]) / BLOK);
  S.bloki = new Float32Array(start[n] * 6);
}

// Pamięć zgięć modelu powstaje przy jego pierwszej zgiętej płycie. Strona nie liczy trafień, więc jej lustro nie ma tej
// pamięci nigdy: na wszystkie modele wychodziło ok. 140 MB zer. Rezerwacja zer nie kosztuje czasu, strony daje system przy zapisie.
function pamiecZgiec(S) {
  const n = S.n;
  przygotujBloki(S, n);
  S.policzone = new Uint32Array(S.pos.length / 3);
  S.ksztalt = new Float32Array(n * (POZA_FLOAT - 12));
  S.brzeg = new Int32Array(n);
  S.aabb = new Float32Array(n * 6);
  S.wygiete = new Float32Array(S.pos.length);
}

export function pudlaObiektow(dane, n) {
  const S = dane.zagiete;
  // pola od razu, żeby obiekt nie zmieniał kształtu w biegu
  if (S) { S.n = n; S.znak = 0; S.blokStart = S.bloki = S.policzone = S.ksztalt = S.brzeg = S.aabb = S.wygiete = null; }
  przygotujBloki(dane, n);
  const A = new Float32Array(n * 6);
  for (let o = 0; o < n; o++) przeliczPudla(dane, o, A, null, 0);
  return A;
}
