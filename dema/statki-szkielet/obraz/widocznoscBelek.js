// Demo „okręt na szkielecie z płytami” — WIDOCZNOŚĆ BELEK spod płyt (moduł czysty: bez three i DOM; liczony raz na
// szkielet przy wczytaniu, ten sam w Node).
//
// Bryły belek fizyki (`belki3D.js`) to ~1 mln trójkątów w kadrze i drugie tyle w mapie cienia (4 okręty), a prawie
// wszystkie leżą pod nietkniętymi płytami (12-09, polecenie: „rysuj belkę tylko wtedy, gdy jest widoczna”). Tu, raz:
//  1. płyty i części (bez ukrytych — `czesc__kratownica`) → siatka wokseli z numerem obiektu (próbkowanie trójkątów
//     co pół woksela);
//  2. z punktów na każdej POŁÓWCE belki (instancja obrazu: pół od każdego końca) promienie w `KIERUNKI` stron (3D DDA
//     przez woksele): połówka WIDOCZNA, gdy choć jeden promień wyjdzie poza siatkę bez trafienia w płytę — rowy, szczeliny
//     szersze od woksela, belki ponad płytami. Inaczej UKRYTA, z listą obiektów, w które trafiły jej promienie (zasłony);
//  3. w biegu (strona) połówka dołącza do rysunku, gdy odpadnie któraś jej zasłona, belka się zerwie albo węzeł
//     odjedzie od spoczynku (`STROJ_WIDOCZNOSCI.odjazd`) — reguła tylko dokłada (nic nie znika z kadru).
// Przy okazji: belki widoczne w stanie nietkniętym, które STERCZĄ poza obrys płyt (mapa wysokości okrętu: ponad wierzch /
// pod dno kolumny albo poza rzutem) — `sterczace` (błąd danych do poprawy w Blenderze, nie do chowania regułą).

export const STROJ_WIDOCZNOSCI = Object.freeze({
  voksel: 2,            // bok woksela [j.] (rośnie dla wielkich okrętów — najwyżej `maksWokseli`)
  maksWokseli: 60e6,     // Uint16 — 120 MB chwilowo w workerze (Atlas przy 2 j.: ~52 mln)
  kierunki: 128,        // promienie z punktu (sfera Fibonacciego; 48 gubiło belki widoczne przez wąskie, skośne otwory)
  krokProbki: 2,        // odstęp punktów na połówce belki [j.]
  // promień startuje z POWIERZCHNI belki (pół grubości bryły × √2 — róg przekroju) + `startWoksel` woksela: belka leżąca
  // na płycie wystaje ponad nią połową grubości (na zrzucie A/B — ciemne kreski na płytach Atlasa), a punkt jej osi siedzi
  // w wokselu płyty; w razie wątpliwości lepiej narysować (koszt), niż schować (wygląd)
  startWoksel: 1,
  grubosc: 1, gruboscStezen: 0.7, // jak STROJ_BELEK_3D (belki3D.js): pół boku = 0,5 · √przekroju · grubość
  odjazd: 3,            // przesunięcie węzła od spoczynku (rama M) [j.], od którego jego belki są widoczne
  sterczyOd: 1.5        // wysunięcie poza obrys płyt [j.], od którego belka trafia na listę sterczących
});

/** Kierunki jednostkowe (sfera Fibonacciego) — Float64Array 3n. */
export function kierunkiSfery(n) {
  const d = new Float64Array(n * 3), zl = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const z = 1 - (2 * i + 1) / n, r = Math.sqrt(Math.max(0, 1 - z * z)), a = i * zl;
    d[i * 3] = r * Math.cos(a); d[i * 3 + 1] = r * Math.sin(a); d[i * 3 + 2] = z;
  }
  return d;
}

/**
 * @param sz      szkielet (`szkieletZJson`: pos w układzie modelu, a, b, klasa)
 * @param com     środek masy (rama P0 = model − com; w tej ramie są trójkąty trafień)
 * @param traf    `d.glb.trafienia` { pos (Float32 P0), triStart (per obiekt, w indeksach), tri }
 * @param o       { ukryty(o) → bool (obiekt bez rysunku — nie zasłania), mapa (mapa wysokości P0), objetosc (distWew) }
 * @returns { nPol, widoczna (Uint8 2m: połówka e·2 — od a, e·2+1 — od b), zasStart (Int32 2m+1), zas (Int32 obiekty),
 *            sterczace: [{ e, klasa, a, b, wysuniecie, x, y, z }], licz }
 */
export function widocznoscBelek(sz, com, traf, o = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const S = { ...STROJ_WIDOCZNOSCI, ...(o.stroj || {}) };
  const m = sz.a.length, nObj = traf.triStart.length - 1, P = traf.pos, T = traf.tri;
  // granice: trójkąty + węzły (rama P0), zapas 2 woksele
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  for (let k = 0; k < sz.n; k++) {
    const x = sz.pos[k * 3] - com[0], y = sz.pos[k * 3 + 1] - com[1], z = sz.pos[k * 3 + 2] - com[2];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  let v = S.voksel;
  while (((x1 - x0) / v + 5) * ((y1 - y0) / v + 5) * ((z1 - z0) / v + 5) > S.maksWokseli) v *= 1.25;
  x0 -= 2 * v; y0 -= 2 * v; z0 -= 2 * v;
  const W = Math.ceil((x1 - x0) / v) + 3, H = Math.ceil((y1 - y0) / v) + 3, D = Math.ceil((z1 - z0) / v) + 3;
  const vox = new Uint16Array(W * H * D);          // 0 — pusto, obiekt + 1
  const iv = 1 / v;
  // 1) woksele płyt: trójkąty próbkowane co pół woksela (siatka barycentryczna)
  let oznaczone = 0;
  for (let ob = 0; ob < nObj; ob++) {
    if (o.ukryty && o.ukryty(ob)) continue;
    const id = ob + 1;
    for (let q = traf.triStart[ob]; q < traf.triStart[ob + 1]; q += 3) {
      const a = T[q] * 3, b = T[q + 1] * 3, c = T[q + 2] * 3;
      const ax = P[a], ay = P[a + 1], az = P[a + 2];
      const ux = P[b] - ax, uy = P[b + 1] - ay, uz = P[b + 2] - az, wx = P[c] - ax, wy = P[c + 1] - ay, wz = P[c + 2] - az;
      const L = Math.max(Math.sqrt(ux * ux + uy * uy + uz * uz), Math.sqrt(wx * wx + wy * wy + wz * wz),
        Math.sqrt((ux - wx) * (ux - wx) + (uy - wy) * (uy - wy) + (uz - wz) * (uz - wz)));
      const n = Math.max(1, Math.ceil(L * iv * 2));
      for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) {
        const s = i / n, t = j / n;
        const ix = ((ax + ux * s + wx * t - x0) * iv) | 0, iy = ((ay + uy * s + wy * t - y0) * iv) | 0, iz = ((az + uz * s + wz * t - z0) * iv) | 0;
        const c0 = (iz * H + iy) * W + ix;
        if (vox[c0] === 0) oznaczone++;
        vox[c0] = id;
      }
    }
  }
  // 2) promienie z połówek belek
  const K = S.kierunki, dirs = kierunkiSfery(K);
  const widoczna = new Uint8Array(2 * m);
  const zasStart = new Int32Array(2 * m + 1);
  let zas = new Int32Array(Math.max(1024, 4 * m)), nz = 0;
  const lok = new Int32Array(K + 64);              // zasłony jednej połówki (unikalne)
  let promienie = 0, kroki = 0;
  // promień z punktu (p — siatka wokseli) w kierunku d: −1 — wyszedł; inaczej id obiektu + 1 pierwszego trafienia
  const promien = (px, py, pz, dx, dy, dz) => {
    let ix = Math.floor(px), iy = Math.floor(py), iz = Math.floor(pz);
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz2 = dz > 0 ? 1 : -1;
    const tdx = dx !== 0 ? Math.abs(1 / dx) : Infinity, tdy = dy !== 0 ? Math.abs(1 / dy) : Infinity, tdz = dz !== 0 ? Math.abs(1 / dz) : Infinity;
    let tx = dx !== 0 ? (dx > 0 ? ix + 1 - px : px - ix) * tdx : Infinity;
    let ty = dy !== 0 ? (dy > 0 ? iy + 1 - py : py - iy) * tdy : Infinity;
    let tz = dz !== 0 ? (dz > 0 ? iz + 1 - pz : pz - iz) * tdz : Infinity;
    promienie++;
    for (;;) {
      if (ix < 0 || iy < 0 || iz < 0 || ix >= W || iy >= H || iz >= D) return -1;
      const c = vox[(iz * H + iy) * W + ix];
      if (c !== 0) return c;
      kroki++;
      if (tx < ty) { if (tx < tz) { ix += sx; tx += tdx; } else { iz += sz2; tz += tdz; } }
      else if (ty < tz) { iy += sy; ty += tdy; } else { iz += sz2; tz += tdz; }
    }
  };
  for (let e = 0; e < m; e++) {
    const a = sz.a[e], b = sz.b[e];
    const pol = 0.5 * Math.sqrt(sz.przekroj ? sz.przekroj[e] : 9) * (sz.klasa[e] === 4 ? S.gruboscStezen : S.grubosc);
    const s0 = (pol * 1.415 + S.startWoksel * v) * iv;       // start promienia od osi [woksele]
    const ax = (sz.pos[a * 3] - com[0] - x0) * iv, ay = (sz.pos[a * 3 + 1] - com[1] - y0) * iv, az = (sz.pos[a * 3 + 2] - com[2] - z0) * iv;
    const bx = (sz.pos[b * 3] - com[0] - x0) * iv, by = (sz.pos[b * 3 + 1] - com[1] - y0) * iv, bz = (sz.pos[b * 3 + 2] - com[2] - z0) * iv;
    const L = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2 + (bz - az) ** 2) * v;
    const np = Math.max(1, Math.ceil(L * 0.5 / S.krokProbki));
    for (let h = 0; h < 2; h++) {
      const pol = e * 2 + h;
      // od swojego końca do środka belki: t ∈ (0, 0,5]; punkt przy samym węźle pomijany (tam siedzi mocowanie płyty)
      const sx0 = h === 0 ? ax : bx, sy0 = h === 0 ? ay : by, sz0 = h === 0 ? az : bz, ex = h === 0 ? bx : ax, ey = h === 0 ? by : ay, ez = h === 0 ? bz : az;
      let nl = 0, wid = false;
      for (let k = 1; k <= np && !wid; k++) {
        const t = 0.5 * k / np;
        const px = sx0 + (ex - sx0) * t, py = sy0 + (ey - sy0) * t, pz = sz0 + (ez - sz0) * t;
        for (let r = 0; r < K; r++) {
          const dx = dirs[r * 3], dy = dirs[r * 3 + 1], dz = dirs[r * 3 + 2];
          const c = promien(px + dx * s0, py + dy * s0, pz + dz * s0, dx, dy, dz);
          if (c < 0) { wid = true; break; }
          const id = c - 1;
          let jest = false;
          for (let q = 0; q < nl; q++) if (lok[q] === id) { jest = true; break; }
          if (!jest && nl < lok.length) lok[nl++] = id;
        }
      }
      zasStart[pol] = nz;
      if (wid) { widoczna[pol] = 1; }
      else {
        if (nz + nl > zas.length) { const z2 = new Int32Array((nz + nl) * 2); z2.set(zas.subarray(0, nz)); zas = z2; }
        for (let q = 0; q < nl; q++) zas[nz++] = lok[q];
      }
    }
  }
  zasStart[2 * m] = nz;
  // 3) belki sterczące poza obrys płyt (widoczne w stanie nietkniętym)
  const sterczace = [];
  const mapa = o.mapa, V = o.objetosc;
  if (mapa) {
    const cell = mapa.cell;
    const wysuniecie = (x, y, z) => {
      const jx = Math.round((x - mapa.x0) / cell), jy = Math.round((y - mapa.y0) / cell);
      if (jx < 0 || jy < 0 || jx >= mapa.W || jy >= mapa.H) {
        const dx = Math.max(mapa.x0 - x, x - (mapa.x0 + mapa.W * cell), 0), dy = Math.max(mapa.y0 - y, y - (mapa.y0 + mapa.H * cell), 0);
        return Math.sqrt(dx * dx + dy * dy);
      }
      const c = jy * mapa.W + jx, top = mapa.top[c];
      if (!Number.isFinite(top)) return V ? V.distWew[c] * cell : cell;
      return Math.max(0, z - top, mapa.bot[c] - z);
    };
    for (let e = 0; e < m; e++) {
      if (!widoczna[e * 2] && !widoczna[e * 2 + 1]) continue;
      const a = sz.a[e], b = sz.b[e];
      let mx = 0, gx = 0, gy = 0, gz = 0;
      for (let k = 0; k <= 8; k++) {
        const t = k / 8;
        const x = sz.pos[a * 3] + (sz.pos[b * 3] - sz.pos[a * 3]) * t - com[0], y = sz.pos[a * 3 + 1] + (sz.pos[b * 3 + 1] - sz.pos[a * 3 + 1]) * t - com[1], z = sz.pos[a * 3 + 2] + (sz.pos[b * 3 + 2] - sz.pos[a * 3 + 2]) * t - com[2];
        const w = wysuniecie(x, y, z);
        if (w > mx) { mx = w; gx = x + com[0]; gy = y + com[1]; gz = z + com[2]; }
      }
      if (mx >= S.sterczyOd) sterczace.push({ e, klasa: sz.klasa[e], a, b, wysuniecie: +mx.toFixed(1), x: +gx.toFixed(1), y: +gy.toFixed(1), z: +gz.toFixed(1) });
    }
  }
  let wid = 0; for (let i = 0; i < 2 * m; i++) wid += widoczna[i];
  return { nPol: 2 * m, widoczna, zasStart, zas: zas.slice(0, nz), sterczace,
    licz: { voksel: v, wymiary: [W, H, D], oznaczone, widoczne: wid, promienie, kroki, ms: (typeof performance !== 'undefined' ? performance.now() : 0) - t0 } };
}

/**
 * Stan widoczności w biegu (strona): połówki widoczne = nietknięte widoczne ∪ zasłona odpadła ∪ belka zerwana ∪ węzeł
 * odjechał. Tylko dokłada (połówka raz widoczna zostaje). `aktualizuj` zwraca true, gdy zbiór się powiększył.
 */
export class WidocznoscBelek {
  constructor(sz, dane) {
    this.sz = sz; this.d = dane;
    const m = sz.a.length;
    this.wid = Uint8Array.from(dane.widoczna);
    this.liczba = dane.licz.widoczne;
    // obiekt → połówki, które zasłania (CSR)
    let nOb = 0; for (let i = 0; i < dane.zas.length; i++) if (dane.zas[i] + 1 > nOb) nOb = dane.zas[i] + 1;
    const ile = new Int32Array(nOb + 1);
    for (let p = 0; p < 2 * m; p++) for (let q = dane.zasStart[p]; q < dane.zasStart[p + 1]; q++) ile[dane.zas[q] + 1]++;
    for (let i = 0; i < nOb; i++) ile[i + 1] += ile[i];
    const lis = new Int32Array(ile[nOb]), w = ile.slice(0, nOb);
    for (let p = 0; p < 2 * m; p++) for (let q = dane.zasStart[p]; q < dane.zasStart[p + 1]; q++) lis[w[dane.zas[q]]++] = p;
    this.obStart = ile; this.obPol = lis; this.nOb = nOb;
    // węzeł → belki (CSR)
    const n = sz.n, wi = new Int32Array(n + 1);
    for (let e = 0; e < m; e++) { wi[sz.a[e] + 1]++; wi[sz.b[e] + 1]++; }
    for (let i = 0; i < n; i++) wi[i + 1] += wi[i];
    const wl = new Int32Array(wi[n]), ww = wi.slice(0, n);
    for (let e = 0; e < m; e++) { wl[ww[sz.a[e]]++] = e; wl[ww[sz.b[e]]++] = e; }
    this.wezStart = wi; this.wezBel = wl;
    this._obZnane = new Uint8Array(Math.max(1, nOb));
    this._wezZnany = new Uint8Array(n);
    this._zerwZnane = new Uint8Array(m);
    this.licz = { aktualizacje: 0, sprawdzoneObiekty: 0, sprawdzoneWezly: 0 };
    this.nowe = [];                                 // połówki, które stały się widoczne od ostatniego odbioru (obraz)
  }
  _odkryjBelke(e) {
    let nowe = false;
    if (!this.wid[e * 2]) { this.wid[e * 2] = 1; this.liczba++; this.nowe.push(e * 2); nowe = true; }
    if (!this.wid[e * 2 + 1]) { this.wid[e * 2 + 1] = 1; this.liczba++; this.nowe.push(e * 2 + 1); nowe = true; }
    return nowe;
  }
  /** Obiekt `o` nie zasłania już (oderwany) — jego połówki widoczne. */
  odpadl(o) {
    if (o >= this.nOb || this._obZnane[o]) return false;
    this._obZnane[o] = 1;
    let nowe = false;
    for (let q = this.obStart[o]; q < this.obStart[o + 1]; q++) { const p = this.obPol[q]; if (!this.wid[p]) { this.wid[p] = 1; this.liczba++; this.nowe.push(p); nowe = true; } }
    return nowe;
  }
  /**
   * Przegląd po kroku z ruchem: zerw (1 — zerwana), X (rama M) wobec P0 (spoczynek), lista obiektów oderwanych od ostatniego
   * razu (`wolne` od indeksu `odWolnego`). Zwraca true, gdy przybyło widocznych połówek.
   */
  aktualizuj(zerw, X, P0, wolne, odWolnego) {
    this.licz.aktualizacje++;
    let nowe = false;
    for (let i = odWolnego; i < wolne.length; i++) { this.licz.sprawdzoneObiekty++; if (this.odpadl(wolne[i])) nowe = true; }
    const m = this.sz.a.length, Z = this._zerwZnane;
    for (let e = 0; e < m; e++) if (zerw[e] && !Z[e]) { Z[e] = 1; if (this._odkryjBelke(e)) nowe = true; }
    if (X) {
      const n = this.sz.n, od2 = STROJ_WIDOCZNOSCI.odjazd * STROJ_WIDOCZNOSCI.odjazd, WZ = this._wezZnany;
      for (let k = 0; k < n; k++) {
        if (WZ[k]) continue;
        this.licz.sprawdzoneWezly++;
        const x = X[k * 3];
        const dx = x - P0[k * 3], dy = X[k * 3 + 1] - P0[k * 3 + 1], dz = X[k * 3 + 2] - P0[k * 3 + 2];
        if (x === x && dx * dx + dy * dy + dz * dz <= od2) continue;
        WZ[k] = 1;
        for (let q = this.wezStart[k]; q < this.wezStart[k + 1]; q++) if (this._odkryjBelke(this.wezBel[q])) nowe = true;
      }
    }
    return nowe;
  }
}
