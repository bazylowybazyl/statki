// Generator statków 3D — fizyka okrętu: SIATKA KOMÓREK z rzutu brył (moduł czysty: bez three, bez DOM, bez silnika).
//
// Fizyka okrętu 3D jest płaska jak w grze (silnik belek, `src/game/hullBodies.js`): kadłub to jedna warstwa węzłów na
// regularnej siatce komórek, zbudowana tą samą drogą co kadłub ze sprite'a (`HullBodies.createHull` → `structureFor` →
// `buildSpriteBeamStructure`), tylko obrazem jest MASKA RZUTU BRYŁ okrętu (`gen/forma/masy.js`), 1 px = 1 j.
// (wariant „Am” próby fizyki, `.tmp/statki-3d/fizyka/`). Obraz 3D (szkielet, systemy, płyty) jest przypięty do komórek
// tej siatki: komórka zabiera wszystko, co leży nad nią (kolumna).
//
// UKŁADY (wszystkie w j.):
//  - OKRĘT: +X dziób, +Y lewa burta, +Z góra; (0, 0) = środek rzutu (BRIEF § 4).
//  - MASKA: obraz `szer × wys` px; piksel (px, py) = punkt okrętu (x0 + px + ½, yGora − py − ½) — wiersz 0 to lewa burta
//    (+Y), jak sprite gry (wiersz 0 = góra = +Y, `beamSprite2D.js`).
//  - KOMÓRKA (ix, iy): ix wzdłuż +X, iy wzdłuż +Y (iy = 0 — prawa burta, jak `sampleSpriteLattice`: wiersz obrazu
//    `(ny − 1 − iy) · pitch`). Komórka obejmuje x ∈ [X0 + ix·cs, X0 + (ix+1)·cs), y ∈ [Y0 + iy·cs, Y0 + (iy+1)·cs),
//    gdzie X0 = x0, Y0 = yGora − ny·cs (siatka sięga poniżej obrazu, gdy wys nie dzieli się przez komórkę).
//    Numer komórki k = ix + iy·nx = indeks siatki silnika dla iz = 0 (`D._latticeIndex(body).cells[k]`).
//  - WĘZEŁ silnika komórki (ix, iy) ma w spoczynku pozycję lokalną ciała latticeMin + ((ix+½)·cs, (iy+½)·cs) — także we
//    wrakach (przebudowa ciała przesuwa latticeMin razem z węzłami), więc punkt okrętu p leży w układzie ciała w
//    latticeMin + (p − (X0, Y0)). Oś Y ciała = oś Y okrętu (silnik: Y = −y gry).
//  - ŚWIAT dema = świat silnika: X = x gry, Y = −y gry (BRIEF § 4: płaszczyzna XY, Z w górę).

/**
 * Okno maski pancernika TN w skali 1 (1 px = 1 j.): 645 × 420 px od (−320, 210) — 43 × 28 komórek po 15 j. Okno jest
 * szersze od rzutu brył i beczek silników (x −310…310, y ±190) o OBRYS ZDERZEŃ (`OBRYS_ZDERZEN`: okap płyt), a boki są
 * wielokrotnością komórki — siatka ma dokładnie 15 j. (cs = szer / nx).
 */
export const MASKA_PANCERNIKA = Object.freeze({ x0: -320, yGora: 210, szer: 645, wys: 420 });
/** Bok komórki w pikselach maski — siatka kadłubów gry (`HULL_BODY_CONFIG.cellPx`). */
export const KOMORKA_PX = 15;
/**
 * OBRYS ZDERZEŃ (j. okrętu w skali 1): maska fizyki to rzut brył i beczek silników DOMKNIĘTY (szczeliny i wnęki węższe
 * niż 2 · domkniecie = 24 j. — przerwa między beczkami silników, schodki ćwiartek — są kadłubem; otwarte wcięcie dziobu
 * między zębami, 28,5 j., zostaje otwarte jak w modelu) i POSZERZONY o okap (płyty pancerza i pas burty wystają poza
 * bryły: model z Blendera sięga ~8–10 j. poza rzut brył). Rowy między płytami są bryłami (`rola: 'row'`) i należą do
 * maski od zawsze; bez okapu obraz kadłuba wystawał ~8 j. poza siatkę (dwa okręty burta w burtę przenikały się
 * obrazem o ~16 j., zanim zetknęły się węzły), a beczki silników (35–40 j. za rufą) nie miały komórek wcale.
 */
export const OBRYS_ZDERZEN = Object.freeze({ domkniecie: 12, okap: 8 });

/**
 * Okno maski okrętu w skali `skala` (każdy okręt ma własną; komórka zawsze 15 j. — mały okręt ma mniej komórek, jak w
 * grze). Boki — wielokrotności komórki, środek okna jak w skali 1 (× skala). Skala 1 → `MASKA_PANCERNIKA`.
 */
export function oknoMaski(skala = 1, komorkaPx = KOMORKA_PX) {
  if (!(skala > 0) || skala === 1) return MASKA_PANCERNIKA;
  const m = MASKA_PANCERNIKA;
  const cx = (m.x0 + m.szer / 2) * skala, cy = (m.yGora - m.wys / 2) * skala;
  const nx = Math.max(4, Math.ceil(m.szer * skala / komorkaPx - 1e-9)), ny = Math.max(2, Math.ceil(m.wys * skala / komorkaPx - 1e-9));
  const szer = nx * komorkaPx, wys = ny * komorkaPx;
  return Object.freeze({ x0: Math.round(cx - szer / 2), yGora: Math.round(cy + wys / 2), szer, wys });
}

/**
 * Kwadrat odległości euklidesowej (w px) każdego piksela od najbliższego piksela z `wl[i] = 1` (Felzenszwalb —
 * Huttenlocher, dwa przebiegi 1D). Piksele zbioru mają 0.
 */
export function odlegloscKw(wl, W, H) {
  const INF = 1e20;
  const d = new Float64Array(W * H);
  for (let i = 0; i < W * H; i++) d[i] = wl[i] ? 0 : INF;
  const n = Math.max(W, H);
  const f = new Float64Array(n), g = new Float64Array(n), z = new Float64Array(n + 1), v = new Int32Array(n);
  const przebieg = (len) => {
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; g[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
  };
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) f[y] = d[y * W + x];
    przebieg(H);
    for (let y = 0; y < H; y++) d[y * W + x] = g[y];
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) f[x] = d[y * W + x];
    przebieg(W);
    for (let x = 0; x < W; x++) d[y * W + x] = g[x];
  }
  return d;
}

/**
 * Obrys zderzeń z maski rzutu (RGBA, alfa 255 = wnętrze): domknięcie promieniem `domkniecie` px i poszerzenie o `okap`
 * px (kula euklidesowa). Zwraca NOWĄ maskę tego samego rozmiaru. Okno musi mieć zapas ≥ okap + domkniecie wokół rzutu.
 */
export function obrysZderzen(maska, domkniecie, okap) {
  const W = maska.width, H = maska.height, N = W * H;
  const wl = new Uint8Array(N);
  for (let i = 0; i < N; i++) wl[i] = maska.data[i * 4 + 3] ? 1 : 0;
  // domknięcie: dylatacja r, potem erozja r (erozja = piksele dalej niż r od dopełnienia dylatacji); okno sięga dalej
  // niż r od rzutu, więc brzeg okna nie ucina dylatacji
  let d = odlegloscKw(wl, W, H);
  const r2 = domkniecie * domkniecie, o2 = okap * okap;
  const dyl = new Uint8Array(N);
  for (let i = 0; i < N; i++) dyl[i] = d[i] <= r2 ? 0 : 1;      // dopełnienie dylatacji
  d = odlegloscKw(dyl, W, H);
  const dom = new Uint8Array(N);
  for (let i = 0; i < N; i++) dom[i] = d[i] > r2 ? 1 : 0;
  d = odlegloscKw(dom, W, H);
  const data = new Uint8ClampedArray(N * 4);
  for (let i = 0; i < N; i++) {
    if (!(d[i] <= o2)) continue;
    data[i * 4] = 140; data[i * 4 + 1] = 150; data[i * 4 + 2] = 160; data[i * 4 + 3] = 255;
  }
  return { width: W, height: H, data };
}

/**
 * Maska rzutu: obraz RGBA (alfa 255 = wnętrze rzutu którejś bryły), wejście `HullBodies.createHull`.
 * @param {(x: number, y: number) => boolean} wRzucie  test punktu okrętu
 * @param {{ x0: number, yGora: number, szer: number, wys: number }} [maska]
 * @returns {{ width: number, height: number, data: Uint8ClampedArray }}
 */
export function maskaRzutu(wRzucie, maska = MASKA_PANCERNIKA, skala = 1) {
  const W = maska.szer, H = maska.wys, data = new Uint8ClampedArray(W * H * 4);
  const k = skala > 0 ? 1 / skala : 1;
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    if (!wRzucie((maska.x0 + px + 0.5) * k, (maska.yGora - py - 0.5) * k)) continue;
    const o = (py * W + px) * 4;
    data[o] = 140; data[o + 1] = 150; data[o + 2] = 160; data[o + 3] = 255;
  }
  return { width: W, height: H, data };
}

/**
 * Układ siatki z wymiarów maski — te same wzory co `HullBodies.structureFor` (komórek wzdłuż = max(4, round(W / cellPx)))
 * i `sampleSpriteLattice` (pitch = W / nx, ny = ceil(H / pitch), cs = W · skala / nx; skala encji 1).
 * @returns {Siatka}
 */
export function ukladSiatki(maska = MASKA_PANCERNIKA, komorkaPx = KOMORKA_PX) {
  const W = maska.szer, H = maska.wys;
  const nx = Math.max(4, Math.round(W / komorkaPx));
  const pitch = W / nx;
  const ny = Math.max(1, Math.ceil(H / pitch - 1e-9));
  const cs = W / nx;
  const X0 = maska.x0, Y0 = maska.yGora - ny * cs;
  return {
    nx, ny, cs, X0, Y0,
    /** Kotwica encji gry = środek obrazu maski (układ okrętu). */
    kotwicaX: maska.x0 + W * 0.5, kotwicaY: maska.yGora - H * 0.5,
    maska,
  };
}

/** @typedef {{ nx: number, ny: number, cs: number, X0: number, Y0: number, kotwicaX: number, kotwicaY: number, maska: object }} Siatka */

/** Kolumna komórki pod punktem okrętu (może wyjść poza siatkę: < 0 albo ≥ nx). */
export const ixZ = (s, x) => Math.floor((x - s.X0) / s.cs);
/** Wiersz komórki pod punktem okrętu (może wyjść poza siatkę). */
export const iyZ = (s, y) => Math.floor((y - s.Y0) / s.cs);
/** Numer komórki pod punktem okrętu albo −1 poza siatką. */
export function komorkaPod(s, x, y) {
  const ix = ixZ(s, x), iy = iyZ(s, y);
  return ix >= 0 && iy >= 0 && ix < s.nx && iy < s.ny ? ix + iy * s.nx : -1;
}
/** Środek komórki k w układzie okrętu → out [x, y]. */
export function srodekKomorki(s, k, out = [0, 0]) {
  const ix = k % s.nx, iy = (k - ix) / s.nx;
  out[0] = s.X0 + (ix + 0.5) * s.cs;
  out[1] = s.Y0 + (iy + 0.5) * s.cs;
  return out;
}
/** Odległość punktu okrętu od kwadratu komórki k (0 wewnątrz). */
export function odlegloscOdKomorki(s, k, x, y) {
  const ix = k % s.nx, iy = (k - ix) / s.nx;
  const ax = s.X0 + ix * s.cs, ay = s.Y0 + iy * s.cs;
  const dx = x < ax ? ax - x : x > ax + s.cs ? x - ax - s.cs : 0;
  const dy = y < ay ? ay - y : y > ay + s.cs ? y - ay - s.cs : 0;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Indeks „najbliższa komórka szablonu” dla punktów poza szablonem (okapy, beczki silników, lufy, maszty): siatka
 * powiększona o `zapas` komórek z każdej strony, w każdej komórce numer komórki szablonu najbliższej jej środkowi
 * (pierwsza w kolejności numerów przy remisie — wynik deterministyczny). Punkt dalej niż zapas — komórka brzegu.
 * @param {Siatka} s
 * @param {Uint8Array} szablon  1 = komórka ma węzeł w nietkniętym kadłubie (nx · ny)
 */
export function indeksNajblizszych(s, szablon, zapas = 12) {
  const ex = s.nx + 2 * zapas, ey = s.ny + 2 * zapas;
  const lista = [];
  for (let k = 0; k < szablon.length; k++) if (szablon[k]) lista.push(k);
  const naj = new Int32Array(ex * ey).fill(-1);
  for (let jy = 0; jy < ey; jy++) for (let jx = 0; jx < ex; jx++) {
    const ix = jx - zapas, iy = jy - zapas;
    if (ix >= 0 && iy >= 0 && ix < s.nx && iy < s.ny && szablon[ix + iy * s.nx]) { naj[jx + jy * ex] = ix + iy * s.nx; continue; }
    let best = -1, bd = Infinity;
    for (const k of lista) {
      const kx = k % s.nx, ky = (k - kx) / s.nx;
      const d = (kx - ix) * (kx - ix) + (ky - iy) * (ky - iy);
      if (d < bd) { bd = d; best = k; }
    }
    naj[jx + jy * ex] = best;
  }
  return { zapas, ex, ey, naj, szablon };
}

/**
 * Komórka-kotwica punktu okrętu: komórka szablonu pod punktem, a gdy pod nim nie ma szablonu — najbliższa komórka
 * szablonu (`indeksNajblizszych`). Zwraca numer komórki (−1 tylko przy pustym szablonie).
 */
export function kotwicaPunktu(s, ind, x, y) {
  let ix = ixZ(s, x), iy = iyZ(s, y);
  if (ix >= 0 && iy >= 0 && ix < s.nx && iy < s.ny && ind.szablon[ix + iy * s.nx]) return ix + iy * s.nx;
  let jx = ix + ind.zapas, jy = iy + ind.zapas;
  if (jx < 0) jx = 0; else if (jx >= ind.ex) jx = ind.ex - 1;
  if (jy < 0) jy = 0; else if (jy >= ind.ey) jy = ind.ey - 1;
  return ind.naj[jx + jy * ind.ex];
}
