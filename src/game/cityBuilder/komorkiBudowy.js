// City builder — KOMÓRKI ZABUDOWY przy drogach (decyzja użytkownika 2026-12-07, dosłownie: „Droga - niech spawnuje
// siatki do budowania zeby mozna bylo klikac je i "wylac" strefe - cos jak w cities skylines czy simcity, klasyk”).
// Każda droga ma po obu stronach komórki; gracz klika komórkę (WYLANIE — wszystkie stykające się komórki tej strony
// w tym samym stanie, do najbliższych skrzyżowań) albo przeciąga (PROSTOKĄT komórek od–do we współrzędnych drogi).
// Czysty JS (przeglądarka i Node), bez three, DOM i Math.random — wynik zależy tylko od stanu.
//
// Model (rozstrzygnięcia sesji, nie decyzje użytkownika):
//  - ŁAŃCUCH = odcinek drogi między skrzyżowaniami, końcami i przejściami klas (węzły o dwóch ramionach tej samej
//    klasy w środku — łuki zakrętów też), w kierunku kanonicznym (od mniejszego końca). Dwie STRONY łańcucha (bez
//    strony wyspy ronda). Komórka żyje we współrzędnych drogi: (strona łańcucha, kolumna, rząd).
//  - ZIEMIA STRONY zaczyna się i kończy w NAROŻU przy skrzyżowaniu: przecięcie krawędzi chodnika z krawędzią sąsiedniej
//    drogi po tej stronie (skręt ≥ 175° — bez naroża: ślepy koniec, przejście klas, prosty przejazd).
//  - RZĘDY (`KOMORKI.rzedy` po oczku siatki) w głąb od krawędzi chodnika. Promień ze środka kolumny w głąb: pierwsza
//    napotkana droga RÓWNOLEGŁA (± `KOMORKI.rownolegle`°) w odległości H krawędź–krawędź, gdy H / 2 ≤ pełna głębokość ×
//    (1 + `rozciag`) → round(H / 2 / oczko) rzędów dzieli H / 2 po równo (lekko rozciągnięte albo ściśnięte): kwartał
//    między równoległymi drogami zamyka się komórkami obu stron bez pasa i bez nakładek. Inaczej — pełne rzędy po oczku.
//  - KOLUMNY: przy narożu prostym (90° ± `naroze`) pierwsze kolumny mają szerokość rzędów drogi poprzecznej (siatki obu
//    dróg w narożu się pokrywają, przekątna dzieli je komórka w komórkę), środek — równe kolumny ~oczko.
//  - KOMÓRKA ISTNIEJE, gdy jej środek leży bliżej krawędzi własnej drogi niż krawędzi każdej innej (remis — strona
//    o mniejszym kluczu odcinka), poza korytarzami dróg, cokołem cytadeli i wyspami rond.
//  - MALOWANIE w stanie (`krawedz.strefy.L / P`): przedziały parametru krawędzi z typem KAŻDEGO RZĘDU —
//    [t0, t1, 'mmhh--'] (kody `STREFY_BUDOWY[typ].kod`, '-' — pusta); komórka ma kod przedziału, w którym leży środek
//    jej kolumny — podział krawędzi (nowe skrzyżowanie) i przebudowa kolumn nie gubią malowania.
//  - Geometria strony (kolumny, rzędy, istnienie, wielokąty) zależy tylko od dróg w zasięgu promienia — PODPIS strony
//    (skrót tych danych) jest kluczem pamięci: zmiana daleko nie liczy komórek od nowa.
//  - POZIOMY DRÓG (`poziomyDrog.js`): łańcuch nie przechodzi między drogą w gruncie, mostem / pochylnią / wykopem
//    i tunelem; most, pochylnia i wykop nie mają komórek (`bezKomorek`) i NIE biorą udziału w podziale „bliżej której
//    drogi” (poza indeksem krawędzi) — komórki dróg w gruncie liczą się tak, jakby ich nie było, a znika tylko komórka
//    o środku w RZUCIE budowli (`rzutyPoziomow`: pas osi nad −`przeswit`, pół szerokości + pół oczka); tunel w pełni pod
//    ziemią nie zajmuje niczego.
//  - TEREN PLANETY (`miasto.teren`, `terenBudowy.js`): na wodzie i na zboczu za stromym do wyrównania komórek nie ma.
import { KOMORKI, SIATKA, KOD_PUSTY, TYP_KODU, STREFY_BUDOWY, polSzerokosci } from './katalogBudowy.js';
import { odlCokolu, sasiedztwoStanu } from './grafBudowy.js';
import { indeksKrawedzi, skrot } from './indeksBudowy.js';
import { rodzajeKrawedzi, maPoziomy, zW, POZIOMY } from './poziomyDrog.js';
import { ramkaBudowli, wBudowli, ZAPAS_KOMOREK } from './budowleBudowy.js';

const ST = Math.PI / 180;
const r2 = (v) => Math.round(v * 100) / 100;
const r4 = (v) => Math.round(v * 1e4) / 1e4;
const cm = (v) => Math.round(v * 100);

/** Stałe liczenia komórek stanu (oczko z siatki budowy). */
export function staleKomorek(stan) {
  const g = stan?.siatka?.oczko || SIATKA.oczko, N = KOMORKI.rzedy;
  return { g, N, hMax: N * g * (1 + KOMORKI.rozciag), sinRown: Math.sin(KOMORKI.rownolegle * ST), naroze: KOMORKI.naroze * ST, promien: KOMORKI.promien };
}

/** Strona krawędzi ('L' | 'P') dla strony łańcucha `znak` (+1 lewa, −1 prawa względem kierunku łańcucha). */
export const stronaKrawedzi = (zgodna, znak) => (zgodna === (znak > 0) ? 'L' : 'P');

function odlOdcinka(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
  let t = L2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const qx = ax + dx * t - px, qy = ay + dy * t - py;
  return Math.sqrt(qx * qx + qy * qy);
}

/** Punkt w wielokącie (parzystość przecięć). */
export function wWielokacie(P, x, y) {
  let w = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[i], b = P[j];
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) w = !w;
  }
  return w;
}

// ------------------------------------------------------------------------------------------------ łańcuchy

const mniejszy = (A, B) => cm(A[0]) < cm(B[0]) || (cm(A[0]) === cm(B[0]) && cm(A[1]) < cm(B[1]));

/**
 * Łańcuchy dróg stanu w kierunku kanonicznym: [{ id, klasa, w, kr, zg, wezly, p, cum, L, u, nL, zamkniety, pierscien,
 * ramka }] — `kr` krawędzie po kolei, `zg[i]` — krawędź idzie a → b zgodnie z łańcuchem, `p` oś (węzły), `cum`
 * długości skumulowane, `u` kierunki odcinków, `nL` normalne w lewo w wierzchołkach (średnia sąsiednich odcinków).
 * Zwraca też `lancKr` (krawędź → łańcuch) i `idxKr` (krawędź → numer w łańcuchu).
 */
export function lancuchyDrog(stan, adj = sasiedztwoStanu(stan)) {
  const K = stan.krawedzie, W = stan.wezly, m = K.length;
  const rodz = maPoziomy(stan) ? rodzajeKrawedzi(stan) : null;
  const ciagnie = (w, e) => {
    if (adj[w].length !== 2) return false;
    const inna = adj[w][0] === e ? adj[w][1] : adj[w][0];
    return inna !== e && K[e].klasa === K[inna].klasa && !!K[e].pierscien === !!K[inna].pierscien && (!rodz || rodz[e] === rodz[inna]);
  };
  const uzyta = new Uint8Array(m);
  const lancKr = new Int32Array(m).fill(-1), idxKr = new Int32Array(m);
  const out = [];
  for (let i0 = 0; i0 < m; i0++) {
    if (uzyta[i0]) continue;
    if (rodz && rodz[i0] === 2) { uzyta[i0] = 1; continue; }      // tunel pod ziemią — bez łańcucha
    let w = K[i0].a, e = i0;
    for (let n = 0; n < m && ciagnie(w, e); n++) {
      const nast = adj[w][0] === e ? adj[w][1] : adj[w][0];
      if (nast === i0) break;
      w = K[nast].a === w ? K[nast].b : K[nast].a;
      e = nast;
    }
    let wezly = [w], kr = [], zg = [];
    let biez = w, ee = e;
    while (!uzyta[ee]) {
      uzyta[ee] = 1;
      kr.push(ee); zg.push(K[ee].a === biez);
      biez = K[ee].a === biez ? K[ee].b : K[ee].a;
      wezly.push(biez);
      if (!ciagnie(biez, ee)) break;
      ee = adj[biez][0] === ee ? adj[biez][1] : adj[biez][0];
    }
    // kierunek kanoniczny (niezależny od numeracji krawędzi): od mniejszego końca; zamknięty — od najmniejszego węzła
    const pkt = (q) => [W[q].x, W[q].y];
    const zamkniety = wezly.length > 2 && wezly[0] === wezly[wezly.length - 1];
    if (zamkniety) {
      const n0 = wezly.length - 1;
      let k = 0;
      for (let i = 1; i < n0; i++) if (mniejszy(pkt(wezly[i]), pkt(wezly[k]))) k = i;
      const wz = [...wezly.slice(k, n0), ...wezly.slice(0, k)], kk = [...kr.slice(k), ...kr.slice(0, k)], zz = [...zg.slice(k), ...zg.slice(0, k)];
      wezly = [...wz, wz[0]]; kr = kk; zg = zz;
      if (mniejszy(pkt(wezly[wezly.length - 2]), pkt(wezly[1]))) { wezly.reverse(); kr.reverse(); zg = zg.reverse().map((v) => !v); }
    } else if (mniejszy(pkt(wezly[wezly.length - 1]), pkt(wezly[0]))) { wezly.reverse(); kr.reverse(); zg = zg.reverse().map((v) => !v); }
    const id = out.length;
    kr.forEach((q, i) => { lancKr[q] = id; idxKr[q] = i; });
    const p = wezly.map(pkt);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of p) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const klasa = K[kr[0]].klasa;
    const l = { id, klasa, w: polSzerokosci(klasa), kr, zg, wezly, p, ...geometriaLamanej(p, zamkniety), zamkniety, pierscien: !!K[kr[0]].pierscien, ramka: { x0, y0, x1, y1 } };
    if (rodz && rodz[kr[0]]) l.bezKomorek = true;
    out.push(l);
  }
  return { lancuchy: out, lancKr, idxKr };
}

/**
 * Geometria łamanej `p`: długości skumulowane `cum`, kierunki odcinków `u`, normalne odcinków `nS` (w lewo) i w
 * wierzchołkach `nL` (średnia sąsiednich), UCIOS w wierzchołku `mit` = nL / cos(θ / 2) (najwyżej ×4) — linia odsunięta
 * o r: wierzchołek p + mit · r leży na prostych odsuniętych obu sąsiednich odcinków. `L` — długość.
 */
function geometriaLamanej(p, zamkniety = false) {
  const n = p.length;
  const cum = new Float64Array(n), u = [];
  for (let i = 1; i < n; i++) {
    const dx = p[i][0] - p[i - 1][0], dy = p[i][1] - p[i - 1][1], L = Math.sqrt(dx * dx + dy * dy) || 1e-9;
    cum[i] = cum[i - 1] + L; u.push([dx / L, dy / L]);
  }
  const nS = u.map((q) => [-q[1], q[0]]);
  const nL = new Array(n), mit = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = i > 0 ? u[i - 1] : zamkniety ? u[n - 2] : null, b = i < n - 1 ? u[i] : zamkniety ? u[0] : null;
    let tx = (a ? a[0] : 0) + (b ? b[0] : 0), ty = (a ? a[1] : 0) + (b ? b[1] : 0), l = Math.sqrt(tx * tx + ty * ty);
    if (l < 1e-6) { const q = b || a; tx = q[0]; ty = q[1]; l = 1; }
    nL[i] = [-ty / l, tx / l];
    const ns = b ? [-b[1], b[0]] : [-a[1], a[0]];
    const c = Math.max(0.25, nL[i][0] * ns[0] + nL[i][1] * ns[1]);
    mit[i] = [nL[i][0] / c, nL[i][1] / c];
  }
  return { cum, u, nS, nL, mit, L: cum[n - 1] };
}

/** Numer odcinka łańcucha `l` z parametrem osi `a`. */
export function odcinekOsi(l, a) {
  let lo = 0, hi = l.p.length - 2;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (l.cum[m] <= a) lo = m; else hi = m - 1; }
  return lo;
}

// ------------------------------------------------------------------------------------------------ kontekst

/** Dane wspólne liczenia komórek stanu: łańcuchy, odcinki (krawędź = odcinek osi w kierunku łańcucha), indeks, wyspy. */
export function kontekstKomorek(stan, teren = null) {
  const adj = sasiedztwoStanu(stan);
  const { lancuchy, lancKr, idxKr } = lancuchyDrog(stan, adj);
  const m = stan.krawedzie.length;
  const seg = { ax: new Float64Array(m), ay: new Float64Array(m), bx: new Float64Array(m), by: new Float64Array(m), w: new Float64Array(m), lanc: new Int32Array(m), a0: new Float64Array(m), a1: new Float64Array(m) };
  for (const l of lancuchy) for (let i = 0; i < l.kr.length; i++) {
    const e = l.kr[i];
    seg.ax[e] = l.p[i][0]; seg.ay[e] = l.p[i][1]; seg.bx[e] = l.p[i + 1][0]; seg.by[e] = l.p[i + 1][1];
    seg.w[e] = l.w; seg.lanc[e] = l.id; seg.a0[e] = l.cum[i]; seg.a1[e] = l.cum[i + 1];
  }
  const ronda = (stan.ronda || []).map((r) => ({ id: r.id, x: r.x, y: r.y, a: r.a - r.pas / 2, b: r.b - r.pas / 2, c: Math.cos(r.obrot || 0), s: Math.sin(r.obrot || 0), R: Math.max(r.a, r.b) }));
  const podpisKr = new Array(m);
  for (let e = 0; e < m; e++) {
    const A = [cm(seg.ax[e]), cm(seg.ay[e])], B = [cm(seg.bx[e]), cm(seg.by[e])];
    const zam = A[0] > B[0] || (A[0] === B[0] && A[1] > B[1]);
    podpisKr[e] = zam ? `${B}|${A}|${seg.w[e]}` : `${A}|${B}|${seg.w[e]}`;
  }
  const rodz = maPoziomy(stan) ? rodzajeKrawedzi(stan) : null;
  const C = staleKomorek(stan);
  // BUDOWLE OSOBNE (`budowleBudowy.js`): komórka o środku w działce powiększonej o `ZAPAS_KOMOREK` nie istnieje
  const budowle = (stan.budowle || []).map((b) => ({ b, ...ramkaBudowli(b, ZAPAS_KOMOREK), opis: `${b.rodzaj},${cm(b.x)},${cm(b.y)},${Math.round(b.obrot * 1e4)}` }));
  return { stan, teren, C, adj, lancuchy, lancKr, idxKr, seg, indeks: indeksKrawedzi(stan, 200, rodz ? (i) => rodz[i] === 0 : null), cyt: stan.cytadela || null, ronda, podpisKr, rzuty: rodz ? rzutyPoziomow(stan, rodz, C.g / 2) : [], budowle };
}

/**
 * RZUTY BUDOWLI POZIOMÓW (most, pochylnia, wykop z portalem): odcinki osi krawędzi rodzaju 1 w części nad −`przeswit`
 * (głębiej — tunel pod ziemią) z promieniem pół szerokości drogi + `margines` (mur wykopu 0,6 m). Zwraca [{ ax, ay, bx,
 * by, r, x0, y0, x1, y1, opis }].
 */
export function rzutyPoziomow(stan, rodz, margines) {
  const out = [], P = -POZIOMY.przeswit;
  stan.krawedzie.forEach((k, i) => {
    if (rodz[i] !== 1) return;
    const A = stan.wezly[k.a], B = stan.wezly[k.b], za = zW(A), zb = zW(B);
    let t0 = 0, t1 = 1;
    if (za < P || zb < P) {
      const t = (P - za) / (zb - za);
      if (za < P) t0 = t; else t1 = t;
    }
    if (t1 - t0 < 1e-6) return;
    const ax = A.x + (B.x - A.x) * t0, ay = A.y + (B.y - A.y) * t0, bx = A.x + (B.x - A.x) * t1, by = A.y + (B.y - A.y) * t1;
    const r = polSzerokosci(k.klasa) + 0.6 + margines;
    out.push({ ax, ay, bx, by, r, x0: Math.min(ax, bx) - r, y0: Math.min(ay, by) - r, x1: Math.max(ax, bx) + r, y1: Math.max(ay, by) + r, opis: `${cm(ax)},${cm(ay)},${cm(bx)},${cm(by)},${cm(r)}` });
  });
  return out;
}

/** Klucz strony odcinka `e` przy punkcie (x, y) — remis odległości rozstrzyga mniejszy (lokalny: tylko ta krawędź). */
function kluczOdcinka(ktx, e, x, y) {
  const { seg } = ktx;
  let ax = cm(seg.ax[e]), ay = cm(seg.ay[e]), bx = cm(seg.bx[e]), by = cm(seg.by[e]);
  if (ax > bx || (ax === bx && ay > by)) { [ax, bx] = [bx, ax]; [ay, by] = [by, ay]; }
  const kr = (bx - ax) * (y * 100 - ay) - (by - ay) * (x * 100 - ax);
  return `${ax},${ay}|${bx},${by}|${kr >= 0 ? 'L' : 'P'}`;
}

// ------------------------------------------------------------------------------------------------ rzędy i naroża

/**
 * Promień z punktu krawędzi (ex, ey) w głąb (nx, ny): pierwsza droga napotkana (krawędź jej korytarza) w odległości H
 * i czy jest równoległa do drogi promienia. Odcinki własnego łańcucha w ±40 m od parametru `a` pomija.
 */
function trafienie(ktx, ex, ey, nx, ny, lanc, a) {
  const { seg, C } = ktx;
  const R = C.promien, fx = ex + nx * R, fy = ey + ny * R;
  const lista = ktx.indeks.wRamce(Math.min(ex, fx), Math.min(ey, fy), Math.max(ex, fx), Math.max(ey, fy));
  let najH = Infinity, rown = false;
  for (const e of lista) {
    if (seg.lanc[e] === lanc && seg.a1[e] >= a - 40 && seg.a0[e] <= a + 40) continue;
    const ax = seg.ax[e], ay = seg.ay[e], vx = seg.bx[e] - ax, vy = seg.by[e] - ay;
    const Lv = Math.sqrt(vx * vx + vy * vy);
    const den = nx * vy - ny * vx;
    if (Lv < 1e-9 || Math.abs(den) < 1e-9 * Lv) continue;
    const qx = ax - ex, qy = ay - ey;
    const lam = (qx * vy - qy * vx) / den, mu = (qx * ny - qy * nx) / den;
    if (mu < 0 || mu > 1 || lam < 0) continue;
    const H = lam - seg.w[e] / Math.max(Math.abs(den) / Lv, 0.05);
    const r = Math.abs(nx * vx + ny * vy) / Lv < C.sinRown;
    if (H < najH - 1e-6 || (Math.abs(H - najH) <= 1e-6 && r && !rown)) { najH = H; rown = r; }
  }
  return { H: Math.max(0, najH), rownolegla: rown };
}

/** Głębokości rzędów [m] w kolumnie o promieniu z (ex, ey) w głąb (nx, ny) — zasada w nagłówku pliku. */
function rzedyPromienia(ktx, ex, ey, nx, ny, lanc, a) {
  const { g, N, hMax } = ktx.C;
  const t = trafienie(ktx, ex, ey, nx, ny, lanc, a);
  if (t.rownolegla && t.H / 2 <= hMax) {
    const h = t.H / 2, n = Math.min(N, Math.round(h / g));
    return n >= 1 ? new Array(n).fill(h / n) : [];
  }
  return new Array(N).fill(g);
}

/**
 * Koniec strony łańcucha (`poczatek` albo koniec): NAROŻE z sąsiednią drogą po stronie `znak` — { trim (parametr osi
 * od węzła do naroża), T (rzędy drogi poprzecznej przy narożu prostym albo null), opis (do podpisu) }.
 */
function koniecStrony(ktx, l, znak, poczatek) {
  const { stan, adj, lancKr, idxKr, C } = ktx;
  const n = l.p.length;
  const wN = poczatek ? l.wezly[0] : l.wezly[n - 1];
  const N = stan.wezly[wN];
  const d = poczatek ? l.u[0] : [-l.u[n - 2][0], -l.u[n - 2][1]];
  const sr = poczatek ? znak : -znak;
  let best = null;
  for (const e of adj[wN]) {
    if (lancKr[e] === l.id && idxKr[e] === (poczatek ? 0 : l.kr.length - 1)) continue;
    if (l.zamkniety && lancKr[e] === l.id && (idxKr[e] === 0 || idxKr[e] === l.kr.length - 1)) continue;
    const k = stan.krawedzie[e], O = stan.wezly[k.a === wN ? k.b : k.a];
    const L = Math.hypot(O.x - N.x, O.y - N.y) || 1;
    const dB = [(O.x - N.x) / L, (O.y - N.y) / L];
    const cr = d[0] * dB[1] - d[1] * dB[0], dt = d[0] * dB[0] + d[1] * dB[1];
    let th = Math.atan2(sr * cr, dt);
    if (th <= 1e-9) th += 2 * Math.PI;
    if (!best || th < best.th - 1e-12) best = { th, e, dB, wB: polSzerokosci(k.klasa) };
  }
  if (!best || best.th >= Math.PI - 5 * ST) return { trim: 0, T: null, opis: '-' };
  const { dB, wB } = best;
  const nLd = [-d[1], d[0]], nLb = [-dB[1], dB[0]];
  const Rx = -sr * nLb[0] * wB - sr * nLd[0] * l.w, Ry = -sr * nLb[1] * wB - sr * nLd[1] * l.w;
  const det = -(d[0] * dB[1] - d[1] * dB[0]);
  if (Math.abs(det) < 1e-9) return { trim: 0, T: null, opis: '-' };
  const s = (-Rx * dB[1] + dB[0] * Ry) / det, u = (d[0] * Ry - d[1] * Rx) / det;
  const trim = Math.max(0, Math.min(l.L, s));
  let T = null;
  if (Math.abs(best.th - Math.PI / 2) < C.naroze && s > 0 && u > 0) {
    const Kx = N.x + s * d[0] + sr * nLd[0] * l.w, Ky = N.y + s * d[1] + sr * nLd[1] * l.w;
    const px = Kx + (dB[0] * C.g) / 2, py = Ky + (dB[1] * C.g) / 2;
    const lB = ktx.lancuchy[lancKr[best.e]], i = idxKr[best.e];
    const aB = lB.wezly[i] === wN ? lB.cum[i] + u + C.g / 2 : lB.cum[i + 1] - u - C.g / 2;
    T = rzedyPromienia(ktx, px, py, -sr * nLb[0], -sr * nLb[1], lB.id, aB);
  }
  return { trim, T, opis: `${cm(trim)}:${T ? T.map(cm).join(',') : '-'}` };
}

/** Szerokości kolumn ziemi długości `Lam`: od naroży prostych szerokości rzędów drogi poprzecznej, środek po równo. */
export function szerokosciKolumn(Lam, Ta, Tb, g) {
  if (!(Lam >= g / 2)) return [];
  const obie = !!(Ta && Ta.length && Tb && Tb.length);
  const lim = obie ? Lam / 2 : Lam;
  const A = [], B = [];
  let sa = 0, sb = 0;
  if (Ta) for (const t of Ta) { if (sa + t > lim + 1e-6) break; A.push(t); sa += t; }
  if (Tb) for (const t of Tb) { if (sb + t > (obie ? lim : Lam - sa) + 1e-6) break; B.push(t); sb += t; }
  const M = Lam - sa - sb, n = Math.round(M / g);
  const S = [];
  if (n >= 1) for (let i = 0; i < n; i++) S.push(M / n);
  else if (M > 1e-6) { if (A.length) A[A.length - 1] += M; else if (B.length) B[B.length - 1] += M; else S.push(M); }
  return [...A, ...S, ...B.reverse()];
}

// ------------------------------------------------------------------------------------------------ geometria strony

/**
 * LINIA STRONY `znak` łańcucha `l`: łamana osi, wzdłuż której leży ziemia strony — oś łańcucha, a po WEWNĘTRZNEJ
 * stronie zakrętu (łuk krawędzi z tym samym `zakret`, skręt w stronę ziemi) łuk zastąpiony narożnikiem `zakret`:
 * kolumny obu ramion spotykają się w narożu jak przy skrzyżowaniu (siatki ramion się pokrywają, przekątna dzieli je
 * komórka w komórkę). Zwraca { p, cum, u, nS, nL, mit, L, w, E, sc (linia krawędzi chodnika z uciosem), mapA (parametr
 * osi łańcucha w wierzchołkach linii; narożnik ↔ środek łuku), naroza: [{ iN, a0, am, a1 }] (wierzchołek narożnika
 * i parametry osi: początek, środek, koniec łuku) }.
 */
function liniaStrony(stan, l, znak) {
  const K = stan.krawedzie;
  const biegi = [];
  for (let i = 0; i < l.kr.length;) {
    const z = K[l.kr[i]].zakret;
    if (!z) { i++; continue; }
    const kl = z.join(',');
    let j = i;
    while (j + 1 < l.kr.length && K[l.kr[j + 1]].zakret && K[l.kr[j + 1]].zakret.join(',') === kl) j++;
    const uA = l.u[i], uB = l.u[j], cr = uA[0] * uB[1] - uA[1] * uB[0];
    if (cr * znak > 1e-6 && i > 0 && j + 1 < l.kr.length) biegi.push({ i0: i, i1: j + 1, N: [z[0], z[1]] });
    i = j + 1;
  }
  let p = l.p, mapA = l.cum, g = l;
  const naroza = [];
  if (biegi.length) {
    p = [];
    const ma = [];
    let k = 0;
    for (const b of biegi) {
      for (; k <= b.i0; k++) { p.push(l.p[k]); ma.push(l.cum[k]); }
      // środek łuku w WIERZCHOŁKU najbliższym połowy długości — każdy odcinek łuku należy do okna jednego ramienia
      const pol = (l.cum[b.i0] + l.cum[b.i1]) / 2;
      let iM = b.i0;
      for (let v = b.i0; v <= b.i1; v++) if (Math.abs(l.cum[v] - pol) < Math.abs(l.cum[iM] - pol) - 1e-9) iM = v;
      naroza.push({ iN: p.length, a0: l.cum[b.i0], am: l.cum[iM], a1: l.cum[b.i1] });
      p.push(b.N); ma.push(l.cum[iM]);
      k = b.i1;
    }
    for (; k < l.p.length; k++) { p.push(l.p[k]); ma.push(l.cum[k]); }
    mapA = Float64Array.from(ma);
    g = geometriaLamanej(p, l.zamkniety);
  }
  const n = p.length, E = new Array(n), sc = new Float64Array(n);
  for (let i = 0; i < n; i++) E[i] = [p[i][0] + znak * g.mit[i][0] * l.w, p[i][1] + znak * g.mit[i][1] * l.w];
  for (let i = 1; i < n; i++) sc[i] = sc[i - 1] + Math.hypot(E[i][0] - E[i - 1][0], E[i][1] - E[i - 1][1]);
  return { p, cum: g.cum, u: g.u, nS: g.nS, nL: g.nL, mit: g.mit, L: g.L, w: l.w, E, sc, mapA, naroza, wirt: new Set(naroza.map((q) => q.iN)) };
}

/** Parametr osi łańcucha z parametru linii strony `a` (liniowo między wierzchołkami). */
export function doOsi(L, a) {
  const k = odcinekOsi(L, a), d = L.cum[k + 1] - L.cum[k];
  const f = d > 1e-12 ? Math.max(0, Math.min(1, (a - L.cum[k]) / d)) : 0;
  return L.mapA[k] + f * (L.mapA[k + 1] - L.mapA[k]);
}

function odcinekSigmy(sc, s) {
  let lo = 0, hi = sc.length - 2;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (sc[m] <= s) lo = m; else hi = m - 1; }
  return lo;
}

/** Parametr linii krawędzi σ z parametru linii `a` (spodek prostopadłej z punktu linii krawędzi na oś odcinka). */
export function sigmaZOsi(L, a, znak = 1) {
  const k = odcinekOsi(L, a);
  const przes = znak * L.w * (L.mit[k][0] * L.u[k][0] + L.mit[k][1] * L.u[k][1]);
  return Math.max(L.sc[k], Math.min(L.sc[k + 1], L.sc[k] + (a - L.cum[k]) - przes));
}

/**
 * Punkt strony przy σ i głębokości `d` od krawędzi chodnika: { x, y, nx, ny (normalna w głąb ziemi), a (parametr
 * linii) }. W odcinku — odsunięcie dokładnie równoległe (normalna odcinka, granice kolumn prostopadłe do drogi),
 * w wierzchołku — ucios (punkt na prostych odsuniętych obu odcinków), więc boki komórek wzdłuż drogi są ciągłe.
 * NAROŻE ZAKRĘTU (wierzchołek z `wirt`) ze `strona` −1 / +1 — koniec odcinka przed / początek odcinka za nim: granica
 * kolumny prostopadła do jej ramienia, jak przy skrzyżowaniu.
 */
export function punktStrony(L, znak, s, d = 0, strona = 0) {
  const sc = L.sc;
  let k = odcinekSigmy(sc, s);
  const ds = sc[k + 1] - sc[k];
  let f = ds > 1e-12 ? Math.max(0, Math.min(1, (s - sc[k]) / ds)) : 0;
  const w = L.w;
  if (f <= 1e-9 || f >= 1 - 1e-9) {
    const i = f <= 1e-9 ? k : k + 1;
    if (strona && L.wirt && L.wirt.has(i)) {
      if (strona < 0) { k = i - 1; f = 1; } else { k = i; f = 0; }
    } else {
      const P = L.p[i], M = L.mit[i], r = w + d;
      return { x: P[0] + znak * M[0] * r, y: P[1] + znak * M[1] * r, nx: znak * L.nL[i][0], ny: znak * L.nL[i][1], a: L.cum[i] };
    }
  }
  const A = L.p[k], E0 = L.E[k], E1 = L.E[k + 1];
  const nx = znak * L.nS[k][0], ny = znak * L.nS[k][1];
  const x = E0[0] + (E1[0] - E0[0]) * f, y = E0[1] + (E1[1] - E0[1]) * f;
  const Lk = L.cum[k + 1] - L.cum[k], t = Math.max(0, Math.min(Lk, (x - A[0]) * L.u[k][0] + (y - A[1]) * L.u[k][1]));
  return { x: x + nx * d, y: y + ny * d, nx, ny, a: L.cum[k] + t };
}

/** Wielokąt komórki [σ0, σ1] × [d0, d1] — boki wzdłuż drogi przez wierzchołki linii (łuki gładko), w cm. */
function wielokatKomorki(L, znak, s0, s1, d0, d1) {
  const sc = L.sc, ps = [s0];
  for (let k = 0; k < sc.length; k++) if (sc[k] > s0 + 1e-6 && sc[k] < s1 - 1e-6) ps.push(sc[k]);
  ps.push(s1);
  const out = [];
  const dodaj = (P) => { const q = [r2(P.x), r2(P.y)], o = out[out.length - 1]; if (!o || o[0] !== q[0] || o[1] !== q[1]) out.push(q); };
  const str = (i) => (i === 0 ? 1 : i === ps.length - 1 ? -1 : 0);
  for (let i = 0; i < ps.length; i++) dodaj(punktStrony(L, znak, ps[i], d0, str(i)));
  for (let i = ps.length - 1; i >= 0; i--) dodaj(punktStrony(L, znak, ps[i], d1, str(i)));
  if (out.length > 1 && out[0][0] === out[out.length - 1][0] && out[0][1] === out[out.length - 1][1]) out.pop();
  return out;
}

/** Przygotowanie strony: linia, naroża (końce i zakręty), kandydaci (krawędzie w zasięgu promienia) i PODPIS geometrii. */
function przygotujStrone(ktx, l, znak) {
  const { C } = ktx;
  const L = liniaStrony(ktx.stan, l, znak);
  const k0 = koniecStrony(ktx, l, znak, true), k1 = koniecStrony(ktx, l, znak, false);
  // naroża zakrętów wewnętrznych: rzędy ramienia za narożem (kolumny przed nim) i przed nim (kolumny za nim)
  const T = L.naroza.map((nar) => {
    const s = L.sc[nar.iN];
    const za = punktStrony(L, znak, s + C.g / 2), przed = punktStrony(L, znak, s - C.g / 2);
    return {
      s,
      przed: rzedyPromienia(ktx, za.x, za.y, za.nx, za.ny, l.id, doOsi(L, za.a)),
      po: rzedyPromienia(ktx, przed.x, przed.y, przed.nx, przed.ny, l.id, doOsi(L, przed.a))
    };
  });
  const r = l.ramka, Z = C.promien + 40;
  const kand = ktx.indeks.wRamce(r.x0 - Z, r.y0 - Z, r.x1 + Z, r.y1 + Z);
  const wys = [];
  const c = ktx.cyt;
  if (c && Math.max(r.x0 - Z - (c.x + c.bok / 2), c.x - c.bok / 2 - (r.x1 + Z), r.y0 - Z - (c.y + c.bok / 2), c.y - c.bok / 2 - (r.y1 + Z)) < 0) wys.push(`c${cm(c.x)},${cm(c.y)},${c.bok},${c.sciecie}`);
  for (const q of ktx.ronda) if (q.x + q.R > r.x0 - Z && q.x - q.R < r.x1 + Z && q.y + q.R > r.y0 - Z && q.y - q.R < r.y1 + Z) wys.push(`r${cm(q.x)},${cm(q.y)},${cm(q.a)},${cm(q.b)},${Math.round(Math.atan2(q.s, q.c) * 1e4)}`);
  for (const q of ktx.rzuty) if (q.x1 > r.x0 - Z && q.x0 < r.x1 + Z && q.y1 > r.y0 - Z && q.y0 < r.y1 + Z) wys.push(`m${q.opis}`);
  for (const q of ktx.budowle) if (q.x1 > r.x0 - Z && q.x0 < r.x1 + Z && q.y1 > r.y0 - Z && q.y0 < r.y1 + Z) wys.push(`b${q.opis}`);
  const opis = [
    C.g, C.N, l.klasa, znak, l.p.map((q) => `${cm(q[0])},${cm(q[1])}`).join(' '), k0.opis, k1.opis,
    T.map((t) => `${cm(t.s)}:${t.przed.map(cm).join(',')}:${t.po.map(cm).join(',')}`).join(';'),
    kand.map((e) => ktx.podpisKr[e]).sort().join(';'), wys.join(';')
  ].join('#');
  return { l, L, znak, k0, k1, T, kand, podpis: skrot(opis) };
}

/**
 * GEOMETRIA STRONY (bez malowania): { linia, kol: [{ s0, s1 (σ), a0, a1, am (parametry linii), o0, o1, om (osi
 * łańcucha — malowanie), ex, ey, nx, ny (punkt krawędzi w środku kolumny i normalna w głąb), D (głębokości granic
 * rzędów), ist, wiel, sr }] }. Ziemia dzieli się na kawałki między narożami (koniec łańcucha, zakręt wewnętrzny); kolumny
 * kawałka od naroży prostych mają szerokość rzędów drogi (ramienia) poprzecznej.
 */
function geometriaStrony(ktx, pr) {
  const { L, znak, k0, k1, T } = pr;
  const { C } = ktx;
  const aA = Math.min(k0.trim, L.L), aB = Math.max(aA, L.L - k1.trim);
  const sA = sigmaZOsi(L, aA, znak), sB = sigmaZOsi(L, aB, znak);
  const kaw = [];
  let s0 = sA, T0 = k0.T;
  for (const t of T) {
    if (!(t.s > sA + C.g / 2 && t.s < sB - C.g / 2)) continue;
    kaw.push([s0, t.s, T0, t.przed]);
    s0 = t.s; T0 = t.po;
  }
  kaw.push([s0, sB, T0, k1.T]);
  const kol = [];
  kaw.forEach(([a, b, Ta, Tb], nk) => {
    let s = a;
    for (const wd of szerokosciKolumn(b - a, Ta, Tb, C.g)) { const K = kolumna(ktx, pr, s, s + wd); K.kaw = nk; kol.push(K); s += wd; }
  });
  return { kol, linia: L, styki: stykiKawalkow(kol) };
}

/** Wielokąty stykają się: ramki, potem krawędzie bliżej niż `tol` (wierzchołek w środku drugiego też). */
function stykajaSie(P, Q, tol) {
  let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity, c0 = Infinity, c1 = -Infinity, d0 = Infinity, d1 = -Infinity;
  for (const [x, y] of P) { a0 = Math.min(a0, x); a1 = Math.max(a1, x); b0 = Math.min(b0, y); b1 = Math.max(b1, y); }
  for (const [x, y] of Q) { c0 = Math.min(c0, x); c1 = Math.max(c1, x); d0 = Math.min(d0, y); d1 = Math.max(d1, y); }
  if (a0 > c1 + tol || c0 > a1 + tol || b0 > d1 + tol || d0 > b1 + tol) return false;
  if (wWielokacie(Q, P[0][0], P[0][1]) || wWielokacie(P, Q[0][0], Q[0][1])) return true;
  for (let i = 0; i < P.length; i++) {
    const A = P[i], B = P[(i + 1) % P.length];
    for (let k = 0; k < Q.length; k++) {
      const C = Q[k], D = Q[(k + 1) % Q.length];
      if (Math.min(odlOdcinka(A[0], A[1], C[0], C[1], D[0], D[1]), odlOdcinka(B[0], B[1], C[0], C[1], D[0], D[1]), odlOdcinka(C[0], C[1], A[0], A[1], B[0], B[1]), odlOdcinka(D[0], D[1], A[0], A[1], B[0], B[1])) <= tol) return true;
    }
  }
  return false;
}

/**
 * Styki komórek między KAWAŁKAMI strony (ramiona przy narożu zakrętu — kolumny nie są tam sąsiadami po numerze):
 * mapa 'c,j' → [[c', j']] dla komórek stykających się ostatnich kolumn kawałka i pierwszych następnego.
 */
function stykiKawalkow(kol) {
  const styki = new Map();
  const dodaj = (c, j, c2, j2) => { const k = `${c},${j}`; if (!styki.has(k)) styki.set(k, []); styki.get(k).push([c2, j2]); };
  for (let c = 0; c + 1 < kol.length; c++) {
    if (kol[c].kaw === kol[c + 1].kaw) continue;
    const A = [], B = [];
    for (let q = c; q >= 0 && kol[q].kaw === kol[c].kaw && c - q < 8; q--) A.push(q);
    for (let q = c + 1; q < kol.length && kol[q].kaw === kol[c + 1].kaw && q - c - 1 < 8; q++) B.push(q);
    for (const ca of A) for (let ja = 0; ja < kol[ca].ist.length; ja++) {
      if (!kol[ca].ist[ja]) continue;
      for (const cb of B) for (let jb = 0; jb < kol[cb].ist.length; jb++) {
        if (kol[cb].ist[jb] && stykajaSie(kol[ca].wiel[ja], kol[cb].wiel[jb], 0.3)) { dodaj(ca, ja, cb, jb); dodaj(cb, jb, ca, ja); }
      }
    }
  }
  return styki;
}

/** Kolumna [σ0, σ1] strony: rzędy z promienia w środku, okno własne, istnienie i wielokąty komórek. */
function kolumna(ktx, pr, s0, s1) {
  const { l, L, znak, kand } = pr;
  const { seg } = ktx;
  const pm = punktStrony(L, znak, (s0 + s1) / 2, 0);
  const p0 = punktStrony(L, znak, s0, 0, 1), p1 = punktStrony(L, znak, s1, 0, -1);
  const om = doOsi(L, pm.a), o0 = doOsi(L, p0.a), o1 = doOsi(L, p1.a);
  // okno własnej drogi (parametry osi łańcucha); kolumna przy narożu zakrętu — z całą połową łuku po swojej stronie
  let w0 = Math.min(o0, o1), w1 = Math.max(o0, o1);
  for (const nar of L.naroza) {
    const c0 = L.cum[nar.iN - 1], cN = L.cum[nar.iN], c1 = L.cum[nar.iN + 1];
    if (p0.a < cN - 1e-9 && p1.a > c0 + 1e-9) { w0 = Math.min(w0, nar.a0); w1 = Math.max(w1, nar.am); }
    if (p0.a < c1 - 1e-9 && p1.a > cN + 1e-9) { w0 = Math.min(w0, nar.am); w1 = Math.max(w1, nar.a1); }
  }
  const rz = rzedyPromienia(ktx, pm.x, pm.y, pm.nx, pm.ny, l.id, om);
  const D = new Float64Array(rz.length + 1);
  for (let j = 0; j < rz.length; j++) D[j + 1] = D[j] + rz[j];
  const K = {
    s0, s1, a0: p0.a, a1: p1.a, am: pm.a, o0, o1, om, w0, w1, ex: pm.x, ey: pm.y, nx: pm.nx, ny: pm.ny, D,
    ist: new Uint8Array(rz.length), wiel: new Array(rz.length).fill(null), sr: new Array(rz.length).fill(null)
  };
  // okno: odcinki zachodzące na nie dodatnią długością (sąsiedni za granicą okna — już cudzy, remis rozstrzyga kierunek)
  const wlasne = kand.filter((e) => seg.lanc[e] === l.id && seg.a1[e] > w0 + 1e-6 && seg.a0[e] < w1 - 1e-6);
  for (let j = 0; j < rz.length; j++) {
    const dm = (D[j] + D[j + 1]) / 2;
    const cx = pm.x + pm.nx * dm, cy = pm.y + pm.ny * dm;
    if (!istnieje(ktx, l, K, cx, cy, wlasne, kand)) continue;
    // komórka, którą zdjęła sama budowla: jej grunt dostaje obrzeże (`obrzezaBudowli.js`)
    const bud = ktx.budowle.find((q) => cx > q.x0 && cx < q.x1 && cy > q.y0 && cy < q.y1 && wBudowli(q.b, cx, cy, ZAPAS_KOMOREK));
    if (bud) { (K.zdjete ??= []).push([j, wielokatKomorki(L, znak, s0, s1, D[j], D[j + 1]), bud.b.id]); continue; }
    K.ist[j] = 1;
    K.sr[j] = [r2(cx), r2(cy)];
    K.wiel[j] = wielokatKomorki(L, znak, s0, s1, D[j], D[j + 1]);
  }
  return K;
}

/** Kierunek odcinka `e` w [0, π) (remis odległości: wygrywa droga o mniejszym kierunku — tak samo z obu stron). */
function kierunekOdcinka(seg, e) {
  const a = Math.atan2(seg.by[e] - seg.ay[e], seg.bx[e] - seg.ax[e]);
  return ((a % Math.PI) + Math.PI) % Math.PI;
}

/** Istnienie komórki o środku (cx, cy) — zasada w nagłówku pliku. */
function istnieje(ktx, l, K, cx, cy, wlasne, kand) {
  const { seg, cyt, ronda, teren } = ktx;
  if (cyt && odlCokolu(cyt, cx, cy) < 0.5) return false;
  if (teren && !teren.wolno(cx, cy)) return false;
  for (const q of ktx.rzuty) if (cx > q.x0 && cx < q.x1 && cy > q.y0 && cy < q.y1 && odlOdcinka(cx, cy, q.ax, q.ay, q.bx, q.by) < q.r) return false;
  for (const r of ronda) {
    const dx = cx - r.x, dy = cy - r.y, lx = dx * r.c + dy * r.s, ly = -dx * r.s + dy * r.c;
    if ((lx / r.a) ** 2 + (ly / r.b) ** 2 < 1) return false;
  }
  let dW = Infinity, eW = -1;
  for (const e of wlasne) {
    const d = odlOdcinka(cx, cy, seg.ax[e], seg.ay[e], seg.bx[e], seg.by[e]) - seg.w[e];
    if (d < dW - 1e-9) { dW = d; eW = e; }
  }
  if (!Number.isFinite(dW) || dW < 0) return false;      // środek w korytarzu własnej drogi
  for (const e of kand) {
    if (seg.lanc[e] === l.id && seg.a1[e] > K.w0 + 1e-6 && seg.a0[e] < K.w1 - 1e-6) continue;
    const ax = seg.ax[e], ay = seg.ay[e], bx = seg.bx[e], by = seg.by[e], zas = dW + seg.w[e] + 1e-3;
    if (cx < Math.min(ax, bx) - zas || cx > Math.max(ax, bx) + zas || cy < Math.min(ay, by) - zas || cy > Math.max(ay, by) + zas) continue;
    const d = odlOdcinka(cx, cy, ax, ay, bx, by) - seg.w[e];
    if (d < dW - 1e-3) return false;
    if (d <= dW + 1e-3) {
      const kW = kierunekOdcinka(seg, eW), kE = kierunekOdcinka(seg, e);
      if (Math.abs(kE - kW) > 1e-6) { if (kE < kW) return false; }
      else if (kluczOdcinka(ktx, e, cx, cy) < kluczOdcinka(ktx, eW, cx, cy)) return false;
    }
  }
  return true;
}

// ------------------------------------------------------------------------------------------------ komórki miasta

/**
 * KOMÓRKI MIASTA: strony wszystkich łańcuchów z geometrią (pamięć po podpisie w `miasto.pamiecKomorek`) i kodami
 * malowania. Zapisuje i zwraca `miasto.komorki` = { strony: [{ klucz, lanc, znak, geo, kody, obraz }], ktx, wgObrazu }
 * — `kody[c]` napis kodów rzędów kolumny c, `obraz` — podpis geometrii i malowania (klucz siatki obrazu strony).
 */
export function liczKomorki(miasto) {
  const st = miasto.stan;
  const ktx = kontekstKomorek(st, miasto.teren);
  if (!miasto.pamiecKomorek) miasto.pamiecKomorek = new Map();
  const pam = miasto.pamiecKomorek;
  const strony = [];
  const uzyte = new Set();
  for (const l of ktx.lancuchy) {
    for (const znak of [1, -1]) {
      if (l.bezKomorek || l.kr.some((e, i) => st.krawedzie[e].wyspa === stronaKrawedzi(l.zg[i], znak))) continue;
      const pr = przygotujStrone(ktx, l, znak);
      let geo = pam.get(pr.podpis);
      if (!geo) {
        geo = geometriaStrony(ktx, pr);
        pam.set(pr.podpis, geo);
        if (miasto.liczby) miasto.liczby.stronyLiczone = (miasto.liczby.stronyLiczone || 0) + 1;
      }
      uzyte.add(pr.podpis);
      const S = { klucz: pr.podpis, lanc: l, znak, geo, kody: null, obraz: '' };
      S.kody = kodyStrony(st, S);
      S.obraz = `${pr.podpis}|${skrot(S.kody.join('/'))}`;
      strony.push(S);
    }
  }
  // pamięć geometrii: obecne strony i ostatnio używane (cofnij)
  if (pam.size > 3 * uzyte.size + 300) for (const k of pam.keys()) { if (pam.size <= 2 * uzyte.size + 150) break; if (!uzyte.has(k)) pam.delete(k); }
  const wgObrazu = new Map(strony.map((S, i) => [S.obraz, i]));
  miasto.komorki = { strony, ktx, wgObrazu, indeks: null };
  return miasto.komorki;
}

/** Kody malowania kolumn strony (napis długości liczby rzędów kolumny, '-' — pusta): przedział krawędzi pod środkiem. */
function kodyStrony(stan, S) {
  const l = S.lanc;
  return S.geo.kol.map((K) => {
    const i = odcinekOsi(l, K.om), L = l.cum[i + 1] - l.cum[i];
    const tS = L > 0 ? (K.om - l.cum[i]) / L : 0, t = l.zg[i] ? tS : 1 - tS;
    let krotka = null;
    for (const [t0, t1, k] of stan.krawedzie[l.kr[i]].strefy?.[stronaKrawedzi(l.zg[i], S.znak)] || []) if (t >= t0 - 1e-9 && t <= t1 + 1e-9) { krotka = k; break; }
    let s = '';
    for (let j = 0; j < K.ist.length; j++) s += krotka ? krotka[j] || KOD_PUSTY : KOD_PUSTY;
    return s;
  });
}

/** Typ strefy komórki (null — pusta). */
export const typKomorki = (S, c, j) => TYP_KODU[S.kody[c][j]] || null;

/** Indeks komórek (kubełki 64 m po ramkach) — budowany przy pierwszym zapytaniu. */
function indeksKomorek(K) {
  if (K.indeks) return K.indeks;
  const B = 64, m = new Map();
  K.strony.forEach((S, si) => S.geo.kol.forEach((kol, c) => kol.wiel.forEach((P, j) => {
    if (!P) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of P) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    for (let ix = Math.floor(x0 / B); ix <= Math.floor(x1 / B); ix++) for (let iy = Math.floor(y0 / B); iy <= Math.floor(y1 / B); iy++) {
      const k = `${ix},${iy}`;
      let l = m.get(k); if (!l) { l = []; m.set(k, l); } l.push([si, c, j]);
    }
  })));
  K.indeks = { B, m };
  return K.indeks;
}

/** Komórka pod punktem (x, y): { si, c, j } (przy kilku — bliższa swojej drogi) albo null. */
export function komorkaPod(K, x, y) {
  const { B, m } = indeksKomorek(K);
  let best = null;
  for (const [si, c, j] of m.get(`${Math.floor(x / B)},${Math.floor(y / B)}`) || []) {
    const kol = K.strony[si].geo.kol[c];
    if (!wWielokacie(kol.wiel[j], x, y)) continue;
    const d = (kol.D[j] + kol.D[j + 1]) / 2;
    if (!best || d < best.d) best = { si, c, j, d };
  }
  return best ? { si: best.si, c: best.c, j: best.j } : null;
}

/**
 * Sąsiedzi komórki (c, j) w stronie: ten sam słup ±1 rząd, sąsiednie kolumny tego samego kawałka — rzędy zachodzące
 * na głębokości; przy narożu zakrętu — komórki drugiego ramienia, które się stykają (`geo.styki`).
 */
export function sasiedziWStronie(geo, c, j) {
  const out = [[c, j - 1], [c, j + 1]];
  const K0 = geo.kol[c];
  for (const cc of [c - 1, c + 1]) {
    const Kc = geo.kol[cc];
    if (!Kc || Kc.kaw !== K0.kaw) continue;
    for (let jj = 0; jj < Kc.ist.length; jj++) if (Math.min(K0.D[j + 1], Kc.D[jj + 1]) - Math.max(K0.D[j], Kc.D[jj]) > 0.5) out.push([cc, jj]);
  }
  for (const q of geo.styki?.get(`${c},${j}`) || []) out.push(q);
  return out;
}

/**
 * WYLANIE z komórki `kom`: wszystkie stykające się komórki tej strony (do najbliższych skrzyżowań) w tym samym stanie
 * co ona (wolne — wolne, typ X — typ X). Lista { si, c, j } po kolumnach i rzędach.
 */
export function zasiegWylania(K, kom) {
  const S = K.strony[kom.si], geo = S.geo;
  const kod0 = S.kody[kom.c][kom.j];
  const odw = new Set([`${kom.c},${kom.j}`]), stos = [[kom.c, kom.j]], out = [];
  while (stos.length) {
    const [c, j] = stos.pop();
    out.push({ si: kom.si, c, j });
    for (const [cc, jj] of sasiedziWStronie(geo, c, j)) {
      const Kc = geo.kol[cc];
      if (!Kc || jj < 0 || jj >= Kc.ist.length || !Kc.ist[jj] || S.kody[cc][jj] !== kod0) continue;
      const k = `${cc},${jj}`;
      if (odw.has(k)) continue;
      odw.add(k); stos.push([cc, jj]);
    }
  }
  return out.sort((a, b) => a.c - b.c || a.j - b.j);
}

/** Rzut punktu na linię strony: { a (parametr linii), d (głębokość od krawędzi chodnika, < 0 — po drugiej stronie osi) }. */
function rzutNaStrone(S, x, y) {
  const L = S.geo.linia;
  let best = null;
  for (let k = 0; k < L.p.length - 1; k++) {
    const A = L.p[k], B = L.p[k + 1], dx = B[0] - A[0], dy = B[1] - A[1], L2 = dx * dx + dy * dy || 1e-12;
    const t = Math.max(0, Math.min(1, ((x - A[0]) * dx + (y - A[1]) * dy) / L2));
    const px = A[0] + dx * t, py = A[1] + dy * t, d = Math.hypot(x - px, y - py);
    if (!best || d < best.d) best = { d, k, t, kr: dx * (y - A[1]) - dy * (x - A[0]) };
  }
  const a = L.cum[best.k] + best.t * (L.cum[best.k + 1] - L.cum[best.k]);
  const poStronie = (best.kr >= 0) === (S.znak > 0);
  return { a, d: poStronie ? best.d - L.w : -best.d - L.w };
}

/**
 * PROSTOKĄT komórek strony komórki `kom` do punktu (x, y): kolumny od–do (rzut punktu na drogę) × rzędy od–do
 * (głębokość punktu). Lista istniejących komórek { si, c, j }.
 */
export function komorkiProstokata(K, kom, x, y) {
  const S = K.strony[kom.si], kol = S.geo.kol;
  if (!kol.length) return [];
  const { a, d } = rzutNaStrone(S, x, y);
  const s = sigmaZOsi(S.geo.linia, a, S.znak);
  let c1 = kol.findIndex((K0) => s >= K0.s0 - 1e-9 && s <= K0.s1 + 1e-9);
  if (c1 < 0) c1 = s < kol[0].s0 ? 0 : kol.length - 1;
  const Kc = kol[c1];
  let j1 = 0;
  while (j1 < Kc.ist.length - 1 && d > Kc.D[j1 + 1]) j1++;
  const c0 = Math.min(kom.c, c1), cK = Math.max(kom.c, c1), j0 = Math.min(kom.j, j1), jK = Math.max(kom.j, j1);
  const out = [];
  for (let c = c0; c <= cK; c++) for (let j = j0; j <= jK; j++) if (kol[c].ist[j]) out.push({ si: kom.si, c, j });
  return out;
}

// ------------------------------------------------------------------------------------------------ malowanie

/**
 * Malowanie rzędów `j0…j1` kodem `kod` na przedziale [t0, t1] listy przedziałów krawędzi [[t0, t1, 'mmhh--']]
 * (posortowanej, rozłącznej): pozostałe rzędy bez zmian, sąsiednie przedziały o tym samym napisie scalone, puste
 * odrzucone.
 */
export function malujRzedy(lista, t0, t1, j0, j1, kod, N = KOMORKI.rzedy) {
  const pusta = KOD_PUSTY.repeat(N);
  const L = lista || [];
  const pk = new Set([t0, t1]);
  for (const [a, b] of L) { if (a > t0 && a < t1) pk.add(a); if (b > t0 && b < t1) pk.add(b); }
  const ciecia = [...pk].sort((p, q) => p - q);
  const out = [];
  for (const [a, b, k] of L) {
    if (a < t0) out.push([a, Math.min(b, t0), k]);
    if (b > t1) out.push([Math.max(a, t1), b, k]);
  }
  for (let i = 0; i + 1 < ciecia.length; i++) {
    const a = ciecia[i], b = ciecia[i + 1];
    if (b - a < 1e-7) continue;
    const m = (a + b) / 2;
    let stary = pusta;
    for (const [p, q, k] of L) if (p <= m && m <= q) { stary = k; break; }
    let k = '';
    for (let j = 0; j < N; j++) k += j >= j0 && j <= j1 ? kod : stary[j] || KOD_PUSTY;
    out.push([a, b, k]);
  }
  out.sort((p, q) => p[0] - q[0]);
  const sc = [];
  for (const p of out) {
    if (p[1] - p[0] < 1e-4 || p[2] === pusta) continue;
    const o = sc[sc.length - 1];
    if (o && o[2] === p[2] && p[0] - o[1] < 1e-4) o[1] = r4(p[1]);
    else sc.push([r4(p[0]), r4(p[1]), p[2]]);
  }
  return sc;
}

/**
 * MALOWANIE KOMÓREK `lista` ({ si, c, j }) typem `typ` (null — czyści): przedziały parametru krawędzi pod kolumnami
 * komórek, rząd po rzędzie. Zwraca nową tablicę krawędzi (kopie z malowaniem).
 */
export function malujKomorki(stan, K, lista, typ) {
  const kod = typ ? STREFY_BUDOWY[typ].kod : KOD_PUSTY;
  const wg = new Map();      // 'e|strona|j' → [[t0, t1]]
  for (const { si, c, j } of lista) {
    const S = K.strony[si], l = S.lanc, kol = S.geo.kol[c];
    const o0 = Math.min(kol.o0, kol.o1), o1 = Math.max(kol.o0, kol.o1);
    const i0 = odcinekOsi(l, o0), i1 = odcinekOsi(l, o1);
    for (let i = i0; i <= i1; i++) {
      const lo = Math.max(o0, l.cum[i]), hi = Math.min(o1, l.cum[i + 1]), L = l.cum[i + 1] - l.cum[i];
      if (hi - lo < 1e-6 || !(L > 0)) continue;
      let t0 = (lo - l.cum[i]) / L, t1 = (hi - l.cum[i]) / L;
      if (!l.zg[i]) [t0, t1] = [1 - t1, 1 - t0];
      const kl = `${l.kr[i]}|${stronaKrawedzi(l.zg[i], S.znak)}|${j}`;
      if (!wg.has(kl)) wg.set(kl, []);
      wg.get(kl).push([Math.max(0, t0), Math.min(1, t1)]);
    }
  }
  const krawedzie = stan.krawedzie.map((q) => ({ ...q, ...(q.strefy ? { strefy: { L: (q.strefy.L || []).map((x) => x.slice()), P: (q.strefy.P || []).map((x) => x.slice()) } } : {}) }));
  const klucze = [...wg.keys()].sort();
  for (const kl of klucze) {
    const [es, strona, js] = kl.split('|');
    const k = krawedzie[Number(es)], j = Number(js);
    const przedz = wg.get(kl).sort((p, q) => p[0] - q[0]);
    const scal = [];
    for (const p of przedz) { const o = scal[scal.length - 1]; if (o && p[0] - o[1] < 1e-6) o[1] = Math.max(o[1], p[1]); else scal.push(p.slice()); }
    let lst = k.strefy?.[strona] || [];
    for (const [t0, t1] of scal) lst = malujRzedy(lst, t0, t1, j, j, kod);
    const inna = strona === 'L' ? 'P' : 'L';
    const q = { L: [], P: [] };
    q[strona] = lst; q[inna] = k.strefy?.[inna] || [];
    if (q.L.length || q.P.length) k.strefy = q; else delete k.strefy;
  }
  return krawedzie;
}
