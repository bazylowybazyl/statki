// Demo „okręt na szkielecie z płytami” — NAPRAWA TRÓJKĄTÓW PŁYT W OBRAZIE (moduł czysty: tablice → tablice; bez three).
//
// Zgłoszenie 12-10 (Atlas: „miganie / cienie / dziwne trójkąty”, „mrugają silniki main”), pomiar `.tmp/szkielet-opt/atlas-obraz/`:
// GLB płyt z eksportu (`.tmp/blender/fizyka-wspolne/plyty_glb.py`) ma trzy rodzaje wad, które w obrazie walczą o głębię
// (materiał `DoubleSide`, jedna siatka na okręt):
//  1. „Rozdarte” n-kąty: ściana boczna fazy przy ostrym rogu płyty, striangulowana w eksporcie w poprzek płyty — jej
//     trójkąty leżą w płaszczyźnie wierzchu (odwrócone) albo tną płytę, a mają normalne wierzchołków ściany bocznej
//     (np. `plyta__poklad-174`, trójkąty 27 i 29). Cieniowane jak ściana boczna, wygrywają z wierzchem połową
//     czworokąta → „pół płyty ciemniejsze / jaśniejsze”, kliny przy wieżach. Naprawa: trójkąt, którego normalne
//     wierzchołków odchodzą od normalnej z nawinięcia o > 60°, dostaje własne wierzchołki z normalną z nawinięcia.
//  2. Duplikaty w jednej płaszczyźnie w obrębie obiektu: odwrócone (warstwa bez grubości — Atlas 4577 par) i zgodne
//     (żar silników `atlasZar`, emisja ×40, leży DOKŁADNIE na `stalCiemna` — 170 trójkątów: walka o głębię żaru z ciemną
//     stalą = mruganie silników MAIN z bloomem). Naprawa: trójkąt zakryty w całości przez trójkąty tej samej płaszczyzny
//     znika — z pary odwróconej zostaje ten zwrócony na zewnątrz obiektu, z pary zgodnej — emisyjny (żar), inaczej
//     pierwszy.
//  3. Części (`czesc__…`) w jednej płaszczyźnie z płytami innych obiektów (ściany nadbudówki × wnęki, z = 70): części
//     cofnięte o `CZESC_W_GLAB` j. wzdłuż normalnej — płyta (pancerz) leży na wierzchu.
// Tylko obraz: dane trafień i fizyka (`partieZGlb` → `trafienia`) bez zmian.

/** Odchylenie normalnych wierzchołków od normalnej z nawinięcia, od którego trójkąt jest „rozdarty” (cos 60°). */
export const PROG_NORMALNEJ = 0.5;
/** Cofnięcie części pod płyty [j.] (bufor głębi kamery dema: ~0,0005 j.). */
export const CZESC_W_GLAB = 0.03;
const TOL_PLASZCZYZNY = 0.01, TOL_KIERUNKU = 0.9999;

/**
 * @param g { pos (Float32 ×3), nor (Float32 ×3), col (Uint8 ×4), skA, skB (Uint8 ×4), obj (Float32: obiekt + mat · objMat), idx (Uint32) }
 * @param o { objMat, emisyjny: (mat) => bool, typ: Uint8Array | null (1 — część), wlaczone: { normalne, duplikaty, czesci } }
 * Zwraca { g: nowe tablice, stat: { normalne, odwrocone, zgodne, czesci } }.
 */
export function naprawTrojkaty(g, o) {
  const { pos, nor, obj, idx } = g, OM = o.objMat, W = o.wlaczone || {};
  const nT = idx.length / 3;
  const fn = new Float64Array(nT * 3), fd = new Float64Array(nT), pole = new Float64Array(nT);
  const zla = new Uint8Array(nT), usun = new Uint8Array(nT);
  const stat = { normalne: 0, odwrocone: 0, zgodne: 0, czesci: 0 };
  for (let t = 0; t < nT; t++) {
    const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    pole[t] = l / 2;
    if (l < 1e-9) continue;
    nx /= l; ny /= l; nz /= l;
    fn[t * 3] = nx; fn[t * 3 + 1] = ny; fn[t * 3 + 2] = nz; fd[t] = nx * pos[a] + ny * pos[a + 1] + nz * pos[a + 2];
    if (W.normalne !== false) {
      let m = 1;
      for (const k of [a, b, c]) { const d = nx * nor[k] + ny * nor[k + 1] + nz * nor[k + 2]; if (d < m) m = d; }
      if (m < PROG_NORMALNEJ) { zla[t] = 1; stat.normalne++; }
    }
  }
  if (W.duplikaty !== false) duplikaty(g, o, nT, fn, fd, pole, usun, stat);
  // wyjście: trójkąty bez usuniętych; „rozdarte” na własnych wierzchołkach z normalną z nawinięcia
  let nZle = 0, nZost = 0;
  for (let t = 0; t < nT; t++) if (!usun[t]) { nZost++; if (zla[t]) nZle++; }
  const nW0 = pos.length / 3, nW = nW0 + nZle * 3;
  const P = new Float32Array(nW * 3), N = new Float32Array(nW * 3), C = new Uint8Array(nW * 4), A = new Uint8Array(nW * 4), B = new Uint8Array(nW * 4), O = new Float32Array(nW);
  P.set(pos); N.set(nor); C.set(g.col); A.set(g.skA); B.set(g.skB); O.set(obj);
  const I = new Uint32Array(nZost * 3);
  let w = nW0, i = 0;
  for (let t = 0; t < nT; t++) {
    if (usun[t]) continue;
    for (let q = 0; q < 3; q++) {
      const k = idx[t * 3 + q];
      if (!zla[t]) { I[i++] = k; continue; }
      P[w * 3] = pos[k * 3]; P[w * 3 + 1] = pos[k * 3 + 1]; P[w * 3 + 2] = pos[k * 3 + 2];
      N[w * 3] = fn[t * 3]; N[w * 3 + 1] = fn[t * 3 + 1]; N[w * 3 + 2] = fn[t * 3 + 2];
      for (let c = 0; c < 4; c++) { C[w * 4 + c] = g.col[k * 4 + c]; A[w * 4 + c] = g.skA[k * 4 + c]; B[w * 4 + c] = g.skB[k * 4 + c]; }
      O[w] = obj[k];
      I[i++] = w++;
    }
  }
  // części pod płyty: cofnięcie wzdłuż normalnej (po naprawie normalnych)
  if (o.typ && W.czesci !== false) {
    for (let k = 0; k < nW; k++) {
      if (o.typ[O[k] % OM] !== 1) continue;
      P[k * 3] -= N[k * 3] * CZESC_W_GLAB; P[k * 3 + 1] -= N[k * 3 + 1] * CZESC_W_GLAB; P[k * 3 + 2] -= N[k * 3 + 2] * CZESC_W_GLAB;
      stat.czesci++;
    }
  }
  return { g: { pos: P, nor: N, col: C, skA: A, skB: B, obj: O, idx: I }, stat };
}

// Duplikaty w jednej płaszczyźnie w obrębie obiektu: trójkąt usuwany tylko, gdy jego wierzchołki i środek leżą w
// trójkątach zostających tej samej płaszczyzny (zakryty — bez dziur).
function duplikaty(g, o, nT, fn, fd, pole, usun, stat) {
  const { pos, obj, idx } = g, OM = o.objMat;
  // trójkąty po obiekcie, w obiekcie po |d| płaszczyzny w postaci kanonicznej (normalna ze znakiem pierwszej dużej składowej +)
  const ob = new Int32Array(nT), dk = new Float64Array(nT), zn = new Int8Array(nT);
  const kol = [];
  for (let t = 0; t < nT; t++) {
    ob[t] = obj[idx[t * 3]] % OM;
    if (pole[t] <= 1e-9) continue;
    const nx = fn[t * 3], ny = fn[t * 3 + 1], nz = fn[t * 3 + 2];
    const s = Math.abs(nx) > 1e-3 ? Math.sign(nx) : Math.abs(ny) > 1e-3 ? Math.sign(ny) : Math.sign(nz);
    zn[t] = s; dk[t] = s * fd[t];
    kol.push(t);
  }
  kol.sort((a, b) => ob[a] - ob[b] || dk[a] - dk[b]);
  // środek obiektu (wierzchołki trójkątów) — kierunek „na zewnątrz” w parze odwróconej
  const sr = new Map();
  for (let t = 0; t < nT; t++) {
    let e = sr.get(ob[t]); if (!e) sr.set(ob[t], e = [0, 0, 0, 0]);
    for (let q = 0; q < 3; q++) { const k = idx[t * 3 + q] * 3; e[0] += pos[k]; e[1] += pos[k + 1]; e[2] += pos[k + 2]; e[3]++; }
  }
  const nazewnatrz = (t) => {
    const e = sr.get(ob[t]); let cx = 0, cy = 0, cz = 0;
    for (let q = 0; q < 3; q++) { const k = idx[t * 3 + q] * 3; cx += pos[k] / 3; cy += pos[k + 1] / 3; cz += pos[k + 2] / 3; }
    return fn[t * 3] * (cx - e[0] / e[3]) + fn[t * 3 + 1] * (cy - e[1] / e[3]) + fn[t * 3 + 2] * (cz - e[2] / e[3]);
  };
  const em = (t) => (o.emisyjny ? o.emisyjny(Math.floor(obj[idx[t * 3]] / OM)) : false);
  const grupa = [];
  for (let i = 0; i < kol.length;) {
    // grupa: ten sam obiekt i płaszczyzna (|d| w tolerancji, normalne równoległe)
    let j = i + 1;
    while (j < kol.length && ob[kol[j]] === ob[kol[i]] && dk[kol[j]] - dk[kol[j - 1]] < TOL_PLASZCZYZNY) j++;
    if (j - i >= 2) {
      for (let a = i; a < j; a++) {
        const ta = kol[a];
        grupa.length = 0;
        for (let b = i; b < j; b++) {
          const tb = kol[b];
          if (tb === ta) continue;
          const d = fn[ta * 3] * fn[tb * 3] + fn[ta * 3 + 1] * fn[tb * 3 + 1] + fn[ta * 3 + 2] * fn[tb * 3 + 2];
          if (Math.abs(d) < TOL_KIERUNKU || Math.abs(dk[ta] - dk[tb]) > TOL_PLASZCZYZNY) continue;
          grupa.push(tb);
        }
        if (!grupa.length) continue;
        // ta jest do usunięcia, gdy przegrywa z każdym trójkątem, który go zakrywa (i ten zostaje)
        let pokrywa = [];
        for (const tb of grupa) {
          if (usun[tb]) continue;
          const d = fn[ta * 3] * fn[tb * 3] + fn[ta * 3 + 1] * fn[tb * 3 + 1] + fn[ta * 3 + 2] * fn[tb * 3 + 2];
          let przegrywa;
          if (d > 0) { const ea = em(ta), eb = em(tb); przegrywa = ea !== eb ? !ea : tb < ta; }
          else { const za = nazewnatrz(ta), zb = nazewnatrz(tb); przegrywa = Math.abs(za - zb) > 1e-6 ? za < zb : tb < ta; }
          if (przegrywa) pokrywa.push(tb);
        }
        if (!pokrywa.length || !zakryty(ta, pokrywa, pos, idx, fn)) continue;
        usun[ta] = 1;
        const d0 = fn[ta * 3] * fn[pokrywa[0] * 3] + fn[ta * 3 + 1] * fn[pokrywa[0] * 3 + 1] + fn[ta * 3 + 2] * fn[pokrywa[0] * 3 + 2];
        if (d0 > 0) stat.zgodne++; else stat.odwrocone++;
      }
    }
    i = j;
  }
}

// wierzchołki i środek trójkąta ta w sumie trójkątów lista (ta sama płaszczyzna; test w rzucie wzdłuż normalnej ta)
function zakryty(ta, lista, pos, idx, fn) {
  const nx = fn[ta * 3], ny = fn[ta * 3 + 1], nz = fn[ta * 3 + 2];
  const pk = [];
  let cx = 0, cy = 0, cz = 0;
  for (let q = 0; q < 3; q++) { const k = idx[ta * 3 + q] * 3; pk.push([pos[k], pos[k + 1], pos[k + 2]]); cx += pos[k] / 3; cy += pos[k + 1] / 3; cz += pos[k + 2] / 3; }
  pk.push([cx, cy, cz]);
  // punkty przesunięte o włos ku środkowi (wierzchołki na krawędziach sąsiadów)
  for (let q = 0; q < 3; q++) for (let c = 0; c < 3; c++) pk[q][c] += (pk[3][c] - pk[q][c]) * 1e-3;
  for (const p of pk) {
    let w = false;
    for (const tb of lista) if (wTrojkacie(p, tb, pos, idx, nx, ny, nz)) { w = true; break; }
    if (!w) return false;
  }
  return true;
}
function wTrojkacie(p, t, pos, idx, nx, ny, nz) {
  let s0 = 0;
  for (let e = 0; e < 3; e++) {
    const a = idx[t * 3 + e] * 3, b = idx[t * 3 + (e + 1) % 3] * 3;
    const abx = pos[b] - pos[a], aby = pos[b + 1] - pos[a + 1], abz = pos[b + 2] - pos[a + 2];
    const apx = p[0] - pos[a], apy = p[1] - pos[a + 1], apz = p[2] - pos[a + 2];
    const s = nx * (aby * apz - abz * apy) + ny * (abz * apx - abx * apz) + nz * (abx * apy - aby * apx);
    const sl = Math.sqrt(abx * abx + aby * aby + abz * abz) * 1e-4;
    if (Math.abs(s) <= sl) continue;           // na krawędzi
    const z = Math.sign(s);
    if (s0 && z !== s0) return false;
    s0 = z;
  }
  return true;
}
