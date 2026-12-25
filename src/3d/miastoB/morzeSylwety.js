// PALMA NOVA, MORZE: SYLWETY MIASTA DO ODBIĆ W WODZIE (czyste: bez three i DOM). Z modeli zestawu, ekranów i belki kolejki powstaje mapa widziana
// z góry: oczko 16 m trzyma słup „od–do” z gęstością ścian, ich średnią barwę i światło. Woda (`morzeOdbicia.js`) idzie po niej promieniem odbitym,
// więc nie ma drugiego rysunku sceny, a w lagunie odbija się wszystko, co stoi w zestawie, bez wpisywania czegokolwiek ręcznie.
//
//   A  rgba16f  gęstość · szczyt, gęstość · spód, gęstość, metry do najbliższej przeszkody (promień przeskakuje pustą lagunę)
//   B  rgba8    √(światło / 2) RGB, jasność ścian: powyżej połowy kamień, poniżej las
//   C  rgba8    oczko 32 m: belka kolejki (cos i sin chwili przejazdu, ile jej jest) i lampy na wzgórzach
//   luna        oczko 32 m, rgba16f: światło podłóg i ekranów, a = jego jasność · wysokość (czytają je budowle)
//
// Gęstość to grubość optyczna na 16 m drogi, więc średnia z czterech oczek jest nadal prawdziwa: mipmapy to zwykłe średnie.
const { floor, sqrt, min, max, abs, ceil, round } = Math;

/** Raster w planie: początek [m], oczko, wymiary i liczba poziomów. */
export const SIATKA_ODBIC = Object.freeze({ x0: -1600, g0: -1000, krok: 16, nx: 2528, ny: 768, poziomow: 6 });
/** Najjaśniejsze światło w mapie B i jasności, przy których kody lasu i kamienia sięgają końca skali. */
export const SKALA_B = Object.freeze({ swiatlo: 2, kamien: .8, las: .2 });
const { x0: XP, g0: GP, krok: K, nx: NX, ny: NY, poziomow: POZIOMOW } = SIATKA_ODBIC, Z0 = 14, PIETRO = 16, PIETER = 128, RZADKO = 11, LICZB = 11;

// ── Połówki ──
const F32 = new Float32Array(1), U32 = new Uint32Array(F32.buffer);
/** Liczba → połówka (zaokrąglona). Zakres mapy mieści się w zwykłych połówkach, denormalne idą do zera. */
export function polowka(v) { F32[0] = v; const u = U32[0], s = u >>> 16 & 0x8000, e = (u >>> 23 & 255) - 112; return e <= 0 ? s : e > 30 ? s | 0x7bff : s | (e << 10 | u >>> 13 & 1023) + (u >>> 12 & 1); }

/** Światło i jasność wierzchołka zestawu (16 bajtów, opis w `scripts/miastoB-gry.mjs`), nocą i w średniej: te same kody co w `zestawMaterial.js`. */
function swiatloWierzcholka(b, o, w) {
  const q = (i) => { const v = b[o + i] / 255; return v * v; }, r = q(8), g = q(9), n = q(10), kod = b[o + 11] / 255, lum = r * .3 + g * .6 + n * .1;
  w[0] = w[1] = w[2] = 0; w[3] = lum;
  if (kod > .875 && kod < .885) { w[0] = r * .35; w[1] = g * .4; w[2] = n * .42; w[3] = .7; } else if (kod >= .55) { const m = (kod >= .77 ? 1.89 : .64) + (kod >= .98 ? 1.05 : 0); w[0] = r * m; w[1] = g * m; w[2] = n * m; w[3] = .5; }
  else if (abs(kod - .35) <= .03 || (kod > .286 && kod < .318)) { const m = kod < .32 ? .6 : 1; w[0] = .15 * m; w[1] = .088 * m; w[2] = .046 * m; w[3] = kod < .32 ? lum * .6 : .09; }
  else if (abs(kod - .52) < .012) { w[0] = r * .3; w[1] = g * .3; w[2] = n * .3; }
  for (let i = 0; i < 3; i++) w[i] += q(13 + i) * 4 * [r, g, n][i] * 1.05;
}

/** Próbki powierzchni uproszczonego modelu w jego metrach, scalone w oczkach 11 m: 9 liczb — x, y, z, ściany [m²], dachy [m²], światło RGB, jasność. */
export function probkiModelu(model, wierzcholki, indeksy) {
  const g = model.poziomy[2] ?? model.poziomy[1], b = g.pudlo, U = new Uint16Array(wierzcholki.buffer, wierzcholki.byteOffset + g.baza * 16, g.wierzcholki * 8), B = wierzcholki.subarray(g.baza * 16, (g.baza + g.wierzcholki) * 16);
  const kx = (b[3] - b[0]) / 65535, ky = (b[4] - b[1]) / 65535, kz = (b[5] - b[2]) / 65535, nx = ceil((b[3] - b[0]) / RZADKO) + 1, ny = ceil((b[4] - b[1]) / RZADKO) + 1, komorki = new Map(), P = [0, 0, 0, 0, 0, 0, 0, 0, 0], L = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
  for (let t = g.od; t < g.od + g.ile; t += 3) {
    for (let k = 0; k < 3; k++) { const v = indeksy[t + k]; P[k * 3] = b[0] + U[v * 8] * kx; P[k * 3 + 1] = b[1] + U[v * 8 + 1] * ky; P[k * 3 + 2] = b[2] + U[v * 8 + 2] * kz; swiatloWierzcholka(B, v * 16, L[k]); }
    const ax = P[3] - P[0], ay = P[4] - P[1], az = P[5] - P[2], cx = P[6] - P[0], cy = P[7] - P[1], cz = P[8] - P[2], n0 = ay * cz - az * cy, n1 = az * cx - ax * cz, n2 = ax * cy - ay * cx, pole = sqrt(n0 * n0 + n1 * n1 + n2 * n2) / 2; if (!(pole > .05)) continue;
    const dl = sqrt(max(ax * ax + ay * ay + az * az, cx * cx + cy * cy + cz * cz, (ax - cx) ** 2 + (ay - cy) ** 2 + (az - cz) ** 2)), ile = min(600, max(ceil(pole / 80), ceil(dl / RZADKO))), sc = sqrt(n0 * n0 + n1 * n1) / 2 / ile, da = abs(n2) / 2 / ile;
    for (let i = 0; i < ile; i++) {
      let u = (.5 + i * .7548776662) % 1, v = (.5 + i * .5698402910) % 1; if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v, x = P[0] + ax * u + cx * v, y = P[1] + ay * u + cy * v, z = P[2] + az * u + cz * v, nr = (floor((z - b[2]) / RZADKO) * ny + floor((y - b[1]) / RZADKO)) * nx + floor((x - b[0]) / RZADKO), waga = sc + da * .15;
      let q = komorki.get(nr); if (!q) komorki.set(nr, q = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]); q[0] += x * waga; q[1] += y * waga; q[2] += z * waga; q[3] += sc; q[4] += da; for (let k = 0; k < 4; k++) q[5 + k] += (L[0][k] * w + L[1][k] * u + L[2][k] * v) * waga; q[9] += waga;
    }
  }
  const wy = new Float32Array(komorki.size * 9); let o = 0; for (const q of komorki.values()) { const w = 1 / q[9]; wy.set([q[0] * w, q[1] * w, q[2] * w, q[3], q[4], q[5] * w, q[6] * w, q[7] * w, q[8] * w], o); o += 9; } return wy;
}

/** Zbieracz słupów: oczko dostaje własny wpis dopiero wtedy, gdy coś w nim stoi. */
function zbieracz() {
  const gdzie = new Int32Array(NX * NY).fill(-1); let n = 0, poj = 1 << 17, maski = new Uint32Array(poj * 4), sumy = new Float32Array(poj * LICZB), oczka = new Int32Array(poj);
  const wpis = (k) => {
    let s = gdzie[k]; if (s >= 0) return s;
    if (n === poj) { poj *= 2; const m = new Uint32Array(poj * 4), q = new Float32Array(poj * LICZB), o = new Int32Array(poj); m.set(maski); q.set(sumy); o.set(oczka); maski = m; sumy = q; oczka = o; }
    s = gdzie[k] = n++; oczka[s] = k; sumy[s * LICZB + 8] = 1e9; sumy[s * LICZB + 9] = -1e9; return s;
  };
  return {
    /** Kawałek powierzchni w planie: `wys` — pół wysokości kawałka [m], `sciana`, `dach` [m²], światło i jasność. Rozkłada się na cztery oczka. */
    dodaj(x, g, h, wys, sciana, dach, r, z, b, lum) {
      if (h + wys < Z0 + 1) return; const u = (x - XP) / K - .5, v = (g - GP) / K - .5, i = floor(u), j = floor(v), a = u - i, c = v - j, p0 = max(0, floor((h - wys - Z0) / PIETRO)), p1 = min(PIETER - 1, floor((h + wys - Z0) / PIETRO));
      if (i < 1 || j < 1 || i > NX - 4 || j > NY - 4) return;
      for (let q = 0; q < 4; q++) {
        const w = (q & 1 ? a : 1 - a) * (q & 2 ? c : 1 - c); if (w < .04) continue; const s = wpis((j + (q >> 1)) * NX + i + (q & 1)), o = s * LICZB, m = (sciana + dach * .15) * w;
        if (w > .16) { for (let p = p0; p <= p1; p++) maski[s * 4 + (p >> 5)] |= 1 << (p & 31); if (h - wys < sumy[o + 8]) sumy[o + 8] = h - wys; if (h + wys > sumy[o + 9]) sumy[o + 9] = h + wys; }
        sumy[o] += sciana * w; sumy[o + 1] += dach * w; sumy[o + 2] += m; sumy[o + 3] += r * m; sumy[o + 4] += z * m; sumy[o + 5] += b * m; sumy[o + 6] += lum * m; sumy[o + 7] += h * m; sumy[o + 10] += (h * h + wys * wys / 3) * m;
      }
    },
    wynik: () => ({ n, maski, sumy, oczka, gdzie })
  };
}
const RUSZA_SIE = new Set(['rejs', 'obreg', 'modul']);

/**
 * Wszystkie mapy. `zestaw` = { modele, egzemplarze, wierzcholki, indeksy } albo null, `ekrany` — z części zestawu ({ siatka: { pos, n } } w ramie miasta),
 * `kolejka` — wynik `utworzKolejke` albo null, `morze` — `D.mapy` (grunt), `podlogi` — [{ V, T, swiatlo: [r, g, b] }], `lampy` — Float32 × 3 (x, g, moc),
 * `r`, `X0` — z układu. Generator oddaje sterowanie co kilka milisekund pracy; zwraca { A, B, C, luna } — listy poziomów { data, width, height }.
 */
export function* mapySylwet({ zestaw = null, ekrany = [], kolejka = null, morze = null, podlogi = [], lampy = null, r, X0, SWIATLO_EKRANU = [.40, .44, .48] }) {
  const Z = zbieracz(), C = new Float32Array((NX >> 1) * (NY >> 1) * 4), Lu = new Float32Array((NX >> 1) * (NY >> 1) * 4), nx2 = NX >> 1, ny2 = NY >> 1, K2 = K * 2;
  // rama miasta → plan bez krzywizny ringu (odwrotność `zagnij`)
  const naG = (X, Y) => -2160 - (Y + X * X / (2 * r)), naX = (X, Y) => X0 + X / (1 + Y / r);
  /** Światło w mapie luny: `pole` [m²] świecącej powierzchni o jasności RGB na wysokości h. */
  const luna = (x, g, h, pole, c) => { const u = (x - XP) / K2 - .5, v = (g - GP) / K2 - .5, i = floor(u), j = floor(v), a = u - i, b = v - j; if (i < 0 || j < 0 || i >= nx2 - 1 || j >= ny2 - 1) return; for (let q = 0; q < 4; q++) { const w = (q & 1 ? a : 1 - a) * (q & 2 ? b : 1 - b) * pole / (K2 * K2), o = ((j + (q >> 1)) * nx2 + i + (q & 1)) * 4, l = c[0] * .3 + c[1] * .6 + c[2] * .1; Lu[o] += c[0] * w; Lu[o + 1] += c[1] * w; Lu[o + 2] += c[2] * w; Lu[o + 3] += l * w * h; } };
  if (zestaw?.wierzcholki?.length) {
    const { modele, egzemplarze: E, wierzcholki, indeksy } = zestaw, D = E.dane, wzory = new Map(); let praca = 0;
    for (let i = 0; i < E.n; i++) {
      const m = modele[E.model[i]], o = i * 16, sx = D[o + 8], sy = D[o + 9], sz = D[o + 10]; if (RUSZA_SIE.has(m.ruch?.rodzaj) || D[o + 2] + 419 + m.poziomy[2].pudlo[5] * sz < Z0 + 14) continue;
      let q = wzory.get(m); if (!q) { wzory.set(m, q = probkiModelu(m, wierzcholki, indeksy)); praca += q.length; }
      const [qx, qy, qz, qw] = [D[o + 4], D[o + 5], D[o + 6], D[o + 7]], pion = sqrt(sx * sy) * sz, plask = sx * sy;
      for (let k = 0; k < q.length; k += 9) { const x = q[k] * sx, y = q[k + 1] * sy, z = q[k + 2] * sz, tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x), X = x + qw * tx + qy * tz - qz * ty + D[o], Y = y + qw * ty + qz * tx - qx * tz + D[o + 1]; Z.dodaj(naX(X, Y), naG(X, Y), z + qw * tz + qx * ty - qy * tx + D[o + 2] + 419, RZADKO / 2 * sz, q[k + 3] * pion, q[k + 4] * plask, q[k + 5], q[k + 6], q[k + 7], q[k + 8]); }
      praca += q.length; if (praca > 160000) { praca = 0; yield; }
    }
  }
  for (const e of ekrany) {
    const p = e.siatka?.pos; if (!p) continue;
    for (let t = 0; t < p.length; t += 9) {
      const ax = p[t + 3] - p[t], ay = p[t + 4] - p[t + 1], az = p[t + 5] - p[t + 2], cx = p[t + 6] - p[t], cy = p[t + 7] - p[t + 1], cz = p[t + 8] - p[t + 2], pole = sqrt((ay * cz - az * cy) ** 2 + (az * cx - ax * cz) ** 2 + (ax * cy - ay * cx) ** 2) / 2, ile = min(400, max(1, ceil(pole / 130)));
      for (let i = 0; i < ile; i++) { let u = (.5 + i * .7548776662) % 1, v = (.5 + i * .5698402910) % 1; if (u + v > 1) { u = 1 - u; v = 1 - v; } const X = p[t] + ax * u + cx * v, Y = p[t + 1] + ay * u + cy * v, h = p[t + 2] + az * u + cz * v + 419, x = naX(X, Y), g = naG(X, Y); Z.dodaj(x, g, h, 6, pole / ile * 1.6, 0, ...SWIATLO_EKRANU, .4); luna(x, g, h, pole / ile, SWIATLO_EKRANU); }
    }
  }
  yield;
  // belka kolejki: 24 m konstrukcji pod torem, złote listwy na kantach; w mapie C chwila, w której mija ją czoło składu
  const odBelki = Z.wynik().n;      // oczka o dalszych numerach mają samą belkę
  if (kolejka) {
    const w = new Float64Array(12), od = kolejka.obieg / kolejka.skladow, sP = kolejka.znaki.peron1, postoj = kolejka.opis.postoj, KROK_S = 8;
    for (let s = 0; s < kolejka.L; s += KROK_S) {
      if (kolejka.wTunelu(s)) continue; kolejka.ramka(s, w); const h = w[2] - 24; if (h < 20) continue; Z.dodaj(w[0], w[1], h, 11, KROK_S * 24 * 1.5, KROK_S * 20, .34, .175, .05, .50);
      const f = (kolejka.chwila(s) + (s > sP ? postoj : 0)) / od * 2 * Math.PI, i = floor((w[0] - XP) / K2), j = floor((w[1] - GP) / K2); if (i < 1 || j < 1 || i > nx2 - 2 || j > ny2 - 2) continue;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const o = ((j + b) * nx2 + i + a) * 4, m = a || b ? .1 : 1; C[o] += Math.cos(f) * m; C[o + 1] += Math.sin(f) * m; C[o + 2] += m; }
    }
  }
  if (lampy) for (let i = 0; i < lampy.length; i += 3) { const u = (lampy[i] - XP) / K2 - .5, v = (lampy[i + 1] - GP) / K2 - .5, i0 = floor(u), j0 = floor(v), a = u - i0, b = v - j0; if (i0 < 0 || j0 < 0 || i0 >= nx2 - 1 || j0 >= ny2 - 1) continue; for (let q = 0; q < 4; q++) C[((j0 + (q >> 1)) * nx2 + i0 + (q & 1)) * 4 + 3] += (q & 1 ? a : 1 - a) * (q & 2 ? b : 1 - b) * lampy[i + 2]; }
  for (const p of podlogi) for (let t = 0; t < p.T.length; t += 3) { const [a, b, c] = [p.T[t] * 4, p.T[t + 1] * 4, p.T[t + 2] * 4], V = p.V, pole = abs((V[b] - V[a]) * (V[c + 1] - V[a + 1]) - (V[b + 1] - V[a + 1]) * (V[c] - V[a])) / 2; luna((V[a] + V[b] + V[c]) / 3, (V[a + 1] + V[b + 1] + V[c + 1]) / 3, (V[a + 2] + V[b + 2] + V[c + 2]) / 3, pole, p.swiatlo); }
  yield;

  // ── Słupy → poziom 0 ──
  const { n, maski, sumy, oczka, gdzie } = Z.wynik(), N = NX * NY, T = new Float32Array(N * 3), W = new Float32Array(N), bB = new Uint8Array(N * 4), odl = new Float32Array(N).fill(1e6), bajt = (v) => max(0, min(255, round(v)));
  const kodJasnosci = (l, las) => bajt(127.5 + (las ? -127.5 * min(1, l / SKALA_B.las) : 127.5 * min(1, l / SKALA_B.kamien)));
  for (let s = 0; s < n; s++) {
    const o = s * LICZB, k = oczka[s]; if (!(sumy[o + 2] > .5)) continue; let naj0 = -1, naj1 = -1, przy0 = -1, przy1 = -1, ciagow = 0, od = -1, puste = 0;
    const koniec = (do_) => { if (od < 0) return; ciagow++; if (od <= 2 && przy0 < 0) { przy0 = od; przy1 = do_; } if (do_ - od > naj1 - naj0 || naj0 < 0) { naj0 = od; naj1 = do_; } od = -1; };
    let ost = -1; for (let p = 0; p < PIETER; p++) if (maski[s * 4 + (p >> 5)] >>> (p & 31) & 1) { if (od < 0) od = p; ost = p; puste = 0; } else if (od >= 0 && ++puste > 2) koniec(ost); koniec(ost); if (naj0 < 0) continue;
    if (przy0 >= 0 && przy1 - przy0 >= 3) { naj0 = przy0; naj1 = przy1; }      // słup, który stoi w wodzie, wygrywa z mostem nad nim
    // niska belka też wisi: potraktowana jak budowla w wodzie dawała pod sobą mur z ostrym końcem tam, gdzie tor się wznosi
    const wisi = naj0 > 1 || (s >= odBelki && sumy[o + 8] > Z0 + 3); let gora = Z0 + (naj1 + 1) * PIETRO, dol = wisi ? Z0 + naj0 * PIETRO : -60; if (sumy[o + 9] < gora) gora = sumy[o + 9]; if (wisi && sumy[o + 8] > dol) dol = sumy[o + 8];
    // szczyt bierze się z rozkładu ścian (dla równej ściany średnia + √3 odchylenia to jej wierzch): latarnia na pomoście nie robi z niego muru
    const f = 1 / sumy[o + 2], sr = sumy[o + 7] * f, od2 = 1.8 * sqrt(max(0, sumy[o + 10] * f - sr * sr)) + 3; if (sr + od2 > dol + 4) gora = min(gora, sr + od2); if (wisi && sr - od2 < gora - 4) dol = max(dol, sr - od2);
    const wys = max(PIETRO * .4, gora - max(dol, Z0)), g = min(6, 1.5 * sumy[o] / (wys * K) + .8 * min(1, sumy[o + 1] / (K * K)) * min(1, K / wys)); if (g < .02) continue;
    T[k * 3] = g * gora; T[k * 3 + 1] = g * dol; T[k * 3 + 2] = g; W[k] = g * wys; for (let c = 0; c < 3; c++) bB[k * 4 + c] = bajt(255 * sqrt(min(1, sumy[o + 3 + c] * f / SKALA_B.swiatlo))); bB[k * 4 + 3] = kodJasnosci(sumy[o + 6] * f, false);
  }
  // wzgórza: pełny słup z lasem na wierzchu; budowla na zboczu zostaje swoją barwą
  if (morze) for (let j = 0; j < NY; j++) {
    const m = round((GP + (j + .5) * K - morze.g0) / morze.krok); if (m < 0 || m >= morze.ny) continue;
    for (let i = 0; i < NX; i++) { const l = round((XP + (i + .5) * K - morze.x0) / morze.krok); if (l < 0 || l >= morze.nx) continue; const h = morze.grunt[m * morze.nx + l] * .1; if (h < 36) continue; const k = j * NX + i, bylo = T[k * 3 + 2], gora = max(h + 9, bylo ? T[k * 3] / bylo : 0); T[k * 3] = 4 * gora; T[k * 3 + 1] = -240; T[k * 3 + 2] = 4; if (!W[k]) { bB[k * 4 + 3] = kodJasnosci(.05, true); W[k] = 4 * (h - Z0); } }
    if ((j & 127) === 127) yield;
  }
  void gdzie;
  // ── Metry do przeszkody (dwa przejścia, z zapasem na skos) ──
  const D2 = 1.41421; for (let k = 0; k < N; k++) if (T[k * 3 + 2] > .05) odl[k] = 0;
  for (let j = 1; j < NY; j++) for (let i = 1, k = j * NX + 1; i < NX - 1; i++, k++) { const a = min(odl[k - 1], odl[k - NX]) + 1, b = min(odl[k - NX - 1], odl[k - NX + 1]) + D2, c = a < b ? a : b; if (c < odl[k]) odl[k] = c; }
  yield;
  for (let j = NY - 2; j >= 0; j--) for (let i = NX - 2, k = j * NX + i; i > 0; i--, k--) { const a = min(odl[k + 1], odl[k + NX]) + 1, b = min(odl[k + NX + 1], odl[k + NX - 1]) + D2, c = a < b ? a : b; if (c < odl[k]) odl[k] = c; }
  for (let k = 0; k < N; k++) odl[k] = min(4000, max(0, (odl[k] - .8) * K * .92));
  yield;
  // ── Poziomy ──
  const A_ = [], B_ = []; let t = T, w = W, b = bB, d = odl, nx = NX, ny = NY; const tabO = new Uint16Array(4001); for (let i = 0; i <= 4000; i++) tabO[i] = polowka(i);
  for (let p = 0; ; p++) {
    const ile = nx * ny, a = new Uint16Array(ile * 4); for (let k = 0; k < ile; k++) { if (t[k * 3 + 2] > 0) { a[k * 4] = polowka(t[k * 3]); a[k * 4 + 1] = polowka(t[k * 3 + 1]); a[k * 4 + 2] = polowka(t[k * 3 + 2]); } a[k * 4 + 3] = tabO[d[k] | 0]; }
    // puste oczko przy budowli bierze jej barwę: filtr na brzegu nie ciemnieje
    const bz = b.slice(); for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = j * nx + i; if (w[k] > 0 || d[k] > K * 1.6 * (1 << p)) continue; let s = 0, r_ = 0, z_ = 0, n_ = 0, l_ = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const q = k + y * nx + x, v = w[q]; if (v > 0) { s += v; r_ += b[q * 4] * v; z_ += b[q * 4 + 1] * v; n_ += b[q * 4 + 2] * v; l_ += b[q * 4 + 3] * v; } } if (s) { s = 1 / s; bz[k * 4] = r_ * s; bz[k * 4 + 1] = z_ * s; bz[k * 4 + 2] = n_ * s; bz[k * 4 + 3] = l_ * s; } }
    A_.push({ data: a, width: nx, height: ny }); B_.push({ data: bz, width: nx, height: ny }); yield; if (p === POZIOMOW - 1) break;
    const mx = nx >> 1, my = ny >> 1, t2 = new Float32Array(mx * my * 3), w2 = new Float32Array(mx * my), b2 = new Uint8Array(mx * my * 4), d2 = new Float32Array(mx * my);
    for (let j = 0; j < my; j++) for (let i = 0; i < mx; i++) { const k = j * mx + i, q0 = (j * nx + i) * 2, q = [q0, q0 + 1, q0 + nx, q0 + nx + 1]; let s = 0, e = 1e9, R = 0, G = 0, Q = 0, L = 0; for (let c = 0; c < 4; c++) { const v = q[c]; t2[k * 3] += t[v * 3] / 4; t2[k * 3 + 1] += t[v * 3 + 1] / 4; t2[k * 3 + 2] += t[v * 3 + 2] / 4; if (d[v] < e) e = d[v]; const m = w[v]; if (m > 0) { s += m; R += b[v * 4] * m; G += b[v * 4 + 1] * m; Q += b[v * 4 + 2] * m; L += b[v * 4 + 3] * m; } } d2[k] = e; w2[k] = s / 4; if (s) { s = 1 / s; b2[k * 4] = R * s; b2[k * 4 + 1] = G * s; b2[k * 4 + 2] = Q * s; b2[k * 4 + 3] = L * s; } }
    t = t2; w = w2; b = b2; d = d2; nx = mx; ny = my;
  }
  // ── Mapa C i luna ──
  const c0 = new Uint8Array(nx2 * ny2 * 4); for (let k = 0; k < nx2 * ny2; k++) { const s = C[k * 4 + 2], m = s > 0 ? min(1, s / 2) / Math.hypot(C[k * 4], C[k * 4 + 1], 1e-6) : 0; c0[k * 4] = bajt(127.5 + 127.5 * C[k * 4] * m); c0[k * 4 + 1] = bajt(127.5 + 127.5 * C[k * 4 + 1] * m); c0[k * 4 + 2] = bajt(255 * min(1, s / 2)); c0[k * 4 + 3] = bajt(255 * min(1, C[k * 4 + 3])); }
  const C_ = [{ data: c0, width: nx2, height: ny2 }], L_ = []; let q = Lu; nx = nx2; ny = ny2;
  for (let p = 0; ; p++) {
    const ile = nx * ny, a = new Uint16Array(ile * 4); for (let k = 0; k < ile * 4; k++) if (q[k]) a[k] = polowka(q[k]); L_.push({ data: a, width: nx, height: ny }); if (p === POZIOMOW - 2) break;
    const mx = nx >> 1, my = ny >> 1, z = new Float32Array(mx * my * 4), c = C_[p].data, c2 = new Uint8Array(mx * my * 4); for (let j = 0; j < my; j++) for (let i = 0; i < mx; i++) for (let e = 0; e < 4; e++) { const o = (j * mx + i) * 4 + e, u = (j * nx + i) * 8 + e; z[o] = (q[u] + q[u + 4] + q[u + nx * 4] + q[u + nx * 4 + 4]) / 4; c2[o] = (c[u] + c[u + 4] + c[u + nx * 4] + c[u + nx * 4 + 4] + 2) >> 2; } C_.push({ data: c2, width: mx, height: my }); q = z; nx = mx; ny = my;
  }
  return { A: A_, B: B_, C: C_, luna: L_, slupow: n };
}
