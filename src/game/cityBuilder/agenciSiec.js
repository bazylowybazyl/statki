// City builder — AGENCI, SIEĆ PASÓW: ze stanu miasta (węzły, krawędzie, ronda) powstają osie pasów ruchu, łączniki na skrzyżowaniach
// i to, które z nich się przecinają. Czysty JS, bez three, DOM i Math.random; ten sam stan daje tę samą sieć.
//
// Pasy leżą dokładnie tam, gdzie rysuje je grunt (`gruntMiasta.js`: przekroje, cofnięcie ramion skrzyżowania, styk na skos), ale liczą się
// bez siatek, więc zmiana drogi kosztuje milisekundy. Zgodność z gruntem pilnuje `tests/cityBuilderAgenci.test.mjs`.
//
// POJĘCIA
//  - ODCINEK: droga między dwoma skrzyżowaniami (końcami, bramami, zmianą klasy); ŁUK: odcinek w jedną stronę, ma 1–4 pasy;
//  - pas 0 leży przy osi drogi, ostatni przy krawężniku (ruch prawostronny). Rondo ma łuki tylko w jedną stronę, dwa pasy;
//  - ŁĄCZNIK: tor przez skrzyżowanie z pasa na pas. Pasy i łączniki to razem ELEMENTY o wspólnych numerach (najpierw pasy);
//  - mosty i tunele niczym się nie różnią: węzły mają wysokość, a drogi na różnych poziomach nie mają wspólnego węzła;
//  - PORT: przez cytadelę da się przejechać z bramy do bramy. Taki łącznik jest ukryty i ma długość umowną.
import { sasiedztwoStanu } from './grafBudowy.js';
import { przejsciaStanu } from './przejsciaDrog.js';
import { rondaStanu, punktPierscienia } from './rondaDrog.js';
import { PRZEKROJE, krawedzJezdni, krawedzPasa, osPasa } from '../cityPlan/grunt/przekroje.js';
import { zW, rodzajKrawedzi } from './poziomyDrog.js';
import { AGENCI, PREDKOSC } from './agenciLiczby.js';

/** Rodzaj skrzyżowania. */
export const SKRZ = Object.freeze({ zwykle: 0, swiatla: 1, rondo: 2, koniec: 3, zwezenie: 4, port: 5 });
/** Ruch łącznika. */
export const RUCH = Object.freeze({ prosto: 0, prawo: 1, lewo: 2, zawrotka: 3, port: 4 });

const ST = Math.PI / 180, KAT_SKOSU = 40 * ST;
const mod2pi = (a) => { a %= 2 * Math.PI; return a < 0 ? a + 2 * Math.PI : a; };
const ogr = (v, a, b) => (v < a ? a : v > b ? b : v);
const odl = (ax, ay, bx, by) => Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));

// ------------------------------------------------------------------------------------------------ łamane

/** Kawałek łamanej [[x, y, z, h]] między drogami s0 i s1 (`c` — długości narastająco). */
function wytnij(P, c, s0, s1) {
  const pkt = (s) => {
    let j = 1;
    while (j < P.length - 1 && c[j] < s) j++;
    const l = c[j] - c[j - 1], t = l > 0 ? ogr((s - c[j - 1]) / l, 0, 1) : 0, A = P[j - 1], B = P[j];
    return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t, A[3] + (B[3] - A[3]) * t];
  };
  const out = [pkt(s0)];
  for (let i = 0; i < P.length; i++) if (c[i] > s0 + 0.02 && c[i] < s1 - 0.02) out.push(P[i]);
  out.push(pkt(s1));
  return out;
}
function dlugosci(P) {
  const c = new Float64Array(P.length);
  for (let i = 1; i < P.length; i++) c[i] = c[i - 1] + odl(P[i - 1][0], P[i - 1][1], P[i][0], P[i][1]);
  return c;
}
/** Łamana odsunięta w prawo o `t` [m]; na załamaniach punkt leży na dwusiecznej (jak styk na skos w gruncie). */
function odsunieta(P, t) {
  const n = P.length, out = [];
  let px = 0, py = 0;
  for (let i = 0; i < n; i++) {
    let nx = 0, ny = 0;                                                        // normalna w prawo odcinka za punktem
    if (i < n - 1) { const l = odl(P[i][0], P[i][1], P[i + 1][0], P[i + 1][1]) || 1; nx = (P[i + 1][1] - P[i][1]) / l; ny = -(P[i + 1][0] - P[i][0]) / l; }
    let mx = nx, my = ny, f = t;
    if (i === n - 1) { mx = px; my = py; } else if (i > 0) {
      mx = px + nx; my = py + ny;
      const l = Math.sqrt(mx * mx + my * my) || 1;
      mx /= l; my /= l; f = t / Math.max(0.2, mx * nx + my * ny);
    }
    out.push([P[i][0] + mx * f, P[i][1] + my * f, P[i][2], P[i][3]]);
    px = nx; py = ny;
  }
  return out;
}
/** Krzywa Béziera od A w kierunku a do B w kierunku b, `n` odcinków. */
function krzywa(A, a, B, b, h, n) {
  const out = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n, u = 1 - t, q0 = u * u * u, q1 = 3 * u * u * t, q2 = 3 * u * t * t, q3 = t * t * t;
    out.push([
      q0 * A[0] + q1 * (A[0] + a[0] * h) + q2 * (B[0] - b[0] * h) + q3 * B[0],
      q0 * A[1] + q1 * (A[1] + a[1] * h) + q2 * (B[1] - b[1] * h) + q3 * B[1], A[2] + (B[2] - A[2]) * t, A[3] + (B[3] - A[3]) * t
    ]);
  }
  return out;
}
/** Kierunek jednostkowy początku (0) albo końca (1) łamanej. */
function kierunek(P, kon) {
  const n = P.length, A = kon ? P[n - 2] : P[0], B = kon ? P[n - 1] : P[1], l = odl(A[0], A[1], B[0], B[1]) || 1;
  return [(B[0] - A[0]) / l, (B[1] - A[1]) / l];
}

// ------------------------------------------------------------------------------------------------ skrzyżowania w gruncie

/**
 * Cofnięcie ramion skrzyżowania `n` [m] — ten sam rachunek co łata w `gruntMiasta`: ramię kończy się tam, gdzie zaczyna się łuk
 * krawężnika. Zwraca Map(krawędź → metry od węzła).
 */
function cofniecia(W, K, n, ramiona) {
  const N = W[n], out = new Map();
  const ram = ramiona.map((e) => {
    const k = K[e], o = W[k.a === n ? k.b : k.a], L = odl(N.x, N.y, o.x, o.y) || 1e-9, d = [(o.x - N.x) / L, (o.y - N.y) / L], p = PRZEKROJE[k.klasa];
    // kawałki drogi gruntu mają najwyżej 100 m, łata cofa ramię tylko w pierwszym
    const kaw = L / Math.max(1, Math.ceil(L / 100));
    return { e, d, n: [-d[1], d[0]], we: krawedzJezdni(p), wz: krawedzPasa(p), R: p.R || 4, s: 2, maks: Math.min(L * 0.45, kaw - 0.5), kat: Math.atan2(d[1], d[0]) };
  }).sort((a, b) => a.kat - b.kat);
  for (let i = 0; i < ram.length; i++) {
    const A = ram[i], B = ram[(i + 1) % ram.length], alfa = mod2pi(B.kat - A.kat);
    if (!(alfa < Math.PI - 0.15) || A === B) continue;
    const r = Math.min(A.R, B.R), wa = A.we + r, wb = B.we + r, rx = -B.n[0] * wb - A.n[0] * wa, ry = -B.n[1] * wb - A.n[1] * wa;
    const det = A.d[0] * -B.d[1] + B.d[0] * A.d[1];
    if (Math.abs(det) < 1e-9) continue;
    const u = (rx * -B.d[1] + B.d[0] * ry) / det, v = (A.d[0] * ry - A.d[1] * rx) / det, lim = Math.min(A.maks, B.maks, 4 * Math.max(A.wz, B.wz));
    if (!(u >= 0 && v >= 0 && u <= lim && v <= lim)) continue;
    A.s = Math.max(A.s, u + 0.5); B.s = Math.max(B.s, v + 0.5);
  }
  for (const a of ram) out.set(a.e, ogr(a.s, 0.5, Math.max(0.5, a.maks)));
  return out;
}

// ------------------------------------------------------------------------------------------------ budowa

/**
 * Sieć pasów stanu miasta (`stan.wezly`, `stan.krawedzie`, `stan.ronda`, `stan.cytadela`). `wysokosc(x, y)` — teren pod miastem [m], z niego biorą
 * się wysokości mostów i tuneli; bez niej miasto leży płasko. Opis pól — na końcu funkcji.
 */
export function utworzSiecPasow(stan, wysokosc = null) {
  const W = stan.wezly, K = stan.krawedzie, adj = sasiedztwoStanu(stan);
  const ronda = rondaStanu(stan), srodek = new Map((stan.ronda || []).map((r) => [r.id, r]));

  // ── czym jest węzeł: 0 — środek odcinka, inaczej skrzyżowanie danego rodzaju + 1 ──
  const rodz = new Uint8Array(W.length), wlot = new Map(), wlotyW = new Map(), zwez = new Map();
  for (const R of ronda) for (const w of R.wloty) { wlot.set(w.e, w); wlotyW.set(w.wezel, w); }
  for (const p of przejsciaStanu(stan)) zwez.set(p.wezel, p);
  for (let n = 0; n < W.length; n++) {
    const s = adj[n];
    if (!s.length) continue;
    if (W[n].brama) rodz[n] = SKRZ.port + 1;
    else if (s.some((e) => K[e].pierscien)) rodz[n] = s.length > 2 ? SKRZ.rondo + 1 : 0;
    else if (s.length === 1) rodz[n] = SKRZ.koniec + 1;
    else if (s.length === 2) {
      const [e, f] = s, A = W[K[e].a === n ? K[e].b : K[e].a], B = W[K[f].a === n ? K[f].b : K[f].a], N = W[n];
      const skret = Math.abs(Math.PI - Math.acos(ogr(((A.x - N.x) * (B.x - N.x) + (A.y - N.y) * (B.y - N.y)) / ((odl(A.x, A.y, N.x, N.y) * odl(B.x, B.y, N.x, N.y)) || 1), -1, 1)));
      rodz[n] = K[e].klasa === K[f].klasa && skret < KAT_SKOSU ? 0 : SKRZ.zwezenie + 1;
    } else rodz[n] = (W[n].typ === 'swiatla' ? SKRZ.swiatla : SKRZ.zwykle) + 1;
  }

  // ── odcinki: krawędzie między skrzyżowaniami ──
  const odcinki = [], bylo = new Uint8Array(K.length);
  for (let n = 0; n < W.length; n++) {
    if (!rodz[n]) continue;
    for (const e0 of adj[n]) {
      if (bylo[e0]) continue;
      const wez = [n], kr = [];
      let w = n, e = e0;
      for (;;) {
        bylo[e] = 1; kr.push(e); w = K[e].a === w ? K[e].b : K[e].a; wez.push(w);
        if (rodz[w]) break;
        const q = adj[w][0] === e ? adj[w][1] : adj[w][0];
        if (q === undefined || bylo[q]) break;
        e = q;
      }
      if (!rodz[w]) continue;                                                  // pętla bez skrzyżowania
      const r = srodek.get(K[e0].pierscien);
      // rondo: jeden kierunek, przeciwnie do zegara
      if (r) { const A = W[wez[0]], B = W[wez[1]]; if ((A.x - r.x) * (B.y - r.y) - (A.y - r.y) * (B.x - r.x) < 0) { wez.reverse(); kr.reverse(); } }
      odcinki.push({ wez, kr, klasa: K[e0].klasa, rondo: r || null });
    }
  }

  // ── cofnięcia końców odcinków ──
  const cof = new Map();
  const koniecCofa = (n, e, o, pocz) => {
    const w = wlotyW.get(n);
    if (rodz[n] === SKRZ.rondo + 1) {
      if (!o.rondo) { const q = wlot.get(e); return q ? q.sCut : 12; }
      if (!w) return 8;
      const S = punktPierscienia(o.rondo, w.okno[pocz ? 1 : 0]);               // jazda w stronę rosnącego kąta: wylot przed wlotem
      return odl(S.x, S.y, W[n].x, W[n].y);
    }
    if (rodz[n] === SKRZ.zwezenie + 1) { const p = zwez.get(n); return p && p.klasaW === o.klasa ? p.L : 0.5; }
    if (rodz[n] === SKRZ.koniec + 1 || rodz[n] === SKRZ.port + 1) return 0;
    let c = cof.get(n);
    if (!c) cof.set(n, c = cofniecia(W, K, n, adj[n]));
    return c.get(e);
  };

  // ── łuki i pasy ──
  const J = [], nrJ = new Int32Array(W.length).fill(-1), luki = [], pasy = [];
  const skrzyzowanie = (n) => { if (nrJ[n] < 0) { nrJ[n] = J.length; J.push({ id: J.length, wezel: n, x: W[n].x, y: W[n].y, typ: rodz[n] - 1, wej: [], wyj: [], lacz: [], fazy: null }); } return nrJ[n]; };
  let port = -1;
  odcinki.forEach((o, nr) => {
    const p = PRZEKROJE[o.klasa], P = o.wez.map((n) => [W[n].x, W[n].y, zW(W[n]), zW(W[n]) + (wysokosc ? wysokosc(W[n].x, W[n].y) : 0)]), c = dlugosci(P), L = c[c.length - 1], n1 = o.wez[o.wez.length - 1];
    let r0 = koniecCofa(o.wez[0], o.kr[0], o, true), r1 = koniecCofa(n1, o.kr[o.kr.length - 1], o, false);
    if (r0 + r1 > L - 6) { const f = Math.max(0, L - 6) / (r0 + r1 || 1); r0 *= f; r1 *= f; }
    o.r0 = r0; o.r1 = r1; o.L = L; o.c = c; o.luki = [-1, -1];
    const os = wytnij(P, c, r0, L - r1), ile = o.rondo ? 2 : p.n;
    for (const wstecz of o.rondo ? [0] : [0, 1]) {
      const Q = wstecz ? os.slice().reverse() : os, a = { id: luki.length, odc: nr, wstecz, klasa: o.klasa, n: ile, rondo: !!o.rondo, z: skrzyzowanie(wstecz ? n1 : o.wez[0]), do: skrzyzowanie(wstecz ? o.wez[0] : n1), pas0: pasy.length, v: PREDKOSC[o.klasa] || 13.9, L: 0, m: p.m };
      if (o.rondo) a.v = Math.min(a.v, Math.sqrt(AGENCI.jazda.boczne * Math.min(o.rondo.a, o.rondo.b)));
      for (let k = 0; k < ile; k++) {
        const pkt = odsunieta(Q, o.rondo ? (k - 0.5) * krawedzJezdni(p) : osPasa(p, k));
        pasy.push({ luk: a.id, k, pkt });
        a.L += dlugosci(pkt)[pkt.length - 1] / ile;
      }
      luki.push(a); o.luki[wstecz] = a.id;
      J[a.z].wyj.push(a.id); J[a.do].wej.push(a.id);
    }
  });

  // ── łączniki ──
  const laczniki = [];
  const dodaj = (j, z, d, ruch, pkt, opcje = {}) => { J[j].lacz.push(laczniki.length); laczniki.push({ j, z, do: d, ruch, pkt, ukryty: false, dl: 0, v: 0, ...opcje }); };
  const tor = (z, d, ruch) => {
    const A = pasy[z].pkt, B = pasy[d].pkt, a = A[A.length - 1], b = B[0], L = odl(a[0], a[1], b[0], b[1]);
    return krzywa(a, kierunek(A, 1), b, kierunek(B, 0), 0.38 * Math.max(2, L), ruch === RUCH.prosto ? 6 : 10);
  };
  /** Zawrotka: półkole od końca pasa `z` do początku pasa `d` (ten sam odcinek, druga strona). */
  const zawrotka = (z, d) => {
    const A = pasy[z].pkt, B = pasy[d].pkt, a = A[A.length - 1], b = B[0], k = kierunek(A, 1), sx = (a[0] + b[0]) / 2, sy = (a[1] + b[1]) / 2, r = odl(a[0], a[1], b[0], b[1]) / 2, out = [];
    // ciasna zawrotka wychodzi najpierw w przód, żeby auto nie kręciło się w miejscu
    const f = Math.max(1, 4 / r), rx = (a[0] - sx) / (r || 1), ry = (a[1] - sy) / (r || 1);
    for (let i = 0; i <= 10; i++) { const t = (Math.PI * i) / 10, u = Math.cos(t) * r, w = Math.sin(t) * r * f; out.push([sx + rx * u + k[0] * w, sy + ry * u + k[1] * w, a[2] + (b[2] - a[2]) * i / 10, a[3] + (b[3] - a[3]) * i / 10]); }
    return out;
  };
  for (const S of J) {
    if (S.typ === SKRZ.port) continue;
    for (const ia of S.wej) {
      const A = luki[ia], nI = A.n, tA = kierunek(pasy[A.pas0].pkt, 1);
      if (S.typ === SKRZ.koniec) { const B = luki[S.wyj[0]]; dodaj(S.id, A.pas0 + nI - 1, B.pas0 + B.n - 1, RUCH.zawrotka, zawrotka(A.pas0 + nI - 1, B.pas0 + B.n - 1)); continue; }
      const opcje = [];
      for (const ib of S.wyj) {
        const B = luki[ib];
        if (B.odc === A.odc) continue;
        const tB = kierunek(pasy[B.pas0].pkt, 0), fi = Math.atan2(tA[0] * tB[1] - tA[1] * tB[0], tA[0] * tB[0] + tA[1] * tB[1]);
        if (Math.abs(fi) > 150 * ST) continue;
        opcje.push({ B, ruch: Math.abs(fi) < 35 * ST ? RUCH.prosto : fi < 0 ? RUCH.prawo : RUCH.lewo });
      }
      const lacz = (z, d, ruch) => dodaj(S.id, z, d, ruch, tor(z, d, ruch));
      if (S.typ === SKRZ.rondo) {
        // pierścień dalej pas w pas; zjazd: zewnętrzny pas na prawy, wewnętrzny na lewy; wjazd odwrotnie
        for (const { B } of opcje) {
          if (A.rondo && B.rondo) { lacz(A.pas0, B.pas0, RUCH.prosto); lacz(A.pas0 + 1, B.pas0 + 1, RUCH.prosto); } else if (A.rondo) {
            const n = Math.min(B.n, PRZEKROJE[wlot.get(odcinki[B.odc].kr[B.wstecz ? odcinki[B.odc].kr.length - 1 : 0])?.klasaW || B.klasa].n);
            lacz(A.pas0 + 1, B.pas0 + n - 1, RUCH.prawo);
            if (n > 1) lacz(A.pas0, B.pas0, RUCH.prawo);
          } else {
            const n = Math.min(nI, PRZEKROJE[wlot.get(odcinki[A.odc].kr[A.wstecz ? 0 : odcinki[A.odc].kr.length - 1])?.klasaW || A.klasa].n);
            lacz(A.pas0 + n - 1, B.pas0 + 1, RUCH.prawo);
            if (n > 1) lacz(A.pas0, B.pas0, RUCH.prawo);
          }
        }
        continue;
      }
      if (S.typ === SKRZ.zwezenie) { for (const { B } of opcje) for (let k = 0; k < Math.min(nI, B.n); k++) lacz(A.pas0 + k, B.pas0 + k, RUCH.prosto); continue; }
      // zwykłe skrzyżowanie: prosto pas w pas, w prawo ze skrajnego, w lewo z wewnętrznego (szeroka droga skręca z dwóch pasów naraz); pas
      // bez ruchu na wprost skręca w bliższą stronę
      const w = (r) => opcje.filter((o) => o.ruch === r), prosto = w(RUCH.prosto), prawo = w(RUCH.prawo), lewo = w(RUCH.lewo);
      for (let q = 0; q < nI; q++) {
        let ile = 0;
        for (const o of prosto) if (q < o.B.n) { lacz(A.pas0 + q, o.B.pas0 + q, RUCH.prosto); ile++; }
        if (q === nI - 1 || (nI > 3 && q === nI - 2)) for (const o of prawo) if (q - nI + o.B.n >= 0) { lacz(A.pas0 + q, o.B.pas0 + o.B.n - nI + q, RUCH.prawo); ile++; }
        if (q === 0 || (nI > 2 && q === 1)) for (const o of lewo) if (q < o.B.n) { lacz(A.pas0 + q, o.B.pas0 + q, RUCH.lewo); ile++; }
        if (!ile && !prosto.length) {
          const o = (q < nI / 2 ? lewo[0] : prawo[0]) || lewo[0] || prawo[0];
          if (o) lacz(A.pas0 + q, o.B.pas0 + (o.ruch === RUCH.lewo ? Math.min(q, o.B.n - 1) : Math.max(0, o.B.n - nI + q)), o.ruch);
        }
      }
      // drogi z pasem zieleni: zawrotka na skrzyżowaniu, bo z posesji wyjeżdża się tylko w prawo
      const B = luki[S.wyj.find((ib) => luki[ib].odc === A.odc)];
      if (B && A.m > 0) dodaj(S.id, A.pas0, B.pas0, RUCH.zawrotka, zawrotka(A.pas0, B.pas0));
    }
  }
  // port cytadeli: jedno wspólne skrzyżowanie bram, łączniki ukryte
  const bramy = J.filter((S) => S.typ === SKRZ.port);
  if (bramy.length) {
    port = J.length;
    const c = stan.cytadela, P = { id: port, wezel: -1, x: c ? c.x : 0, y: c ? c.y : 0, typ: SKRZ.port, wej: [], wyj: [], lacz: [], fazy: null };
    J.push(P);
    for (const S of bramy) { for (const a of S.wej) { luki[a].do = port; P.wej.push(a); } for (const a of S.wyj) { luki[a].z = port; P.wyj.push(a); } S.wej = []; S.wyj = []; }
    for (const ia of P.wej) for (const ib of P.wyj) {
      if (luki[ia].odc === luki[ib].odc) continue;
      for (let k = 0; k < Math.min(luki[ia].n, luki[ib].n); k++) {
        const z = luki[ia].pas0 + k, d = luki[ib].pas0 + k, A = pasy[z].pkt, B = pasy[d].pkt;
        dodaj(port, z, d, RUCH.port, [A[A.length - 1], B[0]], { ukryty: true, dl: PREDKOSC.ulica * AGENCI.port, v: PREDKOSC.ulica });
      }
    }
  }

  // ── wspólne tablice elementów: pasy, potem łączniki ──
  const nP = pasy.length, nE = nP + laczniki.length;
  let ile = 0;
  for (const p of pasy) ile += p.pkt.length;
  for (const l of laczniki) ile += l.pkt.length;
  const S = {
    stan: { wezly: W, krawedzie: K }, nP, nE, luki, odcinki, skrz: J, port, laczniki,
    h: new Float64Array(ile), most: new Uint8Array(nE), wysokosc, pkt: new Float64Array(ile * 3), kum: new Float64Array(ile), p0: new Int32Array(nE + 1), L: new Float64Array(nE), v: new Float64Array(nE),
    lukPasa: Int32Array.from(pasy, (p) => p.luk), nrPasa: Uint8Array.from(pasy, (p) => p.k),
    lacZ: Int32Array.from(laczniki, (l) => l.z), lacDo: Int32Array.from(laczniki, (l) => l.do), lacJ: Int32Array.from(laczniki, (l) => l.j), ukryty: Uint8Array.from(laczniki, (l) => +l.ukryty),
    konflikty: null, nast: null, stopOd: new Float64Array(nP), odcKraw: new Int32Array(K.length).fill(-1), sKraw: new Float64Array(K.length)
  };
  let q = 0;
  const wpisz = (e, pkt, dl) => {
    S.p0[e] = q;
    let s = 0;
    const c = dlugosci(pkt), L = c[c.length - 1], f = dl && L > 0 ? dl / L : 1;
    for (let i = 0; i < pkt.length; i++, q++) { S.pkt[q * 3] = pkt[i][0]; S.pkt[q * 3 + 1] = pkt[i][1]; S.pkt[q * 3 + 2] = pkt[i][2]; S.h[q] = pkt[i][3]; if (Math.abs(pkt[i][2]) > 0.02) S.most[e] = 1; s = c[i] * f; S.kum[q] = s; }
    S.L[e] = dl || L;
  };
  pasy.forEach((p, i) => { wpisz(i, p.pkt, 0); S.v[i] = luki[p.luk].v; });
  laczniki.forEach((l, i) => {
    const e = nP + i;
    wpisz(e, l.pkt, l.dl);
    S.v[e] = l.v || Math.min(AGENCI.jazda.lacznik, luki[S.lukPasa[l.do]].v, predkoscLuku(l.pkt));
    l.pkt = null;
  });
  S.p0[nE] = q;
  for (const p of pasy) p.pkt = null;
  // linia stopu: przed przejściem dla pieszych, jeśli grunt je tam rysuje
  for (let i = 0; i < nP; i++) { const t = J[luki[S.lukPasa[i]].do].typ; S.stopOd[i] = t === SKRZ.zwykle || t === SKRZ.swiatla ? AGENCI.stop.przejscie : AGENCI.stop.bez; }
  // krawędź stanu → odcinek i droga od jego początku do końca `a` krawędzi (kotwice budynków)
  odcinki.forEach((o, nr) => o.kr.forEach((e, i) => { S.odcKraw[e] = nr; S.sKraw[e] = K[e].a === o.wez[i] ? o.c[i] : o.c[i + 1]; }));
  zalamania(S);
  przejazdy(S);
  konflikty(S);
  fazySwiatel(S);
  return S;
}

/** Największa prędkość na najciaśniejszym łuku łamanej. */
function predkoscLuku(P) {
  let kmax = 0;
  for (let i = 1; i + 1 < P.length; i++) {
    const ax = P[i][0] - P[i - 1][0], ay = P[i][1] - P[i - 1][1], bx = P[i + 1][0] - P[i][0], by = P[i + 1][1] - P[i][1], l = (Math.sqrt(ax * ax + ay * ay) + Math.sqrt(bx * bx + by * by)) / 2;
    if (l > 0.05) kmax = Math.max(kmax, Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by)) / l);
  }
  return kmax < 1e-4 ? 99 : Math.max(2.4, Math.sqrt(AGENCI.jazda.boczne / kmax));
}

/**
 * PRZEJAZDY: z łuku na następne łuki. `nast[luk]` = [{ luk, ruch, maska (bity pasów, z których się da), lac: [łącznik dla pasa] }].
 */
function przejazdy(S) {
  S.nast = S.luki.map(() => []);
  S.laczniki.forEach((l, i) => {
    const a = S.lukPasa[l.z], b = S.lukPasa[l.do], k = S.nrPasa[l.z];
    let q = S.nast[a].find((o) => o.luk === b);
    if (!q) S.nast[a].push(q = { luk: b, ruch: l.ruch, maska: 0, lac: [-1, -1, -1, -1] });
    q.maska |= 1 << k; q.lac[k] = i;
  });
}

/** Odległość dwóch odcinków AB i CD w rzucie z góry (0 — przecinają się). */
function odlOdcinkow(ax, ay, bx, by, cx, cy, dx, dy) {
  const s = (px, py, qx, qy, rx, ry) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
  const s1 = s(ax, ay, bx, by, cx, cy), s2 = s(ax, ay, bx, by, dx, dy), s3 = s(cx, cy, dx, dy, ax, ay), s4 = s(cx, cy, dx, dy, bx, by);
  if (s1 * s2 < 0 && s3 * s4 < 0) return 0;
  const p = (px, py, qx, qy, rx, ry) => { const vx = rx - qx, vy = ry - qy, L2 = vx * vx + vy * vy, t = L2 > 0 ? ogr(((px - qx) * vx + (py - qy) * vy) / L2, 0, 1) : 0; return odl(px, py, qx + vx * t, qy + vy * t); };
  return Math.min(p(ax, ay, cx, cy, dx, dy), p(bx, by, cx, cy, dx, dy), p(cx, cy, ax, ay, bx, by), p(dx, dy, ax, ay, bx, by));
}
/**
 * MIEJSCA KOLIZJI skrzyżowania `J`: dla każdej pary przecinających się torów, od którego metra własnego toru zaczyna się wspólne miejsce i na którym
 * metrze cudzego toru się kończy (`S.kolWej[c][u]`, `S.kolWyj[c][u]`, w kolejności `S.konflikty[c]`). Liczone przy pierwszym aucie na skrzyżowaniu.
 */
export function miejscaKolizji(S, J) {
  const D2 = (AGENCI.skrzyzowania.szerokosc + 0.35) ** 2, { pkt, p0, nP, kum } = S, co = 1.5, P = new Map();
  for (const c of J.lacz) {
    const a = p0[nP + c], b = p0[nP + c + 1] - 1, L = S.L[nP + c], n = Math.max(2, Math.ceil(L / co) + 1), q = new Float64Array(n * 2);
    for (let i = 0, k = a; i < n; i++) { const s = (L * i) / (n - 1); while (k < b - 1 && kum[k + 1] < s) k++; const l = kum[k + 1] - kum[k] || 1, f = Math.min(1, (s - kum[k]) / l); q[i * 2] = pkt[k * 3] + (pkt[k * 3 + 3] - pkt[k * 3]) * f; q[i * 2 + 1] = pkt[k * 3 + 1] + (pkt[k * 3 + 4] - pkt[k * 3 + 1]) * f; }
    P.set(c, { q, n, L });
  }
  for (const c of J.lacz) {
    const A = P.get(c), kf = S.konflikty[c], we = S.kolWej[c] = new Float32Array(kf.length), wy = S.kolWyj[c] = new Float32Array(kf.length);
    kf.forEach((j, u) => {
      const B = P.get(j); let i0 = A.n, j1 = -1;
      for (let i = 0; i < A.n; i++) for (let k = 0; k < B.n; k++) { const dx = A.q[i * 2] - B.q[k * 2], dy = A.q[i * 2 + 1] - B.q[k * 2 + 1]; if (dx * dx + dy * dy < D2) { if (i < i0) i0 = i; if (k > j1) j1 = k; } }
      // wspólny pas za skrzyżowaniem: miejsce kończy się dopiero z torem
      const razem = S.lacDo[j] === S.lacDo[c];
      we[u] = i0 === A.n ? (razem ? A.L * 0.6 : A.L) : Math.max(0, ((i0 - 1) * A.L) / (A.n - 1));
      wy[u] = razem || j1 < 0 ? B.L : Math.min(B.L, ((j1 + 1) * B.L) / (B.n - 1));
    });
  }
  J.kolizje = true;
}
/** KONFLIKTY: które łączniki tego samego skrzyżowania się przecinają (tory bliżej niż szerokość auta albo ten sam cel). */
function konflikty(S) {
  const D = AGENCI.skrzyzowania.szerokosc, { pkt, p0, nP } = S;
  S.konflikty = S.laczniki.map(() => []); S.kolWej = S.laczniki.map(() => null); S.kolWyj = S.laczniki.map(() => null);
  const ramka = (i) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (let q = p0[nP + i]; q < p0[nP + i + 1]; q++) { const x = pkt[q * 3], y = pkt[q * 3 + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return [x0, y0, x1, y1]; };
  for (const J of S.skrz) {
    if (J.typ === SKRZ.port || J.typ === SKRZ.koniec) continue;
    const R = J.lacz.map(ramka);
    for (let a = 0; a < J.lacz.length; a++) for (let b = a + 1; b < J.lacz.length; b++) {
      const i = J.lacz[a], j = J.lacz[b], A = S.laczniki[i], B = S.laczniki[j];
      if (A.z === B.z) continue;                                               // z jednego pasa jadą jeden za drugim
      let zle = A.do === B.do;
      if (!zle) {
        const P = R[a], Q = R[b];
        if (P[0] > Q[2] + D || Q[0] > P[2] + D || P[1] > Q[3] + D || Q[1] > P[3] + D) continue;
        for (let q = p0[nP + i]; q < p0[nP + i + 1] - 1 && !zle; q++) for (let r = p0[nP + j]; r < p0[nP + j + 1] - 1; r++) {
          if (odlOdcinkow(pkt[q * 3], pkt[q * 3 + 1], pkt[q * 3 + 3], pkt[q * 3 + 4], pkt[r * 3], pkt[r * 3 + 1], pkt[r * 3 + 3], pkt[r * 3 + 4]) < D) { zle = true; break; }
        }
      }
      if (zle) { S.konflikty[i].push(j); S.konflikty[j].push(i); }
    }
  }
}

/**
 * FAZY ŚWIATEŁ: które łączniki mają zielone razem. Dla pary ramion naprzeciw siebie: prosto i w prawo z obu, w lewo z obu, wszystko z jednego
 * i wszystko z drugiego; ramię bez pary ma jedną fazę. `J.fazy` = [[łączniki], …], `S.fazyLacz[łącznik]` — bity faz. Którą włączyć,
 * wybiera jazda z długości kolejek.
 */
function fazySwiatel(S) {
  S.fazyLacz = new Int32Array(S.laczniki.length);
  for (const J of S.skrz) {
    if (J.typ !== SKRZ.swiatla) continue;
    const kat = (a) => { const e = S.luki[a].pas0, q = S.p0[e + 1] - 1; return Math.atan2(S.pkt[q * 3 + 1] - S.pkt[q * 3 - 2], S.pkt[q * 3] - S.pkt[q * 3 - 3]); };
    const wolne = J.wej.map((a) => ({ a, k: kat(a) })), zRamion = (r, f) => J.lacz.filter((c) => r.includes(S.lukPasa[S.laczniki[c].z]) && f(S.laczniki[c].ruch));
    const wLewo = (r) => r === RUCH.lewo || r === RUCH.zawrotka;
    J.fazy = [];
    while (wolne.length) {
      const p = wolne.shift(), i = wolne.findIndex((o) => Math.abs(mod2pi(o.k - p.k) - Math.PI) < 40 * ST);
      if (i < 0) { J.fazy.push(zRamion([p.a], () => true)); continue; }
      const q = wolne.splice(i, 1)[0].a;
      J.fazy.push(zRamion([p.a, q], (r) => !wLewo(r)), zRamion([p.a, q], wLewo), zRamion([p.a], () => true), zRamion([q], () => true));
    }
    J.fazy = J.fazy.filter((f) => f.length);
    J.fazy.forEach((f, i) => { for (const c of f) S.fazyLacz[c] |= 1 << i; });
  }
}

// ------------------------------------------------------------------------------------------------ odczyt

/** Punkt i kierunek na elemencie `e` w drodze `s`: wpisuje do `o` [x, y, z, dx, dy]. */
export function naElemencie(S, e, s, o) {
  const { kum, pkt, p0 } = S;
  let a = p0[e], b = p0[e + 1] - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (kum[m] <= s) a = m; else b = m; }
  const l = kum[b] - kum[a], t = l > 0 ? (s - kum[a]) / l : 0, i = a * 3, j = b * 3, dx = pkt[j] - pkt[i], dy = pkt[j + 1] - pkt[i + 1], d = Math.sqrt(dx * dx + dy * dy) || 1;
  o[0] = pkt[i] + dx * t; o[1] = pkt[i + 1] + dy * t; o[2] = pkt[i + 2] + (pkt[j + 2] - pkt[i + 2]) * t; o[3] = dx / d; o[4] = dy / d;
  return o;
}

/**
 * To samo, ale tor nie ma załamań: przed każdym punktem łamanej kierunek zaczyna się obracać i kończy za nim, a droga ścina róg najwyżej o `SCIECIE` m. Z tego korzysta obraz auta
 * (`agenciKola.js`), bo koła nie mogą przeskoczyć. Logika jazdy liczy dalej po łamanej (`naElemencie`).
 */
export function gladkoNaElemencie(S, e, s, o) {
  const { kum, pkt, p0, zalR, zalK } = S, i0 = p0[e], i1 = p0[e + 1] - 1;
  let a = i0, b = i1;
  while (b - a > 1) { const m = (a + b) >> 1; if (kum[m] <= s) a = m; else b = m; }
  const l = kum[b] - kum[a], t = l > 0 ? (s - kum[a]) / l : 0, i = a * 3, j = b * 3, dx = pkt[j] - pkt[i], dy = pkt[j + 1] - pkt[i + 1], d = Math.sqrt(dx * dx + dy * dy) || 1;
  let ux = dx / d, uy = dy / d, x = pkt[i] + dx * t, y = pkt[i + 1] + dy * t;
  // najbliższe załamanie: `r` metrów przed nim i za nim tor jest łukiem o kącie `k`
  const za = s - kum[a] < kum[b] - s, w = za ? a : b, r = zalR[w], od = za ? s - kum[a] : kum[b] - s;
  if (od < r && od >= 0) {
    const k = zalK[w], u = (r - od) / (2 * r), f = k * u * (za ? -1 : 1), g = w > i0 && w < i1 ? (k * (r - od) * u) / 2 : 0;
    x -= uy * g; y += ux * g;
    const vx = ux - uy * f, vy = uy + ux * f, q = Math.sqrt(vx * vx + vy * vy); ux = vx / q; uy = vy / q;
  }
  if (S.szeroko[e] && s > 0 && s < S.L[e]) {
    // prawoskręt trochę szerzej w środku: krawężnik jest tu najbliżej, a krzywizna narasta wtedy stopniowo
    const L = S.L[e], f = (Math.PI * s) / L, z = Math.sin(f), b = SZEROKO * z * z, n = (SZEROKO * Math.PI * 2 * z * Math.cos(f)) / L, q = Math.sqrt(1 + n * n), vx = (ux - uy * n) / q, vy = (uy + ux * n) / q;
    x -= uy * b; y += ux * b; ux = vx; uy = vy;
  }
  o[0] = x; o[1] = y; o[2] = pkt[i + 2] + (pkt[j + 2] - pkt[i + 2]) * t; o[3] = ux; o[4] = uy;
  return o;
}
/** Najdłuższy łuk po jednej stronie załamania, najgłębsze ścięcie rogu i o ile szerzej idzie prawoskręt [m]. */
const LUK_ZALAMANIA = 8, SCIECIE = 0.45, SZEROKO = 0.6;
/** Załamania łamanych: `zalK` — o ile radianów skręca tor w punkcie, `zalR` — ile metrów po obu stronach trwa łuk. Na końcach łącznika to załamanie względem pasa. */
function zalamania(S) {
  const { p0, pkt, kum, nP, nE } = S, zalR = S.zalR = new Float32Array(kum.length), zalK = S.zalK = new Float32Array(kum.length);
  S.szeroko = new Uint8Array(nE); S.laczniki.forEach((l, i) => { S.szeroko[nP + i] = +(l.ruch === RUCH.prawo); });
  const kat = (p, q) => { const ax = pkt[p * 3 + 3] - pkt[p * 3], ay = pkt[p * 3 + 4] - pkt[p * 3 + 1], bx = pkt[q * 3 + 3] - pkt[q * 3], by = pkt[q * 3 + 4] - pkt[q * 3 + 1]; return Math.atan2(ax * by - ay * bx, ax * bx + ay * by); };
  const ustaw = (i, k, r) => { zalK[i] = k; zalR[i] = Math.min(r, LUK_ZALAMANIA, (4 * SCIECIE) / (Math.abs(k) || 1e-9)); };
  for (let e = 0; e < nE; e++) {
    const a = p0[e], b = p0[e + 1] - 1;
    for (let i = a + 1; i < b; i++) ustaw(i, kat(i - 1, i), Math.min(kum[i] - kum[i - 1], kum[i + 1] - kum[i]) / 2);
    // cały kąt na styku robi łącznik, więc pas kończy się prosto; łuk ma tu tylko jedną stronę, stąd podwójny kąt
    if (e >= nP && !S.ukryty[e - nP]) { ustaw(a, 2 * kat(p0[S.lacZ[e - nP] + 1] - 2, a), (kum[a + 1] - kum[a]) / 2); ustaw(b, 2 * kat(b - 1, p0[S.lacDo[e - nP]]), (kum[b] - kum[b - 1]) / 2); }
  }
}

/** Wysokość jezdni nad miastem na elemencie `e` w drodze `s` [m, bezwzględna]; NaN — droga leży na gruncie, więc wysokość zna grunt. */
export function wysokoscNa(S, e, s) {
  if (!S.most[e]) return NaN;
  const { kum, pkt, p0, h } = S;
  let a = p0[e], b = p0[e + 1] - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (kum[m] <= s) a = m; else b = m; }
  if (Math.abs(pkt[a * 3 + 2]) < 0.02 && Math.abs(pkt[b * 3 + 2]) < 0.02) return NaN;
  const l = kum[b] - kum[a], t = l > 0 ? ogr((s - kum[a]) / l, 0, 1) : 0;
  return h[a] + (h[b] - h[a]) * t;
}

/** Droga na pasie `f` obok miejsca `s` pasa `e` (pasy jednego łuku mają te same punkty osi, więc przelicza się dokładnie, także na łuku). */
export function naSasiednim(S, e, f, s) {
  const { kum, p0 } = S;
  let a = p0[e], b = p0[e + 1] - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (kum[m] <= s) a = m; else b = m; }
  const l = kum[b] - kum[a], t = l > 0 ? (s - kum[a]) / l : 0, i = p0[f] + a - p0[e];
  return kum[i] + t * (kum[i + 1] - kum[i]);
}

/**
 * DOJŚCIE budynku do jezdni: krawędź `e` stanu, parametr `t` (a → b) i strona `lewa` (budynek po lewej od a → b). Zwraca { odc, s (droga od
 * początku odcinka), prawy (łuk, którego prawy krawężnik jest po stronie budynku), drugi (łuk w przeciwną stronę, −1 — brak: rondo albo pas
 * zieleni) }.
 */
export function dojscie(S, e, t, lewa) {
  const nr = S.odcKraw[e];
  if (nr < 0) return null;
  const o = S.odcinki[nr], K = S.stan.krawedzie[e], A = S.stan.wezly[K.a], B = S.stan.wezly[K.b], i = o.kr.indexOf(e), zgodna = K.a === o.wez[i], l = odl(A.x, A.y, B.x, B.y);
  const s = S.sKraw[e] + (zgodna ? t : -t) * l, poLewej = zgodna ? lewa : !lewa;
  if (o.rondo) return { odc: nr, s, prawy: o.luki[0], drugi: -1, poLewej: false };
  const pas = PRZEKROJE[o.klasa].m > 0;
  return { odc: nr, s, prawy: o.luki[poLewej ? 1 : 0], drugi: pas ? -1 : o.luki[poLewej ? 0 : 1], poLewej };
}
/**
 * Droga na pasie `pas` łuku `a` dla miejsca `s` odcinka, trzymana z dala od skrzyżowań; `dokladnie` — wjazd osiedla ma swoje miejsce, więc
 * może stać bliżej. Na zakręcie pas zewnętrzny jest dłuższy od osi, dlatego liczy się po tych samych punktach co oś, a nie proporcją.
 */
export function drogaNaLuku(S, a, s, pas = 0, dokladnie = false) {
  const A = S.luki[a], o = S.odcinki[A.odc], e = A.pas0 + pas, i0 = S.p0[e], n = S.p0[e + 1] - i0, L = S.L[e], K = S.kum;
  const os = o.os || (o.os = [o.r0, ...o.c.filter((c) => c > o.r0 + 0.02 && c < o.L - o.r1 - 0.02), o.L - o.r1]), q = ogr(s, os[0], os[os.length - 1]);
  let j = 1;
  while (j < os.length - 1 && os[j] < q) j++;
  const f = (q - os[j - 1]) / (os[j] - os[j - 1] || 1), k0 = i0 + (A.wstecz ? n - j : j - 1), k1 = i0 + (A.wstecz ? n - 1 - j : j), x = os.length === n ? K[k0] + f * (K[k1] - K[k0]) : (A.wstecz ? 1 - (q - o.r0) / (o.L - o.r0 - o.r1 || 1) : (q - o.r0) / (o.L - o.r0 - o.r1 || 1)) * L;
  return dokladnie ? ogr(x, Math.min(9, L * 0.4), Math.max(L * 0.6, L - 11)) : ogr(x, Math.min(14, L * 0.4), Math.max(L * 0.6, L - 22));
}
/** Rodzaj drogi pod krawędzią (0 — grunt, 1 — most albo zjazd, 2 — tunel) dla każdej krawędzi stanu. */
export const rodzajeDrog = (stan) => Uint8Array.from(stan.krawedzie, (k) => rodzajKrawedzi(stan.wezly, k));
