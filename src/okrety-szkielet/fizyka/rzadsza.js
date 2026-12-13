// Demo „okręt na szkielecie z płytami” — RZADSZA SIATKA SZKIELETU (moduł czysty; prośba użytkownika 2026-12-09:
// „siatka jest za gęsta — możemy podbić wydajność rzadszą siatką, dodać jako opcję”).
//
// Z tych samych danych (`szkielet-fizyka.json`, `plyty.json`), bez Blendera:
//  - GRONA węzłów: ziarna w kolejności stopnia (węzeł z największą liczbą belek modelu pierwszy — węzły konstrukcji
//    zostają na miejscu), każde ziarno zabiera wolne węzły w PROMIENIU grona; węzeł grona = ziarno (pozycja bez zmian,
//    nie środek grona — kształt kadłuba się nie zaokrągla). Węzły Atlasa leżą co ~21 j. (mediana najbliższego
//    sąsiada) — promień mniejszy niż odstęp węzłów nic nie scala;
//  - BELKI MODELU między różnymi gronami: jedna na parę gron, klasa najmocniejsza (główna > drugorzędna > trzeciorzędna
//    > łącznik), przekrój = suma przekrojów (w·h); belki wewnątrz grona znikają;
//  - STĘŻENIA z automatu: każdy węzeł z mniej niż K belkami dostaje belki do najbliższych węzłów w promieniu
//    R_STEZ · promień grona, niewspółliniowe (± KAT_STEZ°) z istniejącymi — jak próba (`.tmp/szkielet-fizyka/lib/szkielet.mjs`
//    `dodajStezenia`); liczbę mechanizmów sprawdza rząd macierzy sztywności (narzędzie, nie strona);
//  - MOCOWANIA płyt i części przepięte na węzły gron (punkt mocowania bez zmian).
// Wynik ma format `szkielet-fizyka.json` / `plyty.json` (wspólna część), więc dalej idzie zwykłym wczytywaniem.

export const K_STEZ = 7, R_STEZ = 2.5, KAT_STEZ = 20;
const KLASA_SILA = { glowna: 0, drugorzedna: 1, trzeciorzedna: 2, lacznik: 3 };

/**
 * sj — szkielet-fizyka.json (surowy, układ modelu), promien — promień grona [j. modelu]. Zwraca { sj: szkielet w formacie pliku
 * (stężenia z automatu na końcu), mapa: Int32Array (stary węzeł → nowy), stezenia }.
 */
export function rzadszyJson(sj, promien, { k = K_STEZ, rStez = R_STEZ, kat = KAT_STEZ } = {}) {
  const n = sj.wezly.length, P = sj.wezly;
  const model = sj.belki.filter((b) => b.klasa !== 'stezenie');
  const stopien = new Int32Array(n);
  for (const b of model) { stopien[b.a]++; stopien[b.b]++; }
  // siatka przestrzenna pozycji (klucz liczbowy)
  const cell = promien;
  const kk = (x, y, z) => ((x + 4096) * 8192 + (y + 4096)) * 8192 + (z + 4096);
  const kom = new Map();
  for (let i = 0; i < n; i++) {
    const key = kk(Math.floor(P[i][0] / cell), Math.floor(P[i][1] / cell), Math.floor(P[i][2] / cell));
    let l = kom.get(key); if (!l) kom.set(key, (l = [])); l.push(i);
  }
  const kolej = Array.from({ length: n }, (_, i) => i).sort((a, b) => stopien[b] - stopien[a] || a - b);
  const mapa = new Int32Array(n).fill(-1);
  const wezly = [];
  const r2 = promien * promien;
  for (const i of kolej) {
    if (mapa[i] >= 0) continue;
    const id = wezly.length;
    wezly.push(P[i].slice());
    mapa[i] = id;
    const cx = Math.floor(P[i][0] / cell), cy = Math.floor(P[i][1] / cell), cz = Math.floor(P[i][2] / cell);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      const l = kom.get(kk(cx + dx, cy + dy, cz + dz));
      if (!l) continue;
      for (const j of l) {
        if (mapa[j] >= 0) continue;
        const d2 = (P[j][0] - P[i][0]) ** 2 + (P[j][1] - P[i][1]) ** 2 + (P[j][2] - P[i][2]) ** 2;
        if (d2 <= r2) mapa[j] = id;
      }
    }
  }
  // belki modelu między gronami
  const pary = new Map();
  for (const b of model) {
    const a = mapa[b.a], c = mapa[b.b];
    if (a === c) continue;
    const key = a < c ? a * 1048576 + c : c * 1048576 + a;
    const prz = (b.przekroj?.w || 3) * (b.przekroj?.h || 3);
    const st = pary.get(key);
    const sila = KLASA_SILA[b.klasa] ?? 2;
    if (!st) pary.set(key, { a: Math.min(a, c), b: Math.max(a, c), klasa: b.klasa in KLASA_SILA ? b.klasa : 'trzeciorzedna', sila, prz });
    else { st.prz += prz; if (sila < st.sila) { st.sila = sila; st.klasa = b.klasa; } }
  }
  const belki = [];
  for (const st of pary.values()) { const w = Math.sqrt(st.prz); belki.push({ a: st.a, b: st.b, klasa: st.klasa, przekroj: { w, h: w } }); }
  const liczbaModelu = belki.length;
  // stężenia z automatu
  const m = wezly.length;
  const sas = Array.from({ length: m }, () => new Set());
  for (const b of belki) { sas[b.a].add(b.b); sas[b.b].add(b.a); }
  const r = rStez * promien, cs = r;
  const kom2 = new Map();
  for (let i = 0; i < m; i++) {
    const key = kk(Math.floor(wezly[i][0] / cs), Math.floor(wezly[i][1] / cs), Math.floor(wezly[i][2] / cs));
    let l = kom2.get(key); if (!l) kom2.set(key, (l = [])); l.push(i);
  }
  const cosMax = Math.cos(kat * Math.PI / 180);
  const kier = (i, j) => { const dx = wezly[j][0] - wezly[i][0], dy = wezly[j][1] - wezly[i][1], dz = wezly[j][2] - wezly[i][2]; const L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; return [dx / L, dy / L, dz / L, L]; };
  let stezenia = 0;
  for (let i = 0; i < m; i++) {
    if (sas[i].size >= k) continue;
    const cx = Math.floor(wezly[i][0] / cs), cy = Math.floor(wezly[i][1] / cs), cz = Math.floor(wezly[i][2] / cs);
    const kand = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      for (const j of kom2.get(kk(cx + dx, cy + dy, cz + dz)) || []) {
        if (j === i || sas[i].has(j)) continue;
        const d = kier(i, j);
        if (d[3] > r || d[3] < 0.5) continue;
        kand.push([d[3], j]);
      }
    }
    kand.sort((u, v) => u[0] - v[0]);
    for (const [, j] of kand) {
      if (sas[i].size >= k) break;
      const d = kier(i, j);
      let wspol = false;
      for (const q of sas[i]) { const e = kier(i, q); if (Math.abs(d[0] * e[0] + d[1] * e[1] + d[2] * e[2]) > cosMax) { wspol = true; break; } }
      if (!wspol) for (const q of sas[j]) { const e = kier(j, q); if (Math.abs(-d[0] * e[0] - d[1] * e[1] - d[2] * e[2]) > cosMax) { wspol = true; break; } }
      if (wspol) continue;
      sas[i].add(j); sas[j].add(i);
      belki.push({ a: i, b: j, klasa: 'stezenie', przekroj: { w: 2.4, h: 2.4 } });
      stezenia++;
    }
  }
  // węzeł z mniej niż 3 belkami (brzeg kadłuba: koniec rufy, czubek dziobu) — najbliższe węzły bez limitu promienia,
  // tylko niewspółliniowe z JEGO belkami
  for (let i = 0; i < m; i++) {
    if (sas[i].size >= 3) continue;
    const kand = [];
    for (let j = 0; j < m; j++) if (j !== i && !sas[i].has(j)) kand.push([kier(i, j)[3], j]);
    kand.sort((u, v) => u[0] - v[0]);
    for (const [, j] of kand) {
      if (sas[i].size >= 3) break;
      const d = kier(i, j);
      let wspol = false;
      for (const q of sas[i]) { const e = kier(i, q); if (Math.abs(d[0] * e[0] + d[1] * e[1] + d[2] * e[2]) > cosMax) { wspol = true; break; } }
      if (wspol) continue;
      sas[i].add(j); sas[j].add(i);
      belki.push({ a: i, b: j, klasa: 'stezenie', przekroj: { w: 2.4, h: 2.4 } });
      stezenia++;
    }
  }
  // węzeł, którego wszystkie belki leżą w jednej płaszczyźnie (ruch w poprzek płaszczyzny = mechanizm): stężenie
  // do najbliższego węzła wyraźnie poza nią (|d · n| > 0,35)
  const sin15 = Math.sin(15 * Math.PI / 180);
  for (let i = 0; i < m; i++) {
    const dirs = [...sas[i]].map((q) => kier(i, q));
    let nx = 0, ny = 0, nz = 0, best = 0;
    for (let a = 0; a < dirs.length; a++) for (let b = a + 1; b < dirs.length; b++) {
      const u = dirs[a], v = dirs[b];
      const cx = u[1] * v[2] - u[2] * v[1], cy = u[2] * v[0] - u[0] * v[2], cz = u[0] * v[1] - u[1] * v[0];
      const L = Math.sqrt(cx * cx + cy * cy + cz * cz);
      if (L > best) { best = L; nx = cx / L; ny = cy / L; nz = cz / L; }
    }
    if (best < 1e-3) continue; // węzeł na prostej / bez belek — nie tu
    let poza = false;
    for (const d of dirs) if (Math.abs(d[0] * nx + d[1] * ny + d[2] * nz) > sin15) { poza = true; break; }
    if (poza) continue;
    let jBest = -1, dBest = Infinity;
    for (let j = 0; j < m; j++) {
      if (j === i || sas[i].has(j)) continue;
      const d = kier(i, j);
      if (d[3] >= dBest) continue;
      if (Math.abs(d[0] * nx + d[1] * ny + d[2] * nz) <= 0.35) continue;
      jBest = j; dBest = d[3];
    }
    if (jBest < 0) continue;
    sas[i].add(jBest); sas[jBest].add(i);
    belki.push({ a: i, b: jBest, klasa: 'stezenie', przekroj: { w: 2.4, h: 2.4 } });
    stezenia++;
  }
  return { sj: { wezly, belki, liczbaBelekModelu: liczbaModelu }, mapa, stezenia };
}

/** plyty.json z mocowaniami przepiętymi na węzły gron (płytka kopia; obiekty i punkty bez zmian). */
export function przepnijPlyty(pj, mapa) {
  return {
    ...pj,
    obiekty: pj.obiekty.map((o) => ({ ...o, mocowania: o.mocowania.map((mc) => ({ ...mc, wezel: mapa[mc.wezel] })) }))
  };
}
