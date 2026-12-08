// City builder — DODATKI DRÓG DO GRUNTU (kawałki jak `gruntMiasta`, scalane z jego kawałkami dróg na stronie):
//  - ZAMKNIĘTY KONIEC drogi (węzeł o jednym ramieniu, poza bramą w portalu cytadeli): półkole jezdni z krawężnikiem,
//    pierścień chodnika z licem i nos pasa środkowego — dokładnie zaokrąglony koniec korytarza drogi, który odejmują
//    strefy (`pas` z końcami zaokrąglonymi), więc grunt i strefa stykają się bez szczeliny;
//  - ZWĘŻENIE przejścia klas (`przejsciaDrog.js`) i WYPEŁNIENIE koła korytarza szerszej drogi za węzłem (chodnik);
//  - RONDA gracza: pierścień z jedną jezdnią okrężną i wloty z narożami (`rondaDrog.js`).
// Czysty JS (przeglądarka i Node), bez three, DOM i Math.random — wynik zależy tylko od stanu (i okna).
import { Bufor } from '../cityPlan/grunt/bufor.js';
import { KAWALEK } from '../cityPlan/grunt/gruntMiasta.js';
import { PRZEKROJE, WYS, R, LINIE_SWIETLNE, krawedzJezdni, krawedzPasa, swiatloDrogi } from '../cityPlan/grunt/przekroje.js';
import { kolo, wielokat, pas, czesc, roznica, naTrojkaty, naWielokaty } from '../cityPlan/ksztalty.js';
import { przejsciaStanu } from './przejsciaDrog.js';
import { rondaStanu, rysujRondo } from './rondaDrog.js';

/** Odcinki półkola końca drogi (co 7,5°: strzałka przy chodniku arterii 0,08 m). */
const N_LUKU = 24;

/** Barwa i odstęp latarń drogi klasy (noc.w < 0 — plama okrągła wokół środka końca). */
function nocKonca(klasa, we) {
  const sw = swiatloDrogi(klasa, 'osiedla');
  return [sw[0] * sw[3], sw[1] * sw[3], sw[2] * sw[3], -(we + 10)];
}

/**
 * Zamknięty koniec drogi klasy `klasa` w węźle N; `f` — kierunek z drogi na zewnątrz (jednostkowy). Półkole po stronie
 * `f`: jezdnia (promień krawędzi jezdni), krawężnik (lico ku jezdni i wierzch 0,3 m), chodnik do krawędzi pasa, lico
 * zewnętrzne do terenu, nos pasa środkowego (zieleń z krawężnikiem). Współrzędne wzoru (s, t) — położenie względem N.
 */
export function koncowkaDrogi(B, N, f, klasa) {
  const p = PRZEKROJE[klasa];
  if (!p) return;
  const we = krawedzJezdni(p), wz = krawedzPasa(p), m = p.m;
  const n = [-f[1], f[0]];
  const noc = nocKonca(klasa, we);
  const lok = (r, k) => { const a = -Math.PI / 2 + (Math.PI * k) / N_LUKU; return [r * Math.cos(a), r * Math.sin(a)]; };
  const pkt = (r, k) => { const [s, t] = lok(r, k); return [N[0] + s * f[0] + t * n[0], N[1] + s * f[1] + t * n[1]]; };
  B.zacznij('grunt', N[0], N[1]);
  // jezdnia
  B.pedzel(R.jezdnia, noc, 0);
  const obw = [], uv = [];
  for (let k = 0; k <= N_LUKU; k++) { obw.push(pkt(we, k)); uv.push(lok(we, k)); }
  B.wachlarz(N[0], N[1], WYS.jezdnia, obw, false, [0, 0], uv);
  // pierścienie poziome (wierzch krawężnika, chodnik): r0 → r1 na wysokości z
  const pierscien = (r0, r1, z) => {
    for (let k = 0; k < N_LUKU; k++) {
      const a0 = pkt(r0, k), a1 = pkt(r1, k), b1 = pkt(r1, k + 1), b0 = pkt(r0, k + 1);
      const ua0 = lok(r0, k), ua1 = lok(r1, k), ub1 = lok(r1, k + 1), ub0 = lok(r0, k + 1);
      const i0 = B.v(a0[0], a0[1], z, 0, 0, 1, ua0[0], ua0[1]), i1 = B.v(a1[0], a1[1], z, 0, 0, 1, ua1[0], ua1[1]);
      const i2 = B.v(b1[0], b1[1], z, 0, 0, 1, ub1[0], ub1[1]), i3 = B.v(b0[0], b0[1], z, 0, 0, 1, ub0[0], ub0[1]);
      B.q(i0, i1, i2, i3);
    }
  };
  // ściany wzdłuż łuku promienia r: strona +1 — ku N (punkty idą przeciwnie do zegara wokół N)
  const sciany = (r, z0, z1, strona) => {
    for (let k = 0; k < N_LUKU; k++) { const a = pkt(r, k), b = pkt(r, k + 1); B.sciana(a[0], a[1], b[0], b[1], z0, z1, z0, z1, strona); }
  };
  if (p.brzeg !== 'kraweznik') return;
  B.pedzel(R.kraweznik);
  sciany(we, WYS.jezdnia, WYS.chodnik, 1);
  pierscien(we, we + 0.3, WYS.chodnik);
  B.pedzel(R.chodnik, noc, 0);
  pierscien(we + 0.3, wz, WYS.chodnik);
  B.pedzel(R.kraweznik);
  sciany(wz, 0, WYS.chodnik, -1);
  // nos pasa środkowego (aleja, arteria)
  if (m > 0.3) {
    B.pedzel(R.zielen, noc, 0);
    const nos = [], uvN = [];
    for (let k = 0; k <= N_LUKU; k++) { nos.push(pkt(m, k)); uvN.push(lok(m, k)); }
    B.wachlarz(N[0], N[1], WYS.chodnik, nos, false, [0, 0], uvN);
    B.pedzel(R.kraweznik);
    sciany(m, WYS.jezdnia, WYS.chodnik, -1);
  }
}

/** Sąsiedztwo stanu: węzeł → [id krawędzi]. */
function sasiedztwo(stan) {
  const adj = stan.wezly.map(() => []);
  stan.krawedzie.forEach((k, i) => { adj[k.a].push(i); adj[k.b].push(i); });
  return adj;
}

const gladko = (x) => { const t = x < 0 ? 0 : x > 1 ? 1 : x; return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const rot = (d) => [-d[1], d[0]];

/**
 * Stacje zwężenia: punkty osi co ≤ 2 m (i w wierzchołkach ścieżki) z kierunkiem do przodu (od węzła ku szerokiej
 * drodze) i normalną w lewo; s = 0 w węźle (normalna prostopadła do wąskiej drogi — jak jej ucięcie w gruncie), s = L
 * w punkcie cięcia (prostopadła do szerokiej krawędzi — jak ucięcie jej kawałka w planie).
 */
function stacjeZwezenia(p) {
  const P = p.sciezka;
  const cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const L = cum[cum.length - 1];
  const sy = new Set([0, L]);
  for (const c of cum) sy.add(c);
  const n = Math.max(2, Math.ceil(L / 2));
  for (let k = 1; k < n; k++) sy.add((L * k) / n);
  const S = [...sy].filter((v) => v >= 0 && v <= L + 1e-9).sort((a, b) => a - b).filter((v, i, a) => i === 0 || v - a[i - 1] > 0.05);
  const f0 = [-p.dN[0], -p.dN[1]], f1 = p.dC;
  return S.map((s) => {
    let j = 1;
    while (j < P.length - 1 && cum[j] < s - 1e-9) j++;
    const l = cum[j] - cum[j - 1] || 1, t = Math.max(0, Math.min(1, (s - cum[j - 1]) / l));
    const x = P[j - 1][0] + (P[j][0] - P[j - 1][0]) * t, y = P[j - 1][1] + (P[j][1] - P[j - 1][1]) * t;
    let f = [(P[j][0] - P[j - 1][0]) / l, (P[j][1] - P[j - 1][1]) / l];
    // w wierzchołku ścieżki — średnia kierunków sąsiednich odcinków
    if (t >= 1 - 1e-9 && j < P.length - 1) {
      const l2 = cum[j + 1] - cum[j] || 1, g = [(P[j + 1][0] - P[j][0]) / l2, (P[j + 1][1] - P[j][1]) / l2];
      const sx = f[0] + g[0], sy2 = f[1] + g[1], ls = Math.hypot(sx, sy2) || 1;
      f = [sx / ls, sy2 / ls];
    }
    // przy węźle i przy cięciu — kierunki ucięć gruntu (płynnie na 3 m)
    const a0 = gladko(1 - s / Math.min(3, L / 3)), a1 = gladko(1 - (L - s) / Math.min(3, L / 3));
    f = [lerp(f[0], f0[0], a0), lerp(f[1], f0[1], a0)];
    f = [lerp(f[0], f1[0], a1), lerp(f[1], f1[1], a1)];
    const lf = Math.hypot(f[0], f[1]) || 1;
    f = [f[0] / lf, f[1] / lf];
    return { s, x, y, f, n: rot(f) };
  });
}

/**
 * ZWĘŻENIE (przejście klas) `p` (`przejsciaStanu`): od węzła (przekrój wąski) do punktu cięcia (przekrój szeroki)
 * jezdnia, pas środkowy, pasy ruchu i krawężnik przechodzą płynnie (wygładzony krok), chodnik sięga krawędzi pasa
 * szerokiej drogi na całej długości; oś wąskiej drogi (linia podwójna / przerywana) do nosa pasa środkowego, linie
 * pasów dodatkowych szerokiej drogi kończą się w połowie. Współrzędna wzoru s liczy się od punktu cięcia (ujemna ku
 * węzłowi) — kreski i latarnie idą dalej po kawałku szerokiej krawędzi w planie gruntu.
 */
function rysujZwezenie(B, p) {
  const pN = PRZEKROJE[p.klasaN], pW = PRZEKROJE[p.klasaW];
  if (!pN || !pW) return;
  const weN = krawedzJezdni(pN), weW = krawedzJezdni(pW), wz = krawedzPasa(pW);
  const st = stacjeZwezenia(p);
  const L = p.L;
  const prof = st.map((q) => {
    const sg = gladko(q.s / L);
    return { we: lerp(weN, weW, sg), m: lerp(pN.m, pW.m, sg), mi: lerp(pN.mi, pW.mi, sg), w: lerp(pN.w, pW.w, sg) };
  });
  const sw = swiatloDrogi(p.klasaW, 'osiedla');
  const noc = [sw[0] * sw[3], sw[1] * sw[3], sw[2] * sw[3], pW.latarnie];
  const ls = LINIE_SWIETLNE[p.klasaW];
  const lsNoc = ls ? [ls[0] * ls[3], ls[1] * ls[3], ls[2] * ls[3], 0] : null;
  const pt = (q, t) => [q.x + q.n[0] * t, q.y + q.n[1] * t];
  // pas poziomy między przesunięciami t0(i), t1(i) dwóch kolejnych stacji
  const pasPoziomy = (i, t0a, t1a, t0b, t1b, z) => {
    const a = st[i], b = st[i + 1];
    const A0 = pt(a, t0a), A1 = pt(a, t1a), B1 = pt(b, t1b), B0 = pt(b, t0b);
    const sa = a.s - L, sb = b.s - L;
    const v0 = B.v(A0[0], A0[1], z, 0, 0, 1, sa, t0a), v1 = B.v(A1[0], A1[1], z, 0, 0, 1, sa, t1a);
    const v2 = B.v(B1[0], B1[1], z, 0, 0, 1, sb, t1b), v3 = B.v(B0[0], B0[1], z, 0, 0, 1, sb, t0b);
    B.q(v0, v1, v2, v3);
  };
  const scianaWzdluz = (i, ta, tb, z0, z1, strona) => {
    const A = pt(st[i], ta), C = pt(st[i + 1], tb);
    B.sciana(A[0], A[1], C[0], C[1], z0, z1, z0, z1, strona);
  };
  let nosZrobiony = false;
  for (let i = 0; i < st.length - 1; i++) {
    const a = prof[i], b = prof[i + 1];
    const mx = (st[i].x + st[i + 1].x) / 2, my = (st[i].y + st[i + 1].y) / 2;
    B.zacznij('grunt', mx, my);
    // jezdnia
    B.pedzel(R.jezdnia, noc, (a.we + b.we) / 2 + 1);
    pasPoziomy(i, -a.we, a.we, -b.we, b.we, WYS.jezdnia);
    // pas środkowy (nos tam, gdzie zaczyna się szerszy niż 0,25 m)
    const zM = a.m >= 0.25 && b.m >= 0.25;
    if (zM) {
      B.pedzel(R.zielen, noc, (a.we + b.we) / 2 + 1);
      pasPoziomy(i, -a.m, a.m, -b.m, b.m, WYS.chodnik);
      B.pedzel(R.kraweznik);
      scianaWzdluz(i, a.m, b.m, WYS.jezdnia, WYS.chodnik, 1);
      scianaWzdluz(i, -a.m, -b.m, WYS.jezdnia, WYS.chodnik, -1);
      if (!nosZrobiony) {
        // ściana nosa w poprzek (od strony węzła)
        const q = st[i], A = pt(q, -a.m), C = pt(q, a.m);
        B.sciana(A[0], A[1], C[0], C[1], WYS.jezdnia, WYS.chodnik, WYS.jezdnia, WYS.chodnik, 1);
        nosZrobiony = true;
      }
      if (lsNoc && a.m >= 1 && b.m >= 1) {
        B.pedzel(R.swiatlo, lsNoc);
        pasPoziomy(i, a.m + 0.25, a.m + 0.45, b.m + 0.25, b.m + 0.45, WYS.swiatlo);
        pasPoziomy(i, -a.m - 0.45, -a.m - 0.25, -b.m - 0.45, -b.m - 0.25, WYS.swiatlo);
      }
    } else if (a.m < 0.25 && b.m < 0.25) {
      // oś wąskiej drogi
      if (pN.srodek === 'podwojna') {
        B.pedzel(R.farba);
        pasPoziomy(i, 0.06, 0.18, 0.06, 0.18, WYS.farba);
        pasPoziomy(i, -0.18, -0.06, -0.18, -0.06, WYS.farba);
      } else if (pN.srodek === 'przerywana') {
        B.pedzel(R.kreska);
        pasPoziomy(i, -0.06, 0.06, -0.06, 0.06, WYS.farba);
      }
    }
    // linie pasów ruchu: wspólne na całej długości, dodatkowe (szerokiej drogi) od połowy
    B.pedzel(R.kreska);
    for (let k = 1; k < Math.max(pN.n, pW.n); k++) {
      if (k >= pN.n && st[i].s < 0.5 * L) continue;
      const ta = a.m + a.mi + a.w * k, tb = b.m + b.mi + b.w * k;
      if (ta + 0.5 > a.we || tb + 0.5 > b.we) continue;
      pasPoziomy(i, ta - 0.075, ta + 0.075, tb - 0.075, tb + 0.075, WYS.farba);
      pasPoziomy(i, -ta - 0.075, -ta + 0.075, -tb - 0.075, -tb + 0.075, WYS.farba);
    }
    if (pW.brzeg !== 'kraweznik') continue;
    // krawężniki (lico ku jezdni, wierzch 0,3 m), chodnik do krawędzi pasa szerokiej drogi, lico zewnętrzne
    B.pedzel(R.kraweznik);
    scianaWzdluz(i, a.we, b.we, WYS.jezdnia, WYS.chodnik, -1);
    scianaWzdluz(i, -a.we, -b.we, WYS.jezdnia, WYS.chodnik, 1);
    pasPoziomy(i, a.we, a.we + 0.3, b.we, b.we + 0.3, WYS.chodnik);
    pasPoziomy(i, -a.we - 0.3, -a.we, -b.we - 0.3, -b.we, WYS.chodnik);
    B.pedzel(R.chodnik, noc, (a.we + b.we) / 2 + 1);
    pasPoziomy(i, a.we + 0.3, wz, b.we + 0.3, wz, WYS.chodnik);
    pasPoziomy(i, -wz, -a.we - 0.3, -wz, -b.we - 0.3, WYS.chodnik);
    B.pedzel(R.kraweznik);
    scianaWzdluz(i, wz, wz, 0, WYS.chodnik, 1);
    scianaWzdluz(i, -wz, -wz, 0, WYS.chodnik, -1);
  }
}

/**
 * WYPEŁNIENIE przy zwężeniu: koło korytarza szerokiej drogi wokół węzła (promień krawędzi jej pasa) po stronie wąskiej
 * drogi, bez korytarza wąskiej drogi — chodnik z licem po łuku (strefa styka się z nim jak z chodnikiem drogi).
 */
function rysujWypelnienie(B, p, N) {
  if (!p.waska) return 0;
  const pN = PRZEKROJE[p.klasaN], pW = PRZEKROJE[p.klasaW];
  const wzW = krawedzPasa(pW), wzN = krawedzPasa(pN);
  if (wzW - wzN < 0.5) return 0;
  const d = p.dN, n = rot(d), r = wzW + 2;
  const pol = [[N[0] + n[0] * r, N[1] + n[1] * r], [N[0] - n[0] * r, N[1] - n[1] * r], [N[0] - n[0] * r + d[0] * r, N[1] - n[1] * r + d[1] * r], [N[0] + n[0] * r + d[0] * r, N[1] + n[1] * r + d[1] * r]];
  const ks = roznica(czesc(kolo(N[0], N[1], wzW), wielokat(pol)), pas(p.waska, wzN));
  let tr, pier;
  try { tr = naTrojkaty(ks, { tol: 0.05 }); pier = naWielokaty(ks, { tol: 0.05 }); } catch { return 0; }
  if (!tr.indeksy.length) return 0;
  const sw = swiatloDrogi(p.klasaW, 'osiedla');
  B.zacznij('grunt', N[0], N[1]).pedzel(R.chodnik, [sw[0] * sw[3], sw[1] * sw[3], sw[2] * sw[3], -(krawedzJezdni(pW) + 10)], 0);
  const v = [];
  for (let q = 0; q < tr.pozycje.length; q += 2) v.push(B.v(tr.pozycje[q], tr.pozycje[q + 1], WYS.chodnik, 0, 0, 1, tr.pozycje[q] - N[0], tr.pozycje[q + 1] - N[1]));
  for (let q = 0; q < tr.indeksy.length; q += 3) B.t(v[tr.indeksy[q]], v[tr.indeksy[q + 1]], v[tr.indeksy[q + 2]]);
  // lico po łuku (pierścień z wnętrzem po lewej — na zewnątrz w prawo)
  B.pedzel(R.kraweznik);
  for (const ring of pier) {
    const P = ring.p;
    for (let i = 0; i < P.length; i++) {
      const A = P[i], C = P[(i + 1) % P.length];
      const mx = (A[0] + C[0]) / 2, my = (A[1] + C[1]) / 2;
      if (Math.abs(Math.hypot(mx - N[0], my - N[1]) - wzW) > 0.3) continue;
      B.sciana(A[0], A[1], C[0], C[1], 0, WYS.chodnik, 0, WYS.chodnik, -1);
    }
  }
  return 1;
}

/**
 * Dodatki dróg stanu `stan` (kawałki `Bufor`): zamknięte końce, zwężenia przejść klas i wypełnienia przy nich, ronda.
 * `okno` — jak w `gruntMiasta` (prymitywy zaczęte poza oknem odpadają; kawałki w oknie wychodzą takie same jak
 * z całego stanu). `przejscia`, `ronda` — gotowe listy `przejsciaStanu` / `rondaStanu` (opcjonalnie). Zwraca
 * { kawalki, liczby }.
 */
export function dodatkiDrog(stan, { okno = null, przejscia = null, ronda = null } = {}) {
  const B = new Bufor(KAWALEK, okno);
  const adj = sasiedztwo(stan);
  let koncowki = 0, zwezenia = 0, wypelnienia = 0;
  for (let i = 0; i < stan.wezly.length; i++) {
    const w = stan.wezly[i];
    if (adj[i].length !== 1 || w.brama) continue;
    const k = stan.krawedzie[adj[i][0]];
    const O = stan.wezly[k.a === i ? k.b : k.a];
    const L = Math.hypot(w.x - O.x, w.y - O.y);
    if (L < 0.05) continue;
    koncowkaDrogi(B, [w.x, w.y], [(w.x - O.x) / L, (w.y - O.y) / L], k.klasa);
    koncowki++;
  }
  for (const p of przejscia || przejsciaStanu(stan)) {
    const r = p.ramka;
    if (okno && (r.x1 < okno.x0 - 1 || r.x0 > okno.x1 + 1 || r.y1 < okno.y0 - 1 || r.y0 > okno.y1 + 1)) continue;
    rysujZwezenie(B, p);
    zwezenia++;
    const N = stan.wezly[p.wezel];
    wypelnienia += rysujWypelnienie(B, p, [N.x, N.y]);
  }
  let rond = 0;
  for (const R0 of ronda || rondaStanu(stan)) {
    const r = R0.rondo, z = Math.max(r.a, r.b) + 20 + Math.max(0, ...R0.wloty.map((w) => w.sCut + 40));
    if (okno && (r.x + z < okno.x0 - 1 || r.x - z > okno.x1 + 1 || r.y + z < okno.y0 - 1 || r.y - z > okno.y1 + 1)) continue;
    rysujRondo(B, R0, rysujZwezenie);
    rond++;
  }
  return { kawalki: B.wynik(), liczby: { koncowki, zwezenia, wypelnienia, ronda: rond, trojkaty: B.trojkaty } };
}
