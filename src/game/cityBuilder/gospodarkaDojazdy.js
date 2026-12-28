// City builder — DOJAZDY: sieć dróg gracza jako czasy przejazdu między budynkami [min] i części sieci, które się ze sobą łączą
// (nimi idą prąd i woda). Czysty JS, bez three, DOM i Math.random.
//
// Łamane dróg (łuk to odcinki co kilka metrów) są zwinięte: WĘZEŁ sieci = skrzyżowanie albo koniec drogi, ŁĄCZE = droga między
// nimi. Cytadela to dodatkowy węzeł łączący swoje bramy. Budynek ma KOTWICĘ: łącze i czas od jego początku. Najkrótsze czasy od
// węzła liczą się przy pierwszym pytaniu i zostają do zmiany dróg.
// AGENT: ruch uliczny (agenci) ma jeździć po tych samych łączach — wtedy zator to większy czas łącza `T`, a zadowolenie
// domów zmieni się samo.
import { sasiedztwoStanu } from './grafBudowy.js';
import { rodzajKrawedzi } from './poziomyDrog.js';

export const DOJAZDY = Object.freeze({
  /** Średnia prędkość w mieście według klasy [km/h] (ze światłami i ruchem). */
  kmh: Object.freeze({ dojazd: 20, ulica: 25, aleja: 32, arteria: 40 }),
  /** Minuty: przejazd skrzyżowania, wyjazd i parkowanie razem, przejazd przez port cytadeli, brama. */
  skrzyzowanie: 0.3, start: 1, port: 0.4, brama: 0.2,
  /** Budynek podłącza się do drogi w gruncie, gdy jej oś jest najwyżej tyle metrów od środka budynku, a przy wielkiej działce `odBrzegu` od jej
   * brzegu; bok kratki krawędzi. */
  zasieg: 190, odBrzegu: 60, kratka: 200
});
const klucz = (cx, cy) => (cx + 32768) * 65536 + cy + 32768;

/** Podpis geometrii dróg — malowanie stref go nie zmienia. */
export function podpisDrog(stan) {
  let h = 2166136261;
  const licz = (v) => { h = Math.imul(h ^ (v | 0), 16777619); };
  for (const w of stan.wezly) { licz(Math.round(w.x * 10)); licz(Math.round(w.y * 10)); licz(Math.round((w.z || 0) * 10)); }
  for (const k of stan.krawedzie) { licz(k.a); licz(k.b); licz(k.klasa.length * 31 + k.klasa.charCodeAt(0)); }
  return `${stan.wezly.length}/${stan.krawedzie.length}/${h >>> 0}`;
}

/** Sieć dojazdów stanu miasta. */
export function utworzDojazdy(stan) {
  const W = stan.wezly, K = stan.krawedzie, adj = sasiedztwoStanu(stan);
  const nr = new Int32Array(W.length).fill(-1);
  const op = [], lacza = [];
  const wezel = (i) => { if (nr[i] < 0) { nr[i] = op.length; op.push(adj[i].length > 2 ? DOJAZDY.skrzyzowanie : 0); } return nr[i]; };
  const minuty = (k) => {
    const A = W[k.a], B = W[k.b], dx = B.x - A.x, dy = B.y - A.y;
    return (Math.sqrt(dx * dx + dy * dy) / 1000 / (DOJAZDY.kmh[k.klasa] || 25)) * 60;
  };
  // krawędź → łącze, czas od jego początku do końca `a` krawędzi i zwrot
  const lacze = new Int32Array(K.length).fill(-1), t0 = new Float64Array(K.length), czas = new Float64Array(K.length), zgodna = new Uint8Array(K.length);
  K.forEach((k, i) => { czas[i] = minuty(k); });
  const idz = (od, e0) => {
    const id = lacza.length;
    let w = od, e = e0, T = 0;
    for (;;) {
      const k = K[e];
      lacze[e] = id; zgodna[e] = k.a === w ? 1 : 0; t0[e] = T; T += czas[e];
      w = k.a === w ? k.b : k.a;
      if (adj[w].length !== 2 || W[w].brama || nr[w] >= 0) break;
      e = adj[w][0] === e ? adj[w][1] : adj[w][0];
      if (lacze[e] >= 0) break;
    }
    lacza.push({ a: nr[od], b: wezel(w), T, T0: T });
  };
  for (let i = 0; i < W.length; i++) if (adj[i].length && (adj[i].length !== 2 || W[i].brama)) wezel(i);
  for (let i = 0; i < W.length; i++) if (nr[i] >= 0) for (const e of adj[i]) if (lacze[e] < 0) idz(i, e);
  // drogi zamknięte w koło bez skrzyżowania: węzłem zostaje pierwszy punkt
  for (let e = 0; e < K.length; e++) if (lacze[e] < 0) { wezel(K[e].a); idz(K[e].a, e); }
  const cytadela = op.length;
  op.push(DOJAZDY.port);
  W.forEach((w, i) => { if (w.brama && nr[i] >= 0) lacza.push({ a: nr[i], b: cytadela, T: DOJAZDY.brama, T0: DOJAZDY.brama }); });

  // sąsiedztwo w tablicach i części sieci
  const n = op.length, sas = Array.from({ length: n }, () => []);
  lacza.forEach((l, i) => { sas[l.a].push(i); if (l.b !== l.a) sas[l.b].push(i); });
  const czesc = new Int32Array(n).fill(-1);
  for (let s = 0; s < n; s++) {
    if (czesc[s] >= 0) continue;
    const stos = [s];
    czesc[s] = s;
    while (stos.length) {
      const u = stos.pop();
      for (const i of sas[u]) { const v = lacza[i].a === u ? lacza[i].b : lacza[i].a; if (czesc[v] < 0) { czesc[v] = s; stos.push(v); } }
    }
  }
  const S = { stan: { wezly: W, krawedzie: K }, op: Float64Array.from(op), lacza, sas, czesc, cytadela, glowna: czesc[cytadela], lacze, t0, czas, zgodna, odWezla: new Array(n), odWezlaPusto: new Array(n), liczone: 0, indeks: null };
  // kratka krawędzi w gruncie (liczby zamiast napisów: po zmianie dróg kotwice dostaje całe miasto naraz)
  const q = DOJAZDY.kratka;
  S.indeks = new Map();
  K.forEach((k, i) => {
    if (rodzajKrawedzi(W, k) !== 0) return;
    const A = W[k.a], B = W[k.b];
    for (let cx = Math.floor(Math.min(A.x, B.x) / q); cx <= Math.floor(Math.max(A.x, B.x) / q); cx++) {
      for (let cy = Math.floor(Math.min(A.y, B.y) / q); cy <= Math.floor(Math.max(A.y, B.y) / q); cy++) {
        const l = S.indeks.get(klucz(cx, cy));
        if (l) l.push(i); else S.indeks.set(klucz(cx, cy), [i]);
      }
    }
  });
  return S;
}

/** Kotwica cytadeli (jej węzeł). */
export const kotwicaCytadeli = (S) => ({ w: S.cytadela, l: -1, u: 0, c: S.glowna });

/**
 * Kotwica budynku w (x, y): najbliższa droga w gruncie w zasięgu; drogi połączone z cytadelą mają pierwszeństwo (budynek między
 * dwiema drogami nie traci prądu przez to, że bliższa nie ma połączenia). Bez drogi — null. `d` — metry do osi drogi, `klasa` — jej klasa.
 * `pol` — połowa krótszego boku działki: zasięg liczy się od środka, więc wielka działka (stadion 416 × 364 m) musi go mieć większy.
 */
export function kotwica(S, x, y, pol = 0) {
  const Z = Math.max(DOJAZDY.zasieg, pol + DOJAZDY.odBrzegu), q = DOJAZDY.kratka, { wezly: W, krawedzie: K } = S.stan;
  let e = -1, bt = 0, bd = Infinity, bg = false;
  for (let cx = Math.floor((x - Z) / q); cx <= Math.floor((x + Z) / q); cx++) for (let cy = Math.floor((y - Z) / q); cy <= Math.floor((y + Z) / q); cy++) {
    const l = S.indeks.get(klucz(cx, cy));
    if (!l) continue;
    for (const i of l) {
      const A = W[K[i].a], B = W[K[i].b], dx = B.x - A.x, dy = B.y - A.y, L2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - A.x) * dx + (y - A.y) * dy) / L2)), ex = A.x + dx * t - x, ey = A.y + dy * t - y, d = Math.sqrt(ex * ex + ey * ey);
      if (d > Z) continue;
      const g = S.czesc[S.lacza[S.lacze[i]].a] === S.glowna;
      if (e >= 0 && ((bg && !g) || (bg === g && (d > bd || (d === bd && i >= e))))) continue;
      e = i; bt = t; bd = d; bg = g;
    }
  }
  if (e < 0) return null;
  return { w: -1, l: S.lacze[e], u: S.t0[e] + (S.zgodna[e] ? bt : 1 - bt) * S.czas[e], c: S.czesc[S.lacza[S.lacze[e]].a], d: bd, klasa: K[e].klasa };
}
/** Zatłoczenie łącza: ile razy dłużej jedzie się teraz niż pustą drogą (1 — bez korka; ruch uliczny podnosi `T`). */
export const zatloczenie = (S, l) => (l < 0 || !(S.lacza[l].T0 > 0) ? 1 : S.lacza[l].T / S.lacza[l].T0);

/**
 * Najkrótsze czasy z węzła `s` do wszystkich (z postojem na każdym następnym skrzyżowaniu) — Dijkstra na kopcu. `pusta` — po pustych
 * drogach (`T0`): te czasy pamięta się osobno, bo korek ich nie zmienia.
 */
function czasyZ(S, s, pusta = false) {
  const pamiec = pusta ? S.odWezlaPusto : S.odWezla;
  let D = pamiec[s];
  if (D) return D;
  S.liczone++;                                                                // ile razy szukano od nowa — miara pracy dla porcji
  D = pamiec[s] = new Float32Array(S.op.length).fill(Infinity);
  D[s] = 0;
  const kv = [s], kd = [0];
  while (kv.length) {
    const u = kv[0], du = kd[0], v0 = kv.pop(), d0 = kd.pop();
    if (kv.length) {
      let i = 0;
      for (;;) {
        let j = 2 * i + 1;
        if (j >= kv.length) break;
        if (j + 1 < kv.length && kd[j + 1] < kd[j]) j++;
        if (kd[j] >= d0) break;
        kv[i] = kv[j]; kd[i] = kd[j]; i = j;
      }
      kv[i] = v0; kd[i] = d0;
    }
    if (du > D[u] + 1e-6) continue;
    for (const l of S.sas[u]) {
      const L = S.lacza[l], v = L.a === u ? L.b : L.a, d = du + (pusta ? L.T0 : L.T) + S.op[v];
      if (d >= D[v] - 1e-6) continue;
      D[v] = d;
      let i = kv.length;
      kv.push(v); kd.push(d);
      while (i > 0) { const p = (i - 1) >> 1; if (kd[p] <= d) break; kv[i] = kv[p]; kd[i] = kd[p]; i = p; }
      kv[i] = v; kd[i] = d;
    }
  }
  return D;
}

/** Minuty wzdłuż łącza `L` do jego końca (`koniec` 0 — a, 1 — b) z miejsca `u` (czas po pustej drodze): korek wydłuża każdy kawałek tak samo. */
const naLaczu = (L, u, koniec, pusta) => (koniec ? L.T0 - u : u) * (pusta || !(L.T0 > 0) ? 1 : L.T / L.T0);
/** Czas przejazdu między kotwicami [min] (z wyjazdem i parkowaniem); bez połączenia — Infinity. `pusta` — bez korków: wóz na sygnale. */
export function czasPrzejazdu(S, p, q, pusta = false) {
  if (!p || !q || p.c !== q.c) return Infinity;
  const P = p.l < 0 ? null : S.lacza[p.l], Q = q.l < 0 ? null : S.lacza[q.l];
  let best = P && Q && p.l === q.l ? naLaczu(P, Math.abs(p.u - q.u), 0, pusta) : Infinity;
  for (let i = 0; i < 2; i++) {
    const a = P ? (i ? P.b : P.a) : p.w, ta = P ? naLaczu(P, p.u, i, pusta) : 0;
    const D = czasyZ(S, a, pusta);
    for (let j = 0; j < 2; j++) {
      const b = Q ? (j ? Q.b : Q.a) : q.w, tb = Q ? naLaczu(Q, q.u, j, pusta) : 0;
      const t = ta + S.op[a] + D[b] + tb;
      if (t < best) best = t;
      if (!Q) break;
    }
    if (!P) break;
  }
  return best + DOJAZDY.start;
}

/**
 * Czas z najbliższego ze źródeł (kotwice `zr`) do każdego węzła sieci — do `czasOdZrodel`. `pusta` — bez korków: dla tego, co nie jeździ
 * po ulicy (prąd, woda); w obu funkcjach podaj to samo.
 */
export function czasyOdZrodel(S, zr, pusta = false) {
  const T = new Float64Array(S.op.length).fill(Infinity);
  for (const p of zr) {
    const P = p.l < 0 ? null : S.lacza[p.l];
    for (let i = 0; i < (P ? 2 : 1); i++) {
      const a = P ? (i ? P.b : P.a) : p.w, ta = (P ? naLaczu(P, p.u, i, pusta) : 0) + S.op[a], D = czasyZ(S, a, pusta);
      for (let v = 0; v < T.length; v++) if (ta + D[v] < T[v]) T[v] = ta + D[v];
    }
  }
  return T;
}
/** Czas z najbliższego źródła do kotwicy `k` — jak najmniejszy `czasPrzejazdu` z `zr`, ale bez pytania każdego źródła z osobna. */
export function czasOdZrodel(S, T, zr, k, pusta = false) {
  if (!k) return Infinity;
  if (k.l < 0) return T[k.w] + DOJAZDY.start;
  const Q = S.lacza[k.l];
  let t = Math.min(T[Q.a] + naLaczu(Q, k.u, 0, pusta), T[Q.b] + naLaczu(Q, k.u, 1, pusta));
  for (const p of zr) if (p.l === k.l) t = Math.min(t, naLaczu(Q, Math.abs(p.u - k.u), 0, pusta));
  return t + DOJAZDY.start;
}
