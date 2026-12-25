import { podzielPlyty } from './podzialPlyt.js';
// Demo „okręt na szkielecie z płytami” — CZYTNIK GLB (moduł czysty: ArrayBuffer → tablice; bez three).
//
// `pancernik-tn-plyty.glb` (1687 obiektów `plyta__…` / `czesc__…`, 2782 prymitywy, 13 materiałów) → PARTIE po
// materiale: jedna geometria na materiał (≤ 13 rysunków zamiast 1687), na wierzchołek identyfikator obiektu (indeks
// w `plyty.json`) i wagi skórowania do 6 punktów mocowania. Układ: GLB +Y góra → okręt (x, −z, y), minus środek masy
// szkieletu (rama P0). 23 węzły mają transformację (wieża główna, koła rdzenia, broń) — wierzchołki przez macierz węzła.
// Do trafień: wszystkie wierzchołki w jednej tablicy + trójkąty pogrupowane po obiekcie.
import { MAX_MOC, wagiSkory } from '../plyty/mocowania.js';

const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

export function parsujGlb(ab) {
  const dv = new DataView(ab);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('to nie jest GLB');
  const jl = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 20, jl)));
  const binOff = 20 + jl + 8, binLen = dv.getUint32(20 + jl, true);
  return { json, bin: new Uint8Array(ab, binOff, binLen) };
}

function akcesor(glb, i) {
  const { json, bin } = glb;
  const a = json.accessors[i], bv = json.bufferViews[a.bufferView];
  const T = COMP[a.componentType], nc = NCOMP[a.type];
  const off = bin.byteOffset + (bv.byteOffset || 0) + (a.byteOffset || 0);
  const stride = bv.byteStride || 0;
  if (!stride || stride === T.BYTES_PER_ELEMENT * nc) {
    if (off % T.BYTES_PER_ELEMENT === 0) return { d: new T(bin.buffer, off, a.count * nc), nc, count: a.count, norm: !!a.normalized, T };
    return { d: new T(bin.buffer.slice(off, off + a.count * nc * T.BYTES_PER_ELEMENT)), nc, count: a.count, norm: !!a.normalized, T };
  }
  const out = new T(a.count * nc), src = new T(bin.buffer.slice(off, off + a.count * stride));
  const s = stride / T.BYTES_PER_ELEMENT;
  for (let k = 0; k < a.count; k++) for (let c = 0; c < nc; c++) out[k * nc + c] = src[k * s + c];
  return { d: out, nc, count: a.count, norm: !!a.normalized, T };
}

function macierzTRS(n) {
  if (n.matrix) return Float64Array.from(n.matrix);
  const [tx, ty, tz] = n.translation || [0, 0, 0];
  const [qx, qy, qz, qw] = n.rotation || [0, 0, 0, 1];
  const [sx, sy, sz] = n.scale || [1, 1, 1];
  const x2 = qx + qx, y2 = qy + qy, z2 = qz + qz;
  const xx = qx * x2, xy = qx * y2, xz = qx * z2, yy = qy * y2, yz = qy * z2, zz = qz * z2, wx = qw * x2, wy = qw * y2, wz = qw * z2;
  return Float64Array.from([
    (1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0,
    (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0,
    (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0,
    tx, ty, tz, 1]);
}

/**
 * Partie po materiale i dane trafień.
 * @param glb        `parsujGlb`
 * @param indeksObiektu  Map nazwa → indeks w plyty.json
 * @param M          mocowania (`mocowaniaZJson` z tym samym com) — wagi skórowania
 * @param com        środek masy szkieletu (rama P0)
 * Zwraca { partie: [{ material (json), pos, nor, col (Uint8 ×4), skinA, skinB (Uint8 ×4 unorm), obj (Float32), idx (Uint32),
 * wierzcholki, trojkaty }], trafienia: { pos, triStart, tri }, brakujace: [nazwy spoza plyty.json], wierzcholki, trojkaty }.
 */
export function partieZGlb(glb, indeksObiektu, M, com, uklad = null) {
  const us = uklad?.s || 1, udx = uklad?.dx || 0, udy = uklad?.dy || 0;
  const { json } = glb;
  const nMat = json.materials.length;
  // 1) zbiór prymitywów z obiektem i macierzą węzła (sceny i dzieci)
  const prym = [];
  const brak = [];
  const odwiedz = (ni, parent) => {
    const node = json.nodes[ni];
    const Ml = macierzTRS(node);
    const Mw = parent ? mnoz4(parent, Ml) : Ml;
    if (node.mesh !== undefined) {
      const nazwa = node.name || json.meshes[node.mesh].name;
      const o = indeksObiektu.get(nazwa);
      if (o === undefined) brak.push(nazwa);
      else for (const p of json.meshes[node.mesh].primitives) prym.push({ p, o, M: Mw });
    }
    for (const c of node.children || []) odwiedz(c, Mw);
  };
  const scena = json.scenes?.[json.scene || 0];
  for (const ni of scena ? scena.nodes : json.nodes.map((_, i) => i)) odwiedz(ni, null);
  // 2) rozmiary partii
  const nW = new Int32Array(nMat), nI = new Int32Array(nMat);
  for (const q of prym) { const m = q.p.material ?? 0; nW[m] += json.accessors[q.p.attributes.POSITION].count; nI[m] += json.accessors[q.p.indices].count; }
  const partie = [];
  for (let m = 0; m < nMat; m++) {
    partie.push({ material: json.materials[m], indeks: m, pos: new Float32Array(nW[m] * 3), nor: new Float32Array(nW[m] * 3), col: new Uint8Array(nW[m] * 4),
      skinA: new Uint8Array(nW[m] * 4), skinB: new Uint8Array(nW[m] * 4), obj: new Float32Array(nW[m]), idx: new Uint32Array(nI[m]), wierzcholki: nW[m], trojkaty: nI[m] / 3, _w: 0, _i: 0 });
  }
  // 3) wypełnienie
  const nOb = M.n;
  const wagi = new Float64Array(MAX_MOC);
  for (const q of prym) {
    const pm = q.p.material ?? 0, P = partie[pm], o = q.o, Mw = q.M;
    const pos = akcesor(glb, q.p.attributes.POSITION), nor = q.p.attributes.NORMAL !== undefined ? akcesor(glb, q.p.attributes.NORMAL) : null;
    const col = q.p.attributes.COLOR_0 !== undefined ? akcesor(glb, q.p.attributes.COLOR_0) : null;
    const ind = akcesor(glb, q.p.indices);
    const w0 = P._w;
    for (let k = 0; k < pos.count; k++) {
      const x = pos.d[k * 3], y = pos.d[k * 3 + 1], z = pos.d[k * 3 + 2];
      const gx = Mw[0] * x + Mw[4] * y + Mw[8] * z + Mw[12], gy = Mw[1] * x + Mw[5] * y + Mw[9] * z + Mw[13], gz = Mw[2] * x + Mw[6] * y + Mw[10] * z + Mw[14];
      // GLB → okręt: (x, −z, y), minus środek masy
      const vx = us * gx + udx - com[0], vy = -us * gz + udy - com[1], vz = us * gy - com[2];
      const w = w0 + k;
      P.pos[w * 3] = vx; P.pos[w * 3 + 1] = vy; P.pos[w * 3 + 2] = vz;
      if (nor) {
        const a = nor.d[k * 3], b = nor.d[k * 3 + 1], c = nor.d[k * 3 + 2];
        let nx = Mw[0] * a + Mw[4] * b + Mw[8] * c, ny = Mw[1] * a + Mw[5] * b + Mw[9] * c, nz = Mw[2] * a + Mw[6] * b + Mw[10] * c;
        const l = Math.hypot(nx, ny, nz) || 1;
        P.nor[w * 3] = nx / l; P.nor[w * 3 + 1] = -nz / l; P.nor[w * 3 + 2] = ny / l;
      } else P.nor[w * 3 + 2] = 1;
      if (col) {
        const s = col.norm ? (col.T === Uint16Array ? 255 / 65535 : col.T === Uint8Array ? 1 : 255) : 255;
        for (let c = 0; c < 4; c++) P.col[w * 4 + c] = c < col.nc ? Math.max(0, Math.min(255, Math.round(col.d[k * col.nc + c] * s))) : 255;
      } else P.col.fill(255, w * 4, w * 4 + 4);
      P.obj[w] = o;
      wagiSkory(M, o, vx, vy, vz, wagi);
      // unorm8 z zaokrągleniem; suma poprawiana w shaderze (dzielenie przez Σ)
      for (let c = 0; c < 4; c++) P.skinA[w * 4 + c] = Math.round(wagi[c] * 255);
      P.skinB[w * 4] = Math.round(wagi[4] * 255); P.skinB[w * 4 + 1] = Math.round(wagi[5] * 255);
      if (P.skinA[w * 4] + P.skinA[w * 4 + 1] + P.skinA[w * 4 + 2] + P.skinA[w * 4 + 3] + P.skinB[w * 4] + P.skinB[w * 4 + 1] === 0) {
        // wszystkie wagi zaokrąglone do zera (nie powinno się zdarzyć) — najbliższy punkt
        let bk = 0; for (let c = 1; c < MAX_MOC; c++) if (wagi[c] > wagi[bk]) bk = c;
        if (bk < 4) P.skinA[w * 4 + bk] = 255; else P.skinB[w * 4 + bk - 4] = 255;
      }
    }
    for (let t = 0; t < ind.count; t++) P.idx[P._i + t] = ind.d[t] + w0;
    P._i += ind.count; P._w += pos.count;
  }
  // 4) Te same wierzchołki i bajty wag w trafieniach i obrazie. Dla mapy
  // wysokości i sztywnych płyt zachowujemy tańsze, oryginalne trójkąty.
  const oryginal = partie.map(p => p.idx);
  let totW = 0;
  for (const p of partie) {
    delete p._w; delete p._i;
    p.idxP0 = p.idx;
    podzielPlyty(p, M);
    totW += p.wierzcholki;
  }
  // Pozycje partii to wycinki tej samej tablicy co trafienia (jedna kopia na model). Nikt ich potem nie zmienia.
  const pos = new Float32Array(totW * 3), wagiTrafien = new Uint8Array(totW * MAX_MOC);
  let off = 0;
  for (const p of partie) {
    pos.set(p.pos, off * 3);
    p.pos = pos.subarray(off * 3, (off + p.wierzcholki) * 3);
    for (let w = 0; w < p.wierzcholki; w++) {
      const iw = (off + w) * MAX_MOC;
      for (let c = 0; c < 4; c++) wagiTrafien[iw + c] = p.skinA[w * 4 + c];
      wagiTrafien[iw + 4] = p.skinB[w * 4]; wagiTrafien[iw + 5] = p.skinB[w * 4 + 1];
    }
    off += p.wierzcholki;
  }
  function grupuj(indeksy) {
    const triStart = new Int32Array(nOb + 1);
    for (let m = 0; m < nMat; m++) {
      const idx = indeksy[m], obj = partie[m].obj;
      for (let t = 0; t < idx.length; t += 3) triStart[obj[idx[t]] + 1] += 3;
    }
    for (let o = 0; o < nOb; o++) triStart[o + 1] += triStart[o];
    const tri = new Uint32Array(triStart[nOb]), wsk = triStart.slice(0, nOb);
    let baza = 0;
    for (let m = 0; m < nMat; m++) {
      const idx = indeksy[m], p = partie[m];
      for (let t = 0; t < idx.length; t += 3) {
        const o = p.obj[idx[t]], q = wsk[o];
        tri[q] = idx[t] + baza; tri[q + 1] = idx[t + 1] + baza; tri[q + 2] = idx[t + 2] + baza;
        wsk[o] = q + 3;
      }
      baza += p.wierzcholki;
    }
    return { pos, triStart, tri, wagi: wagiTrafien };
  }
  const trafienia = grupuj(oryginal);
  trafienia.zagiete = grupuj(partie.map(p => p.idx));
  return { partie: partie.filter(p => p.wierzcholki > 0), trafienia, brakujace: brak, wierzcholki: totW, trojkaty: trafienia.zagiete.tri.length / 3 };
}

/** Pola partii, które czyta tylko budowa obrazu przy wczytywaniu gry. */
const POLA_OBRAZU = ['nor', 'col', 'skinA', 'skinB', 'obj', 'idx', 'idxP0'];
/**
 * Oddaje dane obrazu partii modelu `d` (`daneModelu`): normalne, barwy, wagi, numery płyt i indeksy. Geometria jest już wtedy
 * zbudowana, a na dwanaście modeli było tego 300 MB na stronie i drugie tyle w workerze fizyki, który ich nie czyta. Zostają materiały, liczby i
 * pozycje (wspólne z trafieniami). AGENT: kto czyta te pola po odsłonięciu gry, dostaje błąd z nazwą, a nie pusty obraz: niech policzy
 * swoje przy wczytywaniu. → oddane bajty
 */
export function oddajPartie(d) {
  let bajty = 0;
  for (const p of d.glb.partie) {
    if (p.oddana) continue;
    const byly = new Set();
    for (const pole of POLA_OBRAZU) {
      const a = p[pole];
      if (a && !byly.has(a)) { byly.add(a); bajty += a.byteLength; }
      Object.defineProperty(p, pole, { configurable: true, get() { throw new Error(`partia „${p.material?.name}” modelu ${d.klucz}: pole „${pole}” oddane po wczytaniu gry (oddajPartie)`); } });
    }
    p.oddana = true;
  }
  return bajty;
}

/** Wszystkie trójkąty GLB w układzie okrętu (bez środka masy) — model taranu i mapa wysokości. */
export function trojkatyGlb(glb, { pomin = null } = {}) {
  const { json } = glb;
  const pos = [], idx = [];
  let baza = 0;
  const odwiedz = (ni, parent) => {
    const node = json.nodes[ni];
    const Mw = parent ? mnoz4(parent, macierzTRS(node)) : macierzTRS(node);
    if (node.mesh !== undefined && !(pomin && pomin(node.name || ''))) {
      for (const p of json.meshes[node.mesh].primitives) {
        const a = akcesor(glb, p.attributes.POSITION), ind = akcesor(glb, p.indices);
        for (let k = 0; k < a.count; k++) {
          const x = a.d[k * 3], y = a.d[k * 3 + 1], z = a.d[k * 3 + 2];
          const gx = Mw[0] * x + Mw[4] * y + Mw[8] * z + Mw[12], gy = Mw[1] * x + Mw[5] * y + Mw[9] * z + Mw[13], gz = Mw[2] * x + Mw[6] * y + Mw[10] * z + Mw[14];
          pos.push(gx, -gz, gy);
        }
        for (let t = 0; t < ind.count; t++) idx.push(ind.d[t] + baza);
        baza += a.count;
      }
    }
    for (const c of node.children || []) odwiedz(c, Mw);
  };
  const scena = json.scenes?.[json.scene || 0];
  for (const ni of scena ? scena.nodes : json.nodes.map((_, i) => i)) odwiedz(ni, null);
  return { pos: Float32Array.from(pos), idx: Uint32Array.from(idx) };
}

/**
 * Partie po materiale BEZ obiektów (model taranu: sztywna bryła): { material, pos, nor, col, idx } w układzie okrętu.
 */
export function partieProste(glb, { pomin = null } = {}) {
  const { json } = glb;
  const lista = json.materials.map((m) => ({ material: m, pos: [], nor: [], col: [], idx: [], baza: 0 }));
  const odwiedz = (ni, parent) => {
    const node = json.nodes[ni];
    const Mw = parent ? mnoz4(parent, macierzTRS(node)) : macierzTRS(node);
    if (node.mesh !== undefined && !(pomin && pomin(node.name || ''))) {
      for (const p of json.meshes[node.mesh].primitives) {
        const L = lista[p.material ?? 0];
        const a = akcesor(glb, p.attributes.POSITION), ind = akcesor(glb, p.indices);
        const nor = p.attributes.NORMAL !== undefined ? akcesor(glb, p.attributes.NORMAL) : null;
        const col = p.attributes.COLOR_0 !== undefined ? akcesor(glb, p.attributes.COLOR_0) : null;
        for (let k = 0; k < a.count; k++) {
          const x = a.d[k * 3], y = a.d[k * 3 + 1], z = a.d[k * 3 + 2];
          const gx = Mw[0] * x + Mw[4] * y + Mw[8] * z + Mw[12], gy = Mw[1] * x + Mw[5] * y + Mw[9] * z + Mw[13], gz = Mw[2] * x + Mw[6] * y + Mw[10] * z + Mw[14];
          L.pos.push(gx, -gz, gy);
          if (nor) {
            const u = nor.d[k * 3], v = nor.d[k * 3 + 1], w = nor.d[k * 3 + 2];
            const nx = Mw[0] * u + Mw[4] * v + Mw[8] * w, ny = Mw[1] * u + Mw[5] * v + Mw[9] * w, nz = Mw[2] * u + Mw[6] * v + Mw[10] * w;
            const l = Math.hypot(nx, ny, nz) || 1;
            L.nor.push(nx / l, -nz / l, ny / l);
          } else { L.nor.push(0, 0, 1); L.bezNormalnych = true; }
          if (col) { const s = col.norm ? (col.T === Uint16Array ? 255 / 65535 : 1) : 255; for (let c = 0; c < 4; c++) L.col.push(c < col.nc ? Math.round(col.d[k * col.nc + c] * s) : 255); }
          else L.col.push(255, 255, 255, 255);
        }
        for (let t = 0; t < ind.count; t++) L.idx.push(ind.d[t] + L.baza);
        L.baza += a.count;
      }
    }
    for (const c of node.children || []) odwiedz(c, Mw);
  };
  const scena = json.scenes?.[json.scene || 0];
  for (const ni of scena ? scena.nodes : json.nodes.map((_, i) => i)) odwiedz(ni, null);
  return lista.filter((L) => L.idx.length > 0).map((L) => ({ material: L.material, pos: Float32Array.from(L.pos), nor: Float32Array.from(L.nor), col: Uint8Array.from(L.col), idx: Uint32Array.from(L.idx), bezNormalnych: L.bezNormalnych }));
}

function mnoz4(a, b) {
  const o = new Float64Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
}
