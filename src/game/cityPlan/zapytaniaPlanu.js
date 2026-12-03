// Plan miasta — ZAPYTANIA: strefa i dzielnica w punkcie, najbliższa droga, trasa po grafie dróg. Indeks (kratka
// krawędzi, lista sąsiedztwa) liczy się raz na plan i siedzi w WeakMap — plan zostaje czystymi danymi.
import { STREFY, UZYCIA } from './planMiasta.js';
import { KLASY_DROG, aGwiazdka } from './grafDrog.js';
import { odl, rzutNaOdcinek } from './geometria.js';
import { osSiatki } from './siatkaMiasta.js';

const KOMORKA = 300;
const _indeksy = new WeakMap();

function indeks(plan) {
  let I = _indeksy.get(plan);
  if (I) return I;
  const { wezly, krawedzie } = plan.drogi;
  const kratka = new Map();
  for (const e of krawedzie) {
    const A = wezly[e.a], B = wezly[e.b];
    const x0 = Math.floor(Math.min(A.x, B.x) / KOMORKA), x1 = Math.floor(Math.max(A.x, B.x) / KOMORKA);
    const y0 = Math.floor(Math.min(A.y, B.y) / KOMORKA), y1 = Math.floor(Math.max(A.y, B.y) / KOMORKA);
    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
      const mx = (cx + 0.5) * KOMORKA, my = (cy + 0.5) * KOMORKA;
      if (rzutNaOdcinek(mx, my, A.x, A.y, B.x, B.y).d > KOMORKA * 0.7072) continue;
      const k = `${cx},${cy}`;
      if (!kratka.has(k)) kratka.set(k, []);
      kratka.get(k).push(e.id);
    }
  }
  const adj = wezly.map(() => []);
  for (const e of krawedzie) { adj[e.a].push({ e: e.id, n: e.b }); adj[e.b].push({ e: e.id, n: e.a }); }
  I = { kratka, adj };
  _indeksy.set(plan, I);
  return I;
}

const _osie = new WeakMap();
/** Osie siatki planu (`osSiatki` z szerokościami linii między blokami; plan bez `linie` — siatka stała). */
export function osiePlanu(plan) {
  let o = _osie.get(plan);
  if (o) return o;
  const { oczko, linie } = plan.siatka;
  o = { u: osSiatki(oczko[0], linie ? linie.u : []), v: osSiatki(oczko[1], linie ? linie.v : []) };
  _osie.set(plan, o);
  return o;
}

/** Oczko siatki pod punktem (x, y) [m]: { i, j } (najbliższy środek oczka; w linii szerokiej — oczko bliższe). */
export function oczkoW(plan, x, y) {
  const { u, v } = plan.siatka;
  const o = osiePlanu(plan);
  return { i: Math.round(o.u.t(x * u[0] + y * u[1])), j: Math.round(o.v.t(x * v[0] + y * v[1])) };
}

/** Środek oczka (i, j) [m]. */
export function srodekOczkaW(plan, i, j) {
  const { u, v } = plan.siatka;
  const o = osiePlanu(plan);
  const a = o.u.m(i), b = o.v.m(j);
  return [a * u[0] + b * v[0], a * u[1] + b * v[1]];
}

/**
 * Prostokąt działki w układzie (u, v) [m]: [u0, u1, v0, v1] — kwartały skrajnych oczek z ulicą brzegową (`zUlica`)
 * albo bez niej.
 */
export function prostokatDzialki(plan, d, zUlica = false) {
  const o = osiePlanu(plan);
  const [OU, OV] = plan.siatka.oczko, m = zUlica ? 0 : plan.siatka.ulica / 2;
  return [o.u.m(d.i0) - OU / 2 + m, o.u.m(d.i0 + d.ni - 1) + OU / 2 - m, o.v.m(d.j0) - OV / 2 + m, o.v.m(d.j0 + d.nj - 1) + OV / 2 - m];
}

function komorkaRastra(plan, x, y) {
  const { i, j } = oczkoW(plan, x, y);
  const { N, W } = plan.oczka;
  if (i < -N || i > N || j < -N || j > N) return -1;
  return (i + N) * W + (j + N);
}

/** Strefa w punkcie: nazwa z `STREFY` ('poza' poza miastem). */
export function strefaW(plan, x, y) {
  const k = komorkaRastra(plan, x, y);
  return k < 0 ? 'poza' : STREFY[plan.oczka.strefa[k]];
}

/** Użycie oczka w punkcie: nazwa z `UZYCIA`. */
export function uzycieW(plan, x, y) {
  const k = komorkaRastra(plan, x, y);
  return k < 0 ? 'poza' : UZYCIA[plan.oczka.uzycie[k]];
}

/** Dzielnica w punkcie: id albo −1. */
export function dzielnicaW(plan, x, y) {
  const k = komorkaRastra(plan, x, y);
  return k < 0 ? -1 : plan.oczka.dzielnica[k];
}

/** Działka w punkcie: rekord albo null. */
export function dzialkaW(plan, x, y) {
  const k = komorkaRastra(plan, x, y);
  const d = k < 0 ? -1 : plan.oczka.dzialka[k];
  return d >= 0 ? plan.dzialki[d] : null;
}

/**
 * Najbliższa droga: { krawedz, x, y (rzut na oś), t (0…1 od węzła a), d [m] } albo null. `klasy` — dozwolone klasy
 * (domyślnie wszystkie), `maks` — promień szukania [m].
 */
export function najblizszaDroga(plan, x, y, { klasy = null, maks = 5000 } = {}) {
  const { kratka } = indeks(plan);
  const { wezly, krawedzie } = plan.drogi;
  const cx = Math.floor(x / KOMORKA), cy = Math.floor(y / KOMORKA);
  let best = null;
  for (let r = 0; r * KOMORKA <= maks + KOMORKA; r++) {
    for (let ix = cx - r; ix <= cx + r; ix++) for (let iy = cy - r; iy <= cy + r; iy++) {
      if (Math.max(Math.abs(ix - cx), Math.abs(iy - cy)) !== r) continue;
      const l = kratka.get(`${ix},${iy}`);
      if (!l) continue;
      for (const id of l) {
        const e = krawedzie[id];
        if (klasy && !klasy.includes(e.klasa)) continue;
        const A = wezly[e.a], B = wezly[e.b];
        const p = rzutNaOdcinek(x, y, A.x, A.y, B.x, B.y);
        if (p.d <= maks && (!best || p.d < best.d || (p.d === best.d && id < best.krawedz))) best = { krawedz: id, x: p.x, y: p.y, t: p.t, d: p.d };
      }
    }
    // dalsze pierścienie kratki nie mogą dać bliższej krawędzi
    if (best && best.d < r * KOMORKA) break;
  }
  return best;
}

/**
 * Trasa po drogach z (x0, y0) do (x1, y1): wjazd na najbliższą drogę, A* (czas: długość / prędkość klasy), zjazd.
 * Opcje: `klasy` — dozwolone klasy (domyślnie wszystkie; autostrady tylko przez węzły i wyloty — tak jest w grafie),
 * `waga(krawedz)` — mnożnik kosztu (Infinity — zakaz). Wynik: { punkty [[x, y]], dl [m], czas [s], krawedzie [id] }
 * albo null (brak drogi).
 */
export function trasa(plan, x0, y0, x1, y1, { klasy = null, waga = null } = {}) {
  const { adj } = indeks(plan);
  const { wezly, krawedzie } = plan.drogi;
  const p0 = najblizszaDroga(plan, x0, y0, { klasy });
  const p1 = najblizszaDroga(plan, x1, y1, { klasy });
  if (!p0 || !p1) return null;
  const e0 = krawedzie[p0.krawedz], e1 = krawedzie[p1.krawedz];
  const wagaK = (e) => (klasy && !klasy.includes(e.klasa) ? Infinity : waga ? waga(e) : 1);
  const v = (e) => KLASY_DROG[e.klasa].v;
  // ta sama krawędź — wprost
  let najlepsza = null;
  if (e0.id === e1.id) {
    const dl = odl(p0.x, p0.y, p1.x, p1.y);
    najlepsza = { punkty: [[p0.x, p0.y], [p1.x, p1.y]], dl, koszt: dl / v(e0) * wagaK(e0), krawedzie: [e0.id] };
  }
  // cztery warianty (koniec krawędzi startu × koniec krawędzi celu)
  for (const [n0, f0] of [[e0.a, p0.t], [e0.b, 1 - p0.t]]) {
    for (const [n1, f1] of [[e1.a, p1.t], [e1.b, 1 - p1.t]]) {
      const r = aGwiazdka(wezly, krawedzie, adj, n0, n1, wagaK);
      if (!r) continue;
      const d0 = f0 * e0.dl, d1 = f1 * e1.dl;
      const koszt = r.koszt + d0 / v(e0) * wagaK(e0) + d1 / v(e1) * wagaK(e1);
      if (najlepsza && koszt >= najlepsza.koszt) continue;
      const punkty = [[p0.x, p0.y], ...r.wezly.map((n) => [wezly[n].x, wezly[n].y]), [p1.x, p1.y]];
      let dl = d0 + d1;
      for (const id of r.krawedzie) dl += krawedzie[id].dl;
      najlepsza = { punkty, dl, koszt, krawedzie: [e0.id, ...r.krawedzie, e1.id] };
    }
  }
  if (!najlepsza) return null;
  return { punkty: najlepsza.punkty, dl: Math.round(najlepsza.dl), czas: Math.round(najlepsza.koszt * 3.6), krawedzie: najlepsza.krawedzie };
}
