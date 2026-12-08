// Lot Bellatorem nad miastem — GEOMETRIA BUDYNKÓW WOKSELI PO STRONIE CPU (etap 2). Czysty moduł: bez three i DOM
// (testy: `tests/miastoZniszczenia.test.mjs`).
//
// Szablon budynku (`src/3d/woksele/szablon.js`) ma kolumny wokseli (pryzmat: `wys` warstw w kolumnie nx × ny,
// komórka dx, róg siatki (gx0, gy0) w układzie modelu). Z nich:
//  - PROMIEŃ KURSORA na budynek, który śpi (instancja GLB): marsz po kolumnach (DDA 2D) w układzie modelu —
//    pierwsza kolumna, której wysokość przecina promień (ściana albo dach),
//  - BITY ŚCIAN NAJBARDZIEJ ZEWNĘTRZNYCH (skóra wokseli, rzut pudełkowy z pięciu widoków): ściana węzła widać w swoim
//    widoku, gdy dalej w jej kierunku na tej warstwie nie ma zajętej komórki (dziedziniec, wnęka — barwa z okolicy),
//  - KOLIZJA PUDEŁ (taran): prostokąt kadłuba z zapasem i rzut budynku (twierdzenie o osi rozdzielającej), wysokości,
//  - POLE IJK budynku w puli solvera: rozłączne pola 64 × 64 komórek w czterech grupach (lista kontaktów rozpoznaje
//    parę związaną po różnicy ijk — sąsiedni budynek nie może leżeć w ijk tuż obok),
//  - WYPIERANIE z pełnej puli (taran z dopalaczem budzi kilkadziesiąt budynków na sekundę): kadr na gruncie, klasa
//    wyparcia obudzonego budynku i wybór — najpierw to, czego zmiana nie widać.
//  - BUDYNEK GIĘTY (element pierzei giętej `lz-pz-…`, zabudowa łukami; b.luk = true, b.kappa, b.yF — `giecieBudynkow.js`):
//    układ modelu (kolumny, części szablonu) to PROSTY model, świat — model wygięty po łuku, obrócony i przesunięty (jak
//    instancja w partii giętej). Przejście świat → model przez odgięcie (`doModelu`), model → świat przez gięcie
//    (`zModelu`), promień kursora marszem po promieniu w świecie (w układzie modelu promień jest krzywą), pudła rzutu
//    z wygiętego obrysu (`pudloRzutu`). Szablon wokseli wygięty liczy wątek budowy (`szablon.js`, opcja `giecie`).
import { wygnijPunkt, odegnijZeSwiata, wygnijDoSwiata } from '../../src/game/cityPlan/giecieBudynkow.js';

/** Bity ścian: 0 +x, 1 −x, 2 +y, 3 −y, 4 +z (wierzch kolumny). */
export function bityZewnetrzne(sz) {
  const { nx, ny, wys } = sz;
  const w = sz.w, n = w.n, ijk = w.ijk;
  const zaX = new Uint16Array(nx * ny), przedX = new Uint16Array(nx * ny), zaY = new Uint16Array(nx * ny), przedY = new Uint16Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    let m = 0;
    for (let i = nx - 1; i >= 0; i--) { zaX[j * nx + i] = m; m = Math.max(m, wys[j * nx + i]); }
    m = 0;
    for (let i = 0; i < nx; i++) { przedX[j * nx + i] = m; m = Math.max(m, wys[j * nx + i]); }
  }
  for (let i = 0; i < nx; i++) {
    let m = 0;
    for (let j = ny - 1; j >= 0; j--) { zaY[j * nx + i] = m; m = Math.max(m, wys[j * nx + i]); }
    m = 0;
    for (let j = 0; j < ny; j++) { przedY[j * nx + i] = m; m = Math.max(m, wys[j * nx + i]); }
  }
  const bity = new Uint8Array(n);
  for (let q = 0; q < n; q++) {
    const i = ijk[3 * q], j = ijk[3 * q + 1], k = ijk[3 * q + 2];
    const c = j * nx + i;
    bity[q] = (zaX[c] <= k ? 1 : 0) | (przedX[c] <= k ? 2 : 0) | (zaY[c] <= k ? 4 : 0) | (przedY[c] <= k ? 8 : 0) | (k === wys[c] - 1 ? 16 : 0);
  }
  return bity;
}

/** Punkt świata → układ modelu budynku b ({ x, y, obrot }; gięty: luk, kappa, yF — odgięcie); wynik do `out` [x, y]. */
export function doModelu(b, x, y, out) {
  if (b.luk) return odegnijZeSwiata(x, y, b, out);
  const c = Math.cos(b.obrot), s = Math.sin(b.obrot);
  const ox = x - b.x, oy = y - b.y;
  out[0] = c * ox + s * oy;
  out[1] = -s * ox + c * oy;
  return out;
}

/** Punkt układu modelu (mx, my) budynku b → świat (gięty: wygięcie po łuku); wynik do `out` [x, y]. */
export function zModelu(b, mx, my, out) {
  if (b.luk) return wygnijDoSwiata(mx, my, b, out);
  const c = Math.cos(b.obrot), s = Math.sin(b.obrot);
  out[0] = b.x + c * mx - s * my;
  out[1] = b.y + s * mx + c * my;
  return out;
}

const _l = [0, 0];
const _w = [0, 0];

/**
 * Pudło rzutu prostokąta [x0, x1] × [y0, y1] układu modelu budynku b w świecie: osie jak obrót budynku (cos, sin
 * b.obrot), wynik { cx, cy, hx, hy } — środek w świecie i pół boków. Budynek gięty: najmniejszy prostokąt w osiach
 * budynku z wygiętym obrysem (próbki brzegu co 1/8 boku + strzałka łuku między próbkami).
 */
export function pudloRzutu(b, x0, y0, x1, y1, out = { cx: 0, cy: 0, hx: 0, hy: 0 }) {
  const c = Math.cos(b.obrot), s = Math.sin(b.obrot);
  let mx = (x0 + x1) / 2, my = (y0 + y1) / 2, hx = (x1 - x0) / 2, hy = (y1 - y0) / 2;
  if (b.luk) {
    let ax = Infinity, ay = Infinity, bx = -Infinity, by = -Infinity;
    const N = 8;
    for (let k = 0; k <= N; k++) {
      const x = x0 + ((x1 - x0) * k) / N;
      for (const y of [y0, y1]) {
        wygnijPunkt(x, y, b.kappa, b.yF, _w);
        if (_w[0] < ax) ax = _w[0]; if (_w[0] > bx) bx = _w[0];
        if (_w[1] < ay) ay = _w[1]; if (_w[1] > by) by = _w[1];
      }
    }
    const strz = (Math.abs(b.kappa) * ((x1 - x0) / N) ** 2) / 8;
    mx = (ax + bx) / 2; my = (ay + by) / 2; hx = (bx - ax) / 2 + strz; hy = (by - ay) / 2 + strz;
  }
  out.cx = b.x + c * mx - s * my;
  out.cy = b.y + s * mx + c * my;
  out.hx = hx; out.hy = hy;
  return out;
}
const _pud = { cx: 0, cy: 0, hx: 0, hy: 0 };

/**
 * Promień (O, D) na budynek GIĘTY: w układzie modelu promień jest krzywą, więc marsz w świecie co ¼ dx w walcu (b.x, b.y,
 * b.r) i warstwie z ∈ [0, nz · dx] — próbka pod dachem swojej kolumny (odgięta do układu modelu) kończy marsz, miejsce
 * doprecyzowane połowieniem (12 kroków).
 */
function promienGiety(sz, b, O, D, tMax) {
  const dx = sz.dx, zTop = sz.nz * dx;
  const ox = O[0] - b.x, oy = O[1] - b.y;
  const a = D[0] * D[0] + D[1] * D[1], bq = ox * D[0] + oy * D[1], cq = ox * ox + oy * oy - b.r * b.r;
  let tA = 0, tB = tMax;
  if (a < 1e-12) { if (cq > 0) return Infinity; } else {
    const disc = bq * bq - a * cq;
    if (disc < 0) return Infinity;
    const sq = Math.sqrt(disc);
    tA = Math.max(tA, (-bq - sq) / a); tB = Math.min(tB, (-bq + sq) / a);
  }
  if (Math.abs(D[2]) < 1e-12) { if (O[2] < 0 || O[2] > zTop) return Infinity; } else {
    let t0 = -O[2] / D[2], t1 = (zTop - O[2]) / D[2];
    if (t0 > t1) { const q = t0; t0 = t1; t1 = q; }
    tA = Math.max(tA, t0); tB = Math.min(tB, t1);
  }
  if (!(tA <= tB)) return Infinity;
  const pod = (t) => {
    doModelu(b, O[0] + D[0] * t, O[1] + D[1] * t, _l);
    const i = Math.floor((_l[0] - sz.gx0) / dx), j = Math.floor((_l[1] - sz.gy0) / dx);
    if (i < 0 || j < 0 || i >= sz.nx || j >= sz.ny) return false;
    return O[2] + D[2] * t < sz.wys[j * sz.nx + i] * dx;
  };
  if (pod(tA)) return tA;
  const h = (0.25 * dx) / (Math.sqrt(a + D[2] * D[2]) || 1);
  let t0 = tA;
  for (let k = 0; k < 100000; k++) {
    const t1 = Math.min(t0 + h, tB);
    if (pod(t1)) {
      let lo = t0, hi = t1;
      for (let q = 0; q < 12; q++) { const m = (lo + hi) / 2; if (pod(m)) hi = m; else lo = m; }
      return hi;
    }
    if (t1 >= tB) break;
    t0 = t1;
  }
  return Infinity;
}

/**
 * Promień (O, D) [świat; D jednostkowy albo nie] na kolumny szablonu `sz` budynku `b` ({ x, y, obrot }; gięty — r, luk,
 * kappa, yF): najmniejsze t ∈ [0, tMax] trafienia (ściana albo dach kolumny), albo Infinity.
 */
export function promienBudynku(sz, b, O, D, tMax = Infinity) {
  if (b.luk) return promienGiety(sz, b, O, D, tMax);
  const dx = sz.dx;
  doModelu(b, O[0], O[1], _l);
  const lx = _l[0], ly = _l[1], lz = O[2];
  const c = Math.cos(b.obrot), s = Math.sin(b.obrot);
  const ex = c * D[0] + s * D[1], ey = -s * D[0] + c * D[1], ez = D[2];
  const x0 = sz.gx0, y0 = sz.gy0, x1 = x0 + sz.nx * dx, y1 = y0 + sz.ny * dx, z1 = sz.nz * dx;
  let tA = 0, tB = tMax;
  const slab = (o, d, a, b2) => {
    if (Math.abs(d) < 1e-12) return o >= a && o <= b2;
    let t0 = (a - o) / d, t1 = (b2 - o) / d;
    if (t0 > t1) { const q = t0; t0 = t1; t1 = q; }
    if (t0 > tA) tA = t0;
    if (t1 < tB) tB = t1;
    return tA <= tB;
  };
  if (!slab(lx, ex, x0, x1) || !slab(ly, ey, y0, y1) || !slab(lz, ez, 0, z1)) return Infinity;
  // DDA po kolumnach w rzucie
  const px = lx + ex * tA, py = ly + ey * tA;
  let i = Math.min(sz.nx - 1, Math.max(0, Math.floor((px - x0) / dx)));
  let j = Math.min(sz.ny - 1, Math.max(0, Math.floor((py - y0) / dx)));
  const si = ex > 0 ? 1 : -1, sj = ey > 0 ? 1 : -1;
  const tdx = Math.abs(ex) > 1e-12 ? dx / Math.abs(ex) : Infinity;
  const tdy = Math.abs(ey) > 1e-12 ? dx / Math.abs(ey) : Infinity;
  let tnx = Math.abs(ex) > 1e-12 ? (x0 + (ex > 0 ? i + 1 : i) * dx - lx) / ex : Infinity;
  let tny = Math.abs(ey) > 1e-12 ? (y0 + (ey > 0 ? j + 1 : j) * dx - ly) / ey : Infinity;
  let t0 = tA;
  for (let krok = 0; krok < 4 * (sz.nx + sz.ny) + 8; krok++) {
    const t1 = Math.min(tnx, tny, tB);
    const H = sz.wys[j * sz.nx + i] * dx;
    if (H > 0) {
      const za = lz + ez * t0, zb = lz + ez * t1;
      if (za < H) return t0;
      if (zb < H) return Math.abs(ez) > 1e-12 ? (H - lz) / ez : t0;
    }
    if (t1 >= tB) break;
    if (tnx < tny) { i += si; tnx += tdx; if (i < 0 || i >= sz.nx) break; }
    else { j += sj; tny += tdy; if (j < 0 || j >= sz.ny) break; }
    t0 = t1;
  }
  return Infinity;
}

/** Wysokość kolumny szablonu pod punktem świata (x, y) budynku b [j.], 0 poza rzutem. */
export function wysokoscPod(sz, b, x, y) {
  doModelu(b, x, y, _l);
  const i = Math.floor((_l[0] - sz.gx0) / sz.dx), j = Math.floor((_l[1] - sz.gy0) / sz.dx);
  if (i < 0 || j < 0 || i >= sz.nx || j >= sz.ny) return 0;
  return sz.wys[j * sz.nx + i] * sz.dx;
}

/**
 * Kolizja prostokąta kadłuba (środek cx, cy, kurs, pół długości hx, pół szerokości hy, zakres z [z0, z1]) z budynkiem
 * (prostokąt rzutu szablonu w układzie modelu, obrót b.obrot, wysokość nz · dx), zapas `m` [j.] na każdą stronę.
 */
export function kolizjaKadluba(k, sz, b, m = 0) {
  if (k.z0 > sz.nz * sz.dx + m || k.z1 < -m) return false;
  // środek rzutu budynku w świecie (gięty: pudło wygiętego rzutu w osiach budynku)
  const cb = Math.cos(b.obrot), sb = Math.sin(b.obrot);
  pudloRzutu(b, sz.gx0, sz.gy0, sz.gx0 + sz.nx * sz.dx, sz.gy0 + sz.ny * sz.dx, _pud);
  const bx = _pud.cx, by = _pud.cy;
  const bh = [_pud.hx + m, _pud.hy + m];
  const kh = [k.hx + m, k.hy + m];
  const ck = Math.cos(k.kurs), sk = Math.sin(k.kurs);
  const osie = [[ck, sk], [-sk, ck], [cb, sb], [-sb, cb]];
  const dx = bx - k.cx, dy = by - k.cy;
  for (const [ax, ay] of osie) {
    const rk = kh[0] * Math.abs(ax * ck + ay * sk) + kh[1] * Math.abs(-ax * sk + ay * ck);
    const rb = bh[0] * Math.abs(ax * cb + ay * sb) + bh[1] * Math.abs(-ax * sb + ay * cb);
    if (Math.abs(dx * ax + dy * ay) > rk + rb) return false;
  }
  return true;
}

/** Pole ijk budynku w puli o numerze `slot` (0…1023): przesunięcia oi, oj (krok 64) i grupa og (dwa bity). */
export function poleIjk(slot) {
  const s = slot % 1024;
  return { oi: (s % 15) * 64, oj: (Math.floor(s / 15) % 15) * 64, og: Math.floor(s / 225) % 4 };
}

/**
 * Budynek w kadrze (kamera ortograficzna pochylona, rzut na grunt): kadr { cx, cy, fx, fy, pw, ph, tg } — środek
 * widocznego gruntu, kierunek „w górę ekranu” na gruncie (jednostkowy), pół szerokości i pół wysokości widocznego gruntu,
 * tangens pochylenia (wierzch na wysokości h leży na gruncie h · tg dalej w górę ekranu). b { x, y, r, h }; `zasieg` —
 * dodatkowy promień rzutu (przewrócona wieża sięga wysokości od podstawy). Kadr null — wszystko w kadrze.
 */
export function budynekWKadrze(kadr, b, zasieg = 0) {
  if (!kadr) return true;
  const ex = b.x - kadr.cx, ey = b.y - kadr.cy;
  const u = ex * kadr.fx + ey * kadr.fy;               // w górę ekranu
  const r = ex * kadr.fy - ey * kadr.fx;               // w prawo
  const R = b.r + zasieg;
  return Math.abs(r) <= kadr.pw + R && u <= kadr.ph + R && u >= -kadr.ph - R - b.h * kadr.tg;
}

/**
 * Klasa wyparcia obudzonego budynku, gdy w puli brakuje miejsca (mniejsza ustępuje pierwsza):
 *  0 — nietknięty: wraca do snu jako instancja GLB (pobudka i powrót bez zmiany obrazu),
 *  1 — ranny poza kadrem: gaśnie (gruz znika, nikt tego nie widzi),
 *  2 — ranny w kadrze, spokojny (bez zdarzeń od `W.cisza` kroków solvera), 3 — ranny w kadrze, świeży;
 * −1 — nie wolno: młodszy niż `W.minWiek` kroków solvera albo w pudle kadłuba w ostatnich `W.laskaTaranu` krokach lotu.
 * b { t0, tZdarz, ranny, przewrocony, taranKrok, x, y, r, h }; f — krok solvera, krokLotu — krok lotu.
 */
export function klasaWyparcia(b, f, krokLotu, kadr, W) {
  if (f - b.t0 < W.minWiek || krokLotu - b.taranKrok < W.laskaTaranu) return -1;
  if (!b.ranny) return 0;
  if (!budynekWKadrze(kadr, b, (b.przewrocony ? b.h : 0) + W.zapasKadru)) return 1;
  return f - b.tZdarz >= W.cisza ? 2 : 3;
}

/**
 * Budynek do wyparcia z `zyjace`: najniższa klasa ≤ `maxKlasa`, w niej najdalej od okrętu `statek` [x, y].
 * `pozaKadrem` — tylko budynki poza kadrem (zapas puli bez zmian obrazu w kadrze). Wynik w `out`: { k (indeks, −1 —
 * brak), klasa }.
 */
export function wybierzDoWyparcia(zyjace, f, krokLotu, statek, kadr, W, maxKlasa, pozaKadrem = false, out = { k: -1, klasa: -1 }) {
  out.k = -1; out.klasa = -1;
  let dMax = -1;
  for (let q = 0; q < zyjace.length; q++) {
    const b = zyjace[q];
    const kl = klasaWyparcia(b, f, krokLotu, kadr, W);
    if (kl < 0 || kl > maxKlasa) continue;
    if (pozaKadrem && budynekWKadrze(kadr, b, (b.przewrocony ? b.h : 0) + W.zapasKadru)) continue;
    const ex = b.x - statek[0], ey = b.y - statek[1], d = ex * ex + ey * ey;
    if (out.k < 0 || kl < out.klasa || (kl === out.klasa && d > dMax)) { out.k = q; out.klasa = kl; dMax = d; }
  }
  return out;
}

/**
 * Przydział ciągłych zakresów węzłów w puli (pierwsze pasujące z listy wolnych, sklejanie sąsiednich przy zwolnieniu).
 * `zajmij(n)` → od albo −1, `zwolnij(od, n)`, `szczyt` — koniec najdalszego zajętego zakresu (zakres liczenia kerneli).
 */
export function przydzialPuli(C) {
  const wolne = [{ od: 0, n: C }];
  const zajete = new Map();
  let szczyt = 0, wolneN = C;
  const przelicz = () => { szczyt = 0; for (const [od, n] of zajete) szczyt = Math.max(szczyt, od + n); };
  return {
    zajmij(n) {
      for (let k = 0; k < wolne.length; k++) {
        const f = wolne[k];
        if (f.n < n) continue;
        const od = f.od;
        f.od += n; f.n -= n;
        if (f.n === 0) wolne.splice(k, 1);
        zajete.set(od, n);
        szczyt = Math.max(szczyt, od + n);
        wolneN -= n;
        return od;
      }
      return -1;
    },
    zwolnij(od) {
      const n = zajete.get(od);
      if (!n) return;
      zajete.delete(od);
      wolneN += n;
      wolne.push({ od, n });
      wolne.sort((a, b) => a.od - b.od);
      for (let k = wolne.length - 2; k >= 0; k--) {
        if (wolne[k].od + wolne[k].n === wolne[k + 1].od) { wolne[k].n += wolne[k + 1].n; wolne.splice(k + 1, 1); }
      }
      przelicz();
    },
    get szczyt() { return szczyt; },
    get wolneWezly() { return wolneN; },          // licznik (pytany co krok lotu — zapas puli)
    get zajeteZakresy() { return zajete.size; },
  };
}
