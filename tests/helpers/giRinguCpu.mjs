// Światło odbite ringu 21 bez karty: plan miasta, kernele z `odbiciaRingu.js` uruchomione w Node (prawdziwy WGSL przez
// `wgslNaJs.mjs`), niezależny rachunek tego samego teksela na procesorze i odczyt taki jak w materiale.
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { atrapaGpu } from './atrapaGpu.mjs';
import { srodowisko, tlumacz } from './wgslNaJs.mjs';
import { wczytajDzielnice21 } from '../../src/3d/ringStocznia/daneDzielnic21.js';
import { odbiciaRingu } from '../../src/3d/ringStocznia/odbiciaRingu.js';
import { ustawLatarnieRingu } from '../../src/3d/ringStocznia/swiatloRingu.js';
import { rozwiniecie21 } from '../../src/game/ringStocznia/dzielnice21.js';
import { lampyPlanu21, swiatloLatarniCpu } from '../../src/game/ringStocznia/lampyUlic21.js';
import { ALBEDO, G, piramidaWysokosci, tabelaTarasu } from '../../src/game/ringStocznia/odbiciaPlanu21.js';

const { PI, abs, cos, floor, log2, max, min, sin, sqrt } = Math;
const R = 6025000;
export const RING = { r: R, kat: .3, obwod: 2 * PI * R, krok: 1892 };
export const U21 = rozwiniecie21(RING);
export const wysokosc = (kod) => kod * 2 / 3 + max(0, kod - 180) * (7.6 - 2 / 3);
const gladko = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Prawdziwy plan miasta: mapa rgba8, drogi i latarnie. */
export async function miasto() {
  const d = await wczytajDzielnice21(new Uint8Array(readFileSync(new URL('../../assets/terra-nova/miasto-21.bin', import.meta.url))));
  return { mapa: d.mapa.image.data, drogi: d.drogi, wygas: d.swiatla.wygas };
}
/** Pusty plan z murem `h` = wysokość kodu `kod`, który stoi od wiersza `od` do końca (nieskończona ściana ku −t). */
export function mur(od, kod, barwa = 75) {
  const mapa = new Uint8Array(G.MX * G.MY * 4);
  for (let i = 0; i < G.MX * G.MY; i++) { mapa[4 * i] = barwa; mapa[4 * i + 3] = i >= od * G.MX ? kod : 0; }
  return { mapa, drogi: null, wygas: null };
}

/** Kernele odbić na atrapie karty; teksele liczy przetłumaczony WGSL. Zapis 8-bitowy jest zaokrąglany jak na karcie. */
export async function kerneleWNode({ mapa, drogi, wygas, orbita = RING, u = U21 }) {
  const A = atrapaGpu({ szer: 64, wys: 64 }), potoki = [];
  A.device.limits.maxComputeWorkgroupsPerDimension = 65535;
  for (const n of ['createComputePipeline', 'createRenderPipeline']) { const f = A.device[n]; A.device[n] = (d) => { potoki.push(n); return f(d); }; }
  const renderer = new T.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst });
  await renderer.init();
  const tMapa = new T.DataTexture(mapa, G.MX, G.MY);
  tMapa.wrapS = T.RepeatWrapping; tMapa.minFilter = T.LinearMipmapLinearFilter; tMapa.magFilter = T.LinearFilter; tMapa.needsUpdate = true;
  ustawLatarnieRingu(drogi, wygas);
  const O = odbiciaRingu({ mapa: tMapa, orbita, u });
  const poziomy = piramidaWysokosci(mapa), taras = tabelaTarasu(u), bufor = [0, 0, 0, 0];
  let zapisy = [];
  // Tekstury odczytu w materiale: teksele liczone na żądanie, filtr trójliniowy, s zawija się, reszta obcina się do brzegu.
  const probka = (nx, ny, nz, teksel) => ({ sample(u, v, w) {
    const x = u * nx - .5, y = min(ny - 1, max(0, v * ny - .5)), z = min(nz - 1, max(0, w * nz - .5)), i = floor(x), j = floor(y), l = floor(z), c = [0, 0, 0, 0];
    for (let b = 0; b < 8; b++) {
      const q = (b & 1 ? x - i : 1 - x + i) * (b & 2 ? y - j : 1 - y + j) * (b & 4 ? z - l : 1 - z + l);
      if (q > 1e-9) { const e = teksel((((i + (b & 1)) % nx) + nx) % nx, j + ((b >> 1) & 1), l + (b >> 2)); for (let k = 0; k < 4; k++) c[k] += q * e[k]; }
    }
    return c;
  } });
  const cel = (bity) => ({ store: (id, v) => { zapisy.push([id, bity ? v.map((x) => Math.round(min(1, max(0, x)) * 255) / 255) : v]); } });
  const lustra = {
    'Terra Nova / najwyższe dachy': { load: (x, y, l) => { const p = poziomy[l]; bufor[0] = p.data[y * p.width + x] / 255; return bufor; } },
    'Terra Nova / wolne niebo nad tarasem': { sample: (u, v) => { const k = katy(taras, u, v); bufor[0] = k[0]; bufor[1] = k[1]; return bufor; } },
    '': { load: (x, y) => { const o = 4 * (y * G.MX + x); return [mapa[o] / 255, mapa[o + 1] / 255, mapa[o + 2] / 255, mapa[o + 3] / 255]; } },
    'Terra Nova / niebo i noc ścian': cel(8), 'Terra Nova / niebo i noc gruntu': cel(8), 'Terra Nova / odbite Słońce': cel(0)
  };
  const programy = {};
  function program(nazwa) {
    return programy[nazwa] ??= O.kernele[nazwa].kroki.map((krok) => {
      renderer.compute(krok, [0, 1, 1]);
      const s = srodowisko(renderer, krok, { get: (t) => lustra[t.name] });
      return { kod: s.kod, O: s.O, f: tlumacz(s.kod) };
    });
  }
  // Jeden teksel: początek, wszystkie promienie i zapis, z adresami jak na karcie.
  function biegnij(nazwa, linia, pos) {
    const { PROMIENI, LINIA, kroki } = O.kernele[nazwa], [a, b, c] = program(nazwa), i = linia * LINIA + pos;
    renderer.compute(kroki, [0, 1, 1]);   // uniformy
    zapisy = []; a.f(i, a.O);
    for (let p = 0; p < PROMIENI; p++) b.f((linia * PROMIENI + p) * LINIA + pos, b.O);
    c.f(i, c.O);
    if (!zapisy.length) throw new Error(`Kernel ${nazwa} nic nie zapisał (${linia}, ${pos})`);
    return zapisy;
  }
  const surowe = (z) => z[0][1], pamiec = new Map();
  const zapamietaj = (klucz, f) => { let v = pamiec.get(klucz); if (!v) pamiec.set(klucz, v = f()); return v; };
  const K = {
    A, renderer, O, potoki,
    kod: (n) => program(n).map((x) => x.kod),
    /** Teksel ścian → { niebo: [a0, a1, b1, w górę], noc } (noc null powyżej warstwy 4); `surowy` — dwa teksele tak, jak leżą w teksturze. */
    stala(i, j, l) {
      O.U.od.value = i * G.WARSTW + l;
      const z = biegnij('stala', 0, j), a = z[0][1], b = z[1]?.[1];
      const e = (x) => { const c = (x * 2 - 1) * G.NOC_MAX; return c * abs(c); };
      return { niebo: [a[0] * G.NIEBO_ILE + G.NIEBO_OD, a[1] * G.NIEBO_ILE + G.NIEBO_OD, a[2] * G.NIEBO_ILE + G.NIEBO_OD, a[3]], noc: b ? b.map(e) : null, surowy: [a, b] };
    },
    /** `kolumna` — 8 liczb z `kolumnaSlonca`. */
    okno(kolumna, j, l) {
      O.U.kolumny.array[0].fromArray(kolumna, 0); O.U.slonce.array[0].fromArray(kolumna, 4); O.U.od.value = l;
      return surowe(biegnij('okno', 0, j));
    },
    /** Teksel gruntu → [niebo, noc, kierunek nieba s, t]. */
    grunt(x, y) { const v = K.gruntSurowy(x, y); return [v[0], (v[1] * G.NOC_MAX) ** 2, v[2] * 2 - 1, v[3] * 2 - 1]; },
    gruntSurowy(x, y) { O.U.od.value = y; return surowe(biegnij('grunt', 0, x)); },
    /** Odczyt materiału: `kernel` — węzeł compute zapisujący do tekstury o nazwie `wynik`, `kolumna(i)` — Słońce kolumny okna. */
    odczytaj(kernel, wynik, kolumna) {
      const l = { ...lustra,
        'Terra Nova / niebo i noc ścian': probka(G.NX, G.NY, G.WARSTW + G.NOCY, (i, j, w) => zapamietaj(`s${i},${j},${w}`, () => K.stala(i, j, w % G.WARSTW).surowy[w < G.WARSTW ? 0 : 1])),
        'Terra Nova / odbite Słońce': probka(G.OKNO, G.NY, G.WARSTW, (i, j, w) => zapamietaj(`o${i},${j},${w},${kolumna(i)}`, () => K.okno(kolumna(i), j, w))),
        'Terra Nova / niebo i noc gruntu': { sample: (u, v) => probka(G.MX, G.MY, 1, (x, y) => zapamietaj(`g${x},${y}`, () => K.gruntSurowy(x, y))).sample(u, v, .5) },
        [wynik]: { store: (id, v) => { odczytane.push(v); } } }, odczytane = [];
      renderer.compute(kernel);
      const s = srodowisko(renderer, kernel, { get: (t) => l[t.name] });
      tlumacz(s.kod)(0, s.O);
      return odczytane;
    }
  };
  return K;
}
/** Odczyt tabeli tarasu z filtrem liniowym, współrzędne jak na karcie. */
export function katy(tab, u, v) {
  const { TARAS_T: nt, TARAS_F: nf } = G, x = min(nt - 1, max(0, u * nt - .5)), y = min(nf - 1, max(0, v * nf - .5)), i = min(nt - 2, floor(x)), j = min(nf - 2, floor(y)), a = x - i, b = y - j;
  const w = (k) => { const q = (p, r) => tab[2 * (nt * (j + r) + i + p) + k]; return (q(0, 0) * (1 - a) + q(1, 0) * a) * (1 - b) + (q(0, 1) * (1 - a) + q(1, 1) * a) * b; };
  return [w(0), w(1)];
}

/** NIEZALEŻNY RACHUNEK TEKSELA ŚCIAN (bez tarasu): ta sama metoda co kernel, pisana osobno, w double.
 *  → { niebo, noc, slonce } po [a0, a1, b1, w górę]; `L` — kierunek Słońca w osiach planu. */
export function rachunekCpu({ mapa, drogi, wygas }) {
  const metry = Float64Array.from({ length: 256 }, (_, kod) => wysokosc(kod));
  const H = piramidaWysokosci(mapa).map(({ data }) => { const m = new Float32Array(data.length); for (let i = 0; i < m.length; i++) m[i] = metry[data[i]]; return m; }), lampy = drogi ? lampyPlanu21(drogi, wygas) : null;
  const { MX, MY, KROK: K } = G, zaw = (x) => ((x % MX) + MX) % MX, wys = (x, y) => y < 0 || y >= MY ? 0 : H[0][zaw(x) + MX * y];
  const w = { typ: 0, s: 0, t: 0, h: 0, k: 0, hd: 0, n: [0, 0, 0] };
  /** typ: 0 niebo, 1 grunt, 2 ściana, 3 dach, 4 poza planem w dół, 5 start we wnętrzu bryły */
  function sledz(s, t, h, ds, dt, dh, wlasny = 0) {
    let ix = floor(s / K), iy = floor(t / K), l = 0, z = h, os = 0, tau = 0;
    const odw = (x) => 1 / (abs(x) < 1e-5 ? 2e-5 + x : x), is = odw(ds), it = odw(dt);
    for (let nr = 0; nr < G.LIMIT; nr++) {
      if (iy < 0 || iy >= MY || (dh > 0 && z > G.SUFIT)) return w.typ = dh > 0 ? 0 : 4;
      const px = ix >> l, py = iy >> l, tx = (((is > 0 ? px + 1 : px) << l) * K - s) * is, ty = (((it > 0 ? py + 1 : py) << l) * K - t) * it;
      const te = min(tx, ty), zw = h + dh * te;
      let m = H[l][py * (MX >> l) + (px & ((MX >> l) - 1))];
      if (l === 0 && te < wlasny) m = 0;
      if (min(z, zw) < m || zw < 0) {
        if (l > 0) { l--; continue; }
        w.k = zaw(ix) + MX * iy; w.hd = m; w.n[0] = w.n[1] = w.n[2] = 0;
        if (z < m) {
          if (os === 0) return w.typ = 5;
          w.typ = 2; w.n[os - 1] = -Math.sign(os === 1 ? is : it);
        } else { tau = (m - h) / dh; w.typ = m > 0 ? 3 : 1; w.n[2] = 1; }
        w.s = s + ds * tau; w.t = t + dt * tau; w.h = h + dh * tau;
        return w.typ;
      }
      tau = te; z = zw;
      const wS = tx < ty, przod = wS ? is > 0 : it > 0, brzeg = (przod ? (wS ? px : py) + 1 : (wS ? px : py)) << l, inna = floor((wS ? t + dt * te : s + ds * te) / K), od = (wS ? py : px) << l;
      const bok = min(od + (1 << l) - 1, max(od, inna));
      os = wS ? 1 : 2; ix = wS ? brzeg - (przod ? 0 : 1) : bok; iy = wS ? bok : brzeg - (przod ? 0 : 1);
      if (l < G.POZIOMY - 1 && (brzeg & ((2 << l) - 1)) === 0) l++;
    }
    return w.typ = dh > 0 ? 0 : 4;
  }
  const zbierz = (typ, L, o) => {
    o[0] = o[1] = o[2] = 0;
    if (typ === 0) { o[0] = 1; return; }
    if (typ > 3) return;
    const c = 4 * w.k, zielen = gladko(.15, .83, mapa[c + 1] / 255), wysoki = w.hd >= ALBEDO.WYSOKI ? 1 : 0, [ns, nt, nh] = w.n, s = w.s + ns * .05, t = w.t + nt * .05, h = w.h;
    if (typ === 1) o[1] = mapa[c + 2] / 255 * ALBEDO.noc[mapa[c + 3] / 255 < ALBEDO.NOC_PROG ? 0 : 1];
    if (typ === 2) o[1] = (lampy ? swiatloLatarniCpu(lampy, s, t, h, ns, nt, 0) : 0) * ALBEDO.sciana[wysoki] * ALBEDO.latarnia + (h >= 1 ? ALBEDO.okna : 0);
    const poziome = typ === 1 ? (mapa[c] / 255 + ALBEDO.gruntOd) * ALBEDO.grunt : ALBEDO.dach[wysoki], alb = typ === 2 ? ALBEDO.sciana[wysoki] : poziome + (ALBEDO.zielen - poziome) * zielen;
    const nl = ns * L[0] + nt * L[1] + nh * L[2];
    if (nl > .001 && sledz(s, t, h + nh * .05, L[0], L[1], L[2]) === 0) o[2] = alb * nl;
  };
  const pola = ['niebo', 'noc', 'slonce'];
  return (i, j, l, L = [0, 0, 1], promieni = G.PROMIENI_NIEBA, wGore = G.W_GORE) => {
    const z = G.WYSOKOSCI[l], nizej = l ? G.WYSOKOSCI[l - 1] : -1, o = [0, 0, 0], wynik = { niebo: [0, 0, 0, 0], noc: [0, 0, 0, 0], slonce: [0, 0, 0, 0] };
    let start = null, blisko = 1e9, bryla = false;
    for (let b = -2; b < 4; b++) for (let a = -2; a < 4; a++) {
      const y = 2 * j + b, h = wys(2 * i + a, y), d = (a - .5) ** 2 + (b - .5) ** 2;
      if (h > nizej) bryla = true;
      if (h <= z && d < blisko && y >= 0 && y < MY) { blisko = d; start = [(2 * i + a + .5) * K, (y + .5) * K]; }
    }
    if (l && !bryla) return { niebo: [.45, 0, 0, .9], noc: [0, 0, 0, 0], slonce: [.05 * max(0, L[2]), 0, 0, .0033] };
    if (start) {   // ściany: najmniejsze kwadraty y ≈ a0 + a1·C + b1·S przez eliminację
      const A = [0, 1, 2].map(() => [0, 0, 0, 0, 0, 0]);
      for (let q = 0; q < G.AZYMUTOW; q++) {
        const f = 2 * PI * (q + .5) / G.AZYMUTOW, baza = [1, cos(f), sin(f)], [, C, S] = baza, sr = [0, 0, 0];
        let e = 3;
        while (e <= G.COFNIJ && !(wys(floor((start[0] - C * e) / K), floor((start[1] - S * e) / K)) > z)) e += 3;
        const jest = e <= G.COFNIJ, waga = (jest ? e <= G.T ? 1 : .5 : 0) + G.EPS, cof = jest ? e - 3 : 0;
        for (let n = 0; n < promieni; n++) {
          const u = (n + .5) / promieni, g = 2 * PI * ((n * G.ZLOTY + G.FAZA_SCIAN) % 1), r = sqrt(u), x = r * cos(g), ww = sqrt(1 - u);
          zbierz(sledz(start[0] - C * cof, start[1] - S * cof, z, C * ww - S * x, S * ww + C * x, r * sin(g), jest ? G.WOLNO : 0), L, o);
          for (let k = 0; k < 3; k++) sr[k] += o[k] / promieni;
        }
        for (let a = 0; a < 3; a++) { for (let b = 0; b < 3; b++) A[a][b] += waga * baza[a] * baza[b]; for (let k = 0; k < 3; k++) A[a][3 + k] += waga * baza[a] * sr[k]; }
      }
      for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) if (r !== c) { const q = A[r][c] / A[c][c]; for (let k = c; k < 6; k++) A[r][k] -= q * A[c][k]; }
      pola.forEach((p, k) => { for (let a = 0; a < 3; a++) wynik[p][a] = A[a][3 + k] / A[a][a]; });
    }
    const cztery = [0, 1, 2, 3].map((q) => [2 * i + (q & 1), 2 * j + (q >> 1)]), zajete = cztery.filter(([x, y]) => wys(x, y) > z);
    for (let n = 0; n < wGore; n++) {
      const u = (n + .5) / wGore, g = 2 * PI * ((n * G.ZLOTY + G.FAZA_W_GORE) % 1), r = sqrt(u), kom = zajete.length === 4 ? zajete[3] : cztery[n & 3], wolna = zajete.length === 4 || wys(...kom) <= z;
      const [s, t] = wolna ? kom.map((x) => (x + .5) * K) : start, h = zajete.length === 4 ? wys(...kom) + .05 : z;
      zbierz(sledz(s, t, h, r * cos(g), r * sin(g), sqrt(1 - u)), L, o);
      pola.forEach((p, k) => { wynik[p][3] += o[k] / wGore; });
    }
    return wynik;
  };
}

/** Wartość powierzchni { s, t, h, n } z tekseli `(i, j, l) → [a0, a1, b1, w górę]`, filtr trójliniowy, start 7,2 m przed ścianą. */
export function czytajTeksele(teksel, { s, t, h, n }) {
  const g2 = max(0, n[2]) ** 2, poz = sqrt(max(1e-9, n[0] ** 2 + n[1] ** 2)), x = (s + n[0] * G.SCIANA) / G.T - .5, y = (t + n[1] * G.SCIANA) / G.T - .5;
  const w = min(G.WARSTW - 1, log2(1 + max(0, h) / 5)), i = floor(x), j = floor(y), l = min(G.WARSTW - 2, floor(w)), c = [0, 0, 0, 0];
  for (let b = 0; b < 8; b++) {
    const q = (b & 1 ? x - i : 1 - x + i) * (b & 2 ? y - j : 1 - y + j) * (b & 4 ? w - l : 1 - w + l);
    if (q <= 0) continue;
    const e = teksel(((i + (b & 1)) % G.NX + G.NX) % G.NX, min(G.NY - 1, max(0, j + ((b >> 1) & 1))), l + (b >> 2));
    for (let k = 0; k < 4; k++) c[k] += q * e[k];
  }
  const bok = max(0, c[0] + (c[1] * n[0] + c[2] * n[1]) / poz);
  return { bok, gora: c[3], wartosc: bok + (c[3] - bok) * g2, c };
}
/** Udział nieba ściany, jak w `posrednie`. */
export const niebo = (p, r) => r.wartosc * (p.n[2] > .5 ? 1 : .93 + .07 * min(1, p.h / 45));
/** Mapa gruntu 9 m z filtrem dwuliniowym → [niebo, noc, kierunek s, kierunek t]. */
export function czytajGrunt(teksel, s, t) {
  const x = s / G.KROK - .5, y = t / G.KROK - .5, i = floor(x), j = floor(y), c = [0, 0, 0, 0];
  for (let b = 0; b < 4; b++) {
    const q = (b & 1 ? x - i : 1 - x + i) * (b & 2 ? y - j : 1 - y + j), e = teksel(((i + (b & 1)) % G.MX + G.MX) % G.MX, min(G.MY - 1, max(0, j + (b >> 1))));
    for (let k = 0; k < 4; k++) c[k] += q * e[k];
  }
  return c;
}

/** Średni błąd względny (dzielony przez średnią wzorca) i korelacja. */
export function porownaj(wzorzec, wynik) {
  const n = wzorzec.length, sr = (x) => x.reduce((a, b) => a + b, 0) / n, a = sr(wzorzec), b = sr(wynik);
  let e = 0, xy = 0, xx = 0, yy = 0;
  for (let i = 0; i < n; i++) { const x = wzorzec[i] - a, y = wynik[i] - b; e += abs(wzorzec[i] - wynik[i]); xy += x * y; xx += x * x; yy += y * y; }
  return { blad: e / n / a, korelacja: xy / sqrt(xx * yy), wzorzec: a, wynik: b };
}
