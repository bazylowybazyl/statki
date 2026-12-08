// City builder — RONDA GRACZA W GRUNCIE (dane z grafu stanu, bez zapisu w stanie): pierścień i wloty rysuje ten moduł,
// nie łata skrzyżowania `gruntMiasta` (plan ręczny wycina krawędzie pierścienia i końce wlotów — `planGruntu`).
//  - PIERŚCIEŃ: JEDNA jezdnia okrężna (przekrój klasy pierścienia, jednokierunkowa — oznakowanie: przerywana linia pasów,
//    bez linii podwójnej, przejść i linii stopu), krawężnik i chodnik po obu stronach (wewnątrz — przy wyspie z planu),
//    na zewnątrz przerwy na wloty; stacje co 2° po elipsie osi pierścienia.
//  - WLOT: jezdnia wlotu dochodzi do pierścienia z narożami krawężnika — łuki styczne do krawędzi jezdni wlotu
//    i do zewnętrznego krawężnika pierścienia (lokalnie okrąg ściśle styczny elipsy osi); chodnik wlotu sięga krawędzi
//    pasa jego klasy aż do chodnika pierścienia (strefy odejmują ten korytarz — `pas` wlotu i pierścienia). Wlot szerszy
//    niż pierścień (aleja, arteria) zwęża się przed rondem do przekroju pierścienia (`rysujZwezenie`: dwie jezdnie
//    zbiegają się, pas środkowy kończy się nosem).
// Czysty JS (przeglądarka i Node), bez three, DOM i Math.random.
import { PRZEKROJE, WYS, R, krawedzJezdni, krawedzPasa, swiatloDrogi } from '../cityPlan/grunt/przekroje.js';
import { wielokat, naTrojkaty } from '../cityPlan/ksztalty.js';
import { polSzerokosci } from './katalogBudowy.js';
import { dlugoscPrzejscia } from './grafBudowy.js';

/** Stacje pierścienia [°], promień naroża wlotu ponad promień krawężnika przekroju [m], prosty kawałek wlotu za narożem [m]. */
export const RONDA_OBRAZ = Object.freeze({ krokStopni: 2, narozeZapas: 3, prosta: 3 });

const rot = (d) => [-d[1], d[0]];
const ogr = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Punkt, normalna (na zewnątrz) i promień krzywizny elipsy osi pierścienia `r` w parametrze φ. */
export function punktPierscienia(r, phi) {
  const c = Math.cos(r.obrot || 0), s = Math.sin(r.obrot || 0);
  const lx = r.a * Math.cos(phi), ly = r.b * Math.sin(phi);
  const nx0 = r.b * Math.cos(phi), ny0 = r.a * Math.sin(phi), ln = Math.hypot(nx0, ny0) || 1;
  const rho = (r.a * r.a * Math.sin(phi) ** 2 + r.b * r.b * Math.cos(phi) ** 2) ** 1.5 / (r.a * r.b);
  return { x: r.x + lx * c - ly * s, y: r.y + lx * s + ly * c, n: [(nx0 * c - ny0 * s) / ln, (nx0 * s + ny0 * c) / ln], rho };
}

/** Parametr φ elipsy osi pierścienia najbliższy punktowi (x, y) (kąt w układzie przeskalowanym, 2 kroki Newtona). */
export function parametrPierscienia(r, x, y) {
  const c = Math.cos(r.obrot || 0), s = Math.sin(r.obrot || 0);
  const lx = (x - r.x) * c + (y - r.y) * s, ly = -(x - r.x) * s + (y - r.y) * c;
  let phi = Math.atan2(ly / r.b, lx / r.a);
  for (let i = 0; i < 4; i++) {
    const ex = r.a * Math.cos(phi), ey = r.b * Math.sin(phi), tx = -r.a * Math.sin(phi), ty = r.b * Math.cos(phi);
    const f = (ex - lx) * tx + (ey - ly) * ty;
    const df = tx * tx + ty * ty + (ex - lx) * (-r.a * Math.cos(phi)) + (ey - ly) * (-r.b * Math.sin(phi));
    if (Math.abs(df) < 1e-9) break;
    phi -= f / df;
  }
  return phi;
}

/** Sąsiedztwo stanu: węzeł → [id krawędzi]. */
function sasiedztwo(stan) {
  const adj = stan.wezly.map(() => []);
  stan.krawedzie.forEach((k, i) => { adj[k.a].push(i); adj[k.b].push(i); });
  return adj;
}

/**
 * Naroże wlotu po stronie σ (+1 — lewa od kierunku wlotu `d`): okrąg promienia `rk` styczny do krawędzi jezdni wlotu
 * (przesunięcie σ·we) i z zewnątrz do okręgu krawężnika pierścienia (środek `Ck`, promień `Rc`). Zwraca { Q, Tl, Tr,
 * sTl (odległość punktu styku z jezdnią wlotu od węzła wlotu wzdłuż d) } albo null.
 */
function narozeWlotu(I, d, sig, we, rk, Ck, Rc) {
  const n = rot(d);
  const D0 = [I[0] + n[0] * sig * (we + rk) - Ck[0], I[1] + n[1] * sig * (we + rk) - Ck[1]];
  const b = D0[0] * d[0] + D0[1] * d[1];
  const disc = b * b - (D0[0] * D0[0] + D0[1] * D0[1]) + (Rc + rk) ** 2;
  if (disc < 0) return null;
  const s = -b + Math.sqrt(disc);
  const Q = [I[0] + n[0] * sig * (we + rk) + d[0] * s, I[1] + n[1] * sig * (we + rk) + d[1] * s];
  const Tl = [I[0] + n[0] * sig * we + d[0] * s, I[1] + n[1] * sig * we + d[1] * s];
  const k = Rc / (Rc + rk);
  const Tr = [Ck[0] + (Q[0] - Ck[0]) * k, Ck[1] + (Q[1] - Ck[1]) * k];
  return { Q, Tl, Tr, sTl: s };
}

/** Łuk okręgu (C, r) od kąta punktu P do kąta punktu Q krótszą drogą, co ≤ `krok` rad: punkty bez końców. */
function lukMiedzy(C, r, P, Q, krok = (5 * Math.PI) / 180) {
  const a0 = Math.atan2(P[1] - C[1], P[0] - C[0]);
  let d = Math.atan2(Q[1] - C[1], Q[0] - C[0]) - a0;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  const n = Math.max(2, Math.ceil(Math.abs(d) / krok));
  const out = [];
  for (let q = 1; q < n; q++) out.push([C[0] + Math.cos(a0 + (d * q) / n) * r, C[1] + Math.sin(a0 + (d * q) / n) * r]);
  return out;
}

/**
 * RONDA STANU z wlotami. Zwraca [{ rondo, klasa (pierścienia), wloty: [{ wezel, e, klasa (stan), klasaW (przekrój
 * jezdni przy rondzie: węższa z klasy wlotu i pierścienia), d, I, phi, Ck, rho, rk, naroza: [prawe, lewe], sF (koniec
 * prostego kawałka za narożami), sCut (punkt cięcia krawędzi wlotu w planie), zwezenie (obiekt dla `rysujZwezenie`
 * albo null), dl (długość krawędzi wlotu), okno: [φ prawe, φ lewe] }], krawedzie: [id krawędzi pierścienia] }].
 */
export function rondaStanu(stan) {
  const adj = sasiedztwo(stan);
  const out = [];
  for (const r of stan.ronda || []) {
    const kraw = [];
    stan.krawedzie.forEach((k, i) => { if (k.pierscien === r.id) kraw.push(i); });
    if (!kraw.length) continue;
    const klasa = stan.krawedzie[kraw[0]].klasa;
    const pR = PRZEKROJE[klasa], weR = krawedzJezdni(pR);
    const wezlyP = new Set(kraw.flatMap((e) => [stan.krawedzie[e].a, stan.krawedzie[e].b]));
    const wloty = [];
    for (const w of [...wezlyP].sort((p, q) => p - q)) {
      for (const e of adj[w]) {
        const k = stan.krawedzie[e];
        if (k.pierscien) continue;
        const Iw = stan.wezly[w], O = stan.wezly[k.a === w ? k.b : k.a];
        const dl = Math.hypot(O.x - Iw.x, O.y - Iw.y) || 1e-9;
        const d = [(O.x - Iw.x) / dl, (O.y - Iw.y) / dl];
        const phi = parametrPierscienia(r, Iw.x, Iw.y);
        const P = punktPierscienia(r, phi);
        const Ck = [P.x - P.n[0] * P.rho, P.y - P.n[1] * P.rho];
        const klasaW = polSzerokosci(k.klasa) > polSzerokosci(klasa) ? klasa : k.klasa;
        const pW = PRZEKROJE[klasaW], weW = krawedzJezdni(pW);
        const rk = Math.max(pR.R || 6, pW.R || 6) + RONDA_OBRAZ.narozeZapas;
        const Rc = P.rho + weR;
        const I = [Iw.x, Iw.y];
        const prawe = narozeWlotu(I, d, -1, weW, rk, Ck, Rc), lewe = narozeWlotu(I, d, 1, weW, rk, Ck, Rc);
        if (!prawe || !lewe) continue;
        const sF = Math.max(prawe.sTl, lewe.sTl) + RONDA_OBRAZ.prosta;
        let zwezenie = null, sCut = sF;
        if (klasaW !== k.klasa) {
          const Lz = dlugoscPrzejscia(klasaW, k.klasa);
          sCut = sF + Lz;
          const A = [I[0] + d[0] * sF, I[1] + d[1] * sF], B = [I[0] + d[0] * sCut, I[1] + d[1] * sCut];
          zwezenie = { klasaN: klasaW, klasaW: k.klasa, L: Lz, sciezka: [A, B], dN: [-d[0], -d[1]], dC: d, waska: null };
        }
        // granice okna na pierścieniu: punkt osi pod punktem styku naroża z krawężnikiem (promień okręgu ściśle stycznego)
        const naOsi = (T) => parametrPierscienia(r, Ck[0] + (T[0] - Ck[0]) * (P.rho / Rc), Ck[1] + (T[1] - Ck[1]) * (P.rho / Rc));
        const okno = [naOsi(prawe.Tr), naOsi(lewe.Tr)];
        wloty.push({ wezel: w, e, klasa: k.klasa, klasaW, d, I, phi, Ck, rho: P.rho, rk, naroza: [prawe, lewe], sF, sCut, zwezenie, dl, okno });
      }
    }
    out.push({ rondo: r, klasa, wloty, krawedzie: kraw });
  }
  return out;
}

/**
 * Przycinanie planu gruntu przez ronda: krawędzie pierścieni wypadają, krawędź wlotu zostaje od punktu cięcia (sCut).
 * Zwraca { usuniete: Set(e), ciecia: [{ e, u0, u1 }] } (u0 — parametr punktu cięcia, u1 — zachowany koniec).
 */
export function przycinanieRond(stan, ronda = rondaStanu(stan)) {
  const usuniete = new Set(), ciecia = [];
  for (const R0 of ronda) {
    for (const e of R0.krawedzie) usuniete.add(e);
    for (const w of R0.wloty) {
      if (w.sCut >= w.dl - 0.5) { usuniete.add(w.e); continue; }
      const k = stan.krawedzie[w.e], u = w.sCut / w.dl;
      ciecia.push(k.a === w.wezel ? { e: w.e, u0: u, u1: 1 } : { e: w.e, u0: 1 - u, u1: 0 });
    }
  }
  return { usuniete, ciecia };
}

/**
 * PROBLEMY ROND (obraz wlotu wyszedłby zepsuty): wlot krótszy niż jego naroża z prostym kawałkiem i zwężeniem (następne
 * skrzyżowanie albo koniec za blisko), naroża sąsiednich wlotów zachodzą na siebie, wlot pod ostrym kątem do pierścienia.
 * Zwraca [{ klucz, x, y, opis }].
 */
export function problemyRond(stan, ronda = rondaStanu(stan)) {
  const out = [];
  for (const R0 of ronda) {
    const r = R0.rondo;
    const kl = `${r.id}`;
    // kąt wlotu do normalnej pierścienia
    for (const w of R0.wloty) {
      const P = punktPierscienia(r, w.phi);
      const kat = (Math.acos(ogr(w.d[0] * P.n[0] + w.d[1] * P.n[1], -1, 1)) * 180) / Math.PI;
      if (kat > 40) { out.push({ klucz: `${kl}|kat|${w.wezel}`, x: w.I[0], y: w.I[1], opis: `wlot ronda pod zbyt ostrym kątem: ${Math.round(90 - kat)}° do pierścienia (najmniej 50°)` }); continue; }
      if (w.sCut > w.dl - 2) out.push({ klucz: `${kl}|dl|${w.wezel}`, x: w.I[0], y: w.I[1], opis: `droga przy rondzie za krótka: ${Math.round(w.dl)} m do skrzyżowania albo końca, potrzeba ${Math.ceil(w.sCut + 2)} m` });
    }
    // okna sąsiednich wlotów (po φ) nie mogą zachodzić
    const okna = R0.wloty.map((w) => {
      let a = w.okno[0], b = w.okno[1];
      while (b < a) b += 2 * Math.PI;
      return { a, b, w };
    }).sort((p, q) => p.a - q.a);
    for (let i = 0; i < okna.length; i++) {
      const A = okna[i], B = okna[(i + 1) % okna.length];
      if (okna.length < 2) break;
      let bA = B.a;
      while (bA < A.b - Math.PI) bA += 2 * Math.PI;
      if (i === okna.length - 1) bA += 2 * Math.PI;
      // zapas 2 m po osi pierścienia
      const zap = 2 / Math.max(r.a, r.b);
      if (bA < A.b + zap) out.push({ klucz: `${kl}|okno|${A.w.wezel}`, x: A.w.I[0], y: A.w.I[1], opis: 'wloty ronda za blisko siebie (naroża zachodzą na siebie)' });
    }
  }
  return out;
}

/**
 * RYSUNEK RONDA `R0` (`rondaStanu`) do bufora `B`: pierścień (stacje co `RONDA_OBRAZ.krokStopni`° i na granicach okien
 * wlotów), naroża i chodniki wlotów, zwężenia szerokich wlotów (`rysujZwezenie` z `dodatkiDrog.js` — podane, żeby nie
 * wiązać modułów w koło).
 */
export function rysujRondo(B, R0, rysujZwezenie) {
  const r = R0.rondo, pR = PRZEKROJE[R0.klasa];
  const we = krawedzJezdni(pR), wz = krawedzPasa(pR);
  const sw = swiatloDrogi(R0.klasa, 'osiedla');
  const noc = [sw[0] * sw[3], sw[1] * sw[3], sw[2] * sw[3], pR.latarnie];
  // stacje: co krok i granice okien wlotów
  const T = 2 * Math.PI;
  const norm = (a) => ((a % T) + T) % T;
  const st = new Set();
  const n0 = Math.ceil(360 / RONDA_OBRAZ.krokStopni);
  for (let i = 0; i < n0; i++) st.add(+(norm((i / n0) * T)).toFixed(9));
  const okna = R0.wloty.map((w) => { const a = norm(w.okno[0]); let b = norm(w.okno[1]); if (b < a) b += T; return [a, b]; });
  for (const [a, b] of okna) { st.add(+a.toFixed(9)); st.add(+norm(b).toFixed(9)); }
  const phis = [...st].sort((p, q) => p - q);
  const wOknie = (phi) => okna.some(([a, b]) => { let p = phi; if (p < a) p += T; return p > a && p < b; });
  const stacje = phis.map((phi) => ({ phi, ...punktPierscienia(r, phi) }));
  const pt = (q, t) => [q.x + q.n[0] * t, q.y + q.n[1] * t];
  let s = 0;
  for (let i = 0; i < stacje.length; i++) {
    const a = stacje[i], b = stacje[(i + 1) % stacje.length];
    let phiB = b.phi;
    if (phiB <= a.phi) phiB += T;
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    const sa = s, sb = s + L;
    s = sb;
    const pas = (t0, t1, z) => {
      const A0 = pt(a, t0), A1 = pt(a, t1), B1 = pt(b, t1), B0 = pt(b, t0);
      const v0 = B.v(A0[0], A0[1], z, 0, 0, 1, sa, t0), v1 = B.v(A1[0], A1[1], z, 0, 0, 1, sa, t1);
      const v2 = B.v(B1[0], B1[1], z, 0, 0, 1, sb, t1), v3 = B.v(B0[0], B0[1], z, 0, 0, 1, sb, t0);
      B.q(v0, v1, v2, v3);
    };
    // stacje idą przeciwnie do zegara (φ rośnie), normalna na zewnątrz = prawa strona kierunku jazdy po φ
    const sciana = (t, z0, z1, kuZewn) => { const A = pt(a, t), C = pt(b, t); B.sciana(A[0], A[1], C[0], C[1], z0, z1, z0, z1, kuZewn ? -1 : 1); };
    B.zacznij('grunt', (a.x + b.x) / 2, (a.y + b.y) / 2);
    B.pedzel(R.jezdnia, noc, we + 1);
    pas(-we, we, WYS.jezdnia);
    // jednokierunkowa: przerywana linia pasów w osi
    B.pedzel(R.kreska);
    pas(-0.075, 0.075, WYS.farba);
    // wewnątrz (wyspa): krawężnik, chodnik, lico ku wyspie
    B.pedzel(R.kraweznik);
    sciana(-we, WYS.jezdnia, WYS.chodnik, true);
    pas(-we - 0.3, -we, WYS.chodnik);
    B.pedzel(R.chodnik, noc, we + 1);
    pas(-wz, -we - 0.3, WYS.chodnik);
    B.pedzel(R.kraweznik);
    sciana(-wz, 0, WYS.chodnik, false);
    if (wOknie((a.phi + phiB) / 2)) continue;
    // na zewnątrz: krawężnik, chodnik, lico
    sciana(we, WYS.jezdnia, WYS.chodnik, false);
    pas(we, we + 0.3, WYS.chodnik);
    B.pedzel(R.chodnik, noc, we + 1);
    pas(we + 0.3, wz, WYS.chodnik);
    B.pedzel(R.kraweznik);
    sciana(wz, 0, WYS.chodnik, true);
  }
  for (const w of R0.wloty) rysujWlot(B, R0, w, we, wz, rysujZwezenie);
}

/** Wielokąt (pierścień punktów) jako trójkąty poziome na wysokości z (wzór s, t względem `O`). */
function wielokatPoziomy(B, P, z, O) {
  let tr;
  try { tr = naTrojkaty(wielokat(P), { tol: 0.02 }); } catch { return; }
  const v = [];
  for (let q = 0; q < tr.pozycje.length; q += 2) v.push(B.v(tr.pozycje[q], tr.pozycje[q + 1], z, 0, 0, 1, tr.pozycje[q] - O[0], tr.pozycje[q + 1] - O[1]));
  for (let q = 0; q < tr.indeksy.length; q += 3) B.t(v[tr.indeksy[q]], v[tr.indeksy[q + 1]], v[tr.indeksy[q + 2]]);
}

/** Ściany wzdłuż łamanej `P` od z0 do z1, lico ku punktowi odniesienia `ku` (strona wybierana na każdym odcinku). */
function scianyKu(B, P, z0, z1, ku) {
  for (let i = 1; i < P.length; i++) {
    const A = P[i - 1], C = P[i];
    const R0 = typeof ku === 'function' ? ku(A, C) : ku;
    const zn = (C[0] - A[0]) * (R0[1] - A[1]) - (C[1] - A[1]) * (R0[0] - A[0]) > 0 ? 1 : -1;
    B.sciana(A[0], A[1], C[0], C[1], z0, z1, z0, z1, zn);
  }
}

/**
 * WLOT `w` ronda: jezdnia od pierścienia (z zakładką 1 m w jego jezdnię) przez naroża do punktu cięcia, krawężniki
 * naroży i prostego kawałka, chodniki do krawędzi pasa klasy wlotu i do chodnika pierścienia, lico zewnętrzne, oś wlotu;
 * wlot szerszy niż pierścień — zwężenie za prostym kawałkiem.
 */
function rysujWlot(B, R0, w, weR, wzR, rysujZwezenie) {
  const d = w.d, n = rot(d), I = w.I;
  const pW = PRZEKROJE[w.klasaW], pS = PRZEKROJE[w.klasa];
  const weW = krawedzJezdni(pW), wzW = krawedzPasa(pS);
  const [Pr, Pl] = w.naroza;
  const Rc = w.rho + weR, Rz = w.rho + wzR;
  const naOkregu = (C, rr, P) => { const dx = P[0] - C[0], dy = P[1] - C[1], l = Math.hypot(dx, dy) || 1; return [C[0] + (dx / l) * rr, C[1] + (dy / l) * rr]; };
  const cut = (sig, off) => [I[0] + n[0] * sig * off + d[0] * w.sF, I[1] + n[1] * sig * off + d[1] * w.sF];
  const sw = swiatloDrogi(w.klasaW, 'osiedla');
  const noc = [sw[0] * sw[3], sw[1] * sw[3], sw[2] * sw[3], -(weW + 10)];
  B.zacznij('grunt', I[0] + d[0] * w.sF * 0.5, I[1] + d[1] * w.sF * 0.5);
  // — jezdnia wlotu: od pierścienia (okrąg Rc − 1) przez naroża do prostego kawałka
  const trP = naOkregu(w.Ck, Rc - 1, Pr.Tr), trL = naOkregu(w.Ck, Rc - 1, Pl.Tr);
  const jezdnia = [
    trP, ...lukMiedzy(w.Ck, Rc - 1, trP, trL), trL, Pl.Tr, ...lukMiedzy(Pl.Q, w.rk, Pl.Tr, Pl.Tl), Pl.Tl, cut(1, weW), cut(-1, weW),
    Pr.Tl, ...lukMiedzy(Pr.Q, w.rk, Pr.Tl, Pr.Tr), Pr.Tr
  ];
  B.pedzel(R.jezdnia, noc, 0);
  wielokatPoziomy(B, jezdnia, WYS.jezdnia, I);
  // — chodniki (po obu stronach): naroże, prosty kawałek, krawędź pasa wlotu do chodnika pierścienia
  for (const [sig, P, phiB] of [[-1, Pr, w.okno[0]], [1, Pl, w.okno[1]]]) {
    // granica okna dokładnie jak stacja pierścienia (normalna elipsy): krawężnik i chodnik pierścienia kończą się tu
    const S = punktPierscienia(R0.rondo, phiB);
    const Tb = [S.x + S.n[0] * weR, S.y + S.n[1] * weR], F = [S.x + S.n[0] * wzR, S.y + S.n[1] * wzR];
    // punkt E: krawędź pasa wlotu (σ·wzW) na okręgu chodnika pierścienia
    const L0 = [I[0] + n[0] * sig * wzW - w.Ck[0], I[1] + n[1] * sig * wzW - w.Ck[1]];
    const bq = L0[0] * d[0] + L0[1] * d[1], dq = bq * bq - (L0[0] ** 2 + L0[1] ** 2) + Rz * Rz;
    const sE = dq >= 0 ? -bq + Math.sqrt(dq) : 0;
    const E = [I[0] + n[0] * sig * wzW + d[0] * sE, I[1] + n[1] * sig * wzW + d[1] * sE];
    const lukNaroza = lukMiedzy(P.Q, w.rk, P.Tl, P.Tr);
    const chodnik = [Tb, F, ...lukMiedzy(w.Ck, Rz, F, E), E, cut(sig, wzW), cut(sig, weW), P.Tl, ...lukNaroza, P.Tr];
    B.pedzel(R.chodnik, noc, 0);
    wielokatPoziomy(B, chodnik, WYS.chodnik, I);
    // krawężnik: prosty kawałek i łuk naroża (lico ku jezdni)
    B.pedzel(R.kraweznik);
    const kr = [cut(sig, weW), P.Tl, ...lukNaroza, P.Tr];
    scianyKu(B, kr, WYS.jezdnia, WYS.chodnik, (A, C) => {
      // ku jezdni: na prostym kawałku — oś wlotu, na łuku — od środka naroża
      const mx = (A[0] + C[0]) / 2, my = (A[1] + C[1]) / 2;
      const dq2 = Math.hypot(mx - P.Q[0], my - P.Q[1]);
      if (Math.abs(dq2 - w.rk) < 0.5) return [mx + ((mx - P.Q[0]) / dq2) * 2, my + ((my - P.Q[1]) / dq2) * 2];
      return [I[0] + d[0] * w.sF * 0.5, I[1] + d[1] * w.sF * 0.5];
    });
    // lico zewnętrzne: krawędź pasa wlotu od chodnika pierścienia do punktu cięcia (ku terenowi — od osi)
    const zew = [E, cut(sig, wzW)];
    const kuTeren = [I[0] + n[0] * sig * (wzW + 10) + d[0] * (sE + w.sF) / 2, I[1] + n[1] * sig * (wzW + 10) + d[1] * (sE + w.sF) / 2];
    if (w.sF > sE + 0.05) scianyKu(B, zew, 0, WYS.chodnik, kuTeren);
  }
  // — oś wlotu na prostym kawałku (linia podwójna ulicy / przerywana dojazdu), od cięcia do końca naroży
  const s0 = Math.max(Pr.sTl, Pl.sTl) - 2, s1 = w.sF;
  if (s1 - s0 > 0.5) {
    const P = (s, t) => [I[0] + d[0] * s + n[0] * t, I[1] + d[1] * s + n[1] * t];
    const kreska = (t0, t1) => {
      const A0 = P(s0, t0), A1 = P(s0, t1), B1 = P(s1, t1), B0 = P(s1, t0);
      const v0 = B.v(A0[0], A0[1], WYS.farba, 0, 0, 1, s0 - w.sF, t0), v1 = B.v(A1[0], A1[1], WYS.farba, 0, 0, 1, s0 - w.sF, t1);
      const v2 = B.v(B1[0], B1[1], WYS.farba, 0, 0, 1, 0, t1), v3 = B.v(B0[0], B0[1], WYS.farba, 0, 0, 1, 0, t0);
      B.q(v0, v1, v2, v3);
    };
    if (pW.srodek === 'podwojna') { B.pedzel(R.farba); kreska(0.06, 0.18); kreska(-0.18, -0.06); }
    else if (pW.srodek === 'przerywana') { B.pedzel(R.kreska); kreska(-0.06, 0.06); }
  }
  if (w.zwezenie && rysujZwezenie) rysujZwezenie(B, w.zwezenie);
}
