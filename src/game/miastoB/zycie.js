// PALMA NOVA, ŻYCIE NA PROMENADACH I PLAŻACH (czyste: bez three, DOM i okna). Linia promenady wychodzi z rastra (koniec plaży + 12 m), więc palmy,
// latarnie, kioski, wózki i ludzie idą za każdą zatoką, a zmiana projektu niczego nie psuje. Wszystko liczy się raz, przy wczytaniu laguny.
//
// PRZEKRÓJ PROMENADY, metry od końca piasku: 1,5 latarnie · 2,8 ławki · 4,3 palmy w donicach · 6,6–8,8 spacer · 10,3 i 13,7 kolejka alejowa i wózki · 15,2–17,3 spacer ·
// 18–22 kioski, food trucki, kawiarnie, rabaty · 20,6 drugi rząd palm · 24 trawnik · 44 ulica wybrzeża (aleja z wózkami i kabrioletami).
import { czytajWarstwe } from './morzeDane.js';

export const OS_PROMENADY = 12, OS_ULICY = 44, POL_ULICY = 3.9;
/** Nabrzeże Mariny Zero: dwie aleje na ukos do środkowego pomostu i okrągłe place przy pomostach, w planie. Czyta je też rysunek ogrodów (`marina.js`). */
export const MARINA = Object.freeze({ polAlei: 9, aleje: [[20640, 60, 22190, 452], [23860, 60, 22310, 452]], place: [[21300, 318, 58], [22250, 300, 84], [23200, 318, 58]] });
/** Chodnik po obu stronach jezdni [m] i linie, w których wstęga ulicy ma wierzchołki (−1 … 1 całej szerokości). */
export const CHODNIK = 2.1, PASY_JEZDNI = Object.freeze([-1, 0, 1]);
/** Pokład grobli od strony kanału: środek między pasami, rozstaw i wysokość z modelu `grobla_*` (wolne są y −14 … −12 i −25 … −23 modelu). */
const GROBLA = { g: -409 - 18.5 * 1.1245, bok: 5.5 * 1.1245, h: 22.04 };
/** Szpaler palm w donicach na świetlnej podłodze, jak w projekcie: łuk wokół budowli w trzech grupach, między nimi przejścia. `r` — łuk [m], `od`, `do` — kąty [rad] od lotu ku planecie, `grupa` — palm w rzędzie, `przerwa` — ile miejsc wolnych. */
const SZPALERY_PODLOG = Object.freeze({ wir: { r: 624, od: -1.0, do: .3, krok: 6.2, grupa: 26, przerwa: 5 } });
/** Najkrótsza promenada i najkrótsza ulica [m]. */
const MIN_CIAG = 170, MIN_ULICA = 900;
/** Wartość placu, przy której nie rosną już drzewa (0,25), a kostka jeszcze się nie pojawia (0,42). */
const BEZ_DRZEW = 88;
const los = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/** Łamane, na których `F` = 0, z rastra: { p: [[x, g]…], dl: długości narastająco, petla } — wygładzone, z lądem po PRAWEJ stronie biegu w planie (x, g). */
export function warstwice(nx, ny, krok, x0, g0, F, od = 1, koniec = ny - 2) {
  const nast = new Map(), poprz = new Map(), pkt = new Map(), klucz = (i, j, k) => (j * nx + i) * 2 + k;      // krawędź pozioma (0) albo pionowa (1) wychodząca z oczka
  const w0 = new Float32Array(nx), w1 = new Float32Array(nx); let a = w0, b = w1; for (let i = 0; i < nx; i++) a[i] = F(i, od);
  for (let j = od; j < koniec; j++) {
    for (let i = 0; i < nx; i++) b[i] = F(i, j + 1);
    for (let i = 1; i < nx - 2; i++) {
      const f00 = a[i], f10 = a[i + 1], f01 = b[i], f11 = b[i + 1]; if (!(f00 === f00 && f10 === f10 && f01 === f01 && f11 === f11)) continue; const c = (f00 > 0) | (f10 > 0) << 1 | (f11 > 0) << 2 | (f01 > 0) << 3; if (c === 0 || c === 15) continue;
      const K = [klucz(i, j, 0), klucz(i + 1, j, 1), klucz(i, j + 1, 0), klucz(i, j, 1)], P = () => [[i + f00 / (f00 - f10), j], [i + 1, j + f10 / (f10 - f11)], [i + f01 / (f01 - f11), j + 1], [i, j + f00 / (f00 - f01)]];
      // odcinki tak skierowane, że dodatnia strona (ląd) jest zawsze po tej samej ręce
      const T = { 1: [[3, 0]], 2: [[0, 1]], 3: [[3, 1]], 4: [[1, 2]], 5: [[3, 0], [1, 2]], 6: [[0, 2]], 7: [[3, 2]], 8: [[2, 3]], 9: [[2, 0]], 10: [[0, 1], [2, 3]], 11: [[2, 1]], 12: [[1, 3]], 13: [[1, 0]], 14: [[0, 3]] }[c], Q = P();
      for (const [e, f] of T) { nast.set(K[e], K[f]); poprz.set(K[f], K[e]); for (const q of [e, f]) if (!pkt.has(K[q])) pkt.set(K[q], [x0 + Q[q][0] * krok, g0 + Q[q][1] * krok]); }
    }
    [a, b] = [b, a];
  }
  const wyn = [], zrobione = new Set();
  for (const start of nast.keys()) {
    if (zrobione.has(start)) continue; let s = start; while (poprz.has(s) && poprz.get(s) !== start) { s = poprz.get(s); if (s === start) break; } const petla = poprz.has(s); let P = [], q = s; do { zrobione.add(q); P.push(pkt.get(q)); q = nast.get(q); } while (q !== undefined && q !== s && !zrobione.has(q)); if (q !== undefined && !petla) P.push(pkt.get(q)); if (P.length < 6) continue;
    for (let k = 0; k < 5; k++) { const n = P.length, w = P.map((v, i) => { const u = P[petla ? (i + n - 1) % n : Math.max(0, i - 1)], z = P[petla ? (i + 1) % n : Math.min(n - 1, i + 1)]; return !petla && (i === 0 || i === n - 1) ? v : [(u[0] + 2 * v[0] + z[0]) / 4, (u[1] + 2 * v[1] + z[1]) / 4]; }); P = w; }
    if (petla) P.push(P[0]); wyn.push(rowno(P, 8, petla));
  }
  return wyn;
}
/** Łamana przeliczona na równe kroki. */
export function rowno(P, krok, petla = false) {
  const d = [0]; for (let i = 1; i < P.length; i++) d.push(d[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const L = d[d.length - 1], n = Math.max(2, Math.round(L / krok)), w = []; let k = 0;
  for (let i = 0; i <= n; i++) { const s = L * i / n; while (k < d.length - 2 && d[k + 1] < s) k++; const t = (s - d[k]) / (d[k + 1] - d[k] || 1); w.push([P[k][0] + (P[k + 1][0] - P[k][0]) * t, P[k][1] + (P[k + 1][1] - P[k][1]) * t]); } return { p: w, dl: L, krok: L / n, petla };
}
/** Punkt ciągu w drodze `s`, odsunięty o `bok` metrów w stronę lądu (ujemnie — ku wodzie). wy: x, g, tx, tg (kierunek biegu). */
export function naCiagu(c, s, bok, wy) {
  const u = Math.min(c.p.length - 1.001, Math.max(0, s / c.krok)), i = u | 0, f = u - i, a = c.p[i], b = c.p[i + 1], o = c.p[Math.max(0, i - 1)], z = c.p[Math.min(c.p.length - 1, i + 2)]; let tx = (b[0] - o[0]) * (1 - f) + (z[0] - a[0]) * f, tg = (b[1] - o[1]) * (1 - f) + (z[1] - a[1]) * f; const l = Math.sqrt(tx * tx + tg * tg) || 1; tx /= l; tg /= l; wy.x = a[0] + (b[0] - a[0]) * f + tg * bok; wy.g = a[1] + (b[1] - a[1]) * f - tx * bok; wy.tx = tx; wy.tg = tg; return wy;
}

/** Wysokość gruntu tak, jak ją rysuje kafel: dwa trójkąty z przekątną z rogu (0, 0). */
export function wysokoscGruntu(W, x, g) {
  const u = Math.min(W.nx - 1.001, Math.max(0, (x - W.x0) / W.krok)), v = Math.min(W.ny - 1.001, Math.max(0, (g - W.g0) / W.krok)), i = u | 0, j = v | 0, a = u - i, b = v - j, H = W.grunt, k = j * W.nx + i, h0 = H[k], h1 = H[k + W.nx + 1]; return .1 * (a > b ? h0 + (H[k + 1] - h0) * a + (h1 - H[k + 1]) * b : h0 + (H[k + W.nx] - h0) * b + (h1 - H[k + W.nx]) * a);
}

/**
 * Układa wszystko, co stoi. `W` — raster (`brzeg`, `grunt`, `gory` żywe), `plaza` — bajty RG tekstury plaży (szerokość piasku, plac): funkcja
 * maluje w nich ulicę wybrzeża i miejsca bez parasoli, `zajete` — oczka z budowlami i podłogami, `S` — `morze.json: stale`, `przejscie` — wynik
 * `malujPrzejscie` albo null. → { ciagi, jezdnie: [{ p, dl, krok, pol, kind }], meble: Map id → [x, g, h, kąt °, skala][], drzewa: [{ x, g, h, wys, gat, blisko }], trasy }.
 */
export function rozstawZycie({ W, plaza, zajete, S, marina = null, przejscie = null, G = null, podlogi = [] }) {
  const { nx, ny, krok, x0, g0, brzeg, gory } = W, wyn = { ciagi: [], ulice: [], jezdnie: [], meble: new Map(), drzewa: [], trasy: [] }, wy = { x: 0, g: 0, tx: 1, tg: 0 };
  const ind = (x, g) => { const i = Math.round((x - x0) / krok), j = Math.round((g - g0) / krok); return i < 1 || j < 1 || i >= nx - 1 || j >= ny - 1 ? -1 : j * nx + i; };
  // Palma i korona Zapadliska mają własne promenady, plac mariny własny wzór
  const strefa = (x, g) => { const px = x - S.palma[0], pg = g - S.palma[1]; if (px * px + pg * pg < 2790 * 2790) return false; const zx = (x - S.zapad[0]) / S.zapad[2], zg = Math.max(g - S.zapad[1], 0) / S.zapad[3]; if (zx * zx + zg * zg < 1.09 * 1.09) return false; return !(marina && x > marina[0] - 300 && x < marina[1] + 200 && g < 700); };
  const pole = (od) => (i, j) => { const k = j * nx + i, L = brzeg[k]; if (L < -400 || L > 6000 || gory[k] > 96) return NaN; const v = L * .1 - plaza[k * 2] - od; if (v > 90 || v < -90) return v;      // daleko od linii: jej tu nie ma, strefy szkoda liczyć
    const x = x0 + i * krok, g = g0 + j * krok; if (g < 3 || !strefa(x, g) || G && G.odleglosc(x, Math.min(g, 8760)) > -40) return NaN; return v; };
  const j0 = Math.max(1, Math.floor(-g0 / krok));
  wyn.ciagi = warstwice(nx, ny, krok, x0, g0, pole(OS_PROMENADY), j0).filter((c) => c.dl > MIN_CIAG); wyn.ulice = warstwice(nx, ny, krok, x0, g0, pole(OS_ULICY), j0).filter((c) => c.dl > MIN_ULICA && !c.petla);
  const wolne = (x, g, r = 0) => { const k = ind(x, g); if (k < 0 || zajete[k] || gory[k] > 96 || czytajWarstwe(W, brzeg, x, g) < 24) return false; if (r > 6) { for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r]]) { const q = ind(x + a, g + b); if (q < 0 || zajete[q]) return false; } } return true; };
  const naPlacu = (x, g) => { const k = ind(x, g); return k >= 0 && plaza[k * 2 + 1] > 110; }, stawiaj = (id, x, g, kat, skala = 1, dh = 0) => { (wyn.meble.get(id) ?? wyn.meble.set(id, []).get(id)).push([x, g, wysokoscGruntu(W, x, g) + dh, kat, skala]); };
  /** Kąt [°], przy którym przód mebla (−Y) patrzy ku (ex, eg). */
  const przodem = (ex, eg) => Math.atan2(ex, -eg) * 180 / Math.PI, wzdluz = (tx, tg) => Math.atan2(tg, tx) * 180 / Math.PI;
  const maluj = (x, g, pol, kanal, zapas = 26, maks = 255) => { const i0 = Math.max(0, Math.floor((x - pol - zapas - x0) / krok)), i1 = Math.min(nx - 1, Math.ceil((x + pol + zapas - x0) / krok)), jj0 = Math.max(0, Math.floor((g - pol - zapas - g0) / krok)), j1 = Math.min(ny - 1, Math.ceil((g + pol + zapas - g0) / krok)); for (let j = jj0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(x0 + i * krok - x, g0 + j * krok - g), v = Math.min(maks, 255 * Math.min(1, Math.max(0, .5 + (pol - d) / zapas))), k = (j * nx + i) * 2 + kanal; if (v > plaza[k]) plaza[k] = v; } };

  /** Za granicą grunt schodzi pod dawną płytę (h 0): tam jezdnia leży na niej i dochodzi do ulicy ringu. */
  const wysokoscUlicy = (x, g) => Math.max(wysokoscGruntu(W, x, g), .36);
  // ── Ulica wybrzeża ── jezdnię rysuje osobna wstęga (`uliceB.js`), w rastrze zostaje pas bez drzew
  const ulica = (c, pol, kind) => { const Q = []; let T = []; const koniec = () => { if (T.length > 12) Q.push(T); T = []; }; for (let s = 0; s <= c.dl; s += 4) { naCiagu(c, s, 0, wy); if (!wolne(wy.x, wy.g)) { koniec(); continue; } maluj(wy.x, wy.g, pol + 6, 1, 26, BEZ_DRZEW); T.push([wy.x, wy.g]); } koniec(); for (const q of Q) wyn.jezdnie.push({ ...rowno(q, 6), pol, kind }); };
  for (const c of wyn.ulice) ulica(c, POL_ULICY, 0);
  // ── Promenady ──
  wyn.ciagi.forEach((c, nr) => {
    const palma = (s, od, donica) => { naCiagu(c, s, od - OS_PROMENADY, wy); const { x, g, tx, tg } = wy; if (!wolne(x, g)) return false; const n = los(x, g), h = wysokoscGruntu(W, x, g), wys = 11.6 + 6.4 * los(g, x); wyn.drzewa.push({ x, g, h: h + (donica ? .62 : -.1), wys, gat: n < .70 ? 9 : 10, blisko: true, los: n }); if (donica) stawiaj(`donica_${Math.floor(n * 71) % 3}`, x, g, wzdluz(tx, tg) + 30, 1); return true; };
    for (let s = 5; s < c.dl - 4; s += 13.6) { const f = (los(nr, s) - .5) * 2.4; palma(s + f, 4.3, true); palma(s + 6.8 + f, 20.7, false); }
    for (let s = 11.8; s < c.dl - 4; s += 27.2) { naCiagu(c, s, 1.5 - OS_PROMENADY, wy); if (wolne(wy.x, wy.g)) stawiaj('latarnia_b', wy.x, wy.g, 0); naCiagu(c, s + 13.6, 23.0 - OS_PROMENADY, wy); if (wolne(wy.x, wy.g)) stawiaj('latarnia_b', wy.x, wy.g, 0); }
    for (let s = 5 + 6.8; s < c.dl - 4; s += 13.6) { if (los(nr + 3, s) < .30) continue; naCiagu(c, s + 1.9, 2.7 - OS_PROMENADY, wy); if (wolne(wy.x, wy.g)) stawiaj('lawka', wy.x, wy.g, przodem(-wy.tg, wy.tx)); }
    // węzły co 54 m: food trucki, kioski, kawiarnie, fontanny, a między nimi rabaty
    for (let b = 0, s = 34; s < c.dl - 30; s += 54.4, b++) {
      const r = los(nr * 13 + 1, b), at = (ds, od) => naCiagu(c, s + ds, od - OS_PROMENADY, wy), ku = () => przodem(-wy.tg, wy.tx);
      const daj = (id, ds, od, obr = 0, r_ = 0) => { at(ds, od); if (wolne(wy.x, wy.g, r_)) stawiaj(id, wy.x, wy.g, ku() + obr); };
      if (r < .17) { daj(`food_truck_${Math.floor(r * 97) % 3}`, -5, 19.4); daj(`food_truck_${Math.floor(r * 53 + 1) % 3}`, 5.4, 19.4); for (const [i, ds] of [-14.5, -18.6, 15, 19].entries()) daj(`stolik_${(b + i) % 3}`, ds, 18.6 + (i % 2) * 2.4, i * 37); daj(`maszt_${b % 3}`, -11, 22.4); }
      else if (r < .34) { daj(`stragan_b${b % 3}`, -4.4, 19.6); daj(`stragan_b${(b + 1) % 3}`, 4.4, 19.6); daj(`rabata_1`, -13, 21.4); daj(`maszt_${(b + 1) % 3}`, 11, 22.4); }
      else if (r < .50) { for (let i = 0; i < 10; i++) daj(`stolik_${b % 3}`, -13 + (i % 5) * 6.2 + (i > 4 ? 3 : 0), 17.6 + (i > 4 ? 3.8 : 0), i * 41); daj('stragan_b' + (b + 2) % 3, 21, 19.8); daj('zywoplot_1', -18, 18.2); daj('zywoplot_1', -18, 21.8); }
      else if (r < .58) { at(0, 30); if (wolne(wy.x, wy.g, 9)) { maluj(wy.x, wy.g, 9.5, 1, 14); stawiaj('fontanna_0', wy.x, wy.g, 0); for (let i = 0; i < 6; i++) { const f = i * Math.PI / 3 + .3; const qx = wy.x + Math.cos(f) * 8.4, qg = wy.g + Math.sin(f) * 8.4; stawiaj(i % 2 ? 'lawka' : 'zywoplot_1', qx, qg, przodem(-Math.cos(f), -Math.sin(f))); } } }
      else for (let i = 0; i < 4; i++) { daj(i % 2 ? `rabata_${b % 3}` : 'zywoplot_0', -19 + i * 13.4, 22.0); if (los(b, i + nr) < .5) daj(`rabata_${(b + i) % 3}`, -15 + i * 13.4, 29 + 6 * los(b, i)); }
    }
    // plaża: bary pod strzechą, namioty, wieże ratowników i boiska; w ich miejscu nie stoją parasole
    const naPlazy = (id, s, dBrzeg, r, obr = 0, skala = 1) => { naCiagu(c, s, dBrzeg - OS_PROMENADY, wy); const { x, g, tx, tg } = wy, L = czytajWarstwe(W, brzeg, x, g) * .1; if (L < 12 || !wolne(x, g, r)) return; stawiaj(id, x, g, przodem(-tg, tx) + obr, skala, -.05); maluj(x, g, r, 1, 13); };
    for (let b = 0, s = 60; s < c.dl - 40; s += 118, b++) {
      const r = los(nr * 7 + 5, b), k = (naCiagu(c, s, -14 - OS_PROMENADY, wy), ind(wy.x, wy.g)), sz = k < 0 ? 0 : plaza[k * 2]; if (sz < 26) continue;
      if (r < .36) naPlazy('namiot_0', s, -13 - los(b, nr) * Math.min(60, sz * .4), 9.5); else if (r < .50) naPlazy('namiot_1', s, -18 - los(b, nr) * Math.min(50, sz * .3), 12, (los(nr, b) - .5) * 24); else if (r < .66 && sz > 54) naPlazy('siatkowka', s, -24 - los(b, nr) * (sz - 54) * .6, 10, 90 * (b % 2));
      if (los(b, nr + 9) < .42) for (let q = 0, m = 1 + Math.floor(los(nr, b + 4) * 3); q < m; q++) { naCiagu(c, s + 22 + q * 6.5, -5 - los(q, b) * 15 - OS_PROMENADY, wy); const n = los(wy.x, wy.g); if (wolne(wy.x, wy.g) && sz > 40) wyn.drzewa.push({ x: wy.x, g: wy.g, h: wysokoscGruntu(W, wy.x, wy.g) - .15, wys: 10 + 7 * n, gat: 9, blisko: true, los: n }); }
      if (b % 3 === 1) naPlazy('ratownik', s + 52, -sz + 19, 4);
    }
  });
  // ── Nabrzeże mariny ── za mozaiką szpaler palm z ławkami, wzdłuż alej drugi, na placach fontanny i kawiarnie
  if (marina) {
    const wM = (i, j) => { const x = x0 + i * krok, g = g0 + j * krok; return x > marina[0] - 260 && x < marina[1] + 160 && g > 3 && g < 760 ? brzeg[j * nx + i] * .1 - 31 : NaN; }, szpaler = (c, bok, krok_, donice) => { for (let s = 8; s < c.dl - 6; s += krok_) { naCiagu(c, s, bok, wy); const { x, g, tx, tg } = wy; if (!wolne(x, g)) continue; const n = los(x, g); wyn.drzewa.push({ x, g, h: wysokoscGruntu(W, x, g) + (donice ? .62 : -.1), wys: 12.4 + 6 * los(g, x), gat: n < .75 ? 9 : 10, blisko: true, los: n }); if (donice) stawiaj(`donica_${Math.floor(n * 71) % 3}`, x, g, wzdluz(tx, tg), 1); } };
    for (const c of warstwice(nx, ny, krok, x0, g0, wM, j0, Math.min(ny - 2, Math.ceil((790 - g0) / krok))).filter((q) => q.dl > 300)) {
      wyn.ciagi.push(Object.assign(c, { marina: true })); szpaler(c, 23.5, 14, true); szpaler(c, -17, 21, false);
      for (let s = 12; s < c.dl - 8; s += 28) { for (const [ds, b, id] of [[0, 19.6, 'lawka'], [9, 19.6, 'lawka'], [4.5, 20.2, 'latarnia_b'], [18, -14.5, 'latarnia_b']]) { naCiagu(c, s + ds, b, wy); if (wolne(wy.x, wy.g)) stawiaj(id, wy.x, wy.g, przodem(-wy.tg, wy.tx)); } if (los(s, 3) < .30) for (let i = 0; i < 3; i++) { naCiagu(c, s + 10 + i * 5, 11 - (i % 2) * 5, wy); if (wolne(wy.x, wy.g)) stawiaj(`stolik_${i}`, wy.x, wy.g, i * 40); } else if (los(s, 3) < .42) { naCiagu(c, s + 12, 14, wy); if (wolne(wy.x, wy.g)) stawiaj(`food_truck_${Math.floor(s) % 3}`, wy.x, wy.g, przodem(-wy.tg, wy.tx)); } }
    }
    for (const [xa, ga, xb, gb] of MARINA.aleje) { const c = rowno([[xa, ga], [xb, gb]], 8); szpaler(c, -MARINA.polAlei - 1.5, 13.5, false); szpaler(c, MARINA.polAlei + 1.5, 13.5, false); wyn.trasy.push({ rodzaj: 0, c, bok: 1.7 }); wyn.ciagi.push(Object.assign(c, { aleja: true })); for (let s = 14; s < c.dl - 10; s += 27) for (const b of [-7.4, 7.4]) { naCiagu(c, s, b, wy); if (wolne(wy.x, wy.g)) { stawiaj('latarnia_b', wy.x, wy.g, 0); naCiagu(c, s + 9, b, wy); if (wolne(wy.x, wy.g)) stawiaj(los(s, b) < .6 ? 'lawka' : `maszt_${Math.floor(s) % 3}`, wy.x, wy.g, przodem(b > 0 ? -wy.tg : wy.tg, b > 0 ? wy.tx : -wy.tx)); } } }
    for (const [x, g, r] of MARINA.place) { stawiaj('fontanna_1', x, g, 0, r > 70 ? 1.5 : 1.1); for (let i = 0; i < 22; i++) { const f = i * 2 * Math.PI / 22, q = r - 13 - (i % 2) * 6; const px = x + Math.cos(f) * q, pg = g + Math.sin(f) * q; if (wolne(px, pg)) stawiaj(i % 4 === 0 ? `stragan_b${i % 3}` : i % 4 === 2 ? 'zywoplot_1' : `stolik_${i % 3}`, px, pg, przodem(-Math.cos(f), -Math.sin(f))); } for (let i = 0; i < 10; i++) { const f = i * 2 * Math.PI / 10 + .2, q = r * .48; stawiaj(`rabata_${i % 3}`, x + Math.cos(f) * q, g + Math.sin(f) * q, wzdluz(-Math.sin(f), Math.cos(f))); } }
  }
  // ── Szpalery na podłogach ── wysokość z wierzchołków podłogi (grunt pod nią leży 4 m niżej), palma stoi tylko tam, gdzie podłoga jest też dookoła
  for (const q of podlogi) {
    const o = SZPALERY_PODLOG[q.id]; if (!o || !q.V) continue; const V = q.V, [cx, cg] = q.s, dw = o.krok / o.r, jest = (x, g, r) => { let naj = r * r, h = NaN; for (let i = 0; i < V.length; i += 4) { const dx = V[i] - x, dg = V[i + 1] - g, d = dx * dx + dg * dg; if (d < naj) { naj = d; h = V[i + 2]; } } return h; };
    const wPodlodze = (f, r) => [[0, 0], [16, 0], [-16, 0], [0, 16], [0, -16]].every(([a, b]) => { const h = jest(cx + Math.cos(f) * r + a, cg + Math.sin(f) * r + b, 21); return h === h; }), luk = []; for (let f = o.od; f < o.do; f += dw) if (wPodlodze(f, o.r)) luk.push(f);
    luk.forEach((f, k) => { const m = k % (o.grupa + o.przerwa), bok = (m % 3 - 1) * 6.4 + (los(k, 5) - .5) * 2.6, x = cx + Math.cos(f) * (o.r + bok), g = cg + Math.sin(f) * (o.r + bok), h = jest(x, g, 30), n = los(x, g); if (h !== h) return; const kat = f * 180 / Math.PI + 90, daj = (id) => (wyn.meble.get(id) ?? wyn.meble.set(id, []).get(id)).push([x, g, h, kat, 1]); if (m >= o.grupa) { if (m === o.grupa + (o.przerwa >> 1)) daj('latarnia_b'); return; } wyn.drzewa.push({ x, g, h: h + .62, wys: 14.5 + 5.4 * los(g, x), gat: n < .7 ? 9 : 10, blisko: true, los: n }); daj(m % 3 === 1 ? `rabata_${Math.floor(n * 71) % 3}` : `donica_${Math.floor(n * 71) % 3}`); });
  }
  // ── Aleje i place dzielnicy ogrodów ──
  const P = przejscie; if (P) {
    for (const d of P.drzewa) if (wolne(d.x, d.g)) { const n = los(d.x, d.g), palma = d.rodzaj === 'palma'; wyn.drzewa.push({ x: d.x, g: d.g, h: wysokoscGruntu(W, d.x, d.g) - .15, wys: palma ? 11.6 + 5 * n : d.rodzaj === 'kwitnace' ? 6.5 + 3 * n : 10 + 6 * n, gat: palma ? (n < .7 ? 9 : 10) : d.rodzaj === 'kwitnace' ? 8 : n < .6 ? 0 : 14, blisko: palma, los: n }); }
    for (const q of P.place) {
      if (q.rodzaj === 'promenada') { stawiaj('fontanna_1', q.x, q.g, 0); for (let i = 0; i < 8; i++) { const f = i * Math.PI / 4 + .2; stawiaj(i % 2 ? `maszt_${i >> 1 & 1 ? 0 : 2}` : 'lawka', q.x + Math.cos(f) * 17, q.g + Math.sin(f) * 17, przodem(-Math.cos(f), -Math.sin(f))); } } else if (q.rodzaj === 'rondo') { stawiaj(los(q.x, q.g) < .5 ? 'fontanna_0' : 'altana', q.x, q.g, 0); for (let i = 0; i < 5; i++) { const f = i * 1.257; stawiaj('rabata_2', q.x + Math.cos(f) * 8.6, q.g + Math.sin(f) * 8.6, 0); } }
    }
    for (const [nr, a] of [...P.aleje, ...P.ulice].entries()) { const c = rowno(a.p, 8); for (let s = 14 + nr % 9, i = 0; s < c.dl - 8; s += a.nr === undefined ? 29 : 41, i++) { naCiagu(c, s, (i % 2 ? 1 : -1) * (a.pol + 1.6), wy); if (wolne(wy.x, wy.g) && wysokoscGruntu(W, wy.x, wy.g) > 4) stawiaj('latarnia_b', wy.x, wy.g, 0, a.nr === undefined ? 1.15 : .85); } if (a.nr === undefined) for (let s = 40; s < c.dl - 20; s += 74) for (const b of [-1, 1]) { naCiagu(c, s, b * (a.pol + 5.2), wy); if (wolne(wy.x, wy.g) && !naPlacu(wy.x, wy.g) && wysokoscGruntu(W, wy.x, wy.g) > 8) stawiaj(los(s, b) < .5 ? 'zywoplot_0' : `rabata_${Math.floor(s) % 3}`, wy.x, wy.g, wzdluz(wy.tx, wy.tg)); } }
  }
  // ── Trasy pojazdów: 0 — kolejka alejowa i wózki środkiem promenady, 1 — kabriolety i wózki ulicą ──
  for (const c of wyn.ciagi) if (c.dl > 700) wyn.trasy.push({ rodzaj: 0, c, bok: 1.7 }); if (P) for (const a of [...P.aleje, ...P.ulice]) wyn.jezdnie.push({ ...rowno(a.p, 6), pol: a.pol, kind: a.nr === undefined ? 1 : 0 }); for (const c of wyn.jezdnie) if (c.dl > 320) wyn.trasy.push({ rodzaj: 1, c, bok: c.pol * .46 });
  // grobla: pokład modelu (h 22), pasy między mostkiem torowiska a wyspami palm i przy krawędzi od kanału
  if (S.grobla) wyn.trasy.push({ rodzaj: 0, c: { ...rowno([[S.grobla[1] + 60, GROBLA.g], [S.grobla[2] - 80, GROBLA.g]], 8), poklad: GROBLA.h }, bok: GROBLA.bok });
  for (const t of wyn.trasy) t.c.h = Float32Array.from(t.c.p, ([x, g]) => t.c.poklad ?? wysokoscUlicy(x, g) + (t.rodzaj ? .17 : .03));
  for (const c of wyn.jezdnie) c.nad = PASY_JEZDNI.map((v) => { const h = new Float32Array(c.p.length); for (let i = 0; i < h.length; i++) { naCiagu(c, i * c.krok, v * (c.pol + CHODNIK), wy); h[i] = wysokoscUlicy(wy.x, wy.g); } return h; });
  return wyn;
}
