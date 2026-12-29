// City builder — PARKI (czysty JS: przeglądarka i Node; bez three, DOM i Math.random).
//
// Park nie ma płyty. To dane z projektu (`parkiUklady.js`): trawniki, ścieżki i place idą do siatek gruntu miasta, więc kładą się
// na stoku; ławki, lampy i ludzie to zestaw propów, drzewa to gatunki miasta, a kilka modeli `tn-bo-park-*` (altana, staw,
// kawiarnia…) stoi na małych tarasach. Dlatego sto parków nie dodaje ani jednego rysunku ponad to, co rysuje jeden.
//
//   const U = ulozPark(b, { teren, gatunki });   b = { id, rodzaj, x, y, obrot }, teren = `TerenPlanety` albo null
//   U.kawalki   → `grunt.ustawStrefe('park|' + b.id, U.kawalki)`
//   U.propy     → `L.propyStref.set('park|' + b.id, U.propy)` (drzewa mają `rodzina: 'las'`)
//   U.czesci    → rekordy `budynki.zmien` [{ id, model, x, y, obrot, dl, gl, stan }]
//   brylyParku(b, teren) → wpisy `brylyZabudowy`; problemParku(b, teren) → '' albo powód odmowy
//
// Dwa parki obok siebie różnią się projektem i odbiciem. Na stoku wygrywa ten układ, w którym staw leży w dole, a wzgórze u góry.
import { Bufor } from '../cityPlan/grunt/bufor.js';
import { KAWALEK } from '../cityPlan/grunt/gruntMiasta.js';
import { R } from '../cityPlan/grunt/przekroje.js';
import { KATALOG_DRZEW, drzewoGatunku } from '../cityPlan/lasy.js';
import { TOR_KOLEJKI } from './parkiTor.js';
import { PROJEKTY } from './parkiUklady.js';

const { sin, cos, abs, floor, ceil, round, min, max, sqrt, PI, atan2 } = Math, T = 2 * PI;
const z = Object.freeze;

/** Rodzaje parków: działka [m], projekty, wejście z bramą, ilu ludzi mieści naraz i największe nachylenie działki. */
export const PARKI = z({
  'park-maly': z({ nazwa: 'Skwer', dl: 26, gl: 26, projekty: 'skwer', brama: 0, odwiedzajacy: 25, stok: 0.2 }),
  'park-sredni': z({ nazwa: 'Park', dl: 78, gl: 78, projekty: 'sredni', brama: 4.6, odwiedzajacy: 180, stok: 0.14 }),
  'park-duzy': z({ nazwa: 'Duży park', dl: 156, gl: 156, projekty: 'duzy', brama: 6.5, odwiedzajacy: 700, stok: 0.12 }),
  /** `rowny` — cała działka na jednym poziomie (tor stoi na słupach), `ziemi` — ile metrów ziemi wolno pod nią przesunąć. */
  'wesole-miasteczko': z({ nazwa: 'Wesołe miasteczko', dl: 208, gl: 208, projekty: 'lunapark', brama: 0, odwiedzajacy: 1500, rowny: true, ziemi: 14 })
});
/**
 * Modele części i ziemia, którą zajmują [m]: elipsa `rx` × `ry`, pierścień `luk` albo prostokąt `prost` [x0, x1, y0, y1] z wolnym
 * `przejscie` pośrodku (połowa szerokości). `wPowietrzu` — promień tego, co wystaje wysoko nad ziemią (krzesełka na łańcuchach). Oś x modelu biegnie wzdłuż jego frontu.
 */
export const CZESCI = z({
  brama: z({ rx: 4.6, ry: 1.2 }), staw: z({ rx: 18.4, ry: 11.6 }), mostek: z({ rx: 9.5, ry: 2 }), altana: z({ rx: 4.6, ry: 4.6 }), kawiarnia: z({ rx: 7.4, ry: 6 }), zabawa: z({ rx: 6, ry: 4.6 }),
  pergola: z({ rx: 7.7, ry: 7.7, luk: z([5.1, 7.7]) }), kanal: z({ rx: 3, ry: 9.4 }), oranzeria: z({ rx: 13, ry: 6.4 }), 'staw-duzy': z({ rx: 34.5, ry: 21.5 }), 'staw-duzy-l': z({ rx: 34.5, ry: 21.5 }), palmiarnia: z({ rx: 22, ry: 13 }), amfiteatr: z({ rx: 21, ry: 19 }), belweder: z({ rx: 4.4, ry: 4.4 }),
  // kępy kwiatów na rabatach (cztery zestawy barw jak we wzorze gruntu `rabata`); stawia je układ, nie projekt
  'kwiaty-0': z({ rx: 1, ry: 1 }), 'kwiaty-1': z({ rx: 1, ry: 1 }), 'kwiaty-2': z({ rx: 1, ry: 1 }), 'kwiaty-3': z({ rx: 1, ry: 1 }),
  // krzewy: tawuły, hortensje, różaneczniki, trawy ozdobne i mały krzew; też z układu
  'krzewy-0': z({ rx: 1.6, ry: 1.4 }), 'krzewy-1': z({ rx: 1.7, ry: 1.3 }), 'krzewy-2': z({ rx: 1.7, ry: 1.4 }), 'krzewy-3': z({ rx: 1.6, ry: 1.4 }), 'krzewy-4': z({ rx: 0.8, ry: 0.8 }),
  // drzewka w donicach (na place, z projektu) i podesty do leżenia (stawia je układ na największych pustkach trawnika)
  zywoplot: z({ rx: 2, ry: 0.5, prost: z([-2, 2, -0.5, 0.5]) }), 'drzewko-0': z({ rx: 1.5, ry: 1.5 }), 'drzewko-1': z({ rx: 0.8, ry: 0.8 }), 'lezaki-0': z({ rx: 1.8, ry: 1.8 }), 'lezaki-1': z({ rx: 1.9, ry: 1.4 }), 'lezaki-2': z({ rx: 2, ry: 0.8 }),
  // wesołe miasteczko (`tn-bo-lunapark-*`); tor zajmuje ziemię wzdłuż swojego przebiegu (`TOR_KOLEJKI`)
  'lunapark-tor': z({ rx: 104, ry: 104, tor: true }), 'lunapark-stacja': z({ rx: 25, ry: 9.5, prost: z([-23.5, 23.5, -16.8, 6]), przejscie: 7.4 }), 'lunapark-kolo': z({ rx: 18, ry: 10.5, prost: z([-18, 18, -10.4, 10.4]) }), 'lunapark-karuzela': z({ rx: 12.7, ry: 12.7 }),
  'lunapark-lancuch': z({ rx: 6.4, ry: 6.4, wPowietrzu: 12 }), 'lunapark-brama': z({ rx: 22.5, ry: 6, prost: z([-22.5, 22.5, -2, 6]), przejscie: 7.6 }), 'lunapark-stragan-0': z({ rx: 3.2, ry: 3.2 }), 'lunapark-stragan-1': z({ rx: 3.2, ry: 3.2 }), 'lunapark-balony': z({ rx: 0.9, ry: 0.9, wPowietrzu: 1.8 }),
  'lunapark-wieza': z({ rx: 4.9, ry: 4.9 }), 'lunapark-autodrom': z({ rx: 10.2, ry: 10.2 })
});
/** Model → [a, b]: punkt dalej niż a + b · d od środka części na pewno ma do niej więcej niż d (`odCzesci`), więc nie trzeba jej liczyć. */
const ZASIEG = Object.fromEntries(Object.entries(CZESCI).map(([m, C]) => [m, C.luk ? [C.luk[1], 1] : C.prost ? [sqrt(max(C.prost[0] ** 2, C.prost[1] ** 2) + max(C.prost[2] ** 2, C.prost[3] ** 2)), 1.4143] : [max(C.rx, C.ry), max(C.rx, C.ry) / min(C.rx, C.ry)]]));
/** Odległość punktu od ziemi zajętej przez część `q` [m]; ujemna w środku. */
function odCzesci(q, x, y) {
  const C = CZESCI[q.m];
  if (C.tor) return Infinity;
  const c = cos(q.kat), s = sin(q.kat), dx = x - q.x, dy = y - q.y, u = dx * c + dy * s, v = dy * c - dx * s;
  if (C.luk) { const r = sqrt(dx * dx + dy * dy); return max(C.luk[0] - r, r - C.luk[1]); }
  if (C.prost) { const [x0, x1, y0, y1] = C.prost; return max(max(x0 - u, u - x1), max(y0 - v, v - y1), C.przejscie ? C.przejscie - abs(u) : -Infinity); }
  return (sqrt((u / C.rx) ** 2 + (v / C.ry) ** 2) - 1) * min(C.rx, C.ry);
}
/** Model do układu odbitego: ten sam (lustrzany względem swojej osi x) albo bliźniak z dopiskiem `-l`, bo siatki odbić się nie da. */
const lustrzany = (m) => (CZESCI[`${m}-l`] ? `${m}-l` : m);
const plikModelu = (m) => (m.startsWith('lunapark-') ? `tn-bo-${m}` : `tn-bo-park-${m}`);
/** Modele, których używa każdy układ. */
const WSPOLNE = z(['brama', 'kwiaty-0', 'kwiaty-1', 'kwiaty-2', 'kwiaty-3', 'krzewy-0', 'krzewy-1', 'krzewy-2', 'krzewy-3', 'krzewy-4', 'zywoplot', 'lezaki-0', 'lezaki-1', 'lezaki-2']);
const modele = (lista) => z([...new Set([...lista, ...WSPOLNE])].map(plikModelu));
export const MODELE_PARKOW = modele(Object.keys(CZESCI));
/**
 * Pola wpisu `BUDOWLE` (dokładają się do nazwy, kosztu i utrzymania): `obraz: 'park'` mówi stronie, że budowlę rysuje układ, a nie jeden
 * model, `modele` to pliki do wczytania, `wysokosc` [m] najwyższej architektury służy duchowi przy stawianiu.
 */
const WYSOKOSCI = z({ skwer: 5, sredni: 7, duzy: 18, lunapark: 75 });
export const WPISY_PARKOW = z(Object.fromEntries(Object.entries(PARKI).map(([r, k]) => [r, z({
  obraz: 'park', model: null, modele: modele(PROJEKTY[k.projekty].flatMap((p) => p.czesci.flatMap((q) => [q.m, lustrzany(q.m)]))), wysokosc: WYSOKOSCI[k.projekty], dl: k.dl, gl: k.gl, czeka: false
})])));

/** Działka stoi tyle od chodnika [m] (`ODSTEP` w `budowleBudowy.js`): trawnik i ścieżka od frontu wypełniają tę szparę. */
const DO_CHODNIKA = 0.5;
/**
 * Kratka wysokości miasta (`PoleZabudowy`): węzły co 8 m na 8k + 4, między nimi dwuliniowo. Grunt załamuje się na jej liniach, więc
 * wszystko, co leży warstwami, jest cięte po liniach co 4 m (te z kratki i środki oczek); inaczej trawa przebijałaby ścieżki.
 */
const OCZKO = 8, LINIE = 4;
/** Trawa sięga tyle pod brzeg ścieżki, placu i boiska [m]; dalej na stoku jej nie ma. */
const POD_BRZEG = 0.25;
/** Wysokości warstw nad gruntem [m]: co 3 cm. */
const WYS = z({ trawnik: 0.15, sciezka: 0.18, linia: 0.205, kwiaty: 0.215, plac: 0.235, zabawa: 0.25 });
/**
 * WIDOK Z KAMERY BUDOWNICZEGO (46° nad ziemią): korona drzewa o wysokości H zasłania ziemię o `H · dal` za pniem. Każdy punkt alejki, placu
 * i kiosku ma być widoczny z większości stron świata: `ile` — najwyżej z tylu z ośmiu stron wolno go zasłonić, `prosto` — jaka część drzew
 * może zasłaniać patrząc na północ (tak kamera stoi na początku). Alejka pod koronami byłaby ładna z ziemi, ale z góry jej nie widać.
 */
const WIDOK = z({ dal: 0.6, glowna: z({ ile: 2, prosto: 0.12 }), boczna: z({ ile: 4, prosto: 0.35 }), plac: z({ ile: 1, prosto: 0 }), budowla: z({ ile: 2, prosto: 0.15 }), skwer: z({ ile: 3, prosto: 0.5 }) });
/** Promień korony wobec wysokości drzewa. */
const KORONA = z({ topola: 0.12, swierk: 0.2, sosna: 0.26 }), koronaDrzewa = (gat) => KORONA[gat] ?? 0.34;
/** Goły trawnik: od jakiego promienia pustki [m] coś tam staje i ile najwyżej podestów do leżenia. */
const PUSTKI = z({ skwer: z({ od: 2, lezanek: 0 }), sredni: z({ od: 2.4, lezanek: 3 }), duzy: z({ od: 2.6, lezanek: 8 }), lunapark: z({ od: 2.6, lezanek: 5 }) });
const SWIATLO = z({ sciezka: [0.95, 0.7, 0.42], linia: [1.25, 0.82, 0.44], plac: [0.55, 0.42, 0.27], zabawa: [0.3, 0.36, 0.4] });

function h01(z0, a = 0, b = 0, c = 0) {
  let h = Math.imul((z0 | 0) ^ 0x9e3779b1, 0x85ebca77);
  h ^= Math.imul(a | 0, 0xc2b2ae35); h = Math.imul(h ^ (h >>> 15), 0x27d4eb2f);
  h ^= Math.imul(b | 0, 0x165667b1); h = Math.imul(h ^ (h >>> 13), 0x9e3779b1);
  h ^= Math.imul(c | 0, 0x85ebca77); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const r2 = (v) => round(v * 100) / 100, r4 = (v) => round(v * 1e4) / 1e4;
const numer = (b) => { const m = /(\d+)$/.exec(b.id || ''); return m ? +m[1] : 0; };

/** Punkty w oczkach 8 m: pytanie o sąsiadów patrzy na dziewięć oczek, więc promienie sumują się najwyżej do 8 m. */
class Kratka {
  constructor() { this.m = new Map(); }
  klucz(x, y) { return (floor(x / 8) + 64) * 128 + floor(y / 8) + 64; }
  dodaj(p) { const k = this.klucz(p[0], p[1]), l = this.m.get(k); if (l) l.push(p); else this.m.set(k, [p]); }
  /** Czy `test(p)` jest prawdą dla któregoś punktu w pobliżu. */
  jest(x, y, test) { for (let i = -8; i <= 8; i += 8) for (let j = -8; j <= 8; j += 8) { const l = this.m.get(this.klucz(x + i, y + j)); if (l) for (const p of l) if (test(p)) return true; } return false; }
}

// ------------------------------------------------------------------------------------------------ krzywe

/** Gładka krzywa przez punkty (Catmull–Rom) co około `krok` m: [[x, y]…]. */
function krzywa(p, petla, krok = 1.6) {
  const n = p.length, out = [], q = (i) => (petla ? p[((i % n) + n) % n] : i < 0 ? [2 * p[0][0] - p[1][0], 2 * p[0][1] - p[1][1]] : i >= n ? [2 * p[n - 1][0] - p[n - 2][0], 2 * p[n - 1][1] - p[n - 2][1]] : p[i]);
  for (let i = 0; i < (petla ? n : n - 1); i++) {
    const a = q(i - 1), b = q(i), c = q(i + 1), d = q(i + 2), m = max(1, round(sqrt((c[0] - b[0]) ** 2 + (c[1] - b[1]) ** 2) / krok));
    for (let k = 0; k < m; k++) {
      const t = k / m, t2 = t * t, t3 = t2 * t, w = (o) => 0.5 * (2 * b[o] + (c[o] - a[o]) * t + (2 * a[o] - 5 * b[o] + 4 * c[o] - d[o]) * t2 + (3 * b[o] - a[o] - 3 * c[o] + d[o]) * t3);
      out.push([w(0), w(1)]);
    }
  }
  if (!petla) out.push(p[n - 1].slice());
  return out;
}
/** Wielokąt z narożnikami zaokrąglonymi promieniem `r` (projekt geometryczny). */
function zaokraglony(p, r, krok = 1.6) {
  const n = p.length, out = [];
  for (let i = 0; i < n; i++) {
    // zaokrąglenie nie sięga dalej niż połowa boku: na krótkim, ściętym rogu alejka cofałaby się po sobie
    const A = p[(i + n - 1) % n], B = p[i], C = p[(i + 1) % n], u = kier(B, A), v = kier(B, C), a = min(r, odl(A, B) / 2), c = min(r, odl(B, C) / 2), P = [B[0] + u[0] * a, B[1] + u[1] * a], Q = [B[0] + v[0] * c, B[1] + v[1] * c];
    for (let k = i && odl(P, out[out.length - 1]) < 0.05 ? 1 : 0; k <= 5; k++) { const t = k / 5, s = 1 - t; out.push([s * s * P[0] + 2 * s * t * B[0] + t * t * Q[0], s * s * P[1] + 2 * s * t * B[1] + t * t * Q[1]]); }
    const w = kier(C, B), E = [C[0] + w[0] * c, C[1] + w[1] * c], L = odl(Q, E), m = max(1, round(L / krok));
    for (let k = 1; k < m; k++) out.push([Q[0] + (E[0] - Q[0]) * k / m, Q[1] + (E[1] - Q[1]) * k / m]);
  }
  if (odl(out[0], out[out.length - 1]) < 0.05) out.pop();
  return out;
}
const odl = (a, b) => sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2);
const kier = (a, b) => { const d = odl(a, b) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
/** Styczne i droga wzdłuż łamanej. */
function przebieg(P, petla) {
  const n = P.length, S = new Float64Array(n + 1), Tx = [];
  for (let i = 0; i < n; i++) { const a = petla ? P[(i + n - 1) % n] : P[max(0, i - 1)], b = petla ? P[(i + 1) % n] : P[min(n - 1, i + 1)]; Tx.push(kier(a, b)); S[i + 1] = S[i] + (i < n - 1 || petla ? odl(P[i], P[(i + 1) % n]) : 0); }
  return { P, T: Tx, S, L: petla ? S[n] : S[n - 1], petla };
}
/** Numery punktów łamanej, między którymi biegnie prosto (odchyłka do 2 cm, najwyżej 8 m): jeden płat zamiast pięciu. */
function proste({ P, S, petla }) {
  const n = P.length, m = petla ? n : n - 1, out = [0];
  for (let i = 0; i < m;) {
    let j = i + 1;
    for (; j < m && S[j + 1] - S[i] < 8; j++) {
      const A = P[i], C = P[(j + 1) % n], u = kier(A, C); let e = 0; for (let k = i + 1; k <= j; k++) e = max(e, abs((P[k][0] - A[0]) * u[1] - (P[k][1] - A[1]) * u[0]));
      if (e > 0.02) break;
    }
    out.push(i = j);
  }
  return out;
}
/** Punkt i kierunek w metrze `s`. */
function naDrodze(D, s) {
  const { P, T: K, S } = D, n = P.length; let i = 0; while (i < (D.petla ? n : n - 1) - 1 && S[i + 1] < s) i++;
  const j = (i + 1) % n, t = min(1, max(0, (s - S[i]) / ((S[i + 1] - S[i]) || 1))); return { x: P[i][0] + (P[j][0] - P[i][0]) * t, y: P[i][1] + (P[j][1] - P[i][1]) * t, t: K[t < 0.5 ? i : j] };
}
/** Dzieli wypukły wielokąt [[X, Y, s, t]…] w układzie miasta po liniach co `LINIE` m w poprzek osi `o` i oddaje kawałki. */
function potnij(p, o, daj) {
  let lo = Infinity, hi = -Infinity; for (const v of p) { if (v[o] < lo) lo = v[o]; if (v[o] > hi) hi = v[o]; }
  for (let c = (floor(lo / LINIE + 1e-4) + 1) * LINIE; c < hi - 1e-3; c += LINIE) {
    const A = [], C = [];
    for (let i = 0, a = p[p.length - 1]; i < p.length; a = p[i++]) {
      const b = p[i], da = a[o] - c, db = b[o] - c;
      if (da * db < 0) { const [u, v] = da < 0 ? [a, b] : [b, a], t = (c - u[o]) / (v[o] - u[o]), q = [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t, u[2] + (v[2] - u[2]) * t, u[3] + (v[3] - u[3]) * t]; q[o] = c; A.push(q); C.push(q); }
      if (db <= 0) A.push(b); if (db >= 0) C.push(b);
    }
    if (A.length > 2) daj(A); p = C;
  }
  if (p.length > 2) daj(p);
}
/** Dwie strony wypukłego wielokąta [[x, y, …]…] względem prostej a → b: [w lewo, w prawo]; strona bez pola to null. */
function przetnij(p, a, b) {
  const L = [], P = [], ux = b[0] - a[0], uy = b[1] - a[1], od = (v) => ux * (v[1] - a[1]) - uy * (v[0] - a[0]);
  for (let i = 0, q = p[p.length - 1], dq = od(q); i < p.length; i++) {
    const r = p[i], dr = od(r);
    if (dq * dr < 0) { const t = dq / (dq - dr), m = q.map((v, k) => v + (r[k] - v) * t); L.push(m); P.push(m); }
    if (dr >= 0) L.push(r); if (dr <= 0) P.push(r);
    q = r; dq = dr;
  }
  return [poleW(L) > 1e-4 ? L : null, poleW(P) > 1e-4 ? P : null];
}
const poleW = (p) => { let s = 0; for (let i = 2; i < p.length; i++) s += (p[i - 1][0] - p[0][0]) * (p[i][1] - p[0][1]) - (p[i - 1][1] - p[0][1]) * (p[i][0] - p[0][0]); return s / 2; };
const wypukly = (q) => q.every((a, i) => { const b = q[(i + 1) % q.length], c = q[(i + 2) % q.length]; return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 0; });
/** Część wspólna wypukłych wielokątów (oba przeciwnie do zegara) albo null. */
function wspolne(p, q) { for (let i = 0; i < q.length && p; i++) p = przetnij(p, q[i], q[(i + 1) % q.length])[0]; return p; }
/** `p` bez `q`: wypukłe kawałki do `out`. */
function odejmij(p, q, out) {
  if (!wspolne(p, q)) { out.push(p); return; }
  for (let i = 0; i < q.length && p; i++) { const [w, poza] = przetnij(p, q[i], q[(i + 1) % q.length]); if (poza) out.push(poza); p = w; }
}
function wPetli(P, x, y) { let w = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) w = !w; return w; }

// ------------------------------------------------------------------------------------------------ wybór i odbicie projektu

const odbijPunkt = (sx, sy) => ([x, y]) => [x * sx, y * sy];
/** Kąt frontu części (oś −y modelu) i kąt przodu propa (oś +x) po odbiciu. */
const katCzesci = (k, sx, sy) => { let a = k; if (sx < 0) a = -a; if (sy < 0) a = PI - a; return a; };
const katPropa = (k, sx, sy) => { let a = k; if (sx < 0) a = PI - a; if (sy < 0) a = -a; return a; };

function odbij(p, sx, sy) {
  if (sx > 0 && sy > 0) return p;
  const o = odbijPunkt(sx, sy), m = (q) => ({ ...q, x: q.x * sx, y: q.y * sy }), l = (t) => (t || []).map(m);
  return {
    ...p, sciezki: p.sciezki.map((s) => ({ ...s, p: s.p.map(o) })), place: l(p.place), boiska: l(p.boiska).map((q) => ({ ...q, kat: q.kat * sx * sy })),
    czesci: l(p.czesci).map((q) => ({ ...q, m: sx * sy < 0 ? lustrzany(q.m) : q.m, kat: katCzesci(q.kat, sx, sy) })), propy: l(p.propy).map((q) => ({ ...q, kat: katPropa(q.kat, sx, sy) })),
    kwiaty: l(p.kwiaty).map((q) => { if (q.a1 - q.a0 > T - 1e-6) return q; const a = katPropa(q.a0, sx, sy), c = katPropa(q.a1, sx, sy); return sx * sy < 0 ? { ...q, a0: c, a1: c + (q.a1 - q.a0) } : { ...q, a0: a, a1: a + (q.a1 - q.a0) }; }),
    pasy: (p.pasy || []).map((q) => ({ ...q, a: o(q.a), b: o(q.b) })), zywoploty: (p.zywoploty || []).map((s) => ({ ...s, p: s.p.map(o) })), szpalery: (p.szpalery || []).map((s) => ({ ...s, p: s.p.map(o) })), gaje: l(p.gaje), laki: l(p.laki),
    drzewa: (p.drzewa || []).map(([x, y, ...r]) => [x * sx, y * sy, ...r]), wzgorze: p.wzgorze ? m(p.wzgorze) : null, nisko: o(p.nisko), wysoko: o(p.wysoko)
  };
}

const naMiasto = (b, x, y) => { const c = cos(b.obrot), s = sin(b.obrot); return [b.x + x * c - y * s, b.y + x * s + y * c]; };

/** Projekt parku `b` z odbiciem: na stoku ten, w którym staw leży najniżej względem wzgórza, na równym z numeru budowli. */
export function projektParku(b, teren = null) {
  const K = PARKI[b.rodzaj], lista = PROJEKTY[K.projekty], n = numer(b), i0 = n % lista.length, o0 = floor(n / lista.length) % 4;
  if (K.rowny) return { projekt: lista[i0], numer: i0, odbicie: 0 };
  let wybor = [i0, o0];
  if (teren) {
    const S = nachylenieDzialki(b, teren);
    if (S.n > 0.035) {
      let naj = -Infinity;
      lista.forEach((p, i) => { for (let o = 0; o < 4; o++) {
        const sx = o & 1 ? -1 : 1, sy = o & 2 ? -1 : 1, w = ((p.wysoko[0] - p.nisko[0]) * sx * S.gx + (p.wysoko[1] - p.nisko[1]) * sy * S.gy) / K.dl, bonus = (i === i0 ? 0.012 : 0) + (o === o0 ? 0.004 : 0) - (p.osiowy && S.n > 0.05 ? 1 : 0);
        if (w + bonus > naj) { naj = w + bonus; wybor = [i, o]; }
      } });
    }
  }
  const [i, o] = wybor; return { projekt: odbij(lista[i], o & 1 ? -1 : 1, o & 2 ? -1 : 1), numer: i, odbicie: o };
}

/** Średnie nachylenie działki w jej osiach: { gx, gy, n } (ułamki; dodatnie gy — grunt rośnie w głąb działki). */
export function nachylenieDzialki(b, teren) {
  const K = PARKI[b.rodzaj]; let sx = 0, sy = 0, xx = 0;
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const x = i / 4 * K.dl, y = j / 4 * K.gl, h = teren.baza(...naMiasto(b, x, y)); sx += h * x; sy += h * y; xx += x * x; }
  const gx = sx / xx, gy = sy / xx; return { gx, gy, n: sqrt(gx * gx + gy * gy) };
}

/** Poziom równej działki: wysokość drogi przed frontem. */
const poziomDzialki = (b, teren, K) => teren.baza(...naMiasto(b, 0, -K.gl / 2 - 6));

/** Dlaczego park tu nie stanie: '' — stanie. */
export function problemParku(b, teren) {
  if (!teren) return '';
  const K = PARKI[b.rodzaj];
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) if (teren.punkt(...naMiasto(b, (i / 4 - 0.5) * K.dl, (j / 4 - 0.5) * K.gl)).woda < 24) return 'woda: park nie zmieści się na brzegu';
  if (K.rowny) {
    const z0 = poziomDzialki(b, teren, K); let r = 0;
    for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) r = max(r, abs(teren.punkt(...naMiasto(b, (i / 6 - 0.5) * K.dl, (j / 6 - 0.5) * K.gl)).z - z0));
    return r > K.ziemi ? `zbocze: pod wesołym miasteczkiem trzeba by przesunąć ${round(r)} m ziemi, najwięcej ${K.ziemi} m` : '';
  }
  const S = nachylenieDzialki(b, teren);
  return S.n > K.stok ? `za stromo na park: ${round(S.n * 100)}%, najwięcej ${round(K.stok * 100)}%` : '';
}

/** Grunt pod parkiem w kształcie `brylyZabudowy`: jedna bryła, której wysokość w węzłach kratki liczy `gruntParku`. */
export function brylyParku(b, teren) {
  const K = PARKI[b.rodzaj], hx = K.dl / 2, hy = K.gl / 2, r = sqrt(hx * hx + hy * hy), c = cos(b.obrot), s = sin(b.obrot);
  const poziom = teren && K.rowny ? poziomDzialki(b, teren, K) : 0;
  let G = null;
  const wys = K.rowny ? () => poziom : (x, y) => {
    G ||= gruntParku(b, teren);
    const i = floor(x / OCZKO) - G.i0, j = floor(y / OCZKO) - G.j0; return i >= 0 && j >= 0 && i < G.n && j < G.m ? G.H[j * G.n + i] : teren.baza(x, y);
  };
  return [{
    klucz: `p${b.id},${b.rodzaj},${b.x},${b.y},${b.obrot}`, x0: b.x - r, y0: b.y - r, x1: b.x + r, y1: b.y + r,
    odl(x, y) { const dx = x - b.x, dy = y - b.y, u = abs(dx * c + dy * s) - hx, v = abs(dy * c - dx * s) - hy, p = max(u, 0), q = max(v, 0); return sqrt(p * p + q * q) + min(0, max(u, v)); },
    wys: teren ? wys : null
  }];
}

const kluczWezla = (i, j) => (i + 50000) * 100003 + j;
/**
 * Tarasy: ziemia pod modelem jest równa, gdy jeden poziom mają wszystkie węzły kratki wokół niego. Modele, które dzielą choć jeden węzeł
 * albo mają `przy`, stoją na wspólnym tarasie. Zwraca [{ wezly: Set, nazwy, srodki }].
 */
function tarasy(b, projekt) {
  let grupy = [];
  for (const q of projekt.czesci) {
    if (!q.taras) continue;
    const C = CZESCI[q.m], rx = C.rx + 0.4, ry = C.ry + 0.4, kat = b.obrot + q.kat, ct = cos(kat), st = sin(kat), [x, y] = naMiasto(b, q.x, q.y), wezly = new Set();
    const zaznacz = (u, v) => { const i = floor((x + u * ct - v * st) / OCZKO - 0.5), j = floor((y + u * st + v * ct) / OCZKO - 0.5); for (let k = 0; k < 4; k++) wezly.add(kluczWezla(i + (k & 1), j + (k >> 1))); };
    const n = ceil(rx / 3), m = ceil(ry / 3), o = ceil(T * max(rx, ry) / 2);
    for (let i = -n; i <= n; i++) for (let j = -m; j <= m; j++) if ((i / n) ** 2 + (j / m) ** 2 < 1) zaznacz(rx * i / n, ry * j / m);
    for (let i = 0; i < o; i++) zaznacz(rx * cos(T * i / o), ry * sin(T * i / o));
    const g = { wezly, nazwy: [q.m.replace(/-l$/, '')], srodki: [[q.x, q.y]] }, reszta = [];
    for (const d of grupy) {
      let razem = !!q.przy && d.nazwy.includes(q.przy);
      if (!razem) for (const w of g.wezly) if (d.wezly.has(w)) { razem = true; break; }
      if (!razem) { reszta.push(d); continue; }
      for (const w of d.wezly) g.wezly.add(w);
      g.nazwy.push(...d.nazwy); g.srodki.push(...d.srodki);
    }
    reszta.push(g); grupy = reszta;
  }
  return grupy;
}

/** Jak mocno grunt parku trzyma się naturalnego stoku (0 — tylko brzegiem działki). */
const TRZYMA = 0.01;
/** Poniżej tej różnicy wysokości na oczku [m] błona jest zwykła, powyżej sztywnieje, żeby skarpy rozeszły się po całym parku. */
const SZTYWNIEJE = 0.35;
/** Kroki zwykłej błony i wszystkie razem. */
const KROKI_BLONY = z([40, 130]);
const pamiec = new WeakMap();
/**
 * Wysokość ziemi w węzłach kratki pod parkiem: { i0, j0, n, m, H }. Grunt jest jak napięta błona: na brzegu działki trzyma się stoku,
 * tarasy pływają na niej jak sztywne płyty, a taras na `wzgorze` jest podniesiony o jego wysokość (na zboczu mniej, od 10% wcale: widok daje sam stok). Im stromiej, tym błona sztywniejsza, więc
 * różnica poziomów rozkłada się na cały park zamiast na krótkie skarpy. Wynik zależy tylko od `b` i terenu.
 */
function gruntParku(b, teren) {
  let P = pamiec.get(teren); if (!P) pamiec.set(teren, P = new Map());
  const kl = `${b.id},${b.rodzaj},${b.x},${b.y},${b.obrot}`; let G = P.get(kl); if (G) return G;
  const K = PARKI[b.rodzaj], hx = K.dl / 2, hy = K.gl / 2, c = cos(b.obrot), s = sin(b.obrot), ex = hx * abs(c) + hy * abs(s) + OCZKO, ey = hx * abs(s) + hy * abs(c) + OCZKO;
  const i0 = floor((b.x - ex) / OCZKO) - 1, j0 = floor((b.y - ey) / OCZKO) - 1, n = ceil((b.x + ex) / OCZKO) + 1 - i0, m = ceil((b.y + ey) / OCZKO) + 1 - j0, N = n * m;
  const { projekt } = projektParku(b, teren), Wz = projekt.wzgorze, naturalny = new Float64Array(N), H = new Float64Array(N), plyta = new Int16Array(N);
  for (let j = 0, o = 0; j < m; j++) for (let i = 0; i < n; i++, o++) {
    const x = (i + i0 + 0.5) * OCZKO, y = (j + j0 + 0.5) * OCZKO, dx = x - b.x, dy = y - b.y, u = dx * c + dy * s, v = dy * c - dx * s;
    naturalny[o] = H[o] = teren.baza(x, y);
    if (i === 0 || j === 0 || i === n - 1 || j === m - 1 || abs(u) > hx || abs(v) > hy) plyta[o] = -1;
  }
  const plyty = tarasy(b, projekt).map((g, q) => {
    const w = []; for (const k of g.wezly) { const i = round(k / 100003), o = (k - i * 100003 - j0) * n + i - 50000 - i0; w.push(o); plyta[o] = q + 1; }
    const naKopcu = !!Wz && g.srodki.some((r) => odl([Wz.x, Wz.y], r) < 3), brzeg = []; let h = 0;
    for (const o of w) h += naturalny[o] / w.length;
    for (const o of w) for (const d of [-1, 1, -n, n]) if (plyta[o + d] !== q + 1) brzeg.push(o + d);
    const nat = naKopcu ? h + Wz.h * max(0, 1 - nachylenieDzialki(b, teren).n / 0.1) : h; for (const o of w) H[o] = nat;
    return { w, nat, h: nat, brzeg, stoi: naKopcu };
  });
  // nadrelaksacja: najpierw zwykła błona, potem z wagą krawędzi rosnącą z różnicą wysokości; kilkaset węzłów
  const S2 = SZTYWNIEJE * SZTYWNIEJE;
  for (let krok = 0; krok < KROKI_BLONY[1]; krok++) {
    const zwykla = krok < KROKI_BLONY[0], w = zwykla ? 1.6 : 0.85, wt = TRZYMA * (zwykla ? 1 : SZTYWNIEJE), waga = (d) => (zwykla ? 1 : sqrt(d * d + S2));
    for (let j = 1, o = n + 1; j < m - 1; j++, o += 2) for (let i = 1; i < n - 1; i++, o++) if (plyta[o] === 0) {
      const h = H[o], a = H[o - 1] - h, d = H[o + 1] - h, f = H[o - n] - h, g = H[o + n] - h, wa = waga(a), wd = waga(d), wf = waga(f), wg = waga(g);
      H[o] = h + w * (wa * a + wd * d + wf * f + wg * g + wt * (naturalny[o] - h)) / (wa + wd + wf + wg + wt);
    }
    for (const p of plyty) {
      if (p.stoi) continue;
      let sum = wt * p.w.length * (p.nat - p.h), wag = wt * p.w.length; for (const o of p.brzeg) { const d = H[o] - p.h, v = waga(d); sum += v * d; wag += v; }
      p.h += (zwykla ? 1 : w) * sum / wag; for (const o of p.w) H[o] = p.h;
    }
  }
  if (P.size > 200) P.delete(P.keys().next().value);
  P.set(kl, G = { i0, j0, n, m, H }); return G;
}

// ------------------------------------------------------------------------------------------------ układ

/**
 * Cały park: { kawalki, propy, czesci, wejscia: [[x, y]…], odwiedzajacy, nazwa, liczby }. Wynik zależy tylko od `b` i terenu.
 * `gatunki` — katalog drzew (`katalogDrzew(manifest)`), bez niego wymiary zapasowe.
 */
export function ulozPark(b, { teren = null, gatunki = KATALOG_DRZEW } = {}) {
  const K = PARKI[b.rodzaj], hx = K.dl / 2, hy = K.gl / 2, { projekt: p, numer: nr, odbicie } = projektParku(b, teren), Z = Math.imul(numer(b) + 11, 7919) ^ round(b.x * 3 + b.y * 17);
  const B = new Bufor(KAWALEK), ca = cos(b.obrot), sa = sin(b.obrot), W = (x, y) => [b.x + x * ca - y * sa, b.y + x * sa + y * ca];
  const wierzch = (x, y, h, s, t) => { const q = W(x, y); return B.v(q[0], q[1], h, 0, 0, 1, s, t); };
  const zacznij = (x, y, rodzaj, noc, param) => { const q = W(x, y); B.zacznij('grunt', q[0], q[1]).pedzel(rodzaj, noc, param); };
  /** Wypukły płat o rogach [x, y, s, t] na wysokości `h`, pocięty po liniach kratki gruntu. */
  const plat = (rogi, h) => potnij(rogi.map(([x, y, s, t]) => { const q = W(x, y); q.push(s, t); return q; }), 0, (q) => potnij(q, 1, (r) => {
    const a = B.v(r[0][0], r[0][1], h, 0, 0, 1, r[0][2], r[0][3]); let c = B.v(r[1][0], r[1][1], h, 0, 0, 1, r[1][2], r[1][3]);
    for (let i = 2; i < r.length; i++) { const d = B.v(r[i][0], r[i][1], h, 0, 0, 1, r[i][2], r[i][3]); B.t(a, c, d); c = d; }
  }));

  // — trawnik w oczkach 4 m miasta. `dziury` — wypukłe wielokąty [[x, y]…] pod ścieżkami i placami: tam trawy nie ma, więc na zboczu nie
  //   przebije płyt
  const trawnik = (dziury) => {
    const ex = hx * abs(ca) + (hy + 1) * abs(sa), ey = hx * abs(sa) + (hy + 1) * abs(ca), i0 = floor((b.x - ex) / LINIE), j0 = floor((b.y - ey) / LINIE), n = ceil((b.x + ex) / LINIE) - i0, m = ceil((b.y + ey) / LINIE) - j0;
    const oczka = new Array(n * m).fill(null), kon = [[-hx, -hy - DO_CHODNIKA], [hx, -hy - DO_CHODNIKA], [hx, hy], [-hx, hy]].map((q) => W(...q));
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const X = (i0 + i) * LINIE, Y = (j0 + j) * LINIE, q = wspolne([[X, Y], [X + LINIE, Y], [X + LINIE, Y + LINIE], [X, Y + LINIE]], kon); if (q) oczka[j * n + i] = [q];
    }
    for (const d of dziury) {
      const q = d.map(([x, y]) => W(x, y)); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of q) { x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y); }
      for (let j = max(0, floor(y0 / LINIE) - j0); j <= min(m - 1, floor(y1 / LINIE) - j0); j++) for (let i = max(0, floor(x0 / LINIE) - i0); i <= min(n - 1, floor(x1 / LINIE) - i0); i++) {
        const o = oczka[j * n + i]; if (!o || !o.length) continue; const nowe = []; for (const w of o) odejmij(w, q, nowe); oczka[j * n + i] = nowe;
      }
    }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const o = oczka[j * n + i]; if (!o) continue;
      B.zacznij('grunt', (i0 + i + 0.5) * LINIE, (j0 + j + 0.5) * LINIE).pedzel(R.trawnik, null, p.strzyzony ? 1 : 0);
      for (const w of o) { const v = w.map(([X, Y]) => { const dx = X - b.x, dy = Y - b.y; return B.v(X, Y, WYS.trawnik, 0, 0, 1, dx * ca + dy * sa, dy * ca - dx * sa); }); for (let k = 2; k < v.length; k++) B.t(v[0], v[k - 1], v[k]); }
    }
  };
  // — co leży pod placem albo boiskiem, tego nie ma: na zboczu warstwy mają różne trójkąty i niższa przebijałaby wyższą
  const podPlacem = [], pb = POD_BRZEG;
  if (teren && !K.rowny) {
    for (const q of p.place || []) { const n = max(24, round(q.r * 4)); podPlacem.push(Array.from({ length: n }, (_, i) => [q.x + (q.r - pb) * cos(T * i / n), q.y + (q.r - pb) * sin(T * i / n)])); }
    for (const q of p.boiska || []) { const c = cos(q.kat), s = sin(q.kat); podPlacem.push([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const e = u * (q.L / 2 - pb), f = v * (q.W / 2 - pb); return [q.x + e * c - f * s, q.y + e * s + f * c]; })); }
  }
  // — ścieżki: wstęgi z płyt, przy głównej cienkie linie światła wpuszczone w krawędzie
  const wBrzegu = (v, m, od = m) => max(-od, min(m, v));          // ukośny koniec ścieżki nie wychodzi za działkę
  const wstega = (D, od, dokad, h, rodzaj, noc, param) => {
    const n = D.P.length;
    for (let k = 1; k < D.wezly.length; k++) {
      const i = D.wezly[k - 1], j = D.wezly[k] % n, A = D.P[i], C = D.P[j], a = D.T[i], c = D.T[j], s0 = D.S[i], s1 = D.S[D.wezly[k]];
      zacznij(A[0], A[1], rodzaj, noc, param);
      const w = (Q, q, o, s) => [wBrzegu(Q[0] - q[1] * o, hx), wBrzegu(Q[1] + q[0] * o, hy, hy + DO_CHODNIKA), s, o];
      let kawalki = [[w(A, a, od, s0), w(C, c, od, s1), w(C, c, dokad, s1), w(A, a, dokad, s0)]];
      for (const d of podPlacem) { const nowe = []; for (const q of kawalki) odejmij(q, d, nowe); kawalki = nowe; }
      for (const q of kawalki) plat(q, h);
    }
  };
  const doChodnika = (q, i, t) => ((i === 0 || i === t.length - 1) && q[1] < -hy + 0.01 ? [q[0], -hy - DO_CHODNIKA] : q), probki = new Kratka();
  const drogi = p.sciezki.map((s0, i) => {
    const s = s0.petla ? s0 : { ...s0, p: s0.p.map(doChodnika) };
    const D = przebieg(s.ostro ? zaokraglony(s.p, s.ostro) : krzywa(s.p, s.petla), !!s.petla), w = s.szer / 2; let S = s.lampy || 0;
    if (S) S = D.L / max(1, round(D.L / S));
    D.szer = s.szer; D.co = S; D.opis = s; D.wezly = proste(D); for (const q of D.P) probki.dodaj([q[0], q[1], w]);
    wstega(D, -w, w, WYS.sciezka + (i % 3) * 0.006, R.sciezka, S ? [...SWIATLO.sciezka, S] : [0.25, 0.18, 0.11, 20], w + 0.6);
    if (s.linia) for (const k of [-1, 1]) wstega(D, k * (w - 0.2), k * (w - 0.44), WYS.linia, R.swiatlo, [...SWIATLO.linia, 0], 0);
    return D;
  });
  const glowna = drogi.find((d) => d.petla) || null;
  // dalej niż 8 m od ścieżki odległość nie ma już znaczenia
  const odSciezek = (x, y) => { let d = 8; probki.jest(x, y, (q) => { const e = sqrt((q[0] - x) ** 2 + (q[1] - y) ** 2) - q[2]; if (e < d) d = e; return false; }); return d; };
  const odPlacow = (x, y) => {
    let d = Infinity;
    for (const q of p.place || []) d = min(d, sqrt((q.x - x) ** 2 + (q.y - y) ** 2) - q.r);
    for (const q of p.boiska || []) { const c = cos(q.kat), s = sin(q.kat), dx = x - q.x, dy = y - q.y; d = min(d, max(abs(dx * c + dy * s) - q.L / 2, abs(dy * c - dx * s) - q.W / 2)); }
    return d;
  };
  // — kwiaty nie wchodzą na alejki: koło przy ścieżce maleje, a z pierścienia wypadają odcinki, które by na niej leżały
  const naAlejce = (x, y) => odSciezek(x, y) < 0.15 && odPlacow(x, y) > 0, kwiaty = [];
  for (const q of p.kwiaty || []) {
    if (q.r0 === 0) { const r1 = odPlacow(q.x, q.y) < 0 ? q.r1 : min(q.r1, odSciezek(q.x, q.y) - 0.25); if (r1 > 0.7) kwiaty.push({ ...q, r1 }); continue; }
    const n = max(3, round((q.a1 - q.a0) * q.r1 / 1.1)), kat = (i) => q.a0 + (q.a1 - q.a0) * i / n; let od = -1;
    for (let i = 0; i <= n; i++) {
      const wolny = i < n && ![0, 0.5, 1].some((u) => [q.r0, (q.r0 + q.r1) / 2, q.r1].some((r) => naAlejce(q.x + r * cos(kat(i + u)), q.y + r * sin(kat(i + u)))));
      if (wolny && od < 0) od = i; if (!wolny && od >= 0) { if (i - od > 1) kwiaty.push({ ...q, a0: kat(od), a1: kat(i) }); od = -1; }
    }
  }
  const dziury = podPlacem.slice();
  if (teren && !K.rowny) {
    for (const D of drogi) for (let k = 1, n = D.P.length, w = D.szer / 2 - pb; k < D.wezly.length; k++) {
      const i = D.wezly[k - 1], j = D.wezly[k] % n, a = D.T[i], c = D.T[j], A = D.petla || i ? D.P[i] : [D.P[i][0] + a[0] * pb, D.P[i][1] + a[1] * pb], C = D.petla || j < n - 1 ? D.P[j] : [D.P[j][0] - c[0] * pb, D.P[j][1] - c[1] * pb];
      const q = [[A[0] + a[1] * w, A[1] - a[0] * w], [C[0] + c[1] * w, C[1] - c[0] * w], [C[0] - c[1] * w, C[1] + c[0] * w], [A[0] - a[1] * w, A[1] + a[0] * w]];
      if (wypukly(q)) dziury.push(q);                         // na ciasnym zakręcie trawa zostaje pod płytami
    }
  }
  trawnik(dziury);
  // — place, boiska, kwiaty
  const kolo = (x, y, r, rodzaj, h, noc) => {
    const n = max(24, round(r * 4)); zacznij(x, y, rodzaj, noc, r);
    plat(Array.from({ length: n }, (_, i) => { const u = r * cos(T * i / n), v = r * sin(T * i / n); return [x + u, y + v, u, v]; }), h);
  };
  for (const q of p.place || []) { const zab = q.rodzaj === 'plac_zabaw'; kolo(q.x, q.y, q.r, R[q.rodzaj], zab ? WYS.zabawa : WYS.plac, [...(zab ? SWIATLO.zabawa : SWIATLO.plac), -q.r * 1.3]); }
  for (const q of p.boiska || []) {
    const c = cos(q.kat), s = sin(q.kat), w = (u, v) => [q.x + u * c - v * s, q.y + u * s + v * c, u, v];
    zacznij(q.x, q.y, R.boisko, [0.12, 0.14, 0.17, -q.L * 0.6], q.L + q.W / 100);
    plat([w(-q.L / 2, -q.W / 2), w(q.L / 2, -q.W / 2), w(q.L / 2, q.W / 2), w(-q.L / 2, q.W / 2)], WYS.zabawa);
  }
  for (const q of kwiaty) {
    const caly = q.a1 - q.a0 > T - 1e-6, sr = (q.r0 + q.r1) / 2, am = (q.a0 + q.a1) / 2, x0 = caly ? q.x : q.x + sr * cos(am), y0 = caly ? q.y : q.y + sr * sin(am), n = max(3, round((q.a1 - q.a0) * q.r1 / 1.1));
    // promień w `param` mówi wzorowi, gdzie kończy się rabata; wycinek pierścienia dostaje duży, więc jasnej obwódki nie ma
    zacznij(x0, y0, R.rabata, [0.16, 0.12, 0.08, -4], (caly ? round(q.r1 * 10) / 10 : 60) + q.motyw / 100);
    const v = (r, a) => { const x = q.x + r * cos(a), y = q.y + r * sin(a); return [x, y, x - x0, y - y0]; };
    if (q.r0 === 0) plat(Array.from({ length: n * 2 }, (_, i) => v(q.r1, T * i / (2 * n))), WYS.kwiaty);
    else for (let i = 0; i < n; i++) { const a = q.a0 + (q.a1 - q.a0) * i / n, c = q.a0 + (q.a1 - q.a0) * (i + 1) / n; plat([v(q.r0, a), v(q.r1, a), v(q.r1, c), v(q.r0, c)], WYS.kwiaty); }
  }

  for (const q of p.pasy || []) {
    const [x0, y0] = q.a, [x1, y1] = q.b, L = odl(q.a, q.b), t = kier(q.a, q.b), sx = (x0 + x1) / 2, sy = (y0 + y1) / 2, w = q.szer / 2, n = max(1, round(L / 1.6));
    // na placu i alei rabata leży na ich powierzchni
    const v = (o, k) => { const x = x0 + t[0] * k - t[1] * o, y = y0 + t[1] * k + t[0] * o; return [x, y, x - sx, y - sy]; };
    zacznij(sx, sy, R.rabata, [0.16, 0.12, 0.08, -5], 60 + q.motyw / 100);
    plat([v(-w, 0), v(-w, L), v(w, L), v(w, 0)], WYS.plac + 0.02);
  }
  // — pasy kwiatów wzdłuż głównych alej, między lampami, po stronie bez ławki
  /** [środek x, y, połowa długości, punkty brzegów [x, y, x, y]…, zestaw barw] */
  const pasy = (p.pasy || []).map((q) => { const n = 6; return [(q.a[0] + q.b[0]) / 2, (q.a[1] + q.b[1]) / 2, odl(q.a, q.b) / 2, Array.from({ length: n + 1 }, (_, i) => { const x = q.a[0] + (q.b[0] - q.a[0]) * i / n, y = q.a[1] + (q.b[1] - q.a[1]) * i / n; return [x, y, x, y]; }), q.motyw]; }), zajeteWczesniej = (x, y) => { let d = Infinity; for (const q of p.place || []) d = min(d, odl([q.x, q.y], [x, y]) - q.r); for (const q of p.czesci) d = min(d, odCzesci(q, x, y)); return d; };
  const odZywoplotow = (x, y) => { let d = Infinity; for (const { p: [a, c] } of p.zywoploty || []) { const ux = c[0] - a[0], uy = c[1] - a[1], t = max(0, min(1, ((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy))); d = min(d, sqrt((x - a[0] - t * ux) ** 2 + (y - a[1] - t * uy) ** 2)); } return d; };
  drogi.forEach((D, d) => {
    if (!D.opis.linia || !D.co) return;
    const n = round(D.L / D.co), w = D.szer / 2;
    for (let i = 0; i < n; i++) {
      const los = 300 * d + i; if (h01(Z, 71, los) > 0.72) continue;
      const k = h01(Z, 72, los) < 0.5 ? 1 : -1, dl = 5 + 3 * h01(Z, 73, los), s0 = (i + 0.5) * D.co - dl / 2, m = max(3, round(dl / 1.2)), P = [];
      for (let q = 0; q <= m; q++) { const u = naDrodze(D, s0 + dl * q / m), e = sin(PI * min(1, max(0, q / m))), o = w + 0.35, g = 0.45 + 0.85 * sqrt(e); P.push([u.x - u.t[1] * k * o, u.y + u.t[0] * k * o, u.x - u.t[1] * k * (o + g), u.y + u.t[0] * k * (o + g)]); }
      const S = P[m >> 1], sx = (S[0] + S[2]) / 2, sy = (S[1] + S[3]) / 2;
      if (P.some((q) => abs(q[2]) > hx - 0.8 || abs(q[3]) > hy - 0.8 || odZywoplotow(q[2], q[3]) < 0.9 || zajeteWczesniej(q[2], q[3]) < 0.4 || drogi.some((E, e) => e !== d && E.P.some((r) => odl(r, [q[2], q[3]]) < E.szer / 2 + 0.5)))) continue;
      const motyw = floor(h01(Z, 74, los) * 4); pasy.push([sx, sy, dl / 2 + 0.2, P, motyw]);
      zacznij(sx, sy, R.rabata, [0.16, 0.12, 0.08, -5], 60 + motyw / 100);
      for (let q = 0; q < m; q++) { const a = P[q], c = P[q + 1], v = (x, y) => [x, y, x - sx, y - sy]; plat([v(a[0], a[1]), v(c[0], c[1]), v(c[2], c[3]), v(a[2], a[3])], WYS.kwiaty); }
    }
  });

  // — części z Blendera
  const lista = p.czesci.slice();
  if (K.brama) lista.unshift({ m: 'brama', x: 0, y: -hy + 1.8, kat: 0, taras: true });
  // kępy kwiatów: co 1,7 m wzdłuż rabaty, w kole jedna na środku albo wianek
  const kepy = [], kepa1 = (x, y, motyw) => { if (abs(x) < hx - 0.9 && abs(y) < hy - 0.9) kepy.push({ m: `kwiaty-${motyw}`, x, y, kat: T * h01(Z, 91, kepy.length) }); };
  for (const q of kwiaty) {
    if (q.r0 === 0) { kepa1(q.x, q.y, q.motyw); if (q.r1 > 1.9) for (let i = 0; i < 5; i++) kepa1(q.x + (q.r1 - 0.85) * cos(i * T / 5), q.y + (q.r1 - 0.85) * sin(i * T / 5), q.motyw); continue; }
    const r = (q.r0 + q.r1) / 2, n = max(1, round((q.a1 - q.a0) * r / 1.7)); for (let i = 0; i < n; i++) { const a = q.a0 + (q.a1 - q.a0) * (i + 0.5) / n; kepa1(q.x + r * cos(a), q.y + r * sin(a), q.motyw); }
  }
  for (const [, , dl, P, motyw] of pasy) { const n = max(1, round(dl * 2 / 1.8)); for (let i = 0; i < n; i++) { const q = P[round((i + 0.5) / n * (P.length - 1))]; kepa1((q[0] + q[2]) / 2, (q[1] + q[3]) / 2, motyw); } }

  // — zajęta ziemia: odległość od krawędzi ścieżek, placów, boisk i części
  const odRzeczy = (x, y) => {
    let d = min(9, odPlacow(x, y));                            // dalej niż 9 m nikt nie pyta, a dalekie rzeczy odpadają bez liczenia
    for (const q of kwiaty) { const dx = q.x - x, dy = q.y - y, r2 = dx * dx + dy * dy; if (r2 > (d + q.r1) ** 2) continue; const r = sqrt(r2); if (q.a1 - q.a0 > T - 1e-6) { d = min(d, r - q.r1); continue; } let a = atan2(y - q.y, x - q.x) - q.a0; a -= floor(a / T) * T; if (a < q.a1 - q.a0 + 0.12) d = min(d, max(q.r0 - r, r - q.r1)); }
    for (const [sx, sy, pol, P] of pasy) if ((sx - x) ** 2 + (sy - y) ** 2 < (d + pol + 3) ** 2) for (const q of P) d = min(d, sqrt(((q[0] + q[2]) / 2 - x) ** 2 + ((q[1] + q[3]) / 2 - y) ** 2) - 0.85);
    for (const q of lista) { const w = ZASIEG[q.m], g = w[0] + w[1] * max(d, 0), dx = q.x - x, dy = q.y - y; if (dx * dx + dy * dy < g * g) d = min(d, odCzesci(q, x, y)); }
    return d;
  };
  // tor kolejki: niżej niż `h` [m] nad ziemią przeszkadza temu, co ma promień `r`
  const tor = lista.some((q) => CZESCI[q.m].tor) ? TOR_KOLEJKI.os : [];
  const podTorem = (x, y, r, h) => tor.some((q) => q[2] < h + 1.6 && (q[0] - x) ** 2 + (q[1] - y) ** 2 < (r + 2.6) ** 2);
  const propy = [], stoi = new Kratka();
  const wolne = (x, y, r) => !stoi.jest(x, y, (q) => (q[0] - x) ** 2 + (q[1] - y) ** 2 <= (q[2] + r) ** 2);
  const daj = (rodzina, w, x, y, kat, { zz = 0.17, r = 0.5, skala = 1, ziarno = 0 } = {}) => { const [X, Y] = W(x, y); propy.push({ rodzina, wariant: w, x: r2(X), y: r2(Y), z: zz, kat: r4(kat + b.obrot), skala, ziarno }); stoi.dodaj([x, y, r]); };
  const wSrodku = (x, y, m) => abs(x) < hx - m && abs(y) < hy - m;
  for (const q of p.propy || []) daj(q.r, q.w || 0, q.x, q.y, q.kat, { zz: (p.place || []).some((a) => odl([a.x, a.y], [q.x, q.y]) < a.r) ? WYS.zabawa : 0.17, r: q.r === 'fontanna' ? 3.6 : q.r === 'kiosk' ? 2 : 0.7 });

  // — żywopłoty: rząd donic po 4 m, strzyżone krzewy z liśćmi
  const plot = (s) => { const D = przebieg(s.p, false), n = floor(D.L / 4.05); for (let i = 0; i < n; i++) { const q = naDrodze(D, (i + 0.5) * D.L / n); lista.push({ m: 'zywoplot', x: q.x, y: q.y, kat: atan2(q.t[1], q.t[0]) }); for (const u of [-1.3, 0, 1.3]) stoi.dodaj([q.x + q.t[0] * u, q.y + q.t[1] * u, 0.7]); } };
  (p.zywoploty || []).forEach(plot);
  if (K.brama) for (const k of [-1, 1]) plot({ p: [[k * K.brama, -hy + 1.4], [k * (hx - 6), -hy + 1.4]] });

  // — lampy na przemian po obu stronach, przy co drugiej ławka, przy co trzeciej kosz
  let L = 0;
  for (const D of drogi) {
    if (!D.co) continue;
    const n = round(D.L / D.co), w = D.szer / 2;
    for (let i = D.petla ? 0 : 1; i < n; i++, L++) {
      const q = naDrodze(D, i * D.co), k = L & 1 ? 1 : -1, nx_ = -q.t[1] * k, ny_ = q.t[0] * k, x = q.x + nx_ * (w + 0.55), y = q.y + ny_ * (w + 0.55), kat = atan2(-ny_, -nx_);
      if (wSrodku(x, y, 0.6) && odRzeczy(x, y) > 0.3 && odSciezek(x, y) > 0.3 && wolne(x, y, 0.4)) daj('latarnia_halo', 0, x, y, kat, { r: 0.4 });
      const o = 2.3, lx = x + q.t[0] * o, ly = y + q.t[1] * o;
      if (L % 2 === 0 && wSrodku(lx, ly, 1.2) && odRzeczy(lx, ly) > 1 && odSciezek(lx, ly) > 0.3 && wolne(lx, ly, 1)) daj('lawka', 0, lx, ly, kat, { r: 1.1 });
      const kx = x - q.t[0] * 1.3, ky = y - q.t[1] * 1.3; if (L % 3 === 0 && odRzeczy(kx, ky) > 0.4 && odSciezek(kx, ky) > 0.2 && wolne(kx, ky, 0.4)) daj('kosz', 0, kx, ky, kat, { r: 0.4 });
    }
  }

  // — co ma być widać z góry: punkty co kilka metrów z limitem, z ilu stron wolno je zasłonić
  const widoczne = new Kratka(), pokaz = (x, y, k, r = 1.2) => { if (wSrodku(x, y, -1)) widoczne.dodaj([x, y, r, k, 0]); };
  for (const D of drogi) { const k = K.projekty === 'skwer' ? WIDOK.skwer : D.opis.linia || D.szer >= 5 ? WIDOK.glowna : WIDOK.boczna; for (let i = 0, s = -9; i < D.P.length; i++) if (D.S[i] - s > 2.4) { s = D.S[i]; pokaz(D.P[i][0], D.P[i][1], k, D.szer * 0.35); } }
  for (const q of p.place || []) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) pokaz(q.x + i * q.r * 0.6, q.y + j * q.r * 0.6, K.projekty === 'skwer' ? WIDOK.skwer : WIDOK.plac, q.r * 0.25);
  for (const q of lista) {
    const C = CZESCI[q.m]; if (C.tor || /^(brama|zywoplot|drzewko)/.test(q.m) || K.projekty === 'skwer') continue;
    if (/stragan|balony/.test(q.m)) { pokaz(q.x, q.y, WIDOK.plac, 2); continue; }
    const c = cos(q.kat), s = sin(q.kat); for (const [u, v] of [[0, 0], [0.55, 0], [-0.55, 0], [0, 0.55], [0, -0.55]]) pokaz(q.x + u * C.rx * c - v * C.ry * s, q.y + u * C.rx * s + v * C.ry * c, WIDOK.budowla, min(C.rx, C.ry) * 0.25);
  }
  const STRONY = Array.from({ length: 8 }, (_, a) => { const k = PI / 2 + a * PI / 4 - b.obrot; return [cos(k), sin(k)]; });     // 0 — kamera patrzy na północ
  /** Czy drzewo o wysokości `H` w (x, y) nie zasłania za dużo; `sadz` — zapisuje to, co zasłoniło. */
  const nieZaslania = (x, y, H, gat, los) => {
    const r = H * koronaDrzewa(gat), trafione = []; let ok = true;
    for (let a = 0; a < 8 && ok; a++) {
      const X = x + STRONY[a][0] * H * WIDOK.dal, Y = y + STRONY[a][1] * H * WIDOK.dal;
      widoczne.jest(X, Y, (t) => {
        const dx = t[0] - X, dy = t[1] - Y, w = (dx * STRONY[a][0] + dy * STRONY[a][1]) / 1.39, q = dy * STRONY[a][0] - dx * STRONY[a][1];
        if (w * w + q * q > (r + t[2] * 0.5) ** 2) return false;
        if (a === 0 && t[3].prosto <= h01(Z, 61, los)) { ok = false; return true; }
        trafione.push(t); return false;
      });
    }
    if (!ok) return false;
    for (const t of trafione) t[4]++;
    if (trafione.some((t) => t[4] > t[3].ile)) { for (const t of trafione) t[4]--; return false; }
    return true;
  };

  // — drzewa
  const pnie = [], wPoblizu = new Kratka();
  const sadz = (gat, x, y, { w = 0, los = pnie.length, odSc = 1.5, odRz = 1.3, luz = 0.62, sila = 1 } = {}) => {
    if (!wSrodku(x, y, 1.4)) return false;
    const niski = gat === 'krzew' || gat === 'podszyt', hA = h01(Z, 21, los), hB = h01(Z, 22, los);
    const D = drzewoGatunku(gatunki, gat, w ? (w - 0.5) / gatunki.wg[gat].wpisy.length : hA, hB, undefined, niski ? Infinity : 5.6), r = gatunki.wpisy[D.wpis].rKorony * D.skala * sila;
    if (odSciezek(x, y) < (niski ? r * 0.75 + 0.15 : odSc)) return false;
    if (wPoblizu.jest(x, y, (t) => (t[0] - x) ** 2 + (t[1] - y) ** 2 < (niski || t[3] ? (niski && t[3] ? 0.9 * (r + t[2]) : 1.7) : luz * (r + t[2])) ** 2)) return false;
    if (!wolne(x, y, niski ? r * 0.7 : 0.6) || odRzeczy(x, y) < (niski ? r * 0.8 : odRz)) return false;
    if (tor.length && podTorem(x, y, niski ? 0.8 : r, niski ? 2.8 : gatunki.wpisy[D.wpis].wysokosc * D.skala * sila)) return false;
    if (!niski && !nieZaslania(x, y, gatunki.wpisy[D.wpis].wysokosc * D.skala * sila, gat, los)) return sila > 0.9 && sadz(gat, x, y, { w, los, odSc, odRz, luz, sila: 0.55 });
    const t = [x, y, r, niski]; pnie.push(t); wPoblizu.dodaj(t); const [X, Y] = W(x, y), zi = r4(h01(Z, 23, los));
    propy.push({ rodzina: 'las', gatunek: D.gatunek, wariant: D.wariant, x: r2(X), y: r2(Y), z: 0.1, kat: r4(zi * T), skala: r4(D.skala * sila), ziarno: zi }); return true;
  };
  (p.drzewa || []).forEach(([x, y, g, w], i) => { if (g !== 'krzew') sadz(g, x, y, { w, los: 900 + i, odSc: 0.9, odRz: 0.4 }); });
  (p.szpalery || []).forEach((s, k) => { const D = przebieg(s.p, false), n = max(1, round(D.L / s.co)); for (let i = 0; i <= n; i++) { const q = naDrodze(D, i * D.L / n); sadz(s.gatunek, q.x, q.y, { w: 1, los: 700 + k * 50, odSc: 0.6, odRz: 0.4, luz: 0.3, sila: 0.8 }); } });
  const krok = 4.4, mx = floor(hx / krok), my = floor(hy / krok), G = p.gatunki, wg = (h) => G[h < 0.5 ? 0 : h < 0.8 ? min(1, G.length - 1) : min(G.length - 1, 2 + floor((h - 0.8) * 5 * (G.length - 2)))];
  const kepa = (x, y) => { const u = x / 13 + 50, v = y / 13 + 50, i = floor(u), j = floor(v), f = u - i, g = v - j, F = f * f * (3 - 2 * f), H = g * g * (3 - 2 * g), w = (a, c) => h01(Z, 81, i + a, j + c); return (w(0, 0) * (1 - F) + w(1, 0) * F) * (1 - H) + (w(0, 1) * (1 - F) + w(1, 1) * F) * H; };
  const dziko = p.dziko ?? 1, dzikoTu = (x, y) => (p.dziko && min(hx - abs(x), hy - abs(y)) < 15 ? 0.85 : dziko), poza = (x, y) => (glowna ? !wPetli(glowna.P, x, y) : true);
  for (let przebiegi = 0; przebiegi < 2; przebiegi++) for (let j = -my; j <= my; j++) for (let i = -mx; i <= mx; i++) {
    const los = 2000 + (j + 40) * 90 + i + 40 + przebiegi * 9000, x = (i + (h01(Z, 31, los) - 0.5) * 0.9 + (przebiegi ? 0.5 : 0)) * krok, y = (j + (h01(Z, 32, los) - 0.5) * 0.9 + (przebiegi ? 0.5 : 0)) * krok;
    const gaj = (p.gaje || []).find((g) => ((x - g.x) / g.rx) ** 2 + ((y - g.y) / g.ry) ** 2 < 1);
    const laka = (p.laki || []).some((q) => (q.x - x) ** 2 + (q.y - y) ** 2 < q.r * q.r);
    if (gaj ? h01(Z, 33, los) > gaj.gesto : K.projekty === 'skwer' || laka || h01(Z, 35, los) > dzikoTu(x, y) || (!poza(x, y) && (p.strzyzony || kepa(x, y) < 0.56 || h01(Z, 33, los) > 0.55))) continue;
    sadz(gaj ? gaj.gatunki[floor(h01(Z, 34, los) * gaj.gatunki.length)] : wg(h01(Z, 34, los)), x, y, { los, odSc: 1.7, odRz: 1.8 });
  }
  // — krzewy: ściana zieleni przy granicy działki, kępy między drzewami i przy alejkach, na łąkach rzadko. Sąsiedzi są jednego gatunku,
  //   bo gatunek wybiera oczko 9 m; gdzie duża kępa się nie mieści, staje mały krzew.
  const krzewy = [];
  const krzak = (x, y, m, los) => {
    const r = CZESCI[m].rx;
    if (!wSrodku(x, y, r * 0.75) || odSciezek(x, y) < r * 0.85 + 0.15 || odRzeczy(x, y) < r * 0.9 || !wolne(x, y, r * 0.8)) return false;
    if (wPoblizu.jest(x, y, (t) => (t[0] - x) ** 2 + (t[1] - y) ** 2 < (t[3] ? 0.84 * (r + t[2]) : r * 0.5 + 0.35) ** 2) || (tor.length && podTorem(x, y, r, 2))) return false;
    const t = [x, y, r, true]; pnie.push(t); wPoblizu.dodaj(t); stoi.dodaj([x, y, r * 0.8]); krzewy.push({ m, x, y, kat: T * h01(Z, 46, los) }); return true;
  };
  (p.drzewa || []).forEach(([x, y, g, w], i) => { if (g === 'krzew') krzak(x, y, `krzewy-${((w || 1) - 1) % 4}`, 900 + i); });
  const kk = 2.6, kx = floor(hx / kk), ky = floor(hy / kk);
  for (let j = -ky; j <= ky; j++) for (let i = -kx; i <= kx; i++) {
    const los = 40000 + (j + 80) * 180 + i + 80, x = (i + (h01(Z, 41, los) - 0.5) * 0.8) * kk, y = (j + (h01(Z, 42, los) - 0.5) * 0.8) * kk, brzeg = min(hx - abs(x), hy - abs(y)), p0 = h01(Z, 43, los);
    if (p0 >= (brzeg < 4.4 ? 0.72 : (poza(x, y) ? 0.24 : kepa(x, y) > 0.55 ? 0.3 : 0.12) * dziko)) continue;
    if (brzeg >= 4.4 && p0 >= 0.03 && !poza(x, y) && kepa(x, y) <= 0.55 && odSciezek(x, y) > 3) continue;       // na otwartej łące tylko przy alejce
    const gat = h01(Z, 44, los) < 0.75 ? h01(Z, 45, floor(x / 9) + 50, floor(y / 9) + 50) : h01(Z, 47, los);
    if (!krzak(x, y, `krzewy-${floor(gat * 4)}`, los)) krzak(x, y, 'krzewy-4', los);
  }

  // — NAJWIĘKSZE PUSTKI NA TRAWIE, od największej: podest do leżenia, kępa trzech krzewów albo koło kwiatów. Wszystko jest niskie, więc niczego nie
  //   zasłania, a po przerzedzeniu drzew nie zostaje goły trawnik. W parku strzyżonym to samo staje po obu stronach osi.
  const lezanki = [], pustka = PUSTKI[K.projekty], punkty = [];
  const luzno = (x, y) => {
    let d = min(odSciezek(x, y), hx - abs(x), hy - abs(y)); if (d < pustka.od) return 0; d = min(d, odRzeczy(x, y)); if (d < pustka.od) return 0;
    wPoblizu.jest(x, y, (t) => { d = min(d, sqrt((t[0] - x) ** 2 + (t[1] - y) ** 2) - (t[3] ? t[2] : t[2] * 0.7)); return d < pustka.od; }); if (d < pustka.od) return 0;
    stoi.jest(x, y, (t) => { d = min(d, sqrt((t[0] - x) ** 2 + (t[1] - y) ** 2) - t[2]); return d < pustka.od; }); return d < pustka.od || (tor.length && podTorem(x, y, 2, 3)) ? 0 : d;
  };
  for (let s = 2, y = 1 - hy; y < hy; y += s) for (let x = p.strzyzony ? 1 : 1 - hx; x < hx; x += s) { const d = luzno(x, y); if (d) punkty.push([x, y, d]); }
  const zajmij = (x, y, r) => { for (const q of punkty) if (q[2]) { q[2] = min(q[2], sqrt((q[0] - x) ** 2 + (q[1] - y) ** 2) - r); if (q[2] < pustka.od) q[2] = 0; } };
  for (let k = 0; k < 90; k++) {
    let q = null; for (const w of punkty) if (w[2] && (!q || w[2] > q[2])) q = w;
    if (!q) break;
    const [x, y, d] = q, los = 60000 + k * 7, co = h01(Z, 101, los), kat = T * h01(Z, 102, los), w = p.strzyzony ? [1, -1] : [1]; q[2] = 0;
    if (d > 3.3 && lezanki.length < pustka.lezanek && !poza(x, y) && co < 0.7) {
      const m = `lezaki-${floor(h01(Z, 103, los) * 3)}`; for (const s of w) { lista.push({ m, x: s * x, y, kat: s * kat }); lezanki.push([s * x, y]); stoi.dodaj([s * x, y, 2]); } zajmij(x, y, 2.6);
    } else if (co < 0.8 || odSciezek(x, y) > 5) {              // kępa krzewów jednego gatunku z trawami; kwiaty tylko przy alejce, bo rozsypane po trawie wyglądają jak konfetti
      const m = floor(h01(Z, 104, los) * 4), duza = d > 4.4, R = duza ? 2.95 : min(d - 1.2, 1.9), n = duza ? 4 : 3; let ile = 0;
      for (const s of w) for (let i = duza ? -1 : 0; i < n; i++) {   // duża: jeden krzew w środku, cztery dookoła, bez równego wianka
        const a = kat + (i + 0.5 * (h01(Z, 106, los + i) - 0.5)) * T / n, r = i < 0 ? 0 : R * (1 + 0.22 * h01(Z, 107, los + i)); if (krzak(s * (x + r * cos(a)), y + r * sin(a), `krzewy-${i === 1 && m < 3 ? 3 : m}`, los + i + 1)) ile++;
      }
      if (ile) zajmij(x, y, R + 1.4);
    } else {
      const r = min(d - 0.6, 1.9), motyw = floor(h01(Z, 105, los) * 4), n = 24;
      for (const s of w) {
        zacznij(s * x, y, R.rabata, [0.16, 0.12, 0.08, -4], round(r * 10) / 10 + motyw / 100); plat(Array.from({ length: n }, (_, i) => { const u = r * cos(T * i / n), v = r * sin(T * i / n); return [s * x + u, y + v, u, v]; }), WYS.kwiaty);
        kepa1(s * x, y, motyw); if (r > 1.6) for (let i = 0; i < 4; i++) kepa1(s * x + (r - 0.8) * cos(i * T / 4), y + (r - 0.8) * sin(i * T / 4), motyw); stoi.dodaj([s * x, y, r]);
      }
      zajmij(x, y, r);
    }
  }
  const czesci = [...lista, ...kepy, ...krzewy].map((q, i) => { const [x, y] = W(q.x, q.y); return { id: `${b.id}/${i}`, model: plikModelu(q.m), x: r2(x), y: r2(y), obrot: +(b.obrot + q.kat).toFixed(5), dl: CZESCI[q.m].rx * 2, gl: CZESCI[q.m].ry * 2, stan: 0, budowla: b.rodzaj }; });

  // — ludzie: na ścieżkach, placach i na trawie
  const czlowiek = (x, y, kat, zz, los) => { if (wolne(x, y, 0.35) && !(tor.length && podTorem(x, y, 0, 2.2))) daj('czlowiek', 1 + floor(h01(Z, 51, los) * 4), x, y, kat, { zz, r: 0.4, ziarno: r4(h01(Z, 52, los)) }); };
  const tlum = p.tlum ?? 1;
  drogi.forEach((D, d) => { const n = max(1, round(D.L / 8 * tlum * max(1, D.szer / 7))); for (let i = 0; i < n; i++) { const los = 100 * d + i, q = naDrodze(D, (i + h01(Z, 53, los)) * D.L / n), o = (h01(Z, 54, los) - 0.5) * (D.szer - 1), k = h01(Z, 55, los) < 0.5 ? 0 : PI, x = q.x - q.t[1] * o, y = q.y + q.t[0] * o; if (wSrodku(x, y, 0.5) && odRzeczy(x, y) > 0.3) czlowiek(x, y, atan2(q.t[1], q.t[0]) + k, WYS.sciezka, los); } });
  (p.place || []).forEach((q, d) => { const n = round(q.r * 0.7 * tlum); for (let i = 0; i < n; i++) { const los = 5000 + 50 * d + i, a = T * h01(Z, 56, los), r = q.r * (0.55 + 0.38 * h01(Z, 57, los)), x = q.x + r * cos(a), y = q.y + r * sin(a); czlowiek(x, y, T * h01(Z, 58, los), WYS.plac, los); } });
  (p.laki || []).forEach((q, d) => { const n = round(q.r * 1.1); for (let i = 0; i < n; i++) { const los = 6000 + 50 * d + i, a = T * h01(Z, 59, los), r = q.r * sqrt(h01(Z, 60, los)); czlowiek(q.x + r * cos(a), q.y + r * sin(a), T * h01(Z, 61, los), WYS.trawnik, los); } });
  lezanki.forEach(([x0, y0], d) => { for (let i = 0; i < 2; i++) { const los = 8000 + 10 * d + i, a = T * h01(Z, 65, los), r = 2.4 + 0.6 * h01(Z, 66, los); czlowiek(x0 + r * cos(a), y0 + r * sin(a), a + PI, WYS.trawnik, los); } });
  for (const q of p.boiska || []) for (let i = 0; i < 8; i++) { const los = 7000 + i, u = (h01(Z, 62, los) - 0.5) * q.L * 0.8, v = (h01(Z, 63, los) - 0.5) * q.W * 0.8; czlowiek(q.x + u * cos(q.kat) - v * sin(q.kat), q.y + u * sin(q.kat) + v * cos(q.kat), T * h01(Z, 64, los), WYS.zabawa, los); }

  const kawalki = B.wynik(), wejscia = [[0, -hy], [hx, 0], [0, hy], [-hx, 0]].map(([x, y]) => W(x, y).map(r2));
  return { nazwa: p.nazwa, numer: nr, odbicie, kawalki, propy, czesci, wejscia, odwiedzajacy: K.odwiedzajacy, liczby: { trojkaty: B.trojkaty, drzewa: pnie.length - krzewy.length, krzewy: krzewy.length, propy: propy.length - pnie.length + krzewy.length, czesci: czesci.length, sciezek: round(drogi.reduce((s, D) => s + D.L, 0)) } };
}
