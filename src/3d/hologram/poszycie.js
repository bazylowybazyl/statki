// src/3d/hologram/poszycie.js — POSZYCIE hologramu okrętu z prawdziwych płyt (moduł czysty: bez three i DOM).
//
// Lekki model gry (LOD1) ma gładką bryłę, ale zna tylko część płyt (Atlas: 398 z 1343 — reszta trójkątów należy do części
// pod poszyciem), więc po oderwaniu płyt prawie nic by z niego nie znikało. Tu bryła jest pocięta na trójkąty o boku
// ≤ `BOK`, a każdy dostaje najbliższą płytę pełnego modelu: hologram gubi dokładnie te miejsca, które zgubił okręt.
//
// Liczy się raz, na ekranie ładowania (pełny model Marsa ma 870 tys. trójkątów płyt), dlatego słowniki i kratka są
// w tablicach typowanych: `Map` i `Set` z kluczami-napisami budowały tę samą bryłę 1,4 s (Atlas) i 7,4 s (Mars).
/**
 * [j.] najdłuższy bok trójkąta poszycia (płyta Atlasa ma średnio 27 j., ~5 px w kokpicie) i zasięg szukania płyty. Superkapitał jest
 * w kokpicie tak samo duży jak Atlas, a ma trzy razy większe płyty, więc wszystkie miary rosną z `oczko` modelu (`siatka.s`).
 */
const BOK = 30, ZASIEG = 40, KRATKA = 40;

/** Tablica typowana z miejscem na co najmniej n liczb (za mała — podwojona kopia). */
const rosnij = (T, n) => { if (n <= T.length) return T; const R = new T.constructor(Math.max(n, T.length * 2)); R.set(T); return R; };

/** Słownik: liczba całkowita (0…2⁵³) → liczba całkowita. Adresowanie otwarte. */
class Slownik {
  constructor(ile) {
    let n = 1024;
    while (n < ile * 2) n *= 2;
    this.klucze = new Float64Array(n).fill(-1); this.wartosci = new Int32Array(n); this.maska = n - 1; this.n = 0;
  }
  /** Miejsce klucza (zajęte przez niego albo pierwsze wolne). */
  _miejsce(k) {
    const K = this.klucze, m = this.maska;
    let h = Math.imul((k >>> 0) ^ Math.imul((k / 4294967296) >>> 0, 0x9e3779b1), 0x85ebca6b);
    h ^= h >>> 15;
    let i = h & m;
    while (K[i] !== -1 && K[i] !== k) i = (i + 1) & m;
    return i;
  }
  /** Wartość klucza albo −1. */
  wez(k) { const i = this._miejsce(k); return this.klucze[i] === k ? this.wartosci[i] : -1; }
  /** Zapis nowego klucza; false — już był (bez zmiany wartości). */
  dodaj(k, v) {
    const i = this._miejsce(k);
    if (this.klucze[i] === k) return false;
    this.klucze[i] = k; this.wartosci[i] = v;
    if (++this.n * 2 > this.maska) this._powieksz();
    return true;
  }
  _powieksz() {
    const K = this.klucze, W = this.wartosci;
    this.klucze = new Float64Array(K.length * 2).fill(-1); this.wartosci = new Int32Array(K.length * 2); this.maska = K.length * 2 - 1;
    for (let j = 0; j < K.length; j++) if (K[j] !== -1) { const i = this._miejsce(K[j]); this.klucze[i] = K[j]; this.wartosci[i] = W[j]; }
  }
}

/** Siatka punktów na płytach pełnego modelu (środki trójkątów, większe gęściej) z normalnymi, ułożona komórkami kratki. */
export function punktyPlyt(d) {
  const M = d.M, byly = new Slownik(1 << 18), sk = d.oczko || 1, KR = KRATKA * sk;
  let P = new Float64Array(1 << 20), O = new Int32Array(1 << 17), n = 0;
  // Ten sam zestaw trójkątów co w obrazie, uporządkowany według numeru płyty.
  // Trafienia są dostępne także po oddaniu partii GLB, gdy gracz zmienia model w locie.
  const { pos, tri: idx, triStart } = d.glb.trafienia.zagiete;
  for (let o = 0; o + 1 < triStart.length; o++) {
    if (M.typ[o] !== 0) continue;
    for (let t = triStart[o]; t < triStart[o + 1]; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], wx = pos[c] - pos[a], wy = pos[c + 1] - pos[a + 1], wz = pos[c + 2] - pos[a + 2];
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      const pole2 = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (pole2 < 3 * sk * sk) continue;                                 // nity i ostre drzazgi
      nx /= pole2; ny /= pole2; nz /= pole2;
      const kn = (Math.round(nx * 2) + 2) * 25 + (Math.round(ny * 2) + 2) * 5 + Math.round(nz * 2) + 2;
      const q = Math.min(6, Math.max(1, Math.ceil(Math.sqrt(pole2) / (20 * sk))));
      for (let i = 0; i < q; i++) for (let j = 0; j < q - i; j++) {
        const f = (i + 1 / 3) / q, g = (j + 1 / 3) / q;
        const x = pos[a] + ux * f + wx * g, y = pos[a + 1] + uy * f + wy * g, z = pos[a + 2] + uz * f + wz * g;
        // ten sam obiekt, miejsce co 9 j. i kierunek co pół — jeden punkt (klucz: 13 + 3 · 10 + 7 bitów)
        const klucz = (((o * 1024 + Math.round(x / (9 * sk)) + 512) * 1024 + Math.round(y / (9 * sk)) + 512) * 1024 + Math.round(z / (9 * sk)) + 512) * 125 + kn;
        if (!byly.dodaj(klucz, n)) continue;
        P = rosnij(P, n * 6 + 6); O = rosnij(O, n + 1);
        const w = n * 6;
        P[w] = x; P[w + 1] = y; P[w + 2] = z; P[w + 3] = nx; P[w + 4] = ny; P[w + 5] = nz;
        O[n++] = o;
      }
    }
  }
  // komórki kratki: początek każdej w `start`, punkty przepisane w kolejności komórek
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < n; i++) {
    const cx = Math.floor(P[i * 6] / KR), cy = Math.floor(P[i * 6 + 1] / KR), cz = Math.floor(P[i * 6 + 2] / KR);
    if (cx < x0) x0 = cx; if (cx > x1) x1 = cx; if (cy < y0) y0 = cy; if (cy > y1) y1 = cy; if (cz < z0) z0 = cz; if (cz > z1) z1 = cz;
  }
  if (!n) { x0 = y0 = z0 = 0; x1 = y1 = z1 = -1; }
  const W = x1 - x0 + 1, H = y1 - y0 + 1, D = z1 - z0 + 1, kom = new Int32Array(n), start = new Int32Array(W * H * D + 1);
  for (let i = 0; i < n; i++) {
    const k = ((Math.floor(P[i * 6 + 2] / KR) - z0) * H + Math.floor(P[i * 6 + 1] / KR) - y0) * W + Math.floor(P[i * 6] / KR) - x0;
    kom[i] = k; start[k + 1]++;
  }
  for (let k = 0; k < W * H * D; k++) start[k + 1] += start[k];
  const gdzie = start.slice(), pkt = new Float32Array(n * 6), ob = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const j = gdzie[kom[i]]++;
    for (let q = 0; q < 6; q++) pkt[j * 6 + q] = P[i * 6 + q];
    ob[j] = O[i];
  }
  return { pkt, ob, start, x0, y0, z0, W, H, D, s: sk };
}

/** Kwadrat odległości v od odcinka [a, a + kr]. */
const doKomorki = (v, a, kr) => { const q = v < a ? a - v : v > a + kr ? v - a - kr : 0; return q * q; };

/**
 * Płyta przy punkcie (x, y, z) o normalnej n albo −1. `waga` [j.] — ile dokłada kierunek prostopadły do płyty (0 — obojętny).
 */
function najblizsza(S, x, y, z, nx, ny, nz, waga) {
  const { pkt, ob, start, W, H, D, s } = S, KR = KRATKA * s;
  const cx = Math.floor(x / KR), cy = Math.floor(y / KR), cz = Math.floor(z / KR);
  let naj = ZASIEG * s, o = -1;
  // najpierw własna komórka (blisko — reszta odpada bez liczenia), potem sąsiednie
  for (let k = 0; k < 27; k++) {
    const q = k === 0 ? 13 : k <= 13 ? k - 1 : k;
    const ix = cx + q % 3 - 1, iy = cy + ((q / 3) | 0) % 3 - 1, iz = cz + ((q / 9) | 0) - 1;
    const i = ix - S.x0, j = iy - S.y0, l = iz - S.z0;
    if (i < 0 || j < 0 || l < 0 || i >= W || j >= H || l >= D) continue;
    if (doKomorki(x, ix * KR, KR) + doKomorki(y, iy * KR, KR) + doKomorki(z, iz * KR, KR) >= naj * naj) continue;
    const c = (l * H + j) * W + i;
    for (let p = start[c], e = start[c + 1]; p < e; p++) {
      const w = p * 6, dx = pkt[w] - x, dy = pkt[w + 1] - y, dz = pkt[w + 2] - z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= naj * naj) continue;
      const od = Math.sqrt(d2) + waga * (1 - Math.abs(pkt[w + 3] * nx + pkt[w + 4] * ny + pkt[w + 5] * nz));
      if (od < naj) { naj = od; o = ob[p]; }
    }
  }
  return o;
}

/**
 * Bryła lekkiego modelu pocięta i przypisana do płyt.
 * → { pos, nor (Float32 × 3), nr (Float32 — obiekt pełnego modelu), jas (Float32 0…1 — jasność lakieru), idx (Uint32),
 *     trojkaty, przypisane, plyty, siatka (`punktyPlyt` — do krawędzi) }
 */
export function poszycieZPlyt(lod, d, objMat, siatka = punktyPlyt(d)) {
  let nw = lod.obj.length;
  const bok = BOK * siatka.s;
  let P = new Float32Array(nw * 12), N = new Float32Array(nw * 12), J = new Float32Array(nw * 4);
  P.set(lod.pos.subarray(0, nw * 3)); N.set(lod.nor.subarray(0, nw * 3));
  for (let i = 0; i < nw; i++) J[i] = Math.min(1, (lod.col[i * 4] * 0.3 + lod.col[i * 4 + 1] * 0.59 + lod.col[i * 4 + 2] * 0.11) / 175);
  const srodki = new Slownik(1 << 16);
  /** Środek boku (wspólny dla sąsiadów — bez szczelin), gdy bok jest dłuższy niż `BOK`. */
  const srodek = (a, b) => {
    const dx = P[a * 3] - P[b * 3], dy = P[a * 3 + 1] - P[b * 3 + 1], dz = P[a * 3 + 2] - P[b * 3 + 2];
    if (dx * dx + dy * dy + dz * dz <= bok * bok) return -1;
    const k = a < b ? a * 4194304 + b : b * 4194304 + a;
    let s = srodki.wez(k);
    if (s < 0) {
      s = nw++;
      P = rosnij(P, nw * 3); N = rosnij(N, nw * 3); J = rosnij(J, nw);
      for (let q = 0; q < 3; q++) { P[s * 3 + q] = (P[a * 3 + q] + P[b * 3 + q]) / 2; N[s * 3 + q] = (N[a * 3 + q] + N[b * 3 + q]) / 2; }
      J[s] = (J[a] + J[b]) / 2;
      srodki.dodaj(k, s);
    }
    return s;
  };
  // cięcie: stos trójkątów, każdy bok dłuższy niż `BOK` dzielony na pół
  let T = new Uint32Array(lod.idx.length * 4), nt = 0;
  const stos = new Uint32Array(3 * 512);
  let ns = 0;
  const na = (a, b, c) => { stos[ns++] = a; stos[ns++] = b; stos[ns++] = c; };
  for (let t = 0; t < lod.idx.length; t += 3) {
    const wl = lod.obj[lod.idx[t]] % objMat;
    na(lod.idx[t], lod.idx[t + 1], lod.idx[t + 2]);
    while (ns) {
      const c = stos[--ns], b = stos[--ns], a = stos[--ns], ab = srodek(a, b), bc = srodek(b, c), ca = srodek(c, a);
      if (ab < 0 && bc < 0 && ca < 0) { T = rosnij(T, nt * 4 + 4); T[nt * 4] = a; T[nt * 4 + 1] = b; T[nt * 4 + 2] = c; T[nt * 4 + 3] = wl; nt++; }
      else if (ab >= 0 && bc >= 0 && ca >= 0) { na(a, ab, ca); na(ab, b, bc); na(ca, bc, c); na(ab, bc, ca); }
      else if (bc < 0 && ca < 0) { na(a, ab, c); na(ab, b, c); }
      else if (ab < 0 && ca < 0) { na(b, bc, a); na(bc, c, a); }
      else if (ab < 0 && bc < 0) { na(c, ca, b); na(ca, a, b); }
      else if (ab < 0) { na(c, ca, bc); na(ca, a, bc); na(a, b, bc); }
      else if (bc < 0) { na(a, ab, ca); na(ab, b, ca); na(b, c, ca); }
      else { na(b, bc, ab); na(bc, c, ab); na(c, a, ab); }
    }
  }
  // wierzchołek na każdą parę (punkt bryły, płyta): lista takich wierzchołków punktu w `glowa` / `nast`
  const glowa = new Int32Array(nw).fill(-1), idx = new Uint32Array(nt * 3), maPlyte = new Uint8Array(d.M.n);
  let nast = new Int32Array(nw * 2), nr = new Float32Array(nw * 2), skad = new Uint32Array(nw * 2), n = 0, przypisane = 0, plyty = 0;
  for (let t = 0; t < nt; t++) {
    const a = T[t * 4] * 3, b = T[t * 4 + 1] * 3, c = T[t * 4 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    const q = najblizsza(siatka, (P[a] + P[b] + P[c]) / 3, (P[a + 1] + P[b + 1] + P[c + 1]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3, nx / l, ny / l, nz / l, 16 * siatka.s);
    const o = q >= 0 ? q : T[t * 4 + 3];
    if (q >= 0) { przypisane++; if (!maPlyte[q]) { maPlyte[q] = 1; plyty++; } }
    for (let k = 0; k < 3; k++) {
      const w = T[t * 4 + k];
      let i = glowa[w];
      while (i >= 0 && nr[i] !== o) i = nast[i];
      if (i < 0) {
        i = n++;
        nast = rosnij(nast, n); nr = rosnij(nr, n); skad = rosnij(skad, n);
        nast[i] = glowa[w]; glowa[w] = i; nr[i] = o; skad[i] = w;
      }
      idx[t * 3 + k] = i;
    }
  }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), jas = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const w = skad[i];
    for (let q = 0; q < 3; q++) { pos[i * 3 + q] = P[w * 3 + q]; nor[i * 3 + q] = N[w * 3 + q]; }
    jas[i] = J[w];
  }
  return { pos, nor, nr: nr.slice(0, n), jas, idx, trojkaty: nt, przypisane, plyty, siatka };
}

/**
 * Cała bryła hologramu z dwóch poziomów LOD: { pos, nor, info (numer płyty i jasność lakieru), idx, trojkaty, linie: { pos, nr } } — gotowe
 * tablice dla karty. Okręt gracza liczy ją pod kurtyną, okręty na hologramie celu — wątek `bryla.worker.js`.
 */
export function brylaHologramu(lod, lodLinii, d, objMat) {
  const B = poszycieZPlyt(lod, d, objMat), nv = B.nr.length, info = new Float32Array(nv * 2);
  for (let i = 0; i < nv; i++) { info[i * 2] = B.nr[i]; info[i * 2 + 1] = 0.45 + 0.55 * B.jas[i]; }
  return { pos: B.pos, nor: B.nor, info, idx: B.idx, trojkaty: B.trojkaty, linie: krawedzieZPlyt(lodLinii, objMat, B.siatka) };
}

/**
 * Krawędzie bryły lekkiego modelu: załamania ostrzejsze niż `kat` [°] i brzegi, bez szwów w jednej płaszczyźnie, pocięte
 * i przypisane do płyt jak poszycie. → { pos: pary punktów, nr: obiekt na punkt }
 */
export function krawedzieZPlyt(lod, objMat, siatka, kat = 32) {
  const { pos, idx, obj } = lod, q = 1.5, prog = Math.cos(kat * Math.PI / 180);
  // punkty sklejone co `q` [j.] (bryła ma osobne wierzchołki na ścianę), krawędź = para sklejonych punktów
  const punkty = new Slownik(1 << 15), mapa = new Slownik(1 << 15), pkt = new Int32Array(obj.length);
  for (let i = 0; i < obj.length; i++) {
    const k = ((Math.round(pos[i * 3] / q) + 8192) * 16384 + Math.round(pos[i * 3 + 1] / q) + 8192) * 16384 + Math.round(pos[i * 3 + 2] / q) + 8192;
    punkty.dodaj(k, i);
    pkt[i] = punkty.wez(k);
  }
  let E = new Int32Array(1 << 14), EN = new Float32Array(3 << 13), n = 0;       // [i, j, ile, ostra] i normalna pierwszej ściany
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], uz = pos[b * 3 + 2] - pos[a * 3 + 2];
    const wx = pos[c * 3] - pos[a * 3], wy = pos[c * 3 + 1] - pos[a * 3 + 1], wz = pos[c * 3 + 2] - pos[a * 3 + 2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (l < 1e-6) continue;
    nx /= l; ny /= l; nz /= l;
    for (let s = 0; s < 3; s++) {
      const i = s === 0 ? a : s === 1 ? b : c, j = s === 0 ? b : s === 1 ? c : a, p = pkt[i], r = pkt[j];
      if (p === r) continue;
      const k = p < r ? p * 4194304 + r : r * 4194304 + p, e = mapa.wez(k);
      if (e < 0) {
        E = rosnij(E, n * 4 + 4); EN = rosnij(EN, n * 3 + 3);
        E[n * 4] = i; E[n * 4 + 1] = j; E[n * 4 + 2] = 1; E[n * 4 + 3] = 0;
        EN[n * 3] = nx; EN[n * 3 + 1] = ny; EN[n * 3 + 2] = nz;
        mapa.dodaj(k, n++);
      } else {
        E[e * 4 + 2]++;
        if (EN[e * 3] * nx + EN[e * 3 + 1] * ny + EN[e * 3 + 2] * nz < prog) E[e * 4 + 3] = 1;
      }
    }
  }
  let L = new Float32Array(1 << 16), O = new Float32Array(1 << 14), m = 0;
  for (let e = 0; e < n; e++) {
    if (!E[e * 4 + 3] && E[e * 4 + 2] > 1) continue;
    const a = E[e * 4] * 3, b = E[e * 4 + 1] * 3, dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (l < 26 * siatka.s) continue;                                      // drobnica: poniżej ~4 px hologramu
    const ile = Math.ceil(l / (BOK * siatka.s));
    for (let k = 0; k < ile; k++) {
      const f = k / ile, g = (k + 1) / ile, s = (f + g) / 2;
      const p = najblizsza(siatka, pos[a] + dx * s, pos[a + 1] + dy * s, pos[a + 2] + dz * s, 0, 0, 0, 0), o = p >= 0 ? p : obj[E[e * 4]] % objMat;
      L = rosnij(L, m * 6 + 6); O = rosnij(O, m * 2 + 2);
      const w = m * 6;
      L[w] = pos[a] + dx * f; L[w + 1] = pos[a + 1] + dy * f; L[w + 2] = pos[a + 2] + dz * f;
      L[w + 3] = pos[a] + dx * g; L[w + 4] = pos[a + 1] + dy * g; L[w + 5] = pos[a + 2] + dz * g;
      O[m * 2] = O[m * 2 + 1] = o; m++;
    }
  }
  return { pos: L.slice(0, m * 6), nr: O.slice(0, m * 2) };
}
