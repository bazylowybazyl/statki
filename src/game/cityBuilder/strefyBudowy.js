// City builder — STREFY Z KOMÓREK: malowane komórki zabudowy (`komorkiBudowy.js`) składają się w strefy. Czysty JS
// (przeglądarka i Node), bez three, DOM i Math.random.
//
// Model (rozstrzygnięcia sesji, etap 1):
//  - STREFA = składowa spójna malowanych komórek jednego typu i jednego POZIOMU (sufit z klasy drogi komórki). Wyjątek:
//    przemysłowa łączy się przez drogi różnych klas i bierze najwyższy poziom, bo duży zakład potrzebuje całego placu.
//    Handel dzieli się jak mieszkania: inaczej sklepy przy ulicy, stykając się z arterią, przechodziły na jej poziom. Komórki stykają się w swojej stronie drogi (kolumna obok, rząd obok) i między stronami (wielokąty
//    styczne albo zachodzące — naroże kwartału, łuk wokół narożnika).
//  - KSZTAŁT = suma komórek (obrys w układzie drogi: kolumny × przedziały głębokości, boki wzdłuż drogi po łuku krawędzi
//    chodnika) − korytarze dróg w zasięgu − cokół cytadeli i wyspy rond. Komórki dwóch RÓŻNYCH stref, które
//    zachodzą na siebie (naroże pod kątem innym niż prosty), dzielą wspólny kawałek prostą „bliżej której drogi”
//    (równe odległości od krawędzi obu dróg) — bez nakładek płyt i budynków.
//  - KLUCZ strefy = skrót wejścia (obrys, cięcia, korytarze, wyspy, front, typ, poziom) — strefa o tym samym kluczu ma
//    ten sam kształt i te same budynki; zmiana daleko nie zmienia klucza (pamięć w `miastoBudowy.js`).
import { pas, suma, roznica, wielokat, elipsa, kolo, naWielokaty } from '../cityPlan/ksztalty.js';
import { POZIOM_KLASY, TYP_KODU } from './katalogBudowy.js';
import { wyspyStanu } from './grafBudowy.js';
import { skrot, indeksKrawedzi } from './indeksBudowy.js';
import { wWielokacie, punktStrony, sasiedziWStronie, odcinekOsi } from './komorkiBudowy.js';

export { skrot, indeksKrawedzi };

/** Parametry stref [m]: front pierzei (≤ tyle za krawędzią komórek przy drodze), najmniejsze pole [m²], styk komórek, nakładka [m²]. */
export const STREFY_LICZ = Object.freeze({ frontZapas: 15, minPole: 50, styk: 0.3, nakladka: 0.05 });

const r2 = (v) => Math.round(v * 100) / 100;
const cm = (v) => Math.round(v * 100);
/** Pierścień bez powtórzonych kolejnych punktów (po zaokrągleniu do cm). */
function bezPowtorzen(P) {
  const out = [];
  for (const q of P) { const o = out[out.length - 1]; if (!o || o[0] !== q[0] || o[1] !== q[1]) out.push(q); }
  while (out.length > 1 && out[0][0] === out[out.length - 1][0] && out[0][1] === out[out.length - 1][1]) out.pop();
  return out;
}

// ------------------------------------------------------------------------------------------------ twarze grafu

/**
 * Cykle półkrawędzi (twarze grafu): półkrawędź 2·e idzie a → b, 2·e + 1 — b → a; ziemia twarzy leży po LEWEJ.
 * Następna półkrawędź w twarzy: w węźle głowy pierwsza wychodząca zgodnie z zegarem od powrotnej (ślepy koniec —
 * zawrót). Zwraca listę cykli [[h, …]] (planarność grafu w testach).
 */
export function cykleGrafu(wezly, krawedzie) {
  const n = wezly.length, m = krawedzie.length;
  const wych = Array.from({ length: n }, () => []);
  for (let e = 0; e < m; e++) {
    const k = krawedzie[e], A = wezly[k.a], B = wezly[k.b];
    wych[k.a].push({ h: 2 * e, kat: Math.atan2(B.y - A.y, B.x - A.x) });
    wych[k.b].push({ h: 2 * e + 1, kat: Math.atan2(A.y - B.y, A.x - B.x) });
  }
  const poz = new Int32Array(2 * m);
  for (let v = 0; v < n; v++) {
    wych[v].sort((p, q) => p.kat - q.kat || p.h - q.h);
    wych[v].forEach((o, i) => { poz[o.h] = i; });
  }
  const glowa = (h) => { const k = krawedzie[h >> 1]; return h & 1 ? k.a : k.b; };
  const nast = (h) => { const l = wych[glowa(h)]; return l[(poz[h ^ 1] - 1 + l.length) % l.length].h; };
  const odw = new Uint8Array(2 * m);
  const cykle = [];
  for (let h0 = 0; h0 < 2 * m; h0++) {
    if (odw[h0]) continue;
    const c = [];
    let h = h0;
    while (!odw[h]) { odw[h] = 1; c.push(h); h = nast(h); }
    cykle.push(c);
  }
  return cykle;
}

/** Pole ze znakiem pierścienia (> 0 — przeciwnie do zegara). */
export function poleZeZnakiem(p) {
  let a = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1];
  return a / 2;
}

// ------------------------------------------------------------------------------------------------ geometria wielokątów

function przytnijPolplaszczyzna(P, a, b, c) {
  const out = [];
  for (let i = 0; i < P.length; i++) {
    const A = P[i], B = P[(i + 1) % P.length];
    const fa = a * A[0] + b * A[1] + c, fb = a * B[0] + b * B[1] + c;
    if (fa <= 0) out.push(A);
    if ((fa <= 0) !== (fb <= 0)) { const t = fa / (fa - fb); out.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); }
  }
  return out;
}
function otoczka(P) {
  const q = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const kr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const dol = [], gora = [];
  for (const p of q) { while (dol.length >= 2 && kr(dol[dol.length - 2], dol[dol.length - 1], p) <= 0) dol.pop(); dol.push(p); }
  for (let i = q.length - 1; i >= 0; i--) { const p = q[i]; while (gora.length >= 2 && kr(gora[gora.length - 2], gora[gora.length - 1], p) <= 0) gora.pop(); gora.push(p); }
  return [...dol.slice(0, -1), ...gora.slice(0, -1)];
}
function przytnijWypuklym(P, Q) {
  let out = P;
  for (let i = 0; i < Q.length && out.length; i++) {
    const A = Q[i], B = Q[(i + 1) % Q.length], ex = B[0] - A[0], ey = B[1] - A[1];
    out = przytnijPolplaszczyzna(out, ey, -ex, -ey * A[0] + ex * A[1]);
  }
  return out;
}
const pole = (P) => Math.abs(poleZeZnakiem(P));
function odlPunktuOdcinka(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
  return Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]);
}
function przecinaja(a, b, c, d) {
  const k = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  const d1 = k(c, d, a), d2 = k(c, d, b), d3 = k(a, b, c), d4 = k(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}
/** Wielokąty stykają się (krawędzie bliżej niż `tol` albo jeden w drugim). */
function stykajaSie(P, Q, tol) {
  for (const [x, y] of P) if (wWielokacie(Q, x, y)) return true;
  for (const [x, y] of Q) if (wWielokacie(P, x, y)) return true;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    for (let k = 0; k < Q.length; k++) {
      const c = Q[k], d = Q[(k + 1) % Q.length];
      if (przecinaja(a, b, c, d) || odlPunktuOdcinka(a, c, d) <= tol || odlPunktuOdcinka(b, c, d) <= tol || odlPunktuOdcinka(c, a, b) <= tol || odlPunktuOdcinka(d, a, b) <= tol) return true;
    }
  }
  return false;
}

// ------------------------------------------------------------------------------------------------ obrys komórek strony

/** A − B (listy rozłącznych przedziałów [lo, hi], posortowane). */
function roznicaPrzedzialow(A, B) {
  const out = [];
  for (const [a0, a1] of A) {
    let s = a0;
    for (const [b0, b1] of B) {
      if (b1 <= s || b0 >= a1) continue;
      if (b0 > s) out.push([s, b0]);
      s = Math.max(s, b1);
      if (s >= a1) break;
    }
    if (s < a1) out.push([s, a1]);
  }
  return out.filter(([p, q]) => q - p > 1e-9);
}

/**
 * Obrys sumy komórek `lista` ({ c, j }) strony `S`: osobno dla każdego KAWAŁKA strony (ramiona przy narożu zakrętu
 * mają w narożu granice prostopadłe do siebie, nie wspólną) — pierścienie w układzie drogi (granica kolumn k, głębokość
 * d) zamienione na świat (boki wzdłuż drogi przez wierzchołki krawędzi chodnika). Zwraca { zewn: [[x, y]…], otwory }.
 */
function obrysStrony(S, lista) {
  const wgKaw = new Map();
  for (const q of lista) { const k = S.geo.kol[q.c].kaw || 0; if (!wgKaw.has(k)) wgKaw.set(k, []); wgKaw.get(k).push(q); }
  const zewn = [], otwory = [];
  for (const k of [...wgKaw.keys()].sort((a, b) => a - b)) {
    let cA = Infinity, cB = -Infinity;
    S.geo.kol.forEach((kol, c) => { if ((kol.kaw || 0) === k) { cA = Math.min(cA, c); cB = Math.max(cB, c); } });
    const o = obrysKawalka(S, wgKaw.get(k), cA, cB + 1);
    zewn.push(...o.zewn); otwory.push(...o.otwory);
  }
  return { zewn, otwory };
}

/** Obrys komórek jednego kawałka strony (kolumny cA…kB−1): granice kawałka jednostronne przy narożu zakrętu. */
function obrysKawalka(S, lista, cA, kB) {
  const geo = S.geo, L = geo.linia, sc = L.sc;
  const strona = (k) => (k === cA ? 1 : k === kB ? -1 : 0);
  const U = new Map();
  const wgKol = new Map();
  for (const { c, j } of lista) { if (!wgKol.has(c)) wgKol.set(c, []); wgKol.get(c).push(j); }
  for (const [c, js] of wgKol) {
    js.sort((a, b) => a - b);
    const D = geo.kol[c].D, iv = [];
    for (const j of js) { const o = iv[iv.length - 1]; if (o && o[1] === D[j]) o[1] = D[j + 1]; else iv.push([D[j], D[j + 1]]); }
    U.set(c, iv);
  }
  // krawędzie obrysu w (k, d): wnętrze po lewej
  const kraw = [];
  const granice = new Set();
  for (const [c, iv] of U) {
    granice.add(c); granice.add(c + 1);
    for (const [lo, hi] of iv) { kraw.push([c, lo, c + 1, lo]); kraw.push([c + 1, hi, c, hi]); }
  }
  for (const k of granice) {
    const A = U.get(k - 1) || [], B = U.get(k) || [];
    for (const [lo, hi] of roznicaPrzedzialow(A, B)) kraw.push([k, lo, k, hi]);
    for (const [lo, hi] of roznicaPrzedzialow(B, A)) kraw.push([k, hi, k, lo]);
  }
  const klucz = (k, d) => `${k}|${d}`;
  const wychodzace = new Map();
  kraw.forEach((q, i) => { const kl = klucz(q[0], q[1]); if (!wychodzace.has(kl)) wychodzace.set(kl, []); wychodzace.get(kl).push(i); });
  const uzyta = new Uint8Array(kraw.length);
  const sigma = (k) => (geo.kol[k] ? geo.kol[k].s0 : geo.kol[k - 1].s1);
  const zewn = [], otwory = [];
  for (let i0 = 0; i0 < kraw.length; i0++) {
    if (uzyta[i0]) continue;
    const ring = [];
    let i = i0;
    for (let n = 0; n <= kraw.length; n++) {
      uzyta[i] = 1;
      const q = kraw[i];
      ring.push([q[0], q[1]]);
      if (q[2] === ring[0][0] && q[3] === ring[0][1]) break;
      const kand = (wychodzace.get(klucz(q[2], q[3])) || []).filter((e) => !uzyta[e]);
      if (!kand.length) break;
      // najbardziej w lewo (wnętrze po lewej — przewężenia rozdzielają pierścienie)
      const dk = Math.sign(q[2] - q[0]), dd = Math.sign(q[3] - q[1]);
      let best = kand[0], bw = -Infinity;
      for (const e of kand) {
        const r = kraw[e], ok = Math.sign(r[2] - r[0]), od = Math.sign(r[3] - r[1]);
        const w = (dk * od - dd * ok) * 2 + (dk * ok + dd * od);
        if (w > bw) { bw = w; best = e; }
      }
      i = best;
    }
    // bez punktów w linii
    const r = [];
    for (let k = 0; k < ring.length; k++) {
      const A = ring[(k - 1 + ring.length) % ring.length], B = ring[k], C = ring[(k + 1) % ring.length];
      const ab = [Math.sign(B[0] - A[0]), Math.sign(B[1] - A[1])], bc = [Math.sign(C[0] - B[0]), Math.sign(C[1] - B[1])];
      if (ab[0] !== bc[0] || ab[1] !== bc[1]) r.push(B);
    }
    if (r.length < 4) continue;
    const pS = poleZeZnakiem(r.map(([k, d]) => [sigma(k), d]));
    if (Math.abs(pS) < 1) continue;
    // na świat: boki stałej głębokości przez wierzchołki krawędzi chodnika
    const swiat = [];
    for (let k = 0; k < r.length; k++) {
      const [k0, d0] = r[k], [k1, d1] = r[(k + 1) % r.length];
      const s0 = sigma(k0), s1 = sigma(k1);
      const P0 = punktStrony(L, S.znak, s0, d0, strona(k0));
      swiat.push([r2(P0.x), r2(P0.y)]);
      if (d0 === d1 && Math.abs(s1 - s0) > 1e-9) {
        const wierz = [];
        for (let v = 0; v < sc.length; v++) if (sc[v] > Math.min(s0, s1) + 1e-6 && sc[v] < Math.max(s0, s1) - 1e-6) wierz.push(sc[v]);
        if (s1 < s0) wierz.reverse();
        for (const s of wierz) { const P = punktStrony(L, S.znak, s, d0); swiat.push([r2(P.x), r2(P.y)]); }
      }
    }
    const czysty = bezPowtorzen(swiat);
    if (czysty.length >= 3) (pS > 0 ? zewn : otwory).push(czysty);
  }
  return { zewn, otwory };
}

// ------------------------------------------------------------------------------------------------ strefy z komórek

/**
 * WEJŚCIA STREF z komórek miasta `K` (`liczKomorki`): [{ klucz, typ, poziom, czesci, odjac, front, os, ramka }] —
 * `czesci` kształty obrysów stron, `odjac` — cięcia (nakładki na cudze strefy, korytarze innych dróg, wyspy),
 * `front` (pasy wzdłuż dróg stref), `os` (kierunek najdłuższego odcinka drogi strefy). Kolejność po kluczu.
 */
export function wejsciaStref(stan, K, P = STREFY_LICZ) {
  const { strony, ktx } = K;
  const kom = [];
  strony.forEach((S, si) => {
    const poziom = POZIOM_KLASY[S.lanc.klasa] || 2;
    S.geo.kol.forEach((kol, c) => {
      for (let j = 0; j < kol.ist.length; j++) {
        if (!kol.ist[j]) continue;
        const typ = TYP_KODU[S.kody[c][j]];
        if (!typ) continue;
        const W = kol.wiel[j];
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const [x, y] of W) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        kom.push({ si, c, j, kaw: kol.kaw || 0, typ, poziom, grupa: typ === 'przemyslowa' ? typ : `${typ}|${poziom}`, W, x0, y0, x1, y1 });
      }
    });
  });
  if (!kom.length) return [];
  const rodzic = kom.map((_, i) => i);
  const znajdz = (i) => { while (rodzic[i] !== i) { rodzic[i] = rodzic[rodzic[i]]; i = rodzic[i]; } return i; };
  const polacz = (a, b) => { a = znajdz(a); b = znajdz(b); if (a !== b) rodzic[Math.max(a, b)] = Math.min(a, b); };
  // w stronie
  const wgMiejsca = new Map(kom.map((q, i) => [`${q.si}|${q.c}|${q.j}`, i]));
  kom.forEach((q, i) => {
    for (const [cc, jj] of sasiedziWStronie(strony[q.si].geo, q.c, q.j)) {
      const k = wgMiejsca.get(`${q.si}|${cc}|${jj}`);
      if (k !== undefined && kom[k].grupa === q.grupa) polacz(i, k);
    }
  });
  // między stronami: styk tej samej grupy, nakładka różnych (cięcie prostą „bliżej której drogi”)
  const B = 64, kub = new Map();
  kom.forEach((q, i) => {
    for (let ix = Math.floor((q.x0 - P.styk) / B); ix <= Math.floor((q.x1 + P.styk) / B); ix++) for (let iy = Math.floor((q.y0 - P.styk) / B); iy <= Math.floor((q.y1 + P.styk) / B); iy++) {
      const k = `${ix},${iy}`;
      let l = kub.get(k); if (!l) { l = []; kub.set(k, l); } l.push(i);
    }
  });
  const pary = new Set(), sporne = new Map();
  for (const l of kub.values()) {
    for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) {
      const i = l[a], k = l[b], X = kom[i], Y = kom[k];
      if (X.si === Y.si && X.kaw === Y.kaw) continue;
      if (X.x0 > Y.x1 + P.styk || Y.x0 > X.x1 + P.styk || X.y0 > Y.y1 + P.styk || Y.y0 > X.y1 + P.styk) continue;
      const kl = i < k ? `${i},${k}` : `${k},${i}`;
      if (pary.has(kl)) continue;
      pary.add(kl);
      if (X.grupa === Y.grupa) { if (stykajaSie(X.W, Y.W, P.styk)) polacz(i, k); continue; }
      if (pole(przytnijWypuklym(X.W, otoczka(Y.W))) > P.nakladka) {
        if (!sporne.has(i)) sporne.set(i, []);
        if (!sporne.has(k)) sporne.set(k, []);
        sporne.get(i).push(k); sporne.get(k).push(i);
      }
    }
  }
  // składowe
  const skl = new Map();
  kom.forEach((_, i) => { const r = znajdz(i); if (!skl.has(r)) skl.set(r, []); skl.get(r).push(i); });
  const wyspy = wyspyStanu(stan);
  const out = [];
  for (const ids of skl.values()) {
    const q0 = kom[ids[0]];
    const typ = q0.typ;
    const poziom = ids.reduce((m, i) => Math.max(m, kom[i].poziom), 1);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const wgStrony = new Map();
    for (const i of ids) {
      const q = kom[i];
      x0 = Math.min(x0, q.x0); y0 = Math.min(y0, q.y0); x1 = Math.max(x1, q.x1); y1 = Math.max(y1, q.y1);
      if (!wgStrony.has(q.si)) wgStrony.set(q.si, []);
      wgStrony.get(q.si).push({ c: q.c, j: q.j });
    }
    const ramka = { x0, y0, x1, y1 };
    const opis = [typ, poziom];
    const czesci = [], fronty = [];
    let os = [1, 0], naj = -1;
    for (const si of [...wgStrony.keys()].sort((a, b) => a - b)) {
      const S = strony[si], l = S.lanc, lista = wgStrony.get(si);
      const { zewn, otwory } = obrysStrony(S, lista);
      for (const p of zewn) opis.push(`z${p.map((v) => `${cm(v[0])},${cm(v[1])}`).join(' ')}`);
      for (const p of otwory) opis.push(`o${p.map((v) => `${cm(v[0])},${cm(v[1])}`).join(' ')}`);
      const zw = zewn.map((p) => wielokat(p));
      if (zw.length) {
        const baza = zw.length === 1 ? zw[0] : suma(...zw);
        czesci.push(otwory.length ? roznica(baza, ...otwory.map((p) => wielokat(p))) : baza);
      }
      // front: oś drogi pod komórkami strefy, pas do krawędzi komórek przy drodze + zapas
      let aMin = Infinity, aMax = -Infinity, dMin = Infinity;
      for (const { c, j } of lista) { const kol = S.geo.kol[c]; aMin = Math.min(aMin, kol.a0); aMax = Math.max(aMax, kol.a1); dMin = Math.min(dMin, kol.D[j]); }
      const kaw = kawalekOsi(S.geo.linia, aMin, aMax);
      if (kaw.length >= 2) {
        fronty.push(pas(kaw, l.w + dMin + P.frontZapas));
        opis.push(`f${l.w + dMin}:${kaw.map((v) => `${cm(v[0])},${cm(v[1])}`).join(' ')}`);
        for (let k = 1; k < kaw.length; k++) {
          const dx = kaw[k][0] - kaw[k - 1][0], dy = kaw[k][1] - kaw[k - 1][1], L = Math.hypot(dx, dy);
          if (L > naj + 1e-9) { naj = L; os = [+(dx / L).toFixed(6), +(dy / L).toFixed(6)]; }
        }
      }
    }
    if (!czesci.length) continue;
    // cięcia: kawałki komórek nachodzące na komórki cudzych stref — po stronie bliższej tamtej drogi
    const odjac = [];
    for (const i of ids) {
      for (const k of sporne.get(i) || []) {
        if (znajdz(k) === znajdz(i)) continue;
        const X = kom[i], Y = kom[k];
        const kx = strony[X.si].geo.kol[X.c], ky = strony[Y.si].geo.kol[Y.c];
        const a = ky.nx - kx.nx, b = ky.ny - kx.ny, c = kx.nx * kx.ex + kx.ny * kx.ey - (ky.nx * ky.ex + ky.ny * ky.ey);
        const Q = przytnijPolplaszczyzna(przytnijWypuklym(X.W, otoczka(Y.W)), a, b, c);
        if (Q.length >= 3 && pole(Q) > P.nakladka) {
          const q = Q.map((v) => [r2(v[0]), r2(v[1])]);
          odjac.push(wielokat(q));
          opis.push(`c${q.map((v) => `${cm(v[0])},${cm(v[1])}`).join(' ')}`);
        }
      }
    }
    // korytarze dróg w ramce (też własnej — po wewnętrznej stronie zakrętu komórki naroża sięgają łuku) i wyspy
    for (const l of ktx.lancuchy) {
      // most / pochylnia / wykop (`bezKomorek`): bez korytarza — komórki omijają już ich rzut (`rzutyPoziomow`), a budowla
      // z dala od strefy nie zmienia jej klucza
      if (l.bezKomorek) continue;
      const r = l.ramka;
      if (r.x0 - l.w > x1 || r.x1 + l.w < x0 || r.y0 - l.w > y1 || r.y1 + l.w < y0) continue;
      const p = l.p.map((v) => [r2(v[0]), r2(v[1])]);
      odjac.push(pas(p, l.w));
      opis.push(`k${l.w}:${p.map((v) => `${cm(v[0])},${cm(v[1])}`).join(' ')}`);
    }
    for (const w of wyspy) {
      if (w.x - w.a > x1 || w.x + w.a < x0 || w.y - w.a > y1 || w.y + w.a < y0) continue;
      odjac.push(w.p ? wielokat(w.p) : Math.abs(w.a - w.b) < 1e-6 ? kolo(w.x, w.y, w.a) : elipsa(w.x, w.y, w.obrot || 0, w.a, w.b));
      opis.push(w.p ? `w${w.p.map((v) => `${cm(v[0])},${cm(v[1])}`).join(' ')}` : `w${cm(w.x)},${cm(w.y)},${cm(w.a)},${cm(w.b)},${Math.round((w.obrot || 0) * 1e4)}`);
    }
    const front = fronty.length === 1 ? fronty[0] : suma(...fronty);
    out.push({ klucz: `s${skrot(opis.join('#'))}`, typ, poziom, czesci, odjac, front, os, ramka, komorki: ids.length });
  }
  return out.sort((a, b) => (a.klucz < b.klucz ? -1 : a.klucz > b.klucz ? 1 : 0));
}

/** Kawałek łamanej `l` (linia strony) od parametru `a0` do `a1` (wierzchołki między nimi), w cm. */
function kawalekOsi(l, a0, a1) {
  if (!(a1 > a0)) return [];
  const pkt = (a) => { const i = odcinekOsi(l, a), L = l.cum[i + 1] - l.cum[i], f = L > 0 ? Math.max(0, Math.min(1, (a - l.cum[i]) / L)) : 0; return [r2(l.p[i][0] + (l.p[i + 1][0] - l.p[i][0]) * f), r2(l.p[i][1] + (l.p[i + 1][1] - l.p[i][1]) * f)]; };
  const out = [pkt(a0)];
  for (let i = 0; i < l.p.length; i++) if (l.cum[i] > a0 + 1e-6 && l.cum[i] < a1 - 1e-6) out.push([r2(l.p[i][0]), r2(l.p[i][1])]);
  out.push(pkt(a1));
  return out;
}

/**
 * KSZTAŁT STREFY z wejścia: suma części − cięcia, korytarze, wyspy, zapisany OBRYSEM całości (wielokąty z otworami,
 * łuki z tolerancją 0,1 m): suma części stykających się bokami ma na stykach odległość 0 (szew w środku kształtu) —
 * testy „punkt / prostokąt w strefie” i zabudowa widziałyby tam brzeg. Zwraca { ksztalt, front, os, pole } albo null
 * (pusta albo mniejsza niż `P.minPole`).
 */
export function ksztaltStrefy(we, P = STREFY_LICZ) {
  const baza = we.czesci.length === 1 ? we.czesci[0] : suma(...we.czesci);
  const surowy = we.odjac.length ? roznica(baza, ...we.odjac) : baza;
  let pierscienie;
  try { pierscienie = naWielokaty(surowy, { tol: 0.1 }); } catch { return null; }
  let pl = 0;
  const zewn = [], otwory = [];
  for (const r of pierscienie) {
    const p = bezPowtorzen(r.p.map((v) => [r2(v[0]), r2(v[1])]));
    if (p.length < 3) continue;
    const a = poleZeZnakiem(p);
    pl += a;
    (a > 0 ? zewn : otwory).push(wielokat(p));
  }
  if (!(pl >= P.minPole) || !zewn.length) return null;
  const z = zewn.length === 1 ? zewn[0] : suma(...zewn);
  return { ksztalt: otwory.length ? roznica(z, ...otwory) : z, front: we.front, os: we.os, pole: Math.round(pl) };
}
