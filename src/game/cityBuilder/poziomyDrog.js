// City builder — POZIOMY DRÓG: mosty, pochylnie i tunele rysowane zwykłym narzędziem drogi (słowa użytkownika
// 2026-12-08: „m wyzej n nizej.”, „maks pochylenie - zeby nie robic za stromo”). Czysty JS (przeglądarka i Node), bez
// three, DOM i Math.random.
//
// Zasady (rozstrzygnięcia sesji, nie decyzje użytkownika):
//  - WYSOKOŚĆ należy do WĘZŁA: `w.z` [m] (brak = 0 — grunt; zapis bez pola, więc miasto bez poziomów jest bit w bit
//    takie jak przed poziomami). Końce rysowanego odcinka stoją na POZIOMACH co `POZIOMY.krok` m (−2…+3); węzły
//    w środku odcinka (wierzchołki łuku, krzywej, przecięcia) mają wysokość z liniowego przebiegu po długości.
//    Krawędź między węzłami o różnej wysokości to POCHYLNIA (liniowo po długości).
//  - RODZAJ krawędzi (`rodzajKrawedzi`): 0 — droga w gruncie (oba końce z = 0, rysuje ją `gruntMiasta` jak dotąd),
//    1 — most, pochylnia albo wykop zjazdu (rysuje ją obraz poziomów; zajmuje teren jak droga), 2 — TUNEL w pełni pod
//    ziemią (oba końce ≤ −`przeswit`: strop pod gruntem — nie zajmuje niczego, nad nim stoją strefy, budynki, drogi).
//  - Drogi na RÓŻNYCH wysokościach się nie łączą (przejazd bez węzła); na tej samej — zwykłe reguły połączeń, także na
//    poziomie mostu. Skrzyżowanie (węzeł ≥ 3 ramion) tylko na pełnym poziomie; przecięcie z pochylnią i różnica
//    wysokości mniejsza niż prześwit — blokada z komunikatem (`problemyPoziomow`).
//  - NACHYLENIE pochylni ≤ `NACHYLENIE[klasa]` (dojazd i ulica 8%, aleja i arteria 6%).
import { przeciecie, rzutNaOdcinek } from '../cityPlan/geometria.js';
import { polSzerokosci } from './katalogBudowy.js';

/**
 * Poziomy dróg: `krok` — wysokość poziomu [m], `min` / `max` — zakres poziomów, `przeswit` — najmniejsza różnica
 * wysokości nawierzchni dróg, które się mijają (skrajnia 4,2 m + płyta 1,3 m) i głębokość, od której tunel jest w pełni
 * pod ziemią, `tol` — te same wysokości (łączą się), `nasyp` — wysokość, poniżej której pochylnia stoi na nasypie
 * w murach (wyżej — płyta na filarach), `plyta` — grubość płyty mostu, `skrajnia` — wysokość wlotu tunelu,
 * `rozstawFilarow` [m], `bariera` — wysokość bariery mostu [m], `dzwigar` — dźwigar krawędziowy pod płytą (lico) [m].
 */
export const POZIOMY = Object.freeze({
  krok: 6, min: -2, max: 3, przeswit: 5.5, skrajnia: 4.2, tol: 0.5, nasyp: 2.5, plyta: 1.3, rozstawFilarow: 36,
  bariera: 1.1, dzwigar: 1.2
});
/** Największe nachylenie pochylni wg klasy drogi (ułamek). */
export const NACHYLENIE = Object.freeze({ dojazd: 0.08, ulica: 0.08, aleja: 0.06, arteria: 0.06 });

const r2 = (v) => Math.round(v * 100) / 100;

/** Wysokość węzła [m]. */
export const zW = (w) => w.z || 0;
/** Wysokość poziomu `p` [m]. */
export const zPoziomu = (p) => p * POZIOMY.krok;
/** Poziom wysokości `z` (liczba całkowita) albo null, gdy `z` leży między poziomami. */
export function poziomZ(z) {
  const p = Math.round(z / POZIOMY.krok);
  return Math.abs(z - p * POZIOMY.krok) < 0.01 ? p : null;
}
/** Nachylenie dozwolone dla klasy. */
export const nachylenieKlasy = (klasa) => NACHYLENIE[klasa] ?? 0.08;
/** Najkrótsza pochylnia na zmianę wysokości `dz` [m] klasą `klasa` [m]. */
export const dlugoscZmiany = (dz, klasa) => Math.abs(dz) / nachylenieKlasy(klasa);

/** Rodzaj krawędzi `k` (stan albo graf: `wezly`): 0 — grunt, 1 — most / pochylnia / wykop, 2 — tunel pod ziemią. */
export function rodzajKrawedzi(wezly, k) {
  const za = zW(wezly[k.a]), zb = zW(wezly[k.b]);
  if (za === 0 && zb === 0) return 0;
  return Math.max(za, zb) <= -POZIOMY.przeswit + 1e-6 ? 2 : 1;
}
/** Czy stan ma jakikolwiek węzeł poza gruntem. */
export function maPoziomy(stan) {
  for (const w of stan.wezly) if (w.z) return true;
  return false;
}
/** Wysokość na krawędzi `k` w parametrze t (a → b). */
export function zNaKrawedzi(wezly, k, t) {
  const za = zW(wezly[k.a]), zb = zW(wezly[k.b]);
  return za + (zb - za) * t;
}
/** Wysokości punktów łamanej z liniowego przebiegu po długości od `zA` do `zB` (płasko na `s0` m od początku i `s1` m przed końcem). */
export function zLamanej(pts, zA, zB, s0 = 0, s1 = 0) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = cum[cum.length - 1], a = s0, b = Math.max(a, L - s1);
  return cum.map((s, i) => {
    if (i === 0) return zA;
    if (i === pts.length - 1) return zB;
    const u = b - a > 1e-9 ? Math.max(0, Math.min(1, (s - a) / (b - a))) : s >= a ? 1 : 0;
    return r2(zA + (zB - zA) * u);
  });
}

// ------------------------------------------------------------------------------------------------ widoki stanu

const pamiecWidokow = new WeakMap();
function wPamieci(stan, nazwa, fn) {
  let m = pamiecWidokow.get(stan.krawedzie);
  if (!m || m.wezly !== stan.wezly) { m = { wezly: stan.wezly }; pamiecWidokow.set(stan.krawedzie, m); }
  if (!m[nazwa]) m[nazwa] = fn();
  return m[nazwa];
}

/** Rodzaje wszystkich krawędzi stanu (Uint8Array). */
export function rodzajeKrawedzi(stan) {
  return wPamieci(stan, 'rodzaje', () => Uint8Array.from(stan.krawedzie, (k) => rodzajKrawedzi(stan.wezly, k)));
}

/**
 * Widok stanu z krawędziami wybranymi przez `wez(rodzaj)`: te same węzły (indeksy bez zmian), krawędzie odfiltrowane
 * i zagęszczone; węzeł STYKU (ma krawędzie wybrane i niewybrane) z jednym wybranym ramieniem — `typ: 'brama'`,
 * `brama: 'poziom'` (płaskie ucięcie w `gruntMiasta`, bez zamkniętego końca w `dodatkiDrog`): droga przechodzi tam
 * w pochylnię albo z pochylni w grunt.
 */
function widok(stan, wez) {
  const R = rodzajeKrawedzi(stan);
  const krawedzie = [], wybrane = new Uint16Array(stan.wezly.length), inne = new Uint16Array(stan.wezly.length);
  stan.krawedzie.forEach((k, i) => {
    if (wez(R[i])) { krawedzie.push(k); wybrane[k.a]++; wybrane[k.b]++; } else { inne[k.a]++; inne[k.b]++; }
  });
  const wezly = stan.wezly.map((w, i) => (wybrane[i] === 1 && inne[i] > 0 && !w.brama ? { ...w, typ: 'brama', brama: 'poziom' } : w));
  return { ...stan, wezly, krawedzie };
}
/** WIDOK GRUNTU: tylko drogi w gruncie (rodzaj 0) — plan `gruntMiasta`, dodatki, przejścia, ronda. Bez poziomów — ten sam stan. */
export function widokGruntu(stan) {
  if (!maPoziomy(stan)) return stan;
  return wPamieci(stan, 'grunt', () => widok(stan, (r) => r === 0));
}
/** WIDOK POZIOMÓW: mosty, pochylnie, wykopy i tunele (rodzaj 1 i 2) — obraz poziomów. */
export function widokPoziomow(stan) {
  return wPamieci(stan, 'poziomy', () => widok(stan, (r) => r !== 0));
}
/**
 * WIDOK NA WYSOKOŚCI `z` (przyciąganie narzędzia): krawędzie z co najmniej jednym końcem na tej wysokości; węzły na
 * innej wysokości mają `brama` (nie przyciągają — tak jak węzły bram cytadeli).
 */
export function widokNaWysokosci(stan, z) {
  if (z === 0 && !maPoziomy(stan)) return stan;
  return wPamieci(stan, `z${z}`, () => {
    const na = (w) => Math.abs(zW(w) - z) < POZIOMY.tol;
    const krawedzie = stan.krawedzie.filter((k) => na(stan.wezly[k.a]) || na(stan.wezly[k.b]));
    const wezly = stan.wezly.map((w) => (na(w) ? w : { ...w, brama: w.brama || 'inny poziom' }));
    return { ...stan, wezly, krawedzie };
  });
}

// ------------------------------------------------------------------------------------------------ wstawianie łamanej

/**
 * WSTAWIENIE ŁAMANEJ Z WYSOKOŚCIAMI (`GrafBudowy.wstawLamana` przy poziomach): jak `GrafDrog.wstawLamana`, ale
 * przecięcie łączy się (skrzyżowanie) tylko z krawędzią na tej samej wysokości (± `tol`); inne — przejazd bez węzła.
 * Węzeł końca łączy się tylko z węzłem albo krawędzią na wysokości końca. Nowe węzły dostają wysokość z `zs` (po
 * jednej na punkt łamanej, liniowo na odcinku). Skrzyżowanie w środku odcinka, który się wznosi albo opada —
 * `G._bladPoziomu` (polecenie odrzucone). Zwraca listę węzłów łamanej po kolei.
 */
export function wstawLamanaZ(G, pts, zs, klasa, { typWezla = 'skrzyzowanie', typKonca = null } = {}) {
  const T = POZIOMY.tol;
  const znacznik = Symbol('wstawka');
  const seq = [];
  let zrobione = 0;
  const dodaj = (n) => { if (n >= 0 && seq[seq.length - 1] !== n) seq.push(n); };
  const zKr = (e, t) => zNaKrawedzi(G.wezly, e, t);
  const nowy = (x, y, typ, z) => { const n = G.dodajWezel(x, y, typ); if (Math.abs(z) > 0.005) G.wezly[n].z = r2(z); return n; };
  const wezelPunktu = (x, y, typ, z) => {
    const w = G.wezelWZ(x, y, 1.5, z);
    if (w >= 0) return w;
    for (const id of G.krawedzieWPoblizu(x, y, x, y, 2)) {
      const e = G.krawedzie[id];
      if (e._nowa === znacznik) continue;
      const A = G.wezly[e.a], B = G.wezly[e.b];
      const r = rzutNaOdcinek(x, y, A.x, A.y, B.x, B.y);
      if (r.d < 1 && Math.abs(zKr(e, r.t) - z) < T) return G.rozbij(id, r.t, r.x, r.y, typWezla);
    }
    return nowy(x, y, typ, z);
  };
  dodaj(wezelPunktu(pts[0][0], pts[0][1], typKonca || 'punkt', zs[0]));
  for (let k = 1; k < pts.length; k++) {
    const [ax, ay] = pts[k - 1], [bx, by] = pts[k];
    const za = zs[k - 1], zb = zs[k];
    const L = Math.hypot(bx - ax, by - ay);
    const hits = [];
    for (const id of G.krawedzieWPoblizu(ax, ay, bx, by, 1)) {
      const e = G.krawedzie[id];
      if (e._nowa === znacznik) continue;
      const A = G.wezly[e.a], B = G.wezly[e.b];
      const X = przeciecie(ax, ay, bx, by, A.x, A.y, B.x, B.y, 1e-7);
      if (!X) continue;
      const zn = za + (zb - za) * X.s, ze = zKr(e, X.t);
      if (Math.abs(zn - ze) >= T) continue;      // przejazd nad / pod drogą (prześwit sprawdza `problemyPoziomow`)
      // skrzyżowanie w środku odcinka, który się wznosi albo opada (końce odcinka — węzły na poziomie)
      if (Math.abs(zb - za) > 0.02 && X.s * L > 1.5 && (1 - X.s) * L > 1.5 && !G._bladPoziomu) {
        G._bladPoziomu = `skrzyżowanie na pochylni: drogi łączą się tylko na pełnym poziomie (przejedź nad albo pod drogą z prześwitem co najmniej ${m1(POZIOMY.przeswit)} m)`;
      }
      hits.push({ s: X.s, t: X.t, id, x: X.x, y: X.y, z: ze });
    }
    hits.sort((p, q) => p.s - q.s || p.id - q.id);
    for (const h of hits) {
      if (G.krawedzie[h.id].usunieta) {
        const w = G.wezelWZ(h.x, h.y, 1, h.z);
        if (w >= 0) { dodaj(w); continue; }
        let znal = -1;
        for (const id of G.krawedzieWPoblizu(h.x, h.y, h.x, h.y, 2)) {
          const e = G.krawedzie[id];
          if (e._nowa === znacznik) continue;
          const A = G.wezly[e.a], B = G.wezly[e.b];
          const r = rzutNaOdcinek(h.x, h.y, A.x, A.y, B.x, B.y);
          if (r.d < 0.5 && Math.abs(zKr(e, r.t) - h.z) < T) { znal = G.rozbij(id, r.t, r.x, r.y, typWezla); break; }
        }
        if (znal >= 0) dodaj(znal);
        continue;
      }
      dodaj(G.rozbij(h.id, h.t, h.x, h.y, typWezla));
    }
    const ostatni = k === pts.length - 1;
    const wPob = ostatni ? -1 : G.wezelWZ(bx, by, 1, zb);
    const n = ostatni ? wezelPunktu(bx, by, typKonca || 'punkt', zb) : wPob >= 0 && wPob === seq[seq.length - 1] ? wPob : nowy(bx, by, 'punkt', zb);
    dodaj(n);
    for (; zrobione < seq.length - 1; zrobione++) {
      const id = G.dodajKrawedz(seq[zrobione], seq[zrobione + 1], klasa);
      if (id >= 0) G.krawedzie[id]._nowa = znacznik;
    }
  }
  for (const e of G.krawedzie) if (e._nowa === znacznik) delete e._nowa;
  G.poziomy = true;
  return seq;
}

// ------------------------------------------------------------------------------------------------ problemy

const proc = (v) => `${(Math.round(v * 1000) / 10).toString().replace('.', ',')}%`;
const m1 = (v) => (Math.round(v * 10) / 10).toString().replace('.', ',');

/**
 * PROBLEMY POZIOMÓW stanu (polecenie, które je dokłada, jest odrzucane): pochylnia za stroma dla klasy (łuk zakrętu
 * z zapasem 20% — krzywa skraca drogę), skrzyżowanie poza pełnym poziomem, przejazd z prześwitem mniejszym niż
 * `POZIOMY.przeswit` (różnica wysokości nawierzchni w miejscu przecięcia osi, pomniejszona o spadek pochylni na
 * szerokości drugiej drogi). `baza(x, y)` — wysokość gruntu miasta na prawdziwym terenie: nachylenie i prześwit liczą się
 * wtedy z wysokości bezwzględnych. Zwraca [{ klucz, x, y, opis }].
 */
export function problemyPoziomow(stan, baza = null) {
  if (!maPoziomy(stan)) return [];
  const W = stan.wezly, K = stan.krawedzie, out = [];
  const zB = (w) => zW(w) + (baza ? baza(w.x, w.y) : 0);
  // droga w gruncie idzie za terenem, reszta prosto między węzłami
  const zN = (k, i, t) => { const A = W[k.a], B = W[k.b]; return baza && !R[i] ? baza(A.x + (B.x - A.x) * t, A.y + (B.y - A.y) * t) : zB(A) + (zB(B) - zB(A)) * t; };
  const R = rodzajeKrawedzi(stan);
  const st = new Uint16Array(W.length);
  for (const k of K) { st[k.a]++; st[k.b]++; }
  // nachylenie
  K.forEach((k, i) => {
    if (!R[i]) return;
    const A = W[k.a], B = W[k.b], dz = Math.abs(zB(B) - zB(A));
    if (dz < 0.01) return;
    const L = Math.hypot(B.x - A.x, B.y - A.y) || 1e-9, s = dz / L, lim = nachylenieKlasy(k.klasa) * (k.zakret ? 1.2 : 1);
    if (s > lim + 0.002) {
      out.push({ klucz: `n${Math.round(A.x)},${Math.round(A.y)}|${Math.round(B.x)},${Math.round(B.y)}`, x: (A.x + B.x) / 2, y: (A.y + B.y) / 2, opis: `za stromo: pochylnia ${proc(s)}, najwięcej ${proc(nachylenieKlasy(k.klasa))} dla klasy ${k.klasa}` });
    }
  });
  // skrzyżowanie poza poziomem; styk drogi w gruncie z pochylnią przy różnych klasach (przejście klas musi leżeć w gruncie)
  const ramiona = W.map(() => []);
  K.forEach((k, i) => { ramiona[k.a].push(i); ramiona[k.b].push(i); });
  W.forEach((w, i) => {
    if (st[i] >= 3 && poziomZ(zW(w)) === null) out.push({ klucz: `s${Math.round(w.x)},${Math.round(w.y)}`, x: w.x, y: w.y, opis: 'skrzyżowanie na pochylni: drogi łączą się tylko na pełnym poziomie' });
    if (st[i] === 2) {
      const [e, f] = ramiona[i];
      if (!R[e] !== !R[f] && K[e].klasa !== K[f].klasa) out.push({ klucz: `k${Math.round(w.x)},${Math.round(w.y)}`, x: w.x, y: w.y, opis: 'różne klasy na styku drogi w gruncie z pochylnią: zmień klasę całej drogi albo poprowadź przejście klas w gruncie przed pochylnią' });
    }
  });
  // prześwit przejazdów (przecięcia osi bez wspólnego węzła)
  const bok = 200, kratka = new Map();
  K.forEach((k, i) => {
    const A = W[k.a], B = W[k.b];
    for (let cx = Math.floor(Math.min(A.x, B.x) / bok); cx <= Math.floor(Math.max(A.x, B.x) / bok); cx++) for (let cy = Math.floor(Math.min(A.y, B.y) / bok); cy <= Math.floor(Math.max(A.y, B.y) / bok); cy++) {
      const kl = `${cx},${cy}`;
      let l = kratka.get(kl); if (!l) { l = []; kratka.set(kl, l); } l.push(i);
    }
  });
  const widziane = new Set();
  for (const lista of kratka.values()) {
    for (let p = 0; p < lista.length; p++) for (let q = p + 1; q < lista.length; q++) {
      const i = lista[p], j = lista[q];
      if (!R[i] && !R[j]) continue;
      const ki = K[i], kj = K[j];
      if (ki.a === kj.a || ki.a === kj.b || ki.b === kj.a || ki.b === kj.b) continue;
      const kl = i < j ? `${i},${j}` : `${j},${i}`;
      if (widziane.has(kl)) continue;
      widziane.add(kl);
      const A = W[ki.a], B = W[ki.b], C = W[kj.a], D = W[kj.b];
      const X = przeciecie(A.x, A.y, B.x, B.y, C.x, C.y, D.x, D.y, 1e-9);
      if (!X) continue;
      const z1 = zN(ki, i, X.s), z2 = zN(kj, j, X.t), dz = Math.abs(z1 - z2);
      const L1 = Math.hypot(B.x - A.x, B.y - A.y) || 1e-9, L2 = Math.hypot(D.x - C.x, D.y - C.y) || 1e-9;
      const s1 = Math.abs(zB(B) - zB(A)) / L1, s2 = Math.abs(zB(D) - zB(C)) / L2;
      const sin = Math.max(0.3, Math.abs(((B.x - A.x) * (D.y - C.y) - (B.y - A.y) * (D.x - C.x)) / (L1 * L2)));
      const zapas = (s1 * polSzerokosci(kj.klasa) + s2 * polSzerokosci(ki.klasa)) / sin;
      if (dz - zapas < POZIOMY.przeswit - 0.05) {
        out.push({
          klucz: `p${Math.round(X.x)},${Math.round(X.y)}`, x: X.x, y: X.y,
          opis: dz < POZIOMY.tol
            ? 'drogi przecinają się bez skrzyżowania (pochylnia na tej samej wysokości)'
            : `za mały prześwit: ${m1(Math.max(0, dz - zapas))} m między drogami w miejscu przejazdu (potrzeba ${m1(POZIOMY.przeswit)} m — skrajnia ${m1(POZIOMY.skrajnia)} m i płyta)`
        });
      }
    }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ wskazanie

/** Co ile metrów oś drogi w gruncie idzie za prawdziwym terenem przy wskazywaniu. */
const KROK_WSKAZANIA = 16;
/**
 * DROGI POD PROMIENIEM (wskazanie myszą przy kamerze pochylonej): promień O + t·D (świat, z w górę) mija oś krawędzi
 * na wysokości rysunku (tunel — na gruncie, gdzie jego obrys pokazuje narzędzie) w odległości ≤ pół szerokości drogi
 * + 1 m. Zwraca [{ id, t, x, y, z (prawdziwa wysokość osi), u (parametr krawędzi) }] od najbliższej kamery (pierwsza =
 * widoczna na wierzchu; równe — wyższa wysokość wygrywa). `grunt(x, y)` — wysokość miasta na prawdziwym terenie: promień
 * jest wtedy w wysokościach bezwzględnych, droga idzie za stokiem, a most prosto od węzła do węzła. `z` wyniku zostaje
 * wysokością nad gruntem.
 */
export function drogiPodPromieniem(stan, O, D, { zapas = 1, filtr = null, grunt = null } = {}) {
  const W = stan.wezly, out = [], c = D[0] * D[0] + D[1] * D[1] + D[2] * D[2];
  /** Najbliższe punkty odcinka A + u·E i promienia: [odległość, u, t, x, y]. */
  const mija = (ax, ay, az, bx, by, bz) => {
    const Ex = bx - ax, Ey = by - ay, Ez = bz - az, wx = ax - O[0], wy = ay - O[1], wz = az - O[2];
    const a = Ex * Ex + Ey * Ey + Ez * Ez, b = Ex * D[0] + Ey * D[1] + Ez * D[2], d = Ex * wx + Ey * wy + Ez * wz, e = D[0] * wx + D[1] * wy + D[2] * wz;
    const den = a * c - b * b, u = Math.max(0, Math.min(1, den > 1e-12 ? (b * e - c * d) / den : 0)), t = (b * u + e) / c;
    const px = ax + Ex * u, py = ay + Ey * u, pz = az + Ez * u;
    return [Math.hypot(px - O[0] - D[0] * t, py - O[1] - D[1] * t, pz - O[2] - D[2] * t), u, t, px, py];
  };
  stan.krawedzie.forEach((k, id) => {
    if (filtr && !filtr(k, id)) return;
    const A = W[k.a], B = W[k.b], za = Math.max(0, zW(A)), zb = Math.max(0, zW(B)), granica = polSzerokosci(k.klasa) + zapas;
    let naj = null;
    if (!grunt) naj = mija(A.x, A.y, za, B.x, B.y, zb);
    else if (za > 0 || zb > 0) naj = mija(A.x, A.y, za + grunt(A.x, A.y), B.x, B.y, zb + grunt(B.x, B.y));
    else {
      const n = Math.max(1, Math.ceil(Math.hypot(B.x - A.x, B.y - A.y) / KROK_WSKAZANIA));
      for (let i = 0, x0 = A.x, y0 = A.y, z0 = grunt(A.x, A.y); i < n; i++) {
        const v = (i + 1) / n, x1 = A.x + (B.x - A.x) * v, y1 = A.y + (B.y - A.y) * v, z1 = grunt(x1, y1), q = mija(x0, y0, z0, x1, y1, z1);
        if (!naj || q[0] < naj[0]) { naj = q; naj[1] = (i + q[1]) / n; }
        x0 = x1; y0 = y1; z0 = z1;
      }
    }
    const [dist, u, t, x, y] = naj;
    if (dist > granica) return;
    out.push({ id, t, x: r2(x), y: r2(y), z: r2(zNaKrawedzi(W, k, u)), u, d: dist });
  });
  return out.sort((p, q) => (Math.abs(p.t - q.t) > 0.5 ? p.t - q.t : q.z - p.z || p.d - q.d));
}
