// FAKTURA BUDOWLI, WYPIEK: tablica powtarzalnych tekstur dla `fakturaTn.js`. Czysty moduł bez three i DOM (worker, testy, podgląd).
// Każda warstwa jest okresowa. Kanały RGBA8: normalna x, y | barwa (128 — bez zmian) | szorstkość (128 — bez zmian).
// Warstwa `brud` to cztery maski: zacieki, plamy, kurz, ślady opon.
//
// Mipmapy liczą się tutaj, nie na karcie: gdy nierówności znikają z normalnej, ich rozrzut przechodzi do szorstkości.
// Bez tego połysk z daleka iskrzy, a powierzchnia robi się gładsza, niż jest.

export const BOK = 512;
/** Kolejność warstw i ile metrów ma jeden kafel. */
export const WARSTWY = Object.freeze({
  okladzina: { nr: 0, metry: 1.2 }, beton: { nr: 1, metry: 2 }, metal: { nr: 2, metry: 0.9 }, zwir: { nr: 3, metry: 1.6 }, blacha: { nr: 4, metry: 1.1 }, brud: { nr: 5, metry: 8 }
});
export const ILE_WARSTW = Object.keys(WARSTWY).length;
export const MIPY = Math.log2(BOK) + 1;
/** Normalna w teksturze: xy × tyle. Nierówności są drobne, więc bez tego osiem bitów robi schodki w połysku. */
export const SKALA_NORMALNEJ = 2;

const ogr = (v, a, b) => (v < a ? a : v > b ? b : v);
const plynnie = (a, b, x) => { const t = ogr((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function losowe(ziarno) { let s = ziarno >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Dokłada do `pole` okresowy szum −1…1 × `moc` o `kx` × `ky` oczkach na kafel. */
function szum(pole, kx, ky, moc, ziarno) {
  const los = losowe(ziarno), G = new Float32Array(kx * ky); for (let i = 0; i < G.length; i++) G[i] = los() * 2 - 1;
  const X0 = new Int32Array(BOK), X1 = new Int32Array(BOK), FX = new Float32Array(BOK);
  for (let i = 0; i < BOK; i++) { const q = i * kx / BOK, a = Math.floor(q), f = q - a; X0[i] = a % kx; X1[i] = (a + 1) % kx; FX[i] = f * f * f * (f * (f * 6 - 15) + 10); }
  for (let j = 0; j < BOK; j++) {
    const q = j * ky / BOK, a = Math.floor(q), f0 = q - a, f = f0 * f0 * f0 * (f0 * (f0 * 6 - 15) + 10), A = (a % ky) * kx, B = ((a + 1) % ky) * kx, o = j * BOK;
    for (let i = 0; i < BOK; i++) { const u = FX[i], g = G[A + X0[i]] + (G[A + X1[i]] - G[A + X0[i]]) * u, d = G[B + X0[i]] + (G[B + X1[i]] - G[B + X0[i]]) * u; pole[o + i] += (g + (d - g) * f) * moc; }
  }
  return pole;
}
const nowe = () => new Float32Array(BOK * BOK);
const oktawy = (kx, ky, ile, ziarno, spadek = 0.5) => { const p = nowe(); let m = 1, s = 0; for (let k = 0; k < ile; k++) { szum(p, Math.min(BOK / 2, kx << k), Math.min(BOK / 2, ky << k), m, ziarno + 101 * k); s += m; m *= spadek; } for (let i = 0; i < p.length; i++) p[i] /= s; return p; };
/** Kropki: `ile` na kafel, promień `r0`…`r1` pikseli. `f(i, odległość 0…1, los)`. */
function kropki(ile, r0, r1, ziarno, f) {
  const los = losowe(ziarno);
  for (let k = 0; k < ile; k++) {
    const x = los() * BOK, y = los() * BOK, r = r0 + (r1 - r0) * los() ** 3, l = los(), R = Math.ceil(r);
    for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { const xi = Math.floor(x) + a, yi = Math.floor(y) + b, d = Math.sqrt((xi + 0.5 - x) ** 2 + (yi + 0.5 - y) ** 2) / r; if (d < 1) f((yi & (BOK - 1)) * BOK + (xi & (BOK - 1)), d, l); }
  }
}
/** Kamyki: najbliższy środek w okresowej siatce `n` × `n`. Zwraca { odl (do środka), brzeg (do granicy), nr }. */
function komorki(n, ziarno) {
  const los = losowe(ziarno), C = new Float32Array(n * n * 3); for (let i = 0; i < C.length; i++) C[i] = los();
  const odl = nowe(), brzeg = nowe(), kto = nowe();
  for (let j = 0; j < BOK; j++) for (let i = 0; i < BOK; i++) {
    const x = (i + 0.5) * n / BOK, y = (j + 0.5) * n / BOK, cx = Math.floor(x), cy = Math.floor(y); let a = 9, b = 9, k = 0;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const o = (((cy + v + n) % n) * n + (cx + u + n) % n) * 3, d = Math.sqrt((cx + u + C[o] - x) ** 2 + (cy + v + C[o + 1] - y) ** 2); if (d < a) { b = a; a = d; k = C[o + 2]; } else if (d < b) b = d; }
    const o = j * BOK + i; odl[o] = a; brzeg[o] = b - a; kto[o] = k;
  }
  return { odl, brzeg, kto };
}

/** Pola warstwy: { h — wysokość [mm], barwa — mnożnik − 1, szor — dodatek do szorstkości } albo { maski: [4 pola 0…1] }. */
const POLA = {
  // Płyta ze spieku: drobne ziarno, ledwo falująca tafla (widać ją w odbiciu), rzadkie ciemniejsze ziarna.
  okladzina() {
    const h = nowe(), ziarno = oktawy(128, 128, 2, 11), fala = oktawy(5, 5, 2, 12), chmura = oktawy(4, 4, 4, 13), barwa = nowe(), szor = nowe();
    for (let i = 0; i < h.length; i++) { h[i] = ziarno[i] * 0.11 + fala[i] * 0.45; barwa[i] = ziarno[i] * 0.035 + chmura[i] * 0.05; szor[i] = chmura[i] * 0.1 + ziarno[i] * 0.05; }
    kropki(900, 0.7, 2, 14, (i, d, l) => { barwa[i] -= (0.1 + 0.12 * l) * (1 - d * d); });
    return { h, barwa, szor };
  },
  // Beton: chmury odcienia, drobne ziarno, pory po pęcherzykach.
  beton() {
    const h = nowe(), g = oktawy(64, 64, 3, 21, 0.7), f = oktawy(6, 6, 3, 22), chmura = oktawy(3, 3, 6, 23, 0.6), barwa = nowe(), szor = nowe();
    for (let i = 0; i < h.length; i++) { h[i] = g[i] * 0.55 + f[i] * 0.9; barwa[i] = chmura[i] * 0.15 + g[i] * 0.09; szor[i] = chmura[i] * 0.12; }
    kropki(420, 0.7, 3.4, 24, (i, d) => { const w = 1 - d * d; h[i] -= 0.9 * w; barwa[i] -= 0.2 * w; });
    return { h, barwa, szor };
  },
  // Metal szczotkowany wzdłuż u: rysy różnej długości, pasma różnego połysku.
  metal() {
    const h = nowe(), barwa = nowe(), szor = nowe(), pasma = oktawy(2, 24, 3, 34), r = nowe(); szum(r, 3, 256, 0.5, 31); szum(r, 9, 256, 0.35, 32); szum(r, 24, 128, 0.25, 33);
    for (let i = 0; i < h.length; i++) { h[i] = r[i] * 0.16; barwa[i] = r[i] * 0.08 + pasma[i] * 0.03; szor[i] = pasma[i] * 0.14 + r[i] * 0.09; }
    return { h, barwa, szor };
  },
  // Żwir na papie: rzadkie większe kamyki na drobnych. Jedna wielkość wyglądała jak mozaika.
  zwir() {
    const D = komorki(60, 41), M = komorki(104, 44), h = nowe(), g = oktawy(96, 96, 2, 42), chmura = oktawy(3, 3, 4, 43), barwa = nowe(), szor = nowe();
    const kamyk = (K, i) => Math.sqrt(Math.max(0, 1 - (K.odl[i] / (0.42 + 0.3 * K.kto[i])) ** 2)) * plynnie(0, 0.25, K.brzeg[i]);
    for (let i = 0; i < h.length; i++) {
      const a = D.kto[i] > 0.52 ? kamyk(D, i) * (5 + 4 * D.kto[i]) : 0, b = kamyk(M, i) * (2.5 + 2 * M.kto[i]), duzy = a > b, w = Math.max(a, b), l = duzy ? (D.kto[i] - 0.52) / 0.48 : M.kto[i];
      h[i] = w + g[i] * 0.5; barwa[i] = (l - 0.5) * 0.5 - 0.42 * plynnie(3, 0.4, w) + g[i] * 0.1 + chmura[i] * 0.08; szor[i] = 0.08 * plynnie(3, 0.4, w);
    }
    return { h, barwa, szor };
  },
  // Blacha malowana: skórka farby, łagodne wgniecenia, kilka rys.
  blacha() {
    const h = nowe(), skorka = oktawy(80, 80, 2, 51), fala = oktawy(4, 4, 2, 52), chmura = oktawy(3, 3, 4, 53), barwa = nowe(), szor = nowe(), los = losowe(54);
    for (let i = 0; i < h.length; i++) { h[i] = skorka[i] * 0.16 + fala[i] * 0.08; barwa[i] = chmura[i] * 0.07; szor[i] = chmura[i] * 0.12 + skorka[i] * 0.03; }
    for (let k = 0; k < 46; k++) { let x = los() * BOK, y = los() * BOK; const a = los() * 6.283, n = 20 + los() * 90, m = 0.3 + 0.7 * los(); for (let s = 0; s < n; s++) { const i = (Math.floor(y) & (BOK - 1)) * BOK + (Math.floor(x) & (BOK - 1)), w = m * Math.sin(Math.PI * s / n); h[i] -= 0.12 * w; barwa[i] += 0.1 * w; szor[i] += 0.12 * w; x += Math.cos(a); y += Math.sin(a); } }
    return { h, barwa, szor };
  },
  brud() {
    const zacieki = nowe(), w = oktawy(90, 2, 3, 61, 0.7), w2 = oktawy(24, 3, 2, 62), plamy = oktawy(5, 5, 6, 63, 0.55), kurz = oktawy(14, 14, 5, 64, 0.7), opony = nowe(), los = losowe(65), prze = oktawy(20, 20, 3, 66);
    for (let i = 0; i < zacieki.length; i++) { zacieki[i] = plynnie(0.14, 0.85, w[i] * 0.8 + w2[i] * 0.7); plamy[i] = plynnie(-0.35, 0.5, plamy[i]); kurz[i] = plynnie(-0.6, 0.6, kurz[i]); }
    // Ślady opon: pary łuków, urywają się i blakną. 8 m na 512 px, opona 22 cm, rozstaw 1,7 m.
    for (let k = 0; k < 4; k++) {
      const r = 260 + los() * 900, cx = los() * BOK, cy = los() * BOK, a0 = los() * 6.283, kat = 200 / r + los() * 260 / r, moc = 0.35 + 0.65 * los();
      for (const dr of [-54, 54]) for (let t = 0; t < 1; t += 0.35 / (kat * r)) { const a = a0 + kat * t, m = moc * Math.sin(Math.PI * t); for (let q = -8; q <= 8; q += 0.5) { const R = r + dr + q, x = Math.floor(cx - r * Math.cos(a0) + R * Math.cos(a)), y = Math.floor(cy - r * Math.sin(a0) + R * Math.sin(a)), i = (y & (BOK - 1)) * BOK + (x & (BOK - 1)); opony[i] = Math.max(opony[i], m * plynnie(8.5, 5, Math.abs(q)) * (0.65 + 0.35 * prze[i])); } }
    }
    return { maski: [zacieki, plamy, kurz, opony] };
  }
};

/** Szorstkość po zgubieniu nierówności: `l` — długość średniej normalnej, `s` — szorstkość podstawowa three (α = s²). */
const zRozrzutu = (l, s) => { const v = Math.min(0.3, 2 * (1 - l) / Math.max(l, 1e-3)); return Math.sqrt(Math.sqrt(s ** 4 + v)) - s; };

/** Wszystkie warstwy i mipmapy: tablica `MIPY` buforów RGBA8 (bok × bok × 4 × `ILE_WARSTW`), warstwy po kolei. */
export function wypiekFaktury() {
  const mipy = Array.from({ length: MIPY }, (_, m) => new Uint8Array((BOK >> m) ** 2 * 4 * ILE_WARSTW)), osiem = (v) => ogr(Math.round(v * 255), 0, 255);
  for (const [nazwa, { nr, metry }] of Object.entries(WARSTWY)) {
    const W = POLA[nazwa](), N = BOK * BOK; let P;
    if (W.maski) P = W.maski.map((q) => Float32Array.from(q));
    else {
      const nx = nowe(), ny = nowe(), nz = nowe(), k = BOK / (metry * 1000) / 2;
      for (let j = 0; j < BOK; j++) for (let i = 0; i < BOK; i++) { const o = j * BOK + i, gx = (W.h[j * BOK + ((i + 1) & (BOK - 1))] - W.h[j * BOK + ((i - 1) & (BOK - 1))]) * k, gy = (W.h[((j + 1) & (BOK - 1)) * BOK + i] - W.h[((j - 1) & (BOK - 1)) * BOK + i]) * k, l = 1 / Math.sqrt(gx * gx + gy * gy + 1); nx[o] = -gx * l; ny[o] = -gy * l; nz[o] = l; }
      P = [nx, ny, nz, Float32Array.from(W.barwa), Float32Array.from(W.szor)];
      // średnia barwa bez zmian: z daleka budynek ma mieć dokładnie swój odcień
      for (const q of [P[3], P[4]]) { let s = 0; for (let i = 0; i < N; i++) s += q[i]; s /= N; for (let i = 0; i < N; i++) q[i] -= s; }
    }
    for (let m = 0, bok = BOK; m < MIPY; m++, bok >>= 1) {
      const D = mipy[m], o0 = nr * bok * bok * 4;
      for (let i = 0; i < bok * bok; i++) {
        const o = o0 + i * 4;
        if (W.maski) for (let c = 0; c < 4; c++) D[o + c] = osiem(P[c][i]);
        else { const x = P[0][i], y = P[1][i], z = P[2][i], l = Math.min(1, Math.sqrt(x * x + y * y + z * z)); D[o] = osiem(0.5 + 0.5 * SKALA_NORMALNEJ * x); D[o + 1] = osiem(0.5 + 0.5 * SKALA_NORMALNEJ * y); D[o + 2] = osiem((1 + P[3][i]) * 128 / 255); D[o + 3] = osiem(128 / 255 + P[4][i] + zRozrzutu(l, 0.42)); }
      }
      if (bok > 1) P = P.map((q) => { const b = bok >> 1, r = new Float32Array(b * b); for (let j = 0; j < b; j++) for (let i = 0; i < b; i++) { const a = 2 * j * bok + 2 * i; r[j * b + i] = (q[a] + q[a + 1] + q[a + bok] + q[a + bok + 1]) / 4; } return r; });
    }
  }
  return mipy;
}
