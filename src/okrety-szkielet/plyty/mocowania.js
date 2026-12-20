// Demo „okręt na szkielecie z płytami” — MOCOWANIA PŁYT i CZĘŚCI (moduł czysty: bez three i DOM; testy w Node).
//
// Każdy obiekt z `plyty.json` (863 płyty, 824 części) ma 3–6 mocowań: punkt na obiekcie + węzeł szkieletu. Punkt
// mocowania jedzie z węzłem: q_k = X(węzeł) + R_ciała · (p_k − P0(węzeł)) — X w RAMIE M (`ModelSilnik.pozycjeWRamie`),
// R_ciała — obrót ciała węzła względem ramy M (odłam obrócony; ciało główne — jednostkowy).
//
// POZA obiektu: najlepszy obrót R (rozkład biegunowy macierzy A = Σ (q − q̄)(p − p̄)ᵀ, metoda Müllera i in. 2016
// „A Robust Method to Extract the Rotational Part of Deformations” — kilka iteracji z ciepłego startu, bez alokacji)
// z lekkim przyciąganiem do obrotu ciała większości węzłów (ε · R_ciała — obiekt na 1–2 różnych węzłach albo na
// prostej ma obrót nieokreślony), t = q̄ − R p̄. RESZTY r_k = Rᵀ (q_k − (R p_k + t)) w układzie obiektu — to jest
// wygięcie: wierzchołek v ↦ R (v + Σ w_k(v) r_k) + t, wagi skórowania w_k(v) ~ 1 / (|v − p_k|² + c²) (suma 1).
//
// ODERWANIE (warunek z polecenia):
//  - WĘZŁY: zerwane belki przy większości różnych węzłów obiektu — węzeł „zerwany”, gdy nie istnieje albo ma zerwane
//    co najmniej PROG_WEZLA swoich belek;
//  - ROZCIĄGNIĘCIE: para punktów mocowania rozjechała się ponad próg rozciągnięcia blachy (PROG_ROZCIAGNIECIA ×
//    wytrzymałość mocowania klasy z `plyty.json`).
// Obiekt oderwany leci jako jedna bryła w kształcie z chwili zerwania (reszty zamrożone w układzie obiektu).

export const MAX_MOC = 6;
export const LUK = 12 + MAX_MOC * 4;
export const POZA_FLOAT = LUK + 12;  // + punkt, kierunek i normalna z parametrami łuku
/** Udział zerwanych belek węzła, od którego węzeł liczy się jako zerwany. */
export const PROG_WEZLA = 0.34;
/** Rozciągnięcie blachy między punktami mocowania (Δl / l) przy wytrzymałości mocowania 1. */
export const PROG_ROZCIAGNIECIA = 0.25;
/** Pary punktów mocowania krótsze niż tyle [j.] nie liczą się do rozciągnięcia (krótka para = duży udział z małego ruchu). */
export const MIN_PARA = 10;
/** Promień miękkości wag skórowania [j.]. */
export const C_SKORY = 6;
/** Waga przyciągania do obrotu ciała (× ślad Σ |p − p̄|²). */
export const EPS_OBROTU = 0.03;

export const PRZYCZYNA = Object.freeze({ BRAK: 0, WEZLY: 1, ROZCIAGNIECIE: 2, BRON: 3 });

/**
 * Tablice mocowań z `plyty.json` (obiekty w kolejności pliku). com — środek masy szkieletu (P0 = model − com).
 * Zwraca { n, nMoc: Uint8Array, punkt: Float64Array(n·6·3) w P0, wezel: Int32Array(n·6), rozne: Int32Array(n·6)
 * (różne węzły, −1 — brak), nRozne, srodek: Float64Array(n·3) w P0, rozmiar, masa, wytrz, typ (0 płyta, 1 część),
 * klasa (nazwa), nazwa, bezMocowania (Set nazw z listy `bezMocowania` — przypięte mimo progu) }.
 */
export function mocowaniaZJson(json, com = [0, 0, 0], uklad = null) {
  const us = uklad?.s || 1, ud = [uklad?.dx || 0, uklad?.dy || 0, 0];
  const ob = json.obiekty, n = ob.length;
  const nMoc = new Uint8Array(n), punkt = new Float64Array(n * MAX_MOC * 3), wezel = new Int32Array(n * MAX_MOC).fill(-1);
  const rozne = new Int32Array(n * MAX_MOC).fill(-1), nRozne = new Uint8Array(n);
  const srodek = new Float64Array(n * 3), rozmiar = new Float64Array(n), masa = new Float64Array(n), wytrz = new Float64Array(n);
  const typ = new Uint8Array(n), klasa = new Array(n), nazwa = new Array(n);
  const bez = new Set((json.bezMocowania || []).map((b) => b.nazwa));
  for (let o = 0; o < n; o++) {
    const e = ob[o];
    nazwa[o] = e.nazwa; klasa[o] = e.klasa; typ[o] = e.typ === 'czesc' ? 1 : 0;
    const m = Math.min(MAX_MOC, e.mocowania.length);
    nMoc[o] = m;
    for (let k = 0; k < m; k++) {
      const mc = e.mocowania[k];
      for (let q = 0; q < 3; q++) punkt[(o * MAX_MOC + k) * 3 + q] = us * mc.punkt[q] + ud[q] - com[q];
      wezel[o * MAX_MOC + k] = mc.wezel;
      let jest = false;
      for (let j = 0; j < nRozne[o]; j++) if (rozne[o * MAX_MOC + j] === mc.wezel) jest = true;
      if (!jest) rozne[o * MAX_MOC + nRozne[o]++] = mc.wezel;
    }
    for (let q = 0; q < 3; q++) srodek[o * 3 + q] = us * e.srodek[q] + ud[q] - com[q];
    const p = e.pudlo;
    rozmiar[o] = us * Math.hypot(p.max[0] - p.min[0], p.max[1] - p.min[1], p.max[2] - p.min[2]);
    masa[o] = Math.max(1, (e.masa || 1) * us * us * us);
    wytrz[o] = e.wytrzymaloscMocowania || 1;
  }
  // Zależności montażu raz na model. Część może odpaść sama, ale nie zostaje
  // w powietrzu po utracie płyty nośnej albo całej barbety.
  const osprzet = new Array(n);
  for (let o = 0; o < n; o++) {
    if (!ob[o].podpora) continue;
    const p = nazwa.indexOf(ob[o].podpora);
    if (p < 0 || p === o) throw new Error(`Nieprawidłowa podpora ${nazwa[o]}: ${ob[o].podpora}`);
    (osprzet[p] ||= []).push(o);
  }
  return { n, nMoc, punkt, wezel, rozne, nRozne, srodek, rozmiar, masa, wytrz, typ, klasa, nazwa, osprzet, bezMocowania: bez };
}

// ------------------------------------------------------------------------------------------------- obrót (Müller)

/** Kwaternion (w, x, y, z) → macierz 3×3 wierszami. */
export function kwatNaMacierz(q, o, R) {
  const w = q[o], x = q[o + 1], y = q[o + 2], z = q[o + 3];
  const xx = x * x, yy = y * y, zz = z * z, xy = x * y, xz = x * z, yz = y * z, wx = w * x, wy = w * y, wz = w * z;
  R[0] = 1 - 2 * (yy + zz); R[1] = 2 * (xy - wz); R[2] = 2 * (xz + wy);
  R[3] = 2 * (xy + wz); R[4] = 1 - 2 * (xx + zz); R[5] = 2 * (yz - wx);
  R[6] = 2 * (xz - wy); R[7] = 2 * (yz + wx); R[8] = 1 - 2 * (xx + yy);
  return R;
}

/** Macierz obrotu 3×3 (wierszami) → kwaternion (w, x, y, z). */
export function macierzNaKwat(R, q, o) {
  const tr = R[0] + R[4] + R[8];
  let w, x, y, z;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; w = 0.25 * s; x = (R[7] - R[5]) / s; y = (R[2] - R[6]) / s; z = (R[3] - R[1]) / s; }
  else if (R[0] > R[4] && R[0] > R[8]) { const s = Math.sqrt(1 + R[0] - R[4] - R[8]) * 2; w = (R[7] - R[5]) / s; x = 0.25 * s; y = (R[1] + R[3]) / s; z = (R[2] + R[6]) / s; }
  else if (R[4] > R[8]) { const s = Math.sqrt(1 + R[4] - R[0] - R[8]) * 2; w = (R[2] - R[6]) / s; x = (R[1] + R[3]) / s; y = 0.25 * s; z = (R[5] + R[7]) / s; }
  else { const s = Math.sqrt(1 + R[8] - R[0] - R[4]) * 2; w = (R[3] - R[1]) / s; x = (R[2] + R[6]) / s; y = (R[5] + R[7]) / s; z = 0.25 * s; }
  const l = Math.sqrt(w * w + x * x + y * y + z * z) || 1;
  q[o] = w / l; q[o + 1] = x / l; q[o + 2] = y / l; q[o + 3] = z / l;
  return q;
}

const _R = new Float64Array(9);
/**
 * Obrót najbliższy macierzy A (3×3 wierszami): kwaternion q[o..o+3] — ciepły start i wynik. Zwraca liczbę iteracji.
 */
export function wyciagnijObrot(A, q, o, maxIt = 12) {
  let it = 0;
  for (; it < maxIt; it++) {
    kwatNaMacierz(q, o, _R);
    // kolumny R i A: R_i = (R[i], R[3+i], R[6+i])
    let ox = 0, oy = 0, oz = 0, d = 0;
    for (let i = 0; i < 3; i++) {
      const rx = _R[i], ry = _R[3 + i], rz = _R[6 + i], ax = A[i], ay = A[3 + i], az = A[6 + i];
      ox += ry * az - rz * ay; oy += rz * ax - rx * az; oz += rx * ay - ry * ax;
      d += rx * ax + ry * ay + rz * az;
    }
    const inv = 1 / (Math.abs(d) + 1e-12);
    ox *= inv; oy *= inv; oz *= inv;
    const w = Math.sqrt(ox * ox + oy * oy + oz * oz);
    if (w < 1e-10) break;
    const h = 0.5 * w, s = Math.sin(h) / w;
    const dw = Math.cos(h), dx = ox * s, dy = oy * s, dz = oz * s;
    const qw = q[o], qx = q[o + 1], qy = q[o + 2], qz = q[o + 3];
    let nw = dw * qw - dx * qx - dy * qy - dz * qz;
    let nx = dw * qx + dx * qw + dy * qz - dz * qy;
    let ny = dw * qy - dx * qz + dy * qw + dz * qx;
    let nz = dw * qz + dx * qy - dy * qx + dz * qw;
    const l = Math.sqrt(nw * nw + nx * nx + ny * ny + nz * nz) || 1;
    q[o] = nw / l; q[o + 1] = nx / l; q[o + 2] = ny / l; q[o + 3] = nz / l;
  }
  return it;
}

// ------------------------------------------------------------------------------------------------- dopasowanie

const _A = new Float64Array(9);
const _q = new Float64Array(MAX_MOC * 3);

/**
 * Punkty mocowania obiektu o w ramie M. X — pozycje węzłów (rama M, NaN — brak), P0 — spoczynek węzłów, rotWezla(k)
 * → macierz 9 obrotu ciała węzła względem ramy M albo null (ciało główne). Wynik w `qOut` (Float64Array 18);
 * zwraca liczbę punktów z żywym węzłem.
 */
export function punktyBiezace(M, o, X, P0, rotWezla, qOut) {
  const m = M.nMoc[o];
  let zywe = 0;
  for (let k = 0; k < m; k++) {
    const w = M.wezel[o * MAX_MOC + k], b = (o * MAX_MOC + k) * 3;
    const x = X[w * 3];
    if (!(x === x)) { qOut[k * 3] = NaN; continue; }
    const dx = M.punkt[b] - P0[w * 3], dy = M.punkt[b + 1] - P0[w * 3 + 1], dz = M.punkt[b + 2] - P0[w * 3 + 2];
    const R = rotWezla ? rotWezla(w) : null;
    if (R) {
      qOut[k * 3] = x + R[0] * dx + R[1] * dy + R[2] * dz;
      qOut[k * 3 + 1] = X[w * 3 + 1] + R[3] * dx + R[4] * dy + R[5] * dz;
      qOut[k * 3 + 2] = X[w * 3 + 2] + R[6] * dx + R[7] * dy + R[8] * dz;
    } else {
      qOut[k * 3] = x + dx; qOut[k * 3 + 1] = X[w * 3 + 1] + dy; qOut[k * 3 + 2] = X[w * 3 + 2] + dz;
    }
    zywe++;
  }
  return zywe;
}

/**
 * Poza i reszty obiektu o z bieżących punktów mocowania q (Float64Array 18, NaN — punkt bez węzła: pomijany).
 * kwat — kwaternion obiektu (ciepły start, Float64Array, offset o·4), Rprior — obrót, do którego przyciągamy (9) albo
 * null (jednostkowy). Wynik: poza[0..11] = wiersze (R | t), reszty (w układzie obiektu) w resztyOut[k·3…] (18).
 * Zwraca największą resztę [j.] (miara wygięcia).
 */
/** Obraz: najdłuższa para z punktem bez węzła (× spoczynkowej) — `dopasujPoze`, „PUNKT BEZ WĘZŁA”. */
const ROZC_BEZ_WEZLA = 1.25;
export function dopasujPoze(M, o, q, kwat, Rprior, poza, resztyOut) {
  const m = M.nMoc[o], P = M.punkt, base = o * MAX_MOC * 3;
  let px = 0, py = 0, pz = 0, qx = 0, qy = 0, qz = 0, c = 0;
  for (let k = 0; k < m; k++) {
    if (!(q[k * 3] === q[k * 3])) continue;
    px += P[base + k * 3]; py += P[base + k * 3 + 1]; pz += P[base + k * 3 + 2];
    qx += q[k * 3]; qy += q[k * 3 + 1]; qz += q[k * 3 + 2];
    c++;
  }
  if (c === 0) return -1;
  px /= c; py /= c; pz /= c; qx /= c; qy /= c; qz /= c;
  _A.fill(0);
  let slad = 0;
  for (let k = 0; k < m; k++) {
    if (!(q[k * 3] === q[k * 3])) continue;
    const ax = P[base + k * 3] - px, ay = P[base + k * 3 + 1] - py, az = P[base + k * 3 + 2] - pz;
    const bx = q[k * 3] - qx, by = q[k * 3 + 1] - qy, bz = q[k * 3 + 2] - qz;
    // A = Σ (q − q̄)(p − p̄)ᵀ, wierszami: A[r][c] = b_r · a_c
    _A[0] += bx * ax; _A[1] += bx * ay; _A[2] += bx * az;
    _A[3] += by * ax; _A[4] += by * ay; _A[5] += by * az;
    _A[6] += bz * ax; _A[7] += bz * ay; _A[8] += bz * az;
    slad += ax * ax + ay * ay + az * az;
  }
  const eps = EPS_OBROTU * Math.max(slad, 1);
  if (Rprior) for (let i = 0; i < 9; i++) _A[i] += eps * Rprior[i];
  else { _A[0] += eps; _A[4] += eps; _A[8] += eps; }
  wyciagnijObrot(_A, kwat, o * 4);
  const R = kwatNaMacierz(kwat, o * 4, _R);
  const tx = qx - (R[0] * px + R[1] * py + R[2] * pz);
  const ty = qy - (R[3] * px + R[4] * py + R[5] * pz);
  const tz = qz - (R[6] * px + R[7] * py + R[8] * pz);
  poza[0] = R[0]; poza[1] = R[1]; poza[2] = R[2]; poza[3] = tx;
  poza[4] = R[3]; poza[5] = R[4]; poza[6] = R[5]; poza[7] = ty;
  poza[8] = R[6]; poza[9] = R[7]; poza[10] = R[8]; poza[11] = tz;
  let mx = 0;
  for (let k = 0; k < MAX_MOC; k++) {
    if (k >= m || !(q[k * 3] === q[k * 3])) { resztyOut[k * 3] = resztyOut[k * 3 + 1] = resztyOut[k * 3 + 2] = 0; continue; }
    const ax = P[base + k * 3], ay = P[base + k * 3 + 1], az = P[base + k * 3 + 2];
    const ex = q[k * 3] - (R[0] * ax + R[1] * ay + R[2] * az + tx);
    const ey = q[k * 3 + 1] - (R[3] * ax + R[4] * ay + R[5] * az + ty);
    const ez = q[k * 3 + 2] - (R[6] * ax + R[7] * ay + R[8] * az + tz);
    // do układu obiektu: Rᵀ e
    resztyOut[k * 3] = R[0] * ex + R[3] * ey + R[6] * ez;
    resztyOut[k * 3 + 1] = R[1] * ex + R[4] * ey + R[7] * ez;
    resztyOut[k * 3 + 2] = R[2] * ex + R[5] * ey + R[8] * ez;
    const d = Math.sqrt(ex * ex + ey * ey + ez * ez);
    if (d > mx) mx = d;
  }
  // AGENT: PUNKT BEZ WĘZŁA (12-10, strażnik rozciągnięć `.tmp/szkielet-opt/rzadki/straz.mjs`): punkt mocowania, którego węzeł
  // zniknął, dostawał resztę 0 — obraz (skóra płyty: R (v + Σ w r) + t) rysował go w miejscu sztywnego dopasowania, a
  // sąsiednie punkty jechały z węzłami: część zgnieciona taranem rysowała się rozciągnięta do 1,8–3,3 × (Iron Skull,
  // `czesc__grodz-*`), choć fizyka (pary z węzłami) mierzyła ≤ 1,05 ×. Teraz bierze resztę najbliższego (w spoczynku) punktu
  // z węzłem — jedzie z nim. Tylko obraz: R, t i miara wygięcia (mx) bez zmian.
  for (let k = 0; k < m; k++) {
    if (q[k * 3] === q[k * 3]) continue;
    let best = -1, bd = Infinity;
    for (let j = 0; j < m; j++) {
      if (!(q[j * 3] === q[j * 3])) continue;
      const dx = P[base + j * 3] - P[base + k * 3], dy = P[base + j * 3 + 1] - P[base + k * 3 + 1], dz = P[base + j * 3 + 2] - P[base + k * 3 + 2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < bd) { bd = d2; best = j; }
    }
    if (best >= 0) { resztyOut[k * 3] = resztyOut[best * 3]; resztyOut[k * 3 + 1] = resztyOut[best * 3 + 1]; resztyOut[k * 3 + 2] = resztyOut[best * 3 + 2]; }
  }
  // …a gdy sąsiad jedzie inaczej niż reszta (zgniot), punkt bez węzła dociągany do ROZC_BEZ_WEZLA × długości spoczynkowej wobec
  // każdego punktu z węzłem (kilka przejść Gaussa–Seidla; strażnik: po samym „najbliższym” zostawało 1,5–1,6 ×)
  for (let it = 0; it < 4; it++) for (let k = 0; k < m; k++) {
    if (q[k * 3] === q[k * 3]) continue;
    for (let j = 0; j < m; j++) {
      if (!(q[j * 3] === q[j * 3])) continue;
      const ax = P[base + k * 3] - P[base + j * 3], ay = P[base + k * 3 + 1] - P[base + j * 3 + 1], az = P[base + k * 3 + 2] - P[base + j * 3 + 2];
      const l0 = Math.sqrt(ax * ax + ay * ay + az * az);
      if (l0 < MIN_PARA) continue;
      const cx = ax + resztyOut[k * 3] - resztyOut[j * 3], cy = ay + resztyOut[k * 3 + 1] - resztyOut[j * 3 + 1], cz = az + resztyOut[k * 3 + 2] - resztyOut[j * 3 + 2];
      const L = Math.sqrt(cx * cx + cy * cy + cz * cz), Lm = ROZC_BEZ_WEZLA * l0;
      if (L <= Lm) continue;
      const f = Lm / L - 1;
      resztyOut[k * 3] += cx * f; resztyOut[k * 3 + 1] += cy * f; resztyOut[k * 3 + 2] += cz * f;
    }
  }
  return mx;
}

/**
 * Największe rozciągnięcie par punktów mocowania obiektu (Δl / l, dodatnie — rozciąganie). Pary krótsze niż MIN_PARA i
 * punkty bez węzła pomijane.
 */
export function rozciagniecie(M, o, q) {
  const m = M.nMoc[o], P = M.punkt, base = o * MAX_MOC * 3;
  let mx = 0;
  for (let a = 0; a < m; a++) {
    if (!(q[a * 3] === q[a * 3])) continue;
    for (let b = a + 1; b < m; b++) {
      if (!(q[b * 3] === q[b * 3])) continue;
      const ax = P[base + b * 3] - P[base + a * 3], ay = P[base + b * 3 + 1] - P[base + a * 3 + 1], az = P[base + b * 3 + 2] - P[base + a * 3 + 2];
      const l0 = Math.sqrt(ax * ax + ay * ay + az * az);
      if (l0 < MIN_PARA) continue;
      const bx = q[b * 3] - q[a * 3], by = q[b * 3 + 1] - q[a * 3 + 1], bz = q[b * 3 + 2] - q[a * 3 + 2];
      const l1 = Math.sqrt(bx * bx + by * by + bz * bz);
      const e = (l1 - l0) / l0;
      if (e > mx) mx = e;
    }
  }
  return mx;
}

/**
 * Warunek oderwania obiektu o. zerwanyWezel(k) → true, gdy węzeł nie istnieje albo ma zerwane ≥ PROG_WEZLA belek.
 * Zwraca PRZYCZYNA.WEZLY / ROZCIAGNIECIE / BRAK.
 */
export function warunekOderwania(M, o, q, zerwanyWezel, progRozc = PROG_ROZCIAGNIECIA) {
  const nr = M.nRozne[o];
  let zerw = 0;
  for (let j = 0; j < nr; j++) if (zerwanyWezel(M.rozne[o * MAX_MOC + j])) zerw++;
  if (zerw * 2 > nr) return PRZYCZYNA.WEZLY;
  if (rozciagniecie(M, o, q) > progRozc * M.wytrz[o]) return PRZYCZYNA.ROZCIAGNIECIE;
  return PRZYCZYNA.BRAK;
}

/**
 * Wagi skórowania wierzchołka (x, y, z — spoczynek w P0) do punktów mocowania obiektu o: w_k ~ 1 / (d² + c²), suma 1.
 * Wynik w out[0..5] (zera dla k ≥ nMoc).
 */
export function wagiSkory(M, o, x, y, z, out, c = C_SKORY) {
  const m = M.nMoc[o], P = M.punkt, base = o * MAX_MOC * 3;
  let s = 0;
  for (let k = 0; k < MAX_MOC; k++) {
    if (k >= m) { out[k] = 0; continue; }
    const dx = x - P[base + k * 3], dy = y - P[base + k * 3 + 1], dz = z - P[base + k * 3 + 2];
    const w = 1 / (dx * dx + dy * dy + dz * dz + c * c);
    out[k] = w; s += w;
  }
  for (let k = 0; k < m; k++) out[k] /= s;
  return out;
}

/** Wierzchołek po skórze: R (v + Σ w_k r_k) + t (poza 12, reszty 18, wagi 6). Wzór shadera (test zgodności). */
export function wierzcholekPoSkorze(poza, reszty, wagi, x, y, z, out) {
  let dx = 0, dy = 0, dz = 0;
  for (let k = 0; k < MAX_MOC; k++) { dx += wagi[k] * reszty[k * 3]; dy += wagi[k] * reszty[k * 3 + 1]; dz += wagi[k] * reszty[k * 3 + 2]; }
  const vx = x + dx, vy = y + dy, vz = z + dz;
  out[0] = poza[0] * vx + poza[1] * vy + poza[2] * vz + poza[3];
  out[1] = poza[4] * vx + poza[5] * vy + poza[6] * vz + poza[7];
  out[2] = poza[8] * vx + poza[9] * vy + poza[10] * vz + poza[11];
  return out;
}

export { _q as _scratchQ };
