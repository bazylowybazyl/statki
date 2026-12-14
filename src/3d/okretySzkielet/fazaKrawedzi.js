// ============================================================
// NOWA GRA — FAZA KRAWĘDZI PŁYT (runda 2 światła kadłuba, 2026-12-14): dane geometrii pod udawane zaokrąglenie twardych
// krawędzi (moduł czysty: bez three; test).
//
// Dla każdego trójkąta: które z 3 krawędzi są TWARDE i WYPUKŁE — sąsiad po POZYCJACH (spawanie w siatce `krok`) z normalną
// odchyloną ponad próg i ugięty od ściany (wypukłość: trzeci wierzchołek sąsiada pod płaszczyzną trójkąta) albo brak
// sąsiada (brzeg płyty — płyty to osobne obiekty, więc każdy brzeg płyty jest krawędzią). Krawędzie wklęsłe i gładkie —
// bez fazy. Kopia tylna tej samej ściany (płyty dwustronne: sąsiad leżący w płaszczyźnie z odwrotną normalną) to nie sąsiad.
// Narożnik dostaje vec4: składowa i = odległość narożnika od prostej krawędzi i (krawędź i — naprzeciw narożnika i), dla
// krawędzi nietwardych `DUZO` we wszystkich narożnikach; liniowa interpolacja daje we fragmencie DOKŁADNĄ odległość od
// każdej twardej krawędzi. Narożniki nie są wspólne między trójkątami → geometria bez indeksu (rozindeksowana).
// Normalna trójkąta do wypukłości = suma normalnych wierzchołków (te, którymi się cieniuje — nawinięcie trójkątów w GLB
// bywa niespójne przy płytach dwustronnych).
// ============================================================

/** Odległość „krawędź nie jest twarda” (float16: dokładnie reprezentowalna, interpolacja stałej = ta sama stała). */
export const FAZA_DUZO = 4096;
export const FAZA_NASTAWY = Object.freeze({ progKata: 28, krok: 1e-3 });

/**
 * G — { pos, nor, idx, … inne atrybuty na wierzchołek: { nazwa: [tablica, składowe] } } → { liczbaNarożników, faza
 * (Float32Array × 4), rozindeksuj(tablica, składowe) → tablica tego samego typu, stat }.
 */
export function fazaKrawedzi(pos, nor, idx, opcje = {}) {
  const prog = Math.cos((opcje.progKata ?? FAZA_NASTAWY.progKata) * Math.PI / 180);
  const krok = opcje.krok ?? FAZA_NASTAWY.krok;
  const nT = idx.length / 3;
  // spawanie po pozycji: wierzchołek → id kanoniczne
  const kan = new Int32Array(pos.length / 3);
  const mapa = new Map();
  let nk = 0;
  for (let v = 0; v < kan.length; v++) {
    const k = `${Math.round(pos[v * 3] / krok)},${Math.round(pos[v * 3 + 1] / krok)},${Math.round(pos[v * 3 + 2] / krok)}`;
    let id = mapa.get(k);
    if (id === undefined) { id = nk++; mapa.set(k, id); }
    kan[v] = id;
  }
  mapa.clear();
  // normalne trójkątów (z normalnych wierzchołków) i krawędzie → trójkąty
  const nTr = new Float32Array(nT * 3);
  for (let t = 0; t < nT; t++) {
    let x = 0, y = 0, z = 0;
    for (let q = 0; q < 3; q++) { const v = idx[t * 3 + q]; x += nor[v * 3]; y += nor[v * 3 + 1]; z += nor[v * 3 + 2]; }
    const l = Math.sqrt(x * x + y * y + z * z) || 1;
    nTr[t * 3] = x / l; nTr[t * 3 + 1] = y / l; nTr[t * 3 + 2] = z / l;
  }
  const P = 2 ** 21;
  const krawedzie = new Map();
  const klucz = (a, b) => (a < b ? a * P + b : b * P + a);
  for (let t = 0; t < nT; t++) {
    for (let e = 0; e < 3; e++) {
      const a = kan[idx[t * 3 + (e + 1) % 3]], b = kan[idx[t * 3 + (e + 2) % 3]];
      if (a === b) continue;
      const k = klucz(a, b);
      const l = krawedzie.get(k);
      if (l === undefined) krawedzie.set(k, t); else if (Array.isArray(l)) l.push(t); else krawedzie.set(k, [l, t]);
    }
  }
  const faza = new Float32Array(nT * 3 * 4);
  let twarde = 0, brzegi = 0, wklesle = 0;
  const px = (v) => pos[v * 3], py = (v) => pos[v * 3 + 1], pz = (v) => pos[v * 3 + 2];
  for (let t = 0; t < nT; t++) {
    const v0 = idx[t * 3], v1 = idx[t * 3 + 1], v2 = idx[t * 3 + 2];
    const nx = nTr[t * 3], ny = nTr[t * 3 + 1], nz = nTr[t * 3 + 2];
    // podwójne pole trójkąta
    const ex = px(v1) - px(v0), ey = py(v1) - py(v0), ez = pz(v1) - pz(v0);
    const fx = px(v2) - px(v0), fy = py(v2) - py(v0), fz = pz(v2) - pz(v0);
    const cx = ey * fz - ez * fy, cy = ez * fx - ex * fz, cz = ex * fy - ey * fx;
    const pole2 = Math.sqrt(cx * cx + cy * cy + cz * cz);
    const V = [v0, v1, v2];
    for (let e = 0; e < 3; e++) {
      const a = V[(e + 1) % 3], b = V[(e + 2) % 3];
      const ka = kan[a], kb = kan[b];
      let twarda = false;
      if (ka !== kb && pole2 > 1e-9) {
        const l = krawedzie.get(klucz(ka, kb));
        const lista = Array.isArray(l) ? l : [l];
        let gladka = false, wypukla = false, sasiad = false;
        for (const s of lista) {
          if (s === t) continue;
          const sx = nTr[s * 3], sy = nTr[s * 3 + 1], sz = nTr[s * 3 + 2];
          // trzeci wierzchołek sąsiada względem płaszczyzny trójkąta
          let w = -1;
          for (let q = 0; q < 3; q++) { const vv = idx[s * 3 + q]; if (kan[vv] !== ka && kan[vv] !== kb) { w = vv; break; } }
          if (w < 0) continue;
          const odl = (px(w) - px(a)) * nx + (py(w) - py(a)) * ny + (pz(w) - pz(a)) * nz;
          const d = nx * sx + ny * sy + nz * sz;
          // kopia tylna tej samej ściany (płyta dwustronna) — nie sąsiad
          if (d < -0.9 && Math.abs(odl) < 1e-3 * Math.sqrt(pole2)) continue;
          sasiad = true;
          if (d > prog) { gladka = true; break; }
          if (odl < 0) wypukla = true;
        }
        if (!sasiad) { twarda = true; brzegi++; }
        else if (!gladka && wypukla) twarda = true;
        else if (!gladka) wklesle++;
      }
      // odległość narożnika naprzeciw krawędzi e (narożnik e) od jej prostej: 2 · pole / |krawędź|
      const bx = px(b) - px(a), by = py(b) - py(a), bz = pz(b) - pz(a);
      const dl = Math.sqrt(bx * bx + by * by + bz * bz);
      const h = twarda && dl > 1e-9 ? pole2 / dl : 0;
      if (twarda) twarde++;
      for (let q = 0; q < 3; q++) faza[(t * 3 + q) * 4 + e] = twarda ? (q === e ? Math.min(h, FAZA_DUZO) : 0) : FAZA_DUZO;
    }
    for (let q = 0; q < 3; q++) faza[(t * 3 + q) * 4 + 3] = 0;
  }
  krawedzie.clear();
  const rozindeksuj = (tab, sk) => {
    const out = new tab.constructor(nT * 3 * sk);
    for (let i = 0; i < nT * 3; i++) { const v = idx[i]; for (let q = 0; q < sk; q++) out[i * sk + q] = tab[v * sk + q]; }
    return out;
  };
  return { narozniki: nT * 3, faza, rozindeksuj, stat: { trojkaty: nT, wierzcholkiKanon: nk, krawedzieTwarde: twarde, brzegi, wklesle } };
}
