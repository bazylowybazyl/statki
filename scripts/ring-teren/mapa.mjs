// Składa mapę lądu: układ → erozja na coraz gęstszej siatce → dna mórz i jezior → rzeki → tablice gry.
import { siatkaErozji, erozja, osypywanie, zagesc, splyw } from './erozja.mjs';
import { OBWOD, POZIOM_MORZA, rdzenPasma, szum, woda, wypietrzanie, wzor } from './uklad.mjs';
import { wyznaczRzeki } from './rzeki.mjs';
import { zapiszProfil } from './profil-toru.mjs';
import { KROK_H, ZERO_H, pustaMapa } from '../../src/game/ringSzeroki/mapa.js';

export const WEZLY = 65536, RZEDY = 228;
const gladko = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function wypelnij(S, x0) {
  const w = {}, u = {}, km = S.krok / 1000;
  for (let x = 0; x < S.nx; x++) for (let y = 0; y < S.ny; y++) {
    const i = y * S.nx + x, s = (x0 + x) * km, d = y * km;
    woda(s, d, w); wypietrzanie(s, d, u);
    S.poziom[i] = w.poziom; S.koniec[i] = w.koniec ? 1 : 0; S.ks[i] = u.ks; S.twarda[i] = u.twarda;
    (S.jezioro ??= new Uint8Array(S.n))[i] = w.przeplywowe ? 1 : 0;
  }
}

/** Jezioro z odpływem napełnia się do najniższego miejsca swojego brzegu. */
function napelnijJeziora(S) {
  const { nx, ny, n, z, jezioro, poziom } = S, bylo = new Uint8Array(n);
  for (let s = 0; s < n; s++) {
    if (!jezioro[s] || bylo[s]) continue;
    const plama = [s]; bylo[s] = 1; let min = Infinity;
    for (let q = 0; q < plama.length; q++) {
      const i = plama[q], y = (i / nx) | 0, x = i - y * nx;
      for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) {
        const yy = y + b; if (yy < 0 || yy >= ny) continue;
        const j = yy * nx + (x + a + nx) % nx;
        if (!jezioro[j]) min = Math.min(min, z[j]); else if (!bylo[j]) { bylo[j] = 1; plama.push(j); }
      }
    }
    for (const i of plama) if (plama.length > 40) poziom[i] = Math.round(min - 2);
  }
}

/** `nx` węzłów od `x0` (wielokrotności 8 i 4). Bez argumentów cały obwód. */
export function zbudujMape({ x0 = 0, nx = WEZLY, kroki = [160, 60, 26], mow = () => {} } = {}) {
  const K = OBWOD / WEZLY;
  let S = siatkaErozji(nx / 4, RZEDY / 4, K * 4);
  wypelnij(S, x0 / 4);
  for (let x = 0; x < S.nx; x++) for (let y = 0; y < S.ny; y++) {
    const i = y * S.nx + x, s = (x0 / 4 + x) * S.krok / 1000, d = y * S.krok / 1000;
    S.z[i] = POZIOM_MORZA + 20 + S.ks[i] * (1700 + 1300 * szum(s, d, 14, 5) + 800 * szum(s, d, 7, 6));
  }
  zGrzbietem(S, x0 / 4, kroki[0], 900, 16); osypywanie(S, 6, .8); mow('siatka 2,6 km');
  S = zagesc(S, RZEDY / 2); wypelnij(S, x0 / 2);
  zGrzbietem(S, x0 / 2, kroki[1], 700, 10); osypywanie(S, 5, .85); mow('siatka 1,3 km');
  S = zagesc(S, RZEDY); wypelnij(S, x0); napelnijJeziora(S);
  zGrzbietem(S, x0, kroki[2] - 5, 520, 5); erozja(S, 5, 300); pasToru(S, x0, .94); osypywanie(S, 8, .95);
  splyw(S); mow('siatka 644 m');
  brzegiObreczy(S, x0);
  splyw(S);
  const profil = nx === WEZLY ? zapiszProfil(S, mow) : null;
  const rzeki = wyznaczRzeki(S, x0); mow(`rzeki: ${rzeki.odcinki} odcinków, do ${rzeki.maks} w kratce`);
  const m = zapisz(S, x0);
  Object.assign(m, rzeki);
  return { m, S };
}

/**
 * Tor główny w terenie, zanim powstanie jego profil. W rdzeniu pasma gór dolina nie przecina trasy: stoi tam zwarty grzbiet, więc tunel idzie
 * na wylot od jednego portalu do drugiego. Poza rdzeniem tor biegnie doliną, która kończy się ścianą z portalem. Odcinek wzorcowy zostaje, jaki był.
 */
function pasToru(S, x0, sila) {
  const u = {}, km = S.krok / 1000, y0 = Math.floor(12 / km), y1 = Math.ceil(102 / km);
  for (let x = 0; x < S.nx; x++) { const s = (x0 + x) * km, wz = wzor(s); if (wz > .5) continue;
    // Przy rondzie łącznice schodzą między torem a kołem, więc niski pas sięga aż do nich.
    const lacznice = gladko(1810, 1850, s) * (1 - gladko(2190, 2230, s)), dolny = 75 - 45 * lacznice, gorny = 75 + 13 * lacznice; for (let y = y0; y <= y1; y++) {
    const i = y * S.nx + x, d = y * km, bok = Math.max(0, d - gorny, dolny - d); if (S.poziom[i] === S.poziom[i]) continue;
    rdzenPasma(s, d, u);
    const nier = szum(s, d, 13, 621), gran = 1 - Math.abs(szum(s, d, 8, 622)) * 2, r = 380;
    const dno = u.rdzen * u.h * (3350 + 620 * nier + 520 * gran) * (1 - gladko(3.5, 19 + 5 * nier, bok)) * sila;
    const pulap = 560 + 160 * nier + (330 + 170 * gran) * Math.max(0, bok - 3.2 - 1.8 * nier - 1.1 * szum(s, d, 5, 623)) + 9000 * Math.max(u.rdzen, wz * 2);
    let h = S.z[i]; h = h > dno + r ? h : h < dno - r ? dno : h + (dno + r - h) ** 2 / (4 * r);
    S.z[i] = h < pulap - r ? h : h > pulap + r ? pulap : h - (h - pulap + r) ** 2 / (4 * r);
  } }
}

/** Erozja, w której grzbiet pod tunelem wraca co kilka kroków. Rzeki układają się wtedy po obu jego stronach, zamiast zalewać dolinę za zaporą. */
function zGrzbietem(S, x0, ile, tempo, co) { for (let k = 0; k < ile; k += co) { pasToru(S, x0, 1.12); erozja(S, Math.min(co, ile - k), tempo); } pasToru(S, x0, 1.12); }

/** Grań na samej krawędzi (ściana obręczy) poza przełęczami, sufit szczytów, płaski plac ronda. */
function brzegiObreczy(S, x0) {
  const u = {}, km = S.krok / 1000;
  for (let x = 0; x < S.nx; x++) for (let y = 0; y < S.ny; y++) {
    const i = y * S.nx + x, d = y * km;
    if (S.poziom[i] === S.poziom[i]) continue;
    const s = (x0 + x) * km;
    if (d > 143.2 && poblizeWody(S, x)) S.z[i] = Math.max(S.z[i], 300 + 190 * (1 + szum(s, 3, 9, 614)) * gladko(143.2, 144.6, d));      // wał nad oceanem od strony portu
    if (d < 9 || S.z[i] > 6900) {
      wypietrzanie(s, d, u);
      // Krawędź zamyka ściana konstrukcji. Ląd ma przy niej wzgórza, nad oceanem wąski wał, a na wzorcu grzebień szczytów.
      const g1 = 1 - Math.abs(szum(s, 3, 11, 611)) * 2, g2 = 1 - Math.abs(szum(s, 3, 4.6, 612)) * 2;
      const ocean = u.wzor < .5 && poblizeWody(S, x), wys = ocean ? 420 + 260 * Math.max(0, g1) : u.wzor > .5 ? 4420 + 1050 * Math.max(0, .62 * g1 + .38 * g2) : 1150 + 620 * Math.max(0, .62 * g1 + .38 * g2);
      const min = wys * (1 - gladko(.5, (ocean ? 1.7 : 4.6) + 1.6 * szum(s, 1, 7, 613), d)) * (1 - u.przelecz) * (1 - u.miasto), h = S.z[i], r = 420;
      S.z[i] = h > min + r ? h : h < min - r ? min : h + (min + r - h) ** 2 / (4 * r);
      if (S.z[i] > 6900) S.z[i] = 6900 + 900 * (1 - Math.exp(-(S.z[i] - 6900) / 900));
    }
  }
}

/** Czy w tej kolumnie woda dochodzi w pobliże krawędzi: dolnej (do 6 km) albo górnej (od 139 km). */
function poblizeWody(S, x) {
  const km = S.krok / 1000, w = (od, do_) => { for (let y = Math.floor(od / km); y < Math.min(S.ny, do_ / km); y++) if (S.poziom[y * S.nx + x] === S.poziom[y * S.nx + x]) return true; return false; };
  return w(0, 6) || w(139, 145);
}

function zapisz(S, x0) {
  const { nx, ny, n, z, poziom } = S, m = pustaMapa(nx, ny, x0), H = Float32Array.from(z);
  // Odległość od brzegu w obie strony (w węzłach), dwa przejścia po siatce.
  const dal = (woda) => {
    const o = new Float32Array(n).fill(99);
    for (let i = 0; i < n; i++) if ((poziom[i] === poziom[i]) !== woda) o[i] = 0;
    const licz = (i, x, y, dx, dy, w) => { const yy = y + dy; if (yy < 0 || yy >= ny) return; const j = yy * nx + (x + dx + nx) % nx; if (o[j] + w < o[i]) o[i] = o[j] + w; };
    for (let q = 0; q < 2; q++) {
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const i = y * nx + x; licz(i, x, y, -1, 0, 1); licz(i, x, y, 0, -1, 1); licz(i, x, y, -1, -1, 1.41); licz(i, x, y, 1, -1, 1.41); }
      for (let y = ny - 1; y >= 0; y--) for (let x = nx - 1; x >= 0; x--) { const i = y * nx + x; licz(i, x, y, 1, 0, 1); licz(i, x, y, 0, 1, 1); licz(i, x, y, 1, 1, 1.41); licz(i, x, y, -1, 1, 1.41); }
    }
    return o;
  };
  const wWodzie = dal(true), naLadzie = dal(false), km = S.krok / 1000;
  const poziomy = [0]; const numer = (p) => { let k = poziomy.findIndex((q, j) => j && Math.abs(q - p) < .01); if (k < 0) { k = poziomy.length; poziomy.push(p); } if (k > 15) throw Error('za dużo poziomów luster'); return k; };
  const nr = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (poziom[i] === poziom[i]) nr[i] = numer(poziom[i]);
  // Lustro sięga trzy węzły w głąb lądu: brzeg wypada tam, gdzie grunt przecina stały poziom.
  for (let o = 0; o < 3; o++) { const k = nr.slice(); for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const i = y * nx + x; if (nr[i]) continue; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const yy = y + q; if (yy < 0 || yy >= ny) continue; const j = yy * nx + (x + p + nx) % nx; if (nr[j]) k[i] = nr[j]; } } nr.set(k); }
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const i = y * nx + x, s = (x0 + x) * km, d = y * km;
    if (poziom[i] === poziom[i]) {
      const g = wWodzie[i] * km, maks = 190 + 110 * szum(s, d, 30, 401);
      H[i] = poziom[i] - Math.min(maks, 5 + 17 * g + 1.7 * g * g) * (1 + .3 * szum(s, d, 9, 402));
    } else if (nr[i]) {
      // Tuż przy brzegu grunt musi wyjść ponad lustro, inaczej woda wlewałaby się między węzły.
      H[i] = Math.max(H[i], poziomy[nr[i]] + 5 + 6 * naLadzie[i]);
    }
  }
  // Splajn wygładza, więc zapisujemy węzły lekko wyostrzone.
  const W = Float32Array.from(H);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const i = y * nx + x, l = y * nx + (x + nx - 1) % nx, p = y * nx + (x + 1) % nx, g = Math.max(0, y - 1) * nx + x, t = Math.min(ny - 1, y + 1) * nx + x;
    const o = W[i] - (W[l] + W[p] + W[g] + W[t]) / 4;
    H[i] = nr[i] ? W[i] : W[i] + Math.max(-260, Math.min(260, o)) * .75;
  }
  for (let i = 0; i < n; i++) {
    m.h[i] = Math.max(0, Math.min(65535, Math.round((H[i] - ZERO_H) / KROK_H)));
    m.bajt[i] = nr[i] | (poziom[i] === poziom[i] ? 15 : Math.round(15 * Math.max(0, 1 - (naLadzie[i] - 1) / 1.9))) << 4;
  }
  poziomy.forEach((p, k) => { m.poziomy[k] = k ? p : -1e4; });
  return m;
}
