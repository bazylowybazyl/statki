// ============================================================
// MIEJSCA LAMP NA MODELU (moduł czysty: bez three i DOM): para reflektorów na dziobie, reflektor za myszą i sześć lamp
// nawigacyjnych. Rama P0, pozycja spoczynkowa. Liczy je narzędzie `scripts/oprawy-okretow.mjs` i zapisuje w tabeli
// `src/data/oprawyOkretow.js`; model bez wpisu liczy się przy starcie. Podświetlenie kadłuba: `podswietlenie.js`.
//
// Reguły: lampa STOI NA BLASZE (noga sięga prawdziwej płyty, płyta zabiera ją ze sobą), szkło jak najniżej, a przed nim jest pusto.
// Oś pary to dokładnie oś dziobu. Żadnych stałych pochyleń: gdzie lampa patrzy, decyduje kadłub i jego poza.
//
// LAMPA: { obj, x y z (środek szkła), ax ay az (oś), gx gy gz („góra” ⟂ oś), wys (noga), r (zasięg, 0 — z tabeli wymiarów), szklo }.
// ============================================================
import { RODZINY_WIEZ, WIENIEC_MARSA, WIENIEC_TN } from '../../okrety-szkielet/walka/bronie.js';
import { Promienie } from './promienie.js';

const D = Math.PI / 180, TG = (k) => Math.tan(k * D);
const ogr = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Dobór miejsc: ułamki długości okrętu, kąty w stopniach, wysokości w promieniach szkła. */
export const DOBOR = Object.freeze({
  stozek: 11,                       // wolne pole przed reflektorem (wiązka 9° i zapas)
  dziob: 0.3, dziobAwaryjnie: 0.5,  // jak daleko od czubka szukać miejsca pary
  odOsi: [0.018, 0.2], rozstaw: 0.62,
  wysokosci: [1.6, 2.2, 2.8, 3.4, 4],
  plasko: 0.8,
  luk: 60, lukGora: 40,             // reflektor za myszą
  wysSzukacza: [2, 3, 4.5, 6], krokAz: 10, zapasSzukacza: 3.5,
  navSzklo: 1.2
});
/** Promień szkła reflektora okrętu o długości `dl` [j.]. */
export const szkloReflektora = (dl) => ogr(0.0022 * dl, 0.8, 4);

/** Części, na których lampa nie stoi: ruchome, kruche albo sterczące. */
const NIE_NA = /^czesc__(bron|osprzet|szyba|kolce|silnik|dzwig|rury|kontener|zaczep|kratownica|kopula)/;
export const nosna = (d, o) => o >= 0 && !NIE_NA.test(d.M.nazwa[o] || '');

/** Oś symetrii modelu: rama P0 stoi w środku masy, a ten leży czasem parę jednostek obok osi kadłuba. */
export const osModelu = (d) => -(d.com?.[1] || 0);

/** Wieże jako przeszkody: czop, promień obrotnicy `r`, zasięg luf `lufy` i ich wysokość `zLuf` (`wiezeModelu(d)`). */
export function przeszkodyWiez(wieze) {
  // Stałe rury torped są już w siatce kadłuba. Ich skala określa rozstaw wylotów.
  // Fikcyjna obrotnica wokół kasety Veloxa zajęłaby całą szerokość dziobu.
  return wieze.filter((w) => !w.tuba).map((w) => {
    const R = RODZINY_WIEZ[w.rodzina], s = w.skala;
    return { x: w.p[0], y: w.p[1], z: w.p[2], r: (WIENIEC_MARSA[w.rodzina] ?? WIENIEC_TN[w.rodzina] ?? 15) * s, lufy: R ? R.wylot * s : 0, zLuf: w.p[2] + w.gora * (R ? R.t[1] : 0) * s };
  });
}
/** Czy obracające się lufy przejeżdżają przez lampę (x, y) sięgającą od `z0` do `z1`. */
export const wLufach = (wieze, x, y, z0, z1) => wieze.some((w) => w.lufy > 0 && (w.x - x) ** 2 + (w.y - y) ** 2 < w.lufy * w.lufy && z1 > w.zLuf - 0.25 * w.r && z0 < w.zLuf + 0.25 * w.r);

/** Czy stożek od (x, y, z) w kierunku +X (połowa kąta `kat`) jest wolny od kadłuba i wież. */
export function wolnyStozek(B, wieze, x, y, z, kat, dl) {
  if (B.zaslania(x, y, z, 1, 0, 0, dl)) return false;
  for (const u of [1, 0.55]) {
    const t = TG(kat * u);
    // pierwszy promień w dół: tam najczęściej stoi pokład
    for (let i = 0; i < 12; i++) { const f = -Math.PI / 2 + i * Math.PI / 6; if (B.zaslania(x, y, z, 1, t * Math.cos(f), t * Math.sin(f), dl)) return false; }
  }
  for (const w of wieze) {
    const dx = w.x - x, r = Math.sqrt((w.y - y) ** 2 + (w.z - z) ** 2);
    if (dx > -w.r && r < dx * TG(kat) + w.r * 1.2) return false;
  }
  return true;
}

/** Blacha pod lampą: { z, obj, nz } albo null, gdy krzywa, krucha, pod wieżą albo węższa niż podstawa obudowy. */
function podstawa(d, B, wieze, x, y, zGora, r, plasko) {
  if (!B.pion(x, y, zGora) || B.nz < plasko || !nosna(d, B.o)) return null;
  const z = B.zt, obj = B.o, nz = B.nz;
  for (const w of wieze) if ((w.x - x) ** 2 + (w.y - y) ** 2 < (1.35 * w.r + r) ** 2 && Math.abs(w.z - z) < 3 * w.r) return null;
  for (let i = 0; i < 4; i++) { const u = i < 2 ? (i ? -1 : 1) * 1.1 * r : 0, v = i < 2 ? 0 : (i > 2 ? -1 : 1) * 1.1 * r; if (!B.pion(x + u, y + v, zGora) || Math.abs(B.zt - z) > 0.9 * r) return null; }
  return { z, obj, nz };
}

const naBlasze = (p, x, y, r, h) => ({ obj: p.obj, x, y, z: p.z + h * r, ax: 1, ay: 0, az: 0, gx: 0, gy: 0, gz: 1, wys: h * r, r: 0, szklo: r });

/** Para reflektorów głównych: [lewy (+y), prawy] naprzeciw siebie, na płaskiej blasze dziobu. null — nie ma gdzie. */
export function paraReflektorow(d, B, wieze = []) {
  const o = d.obrys, dl = o.x1 - o.x0, os = osModelu(d), r = szkloReflektora(dl), krok = Math.max(0.5, dl / 440), T = DOBOR, zG = o.z1 + 20;
  // szerokość dziobu: skrajna blacha 6% długości za czubkiem
  let pol = 0;
  for (let a = krok; a < (o.y1 - o.y0) / 2; a += krok) if (B.pion(o.x1 - 0.06 * dl, os + a, zG) && B.pion(o.x1 - 0.06 * dl, os - a, zG)) pol = a;
  for (const [zasieg, plasko] of [[T.dziob, T.plasko], [T.dziobAwaryjnie, 0.55]]) {
    const K = [];
    for (let x = o.x1 - 0.5 * krok; x > o.x1 - zasieg * dl; x -= krok) for (let a = Math.max(1.5 * r, T.odOsi[0] * dl); a < T.odOsi[1] * dl; a += krok) {
      if (!B.pion(x, os + a, zG) || B.nz < plasko) continue;
      const zl = B.zt;
      if (!B.pion(x, os - a, zG) || B.nz < plasko || Math.abs(B.zt - zl) > 0.004 * dl + 1) continue;
      K.push({ x, a, w: (o.x1 - x) / dl + 0.8 * Math.abs(a - T.rozstaw * pol) / dl });
    }
    K.sort((p, q) => p.w - q.w);
    let naj = null;
    for (const c of K) {
      if (naj && c.w > naj.w) break;
      const L = podstawa(d, B, wieze, c.x, os + c.a, zG, r, plasko), P = L && podstawa(d, B, wieze, c.x, os - c.a, zG, r, plasko);
      if (!P) continue;
      const z = Math.max(L.z, P.z);
      for (const h of T.wysokosci) {
        // każdy promień szkła wyżej jest wart tyle, co 1% długości dalej od czubka
        const w = c.w + 0.01 * (h - T.wysokosci[0]);
        if (naj && w >= naj.w) break;
        const x = c.x, zs = z + h * r;
        if (!wolnyStozek(B, wieze, x, os + c.a, zs, T.stozek, 2 * dl) || !wolnyStozek(B, wieze, x, os - c.a, zs, T.stozek, 2 * dl)) continue;
        naj = { w, para: [naBlasze(L, x, os + c.a, r, h), naBlasze(P, x, os - c.a, r, h)] };
        for (const [l, p] of [[naj.para[0], L], [naj.para[1], P]]) { l.z = zs; l.wys = zs - p.z; }
        break;
      }
    }
    if (naj) return naj.para;
  }
  return null;
}

/** Najniższe wolne podniesienie [°] w azymutach −luk…luk co `krokAz`: niżej światło stałoby we własnym kadłubie. */
export function horyzont(B, wieze, x, y, z, dl, T = DOBOR) {
  const out = [];
  for (let az = -T.luk; az <= T.luk + 1e-6; az += T.krokAz) {
    const c = Math.cos(az * D), s = Math.sin(az * D);
    let el = T.lukGora;
    for (; el > -T.lukGora; el -= 1) { const ce = Math.cos((el - 1) * D); if (B.zaslania(x, y, z, c * ce, s * ce, Math.sin((el - 1) * D), 1.5 * dl)) break; }
    // wieże, które obracają się przed lampą
    for (const w of wieze) {
      const dx = w.x - x, dy = w.y - y, p = dx * c + dy * s, bok = Math.abs(dy * c - dx * s);
      if (p > 0 && bok < w.r) el = Math.max(el, Math.atan2(w.z + 0.8 * w.r - z, p) / D);
    }
    out.push(Math.min(T.lukGora, Math.round(el > -T.lukGora ? el + T.zapasSzukacza : el)));
  }
  return out;
}

/** Reflektor za myszą: jedna lampa blisko osi w przedniej połowie, z możliwie pustym łukiem. `dol` — `horyzont`. */
export function reflektorZaMysza(d, B, wieze = [], para = null) {
  const o = d.obrys, dl = o.x1 - o.x0, os = osModelu(d), r = szkloReflektora(dl), krok = Math.max(1, dl / 90), T = DOBOR, zG = o.z1 + 20;
  let naj = null, najW = Infinity;
  for (let x = o.x1 - 0.5 * krok; x > o.x0 + 0.5 * dl; x -= krok) for (let i = 0; i < 25; i++) {
    const y = os + (i & 1 ? 1 : -1) * ((i + 1) >> 1) * krok * 0.8;
    if (Math.abs(y - os) > 0.12 * dl) break;
    const stale = 5 * Math.abs(y - os) / dl + 0.15 * (o.x1 - x) / dl;
    if (stale >= najW) continue;
    if (para && para.some((l) => (l.x - x) ** 2 + (l.y - y) ** 2 < (6 * r) ** 2)) continue;
    const p = podstawa(d, B, wieze, x, y, zG, r, 0.7);
    if (!p) continue;
    for (const h of T.wysSzukacza) {
      if (stale + 0.012 * h >= najW) break;
      if (wLufach(wieze, x, y, p.z, p.z + (h + 1) * r)) continue;
      const z = p.z + h * r, dol = horyzont(B, wieze, x, y, z, dl);
      // niedostępna część łuku: na wprost liczy się bardziej niż z boku, a 6° pod poziomem wystarcza, żeby sięgnąć za własny dziób
      let w = stale + 0.012 * h;
      for (let k = 0; k < dol.length; k++) { const waga = 1.5 - Math.abs(k - (dol.length - 1) / 2) / dol.length; w += waga * (0.12 * (dol[k] + 40) / 80 + 1.3 * Math.max(0, dol[k] + 6) / 46) / dol.length; }
      if (w < najW) { najW = w; naj = { ...naBlasze(p, x, y, r, h), dol }; }
    }
  }
  return naj;
}

// ─── lampy nawigacyjne ──────────────────────────────────────────────────────────────────────────────

const CZERWONE = new Set(['lampaCzerwona', 'Mars • led']), ZIELONE = new Set(['lampaZielona']);
/** Barwna lampa modelu zastępuje miejsce z obrysu, gdy leży nie dalej od niego niż tyle długości okrętu. */
const BLISKO = 0.13, OD_KONCA = 0.05;

/** Wyspy (spójne kawałki) trójkątów materiałów z `nazwy`: [{ obj, x, y, z, nx, ny, nz, rozm }]. `ukryte` — obiekty bez obrazu. */
export function wyspyLamp(partie, nazwy, ukryte = null) {
  const out = [];
  for (const P of partie) {
    if (!nazwy.has(P.material?.name || '') || !P.idx) continue;
    const n = P.pos.length / 3, rodzic = Int32Array.from({ length: n }, (_, i) => i), klucze = new Map();
    const korzen = (i) => { while (rodzic[i] !== i) { rodzic[i] = rodzic[rodzic[i]]; i = rodzic[i]; } return i; };
    const polacz = (a, b) => { const x = korzen(a), y = korzen(b); if (x !== y) rodzic[y] = x; };
    for (let i = 0; i < n; i++) {
      const k = `${P.obj[i]}|${Math.round(P.pos[i * 3] * 20)}|${Math.round(P.pos[i * 3 + 1] * 20)}|${Math.round(P.pos[i * 3 + 2] * 20)}`, j = klucze.get(k);
      if (j === undefined) klucze.set(k, i); else polacz(j, i);
    }
    for (let t = 0; t < P.idx.length; t += 3) { polacz(P.idx[t], P.idx[t + 1]); polacz(P.idx[t], P.idx[t + 2]); }
    const wyspy = new Map();
    for (let t = 0; t < P.idx.length; t++) {
      const i = P.idx[t], o = P.obj[i];
      if (ukryte && ukryte.has(o)) continue;
      const r = korzen(i);
      let w = wyspy.get(r);
      if (!w) wyspy.set(r, w = { obj: o, lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], n: [0, 0, 0] });
      for (let q = 0; q < 3; q++) {
        const v = P.pos[i * 3 + q];
        if (v < w.lo[q]) w.lo[q] = v;
        if (v > w.hi[q]) w.hi[q] = v;
        w.n[q] += P.nor ? P.nor[i * 3 + q] : 0;
      }
    }
    for (const w of wyspy.values()) {
      const dx = w.hi[0] - w.lo[0], dy = w.hi[1] - w.lo[1], dz = w.hi[2] - w.lo[2], l = Math.sqrt(w.n[0] ** 2 + w.n[1] ** 2 + w.n[2] ** 2) || 1;
      out.push({ obj: w.obj, x: (w.lo[0] + w.hi[0]) / 2, y: (w.lo[1] + w.hi[1]) / 2, z: (w.lo[2] + w.hi[2]) / 2,
        nx: w.n[0] / l, ny: w.n[1] / l, nz: w.n[2] / l, rozm: Math.sqrt(dx * dx + dy * dy + dz * dz) });
    }
  }
  return out;
}

/** Skrajny punkt burty (`znak` 1: +y) w przekroju `x`: { x, y, z, obj, nx, ny, nz } na prawdziwej blasze albo null. */
export function skrajBurty(d, B, x, znak) {
  const o = d.obrys, n = 24, od = znak > 0 ? o.y1 + 10 : o.y0 - 10, os = osModelu(d);
  let naj = null;
  for (let i = 0; i < n; i++) {
    const z = o.z1 - (i + 0.5) * (o.z1 - o.z0) / n;
    if (!B.traf(x, od, z, 0, -znak, 0, Math.abs(od - os)) || !nosna(d, B.o)) continue;
    const y = od - znak * B.t;
    if (!naj || (y - naj.y) * znak > 0.02 * (o.y1 - o.y0) * 0.5) naj = { x, y, z, obj: B.o, nx: B.nx, ny: B.ny, nz: B.nz };
  }
  return naj;
}

/**
 * Z której strony widać lampę modelu: [kierunek 3, odległość od jej środka]. Błysk stoi tuż przed szkłem, nie w środku obudowy. Najpierw burta,
 * potem góra i dół; wygrywa strona, z której promień dochodzi najbliżej środka lampy. null — lampa schowana w kadłubie.
 */
function odkrytaStrona(B, l, burta, daleko) {
  let naj = null, najQ = 0.75 * l.rozm + 1;
  for (const [kx, ky, kz] of [[0, burta, 0], [0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]]) {
    if (!B.traf(l.x + kx * daleko, l.y + ky * daleko, l.z + kz * daleko, -kx, -ky, -kz, daleko)) continue;
    const q = daleko - B.t;
    if (q < najQ - 0.3) { najQ = q; naj = [kx, ky, kz, q + 0.4]; }
  }
  return naj;
}

/** Sześć lamp nawigacyjnych: dziób L / P, najszersze L / P, rufa L / P. `wlasna` — barwna lampa modelu, bez dostawianej obudowy. */
export function nawigacyjne(d, B, ukryte = null) {
  const o = d.obrys, dl = o.x1 - o.x0, os = osModelu(d), out = [], T = DOBOR, krok = Math.max(1, dl / 220);
  const czerwone = wyspyLamp(d.glb.partie, CZERWONE, ukryte), zielone = wyspyLamp(d.glb.partie, ZIELONE, ukryte);
  const para = (x) => { const L = skrajBurty(d, B, x, 1), P = skrajBurty(d, B, x, -1); return L && P && L.y > os && P.y < os ? [L, P] : null; };
  // najszersze miejsce: środek odcinka, na którym burta trzyma pełną szerokość
  let naj = 0;
  const pol = [];
  for (let x = o.x0 + 0.12 * dl; x < o.x1 - 0.12 * dl; x += krok) { const p = para(x), w = p ? Math.min(p[0].y - os, os - p[1].y) : 0; pol.push([x, w]); if (w > naj) naj = w; }
  const szerokie = pol.filter((p) => p[1] > 0.985 * naj);
  const uzyte = new Set();
  for (const miejsce of ['dziob', 'srodek', 'rufa']) {
    const x0 = miejsce === 'dziob' ? o.x1 - OD_KONCA * dl : miejsce === 'rufa' ? o.x0 + OD_KONCA * dl : szerokie[szerokie.length >> 1]?.[0] ?? 0;
    let wzor = null;
    // przy rozwidlonym dziobie i rufie pierwsza pełna para w stronę śródokręcia
    for (let k = 0; k < 60 && !wzor; k++) wzor = para(x0 + (miejsce === 'dziob' ? -k : k) * krok);
    if (!wzor) continue;
    const lampy = wzor.map((W, i) => {
      const znak = i ? -1 : 1;
      let l = null, D0 = (BLISKO * dl) ** 2;
      for (const q of i ? zielone : czerwone) {
        if (uzyte.has(q) || (q.y - os) * znak < 0.6 * Math.abs(W.y - os)) continue;
        const E = (q.x - W.x) ** 2 + (q.y - W.y) ** 2 + (q.z - W.z) ** 2;
        if (E < D0) { D0 = E; l = q; }
      }
      return l;
    });
    const [L, P] = lampy, zModelu = L && P && Math.abs(L.x - P.x) < 0.02 * dl && Math.abs((L.y - os) + (P.y - os)) < 0.02 * dl && Math.abs(L.z - P.z) < 0.02 * dl;
    const strony = zModelu ? [odkrytaStrona(B, L, 1, 0.2 * dl), odkrytaStrona(B, P, -1, 0.2 * dl)] : [null, null];
    wzor.forEach((W, i) => {
      const burta = i ? -1 : 1, l = lampy[i], r = T.navSzklo;
      if (strony[0] && strony[1]) {
        uzyte.add(l);
        const [kx, ky, kz, q] = strony[i], pion = Math.abs(kz) > 0.9;
        out.push({ obj: l.obj, x: l.x + kx * q, y: l.y + ky * q, z: l.z + kz * q, ax: kx, ay: ky, az: kz, gx: pion ? 1 : 0, gy: 0, gz: pion ? 0 : 1, wys: 0, r: 0, szklo: Math.min(r, Math.max(0.5, 0.4 * l.rozm)), burta, miejsce, wlasna: true });
        return;
      }
      // „góra” leży w płaszczyźnie blachy: w bok okrętu, a na burcie, która sama patrzy w bok, do góry
      const w = 0.8 * r, bok = Math.abs(W.ny) < 0.95, k = bok ? W.ny : W.nz, g = Math.sqrt(1 - k * k);
      out.push({ obj: W.obj, x: W.x + W.nx * w, y: W.y + W.ny * w, z: W.z + W.nz * w, ax: W.nx, ay: W.ny, az: W.nz, gx: -k * W.nx / g, gy: ((bok ? 1 : 0) - k * W.ny) / g, gz: ((bok ? 0 : 1) - k * W.nz) / g, wys: 0, r: 0, szklo: r, burta, miejsce, wlasna: false });
    });
  }
  return out;
}

export { Promienie };
