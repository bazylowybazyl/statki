// City builder — BUDOWA DRÓG DRONAMI (2026-12-11, decyzja użytkownika: „wybranie drogi do budowy niech pokaze jej ducha
// i wysylaj drony ktore wybuduja droge”). Położona droga jest od razu w planie miasta (przyciąganie, komórki stref), ale
// w obrazie stoi jako DUCH, dopóki drony z cytadeli jej nie położą: zadanie = łamana osi drogi z wysokością (krawędzie
// planu, które ją tworzą), drony lecą parą nad początek, jadą wzdłuż (`v` m/s, każdy nad swoją połową jezdni) i kładą
// nawierzchnię; koniec zadania — grunt dróg z tą drogą od nowa, drony wracają do cytadeli.
//
// Czysty JS (przeglądarka i Node), bez three, DOM i Math.random. Wszystko to funkcje czasu (`B.czas` [s] — zegar
// budowy, płynie tylko przez `krok`): lot dronu, położenie nad drogą i chwila położenia punktu drogi (`tPolozenia`) —
// obraz liczy je z tych samych danych. Stan nie idzie do zapisu miasta (wczytane miasto ma drogi gotowe).
//
// Stan `B`: { czas, nr, cytadela, zadania: [zadanie], drony: [dron] }. Zadanie: { id, p: [[x, y, z]] (oś drogi, kolejno),
// cum (długość od początku), L, pol (połowa szerokości jezdni), tB (chwila startu kładzenia; null — czeka na drony),
// drony: [id] }. Dron: { id, stan: 'dok' | 'lot' | 'kladzie' | 'powrot', zad, bok (−1 / +1), seg ({ t0, T, P0, P1 }) }.

import { zW } from './poziomyDrog.js';
import { polSzerokosci } from './katalogBudowy.js';

export const BUDOWA_DROG = Object.freeze({
  drony: 6, naZadanie: 2,
  v: 14,                    // kładzenie [m/s] wzdłuż osi
  zawis: 4.5,               // wysokość dronu nad jezdnią w czasie kładzenia [m]
  lot: Object.freeze({ v: 70, min: 2, luk: 0.12, lukMaks: 45 }),
  start: 110                // wysokość wylotu nad cytadelą [m]
});

const r3 = (v) => Math.round(v * 1000) / 1000;

/** Nowy stan budowy dróg: drony w cytadeli. */
export function utworzBudoweDrog({ cytadela = { x: 0, y: 0 }, drony = BUDOWA_DROG.drony } = {}) {
  const B = { czas: 0, nr: 0, cytadela: { x: cytadela.x || 0, y: cytadela.y || 0 }, zadania: [], drony: [] };
  for (let i = 0; i < drony; i++) B.drony.push({ id: i, stan: 'dok', zad: null, bok: i % 2 ? 1 : -1, seg: null });
  return B;
}
const dok = (B) => [B.cytadela.x, B.cytadela.y, BUDOWA_DROG.start];

/** Łamana [[x, y, z]] → długości od początku. */
function dlugosci(p) {
  const cum = [0];
  for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.sqrt((p[i][0] - p[i - 1][0]) ** 2 + (p[i][1] - p[i - 1][1]) ** 2));
  return cum;
}

/**
 * Nowe zadanie: oś drogi `p` [[x, y, z]] (kolejno od początku), `pol` — połowa szerokości jezdni [m]. Zwraca id.
 * Zadanie czeka w kolejce na `naZadanie` wolnych dronów.
 */
export function dodajZadanie(B, { p, pol = 4 }) {
  const pp = p.map((q) => [+q[0], +q[1], +(q[2] || 0)]);
  const cum = dlugosci(pp);
  const z = { id: ++B.nr, p: pp, cum, L: cum[cum.length - 1], pol, tB: null, drony: [] };
  B.zadania.push(z);
  return z.id;
}

/** Zmiana osi zadania (np. zmiana klasy albo przecięcie drogi w toku) — kładzenie idzie dalej od tego samego frontu. */
export function zmienZadanie(B, id, { p, pol }) {
  const z = B.zadania.find((q) => q.id === id);
  if (!z) return false;
  if (p) { z.p = p.map((q) => [+q[0], +q[1], +(q[2] || 0)]); z.cum = dlugosci(z.p); z.L = z.cum[z.cum.length - 1]; }
  if (pol) z.pol = pol;
  return true;
}

/** Odwołanie zadania (droga zburzona albo cofnięta w toku): drony wracają z miejsca, w którym są. */
export function usunZadanie(B, id) {
  const i = B.zadania.findIndex((q) => q.id === id);
  if (i < 0) return false;
  const z = B.zadania[i];
  for (const d of B.drony) if (d.zad === z.id) wroc(B, d, B.czas);   // przed usunięciem (położenie nad osią zadania)
  B.zadania.splice(i, 1);
  return true;
}

/** Punkt osi zadania w odległości `s` od początku: [x, y, z] i kierunek (kurs). */
function naOsi(z, s, out) {
  const p = z.p, cum = z.cum;
  if (p.length === 1) { out[0] = p[0][0]; out[1] = p[0][1]; out[2] = p[0][2]; out[3] = 0; return out; }
  s = Math.max(0, Math.min(z.L, s));
  let i = 1;
  while (i < p.length - 1 && cum[i] < s) i++;
  const a = p[i - 1], b = p[i], l = cum[i] - cum[i - 1] || 1, u = (s - cum[i - 1]) / l;
  out[0] = a[0] + (b[0] - a[0]) * u; out[1] = a[1] + (b[1] - a[1]) * u; out[2] = a[2] + (b[2] - a[2]) * u;
  out[3] = Math.atan2(b[1] - a[1], b[0] - a[0]);
  return out;
}
const _o = [0, 0, 0, 0];
/** Miejsce dronu nad osią w odległości `s` (każdy nad swoją połową jezdni). */
function nadOsia(z, d, s, out) {
  naOsi(z, s, _o);
  const off = d.bok * z.pol * 0.5, nx = -Math.sin(_o[3]), ny = Math.cos(_o[3]);
  out[0] = _o[0] + nx * off; out[1] = _o[1] + ny * off; out[2] = _o[2] + BUDOWA_DROG.zawis; out[3] = _o[3];
  return out;
}
function czasLotu(P0, P1) {
  const D = Math.sqrt((P1[0] - P0[0]) ** 2 + (P1[1] - P0[1]) ** 2 + (P1[2] - P0[2]) ** 2);
  return Math.max(BUDOWA_DROG.lot.min, D / BUDOWA_DROG.lot.v + 1.2);
}
/** Lot `seg` w chwili t: łagodny start i hamowanie, łuk w górę na środku. */
function wLocie(g, t, out) {
  const u = Math.max(0, Math.min(1, (t - g.t0) / g.T)), e = u * u * (3 - 2 * u);
  const D = Math.sqrt((g.P1[0] - g.P0[0]) ** 2 + (g.P1[1] - g.P0[1]) ** 2);
  out[0] = g.P0[0] + (g.P1[0] - g.P0[0]) * e; out[1] = g.P0[1] + (g.P1[1] - g.P0[1]) * e;
  out[2] = g.P0[2] + (g.P1[2] - g.P0[2]) * e + Math.min(BUDOWA_DROG.lot.lukMaks, D * BUDOWA_DROG.lot.luk) * Math.sin(Math.PI * u);
  out[3] = Math.atan2(g.P1[1] - g.P0[1], g.P1[0] - g.P0[0]);
  return out;
}

/**
 * Położenie dronu `d` w chwili `t`: [x, y, z, kurs]; null — w cytadeli (niewidoczny). `out[4]` — 1, gdy kładzie
 * (obraz: strumień pod dronem), `out[5]` — połowa szerokości strumienia [m].
 */
export function pozycjaDrona(B, d, t, out = [0, 0, 0, 0, 0, 0]) {
  out[4] = 0; out[5] = 0;
  if (d.stan === 'dok') return null;
  if (d.stan === 'lot' || d.stan === 'powrot') return wLocie(d.seg, t, out);
  const z = B.zadania.find((q) => q.id === d.zad);
  if (!z) return wLocie(d.seg, t, out);
  const s = (t - z.tB) * BUDOWA_DROG.v;
  nadOsia(z, d, s, out);
  out[4] = s >= 0 && s <= z.L ? 1 : 0; out[5] = z.pol * 0.5;
  return out;
}

/** Odległość od początku, do której droga zadania jest położona w chwili `t` (0 — nic; L — cała). */
export function frontZadania(z, t) { return z.tB === null ? 0 : Math.max(0, Math.min(z.L, (t - z.tB) * BUDOWA_DROG.v)); }
/** Chwila, w której punkt osi w odległości `s` jest położony (Infinity — zadanie czeka na drony). */
export function tPolozenia(z, s) { return z.tB === null ? Infinity : z.tB + s / BUDOWA_DROG.v; }
/** Rzut punktu (x, y) na oś zadania → odległość od początku. */
export function sNaOsi(z, x, y) {
  let best = Infinity, sb = 0;
  for (let i = 1; i < z.p.length; i++) {
    const a = z.p[i - 1], b = z.p[i], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
    const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2));
    const d = (a[0] + dx * u - x) ** 2 + (a[1] + dy * u - y) ** 2;
    if (d < best) { best = d; sb = z.cum[i - 1] + u * Math.sqrt(l2); }
  }
  return z.p.length === 1 ? 0 : sb;
}

const _p = [0, 0, 0, 0, 0, 0];
function wroc(B, d, t) {
  const P0 = pozycjaDrona(B, d, t, _p);
  const start = P0 ? [P0[0], P0[1], P0[2]] : dok(B);
  d.stan = 'powrot'; d.zad = null;
  d.seg = { t0: r3(t), T: r3(czasLotu(start, dok(B))), P0: start, P1: dok(B) };
}

/**
 * Krok zegara budowy o `dt` [s]. Zdarzenia: { typ: 'start', id } (drony wysłane), 'koniec' (droga położona — obraz
 * gruntu z nią od nowa). Kolejność zadań: kolejka (najstarsze pierwsze), każde bierze `naZadanie` wolnych dronów.
 */
export function krokBudowyDrog(B, dt, zdarzenia = []) {
  if (!(dt > 0)) return zdarzenia;
  B.czas = r3(B.czas + dt);
  const T = B.czas;
  // końce zadań
  for (const z of [...B.zadania]) {
    if (z.tB === null || T < z.tB + z.L / BUDOWA_DROG.v - 1e-9) continue;
    for (const d of B.drony) if (d.zad === z.id) wroc(B, d, z.tB + z.L / BUDOWA_DROG.v);
    B.zadania.splice(B.zadania.indexOf(z), 1);
    zdarzenia.push({ typ: 'koniec', id: z.id });
  }
  // przyloty: lot do zadania kończy się w tB — dron kładzie; powrót — dok
  for (const d of B.drony) {
    if (!d.seg || T < d.seg.t0 + d.seg.T - 1e-9) continue;
    if (d.stan === 'lot') d.stan = 'kladzie';
    else if (d.stan === 'powrot') { d.stan = 'dok'; d.seg = null; }
  }
  // przydział: wolne — w doku albo w drodze powrotnej
  for (const z of B.zadania) {
    if (z.tB !== null) continue;
    const wolne = B.drony.filter((d) => d.stan === 'dok' || d.stan === 'powrot');
    if (wolne.length < BUDOWA_DROG.naZadanie) break;
    // najbliższe początkowi zadania (remis — niższe id)
    const p0 = z.p[0];
    const odl = (d) => { const P = pozycjaDrona(B, d, T, _p); const q = P || dok(B); return (q[0] - p0[0]) ** 2 + (q[1] - p0[1]) ** 2; };
    wolne.sort((a, b) => odl(a) - odl(b) || a.id - b.id);
    const para = wolne.slice(0, BUDOWA_DROG.naZadanie);
    // obaj startują teraz i dolatują razem: tB = T + najdłuższy lot
    const loty = para.map((d, k) => {
      d.bok = k % 2 ? 1 : -1;
      const P = pozycjaDrona(B, d, T, _p), P0 = P ? [P[0], P[1], P[2]] : dok(B);
      const cel = nadOsia(z, d, 0, [0, 0, 0, 0]);
      return { d, P0, P1: [cel[0], cel[1], cel[2]] };
    });
    const tB = r3(T + Math.max(...loty.map((l) => czasLotu(l.P0, l.P1))));
    for (const l of loty) { l.d.stan = 'lot'; l.d.zad = z.id; l.d.seg = { t0: T, T: r3(tB - T), P0: l.P0, P1: l.P1 }; }
    z.tB = tB; z.drony = para.map((d) => d.id);
    zdarzenia.push({ typ: 'start', id: z.id });
  }
  return zdarzenia;
}

/** Liczby do haków i pomiarów. */
export function liczbyBudowyDrog(B) {
  const dr = { dok: 0, lot: 0, kladzie: 0, powrot: 0 };
  for (const d of B.drony) dr[d.stan]++;
  return { czas: B.czas, zadania: B.zadania.length, czeka: B.zadania.filter((z) => z.tB === null).length, drony: dr };
}

// ------------------------------------------------------------------------------------------------ plan ↔ zadania

/** Odległość punktu od łamanej `p` (2D) i odległość wzdłuż niej: [d², s]. */
function przyLamanej(p, x, y) {
  let best = Infinity, sb = 0, acc = 0;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1e-9, l = Math.sqrt(l2);
    const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2));
    const d = (a[0] + dx * u - x) ** 2 + (a[1] + dy * u - y) ** 2;
    if (d < best) { best = d; sb = acc + u * l; }
    acc += l;
  }
  return [best, sb];
}
/** Wysokość łamanej 3D `p` w odległości `s` od początku. */
function zNaLamanej(p, s) {
  let acc = 0;
  for (let i = 1; i < p.length; i++) {
    const l = Math.sqrt((p[i][0] - p[i - 1][0]) ** 2 + (p[i][1] - p[i - 1][1]) ** 2);
    if (acc + l >= s || i === p.length - 1) { const u = l ? Math.min(1, Math.max(0, (s - acc) / l)) : 0; return p[i - 1][2] + (p[i][2] - p[i - 1][2]) * u; }
    acc += l;
  }
  return p[0][2] || 0;
}

/**
 * DROGA NA ŁAMANEJ: krawędzie planu `st` leżące na łamanej `p` (oba końce i środek bliżej niż `tol` m; łamana 3D — także
 * wysokość końców w 1,5 m) → { os: [[x, y, z]] (krawędzie kolejno wzdłuż łamanej), kr: Set(indeksów), pol } albo null.
 * Polecenie drogi → łamana polecenia; zadanie po kolejnym poleceniu → jego oś (podział na skrzyżowaniu, zmiana klasy).
 */
export function drogaNaLamanej(st, p, tol = 2.5) {
  if (!p || p.length < 2) return null;
  const z3 = p[0].length > 2, lista = [], t2 = tol * tol;
  st.krawedzie.forEach((k, i) => {
    const A = st.wezly[k.a], B = st.wezly[k.b];
    const a = przyLamanej(p, A.x, A.y), b = przyLamanej(p, B.x, B.y), m = przyLamanej(p, (A.x + B.x) / 2, (A.y + B.y) / 2);
    if (a[0] > t2 || b[0] > t2 || m[0] > t2) return;
    if (z3 && (Math.abs(zW(A) - zNaLamanej(p, a[1])) > 1.5 || Math.abs(zW(B) - zNaLamanej(p, b[1])) > 1.5)) return;
    lista.push(a[1] <= b[1] ? { i, A, B, s: a[1] } : { i, A: B, B: A, s: b[1] });
  });
  if (!lista.length) return null;
  lista.sort((q, r) => q.s - r.s || q.i - r.i);
  const os = [];
  for (const q of lista) {
    const ost = os[os.length - 1];
    if (!ost || Math.sqrt((ost[0] - q.A.x) ** 2 + (ost[1] - q.A.y) ** 2) > 0.5) os.push([q.A.x, q.A.y, zW(q.A)]);
    os.push([q.B.x, q.B.y, zW(q.B)]);
  }
  return { os, kr: new Set(lista.map((q) => q.i)), pol: polSzerokosci(st.krawedzie[lista[0].i].klasa) };
}

/**
 * Plan BEZ DRÓG W BUDOWIE (obraz gruntu): krawędzie `usun` (indeksy) wypadają, węzły bez zmian; węzeł styku z jednym
 * ramieniem gotowym i drogą w budowie — `typ: 'brama'`, `brama: 'poziom'` (płaskie ucięcie, jak przy wejściu w pochylnię).
 */
export function stanBezDrog(st, usun) {
  if (!usun || !usun.size) return st;
  const wyb = new Uint16Array(st.wezly.length), inne = new Uint16Array(st.wezly.length);
  const krawedzie = st.krawedzie.filter((k, i) => {
    if (usun.has(i)) { inne[k.a]++; inne[k.b]++; return false; }
    wyb[k.a]++; wyb[k.b]++; return true;
  });
  const wezly = st.wezly.map((w, i) => (wyb[i] === 1 && inne[i] > 0 && !w.brama ? { ...w, typ: 'brama', brama: 'poziom' } : w));
  return { ...st, wezly, krawedzie };
}
