// Budowa miasta na planecie — MIEJSCE NA PLANECIE (czysty JS: przeglądarka, worker, Node; bez three, DOM i Math.random).
// Złącze między planetą z generatora (`src/3d/planetGen/`) a stroną budowy (`dema/budowa-miasta.html`, start z orbity):
//
//  - UKŁAD LOKALNY miejsca w układzie planety (y — oś biegunów): góra = kierunek miejsca, WSCHÓD = (z, 0, −x) / |…| (kierunek
//    rosnącego u mapy planety — `dirToUv` w planetGenPlace.js), PÓŁNOC = góra × wschód. Miasto ma osie x — wschód,
//    y — północ, z — góra (jak strona budowy), mapa terenu: x — wschód, wiersz 0 — północ (planetGenTerrainMap.js).
//  - SŁOŃCE W MIEJSCU: kierunek do słońca (układ planety) → azymut od wschodu ku północy i wysokość [°] — tak samo liczy
//    `ustawSlonce(az, el)` sceny strony (`dema/statki-3d/obraz/scena.js`).
//  - PORA: obrót planety wokół osi biegunów, przy którym słońce stoi w miejscu na zadanej wysokości (słońce w scenie
//    planety w +X — jak w demie planety, `goVent`).
//  - PODPOWIEDZI miejsc lądowania z danych spływu planety (`baked.drainage`): nizina, płasko, przy rzece albo wybrzeżu,
//    biom z przepisem mapy terenu (las) — kandydaci rozstawieni po planecie.
//  - MAPA TERENU MIEJSCA na potrzeby strony: pokrycie w RGBA8 dla materiału gruntu, środek miasta (suchy punkt przy
//    środku mapy), pytanie „co jest w punkcie (x, y) miasta” (etap 2 — rzeźba i blokady), pokrycie dla lasu strony
//    (`lasBudowy.js` — kształt funkcji `pokrycie(x, y, out)`).
import { DRAIN_SEA_K, drainFlowDecode } from '../../src/3d/planetGen/planetGenDrainage.js';
import { decodeClimate, PLACE_M, PLACE_T, uvToDir } from '../../src/3d/planetGen/planetGenPlace.js';

const DEG = Math.PI / 180;
const z = Object.freeze;

/** Klasy pokrycia mapy terenu (kopia `TERRAIN_COVER` — moduł nie ciągnie generatora mapy). */
export const POKRYCIE = z({ WODA: 0, PIASEK: 1, LAKA: 2, ZAROSLA: 3, LAS: 4, TORF: 5 });
export const NAZWY_POKRYCIA = z(['woda', 'piasek', 'łąka', 'zarośla', 'las', 'torfowisko']);

/** Nastawy miejsca: suchy promień wokół środka miasta [m], polana lasu wokół cytadeli [m] (jak `LAS_BUDOWY.cytadela`). */
export const MIEJSCE = z({
  suchy: 460, szukaj: 6000,
  polana: z({ od: 260, skraj: 160 }),
  /** Udział lasu strony z klasy mapy: las 1, zarośla, torfowisko, łąka, piasek, woda. */
  las: z([0, 0, 0, 0.45, 1, 0.12]),
  /** Podpowiedzi: krok siatki spływu, szerokość ±, wysokość, rozstaw [rad], liczba. */
  kandydaci: z({ krok: 3, szer: 55, hMax: 650, rozstaw: 0.09, ile: 10 })
});

// ------------------------------------------------------------------------------------------------ wektory

const dl3 = (v) => Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
const norm3 = (v) => { const l = dl3(v); return [v[0] / l, v[1] / l, v[2] / l]; };
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Układ lokalny miejsca `dir` (układ planety): { gora, wschod, polnoc } — wektory jednostkowe. */
export function ukladMiejsca(dir) {
  const gora = norm3(dir);
  let w = [gora[2], 0, -gora[0]];
  if (Math.hypot(w[0], w[2]) < 1e-9) w = [1, 0, 0];   // biegun: wschód umowny
  const wschod = norm3(w);
  const polnoc = norm3(cross3(gora, wschod));
  return { gora, wschod, polnoc };
}

/** Kierunek punktu przesuniętego od `dir` o (`wschodM`, `polnocM`) metrów po stycznej (promień planety `rKm`). */
export function przesunKierunek(dir, wschodM, polnocM, rKm) {
  const { gora, wschod, polnoc } = ukladMiejsca(dir);
  const k = 1 / (rKm * 1000);
  return norm3([0, 1, 2].map((i) => gora[i] + (wschod[i] * wschodM + polnoc[i] * polnocM) * k));
}

/** Punkt `p` (kierunek) w metrach lokalnych miejsca `dir`: [wschód, północ] (rzut na płaszczyznę styczną). */
export function lokalneMetry(dir, p, rKm) {
  const { gora, wschod, polnoc } = ukladMiejsca(dir);
  const q = norm3(p), c = Math.max(1e-9, dot3(q, gora)), m = rKm * 1000 / c;
  return [dot3(q, wschod) * m, dot3(q, polnoc) * m];
}

/**
 * Słońce w miejscu: `slonce` — kierunek DO słońca w układzie planety. Zwraca { az, el } [°]: azymut od wschodu ku
 * północy (oś x → y miasta), wysokość nad horyzontem (ujemna — noc).
 */
export function slonceWMiejscu(dir, slonce) {
  const { gora, wschod, polnoc } = ukladMiejsca(dir);
  const s = norm3(slonce);
  const e = dot3(s, wschod), n = dot3(s, polnoc), u = dot3(s, gora);
  let az = Math.atan2(n, e) / DEG;
  if (az < 0) az += 360;
  return { az, el: Math.asin(Math.max(-1, Math.min(1, u))) / DEG };
}

/**
 * PORA: kąt obrotu planety wokół osi y (`mesh.rotation.y` [rad]), przy którym miejsce `dir` (układ planety) ma słońce
 * na wysokości `elDeg` (słońce w scenie w kierunku +X — jak demo planety; po stronie popołudnia: miejsce na zachód od
 * punktu podsłonecznego… dla dnia przed południem). Przy szerokości, na której słońce nie sięga tej wysokości — najbliższa
 * możliwa. Obrót o θ wokół y przenosi kierunek (x, z) → (x cos θ + z sin θ, −x sin θ + z cos θ); długość świata = atan2(x, z).
 */
export function obrotDlaPory(dir, elDeg) {
  const d = norm3(dir);
  const lat = Math.asin(Math.max(-1, Math.min(1, d[1])));
  const c = Math.max(1e-6, Math.cos(lat));
  const sinE = Math.sin(elDeg * DEG);
  const dLon = Math.acos(Math.max(-1, Math.min(1, sinE / c)));    // kąt długości między miejscem a słońcem (+X: 90°)
  const lonSwiata = Math.PI / 2 - dLon;                          // miejsce przed południem (słońce na wschodzie ↔ +X)
  const lonObj = Math.atan2(d[0], d[2]);
  return lonSwiata - lonObj;
}

/** Kierunek po obrocie planety o `rotY` wokół osi y (układ sceny) — zgodnie z `Object3D.rotation.y` three. */
export function obrocY(dir, rotY) {
  const c = Math.cos(rotY), s = Math.sin(rotY);
  return [dir[0] * c + dir[2] * s, dir[1], -dir[0] * s + dir[2] * c];
}

// ------------------------------------------------------------------------------------------------ podpowiedzi miejsc

/**
 * KANDYDACI na miejsce lądowania z danych spływu planety (`baked.drainage`: data RGBA — kod odbiorcy, przepływ, odległość
 * od morza; heightM Int16 [m]; temp / moist Uint8). Ocena: ląd, |szerokość| ≤ `szer`, wysokość ≤ `hMax`, klimat
 * lasu (te same progi co `describePlace`: temp ≥ 0,2, wilgotność ≥ 0,38, bez gór), przy rzece (przepływ) albo wybrzeżu
 * (morze w kilku komórkach), płasko (rozrzut wysokości w okolicy). Zwraca listę { dir, u, v, ocena, rzeka, morze, hM }
 * rozstawionych o ≥ `rozstaw` rad, najlepsze pierwsze. `ocenMiejsce(dir)` (np. `describePlace`) — odrzuca miejsca bez
 * przepisu mapy (`ok` / `supported`).
 */
export function kandydaciMiejsc(drainage, { ocenMiejsce = null, K = MIEJSCE.kandydaci } = {}) {
  const d = drainage;
  if (!d || !d.heightM || !d.data) return [];
  const W = d.width, H = d.height, data = d.data;
  const out = [];
  const lad = (x, y) => { const o = (y * W + ((x % W) + W) % W) * 4; return data[o] !== 0 || data[o + 1] !== 0; };
  for (let y = 2; y < H - 2; y += K.krok) {
    const lat = ((y + 0.5) / H - 0.5) * 180;
    if (Math.abs(lat) > K.szer) continue;
    for (let x = 0; x < W; x += K.krok) {
      const i = y * W + x;
      if (!lad(x, y)) continue;
      const hM = d.heightM[i];
      if (hM < 2 || hM > K.hMax) continue;
      const t = decodeClimate(d.temp[i], PLACE_T), m = decodeClimate(d.moist[i], PLACE_M);
      if (t < 0.2 || m < 0.38) continue;
      // okolica 5 × 5: rozrzut wysokości (płasko), najsilniejsza rzeka, morze
      let hMin = 1e9, hMax = -1e9, g = 0, morze = false;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const yy = y + dy, xx = ((x + dx) % W + W) % W, j = yy * W + xx;
        if (!lad(xx, yy)) { morze = true; continue; }
        const h = d.heightM[j];
        if (h < hMin) hMin = h;
        if (h > hMax) hMax = h;
        if (data[j * 4 + 1] > g) g = data[j * 4 + 1];
      }
      const rozrzut = hMax - hMin;
      if (rozrzut > 500) continue;
      const przeplyw = drainFlowDecode(g);
      const rzeka = przeplyw >= 14;
      const doMorza = data[i * 4 + 2] / DRAIN_SEA_K;
      if (!rzeka && !morze) continue;
      // ocena: rzeka (log przepływu), wybrzeże, nizina, płasko, umiarkowany klimat
      const ocena = (rzeka ? 1 + 0.25 * Math.log2(Math.max(1, przeplyw / 14)) : 0) + (morze ? 0.8 : 0) + (doMorza < 3 ? 0.3 : 0)
        - hM / 900 - rozrzut / 700 - Math.abs(t - 0.5) * 0.8;
      out.push({ x, y, ocena, rzeka, morze, hM, przeplyw });
    }
  }
  out.sort((a, b) => b.ocena - a.ocena);
  const wybrane = [];
  for (const c of out) {
    if (wybrane.length >= K.ile) break;
    const u = (c.x + 0.5) / W, v = (c.y + 0.5) / H;
    const dir = uvToDir(u, v);
    if (wybrane.some((w) => dot3(w.dir, dir) > Math.cos(K.rozstaw))) continue;
    if (ocenMiejsce) {
      const p = ocenMiejsce(dir);
      if (!p || !p.ok || p.supported === false) continue;
      wybrane.push({ dir: p.dir, u: p.u, v: p.v, ocena: c.ocena, rzeka: c.rzeka, morze: c.morze, hM: c.hM, miejsce: p });
    } else wybrane.push({ dir, u, v, ocena: c.ocena, rzeka: c.rzeka, morze: c.morze, hM: c.hM, miejsce: null });
  }
  return wybrane;
}

// ------------------------------------------------------------------------------------------------ mapa terenu miejsca

/**
 * POKRYCIE RGBA8 dla materiału gruntu z warstwy `cover` mapy (bok `n`): R — woda, G — las (zarośla 0,45), B — torfowisko
 * i łąka (0,55), A — piasek. Z normalnymi XY pakujemy od razu wariant materiału gruntu
 * (woda ma odległość w alfie albedo) — R gęstość trawy, G las, BA normalna.
 */
export function pakujPokrycie(cover, n, normalXY = null) {
  const out = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const c = cover[i], o = i * 4;
    out[o + 1] = c === POKRYCIE.LAS ? 255 : (c === POKRYCIE.ZAROSLA ? 115 : 0);
    if (normalXY) {
      out[o] = c === POKRYCIE.LAKA ? 255 : c === POKRYCIE.ZAROSLA ? 207 :
        c === POKRYCIE.TORF ? 165 : c === POKRYCIE.LAS ? 83 : 0;
      out[o + 2] = normalXY[i * 2];
      out[o + 3] = normalXY[i * 2 + 1];
      continue;
    }
    out[o] = c === POKRYCIE.WODA ? 255 : 0;
    out[o + 2] = c === POKRYCIE.TORF ? 255 : (c === POKRYCIE.LAKA ? 140 : 0);
    out[o + 3] = c === POKRYCIE.PIASEK ? 255 : 0;
  }
  return out;
}

/** Średnia barwa lądu mapy (liniowo, z albedo sRGB RGBA8; co `krok` teksel) — barwa gruntu poza mapą i horyzontu. */
export function sredniaBarwa(albedo, cover, n, krok = 4) {
  const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  let r = 0, g = 0, b = 0, k = 0;
  for (let y = 0; y < n; y += krok) for (let x = 0; x < n; x += krok) {
    const i = y * n + x;
    if (cover && cover[i] === POKRYCIE.WODA) continue;
    r += lin(albedo[i * 4]); g += lin(albedo[i * 4 + 1]); b += lin(albedo[i * 4 + 2]); k++;
  }
  return k ? [r / k, g / k, b / k] : [0.06, 0.08, 0.04];
}

// Odległość do najbliższego teksela wody lub lądu, dwa przejścia z przekątnymi.
function odleglosci(cover, n, doWody) {
  const D = new Float32Array(n * n);
  const INF = 1e9;
  for (let i = 0; i < n * n; i++) D[i] = (cover[i] === POKRYCIE.WODA) === doWody ? 0 : INF;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    let v = D[i];
    if (x > 0) v = Math.min(v, D[i - 1] + 1);
    if (y > 0) {
      v = Math.min(v, D[i - n] + 1);
      if (x > 0) v = Math.min(v, D[i - n - 1] + 1.4142);
      if (x < n - 1) v = Math.min(v, D[i - n + 1] + 1.4142);
    }
    D[i] = v;
  }
  for (let y = n - 1; y >= 0; y--) for (let x = n - 1; x >= 0; x--) {
    const i = y * n + x;
    let v = D[i];
    if (x < n - 1) v = Math.min(v, D[i + 1] + 1);
    if (y < n - 1) {
      v = Math.min(v, D[i + n] + 1);
      if (x < n - 1) v = Math.min(v, D[i + n + 1] + 1.4142);
      if (x > 0) v = Math.min(v, D[i + n - 1] + 1.4142);
    }
    D[i] = v;
  }
  return D;
}

// Alfa albedo w demie pozostaje liniowa także w teksturze sRGB. Brzeg jest w połowie
// między ostatnią próbką lądu (0) i pierwszą wody (32), niezależnie od rozdzielczości.
export const JEDNOSTKI_BRZEGU = 32;
export function zapiszOdlegloscBrzegu(albedo, cover, n) {
  const D = odleglosci(cover, n, false);
  for (let i = 0; i < D.length; i++) albedo[i * 4 + 3] = Math.min(255, Math.round(D[i] * JEDNOSTKI_BRZEGU));
}

/**
 * ŚRODEK MIASTA na mapie (bok `n` tekseli, `cellM` m na teksel): najbliższy środkowi mapy punkt, w którego promieniu
 * `suchy` m nie ma wody (cokół cytadeli i początki dróg na lądzie). Środek mapy leży na rzece miejsca (`describePlace`
 * przeskakuje na największą rzekę okolicy), więc miasto staje przy rzece. Szuka w promieniu `szukaj` m, po kołach co
 * teksel. Zwraca { mx, my } [m od lewego górnego rogu mapy], odległość od środka, odległość do wody, albo środek mapy,
 * gdy suchego miejsca nie ma.
 */
export function srodekMiasta(cover, n, cellM, { suchy = MIEJSCE.suchy, szukaj = MIEJSCE.szukaj } = {}) {
  const D = odleglosci(cover, n, true);
  const c = (n - 1) / 2, prog = suchy / cellM, R = Math.min(c - 2, Math.ceil(szukaj / cellM));
  let best = null;
  for (let r = 0; r <= R && !best; r++) {
    // pierścień tekseli w odległości [r, r + 1) od środka — najbliższy suchy wygrywa, przy remisie dalej od wody
    for (let dy = -r - 1; dy <= r + 1; dy++) for (let dx = -r - 1; dx <= r + 1; dx++) {
      const rr = Math.sqrt(dx * dx + dy * dy);
      if (rr < r || rr >= r + 1) continue;
      const x = Math.round(c + dx), y = Math.round(c + dy);
      if (x < 1 || y < 1 || x >= n - 1 || y >= n - 1) continue;
      const w = D[y * n + x];
      if (w < prog) continue;
      if (!best || w > best.w) best = { x, y, w, r: rr };
    }
  }
  if (!best) return { mx: n * cellM / 2, my: n * cellM / 2, odSrodka: 0, doWody: 0, suche: false };
  return { mx: (best.x + 0.5) * cellM, my: (best.y + 0.5) * cellM, odSrodka: best.r * cellM, doWody: Math.min(best.w, 1e6) * cellM, suche: true };
}

/**
 * Mapa miejsca w układzie MIASTA: `mapa` — { n, cellM, cover (Uint8), height (Float32, m) }, `srodek` — { mx, my } (środek
 * miasta na mapie). Zwraca { x0, yG, L } (lewa krawędź i górna krawędź mapy w metrach miasta, bok) i funkcje:
 *  - `co(x, y)` → { klasa, nazwa, woda, las, wysokosc, stok, naMapie } — PYTANIE ETAPU 2 (dziś teren jest płaski dla
 *    logiki: woda i las to obraz; `stok` — nachylenie [m/m] z rastra wysokości, `wysokosc` — względem środka miasta);
 *  - `pokrycie(x, y, out)` → out = { las, laka, typ, wiek } — funkcja lasu strony (`lasBudowy.js`): las z klasy mapy
 *    (dwuliniowo z udziałów), polana wokół cytadeli, drzewostan z roślinności miejsca, wiek z szumu.
 */
export function mapaWMiescie(mapa, srodek, { typLasu = 0.4, cytadela = { x: 0, y: 0 }, ziarno = 0 } = {}) {
  const { n, cellM, cover, height, pokrycie: raster } = mapa;
  const L = n * cellM;
  const x0 = -srodek.mx, yG = srodek.my;
  const h0 = height ? probkaH(height, n, srodek.mx / cellM - 0.5, srodek.my / cellM - 0.5) : 0;
  const naTeksel = (x, y) => [(x - x0) / cellM - 0.5, (yG - y) / cellM - 0.5];
  function klasaW(x, y) {
    const [tx, ty] = naTeksel(x, y);
    const ix = Math.round(tx), iy = Math.round(ty);
    if (ix < 0 || iy < 0 || ix >= n || iy >= n) return -1;
    return cover[iy * n + ix];
  }
  function co(x, y) {
    const k = klasaW(x, y);
    if (k < 0) return { klasa: -1, nazwa: 'poza mapą', woda: false, las: 0, wysokosc: 0, stok: 0, naMapie: false };
    const [tx, ty] = naTeksel(x, y);
    let wys = 0, stok = 0;
    if (height) {
      wys = probkaH(height, n, tx, ty) - h0;
      const gx = (probkaH(height, n, tx + 1, ty) - probkaH(height, n, tx - 1, ty)) / (2 * cellM);
      const gy = (probkaH(height, n, tx, ty + 1) - probkaH(height, n, tx, ty - 1)) / (2 * cellM);
      stok = Math.sqrt(gx * gx + gy * gy);
    }
    return { klasa: k, nazwa: NAZWY_POKRYCIA[k], woda: k === POKRYCIE.WODA, las: udzialLasu(x, y), wysokosc: +wys.toFixed(2), stok: +stok.toFixed(4), naMapie: true };
  }
  function udzialLasu(x, y) {
    const [tx, ty] = naTeksel(x, y);
    const ix = Math.floor(tx), iy = Math.floor(ty), fx = tx - ix, fy = ty - iy;
    let s = 0;
    for (let k = 0; k < 4; k++) {
      const xx = Math.min(n - 1, Math.max(0, ix + (k & 1))), yy = Math.min(n - 1, Math.max(0, iy + (k >> 1)));
      const w = ((k & 1) ? fx : 1 - fx) * ((k >> 1) ? fy : 1 - fy);
      // Po locie mamy ciągłe zwarcie lasu z planety, bez zaokrąglania do klas.
      const i = yy * n + xx;
      s += w * (raster ? raster[4 * i + 1] / 255 : (MIEJSCE.las[cover[i]] ?? 0));
    }
    return s;
  }
  const P = MIEJSCE.polana;
  const zs = (ziarno >>> 0) % 100003;
  function pokrycie(x, y, out) {
    const k = klasaW(x, y);
    const dc = Math.hypot(x - cytadela.x, y - cytadela.y);
    const rC = gladko(P.od, P.od + P.skraj, dc);
    out.las = k < 0 ? 0 : udzialLasu(x, y) * rC;
    out.laka = 0;
    out.typ = Math.max(0, Math.min(1, typLasu + 0.35 * (szum2(zs + 7, x / 3400, y / 3400) - 0.5)));
    out.wiek = (0.35 + 0.65 * gladko(0.25, 0.75, szum2(zs + 11, x / 700, y / 700))) * (0.75 + 0.25 * gladko(0, 0.7, out.las));
    return out;
  }
  return { x0, yG, L, cellM, n, co, pokrycie, udzialLasu };
}

function probkaH(h, n, tx, ty) {
  const x = Math.min(n - 1.001, Math.max(0, tx)), y = Math.min(n - 1.001, Math.max(0, ty));
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, i = iy * n + ix;
  return (h[i] * (1 - fx) + h[i + 1] * fx) * (1 - fy) + (h[i + n] * (1 - fx) + h[i + n + 1] * fx) * fy;
}
const gladko = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function h01(s, a, b) {
  let h = Math.imul((s | 0) ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h ^ (a | 0), 0xc2b2ae35);
  h ^= h >>> 16; h = Math.imul(h ^ (b | 0), 0x27d4eb2f);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
function szum2(s, x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = h01(s, i, j), b = h01(s, i + 1, j), c = h01(s, i, j + 1), d = h01(s, i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Drzewostan lasu strony z roślinności mapy (0 bór … 1 liściasty): tajga — bór, las równikowy — liściasty. */
export const typLasuRoslinnosci = (veg) => ({ tajga: 0.25, tropik: 0.85, czerwona: 0.55, purpura: 0.55, zlota: 0.6 }[veg] ?? 0.45);

/** Barwa liniowa → sRGB CSS po tonach gry w przybliżeniu (ACES Narkowicza) — barwa mgiełki przejścia scen. */
export function cssPoTonach(rgb, mnoznik = 1) {
  const aces = (x) => { const v = x * mnoznik; return Math.max(0, Math.min(1, (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14))); };
  const s = (c) => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055));
  return `rgb(${s(aces(rgb[0]))}, ${s(aces(rgb[1]))}, ${s(aces(rgb[2]))})`;
}

/**
 * BARWY NIEBA trybu 3D strony z planety (liniowo): zenit z barwy poświaty atmosfery (`halo`), horyzont z mgiełki
 * (`haze`) i średniej barwy lądu miejsca, pod horyzontem — ląd. Wartości domyślne — planeta terrańska bez danych.
 */
export function koloryNiebaPlanety(haze, halo, srednia) {
  const hz = haze || [0.66, 0.78, 0.98], ha = halo || [0.3, 0.6, 1.0];
  const s = srednia || [0.05, 0.07, 0.04];
  const zenit = [ha[0] * 0.27, ha[1] * 0.25, ha[2] * 0.3];
  const horyzont = [0, 1, 2].map((i) => hz[i] * [0.34, 0.4, 0.46][i] + Math.min(0.5, s[i] * 4.2) * 0.06);
  const spod = [0, 1, 2].map((i) => Math.min(0.5, s[i] * 3.6) * 0.6 + horyzont[i] * 0.4);
  return { zenit, horyzont, spod };
}
/** Barwy nieba w porze (`noc` — ciemny odcień barw dnia) i barwa mgiełki przejścia scen. */
export function barwyNieba(C, noc) {
  if (!noc) return { zenit: C.zenit.slice(), horyzont: C.horyzont.slice(), spod: C.spod.slice(), mgielka: C.horyzont.slice() };
  const k = 0.035;
  return {
    zenit: [C.zenit[0] * k * 0.4, C.zenit[1] * k * 0.4, C.zenit[2] * k * 0.45],
    horyzont: [C.horyzont[0] * k, C.horyzont[1] * k, C.horyzont[2] * k * 1.15],
    spod: [C.spod[0] * k * 0.8, C.spod[1] * k * 0.8, C.spod[2] * k * 0.9],
    mgielka: [C.horyzont[0] * 0.05, C.horyzont[1] * 0.05, C.horyzont[2] * 0.06]
  };
}
