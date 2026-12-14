// ============================================================
// NOWA GRA — FAZA KRAWĘDZI PŁYT (runda 2–3 światła kadłuba, 2026-12-14): dane geometrii pod udawane zaokrąglenie twardych
// krawędzi (moduł czysty: bez three; test).
//
// Krawędź TWARDA = prawdziwy GRZBIET: ma sąsiada po POZYCJACH (spawanie w siatce `krok`) z normalną odchyloną ponad próg
// i ugiętego od ściany (wypukłość: trzeci wierzchołek sąsiada pod płaszczyzną trójkąta). Krawędź bez sąsiada (cięcia
// `naprawTrojkaty`, T-złącza, szwy płyt leżących na płaskiej powierzchni, brzegi otwartych blach) — BEZ fazy (runda 3:
// przerywane linie na płaskich szwach). Wklęsłe i gładkie — bez fazy. Kopia tylna tej samej ściany (płyty dwustronne:
// sąsiad w płaszczyźnie z odwrotną normalną) to nie sąsiad.
// Narożnik dostaje vec4: składowa i = odległość narożnika od prostej krawędzi i (krawędź i — naprzeciw narożnika i), dla
// krawędzi nietwardych `FAZA_DUZO` we wszystkich narożnikach; liniowa interpolacja daje we fragmencie DOKŁADNĄ odległość od
// każdej twardej krawędzi. Narożniki nie są wspólne między trójkątami → geometria bez indeksu (rozindeksowana).
// Normalna trójkąta do wypukłości = suma normalnych wierzchołków (nawinięcie trójkątów w GLB bywa niespójne).
// SZYBKOŚĆ (runda 3): spawanie i krawędzie na tablicach typowanych z haszem liczbowym (adresowanie otwarte), bez kluczy
// tekstowych i `Map`; wynik od razu w float16 (`fazaH`, szybka zamiana bitowa) — dawniej 0,2–1,8 s na model.
// ============================================================

/** Odległość „krawędź nie jest twarda” (float16: dokładnie reprezentowalna, interpolacja stałej = ta sama stała). */
export const FAZA_DUZO = 4096;
export const FAZA_NASTAWY = Object.freeze({ progKata: 28, krok: 1e-3 });

const _f32 = new Float32Array(1), _u32 = new Uint32Array(_f32.buffer);
/** float32 → bity float16 (obcięcie mantysy z zaokrągleniem; zakres fazy: 0 … 4096, bez NaN). */
export function naF16(v) {
  _f32[0] = v;
  const x = _u32[0], s = (x >>> 16) & 0x8000;
  const e = ((x >>> 23) & 0xff) - 127 + 15;
  if (e <= 0) return s;                       // podnormalne → 0 (odległości < 6e-5 j.)
  if (e >= 31) return s | 0x7bff;             // poza zakresem → największa skończona
  const m = x & 0x7fffff;
  let h = s | (e << 10) | (m >>> 13);
  if (m & 0x1000) h++;                        // zaokrąglenie połówką
  return h;
}

/** Hasz trzech liczb całkowitych (32 bity). */
function hasz3(a, b, c) {
  let h = Math.imul(a, 0x9e3779b1) ^ Math.imul(b, 0x85ebca77) ^ Math.imul(c, 0xc2b2ae3d);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12;
  return h >>> 0;
}

/**
 * pos, nor (Float32Array × 3 na wierzchołek), idx (indeksy trójkątów) → { narozniki, faza (Float32Array × 4),
 * fazaH (Uint16Array × 4 — float16), rozindeksuj(tablica, składowe), stat }.
 */
export function fazaKrawedzi(pos, nor, idx, opcje = {}) {
  const prog = Math.cos((opcje.progKata ?? FAZA_NASTAWY.progKata) * Math.PI / 180);
  const krok = opcje.krok ?? FAZA_NASTAWY.krok;
  const nV = pos.length / 3, nT = idx.length / 3;
  // ── spawanie po pozycji: hasz liczbowy, adresowanie otwarte ──
  const q = new Int32Array(nV * 3);
  for (let i = 0; i < nV * 3; i++) q[i] = Math.round(pos[i] / krok);
  let cap = 1; while (cap < nV * 2) cap <<= 1;
  const tab = new Int32Array(cap).fill(-1);
  const kan = new Int32Array(nV), wzor = new Int32Array(nV);   // wierzchołek → id kanoniczne; id → wierzchołek wzorcowy
  let nk = 0;
  for (let v = 0; v < nV; v++) {
    const a = q[v * 3], b = q[v * 3 + 1], c = q[v * 3 + 2];
    let s = hasz3(a, b, c) & (cap - 1);
    for (;;) {
      const id = tab[s];
      if (id < 0) { tab[s] = nk; wzor[nk] = v; kan[v] = nk++; break; }
      const w = wzor[id];
      if (q[w * 3] === a && q[w * 3 + 1] === b && q[w * 3 + 2] === c) { kan[v] = id; break; }
      s = (s + 1) & (cap - 1);
    }
  }
  // ── normalne trójkątów (z normalnych wierzchołków) ──
  const nTr = new Float32Array(nT * 3);
  for (let t = 0; t < nT; t++) {
    let x = 0, y = 0, z = 0;
    for (let k = 0; k < 3; k++) { const v = idx[t * 3 + k]; x += nor[v * 3]; y += nor[v * 3 + 1]; z += nor[v * 3 + 2]; }
    const l = Math.sqrt(x * x + y * y + z * z) || 1;
    nTr[t * 3] = x / l; nTr[t * 3 + 1] = y / l; nTr[t * 3 + 2] = z / l;
  }
  // ── krawędzie (para id kanonicznych, mniejszy pierwszy) → lista trójkątów: hasz + listy łączone ──
  const nE = nT * 3;
  let capE = 1; while (capE < nE * 2) capE <<= 1;
  const eTab = new Int32Array(capE).fill(-1);       // slot → numer krawędzi unikalnej
  const eA = new Int32Array(nE), eB = new Int32Array(nE), eGlowa = new Int32Array(nE).fill(-1);
  const wpisNast = new Int32Array(nE), wpisTr = new Int32Array(nE), krawTr = new Int32Array(nE).fill(-1);
  let nU = 0;
  for (let t = 0; t < nT; t++) {
    for (let e = 0; e < 3; e++) {
      let a = kan[idx[t * 3 + (e + 1) % 3]], b = kan[idx[t * 3 + (e + 2) % 3]];
      if (a === b) continue;
      if (a > b) { const x = a; a = b; b = x; }
      let s = hasz3(a, b, 0x51ed27) & (capE - 1), u;
      for (;;) {
        u = eTab[s];
        if (u < 0) { u = nU++; eTab[s] = u; eA[u] = a; eB[u] = b; break; }
        if (eA[u] === a && eB[u] === b) break;
        s = (s + 1) & (capE - 1);
      }
      const w = t * 3 + e;
      wpisTr[w] = t; wpisNast[w] = eGlowa[u]; eGlowa[u] = w; krawTr[w] = u;
    }
  }
  const fazaH = new Uint16Array(nT * 3 * 4);
  const faza = opcje.f32 === false ? null : new Float32Array(nT * 3 * 4);
  const hDuzo = naF16(FAZA_DUZO);
  let twarde = 0, brzegi = 0, wklesle = 0;
  for (let t = 0; t < nT; t++) {
    const V0 = idx[t * 3], V1 = idx[t * 3 + 1], V2 = idx[t * 3 + 2];
    const nx = nTr[t * 3], ny = nTr[t * 3 + 1], nz = nTr[t * 3 + 2];
    const ex = pos[V1 * 3] - pos[V0 * 3], ey = pos[V1 * 3 + 1] - pos[V0 * 3 + 1], ez = pos[V1 * 3 + 2] - pos[V0 * 3 + 2];
    const fx = pos[V2 * 3] - pos[V0 * 3], fy = pos[V2 * 3 + 1] - pos[V0 * 3 + 1], fz = pos[V2 * 3 + 2] - pos[V0 * 3 + 2];
    const cx = ey * fz - ez * fy, cy = ez * fx - ex * fz, cz = ex * fy - ey * fx;
    const pole2 = Math.sqrt(cx * cx + cy * cy + cz * cz);
    for (let e = 0; e < 3; e++) {
      const a = idx[t * 3 + (e + 1) % 3], b = idx[t * 3 + (e + 2) % 3];
      const ka = kan[a], kb = kan[b];
      let twarda = false;
      const u = krawTr[t * 3 + e];
      if (u >= 0 && pole2 > 1e-9) {
        let gladka = false, wypukla = false, sasiad = false;
        for (let w = eGlowa[u]; w >= 0; w = wpisNast[w]) {
          const s = wpisTr[w];
          if (s === t) continue;
          let o = -1;
          for (let k = 0; k < 3; k++) { const vv = idx[s * 3 + k]; if (kan[vv] !== ka && kan[vv] !== kb) { o = vv; break; } }
          if (o < 0) continue;
          const odl = (pos[o * 3] - pos[a * 3]) * nx + (pos[o * 3 + 1] - pos[a * 3 + 1]) * ny + (pos[o * 3 + 2] - pos[a * 3 + 2]) * nz;
          const d = nx * nTr[s * 3] + ny * nTr[s * 3 + 1] + nz * nTr[s * 3 + 2];
          if (d < -0.9 && Math.abs(odl) < 1e-3 * Math.sqrt(pole2)) continue;   // kopia tylna tej samej ściany
          sasiad = true;
          if (d > prog) { gladka = true; break; }
          if (odl < 0) wypukla = true;
        }
        if (!sasiad) brzegi++;                       // szew / cięcie / brzeg blachy — bez fazy
        else if (!gladka && wypukla) twarda = true;
        else if (!gladka) wklesle++;
      }
      let h = 0;
      if (twarda) {
        const bx = pos[b * 3] - pos[a * 3], by = pos[b * 3 + 1] - pos[a * 3 + 1], bz = pos[b * 3 + 2] - pos[a * 3 + 2];
        const dl = Math.sqrt(bx * bx + by * by + bz * bz);
        h = dl > 1e-9 ? Math.min(pole2 / dl, FAZA_DUZO) : 0;
        twarde++;
      }
      const hh = naF16(h);
      for (let k = 0; k < 3; k++) {
        const o = (t * 3 + k) * 4 + e;
        fazaH[o] = twarda ? (k === e ? hh : 0) : hDuzo;
        if (faza) faza[o] = twarda ? (k === e ? h : 0) : FAZA_DUZO;
      }
    }
  }
  const rozindeksuj = (tab0, sk) => {
    const out = new tab0.constructor(nT * 3 * sk);
    for (let i = 0; i < nT * 3; i++) { const v = idx[i]; for (let k = 0; k < sk; k++) out[i * sk + k] = tab0[v * sk + k]; }
    return out;
  };
  return { narozniki: nT * 3, faza, fazaH, rozindeksuj, stat: { trojkaty: nT, wierzcholkiKanon: nk, krawedzieTwarde: twarde, brzegi, wklesle } };
}

/**
 * Układ geometrii z fazą (runda 3, przegląd kodu): rozindeksowane TYLKO trójkąty z co najmniej jedną twardą krawędzią
 * (nowe narożniki na końcu), reszta zostaje w indeksie na wierzchołkach źródła z fazą „daleko”. G — { pos, nor, col, skA,
 * skB, obj, idx } (tablice na wierzchołek, indeks trójkątów); F — wynik `fazaKrawedzi(…)` (`fazaH`). Zwraca nowe tablice
 * tego samego typu + `faza` (Uint16Array float16 × 4) + `idx` (Uint32Array) + `stat`.
 */
export function ukladZFaza(G, F) {
  const idx = G.idx, nT = idx.length / 3, nV = G.pos.length / 3, H = F.fazaH, hDuzo = naF16(FAZA_DUZO);
  const twardy = new Uint8Array(nT);
  let nTw = 0;
  for (let t = 0; t < nT; t++) {
    for (let q = 0; q < 12; q++) { const v = H[t * 12 + q]; if ((q & 3) !== 3 && v !== hDuzo) { twardy[t] = 1; break; } }
    if (twardy[t]) nTw++;
  }
  const nW = nV + nTw * 3;
  const kopia = (tab, sk) => { const out = new tab.constructor(nW * sk); out.set(tab.subarray ? tab.subarray(0, nV * sk) : tab); return out; };
  const pos = kopia(G.pos, 3), nor = kopia(G.nor, 3), col = kopia(G.col, 4), skA = kopia(G.skA, 4), skB = kopia(G.skB, 4), obj = kopia(G.obj, 1);
  const faza = new Uint16Array(nW * 4);
  for (let v = 0; v < nV; v++) { faza[v * 4] = hDuzo; faza[v * 4 + 1] = hDuzo; faza[v * 4 + 2] = hDuzo; }
  const idxN = new Uint32Array(nT * 3);
  let w = nV;
  for (let t = 0; t < nT; t++) {
    if (!twardy[t]) { idxN[t * 3] = idx[t * 3]; idxN[t * 3 + 1] = idx[t * 3 + 1]; idxN[t * 3 + 2] = idx[t * 3 + 2]; continue; }
    for (let k = 0; k < 3; k++) {
      const v = idx[t * 3 + k];
      for (let q = 0; q < 3; q++) { pos[w * 3 + q] = G.pos[v * 3 + q]; nor[w * 3 + q] = G.nor[v * 3 + q]; }
      for (let q = 0; q < 4; q++) { col[w * 4 + q] = G.col[v * 4 + q]; skA[w * 4 + q] = G.skA[v * 4 + q]; skB[w * 4 + q] = G.skB[v * 4 + q]; faza[w * 4 + q] = H[(t * 3 + k) * 4 + q]; }
      obj[w] = G.obj[v];
      idxN[t * 3 + k] = w++;
    }
  }
  return { pos, nor, col, skA, skB, obj, faza, idx: idxN, stat: { wierzcholki: nW, wierzcholkiZrodla: nV, trojkatyZFaza: nTw, trojkaty: nT } };
}
